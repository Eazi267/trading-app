import { randomUUID } from 'crypto'
import { pool } from '../db.js'

// One-time, safe fill-in for accounts that have NO notifications yet (they
// were created before notifications were recorded, or inserted by a tool).
// Builds entries from real records only, never invented ones:
//  - clients: their recent approved/pending money events, marked already read
//  - admins:  requests currently waiting for them, unread
// Accounts that already have any notification are never touched, so this is
// harmless to run on every start.
const LABEL = { deposit: 'Deposit', withdrawal: 'Withdrawal', session_settlement: 'Session result', capped_profit_release: 'Profit release', referral_bonus: 'Referral bonus', signup_bonus: 'Welcome bonus' }

export async function backfillNotifications() {
  const { rows: clients } = await pool.query(
    `SELECT u.id FROM users u WHERE u.role = 'user' AND u.is_demo_generated = false
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = u.id)`
  )
  for (const c of clients) {
    const { rows: txs } = await pool.query(
      `SELECT type, amount, status, created_at FROM transactions
        WHERE user_id = $1 AND type = ANY($2) AND status IN ('approved','pending')
        ORDER BY created_at DESC LIMIT 10`,
      [c.id, Object.keys(LABEL)]
    )
    for (const t of txs) {
      const amt = Number(t.amount)
      const pending = t.status === 'pending'
      await pool.query(
        `INSERT INTO notifications (id, user_id, type, title, message, meta, read, created_at)
         VALUES ($1, $2, $3, $4, $5, '{}', $6, $7)`,
        [randomUUID(), c.id, t.type === 'deposit' ? (pending ? 'balance_update' : 'deposit_approved') : t.type === 'withdrawal' ? (pending ? 'balance_update' : 'withdrawal_approved') : 'balance_update',
         `${LABEL[t.type]}${pending ? ' awaiting review' : ''}`,
         `${LABEL[t.type]} of ${amt < 0 ? '-' : ''}$${Math.abs(amt).toFixed(2)}${pending ? ' is waiting for review.' : ' was recorded on your account.'}`,
         !pending, t.created_at]
      )
    }
  }

  const { rows: admins } = await pool.query(
    `SELECT u.id FROM users u WHERE u.role = 'admin' AND u.deactivated_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = u.id)`
  )
  if (admins.length) {
    const { rows: waiting } = await pool.query(
      `SELECT t.type, t.amount, t.created_at, u.name FROM transactions t JOIN users u ON u.id = t.user_id
        WHERE t.status = 'pending' AND t.type IN ('deposit','withdrawal') ORDER BY t.created_at DESC LIMIT 10`
    )
    for (const a of admins) {
      for (const w of waiting) {
        await pool.query(
          `INSERT INTO notifications (id, user_id, type, title, message, meta, read, created_at)
           VALUES ($1, $2, 'admin_request', $3, $4, '{}', false, $5)`,
          [randomUUID(), a.id, `${w.type === 'deposit' ? 'Deposit' : 'Withdrawal'} request waiting`, `${w.name} requested a ${w.type} of $${Number(w.amount).toFixed(2)}.`, w.created_at]
        )
      }
    }
  }
}
