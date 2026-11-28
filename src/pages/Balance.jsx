import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PiggyBank, Lock, Unlock, Receipt, Tag, Clock, Clock3, TrendingUp, TrendingDown, ArrowRight, X as XIcon } from 'lucide-react'
import { PhoneTabs } from '../components/PhoneKit.jsx'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import { useApp, getFeeOwedAmount } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { getTier } from '../config/tiers.js'
import { resolveDisplayCurrency, formatCurrency } from '../config/currencies.js'
import AdminBalanceView from './AdminBalanceView.jsx'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// A short, human "time left" string for a discount's countdown —
// recomputed on every render from the real discountExpiresAt
// timestamp, not a ticking timer, so it's always accurate whenever
// the page is open or revisited.
function formatTimeLeft(iso) {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return null
  const hours = Math.floor(ms / (60 * 60 * 1000))
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000))
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    return `${days}d ${hours % 24}h left`
  }
  return `${hours}h ${minutes}m left`
}

export default function Balance() {
  const { currentUser } = useAuth()
  const { transactions, getBalanceBreakdown, getSessionsForUser, sessionCurrentValue, getOutstandingFees } = useApp()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [ptab, setPtab] = useState('overview') // phone section

  if (currentUser.role === 'admin') {
    return (
      <Layout pageTitle="Admin Balance">
        <AdminBalanceView />
      </Layout>
    )
  }

  const { total: certifiedTotal, totalWithAwaiting: total, awaiting, available, pending, pendingSessionSettlements, pendingCappedProfit, sessionBalance, outstandingFees } = getBalanceBreakdown(currentUser.id)
  const displayCurrency = resolveDisplayCurrency(currentUser, settings.currencyCode)
  const mySessions = getSessionsForUser(currentUser.id)
  const outstandingFeeList = getOutstandingFees(currentUser.id)
  const totalOwed = outstandingFeeList.reduce((sum, fee) => sum + getFeeOwedAmount(fee), 0)

  // A Fee Balance payment already sitting in the approval queue —
  // checked from real pending-transaction data, not local state, so
  // this stays correct even after navigating away and back.
  const hasPendingFeePayment = transactions.some((t) => t.type === 'fee_payment' && t.status === 'pending')

  const { dataReady: _dataReady } = useApp()
  if (!_dataReady) return <Layout pageTitle="Balance"><PageSkeleton /></Layout>

  return (
    <Layout pageTitle="Balance">
      <header className="dz-head">
        <h1 className="dz-title">Balance</h1>
        <div className="dz-muted">Your balance updates automatically as investments close and transactions are processed.</div>
      </header>

      <PhoneTabs label="Balance sections" value={ptab} onChange={setPtab} options={[{ id: 'overview', label: 'Overview' }, { id: 'history', label: 'Investments', count: mySessions.length }]} />
      <div className={'dz-grid pk-sec' + (ptab === 'overview' ? ' on' : '')}>
        <div className="dz-card dz-hero pg-balance">
          <div className="dz-label"><PiggyBank size={13} style={{ marginRight: 6, verticalAlign: -2 }} />Total balance</div>
          <div className="dz-bignum">{formatMoney(total)}</div>
          {displayCurrency.code !== 'USD' && <div className="dz-muted">≈ {formatCurrency(total, displayCurrency.code)}</div>}

          {(() => {
            // Real proportions of the total: free to use, committed to sessions, and
            // session profit awaiting certification (locked until it is certified).
            const base = Math.max(total, 0)
            const committed = Math.min(Math.max(pending, 0), Math.max(certifiedTotal, 0))
            const pctCommitted = base > 0 ? (committed / base) * 100 : 0
            const pctAwaiting = base > 0 ? (Math.min(awaiting, base) / base) * 100 : 0
            const pctFree = Math.max(0, 100 - pctCommitted - pctAwaiting)
            return (
              <>
                <div className="pg-split" role="img" aria-label={`${pctFree.toFixed(0)}% available, ${pctCommitted.toFixed(0)}% in sessions, ${pctAwaiting.toFixed(0)}% awaiting certification`}>
                  <span className="pg-split-free" style={{ width: `${pctFree}%` }} />
                  <span className="pg-split-locked" style={{ width: `${pctCommitted}%` }} />
                  <span className="pg-split-await" style={{ width: `${pctAwaiting}%` }} />
                </div>
                <div className="pg-split-legend">
                  <div><i className="pg-dot free" /><span className="dz-label">Available</span><strong className="mono">{formatMoney(available)}</strong>{displayCurrency.code !== 'USD' && <em>≈ {formatCurrency(available, displayCurrency.code)}</em>}</div>
                  <div><i className="pg-dot locked" /><span className="dz-label"><Lock size={11} style={{ verticalAlign: -1, marginRight: 4 }} />Pending in sessions</span><strong className="mono">{formatMoney(pending)}</strong>{displayCurrency.code !== 'USD' && <em>≈ {formatCurrency(pending, displayCurrency.code)}</em>}</div>
                  {awaiting > 0 && (
                    <div><i className="pg-dot await" /><span className="dz-label"><Lock size={11} style={{ verticalAlign: -1, marginRight: 4 }} />Awaiting certification</span><strong className="mono">{formatMoney(awaiting)}</strong>{displayCurrency.code !== 'USD' && <em>≈ {formatCurrency(awaiting, displayCurrency.code)}</em>}</div>
                  )}
                </div>
              </>
            )
          })()}
          {awaiting > 0 && (
            <p className="dz-muted" style={{ marginTop: 14 }}>
              Awaiting-certification funds are part of your total but are locked. They become available once your account manager certifies them{pendingCappedProfit > 0 ? ' (and any release fee is paid)' : ''}.
            </p>
          )}
          {pending > 0 && (
            <p className="dz-muted" style={{ marginTop: 14 }}>
              Pending balance is committed to active sessions and isn't available to withdraw until those sessions close.
            </p>
          )}
        </div>

        <aside className="dz-side">
          <div className="dz-card">
            <div className="dz-actions">
              <Link to="/transactions?tab=deposit" className="btn-primary dz-btn">Deposit</Link>
              <Link to="/transactions?tab=withdraw" className="dz-btn dz-btn-o">Withdraw</Link>
              <Link to="/sessions" className="dz-btn dz-btn-o">Invest</Link>
            </div>
          </div>
          {sessionBalance !== 0 && (
            <div className="dz-card" style={{ borderColor: 'var(--accent)' }}>
              <div className="dz-label"><Clock size={13} style={{ marginRight: 6, verticalAlign: -2 }} />Session balance (awaiting certification)</div>
              <div className={'dz-num mono ' + (sessionBalance >= 0 ? 'pnl-up' : 'pnl-down')}>
                {sessionBalance >= 0 ? '+' : ''}{formatMoney(sessionBalance)}
              </div>
              {displayCurrency.code !== 'USD' && (
                <div className="dz-muted">{sessionBalance >= 0 ? '≈ +' : '≈ '}{formatCurrency(sessionBalance, displayCurrency.code)}</div>
              )}
            </div>
          )}
          {outstandingFees > 0 && (
            <div className="dz-card" style={{ borderColor: 'var(--danger)' }}>
              <div className="dz-label"><Receipt size={13} style={{ marginRight: 6, verticalAlign: -2 }} />Fee balance</div>
              <div className="dz-num mono pnl-down">-{formatMoney(outstandingFees)}</div>
              {displayCurrency.code !== 'USD' && (
                <div className="dz-muted">≈ -{formatCurrency(outstandingFees, displayCurrency.code)}</div>
              )}
            </div>
          )}
        </aside>
      </div>

      {pendingSessionSettlements !== 0 && (
        <p className={'dz-note pg-info pk-sec' + (ptab === 'overview' ? ' on' : '')}>
          A recent session closed with a result of {pendingSessionSettlements >= 0 ? '+' : ''}{formatMoney(pendingSessionSettlements)}. It's held for your account manager's review before it's added to or deducted from your main balance — this applies to both profit and loss results.
        </p>
      )}

      {pendingCappedProfit > 0 && (
        <p className={'dz-note pg-info pk-sec' + (ptab === 'overview' ? ' on' : '')}>
          A recent session outperformed its tier's payout cap. The extra {formatMoney(pendingCappedProfit)} is held until
          your account manager applies a release fee for it and you pay it in full — check Outstanding Fees below,
          or contact your account manager if you don't see one yet.
        </p>
      )}

      {outstandingFeeList.length > 0 && (
        <div className={'dz-card pk-sec' + (ptab === 'overview' ? ' on' : '')} style={{ marginBottom: 16, borderColor: 'var(--danger)' }}>
          <div className="dz-card-head"><h3>Fee Balance — {formatMoney(outstandingFees)} owed</h3></div>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '0 20px', marginTop: -6, marginBottom: 12 }}>
            Fees are separate from your main balance.
          </p>
          <div style={{ padding: 16 }} className="stagger-in">
            {outstandingFeeList.map((fee) => {
              const owed = getFeeOwedAmount(fee)
              const discounted = owed < fee.amount - (fee.amountPaid || 0)
              const timeLeft = fee.discountExpiresAt ? formatTimeLeft(fee.discountExpiresAt) : null
              return (
                <div key={fee.id} className="entity-card entity-card-accent-loss">
                  <div className="icon-badge"><Receipt size={17} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">{fee.note || 'Fee'}</div>
                    <div className="entity-card-meta"><span>{formatDate(fee.date)}</span></div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="pnl-down" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 15, fontWeight: 600 }}>
                      {discounted && (
                        <span style={{ textDecoration: 'line-through', opacity: 0.5, marginRight: 6, fontWeight: 400 }}>
                          {formatMoney(fee.amount - (fee.amountPaid || 0))}
                        </span>
                      )}
                      -{formatMoney(owed)}
                    </div>
                    {timeLeft && (
                      <div style={{ fontSize: 11, color: 'var(--accent-bright)', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'flex-end', marginTop: 2 }}>
                        <Tag size={11} /> Discount — {timeLeft}
                      </div>
                    )}
                    {fee.amountPaid > 0 && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{formatMoney(fee.amountPaid)} already paid</div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              className="fee-pay-btn"
              type="button"
              onClick={() => navigate(`/transactions?fee=1&amount=${totalOwed.toFixed(2)}`)}
              disabled={hasPendingFeePayment}
            >
              {hasPendingFeePayment ? 'Awaiting approval' : 'Pay this fee'}
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', padding: '0 20px 16px' }}>
            Takes you to the Deposit page to pick how you're sending it — needs admin approval, same as any deposit, before it actually clears anything.
          </p>
        </div>
      )}

      <div className={'dz-card pk-sec' + (ptab === 'history' ? ' on' : '')}>
        <div className="dz-card-head">
          <h3>Investment history</h3>
          <Link to="/sessions">Start an investment <ArrowRight size={12} /></Link>
        </div>
        {mySessions.length === 0 ? (
          <div className="dz-empty">No sessions yet — start one to see it here.</div>
        ) : (
          <div style={{ padding: 16 }}>
            {mySessions.map((s) => {
              const tier = getTier(s.tierId)
              const isAwaiting = s.status === 'awaiting_start'
              const isCancelled = s.status === 'cancelled'
              const liveValue = s.status === 'active' ? sessionCurrentValue(s) : s.endValue
              const livePnl = s.status === 'active' ? liveValue - s.amount : s.rawPnl
              const wasCapped = s.status === 'closed' && s.payout < s.rawPnl
              const settlementTx = s.status === 'closed'
                ? transactions.find((t) => t.sessionId === s.id && t.type === 'session_settlement')
                : null
              const awaitingCertification = settlementTx?.status === 'pending'
              const isProfitLike = !isAwaiting && !isCancelled && (s.status === 'active' ? livePnl >= 0 : s.payout >= 0)
              const accentClass = isAwaiting || isCancelled || awaitingCertification
                ? 'entity-card-accent-pending'
                : isProfitLike ? 'entity-card-accent-profit' : 'entity-card-accent-loss'
              return (
                <div key={s.id} className={'entity-card ' + accentClass}>
                  <div className="icon-badge">
                    {isCancelled ? <XIcon size={17} /> : isAwaiting ? <Clock3 size={17} /> : isProfitLike ? <TrendingUp size={17} /> : <TrendingDown size={17} />}
                  </div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">{tier?.name || s.tierId} · {formatMoney(s.amount)}</div>
                    <div className="entity-card-meta">
                      <span>{isAwaiting || isCancelled ? `Committed ${formatDate(s.committedAt)}` : formatDate(s.startedAt)}</span>
                      <span className={'status-pill status-' + (s.status === 'closed' ? 'approved' : s.status === 'cancelled' ? 'rejected' : 'pending')}>
                        {isAwaiting ? 'awaiting start' : s.status}
                      </span>
                      {!isAwaiting && !isCancelled && <span>{s.leverage}x leverage</span>}
                      {awaitingCertification && <span style={{ color: 'var(--accent-bright)' }}>Awaiting certification</span>}
                      {wasCapped && <span>Tier cap reached — extra {formatMoney(s.excessPending || (s.rawPnl - s.payout))} pending review</span>}
                    </div>
                  </div>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 16, flex: 'none' }} className={isAwaiting || isCancelled ? undefined : (isProfitLike ? 'pnl-up' : 'pnl-down')}>
                    {isCancelled
                      ? <span style={{ color: 'var(--text-muted)', fontFamily: 'inherit', fontSize: 12.5 }}>Released</span>
                      : isAwaiting
                      ? <span style={{ color: 'var(--text-muted)', fontFamily: 'inherit', fontSize: 12.5 }}>{s.durationDays}d pending</span>
                      : s.status === 'active'
                      ? <>{livePnl >= 0 ? '+' : ''}{formatMoney(livePnl)}</>
                      : <>{s.payout >= 0 ? '+' : ''}{formatMoney(s.payout)}</>
                    }
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Layout>
  )
}
