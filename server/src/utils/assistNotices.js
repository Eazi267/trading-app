import { notify } from './notifications.js'
import { sendSupportAccessNotice } from './accountEmails.js'

// Hours that withdrawals to a wallet bound BY SUPPORT stay closed (ASSIST_WALLET_HOLD_HOURS, default 24, 0 = no wait).
export function assistWalletHoldHours() {
  const raw = process.env.ASSIST_WALLET_HOLD_HOURS
  if (raw === undefined || raw === '') return 24
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.min(720, n) : 24
}

// The client always hears about it (in the website and by email). Never throws: a mail problem must not undo the action.
export async function tellClientSupportAccess(user, adminName, reason, keyEnding) {
  try {
    await notify(user.id, 'support_access_used', 'Support opened your account', `${adminName} opened your account to help you (support access key ${keyEnding || ''}). Reason given: "${reason}". Everything they do is marked "Recorded by support". See Settings, Support access, to review the visit, report it, reset the key or turn support access off.`, {})
    await sendSupportAccessNotice(user, 'started', { adminName, reason, keyEnding })
  } catch (err) { console.error('support access notice failed:', err.message) }
}

export async function tellClientWalletBoundBySupport(user, wallet) {
  try {
    const end = String(wallet.address || '').slice(-6)
    const wait = wallet.holdUntil ? ` For your safety, withdrawals to it open on ${new Date(wallet.holdUntil).toISOString().slice(0, 16).replace('T', ' ')} UTC.` : ''
    await notify(user.id, 'wallet_bound_by_support', 'A withdrawal wallet was saved for you', `${wallet.boundByAdminName} saved a ${String(wallet.method).toUpperCase()} wallet ending ${end} on your account while helping you.${wait} If this is not your address, contact support now.`, {})
    await sendSupportAccessNotice(user, 'wallet', { adminName: wallet.boundByAdminName, method: wallet.method, chain: wallet.chain, endsWith: end, holdUntil: wallet.holdUntil })
  } catch (err) { console.error('wallet notice failed:', err.message) }
}
