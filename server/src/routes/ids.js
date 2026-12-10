import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { idsStatus, reissueIds, lookupId } from '../utils/reissueIds.js'
import { cleanRefInput } from '../utils/uid.js'

// IDs and references (Business Settings): see the state of every ID, replace old-style IDs, and find anything by ID,
// old or new. Mounted at /api/admin/ids.
const router = Router()

// Wrong passwords are counted (5 in 15 minutes), same rule as approving a case resolution.
const attempts = new Map()
const locked = (id) => { const a = attempts.get(id); return !!a && a.resetAt > Date.now() && a.count >= 5 }
const miss = (id) => {
  const a = attempts.get(id)
  if (!a || a.resetAt <= Date.now()) attempts.set(id, { count: 1, resetAt: Date.now() + 15 * 60 * 1000 })
  else a.count++
}

router.get('/status', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  res.json(await idsStatus())
})

router.post('/update-existing', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  if (locked(req.user.id)) return res.status(429).json({ error: 'Too many wrong passwords. Wait a few minutes and try again.' })
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!password || !(await bcrypt.compare(password, req.user.password_hash))) {
    miss(req.user.id)
    return res.status(400).json({ error: 'Your password is wrong.' })
  }
  attempts.delete(req.user.id)
  let result
  try {
    result = await reissueIds({ actorId: req.user.id })
  } catch (err) {
    console.error('update existing IDs failed:', err.message)
    return res.status(500).json({ error: 'The IDs could not be updated, and nothing was changed. Please try again.' })
  }
  if (result.error) return res.status(409).json({ error: result.error })
  await logAudit({
    action: 'ids_updated', actor: req.user,
    details: { prefix: result.prefix, accounts: result.counts.account, transactions: result.counts.transaction, cases: result.counts.case, textsUpdated: result.quoted, batch: result.batch }
  })
  res.json({ ok: true, ...result, status: await idsStatus() })
})

router.get('/lookup', requireAuth, requireRole('admin'), async (req, res) => {
  const q = cleanRefInput(req.query.q)
  if (q.length < 4) return res.status(400).json({ error: 'Type at least 4 characters of the ID.' })
  res.json({ query: q, matches: await lookupId(q) })
})

export default router
