import { pool } from '../db.js'
import { sendMail, emailMode } from './mailer.js'
import { autoTransactionEmailsOn } from './appControls.js'
import { getEmailConfig, buildTemplateEmail, buildFreeEmail, frameHtml } from './emailTemplates.js'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const METHODS = { usdt: 'USDT', btc: 'Bitcoin', bank: 'Bank transfer' }

async function brandName() {
  try {
    const { rows } = await pool.query('SELECT data FROM settings WHERE id = 1')
    return rows[0]?.data?.brandName || process.env.APP_NAME || 'Pulse'
  } catch { return process.env.APP_NAME || 'Pulse' }
}

// event: 'received' (just requested) | 'approved' | 'rejected'
export function eventForStatus(status) {
  return status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'received'
}

export async function buildTransactionEmail(user, tx, event) {
  const brand = await brandName()
  const what = tx.type === 'deposit' ? 'deposit' : 'withdrawal'
  const method = METHODS[tx.method] ? ` via ${METHODS[tx.method]}${tx.chain ? ` (${tx.chain})` : ''}` : ''
  const ref = tx.ref || 'your request'
  const when = new Date(tx.created_at || Date.now()).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
  const amount = money(tx.amount)
  const lines = {
    received: {
      subject: `${brand}: we received your ${what} request (${amount})`,
      body: `We received your ${what} request of ${amount}${method}. It is now waiting for review. We'll email you again once it has been reviewed.`
    },
    approved: {
      subject: `${brand}: your ${what} of ${amount} was approved`,
      body: tx.type === 'deposit'
        ? `Your deposit of ${amount}${method} has been confirmed and added to your balance.`
        : `Your withdrawal request of ${amount}${method} has been approved.`
    },
    rejected: {
      subject: `${brand}: your ${what} request (${amount}) was declined`,
      body: `Your ${what} request of ${amount}${method} was declined. If you have questions, please contact support and quote the reference below.`
    }
  }[event]
  const text = `Hi ${user.name},\n\n${lines.body}\n\nReference: ${ref}\nRequested: ${when}\n\nIf you didn't make this request, contact support immediately.\n\n${brand}\n`
  const html = await frameHtml(`<p style="margin:0 0 14px">Hi ${esc(user.name)},</p><p style="margin:0 0 14px">${esc(lines.body)}</p><p style="margin:0 0 14px">Reference: <strong>${esc(ref)}</strong><br>Requested: ${when}</p><p style="margin:0 0 14px">If you didn't make this request, contact support immediately.</p><p style="margin:0">${esc(brand)}</p>`)
  return { subject: lines.subject, text, html }
}

// A free-form message from an admin. support = true ends it with the support signature instead of the brand name.
export async function buildCustomEmail(user, subject, message, { support = false } = {}) {
  return buildFreeEmail(user, subject, message, { support })
}

export { buildTemplateEmail }

// Sends one email to a client and records it in sent_emails (address, text, how it was delivered, the case it belongs to).
// Returns { status: 'sent' | 'logged' | 'skipped' | 'failed', error?, id }.
// `error` is a plain-words reason an admin can act on (see friendlyMailError in mailer.js).
export async function sendClientEmail({ user, kind, subject, text, html, sentBy = null, transactionId = null, supportCaseId = null }) {
  let status, error = null, provider = emailMode()
  try {
    const cfg = await getEmailConfig()
    const r = await sendMail({ to: user.email, subject, text, html, replyTo: cfg.replyTo || undefined, fromName: cfg.fromName || undefined })
    provider = r.mode || provider
    status = r.delivered ? 'sent' : r.mode === 'console' ? 'logged' : 'skipped'
  } catch (err) {
    status = 'failed'; error = String(err.friendly || err.message).slice(0, 300)
    console.error('Client email failed:', err.message)
  }
  const { rows } = await pool.query(
    `INSERT INTO sent_emails (user_id, kind, subject, status, error, sent_by, transaction_id, to_email, body_text, provider, support_case_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [user.id, kind, subject, status, error, sentBy, transactionId, user.email, String(text || '').slice(0, 20000), provider, supportCaseId]
  )
  return { status, error, id: rows[0].id }
}

// The welcome email, sent once when someone signs up (if the admin has not switched it off).
// Never throws and never blocks the sign-up: a broken mail provider must not stop anyone joining.
export function sendWelcomeEmail(user) {
  ;(async () => {
    const cfg = await getEmailConfig()
    if (!cfg.welcomeEnabled) return
    const mail = await buildTemplateEmail('welcome', user)
    await sendClientEmail({ user, kind: 'auto_welcome', ...mail })
  })().catch((err) => console.error('Welcome email failed:', err.message))
}

// Automatic emails about deposits and withdrawals. Does nothing unless the
// super admin switched it on. Never throws and never blocks the request.
export function autoTransactionEmail(tx, event) {
  if (!autoTransactionEmailsOn()) return
  if (tx.type !== 'deposit' && tx.type !== 'withdrawal') return
  ;(async () => {
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [tx.user_id])
    const user = rows[0]
    if (!user || user.deactivated_at) return
    const mail = await buildTransactionEmail(user, tx, event)
    await sendClientEmail({ user, kind: `auto_${tx.type}_${event}`, ...mail, transactionId: tx.id })
  })().catch((err) => console.error('Automatic email failed:', err.message))
}

export { emailMode }
