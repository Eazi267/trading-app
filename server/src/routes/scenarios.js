import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { getAllScenarios, getSessionScenarios, applyScenario, startReset, RESET_DURATIONS } from '../services/scenarioEngine.js'
import { encodeId } from '../utils/publicIds.js'

const router = Router()

// WHO scenarios may run on. During the test phase (no real money on the site) it is 'all'. Before real money is
// connected, set SCENARIOS_SCOPE=demo (or 'off') in server/.env: from then on only generated demo clients can use
// them. In production the default is 'demo', so forgetting the setting is safe.
export function scenarioScope() {
  const v = String(process.env.SCENARIOS_SCOPE || '').toLowerCase()
  if (['all', 'demo', 'off'].includes(v)) return v
  return process.env.NODE_ENV === 'production' ? 'demo' : 'all'
}
router.use(requireAuth, requirePermission('trade'))

// Loads an ACTIVE session the current scope allows. Once real money is connected, scope 'demo' refuses real
// clients so a simulated price can never decide what a real client is paid.
async function loadDemoSession(req, res) {
  const { rows } = await pool.query(
    `SELECT s.*, u.name AS user_name, u.is_demo_generated FROM trading_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
    [req.params.sessionId]
  )
  const s = rows[0]
  if (!s || s.status !== 'active') { res.status(400).json({ error: 'Session is not active.' }); return null }
  const scope = scenarioScope()
  if (scope === 'off') { res.status(403).json({ error: 'Scenario control is switched off on this server.' }); return null }
  if (scope === 'demo' && !s.is_demo_generated) { res.status(403).json({ error: 'Scenarios only run on demo-generated clients. Real clients always use the real market price.' }); return null }
  return s
}

// The list is keyed by session number, and object KEYS are not scrambled automatically, so do it here (Stage 48).
router.get('/', (req, res) => res.json({
  scenarios: Object.fromEntries(Object.entries(getAllScenarios()).map(([sessionId, bySymbol]) => [encodeId(Number(sessionId)), bySymbol])),
  scope: scenarioScope()
}))

// Symbols look like "BTC/USD" (they contain a slash), so the symbol travels in the request body, not the URL.
router.post('/:sessionId', async (req, res) => {
  const s = await loadDemoSession(req, res)
  if (!s) return
  const symbol = String(req.body?.symbol || '')
  const result = await applyScenario(s.id, symbol, req.body || {}, req.user.id)
  if (result.error) return res.status(400).json({ error: result.error })
  await logAudit({ action: 'scenario_applied', actor: req.user, targetUserId: s.user_id, targetUserName: s.user_name,
    details: { sessionId: s.id, symbol, mode: result.scenario.mode, strength: result.scenario.strength, volatility: result.scenario.volatility, speed: result.scenario.speed } })
  res.json(result)
})

// Reset one symbol (body.symbol) or every symbol in the session (no symbol), gently back to the real price.
router.post('/:sessionId/reset', async (req, res) => {
  const s = await loadDemoSession(req, res)
  if (!s) return
  const level = String(req.body?.level || '')
  if (!RESET_DURATIONS[level]) return res.status(400).json({ error: 'Invalid reset level.' })
  const symbols = req.body?.symbol ? [String(req.body.symbol)] : Object.keys(getSessionScenarios(s.id))
  if (symbols.length === 0) return res.status(400).json({ error: 'No scenarios on this session.' })
  for (const symbol of symbols) {
    const result = await startReset(s.id, symbol, level, req.user.id)
    if (result.error) return res.status(400).json({ error: result.error })
  }
  await logAudit({ action: 'scenario_reset', actor: req.user, targetUserId: s.user_id, targetUserName: s.user_name, details: { sessionId: s.id, symbols, level } })
  res.json({ ok: true })
})

export default router
