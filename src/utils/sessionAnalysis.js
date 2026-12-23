// Stage 61: everything the client's session breakdown shows, worked out from REAL records only
// (the session, its trades, and the transactions tied to it). Pure functions, no React, so each one can be tested.
// Nothing is estimated: a figure that is not in the records is left out rather than guessed.
import { heldProfitState } from './heldProfit.js'

const cents = (n) => Math.round(Number(n || 0) * 100) / 100

// ---- trades ------------------------------------------------------------------------------------------------------
// Orders come as separate "opened" / "closed" events (ids `p<id>-open` / `p<id>-close`). Put each pair back together.
export function pairTrades(orders) {
  const byKey = new Map()
  for (const o of orders || []) {
    const m = /^(.*)-(open|close)$/.exec(String(o.id))
    const key = m ? m[1] : String(o.id)
    const kind = m ? m[2] : (o.type === 'close_position' ? 'close' : 'open')
    const row = byKey.get(key) || { key, symbol: o.symbol, direction: o.direction, margin: o.marginAmount, leverage: o.leverage, openedAt: null, closedAt: null, openPrice: null, closePrice: null, pnl: null }
    if (kind === 'open') { row.openedAt = o.date; row.openPrice = o.price }
    else { row.closedAt = o.date; row.closePrice = o.price; row.pnl = o.pnl != null ? Number(o.pnl) : null }
    byKey.set(key, row)
  }
  return [...byKey.values()].sort((a, b) => new Date(a.openedAt || a.closedAt) - new Date(b.openedAt || b.closedAt))
}

export function analyseTrades(orders) {
  const trades = pairTrades(orders)
  const closed = trades.filter((t) => t.closedAt && t.pnl != null)
  const open = trades.filter((t) => !t.closedAt)
  const wins = closed.filter((t) => t.pnl > 0)
  const losses = closed.filter((t) => t.pnl < 0)
  const holds = closed.filter((t) => t.openedAt).map((t) => new Date(t.closedAt) - new Date(t.openedAt)).filter((ms) => ms >= 0)
  const markets = {}
  for (const t of trades) markets[t.symbol] = (markets[t.symbol] || 0) + 1
  const byPnl = [...closed].sort((a, b) => b.pnl - a.pnl)
  return {
    trades,
    total: trades.length,
    openCount: open.length,
    closedCount: closed.length,
    wins: wins.length,
    losses: losses.length,
    flat: closed.length - wins.length - losses.length,
    winRate: closed.length ? Math.round((wins.length / closed.length) * 100) : null,
    totalPnl: cents(closed.reduce((sum, t) => sum + Math.round(t.pnl * 100), 0) / 100),
    best: byPnl.length ? byPnl[0] : null,
    worst: byPnl.length > 1 || (byPnl.length === 1 && byPnl[0].pnl < 0) ? byPnl[byPnl.length - 1] : null,
    avgHoldMs: holds.length ? Math.round(holds.reduce((a, b) => a + b, 0) / holds.length) : null,
    long: trades.filter((t) => t.direction !== 'short').length,
    short: trades.filter((t) => t.direction === 'short').length,
    markets: Object.entries(markets).map(([symbol, count]) => ({ symbol, count })).sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol)),
    maxLeverage: trades.length ? Math.max(...trades.map((t) => Number(t.leverage) || 0)) : null,
    // for the little bar chart: closed trades in the order they closed
    series: [...closed].sort((a, b) => new Date(a.closedAt) - new Date(b.closedAt)).map((t) => ({ key: t.key, symbol: t.symbol, pnl: t.pnl }))
  }
}

// "2h 15m", "3d 4h", "45m", "under a minute" -> parts, so the caller can translate the units.
export function durationParts(ms) {
  if (ms == null || ms < 0) return null
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return { d: 0, h: 0, m: 0, under: true }
  return { d: Math.floor(mins / 1440), h: Math.floor((mins % 1440) / 60), m: mins % 60, under: false }
}

// ---- where the session stands ---------------------------------------------------------------------------------------
export function certificationOf(session, transactions) {
  const tx = (transactions || []).find((t) => String(t.sessionId) === String(session.id) && t.type === 'session_settlement') || null
  if (!tx) return { tx: null, state: 'none' }
  const reopens = Array.isArray(tx.details?.reopens) ? tx.details.reopens : []
  const state = tx.status === 'approved' ? 'certified' : tx.status === 'rejected' ? 'declined' : 'waiting'
  return { tx, state, reopened: reopens.length > 0 && state === 'waiting', lastReopenAt: reopens.length ? reopens[reopens.length - 1].at : null }
}

// The ONE headline state, in the order a client thinks about it.
//   awaiting_start | running | cancelled | waiting_certification | certified | not_certified | closed
export function sessionStage(session, transactions) {
  if (session.status === 'cancelled') return { key: 'cancelled' }
  if (session.status === 'awaiting_start') return { key: 'awaiting_start' }
  if (session.status === 'active') return { key: 'running' }
  const cert = certificationOf(session, transactions)
  const held = heldProfitState(session, transactions)
  if (cert.state === 'waiting') return { key: 'waiting_certification', cert, held }
  if (cert.state === 'declined') return { key: 'not_certified', cert, held }
  if (cert.state === 'certified') return { key: 'certified', cert, held }
  return { key: 'closed', cert, held }
}

// What the client sees as the "money" side of a finished session.
export function moneyBreakdown(session, transactions) {
  if (session.status !== 'closed') return null
  const committed = cents(session.amount)
  const result = cents(session.rawPnl)
  const paid = cents(session.payout)
  const cert = certificationOf(session, transactions)
  const held = heldProfitState(session, transactions)
  return {
    committed,
    endValue: session.endValue != null ? cents(session.endValue) : null,
    result,
    returnPct: committed > 0 ? Math.round((result / committed) * 10000) / 100 : null,
    paid,
    heldAmount: held ? cents(held.held) : 0,
    cappedByLimit: !!held,
    maxPayout: session.maxPayout != null ? cents(session.maxPayout) : null,
    payoutRule: session.payoutRule || null,
    // what reaches the balance: only an approved settlement counts
    appliedToBalance: cert.state === 'certified' ? cents(cert.tx.amount) : 0,
    cert,
    held
  }
}

// ---- the timeline: one line per thing that actually happened -----------------------------------------------------------
// state: done | current | todo | stopped. `date` is the real record's time, or null when the records do not carry one.
export function sessionTimeline(session, transactions, analysis) {
  const steps = []
  const stage = sessionStage(session, transactions)
  steps.push({ id: 'committed', date: session.committedAt, state: 'done', amount: cents(session.amount) })
  if (session.status === 'cancelled') {
    steps.push({ id: 'cancelled', date: session.closedAt, state: 'stopped' })
    return steps
  }
  if (session.status === 'awaiting_start') {
    steps.push({ id: 'start', date: null, state: 'current' })
    return steps
  }
  steps.push({ id: 'started', date: session.startedAt, state: 'done', leverage: session.leverage, days: session.durationDays })
  if (analysis && analysis.total > 0) steps.push({ id: 'trades', date: analysis.trades[analysis.trades.length - 1].openedAt || null, state: session.status === 'active' ? 'current' : 'done', opened: analysis.total, closed: analysis.closedCount })
  if (session.status === 'active') {
    steps.push({ id: 'running', date: session.expiresAt, state: 'current' })
    return steps
  }
  steps.push({ id: 'ended', date: session.closedAt, state: 'done', reason: session.closedReason || 'manual' })

  const cert = stage.cert
  if (cert && cert.tx) {
    const t = cert.tx
    if (cert.reopened) steps.push({ id: 'reopened', date: cert.lastReopenAt, state: 'done' })
    steps.push({
      id: cert.state === 'certified' ? 'certified' : cert.state === 'declined' ? 'not_certified' : 'certification',
      date: cert.state === 'waiting' ? t.date : (t.reviewedAt || t.date),
      state: cert.state === 'certified' ? 'done' : cert.state === 'declined' ? 'stopped' : 'current',
      amount: cents(t.amount)
    })
  }
  const held = stage.held
  if (held) {
    const fee = held.fee
    if (fee) {
      steps.push({ id: 'fee_set', date: fee.date, state: 'done', amount: cents(fee.amount) })
      const payment = (transactions || []).find((t) => t.type === 'fee_payment' && t.status === 'approved' && Array.isArray(t.feeAllocations) && t.feeAllocations.some((a) => String(a.feeId) === String(fee.id)))
      steps.push({ id: 'fee_paid', date: payment ? (payment.reviewedAt || payment.date) : null, state: fee.feeStatus === 'paid' ? 'done' : 'current' })
    } else {
      steps.push({ id: 'fee_needed', date: null, state: 'current' })
    }
    const release = (transactions || []).find((t) => t.type === 'capped_profit_release' && String(t.sessionId) === String(session.id))
    steps.push({
      id: held.state === 'released' ? 'released' : held.state === 'declined' ? 'release_declined' : 'release',
      date: release && release.status !== 'pending' ? (release.reviewedAt || release.date) : null,
      state: held.state === 'released' ? 'done' : held.state === 'declined' ? 'stopped' : (held.state === 'fee_paid' ? 'current' : 'todo'),
      amount: cents(held.held)
    })
  }
  return steps
}
