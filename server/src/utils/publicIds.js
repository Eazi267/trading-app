// Stage 48 — public ids.
//
// WHY THIS EXISTS: the database numbers every row 1, 2, 3 … If those numbers
// reach the browser (in page addresses, in API answers, in the login cookie),
// anyone can open two accounts a day apart and work out how many clients,
// deposits or sessions the business has, and can try neighbouring numbers to see
// what exists. So the numbers never leave the server. Outside, every row id is
// shown as a scrambled token such as  iK3M7Q0D2 . The token is the SAME number,
// disguised with a secret key — it is not a lookup table, nothing extra is stored,
// and the same row always gets the same token.
//
// HOW: a "Feistel permutation" — the standard trick for a reversible scramble.
// The 40-bit number is split into two halves; for 6 rounds one half is mixed with
// a keyed hash (HMAC-SHA256) of the other and the halves swap. Running the rounds
// backwards undoes it exactly, so every number has exactly one token and every
// token exactly one number: no collisions, no database needed.
//
// KEY: PUBLIC_ID_KEY in server/.env (falls back to a value derived from
// JWT_SECRET so nothing breaks if you forget). Changing the key changes EVERY token,
// so old links, bookmarks and signed-in sessions stop matching: back it up.

import crypto from 'crypto'

const ROUNDS = 6
const HALF_BITS = 20
const HALF = 2 ** HALF_BITS // 1,048,576
const MAX = HALF * HALF // 2^40 — about 1.1 trillion rows; real ids never get near it
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford base32: no I, L, O, U (nothing to misread)
const TOKEN_RE = /^i[0-9A-HJKMNP-TV-Z]{8}$/

let keyCache = null
function key() {
  if (keyCache) return keyCache
  const own = process.env.PUBLIC_ID_KEY
  const fallback = process.env.JWT_SECRET
  const secret = own || fallback
  if (!secret) throw new Error('PUBLIC_ID_KEY (or JWT_SECRET) must be set so row ids can be scrambled.')
  keyCache = crypto.createHmac('sha256', 'pulse-public-id-v1').update(secret).digest()
  return keyCache
}

// Used by tests (and if the env changes at run time).
export function resetPublicIdKey() {
  keyCache = null
  encodeCache.clear()
  decodeCache.clear()
}

// The keyed "mixing" function: 20 bits out of an HMAC of (round number, one half).
function mix(round, half) {
  const buf = Buffer.from([round, (half >>> 16) & 0xff, (half >>> 8) & 0xff, half & 0xff])
  return crypto.createHmac('sha256', key()).update(buf).digest().readUInt32BE(0) % HALF
}

function permute(n) {
  let left = Math.floor(n / HALF)
  let right = n % HALF
  for (let r = 0; r < ROUNDS; r++) {
    const next = (left ^ mix(r, right)) >>> 0
    left = right
    right = next % HALF
  }
  return left * HALF + right
}

function unpermute(n) {
  let left = Math.floor(n / HALF)
  let right = n % HALF
  for (let r = ROUNDS - 1; r >= 0; r--) {
    const prev = (right ^ mix(r, left)) >>> 0
    right = left
    left = prev % HALF
  }
  return left * HALF + right
}

function toToken(n) {
  let out = ''
  let rest = n
  for (let i = 0; i < 8; i++) {
    out = ALPHABET[rest % 32] + out
    rest = Math.floor(rest / 32)
  }
  return 'i' + out
}

function fromToken(token) {
  let n = 0
  for (let i = 1; i < 9; i++) n = n * 32 + ALPHABET.indexOf(token[i])
  return n
}

// Small caches: a list page encodes the same few hundred ids again and again.
const CACHE_LIMIT = 50000
const encodeCache = new Map()
const decodeCache = new Map()
function remember(map, k, v) {
  if (map.size >= CACHE_LIMIT) map.clear()
  map.set(k, v)
}

export const isRowId = (n) => Number.isSafeInteger(n) && n >= 0 && n < MAX
export const isToken = (s) => typeof s === 'string' && TOKEN_RE.test(s)

// 42 -> 'iK3M7Q0D2'. Anything that is not a plain row number is returned untouched.
export function encodeId(n) {
  if (!isRowId(n)) return n
  const hit = encodeCache.get(n)
  if (hit) return hit
  const token = toToken(permute(n))
  remember(encodeCache, n, token)
  return token
}

// 'iK3M7Q0D2' -> 42. Returns null for anything that is not a token.
export function decodeId(token) {
  if (!isToken(token)) return null
  const hit = decodeCache.get(token)
  if (hit !== undefined) return hit
  const n = unpermute(fromToken(token))
  remember(decodeCache, token, n)
  return n
}

// ---------- which JSON keys hold a row id? ----------
// One naming rule instead of a list per route: `id`, anything ending in Id / Ids
// (userId, caseIds …) or _id / _ids, plus the "who did it" columns (requestedBy,
// reviewed_by …). Only whole numbers are ever changed, so a key like `coinId: 'bitcoin'`
// or `tierId: 'tier1'` passes through untouched.
const BY_KEYS = new Set([
  'requestedBy', 'decidedBy', 'reviewedBy', 'approvedBy', 'sentBy', 'referredBy',
  'createdBy', 'updatedBy', 'changedBy', 'chargedBy', 'resolvedBy'
])
export function isIdKey(k) {
  return k === 'id' || /(Id|Ids|_id|_ids|_by)$/.test(k) || BY_KEYS.has(k)
}

// Keys that always point at a database row and are never anything else. A request
// that sends a raw number here is refused (otherwise someone could try numbers and
// learn which exist).
const STRICT_KEYS = new Set([
  'userId', 'targetUserId', 'caseId', 'supportCaseId', 'transactionId', 'relatedTransactionId',
  'linkedSessionId', 'sessionId', 'positionId', 'userIds', 'excludingTransactionId'
])

const isPlain = (v) => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)

// Everything leaving the server: scramble ids wherever they appear, however deep.
export function encodeDeep(value, key = '') {
  if (Array.isArray(value)) {
    const inIdList = isIdKey(key)
    return value.map((v) => (inIdList && typeof v === 'number' ? encodeId(v) : encodeDeep(v, '')))
  }
  if (isPlain(value)) {
    const out = {}
    for (const k of Object.keys(value)) out[k] = encodeDeep(value[k], k)
    return out
  }
  if (typeof value === 'number' && isIdKey(key)) return encodeId(value)
  // Support requests keep their target as text: "12" or "identity:12".
  if (key === 'targetId' && typeof value === 'string') {
    const m = /^(?:([a-z_]+):)?(\d+)$/.exec(value)
    if (m) return (m[1] ? m[1] + ':' : '') + encodeId(Number(m[2]))
  }
  return value
}

// Everything coming in: turn tokens back into numbers. `problem` is set when a
// strict key carries a raw number instead of a token (the caller answers "Not found").
export function decodeDeep(value, key = '', state = { problem: false }) {
  if (Array.isArray(value)) {
    const inIdList = isIdKey(key)
    return value.map((v) => {
      if (inIdList && typeof v === 'string' && isToken(v)) return decodeId(v)
      if (inIdList && STRICT_KEYS.has(key) && (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v)))) state.problem = true
      return decodeDeep(v, '', state)
    })
  }
  if (isPlain(value)) {
    const out = {}
    for (const k of Object.keys(value)) out[k] = decodeDeep(value[k], k, state)
    return out
  }
  if (isIdKey(key)) {
    if (typeof value === 'string' && isToken(value)) return decodeId(value)
    if (STRICT_KEYS.has(key) && (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)))) state.problem = true
  }
  return value
}

// ---------- Express wiring ----------

// app.use(publicIdMiddleware) — right after express.json().
export function publicIdMiddleware(req, res, next) {
  // 1) incoming body and query string
  const state = { problem: false }
  if (req.body && typeof req.body === 'object') req.body = decodeDeep(req.body, '', state)
  if (req.query && typeof req.query === 'object') req.query = decodeDeep(req.query, '', state)
  if (state.problem) return res.status(404).json({ error: 'Not found.' })

  // 2) outgoing JSON
  const json = res.json.bind(res)
  res.json = (payload) => json(encodeDeep(payload))
  next()
}

// router.param('id', publicIdParam) — a page address like /users/iK3M7Q0D2 reaches
// the route as the plain number, and a raw number in the address is refused.
export function publicIdParam(req, res, next, value, name) {
  const n = decodeId(String(value))
  if (n === null) return res.status(404).json({ error: 'Not found.' })
  req.params[name] = String(n)
  next()
}

export const ID_PARAM_NAMES = ['id', 'userId', 'sessionId', 'positionId']
export function guardRouter(router) {
  for (const name of ID_PARAM_NAMES) router.param(name, publicIdParam)
  return router
}
