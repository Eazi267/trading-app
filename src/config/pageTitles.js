import { ADMIN_PAGES } from './adminNav.js'

// What the browser tab (and bookmarks, and the "back" list) call each page.
// Public and client pages are listed here; admin pages take the name from the admin menu (config/adminNav.js),
// so a page can never be named one thing in the menu and another in the tab.
const PAGE_TITLES = {
  '/login': 'Log in',
  '/signup': 'Sign up',
  '/forgot-password': 'Reset your password',
  '/verify-email': 'Verify your email',
  '/about': 'About us',
  '/privacy': 'Privacy policy',
  '/terms': 'Terms of service',
  '/cookies': 'Cookie policy',
  '/help': 'Help centre',
  '/dashboard': 'Dashboard',
  '/markets': 'Markets',
  '/analytics': 'Analytics',
  '/balance': 'Balance',
  '/sessions': 'Sessions',
  '/transactions': 'Deposits & withdrawals',
  '/transaction-history': 'Transaction history',
  '/referral': 'Referrals',
  '/settings': 'Settings',
  '/kyc': 'Identity verification',
  '/notifications': 'Notifications',
  '/support': 'Support'
}
const ADMIN_EXTRA = { '/admin/users/:id': 'Client', '/admin/support': 'Support' }

function adminTitle(pathname) {
  if (/^\/admin\/users\/[^/]+$/.test(pathname)) return ADMIN_EXTRA['/admin/users/:id']
  const hit = ADMIN_PAGES.find((p) => p.path === pathname)
  return hit?.label || ADMIN_EXTRA[pathname] || 'Admin'
}

// Returns { title, description } for a path. Pure, so it is easy to test.
//   settings.metaTitle        the text for the front page tab / Google result (empty = the site name)
//   settings.metaDescription  the line under it (empty = the tagline)
export function pageMeta(pathname, settings = {}) {
  const brand = (settings.brandName || '').trim() || 'Pulse'
  const tagline = (settings.brandTagline || '').trim()
  const description = (settings.metaDescription || '').trim() || tagline
  const clean = pathname.replace(/\/+$/, '') || '/'

  if (clean === '/') return { title: (settings.metaTitle || '').trim() || brand, description }
  if (clean.startsWith('/admin')) return { title: `${adminTitle(clean)} · Admin · ${brand}`, description }
  const name = PAGE_TITLES[clean]
  return { title: name ? `${name} · ${brand}` : `Page not found · ${brand}`, description }
}
