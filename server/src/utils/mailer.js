
// Sends email. Which provider is chosen with environment variables (server/.env):
//   EMAIL_PROVIDER=smtp    + SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM   (Gmail, Brevo, Zoho, Mailgun SMTP ...)
//                            optional: SMTP_SECURE=true for port 465 (leave out for 587)
//   EMAIL_PROVIDER=resend  + RESEND_API_KEY + EMAIL_FROM="Pulse <noreply@yourdomain.com>"
//   EMAIL_PROVIDER=console (default when NODE_ENV is not production): prints the
//        email in the server log instead of sending it. For local testing only.
// In production with no provider set, nothing is sent (and nothing is printed,
// because some messages contain a secret code).
const isProduction = () => process.env.NODE_ENV === 'production'

function provider() {
  const p = String(process.env.EMAIL_PROVIDER || '').toLowerCase()
  if (p) return p
  return isProduction() ? 'none' : 'console'
}

// Which settings are still missing for the chosen provider (names only, never values).
function missingFor(p) {
  const need = p === 'smtp' ? ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM'] : p === 'resend' ? ['RESEND_API_KEY', 'EMAIL_FROM'] : []
  return need.filter((k) => !process.env[k])
}

// True when real emails can be delivered.
export function emailDeliveryConfigured() {
  const p = provider()
  return (p === 'smtp' || p === 'resend') && missingFor(p).length === 0
}

// 'smtp' | 'resend' = real delivery, 'console' = test mode (server log only), 'none' = nothing can be sent.
// A real provider that is chosen but not fully set up counts as 'none'.
export function emailMode() {
  const p = provider()
  if (p === 'console') return 'console'
  return (p === 'smtp' || p === 'resend') && emailDeliveryConfigured() ? p : 'none'
}

// What the admin screens may show about the setup. Never any password or key.
export function emailSetupInfo() {
  const p = provider()
  return {
    mode: emailMode(),
    chosen: p,
    missing: p === 'smtp' || p === 'resend' ? missingFor(p) : [],
    fromAddress: process.env.EMAIL_FROM ? addressOf(process.env.EMAIL_FROM) : '',
    host: p === 'smtp' ? process.env.SMTP_HOST || '' : ''
  }
}

// "Pulse <noreply@x.com>" -> "noreply@x.com"
export function addressOf(from) {
  const m = /<([^<>]+)>/.exec(String(from || ''))
  return (m ? m[1] : String(from || '')).trim()
}

// The From header: the address always comes from the server settings (the provider only accepts addresses it
// verified), the display name can be chosen on the admin side.
function fromHeader(fromName) {
  const address = addressOf(process.env.EMAIL_FROM)
  const name = String(fromName || '').replace(/[\r\n"<>]/g, ' ').trim()
  if (name) return `"${name}" <${address}>`
  return process.env.EMAIL_FROM
}

function ehloName() {
  const custom = String(process.env.SMTP_EHLO_NAME || '').trim()
  if (/^[A-Za-z0-9.-]{1,100}$/.test(custom)) return custom
  const domain = addressOf(process.env.EMAIL_FROM).split('@')[1]
  return domain && /^[A-Za-z0-9.-]{1,100}$/.test(domain) ? domain : 'localhost'
}

// nodemailer is loaded only when an SMTP email is really sent, so a computer that has not installed it yet
// (npm install nodemailer) can still start the server; sending then fails with a plain instruction instead of a crash.
let nodemailerModule = null
async function loadNodemailer() {
  if (nodemailerModule) return nodemailerModule
  try {
    nodemailerModule = (await import('nodemailer')).default
  } catch {
    throw Object.assign(new Error('The email library is not installed. In the server folder run: npm install nodemailer'), { code: 'NODEMAILER_MISSING' })
  }
  return nodemailerModule
}

let transport = null
let transportKey = ''
async function smtpTransport() {
  const nodemailer = await loadNodemailer()
  const port = Number(process.env.SMTP_PORT) || 587
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465
  const key = [process.env.SMTP_HOST, port, secure, process.env.SMTP_USER, process.env.SMTP_PASS].join('|')
  if (transport && key === transportKey) return transport
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    // The name this server gives when it greets the mail provider. By default it would be the computer's own name
    // (for example "EAZI-LAPTOP"), which providers can copy into the email's hidden headers. Use the sender's domain instead.
    name: ehloName(),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    // A local test server may have no certificate; real providers always do.
    tls: process.env.SMTP_ALLOW_SELF_SIGNED === '1' ? { rejectUnauthorized: false } : undefined
  })
  transportKey = key
  return transport
}

// Turns a provider error into plain words an admin can act on. Never includes passwords or keys.
export function friendlyMailError(err) {
  const code = err?.code || ''
  if (code === 'NODEMAILER_MISSING') return 'The email library is not installed on this computer. In the server folder run: npm install nodemailer, then restart.'
  const response = String(err?.response || err?.message || '')
  if (code === 'EAUTH' || /535|authentication/i.test(response)) return 'The email server refused the username or password (check SMTP_USER and SMTP_PASS; Gmail needs an app password).'
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'EDNS' || code === 'ETIMEDOUT' || code === 'ESOCKET' || code === 'ECONNECTION') return 'Could not reach the email server (check SMTP_HOST and SMTP_PORT).'
  if (/sender|from address|not verified|not allowed/i.test(response)) return 'The email server does not accept this sender address (EMAIL_FROM must be one you verified with the provider).'
  return 'The email provider refused the message.'
}

export async function sendMail({ to, subject, text, html, replyTo, fromName }) {
  const p = provider()
  if (p === 'console') {
    console.log(`\n--- EMAIL (console mode, not really sent) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n--- end email ---\n`)
    return { delivered: false, mode: 'console' }
  }
  if (p === 'smtp') {
    const missing = missingFor('smtp')
    if (missing.length) throw new Error(`EMAIL_PROVIDER=smtp needs ${missing.join(', ')}`)
    try {
      const info = await (await smtpTransport()).sendMail({ from: fromHeader(fromName), to, subject, text, html, replyTo: replyTo || undefined })
      return { delivered: true, mode: 'smtp', messageId: info.messageId }
    } catch (err) {
      console.error('SMTP send failed:', err.code || '', String(err.message).slice(0, 200))
      throw new Error(friendlyMailError(err))
    }
  }
  if (p === 'resend') {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error('EMAIL_PROVIDER=resend needs RESEND_API_KEY and EMAIL_FROM')
    const response = await fetch(process.env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromHeader(fromName), to: [to], subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}) })
    })
    if (!response.ok) {
      const hint = response.status === 401 || response.status === 403
        ? 'Resend refused the key or the sender (check RESEND_API_KEY, and that EMAIL_FROM uses a domain you verified in Resend).'
        : response.status === 422 ? 'Resend did not accept the message (check that EMAIL_FROM is a verified sender).'
        : `The email provider refused the message (HTTP ${response.status}).`
      throw new Error(hint)
    }
    return { delivered: true, mode: 'resend' }
  }
  // Deliberately no subject/body here: some contain a secret code.
  console.warn('An email was NOT sent: no email provider is configured (set EMAIL_PROVIDER).')
  return { delivered: false, mode: 'none' }
}

// Never throws: a broken email provider must not break signup or reveal
// anything to the person on the other end. Failures are only logged.
export async function sendMailSafe(message) {
  try { return await sendMail(message) } catch (err) {
    console.error('Sending email failed:', err.message)
    return { delivered: false }
  }
}
