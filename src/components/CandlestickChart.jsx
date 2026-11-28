import { useEffect, useRef, useState } from 'react'
import { formatClock, niceTicks } from '../utils/priceCharts.js'

function fmt(n) {
  const digits = n >= 1000 ? 2 : n >= 100 ? 2 : n >= 1 ? 4 : 6
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

// Exchange-style candlestick chart, drawn in SVG (Recharts has no candles).
//  - candles are evenly spaced and each opens at the previous close
//  - green up / red down, 1px crisp wicks, bodies of one consistent width
//  - round price ticks on the right, time ticks along the bottom
//  - a last-price line + tag coloured by direction, like Bybit / Binance
//  - hover or touch shows a crosshair and an O/H/L/C readout
// Candles are only ever real recorded prices; if there are few, the newest sit
// at the right and the left stays empty rather than being filled with made-up data.
export default function CandlestickChart({ candles, height = 320, intervalMs = 15000 }) {
  const wrapRef = useRef(null)
  const [width, setWidth] = useState(640)
  const [hover, setHover] = useState(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return undefined
    const measure = () => setWidth(Math.max(240, el.clientWidth))
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  if (!candles || candles.length === 0) {
    return (
      <div ref={wrapRef}>
        <div className="empty-state"><p>Not enough price history yet — check back in a few seconds.</p></div>
      </div>
    )
  }

  const axisW = width < 420 ? 58 : 68
  const topPad = 30 // room for the O/H/L/C readout
  const botPad = 22 // time axis
  const plotW = Math.max(120, width - axisW)
  const slotW = width < 420 ? 9 : 11
  const capacity = Math.max(10, Math.floor(plotW / slotW))
  const shown = candles.slice(-capacity)
  const bodyW = Math.max(3, Math.round(slotW * 0.68))
  const startX = plotW - shown.length * slotW - 4

  const hi = Math.max(...shown.map((c) => c.high))
  const lo = Math.min(...shown.map((c) => c.low))
  const span = hi - lo || hi * 0.002 || 1
  const pMax = hi + span * 0.1
  const pMin = lo - span * 0.1
  const plotH = height - topPad - botPad
  const y = (p) => topPad + (1 - (p - pMin) / (pMax - pMin)) * plotH
  const crisp = (v) => Math.round(v) + 0.5

  const ticks = niceTicks(pMin, pMax, height < 260 ? 4 : 5)
  const last = shown[shown.length - 1]
  const lastUp = last.close >= last.open
  const tagColor = lastUp ? 'var(--success)' : 'var(--danger)'
  const tagY = y(last.close)

  // time labels: roughly one per 90px, anchored to real candles
  const every = Math.max(1, Math.round(90 / slotW))
  const timeLabels = shown.map((c, i) => ({ c, i })).filter(({ i }) => (shown.length - 1 - i) % every === 0)

  function onMove(e) {
    const rect = wrapRef.current.getBoundingClientRect()
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left
    const i = Math.round((px - startX - slotW / 2) / slotW)
    setHover(i >= 0 && i < shown.length ? i : null)
  }

  const hc = hover != null ? shown[hover] : last
  const hcUp = hc.close >= hc.open
  const chg = hc.open ? ((hc.close - hc.open) / hc.open) * 100 : 0

  return (
    <div ref={wrapRef} style={{ position: 'relative', touchAction: 'pan-y' }} onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={onMove} onTouchMove={onMove} onTouchEnd={() => setHover(null)}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: 'block' }} role="img" aria-label="Candlestick price chart">
        {/* readout */}
        <text x={2} y={14} fontSize={11} style={{ fill: 'var(--text-muted)' }}>
          {formatClock(hc.ts, intervalMs)}
          <tspan dx={8}>O</tspan><tspan style={{ fill: hcUp ? 'var(--success)' : 'var(--danger)' }} dx={3}>{fmt(hc.open)}</tspan>
          <tspan dx={8}>H</tspan><tspan style={{ fill: hcUp ? 'var(--success)' : 'var(--danger)' }} dx={3}>{fmt(hc.high)}</tspan>
          <tspan dx={8}>L</tspan><tspan style={{ fill: hcUp ? 'var(--success)' : 'var(--danger)' }} dx={3}>{fmt(hc.low)}</tspan>
          <tspan dx={8}>C</tspan><tspan style={{ fill: hcUp ? 'var(--success)' : 'var(--danger)' }} dx={3}>{fmt(hc.close)}</tspan>
          <tspan dx={8} style={{ fill: hcUp ? 'var(--success)' : 'var(--danger)' }}>{chg >= 0 ? '+' : ''}{chg.toFixed(2)}%</tspan>
        </text>

        {/* grid */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={plotW} y1={crisp(y(t))} y2={crisp(y(t))} stroke="var(--border)" strokeOpacity={0.55} strokeWidth={1} />
            <text x={plotW + 8} y={y(t) + 4} fontSize={10.5} style={{ fill: 'var(--text-muted)' }}>{fmt(t)}</text>
          </g>
        ))}
        {timeLabels.map(({ c, i }) => {
          const x = startX + i * slotW + slotW / 2
          return (
            <g key={c.ts}>
              <line x1={crisp(x)} x2={crisp(x)} y1={topPad} y2={height - botPad} stroke="var(--border)" strokeOpacity={0.3} strokeWidth={1} />
              <text x={x} y={height - 6} fontSize={10} textAnchor="middle" style={{ fill: 'var(--text-muted)' }}>{formatClock(c.ts, intervalMs)}</text>
            </g>
          )
        })}

        {/* candles */}
        {shown.map((c, i) => {
          const cx = crisp(startX + i * slotW + slotW / 2)
          const up = c.close >= c.open
          const color = up ? 'var(--success)' : 'var(--danger)'
          const top = y(Math.max(c.open, c.close))
          const bot = y(Math.min(c.open, c.close))
          const h = Math.max(1, bot - top)
          return (
            <g key={c.ts}>
              <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth={1} />
              <rect x={Math.round(cx - bodyW / 2)} y={Math.round(top)} width={bodyW} height={Math.max(1, Math.round(h))} fill={color} />
            </g>
          )
        })}

        {/* last price */}
        <line x1={0} x2={plotW} y1={crisp(tagY)} y2={crisp(tagY)} stroke={tagColor} strokeWidth={1} strokeDasharray="3 3" strokeOpacity={0.9} />
        <rect x={plotW + 1} y={tagY - 9} width={axisW - 2} height={18} rx={3} style={{ fill: tagColor }} />
        <text x={plotW + 6} y={tagY + 4} fontSize={10.5} fontWeight={700} style={{ fill: '#fff' }}>{fmt(last.close)}</text>

        {/* crosshair */}
        {hover != null && (
          <g pointerEvents="none">
            <line x1={crisp(startX + hover * slotW + slotW / 2)} x2={crisp(startX + hover * slotW + slotW / 2)} y1={topPad} y2={height - botPad} stroke="var(--text-muted)" strokeDasharray="3 3" strokeWidth={1} />
            <line x1={0} x2={plotW} y1={crisp(y(hc.close))} y2={crisp(y(hc.close))} stroke="var(--text-muted)" strokeDasharray="3 3" strokeWidth={1} strokeOpacity={0.6} />
          </g>
        )}
      </svg>
    </div>
  )
}
