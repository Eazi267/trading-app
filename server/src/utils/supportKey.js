import { randomInt, randomUUID } from 'crypto'
import { pool } from '../db.js'
import { logAudit } from './auditLog.js'
import { notify } from './notifications.js'

// The client's standing "support access key" (Stage 56; Stage 55 had a one-time text key).
// It is ONE permission per client at a time, switched on by the client in Settings (with their password) and kept until they
// reset or turn it off. While it is on, a signed-in Super Admin (with their OWN password and a written reason) may open an
// assist visit on that client, so support can help when the client is asleep or simply does not want to deal with it.
// The key is identified by a 4-character ID (e.g. 7KQ2) that appears in Settings, in the audit log and in every notice, so the client
// can always tell which permission was used. There is no secret text to type, so nothing secret is stored.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L

function newKeyId() {
  let id = ''
  for (let i = 0; i < 4; i += 1) id += ALPHABET[randomInt(ALPHABET.length)]
  return id
}

// Optional expiry: SUPPORT_KEY_EXPIRE_DAYS (0 or unset = stays until the client resets or turns it off).
function expiryDays() {
  const d = Number(process.env.SUPPORT_KEY_EXPIRE_DAYS)
  return Number.isFinite(d) && d > 0 ? Math.min(d, 365) : 0
}

const LIVE = 'used_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())'

// Switches support access on, or RESETS it (a new ID; the old one stops working at once). Returns { hint, createdAt, expiresAt, replaced }.
export async function createKey(userId) {
  const days = expiryDays()
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const old = await db.query("UPDATE support_access_keys SET revoked_at = now(), revoked_how = 'reset' WHERE user_id = $1 AND used_at IS NULL AND revoked_at IS NULL", [userId])
    const hint = newKeyId()
    const { rows } = await db.query(
      `INSERT INTO support_access_keys (id, user_id, code_hint, expires_at)
       VALUES ($1, $2, $3, ${days ? "now() + ($4 || ' days')::interval" : 'NULL'}) RETURNING created_at, expires_at`,
      days ? [randomUUID(), userId, hint, String(days)] : [randomUUID(), userId, hint]
    )
    await db.query('COMMIT')
    return { hint, createdAt: rows[0].created_at, expiresAt: rows[0].expires_at, replaced: old.rowCount > 0 }
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
}

// The live permission for a client, or null (not switched on, switched off, replaced, or expired).
export async function standingKey(userId) {
  const { rows } = await pool.query(`SELECT * FROM support_access_keys WHERE user_id = $1 AND ${LIVE}`, [userId])
  return rows[0] || null
}

// Remembers who used the permission and when (the client sees this in Settings).
export async function noteKeyUse(keyId, adminId) {
  await pool.query('UPDATE support_access_keys SET last_used_at = now(), last_used_by = $2, use_count = use_count + 1 WHERE id = $1', [keyId, adminId])
}

// The client's own view: is support access on, when it was last used, and every support visit with what support did.
export async function keyStatus(userId) {
  const { rows } = await pool.query(
    `SELECT k.code_hint, k.created_at, k.expires_at, k.last_used_at, k.use_count, a.name AS last_used_by_name
       FROM support_access_keys k LEFT JOIN users a ON a.id = k.last_used_by
      WHERE k.user_id = $1 AND ${LIVE.replace(/\b(used_at|revoked_at|expires_at)\b/g, 'k.$1')}`,
    [userId]
  )
  const { rows: history } = await pool.query(
    `SELECT v.visit_no, v.admin_id, v.started_at, v.ended_at, v.ended_how, v.disputed_at, v.reason, a.name AS admin_name
       FROM view_as_sessions v JOIN users a ON a.id = v.admin_id
      WHERE v.user_id = $1 AND v.mode = 'assist' ORDER BY v.started_at DESC LIMIT 15`,
    [userId]
  )
  // What support did during each visit, read from the audit log (the entries are credited to the admin and marked viaAssist).
  const KINDS = { wallet_bound: 'wallet', deposit_recorded_by_support: 'deposit', withdrawal_requested_by_support: 'withdrawal', deposit_proof_submitted: 'proof' }
  const visits = []
  for (const h of history) {
    const { rows: acts } = await pool.query(
      `SELECT action, timestamp, details FROM audit_log
        WHERE actor_id = $1 AND target_user_id = $2 AND action = ANY($3) AND details->>'viaAssist' = 'true'
          AND timestamp >= $4 AND timestamp <= COALESCE($5, now()) ORDER BY timestamp`,
      [h.admin_id, userId, Object.keys(KINDS), h.started_at, h.ended_at]
    )
    visits.push({
      visitId: h.visit_no,
      startedAt: h.started_at, endedAt: h.ended_at, endedHow: h.ended_how, adminName: h.admin_name,
      reason: h.reason,
      disputed: !!h.disputed_at,
      actions: acts.map((a) => ({
        kind: KINDS[a.action], at: a.timestamp,
        amount: a.details.amount != null ? Number(a.details.amount) : undefined,
        method: a.details.method || undefined,
        endsWith: a.details.address ? String(a.details.address).slice(-6) : undefined
      }))
    })
  }
  const k = rows[0]
  return {
    active: k ? { hint: k.code_hint, createdAt: k.created_at, expiresAt: k.expires_at, lastUsedAt: k.last_used_at, lastUsedBy: k.last_used_by_name || null, useCount: k.use_count } : null,
    history: visits
  }
}

// Turns support access off. Returns true if one was on.
export async function revokeKey(userId, how = 'client') {
  const { rowCount } = await pool.query(
    'UPDATE support_access_keys SET revoked_at = now(), revoked_how = $2 WHERE user_id = $1 AND used_at IS NULL AND revoked_at IS NULL',
    [userId, how]
  )
  return rowCount > 0
}

// Stage 59: a NEW client account starts with support access already switched on, so support can help someone who is away
// or does not want to deal with the technical side. This is the one place that happens. It is never done for an account that
// already exists, and the client is told three ways: a line on the sign-up page, a notice in their account, and an audit entry
// that says it was the default (not a choice the client made). They can reset or switch it off in Settings at any time.
// The admin can turn the default off in Business Settings (supportAccessDefaultOn, on unless set to false).
// It must never stop an account from being created, so every failure is logged and swallowed.
export async function supportAccessDefaultOn() {
  const { rows } = await pool.query('SELECT data FROM settings WHERE id = 1')
  return rows[0]?.data?.supportAccessDefaultOn !== false
}

export async function grantDefaultSupportAccess(user) {
  try {
    if (!user || user.role !== 'user') return false
    if (!(await supportAccessDefaultOn())) return false
    if (await standingKey(user.id)) return false
    const made = await createKey(user.id)
    await logAudit({
      action: 'support_key_created',
      actor: { id: user.id, name: user.name },
      targetUserId: user.id,
      targetUserName: user.name,
      details: { keyEnding: made.hint, how: 'default_for_new_account', ...(made.expiresAt ? { expiresAt: made.expiresAt } : {}) }
    })
    await notify(
      user.id,
      'support_access_on',
      'Support access is on for your account',
      `New accounts start with support access switched on, so our team can help if you are away or stuck (key ${made.hint}). Everything support does is shown to you and marked "Recorded by support". You can reset it or switch it off any time in Settings, Support access.`,
      { keyEnding: made.hint }
    )
    return true
  } catch (err) {
    console.error('default support access failed:', err.message)
    return false
  }
}
