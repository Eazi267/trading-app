import { cleanRefInput } from './uid.js'

// LOCAL TESTING SHORTCUT. OFF unless you switch it on yourself.
//
// The old browser-only prototype let you type a client's user id (the XM-C-... id shown on the admin pages)
// into the PASSWORD box and get in. That is handy when you generate demo clients (their real passwords are
// random and nobody knows them), but on a live site it would be a hole: admins see every user id and clients see
// their own in Settings, so anyone who learned one could enter that account with no password.
//
// So it only works when ALL of these are true:
//   1. DEV_UID_LOGIN=1 is in server/.env  (you switched it on)
//   2. the server is not in production    (NODE_ENV is not "production" and no host such as Render/Railway is detected)
//   3. the visitor is on this computer or your home network (every address the request passed through is local, so
//      your own dev server and a phone on your Wi-Fi are fine, while a visitor from the internet or a public tunnel is not)
//   4. the account is a client account    (never an admin)
// The user id replaces the password only. Two-factor still asks for its code. Every use is written to the audit log.
// On a host the server refuses to start while DEV_UID_LOGIN is on (see index.js).

// Variables that hosting services set on their own. Best effort: it can't know every host, so rule 3 is the second lock.
const HOST_VARIABLES = ['RENDER', 'RAILWAY_ENVIRONMENT', 'RAILWAY_PROJECT_ID', 'FLY_APP_NAME', 'DYNO', 'K_SERVICE', 'VERCEL', 'AWS_EXECUTION_ENV', 'KUBERNETES_SERVICE_HOST']

// Anything that is not empty / 0 / false / no / off counts as "switched on", so a typo can never turn it quietly off on a host.
export function devUidLoginSwitchedOn() {
  const raw = String(process.env.DEV_UID_LOGIN ?? '').trim().toLowerCase()
  return raw !== '' && !['0', 'false', 'no', 'off'].includes(raw)
}

export function looksLikeAHost() {
  return process.env.NODE_ENV === 'production' || HOST_VARIABLES.some((name) => process.env[name])
}

export function devUidLoginEnabled() {
  return devUidLoginSwitchedOn() && !looksLikeAHost()
}

// This computer (127.x, ::1) or an ordinary home / office network (10.x, 172.16-31.x, 192.168.x, fc00::/7, fe80::/10).
function isLocalAddress(address) {
  const a = String(address || '').replace(/^::ffff:/i, '')
  if (a === '::1' || /^127\./.test(a) || /^10\./.test(a) || /^192\.168\./.test(a)) return true
  const m = /^172\.(\d{1,3})\./.exec(a)
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true
  return /^f[cd][0-9a-f]{2}:/i.test(a) || /^fe80:/i.test(a)
}

// One address as written in a header: no quotes, no [brackets], no :port.
function cleanAddress(text) {
  let a = String(text || '').trim().replace(/^"|"$/g, '')
  if (a.startsWith('[')) return a.slice(1).split(']')[0]
  if ((a.match(/:/g) || []).length === 1) a = a.split(':')[0]   // 192.168.1.5:5173
  return a
}

// Headers a proxy or tunnel (your own Vite dev server, but also Railway, Render, Cloudflare, ngrok...) uses to say who the
// real visitor is. Your dev server adds them to every call (xfwd in vite.config.js), so their mere presence proves nothing:
// what counts is whether every address in them is on this computer or your home network.
// A header that is present but empty or unreadable counts as NOT local.
function forwardedAddresses(req) {
  const found = []
  for (const name of ['x-forwarded-for', 'x-real-ip', 'cf-connecting-ip', 'true-client-ip']) {
    if (req.headers[name] === undefined) continue
    const list = String(req.headers[name]).split(',').map(cleanAddress).filter(Boolean)
    found.push(...(list.length ? list : ['unreadable']))
  }
  if (req.headers.forwarded !== undefined) {
    const list = [...String(req.headers.forwarded).matchAll(/for=("[^"]*"|[^;,\s]+)/gi)].map((m) => cleanAddress(m[1]))
    found.push(...(list.length ? list : ['unreadable']))
  }
  return found
}

// Every address the request passed through must be local. The directly connected one comes from req.socket.remoteAddress,
// not req.ip: the TRUST_PROXY setting must never be able to change this answer.
export function visitorIsLocal(req) {
  return [req.socket?.remoteAddress, ...forwardedAddresses(req)].every(isLocalAddress)
}

// Does the text typed in the password box equal this client's user id (any capitals / dash style / spacing)?
export function uidLoginMatches(req, user, typed) {
  if (!devUidLoginEnabled()) return false
  if (!user || user.role !== 'user' || !user.uid) return false
  if (!visitorIsLocal(req)) return false
  const text = cleanRefInput(typed)
  return text !== '' && text === String(user.uid).toUpperCase()
}
