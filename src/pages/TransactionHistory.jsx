import { useLanguage } from '../context/LanguageContext.jsx'
import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import TransactionDetailModal from '../components/TransactionDetailModal.jsx'
import { ArrowDownToLine, ArrowUpFromLine, TrendingUp, Receipt, Gift, Percent, RotateCcw, Wrench } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getFullTransactionHistory } from '../utils/analytics.js'
import SupportTag from '../components/SupportTag.jsx'
import { statusLabel, statusTone, coinLine, dayLabel, lifecycleLine } from '../utils/txView.js'
import { TxLine } from '../components/TxProgress.jsx'
import { METHOD_LABELS } from '../config/paymentMethods.js'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatType(type) {
  if (type === 'signup_bonus') return 'First-deposit bonus'
  if (type === 'adjustment') return 'Account adjustment'
  return type
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function TypeIcon({ type }) {
  if (type === 'deposit') return <ArrowDownToLine size={17} />
  if (type === 'withdrawal') return <ArrowUpFromLine size={17} />
  if (type === 'session_settlement' || type === 'capped_profit_release') return <TrendingUp size={17} />
  if (type === 'fee' || type === 'fee_payment') return <Receipt size={17} />
  if (type === 'fee_discount') return <Percent size={17} />
  if (type === 'reversal') return <RotateCcw size={17} />
  if (type === 'adjustment') return <Wrench size={17} />
  if (type === 'referral_bonus' || type === 'signup_bonus' || type === 'event_bonus') return <Gift size={17} />
  return <Receipt size={17} />
}

const FILTERS = [
  { id: 'all', label: 'All', types: null },
  { id: 'deposits', label: 'Deposits', types: ['deposit'] },
  { id: 'withdrawals', label: 'Withdrawals', types: ['withdrawal'] },
  { id: 'results', label: 'Session results', types: ['session_settlement', 'capped_profit_release'] },
  { id: 'fees', label: 'Fees', types: ['fee', 'fee_payment', 'fee_discount'] },
  { id: 'other', label: 'Bonuses & other', types: ['referral_bonus', 'signup_bonus', 'event_bonus', 'reversal', 'adjustment'] }
]

export default function TransactionHistory() {
  const { t: tr } = useLanguage()
  const { transactions } = useApp()
  const { currentUser } = useAuth()
  const fullHistory = getFullTransactionHistory(transactions, currentUser.id)
  const [viewingTx, setViewingTx] = useState(null)
  const [params, setParams] = useSearchParams()
  const txParam = params.get('tx')
  const deepTx = txParam ? transactions.find((t) => String(t.id) === txParam) : null
  const [filter, setFilter] = useState('all')

  const active = FILTERS.find((f) => f.id === filter)
  const shown = active.types ? fullHistory.filter((t) => active.types.includes(t.type)) : fullHistory

  // Totals use approved records only, so they match what actually hit the balance.
  const approved = fullHistory.filter((t) => t.status === 'approved')
  const sum = (types) => approved.filter((t) => types.includes(t.type)).reduce((n, t) => n + Number(t.amount), 0)
  const deposited = sum(['deposit'])
  const withdrawn = sum(['withdrawal'])
  const results = sum(['session_settlement', 'capped_profit_release'])

  const { dataReady: _dataReady } = useApp()
  if (!_dataReady) return <Layout pageTitle={tr('Transaction History')}><PageSkeleton /></Layout>

  return (
    <Layout pageTitle={tr('Transaction History')}>
      <header className="dz-head">
        <h1 className="dz-title">{tr('Transaction History')}</h1>
        <div className="dz-muted u-maxw-720">
          Every deposit, withdrawal, fee, fee payment, session settlement, and pending-profit review on your account.
        </div>
      </header>

      <div className="dz-card dz-stats pg-hist-stats">
        <div><span className="dz-label">{tr('Total deposited')}</span><strong className="mono">{formatMoney(deposited)}</strong></div>
        <div><span className="dz-label">{tr('Total withdrawn')}</span><strong className="mono">{formatMoney(withdrawn)}</strong></div>
        <div><span className="dz-label">{tr('Session results')}</span><strong className={'mono ' + (results > 0 ? 'pnl-up' : results < 0 ? 'pnl-down' : '')}>{results > 0 ? '+' : ''}{formatMoney(results)}</strong></div>
        <div className="dz-muted pg-hist-note">{tr('Approved records only.')}</div>
      </div>

      <div className="pg-filters" role="tablist" aria-label={tr('Filter transactions')}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>

      <div className="dz-card">
        {fullHistory.length === 0 ? (
          <div className="dz-empty">{tr('Nothing yet — deposits, withdrawals, and session results will show up here.')}</div>
        ) : shown.length === 0 ? (
          <div className="dz-empty">No {active.label.toLowerCase()} to show.</div>
        ) : (
          <div>
            {shown.map((t, idx) => {
              const day = dayLabel(t.date)
              const newDay = idx === 0 || day !== dayLabel(shown[idx - 1].date)
              const coin = coinLine(t, METHOD_LABELS)
              const isCredit = t.type === 'deposit' || t.type === 'session_settlement' || t.type === 'capped_profit_release' || t.type === 'referral_bonus' || t.type === 'signup_bonus' || t.type === 'event_bonus' || ((t.type === 'reversal' || t.type === 'adjustment') && t.details?.direction !== 'debit')
              const isFeePayment = t.type === 'fee_payment'
              const isWaivedFee = t.type === 'fee' && t.feeStatus === 'waived' // Stage 42: cancelled by support, nothing owed
              const signedAmount = isCredit ? t.amount : -t.amount
              const accentClass = t.status !== 'approved'
                ? 'entity-card-accent-pending'
                : isFeePayment || isWaivedFee ? '' : (signedAmount >= 0 ? 'entity-card-accent-profit' : 'entity-card-accent-loss')
              return (
                <Fragment key={t.id}>
                {newDay && <div className="bb-day">{day}</div>}
                <div className={'entity-card ' + accentClass + ' u-cur-pointer' + (t.status === 'pending' && lifecycleLine(t) ? ' has-lc' : '')} onClick={() => setViewingTx(t)}>
                  <div className="icon-badge"><TypeIcon type={t.type} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">
                      {formatType(t.type)}
                      {t.type === 'fee' && (
                        <span style={{ fontSize: 11, marginLeft: 6, color: t.feeStatus === 'paid' || t.feeStatus === 'waived' ? 'var(--success)' : 'var(--danger)' }}>
                          ({t.feeStatus === 'paid' ? 'paid' : t.feeStatus === 'waived' ? 'waived' : 'outstanding'})
                        </span>
                      )}
                    </div>
                    <div className="entity-card-meta">
                      <span>{formatDate(t.date)}</span>
                      {coin && <span className="bb-coin">{coin}</span>}
                      {t.recordedBySupport && <SupportTag by={t.recordedByAdminName} />}
                      <span>Balance after: {formatMoney(t.runningBalance)}</span>
                      {isFeePayment && t.spilloverAmount > 0 && (
                        <span>{formatMoney(t.amount - t.spilloverAmount)} to Fee Balance, {formatMoney(t.spilloverAmount)} spilled to your balance</span>
                      )}
                      {isFeePayment && t.spilloverAmount === 0 && <span>{tr('Applied to Fee Balance')}</span>}
                      {t.note === tr('Excess from fee payment') && <span>{tr('Excess from fee payment')}</span>}
                    </div>
                  </div>
                  {t.status === 'pending' && <TxLine t={t} tr={tr} className="lc-full" />}
                  <div className="u-xuh9xj3">
                    <div
                      className={`mono-inline ${t.status === 'approved' && !isFeePayment && !isWaivedFee ? (signedAmount >= 0 ? 'pnl-up' : 'pnl-down') : ''}`}
                      style={isWaivedFee ? { fontSize: 16, color: 'var(--text-muted)', textDecoration: 'line-through' } : { fontSize: 16 }}
                    >
                      {isFeePayment || isWaivedFee ? formatMoney(t.amount) : t.status === 'approved' ? (signedAmount >= 0 ? '+' : '') + formatMoney(signedAmount) : formatMoney(t.amount)}
                    </div>
                    <span className={'status-pill bb-status bb-' + statusTone(t) + ' status-' + t.status}><i aria-hidden="true" />{statusLabel(t)}</span>
                  </div>
                </div>
                </Fragment>
              )
            })}
          </div>
        )}
      </div>
      <TransactionDetailModal transaction={viewingTx || deepTx} isAdmin={false} onClose={() => { setViewingTx(null); if (txParam) setParams({}, { replace: true }) }} />
    </Layout>
  )
}
