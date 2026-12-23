import { pool } from '../db.js'
import { settleSession } from '../utils/sessions.js'
import { sweepExpiredViewAs } from '../utils/viewAs.js'

// How often the server looks for trading sessions whose time is up. 5 seconds by default. The server's own
// .env can slow it down (SESSION_SWEEP_SECONDS=15, say) to make fewer database calls on a metered host.
// A session settles at the price it has WHEN the sweep notices, so a longer wait = the result can drift further
// from the price at the exact end time. Allowed range 1 to 60 seconds.
const SWEEP_SECONDS = Math.min(60, Math.max(1, Number(process.env.SESSION_SWEEP_SECONDS) || 5))
const SWEEP_INTERVAL_MS = SWEEP_SECONDS * 1000

// A session's expiresAt passing isn't itself an event anything reacts
// to — nothing pushes a "time's up" signal. This polls for it instead,
// same idea as the frontend's own per-tick expiry check inside its
// price interval, just running server-side so it happens whether or
// not anyone has the app open at that moment.
export function startAutoExpirySweep() {
  setInterval(async () => {
    try {
      const { rows: expired } = await pool.query(
        "SELECT * FROM trading_sessions WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= now()"
      )
      for (const session of expired) {
        await settleSession(session, 'auto_expired')
      }
    } catch (err) {
      console.error('Auto-expiry sweep failed:', err)
    }
    // "Sign in as this client" views whose 30 minutes ran out get their end record here (Stage 54).
    try { await sweepExpiredViewAs() } catch (err) { console.error('View-as sweep failed:', err) }
  }, SWEEP_INTERVAL_MS)
}
