// =====================================================================
// Site colour schemes.
//
// A scheme is just three small choices:
//   accent : the brand colour, any hex like '#3b82f6'
//   tint   : how the page and card backgrounds are coloured
//            'neutral' | 'warm' | 'cool' | 'match' (tinted by the accent itself)
//   vivid  : 'soft' | 'normal' | 'vivid'   (how saturated the accent is)
// From those, tokensFor() builds EVERY colour the site uses, for both
// light and dark mode, and checks contrast so text on buttons and accent
// text on white/black stays readable whatever colour the admin picks.
// Because the whole palette comes from three values, there are thousands
// of distinct looks, and each copy of the site can have its own.
//
// Money colours (success green / danger red) are deliberately NOT part of
// a scheme: profit and loss must always read the same on every copy.
// =====================================================================

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

// ---------- colour maths (hex <-> hsl, contrast) ----------
export function isHex(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
}

export function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
  }
  return { h, s: s * 100, l: l * 100 }
}

export function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360
  s = clamp(s, 0, 100) / 100
  l = clamp(l, 0, 100) / 100
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const to = (x) => Math.round(x * 255).toString(16).padStart(2, '0')
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`
}

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

// Dark text or white text, whichever reads better on this colour.
function readableOn(hex) {
  return contrast(hex, '#14120c') >= contrast(hex, '#ffffff') ? '#14120c' : '#ffffff'
}

// Move lightness (h, s fixed) until the colour reaches `min` contrast against `bg`.
function withContrast(h, s, l, bg, min, direction) {
  let out = hslToHex(h, s, l)
  for (let i = 0; i < 40 && contrast(out, bg) < min; i++) {
    l += direction === 'darker' ? -2 : 2
    out = hslToHex(h, s, clamp(l, 2, 98))
  }
  return out
}

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

// Nudge the accent's lightness until the text on a button (dark or white) reaches 4.5:1.
function accentWithReadableText(h, sat, l) {
  let out = hslToHex(h, sat, l)
  for (let i = 0; i < 30; i++) {
    const on = readableOn(out)
    if (contrast(on, out) >= 4.5) break
    l += on === '#ffffff' ? -1.5 : 1.5
    out = hslToHex(h, sat, clamp(l, 8, 92))
  }
  return out
}

// ---------- the palette engine ----------
export const TINTS = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'match', label: 'Match accent' }
]
export const VIVIDS = [
  { id: 'soft', label: 'Soft' },
  { id: 'normal', label: 'Balanced' },
  { id: 'vivid', label: 'Vivid' }
]

// The backgrounds' own hue and strength, per tint style.
function tintFor(tint, accentH, accentS) {
  if (tint === 'warm') return { h: 38, s: 24 }
  if (tint === 'cool') return { h: 214, s: 20 }
  if (tint === 'match') return { h: accentH, s: clamp(accentS * 0.32, 12, 30) }
  return { h: 220, s: 4 } // neutral: almost grey
}

// Builds the CSS variables for one scheme in one mode ('light' | 'dark').
export function tokensFor(scheme, mode) {
  const { h, s: s0, l: l0 } = hexToHsl(isHex(scheme.accent) ? scheme.accent : '#c8952a')
  const k = { soft: 0.62, normal: 1, vivid: 1.18 }[scheme.vivid] || 1
  const sat = clamp(s0 * k, 20, 96)
  const t = tintFor(scheme.tint, h, sat)

  if (mode === 'dark') {
    const bg = hslToHex(t.h, t.s * 0.7, 5.5)
    const surface = hslToHex(t.h, t.s * 0.7, 8.5)
    const accent = accentWithReadableText(h, sat, clamp(l0, 50, 64))
    const accentL = hexToHsl(accent).l
    return {
      '--bg': bg,
      '--surface': surface,
      '--surface-2': hslToHex(t.h, t.s * 0.7, 11.5),
      '--text': hslToHex(t.h, 12, 95),
      '--text-secondary': hslToHex(t.h, 8, 70),
      '--text-muted': hslToHex(t.h, 6, 52),
      '--border': hslToHex(t.h, t.s * 0.8, 17),
      '--accent': accent,
      '--accent-dark': hslToHex(h, sat, accentL - 12),
      '--accent-bright': withContrast(h, sat, accentL + 8, surface, 4.6, 'lighter'),
      '--accent-bg': hslToHex(h, sat * 0.55, 11),
      '--on-accent': readableOn(accent),
      '--glow': rgba(accent, 0.22),
      '--shadow-color': 'rgba(0, 0, 0, 0.55)'
    }
  }

  const bg = hslToHex(t.h, t.s, 95)
  const accent = accentWithReadableText(h, sat, clamp(l0, 38, 52))
  const accentL = hexToHsl(accent).l
  return {
    '--bg': bg,
    '--surface': '#ffffff',
    '--surface-2': hslToHex(t.h, t.s, 92),
    '--text': hslToHex(t.h, 22, 9),
    '--text-secondary': hslToHex(t.h, 12, 33),
    '--text-muted': withContrast(t.h, 8, 52, bg, 3.4, 'darker'),
    '--border': hslToHex(t.h, t.s * 0.9, 86),
    '--accent': accent,
    '--accent-dark': hslToHex(h, sat, accentL - 8),
    '--accent-bright': withContrast(h, sat, accentL - 2, '#ffffff', 4.6, 'darker'), // used as TEXT on white
    '--accent-bg': hslToHex(h, clamp(sat, 30, 90), 94),
    '--on-accent': readableOn(accent),
    '--glow': rgba(accent, 0.18),
    '--shadow-color': rgba(hslToHex(t.h, 30, 15), 0.1)
  }
}

// Which CSS variables a scheme controls (so they can be removed again).
export const SCHEME_VARS = Object.keys(tokensFor({ accent: '#3b82f6', tint: 'neutral', vivid: 'normal' }, 'dark'))

// Sets (or clears) the scheme on an element, normally <html>.
// `scheme` null/undefined = the site's original gold look: nothing is overridden.
export function applyColorScheme(root, scheme) {
  if (!scheme || !isHex(scheme.accent)) {
    SCHEME_VARS.forEach((v) => root.style.removeProperty(v))
    return
  }
  // Forcing light/dark only when the admin enforces it
  if (scheme.enforced && (scheme.forceMode === 'light' || scheme.forceMode === 'dark') && root.getAttribute('data-theme') !== scheme.forceMode) {
    root.setAttribute('data-theme', scheme.forceMode)
  }
  // An enforced scheme wins over any personal accent swatch; a non-enforced one is only the default
  if (scheme.enforced && root.getAttribute('data-accent') !== 'ember') root.setAttribute('data-accent', 'ember')
  if (!scheme.enforced && root.getAttribute('data-accent') && root.getAttribute('data-accent') !== 'ember') {
    SCHEME_VARS.forEach((v) => root.style.removeProperty(v)) // the person picked their own accent
    return
  }
  const mode = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  const tokens = tokensFor(scheme, mode)
  for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value)
}

// Checks what the server will also check: a scheme coming from storage or an editor is well-formed.
export function cleanScheme(input) {
  if (!input || typeof input !== 'object' || !isHex(input.accent)) return null
  return {
    name: String(input.name || 'Custom').slice(0, 40),
    accent: input.accent.toLowerCase(),
    tint: TINTS.some((t) => t.id === input.tint) ? input.tint : 'neutral',
    vivid: VIVIDS.some((v) => v.id === input.vivid) ? input.vivid : 'normal',
    enforced: input.enforced !== false,
    forceMode: input.forceMode === 'light' || input.forceMode === 'dark' ? input.forceMode : null
  }
}

// ---------- curated library ----------
// [name, accent, tint, vivid]
const CURATED = [
  ['Midnight Sapphire', '#3b82f6', 'cool', 'normal'], ['Emerald Ledger', '#10b981', 'neutral', 'normal'],
  ['Oxblood', '#b3261e', 'warm', 'normal'], ['Royal Violet', '#7c3aed', 'cool', 'normal'],
  ['Rose Quartz', '#ec4899', 'warm', 'soft'], ['Ocean Teal', '#0d9488', 'cool', 'normal'],
  ['Copper', '#c2693a', 'warm', 'normal'], ['Slate Indigo', '#4f46e5', 'cool', 'soft'],
  ['Forest', '#2f7d4f', 'neutral', 'soft'], ['Burgundy Wine', '#8b1e3f', 'warm', 'normal'],
  ['Sunset Orange', '#f97316', 'warm', 'vivid'], ['Arctic Cyan', '#06b6d4', 'cool', 'vivid'],
  ['Lime Signal', '#84cc16', 'neutral', 'vivid'], ['Graphite', '#6b7280', 'neutral', 'soft'],
  ['Champagne', '#c9a86a', 'warm', 'soft'], ['Navy', '#1d4ed8', 'cool', 'normal'],
  ['Mint Fresh', '#34d399', 'match', 'soft'], ['Lavender Haze', '#a78bfa', 'match', 'soft'],
  ['Crimson', '#dc2626', 'neutral', 'vivid'], ['Bronze', '#a16207', 'warm', 'normal'],
  ['Turquoise', '#14b8a6', 'match', 'normal'], ['Plum', '#9d174d', 'match', 'normal'],
  ['Moss', '#65a30d', 'match', 'soft'], ['Steel Blue', '#4682b4', 'cool', 'soft'],
  ['Coral', '#fb7185', 'warm', 'normal'], ['Amber Glow', '#f59e0b', 'warm', 'vivid'],
  ['Jade', '#059669', 'match', 'normal'], ['Denim', '#3b6ea5', 'match', 'soft'],
  ['Magenta Pop', '#d946ef', 'neutral', 'vivid'], ['Cobalt', '#2563eb', 'neutral', 'vivid'],
  ['Sand Dune', '#b08968', 'warm', 'soft'], ['Pine', '#166534', 'match', 'soft'],
  ['Ruby', '#be123c', 'match', 'vivid'], ['Ice', '#7dd3fc', 'cool', 'soft'],
  ['Terracotta', '#c2410c', 'match', 'normal'], ['Ink', '#374151', 'neutral', 'soft'],
  ['Sky', '#0ea5e9', 'cool', 'normal'], ['Fuchsia', '#c026d3', 'match', 'normal'],
  ['Olive', '#6b7d2b', 'warm', 'soft'], ['Gold Standard', '#c8952a', 'warm', 'normal']
]

export const PALETTES = CURATED.map(([name, accent, tint, vivid]) => ({ name, accent, tint, vivid }))

// ---------- one-of-a-kind schemes ----------
// The same text always gives the same scheme, so "generate from my site name" is repeatable,
// while a different site name (or a random seed) gives a different look.
function hash(str) {
  let x = 2166136261
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) }
  return x >>> 0
}

export function schemeFromSeed(seed, name = 'Generated') {
  const a = hash(String(seed)), b = hash(String(seed) + '#2'), c = hash(String(seed) + '#3')
  const hue = a % 360
  const sat = 55 + (b % 35)
  const light = 42 + (c % 14)
  return {
    name,
    accent: hslToHex(hue, sat, light),
    tint: TINTS[b % TINTS.length].id,
    vivid: VIVIDS[c % VIVIDS.length].id
  }
}

export function randomScheme() {
  return schemeFromSeed(Math.random().toString(36).slice(2) + Date.now(), 'Shuffled')
}
