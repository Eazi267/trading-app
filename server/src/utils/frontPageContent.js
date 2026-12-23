// Stage 51 — the words on the public front page and the Login / Sign up side panel, edited in
// Business Settings → Front page. Same idea as helpContent.js: the settings route stores whatever it is
// given, so these checks run first. Sizes are limited, the shape is rebuilt from known fields only
// (anything extra is dropped), and a bad value is refused with a plain sentence instead of ever
// breaking the public pages for every visitor.

// Keep in step with FRONT_ICONS in src/config/frontPage.js.
export const FRONT_ICON_KEYS = [
  'ClipboardList', 'CheckCircle2', 'Users', 'ShieldCheck', 'TrendingUp', 'Layers', 'Zap', 'Lock',
  'BarChart3', 'Globe2', 'Clock', 'Sparkles', 'Wallet', 'FileText', 'Eye', 'BadgeCheck', 'Gauge'
]
export const SECTION_KEYS = ['ticker', 'stats', 'tiers', 'markets', 'features', 'steps', 'trust', 'faq']

const L = { short: 80, medium: 160, long: 400, body: 600, maxFeatures: 8, maxSteps: 8, maxPoints: 6, maxAuthPoints: 4 }

const clean = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim()

// A block of plain text fields: { key: maxLength }. Missing fields are simply left out (they fall back to the defaults).
const TEXT_BLOCKS = {
  hero: { badge: L.short, titleStart: L.medium, titleAccent: L.medium, lead: L.long, primaryCta: 40, secondaryCta: 40 },
  tiers: { title: L.short, intro: L.long, note: L.long },
  markets: { title: L.short, intro: L.long },
  faq: { title: L.short, intro: L.long },
  cta: { title: L.short, text: L.long, button: 40 },
  auth: { loginHeadline: L.medium, loginText: L.long, signupHeadline: L.medium, signupText: L.long, footnote: L.medium }
}

function cleanTextBlock(name, raw, limits) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: `The "${name}" part of the front page is not valid.` }
  const out = {}
  for (const [key, max] of Object.entries(limits)) {
    if (raw[key] === undefined) continue
    if (typeof raw[key] !== 'string') return { error: `"${name} ${key}" must be text.` }
    const text = clean(raw[key])
    if (text.length > max) return { error: `"${name} ${key}" can be up to ${max} characters.` }
    out[key] = text
  }
  return { value: out }
}

function cleanStringList(label, raw, max, itemMax) {
  if (!Array.isArray(raw)) return { error: `${label} must be a list.` }
  if (raw.length > max) return { error: `${label} can have up to ${max} items.` }
  const out = []
  for (const item of raw) {
    if (typeof item !== 'string') return { error: `Every item in ${label} must be text.` }
    const text = clean(item)
    if (!text) continue // blank rows are simply dropped
    if (text.length > itemMax) return { error: `An item in ${label} can be up to ${itemMax} characters.` }
    out.push(text)
  }
  return { value: out }
}

function cleanItems(label, raw, max, withIcon) {
  if (!Array.isArray(raw)) return { error: `${label} must be a list.` }
  if (raw.length > max) return { error: `${label} can have up to ${max} items.` }
  const out = []
  for (const [i, r] of raw.entries()) {
    if (!r || typeof r !== 'object') return { error: `${label}: item ${i + 1} is not valid.` }
    const title = clean(r.title)
    const body = clean(r.body)
    if (!title && !body) continue
    if (!title) return { error: `${label}: item ${i + 1} needs a title.` }
    if (title.length > L.medium) return { error: `A title can be up to ${L.medium} characters.` }
    if (body.length > L.body) return { error: `A description can be up to ${L.body} characters.` }
    const item = { title, body }
    if (withIcon) {
      const icon = r.icon === undefined || r.icon === '' ? 'Sparkles' : r.icon
      if (!FRONT_ICON_KEYS.includes(icon)) return { error: `${label}: item ${i + 1} uses an icon that does not exist.` }
      item.icon = icon
    }
    out.push(item)
  }
  return { value: out }
}

// Takes the incoming settings update. If it holds `frontPage`, checks it and replaces it with the cleaned copy
// (in place). null clears it (back to the stand-in text). Returns { error } on the first problem, otherwise {}.
export function checkFrontPageSettings(updates) {
  if (!('frontPage' in updates)) return {}
  const fp = updates.frontPage
  if (fp === null) return {}
  if (typeof fp !== 'object' || Array.isArray(fp)) return { error: 'The front page content is not valid.' }

  const out = {}
  for (const [name, limits] of Object.entries(TEXT_BLOCKS)) {
    if (fp[name] === undefined) continue
    const r = cleanTextBlock(name, fp[name], limits)
    if (r.error) return r
    out[name] = r.value
  }

  if (fp.show !== undefined) {
    if (!fp.show || typeof fp.show !== 'object' || Array.isArray(fp.show)) return { error: 'The section switches are not valid.' }
    out.show = {}
    for (const key of SECTION_KEYS) {
      if (fp.show[key] === undefined) continue
      if (typeof fp.show[key] !== 'boolean') return { error: 'Each section switch must be on or off.' }
      out.show[key] = fp.show[key]
    }
  }

  if (fp.chips !== undefined) {
    const r = cleanTextBlock('chips', fp.chips, { aLabel: L.short, bLabel: L.short, bValue: L.short })
    if (r.error) return r
    out.chips = r.value
    for (const key of ['aShow', 'bShow']) {
      if (fp.chips[key] === undefined) continue
      if (typeof fp.chips[key] !== 'boolean') return { error: 'Each floating fact switch must be on or off.' }
      out.chips[key] = fp.chips[key]
    }
    for (const key of ['aIcon', 'bIcon']) {
      if (fp.chips[key] === undefined) continue
      if (!FRONT_ICON_KEYS.includes(fp.chips[key])) return { error: 'A floating fact uses an icon that does not exist.' }
      out.chips[key] = fp.chips[key]
    }
  }

  if (fp.heroPoints !== undefined) {
    const r = cleanStringList('The hero points', fp.heroPoints, L.maxPoints, L.medium)
    if (r.error) return r
    out.heroPoints = r.value
  }
  if (fp.trust !== undefined) {
    const r = cleanStringList('The trust points', fp.trust, L.maxPoints, L.medium)
    if (r.error) return r
    out.trust = r.value
  }

  for (const [name, withIcon, max] of [['features', true, L.maxFeatures], ['steps', false, L.maxSteps]]) {
    if (fp[name] === undefined) continue
    if (!fp[name] || typeof fp[name] !== 'object' || Array.isArray(fp[name])) return { error: `The "${name}" part of the front page is not valid.` }
    const block = {}
    for (const key of ['title', 'intro']) {
      if (fp[name][key] === undefined) continue
      if (typeof fp[name][key] !== 'string') return { error: `"${name} ${key}" must be text.` }
      const text = clean(fp[name][key])
      if (text.length > (key === 'title' ? L.short : L.long)) return { error: `"${name} ${key}" is too long.` }
      block[key] = text
    }
    if (fp[name].items !== undefined) {
      const r = cleanItems(`The ${name}`, fp[name].items, max, withIcon)
      if (r.error) return r
      block.items = r.value
    }
    out[name] = block
  }

  if (out.auth && fp.auth && fp.auth.points !== undefined) {
    const r = cleanStringList('The side panel points', fp.auth.points, L.maxAuthPoints, L.medium)
    if (r.error) return r
    out.auth.points = r.value
  } else if (fp.auth && fp.auth.points !== undefined) {
    return { error: 'The side panel is not valid.' }
  }

  updates.frontPage = out
  return {}
}
