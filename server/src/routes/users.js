import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { getWithdrawableBalance } from '../utils/balance.js'
import { publicUser } from '../utils/publicUser.js'
import { logAudit } from '../utils/auditLog.js'
import { requireOtp } from '../middleware/otp.js'
import bcrypt from 'bcryptjs'
import { sendVerificationCode, sendEmailChangedNotice } from '../utils/accountEmails.js'
import { assistWalletHoldHours, tellClientWalletBoundBySupport } from '../utils/assistNotices.js'

const router = Router()

// "Balances are always calculated from transaction records, never
// hand-edited" — the project's own non-negotiable rule, enforced here
// the only way that actually holds: there is no balance COLUMN
// anywhere to edit. See utils/balance.js for the shared calculation
// (also used by routes/sessions.js to check funds before starting a
// session — one calculation, not two that could drift).
router.get('/me/balance', requireAuth, async (req, res) => {
  // `locked` = bonus money that can be traded with but not withdrawn yet; `withdrawable` = what can leave the account.
  const { total, available, pending, locked, withdrawable } = await getWithdrawableBalance(req.user.id)
  res.json({ balance: total, available, pending, locked, withdrawable })
})

// Only the fields a client is allowed to self-edit — role, tier,
// verification status, and anything admin-controlled are deliberately
// absent from this list, so a client can never PATCH their own way
// into admin, regardless of what they send in the body.
const SELF_EDITABLE_FIELDS = { name: 'name', phone: 'phone', avatar: 'avatar', country: 'country', preferredCurrency: 'preferred_currency' }

router.patch('/me', requireAuth, async (req, res) => {
  const updates = req.body || {}
  if ('country' in updates && (typeof updates.country !== 'string' || !updates.country.trim() || updates.country.length > 60)) return res.status(400).json({ error: 'Enter a valid country name.' })
  if ('phone' in updates && updates.phone != null && (typeof updates.phone !== 'string' || updates.phone.length > 40)) return res.status(400).json({ error: 'Phone number is too long.' })
  const setClauses = []
  const values = []
  for (const [key, column] of Object.entries(SELF_EDITABLE_FIELDS)) {
    if (key in updates) {
      values.push(updates[key])
      setClauses.push(`${column} = $${values.length}`)
    }
  }
  if (setClauses.length === 0) return res.status(400).json({ error: 'Nothing to update.' })

  values.push(req.user.id)
  const { rows } = await pool.query(
    `UPDATE users SET ${setClauses.join(', ')} WHERE id = $${values.length} RETURNING *`,
    values
  )

  await logAudit({
    action: 'profile_updated',
    actor: req.user,
    targetUserId: req.user.id,
    targetUserName: req.user.name,
    details: { updatedFields: Object.keys(updates).filter((k) => k in SELF_EDITABLE_FIELDS) }
  })

  res.json({ user: publicUser(rows[0]) })
})

// Changing the login email. Needs the current password (so a stolen open
// session can't hijack the account), signs the old address a notice, marks
// the new address unverified and emails it a code. The session stays signed in.
router.post('/me/email', requireAuth, async (req, res) => {
  const newEmail = String(req.body?.newEmail || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' })
  if (newEmail === String(req.user.email).toLowerCase()) return res.status(400).json({ error: 'That is already your email.' })
  if (!(await bcrypt.compare(password, req.user.password_hash))) return res.status(400).json({ error: 'Your password is wrong.' })
  const { rows: taken } = await pool.query('SELECT 1 FROM users WHERE email = $1', [newEmail])
  if (taken.length) return res.status(409).json({ error: 'An account with that email already exists.' })

  const oldEmail = req.user.email
  const { rows } = await pool.query('UPDATE users SET email = $1, email_verified_at = NULL WHERE id = $2 RETURNING *', [newEmail, req.user.id])
  await logAudit({ action: 'email_changed', actor: req.user, targetUserId: req.user.id, targetUserName: req.user.name, details: { from: oldEmail, to: newEmail } })
  sendEmailChangedNotice(oldEmail, req.user.name, newEmail).catch((e) => console.error('email-change notice failed:', e.message))
  sendVerificationCode(rows[0]).catch((e) => console.error('verification email failed:', e.message))
  res.json({ user: publicUser(rows[0]) })
})

// Client-only, self-service — binding itself IS the security feature
// (the client locking their own withdrawal path down, not something
// needing review). Can only be set once from here; changing it after
// requires a human on the support side (see routes/admin.js's
// wallet/unbind), so a compromised account can't silently redirect
// future withdrawals — mirrors bindWallet()'s own reasoning exactly.
router.post('/me/wallet', requireAuth, requireOtp('wallet'), async (req, res) => {
  if (req.user.bound_wallet) return res.status(400).json({ error: 'A wallet is already bound to this account. Contact support to change it.' })
  const { method, chain, address } = req.body || {}
  if (!method || !address?.trim()) return res.status(400).json({ error: 'Choose a method and enter your wallet address.' })

  const boundWallet = { method, chain: chain || null, address: address.trim(), boundAt: new Date().toISOString() }
  // Assist mode (Stage 55): bound by a Super Admin for the client. Withdrawals to an address that SUPPORT chose are held for
  // ASSIST_WALLET_HOLD_HOURS (default 24, 0 = no wait), so a wrong or dishonest address can be noticed and cancelled first.
  const assistAdmin = req.viewAs?.mode === 'assist' ? req.viewAs.admin : null
  if (assistAdmin) {
    const hold = assistWalletHoldHours()
    boundWallet.boundBy = 'support'
    boundWallet.boundByAdminName = assistAdmin.name
    if (hold > 0) boundWallet.holdUntil = new Date(Date.now() + hold * 3600 * 1000).toISOString()
  }
  const { rows } = await pool.query('UPDATE users SET bound_wallet = $1 WHERE id = $2 RETURNING *', [JSON.stringify(boundWallet), req.user.id])

  await logAudit({
    action: 'wallet_bound',
    actor: req.user,
    targetUserId: req.user.id,
    targetUserName: req.user.name,
    details: { method, chain, address: address.trim(), ...(boundWallet.holdUntil ? { withdrawalsOpenAt: boundWallet.holdUntil } : {}) }
  })
  if (assistAdmin) await tellClientWalletBoundBySupport(rows[0], boundWallet)

  res.json({ user: publicUser(rows[0]) })
})

router.get('/:id/referrals', requireAuth, async (req, res) => {
  const targetId = Number(req.params.id)
  if (targetId !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Not authorized.' })
  const { rows } = await pool.query('SELECT * FROM users WHERE referred_by = $1', [targetId])
  res.json({ referrals: rows.map(publicUser) })
})

export default router
