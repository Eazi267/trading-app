import { pool } from '../db.js'
import { logAudit } from './auditLog.js'
import { notify } from './notifications.js'
import { getAccountBalance, getAvailableBalance, getWithdrawableBalance } from './balance.js'
import { getLockedBonuses } from './depositBonuses.js'
import { feeOwedAmount } from './fees.js'
import { settleSession } from './sessions.js'
import { emailMode } from './mailer.js'
import { sendVerificationCode } from './accountEmails.js'
// The real approve / reject / review logic lives in the routes that already had it; support actions call the SAME
// functions, so there is one way to approve a deposit and one way to review an ID, not two copies that could drift.
import { approveTransaction, rejectTransaction } from '../routes/transactions.js'
import { reviewVerification } from '../routes/kyc.js'
import { encodeId } from './publicIds.js'

// Stage 42 — support actions. A permitted admin REQUESTS a change for a client to solve a support case; nothing happens
// until a Super Admin approves it (a Super Admin's own request needs a second, deliberate confirmation: they approve it
// again as a separate step, with their password). This file knows what each kind of request means:
//   checkRequest   — is the request well formed?
//   checkTarget    — is the thing it points at still in the right state? (run when asked AND again when approved)
//   execute        — do it, using the real records and the real business logic, never a shortcut.
// Money is never stored as a number we edit: a credit or deduction is a new 'adjustment' record, and every balance is
// calculated from the records as always.

export const MAX_ADJUSTMENT = 1_000_000

export const KINDS = {
  credit: 'Credit money to a client',
  deduct: 'Deduct money from a client',
  complete_transaction: 'Complete a stuck deposit / withdrawal / fee payment',
  cancel_transaction: 'Cancel a stuck deposit / withdrawal / fee payment',
  release_certification: 'Release funds awaiting certification',
  close_session: 'Force-close a stuck session',
  release_bonus_lock: 'Release a bonus lock early',
  waive_fee: 'Waive (cancel) a fee',
  finish_verification: 'Finish a stuck verification',
  // Stage 43 — about the client's account itself (no money moves, nothing is ever deleted)
  deactivate_account: 'Close an account (deactivate)',
  reactivate_account: 'Reactivate a closed account',
  unbind_wallet: 'Unbind a withdrawal wallet',
  reset_two_factor: 'Reset two-factor login',
  sign_out_everywhere: 'Sign a client out of all devices',
  resend_verification: 'Resend the email verification code'
}

// These act on the whole account, so they have no separate "target": the account itself is the target, and the
// "never two waiting requests for the same thing" index uses the client's id.
const ACCOUNT_KINDS = ['deactivate_account', 'reactivate_account', 'unbind_wallet', 'reset_two_factor', 'sign_out_everywhere', 'resend_verification']

const COMPLETABLE = ['deposit', 'withdrawal', 'fee_payment']
const CERTIFIABLE = ['session_settlement', 'capped_profit_release']
const cents = (n) => Math.round(Number(n) * 100)
const usd = (n) => `$${Number(n).toFixed(2)}`
// "USDT · TRC20 · …a1b2c3": enough to recognise the wallet, never the whole address.
function walletLabel(w) {
  const tail = String(w?.address || '').slice(-6)
  return [w?.method, w?.chain, tail ? `…${tail}` : null].filter(Boolean).join(' · ')
}
const tierOf = (user) => user.admin_tier || user.adminTier || 'super_admin' // same fallback as config/adminTiers.js

export { tierOf }

// ---------- shape of a request ----------

export function checkRequest(body) {
  const b = body || {}
  if (!KINDS[b.kind]) return { error: 'Choose what you want to do.' }
  const userId = Number.isInteger(b.userId) ? b.userId : parseInt(b.userId, 10)
  if (!Number.isInteger(userId)) return { error: 'Choose a client.' }
  // The problem either came through a support case on the support desk (picked from the list: supportCaseId) or from
  // somewhere else, like a phone call (a typed reference). The route turns a picked case into its readable label.
  const supportCaseId = b.supportCaseId === undefined || b.supportCaseId === null || b.supportCaseId === '' ? null
    : Number.isInteger(b.supportCaseId) ? b.supportCaseId : parseInt(b.supportCaseId, 10)
  if (supportCaseId !== null && (!Number.isInteger(supportCaseId) || supportCaseId < 1)) return { error: 'Choose the support case again.' }
  const closeCase = supportCaseId !== null && b.closeCase === true
  let caseRef = typeof b.caseRef === 'string' ? b.caseRef.trim() : ''
  if (supportCaseId === null && !/^[A-Za-z0-9][A-Za-z0-9 _./#-]{2,59}$/.test(caseRef)) {
    return { error: 'Choose the support case, or type a reference if it did not come through the support desk (3–60 letters, numbers or - _ . / #).' }
  }
  if (supportCaseId !== null) caseRef = ''
  const reason = typeof b.reason === 'string' ? b.reason.trim() : ''
  if (reason.length < 10 || reason.length > 1000) return { error: 'Explain why (10–1000 characters). This is for admins only and is kept in the audit log.' }
  const clientNote = typeof b.clientNote === 'string' && b.clientNote.trim() ? b.clientNote.trim().slice(0, 300) : null
  const p = b.params && typeof b.params === 'object' ? b.params : {}
  const params = {}

  if (b.kind === 'credit' || b.kind === 'deduct') {
    const raw = typeof p.amount === 'number' ? String(p.amount) : String(p.amount ?? '').trim()
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) return { error: 'Enter an amount above zero with at most 2 decimal places.' }
    if (Number(raw) > MAX_ADJUSTMENT) return { error: `One adjustment can be at most ${usd(MAX_ADJUSTMENT)}.` }
    params.amount = Number(raw).toFixed(2)
  } else if (b.kind === 'finish_verification') {
    if (!['identity', 'enhanced'].includes(p.track)) return { error: 'Choose which verification to finish.' }
    if (!['approve', 'reject'].includes(p.decision)) return { error: 'Choose approve or reject.' }
    if (p.decision === 'approve' && p.docsChecked !== true) return { error: 'Tick the box to confirm the documents were checked before approving.' }
    if (p.decision === 'reject' && !clientNote) return { error: 'Write the reason the client will be told (so they know what to fix).' }
    params.track = p.track
    params.decision = p.decision
    if (p.decision === 'approve') params.docsChecked = true
    params.targetId = `${p.track}:${userId}`
  } else if (ACCOUNT_KINDS.includes(b.kind)) {
    params.targetId = String(userId)
  } else {
    const id = Number.isInteger(p.targetId) ? p.targetId : parseInt(p.targetId, 10)
    if (!Number.isInteger(id)) return { error: 'Choose what to apply this to.' }
    params.targetId = String(id)
  }
  return { value: { kind: b.kind, userId, caseRef, supportCaseId, closeCase, reason, clientNote, params } }
}

// ---------- the support case a request is about ----------

// How a case is named on a request: its public reference (XM-T-K7R4-M2QX-9).
export const caseLabel = (c) => c.ref || `Case ${encodeId(c.id)}`

// Loads the picked case and checks it really belongs to this client. Returns { case } or { error }.
export async function checkCase(supportCaseId, userId, db = pool) {
  const { rows } = await db.query('SELECT id, ref, user_id, subject, status FROM support_cases WHERE id = $1', [supportCaseId])
  const c = rows[0]
  if (!c || c.user_id !== userId) return { error: 'That support case does not belong to this client. Choose it again.' }
  return { case: c }
}

// When a request that was asked to close its case is carried out: mark the case resolved, leave a message in the
// case thread for the client (what was done, in plain words), and report what happened. Runs inside the approval's
// database transaction, so the case is only closed if the fix really went through. Returns null when nothing to do.
export async function closeLinkedCase(db, action, summary) {
  if (!action.support_case_id || !action.close_case) return null
  const { rows } = await db.query(
    `UPDATE support_cases SET status = 'resolved', last_message_at = now(), unread_for_client = true
      WHERE id = $1 AND status = 'open' RETURNING id, user_id, subject`, [action.support_case_id])
  const c = rows[0]
  if (!c) return null // already resolved by someone else: nothing to close, nothing to say twice
  const { rows: asker } = await db.query('SELECT name FROM users WHERE id = $1', [action.requested_by])
  const body = `Good news: we have resolved this case. The change made on your account: ${summary}.${action.client_note ? ' ' + action.client_note : ''} If anything is still wrong, just reply here and we will reopen it.`
  await db.query(
    `INSERT INTO support_messages (case_id, sender_id, sender_role, sender_name, body) VALUES ($1, $2, 'admin', $3, $4)`,
    [c.id, action.requested_by, asker[0]?.name || 'Support', body])
  return { caseId: c.id, subject: c.subject, body }
}

// ---------- is the target still in the right state? ----------

// Returns { summary, params } (params may gain a display label) or { error }.
export async function checkTarget(kind, userId, params, db = pool) {
  const { rows: users } = await db.query('SELECT id, name, email, role, deactivated_at, bound_wallet, totp_enabled, email_verified_at FROM users WHERE id = $1', [userId])
  const client = users[0]
  if (!client || client.role !== 'user') return { error: 'That is not a client account.' }

  if (kind === 'deactivate_account') {
    if (client.deactivated_at) return { error: 'This account is already closed.' }
    return { summary: 'Close account (the client can no longer sign in)' }
  }
  if (kind === 'reactivate_account') {
    if (!client.deactivated_at) return { error: 'This account is not closed.' }
    return { summary: 'Reactivate closed account' }
  }
  if (kind === 'unbind_wallet') {
    if (!client.bound_wallet) return { error: 'No wallet is bound for this client.' }
    return { summary: `Unbind withdrawal wallet (${walletLabel(client.bound_wallet)})` }
  }
  if (kind === 'reset_two_factor') {
    if (!client.totp_enabled) return { error: 'Two-factor login is not turned on for this client.' }
    return { summary: 'Reset two-factor login (client signs in with password only until they turn it on again)' }
  }
  if (kind === 'sign_out_everywhere') return { summary: 'Sign out of all devices' }
  if (kind === 'resend_verification') {
    if (client.deactivated_at) return { error: 'This account is closed. Reactivate it first.' }
    if (client.email_verified_at) return { error: 'This email address is already verified.' }
    return { summary: `Resend email verification code to ${client.email}` }
  }

  if (kind === 'credit') return { summary: `Credit ${usd(params.amount)}` }
  if (kind === 'deduct') {
    const { available } = await getAvailableBalance(userId, db)
    if (cents(params.amount) > cents(available)) {
      return { error: `This client has ${usd(Math.max(0, available))} available, which is less than ${usd(params.amount)}. Money committed to a running session can't be deducted — close or cancel that session first.` }
    }
    return { summary: `Deduct ${usd(params.amount)}` }
  }

  if (kind === 'complete_transaction' || kind === 'cancel_transaction' || kind === 'release_certification') {
    const { rows } = await db.query('SELECT id, ref, type, amount, status, user_id FROM transactions WHERE id = $1', [params.targetId])
    const tx = rows[0]
    if (!tx || tx.user_id !== userId) return { error: 'That record does not belong to this client.' }
    if (tx.status !== 'pending') return { error: 'That record is no longer waiting — it has already been reviewed.' }
    const allowed = kind === 'release_certification' ? CERTIFIABLE : COMPLETABLE
    if (!allowed.includes(tx.type)) {
      return { error: kind === 'release_certification' ? 'Only a session result or released capped profit can be certified here.' : 'Only a deposit, withdrawal or fee payment can be handled here.' }
    }
    const what = String(tx.type).replace(/_/g, ' ')
    const verb = kind === 'release_certification' ? 'Release' : kind === 'complete_transaction' ? 'Complete' : 'Cancel'
    return { summary: `${verb} ${what} ${tx.ref || encodeId(tx.id)} (${usd(tx.amount)})` }
  }

  if (kind === 'close_session') {
    const { rows } = await db.query('SELECT id, user_id, status, amount FROM trading_sessions WHERE id = $1', [params.targetId])
    const s = rows[0]
    if (!s || s.user_id !== userId) return { error: 'That session does not belong to this client.' }
    if (!['active', 'awaiting_start'].includes(s.status)) return { error: 'That session is already finished.' }
    return { summary: s.status === 'active' ? `Force-close session ${encodeId(s.id)} (${usd(s.amount)})` : `Cancel unstarted session ${encodeId(s.id)} (${usd(s.amount)})` }
  }

  if (kind === 'release_bonus_lock') {
    const { items } = await getLockedBonuses(userId, db)
    const item = items.find((i) => String(i.transactionId) === params.targetId)
    if (!item) return { error: 'That bonus is not found for this client.' }
    if (!item.locked) return { error: 'That bonus is not locked any more.' }
    return { summary: `Release lock on ${String(item.type).replace(/_/g, ' ')} ${item.ref || '#' + item.transactionId} (${usd(item.amount)})` }
  }

  if (kind === 'waive_fee') {
    const { rows } = await db.query("SELECT * FROM transactions WHERE id = $1 AND type = 'fee'", [params.targetId])
    const fee = rows[0]
    if (!fee || fee.user_id !== userId) return { error: 'That fee does not belong to this client.' }
    if (fee.fee_status !== 'outstanding' || feeOwedAmount(fee) <= 0) return { error: 'That fee is not outstanding.' }
    return { summary: `Waive fee ${fee.ref || encodeId(fee.id)} (${usd(feeOwedAmount(fee))} owed)` }
  }

  if (kind === 'finish_verification') {
    const column = params.track === 'enhanced' ? 'kyc_enhanced' : 'kyc'
    const { rows } = await db.query(`SELECT ${column} AS v FROM users WHERE id = $1`, [userId])
    const v = rows[0]?.v
    if (!v) return { error: 'This client has not submitted that verification.' }
    if (v.status !== 'pending') return { error: `That verification is already ${v.status}. Only one waiting for review can be finished here.` }
    return { summary: `${params.decision === 'approve' ? 'Approve' : 'Reject'} ${params.track === 'enhanced' ? 'proof-of-address' : 'identity'} verification` }
  }
  return { error: 'Unknown request.' }
}

// ---------- doing it ----------

// Runs inside the caller's database transaction (`db`). Returns { result, after } on success, or { status, error }.
// `after` (optional) runs once the transaction has committed: notifications to the client.
// `atomic` kinds write only through `db`, so they commit or roll back together with the approval itself.
// The others call the existing business functions (own connections); those re-check their own rules, and the
// approval can only be recorded once they succeed.
export const ATOMIC_KINDS = ['credit', 'deduct', 'release_bonus_lock', 'deactivate_account', 'reactivate_account', 'unbind_wallet', 'reset_two_factor', 'sign_out_everywhere']

export async function execute(db, action, actor) {
  const { kind, user_id: userId, params } = action
  const via = { supportActionId: action.id, caseRef: action.case_ref }

  if (kind === 'credit' || kind === 'deduct') {
    const direction = kind === 'credit' ? 'credit' : 'debit'
    if (direction === 'debit') {
      const { available } = await getAvailableBalance(userId, db)
      if (cents(params.amount) > cents(available)) {
        return { status: 409, error: `This client now has ${usd(Math.max(0, available))} available, which is less than ${usd(params.amount)}.` }
      }
    }
    const { rows } = await db.query(
      `INSERT INTO transactions (user_id, type, amount, status, note, reviewed_by, reviewed_at, details)
       VALUES ($1, 'adjustment', $2, 'approved', $3, $4, now(), $5) RETURNING id, ref`,
      [userId, params.amount, action.client_note, actor.id, JSON.stringify({ direction, supportActionId: action.id, clientNote: action.client_note })]
    )
    const balanceAfter = await getAccountBalance(userId, db)
    return {
      result: { transactionId: rows[0].id, ref: rows[0].ref, direction, amount: params.amount, balanceAfter: Number(balanceAfter.toFixed(2)) },
      after: () => notify(
        userId, 'adjustment',
        direction === 'credit' ? 'Account credited' : 'Account adjusted',
        `${direction === 'credit' ? `${usd(params.amount)} was added to your balance` : `${usd(params.amount)} was taken from your balance`} by our support team.${action.client_note ? ' ' + action.client_note : ''}`,
        { transactionId: rows[0].id, amount: Number(params.amount), direction }
      )
    }
  }

  if (kind === 'release_bonus_lock') {
    // The approval record IS the release: getLockedBonuses() ignores any bonus with an executed release.
    return {
      result: { bonusTransactionId: Number(params.targetId) },
      after: () => notify(userId, 'bonus_unlocked', 'Bonus unlocked', 'Your bonus can now be withdrawn. Our support team released its lock.', { transactionId: Number(params.targetId) })
    }
  }

  // ---- Stage 43: the account itself. Each one writes through `db`, so it commits or rolls back with the approval. ----
  // The audit entries (named like the ones the normal admin screens write) are added after the commit, in `after`.
  const audit = (action, details = {}) => logAudit({ action, actor, targetUserId: userId, details: { ...details, via } })

  if (kind === 'deactivate_account') {
    const { rows } = await db.query(
      "UPDATE users SET deactivated_at = now(), token_version = token_version + 1 WHERE id = $1 AND role = 'user' AND deactivated_at IS NULL RETURNING id", [userId])
    if (!rows[0]) return { status: 409, error: 'This account is already closed.' }
    const { rows: running } = await db.query("SELECT count(*)::int AS n FROM trading_sessions WHERE user_id = $1 AND status IN ('active','awaiting_start')", [userId])
    const balance = await getAccountBalance(userId, db)
    return {
      result: { closed: true, runningSessions: running[0].n, balance: Number(balance.toFixed(2)) },
      after: () => audit('user_deactivated', { runningSessions: running[0].n })
    }
  }

  if (kind === 'reactivate_account') {
    const { rows } = await db.query("UPDATE users SET deactivated_at = NULL WHERE id = $1 AND role = 'user' AND deactivated_at IS NOT NULL RETURNING id", [userId])
    if (!rows[0]) return { status: 409, error: 'This account is not closed.' }
    return {
      result: { reactivated: true },
      after: async () => {
        await audit('user_reactivated')
        await notify(userId, 'support_action', 'Account active again', 'Our support team reactivated your account. Everything is as you left it.', {})
      }
    }
  }

  if (kind === 'unbind_wallet') {
    const { rows: found } = await db.query('SELECT bound_wallet FROM users WHERE id = $1 FOR UPDATE', [userId])
    const previous = found[0]?.bound_wallet
    if (!previous) return { status: 409, error: 'No wallet is bound for this client any more.' }
    await db.query('UPDATE users SET bound_wallet = NULL WHERE id = $1', [userId])
    return {
      result: { unbound: walletLabel(previous) },
      after: async () => {
        await audit('wallet_unbound', { previousMethod: previous.method, previousChain: previous.chain, previousAddress: previous.address })
        await notify(userId, 'support_action', 'Withdrawal wallet unbound', 'Our support team unbound your withdrawal wallet. Save a new one in Settings before your next crypto withdrawal.', {})
      }
    }
  }

  if (kind === 'reset_two_factor') {
    const { rows } = await db.query(
      "UPDATE users SET totp_enabled = false, totp_secret = NULL, totp_recovery = '[]'::jsonb, totp_last_step = 0, token_version = token_version + 1 WHERE id = $1 AND totp_enabled RETURNING id", [userId])
    if (!rows[0]) return { status: 409, error: 'Two-factor login is not turned on for this client any more.' }
    return {
      result: { twoFactor: 'off', signedOutEverywhere: true },
      after: async () => {
        await audit('two_factor_reset_by_support')
        await notify(userId, 'support_action', 'Two-factor login reset', 'Our support team turned off your two-factor login. Sign in with your password, then turn it on again in Settings.', {})
      }
    }
  }

  if (kind === 'sign_out_everywhere') {
    const { rows } = await db.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1 RETURNING id', [userId])
    if (!rows[0]) return { status: 409, error: 'Client not found.' }
    return {
      result: { signedOutEverywhere: true },
      after: async () => {
        await audit('sessions_revoked')
        await notify(userId, 'support_action', 'Signed out of all devices', 'For your security, our support team signed you out of every device. Sign in again with your password.', {})
      }
    }
  }

  if (kind === 'resend_verification') {
    // Sends an email (own connection), so it can't be rolled back; it is only sent once the checks pass.
    if (emailMode() === 'none') return { status: 409, error: 'Email sending is not set up on the server (EMAIL_PROVIDER), so no email can be sent.' }
    const { rows } = await pool.query('SELECT id, name, email, email_verified_at, deactivated_at FROM users WHERE id = $1', [userId])
    const u = rows[0]
    if (!u || u.deactivated_at) return { status: 409, error: 'This account is closed. Reactivate it first.' }
    if (u.email_verified_at) return { status: 409, error: 'This email address is already verified.' }
    const sent = await sendVerificationCode(u)
    if (!sent) return { status: 409, error: 'A code was sent to this client a moment ago. Ask them to check the inbox and spam folder, or try again in a few minutes.' }
    await audit('verification_email_resent', { email: u.email })
    return { result: { email: u.email, mode: emailMode() } }
  }

  if (kind === 'complete_transaction' || kind === 'release_certification') {
    const r = await approveTransaction(Number(params.targetId), actor, via)
    if (r.error) return { status: r.status || 409, error: r.error }
    return { result: { transactionId: r.transaction.id, status: 'approved' } }
  }

  if (kind === 'cancel_transaction') {
    const r = await rejectTransaction(Number(params.targetId), actor, action.client_note, via)
    if (r.error) return { status: r.status || 409, error: r.error }
    return { result: { transactionId: r.transaction.id, status: 'rejected' } }
  }

  if (kind === 'close_session') {
    const { rows } = await pool.query('SELECT * FROM trading_sessions WHERE id = $1 AND user_id = $2', [params.targetId, userId])
    const session = rows[0]
    if (!session) return { status: 409, error: 'That session no longer exists.' }
    if (session.status === 'active') {
      const settled = await settleSession(session, 'support_force_close')
      await logAudit({ action: 'session_closed', actor, targetUserId: userId, details: { sessionId: session.id, payout: settled.payout, rawPnl: settled.rawPnl, excessPending: settled.excessPending, via } })
      return { result: { sessionId: session.id, outcome: 'closed', payout: settled.payout, note: 'The session result is now waiting for certification.' } }
    }
    if (session.status === 'awaiting_start') {
      await pool.query("UPDATE trading_sessions SET status = 'cancelled', closed_at = now() WHERE id = $1 AND status = 'awaiting_start'", [session.id])
      await logAudit({ action: 'session_commitment_cancelled', actor, targetUserId: userId, details: { sessionId: session.id, amount: Number(session.amount), via } })
      await notify(userId, 'session_cancelled', 'Investment commitment cancelled', `Your ${usd(session.amount)} commitment was cancelled by our support team and is available again.`, { sessionId: session.id })
      return { result: { sessionId: session.id, outcome: 'cancelled' } }
    }
    return { status: 409, error: 'That session is already finished.' }
  }

  if (kind === 'waive_fee') {
    const { rows } = await pool.query(
      `UPDATE transactions
          SET fee_status = 'waived',
              details = COALESCE(details, '{}'::jsonb) || jsonb_build_object('waivedAt', now(), 'supportActionId', $2::int)
        WHERE id = $1 AND type = 'fee' AND fee_status = 'outstanding' RETURNING id, ref, amount`,
      [params.targetId, action.id]
    )
    if (!rows[0]) return { status: 409, error: 'That fee is no longer outstanding.' }
    return {
      result: { feeId: rows[0].id, ref: rows[0].ref, status: 'waived' },
      after: () => notify(userId, 'fee_waived', 'Fee waived', `A fee of ${usd(rows[0].amount)} was cancelled by our support team. You owe nothing for it.`, { feeId: rows[0].id })
    }
  }

  if (kind === 'finish_verification') {
    const column = params.track === 'enhanced' ? 'kyc_enhanced' : 'kyc'
    const r = await reviewVerification(userId, column, params.decision === 'approve', action.client_note, actor, via)
    if (r.error) return { status: r.status || 409, error: r.error }
    return { result: { track: params.track, decision: params.decision } }
  }

  return { status: 400, error: 'Unknown request.' }
}

// Everything the request form needs to offer for one client: only things that can actually be acted on right now.
export async function loadClientContext(userId) {
  const { rows: users } = await pool.query('SELECT id, name, email, uid, role, kyc, kyc_enhanced, deactivated_at, bound_wallet, totp_enabled, email_verified_at FROM users WHERE id = $1', [userId])
  const client = users[0]
  if (!client || client.role !== 'user') return null
  const [balance, pendingTx, sessions, fees, locks, waiting, cases] = await Promise.all([
    getWithdrawableBalance(userId),
    pool.query(
      `SELECT id, ref, type, amount, method, created_at FROM transactions
        WHERE user_id = $1 AND status = 'pending' AND type = ANY($2) ORDER BY created_at`, [userId, [...COMPLETABLE, ...CERTIFIABLE]]
    ),
    pool.query("SELECT id, status, amount, committed_at, expires_at FROM trading_sessions WHERE user_id = $1 AND status IN ('active','awaiting_start') ORDER BY committed_at", [userId]),
    pool.query("SELECT * FROM transactions WHERE user_id = $1 AND type = 'fee' AND fee_status = 'outstanding' ORDER BY created_at", [userId]),
    getLockedBonuses(userId),
    pool.query("SELECT id, kind, params, requested_by FROM support_actions WHERE user_id = $1 AND status = 'pending'", [userId]),
    // The client's support cases for the "which case?" list: open ones first, then the most recently resolved.
    pool.query(
      `SELECT sc.id, sc.ref, sc.subject, sc.category, sc.status, sc.created_at, sc.last_message_at,
              (SELECT t.ref FROM transactions t WHERE t.id = sc.related_transaction_id) AS related_transaction_ref,
              (SELECT m.body FROM support_messages m WHERE m.case_id = sc.id AND m.sender_role = 'client' ORDER BY m.created_at LIMIT 1) AS first_message,
              (SELECT count(*)::int FROM support_actions a WHERE a.support_case_id = sc.id AND a.status = 'pending') AS fixes_waiting,
              (SELECT count(*)::int FROM support_actions a WHERE a.support_case_id = sc.id AND a.status = 'executed') AS fixes_done
         FROM support_cases sc WHERE sc.user_id = $1
        ORDER BY (sc.status = 'open') DESC, sc.last_message_at DESC LIMIT 40`, [userId])
  ])
  return {
    client: { id: client.id, name: client.name, email: client.email, uid: client.uid },
    account: {
      closed: !!client.deactivated_at,
      wallet: client.bound_wallet ? walletLabel(client.bound_wallet) : null,
      twoFactor: !!client.totp_enabled,
      emailVerified: !!client.email_verified_at
    },
    balance,
    pendingTransactions: pendingTx.rows.map((t) => ({ id: t.id, ref: t.ref, type: t.type, amount: Number(t.amount), method: t.method, createdAt: t.created_at, certification: CERTIFIABLE.includes(t.type) })),
    sessions: sessions.rows.map((s) => ({ id: s.id, status: s.status, amount: Number(s.amount), committedAt: s.committed_at, expiresAt: s.expires_at })),
    fees: fees.rows.filter((f) => feeOwedAmount(f) > 0).map((f) => ({ id: f.id, ref: f.ref, amount: Number(f.amount), owed: Number(feeOwedAmount(f).toFixed(2)), note: f.note })),
    lockedBonuses: locks.items.filter((i) => i.locked),
    verification: { identity: client.kyc?.status ?? null, enhanced: client.kyc_enhanced?.status ?? null },
    waiting: waiting.rows.map((w) => ({ id: w.id, kind: w.kind, targetId: w.params?.targetId ?? null })),
    cases: cases.rows.map((c) => ({
      id: c.id, label: caseLabel(c), subject: c.subject, category: c.category, status: c.status,
      createdAt: c.created_at, lastMessageAt: c.last_message_at, relatedTransactionRef: c.related_transaction_ref || null,
      preview: c.first_message ? (c.first_message.length > 240 ? c.first_message.slice(0, 240) + '…' : c.first_message) : null,
      fixesWaiting: c.fixes_waiting, fixesDone: c.fixes_done
    }))
  }
}
