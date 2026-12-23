import { LayoutDashboard, PiggyBank, ArrowLeftRight, Gift, Settings, Users, Sliders, CandlestickChart, BarChart3, Bell, Sparkles, Network, Building2, ClipboardList, Mail, TrendingUp, UserCog, LifeBuoy } from 'lucide-react'
import { hasPermission } from './adminTiers.js'

// ONE list of every admin page (Stage 47).
//
// Before this file the same facts were written in two places: navModel.jsx decided which links a person
// saw, and App.jsx decided which pages they could open. They could drift apart (a link that leads to a
// blocked page, or a page nobody can find). Now the menu, the top pill, the phone tab labels, the phone
// quick actions and the route guards ALL read this list, so a rule is written once.
//
//   path        the page address (route-only pages set nav:false)
//   label       the name in the menu         short   the one-word name on a phone tab
//   area        which menu group it sits in (see ADMIN_AREAS)
//   permission  the admin permission needed (config/adminTiers.js); leave out = any admin; a list = any one of them
//   when        optional switch from Business Settings, e.g. (s) => s.showReferrals
//   badge       'support' = show the unread-support count next to it
//   primary     1..5 = shown in the top pill / phone dock by default, in that order
//   nav:false   a real page that is not a menu entry (the client page)

export const ADMIN_AREAS = [
  { id: 'overview', label: null },
  { id: 'money', label: 'Money' },
  { id: 'trading', label: 'Trading & markets' },
  { id: 'growth', label: 'Growth' },
  { id: 'system', label: 'System' },
  { id: 'account', label: 'Account' }
]

export const ADMIN_PAGES = [
  // Overview
  { path: '/dashboard', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, area: 'overview', end: true, primary: 1 },
  { path: '/admin/users', label: 'Clients', short: 'Clients', icon: Users, area: 'overview', primary: 2 },
  // One Support area (Stage 48): conversations, fixes & approvals, broadcast as tabs. Any one of the two permissions opens it.
  { path: '/admin/support', label: 'Support', short: 'Support', icon: LifeBuoy, area: 'overview', permission: ['support', 'resolve'], badge: 'support' },
  { path: '/analytics', label: 'Analytics', short: 'Stats', icon: BarChart3, area: 'overview', primary: 5 },
  { path: '/admin/users/:id', label: 'Client', area: 'overview', nav: false },

  // Money
  { path: '/balance', label: 'Balance', short: 'Balance', icon: PiggyBank, area: 'money', permission: 'finance' },
  { path: '/transactions', label: 'Deposits & Withdrawals', short: 'Funds', icon: ArrowLeftRight, area: 'money', permission: 'finance' },

  // Trading & markets
  { path: '/markets', label: 'Markets', short: 'Markets', icon: CandlestickChart, area: 'trading', primary: 4 },
  { path: '/admin/trading', label: 'Trading Console', short: 'Trade', icon: TrendingUp, area: 'trading', permission: 'trade', primary: 3 },
  { path: '/admin/scenario', label: 'Market Conditions Panel', short: 'Conditions', icon: Sliders, area: 'trading', permission: 'manageSettings' },

  // Growth
  { path: '/admin/referral-campaigns', label: 'Referral Campaigns', short: 'Referral', icon: Gift, area: 'growth', permission: 'manageSettings', when: (s) => !!s.showReferrals },
  { path: '/admin/referral-network', label: 'Referral Network', short: 'Network', icon: Network, area: 'growth', permission: 'manageSettings', when: (s) => !!s.showReferrals },

  // System
  { path: '/admin/business-settings', label: 'Business Settings', short: 'Business', icon: Building2, area: 'system', permission: 'manageSettings' },
  { path: '/admin/accounts', label: 'Admin Accounts', short: 'Admins', icon: UserCog, area: 'system', permission: 'manageAdmins' },
  { path: '/admin/audit-log', label: 'Audit Log', short: 'Audit', icon: ClipboardList, area: 'system' }, // oversight: every admin tier can read it, none can hide their own actions
  { path: '/admin/email-outbox', label: 'Sent emails', short: 'Emails', icon: Mail, area: 'system', permission: ['manageSettings', 'finance', 'support'] },
  { path: '/admin/generate-clients', label: 'Generate Demo Clients', short: 'Demo', icon: Sparkles, area: 'system', permission: 'manageSettings', when: (s) => !!s.demoModeEnabled },

  // Account
  { path: '/notifications', label: 'Notifications', short: 'Alerts', icon: Bell, area: 'account' },
  { path: '/settings', label: 'Settings', short: 'Settings', icon: Settings, area: 'account' }
]

const BY_PATH = new Map(ADMIN_PAGES.map((p) => [p.path, p]))

// The permission a route needs (undefined = any signed-in admin; a list = any one of them). App.jsx uses this for every /admin page.
export function permissionFor(path) {
  return BY_PATH.get(path)?.permission
}

// Can this admin open the page? (permission only; the Business Settings switches are about showing a menu link.)
export function adminCan(user, path) {
  const permission = permissionFor(path)
  return !permission || [].concat(permission).some((p) => hasPermission(user, p))
}

// Menu entry shown? Permission AND any Business Settings switch.
function visible(page, user, settings) {
  if (page.nav === false) return false
  if (!adminCan(user, page.path)) return false
  return !page.when || page.when(settings)
}

function toLink(page, badges) {
  return { to: page.path, label: page.label, short: page.short, icon: page.icon, end: page.end, badge: page.badge ? badges[page.badge] : undefined }
}

// The side menu: [{ label, links: [...] }], empty groups left out.
export function adminSectionsFor(user, settings, badges = {}) {
  return ADMIN_AREAS
    .map((area) => ({ label: area.label, links: ADMIN_PAGES.filter((p) => p.area === area.id && visible(p, user, settings)).map((p) => toLink(p, badges)) }))
    .filter((section) => section.links.length > 0)
}

// The top pill (desktop) and the default phone tabs.
export function adminPrimaryFor(user, settings = {}) {
  return ADMIN_PAGES
    .filter((p) => p.primary && visible(p, user, settings))
    .sort((a, b) => a.primary - b.primary)
    .map((p) => ({ to: p.path, label: p.label, short: p.short, icon: p.icon, end: p.end }))
}
