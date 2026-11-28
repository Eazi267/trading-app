import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import TransactionDetailModal from '../components/TransactionDetailModal.jsx'
import { ArrowDownToLine, ArrowUpFromLine, TrendingUp, TrendingDown, Receipt, Gift, Percent, RotateCcw } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getFullTransactionHistory } from '../utils/analytics.js'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatType(type) {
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
  if (type === 'referral_bonus' || type === 'signup_bonus') return <Gift size={17} />
  return <Receipt size={17} />
}

const FILTERS = [
  { id: 'all', label: 'All', types: null },
  { id: 'deposits', label: 'Deposits', types: ['deposit'] },
  { id: 'withdrawals', label: 'Withdrawals', types: ['withdrawal'] },
  { id: 'results', label: 'Session results', types: ['session_settlement', 'capped_profit_release'] },
  { id: 'fees', label: 'Fees', types: ['fee', 'fee_payment', 'fee_discount'] },
  { id: 'other', label: 'Bonuses & other', types: ['referral_bonus', 'signup_bonus', 'reversal'] }
]

export default function TransactionHistory() {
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
  if (!_dataReady) return <Layout pageTitle="Transaction History"><PageSkeleton /></Layout>

  return (
    <Layout pageTitle="Transaction History">
      <header className="dz-head">
        <h1 className="dz-title">Transaction History</h1>
        <div className="dz-muted" style={{ maxWidth: 720 }}>
          Every deposit, withdrawal, fee, fee payment, session settlement, and pending-profit review on your account.
        </div>
      </header>

      <div className="dz-card dz-stats pg-hist-stats">
        <div><span className="dz-label">Total deposited</span><strong className="mono">{formatMoney(deposited)}</strong></div>
        <div><span className="dz-label">Total withdrawn</span><strong className="mono">{formatMoney(withdrawn)}</strong></div>
        <div><span className="dz-label">Session results</span><strong className={'mono ' + (results > 0 ? 'pnl-up' : results < 0 ? 'pnl-down' : '')}>{results > 0 ? '+' : ''}{formatMoney(results)}</strong></div>
        <div className="dz-muted" style={{ fontSize: 11 }}>Approved records only.</div>
      </div>

      <div className="pg-filters" role="tablist" aria-label="Filter transactions">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>

      <div className="dz-card">
        {fullHistory.length === 0 ? (
          <div className="dz-empty">Nothing yet — deposits, withdrawals, and session results will show up here.</div>
        ) : shown.length === 0 ? (
          <div className="dz-empty">No {active.label.toLowerCase()} to show.</div>
        ) : (
          <div>
            {shown.map((t) => {
              const isCredit = t.type === 'deposit' || t.type === 'session_settlement' || t.type === 'capped_profit_release' || t.type === 'referral_bonus' || t.type === 'signup_bonus' || (t.type === 'reversal' && t.details?.direction !== 'debit')
              const isFeePayment = t.type === 'fee_payment'
              const signedAmount = isCredit ? t.amount : -t.amount
              const accentClass = t.status !== 'approved'
                ? 'entity-card-accent-pending'
                : isFeePayment ? '' : (signedAmount >= 0 ? 'entity-card-accent-profit' : 'entity-card-accent-loss')
              return (
                <div key={t.id} className={'entity-card ' + accentClass} style={{ cursor: 'pointer' }} onClick={() => setViewingTx(t)}>
                  <div className="icon-badge"><TypeIcon type={t.type} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">
                      {formatType(t.type)}
                      {t.type === 'fee' && (
                        <span style={{ fontSize: 11, marginLeft: 6, color: t.feeStatus === 'paid' ? 'var(--success)' : 'var(--danger)' }}>
                          ({t.feeStatus === 'paid' ? 'paid' : 'outstanding'})
                        </span>
                      )}
                    </div>
                    <div className="entity-card-meta">
                      <span>{formatDate(t.date)}</span>
                      <span>Balance after: {formatMoney(t.runningBalance)}</span>
                      {isFeePayment && t.spilloverAmount > 0 && (
                        <span>{formatMoney(t.amount - t.spilloverAmount)} to Fee Balance, {formatMoney(t.spilloverAmount)} spilled to your balance</span>
                      )}
                      {isFeePayment && t.spilloverAmount === 0 && <span>Applied to Fee Balance</span>}
                      {t.note === 'Excess from fee payment' && <span>Excess from fee payment</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flex: 'none' }}>
                    <div
                      className={t.status === 'approved' && !isFeePayment ? (signedAmount >= 0 ? 'pnl-up' : 'pnl-down') : undefined}
                      style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 16 }}
                    >
                      {isFeePayment ? formatMoney(t.amount) : t.status === 'approved' ? (signedAmount >= 0 ? '+' : '') + formatMoney(signedAmount) : formatMoney(t.amount)}
                    </div>
                    <span className={'status-pill status-' + t.status}>{t.status}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <TransactionDetailModal transaction={viewingTx || deepTx} isAdmin={false} onClose={() => { setViewingTx(null); if (txParam) setParams({}, { replace: true }) }} />
    </Layout>
  )
}
