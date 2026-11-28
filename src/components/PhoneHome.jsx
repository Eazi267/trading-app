import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpFromLine, ListChecks, ShieldCheck, Gift, History, ChevronRight, Eye, EyeOff, TrendingUp, TrendingDown, Activity } from 'lucide-react'
import { useState } from 'react'
import { useApp, REAL_SYMBOLS } from '../context/AppContext.jsx'
import { dedupeSeriesForSymbol } from '../utils/priceCharts.js'
import { Segmented, SwipeCards } from './PhoneKit.jsx'

const money = (n) => Number(n).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const SRC = { live: 'Live', delayed: 'Delayed', simulated: 'Simulated' }

// Phone-only home (Bybit style). Hidden on wide screens by CSS (.ph-home).
// Shows: balance + Deposit, round quick actions, one notice card, market rows.
// Every number comes from the same data as the desktop dashboard.
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`
const tone = (n) => (n > 0 ? 'pnl-up' : n < 0 ? 'pnl-down' : '')
const when = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function PhoneHome({ total, available, inSessions, todayProfit, needsVerify, kycOn, hasSessions, profit, roi, stats, activeTrades, openPositions = [], txRows = [], recentTrades = [] }) {
  const { prices, history, priceSources } = useApp()
  const [tab, setTab] = useState('markets')
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem('pulse_hide_balance') === '1' } catch { return false }
  })
  function toggleHidden() {
    const next = !hidden
    setHidden(next)
    try { localStorage.setItem('pulse_hide_balance', next ? '1' : '0') } catch { /* private mode */ }
  }
  const show = (n) => (hidden ? '••••••' : money(n))

  const rows = Object.keys(prices).map((sym) => {
    const first = dedupeSeriesForSymbol(history, sym)[0]?.[sym]
    const src = priceSources?.[sym] || (REAL_SYMBOLS.includes(sym) ? 'live' : 'simulated')
    return { sym, price: prices[sym], src, change: first ? Math.round(((prices[sym] - first) / first) * 10000) / 100 : 0 }
  })

  const actions = [
    { to: '/transactions?tab=deposit', icon: ArrowDownToLine, label: 'Deposit' },
    { to: '/transactions?tab=withdraw', icon: ArrowUpFromLine, label: 'Withdraw' },
    { to: '/sessions', icon: ListChecks, label: 'Invest' },
    { to: '/referral', icon: Gift, label: 'Refer' },
    kycOn ? { to: '/kyc', icon: ShieldCheck, label: 'Verify' } : { to: '/transaction-history', icon: History, label: 'History' }
  ]

  // One notice at a time, most useful first.
  const notice = needsVerify
    ? { icon: ShieldCheck, to: '/kyc', title: 'Verify your identity', text: 'Finish verification to unlock withdrawals.' }
    : !hasSessions
      ? { icon: ListChecks, to: available > 0 ? '/sessions' : '/transactions?tab=deposit', title: 'Start your first investment', text: available > 0 ? 'Choose a tier and commit part of your balance.' : 'Deposit first, then choose a tier.' }
      : { icon: Gift, to: '/referral', title: 'Invite friends', text: 'Share your referral link and earn a bonus.' }

  return (
    <div className="ph-home">
      <section className="ph-bal">
        <div className="ph-bal-top">
          <span>Total balance</span>
          <button type="button" className="ph-eye" onClick={toggleHidden} aria-label={hidden ? 'Show balance' : 'Hide balance'}>
            {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <div className="ph-bal-num mono">{show(total)}</div>
        <div className="ph-bal-sub">
          Today <b className={todayProfit > 0 ? 'pnl-up' : todayProfit < 0 ? 'pnl-down' : ''}>{hidden ? '••••' : `${todayProfit > 0 ? '+' : ''}${money(todayProfit)}`}</b>
        </div>
        <div className="ph-bal-split">
          <div><span>Available</span><b className="mono">{show(available)}</b></div>
          <div><span>In sessions</span><b className="mono">{show(inSessions)}</b></div>
        </div>
        <Link to="/transactions?tab=deposit" className="ph-deposit"><ArrowDownToLine size={16} /> Deposit</Link>
      </section>

      <nav className="ph-actions" aria-label="Quick actions">
        {actions.map((a) => {
          const Icon = a.icon
          return (
            <Link key={a.label} to={a.to} className="ph-act">
              <span className="ph-act-ico"><Icon size={20} /></span>
              <span>{a.label}</span>
            </Link>
          )
        })}
      </nav>

      <SwipeCards label="Highlights">
        <Link to={notice.to} className="ph-card ph-card-notice">
          <span className="ph-card-ico"><notice.icon size={20} /></span>
          <strong>{notice.title}</strong>
          <small>{notice.text}</small>
          <span className="ph-card-go">Open <ChevronRight size={14} /></span>
        </Link>
        <Link to="/analytics" className="ph-card">
          <span className="ph-card-k">Total profit, all time</span>
          <b className={'ph-card-big mono ' + tone(profit?.allTime || 0)}>{hidden ? '••••••' : signed(profit?.allTime || 0)}</b>
          <small>ROI on deposits <b className={tone(roi || 0)}>{(roi || 0) >= 0 ? '+' : ''}{(roi || 0).toFixed(1)}%</b></small>
          <span className="ph-card-go">Performance <ChevronRight size={14} /></span>
        </Link>
        <Link to="/sessions" className="ph-card">
          <span className="ph-card-k">Active trades</span>
          <b className="ph-card-big mono">{activeTrades || 0}</b>
          <small>{hidden ? '••••' : money(inSessions)} committed to sessions</small>
          <span className="ph-card-go">Invest <ChevronRight size={14} /></span>
        </Link>
        <Link to="/analytics" className="ph-card">
          <span className="ph-card-k">Win rate</span>
          <b className="ph-card-big mono">{stats && stats.totalTrades > 0 ? stats.winRate.toFixed(0) + '%' : '—'}</b>
          <small>{stats && stats.totalTrades > 0 ? `${stats.winningTrades} of ${stats.totalTrades} closed trades won` : 'No closed trades yet'}</small>
          <span className="ph-card-go">Details <ChevronRight size={14} /></span>
        </Link>
      </SwipeCards>

      <section className="ph-sec">
        <Segmented label="Home sections" value={tab} onChange={setTab} options={[
          { id: 'markets', label: 'Markets' },
          { id: 'positions', label: 'Positions', count: openPositions.length },
          { id: 'activity', label: 'Activity' },
          { id: 'trades', label: 'Trades' }
        ]} />

        {tab === 'markets' && (
          <div className="ph-list">
            {rows.map((r) => (
              <Link to="/markets" key={r.sym} className="ph-mrow">
                <span className="ph-coin">{r.sym.replace(/[^A-Za-z]/g, '').slice(0, 1)}</span>
                <span className="ph-mname"><strong>{r.sym}</strong><small>{SRC[r.src] || 'Simulated'}</small></span>
                <span className="ph-mprice mono">{r.price.toFixed(r.price > 100 ? 2 : 4)}</span>
                <span className={'ph-pill ' + (r.change > 0 ? 'up' : r.change < 0 ? 'down' : 'flat')}>{r.change > 0 ? '+' : ''}{r.change.toFixed(2)}%</span>
              </Link>
            ))}
            <Link to="/markets" className="ph-more">See all markets <ChevronRight size={14} /></Link>
          </div>
        )}

        {tab === 'positions' && (
          <div className="ph-list">
            {openPositions.length === 0 ? <p className="ph-empty">No open positions right now.</p> : openPositions.map((p) => {
              const cur = prices[p.symbol]
              const pnl = p.marginAmount * p.leverage * ((cur - p.entryPrice) / p.entryPrice)
              return (
                <Link to="/sessions" key={p.id} className="ph-line">
                  <span className="ph-line-ico"><Activity size={16} /></span>
                  <span className="ph-line-main"><strong>{p.symbol}</strong><small>{p.leverage}x · {p.tierName}</small></span>
                  <span className={'mono ph-line-val ' + tone(pnl)}>{hidden ? '••••' : signed(pnl)}</span>
                </Link>
              )
            })}
            <Link to="/sessions" className="ph-more">Manage investments <ChevronRight size={14} /></Link>
          </div>
        )}

        {tab === 'activity' && (
          <div className="ph-list">
            {txRows.length === 0 ? <p className="ph-empty">No activity yet.</p> : txRows.map((t) => (
              <Link to="/transaction-history" key={t.id} className="ph-line">
                <span className="ph-line-ico">{t.effect < 0 ? <ArrowUpFromLine size={16} /> : <ArrowDownToLine size={16} />}</span>
                <span className="ph-line-main"><strong>{t.label}{t.pending && <em className="ph-tag">Pending</em>}</strong><small>{when(t.date)}</small></span>
                <span className={'mono ph-line-val ' + (t.isResult ? tone(t.effect) : '')}>{hidden ? '••••' : signed(t.effect || t.amount)}</span>
              </Link>
            ))}
            <Link to="/transaction-history" className="ph-more">All history <ChevronRight size={14} /></Link>
          </div>
        )}

        {tab === 'trades' && (
          <div className="ph-list">
            {recentTrades.length === 0 ? <p className="ph-empty">No closed trades yet. They show up here once a position closes.</p> : recentTrades.map((t) => (
              <Link to="/analytics" key={t.id} className="ph-line">
                <span className="ph-line-ico">{t.pnl >= 0 ? <TrendingUp size={16} className="pnl-up" /> : <TrendingDown size={16} className="pnl-down" />}</span>
                <span className="ph-line-main"><strong>{t.symbol}</strong><small>{money(t.marginAmount)} · {t.leverage}x · {when(t.date)}</small></span>
                <span className={'mono ph-line-val ' + tone(t.pnl)}>{hidden ? '••••' : signed(t.pnl)}</span>
              </Link>
            ))}
            <Link to="/analytics" className="ph-more">Full performance <ChevronRight size={14} /></Link>
          </div>
        )}
      </section>
    </div>
  )
}
