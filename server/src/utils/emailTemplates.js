import { pool } from '../db.js'

// The wording of the emails the platform writes itself (welcome and support emails), and how they are put together.
// Admins can change the wording in Business Settings -> Email settings. Only the changes are stored (in app_settings,
// which is NOT the public settings document, so nothing here is visible to visitors).
// Placeholders such as {{name}} are filled in per client. Everything inserted into an email is escaped, so a client
// called "<script>" can never put markup into the HTML that is sent.

export const TEMPLATE_KEYS = ['welcome', 'support_received', 'support_reply', 'support_more_info', 'support_resolved']
export const TEMPLATE_LABELS = {
  welcome: 'Welcome email (sent when someone signs up)',
  support_received: 'Support: we received your request',
  support_reply: 'Support: reply to your case',
  support_more_info: 'Support: we need more information',
  support_resolved: 'Support: your case is resolved'
}
// Which placeholders each email can use. {{message}} is what the admin types when sending.
export const PLACEHOLDERS = ['name', 'brand', 'email', 'case', 'message']

export const DEFAULT_CONFIG = {
  fromName: '',
  replyTo: '',
  welcomeEnabled: true,
  signature: 'Kind regards,\nThe {{brand}} support team',
  templates: {
    welcome: {
      subject: 'Welcome to {{brand}}, {{name}}',
      body: 'Hi {{name}},\n\nWelcome to {{brand}}. Your account has been created with {{email}}.\n\nThree first steps:\n1. Verify your email address with the code we sent you.\n2. Request a deposit from the Deposit page. Deposits are reviewed before they reach your balance.\n3. Choose a tier and start a session when you are ready.\n\nIf you have a question, open the Support page in your account any time and we will help.'
    },
    support_received: {
      subject: 'We received your request ({{case}})',
      body: 'Hi {{name}},\n\nThank you for contacting us. We received your support request (reference {{case}}) and our team will reply as soon as possible.\n\n{{message}}'
    },
    support_reply: {
      subject: 'Re: your support request ({{case}})',
      body: 'Hi {{name}},\n\n{{message}}\n\nYou can reply from the Support page in your account (reference {{case}}).'
    },
    support_more_info: {
      subject: 'We need a little more information ({{case}})',
      body: 'Hi {{name}},\n\nTo continue with your request (reference {{case}}) we need a little more information from you:\n\n{{message}}\n\nPlease reply from the Support page in your account.'
    },
    support_resolved: {
      subject: 'Your support request is resolved ({{case}})',
      body: 'Hi {{name}},\n\nWe have resolved your support request (reference {{case}}).\n\n{{message}}\n\nIf something is still not right, reply from the Support page and we will look again.'
    }
  }
}

const LIMITS = { subject: 150, body: 5000, signature: 400, fromName: 60, replyTo: 120 }
const PH_RE = /\{\{\s*([A-Za-z_]+)\s*\}\}/g
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/

// ---------- stored overrides ----------

let cache = null
let cacheAt = 0

function merge(stored) {
  const s = stored && typeof stored === 'object' ? stored : {}
  const templates = {}
  for (const key of TEMPLATE_KEYS) {
    const own = s.templates?.[key]
    templates[key] = { ...DEFAULT_CONFIG.templates[key], ...(own ? { subject: own.subject, body: own.body } : {}), edited: !!own }
  }
  return {
    fromName: typeof s.fromName === 'string' ? s.fromName : DEFAULT_CONFIG.fromName,
    replyTo: typeof s.replyTo === 'string' ? s.replyTo : DEFAULT_CONFIG.replyTo,
    welcomeEnabled: typeof s.welcomeEnabled === 'boolean' ? s.welcomeEnabled : DEFAULT_CONFIG.welcomeEnabled,
    signature: typeof s.signature === 'string' ? s.signature : DEFAULT_CONFIG.signature,
    templates
  }
}

export async function getEmailConfig() {
  if (cache && Date.now() - cacheAt < 15_000) return cache
  let stored = null
  try {
    const { rows } = await pool.query("SELECT value FROM app_settings WHERE key = 'email_config'")
    stored = rows[0]?.value || null
  } catch (err) { console.error('Could not read email settings:', err.message) }
  cache = merge(stored)
  cacheAt = Date.now()
  return cache
}

export async function getStoredOverrides() {
  const { rows } = await pool.query("SELECT value FROM app_settings WHERE key = 'email_config'")
  return rows[0]?.value && typeof rows[0].value === 'object' ? rows[0].value : {}
}

export async function saveEmailOverrides(overrides, userId) {
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_by) VALUES ('email_config', $1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [JSON.stringify(overrides), userId]
  )
  cache = null
}

// ---------- checking what an admin sends us ----------

export function findPlaceholders(text) {
  return Array.from(String(text).matchAll(PH_RE), (m) => m[1].toLowerCase())
}

// Returns { error } or { overrides } = the new full set of stored changes (existing ones kept, given ones replaced).
//   fromName / replyTo / signature: text ('' puts the standard value back)
//   welcomeEnabled: true / false
//   templates: { welcome: { subject, body } | null (null = back to the standard wording), ... }
export function checkEmailConfig(input, existing = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'The email settings are not valid.' }
  const out = { ...existing, templates: { ...(existing.templates || {}) } }

  if ('fromName' in input) {
    if (typeof input.fromName !== 'string') return { error: 'The sender name must be text.' }
    const v = input.fromName.trim()
    if (v.length > LIMITS.fromName) return { error: `The sender name can be up to ${LIMITS.fromName} characters.` }
    if (/[\r\n"<>]/.test(v)) return { error: 'The sender name cannot contain quotes, < > or line breaks.' }
    if (v) out.fromName = v; else delete out.fromName
  }
  if ('replyTo' in input) {
    if (typeof input.replyTo !== 'string') return { error: 'The reply-to address must be text.' }
    const v = input.replyTo.trim()
    if (v && (v.length > LIMITS.replyTo || !EMAIL_RE.test(v))) return { error: 'The reply-to address is not a valid email address.' }
    if (v) out.replyTo = v; else delete out.replyTo
  }
  if ('welcomeEnabled' in input) {
    if (typeof input.welcomeEnabled !== 'boolean') return { error: 'The welcome email switch must be on or off.' }
    out.welcomeEnabled = input.welcomeEnabled
  }
  if ('signature' in input) {
    if (typeof input.signature !== 'string') return { error: 'The signature must be text.' }
    const v = input.signature.replace(/\r\n?/g, '\n').trim()
    if (v.length > LIMITS.signature) return { error: `The signature can be up to ${LIMITS.signature} characters.` }
    const bad = findPlaceholders(v).find((p) => !PLACEHOLDERS.includes(p))
    if (bad) return { error: `The signature uses {{${bad}}}, which does not exist. You can use: ${PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ')}.` }
    if (v) out.signature = v; else delete out.signature
  }
  if ('templates' in input) {
    if (!input.templates || typeof input.templates !== 'object' || Array.isArray(input.templates)) return { error: 'The email texts are not valid.' }
    for (const key of Object.keys(input.templates)) {
      if (!TEMPLATE_KEYS.includes(key)) continue // unknown emails are ignored
      const t = input.templates[key]
      if (t === null) { delete out.templates[key]; continue }
      if (!t || typeof t !== 'object' || typeof t.subject !== 'string' || typeof t.body !== 'string') return { error: 'Each email needs a subject and a text.' }
      const subject = t.subject.replace(/[\r\n]+/g, ' ').trim()
      const body = t.body.replace(/\r\n?/g, '\n').trim()
      const label = TEMPLATE_LABELS[key].split(' (')[0]
      if (!subject || !body) return { error: `"${label}" needs both a subject and a text.` }
      if (subject.length > LIMITS.subject) return { error: `The subject of "${label}" can be up to ${LIMITS.subject} characters.` }
      if (body.length > LIMITS.body) return { error: `The text of "${label}" can be up to ${LIMITS.body} characters.` }
      const bad = [...findPlaceholders(subject), ...findPlaceholders(body)].find((p) => !PLACEHOLDERS.includes(p))
      if (bad) return { error: `"${label}" uses {{${bad}}}, which does not exist. You can use: ${PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ')}.` }
      out.templates[key] = { subject, body }
    }
  }
  return { overrides: out }
}

// ---------- building an email ----------

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const oneLine = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim()

export function fill(text, vars) {
  return String(text).replace(PH_RE, (_, name) => {
    const v = vars[name.toLowerCase()]
    return v === undefined || v === null ? '' : String(v)
  })
}

// "a\n\nb\nc" -> <p>a</p><p>b<br>c</p> (escaped)
export function textToHtml(text) {
  return String(text).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
}

export async function loadBrand() {
  try {
    const { rows } = await pool.query('SELECT data FROM settings WHERE id = 1')
    const d = rows[0]?.data || {}
    const accent = /^#[0-9a-fA-F]{6}$/.test(d.colorScheme?.accent || '') ? d.colorScheme.accent : '#c8962a'
    return { name: oneLine(d.brandName) || process.env.APP_NAME || 'Pulse', accent }
  } catch { return { name: process.env.APP_NAME || 'Pulse', accent: '#c8962a' } }
}

// The same simple frame around every email: brand bar, the message, a short footer.
export function wrapHtml(brand, innerHtml) {
  return `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1b1a17">` +
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e6dfd0;border-radius:14px;overflow:hidden">` +
    `<div style="padding:18px 24px;background:#0b0c0f;border-bottom:3px solid ${brand.accent};color:#ffffff;font-size:18px;font-weight:700">${esc(brand.name)}</div>` +
    `<div style="padding:24px;font-size:15px;line-height:1.6">${innerHtml}</div>` +
    `<div style="padding:14px 24px;background:#faf8f3;color:#7a7466;font-size:12px;line-height:1.5">You received this email because you have an account with ${esc(brand.name)}. We will never ask for your password or your one-time codes.</div>` +
    `</div></body></html>`
}

// key: a TEMPLATE_KEYS entry. user: { name, email }. extras: { caseRef, message }.
// Returns { subject, text, html }. Support emails end with the signature; the welcome email ends with the brand name.
export async function buildTemplateEmail(key, user, extras = {}) {
  const cfg = await getEmailConfig()
  const brand = await loadBrand()
  const t = cfg.templates[key]
  if (!t) throw new Error('Unknown email type.')
  const vars = { name: oneLine(user.name), brand: brand.name, email: user.email, case: extras.caseRef || '', message: String(extras.message || '').trim() }
  const subject = oneLine(fill(t.subject, vars)).slice(0, 200)
  let body = fill(t.body, vars).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  const closing = key === 'welcome' ? brand.name : fill(cfg.signature, vars).trim()
  const text = closing ? `${body}\n\n${closing}\n` : `${body}\n`
  return { subject, text, html: wrapHtml(brand, textToHtml(text)) }
}

// A free-form message from an admin (no template): greeting, the message, the signature.
export async function buildFreeEmail(user, subject, message, { support = false } = {}) {
  const cfg = await getEmailConfig()
  const brand = await loadBrand()
  const vars = { name: oneLine(user.name), brand: brand.name, email: user.email, case: '', message: '' }
  const closing = support ? fill(cfg.signature, vars).trim() : brand.name
  const text = `Hi ${vars.name},\n\n${String(message).replace(/\r\n?/g, '\n').trim()}\n\n${closing}\n`
  return { subject: oneLine(subject), text, html: wrapHtml(brand, textToHtml(text)) }
}

// Used to give the existing transaction emails the same frame.
export async function frameHtml(innerHtml) {
  return wrapHtml(await loadBrand(), innerHtml)
}
