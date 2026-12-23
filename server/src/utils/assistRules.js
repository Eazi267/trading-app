// What a Super Admin may DO for a client while in assist mode (Stage 55). Everything not listed here is refused, exactly
// as in view-only mode, so a new feature added later is locked in assist mode until someone decides to list it here.
// Each entry is one thing the client could not do alone without technical help. The route itself still applies ALL its
// normal rules (limits, verification, balance, wallet binding); assist mode only supplies the client's consent, so the
// emailed confirmation code is skipped (see middleware/otp.js).
const RULES = [
  {
    what: 'record a deposit or request a withdrawal for the client',
    test: (path, body) => path === '/api/transactions' && (body?.type === 'deposit' || body?.type === 'withdrawal')
  },
  {
    what: 'attach payment proof to one of the client\'s requests',
    test: (path) => /^\/api\/transactions\/[^/]+\/proof$/.test(path)
  },
  {
    what: 'bind the client\'s withdrawal wallet',
    test: (path) => path === '/api/users/me/wallet'
  }
]

export function assistAllows(method, path, body) {
  if (method !== 'POST') return false
  const clean = String(path || '').replace(/\/+$/, '')
  return RULES.some((r) => r.test(clean, body))
}

export const ASSIST_REFUSAL = `Assist mode only allows: ${RULES.map((r) => r.what).join('; ')}. Everything else is view only. Use "Finish" at the top to leave.`
