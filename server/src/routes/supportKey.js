import { Router } from 'express'
import bcrypt from 'bcryptjs'
import rateLimit from 'express-rate-limit'
import { requireAuth } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { pool } from '../db.js'
import { createKey, keyStatus, revokeKey } from '../utils/supportKey.js'
import { endViewAs, endAssistVisitsFor } from '../utils/viewAs.js'
import { rejectTransaction } from './transactions.js'
import { notify, notifyAdmins } from '../utils/notifications.js'

// The client's side of the standing support access key (Stage 56). Only the client (never an admin) can switch it on, reset it
// or turn it off, and switching on / resetting needs the client's own password. There is one per client at a time.
const router = Router()

function clientsOnly(req, res, next) {
  if (req.user?.role !== 'user') return res.status(403).json({ error: 'Only client accounts have support access.' })
  next()
}

const makeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => 'support-key:' + req.user.id,
  message: { error: 'Too many tries. Please wait a while and try again.' }
})

// GET /api/support-key — is support access on (and its ID, never anything secret), when it was last used, and every support visit.
router.get('/', requireAuth, clientsOnly, async (req, res) => {
  res.json(await keyStatus(req.user.id))
})

// POST /api/support-key  { password } — switches support access on, or RESETS it (new ID, the old one stops at once, open visits end).
router.post('/', requireAuth, clientsOnly, makeLimiter, async (req, res) => {
  const { password } = req.body || {}
  if (!password) return res.status(400).json({ error: 'Enter your password to confirm it is you.' })
  if (!(await bcrypt.compare(String(password), req.user.password_hash))) return res.status(400).json({ error: 'Your password is wrong.' })
  const made = await createKey(req.user.id)
  const ended = made.replaced ? await endAssistVisitsFor(req.user.id, 'revoked') : 0
  await logAudit({
    action: made.replaced ? 'support_key_reset' : 'support_key_created',
    actor: req.user,
    targetUserId: req.user.id,
    targetUserName: req.user.name,
    details: { keyEnding: made.hint, ...(ended ? { openVisitsEnded: ended } : {}), ...(made.expiresAt ? { expiresAt: made.expiresAt } : {}) }
  })
  res.status(201).json({ hint: made.hint, createdAt: made.createdAt, expiresAt: made.expiresAt, replaced: made.replaced })
})

// DELETE /api/support-key — turns support access off. A visit that is open at that moment is ended.
router.delete('/', requireAuth, clientsOnly, async (req, res) => {
  const had = await revokeKey(req.user.id, 'client')
  const ended = await endAssistVisitsFor(req.user.id, 'revoked')
  if (had || ended) {
    await logAudit({ action: 'support_key_revoked', actor: req.user, targetUserId: req.user.id, targetUserName: req.user.name, details: ended ? { openVisitsEnded: ended } : {} })
  }
  res.json({ ok: true, hadKey: had })
})

// POST /api/support-key/disputes  { visitId, reason }
// "I did not agree to what support did in that visit." The client can say this about any visit on their own account.
//   - a visit that is still open is ended on the spot
//   - requests support typed in during the visit that are still waiting for review are cancelled
//   - a wallet that support saved during the visit is frozen (no withdrawals to it) until a different admin has looked
//   - a support case is opened with everything support did, and the admins are notified
// It never undoes anything that was already approved by a second admin: that goes to a person through the case.
const disputeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => 'support-dispute:' + req.user.id,
  message: { error: 'Too many tries. Please wait a while and try again.' }
})

router.post('/disputes', requireAuth, clientsOnly, disputeLimiter, async (req, res) => {
  const visitNo = Number(req.body?.visitId)
  const note = String(req.body?.reason || '').trim().slice(0, 1000)
  if (!Number.isInteger(visitNo)) return res.status(400).json({ error: 'Choose which visit you are reporting.' })
  const { rows } = await pool.query(
    `SELECT v.*, a.name AS admin_name FROM view_as_sessions v JOIN users a ON a.id = v.admin_id
      WHERE v.visit_no = $1 AND v.user_id = $2 AND v.mode = 'assist'`,
    [visitNo, req.user.id]
  )
  let visit = rows[0]
  if (!visit) return res.status(404).json({ error: 'Visit not found.' })
  if (visit.disputed_at) return res.status(409).json({ error: 'You have already reported this visit. Support is looking at it.' })

  await pool.query('UPDATE view_as_sessions SET disputed_at = now(), dispute_reason = $2 WHERE id = $1', [visit.id, note || null])
  if (!visit.ended_at) await endViewAs(visit.id, 'disputed')
  const adminName = visit.admin_name
  visit = (await pool.query('SELECT * FROM view_as_sessions WHERE id = $1', [visit.id])).rows[0]
  const until = visit.ended_at || new Date()

  // 1) requests support typed in during this visit that nobody has reviewed yet
  const { rows: pending } = await pool.query(
    `SELECT id FROM transactions WHERE user_id = $1 AND recorded_by_admin_id = $2 AND status = 'pending' AND created_at >= $3 AND created_at <= $4`,
    [req.user.id, visit.admin_id, visit.started_at, until]
  )
  let cancelled = 0
  for (const p of pending) {
    const r = await rejectTransaction(p.id, { id: null, name: 'Client dispute (automatic)' }, 'Disputed by the client')
    if (!r.error) cancelled += 1
  }

  // 2) a wallet support saved during this visit
  const w = req.user.bound_wallet
  let frozen = false
  if (w && w.boundBy === 'support' && new Date(w.boundAt) >= new Date(visit.started_at) && new Date(w.boundAt) <= new Date(until)) {
    await pool.query('UPDATE users SET bound_wallet = bound_wallet || $2::jsonb WHERE id = $1', [req.user.id, JSON.stringify({ disputed: true, disputedAt: new Date().toISOString() })])
    frozen = true
  }

  // 3) a reported visit means the client no longer trusts it: support access is switched OFF (they can switch it on again later)
  const permissionOff = await revokeKey(req.user.id, 'disputed')
  await endAssistVisitsFor(req.user.id, 'disputed')

  // 4) a support case with the facts, so nobody has to ask what happened
  const { rows: acts } = await pool.query(
    `SELECT action, timestamp, details FROM audit_log
      WHERE actor_id = $1 AND target_user_id = $2 AND details->>'viaAssist' = 'true' AND timestamp >= $3 AND timestamp <= $4 ORDER BY timestamp`,
    [visit.admin_id, req.user.id, visit.started_at, until]
  )
  const lines = acts.map((a) => `- ${new Date(a.timestamp).toISOString().slice(0, 16).replace('T', ' ')} UTC: ${a.action.replace(/_/g, ' ')}${a.details.amount != null ? ` $${Number(a.details.amount).toFixed(2)}` : ''}${a.details.method ? ` (${a.details.method})` : ''}`)
  const body = [
    `The client reported a support visit.`,
    `Visit by ${adminName}, opened ${new Date(visit.started_at).toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
    note ? `Client says: ${note}` : 'The client gave no further detail.',
    lines.length ? `What was done in the visit:\n${lines.join('\n')}` : 'Nothing was changed in the visit.',
    `Already done automatically: ${cancelled} waiting request(s) cancelled${frozen ? '; the withdrawal wallet saved in this visit is frozen' : ''}${visit.ended_how === 'disputed' ? '; the visit was ended' : ''}${permissionOff ? '; support access to the account was switched off' : ''}.`,
    'Please have a DIFFERENT admin from the one named above handle this, and check the audit log for the visit.'
  ].join('\n')
  const { rows: caseRows } = await pool.query(
    `INSERT INTO support_cases (user_id, subject, category) VALUES ($1, $2, 'account') RETURNING id`,
    [req.user.id, `Disputed support visit (${adminName})`]
  )
  await pool.query(
    `INSERT INTO support_messages (case_id, sender_id, sender_role, sender_name, body) VALUES ($1, $2, 'client', $3, $4)`,
    [caseRows[0].id, req.user.id, req.user.name, body]
  )

  await logAudit({
    action: 'assist_visit_disputed',
    actor: req.user,
    targetUserId: req.user.id,
    targetUserName: req.user.name,
    details: { visitBy: adminName, reason: note || null, cancelledPendingRequests: cancelled, walletFrozen: frozen, supportAccessTurnedOff: permissionOff, caseId: caseRows[0].id }
  })
  await notifyAdmins('support', 'admin_support', `Support visit disputed by ${req.user.name}`, `${adminName}'s visit was reported. Please have a different admin look at it.`, { caseId: caseRows[0].id, userId: req.user.id })
  await notify(req.user.id, 'support_visit_reported', 'We received your report', 'Your report about the support visit was sent to our team. Anything still waiting was cancelled and support access to your account was switched off. We will follow up in your Support area.', { caseId: caseRows[0].id })
  res.status(201).json({ caseId: caseRows[0].id, cancelledPendingRequests: cancelled, walletFrozen: frozen, supportAccessTurnedOff: permissionOff })
})

export default router
