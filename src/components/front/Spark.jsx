import { useId } from 'react'
import { dedupeSeriesForSymbol } from '../../utils/priceCharts.js'

// A small price line drawn from the REAL recent price history of this session. If there is not enough real data yet
// it draws nothing (or a plain dashed baseline) instead of inventing a line.
export function sparkValues(history, symbol) {
  return dedupeSeriesForSymbol(history, symbol).map((p) => p[symbol]).filter((v) => v != null)
}

export default function Spark({ history, symbol, height = 40, width = 120, tone = 'accent', fill = true, className = '' }) {
  const id = useId()
  const values = sparkValues(history, symbol)
  if (values.length < 3) {
    return <svg className={`fx-spark ${className}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1={height / 2} x2={width} y2={height / 2} className="fx-spark-flat" /></svg>
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pad = 3
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - pad - ((v - min) / span) * (height - pad * 2)])
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')
  const up = values[values.length - 1] >= values[0]
  const color = tone === 'direction' ? (up ? 'var(--success)' : 'var(--danger)') : 'var(--accent)'
  return (
    <svg className={`fx-spark ${className}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${symbol} recent price history`}>
      {fill && (
        <>
          <defs>
            <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line}L${width},${height}L0,${height}Z`} fill={`url(#g${id})`} />
        </>
      )}
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
