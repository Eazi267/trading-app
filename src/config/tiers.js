// ---------------------------------------------------------
// Trading tier definitions. A tier bounds a client's session
// upside by capping the maximum profit PAID OUT — it never
// guarantees or "insures" a result. Losses are NEVER capped;
// only real, calculated gains are bounded, and only once a
// session closes. Nothing here promises a return up front.
//
// These are `let`, not `const` — deliberately. Business
// Settings (see AdminBusinessSettings.jsx's "Investment Tiers"
// section) lets an admin add, remove, rename, and re-tune tiers
// at runtime, persisted through SettingsContext the same way
// every other business setting is. SettingsContext calls
// setTierConfig() whenever the admin-edited tier list changes.
// ES module bindings are LIVE, so every file that already does
// `import { TIERS, getTier } from './tiers.js'` sees the updated
// values automatically — nothing else needed to change to make
// tiers admin-configurable. The arrays below are the fallback/
// initial values before Settings has hydrated from localStorage,
// not the permanent source of truth anymore.
// ---------------------------------------------------------

export let TIERS = [
  {
    id: 'tier1',
    name: 'Tier 1 — Starter',
    description: 'Smaller position sizing for clients new to the framework. Payout capped; downside is not.',
    maxPayoutMultiplier: 3, // max payout = 300% of session starting amount
    minDeposit: 100,
    maxDeposit: 999,
    durationDays: 2,
    durationRange: { min: 1, max: 3 },
    leverageRange: { min: 1, max: 300 },
    defaultLeverage: 2
  },
  {
    id: 'tier2',
    name: 'Tier 2 — Standard',
    description: 'Standard allocation for clients comfortable with regular position sizes.',
    maxPayoutMultiplier: 5,
    minDeposit: 1000,
    maxDeposit: 4999,
    durationDays: 5,
    durationRange: { min: 3, max: 7 },
    leverageRange: { min: 1, max: 500 },
    defaultLeverage: 5
  },
  {
    id: 'tier3',
    name: 'Tier 3 — Full Allocation',
    description: 'Full allocation for experienced clients.',
    maxPayoutMultiplier: 10,
    minDeposit: 5000,
    maxDeposit: 24999,
    durationDays: 7,
    durationRange: { min: 5, max: 14 },
    leverageRange: { min: 1, max: 1000 },
    defaultLeverage: 10
  }
]

// Hidden, admin-only tiers — never shown in a client's own tier
// picker (Sessions.jsx filters these out by checking `hidden`).
export let VIP_TIERS = [
  {
    id: 'mini_vip',
    name: 'Mini VIP',
    description: 'Small-balance accounts below the standard Tier 1 floor. Admin-assigned only.',
    maxPayoutMultiplier: 2,
    minDeposit: 10,
    maxDeposit: 99,
    durationDays: 1,
    durationRange: { min: 1, max: 2 },
    leverageRange: { min: 1, max: 100 },
    defaultLeverage: 2,
    hidden: true
  },
  {
    id: 'major_vip',
    name: 'Major VIP',
    description: 'High-balance accounts above the standard tier ceiling. Admin-assigned only.',
    maxPayoutMultiplier: 15,
    minDeposit: 25001,
    maxDeposit: Infinity,
    durationDays: 14,
    durationRange: { min: 7, max: 30 },
    leverageRange: { min: 1, max: 2000 },
    defaultLeverage: 20,
    hidden: true
  }
]

// Every tier that actually exists, hidden or not — used anywhere a
// session's tier needs to resolve correctly regardless of whether a
// client would ever see it in their own picker (settlement math,
// leverage clamping, admin's own tier-assignment dropdown, etc).
export let ALL_TIERS = [...TIERS, ...VIP_TIERS]

// Called by SettingsContext whenever the admin-edited tier list
// changes (including once on initial mount, with whatever was
// persisted or the defaults above). Reassigns the exported bindings
// in place so every existing importer picks up the new values
// without needing to change how they read TIERS/getTier/etc.
export function setTierConfig(tiers, vipTiers) {
  TIERS = tiers && tiers.length > 0 ? tiers : TIERS
  VIP_TIERS = vipTiers || VIP_TIERS
  ALL_TIERS = [...TIERS, ...VIP_TIERS]
}

// Deposits at or above this amount skip the automated tier
// bands entirely — they're flagged for the admin to review
// and set up by hand, rather than auto-assigned.
export const LARGE_ACCOUNT_THRESHOLD = 25000

export function getTier(tierId) {
  return ALL_TIERS.find((t) => t.id === tierId) || null
}

// Clamps a requested leverage into the tier's allowed range. Used
// anywhere leverage is set, so a session can never end up outside
// what its tier permits, no matter which UI/function set it.
export function clampLeverage(tierId, requested) {
  const tier = getTier(tierId)
  if (!tier) return requested
  const { min, max } = tier.leverageRange
  return Math.min(max, Math.max(min, Math.round(requested)))
}

// Same idea as clampLeverage, for a session's chosen duration (in
// days). Selectable at session creation, and editable afterward by
// an admin — same pattern as leverage.
export function clampDuration(tierId, requestedDays) {
  const tier = getTier(tierId)
  if (!tier) return requestedDays
  const { min, max } = tier.durationRange
  return Math.min(max, Math.max(min, Math.round(requestedDays)))
}


// ---------------------------------------------------------
// Payout limit (Stage 49) — the same rules as server/src/config/tiers.js, which is the one that actually
// settles sessions. This copy only ADDS UP what a client or admin is shown (the session form's "Gain ceiling",
// the tier cards, the preview in Business Settings), so the words and numbers match what the server will do.
//   multiple  N x the session amount        flat  one fixed amount per session
//   lowest    whichever of the two is lower  none  no limit
// "Total" = what comes back from the session: the starting amount plus the profit. The starting amount is
// never cut and losses are never capped; only a gain above the limit is held for admin review.
// ---------------------------------------------------------
export const PAYOUT_CAP_MODES = [
  { id: 'multiple', label: 'A multiple of the session amount' },
  { id: 'flat', label: 'A flat amount per session' },
  { id: 'lowest', label: 'Whichever is lower (multiple or flat)' },
  { id: 'none', label: 'No limit' }
]

const money2 = (n) => Math.round(n * 100) / 100

export function payoutRuleOf(tier) {
  const known = PAYOUT_CAP_MODES.some((m) => m.id === tier?.payoutCapMode)
  const mode = known ? tier.payoutCapMode : 'multiple'
  const flat = tier?.maxPayoutFlat != null && Number.isFinite(Number(tier.maxPayoutFlat)) && Number(tier.maxPayoutFlat) > 0 ? Number(tier.maxPayoutFlat) : null
  const multiplier = Number.isFinite(Number(tier?.maxPayoutMultiplier)) && Number(tier.maxPayoutMultiplier) >= 1 ? Number(tier.maxPayoutMultiplier) : 1
  return { mode, multiplier, flat }
}

// Most one session of this size can pay out in total (Infinity = no limit). Never below the starting amount.
export function maxTotalPayout(rule, amount) {
  const start = Number(amount)
  const byMultiple = start * rule.multiplier
  if (rule.mode === 'none') return Infinity
  let total = byMultiple
  if (rule.mode === 'flat' && rule.flat != null) total = rule.flat
  else if (rule.mode === 'lowest' && rule.flat != null) total = Math.min(byMultiple, rule.flat)
  return money2(Math.max(start, total))
}

const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })

// One-line plain-English rule, for admin screens and audit-style text.
export function describePayoutRule(rule) {
  if (rule.mode === 'none') return 'no limit'
  if (rule.mode === 'flat' && rule.flat != null) return `${usd(rule.flat)} per session`
  if (rule.mode === 'lowest' && rule.flat != null) return `the lower of ${rule.multiplier}x the session amount or ${usd(rule.flat)}`
  return `${rule.multiplier}x the session amount`
}

// The big number and its small caption on a tier card. `label` is an English key that client pages pass through tr().
export function payoutHeadline(tier) {
  const rule = payoutRuleOf(tier)
  if (rule.mode === 'none') return { value: 'No limit', label: 'Max payout per session' }
  if (rule.mode === 'flat' && rule.flat != null) return { value: usd(rule.flat), label: 'Max payout per session' }
  if (rule.mode === 'lowest' && rule.flat != null) return { value: `${rule.multiplier * 100}% / ${usd(rule.flat)}`, label: 'Max payout, whichever is lower' }
  return { value: `${rule.multiplier * 100}%`, label: 'Max payout of session amount' }
}
