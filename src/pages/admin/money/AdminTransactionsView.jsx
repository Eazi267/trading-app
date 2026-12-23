import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts'
import { ArrowDownCircle, ArrowUpCircle, Clock, Hourglass } from 'lucide-react'
import RequestTypeIcon from '../../../components/RequestTypeIcon.jsx'
import { PhoneTabs, SwipeCards } from '../../../components/PhoneKit.jsx'
import TransactionDetailModal from '../../../components/TransactionDetailModal.jsx'
import SupportTag from '../../../components/SupportTag.jsx'
import { useLanguage } from '../../../context/LanguageContext.jsx'
import { useApp } from '../../../context/AppContext.jsx'
import { useCountUp } from '../../../hooks/useCountUp.js'
import { getPendingRequestsSummary, getDepositWithdrawTrend } from '../../../utils/adminAnalytics.js'
import NeedsYouQueue from './queue/NeedsYouQueue.jsx'
import { buildQueue } from './queue/queueModel.js'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

function formatType(type) {
  if (type === 'adjustment') return 'Account adjustment'
  return type
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function AdminKpi({ icon: Icon, label, value, formatter, alert }) {
  const animated = useCountUp(value)
  return (
    <div className={'ad-kpi' + (alert ? ' alert' : '')}>
      <span className="ad-kpi-ico"><Icon size={18} /></span>
      <span className="ad-kpi-label">{label}</span>
      <b className="ad-kpi-value">{formatter(animated)}</b>
    </div>
  )
}

// The admin's "Deposits & Withdrawals" page (Stage 61: moved out of Transactions.jsx; the pending list is now the
// "Needs you" queue in ./queue/). Everything on it is real records: nothing is estimated.
export default function AdminTransactionsView() {
  const { t: tr } = useLanguage()
  const { transactions, sessions } = useApp()
  const pending = useMemo(() => transactions.filter((t) => t.status === 'pending'), [transactions])
  // Stage 61: a "Declined" filter, so a request declined by mistake is one tap away (open it → "Reopen this declined request…").
  const [resolvedFilter, setResolvedFilter] = useState('all')
  const resolved = transactions.filter((t) => t.status !== 'pending' && (resolvedFilter === 'all' || t.status === 'rejected')).slice(0, resolvedFilter === 'all' ? 15 : 40)
  const summary = getPendingRequestsSummary(transactions)
  // Stage 61: one card per decision (a finished session's result and its held extra are ONE card). `needsYou` = ready to decide now.
  const queue = useMemo(() => buildQueue({ pending, sessions, transactions }), [pending, sessions, transactions])
  const needsYou = queue.filter((i) => i.ready).length
  const [trendDays, setTrendDays] = useState(14)
  const trend = getDepositWithdrawTrend(transactions, trendDays)
  const [viewingTx, setViewingTx] = useState(null)
  const [atab, setAtab] = useState('awaiting') // phone section
  const aon = (id) => ' pk-sec' + (atab === id ? ' on' : '')

  return (
    <>
      <header className="dz-head">
        <h1 className="dz-title">{tr('Deposits & Withdrawals')}</h1>
        <div className="dz-muted">Approve, reject, and analyze every client deposit, withdrawal, and pending profit release.</div>
      </header>

      <div className="pk-phone-only ad-phone-hero">
        <div className="ad-ph-k"><Clock size={14} /> Awaiting action</div>
        <div className="ad-ph-big mono">{needsYou}</div>
        <div className="ad-ph-sub">{needsYou === 1 ? 'request needs' : 'requests need'} your decision</div>
        <SwipeCards label="Pending totals">
          <div className="ph-card"><span className="ph-card-k">Pending deposits</span><b className="ph-card-big mono">{formatMoney(summary.deposits.amount)}</b><small>{summary.deposits.count ?? ''} request{summary.deposits.count === 1 ? '' : 's'}</small></div>
          <div className="ph-card"><span className="ph-card-k">Pending withdrawals</span><b className="ph-card-big mono">{formatMoney(summary.withdrawals.amount)}</b><small>{summary.withdrawals.count ?? ''} request{summary.withdrawals.count === 1 ? '' : 's'}</small></div>
          <div className="ph-card"><span className="ph-card-k">Pending profit reviews</span><b className="ph-card-big mono">{formatMoney(summary.cappedProfitReleases.amount)}</b><small>{summary.cappedProfitReleases.count ?? ''} review{summary.cappedProfitReleases.count === 1 ? '' : 's'}</small></div>
        </SwipeCards>
      </div>
      <PhoneTabs label="Request sections" value={atab} onChange={setAtab} options={[{ id: 'awaiting', label: 'Needs you', count: needsYou }, { id: 'resolved', label: 'Resolved' }, { id: 'chart', label: 'Chart' }]} />

      <div className="ad-kpis ad-desktop-only">
        <AdminKpi icon={ArrowDownCircle} label="Pending deposits" value={summary.deposits.amount} formatter={formatMoney} />
        <AdminKpi icon={ArrowUpCircle} label="Pending withdrawals" value={summary.withdrawals.amount} formatter={formatMoney} />
        <AdminKpi icon={Hourglass} label="Pending profit reviews" value={summary.cappedProfitReleases.amount} formatter={formatMoney} />
        <AdminKpi icon={Clock} label="Needs your decision" value={needsYou} formatter={(v) => Math.round(v).toString()} alert={needsYou > 0} />
      </div>

      <NeedsYouQueue queue={queue} className={aon('awaiting').trim()} onViewTx={setViewingTx} />

      <div className="dz-grid rq-grid">
        <div className="dz-main">
          <div className={'dz-card' + aon('resolved')}>
            <div className="dz-card-head">
              <h3>{tr('Recently resolved')}</h3>
              <div className="ny-filters ny-filters-sm" role="tablist" aria-label="Filter resolved requests">
                {[['all', 'All'], ['declined', 'Declined']].map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={resolvedFilter === id} className={'ny-filter' + (resolvedFilter === id ? ' on' : '')} onClick={() => setResolvedFilter(id)}>{label}</button>
                ))}
              </div>
            </div>
            {resolvedFilter === 'declined' && resolved.length > 0 && <div className="dz-muted" style={{ fontSize: 12, padding: '0 16px 8px' }}>Declined by mistake? Open the request and choose “Reopen this declined request”.</div>}
            {resolved.length === 0 ? (
              <div className="dz-empty">{resolvedFilter === 'declined' ? 'Nothing has been declined.' : 'Nothing resolved yet.'}</div>
            ) : (
              <div className="rf-list">
                {resolved.map((t) => {
                  const wasCorrected = t.requestedAmount != null && t.requestedAmount !== t.amount
                  return (
                    <button key={t.id} type="button" className={'rf-item rq-resolved ' + (t.status === 'approved' ? 'rq-profit' : 'rq-loss')} onClick={() => setViewingTx(t)}>
                      <span className="rf-av"><RequestTypeIcon type={t.type} /></span>
                      <span className="rf-who">
                        <strong>{t.userName} · {formatType(t.type)} {t.recordedBySupport && <SupportTag by={t.recordedByAdminName} plain />}</strong>
                        <span className="dz-muted">{formatMoney(t.amount)}{wasCorrected ? ` (was ${formatMoney(t.requestedAmount)})` : ''}</span>
                      </span>
                      <span className={'status-pill status-' + t.status}>{t.status}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <aside className="dz-side">
          <div className={'dz-card' + aon('chart')}>
            <div className="dz-card-head"><h3>Deposits vs withdrawals</h3></div>
            <div className="dz-ranges u-mb-8" role="tablist" aria-label={tr('Range')}>
              {[7, 14, 30, 60].map((d) => (
                <button key={d} type="button" role="tab" aria-selected={trendDays === d} className={'dz-range' + (trendDays === d ? ' on' : '')} onClick={() => setTrendDays(d)}>{d}d</button>
              ))}
            </div>
            <div className="ad-legend"><span><i className="u-bg-success" />{tr('Deposits')}</span><span><i className="u-bg-danger" />{tr('Withdrawals')}</span></div>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={trend} margin={{ top: 6, right: 4, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 5" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} interval="preserveStartEnd" minTickGap={26} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10.5, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={44} />
                <Tooltip cursor={{ fill: 'var(--surface-2)', opacity: 0.5 }} contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10 }} formatter={(v) => formatMoney(v)} />
                <Bar dataKey="deposits" fill="var(--success)" radius={[5, 5, 0, 0]} />
                <Bar dataKey="withdrawals" fill="var(--danger)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </aside>
      </div>
      <TransactionDetailModal transaction={viewingTx} isAdmin={true} onClose={() => setViewingTx(null)} />
    </>
  )
}
