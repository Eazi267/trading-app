import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowDownToLine, ArrowUpFromLine, ListChecks, TrendingUp, TrendingDown } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useSkeleton } from '../hooks/useSkeleton.js'
import { getTradeStats, getProfitBreakdown, getActiveTradeCount, getClosedPositions, getROI } from '../utils/analytics.js'
import { getTier } from '../config/tiers.js'
import { resolveDisplayCurrency, formatCurrency } from '../config/currencies.js'
import PerformanceHero from '../components/PerformanceHero.jsx'
import PhoneHome from '../components/PhoneHome.jsx'

const money = (n) => Number(n).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const when = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function greeting(tr) {
  const h = new Date().getHours()
  return h < 12 ? tr('Good morning') : h < 18 ? tr('Good afternoon') : tr('Good evening')
}

const TX_LABEL = {
  deposit: 'Deposit', withdrawal: 'Withdrawal', session_settlement: 'Session payout',
  capped_profit_release: 'Profit release', referral_bonus: 'Referral bonus',
  signup_bonus: 'First-deposit bonus', event_bonus: 'Event bonus', reversal: 'Reversal', adjustment: 'Account adjustment', fee: 'Fee'
}
// +1 adds to the balance, -1 takes from it, 0 is balance-neutral (fees).
function txSign(t) {
  if (t.type === 'withdrawal') return -1
  if (t.type === 'fee') return 0
  if (t.type === 'reversal' || t.type === 'adjustment') return t.details?.direction === 'debit' ? -1 : 1
  return 1
}

export default function ClientDashboard() {
  const { t: tr } = useLanguage()
  const loading = useSkeleton(500)
  const { dataReady: _dataReady } = useApp()
  const { prices, orders, transactions, sessions, priceSources, getBalanceBreakdown, getSessionsForUser } = useApp()
  const { currentUser } = useAuth()
  const { settings } = useSettings()
  const [tab, setTab] = useState('tx')

  const { totalWithAwaiting: total, available } = getBalanceBreakdown(currentUser.id)
  const inSessions = Math.max(0, total - available) // committed to sessions + locked awaiting certification
  const displayCurrency = resolveDisplayCurrency(currentUser, settings.currencyCode)
  const mySessions = getSessionsForUser(currentUser.id)
  const activeSessions = mySessions.filter((s) => s.status === 'active')

  const stats = getTradeStats(orders, currentUser.id)
  const profit = getProfitBreakdown(transactions, currentUser.id)
  const activeTrades = getActiveTradeCount(sessions, currentUser.id)
  const recentTrades = getClosedPositions(orders, currentUser.id).slice(0, 6)
  const openPositions = activeSessions.flatMap((s) => s.positions.map((p) => ({ ...p, tierName: getTier(s.tierId)?.name })))
  const recentTx = transactions
    .filter((t) => t.userId === currentUser.id && (t.status === 'approved' || t.status === 'pending'))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6)

  const firstName = (currentUser.name || '').split(' ')[0] || 'there'

  return (
    <div className="dz">
      <header className="dz-head dz-desktop-only">
        <div>
          <div className="dz-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1 className="dz-title">{greeting(tr)}, {firstName}</h1>
        </div>
      </header>

      {!loading && _dataReady && (
        <PhoneHome
          total={total} available={available} inSessions={inSessions} todayProfit={profit.today}
          kycOn={Boolean(settings.kycEnabled || currentUser.kycRequired)}
          needsVerify={Boolean((settings.kycEnabled || currentUser.kycRequired) && (!currentUser.kyc || currentUser.kyc.status === 'rejected'))}
          hasSessions={mySessions.length > 0}
          profit={profit} roi={getROI(transactions, currentUser.id)} stats={stats} activeTrades={activeTrades}
          openPositions={openPositions} recentTrades={recentTrades}
          txRows={recentTx.map((t) => ({ id: t.id, label: tr(TX_LABEL[t.type] || t.type), pending: t.status === 'pending', date: t.date, amount: Number(t.amount), effect: txSign(t) * Number(t.amount), isResult: t.type === 'session_settlement' || t.type === 'capped_profit_release' }))}
        />
      )}

      {mySessions.length === 0 && (
        <div className="dz-card dz-cta dz-desktop-only">
          <div>
            <strong>{tr('Set up your first investment')}</strong>
            <div className="dz-muted">{available > 0 ? tr('Choose a tier and commit part of your balance to start.') : tr('Deposit first, then choose a tier to start investing.')}</div>
          </div>
          <Link to={available > 0 ? '/sessions' : '/transactions'} className="btn-primary dz-btn">{available > 0 ? tr('Choose an investment') : tr('Deposit funds')} <ArrowRight size={14} /></Link>
        </div>
      )}

      {loading || !_dataReady ? (
        <div className="dz-grid">
          <div className="dz-card dz-hero"><div className="skeleton u-h-300" /></div>
          <div className="dz-side"><div className="dz-card"><div className="skeleton" style={{ height: 110 }} /></div><div className="dz-card"><div className="skeleton" style={{ height: 80 }} /></div></div>
        </div>
      ) : (
        <div className="dz-grid fade-in-up dz-desktop-only">
          <div className="dz-main">
            <PerformanceHero
              transactions={transactions} userId={currentUser.id} total={total}
              equivalent={displayCurrency.code !== 'USD' ? `≈ ${formatCurrency(total, displayCurrency.code)}` : undefined}
            />
          </div>

          <aside className="dz-side">
            <div className="dz-card">
              <div className="dz-label">{tr('Available to invest')}</div>
              <div className="dz-num mono">{money(available)}</div>
              <div className="dz-label u-mt-14">{tr('In sessions')}</div>
              <div className="dz-num mono">{money(inSessions)}</div>
            </div>
            <div className="dz-card">
              <div className="dz-actions">
                <Link to="/transactions" className="btn-primary dz-btn"><ArrowDownToLine size={15} /> {tr('Deposit')}</Link>
                <Link to="/transactions" className="dz-btn dz-btn-o"><ArrowUpFromLine size={15} /> {tr('Withdraw')}</Link>
                <Link to="/sessions" className="dz-btn dz-btn-o"><ListChecks size={15} /> {tr('Invest')}</Link>
              </div>
              <div className="dz-muted" style={{ fontSize: 11.5, marginTop: 10 }}>{tr('Deposits and withdrawals are reviewed before they change your balance.')}</div>
            </div>
        <div className="dz-card dz-stats">
          <div><span className="dz-label">{tr('Today’s profit')}</span><strong className={'mono ' + (profit.today > 0 ? 'pnl-up' : profit.today < 0 ? 'pnl-down' : '')}>{profit.today > 0 ? '+' : ''}{money(profit.today)}</strong></div>
          <div><span className="dz-label">{tr('Settled P&L, all time')}</span><strong className={'mono ' + (profit.allTime > 0 ? 'pnl-up' : profit.allTime < 0 ? 'pnl-down' : '')}>{profit.allTime > 0 ? '+' : ''}{money(profit.allTime)}</strong></div>
          <div><span className="dz-label">{tr('Win rate')}</span><strong className="mono">{stats.totalTrades === 0 ? '—' : stats.winRate.toFixed(1) + '%'}</strong><em>{stats.totalTrades === 0 ? 'No closed trades yet' : `${stats.winningTrades}/${stats.totalTrades} trades`}</em></div>
          <div><span className="dz-label">{tr('Active trades')}</span><strong className="mono">{activeTrades}</strong></div>
        </div>
          </aside>
        </div>
      )}

      <div className="dz-row dz-desktop-only">
        <div className="dz-card">
          <div className="dz-card-head"><h3>{tr('Open positions')}</h3><Link to="/sessions">{tr('Manage')} <ArrowRight size={12} /></Link></div>
          {openPositions.length === 0 ? (
            <div className="dz-empty">{tr('No open positions right now.')}</div>
          ) : openPositions.map((p) => {
            const cur = prices[p.symbol]
            const pnl = p.marginAmount * p.leverage * ((cur - p.entryPrice) / p.entryPrice)
            return (
              <div className="dz-line" key={p.id}>
                <div><strong>{p.symbol}</strong> <span className="dz-muted">{p.leverage}x · {p.tierName}</span></div>
                <span className={'mono ' + (pnl >= 0 ? 'pnl-up' : 'pnl-down')}>{pnl >= 0 ? '+' : ''}{money(pnl)}</span>
              </div>
            )
          })}
        </div>

        <div className="dz-card">
          <div className="dz-card-head">
            <div className="dz-tabs">
              <button type="button" className={tab === 'tx' ? 'on' : ''} onClick={() => setTab('tx')}>{tr('Activity')}</button>
              <button type="button" className={tab === 'trades' ? 'on' : ''} onClick={() => setTab('trades')}>{tr('Closed trades')}</button>
            </div>
            <Link to={tab === 'tx' ? '/transaction-history' : '/analytics'}>{tr('All')} <ArrowRight size={12} /></Link>
          </div>
          {tab === 'tx' ? (
            recentTx.length === 0 ? <div className="dz-empty">{tr('No activity yet.')}</div> : recentTx.map((t) => {
              // A session payout can be a loss, so the effect on the balance
              // comes from sign x amount, never from the type alone.
              const effect = txSign(t) * Number(t.amount)
              const isResult = t.type === 'session_settlement' || t.type === 'capped_profit_release'
              return (
                <div className="dz-line" key={t.id}>
                  <div><strong>{tr(TX_LABEL[t.type] || t.type)}</strong>{t.status === 'pending' && <span className="dz-chip" style={{ marginLeft: 8 }}>{tr('Pending')}</span>}<div className="dz-muted">{when(t.date)}</div></div>
                  <span className={'mono ' + (isResult ? (effect >= 0 ? 'pnl-up' : 'pnl-down') : '')}>{effect > 0 ? '+' : effect < 0 ? '−' : ''}{money(Math.abs(effect || t.amount))}</span>
                </div>
              )
            })
          ) : (
            recentTrades.length === 0 ? <div className="dz-empty">{tr('No closed trades yet — they’ll show up here once a position closes.')}</div> : recentTrades.map((t) => (
              <div className="dz-line" key={t.id}>
                <div className="dz-trade">{t.pnl >= 0 ? <TrendingUp size={15} className="pnl-up" /> : <TrendingDown size={15} className="pnl-down" />}<div><strong>{t.symbol}</strong><div className="dz-muted">{money(t.marginAmount)} · {t.leverage}x · {when(t.date)}</div></div></div>
                <span className={'mono ' + (t.pnl >= 0 ? 'pnl-up' : 'pnl-down')}>{t.pnl >= 0 ? '+' : ''}{money(t.pnl)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="dz-ticks dz-desktop-only">
        {Object.entries(prices).map(([symbol, price]) => {
          const src = priceSources?.[symbol]
          return (
            <Link to="/markets" className="dz-tick" key={symbol}>
              <span className="dz-label">{symbol} <i className={'dz-src ' + (src || 'simulated')}>· {src === 'live' ? tr('Live') : src === 'delayed' ? tr('Delayed') : tr('Simulated')}</i></span>
              <strong className="mono">{price.toFixed(price > 100 ? 2 : 4)}</strong>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
