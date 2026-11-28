// history stores one frame per tick, for every symbol, so a symbol
// that only changes every 20-90s (BTC/ETH's real feed) ends up with
// many consecutive frames holding the exact same value. Plotted
// as-is, that reads as "flat line, occasional jump" — technically
// accurate but visually poor. This collapses those runs down to just
// the real transitions, so the chart's own curve smoothing draws a
// natural line BETWEEN real data points instead of a flat-then-jump
// stair-step. Nothing here changes or invents a price — it only
// removes redundant repeats of the same real value.
export function dedupeSeriesForSymbol(history, symbol) {
  const result = []
  let lastValue = null
  history.forEach((point, i) => {
    const value = point[symbol]
    if (value == null) return
    const isLast = i === history.length - 1
    if (value !== lastValue || isLast) {
      result.push(point)
      lastValue = value
    }
  })
  return result
}

// A tight Y-axis domain around the actual visible range, with a
// small padding — recharts' 'auto' often over-pads, which is part of
// why small real moves can look flatter than they are.
export function tightDomain(values, paddingPercent = 0.15) {
  if (!values || values.length === 0) return ['auto', 'auto']
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || max * 0.01 || 1
  const pad = range * paddingPercent
  return [min - pad, max + pad]
}


// ---- Time-based charting (exchange style) ---------------------------------
// Exchanges draw candles per fixed time interval (1m, 5m...), and each candle
// opens exactly where the previous one closed, so the chart reads as one
// continuous path. history frames carry a `ts` (ms) for this. Only real
// recorded prices are used: an interval with no recorded frame is skipped,
// never invented.
export const CANDLE_INTERVALS = [
  { label: '15s', ms: 15000 },
  { label: '30s', ms: 30000 },
  { label: '1m', ms: 60000 },
  { label: '5m', ms: 300000 }
]

export function bucketByTime(history, symbol, intervalMs) {
  const candles = []
  let prevClose = null
  let cur = null
  for (const point of history) {
    const v = point[symbol]
    if (v == null || !point.ts) continue
    const slot = Math.floor(point.ts / intervalMs)
    if (!cur || cur.slot !== slot) {
      if (cur) { candles.push(cur); prevClose = cur.close }
      const open = prevClose != null ? prevClose : v
      cur = { slot, ts: slot * intervalMs, open, high: Math.max(open, v), low: Math.min(open, v), close: v }
    } else {
      cur.high = Math.max(cur.high, v)
      cur.low = Math.min(cur.low, v)
      cur.close = v
    }
  }
  if (cur) candles.push(cur)
  return candles
}

// One value per interval (the last price in it) for the line chart, so the
// line is evenly spaced in time instead of bunching where prices changed.
export function lineByTime(history, symbol, intervalMs) {
  return bucketByTime(history, symbol, intervalMs).map((c) => ({ ts: c.ts, value: c.close }))
}

export function formatClock(ts, intervalMs) {
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (intervalMs < 60000) return `${hh}:${mm}:${String(d.getSeconds()).padStart(2, '0')}`
  return `${hh}:${mm}`
}

// Round, readable price-axis steps (1, 2, 2.5, 5 x 10^n), like exchange axes.
export function niceTicks(min, max, count = 5) {
  const span = max - min || Math.abs(max) * 0.01 || 1
  const raw = span / (count - 1)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || raw
  const start = Math.ceil(min / step) * step
  const ticks = []
  for (let t = start; t <= max + step * 1e-6; t += step) ticks.push(Number(t.toFixed(10)))
  return ticks
}
