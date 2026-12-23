import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PiggyBank, Lock, Receipt, Tag, Clock, Clock3, TrendingUp, TrendingDown, ArrowRight, ChevronRight, X as XIcon } from 'lucide-react'
import FeeBalanceSheet from '../components/FeeBalanceSheet.jsx'
import { PhoneTabs } from '../components/PhoneKit.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import { BonusLockStatus } from '../components/BonusOffers.jsx'
import { useApp, getFeeOwedAmount } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { getTier } from '../config/tiers.js'
import { resolveDisplayCurrency, formatCurrency } from '../config/currencies.js'
import AdminBalanceView from './admin/money/AdminBalanceView.jsx'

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
  const { t: tr } = useLanguage()
  const { currentUser } = useAuth()
  const { transactions, getBalanceBreakdown, getSessionsForUser, sessionCurrentValue, getOutstandingFees, bonusLocks } = useApp()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [ptab, setPtab] = useState('overview') // phone section
  // Stage 59: tapping the Fee balance card opens a sheet with what is owed and a Pay button (/balance?fees=1 opens it straight away)
  const [feeOpen, setFeeOpen] = useState(() => new URLSearchParams(window.location.search).get('fees') === '1')

  if (currentUser.role === 'admin') {
    return (
      <Layout pageTitle="Admin Balance">
        <AdminBalanceView />
      </Layout>
    )
  }

  const { total: certifiedTotal, totalWithAwaiting: total, awaiting, available, pending, pendingSessionSettlements, pendingCappedProfit, sessionBalance, outstandingFees, lockedBonus, withdrawable } = getBalanceBreakdown(currentUser.id)
  const displayCurrency = resolveDisplayCurrency(currentUser, settings.currencyCode)
  const mySessions = getSessionsForUser(currentUser.id)
  const outstandingFeeList = getOutstandingFees(currentUser.id)
  const totalOwed = outstandingFeeList.reduce((sum, fee) => sum + getFeeOwedAmount(fee), 0)

  // A Fee Balance payment already sitting in the approval queue —
  // checked from real pending-transaction data, not local state, so
  // this stays correct even after navigating away and back.
  const pendingFeePayment = transactions.find((t) => t.type === 'fee_payment' && t.status === 'pending' && t.userId === currentUser.id)
  const hasPendingFeePayment = !!pendingFeePayment

  const { dataReady: _dataReady } = useApp()
  if (!_dataReady) return <Layout pageTitle="Balance"><PageSkeleton /></Layout>

  return (
    <Layout pageTitle="Balance">
      <header className="dz-head">
        <h1 className="dz-title">{tr('Balance')}</h1>
        <div className="dz-muted">{tr('Your balance updates automatically as investments close and transactions are processed.')}</div>
      </header>

      <PhoneTabs label="Balance sections" value={ptab} onChange={setPtab} options={[{ id: 'overview', label: tr('Overview') }, { id: 'history', label: tr('Investments'), count: mySessions.length }]} />
      <div className={'dz-grid pk-sec' + (ptab === 'overview' ? ' on' : '')}>
        <div className="dz-card dz-hero pg-balance">
          <div className="dz-label"><PiggyBank size={13} style={{ marginRight: 6, verticalAlign: -2 }} />{tr('Total balance')}</div>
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
                  <div><i className="pg-dot free" /><span className="dz-label">{tr('Available')}</span><strong className="mono">{formatMoney(available)}</strong>{displayCurrency.code !== 'USD' && <em>≈ {formatCurrency(available, displayCurrency.code)}</em>}</div>
                  <div><i className="pg-dot locked" /><span className="dz-label"><Lock size={11} style={{ verticalAlign: -1, marginRight: 4 }} />{tr('Pending in sessions')}</span><strong className="mono">{formatMoney(pending)}</strong>{displayCurrency.code !== 'USD' && <em>≈ {formatCurrency(pending, displayCurrency.code)}</em>}</div>
                  {awaiting > 0 && (
                    <div><i className="pg-dot await" /><span className="dz-label"><Lock size={11} style={{ verticalAlign: -1, marginRight: 4 }} />{tr('Awaiting certification')}</span><strong className="mono">{formatMoney(awaiting)}</strong>{displayCurrency.code !== 'USD' && <em>≈ {formatCurrency(awaiting, displayCurrency.code)}</em>}</div>
                  )}
                </div>
                {lockedBonus > 0 && (
                  <div className="bo-box u-mt-14">
                    <div className="bo-head"><Lock size={14} /> {tr('Locked bonus')}</div>
                    <div className="bo-sub">
                      <span>{tr('Withdrawable now')} <b className="mono">{formatMoney(withdrawable)}</b></span>
                      <span>{tr('Locked bonus')} <b className="mono">{formatMoney(lockedBonus)}</b></span>
                    </div>
                    <p className="bo-note">{tr('You can trade with your bonus. It can be withdrawn once its lock ends.')}</p>
                    {bonusLocks.items.filter((i) => i.locked).map((i) => (
                      <div key={i.transactionId} className="bo-lockrow">
                        <strong className="mono">{formatMoney(i.amount)}</strong>
                        <span>{i.type === 'event_bonus' ? tr('Event bonus') : tr('First-deposit bonus')}</span>
                        <BonusLockStatus item={i} />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )
          })()}
          {awaiting > 0 && (
            <p className="dz-muted u-mt-14">
              Awaiting-certification funds are part of your total but are locked. They become available once your account manager certifies them{pendingCappedProfit > 0 ? ' (and any release fee is paid)' : ''}.
            </p>
          )}
          {pending > 0 && (
            <p className="dz-muted u-mt-14">
              Pending balance is committed to active sessions and isn't available to withdraw until those sessions close.
            </p>
          )}
        </div>

        <aside className="dz-side">
          <div className="dz-card">
            <div className="dz-actions">
              <Link to="/transactions?tab=deposit" className="btn-primary dz-btn">{tr('Deposit')}</Link>
              <Link to="/transactions?tab=withdraw" className="dz-btn dz-btn-o">{tr('Withdraw')}</Link>
              <Link to="/sessions" className="dz-btn dz-btn-o">{tr('Invest')}</Link>
            </div>
          </div>
          {sessionBalance !== 0 && (
            <div className="dz-card u-border-color-accent">
              <div className="dz-label"><Clock size={13} style={{ marginRight: 6, verticalAlign: -2 }} />{tr('Session balance (awaiting certification)')}</div>
              <div className={'dz-num mono ' + (sessionBalance >= 0 ? 'pnl-up' : 'pnl-down')}>
                {sessionBalance >= 0 ? '+' : ''}{formatMoney(sessionBalance)}
              </div>
              {displayCurrency.code !== 'USD' && (
                <div className="dz-muted">{sessionBalance >= 0 ? '≈ +' : '≈ '}{formatCurrency(sessionBalance, displayCurrency.code)}</div>
              )}
            </div>
          )}
          {outstandingFees > 0 && (
            <button type="button" className="dz-card fee-card-btn u-border-color-danger" onClick={() => setFeeOpen(true)} aria-haspopup="dialog" data-testid="fee-card">
              <div className="dz-label"><Receipt size={13} style={{ marginRight: 6, verticalAlign: -2 }} />{tr('Fee balance')}</div>
              <div className="dz-num mono pnl-down">-{formatMoney(outstandingFees)}</div>
              {displayCurrency.code !== 'USD' && (
                <div className="dz-muted">≈ -{formatCurrency(outstandingFees, displayCurrency.code)}</div>
              )}
              <span className="fee-card-cue">{hasPendingFeePayment ? (pendingFeePayment?.clientConfirmed ? tr('Awaiting approval') : tr('Send it and add proof')) : tr('See what you owe and pay it')} <ChevronRight size={14} /></span>
            </button>
          )}
        </aside>
      </div>

      <FeeBalanceSheet
        open={feeOpen && outstandingFeeList.length > 0}
        onClose={() => setFeeOpen(false)}
        fees={outstandingFeeList}
        totalOwed={totalOwed}
        hasPendingPayment={hasPendingFeePayment}
        pendingPayment={pendingFeePayment}
        timeLeftOf={formatTimeLeft}
        onContinue={() => { setFeeOpen(false); navigate('/transactions?fee=1') }}
      />

      {pendingSessionSettlements !== 0 && (
        <p className={'dz-note pg-info pk-sec' + (ptab === 'overview' ? ' on' : '')}>
          A recent session closed with a result of {pendingSessionSettlements >= 0 ? '+' : ''}{formatMoney(pendingSessionSettlements)}. It's held for your account manager's review before it's added to or deducted from your main balance — this applies to both profit and loss results.
        </p>
      )}

      {pendingCappedProfit > 0 && (
        <p className={'dz-note pg-info pk-sec' + (ptab === 'overview' ? ' on' : '')}>
          A recent session earned more than its payout limit. The extra {formatMoney(pendingCappedProfit)} is held until
          your account manager applies a release fee for it and you pay it in full — check Outstanding Fees below,
          or contact your account manager if you don't see one yet.
        </p>
      )}

      {outstandingFeeList.length > 0 && (
        <div className={'dz-card pk-sec' + (ptab === 'overview' ? ' on' : '') + ' u-mb-16_border-color-danger'}>
          <div className="dz-card-head"><h3>Fee Balance — {formatMoney(outstandingFees)} owed</h3></div>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '0 20px', marginTop: -6, marginBottom: 12 }}>
            Fees are separate from your main balance.
          </p>
          <div className="stagger-in u-p-16">
            {outstandingFeeList.map((fee) => {
              const owed = getFeeOwedAmount(fee)
              const discounted = owed < fee.amount - (fee.amountPaid || 0)
              const timeLeft = fee.discountExpiresAt ? formatTimeLeft(fee.discountExpiresAt) : null
              return (
                <div key={fee.id} className="entity-card entity-card-accent-loss">
                  <div className="icon-badge"><Receipt size={17} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">{fee.note || tr('Fee')}</div>
                    <div className="entity-card-meta"><span>{formatDate(fee.date)}</span></div>
                  </div>
                  <div className="u-ta-right">
                    <div className="pnl-down mono-inline u-fs-15_fw-600">
                      {discounted && (
                        <span className="u-x1hnikr">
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
                      <div className="u-fs-11_c-text-muted_mt-2">{formatMoney(fee.amountPaid)} already paid</div>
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
              onClick={() => setFeeOpen(true)}
              disabled={hasPendingFeePayment && !!pendingFeePayment?.clientConfirmed}
            >
              {hasPendingFeePayment ? (pendingFeePayment?.clientConfirmed ? tr('Awaiting approval') : tr('Send it and add proof')) : tr('Pay this fee')}
            </button>
          </div>
          <p className="u-fs-12_c-text-muted_p-0-20-16">
            {tr('Next you will see where to send it and add your proof. It needs admin approval, like any deposit, before it clears anything.')}
          </p>
        </div>
      )}

      <div className={'dz-card pk-sec' + (ptab === 'history' ? ' on' : '')}>
        <div className="dz-card-head">
          <h3>{tr('Investment history')}</h3>
          <Link to="/sessions">{tr('Start an investment')} <ArrowRight size={12} /></Link>
        </div>
        {mySessions.length === 0 ? (
          <div className="dz-empty">{tr('No sessions yet — start one to see it here.')}</div>
        ) : (
          <div className="u-p-16">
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
                      {awaitingCertification && <span className="u-c-accent-bright">{tr('Awaiting certification')}</span>}
                      {wasCapped && <span>Payout limit reached — extra {formatMoney(s.excessPending || (s.rawPnl - s.payout))} pending review</span>}
                    </div>
                  </div>
                  <div className={`mono-inline ${(isAwaiting || isCancelled ? undefined : (isProfitLike ? 'pnl-up' : 'pnl-down')) ?? ''} u-fs-16_flex-none`}>
                    {isCancelled
                      ? <span className="u-c-text-muted_ff-inherit_fs-12_5">{tr('Released')}</span>
                      : isAwaiting
                      ? <span className="u-c-text-muted_ff-inherit_fs-12_5">{s.durationDays}d pending</span>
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
