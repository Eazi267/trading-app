import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { hasPermission } from '../config/adminTiers.js'
import { logAudit } from '../utils/auditLog.js'
import { feeOwedAmount } from '../utils/fees.js'
import { notify, notifyAdmins } from '../utils/notifications.js'
import { autoTransactionEmail } from '../utils/clientEmails.js'
import { getActiveReferralCampaign, isFirstApprovedDeposit } from '../utils/referrals.js'
import { getAvailableBalance, getWithdrawableBalance } from '../utils/balance.js'
import { listOffers, snapshotOffers, grantDepositBonus, linkedBonuses, reverseLinkedBonuses } from '../utils/depositBonuses.js'
import { loadRuleSettings, checkTransactionRequest } from '../utils/transactionRules.js'
import { requireOtp } from '../middleware/otp.js'
import { idempotent } from '../middleware/idempotency.js'
import { encodeId } from '../utils/publicIds.js'

const router = Router()

// Every LISTING query goes through this so userName, reviewedByAdminName
// and executedByAdminName are always present — the old local
// transaction objects always carried them, and several screens
// (admin detail modal, fee lists, transaction tables) read them.
const TX_SELECT = `
  SELECT t.*, u.name AS user_name, u.uid AS user_uid,
         rv.name AS reviewed_by_name, cb.name AS charged_by_name
  FROM transactions t
  JOIN users u ON u.id = t.user_id
  LEFT JOIN users rv ON rv.id = t.reviewed_by
  LEFT JOIN users cb ON cb.id = t.charged_by`

// 'fee_payment' is deliberately NOT createable here — it needs its
// allocation against outstanding fees computed and locked in at
// submission time (see routes/fees.js's POST /pay and
// utils/fees.js's allocateAgainstOutstandingFees), which this generic
// creator has no way to do. Creating one through here would produce a
// fee_payment with no allocation, silently paying nothing toward any
// fee when approved.
const ALLOWED_TYPES = ['deposit', 'withdrawal']

// Maps a DB row (snake_case) to the shape TransactionDetailModal.jsx
// etc. already expect — same camelCase-mapping pattern as
// routes/auth.js's publicUser().
// `admin` = the viewer is an admin. A client sees THAT a request was reopened and when, but never the reviewer's name or
// the internal reason, which belong to the audit trail.
// Stage 62: where a deposit / withdrawal / fee payment stands, in the words clients and admins both use.
//   awaiting_proof -> processing -> successful   (or declined)
// It is DERIVED from records that already exist, so no new status value exists that the balance maths could trip over:
// balances still come only from APPROVED rows, and a request in "processing" is still `pending` in the database.
//   deposit / fee payment: processing as soon as the client has submitted proof (client_confirmed).
//   withdrawal: processing once an admin has marked it as sent (details.sent), i.e. the payout proof is in.
export const LIFECYCLE_TYPES = ['deposit', 'withdrawal', 'fee_payment']
export function txStage(row) {
  if (!LIFECYCLE_TYPES.includes(row.type)) return null
  if (row.status === 'approved') return 'successful'
  if (row.status === 'rejected') return 'declined'
  if (row.type === 'withdrawal') return row.details?.sent ? 'processing' : 'awaiting_proof'
  return row.client_confirmed ? 'processing' : 'awaiting_proof'
}

// The details blob as a viewer may see it. Names and ids of the admins who acted belong to the audit trail, so a
// client gets only the facts (what, when).
function viewDetails(row, admin) {
  const d = row.details
  if (!d || admin) return d
  const out = { ...d }
  if (Array.isArray(d.reopens)) out.reopens = d.reopens.map((x) => ({ at: x.at }))
  if (d.sent) out.sent = { at: d.sent.at, reference: d.sent.reference || null, note: d.sent.note || null }
  if (d.progress) out.progress = { label: d.progress.label, current: d.progress.current ?? null, total: d.progress.total ?? null, updatedAt: d.progress.updatedAt }
  if (Array.isArray(d.progressLog)) out.progressLog = d.progressLog.map((x) => ({ at: x.at, label: x.label, current: x.current ?? null, total: x.total ?? null }))
  delete out.sentHistory
  return out
}

function publicTx(row, admin = false) {
  const details = viewDetails(row, admin)
  return {
    // Stage 62: the lifecycle line + the admin's custom status message (e.g. "Awaiting blockchain confirmation 2/16")
    stage: txStage(row),
    progress: row.details?.progress ? { label: row.details.progress.label, current: row.details.progress.current ?? null, total: row.details.progress.total ?? null, updatedAt: row.details.progress.updatedAt } : null,
    sentAt: row.details?.sent?.at || null,
    sentReference: row.details?.sent?.reference || null,
    id: row.id,
    ref: row.ref || null, // e.g. PM-D-261101-00040
    userId: row.user_id,
    userName: row.user_name, // only present when joined with users, see /pending below
    type: row.type,
    amount: Number(row.amount),
    method: row.method,
    chain: row.chain,
    status: row.status,
    note: row.note,
    clientConfirmed: row.client_confirmed,
    // Screenshots are large — lists only carry counts. Full images come from GET /:id/evidence.
    clientProofCount: Array.isArray(row.client_proof_evidence) ? row.client_proof_evidence.length : 0,
    clientConfirmedAt: row.client_confirmed_at,
    reviewedAt: row.reviewed_at,
    requestedAmount: row.requested_amount != null ? Number(row.requested_amount) : null,
    correctionCount: Array.isArray(row.correction_evidence) ? row.correction_evidence.length : 0,
    correctionNote: row.correction_note,
    correctedAt: row.corrected_at,
    appealed: row.appealed,
    appealedAt: row.appealed_at,
    // Fee-specific fields (Batch 6) — only meaningful on type 'fee',
    // undefined/null on everything else, same as the frontend's own
    // transaction objects always carrying every field regardless of
    // type. Previously only mapped in routes/fees.js's own publicFee()
    // for the /fees/outstanding endpoint — a 'fee' row fetched
    // through this general listing was silently missing all of this.
    feeStatus: row.fee_status,
    amountPaid: row.amount_paid != null ? Number(row.amount_paid) : undefined,
    discountAmount: row.discount_amount != null ? Number(row.discount_amount) : null,
    discountExpiresAt: row.discount_expires_at,
    linkedSessionId: row.linked_session_id,
    // fee_payment-specific (Batch 6)
    feeAllocations: row.fee_allocations,
    spilloverAmount: row.spillover_amount != null ? Number(row.spillover_amount) : undefined,
    // referral_bonus-specific (Batch 8)
    details,
    // Stage 55: typed in by a Super Admin in assist mode (with the client's support key). Shown wherever the transaction is listed.
    recordedBySupport: !!row.recorded_by_admin_id,
    recordedByAdminName: row.recorded_by_admin_id ? (row.details?.recordedByAdminName || 'Support') : undefined,
    date: row.created_at,

    // ---- Compatibility aliases for the frontend's original field
    // names. The local transaction objects this API replaced used
    // different names than the backend's cleaner generic schema
    // (method/chain instead of depositMethod/withdrawalMethod, etc).
    // Rather than edit every screen that reads them, they're emitted
    // here, once, alongside the real fields — so nothing silently
    // renders blank. New code should prefer the generic names above.
    depositMethod: row.type === 'deposit' || row.type === 'fee_payment' ? row.method : undefined,
    depositChain: row.type === 'deposit' || row.type === 'fee_payment' ? row.chain : undefined,
    depositReference: row.type === 'deposit' || row.type === 'fee_payment' ? row.note : undefined,
    withdrawalMethod: row.type === 'withdrawal' ? row.method : undefined,
    withdrawalChain: row.type === 'withdrawal' ? row.chain : undefined,
    sessionId: row.linked_session_id,
    reviewedByAdminName: row.reviewed_by_name,
    reviewedByAdminId: row.reviewed_by,
    executedByAdminName: row.charged_by_name,
    campaignId: row.details?.campaignId,
    campaignName: row.details?.campaignName,
    referredUserId: row.details?.referredUserId,
    referredUserName: row.details?.referredUserName
  }
}

// Create a deposit/withdrawal/fee-payment request. Always starts
// 'pending' — nothing here can ever set status to 'approved' directly,
// same "balances calculated from transaction records, never
// hand-edited" guarantee the frontend enforces, now enforced
// server-side where a client genuinely can't bypass it by editing JS.
router.post('/', requireAuth, idempotent(), requireOtp((req) => (req.body?.type === 'withdrawal' ? 'withdrawal' : req.body?.type === 'deposit' ? 'deposit' : null)), async (req, res) => {
  const { type, amount, method, chain, note } = req.body || {}
  if (!ALLOWED_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid transaction type.' })
  const numAmount = Number(amount)
  if (!Number.isFinite(numAmount) || numAmount <= 0) return res.status(400).json({ error: 'Amount must be a positive number.' })

  // `note` is the client's own payment reference for a deposit (a
  // tx hash, a bank reference) — what an admin matches against on the
  // receiving side. Trimmed and length-capped: it's free text from a
  // client, so it never gets to be arbitrarily large.
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null

  // The rules (limits, KYC, fee lock, wallet binding, balance) are checked
  // here on the server — see utils/transactionRules.js. The per-user lock
  // makes check + insert one step, so two simultaneous withdrawal requests
  // can't both squeeze past the balance check.
  const settings = await loadRuleSettings()
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    await db.query('SELECT pg_advisory_xact_lock($1)', [req.user.id])
    let pendingWithdrawals = 0
    if (type === 'withdrawal') {
      const { rows: pend } = await db.query("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending'", [req.user.id])
      pendingWithdrawals = Number(pend[0].total)
    }
    const checked = await checkTransactionRequest(req.user, { type, amount: numAmount, method, chain }, settings, pendingWithdrawals)
    if (checked.error) {
      await db.query('ROLLBACK')
      return res.status(400).json({ error: checked.error })
    }
    // Deposit bonuses (Stage 41): the offer the client is eligible for RIGHT NOW is written onto the deposit, so
    // approval pays exactly what was offered, even if the rules change in between. Withdrawals carry nothing.
    const offers = type === 'deposit' ? snapshotOffers(await listOffers(db, req.user, numAmount, { lock: true })) : []
    // Assist mode (Stage 55): a Super Admin typing this in for the client. Remember who, so a DIFFERENT admin has to
    // approve it, and so the approver can see it was not the client's own request.
    const assistAdmin = req.viewAs?.mode === 'assist' ? req.viewAs.admin : null
    const detailsJson = { ...(offers.length ? { bonusOffers: offers } : {}), ...(assistAdmin ? { recordedByAdminName: assistAdmin.name } : {}) }
    const { rows } = await db.query(
      `INSERT INTO transactions (user_id, type, amount, method, chain, note, details, recorded_by_admin_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [req.user.id, type, numAmount.toFixed(2), checked.method, checked.chain, cleanNote, JSON.stringify(detailsJson), assistAdmin?.id ?? null]
    )
    await db.query('COMMIT')
    if (assistAdmin) {
      // Credited to the admin (utils/auditLog.js swaps the actor in assist mode) and says it was for the client.
      await logAudit({
        action: type === 'deposit' ? 'deposit_recorded_by_support' : 'withdrawal_requested_by_support',
        actor: req.user,
        targetUserId: req.user.id,
        targetUserName: req.user.name,
        details: { transactionId: rows[0].id, amount: numAmount, method: checked.method, chain: checked.chain, note: cleanNote }
      })
    }
    if (!assistAdmin) {
      // Stage 60: the client's own request is recorded in the audit log too (assist visits already log theirs above).
      // The withdrawal address is deliberately not copied here; it lives on the transaction itself.
      await logAudit({
        action: type === 'deposit' ? 'deposit_requested' : 'withdrawal_requested',
        actor: req.user,
        targetUserId: req.user.id,
        targetUserName: req.user.name,
        details: { transactionId: rows[0].id, ref: rows[0].ref || null, amount: numAmount, method: checked.method, chain: checked.chain }
      })
    }
    res.status(201).json({ transaction: publicTx(rows[0]) })
    autoTransactionEmail(rows[0], 'received')
    notifyAdmins('finance', 'admin_request', `New ${type} request`, `${req.user.name} requested a ${type} of $${numAmount.toFixed(2)}.`, { transactionId: rows[0].id, userId: req.user.id })
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
})

router.get('/mine', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `${TX_SELECT} WHERE t.user_id = $1 ORDER BY t.created_at DESC`,
    [req.user.id]
  )
  res.json({ transactions: rows.map((r) => publicTx(r)) })
})

// Admin, everyone's transactions (or one client's with ?userId=) —
// what the admin dashboard's platform-wide totals/trends and a
// client detail page's full history both need, neither of which is
// "my own" or "pending". Deliberately role==='admin' broadly rather
// than gated to a specific permission — viewing platform totals
// isn't a money-moving action the way approving one is, matching the
// project's own "shared pages show role-broad data, individual
// actions are tier-gated" pattern (see principles-and-architecture).
router.get('/', requireAuth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized.' })
  const { userId } = req.query
  const { rows } = userId
    ? await pool.query(`${TX_SELECT} WHERE t.user_id = $1 ORDER BY t.created_at DESC`, [userId])
    : await pool.query(`${TX_SELECT} ORDER BY t.created_at DESC`)
  res.json({ transactions: rows.map((r) => publicTx(r, true)) })
})

// Client self-report: "I've sent this, here's my proof" — see
// sql/002_transactions.sql's comment on why status never changes here.
router.post('/:id/proof', requireAuth, idempotent(), async (req, res) => {
  // Stage 60: proof is a screenshot, a transaction ID (the hash or bank reference), or both. At least one is needed.
  const shots = req.body?.screenshots == null ? [] : req.body.screenshots
  const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim().slice(0, 500) : ''
  if (!Array.isArray(shots)) return res.status(400).json({ error: 'Attach up to 10 image files (JPG or PNG), each under about 2 MB.' })
  if (shots.length === 0 && !reference) {
    return res.status(400).json({ error: 'Add a screenshot or the transaction ID.' })
  }
  // Stored as-is, so cap the count and size and accept only real image data (no scripts, no links).
  if (shots.length > 10 || shots.some((shot) => typeof shot !== 'string' || shot.length > 3_000_000 || !/^data:image\/(png|jpe?g|webp|gif|heic|heif);base64,[A-Za-z0-9+/=]+$/.test(shot))) {
    return res.status(400).json({ error: 'Attach up to 10 image files (JPG or PNG), each under about 2 MB.' })
  }
  const screenshots = shots

  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id])
  const tx = rows[0]
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' })
  if (tx.user_id !== req.user.id) return res.status(403).json({ error: 'You can only submit proof for your own request.' })
  if (!['deposit', 'fee_payment'].includes(tx.type)) return res.status(400).json({ error: 'Proof can only be submitted for a deposit or fee payment.' })
  if (tx.status !== 'pending') return res.status(400).json({ error: 'This request has already been reviewed.' })

  const { rows: updated } = await pool.query(
    `UPDATE transactions
     SET client_confirmed = true, client_proof_evidence = $1, client_confirmed_at = now(), note = COALESCE($3, note)
     WHERE id = $2 AND status = 'pending' RETURNING *`,
    [JSON.stringify(screenshots), tx.id, reference || null]
  )
  if (updated.length === 0) return res.status(400).json({ error: 'This request has already been reviewed.' })
  await logAudit({
    action: 'deposit_proof_submitted',
    actor: req.user,
    targetUserId: req.user.id,
    targetUserName: req.user.name,
    details: { transactionId: tx.id, type: tx.type, screenshotCount: screenshots.length, referenceAdded: !!reference }
  })
  // Stage 60: the finance team hears that this request is now ready to review.
  notifyAdmins('finance', 'admin_request', 'Proof added', `${req.user.name} added proof for a ${tx.type === 'fee_payment' ? 'fee payment' : 'deposit'} of $${Number(tx.amount).toFixed(2)}.`, { transactionId: tx.id, userId: req.user.id })
  res.json({ transaction: publicTx(updated[0]) })
})

// Screenshots for ONE transaction, loaded only when someone opens it.
// Owner, or staff with the finance permission.
router.get('/:id/evidence', requireAuth, async (req, res) => {
  const { rows } = await pool.query('SELECT user_id, client_proof_evidence, correction_evidence FROM transactions WHERE id = $1', [req.params.id])
  const tx = rows[0]
  // Someone else's transaction answers exactly like one that does not exist (Stage 48):
  // a client can never learn whether an id they were not given is real.
  if (!tx || (tx.user_id !== req.user.id && !(req.user.role === 'admin' && hasPermission(req.user, 'finance')))) {
    return res.status(404).json({ error: 'Transaction not found.' })
  }
  res.set('Cache-Control', 'private, max-age=300')
  res.json({ proof: tx.client_proof_evidence || [], correction: tx.correction_evidence || [] })
})

// Admin: pending queue, joined with the client's name/uid so the
// admin doesn't need a second request per row.
router.get('/pending', requireAuth, requirePermission('finance'), async (req, res) => {
  const { rows } = await pool.query(
    `${TX_SELECT} WHERE t.status = 'pending' ORDER BY t.created_at ASC`
  )
  res.json({ transactions: rows.map((r) => ({ ...publicTx(r, true), userUid: r.user_uid })) })
})

// Stage 61: for each pending withdrawal, what that client can actually withdraw right now (the balance can change between
// the request and the review). Small on purpose (no screenshots), so the review queue can ask for it on every refresh.
router.get('/pending-context', requireAuth, requirePermission('finance'), async (req, res) => {
  const { rows } = await pool.query("SELECT id, user_id FROM transactions WHERE status = 'pending' AND type = 'withdrawal' ORDER BY created_at ASC LIMIT 200")
  const items = []
  for (const r of rows) {
    const w = await getWithdrawableBalance(r.user_id)
    items.push({ id: r.id, clientWithdrawable: Math.max(0, Number(Number(w.withdrawable).toFixed(2))), clientLocked: Number(Number(w.locked || 0).toFixed(2)) })
  }
  res.json({ items })
})

// The whole of "approve a pending transaction", shared by the route below and by Stage 42's support actions
// (routes/supportActions.js) so there is ONE approval path, not two copies that could drift apart.
// Returns { transaction } on success or { status, error } when it can't be approved; never touches req/res.
// `via` (optional) is written to the audit entry, e.g. { supportActionId, caseRef } when a support case caused it.
export async function approveTransaction(txId, actor, via = null) {
  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [txId])
  const tx = rows[0]
  if (!tx) return { status: 404, error: 'Transaction not found.' }
  if (tx.status !== 'pending') return { status: 400, error: 'This request has already been reviewed.' }

  // Two people for anything typed in for a client (Stage 55): the admin who recorded a request in assist mode cannot
  // also approve it. (A one-person business can switch this off with ASSIST_ALLOW_SELF_APPROVAL=1; see the README.)
  if (tx.recorded_by_admin_id && tx.recorded_by_admin_id === actor.id && process.env.ASSIST_ALLOW_SELF_APPROVAL !== '1') {
    return { status: 403, error: 'You recorded this request for the client, so a different admin must approve it. Ask another Finance admin.' }
  }

  // Stage 61: the extra profit above a tier's payout limit is only released once the release fee tied to that session
  // has been paid (the screens already refused this; now the server does too, so a direct call cannot skip it). A
  // support action (`via`) is a separate, two-person, audited override and is not blocked here.
  if (tx.type === 'capped_profit_release' && !via) {
    const { rows: paid } = await pool.query(
      `SELECT 1 FROM transactions WHERE type = 'fee' AND linked_session_id = $1 AND fee_status = 'paid' LIMIT 1`, [tx.linked_session_id])
    if (!tx.linked_session_id || paid.length === 0) {
      return { status: 400, error: 'The release fee for this session has not been paid yet. Charge it (or wait for the client to pay it) before releasing the extra profit.' }
    }
  }

  // Stage 62: a withdrawal is only confirmed AFTER it was marked as sent (the payout proof / reference is in and the
  // client has been told it is processing). The support-action path (`via`) is its own two-person, audited route.
  if (tx.type === 'withdrawal' && !via && !tx.details?.sent) {
    return { status: 400, error: 'Mark this withdrawal as sent first (add the payout reference), then confirm it once it has gone through.' }
  }

  // A withdrawal was checked when it was requested, but the balance can
  // change before an admin reviews it (e.g. the client started a session).
  // Approving it now must not take the client below zero.
  if (tx.type === 'withdrawal') {
    const { withdrawable, locked } = await getWithdrawableBalance(tx.user_id)
    if (Number(tx.amount) > withdrawable + 1e-9) {
      const lockNote = locked > 0 ? ` ($${locked.toFixed(2)} of their bonus is still locked)` : ''
      return { status: 400, error: `This client's withdrawable balance is now $${Math.max(0, withdrawable).toFixed(2)}${lockNote}, which is less than this $${Number(tx.amount).toFixed(2)} withdrawal. Reject it, or ask the client to resubmit.` }
    }
  }

  const { rows: updated } = await pool.query(
    `UPDATE transactions SET status = 'approved', reviewed_by = $1, reviewed_at = now()
     WHERE id = $2 RETURNING *`,
    [actor.id, tx.id]
  )

  // fee_payment approval doesn't just flip its own status — it has
  // to apply the allocation that was locked in at submission time
  // (see utils/fees.js's allocateAgainstOutstandingFees) to each
  // fee's amount_paid, flip any fee that reaches zero owed to
  // 'paid', and turn genuine spillover into a real separate deposit.
  // Mirrors approveTransaction()'s fee_payment branch in
  // AppContext.jsx — the fee_payment transaction itself never
  // touches main balance, it's entirely absorbed here.
  if (tx.type === 'fee_payment') {
    for (const allocation of tx.fee_allocations || []) {
      const { rows: feeRows } = await pool.query("SELECT * FROM transactions WHERE id = $1 AND type = 'fee'", [allocation.feeId])
      const fee = feeRows[0]
      if (!fee) continue
      const newAmountPaid = Number(fee.amount_paid || 0) + Number(allocation.amount)
      const stillOwed = feeOwedAmount({ ...fee, amount_paid: newAmountPaid })
      await pool.query(
        'UPDATE transactions SET amount_paid = $1, fee_status = $2 WHERE id = $3',
        [newAmountPaid, stillOwed <= 0 ? 'paid' : 'outstanding', fee.id]
      )
    }
    if (Number(tx.spillover_amount) > 0) {
      await pool.query(
        `INSERT INTO transactions (user_id, type, amount, status, note)
         VALUES ($1, 'deposit', $2, 'approved', 'Excess from fee payment')`,
        [tx.user_id, tx.spillover_amount]
      )
    }
  }

  const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
  await logAudit({
    action: `${tx.type}_approved`,
    actor,
    targetUserId: tx.user_id,
    targetUserName: targetUser[0]?.name,
    details: { transactionId: tx.id, amount: Number(tx.amount), ...(via ? { via } : {}) }
  })

  // Mirrors approveTransaction()'s per-type notify() calls in
  // AppContext.jsx — real events, so the client actually finds out,
  // not just an audit trail only admins can see.
  if (tx.type === 'deposit' || tx.type === 'withdrawal') {
    await notify(tx.user_id, `${tx.type}_approved`, `${tx.type === 'deposit' ? 'Deposit' : 'Withdrawal'} approved`, `Your ${tx.type} of $${Number(tx.amount).toFixed(2)} was approved.`, { transactionId: tx.id, amount: Number(tx.amount) })
  } else if (tx.type === 'fee_payment') {
    const covered = Number(tx.amount) - Number(tx.spillover_amount || 0)
    const message = Number(tx.spillover_amount) > 0
      ? `Your payment of $${Number(tx.amount).toFixed(2)} cleared your Fee Balance ($${covered.toFixed(2)}) and the remaining $${Number(tx.spillover_amount).toFixed(2)} was added to your balance.`
      : `Your payment of $${Number(tx.amount).toFixed(2)} was applied to your Fee Balance.`
    await notify(tx.user_id, 'fee_paid', 'Fee payment approved', message, { transactionId: tx.id, amount: Number(tx.amount) })
  } else if (tx.type === 'session_settlement') {
    await notify(tx.user_id, 'session_settlement_certified', Number(tx.amount) >= 0 ? 'Session profit certified' : 'Session loss certified', `Your session result of ${Number(tx.amount) >= 0 ? '+' : ''}$${Number(tx.amount).toFixed(2)} was certified and moved to your main balance.`, { transactionId: tx.id, amount: Number(tx.amount) })
  } else if (tx.type === 'capped_profit_release') {
    await notify(tx.user_id, 'capped_profit_released', 'Pending profit released', `The extra $${Number(tx.amount).toFixed(2)} held above your tier cap was approved and added to your balance.`, { transactionId: tx.id, amount: Number(tx.amount) })
  }

  // Referral bonus — ONLY on a genuine deposit approval, and ONLY on
  // that depositor's very first approved deposit ever (see
  // isFirstApprovedDeposit). Pays out instantly and automatically
  // once a campaign is live — no separate approval step needed,
  // since the qualifying deposit already went through one. Mirrors
  // approveTransaction()'s referral block in AppContext.jsx.
  if (tx.type === 'deposit') {
    const { rows: depositorRows } = await pool.query('SELECT referred_by FROM users WHERE id = $1', [tx.user_id])
    const referredBy = depositorRows[0]?.referred_by
    if (referredBy) {
      const campaign = await getActiveReferralCampaign()
      const { rows: alreadyPaid } = await pool.query(
        "SELECT 1 FROM transactions WHERE type = 'referral_bonus' AND details->>'referredUserId' = $1 LIMIT 1",
        [String(tx.user_id)]
      )
      const firstDeposit = campaign ? await isFirstApprovedDeposit(tx.user_id, tx.id) : false
      if (campaign && alreadyPaid.length === 0 && firstDeposit) {
        const { rows: depositor } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
        await pool.query(
          `INSERT INTO transactions (user_id, type, amount, status, note, details)
           VALUES ($1, 'referral_bonus', $2, 'approved', $3, $4)`,
          [
            referredBy,
            campaign.bonus_amount,
            `Referral bonus — ${campaign.name}`,
            JSON.stringify({ campaignId: campaign.id, campaignName: campaign.name, referredUserId: tx.user_id, referredUserName: depositor[0]?.name })
          ]
        )
        await notify(
          referredBy,
          'referral_bonus',
          'Referral bonus earned!',
          `${depositor[0]?.name} made their first deposit — you earned a $${Number(campaign.bonus_amount).toFixed(2)} bonus from the "${campaign.name}" campaign.`,
          { amount: Number(campaign.bonus_amount), campaignId: campaign.id, referredUserId: tx.user_id }
        )
      }
    }
  }

  // Deposit bonus (Stage 41): pays the bonus the client was offered when they submitted this deposit — the bigger
  // of the first-deposit bonus and any event bonus — as its own approved record. Never throws; see utils/depositBonuses.js.
  if (tx.type === 'deposit') await grantDepositBonus(updated[0], actor)

  autoTransactionEmail(updated[0], 'approved')
  return { transaction: updated[0] }
}

router.post('/:id/approve', requireAuth, requirePermission('finance'), async (req, res) => {
  const result = await approveTransaction(req.params.id, req.user)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json({ transaction: publicTx(result.transaction, true) })
})

export async function rejectTransaction(txId, actor, reason = null, via = null) {
  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [txId])
  const tx = rows[0]
  if (!tx) return { status: 404, error: 'Transaction not found.' }
  if (tx.status !== 'pending') return { status: 400, error: 'This request has already been reviewed.' }
  // Stage 62: a payout that was marked as sent cannot be declined by a slip of the finger. If it was NOT really sent,
  // take the "sent" mark back first (that asks for a reason and tells the client), then decline.
  if (tx.type === 'withdrawal' && tx.details?.sent && !via && actor?.id) {
    return { status: 400, error: 'This withdrawal is marked as sent. If it was not really sent, take the "sent" mark back first, then decline it.' }
  }

  const { rows: updated } = await pool.query(
    `UPDATE transactions SET status = 'rejected', reviewed_by = $1, reviewed_at = now()
     WHERE id = $2 RETURNING *`,
    [actor.id, tx.id]
  )
  const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
  await logAudit({
    action: `${tx.type}_rejected`,
    actor,
    targetUserId: tx.user_id,
    targetUserName: targetUser[0]?.name,
    details: { transactionId: tx.id, amount: Number(tx.amount), reason: reason || null, ...(via ? { via } : {}) }
  })
  autoTransactionEmail(updated[0], 'rejected')
  return { transaction: updated[0] }
}

router.post('/:id/reject', requireAuth, requirePermission('finance'), async (req, res) => {
  const result = await rejectTransaction(req.params.id, req.user, req.body?.reason)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json({ transaction: publicTx(result.transaction, true) })
})

// ---------------------------------------------------------------------------------------------------------------------
// Stage 62: the formal flow. awaiting proof -> processing -> successful.
//   * Deposit / fee payment: "processing" starts when the CLIENT submits proof (already recorded: client_confirmed).
//   * Withdrawal: "processing" starts when an ADMIN marks it as sent (with the payout reference). Mark-as-sent does not
//     move money; the balance only changes when an admin confirms it (approve), which needs the sent mark first.
//   * Status message: while a request is pending the admin can post a formal line the client sees on that transaction,
//     for example "Awaiting blockchain confirmation 2/16". It is free text with an optional counter, kept as a short log.
// Nothing here is a new database status, so balances still come only from approved rows.
// ---------------------------------------------------------------------------------------------------------------------
const TX_LABEL = { deposit: 'deposit', withdrawal: 'withdrawal', fee_payment: 'fee payment' }

router.post('/:id/progress', requireAuth, requirePermission('finance'), async (req, res) => {
  const { clear } = req.body || {}
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : ''
  const hasCounter = req.body?.current != null || req.body?.total != null
  const current = req.body?.current != null ? Number(req.body.current) : null
  const total = req.body?.total != null ? Number(req.body.total) : null
  if (!clear) {
    if (label.length < 3 || label.length > 120) return res.status(400).json({ error: 'Write the status message (3–120 characters).' })
    if (hasCounter) {
      if (!Number.isInteger(current) || !Number.isInteger(total) || total < 1 || total > 1000 || current < 0 || current > total) {
        return res.status(400).json({ error: 'The counter needs two whole numbers, for example 2 of 16 (the first cannot be more than the second).' })
      }
    }
  }
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const { rows: first } = await db.query('SELECT user_id FROM transactions WHERE id = $1', [req.params.id])
    if (!first[0]) { await db.query('ROLLBACK'); return res.status(404).json({ error: 'Transaction not found.' }) }
    await db.query('SELECT pg_advisory_xact_lock($1)', [first[0].user_id])
    const { rows } = await db.query('SELECT * FROM transactions WHERE id = $1 FOR UPDATE', [req.params.id])
    const tx = rows[0]
    if (!LIFECYCLE_TYPES.includes(tx.type)) { await db.query('ROLLBACK'); return res.status(400).json({ error: 'Status messages are for deposits, withdrawals and fee payments.' }) }
    if (tx.status !== 'pending') { await db.query('ROLLBACK'); return res.status(400).json({ error: 'This request has already been decided, so its status message can no longer change.' }) }
    const details = { ...(tx.details || {}) }
    const log = Array.isArray(details.progressLog) ? details.progressLog : []
    const now = new Date().toISOString()
    if (clear) {
      if (!details.progress) { await db.query('ROLLBACK'); return res.status(400).json({ error: 'There is no status message to remove.' }) }
      delete details.progress
      log.push({ at: now, cleared: true, byName: req.user.name || null })
    } else {
      details.progress = { label, current: hasCounter ? current : null, total: hasCounter ? total : null, updatedAt: now, updatedById: req.user.id, updatedByName: req.user.name || null }
      log.push({ at: now, label, current: hasCounter ? current : null, total: hasCounter ? total : null, byName: req.user.name || null })
    }
    details.progressLog = log.filter((x) => !x.cleared).slice(-30)
    const { rows: updated } = await db.query('UPDATE transactions SET details = $2::jsonb WHERE id = $1 RETURNING *', [tx.id, JSON.stringify(details)])
    await db.query('COMMIT')

    const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
    await logAudit({
      action: `${tx.type}_progress_${clear ? 'cleared' : 'updated'}`,
      actor: req.user,
      targetUserId: tx.user_id,
      targetUserName: targetUser[0]?.name,
      details: { transactionId: tx.id, amount: Number(tx.amount), ...(clear ? {} : { label, current: hasCounter ? current : null, total: hasCounter ? total : null }) }
    })
    if (!clear && req.body?.notifyClient === true) {
      const counter = hasCounter ? ` (${current}/${total})` : ''
      await notify(tx.user_id, 'transaction_progress', `Update on your ${TX_LABEL[tx.type]}`, `${label}${counter}`, { transactionId: tx.id })
    }
    res.json({ transaction: publicTx(updated[0], true) })
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
})

// A withdrawal has been sent out: the payout proof (the network reference / transaction hash, and an optional note) is
// recorded and the request moves from "awaiting payout" to "processing". The client is told. No money moves here.
router.post('/:id/mark-sent', requireAuth, requirePermission('finance'), async (req, res) => {
  const undo = req.body?.undo === true
  const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : ''
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : ''
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
  if (!undo) {
    if (reference.length > 200) return res.status(400).json({ error: 'The payout reference is too long (200 characters at most).' })
    if (note.length > 300) return res.status(400).json({ error: 'The note is too long (300 characters at most).' })
  } else if (reason.length < 5 || reason.length > 300) {
    return res.status(400).json({ error: 'Give a reason (5–300 characters) for taking the "sent" mark back.' })
  }
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const { rows: first } = await db.query('SELECT user_id FROM transactions WHERE id = $1', [req.params.id])
    if (!first[0]) { await db.query('ROLLBACK'); return res.status(404).json({ error: 'Transaction not found.' }) }
    await db.query('SELECT pg_advisory_xact_lock($1)', [first[0].user_id])
    const { rows } = await db.query('SELECT * FROM transactions WHERE id = $1 FOR UPDATE', [req.params.id])
    const tx = rows[0]
    if (tx.type !== 'withdrawal') { await db.query('ROLLBACK'); return res.status(400).json({ error: 'Only a withdrawal is marked as sent.' }) }
    if (tx.status !== 'pending') { await db.query('ROLLBACK'); return res.status(400).json({ error: 'This withdrawal has already been decided.' }) }
    const details = { ...(tx.details || {}) }
    const now = new Date().toISOString()
    if (undo) {
      if (!details.sent) { await db.query('ROLLBACK'); return res.status(400).json({ error: 'This withdrawal is not marked as sent.' }) }
      details.sentHistory = [...(Array.isArray(details.sentHistory) ? details.sentHistory : []), { ...details.sent, undoneAt: now, undoneByName: req.user.name || null, undoReason: reason }].slice(-10)
      delete details.sent
    } else {
      if (details.sent) { await db.query('ROLLBACK'); return res.status(400).json({ error: 'This withdrawal is already marked as sent.' }) }
      // The balance can change before an admin sends the money (e.g. the client started a session): check BEFORE the
      // money goes out, not after, otherwise the confirmation would fail on money that has already left.
      const { withdrawable, locked } = await getWithdrawableBalance(tx.user_id)
      if (Number(tx.amount) > withdrawable + 1e-9) {
        await db.query('ROLLBACK')
        const lockNote = locked > 0 ? ` ($${locked.toFixed(2)} of their bonus is still locked)` : ''
        return res.status(400).json({ error: `This client's withdrawable balance is now $${Math.max(0, withdrawable).toFixed(2)}${lockNote}, less than this $${Number(tx.amount).toFixed(2)} withdrawal. Do not send it. Decline it, or ask the client to resubmit.` })
      }
      details.sent = { at: now, byId: req.user.id, byName: req.user.name || null, reference: reference || null, note: note || null }
    }
    const { rows: updated } = await db.query('UPDATE transactions SET details = $2::jsonb WHERE id = $1 RETURNING *', [tx.id, JSON.stringify(details)])
    await db.query('COMMIT')

    const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
    await logAudit({
      action: undo ? 'withdrawal_sent_undone' : 'withdrawal_marked_sent',
      actor: req.user,
      targetUserId: tx.user_id,
      targetUserName: targetUser[0]?.name,
      details: { transactionId: tx.id, amount: Number(tx.amount), ...(undo ? { reason } : { reference: reference || null, note: note || null }) }
    })
    if (undo) {
      await notify(tx.user_id, 'transaction_progress', 'Update on your withdrawal', 'Your withdrawal is back to being prepared. We will tell you when it has been sent.', { transactionId: tx.id })
    } else {
      await notify(tx.user_id, 'withdrawal_sent', 'Your withdrawal has been sent', `Your withdrawal of $${Number(tx.amount).toFixed(2)} was sent and is now processing. We will confirm once it has completed.${reference ? ` Reference: ${reference}` : ''}`, { transactionId: tx.id, amount: Number(tx.amount) })
    }
    res.json({ transaction: publicTx(updated[0], true) })
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
})

// Stage 61: take a DECLINED request back to "pending" (an admin declined it by mistake and noticed before the client
// opened a support case). The record is never edited behind anyone's back: it goes rejected -> pending, the reviewer is
// cleared so a fresh decision is needed, a reason is required, and the reopen is kept both in the audit log and on the
// request itself (details.reopens), so "who declined it, who reopened it, why" is always visible. Nothing here moves
// money: balances still come only from APPROVED records, so a reopened request changes nothing until it is approved.
// Only requests that were declined by a person can come back; anything already approved, reversed or corrected is a
// different, existing path.
export const REOPENABLE_TYPES = ['deposit', 'withdrawal', 'fee_payment', 'session_settlement', 'capped_profit_release']

export async function reopenTransaction(txId, actor, reason) {
  const cleanReason = typeof reason === 'string' ? reason.trim() : ''
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    return { status: 400, error: 'Give a reason (5–500 characters) for reopening this request.' }
  }
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const { rows: first } = await db.query('SELECT user_id FROM transactions WHERE id = $1', [txId])
    if (!first[0]) { await db.query('ROLLBACK'); return { status: 404, error: 'Transaction not found.' } }
    // Same per-client lock the other money routes use, so a reopen can't slip between another request's balance check and its insert.
    await db.query('SELECT pg_advisory_xact_lock($1)', [first[0].user_id])
    const { rows } = await db.query('SELECT * FROM transactions WHERE id = $1 FOR UPDATE', [txId])
    const tx = rows[0]
    if (!REOPENABLE_TYPES.includes(tx.type)) { await db.query('ROLLBACK'); return { status: 400, error: 'This kind of record cannot be reopened.' } }
    if (tx.status !== 'rejected') { await db.query('ROLLBACK'); return { status: 400, error: tx.status === 'pending' ? 'This request is already waiting for review.' : 'Only a declined request can be reopened.' } }

    // A request that was declined and then re-sent by the client must not end up approved twice.
    if (tx.type === 'deposit' || tx.type === 'fee_payment') {
      const ref = (tx.note || '').trim()
      if (ref) {
        const { rows: dupe } = await db.query(
          "SELECT 1 FROM transactions WHERE user_id = $1 AND type = $2 AND id <> $3 AND status IN ('pending', 'approved') AND lower(btrim(note)) = lower($4) LIMIT 1",
          [tx.user_id, tx.type, tx.id, ref]
        )
        if (dupe.length) { await db.query('ROLLBACK'); return { status: 400, error: 'The client has since sent another request with the same reference that is waiting or already approved, so this one cannot be reopened.' } }
      }
    }
    if ((tx.type === 'session_settlement' || tx.type === 'capped_profit_release') && tx.linked_session_id) {
      const { rows: dupe } = await db.query(
        "SELECT 1 FROM transactions WHERE type = $1 AND linked_session_id = $2 AND id <> $3 AND status IN ('pending', 'approved') LIMIT 1",
        [tx.type, tx.linked_session_id, tx.id]
      )
      if (dupe.length) { await db.query('ROLLBACK'); return { status: 400, error: 'This session already has another entry of this kind waiting or approved, so this one cannot be reopened.' } }
    }
    if (tx.type === 'withdrawal') {
      const { withdrawable, locked } = await getWithdrawableBalance(tx.user_id)
      const { rows: pend } = await db.query("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending' AND id <> $2", [tx.user_id, tx.id])
      const free = withdrawable - Number(pend[0].total)
      if (Number(tx.amount) > free + 1e-9) {
        await db.query('ROLLBACK')
        const lockNote = locked > 0 ? ` ($${locked.toFixed(2)} of their bonus is still locked)` : ''
        return { status: 400, error: `This client can only withdraw $${Math.max(0, free).toFixed(2)} right now${lockNote}, less than this $${Number(tx.amount).toFixed(2)} withdrawal, so it cannot be reopened. Ask the client to send a new request.` }
      }
    }

    const previous = {
      declinedAt: tx.reviewed_at,
      declinedBy: tx.reviewed_by
    }
    const history = Array.isArray(tx.details?.reopens) ? tx.details.reopens : []
    const entry = { at: new Date().toISOString(), byId: actor.id, byName: actor.name || null, reason: cleanReason, declinedAt: previous.declinedAt, declinedById: previous.declinedBy }
    const { rows: updated } = await db.query(
      `UPDATE transactions
          SET status = 'pending', reviewed_by = NULL, reviewed_at = NULL,
              details = COALESCE(details, '{}'::jsonb) || jsonb_build_object('reopens', $2::jsonb)
        WHERE id = $1 AND status = 'rejected' RETURNING *`,
      [tx.id, JSON.stringify([...history, entry].slice(-10))]
    )
    if (!updated[0]) { await db.query('ROLLBACK'); return { status: 400, error: 'This request was changed by someone else. Refresh and look again.' } }
    await db.query('COMMIT')

    const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
    await logAudit({
      action: `${tx.type}_reopened`,
      actor,
      targetUserId: tx.user_id,
      targetUserName: targetUser[0]?.name,
      details: { transactionId: tx.id, amount: Number(tx.amount), reason: cleanReason, previousStatus: 'rejected', declinedAt: previous.declinedAt, declinedBy: previous.declinedBy, ...(tx.linked_session_id ? { sessionId: tx.linked_session_id } : {}) }
    })
    const label = tx.type === 'session_settlement' ? 'session result' : tx.type === 'capped_profit_release' ? 'held profit release' : tx.type.replace(/_/g, ' ')
    await notify(
      tx.user_id,
      'request_reopened',
      'Your request is back under review',
      `Your ${label} of $${Number(tx.amount).toFixed(2)} was declined, and has now been put back in the review queue. You do not need to do anything.`,
      { transactionId: tx.id, ...(tx.linked_session_id ? { sessionId: tx.linked_session_id } : {}) }
    )
    notifyAdmins('finance', 'admin_request', 'Declined request reopened', `${actor.name || 'An admin'} reopened a declined ${label} of $${Number(tx.amount).toFixed(2)} for ${targetUser[0]?.name || 'a client'}.`, { transactionId: tx.id, userId: tx.user_id })
    return { transaction: updated[0] }
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
}

router.post('/:id/reopen', requireAuth, requirePermission('finance'), async (req, res) => {
  const result = await reopenTransaction(req.params.id, req.user, req.body?.reason)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json({ transaction: publicTx(result.transaction, true) })
})

// Admin: correct the amount actually received vs what was requested.
// Deposit/withdrawal only — see sql/004_transaction_corrections.sql's
// comment on why fee_payment correction waits for fee-pool
// allocation to exist. requested_amount is only set on the FIRST
// correction (COALESCE), same as the frontend's `tx.requestedAmount
// ?? tx.amount` — a transaction corrected twice keeps the original
// requested figure, not the first correction's figure.
router.post('/:id/correct', requireAuth, requirePermission('finance'), async (req, res) => {
  const { actualAmount, screenshots = [], note = '' } = req.body || {}
  const numAmount = Number(actualAmount)
  if (!Number.isFinite(numAmount) || numAmount <= 0) return res.status(400).json({ error: 'Enter the actual amount received.' })

  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id])
  const tx = rows[0]
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' })
  if (tx.status !== 'pending') return res.status(400).json({ error: 'Only a pending request can be corrected.' })
  if (!['deposit', 'withdrawal'].includes(tx.type)) {
    return res.status(400).json({ error: 'Fee payment correction is not available yet — it depends on fee-pool allocation, which is a separate unbuilt batch.' })
  }

  // Evidence is stored as-is in the database, so cap what an admin (or a
  // stolen admin session) can attach: a handful of images, each a sane size.
  if (!Array.isArray(screenshots) || screenshots.length > 10) {
    return res.status(400).json({ error: 'Attach at most 10 screenshots.' })
  }
  if (screenshots.some((shot) => typeof shot !== 'string' || shot.length > 3_000_000)) {
    return res.status(400).json({ error: 'Each screenshot must be an image under about 2 MB.' })
  }
  if (typeof note !== 'string' || note.length > 1000) {
    return res.status(400).json({ error: 'Note must be text up to 1000 characters.' })
  }

  // A corrected withdrawal must still be covered by the client's balance
  // (the approval step re-checks too, but this tells the admin right away).
  if (tx.type === 'withdrawal') {
    const { withdrawable: available } = await getWithdrawableBalance(tx.user_id)
    const { rows: others } = await pool.query(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = $1 AND type = 'withdrawal' AND status = 'pending' AND id <> $2",
      [tx.user_id, tx.id]
    )
    const free = available - Number(others[0].total)
    if (numAmount > free + 1e-9) {
      return res.status(400).json({ error: `That's more than this client can withdraw right now ($${Math.max(0, free).toFixed(2)} available after other pending withdrawals).` })
    }
  }

  const { rows: updated } = await pool.query(
    `UPDATE transactions
     SET requested_amount = COALESCE(requested_amount, amount),
         amount = $1,
         correction_evidence = $2,
         correction_note = $3,
         corrected_at = now()
     WHERE id = $4 RETURNING *`,
    [numAmount.toFixed(2), JSON.stringify(screenshots), note || null, tx.id]
  )
  const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
  await logAudit({
    action: 'transaction_amount_corrected',
    actor: req.user,
    targetUserId: tx.user_id,
    targetUserName: targetUser[0]?.name,
    details: {
      transactionId: tx.id,
      type: tx.type,
      requestedAmount: Number(updated[0].requested_amount),
      actualAmount: numAmount,
      note: note || undefined,
      screenshotCount: screenshots.length
    }
  })
  res.json({ transaction: publicTx(updated[0]) })
})

// Reverse an APPROVED deposit or withdrawal. The original is never edited
// or deleted: an offsetting 'reversal' entry (approved immediately, with the
// admin's name and a required reason) cancels its effect on the balance, and
// the database allows only one reversal per transaction.
//   - reversing a deposit takes the money back out, so it's refused if the
//     client no longer has that much available (they may have used it);
//   - reversing a withdrawal puts the money back.
// A bonus this deposit paid (first-deposit or event bonus, Stage 41) is reversed in the same step, as its own
// offsetting entry. Not reversed automatically: a referral bonus the deposit may have triggered (an admin can
// handle that separately).
router.post('/:id/reverse', requireAuth, requirePermission('finance'), async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
  if (reason.length < 5 || reason.length > 500) {
    return res.status(400).json({ error: 'Give a reason (5–500 characters) for the reversal.' })
  }
  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id])
  const tx = rows[0]
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' })
  if (!['deposit', 'withdrawal'].includes(tx.type)) return res.status(400).json({ error: 'Only deposits and withdrawals can be reversed.' })
  if (tx.status !== 'approved') return res.status(400).json({ error: 'Only an approved transaction can be reversed. A pending one can be rejected instead.' })

  const direction = tx.type === 'deposit' ? 'debit' : 'credit'
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    await db.query('SELECT pg_advisory_xact_lock($1)', [tx.user_id])
    const { rows: existing } = await db.query(
      "SELECT 1 FROM transactions WHERE type = 'reversal' AND details->>'reversesTransactionId' = $1",
      [String(tx.id)]
    )
    if (existing.length > 0) {
      await db.query('ROLLBACK')
      return res.status(400).json({ error: 'This transaction has already been reversed.' })
    }
    // Taking a deposit back also takes back the bonus it paid, so both must still be there to take.
    const bonuses = direction === 'debit' ? await linkedBonuses(db, tx.id) : []
    const bonusTotal = bonuses.reduce((sum, b) => sum + Math.round(Number(b.amount) * 100), 0) / 100
    if (direction === 'debit') {
      const { available } = await getAvailableBalance(tx.user_id)
      const needed = Number(tx.amount) + bonusTotal
      if (needed > available + 1e-9) {
        await db.query('ROLLBACK')
        const bonusNote = bonusTotal > 0 ? ` plus its $${bonusTotal.toFixed(2)} bonus` : ''
        return res.status(400).json({ error: `Can't reverse this deposit: the client only has $${Math.max(0, available).toFixed(2)} available (the rest is in running sessions or already spent), less than the $${Number(tx.amount).toFixed(2)} deposit${bonusNote}.` })
      }
    }
    const { rows: inserted } = await db.query(
      `INSERT INTO transactions (user_id, type, amount, status, note, reviewed_by, reviewed_at, details)
       VALUES ($1, 'reversal', $2, 'approved', $3, $4, now(), $5)
       ON CONFLICT DO NOTHING RETURNING *`,
      [
        tx.user_id,
        tx.amount,
        `Reversal of ${tx.type} ${tx.ref || encodeId(tx.id)} — ${reason}`,
        req.user.id,
        JSON.stringify({ reversesTransactionId: tx.id, originalType: tx.type, direction, reason })
      ]
    )
    if (inserted.length === 0) {
      await db.query('ROLLBACK')
      return res.status(400).json({ error: 'This transaction has already been reversed.' })
    }
    const reversedBonuses = direction === 'debit' ? await reverseLinkedBonuses(db, tx, req.user, reason) : []
    await db.query('COMMIT')

    const { rows: targetUser } = await pool.query('SELECT name FROM users WHERE id = $1', [tx.user_id])
    for (const rb of reversedBonuses) {
      await logAudit({
        action: 'transaction_reversed',
        actor: req.user,
        targetUserId: tx.user_id,
        targetUserName: targetUser[0]?.name,
        details: { transactionId: rb.bonus.id, reversalId: rb.reversal.id, type: rb.bonus.type, amount: Number(rb.bonus.amount), direction: 'debit', reason: rb.reversal.details.reason, linkedDepositId: tx.id }
      })
    }
    await logAudit({
      action: 'transaction_reversed',
      actor: req.user,
      targetUserId: tx.user_id,
      targetUserName: targetUser[0]?.name,
      details: { transactionId: tx.id, reversalId: inserted[0].id, type: tx.type, amount: Number(tx.amount), direction, reason }
    })
    await notify(
      tx.user_id,
      'transaction_reversed',
      `${tx.type === 'deposit' ? 'Deposit' : 'Withdrawal'} reversed`,
      `Your ${tx.type} of $${Number(tx.amount).toFixed(2)} was reversed${direction === 'credit' ? ' and the money returned to your balance' : ''}.${reversedBonuses.length ? ` The bonus it paid ($${(reversedBonuses.reduce((sum, rb) => sum + Math.round(Number(rb.bonus.amount) * 100), 0) / 100).toFixed(2)}) was removed too.` : ''} Reason: ${reason}`,
      { transactionId: tx.id, amount: Number(tx.amount) }
    )
    res.status(201).json({ transaction: publicTx(inserted[0]) })
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
})

// Client DISPUTE: "something is wrong with this transaction". Works on any of the client's
// own deposit/withdrawal/etc. records, whatever its status (for example a deposit that was
// rejected by mistake, or a payment that was sent but never credited). It opens a normal
// support case linked to the transaction, so support sees the reference, amount and status
// without asking. One open dispute per transaction: a second tap returns the existing case.
const DISPUTE_REASONS = {
  not_credited: 'The funds were sent but not credited',
  wrong_amount: 'The amount is wrong',
  rejected_wrongly: 'It was rejected but should not have been',
  delayed: 'It is taking too long',
  not_mine: 'I do not recognise this transaction',
  support_not_agreed: 'Support entered this and I did not agree to it',
  other: 'Something else'
}
router.post('/:id/dispute', requireAuth, async (req, res) => {
  const { reason, note } = req.body || {}
  if (!Object.keys(DISPUTE_REASONS).includes(reason)) return res.status(400).json({ error: 'Choose what is wrong with this transaction.' })
  const trimmedNote = String(note || '').trim().slice(0, 2000)
  if (reason === 'other' && !trimmedNote) return res.status(400).json({ error: 'Please describe the problem.' })

  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id])
  const tx = rows[0]
  if (!tx || tx.user_id !== req.user.id) return res.status(404).json({ error: 'Transaction not found.' })

  const { rows: open } = await pool.query(
    "SELECT id FROM support_cases WHERE related_transaction_id = $1 AND user_id = $2 AND subject LIKE 'Dispute%' AND status <> 'resolved' LIMIT 1",
    [tx.id, req.user.id]
  )
  if (open[0]) return res.status(409).json({ error: 'You already have an open dispute for this transaction.', caseId: open[0].id })

  const label = tx.ref || encodeId(tx.id)
  const { rows: caseRows } = await pool.query(
    `INSERT INTO support_cases (user_id, subject, category, related_transaction_id)
     VALUES ($1, $2, 'appeal', $3) RETURNING *`,
    [req.user.id, `Dispute — ${label}`, tx.id]
  )
  const newCase = caseRows[0]
  const body = [
    `Dispute on ${tx.type.replace(/_/g, ' ')} ${label}`,
    `Amount: $${Number(tx.amount).toFixed(2)} · Status: ${tx.status}`,
    `Problem: ${DISPUTE_REASONS[reason]}`,
    trimmedNote ? `Details: ${trimmedNote}` : null
  ].filter(Boolean).join('\n')
  await pool.query(
    `INSERT INTO support_messages (case_id, sender_id, sender_role, sender_name, body)
     VALUES ($1, $2, 'client', $3, $4)`,
    [newCase.id, req.user.id, req.user.name, body]
  )

  // A request that support typed in for the client and that is still waiting for review is cancelled the moment the
  // client disputes it, so it can never be approved by mistake. (Already-approved ones go to a person: see the case.)
  let cancelled = false
  if (tx.recorded_by_admin_id && tx.status === 'pending') {
    const r = await rejectTransaction(tx.id, { id: null, name: 'Client dispute (automatic)' }, 'Disputed by the client')
    cancelled = !r.error
  }
  await logAudit({
    action: 'transaction_disputed', actor: req.user, targetUserId: tx.user_id, targetUserName: req.user.name,
    details: { transactionId: tx.id, ref: tx.ref, reason, caseId: newCase.id, ...(tx.recorded_by_admin_id ? { recordedBySupport: true, cancelledPendingRequest: cancelled } : {}) }
  })
  notifyAdmins('support', 'admin_support', `Dispute from ${req.user.name}`, `${label}: ${DISPUTE_REASONS[reason]}`, { caseId: newCase.id, userId: req.user.id, transactionId: tx.id })
  res.status(201).json({ caseId: newCase.id })
})

// Client appeal on a corrected transaction. Now creates a real
// linked support case (support_cases/support_messages, added in
// Batch 5) — Batch 4 shipped this recording the appeal without a
// case, explicitly flagged as incomplete until Support Cases existed
// rather than faking the link. This closes that gap.
router.post('/:id/appeal', requireAuth, async (req, res) => {
  const { note } = req.body || {}
  const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1', [req.params.id])
  const tx = rows[0]
  if (!tx) return res.status(404).json({ error: 'Transaction not found.' })
  if (tx.user_id !== req.user.id) return res.status(403).json({ error: 'You can only appeal your own transactions.' })
  if (tx.requested_amount == null || Number(tx.requested_amount) === Number(tx.amount)) {
    return res.status(400).json({ error: 'Only a corrected transaction can be appealed.' })
  }
  if (tx.appealed) return res.status(400).json({ error: 'This transaction has already been appealed.' })

  const { rows: updated } = await pool.query(
    'UPDATE transactions SET appealed = true, appealed_at = now() WHERE id = $1 RETURNING *',
    [tx.id]
  )

  const requestedFmt = Number(tx.requested_amount).toFixed(2)
  const confirmedFmt = Number(tx.amount).toFixed(2)
  const trimmedNote = note?.trim()
  const caseBody = trimmedNote
    ? `I requested $${requestedFmt} but it was confirmed as $${confirmedFmt}. ${trimmedNote}`
    : `I requested $${requestedFmt} but it was confirmed as $${confirmedFmt}. Please review.`

  const { rows: caseRows } = await pool.query(
    `INSERT INTO support_cases (user_id, subject, category, related_transaction_id)
     VALUES ($1, $2, 'appeal', $3) RETURNING *`,
    [req.user.id, `Appeal — ${tx.ref ? 'Transaction ' + tx.ref : 'Transaction ' + encodeId(tx.id)}`, tx.id]
  )
  const newCase = caseRows[0]
  await pool.query(
    `INSERT INTO support_messages (case_id, sender_id, sender_role, sender_name, body)
     VALUES ($1, $2, 'client', $3, $4)`,
    [newCase.id, req.user.id, req.user.name, caseBody]
  )

  await logAudit({
    action: 'transaction_appealed',
    actor: req.user,
    targetUserId: tx.user_id,
    targetUserName: req.user.name,
    details: {
      transactionId: tx.id,
      requestedAmount: Number(tx.requested_amount),
      confirmedAmount: Number(tx.amount),
      note: trimmedNote || undefined,
      caseId: newCase.id
    }
  })
  res.json({ transaction: publicTx(updated[0]), caseId: newCase.id })
})

export default router

export { publicTx }
