import { pool } from '../db.js'
import { logAudit } from './auditLog.js'
import { notify } from './notifications.js'
import { MAX_SIGNUP_BONUS } from './signupBonus.js'
import { encodeId } from './publicIds.js'

// Deposit bonuses (Stage 41). Two kinds, both paid as ordinary approved transactions so a balance is always
// calculated from records and never stored:
//   - the FIRST-DEPOSIT bonus: a percentage of a client's first approved deposit (type 'signup_bonus', so the
//     existing one-per-client database guarantee applies);
//   - EVENT bonuses: time-limited percentages an admin sets up in Business Settings (type 'event_bonus', one
//     per client per event — migration 030).
// If a first deposit qualifies for both, ONLY THE BIGGER ONE is paid (a tie goes to the first-deposit bonus so
// the event's budget isn't used for nothing). The other is recorded on the paid bonus as `alsoEligible`.
//
// The offer is SNAPSHOTTED onto the deposit when the client submits it (details.bonusOffers), the same
// "locked in at client-action time" rule fees follow. Approval pays what was offered, even if the admin edits
// or switches off the event in between. The amount is always worked out in the database as exact decimals
// (NUMERIC), never with floating-point.
//
// A bonus can carry a withdrawal LOCK (details.lock): it is in the balance and can be traded straight away, but
// can't be withdrawn until N sessions have closed, or N days have passed. Whether it is still locked is
// calculated from records each time (getLockedBonuses), never stored.

export const MAX_BONUS_PERCENT = 300
export const LOCK_TYPES = ['none', 'days', 'sessions']
export const AUDIENCES = ['all', 'new_clients', 'vip']
const MAX_LOCK_VALUE = { days: 365, sessions: 100 }

const round2 = (n) => Math.round(Number(n) * 100) / 100
const fixed2 = (n) => Number(n).toFixed(2)
const cents = (n) => Math.round(Number(n) * 100)

// ---------- validation (settings + events share these) ----------

export function checkLock(type, value) {
  if (!LOCK_TYPES.includes(type)) return { error: 'Choose how the bonus is locked: none, days or sessions.' }
  if (type === 'none') return { value: { type: 'none', value: 0 } }
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1 || n > MAX_LOCK_VALUE[type]) {
    return { error: `The lock must be between 1 and ${MAX_LOCK_VALUE[type]} ${type}.` }
  }
  return { value: { type, value: n } }
}

function checkMoney(raw, label, { allowNull = false, allowZero = true, max = MAX_SIGNUP_BONUS } = {}) {
  if (raw === null || raw === undefined || raw === '') {
    return allowNull ? { value: null } : { error: `${label} is required.` }
  }
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > max) {
    return { error: `${label} must be ${allowZero ? 'zero or more' : 'above zero'} and at most ${max.toLocaleString()}.` }
  }
  return { value: round2(n) }
}

export function checkPercent(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0 || n > MAX_BONUS_PERCENT) return { error: `The percentage must be above 0 and at most ${MAX_BONUS_PERCENT}.` }
  return { value: round2(n) }
}

// The first-deposit bonus rules live in the settings JSON (settings.firstDepositBonus).
export function checkFirstDepositConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return { error: 'Set the first-deposit bonus rules (percentage, minimum deposit, cap and lock).' }
  const percent = checkPercent(cfg.percent)
  if (percent.error) return percent
  const minDeposit = checkMoney(cfg.minDeposit ?? 0, 'The minimum deposit')
  if (minDeposit.error) return minDeposit
  const maxBonus = checkMoney(cfg.maxBonus, 'The maximum bonus', { allowNull: true, allowZero: false })
  if (maxBonus.error) return maxBonus
  const lock = checkLock(cfg.lock?.type ?? 'none', cfg.lock?.value)
  if (lock.error) return lock
  return { value: { percent: percent.value, minDeposit: minDeposit.value, maxBonus: maxBonus.value, lock: lock.value } }
}

// Validates an event from the admin form. Returns { error } or { value } with database-ready fields.
export function checkEventInput(body) {
  const name = String(body.name ?? '').trim()
  if (!name || name.length > 80) return { error: 'Give the event a name (up to 80 characters).' }
  const description = String(body.description ?? '').trim().slice(0, 300) || null
  const percent = checkPercent(body.percent)
  if (percent.error) return percent
  const startsAt = new Date(body.startsAt)
  const endsAt = new Date(body.endsAt)
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) return { error: 'Set a valid start and end time.' }
  if (endsAt <= startsAt) return { error: 'The end time must be after the start time.' }
  const minDeposit = checkMoney(body.minDeposit ?? 0, 'The minimum deposit')
  if (minDeposit.error) return minDeposit
  const maxBonus = checkMoney(body.maxBonusPerClient, 'The maximum bonus per client', { allowNull: true, allowZero: false })
  if (maxBonus.error) return maxBonus
  const totalBudget = checkMoney(body.totalBudget, 'The total budget', { allowNull: true, allowZero: false, max: 10_000_000 })
  if (totalBudget.error) return totalBudget
  const audience = body.audience ?? 'all'
  if (!AUDIENCES.includes(audience)) return { error: 'Choose who the event is for.' }
  if (typeof (body.requireKyc ?? false) !== 'boolean') return { error: 'Verified-clients-only must be on or off.' }
  const lock = checkLock(body.lock?.type ?? 'none', body.lock?.value)
  if (lock.error) return lock
  return {
    value: {
      name, description, percent: percent.value, startsAt, endsAt,
      minDeposit: minDeposit.value, maxBonus: maxBonus.value, totalBudget: totalBudget.value,
      audience, requireKyc: body.requireKyc ?? false, lock: lock.value
    }
  }
}

// ---------- reading the rules ----------

export async function getFirstDepositRule(db = pool) {
  const { rows } = await db.query('SELECT data FROM settings WHERE id = 1')
  const data = rows[0]?.data || {}
  if (data.signupBonusEnabled !== true || data.signupBonusMode !== 'first_deposit_percent') return null
  const checked = checkFirstDepositConfig(data.firstDepositBonus)
  if (checked.error) return null
  return { kind: 'first_deposit', eventId: null, name: 'First-deposit bonus', audience: 'new_clients', requireKyc: false, ...checked.value }
}

function eventRule(row) {
  return {
    kind: 'event',
    eventId: row.id,
    name: row.name,
    description: row.description,
    percent: Number(row.percent),
    minDeposit: Number(row.min_deposit),
    maxBonus: row.max_bonus_per_client != null ? Number(row.max_bonus_per_client) : null,
    totalBudget: row.total_budget != null ? Number(row.total_budget) : null,
    audience: row.audience,
    requireKyc: row.require_kyc,
    lock: { type: row.lock_type, value: row.lock_value },
    endsAt: row.ends_at
  }
}

// The exact bonus for a deposit, in the database as NUMERIC (rounded to cents), limited by the rule's cap, by what
// is left of an event's budget, and by the hard ceiling that protects against typos. Returns a string like '50.00'.
async function computeBonus(db, amount, rule, remainingBudget = null) {
  const { rows } = await db.query(
    `SELECT GREATEST(LEAST(r, COALESCE($3::numeric, r), COALESCE($4::numeric, r), $5::numeric), 0)::text AS bonus
       FROM (SELECT ROUND($1::numeric * $2::numeric / 100, 2) AS r) x`,
    [String(amount), fixed2(rule.percent), rule.maxBonus != null ? fixed2(rule.maxBonus) : null, remainingBudget, MAX_SIGNUP_BONUS]
  )
  return rows[0].bonus
}

async function userState(db, userId, excludingDepositId = null) {
  const { rows } = await db.query(
    `SELECT
       EXISTS (SELECT 1 FROM transactions WHERE user_id = $1 AND type = 'deposit' AND status = 'approved' AND id IS DISTINCT FROM $2) AS has_deposit,
       EXISTS (SELECT 1 FROM transactions WHERE user_id = $1 AND type = 'signup_bonus') AS has_signup_bonus,
       COALESCE((SELECT array_agg(details->>'eventId') FROM transactions WHERE user_id = $1 AND type = 'event_bonus'), '{}'::text[]) AS claimed_events`,
    [userId, excludingDepositId]
  )
  return { hasDeposit: rows[0].has_deposit, hasSignupBonus: rows[0].has_signup_bonus, claimedEvents: rows[0].claimed_events }
}

// Money already paid out for an event, and money promised to deposits still waiting for approval.
async function eventSpend(db, eventId) {
  const { rows } = await db.query(
    `SELECT
       COALESCE((SELECT SUM(amount) FROM transactions WHERE type = 'event_bonus' AND status = 'approved' AND details->>'eventId' = $1::text), 0)::text AS paid,
       COALESCE((SELECT SUM((o->>'estimatedBonus')::numeric)
                   FROM transactions t, jsonb_array_elements(COALESCE(t.details->'bonusOffers', '[]'::jsonb)) o
                  WHERE t.type = 'deposit' AND t.status = 'pending' AND o->>'kind' = 'event' AND o->>'eventId' = $1::text), 0)::text AS reserved`,
    [eventId]
  )
  return { paid: rows[0].paid, reserved: rows[0].reserved }
}

// ---------- offers ----------

// What bonuses this client could get for a deposit right now. `amount` may be null (just browsing). Each offer
// says whether it is `eligible` and, if not, why in plain words. Offers a client can never get (not their group,
// already received) are left out. With `lock: true` (used while submitting a deposit) the event rows are locked,
// so two clients can't both be promised the last of an event's budget.
export async function listOffers(db, user, amount, { lock = false } = {}) {
  if (!user || user.role === 'admin' || user.is_demo_generated) return []
  const amt = amount != null && Number.isFinite(Number(amount)) ? Number(amount) : null
  const st = await userState(db, user.id)
  const { rows: pend } = await db.query(
    `SELECT o->>'kind' AS kind, o->>'eventId' AS event_id
       FROM transactions t, jsonb_array_elements(COALESCE(t.details->'bonusOffers', '[]'::jsonb)) o
      WHERE t.user_id = $1 AND t.type = 'deposit' AND t.status = 'pending'`,
    [user.id]
  )
  const held = (rule) => pend.some((p) => p.kind === rule.kind && (rule.kind === 'first_deposit' || p.event_id === String(rule.eventId)))

  async function judge(rule) {
    // `reason` is plain English; `reasonCode` lets the website show it in the client's own language.
    let reason = null
    let reasonCode = null
    if (held(rule)) { reason = 'A deposit you already requested is holding this bonus.'; reasonCode = 'held' }
    else if (rule.requireKyc && user.kyc?.status !== 'verified') { reason = 'Verify your identity to qualify for this bonus.'; reasonCode = 'kyc' }
    else if (amt != null && amt < rule.minDeposit) { reason = `Deposit at least $${fixed2(rule.minDeposit)} to qualify.`; reasonCode = 'min_deposit' }
    let estimatedBonus = null
    if (!reason && rule.kind === 'event' && rule.totalBudget != null) {
      const { paid, reserved } = await eventSpend(db, rule.eventId)
      const { rows } = await db.query('SELECT ($1::numeric - $2::numeric - $3::numeric)::text AS remaining', [fixed2(rule.totalBudget), paid, reserved])
      const remaining = rows[0].remaining
      if (Number(remaining) <= 0) { reason = "This event's bonus budget has been used up."; reasonCode = 'budget_used' }
      else if (amt != null) {
        estimatedBonus = await computeBonus(db, amt, rule)
        if (Number(estimatedBonus) > Number(remaining)) { reason = "This event's remaining bonus budget is too small for a deposit this size."; reasonCode = 'budget_small' }
      }
    }
    if (!reason && amt != null && estimatedBonus == null) estimatedBonus = await computeBonus(db, amt, rule)
    return {
      kind: rule.kind, eventId: rule.eventId, name: rule.name, description: rule.description || null,
      percent: rule.percent, minDeposit: rule.minDeposit, maxBonus: rule.maxBonus,
      lock: rule.lock, requireKyc: rule.requireKyc, audience: rule.audience, endsAt: rule.endsAt || null,
      eligible: !reason, reason, reasonCode, estimatedBonus: reason ? null : estimatedBonus
    }
  }

  const offers = []
  const first = await getFirstDepositRule(db)
  if (first && !st.hasSignupBonus && !st.hasDeposit) offers.push(await judge(first))

  const { rows: events } = await db.query(
    `SELECT * FROM bonus_events WHERE active = true AND starts_at <= now() AND ends_at > now() ORDER BY id ${lock ? 'FOR UPDATE' : ''}`
  )
  for (const row of events) {
    const rule = eventRule(row)
    if (st.claimedEvents.includes(String(rule.eventId))) continue
    if (rule.audience === 'new_clients' && st.hasDeposit) continue
    if (rule.audience === 'vip' && !user.vip_unlocked) continue
    offers.push(await judge(rule))
  }
  return offers
}

// The compact copy stored on the deposit when it is submitted: only eligible offers, with the rules as they
// were at that moment.
export function snapshotOffers(offers) {
  const offeredAt = new Date().toISOString()
  return offers.filter((o) => o.eligible).map((o) => ({
    kind: o.kind, eventId: o.eventId, name: o.name, percent: o.percent, minDeposit: o.minDeposit,
    maxBonus: o.maxBonus, lock: o.lock, requireKyc: o.requireKyc, audience: o.audience,
    estimatedBonus: o.estimatedBonus, offeredAt
  }))
}

// ---------- paying the bonus when a deposit is approved ----------

const NOT_PAID_TEXT = {
  below_minimum: (o, tx) => `Your deposit of $${fixed2(tx.amount)} was below the $${fixed2(o.minDeposit)} minimum for the ${o.name}, so no bonus was added.`,
  kyc_not_verified: (o) => `The ${o.name} needs a verified identity, and yours wasn't verified when the deposit was approved, so no bonus was added.`,
  not_first_deposit: (o) => `The ${o.name} only applies to a first deposit, so no bonus was added.`,
  budget_exhausted: (o) => `The ${o.name} ran out of bonus budget before your deposit was approved, so no bonus was added.`,
  not_in_group: (o) => `You no longer qualified for the ${o.name} when the deposit was approved, so no bonus was added.`,
  already_received: (o) => `You have already received the ${o.name}.`,
  no_bonus: (o) => `The ${o.name} works out to $0.00 for this deposit, so no bonus was added.`
}

function lockText(lock) {
  if (!lock || lock.type === 'none' || !Number(lock.value)) return ''
  const n = Number(lock.value)
  return lock.type === 'sessions'
    ? ` You can trade with it straight away; it can be withdrawn after you complete ${n} session${n === 1 ? '' : 's'}.`
    : ` You can trade with it straight away; it can be withdrawn after ${n} day${n === 1 ? '' : 's'}.`
}

// Called right after a deposit is approved. Pays at most ONE bonus (the bigger), records why any other offer
// wasn't used, and never throws: a bonus problem must not undo an approved deposit. Returns { amount, type } or null.
export async function grantDepositBonus(tx, admin) {
  const offers = Array.isArray(tx.details?.bonusOffers) ? tx.details.bonusOffers : []
  if (offers.length === 0) return null

  const db = await pool.connect()
  const decided = []
  let paid = null
  let target = null
  try {
    await db.query('BEGIN')
    await db.query('SELECT pg_advisory_xact_lock($1)', [tx.user_id])
    const { rows: users } = await db.query('SELECT * FROM users WHERE id = $1', [tx.user_id])
    const user = users[0]
    target = { id: user.id, name: user.name }
    // Two admins approving the same deposit at the same moment: the second one finds the bonus already paid for
    // this very deposit and quietly does nothing (it must not tell the client "bonus not added").
    const { rows: already } = await db.query(
      `SELECT 1 FROM transactions WHERE type IN ('signup_bonus', 'event_bonus') AND details->>'depositTransactionId' = $1::text LIMIT 1`,
      [tx.id]
    )
    if (already.length > 0) {
      await db.query('COMMIT')
      return null
    }
    const st = await userState(db, user.id, tx.id)

    for (const offer of offers) {
      let reason = null
      let remaining = null
      if (offer.kind === 'first_deposit') {
        if (st.hasSignupBonus) reason = 'already_received'
        else if (st.hasDeposit) reason = 'not_first_deposit'
      } else {
        if (st.claimedEvents.includes(String(offer.eventId))) reason = 'already_received'
        else if (offer.audience === 'new_clients' && st.hasDeposit) reason = 'not_first_deposit'
        else if (offer.audience === 'vip' && !user.vip_unlocked) reason = 'not_in_group'
      }
      if (!reason && Number(tx.amount) < Number(offer.minDeposit)) reason = 'below_minimum'
      if (!reason && offer.requireKyc && user.kyc?.status !== 'verified') reason = 'kyc_not_verified'
      if (!reason && offer.kind === 'event') {
        // Lock the event row so two approvals can't both take the last of its budget.
        const { rows } = await db.query(
          `SELECT (total_budget - COALESCE((SELECT SUM(amount) FROM transactions WHERE type = 'event_bonus' AND status = 'approved' AND details->>'eventId' = bonus_events.id::text), 0))::text AS remaining
             FROM bonus_events WHERE id = $1 FOR UPDATE`,
          [offer.eventId]
        )
        remaining = rows[0]?.remaining ?? null
        if (remaining != null && Number(remaining) <= 0) reason = 'budget_exhausted'
      }
      let bonus = '0.00'
      if (!reason) {
        bonus = await computeBonus(db, tx.amount, offer, remaining)
        if (Number(bonus) <= 0) reason = 'no_bonus'
      }
      decided.push({ offer, reason, bonus })
    }

    // Biggest bonus wins; a tie goes to the first-deposit bonus.
    const eligible = decided.filter((d) => !d.reason)
      .sort((a, b) => cents(b.bonus) - cents(a.bonus) || (a.offer.kind === 'first_deposit' ? -1 : 1) - (b.offer.kind === 'first_deposit' ? -1 : 1))
    const winner = eligible[0]
    if (winner) {
      const { offer, bonus } = winner
      const isFirst = offer.kind === 'first_deposit'
      const lock = offer.lock && offer.lock.type !== 'none' && Number(offer.lock.value) > 0 ? { type: offer.lock.type, value: Number(offer.lock.value) } : null
      const details = {
        source: isFirst ? 'first_deposit' : 'event',
        depositTransactionId: tx.id,
        depositRef: tx.ref || null,
        depositAmount: Number(tx.amount),
        percent: Number(offer.percent),
        maxBonus: offer.maxBonus ?? null,
        lock,
        alsoEligible: eligible.slice(1).map((d) => ({ kind: d.offer.kind, eventId: d.offer.eventId ?? null, name: d.offer.name, bonus: Number(d.bonus), unusedBecause: 'smaller bonus' }))
      }
      if (!isFirst) { details.eventId = offer.eventId; details.eventName = offer.name }
      const note = isFirst
        ? `Signup bonus — ${Number(offer.percent)}% of first deposit`
        : `${offer.name} — ${Number(offer.percent)}% deposit bonus`
      const { rows: inserted } = await db.query(
        `INSERT INTO transactions (user_id, type, amount, status, note, details)
         VALUES ($1, $2, $3, 'approved', $4, $5) ON CONFLICT DO NOTHING RETURNING id, ref`,
        [tx.user_id, isFirst ? 'signup_bonus' : 'event_bonus', bonus, note, JSON.stringify(details)]
      )
      if (inserted[0]) {
        paid = { transactionId: inserted[0].id, ref: inserted[0].ref, amount: bonus, isFirst, offer, details }
      } else {
        winner.reason = 'already_received'
      }
    }
    await db.query('COMMIT')
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    console.error('Deposit bonus failed (the deposit itself is still approved):', err.message)
    try {
      await logAudit({ action: 'deposit_bonus_failed', actor: null, targetUserId: tx.user_id, targetUserName: target?.name ?? null, details: { depositTransactionId: tx.id, error: err.message } })
    } catch { /* nothing more to do */ }
    return null
  } finally {
    db.release()
  }

  // Everything below happens after the money record is safely committed.
  try {
    if (paid) {
      await logAudit({
        action: paid.isFirst ? 'signup_bonus_granted' : 'event_bonus_granted',
        actor: null,
        targetUserId: tx.user_id,
        targetUserName: target.name,
        details: { amount: Number(paid.amount), transactionId: paid.transactionId, depositTransactionId: tx.id, approvedBy: admin?.name ?? null, ...paid.details }
      })
      const what = paid.isFirst ? 'first-deposit bonus' : paid.offer.name
      await notify(
        tx.user_id,
        paid.isFirst ? 'signup_bonus' : 'event_bonus',
        paid.isFirst ? 'First-deposit bonus added' : `${paid.offer.name}: bonus added`,
        `Your deposit of $${fixed2(tx.amount)} earned a $${fixed2(paid.amount)} ${what} (${Number(paid.offer.percent)}% of the deposit).${lockText(paid.details.lock)}`,
        { amount: Number(paid.amount), transactionId: paid.transactionId }
      )
    }
    for (const d of decided.filter((x) => x.reason)) {
      await logAudit({
        action: 'deposit_bonus_not_paid',
        actor: null,
        targetUserId: tx.user_id,
        targetUserName: target?.name ?? null,
        details: { depositTransactionId: tx.id, offer: d.offer.kind, eventId: d.offer.eventId ?? null, name: d.offer.name, reason: d.reason }
      })
    }
    const unpaid = decided.filter((x) => x.reason)
    if (!paid && unpaid.length > 0) {
      const d = unpaid[0]
      const text = (NOT_PAID_TEXT[d.reason] || (() => 'No bonus was added to this deposit.'))(d.offer, tx)
      await notify(tx.user_id, d.offer.kind === 'event' ? 'event_bonus' : 'signup_bonus', 'Bonus not added', text, { transactionId: tx.id })
    }
  } catch (err) {
    console.error('Recording the deposit bonus failed (the bonus itself was saved):', err.message)
  }
  return paid ? { type: paid.isFirst ? 'signup_bonus' : 'event_bonus', amount: Number(paid.amount), transactionId: paid.transactionId } : null
}

// ---------- the withdrawal lock ----------

// Bonuses that carry a lock, with whether each is still locked and how far along it is. Reversed bonuses are
// left out (they no longer exist as money). Calculated from records every time.
export async function getLockedBonuses(userId, db = pool) {
  const { rows } = await db.query(
    `SELECT t.id, t.ref, t.type, t.amount::text AS amount, t.created_at,
            t.details->'lock'->>'type' AS lock_type, (t.details->'lock'->>'value')::int AS lock_value,
            CASE WHEN t.details->'lock'->>'type' = 'sessions'
                 THEN (SELECT COUNT(*)::int FROM trading_sessions s WHERE s.user_id = t.user_id AND s.status = 'closed' AND s.closed_at >= t.created_at)
            END AS sessions_done,
            CASE WHEN t.details->'lock'->>'type' = 'days'
                 THEN t.created_at + ((t.details->'lock'->>'value')::int * interval '1 day')
            END AS unlocks_at,
            now() AS db_now,
            -- Stage 42: a Super Admin-approved support action can release a lock early. The release is a record, not a flag.
            EXISTS (SELECT 1 FROM support_actions sa WHERE sa.kind = 'release_bonus_lock' AND sa.status = 'executed' AND sa.params->>'targetId' = t.id::text) AS released
       FROM transactions t
      WHERE t.user_id = $1 AND t.status = 'approved' AND t.type IN ('signup_bonus', 'event_bonus')
        AND t.details->'lock'->>'type' IN ('days', 'sessions')
        AND NOT EXISTS (SELECT 1 FROM transactions r WHERE r.type = 'reversal' AND r.details->>'reversesTransactionId' = t.id::text)
      ORDER BY t.created_at`,
    [userId]
  )
  const items = rows.map((r) => {
    const sessions = r.lock_type === 'sessions'
    const locked = !r.released && (sessions ? r.sessions_done < r.lock_value : new Date(r.unlocks_at) > new Date(r.db_now))
    return {
      transactionId: r.id, ref: r.ref, type: r.type, amount: Number(r.amount),
      lockType: r.lock_type, lockValue: r.lock_value, locked, released: r.released,
      sessionsDone: sessions ? r.sessions_done : null, sessionsNeeded: sessions ? r.lock_value : null,
      unlocksAt: sessions ? null : r.unlocks_at
    }
  })
  const lockedTotal = items.filter((i) => i.locked).reduce((sum, i) => sum + cents(i.amount), 0) / 100
  return { items, lockedTotal }
}

// ---------- reversing a deposit also reverses the bonus it paid ----------

export async function linkedBonuses(db, depositId) {
  const { rows } = await db.query(
    `SELECT t.* FROM transactions t
      WHERE t.type IN ('signup_bonus', 'event_bonus') AND t.status = 'approved' AND t.details->>'depositTransactionId' = $1::text
        AND NOT EXISTS (SELECT 1 FROM transactions r WHERE r.type = 'reversal' AND r.details->>'reversesTransactionId' = t.id::text)`,
    [depositId]
  )
  return rows
}

// Inside the caller's database transaction: adds an offsetting 'reversal' entry for each bonus the deposit paid.
export async function reverseLinkedBonuses(db, deposit, admin, reason) {
  const made = []
  for (const bonus of await linkedBonuses(db, deposit.id)) {
    const { rows } = await db.query(
      `INSERT INTO transactions (user_id, type, amount, status, note, reviewed_by, reviewed_at, details)
       VALUES ($1, 'reversal', $2, 'approved', $3, $4, now(), $5) ON CONFLICT DO NOTHING RETURNING *`,
      [
        bonus.user_id, bonus.amount,
        `Reversal of ${bonus.type.replace('_', ' ')} ${bonus.ref || encodeId(bonus.id)} — deposit ${deposit.ref || encodeId(deposit.id)} was reversed`,
        admin.id,
        JSON.stringify({ reversesTransactionId: bonus.id, originalType: bonus.type, direction: 'debit', reason: `Bonus paid on reversed deposit ${deposit.ref || encodeId(deposit.id)}: ${reason}`, linkedDepositId: deposit.id })
      ]
    )
    if (rows[0]) made.push({ bonus, reversal: rows[0] })
  }
  return made
}
