import {
  Zap, TrendingUp, TrendingDown, Trophy, ArrowDownCircle, ArrowUpCircle,
  Wallet, Award, Layers, Bell, Hourglass, Gift, Receipt, MessageSquare, Megaphone, LifeBuoy, ClipboardCheck, ShieldCheck, UserPlus, Wrench, Unlock, Ban
} from 'lucide-react'

// One source of truth for how each notification type looks — icon
// and color class. Both the toast popups and the persisted
// notification list (bell dropdown + full history page) read from
// this, so a "trade closed in profit" toast and its later history
// entry always match.
export const NOTIFICATION_META = {
  trade_opened: { icon: Zap, colorVar: 'var(--accent-bright)' },
  trade_closed_profit: { icon: TrendingUp, colorVar: 'var(--success)' },
  trade_closed_loss: { icon: TrendingDown, colorVar: 'var(--danger)' },
  session_settled_profit: { icon: Trophy, colorVar: 'var(--success)' },
  session_settled_loss: { icon: TrendingDown, colorVar: 'var(--danger)' },
  deposit_approved: { icon: ArrowDownCircle, colorVar: 'var(--success)' },
  withdrawal_approved: { icon: ArrowUpCircle, colorVar: 'var(--accent-bright)' },
  balance_update: { icon: Wallet, colorVar: 'var(--text-secondary)' },
  achievement: { icon: Award, colorVar: '#fbbf24' },
  tier_changed: { icon: Layers, colorVar: 'var(--accent-bright)' },
  capped_profit_pending: { icon: Hourglass, colorVar: '#fbbf24' },
  capped_profit_released: { icon: Gift, colorVar: 'var(--success)' },
  fee_charged: { icon: Receipt, colorVar: 'var(--danger)' },
  fee_paid: { icon: Receipt, colorVar: 'var(--success)' },
  admin_message: { icon: MessageSquare, colorVar: 'var(--accent-bright)' },
  admin_broadcast: { icon: Megaphone, colorVar: 'var(--accent-bright)' },
  support_reply: { icon: LifeBuoy, colorVar: 'var(--accent-bright)' },
  admin_request: { icon: ClipboardCheck, colorVar: 'var(--accent-bright)' },
  admin_support: { icon: LifeBuoy, colorVar: 'var(--accent-bright)' },
  admin_kyc: { icon: ShieldCheck, colorVar: 'var(--accent-bright)' },
  admin_signup: { icon: UserPlus, colorVar: 'var(--success)' },
  referral_bonus: { icon: Gift, colorVar: 'var(--success)' },
  signup_bonus: { icon: Gift, colorVar: 'var(--success)' },
  event_bonus: { icon: Gift, colorVar: 'var(--success)' },
  adjustment: { icon: Wrench, colorVar: 'var(--accent-bright)' },
  bonus_unlocked: { icon: Unlock, colorVar: 'var(--success)' },
  fee_waived: { icon: Receipt, colorVar: 'var(--success)' },
  session_cancelled: { icon: Ban, colorVar: 'var(--text-secondary)' },
  support_action: { icon: ClipboardCheck, colorVar: 'var(--accent-bright)' }
}

export function getNotificationMeta(type) {
  return NOTIFICATION_META[type] || { icon: Bell, colorVar: 'var(--text-secondary)' }
}

// Where a notification should take you when you tap it. null = no page for it,
// so the notification expands in place to show everything it says.
// `isAdmin` matters because the same kind of event lives on different pages
// for a client and for an admin.
export function notificationTarget(n, isAdmin = false) {
  const m = n.meta || {}
  switch (n.type) {
    case 'admin_support': return m.caseId ? `/admin/support?case=${m.caseId}` : '/admin/support'
    case 'support_reply': return m.caseId ? `/support?case=${m.caseId}` : '/support'
    case 'admin_kyc':
    case 'admin_signup':
    case 'admin_request': return m.userId ? `/admin/users/${m.userId}` : '/admin/users'
    case 'referral_bonus': return '/referral'
    case 'signup_bonus':
    case 'event_bonus':
    case 'adjustment': return m.transactionId ? `/transaction-history?tx=${m.transactionId}` : '/transaction-history'
    case 'deposit_approved':
    case 'withdrawal_approved':
    case 'balance_update': return m.transactionId ? `/transaction-history?tx=${m.transactionId}` : '/transaction-history'
    case 'fee_charged':
    case 'fee_paid':
    case 'fee_waived':
    case 'bonus_unlocked': return '/balance'
    case 'support_action': return isAdmin ? '/admin/cases' : null
    case 'trade_opened':
    case 'trade_closed_profit':
    case 'trade_closed_loss':
    case 'session_settled_profit':
    case 'session_settled_loss':
    case 'capped_profit_pending':
    case 'capped_profit_released': return isAdmin ? null : (m.sessionId ? `/sessions?session=${m.sessionId}` : '/sessions')
    case 'tier_changed': return isAdmin ? null : '/sessions'
    default: return null
  }
}
