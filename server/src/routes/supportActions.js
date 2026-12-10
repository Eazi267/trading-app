import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { pool } from '../db.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { notify, notifyAdmins } from '../utils/notifications.js'
import { checkRequest, checkTarget, checkCase, caseLabel, closeLinkedCase, execute, loadClientContext, ATOMIC_KINDS, KINDS, tierOf } from '../utils/supportActions.js'

const router = Router()

// Stage 42 — support actions (see utils/supportActions.js for what each kind does).
//
// WHO CAN DO WHAT
//   resolve             Super Admin, Support Admin   — can ASK for a change
//   approveResolutions  Super Admin only             — can approve (or reject) a request
// A Support Admin's request is approved by a Super Admin. A Super Admin's own request still needs a second, separate
// confirmation — by themselves or by another Super Admin. Every approval needs the approver's password again, so a
// signed-in session left open can't be used to move money. Everything is written to the audit log.

// Password re-entry: 5 wrong tries per 15 minutes per admin, then a pause. Held in memory (resets on restart), which
// is enough to stop guessing through this form.
const attempts = new Map()
function passwordLocked(adminId) {
  const a = attempts.get(adminId)
  return !!a && a.count >= 5 && a.resetAt > Date.now()
}
function notePasswordFailure(adminId) {
  const a = attempts.get(adminId)
  if (!a || a.resetAt <= Date.now()) attempts.set(adminId, { count: 1, resetAt: Date.now() + 15 * 60 * 1000 })
  else a.count += 1
}

function publicAction(r) {
  return {
    id: r.id,
    kind: r.kind,
    kindLabel: KINDS[r.kind],
    summary: r.params?.summary || KINDS[r.kind],
    userId: r.user_id,
    clientName: r.client_name,
    clientUid: r.client_uid,
    caseRef: r.case_ref,
    supportCaseId: r.support_case_id,
    caseSubject: r.case_subject || null,
    closeCase: r.close_case,
    reason: r.reason,
    clientNote: r.client_note,
    params: r.params,
    status: r.status,
    requestedBy: r.requested_by,
    requestedByName: r.requested_by_name,
    requestedTier: r.requested_tier,
    requestedAt: r.requested_at,
    decidedBy: r.decided_by,
    decidedByName: r.decided_by_name,
    decidedAt: r.decided_at,
    decisionNote: r.decision_note,
    selfConfirmed: r.self_confirmed,
    result: r.result
  }
}

const SELECT = `
  SELECT a.*, c.name AS client_name, c.uid AS client_uid, rq.name AS requested_by_name, dc.name AS decided_by_name,
         sc.subject AS case_subject
    FROM support_actions a
    JOIN users c ON c.id = a.user_id
    JOIN users rq ON rq.id = a.requested_by
    LEFT JOIN users dc ON dc.id = a.decided_by
    LEFT JOIN support_cases sc ON sc.id = a.support_case_id`

router.get('/', requireAuth, requirePermission('resolve'), async (req, res) => {
  const status = ['pending', 'executed', 'rejected', 'cancelled'].includes(req.query.status) ? req.query.status : null
  const userId = parseInt(req.query.userId, 10)
  const caseId = parseInt(req.query.caseId, 10)
  const where = []
  const values = []
  if (status) { values.push(status); where.push(`a.status = $${values.length}`) }
  if (Number.isInteger(userId)) { values.push(userId); where.push(`a.user_id = $${values.length}`) }
  if (Number.isInteger(caseId)) { values.push(caseId); where.push(`a.support_case_id = $${values.length}`) }
  const { rows } = await pool.query(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.requested_at DESC LIMIT 200`, values)
  res.json({ actions: rows.map(publicAction) })
})

// What can be acted on for one client right now (pending items, running sessions, outstanding fees, locked bonuses...).
router.get('/context/:userId', requireAuth, requirePermission('resolve'), async (req, res) => {
  const userId = parseInt(req.params.userId, 10)
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid client.' })
  const context = await loadClientContext(userId)
  if (!context) return res.status(404).json({ error: 'Client not found.' })
  res.json(context)
})

// ASK. Nothing changes for the client here.
router.post('/', requireAuth, requirePermission('resolve'), async (req, res) => {
  const checked = checkRequest(req.body)
  if (checked.error) return res.status(400).json({ error: checked.error })
  const v = checked.value
  if (v.supportCaseId !== null) {
    // A picked case must be this client's own. Its readable label becomes the request's case reference.
    const found = await checkCase(v.supportCaseId, v.userId)
    if (found.error) return res.status(409).json({ error: found.error })
    v.caseRef = caseLabel(found.case)
    if (found.case.status !== 'open') v.closeCase = false // already resolved: nothing to close
  }
  const target = await checkTarget(v.kind, v.userId, v.params)
  if (target.error) return res.status(409).json({ error: target.error })
  v.params.summary = target.summary

  let row
  try {
    const { rows } = await pool.query(
      `INSERT INTO support_actions (kind, user_id, case_ref, support_case_id, close_case, reason, client_note, params, requested_by, requested_tier)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [v.kind, v.userId, v.caseRef, v.supportCaseId, v.closeCase, v.reason, v.clientNote, JSON.stringify(v.params), req.user.id, tierOf(req.user)]
    )
    row = rows[0]
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'There is already a request waiting for exactly this. Open it from the list instead.' })
    throw err
  }
  const { rows: made } = await pool.query(`${SELECT} WHERE a.id = $1`, [row.id])
  await logAudit({
    action: 'support_action_requested', actor: req.user, targetUserId: v.userId, targetUserName: made[0].client_name,
    details: { actionId: row.id, kind: v.kind, summary: target.summary, caseRef: v.caseRef, supportCaseId: v.supportCaseId, closeCase: v.closeCase, reason: v.reason, clientNote: v.clientNote, params: v.params }
  })
  await notifyAdmins('approveResolutions', 'support_action', 'Case resolution waiting',
    `${req.user.name} asked to: ${target.summary} for ${made[0].client_name} (case ${v.caseRef}).`, { actionId: row.id })
  res.status(201).json({ action: publicAction(made[0]) })
})

// APPROVE or REJECT. Super Admin only. A Super Admin's own request is confirmed here too (a second, separate step).
router.post('/:id/decide', requireAuth, requirePermission('approveResolutions'), async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' })
  const decision = req.body?.decision
  if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Choose approve or reject.' })
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : ''

  const { rows: found } = await pool.query(`${SELECT} WHERE a.id = $1`, [id])
  const action = found[0]
  if (!action) return res.status(404).json({ error: 'Request not found.' })
  if (action.status !== 'pending') return res.status(409).json({ error: `This request was already ${action.status}.` })
  const selfConfirmed = action.requested_by === req.user.id

  // ---- reject ----
  if (decision === 'reject') {
    if (note.length < 5) return res.status(400).json({ error: 'Write why you are rejecting it (at least 5 characters).' })
    const { rowCount } = await pool.query(
      `UPDATE support_actions SET status = 'rejected', decided_by = $2, decided_tier = $3, decided_at = now(), decision_note = $4, self_confirmed = $5
        WHERE id = $1 AND status = 'pending'`, [id, req.user.id, tierOf(req.user), note, selfConfirmed]
    )
    if (!rowCount) return res.status(409).json({ error: 'This request was just decided by someone else.' })
    await logAudit({ action: 'support_action_rejected', actor: req.user, targetUserId: action.user_id, targetUserName: action.client_name,
      details: { actionId: id, kind: action.kind, summary: action.params?.summary, caseRef: action.case_ref, note, requestedBy: action.requested_by_name } })
    if (!selfConfirmed) await notify(action.requested_by, 'support_action', 'Request rejected', `${req.user.name} rejected: ${action.params?.summary} for ${action.client_name}. ${note}`, { actionId: id })
    const { rows: after } = await pool.query(`${SELECT} WHERE a.id = $1`, [id])
    return res.json({ action: publicAction(after[0]) })
  }

  // ---- approve: the password is asked again, every time ----
  if (passwordLocked(req.user.id)) return res.status(429).json({ error: 'Too many wrong passwords. Wait a few minutes and try again.' })
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!password || !(await bcrypt.compare(password, req.user.password_hash))) {
    notePasswordFailure(req.user.id)
    return res.status(400).json({ error: 'Your password is wrong.' })
  }
  attempts.delete(req.user.id)

  // Is it still true? (A deposit may have been approved by finance meanwhile, the balance may have changed...)
  const target = await checkTarget(action.kind, action.user_id, action.params)
  if (target.error) return res.status(409).json({ error: `${target.error} You can reject this request.` })

  const db = await pool.connect()
  let outcome
  let closedCase = null
  try {
    await db.query('BEGIN')
    // Claim it. Two approvals at once: the second waits here, then finds it already decided.
    const { rows: claimed } = await db.query(
      `UPDATE support_actions SET status = 'executed', decided_by = $2, decided_tier = $3, decided_at = now(), decision_note = $4, self_confirmed = $5
        WHERE id = $1 AND status = 'pending' RETURNING *`, [id, req.user.id, tierOf(req.user), note || null, selfConfirmed]
    )
    if (!claimed[0]) {
      await db.query('ROLLBACK')
      return res.status(409).json({ error: 'This request was just decided by someone else.' })
    }
    // Money kinds are serialised per client with the same lock deposits and withdrawals use.
    if (ATOMIC_KINDS.includes(action.kind)) await db.query('SELECT pg_advisory_xact_lock($1)', [action.user_id])
    outcome = await execute(db, claimed[0], req.user)
    if (outcome.error) {
      await db.query('ROLLBACK')
      return res.status(outcome.status || 409).json({ error: `${outcome.error} Nothing was changed.` })
    }
    // If the request was asked to close its support case, that happens in the same transaction as the fix itself.
    closedCase = await closeLinkedCase(db, claimed[0], action.params?.summary || KINDS[action.kind])
    if (closedCase) outcome.result = { ...(outcome.result || {}), caseClosed: closedCase.caseId }
    await db.query('UPDATE support_actions SET result = $2 WHERE id = $1', [id, JSON.stringify(outcome.result)])
    await db.query('COMMIT')
  } catch (err) {
    try { await db.query('ROLLBACK') } catch { /* already rolled back */ }
    console.error('support action failed:', err)
    return res.status(500).json({ error: 'Something went wrong and the request was not applied. It is still waiting.' })
  } finally {
    db.release()
  }

  await logAudit({
    action: 'support_action_executed', actor: req.user, targetUserId: action.user_id, targetUserName: action.client_name,
    details: {
      actionId: id, kind: action.kind, summary: action.params?.summary, caseRef: action.case_ref, reason: action.reason,
      params: action.params, requestedBy: action.requested_by_name, requestedTier: action.requested_tier,
      approvedBy: req.user.name, selfConfirmed, note: note || null, result: outcome.result
    }
  })
  try { await outcome.after?.() } catch (err) { console.error('support action notification failed:', err.message) }
  if (closedCase) {
    try {
      await logAudit({ action: 'support_case_resolved', actor: req.user, targetUserId: action.user_id, targetUserName: action.client_name,
        details: { caseId: closedCase.caseId, subject: closedCase.subject, viaSupportActionId: id, caseRef: action.case_ref } })
      await notify(action.user_id, 'support_reply', `Case resolved — ${closedCase.subject}`, closedCase.body.length > 100 ? closedCase.body.slice(0, 100) + '…' : closedCase.body, { caseId: closedCase.caseId })
    } catch (err) { console.error('case resolved notification failed:', err.message) }
  }
  if (!selfConfirmed) await notify(action.requested_by, 'support_action', 'Request approved and done', `${req.user.name} approved: ${action.params?.summary} for ${action.client_name}.`, { actionId: id })

  const { rows: after } = await pool.query(`${SELECT} WHERE a.id = $1`, [id])
  res.json({ action: publicAction(after[0]) })
})

// The person who asked can withdraw a request that is still waiting.
router.post('/:id/cancel', requireAuth, requirePermission('resolve'), async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request.' })
  const { rows: found } = await pool.query(`${SELECT} WHERE a.id = $1`, [id])
  const action = found[0]
  if (!action) return res.status(404).json({ error: 'Request not found.' })
  if (action.requested_by !== req.user.id) return res.status(403).json({ error: 'Only the person who asked can cancel it. A Super Admin can reject it instead.' })
  const { rowCount } = await pool.query(
    "UPDATE support_actions SET status = 'cancelled', decided_by = $2, decided_tier = $3, decided_at = now() WHERE id = $1 AND status = 'pending'",
    [id, req.user.id, tierOf(req.user)]
  )
  if (!rowCount) return res.status(409).json({ error: `This request was already ${action.status}.` })
  await logAudit({ action: 'support_action_cancelled', actor: req.user, targetUserId: action.user_id, targetUserName: action.client_name,
    details: { actionId: id, kind: action.kind, summary: action.params?.summary, caseRef: action.case_ref } })
  const { rows: after } = await pool.query(`${SELECT} WHERE a.id = $1`, [id])
  res.json({ action: publicAction(after[0]) })
})

export default router
