import { useLanguage } from '../context/LanguageContext.jsx'
import { useState, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import SessionDetailModal from '../components/SessionDetailModal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { CheckCircle2, Lock, TrendingUp, TrendingDown, Clock3, History, Sparkles, Sprout, Gem, Crown, X, ChevronDown, ArrowDownCircle, ArrowUpCircle } from 'lucide-react'
import { PhoneTabs } from '../components/PhoneKit.jsx'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import { useApp, positionEquity } from '../context/AppContext.jsx'
import { useIdemKey } from '../utils/idemKey.js'
import { useSettings } from '../context/SettingsContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { heldProfitState, heldMessage } from '../utils/heldProfit.js'
import { TIERS, getTier, payoutHeadline, payoutRuleOf, maxTotalPayout } from '../config/tiers.js'
import { resolveDisplayCurrency, formatCurrency } from '../config/currencies.js'

function formatMoney(n) {
  if (!Number.isFinite(n)) return 'no limit'
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatTimeLeft(expiresAtIso) {
  const msLeft = new Date(expiresAtIso).getTime() - Date.now()
  if (msLeft <= 0) return 'expired'
  const days = Math.floor(msLeft / (24 * 60 * 60 * 1000))
  const hours = Math.floor((msLeft % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000))
  if (days > 0) return `${days}d ${hours}h left`
  const minutes = Math.floor((msLeft % (60 * 60 * 1000)) / (60 * 1000))
  return `${hours}h ${minutes}m left`
}

// Percentage of a session's duration that has elapsed, for the
// animated progress bar — real elapsed/total time, not decorative.
function sessionProgress(session) {
  const start = new Date(session.startedAt).getTime()
  const end = new Date(session.expiresAt).getTime()
  const now = Date.now()
  if (end <= start) return 100
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))
}

const TIER_ICONS = [Sprout, TrendingUp, Gem]
function tierIconFor(index) {
  return TIER_ICONS[index] || Crown
}

export default function Sessions() {
  const { t: tr } = useLanguage()
  const { currentUser } = useAuth()
  const { transactions, orders, getBalanceBreakdown, getSessionsForUser, startSession, cancelAwaitingSession, closeSession, sessionCurrentValue, getEffectivePricesForSession } = useApp()
  const { settings } = useSettings()
  const [ptab, setPtab] = useState('invest') // phone section
  const [params, setParams] = useSearchParams()
  const [detailId, setDetailId] = useState(params.get('session'))
  const [selectedTier, setSelectedTier] = useState(TIERS[0].id)
  const [duration, setDuration] = useState(TIERS[0].durationDays)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [closeError, setCloseError] = useState('')
  // Stage 57: one tap = one session (see utils/idemKey.js)
  const idem = useIdemKey()
  const startBusy = useRef(false)
  const [starting, setStarting] = useState(false)
  const [expandedSessionId, setExpandedSessionId] = useState(null)

  const { available } = getBalanceBreakdown(currentUser.id)
  const displayCurrency = resolveDisplayCurrency(currentUser, settings.currencyCode)
  const mySessions = getSessionsForUser(currentUser.id)
  const activeSessions = mySessions.filter((s) => s.status === 'active')
  const awaitingSessions = mySessions.filter((s) => s.status === 'awaiting_start')
  const closedSessions = mySessions.filter((s) => s.status === 'closed' || s.status === 'cancelled')
  const detailSession = detailId ? mySessions.find((x) => x.id === detailId) : null
  const isManaged = settings.investmentMode === 'managed'

  // Standard three tiers, plus one VIP tier ONLY if an admin has
  // specifically unlocked it for this client (see AdminUserDetail's
  // "VIP status" control). Never shown otherwise — Mini/Major VIP
  // stay admin-only unless explicitly granted.
  const unlockedVipTier = currentUser.vipUnlocked ? getTier(currentUser.vipUnlocked) : null
  const visibleTiers = unlockedVipTier ? [...TIERS, unlockedVipTier] : TIERS

  // Stage 62: committing money to a session is not a one-tap action. The button checks the form and opens a confirmation that spells out
  // the tier, the amount, the length and what is left available; only "Yes" there starts the session.
  const [confirmStart, setConfirmStart] = useState(null) // { value }
  const [confirmStartError, setConfirmStartError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(null) // the awaiting session about to be cancelled
  const [confirmCancelError, setConfirmCancelError] = useState('')

  function handleStart() {
    setError('')
    const value = parseFloat(amount)
    if (!value || value <= 0) {
      setError('Enter an amount above zero.')
      return
    }
    if (value > available + 0.005) {
      setError(`You can commit up to ${formatMoney(available)} right now.`)
      return
    }
    setConfirmStartError('')
    setConfirmStart({ value })
  }

  async function runStart() {
    if (startBusy.current || !confirmStart) return
    startBusy.current = true
    setStarting(true)
    try {
      const { value } = confirmStart
      const result = await startSession(currentUser.id, selectedTier, value, duration, idem.keyFor({ tier: selectedTier, value, duration }))
      if (result.error) {
        setConfirmStartError(result.error)
        return
      }
      idem.done()
      setAmount('')
      setConfirmStart(null)
    } finally { startBusy.current = false; setStarting(false) }
  }

  async function runCancel() {
    if (!confirmCancel) return
    const result = await cancelAwaitingSession(confirmCancel.id)
    if (result?.error) return setConfirmCancelError(result.error)
    setConfirmCancel(null)
  }

  async function handleClose(sessionId) {
    setCloseError('')
    const result = await closeSession(sessionId)
    if (result?.error) setCloseError(result.error)
  }

  const { dataReady: _dataReady } = useApp()
  if (!_dataReady) return <Layout pageTitle={tr('Investments')}><PageSkeleton /></Layout>

  return (
    <Layout pageTitle={tr('Investments')}>
      <header className="dz-head">
        <h1 className="dz-title">{tr('Investments')}</h1>
        <div className="dz-muted u-maxw-720">
          Pick a tier and commit part of your available balance to a session. Results are calculated from real price
          movement — the tier only sets a ceiling on what a gain pays out; a loss is never capped.
        </div>
      </header>

      <PhoneTabs label={tr('Investment sections')} value={ptab} onChange={setPtab} options={[{ id: 'invest', label: 'Invest' }, { id: 'active', label: tr('Active'), count: awaitingSessions.length + activeSessions.length }, { id: 'past', label: tr('Past') }]} />
      <div className={'dz-grid pg-start pk-sec' + (ptab === 'invest' ? ' on' : '')}>
        <div className="dz-card">
          <div className="dz-card-head"><h3>{isManaged ? 'Commit to an investment' : tr('Start a new investment')}</h3></div>

          <div className="pg-tiers">
            {visibleTiers.map((tier, i) => {
              const isSelected = selectedTier === tier.id
              const TierIcon = tierIconFor(i)
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    setSelectedTier(tier.id)
                    setDuration(tier.durationDays)
                  }}
                  className={'pg-tier' + (isSelected ? ' on' : '')}
                  aria-pressed={isSelected}
                >
                  <div className="pg-tier-head">
                    <span className="pg-tier-icon"><TierIcon size={16} /></span>
                    <strong>{tier.name}</strong>
                    {isSelected && <CheckCircle2 size={16} className="pg-tier-check" />}
                  </div>
                  <p>{tier.description}</p>
                  <div className="pg-tier-payout">{payoutHeadline(tier).value}</div>
                  <div className="dz-muted">{tr(payoutHeadline(tier).label)}</div>
                  <div className="pg-tier-range">{formatMoney(tier.minDeposit)} – {formatMoney(tier.maxDeposit)}</div>
                  <div className="pg-pills">
                    <span>{tier.leverageRange.min}x–{tier.leverageRange.max}x leverage</span>
                    <span>{tier.durationRange.min}–{tier.durationRange.max}d</span>
                  </div>
                </button>
              )
            })}
          </div>

          {(() => {
            const t = getTier(selectedTier)
            return t ? (
              <div className="pg-tier-detail">
                <strong>{t.name}</strong>
                <span>{t.leverageRange.min}x–{t.leverageRange.max}x leverage · {t.durationRange.min}–{t.durationRange.max} days</span>
                <em>{t.description}</em>
              </div>
            ) : null
          })()}

          <p className="dz-muted pg-range-note">
            Need a session below {formatMoney(TIERS[0].minDeposit)} or above {formatMoney(TIERS[TIERS.length - 1].maxDeposit)}?
            {' '}Contact your account manager — they can set up a tailored session for accounts outside the standard range.
          </p>

          {isManaged && (
            <p className="pg-managed">
              <Lock size={13} /> Managed mode: your commitment leaves your main balance right away, but the timer only starts once your account manager begins it.
            </p>
          )}

          {error && <div className="form-error">{error}</div>}

          <label className="pg-label" htmlFor="pg-amount">{tr('Amount to commit (USD)')}</label>
          <div className="pg-amount">
            <input
              id="pg-amount"
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="pg-input"
            />
            <div className="pg-quick">
              {[['25%', 0.25], ['50%', 0.5], ['Max', 1]].map(([label, f]) => (
                <button key={label} type="button" disabled={available <= 0} onClick={() => setAmount((Math.floor(available * f * 100) / 100).toFixed(2))}>{label}</button>
              ))}
            </div>
          </div>

          {(() => {
            const tier = getTier(selectedTier)
            const durationOptions = []
            for (let d = tier.durationRange.min; d <= tier.durationRange.max; d++) durationOptions.push(d)
            return (
              <div style={{ margin: '16px 0 6px' }}>
                <div className="pg-label">Session length ({tier.durationRange.min}–{tier.durationRange.max} days)</div>
                <div className="pg-durations">
                  {durationOptions.map((d) => (
                    <button key={d} type="button" onClick={() => setDuration(d)} className={duration === d ? 'on' : ''} aria-pressed={duration === d}>
                      {d} day{d === 1 ? '' : 's'}
                    </button>
                  ))}
                </div>
              </div>
            )
          })()}

          <button className="btn-primary pg-start-btn" disabled={starting} onClick={handleStart}>{isManaged ? 'Commit funds' : tr('Start session')}</button>
          {available <= 0 && (
            <p className="dz-muted u-mt-10">
              You don't have available balance yet — deposit first from the Deposit / Withdraw page.
            </p>
          )}
        </div>

        <aside className="dz-side">
          <div className="dz-card">
            <div className="dz-label">{tr('Available to commit')}</div>
            <div className="dz-num mono">{formatMoney(available)}</div>
            {displayCurrency.code !== 'USD' && (
              <div className="dz-muted">≈ {formatCurrency(available, displayCurrency.code)}</div>
            )}
          </div>
          {(() => {
            const tier = getTier(selectedTier)
            const value = parseFloat(amount)
            const valid = Number.isFinite(value) && value > 0
            const inRange = valid && value >= tier.minDeposit && value <= tier.maxDeposit
            return (
              <div className="dz-card pg-summary">
                <div className="dz-card-head"><h3>{tr('Your commitment')}</h3></div>
                <div className="pg-sum-row"><span>{tr('Tier')}</span><strong>{tier.name}</strong></div>
                <div className="pg-sum-row"><span>{tr('Amount')}</span><strong className="mono">{valid ? formatMoney(value) : '—'}</strong></div>
                <div className="pg-sum-row"><span>{tr('Length')}</span><strong>{duration} day{duration === 1 ? '' : 's'}</strong></div>
                <div className="pg-sum-row"><span>{tr('Gain ceiling')}</span><strong className="mono">{(() => { const ceiling = valid ? maxTotalPayout(payoutRuleOf(tier), value) : null; return ceiling === Infinity ? tr('No limit') : ceiling != null ? formatMoney(ceiling) : payoutHeadline(tier).value })()}</strong></div>
                {valid && !inRange && (
                  <p className="pg-warn">This tier accepts {formatMoney(tier.minDeposit)} – {formatMoney(tier.maxDeposit)}. Pick another tier or adjust the amount.</p>
                )}
                {valid && value > available && <p className="pg-warn">{tr('That’s more than your available balance.')}</p>}
                <p className="dz-muted u-mt-10">{tr('The ceiling only limits gains. Losses are never capped, and the final result is certified before it reaches your balance.')}</p>
              </div>
            )
          })()}
        </aside>
      </div>

      {awaitingSessions.length > 0 && (
        <div className={'dz-card pk-sec' + (ptab === 'active' ? ' on' : '') + ' u-mb-16'}>
          <div className="dz-card-head"><h3><Clock3 size={15} style={{ verticalAlign: -2, marginRight: 6 }} />{tr('Awaiting start')}</h3></div>
          <div>
            {awaitingSessions.map((s) => {
              const tier = getTier(s.tierId)
              return (
                <div key={s.id} className="entity-card clickable is-awaiting entity-card-accent-pending" role="button" tabIndex={0} aria-label={`${tier?.name || s.tierId} — ${tr('Details')}`} onClick={() => setDetailId(s.id)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setDetailId(s.id) }}>
                  <div className="icon-badge"><Lock size={17} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">{tier?.name || s.tierId} · {formatMoney(s.amount)} committed</div>
                    <div className="entity-card-meta">
                      <span>Committed {formatDate(s.committedAt)}</span>
                      <span>{s.durationDays}-day session once started</span>
                    </div>
                  </div>
                  <button
                    className="tx-btn withdraw u-p-6-12_fs-12_flex-none"
                    onClick={(e) => { e.stopPropagation(); setConfirmCancelError(''); setConfirmCancel(s) }}
                  >
                    Cancel
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {activeSessions.length > 0 && (
        <div className={'dz-card pk-sec' + (ptab === 'active' ? ' on' : '') + ' u-mb-16'}>
          <div className="dz-card-head"><h3><Sparkles size={15} style={{ verticalAlign: -2, marginRight: 6 }} />{tr('Active investments')}</h3></div>
          {closeError && <div className="form-error u-mb-12">{closeError}</div>}
          <div>
            <div className="investment-card-grid">
              {activeSessions.map((s) => {
                const tier = getTier(s.tierId)
                const liveValue = sessionCurrentValue(s)
                const livePnl = liveValue - s.amount
                const isExpired = new Date(s.expiresAt).getTime() <= Date.now()
                const isProfit = livePnl >= 0
                const isExpanded = expandedSessionId === s.id
                const sessionOrders = orders.filter((o) => o.sessionId === s.id)
                const effectivePrices = getEffectivePricesForSession(s.id)
                return (
                  <div key={s.id} className={'investment-card' + (isProfit ? '' : ' is-loss')}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedSessionId(isExpanded ? null : s.id)}
                      onKeyDown={(e) => { if (e.key === 'Enter') setExpandedSessionId(isExpanded ? null : s.id) }} className="u-cur-pointer"
                    >
                      <div className="investment-card-head">
                        <div className="investment-card-tier">
                          <div className="icon-badge">{isProfit ? <TrendingUp size={18} /> : <TrendingDown size={18} />}</div>
                          <div>
                            <strong>{tier?.name || s.tierId}</strong>
                            <div className="u-fs-11_5_c-text-muted">{s.leverage}x leverage</div>
                          </div>
                        </div>
                        <ChevronDown size={16} style={{ color: 'var(--text-muted)', transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s var(--ease)' }} />
                      </div>

                      <div className="investment-card-amount">{formatMoney(s.amount)} committed</div>
                      <div className={'investment-card-pnl ' + (isProfit ? 'pnl-up' : 'pnl-down')}>
                        {isProfit ? '+' : ''}{formatMoney(livePnl)}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>
                        <Clock3 size={13} /> {formatTimeLeft(s.expiresAt)}
                      </div>
                      <div className="progress-track" style={{ marginBottom: 4 }}>
                        <div className="progress-fill" style={{ width: `${sessionProgress(s)}%` }} />
                      </div>
                    </div>

                    {isExpanded && (
                      <div style={{ borderTop: '1px solid var(--border)', marginTop: 10, paddingTop: 10 }} onClick={(e) => e.stopPropagation()}>
                        <div className="u-x75p6vm">
                          Open positions {s.positions.length > 0 ? `(${s.positions.length})` : ''}
                        </div>
                        {s.positions.length === 0 ? (
                          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 12px' }}>{tr('No open positions right now — your account manager can open one.')}</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                            {s.positions.map((p) => {
                              const pnl = positionEquity(p, effectivePrices) - p.marginAmount
                              const posProfit = pnl >= 0
                              const isShort = p.direction === 'short'
                              return (
                                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, padding: '6px 0' }}>
                                  {posProfit ? <TrendingUp size={13} className="pnl-up" /> : <TrendingDown size={13} className="pnl-down" />}
                                  <span className="u-fw-600">{p.symbol}</span>
                                  <span className={'status-pill ' + (isShort ? 'status-rejected' : 'status-approved')} style={{ fontSize: 10 }}>{isShort ? 'short' : 'long'}</span>
                                  <span className="u-c-text-muted">{formatMoney(p.marginAmount)} · {p.leverage}x</span>
                                  <span className={`mono-inline ${(posProfit ? 'pnl-up' : 'pnl-down') ?? ''}`} style={{ marginLeft: 'auto' }}>
                                    {posProfit ? '+' : ''}{formatMoney(pnl)}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        )}

                        <div className="u-x75p6vm">
                          Trade history for this investment
                        </div>
                        {sessionOrders.length === 0 ? (
                          <p className="u-fs-12_5_c-text-muted_m-0">{tr('No trades in this investment yet.')}</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {sessionOrders.map((o) => (
                              <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, padding: '5px 0' }}>
                                {o.type === 'open_position' ? <ArrowDownCircle size={13} style={{ color: 'var(--text-muted)' }} /> : <ArrowUpCircle size={13} style={{ color: 'var(--text-muted)' }} />}
                                <span>{o.type === 'open_position' ? 'Opened' : 'Closed'} {o.symbol}</span>
                                {o.direction && <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({o.direction})</span>}
                                <span style={{ color: 'var(--text-muted)', marginLeft: 'auto', fontSize: 11 }}>{formatDate(o.date)}</span>
                                {o.pnl != null && (
                                  <span className={`mono-inline ${o.pnl >= 0 ? 'pnl-up' : 'pnl-down'}`}>
                                    {o.pnl >= 0 ? '+' : ''}{formatMoney(o.pnl)}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="investment-card-footer">
                      <button type="button" className="sx-open" onClick={(e) => { e.stopPropagation(); setDetailId(s.id) }}>{tr('Full breakdown')}</button>
                      {isExpired ? (
                        <button className="tx-btn withdraw u-p-6-12_fs-12_flex-none" onClick={(e) => { e.stopPropagation(); handleClose(s.id) }}>
                          End session
                        </button>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Lock size={12} /> Locked until timer ends
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {awaitingSessions.length + activeSessions.length === 0 && <p className={'pk-sec pk-empty' + (ptab === 'active' ? ' on' : '')}>{tr('No active investments right now.')}</p>}
      <div className={'dz-card pk-sec' + (ptab === 'past' ? ' on' : '')}>
        <div className="dz-card-head"><h3><History size={15} style={{ verticalAlign: -2, marginRight: 6 }} />{tr('Past investments')}</h3></div>
        {closedSessions.length === 0 ? (
          <div className="dz-empty">{tr('No completed investments yet.')}</div>
        ) : (
          <div>
            {closedSessions.map((s) => {
              const tier = getTier(s.tierId)
              const isCancelled = s.status === 'cancelled'
              const wasCapped = !isCancelled && s.payout < s.rawPnl
              const isProfit = !isCancelled && s.payout >= 0
              const settlementTx = !isCancelled
                ? transactions.find((t) => t.sessionId === s.id && t.type === 'session_settlement')
                : null
              const awaitingCertification = settlementTx?.status === 'pending'
              const accentClass = isCancelled
                ? 'entity-card-accent-pending'
                : awaitingCertification
                ? 'entity-card-accent-pending'
                : isProfit ? 'entity-card-accent-profit' : 'entity-card-accent-loss'
              return (
                <div key={s.id} className={'entity-card clickable ' + accentClass} role="button" tabIndex={0} onClick={() => setDetailId(s.id)} onKeyDown={(e) => { if (e.key === 'Enter') setDetailId(s.id) }}>
                  <div className="icon-badge">{isCancelled ? <X size={18} /> : isProfit ? <TrendingUp size={18} /> : <TrendingDown size={18} />}</div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">{tier?.name || s.tierId} · {formatMoney(s.amount)} committed</div>
                    <div className="entity-card-meta">
                      {isCancelled
                        ? <span>Cancelled {formatDate(s.closedAt)} — never started, funds released</span>
                        : <span>{formatDate(s.startedAt)} → {formatDate(s.closedAt)}</span>}
                      {awaitingCertification && <span className="u-c-accent-bright">Awaiting certification</span>}
                      {wasCapped && (() => { const h = heldProfitState(s, transactions); return h ? <span className={'sd-held-line is-' + h.state}>{heldMessage(h, tr, formatMoney)}</span> : null })()}
                    </div>
                  </div>
                  {!isCancelled && (
                    <div className={`mono-inline ${((isProfit ? 'pnl-up' : 'pnl-down')) ?? ''}`} style={{ fontSize: 17, flex: 'none' }}>
                      {isProfit ? '+' : ''}{formatMoney(s.payout)}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
      {detailSession && (
        <SessionDetailModal session={detailSession} orders={orders} transactions={transactions} onClose={() => { setDetailId(null); if (params.get('session')) setParams({}, { replace: true }) }} />
      )}
      {confirmStart && (() => {
        const tier = getTier(selectedTier)
        const left = Math.max(0, available - confirmStart.value)
        return (
          <ConfirmDialog
            open
            title={isManaged ? tr('Commit these funds?') : tr('Start this session?')}
            description={isManaged
              ? tr('The amount leaves your available balance right away. The timer starts once your account manager begins the session.')
              : tr('The amount leaves your available balance now and stays committed until the session ends.')}
            facts={[
              { label: tr('Tier'), value: tier?.name || selectedTier },
              { label: tr('Amount to commit'), value: formatMoney(confirmStart.value) },
              { label: tr('Session length'), value: `${duration} ${duration === 1 ? tr('day') : tr('days')}` },
              { label: tr('Left available'), value: formatMoney(left) }
            ]}
            warning={tr('A session result can be a gain or a loss. The tier limits what a gain pays out; a loss is never capped.')}
            confirmLabel={isManaged ? tr('Yes, commit funds') : tr('Yes, start session')}
            error={confirmStartError}
            onConfirm={runStart}
            onCancel={() => { setConfirmStart(null); setConfirmStartError('') }}
          />
        )
      })()}
      {confirmCancel && (
        <ConfirmDialog
          open
          tone="danger"
          title={tr('Cancel this commitment?')}
          description={tr('The committed amount goes back to your available balance. You can commit again later.')}
          facts={[
            { label: tr('Tier'), value: getTier(confirmCancel.tierId)?.name || confirmCancel.tierId },
            { label: tr('Amount committed'), value: formatMoney(confirmCancel.amount) }
          ]}
          confirmLabel={tr('Yes, cancel it')}
          cancelLabel={tr('Keep it')}
          error={confirmCancelError}
          onConfirm={runCancel}
          onCancel={() => { setConfirmCancel(null); setConfirmCancelError('') }}
        />
      )}
    </Layout>
  )
}
