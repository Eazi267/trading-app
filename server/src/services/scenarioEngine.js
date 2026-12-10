import { pool } from '../db.js'
import { getCurrentPrices } from './priceEngine.js'

// Server-side scenarios (Stage 32). State lives in memory for speed, is saved to the session_scenarios table
// so a restart doesn't lose it, and is ticked on the server every 2 seconds, so it keeps moving whether or not
// any admin has a page open. getPricesForSession() is THE one place that decides which price a session sees.

const TICK_MS = 2000
const SAVE_MS = 10000
export const RESET_DURATIONS = { mild: 5 * 60 * 1000, normal: 90 * 1000, hard: 15 * 1000 }
export const SCENARIO_MODES = ['neutral', 'bullish', 'bearish']

const state = new Map() // `${sessionId}:${symbol}` -> scenario
let dirty = new Set()

const key = (sessionId, symbol) => `${sessionId}:${symbol}`
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(n) || lo)))

function fromRow(r) {
  return {
    sessionId: r.session_id, symbol: r.symbol, mode: r.mode, strength: r.strength, volatility: r.volatility, speed: r.speed,
    price: Number(r.price), appliedAt: r.applied_at,
    reset: r.reset_level ? { level: r.reset_level, startedAt: r.reset_started_at, durationMs: r.reset_duration_ms, fromPrice: Number(r.reset_from_price) } : null
  }
}

export async function loadScenarios() {
  const { rows } = await pool.query('SELECT * FROM session_scenarios')
  state.clear()
  rows.forEach((r) => state.set(key(r.session_id, r.symbol), fromRow(r)))
}

function randomWalk(price, drift, volatility) {
  return price * (1 + (Math.random() - 0.5) * 0.006 * volatility + drift)
}
function biasToDrift(s) {
  if (s.mode === 'neutral') return 0
  const magnitude = 0.0008 * s.strength
  return s.mode === 'bullish' ? magnitude : -magnitude
}

async function save(s) {
  await pool.query(
    `INSERT INTO session_scenarios (session_id, symbol, mode, strength, volatility, speed, price, reset_level, reset_started_at, reset_duration_ms, reset_from_price, applied_by_id, applied_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (session_id, symbol) DO UPDATE SET mode=$3, strength=$4, volatility=$5, speed=$6, price=$7,
       reset_level=$8, reset_started_at=$9, reset_duration_ms=$10, reset_from_price=$11, applied_by_id=$12, applied_at=$13`,
    [s.sessionId, s.symbol, s.mode, s.strength, s.volatility, s.speed, s.price,
      s.reset?.level ?? null, s.reset?.startedAt ?? null, s.reset?.durationMs ?? null, s.reset?.fromPrice ?? null, s.appliedById ?? null, s.appliedAt]
  )
}

function tick() {
  const market = getCurrentPrices()
  for (const [k, s] of [...state]) {
    const target = market[s.symbol]
    if (!target) continue
    if (s.reset) {
      const progress = Math.min(1, Math.max(0, (Date.now() - new Date(s.reset.startedAt).getTime()) / s.reset.durationMs))
      if (progress >= 1) {
        state.delete(k)
        pool.query('DELETE FROM session_scenarios WHERE session_id = $1 AND symbol = $2', [s.sessionId, s.symbol]).catch(() => {})
        continue
      }
      s.price = s.reset.fromPrice + (target - s.reset.fromPrice) * progress
    } else {
      const drift = biasToDrift(s)
      for (let i = 0; i < s.speed; i++) s.price = randomWalk(s.price, drift, s.volatility)
    }
    dirty.add(k)
  }
}

async function flush() {
  const keys = [...dirty]
  dirty = new Set()
  for (const k of keys) {
    const s = state.get(k)
    if (s) await save(s).catch((e) => console.error('Scenario save failed:', e.message))
  }
}

export function startScenarioEngine() {
  setInterval(tick, TICK_MS)
  setInterval(flush, SAVE_MS)
}

// The price map ONE session sees: the real market with this session's scenario symbols swapped in.
export function getPricesForSession(sessionId) {
  const prices = getCurrentPrices()
  for (const s of state.values()) if (s.sessionId === Number(sessionId)) prices[s.symbol] = s.price
  return prices
}

export function getSessionScenarios(sessionId) {
  const out = {}
  for (const s of state.values()) if (s.sessionId === Number(sessionId)) out[s.symbol] = publicScenario(s)
  return out
}

export function getAllScenarios() {
  const out = {}
  for (const s of state.values()) (out[s.sessionId] ||= {})[s.symbol] = publicScenario(s)
  return out
}

function publicScenario(s) {
  return { mode: s.mode, strength: s.strength, volatility: s.volatility, speed: s.speed, price: s.price, appliedAt: s.appliedAt, reset: s.reset }
}

export async function applyScenario(sessionId, symbol, { mode, strength = 1, volatility = 1, speed = 1 }, actorId) {
  const market = getCurrentPrices()
  if (!market[symbol]) return { error: 'Unknown symbol.' }
  if (!SCENARIO_MODES.includes(mode)) return { error: 'Invalid scenario mode.' }
  const existing = state.get(key(sessionId, symbol))
  const s = {
    sessionId: Number(sessionId), symbol, mode,
    strength: clamp(strength, 1, 3), volatility: clamp(volatility, 1, 3), speed: clamp(speed, 1, 10),
    price: existing?.price ?? market[symbol], // continue from where it is, never jump
    reset: null, appliedAt: new Date().toISOString(), appliedById: actorId
  }
  state.set(key(sessionId, symbol), s)
  await save(s)
  return { scenario: publicScenario(s) }
}

export async function startReset(sessionId, symbol, level, actorId) {
  const s = state.get(key(sessionId, symbol))
  if (!s) return { error: 'This symbol has no scenario applied to reset.' }
  if (!RESET_DURATIONS[level]) return { error: 'Invalid reset level.' }
  s.reset = { level, startedAt: new Date().toISOString(), durationMs: RESET_DURATIONS[level], fromPrice: s.price }
  s.appliedById = actorId
  await save(s)
  return { scenario: publicScenario(s) }
}

// Called when a session closes: its scenarios stop existing.
export async function clearSessionScenarios(sessionId) {
  for (const k of [...state.keys()]) if (state.get(k).sessionId === Number(sessionId)) state.delete(k)
  await pool.query('DELETE FROM session_scenarios WHERE session_id = $1', [sessionId]).catch(() => {})
}
