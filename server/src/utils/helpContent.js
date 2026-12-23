// Stage 49 — the Help centre (FAQ) and Support page texts that an admin edits in Business Settings.
// The settings route stores whatever it is given, so these checks run first: sizes are limited, ids are made
// into plain text slugs, and the shape is rebuilt from known fields only. A bad value is refused with a
// plain sentence instead of ever breaking the client pages for every visitor.

export const SUPPORT_CATEGORIES = ['account', 'general', 'other']

const LIMITS = {
  helpTitle: 80,
  helpIntro: 500,
  supportIntro: 500,
  supportResponseTime: 80,
  supportHours: 120,
  maxQuestions: 200,
  question: 300,
  answer: 4000,
  category: 60,
  maxTopics: 12,
  maxSubs: 12,
  topicLabel: 60,
  topicHint: 100,
  subLabel: 120,
  subTip: 200
}

const TEXT_KEYS = ['helpTitle', 'helpIntro', 'supportIntro', 'supportResponseTime', 'supportHours']

const clean = (v) => String(v ?? '').replace(/\r\n/g, '\n').trim()

// A readable id that can never look like a scrambled row number (those are 9 characters starting with "i").
function slug(raw, fallback, used) {
  let base = clean(raw).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  if (!base || /^i[0-9a-z]{8}$/.test(base)) base = `${fallback}-${base || 'x'}`.slice(0, 40)
  let id = base
  let n = 2
  while (used.has(id)) id = `${base.slice(0, 36)}-${n++}`
  used.add(id)
  return id
}

export function cleanHelpQA(list) {
  if (!Array.isArray(list)) return { error: 'The help questions must be a list.' }
  if (list.length > LIMITS.maxQuestions) return { error: `You can keep up to ${LIMITS.maxQuestions} help questions.` }
  const used = new Set()
  const out = []
  for (const [i, raw] of list.entries()) {
    if (!raw || typeof raw !== 'object') return { error: `Help question ${i + 1} is not valid.` }
    const question = clean(raw.question)
    const answer = clean(raw.answer)
    const category = clean(raw.category)
    if (!question) return { error: `Help question ${i + 1} needs a question.` }
    if (!answer) return { error: `"${question.slice(0, 40)}" needs an answer.` }
    if (question.length > LIMITS.question) return { error: `A question can be up to ${LIMITS.question} characters.` }
    if (answer.length > LIMITS.answer) return { error: `An answer can be up to ${LIMITS.answer} characters.` }
    if (category.length > LIMITS.category) return { error: `A category name can be up to ${LIMITS.category} characters.` }
    if (raw.hidden !== undefined && typeof raw.hidden !== 'boolean') return { error: 'Hidden must be on or off.' }
    out.push({ id: slug(raw.id, 'qa', used), question, answer, category, hidden: raw.hidden === true })
  }
  return { value: out }
}

export function cleanSupportTopics(list) {
  if (!Array.isArray(list)) return { error: 'The support topics must be a list.' }
  if (list.length > LIMITS.maxTopics) return { error: `You can have up to ${LIMITS.maxTopics} support topics.` }
  const usedTopics = new Set()
  const out = []
  for (const [i, raw] of list.entries()) {
    if (!raw || typeof raw !== 'object') return { error: `Support topic ${i + 1} is not valid.` }
    const label = clean(raw.label)
    const hint = clean(raw.hint)
    if (!label) return { error: `Support topic ${i + 1} needs a name.` }
    if (label.length > LIMITS.topicLabel) return { error: `A topic name can be up to ${LIMITS.topicLabel} characters.` }
    if (hint.length > LIMITS.topicHint) return { error: `A topic description can be up to ${LIMITS.topicHint} characters.` }
    const category = raw.category || 'general'
    if (!SUPPORT_CATEGORIES.includes(category)) return { error: `"${label}": the case type must be account, general or other.` }
    if (!Array.isArray(raw.subs) || raw.subs.length === 0) return { error: `"${label}" needs at least one problem the client can pick.` }
    if (raw.subs.length > LIMITS.maxSubs) return { error: `"${label}" can have up to ${LIMITS.maxSubs} problems.` }
    const usedSubs = new Set()
    const subs = []
    for (const [j, s] of raw.subs.entries()) {
      if (!s || typeof s !== 'object') return { error: `"${label}": problem ${j + 1} is not valid.` }
      const subLabel = clean(s.label)
      const tip = clean(s.tip)
      if (!subLabel) return { error: `"${label}": problem ${j + 1} needs a name.` }
      if (subLabel.length > LIMITS.subLabel) return { error: `A problem name can be up to ${LIMITS.subLabel} characters.` }
      if (tip.length > LIMITS.subTip) return { error: `A hint can be up to ${LIMITS.subTip} characters.` }
      if (s.category !== undefined && s.category !== null && s.category !== '' && !SUPPORT_CATEGORIES.includes(s.category)) {
        return { error: `"${label}": the case type of "${subLabel}" must be account, general or other.` }
      }
      subs.push({ id: slug(s.id, 'sub', usedSubs), label: subLabel, tip, ...(s.category ? { category: s.category } : {}) })
    }
    out.push({ id: slug(raw.id, 'topic', usedTopics), label, hint, category, subs })
  }
  return { value: out }
}

// Takes the incoming settings update, checks every Help/Support key it holds, and replaces them with the
// cleaned values (in place). Returns { error } on the first problem, otherwise {}.
export function checkHelpSettings(updates) {
  for (const key of TEXT_KEYS) {
    if (!(key in updates)) continue
    if (typeof updates[key] !== 'string') return { error: 'That text is not valid.' }
    const text = clean(updates[key])
    if (text.length > LIMITS[key]) return { error: `That text can be up to ${LIMITS[key]} characters.` }
    updates[key] = text
  }
  if ('supportSuggestFaq' in updates && typeof updates.supportSuggestFaq !== 'boolean') {
    return { error: 'Quick answers must be on or off.' }
  }
  if ('helpQAStandIn' in updates && typeof updates.helpQAStandIn !== 'boolean') {
    return { error: 'The starter questions switch must be on or off.' }
  }
  if ('helpQA' in updates) {
    const r = cleanHelpQA(updates.helpQA)
    if (r.error) return r
    updates.helpQA = r.value
  }
  if ('supportTopics' in updates) {
    const r = cleanSupportTopics(updates.supportTopics)
    if (r.error) return r
    updates.supportTopics = r.value
  }
  return {}
}
