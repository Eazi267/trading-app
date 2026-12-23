import { pool } from '../db.js'
import { sendMailSafe } from './mailer.js'
import { canIssue, issueCode } from './emailCodes.js'

async function brandName() {
  try {
    const { rows } = await pool.query('SELECT data FROM settings WHERE id = 1')
    return rows[0]?.data?.brandName || process.env.APP_NAME || 'Pulse'
  } catch { return process.env.APP_NAME || 'Pulse' }
}

// Emails a verification code. Returns false if throttled (too many recently).
export async function sendVerificationCode(user) {
  if (!(await canIssue(user.id, 'verify_email'))) return false
  const code = await issueCode(user.id, 'verify_email')
  const brand = await brandName()
  await sendMailSafe({
    to: user.email,
    subject: `${brand}: your verification code is ${code}`,
    text: `Hi ${user.name},\n\nYour ${brand} email verification code is:\n\n    ${code}\n\nIt expires in 15 minutes. If you didn't create an account, ignore this email.\n`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>Your ${escapeHtml(brand)} email verification code is:</p><p style="font-size:26px;letter-spacing:4px"><strong>${code}</strong></p><p>It expires in 15 minutes. If you didn't create an account, ignore this email.</p>`
  })
  return true
}

export async function sendPasswordResetCode(user) {
  if (!(await canIssue(user.id, 'password_reset'))) return false
  const code = await issueCode(user.id, 'password_reset')
  const brand = await brandName()
  await sendMailSafe({
    to: user.email,
    subject: `${brand}: your password reset code is ${code}`,
    text: `Hi ${user.name},\n\nUse this code to reset your ${brand} password:\n\n    ${code}\n\nIt expires in 15 minutes. If you didn't ask for this, ignore this email: your password has not been changed.\n`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>Use this code to reset your ${escapeHtml(brand)} password:</p><p style="font-size:26px;letter-spacing:4px"><strong>${code}</strong></p><p>It expires in 15 minutes. If you didn't ask for this, ignore this email: your password has not been changed.</p>`
  })
  return true
}

const OP_TEXT = {
  withdrawal: 'a withdrawal request', deposit: 'a deposit request', wallet: 'saving your withdrawal wallet',
  session: 'starting an investment session', password: 'changing your password'
}

// Emails a one-time code that confirms one sensitive action. Returns false if throttled
// (an earlier, still-valid code is then the one to use).
export async function sendOperationCode(user, operation) {
  const purpose = 'op_' + operation
  if (!(await canIssue(user.id, purpose))) return false
  const code = await issueCode(user.id, purpose)
  const brand = await brandName()
  const what = OP_TEXT[operation] || 'this action'
  await sendMailSafe({
    to: user.email,
    subject: `${brand}: your confirmation code is ${code}`,
    text: `Hi ${user.name},\n\nYour ${brand} confirmation code for ${what} is:\n\n    ${code}\n\nIt expires in 15 minutes. If you didn't just try this, do not share the code and change your password.\n`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>Your ${escapeHtml(brand)} confirmation code for ${escapeHtml(what)} is:</p><p style="font-size:26px;letter-spacing:4px"><strong>${code}</strong></p><p>It expires in 15 minutes. If you didn't just try this, do not share the code and change your password.</p>`
  })
  return true
}

export async function sendPasswordChangedNotice(user) {
  const brand = await brandName()
  await sendMailSafe({
    to: user.email,
    subject: `${brand}: your password was changed`,
    text: `Hi ${user.name},\n\nYour ${brand} password was just changed and all your other sessions were signed out. If this wasn't you, contact support immediately.\n`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>Your ${escapeHtml(brand)} password was just changed and all your other sessions were signed out. If this wasn't you, contact support immediately.</p>`
  })
}

// Sent to the OLD address when the email on an account is changed, so a
// hijacker can't quietly redirect the account without the owner finding out.
export async function sendEmailChangedNotice(oldEmail, name, newEmail) {
  const brand = await brandName()
  await sendMailSafe({
    to: oldEmail,
    subject: `${brand}: the email on your account was changed`,
    text: `Hi ${name},\n\nThe email on your ${brand} account was just changed to ${newEmail}. If this was you, no action is needed. If it wasn't, contact support immediately.\n`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>The email on your ${escapeHtml(brand)} account was just changed to <strong>${escapeHtml(newEmail)}</strong>. If this was you, no action is needed. If it wasn't, contact support immediately.</p>`
  })
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

// Stage 55: security notices about support access to an account. Sent whatever the "automatic emails" switch says,
// like the other account-security emails (password changed, email changed).
export async function sendSupportAccessNotice(user, kind, info = {}) {
  const brand = await brandName()
  const who = info.adminName || 'A support administrator'
  let subject, body
  if (kind === 'started') {
    subject = `${brand}: support opened your account`
    body = `${who} from ${brand} support just opened your account because support access is switched on (key ${info.keyEnding || ''}). Reason given: "${info.reason || 'not given'}". While helping you they can only bind your withdrawal wallet, record a deposit, request a withdrawal or add payment proof; everything is logged under their name and marked "Recorded by support" in your history. You can review every visit, report one, reset the key or turn support access off in Settings, Support access. If this is not expected, turn it off there and contact support.`
  } else if (kind === 'wallet') {
    subject = `${brand}: a withdrawal wallet was saved on your account`
    const wait = info.holdUntil ? ` As a safety wait, withdrawals to this address open on ${new Date(info.holdUntil).toISOString().slice(0, 16).replace('T', ' ')} UTC.` : ''
    body = `${who} saved a withdrawal wallet (${info.method ? String(info.method).toUpperCase() : 'wallet'}${info.chain ? ' on ' + info.chain : ''}, ending ${info.endsWith || '…'}) on your account while helping you.${wait} If this is not the address you gave them, contact support immediately.`
  } else return false
  await sendMailSafe({
    to: user.email,
    subject,
    text: `Hi ${user.name},\n\n${body}\n`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>${escapeHtml(body)}</p>`
  })
  return true
}
