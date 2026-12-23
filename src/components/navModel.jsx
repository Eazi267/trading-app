import { LayoutDashboard, PiggyBank, ListChecks, ArrowLeftRight, Gift, Settings, CandlestickChart, BarChart3, Bell, History, ShieldCheck, LifeBuoy, BookOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useSupport } from '../context/SupportContext.jsx'
import { adminSectionsFor, adminPrimaryFor } from '../config/adminNav.js'

// Client menu: grouped to match the order a client moves through the
// platform: get oriented -> place a trade -> manage funds -> grow via
// referrals -> account. Built as a function of `settings` so a feature
// toggle (Business Settings) can hide a whole entry without touching routes.
// The ADMIN menu lives in config/adminNav.js (Stage 47) so the menu and the
// route guards can never disagree.
function clientSections(settings, currentUser, supportUnread) {
  return [
    {
      label: null, // top-level, no section header
      links: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/markets', label: 'Markets', icon: CandlestickChart }
      ]
    },
    {
      label: 'Trading',
      links: [
        { to: '/sessions', label: 'Investments', icon: ListChecks },
        { to: '/analytics', label: 'Analytics', icon: BarChart3 }
      ]
    },
    {
      label: 'Funds',
      links: [
        { to: '/balance', label: 'Balance', icon: PiggyBank },
        { to: '/transactions', label: 'Deposits & Withdrawals', icon: ArrowLeftRight },
        { to: '/transaction-history', label: 'Transaction History', icon: History }
      ]
    },
    ...(settings.showReferrals ? [{ label: 'Grow', links: [{ to: '/referral', label: 'Referrals', icon: Gift }] }] : []),
    {
      label: 'Account',
      links: [
        { to: '/notifications', label: 'Notifications', icon: Bell },
        { to: '/help', label: 'Help centre', icon: BookOpen },
        { to: '/support', label: 'Support', icon: LifeBuoy, badge: supportUnread },
        ...(settings.kycEnabled || currentUser?.kycRequired ? [{ to: '/kyc', label: 'Verification', icon: ShieldCheck }] : []),
        { to: '/settings', label: 'Settings', icon: Settings }
      ]
    }
  ]
}

// The few pages people use constantly. Shown as the pill at the top
// of the desktop page and as the tabs of the phone dock; everything
// else stays reachable from the side rail / the "More" drawer.
function primaryLinksFor(isAdmin, currentUser, settings) {
  if (isAdmin) return adminPrimaryFor(currentUser, settings)
  return [
    { to: '/dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
    { to: '/sessions', label: 'Investments', short: 'Invest', icon: ListChecks },
    { to: '/balance', label: 'Balance', short: 'Balance', icon: PiggyBank },
    { to: '/analytics', label: 'Analytics', short: 'Stats', icon: BarChart3 },
    { to: '/markets', label: 'Markets', short: 'Markets', icon: CandlestickChart }
  ]
}

// One place that decides what navigation the current user sees, so the
// rail, the top pill and the phone dock can never disagree (same
// permission checks as before — this only moved).
export function useNavModel() {
  const { currentUser } = useAuth()
  const { settings } = useSettings()
  const { myUnreadCount, unreadForAdminCount } = useSupport()
  const isAdmin = currentUser?.role === 'admin'
  const sections = isAdmin
    ? adminSectionsFor(currentUser, settings, { support: unreadForAdminCount })
    : clientSections(settings, currentUser, myUnreadCount)
  return { isAdmin, sections, primary: primaryLinksFor(isAdmin, currentUser, settings) }
}
