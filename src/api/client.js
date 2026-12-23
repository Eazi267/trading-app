// Where the API lives. Local development: http://localhost:4000 (the default).
// When the SERVER also serves the website (SERVE_FRONTEND=1) build with
// VITE_API_URL=same-origin so requests go to the same address as the page.
// If the website and the API live on DIFFERENT addresses (for example two Railway services), build with
// VITE_API_URL=https://your-api-address and set the server's CORS_ORIGIN to the website's address.
// Visitors only ever see "can't reach the server" when the API does not answer at all (server down or
// restarting, wrong VITE_API_URL, CORS_ORIGIN not matching the site, an http API called from an https site,
// or the visitor being offline) — see HOWTO-stage49.md.
const RAW_API_URL = import.meta.env.VITE_API_URL

// A "localhost" API address only works on the computer itself. When the site is opened
// from another device (a phone on your WiFi, or a forwarded/dev-tunnel address) that
// address would point at the phone, so we use the site's own address instead; during
// development Vite passes /api requests on to the real server (see vite.config.js).
function chooseApiUrl() {
  if (RAW_API_URL === 'same-origin') return ''
  const configured = RAW_API_URL || 'http://localhost:4000'
  try {
    const isLocal = (host) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
    if (isLocal(new URL(configured).hostname) && !isLocal(window.location.hostname)) return ''
  } catch { /* not a valid address: use as given */ }
  return configured
}
const API_URL = chooseApiUrl()

// The login itself now lives in an HttpOnly cookie that the server sets: page
// scripts cannot read it, so a script injected by an attacker cannot steal the
// session. All the browser keeps is this harmless marker ("I think I'm logged
// in"), used only to decide whether to ask the server who you are.
const SESSION_MARKER_KEY = 'pulse_session'

// Older versions stored the real token here, readable by any script. Remove it
// (people just log in once more).
try { localStorage.removeItem('pulse_token') } catch { /* storage unavailable */ }

// Same names as before so the rest of the app is unchanged: getToken() now
// answers "is there a session?", setToken(x) marks one, setToken(null) ends it.
export function getToken() {
  try { return localStorage.getItem(SESSION_MARKER_KEY) } catch { return null }
}

export function setToken(token) {
  try {
    if (token === null) localStorage.removeItem(SESSION_MARKER_KEY)
    else localStorage.setItem(SESSION_MARKER_KEY, '1')
  } catch { /* storage unavailable */ }
  // An HttpOnly cookie can only be cleared by the server.
  if (token === null) {
    fetch(`${API_URL}/api/auth/logout`, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'pulse' } }).catch(() => {})
  }
}

// The one place every request to the backend goes through — sends the session
// cookie, adds the security header the server requires on cookie requests,
// parses the JSON body, and turns a non-2xx response into the same
// `{ error }` shape every AuthContext/AppContext function already returns on
// failure, so call sites don't need to know whether a failure came from
// validation or the network.
// A super admin can require an emailed code for some client actions. When the
// server answers "otpRequired", the website shows a small dialog (OtpHost), then
// repeats the SAME request with the code in the X-Otp-Code header. Call sites
// need no changes. Set by OtpHost; returns the typed code, or null if cancelled.
let otpHandler = null
export function setOtpHandler(fn) { otpHandler = fn }

async function sendOnce(path, method, body, otp, idempotencyKey) {
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'pulse' }
  if (otp) headers['X-Otp-Code'] = otp
  // Stage 57: the same key on a repeat tells the server "this is the same request, do not do it twice".
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  } catch {
    // status 0 = the server never answered (network trouble), as opposed to a real "no".
    return { network: true }
  }
  let data = null
  try {
    data = await response.json()
  } catch {
    // No JSON body (e.g. a 204): fine for some endpoints, handled below.
  }
  // The API only ever answers with JSON. A web page (HTML) means the request did not reach the API:
  // the site is pointing at the wrong address, or a proxy in front of the server is showing its own error page.
  const htmlInstead = data === null && /text\/html/i.test(response.headers.get('content-type') || '')
  return { response, data, htmlInstead }
}

// What a person sees when the server never answered. Plain words, and no instructions that only the site owner
// could follow (a client cannot "start the backend"). Developers get the technical hint while building locally.
function unreachableMessage() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You seem to be offline. Check your internet connection and try again.'
  }
  if (import.meta.env.DEV) {
    return "Can't reach the server. Start the backend (npm run dev in the server folder) and check that CORS_ORIGIN matches this page's address."
  }
  return "We can't reach the server right now. Please try again in a moment."
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function apiRequest(path, { method = 'GET', body, idempotencyKey } = {}) {
  let otp = null
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let result = await sendOnce(path, method, body, otp, idempotencyKey)
    // A reading request (GET) is safe to repeat, so one quiet second try covers a brief network blip or a
    // server restart. Anything that changes data is never repeated automatically (it could happen twice).
    if (result.network && method === 'GET') {
      await wait(700)
      result = await sendOnce(path, method, body, otp, idempotencyKey)
    }
    const { response, data, network, htmlInstead } = result
    if (network) {
      if (import.meta.env.DEV || attempt === 0) console.warn(`[pulse] No answer from the API at "${API_URL || window.location.origin}" for ${method} ${path}.`)
      return { error: unreachableMessage(), status: 0, network: true }
    }
    if (htmlInstead) {
      return { error: "We can't reach the server right now. Please try again in a moment.", status: response.status || 0, network: true, misconfigured: response.ok }
    }
    if (response.ok) return data || {}
    if (response.status === 403 && data?.otpRequired && otpHandler) {
      const typed = await otpHandler({ operation: data.operation, message: data.error, wrongCode: !!data.wrongCode })
      if (!typed) return { error: 'Cancelled: no code was entered, so nothing was changed.', status: 403, cancelled: true }
      otp = typed
      continue
    }
    return { error: data?.error || `Request failed (${response.status}).`, status: response.status }
  }
  return { error: 'Too many wrong codes. Start again to get a new one.', status: 403 }
}
