import { Router } from 'express'
import bcrypt from 'bcryptjs'
import rateLimit from 'express-rate-limit'
import { pool } from '../db.js'
import { requireRealAuth, requirePermission } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { startViewAs, endViewAs, VIEW_AS_MINUTES, ASSIST_MAX_HOURS } from '../utils/viewAs.js'
import { standingKey, noteKeyUse } from '../utils/supportKey.js'
import { tellClientSupportAccess } from '../utils/assistNotices.js'
import { setViewAsCookie, clearViewAsCookie, readViewAsCookie } from '../utils/authCookie.js'

// "Sign in as this client" — see utils/viewAs.js for the rules. Everything here acts as the REAL admin
// (requireRealAuth), never as the client being viewed.
const router = Router()

// Starting is a rare, deliberate act: a handful per hour is plenty, and wrong-password guesses count too.
const startLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => 'view-as:' + req.user.id,
  message: { error: 'Too many attempts. Try again in a while.' }
})

// POST /api/view-as/start  { userId, reason, password }
// Super admins only (the manageAdmins permission). Needs a written reason AND the admin's own password again.
router.post('/start', requireRealAuth, requirePermission('manageAdmins'), startLimiter, async (req, res) => {
  const { userId, reason, password } = req.body || {}
  const why = String(reason || '').trim()
  if (why.length < 5 || why.length > 300) return res.status(400).json({ error: 'Write a short reason (5 to 300 characters), for example "Client says the balance looks wrong". It is saved in the audit log.' })
  if (!password) return res.status(400).json({ error: 'Enter your own password to confirm it is you.' })

  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [Number(userId) || 0])
  const target = rows[0]
  const deny = async (status, error, code) => {
    await logAudit({ action: 'view_as_denied', actor: req.user, targetUserId: target?.id ?? null, targetUserName: target?.name ?? null, details: { why: code, reason: why } })
    return res.status(status).json({ error })
  }
  if (!(await bcrypt.compare(String(password), req.user.password_hash))) return deny(400, 'Your password is wrong.', 'wrong_password')
  if (!target) return res.status(404).json({ error: 'Client not found.' })
  if (target.role !== 'user') return deny(400, 'Only client accounts can be viewed this way, never admin accounts.', 'not_a_client')
  if (target.deactivated_at) return deny(400, 'This account is closed, so there is nothing to sign in to. Reactivate it first if that is intended.', 'closed_account')

  const view = await startViewAs({ admin: req.user, target, reason: why })
  setViewAsCookie(res, view.id, VIEW_AS_MINUTES * 60)
  res.status(201).json({ viewAs: { expiresAt: view.expiresAt, minutes: VIEW_AS_MINUTES, userName: target.name } })
})

const assistLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => 'assist:' + req.user.id,
  message: { error: 'Too many attempts. Try again in a while.' }
})

// GET /api/view-as/assist-status/:userId  (Stage 56)
// Lets the admin's dialog say whether this client has switched support access on, before anything is attempted. Super admins only.
router.get('/assist-status/:userId', requireRealAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { rows } = await pool.query('SELECT id, role, deactivated_at FROM users WHERE id = $1', [Number(req.params.userId) || 0])
  const target = rows[0]
  if (!target || target.role !== 'user') return res.status(404).json({ error: 'Client not found.' })
  const key = target.deactivated_at ? null : await standingKey(target.id)
  res.json({ enabled: !!key, hint: key?.code_hint || null, since: key?.created_at || null, lastUsedAt: key?.last_used_at || null })
})

// POST /api/view-as/assist  { userId, reason, password }   (Stage 55, standing permission since Stage 56)
// Opens ASSIST mode: like the view-only look, but because the client switched on support access (Settings), the Super Admin may
// also bind a withdrawal wallet, record a deposit or request a withdrawal for them (see utils/assistRules.js).
// The client sees the reason, the visit and everything done in it, and can report it. Needs the admin's own password.
router.post('/assist', requireRealAuth, requirePermission('manageAdmins'), assistLimiter, async (req, res) => {
  const { userId, reason, password } = req.body || {}
  const why = String(reason || '').trim()
  if (why.length < 5 || why.length > 300) return res.status(400).json({ error: 'Write a short reason (5 to 300 characters), for example "Client asleep, session ended, withdrawal needed". The client will see it, and it is saved in the audit log.' })
  if (!password) return res.status(400).json({ error: 'Enter your own password to confirm it is you.' })

  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [Number(userId) || 0])
  const target = rows[0]
  const deny = async (status, error, code) => {
    await logAudit({ action: 'assist_denied', actor: req.user, targetUserId: target?.id ?? null, targetUserName: target?.name ?? null, details: { why: code, reason: why } })
    return res.status(status).json({ error })
  }
  if (!(await bcrypt.compare(String(password), req.user.password_hash))) return deny(400, 'Your password is wrong.', 'wrong_password')
  if (!target) return res.status(404).json({ error: 'Client not found.' })
  if (target.role !== 'user') return deny(400, 'Only client accounts can be assisted, never admin accounts.', 'not_a_client')
  if (target.deactivated_at) return deny(400, 'This account is closed, so there is nothing to assist.', 'closed_account')

  const key = await standingKey(target.id)
  if (!key) return deny(400, 'This client has not switched on support access (or switched it off, reset it, or it expired). Ask them to turn it on in Settings, Support access, or use View only.', 'no_permission')

  const view = await startViewAs({ admin: req.user, target, reason: why, mode: 'assist', keyId: key.id })
  await noteKeyUse(key.id, req.user.id)
  setViewAsCookie(res, view.id, ASSIST_MAX_HOURS * 3600)
  await tellClientSupportAccess(target, req.user.name, why, key.code_hint)
  res.status(201).json({ viewAs: { mode: 'assist', userName: target.name } })
})

// POST /api/view-as/exit — back to being the admin. Safe to call when nothing is open.
router.post('/exit', requireRealAuth, async (req, res) => {
  clearViewAsCookie(res)
  const id = readViewAsCookie(req)
  let row = id ? await endViewAs(id, 'exit', req.user.id) : null
  if (!row) {
    // The cookie may be missing or stale: close whatever this admin still has open.
    const { rows } = await pool.query('SELECT id FROM view_as_sessions WHERE admin_id = $1 AND ended_at IS NULL', [req.user.id])
    for (const r of rows) row = (await endViewAs(r.id, 'exit')) || row
  }
  res.json({ ok: true, returnTo: row ? { userId: row.user_id } : null })
})

export default router
