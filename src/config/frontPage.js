// Stage 51 — the words on the public front page and on the Login / Sign up side panel.
//
// Everything here is "stand-in text": sensible wording that is shown until the admin edits it in
// Business Settings → Front page. The admin's saved copy (settings.frontPage) is merged on top of
// these defaults, so a half-filled copy never leaves a hole in the page.
//
// Translation rule: stand-in text that was NOT changed is shown through the translator (so a French
// visitor sees French). Text the admin wrote is shown exactly as written (we never machine-translate
// someone's own words).
import {
  ClipboardList, CheckCircle2, Users, ShieldCheck, TrendingUp, Layers, Zap, Lock,
  BarChart3, Globe2, Clock, Sparkles, Wallet, FileText, Eye, BadgeCheck, Gauge
} from 'lucide-react'

// Icons the admin can pick for a feature. Keep in step with server/src/utils/frontPageContent.js.
export const FRONT_ICONS = {
  ClipboardList, CheckCircle2, Users, ShieldCheck, TrendingUp, Layers, Zap, Lock,
  BarChart3, Globe2, Clock, Sparkles, Wallet, FileText, Eye, BadgeCheck, Gauge
}
export const FRONT_ICON_KEYS = Object.keys(FRONT_ICONS)

// Sections the admin can switch off.
export const SECTION_KEYS = ['ticker', 'stats', 'tiers', 'markets', 'features', 'steps', 'trust', 'faq']

export const DEFAULT_FRONT_PAGE = {
  hero: {
    badge: 'Capped-risk trading tiers',
    titleStart: 'Your portfolio, managed',
    titleAccent: 'in the open.',
    lead: 'Every balance, every session result, every payout traces back to a real transaction record and a human sign-off — not a number someone typed in.',
    primaryCta: 'Open an account',
    secondaryCta: 'See how tiers work'
  },
  // The two small facts that float next to the price card. The payout number on the first one always comes from the tiers.
  chips: { aShow: true, aIcon: 'Gauge', aLabel: 'Highest payout limit', bShow: true, bIcon: 'BadgeCheck', bLabel: 'Every result', bValue: 'Certified by a person' },
  heroPoints: ['Deposits are reviewed first', 'Results certified by a person', 'Every action is logged'],
  show: { ticker: true, stats: true, tiers: true, markets: true, features: true, steps: true, trust: true, faq: true },
  tiers: {
    title: 'Choose a tier',
    intro: 'Every tier limits the maximum payout on a gain. Losses are never capped — real risk stays real.',
    note: "Larger accounts are set up individually — reach out after signing up and we'll configure it directly."
  },
  markets: {
    title: 'Instruments',
    intro: 'What every session is priced against. Each price is labelled with where it comes from.'
  },
  features: {
    title: 'Why it feels different',
    intro: 'No guaranteed returns, no invented numbers — just a transparent system.',
    items: [
      { icon: 'ClipboardList', title: 'Every result is calculated automatically', body: 'Balances and session outcomes are derived from real price movement and a complete transaction record, giving every client a transparent, verifiable history.' },
      { icon: 'CheckCircle2', title: 'Every result is certified by a person', body: 'A session closing is only the first step — an account manager reviews and certifies the result before it ever touches your balance. Nothing posts automatically and unchecked.' },
      { icon: 'Users', title: 'Built for managing many accounts', body: 'One dashboard for every client you manage — position sizes, tiers, and history stay separated per account, never shared or mixed up.' },
      { icon: 'ShieldCheck', title: 'Capped upside, uncapped downside — always visible', body: "When a tier's payout cap reduces a result, it's shown right on the record. Nothing is hidden after the fact." },
      { icon: 'TrendingUp', title: 'Full audit trail on every action', body: 'Every trade, deposit, withdrawal, and session is logged with who executed it and when.' }
    ]
  },
  steps: {
    title: 'How it works',
    intro: '',
    items: [
      { title: 'Create an account', body: 'Sign up in a few seconds — no tier or deposit decisions needed yet.' },
      { title: 'Deposit', body: "Request a deposit; it's reviewed and approved before it affects your balance." },
      { title: 'Choose a session', body: 'Pick a tier and commit part of your available balance to a session.' },
      { title: 'Track results', body: 'Watch live P&L, then close the session — your balance updates automatically.' }
    ]
  },
  trust: [
    'Deposits reviewed before they affect your balance',
    'Session results certified by a manager, not auto-posted',
    'Full audit log of every account action'
  ],
  faq: { title: 'Common questions', intro: '' },
  cta: { title: 'Ready to get started?', text: '', button: 'Create your account' },
  auth: {
    loginHeadline: 'Markets move fast. Your dashboard should too.',
    loginText: 'A clean, modern space to track prices, manage your portfolio, and stay on top of every account you oversee.',
    signupHeadline: 'Create your account and get started today.',
    signupText: 'Track live market prices, manage your portfolio, and stay in control of every account you oversee.',
    points: ['Live-updating market prices', 'Secure, role-based account access', 'Built for multi-account management'],
    footnote: 'Built for account managers who value transparency.'
  }
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)

// Defaults first, then whatever the admin saved. Lists the admin saved replace the default list
// (an empty saved list means "show none"); text fields the admin saved replace the default text.
export function mergeFrontPage(stored) {
  const out = JSON.parse(JSON.stringify(DEFAULT_FRONT_PAGE))
  if (!isObj(stored)) return out
  for (const key of Object.keys(out)) {
    const saved = stored[key]
    if (saved === undefined) continue
    if (Array.isArray(out[key])) { if (Array.isArray(saved)) out[key] = saved }
    else if (isObj(out[key]) && isObj(saved)) {
      for (const k of Object.keys(out[key])) {
        if (saved[k] === undefined) continue
        if (Array.isArray(out[key][k]) ? Array.isArray(saved[k]) : typeof saved[k] === typeof out[key][k]) out[key][k] = saved[k]
      }
    }
  }
  return out
}

export function getFrontPage(settings) {
  return mergeFrontPage(settings?.frontPage)
}

// True while a block still holds the built-in stand-in wording (used by the admin editor's "Stand-in text" tag).
export function isStandIn(section, content) {
  return JSON.stringify(content?.[section]) === JSON.stringify(DEFAULT_FRONT_PAGE[section])
}

// Picks the right words for a visitor: untouched stand-in text goes through the translator, the admin's own text is
// shown as written. An empty value falls back to the default only when `fallback` is true (titles and buttons).
export function pick(value, defaultValue, tr, fallback = false) {
  const v = typeof value === 'string' ? value : ''
  if (!v.trim()) return fallback ? tr(defaultValue) : ''
  return v === defaultValue ? tr(defaultValue) : v
}
