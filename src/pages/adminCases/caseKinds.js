// Stage 42/43 — the fifteen things a support case can ask for, in plain words. Used by the request form and the list.
// (Admin pages stay in English on purpose — only client pages are translated.)
export const KINDS = [
  { id: 'credit', label: 'Credit money', short: 'Credit', group: 'Money', help: "Adds money to the client's balance as a new 'Account adjustment' record. The client is notified." },
  { id: 'deduct', label: 'Deduct money', short: 'Deduct', group: 'Money', help: "Takes money out of the client's available balance as a new record. Money inside a running session can't be deducted." },
  { id: 'complete_transaction', label: 'Complete a stuck deposit / withdrawal / fee payment', short: 'Complete', group: 'Stuck items', help: 'Approves the item exactly as Finance would, with the same checks (and the deposit bonus, if one applies).' },
  { id: 'cancel_transaction', label: 'Cancel a stuck deposit / withdrawal / fee payment', short: 'Cancel', group: 'Stuck items', help: 'Rejects the item. No money moves. The reason you write for the client is shown to them.' },
  { id: 'release_certification', label: 'Release funds awaiting certification', short: 'Certify', group: 'Stuck items', help: "Certifies a finished session's result (or released capped profit) so the money reaches the client's balance." },
  { id: 'close_session', label: 'Force-close a stuck session', short: 'Close session', group: 'Stuck items', help: 'Ends a running session now, using real prices, or cancels one that never started. A closed session’s result then waits for certification.' },
  { id: 'release_bonus_lock', label: 'Release a bonus lock early', short: 'Unlock bonus', group: 'Client account', help: 'Lets the client withdraw a locked bonus before its lock ends.' },
  { id: 'waive_fee', label: 'Waive (cancel) a fee', short: 'Waive fee', group: 'Client account', help: 'Cancels what the client still owes for a fee. The fee stays on record, marked waived.' },
  { id: 'finish_verification', label: 'Finish a stuck verification', short: 'Verification', group: 'Client account', help: 'Approves or rejects an identity or proof-of-address submission that is waiting for review.' },
  { id: 'deactivate_account', label: 'Close an account (deactivate)', short: 'Close account', group: 'Client account', help: "The client can no longer sign in. Nothing is ever deleted: balance and history stay, and the account can be brought back with 'Reactivate'. Sessions already running are not stopped." },
  { id: 'reactivate_account', label: 'Reactivate a closed account', short: 'Reactivate', group: 'Client account', help: 'Brings a closed account back exactly as it was (balance, history, sessions). The client is notified.' },
  { id: 'unbind_wallet', label: 'Unbind a withdrawal wallet', short: 'Unbind wallet', group: 'Access & security', help: 'Removes the saved withdrawal wallet so the client can save a new one. Only the end of the address is shown here; the full old address is kept in the audit log.' },
  { id: 'reset_two_factor', label: 'Reset two-factor login (lost authenticator)', short: 'Reset 2FA', group: 'Access & security', help: 'Turns off two-factor login and signs the client out everywhere. They sign in with their password and turn it on again. Only do this after you are sure who you are talking to.' },
  { id: 'sign_out_everywhere', label: 'Sign a client out of all devices', short: 'Sign out', group: 'Access & security', help: "Ends every signed-in session at once (use it when an account may be taken over). The client signs in again with their password." },
  { id: 'resend_verification', label: 'Resend the email verification code', short: 'Resend code', group: 'Access & security', help: 'Emails the client a new verification code (at most one a minute, five an hour). The code only works for 15 minutes.' }
]
export const GROUPS = ['Money', 'Stuck items', 'Client account', 'Access & security']
export const ACCOUNT_KINDS = ['deactivate_account', 'reactivate_account', 'unbind_wallet', 'reset_two_factor', 'sign_out_everywhere', 'resend_verification']
export const KIND_BY_ID = Object.fromEntries(KINDS.map((k) => [k.id, k]))
export const usd = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const when = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '')
export const TIER_LABEL = { super_admin: 'Super Admin', support_admin: 'Support Admin', finance_admin: 'Finance Admin', trading_admin: 'Trading Admin' }
