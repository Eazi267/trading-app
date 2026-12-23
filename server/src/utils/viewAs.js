import { randomUUID } from 'crypto'
import { pool } from '../db.js'
import { logAudit } from './auditLog.js'
import { readViewAsCookie, clearViewAsCookie } from './authCookie.js'

// "Sign in as this client" (Stage 54). A super admin opens a VIEW-ONLY look at a client's account for support.
//   - lasts VIEW_AS_MINUTES, no extending (start again, with a new reason)
//   - tied to the admin's own login (the row only works for the admin who started it, while that admin is signed in)
//   - nothing can be changed while it is open: middleware/auth.js refuses every request that is not a plain read
//   - every start, refusal and end is written to the audit log (the secret id is never written there)
export const VIEW_AS_MINUTES = 30
// Stage 55/56 "assist" mode (allowed only while the client's standing support access is switched on): no countdown for the person helping. It ends when they press
// Finish, or if nothing at all happens for ASSIST_IDLE_MINUTES (default 30; a screen left open must not stay powerful), and
// at the very latest after ASSIST_MAX_HOURS.
export const ASSIST_MAX_HOURS = 12
export function assistIdleMinutes() {
  const n = Number(process.env.ASSIST_IDLE_MINUTES)
  return Number.isFinite(n) && n >= 5 ? Math.min(240, Math.floor(n)) : 30
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Ends one view (if it is still open) and records it. Returns the finished row, or null if it had already ended.
// `adminId` (optional): only end it if it belongs to this admin, so one admin can never end another's view by accident.
export async function endViewAs(id, how, adminId = null) {
  if (!UUID.test(String(id))) return null
  const { rows } = await pool.query(
    `WITH done AS (
       UPDATE view_as_sessions
          SET ended_at  = CASE WHEN $2::text = 'expired' OR (expires_at <= now() AND $2::text IN ('exit', 'signed_out')) THEN expires_at ELSE now() END,
              ended_how = CASE WHEN expires_at <= now() AND $2::text IN ('exit', 'signed_out') THEN 'expired' ELSE $2::text END
        WHERE id = $1 AND ended_at IS NULL AND ($3::int IS NULL OR admin_id = $3)
        RETURNING *)
     SELECT d.*, a.name AS admin_name, u.name AS user_name
       FROM done d JOIN users a ON a.id = d.admin_id JOIN users u ON u.id = d.user_id`,
    [id, how, adminId]
  )
  const row = rows[0]
  if (!row) return null
  const minutes = Math.round(((new Date(row.ended_at) - new Date(row.started_at)) / 60000) * 10) / 10
  await logAudit({
    action: row.mode === 'assist' ? 'assist_ended' : 'view_as_ended',
    actor: { id: row.admin_id, name: row.admin_name },
    targetUserId: row.user_id,
    targetUserName: row.user_name,
    details: { how: row.ended_how, minutes }
  })
  return row
}

// Opens a view for `admin` on `target` (checks are in routes/viewAs.js). Any view this admin still had open is ended first.
// mode 'view' = look only, 30 minutes. mode 'assist' = opened with the client's key (keyId), no countdown (see ASSIST_* above).
export async function startViewAs({ admin, target, reason, mode = 'view', keyId = null }) {
  const { rows: open } = await pool.query('SELECT id FROM view_as_sessions WHERE admin_id = $1 AND ended_at IS NULL', [admin.id])
  for (const o of open) await endViewAs(o.id, 'replaced')
  const id = randomUUID()
  const minutes = mode === 'assist' ? ASSIST_MAX_HOURS * 60 : VIEW_AS_MINUTES
  const { rows } = await pool.query(
    `INSERT INTO view_as_sessions (id, admin_id, user_id, reason, expires_at, mode, key_id)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval, $6, $7) RETURNING started_at, expires_at`,
    [id, admin.id, target.id, reason, String(minutes), mode, keyId]
  )
  await logAudit({
    action: mode === 'assist' ? 'assist_started' : 'view_as_started',
    actor: admin,
    targetUserId: target.id,
    targetUserName: target.name,
    details: mode === 'assist'
      ? { reason, mode: 'assist (client\'s standing support access)', keyEnding: keyId ? await keyHint(keyId) : null }
      : { reason, minutes: VIEW_AS_MINUTES, mode: 'view only' }
  })
  return { id, startedAt: rows[0].started_at, expiresAt: rows[0].expires_at, mode, minutes }
}

async function keyHint(keyId) {
  const { rows } = await pool.query('SELECT code_hint FROM support_access_keys WHERE id = $1', [keyId])
  return rows[0]?.code_hint || null
}

// Used by requireAuth: does this request carry a valid view for this (already authenticated) admin?
// Returns { session, target } or null. A stale or invalid cookie is simply dropped (and cleared), so the admin carries on as themselves.
export async function resolveViewAs(req, res, admin) {
  const id = readViewAsCookie(req)
  if (!id) return null
  const drop = () => { clearViewAsCookie(res); return null }
  if (!UUID.test(id)) return drop()
  const { rows } = await pool.query('SELECT * FROM view_as_sessions WHERE id = $1 AND admin_id = $2 AND ended_at IS NULL', [id, admin.id])
  const session = rows[0]
  if (!session) return drop()
  if (new Date(session.expires_at) <= new Date()) { await endViewAs(id, 'expired'); return drop() }
  if (session.mode === 'assist' && Date.now() - new Date(session.last_active_at).getTime() > assistIdleMinutes() * 60000) { await endViewAs(id, 'idle'); return drop() }
  const { rows: users } = await pool.query('SELECT * FROM users WHERE id = $1', [session.user_id])
  const target = users[0]
  if (!target || target.deactivated_at || target.role !== 'user') { await endViewAs(id, 'target_unavailable'); return drop() }
  return { session, target }
}

// Ends the view this browser still carries (used when the admin signs out), best effort.
export async function endViewAsFromRequest(req, how) {
  const id = readViewAsCookie(req)
  if (id) await endViewAs(id, how)
}

// Run every few seconds by the background sweep: views whose time ran out (or assist sessions left idle) without anyone touching them still get an end record.
export async function sweepExpiredViewAs() {
  const { rows } = await pool.query('SELECT id FROM view_as_sessions WHERE ended_at IS NULL AND expires_at <= now()')
  for (const r of rows) await endViewAs(r.id, 'expired')
  const { rows: idle } = await pool.query(
    "SELECT id FROM view_as_sessions WHERE ended_at IS NULL AND mode = 'assist' AND last_active_at < now() - ($1 || ' minutes')::interval",
    [String(assistIdleMinutes())]
  )
  for (const r of idle) await endViewAs(r.id, 'idle')
}

// Ends every assist visit that is still open on this client (they reset or turned off support access, or reported a visit).
export async function endAssistVisitsFor(userId, how) {
  const { rows } = await pool.query("SELECT id FROM view_as_sessions WHERE user_id = $1 AND mode = 'assist' AND ended_at IS NULL", [userId])
  for (const r of rows) await endViewAs(r.id, how)
  return rows.length
}

// Called on each request an admin makes in assist mode, so "idle" means "no clicks at all". At most one write every 20 seconds.
export async function touchAssist(sessionId) {
  await pool.query("UPDATE view_as_sessions SET last_active_at = now() WHERE id = $1 AND last_active_at < now() - interval '20 seconds'", [sessionId]).catch(() => {})
}
