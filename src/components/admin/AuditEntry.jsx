import { Link } from 'react-router-dom'
import { ClipboardList, Trash2, UserCog, Receipt, Percent, Gift, Star, Flag, Users2, Zap, Clock, ArrowUpRight, ArrowDownRight, Camera, Settings, LifeBuoy, ShieldCheck, Wallet, Play, Eye, KeyRound, RotateCcw, Activity, Send } from 'lucide-react'
import { clientPath, casePath } from '../../utils/adminLinks.js'
import { isPublicId } from '../../utils/publicId.js'

// One line of the audit log (Stage 47). Shared by the Audit Log page and the Activity tab on a client's page, so
// both read the same and an entry's references (case, transaction, session, fix) are links wherever it appears.

export function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Same underscore-to-Title-Case convention as formatType() in
// Transactions.jsx/TransactionHistory.jsx — kept local rather than
// imported since audit actions and transaction types are different
// vocabularies that just happen to follow the same naming style.
export function formatAction(action) {
  return action
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

// Labels like transactionId / sessionId / approximateCreatedAt read as "Transaction ID" / "Session ID" / "Approximate created at".
function formatDetailKey(key) {
  const spaced = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  const words = spaced.split(' ').map((w) => (w === 'id' ? 'ID' : w === 'usd' ? 'USD' : w))
  const text = words.join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// Which details point at another page. The value is the record's number, the entry's client is the owner.
const toTransaction = (v, e) => e.targetUserId && clientPath(e.targetUserId, { tab: 'money', tx: v })
const toFix = (v, e) => e.targetUserId && clientPath(e.targetUserId, { tab: 'support', fix: v })
const DETAIL_LINKS = {
  caseId: (v) => casePath(v),
  supportCaseId: (v) => casePath(v),
  transactionId: toTransaction,
  depositTransactionId: toTransaction,
  reversalId: toTransaction,
  sessionId: (v, e) => e.targetUserId && clientPath(e.targetUserId, { tab: 'trading' }),
  actionId: toFix,
  viaSupportActionId: toFix
}

// Renders an entry's `details` object as short "key: value" chips.
// Deliberately generic — every action logs a different shape, and
// this page shouldn't need a new case added every time a new action
// starts logging. The one exception is `deletedTransaction`, which
// is a full transaction object and too noisy to show inline; it's
// summarized instead of dumped. Keys listed in DETAIL_LINKS become links.
function DetailChips({ entry }) {
  const details = entry.details
  if (!details || Object.keys(details).length === 0) return null
  return (
    <span className="cl-tags">
      {Object.entries(details).map(([key, value]) => {
        if (value === null || value === undefined || value === '') return null
        const display =
          key === 'deletedTransaction'
            ? `${value.type} · $${value.amount}`
            : Array.isArray(value)
              ? value.join(', ')
              : typeof value === 'object'
                ? JSON.stringify(value)
                : String(value)
        const to = DETAIL_LINKS[key] && isPublicId(value) ? DETAIL_LINKS[key](value, entry) : null
        const text = `${formatDetailKey(key)}: ${display}`
        return to
          ? <Link key={key} to={to} className="dz-chip au-chip au-chip-link" title="Open">{text} ↗</Link>
          : <span key={key} className="dz-chip au-chip">{text}</span>
      })}
    </span>
  )
}

const ACTION_ICONS = {
  view_as_started: Eye,
  view_as_ended: Eye,
  view_as_denied: Eye,
  dev_uid_login_used: KeyRound,
  assist_started: KeyRound,
  assist_ended: KeyRound,
  assist_denied: KeyRound,
  assist_visit_disputed: Flag,
  support_key_created: KeyRound,
  support_key_revoked: KeyRound,
  deposit_recorded_by_support: KeyRound,
  withdrawal_requested_by_support: KeyRound,
  transaction_deleted: Trash2,
  profile_updated: UserCog,
  fee_charged: Receipt,
  fee_discount_applied: Percent,
  tier_changed: Star,
  vip_unlocked: Star,
  vip_revoked: Star,
  flagged_for_review: Flag,
  demo_clients_generated: Users2,
  demo_clients_removed: Users2,
  account_restored: Users2,
  scenario_applied: Zap,
  scenario_reset: Clock,
  session_leverage_changed: Zap,
  session_duration_changed: Clock,
  session_position_opened: ArrowUpRight,
  session_position_closed: ArrowDownRight,
  deposit_proof_submitted: Camera,
  deposit_requested: ArrowDownRight,
  withdrawal_requested: ArrowUpRight,
  fee_payment_requested: Receipt,
  signup_bonus_granted: Gift,
  event_bonus_granted: Gift,
  deposit_bonus_not_paid: Gift,
  deposit_bonus_failed: Gift
}
// Actions recorded by the server follow a prefix convention, so a
// prefix match covers new actions without editing this list each time.
function iconFor(action) {
  if (ACTION_ICONS[action]) return ACTION_ICONS[action]
  if (action.endsWith('_reopened')) return RotateCcw
  if (action.endsWith('_progress_updated') || action.endsWith('_progress_cleared')) return Activity
  if (action === 'withdrawal_marked_sent' || action === 'withdrawal_sent_undone') return Send
  if (action.startsWith('referral_campaign') || action.startsWith('bonus_event')) return Gift
  if (action.startsWith('support_')) return LifeBuoy
  if (action.startsWith('kyc_')) return ShieldCheck
  if (action.startsWith('wallet_')) return Wallet
  if (action.startsWith('session_')) return Play
  if (action.startsWith('admin_') || action.startsWith('user_')) return UserCog
  if (action === 'settings_updated') return Settings
  return ClipboardList
}

export function AuditEntryRow({ entry: e, hideClient = false }) {
  const Icon = iconFor(e.action)
  return (
    <div className="rf-item au-row">
      <span className="rf-av"><Icon size={15} /></span>
      <span className="rf-who">
        <strong>{formatAction(e.action)}</strong>
        <span className="dz-muted">
          {formatDate(e.timestamp)} · By {e.actorName}
          {!hideClient && e.targetUserName && <> · Client: <Link to={clientPath(e.targetUserId, { tab: 'activity' })} className="ad-link" style={{ color: 'var(--accent-bright)' }}>{e.targetUserName}</Link></>}
        </span>
        <DetailChips entry={e} />
      </span>
    </div>
  )
}
