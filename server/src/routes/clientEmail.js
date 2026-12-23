import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { hasPermission } from '../config/adminTiers.js'
import { logAudit } from '../utils/auditLog.js'
import { emailSetupInfo, sendMail } from '../utils/mailer.js'
import { buildTransactionEmail, buildCustomEmail, buildTemplateEmail, eventForStatus, sendClientEmail } from '../utils/clientEmails.js'
import {
  getEmailConfig, getStoredOverrides, saveEmailOverrides, checkEmailConfig, loadBrand, frameHtml,
  TEMPLATE_KEYS, TEMPLATE_LABELS, PLACEHOLDERS, DEFAULT_CONFIG
} from '../utils/emailTemplates.js'

// Admin email tools. Everything here is for admins; clients never reach these routes.
//
//   GET  /status               how email is set up on the server (never secrets)       manageSettings | finance | support
//   POST /test                 send a test email to the admin who pressed the button    manageSettings
//   GET  /templates            the wording of the welcome + support emails              manageSettings | support
//   PUT  /templates            change that wording / the sender name / reply-to         manageSettings
//   GET  /history              every email the platform sent, newest first (search)     finance | support | manageSettings
//   GET  /history/:id          one email with its full text                              finance | support | manageSettings
//   GET  /:userId              the last 20 emails to one client                          finance | support
//   POST /:userId              send (or preview) one email to one client                 see below
//        template 'deposit' | 'withdrawal'   needs transactionId                        finance
//        template 'custom'                   needs subject + message                    finance | support
//        template 'support_received' | 'support_reply' | 'support_more_info' | 'support_resolved'
//                                            need caseId (one of this client's cases); reply / more_info need message   support
//        template 'support_custom'           needs subject + message, caseId optional   support
//        preview: true                       shows the finished email, sends and records nothing
const router = Router()
router.use(requireAuth, requireRole('admin'))

const MAX_PER_CLIENT_HOUR = 10 // manual emails per client per hour: a typo-proof brake
const MAX_PER_ADMIN_HOUR = 60  // and per admin, so one account cannot be used to flood many clients
const PAGE_SIZE = 25

function can(req, permission) {
  return hasPermission({ ...req.user, adminTier: req.user.admin_tier }, permission)
}
const canSeeHistory = (req) => can(req, 'finance') || can(req, 'support') || can(req, 'manageSettings')

const SUPPORT_TEMPLATES = ['support_received', 'support_reply', 'support_more_info', 'support_resolved']
const NEEDS_MESSAGE = ['support_reply', 'support_more_info']

// ---------- setup status ----------

router.get('/status', async (req, res) => {
  if (!canSeeHistory(req)) return res.status(403).json({ error: 'Not authorized.' })
  res.json({ setup: emailSetupInfo() })
})

router.post('/test', async (req, res) => {
  if (!can(req, 'manageSettings')) return res.status(403).json({ error: 'Sending a test email needs the settings permission.' })
  const brand = await loadBrand()
  const subject = `Test email from ${brand.name}`
  const text = `If you can read this, email sending from ${brand.name} works.\n\nSent by ${req.user.name}.\n`
  let status, error = null, mode = null
  try {
    const cfg = await getEmailConfig()
    const html = await frameHtml('<p style="margin:0 0 14px">If you can read this, email sending works.</p>')
    const r = await sendMail({ to: req.user.email, subject, text, html, replyTo: cfg.replyTo || undefined, fromName: cfg.fromName || undefined })
    mode = r.mode
    status = r.delivered ? 'sent' : r.mode === 'console' ? 'logged' : 'skipped'
  } catch (err) {
    status = 'failed'; error = String(err.message).slice(0, 300)
  }
  // Recorded in the history too (so a failed test shows its reason there), with the admin as the recipient.
  await pool.query(
    `INSERT INTO sent_emails (user_id, kind, subject, status, error, sent_by, to_email, body_text, provider)
     VALUES ($1, 'test', $2, $3, $4, $1, $5, $6, $7)`,
    [req.user.id, subject, status, error, req.user.email, text, mode]
  )
  await logAudit({ action: 'email_test_sent', actor: req.user, details: { to: req.user.email, status } })
  const message = {
    sent: `Test email sent to ${req.user.email}. Check the inbox (and the spam folder).`,
    logged: 'Test mode: the email was only written to the server log. Nothing was delivered. Follow the setup steps to send real email.',
    skipped: 'No email provider is set up on the server, so nothing was sent.',
    failed: error
  }[status]
  res.status(status === 'failed' ? 502 : 200).json({ status, message, to: req.user.email, setup: emailSetupInfo() })
})

// ---------- wording of the platform's own emails ----------

async function templatesPayload() {
  const cfg = await getEmailConfig()
  return {
    fromName: cfg.fromName,
    replyTo: cfg.replyTo,
    welcomeEnabled: cfg.welcomeEnabled,
    signature: cfg.signature,
    templates: Object.fromEntries(TEMPLATE_KEYS.map((k) => [k, { ...cfg.templates[k], label: TEMPLATE_LABELS[k], default: DEFAULT_CONFIG.templates[k] }])),
    placeholders: PLACEHOLDERS,
    defaults: { signature: DEFAULT_CONFIG.signature }
  }
}

router.get('/templates', async (req, res) => {
  if (!can(req, 'manageSettings') && !can(req, 'support')) return res.status(403).json({ error: 'Not authorized.' })
  res.json(await templatesPayload())
})

router.put('/templates', async (req, res) => {
  if (!can(req, 'manageSettings')) return res.status(403).json({ error: 'Changing the email wording needs the settings permission.' })
  const before = await getStoredOverrides()
  const { error, overrides } = checkEmailConfig(req.body, before)
  if (error) return res.status(400).json({ error })
  if (JSON.stringify(before) === JSON.stringify(overrides)) return res.json(await templatesPayload())
  await saveEmailOverrides(overrides, req.user.id)

  const changed = []
  for (const k of ['fromName', 'replyTo', 'welcomeEnabled', 'signature']) {
    if (JSON.stringify(before[k]) !== JSON.stringify(overrides[k])) changed.push(k)
  }
  for (const k of TEMPLATE_KEYS) {
    if (JSON.stringify(before.templates?.[k]) !== JSON.stringify(overrides.templates?.[k])) changed.push(k)
  }
  await logAudit({ action: 'email_templates_updated', actor: req.user, details: { changed } })
  res.json(await templatesPayload())
})

// ---------- history of everything sent ----------

const KIND_LABELS = {
  auto_welcome: 'Welcome',
  test: 'Test',
  manual_custom: 'Custom message',
  manual_deposit: 'Deposit confirmation',
  manual_withdrawal: 'Withdrawal confirmation',
  manual_support_custom: 'Support: custom message'
}
function kindLabel(kind) {
  if (KIND_LABELS[kind]) return KIND_LABELS[kind]
  if (kind.startsWith('auto_deposit_')) return `Automatic deposit email (${kind.slice(13)})`
  if (kind.startsWith('auto_withdrawal_')) return `Automatic withdrawal email (${kind.slice(16)})`
  if (kind.startsWith('manual_support_')) return `Support: ${kind.slice(15).replace(/_/g, ' ')}`
  return kind
}

const HISTORY_SELECT = (extra = '') => `
  SELECT e.id, e.kind, e.subject, e.status, e.error, e.provider, e.created_at AS "createdAt"${extra},
         e.user_id AS "userId", COALESCE(e.to_email, u.email) AS "toEmail", u.name AS "clientName",
         e.transaction_id AS "transactionId", e.support_case_id AS "supportCaseId", sc.ref AS "caseRef",
         s.name AS "sentByName"
    FROM sent_emails e
    JOIN users u ON u.id = e.user_id
    LEFT JOIN users s ON s.id = e.sent_by
    LEFT JOIN support_cases sc ON sc.id = e.support_case_id`

router.get('/history', async (req, res) => {
  if (!canSeeHistory(req)) return res.status(403).json({ error: 'Not authorized.' })
  const q = String(req.query.q || '').trim().slice(0, 100)
  const status = ['sent', 'logged', 'skipped', 'failed'].includes(req.query.status) ? req.query.status : null
  const group = ['welcome', 'test', 'manual', 'automatic'].includes(req.query.kind) ? req.query.kind : null
  const page = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1))

  const where = []; const params = []
  if (q) {
    params.push(`%${q.replace(/[%_\\]/g, (c) => '\\' + c)}%`)
    where.push(`(e.subject ILIKE $${params.length} OR COALESCE(e.to_email, u.email) ILIKE $${params.length} OR u.name ILIKE $${params.length})`)
  }
  if (status) { params.push(status); where.push(`e.status = $${params.length}`) }
  if (group === 'welcome') where.push("e.kind = 'auto_welcome'")
  else if (group === 'test') where.push("e.kind = 'test'")
  else if (group === 'manual') where.push("e.kind LIKE 'manual\\_%'")
  else if (group === 'automatic') where.push("(e.kind LIKE 'auto\\_%' AND e.kind <> 'auto_welcome')")
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const { rows: countRows } = await pool.query(`SELECT count(*)::int AS n FROM sent_emails e JOIN users u ON u.id = e.user_id ${clause}`, params)
  const { rows } = await pool.query(
    `${HISTORY_SELECT()} ${clause} ORDER BY e.created_at DESC, e.id DESC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    params
  )
  // A short summary above the list: how many went out and how many failed in the last 7 days.
  const { rows: sum } = await pool.query(
    `SELECT count(*) FILTER (WHERE status = 'sent')::int AS sent, count(*) FILTER (WHERE status = 'failed')::int AS failed,
            count(*) FILTER (WHERE status IN ('logged', 'skipped'))::int AS not_delivered
       FROM sent_emails WHERE created_at > now() - interval '7 days'`
  )
  res.json({
    emails: rows.map((r) => ({ ...r, kindLabel: kindLabel(r.kind) })),
    total: countRows[0].n, page, pageSize: PAGE_SIZE,
    last7Days: { sent: sum[0].sent, failed: sum[0].failed, notDelivered: sum[0].not_delivered }
  })
})

router.get('/history/:id', async (req, res) => {
  if (!canSeeHistory(req)) return res.status(403).json({ error: 'Not authorized.' })
  const { rows } = await pool.query(`${HISTORY_SELECT(', e.body_text AS "bodyText"')} WHERE e.id = $1`, [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'Email not found.' })
  res.json({ email: { ...rows[0], kindLabel: kindLabel(rows[0].kind) } })
})

// ---------- one client ----------

router.get('/:userId', async (req, res) => {
  if (!can(req, 'finance') && !can(req, 'support')) return res.status(403).json({ error: 'Not authorized.' })
  const { rows } = await pool.query(
    `SELECT e.id, e.kind, e.subject, e.status, e.error, e.transaction_id AS "transactionId", e.created_at AS "createdAt",
            sc.ref AS "caseRef", u.name AS "sentByName"
       FROM sent_emails e LEFT JOIN users u ON u.id = e.sent_by LEFT JOIN support_cases sc ON sc.id = e.support_case_id
      WHERE e.user_id = $1 ORDER BY e.created_at DESC, e.id DESC LIMIT 20`,
    [req.params.userId]
  )
  // The client's support cases, so a support email can be tied to one (support permission only).
  let cases = []
  if (can(req, 'support')) {
    cases = (await pool.query(
      "SELECT id, ref, subject, status FROM support_cases WHERE user_id = $1 ORDER BY last_message_at DESC LIMIT 30",
      [req.params.userId]
    )).rows
  }
  res.json({ emails: rows.map((r) => ({ ...r, kindLabel: kindLabel(r.kind) })), cases })
})

router.post('/:userId', async (req, res) => {
  const { template, transactionId, caseId, subject, message, preview } = req.body || {}
  const { rows: found } = await pool.query("SELECT * FROM users WHERE id = $1 AND role = 'user'", [req.params.userId])
  const client = found[0]
  if (!client) return res.status(404).json({ error: 'Client not found.' })

  let mail, kind, txId = null, caseRow = null
  const cleanSubject = String(subject || '').replace(/[\r\n]+/g, ' ').trim()
  const cleanMessage = String(message || '').replace(/\r\n?/g, '\n').trim()
  const checkText = () => {
    if (!cleanSubject || !cleanMessage) return 'Write a subject and a message.'
    if (cleanSubject.length > 150) return 'Keep the subject under 150 characters.'
    if (cleanMessage.length > 5000) return 'Keep the message under 5000 characters.'
    return null
  }

  if (template === 'deposit' || template === 'withdrawal') {
    if (!can(req, 'finance')) return res.status(403).json({ error: 'Sending transaction confirmations needs the finance permission.' })
    const { rows } = await pool.query('SELECT * FROM transactions WHERE id = $1 AND user_id = $2 AND type = $3', [Number(transactionId) || 0, client.id, template])
    if (!rows[0]) return res.status(400).json({ error: `Choose one of this client's ${template}s.` })
    txId = rows[0].id
    mail = await buildTransactionEmail(client, rows[0], eventForStatus(rows[0].status))
    kind = `manual_${template}`
  } else if (template === 'custom') {
    if (!can(req, 'finance') && !can(req, 'support')) return res.status(403).json({ error: 'Not authorized.' })
    const problem = checkText()
    if (problem) return res.status(400).json({ error: problem })
    mail = await buildCustomEmail(client, cleanSubject, cleanMessage)
    kind = 'manual_custom'
  } else if (SUPPORT_TEMPLATES.includes(template) || template === 'support_custom') {
    if (!can(req, 'support')) return res.status(403).json({ error: 'Sending support emails needs the support permission.' })
    // A support email can be about one of THIS client's cases. A case of anybody else is refused.
    if (caseId != null && caseId !== '') {
      const { rows } = await pool.query('SELECT id, ref, subject FROM support_cases WHERE id = $1 AND user_id = $2', [Number(caseId) || 0, client.id])
      if (!rows[0]) return res.status(400).json({ error: "Choose one of this client's support cases." })
      caseRow = rows[0]
    }
    if (template === 'support_custom') {
      const problem = checkText()
      if (problem) return res.status(400).json({ error: problem })
      mail = await buildCustomEmail(client, cleanSubject, cleanMessage, { support: true })
    } else {
      if (!caseRow) return res.status(400).json({ error: 'Choose the support case this email is about.' })
      if (NEEDS_MESSAGE.includes(template) && !cleanMessage) return res.status(400).json({ error: 'Write the message to include in this email.' })
      if (cleanMessage.length > 5000) return res.status(400).json({ error: 'Keep the message under 5000 characters.' })
      // Only what the admin typed goes into the email. Internal notes on the case are never used.
      mail = await buildTemplateEmail(template, client, { caseRef: caseRow.ref, message: cleanMessage })
    }
    kind = `manual_${template}`
  } else {
    return res.status(400).json({ error: 'Choose one of the email types in the list.' })
  }

  // Preview: show exactly what would be sent, and send and record nothing.
  if (preview === true) return res.json({ preview: { to: client.email, subject: mail.subject, text: mail.text } })

  const { rows: recent } = await pool.query("SELECT count(*)::int AS n FROM sent_emails WHERE user_id = $1 AND sent_by IS NOT NULL AND created_at > now() - interval '1 hour'", [client.id])
  if (recent[0].n >= MAX_PER_CLIENT_HOUR) return res.status(429).json({ error: 'That is a lot of emails to one client in an hour. Wait a while before sending more.' })
  const { rows: mine } = await pool.query("SELECT count(*)::int AS n FROM sent_emails WHERE sent_by = $1 AND kind LIKE 'manual\\_%' AND created_at > now() - interval '1 hour'", [req.user.id])
  if (mine[0].n >= MAX_PER_ADMIN_HOUR) return res.status(429).json({ error: 'You have sent a lot of emails in the last hour. Wait a while before sending more.' })

  const result = await sendClientEmail({ user: client, kind, ...mail, sentBy: req.user.id, transactionId: txId, supportCaseId: caseRow?.id ?? null })
  await logAudit({
    action: 'client_email_sent', actor: req.user, targetUserId: client.id, targetUserName: client.name,
    details: { template, subject: mail.subject, status: result.status, transactionId: txId, caseRef: caseRow?.ref || null, emailId: result.id }
  })
  const note = {
    sent: `Email sent to ${client.email}.`,
    logged: 'Test mode: the email was written to the server log, NOT delivered. Set up an email provider to really send.',
    skipped: 'No email provider is set up on the server, so nothing was sent.',
    failed: result.error || 'The email provider refused the message. Check the provider settings.'
  }[result.status]
  res.status(result.status === 'failed' ? 502 : 200).json({ status: result.status, message: note })
})

export default router
