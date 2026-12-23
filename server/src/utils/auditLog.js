import { pool } from '../db.js'
import { randomUUID } from 'crypto'
import { assistStore } from './assistContext.js'

// Every state-changing action gets an audit entry — same
// non-negotiable rule as the frontend's AuditContext.jsx. actorName
// and targetUserName are denormalized on purpose (see
// sql/001_init.sql's comment): the log has to keep reading correctly
// even after the actor or target is later renamed or deactivated.
export async function logAudit({ action, actor, targetUserId = null, targetUserName = null, details = {} }) {
  // Assist mode (Stage 55): an action the client's own routes would credit to the client is credited to the admin who
  // really did it, and says whom it was for. Entries by anyone else, or about other people, are left alone.
  const assist = assistStore.getStore()
  if (assist && actor?.id === assist.target.id) {
    details = { ...details, viaAssist: true, onBehalfOf: assist.target.name }
    actor = assist.admin
  }
  await pool.query(
    `INSERT INTO audit_log (id, action, actor_id, actor_name, target_user_id, target_user_name, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [randomUUID(), action, actor?.id ?? null, actor?.name ?? 'System', targetUserId, targetUserName, JSON.stringify(details)]
  )
}
