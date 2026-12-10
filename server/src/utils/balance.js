import { pool } from '../db.js'
import { getLockedBonuses } from './depositBonuses.js'

// Shared with routes/users.js's /me/balance endpoint AND
// routes/sessions.js's session-funding check — one balance
// calculation, not two copies that could drift. Mirrors
// getAccountBalance()/getBalanceBreakdown() in AppContext.jsx:
// approved deposit/withdrawal/session_settlement/capped_profit_release/
// referral_bonus/signup_bonus/event_bonus make up the real, certified balance. 'reversal' and 'adjustment' (Stage 42)
// are signed entries: details.direction is 'credit' (adds) or 'debit' (takes away).
// (signup_bonus is created by utils/signupBonus.js — Batch 10 — or, in percentage mode, by utils/depositBonuses.js.)
//
// This function itself was the source of a real bug caught while
// testing Batch 8: referral_bonus was missing from this SUM entirely
// — the transaction recorded correctly and showed up in campaign
// stats, but silently never reached the referrer's actual balance.
// Caught by checking the balance endpoint after a real payout, not
// by reading the code.
export async function getAccountBalance(userId, db = pool) {
  const { rows } = await db.query(
    `SELECT
       COALESCE(SUM(amount) FILTER (WHERE type = 'deposit'), 0) AS deposited,
       COALESCE(SUM(amount) FILTER (WHERE type = 'withdrawal'), 0) AS withdrawn,
       COALESCE(SUM(amount) FILTER (WHERE type = 'session_settlement'), 0) AS settled,
       COALESCE(SUM(amount) FILTER (WHERE type = 'capped_profit_release'), 0) AS released,
       COALESCE(SUM(amount) FILTER (WHERE type IN ('referral_bonus', 'signup_bonus', 'event_bonus')), 0) AS referred,
       COALESCE(SUM(CASE WHEN details->>'direction' = 'debit' THEN -amount ELSE amount END) FILTER (WHERE type IN ('reversal', 'adjustment')), 0) AS reversed
     FROM transactions
     WHERE user_id = $1 AND status = 'approved'`,
    [userId]
  )
  const { deposited, withdrawn, settled, released, referred, reversed } = rows[0]
  return Number(deposited) - Number(withdrawn) + Number(settled) + Number(released) + Number(referred) + Number(reversed)
}

// available = what a client can actually withdraw or commit to a NEW
// session — deliberately excludes capital already tied up in an
// active or awaiting_start session, same as getBalanceBreakdown()'s
// `pending` on the frontend.
export async function getAvailableBalance(userId, db = pool) {
  const total = await getAccountBalance(userId, db)
  const { rows } = await db.query(
    "SELECT COALESCE(SUM(amount), 0) AS pending FROM trading_sessions WHERE user_id = $1 AND status IN ('active', 'awaiting_start')",
    [userId]
  )
  const pending = Number(rows[0].pending)
  return { total, available: total - pending, pending }
}

// withdrawable = what a client can actually TAKE OUT. Same as `available`, minus any bonus that is still locked
// (Stage 41): a locked bonus is in the balance and can be traded with, but it can't leave until its condition
// (N sessions completed, or N days) is met. Withdrawals use this; funding a session still uses `available`.
export async function getWithdrawableBalance(userId) {
  const { total, available, pending } = await getAvailableBalance(userId)
  const { lockedTotal } = await getLockedBonuses(userId)
  return { total, available, pending, locked: lockedTotal, withdrawable: Math.max(0, available - lockedTotal) }
}
