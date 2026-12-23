import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { hasPermission } from '../config/adminTiers.js'

// Stage 49 — the search box at the top of every admin page.
//
// One question, "find this", answered across the three things an admin looks for most:
//   clients       by name, email, phone, account ID (including an old ID the client had before "Update existing IDs")
//   cases         by case ID, subject, client name
//   transactions  by transaction ID or client name   (finance permission only)
// Each group only appears if this admin's role could open that page anyway, so the box can never show
// something the person would be blocked from. It only READS, so nothing is written to the audit log
// (a search leaves no trace and changes no data). Results carry the public (scrambled) ids like every other answer.

const router = Router()

const MIN_LENGTH = 2
const MAX_LENGTH = 60

// Makes the typed text safe to use inside ILIKE: a typed % or _ means itself, not "anything".
export function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`
}

router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  const q = String(req.query.q || '').trim().replace(/\s+/g, ' ').slice(0, MAX_LENGTH)
  const out = { query: q, clients: [], cases: [], transactions: [] }
  if (q.length < MIN_LENGTH) return res.json(out)

  const like = likePattern(q)
  const starts = `${q.replace(/[\\%_]/g, '\\$&')}%`
  const admin = { ...req.user, adminTier: req.user.admin_tier }

  // Clients: any admin may open the client list.
  const clients = await pool.query(
    `SELECT u.id, u.uid, u.name, u.email, u.is_demo_generated, u.deactivated_at
       FROM users u
      WHERE u.role = 'user'
        AND (u.name ILIKE $1 OR u.email ILIKE $1 OR u.uid ILIKE $1 OR COALESCE(u.phone, '') ILIKE $1
             OR EXISTS (SELECT 1 FROM id_aliases a WHERE a.kind = 'account' AND a.entity_id = u.id AND a.old_value ILIKE $1))
      ORDER BY (u.uid ILIKE $2 OR u.email ILIKE $2 OR u.name ILIKE $2) DESC, u.created_at DESC
      LIMIT 6`,
    [like, starts]
  )
  out.clients = clients.rows.map((r) => ({
    id: r.id, uid: r.uid, name: r.name, email: r.email,
    demo: r.is_demo_generated === true, deactivated: !!r.deactivated_at
  }))

  if (hasPermission(admin, 'support') || hasPermission(admin, 'resolve')) {
    const cases = await pool.query(
      `SELECT sc.id, sc.ref, sc.subject, sc.status, sc.user_id, u.name AS user_name
         FROM support_cases sc JOIN users u ON u.id = sc.user_id
        WHERE sc.ref ILIKE $1 OR sc.subject ILIKE $1 OR u.name ILIKE $1
        ORDER BY (sc.status = 'open') DESC, sc.last_message_at DESC
        LIMIT 5`,
      [like]
    )
    out.cases = cases.rows.map((r) => ({ id: r.id, ref: r.ref, subject: r.subject, status: r.status, userId: r.user_id, userName: r.user_name }))
  }

  if (hasPermission(admin, 'finance')) {
    const txs = await pool.query(
      `SELECT t.id, t.ref, t.type, t.amount, t.status, t.user_id, u.name AS user_name
         FROM transactions t JOIN users u ON u.id = t.user_id
        WHERE t.ref ILIKE $1 OR u.name ILIKE $1
        ORDER BY t.created_at DESC
        LIMIT 5`,
      [like]
    )
    out.transactions = txs.rows.map((r) => ({ id: r.id, ref: r.ref, type: r.type, amount: String(r.amount), status: r.status, userId: r.user_id, userName: r.user_name }))
  }

  res.json(out)
})

export default router
