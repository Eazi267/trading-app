import crypto from 'crypto'
import { pool } from '../db.js'

// Stage 57 — duplicate-submit protection (see sql/041_idempotency.sql for the why).
//
//   router.post('/', requireAuth, idempotent(), ...)      <- put it right AFTER requireAuth and BEFORE requireOtp:
//                                                            a replay must not ask for a second emailed code.
//
// The website sends   Idempotency-Key: <random text, 16-128 characters of A-Z a-z 0-9 _ ->   with each money-moving request.
//   no header            -> the request runs as it always did (older clients keep working)
//   first time           -> runs; a successful answer (2xx) is remembered
//   same key, same body  -> the remembered answer is sent again, header "Idempotent-Replay: true", nothing runs twice
//   same key, still running -> 409 "still being processed" (the person taps again a moment later)
//   same key, different body/route -> 422 (a key belongs to exactly one request)
// A failed request (4xx/5xx or a crash) forgets the key, so the person can fix the problem and send again.
// Keys are per signed-in person, so nobody can replay or probe someone else's.

const KEY_RE = /^[A-Za-z0-9_-]{16,128}$/

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

export function idempotent() {
  return async (req, res, next) => {
    const key = req.get('Idempotency-Key')
    if (!key) return next()
    if (!KEY_RE.test(key)) return res.status(400).json({ error: 'Invalid Idempotency-Key.' })
    if (!req.user?.id) return next()
    try {
      const route = `${req.baseUrl}${req.route?.path === '/' ? '' : req.route?.path || ''}`.replace(/\/:[A-Za-z]+/g, '/:id')
      const hash = crypto.createHash('sha256').update(`${req.method} ${req.originalUrl.split('?')[0]}\n${stable(req.body || {})}`).digest('hex')
      let first = (await pool.query(
        `INSERT INTO idempotency_keys (user_id, key, method, route, request_hash) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, key) DO NOTHING`,
        [req.user.id, key, req.method, route, hash]
      )).rowCount === 1
      if (!first) {
        const { rows } = await pool.query('SELECT request_hash, status_code, response_body FROM idempotency_keys WHERE user_id = $1 AND key = $2', [req.user.id, key])
        const prev = rows[0]
        if (!prev) return next() // it was just forgotten (a failed first try): run normally
        if (prev.request_hash !== hash) return res.status(422).json({ error: 'That request key was already used for a different request. Reload the page and try again.' })
        if (prev.status_code == null) {
          // Still running? If it has been "running" for 2 minutes the first try was lost (server restarted mid-way): take the key over.
          const takeover = await pool.query("UPDATE idempotency_keys SET created_at = now() WHERE user_id = $1 AND key = $2 AND status_code IS NULL AND created_at < now() - interval '2 minutes'", [req.user.id, key])
          if (takeover.rowCount !== 1) { res.set('Retry-After', '1'); return res.status(409).json({ error: 'This request is still being processed. Please wait a moment.', inProgress: true }) }
          first = true
        } else {
          res.set('Idempotent-Replay', 'true')
          return res.status(prev.status_code).json(prev.response_body)
        }
      }
      // 1 request in 50 tidies up old keys, so no timer is needed.
      if (Math.random() < 0.02) pool.query("DELETE FROM idempotency_keys WHERE created_at < now() - interval '48 hours'").catch(() => {})

      // First time: watch the answer so it can be remembered (or forgotten, if it was not a success).
      // The answer is captured the moment the route sends it, so even if the phone has already hung up the result is still remembered.
      // The note is written BEFORE the answer leaves the server, so by the time the phone sees the result the key is already
      // final (remembered, or forgotten) and an instant retry can never hit a half-finished state.
      let settled = false
      const settle = (payload) => {
        if (settled) return Promise.resolve()
        settled = true
        const ok = res.statusCode >= 200 && res.statusCode < 300 && payload !== undefined
        const q = ok
          ? pool.query('UPDATE idempotency_keys SET status_code = $3, response_body = $4 WHERE user_id = $1 AND key = $2', [req.user.id, key, res.statusCode, JSON.stringify(payload)])
          : pool.query('DELETE FROM idempotency_keys WHERE user_id = $1 AND key = $2', [req.user.id, key])
        return q.catch(() => { /* best effort: a lost note only means a repeat would run again, as before this feature */ })
      }
      const send = res.json.bind(res)
      res.json = (payload) => { settle(payload).finally(() => send(payload)); return res }
      res.on('finish', () => settle(undefined)) // any other kind of answer (not JSON): forget the key
      next()
    } catch (err) { next(err) }
  }
}
