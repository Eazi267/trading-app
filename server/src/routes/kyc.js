import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { notifyAdmins } from '../utils/notifications.js'
import { publicUser } from '../utils/publicUser.js'
import { hasPermission } from '../config/adminTiers.js'
import { parseDataUrl, saveKycFile, deleteKycFile, loadKycDataUrl } from '../utils/kycFiles.js'

const router = Router()

// Client submits (or resubmits, after a rejection) their document.
// A resubmission overwrites the previous one entirely and goes back
// to 'pending' — mirrors submitKycDocument()'s own comment: no
// history of a rejected image is kept once replaced.
router.post('/', requireAuth, async (req, res) => {
  const { documentType, frontImageDataUrl, backImageDataUrl } = req.body || {}
  if (typeof documentType !== 'string' || !/^[a-z_]{2,30}$/.test(documentType)) return res.status(400).json({ error: 'Unknown document type.' })
  if (!documentType || !frontImageDataUrl) return res.status(400).json({ error: 'Document type and front image are required.' })
  const front = parseDataUrl(frontImageDataUrl)
  if (front.error) return res.status(400).json({ error: front.error })
  const back = backImageDataUrl ? parseDataUrl(backImageDataUrl) : null
  if (back?.error) return res.status(400).json({ error: back.error })

  // The images go into the encrypted kyc_files table; users.kyc keeps only the status.
  const kyc = {
    documentType,
    hasFrontImage: true,
    hasBackImage: !!back,
    status: 'pending',
    submittedAt: new Date().toISOString(),
    reviewedAt: null,
    reviewedByName: null,
    reviewNote: null
  }
  const client = await pool.connect()
  let rows
  try {
    await client.query('BEGIN')
    await saveKycFile(client, req.user.id, 'front', front)
    if (back) await saveKycFile(client, req.user.id, 'back', back)
    else await deleteKycFile(client, req.user.id, 'back')
    ;({ rows } = await client.query('UPDATE users SET kyc = $1 WHERE id = $2 RETURNING *', [JSON.stringify(kyc), req.user.id]))
    await client.query('COMMIT')
    notifyAdmins('finance', 'admin_kyc', 'Verification to review', `${req.user.name} submitted documents for review.`, { userId: req.user.id })
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }

  await logAudit({ action: 'kyc_submitted', actor: req.user, targetUserId: req.user.id, targetUserName: req.user.name, details: { documentType } })
  res.status(201).json({ user: publicUser(rows[0]) })
})

// Fetches one KYC image as a data URL. Allowed: the owner, or an admin with the
// finance permission. Every view by someone other than the owner is audited.
router.get('/:userId/image/:slot', requireAuth, async (req, res) => {
  const slot = req.params.slot
  if (!['front', 'back', 'enhanced'].includes(slot)) return res.status(400).json({ error: 'Unknown image.' })
  const isOwner = String(req.user.id) === String(req.params.userId)
  const camel = { ...req.user, adminTier: req.user.admin_tier }
  if (!isOwner && !hasPermission(camel, 'finance')) return res.status(403).json({ error: 'Not authorized.' })

  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.userId])
  const target = rows[0]
  if (!target) return res.status(404).json({ error: 'Not found.' })
  const dataUrl = await loadKycDataUrl(pool, target, slot)
  if (!dataUrl) return res.status(404).json({ error: 'No image on file.' })

  if (!isOwner) {
    await logAudit({ action: 'kyc_image_viewed', actor: req.user, targetUserId: target.id, targetUserName: target.name, details: { slot } })
  }
  res.set('Cache-Control', 'no-store')
  res.json({ dataUrl })
})

// Shared by the route below and by Stage 42's support actions: one review path. Returns { user } or { status, error }.
// `column` is 'kyc' (identity) or 'kyc_enhanced' (proof of address). `via` goes into the audit entry.
export async function reviewVerification(targetId, column, approved, note, actor, via = null) {
  if (column !== 'kyc' && column !== 'kyc_enhanced') throw new Error('bad column')
  const enhanced = column === 'kyc_enhanced'
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [targetId])
  const target = rows[0]
  if (!target?.[column]) return { status: 400, error: enhanced ? 'No enhanced verification submission found for this client.' : 'No KYC submission found for this client.' }
  if (!approved && !note?.trim()) return { status: 400, error: 'Enter a reason for rejecting this document.' }

  const next = { ...target[column], status: approved ? 'verified' : 'rejected', reviewedAt: new Date().toISOString(), reviewedByName: actor.name, reviewNote: approved ? null : note.trim() }
  const { rows: updated } = await pool.query(`UPDATE users SET ${column} = $1 WHERE id = $2 RETURNING *`, [JSON.stringify(next), target.id])

  const action = enhanced ? (approved ? 'kyc_enhanced_approved' : 'kyc_enhanced_rejected') : (approved ? 'kyc_approved' : 'kyc_rejected')
  await logAudit({ action, actor, targetUserId: target.id, targetUserName: target.name, details: { ...(approved ? {} : { reason: note.trim() }), ...(via ? { via } : {}) } })
  return { user: updated[0] }
}

// ADMIN-ONLY: approves or rejects. A rejection requires a note so
// the client knows what to fix before resubmitting.
router.post('/:userId/review', requireAuth, requirePermission('finance'), async (req, res) => {
  const { approved, note } = req.body || {}
  const result = await reviewVerification(req.params.userId, 'kyc', approved, note, req.user)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json({ user: publicUser(result.user) })
})

// Enhanced tier (proof of address) — gates bank withdrawal. Requires
// basic KYC already verified: enhanced verification adds proof of
// address on top of a confirmed identity, not a substitute for one.
router.post('/enhanced', requireAuth, async (req, res) => {
  const { frontImageDataUrl } = req.body || {}
  if (!frontImageDataUrl) return res.status(400).json({ error: 'Upload a proof-of-address document.' })
  if (req.user.kyc?.status !== 'verified') return res.status(400).json({ error: 'Complete basic identity verification first.' })
  const file = parseDataUrl(frontImageDataUrl)
  if (file.error) return res.status(400).json({ error: file.error })

  const kycEnhanced = { documentType: 'proof_of_address', hasFrontImage: true, hasBackImage: false, status: 'pending', submittedAt: new Date().toISOString(), reviewedAt: null, reviewedByName: null, reviewNote: null }
  const client = await pool.connect()
  let rows
  try {
    await client.query('BEGIN')
    await saveKycFile(client, req.user.id, 'enhanced', file)
    ;({ rows } = await client.query('UPDATE users SET kyc_enhanced = $1 WHERE id = $2 RETURNING *', [JSON.stringify(kycEnhanced), req.user.id]))
    await client.query('COMMIT')
    notifyAdmins('finance', 'admin_kyc', 'Verification to review', `${req.user.name} submitted documents for review.`, { userId: req.user.id })
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }

  await logAudit({ action: 'kyc_enhanced_submitted', actor: req.user, targetUserId: req.user.id, targetUserName: req.user.name })
  res.status(201).json({ user: publicUser(rows[0]) })
})

router.post('/enhanced/:userId/review', requireAuth, requirePermission('finance'), async (req, res) => {
  const { approved, note } = req.body || {}
  const result = await reviewVerification(req.params.userId, 'kyc_enhanced', approved, note, req.user)
  if (result.error) return res.status(result.status).json({ error: result.error })
  res.json({ user: publicUser(result.user) })
})

export default router
