import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requirePermission, requireRole } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { listOffers, getLockedBonuses, checkEventInput } from '../utils/depositBonuses.js'

const router = Router()

// What a client sees on the Deposit page. `amount` is optional: with it, each offer carries the exact bonus that
// amount would earn. Nothing here moves money; the offer that counts is the one saved on the deposit when it's submitted.
router.get('/offers', requireAuth, async (req, res) => {
  const raw = req.query.amount
  const amount = raw === undefined || raw === '' ? null : Number(raw)
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1e9)) return res.status(400).json({ error: 'Enter a valid amount.' })
  const offers = await listOffers(pool, req.user, amount)
  res.json({ offers })
})

// The client's own bonuses that carry a withdrawal lock, and how far along each one is.
router.get('/mine', requireAuth, async (req, res) => {
  res.json(await getLockedBonuses(req.user.id))
})

// Same for one client, for the admin's client page.
router.get('/user/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid client.' })
  res.json(await getLockedBonuses(id))
})

// ---------- events (Business Settings) ----------

function publicEvent(row, stats) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    percent: Number(row.percent),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    minDeposit: Number(row.min_deposit),
    maxBonusPerClient: row.max_bonus_per_client != null ? Number(row.max_bonus_per_client) : null,
    totalBudget: row.total_budget != null ? Number(row.total_budget) : null,
    audience: row.audience,
    requireKyc: row.require_kyc,
    lock: { type: row.lock_type, value: row.lock_value },
    active: row.active,
    createdAt: row.created_at,
    stats
  }
}

// Real numbers from the records, never a counter: how many bonuses were paid and how much, and how much is
// promised to deposits still waiting for approval.
async function eventStats(eventId) {
  const { rows } = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM transactions WHERE type = 'event_bonus' AND status = 'approved' AND details->>'eventId' = $1::text) AS paid_count,
       COALESCE((SELECT SUM(amount) FROM transactions WHERE type = 'event_bonus' AND status = 'approved' AND details->>'eventId' = $1::text), 0) AS paid_total,
       COALESCE((SELECT SUM((o->>'estimatedBonus')::numeric)
                   FROM transactions t, jsonb_array_elements(COALESCE(t.details->'bonusOffers', '[]'::jsonb)) o
                  WHERE t.type = 'deposit' AND t.status = 'pending' AND o->>'kind' = 'event' AND o->>'eventId' = $1::text), 0) AS reserved`,
    [String(eventId)]
  )
  return { paidCount: Number(rows[0].paid_count), paidTotal: Number(rows[0].paid_total), reserved: Number(rows[0].reserved) }
}

router.get('/events', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM bonus_events ORDER BY starts_at DESC, id DESC')
  const events = await Promise.all(rows.map(async (r) => publicEvent(r, await eventStats(r.id))))
  res.json({ events })
})

router.post('/events', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const checked = checkEventInput(req.body || {})
  if (checked.error) return res.status(400).json({ error: checked.error })
  const v = checked.value
  const { rows } = await pool.query(
    `INSERT INTO bonus_events (name, description, percent, starts_at, ends_at, min_deposit, max_bonus_per_client, total_budget, audience, require_kyc, lock_type, lock_value, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [v.name, v.description, v.percent, v.startsAt, v.endsAt, v.minDeposit, v.maxBonus, v.totalBudget, v.audience, v.requireKyc, v.lock.type, v.lock.value, req.user.id]
  )
  await logAudit({
    action: 'bonus_event_created', actor: req.user,
    details: { eventId: rows[0].id, name: v.name, percent: v.percent, startsAt: v.startsAt, endsAt: v.endsAt, minDeposit: v.minDeposit, maxBonusPerClient: v.maxBonus, totalBudget: v.totalBudget, audience: v.audience, requireKyc: v.requireKyc, lock: v.lock }
  })
  res.status(201).json({ event: publicEvent(rows[0], await eventStats(rows[0].id)) })
})

// Editing is allowed at any time. Deposits already submitted keep the offer they were shown; the audit entry
// records exactly which fields changed, from what, to what.
router.patch('/events/:id', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const { rows: before } = await pool.query('SELECT * FROM bonus_events WHERE id = $1', [id])
  if (!before[0]) return res.status(404).json({ error: 'Event not found.' })
  const checked = checkEventInput(req.body || {})
  if (checked.error) return res.status(400).json({ error: checked.error })
  const v = checked.value
  const { rows } = await pool.query(
    `UPDATE bonus_events SET name=$1, description=$2, percent=$3, starts_at=$4, ends_at=$5, min_deposit=$6, max_bonus_per_client=$7,
            total_budget=$8, audience=$9, require_kyc=$10, lock_type=$11, lock_value=$12, updated_at=now()
      WHERE id=$13 RETURNING *`,
    [v.name, v.description, v.percent, v.startsAt, v.endsAt, v.minDeposit, v.maxBonus, v.totalBudget, v.audience, v.requireKyc, v.lock.type, v.lock.value, id]
  )
  const was = publicEvent(before[0])
  const now = publicEvent(rows[0])
  const changes = {}
  for (const key of ['name', 'description', 'percent', 'minDeposit', 'maxBonusPerClient', 'totalBudget', 'audience', 'requireKyc']) {
    if (was[key] !== now[key]) changes[key] = { from: was[key], to: now[key] }
  }
  if (new Date(was.startsAt).getTime() !== new Date(now.startsAt).getTime()) changes.startsAt = { from: was.startsAt, to: now.startsAt }
  if (new Date(was.endsAt).getTime() !== new Date(now.endsAt).getTime()) changes.endsAt = { from: was.endsAt, to: now.endsAt }
  if (was.lock.type !== now.lock.type || was.lock.value !== now.lock.value) changes.lock = { from: was.lock, to: now.lock }
  await logAudit({ action: 'bonus_event_updated', actor: req.user, details: { eventId: id, name: now.name, changes } })
  res.json({ event: publicEvent(rows[0], await eventStats(id)) })
})

// Switch an event off or on. Events are never deleted, so what was offered stays readable.
router.post('/events/:id/active', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'Say whether the event should be on or off.' })
  const { rows } = await pool.query('UPDATE bonus_events SET active = $1, updated_at = now() WHERE id = $2 RETURNING *', [req.body.active, id])
  if (!rows[0]) return res.status(404).json({ error: 'Event not found.' })
  await logAudit({ action: req.body.active ? 'bonus_event_activated' : 'bonus_event_deactivated', actor: req.user, details: { eventId: id, name: rows[0].name } })
  res.json({ event: publicEvent(rows[0], await eventStats(id)) })
})

export default router
