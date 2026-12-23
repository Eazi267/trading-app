import { ALL_TIERS, getTier, payoutRuleOf, describePayoutRule } from '../../../../config/tiers.js'
import CollapsiblePanel from '../../../../components/CollapsiblePanel.jsx'
import { formatDate, formatMoney, formatTimeLeft } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function TradingSessionsSection({ beginAwaitingSession, cancelAwaitingSession, closeSession, handleStartSession, isSessionUnlocked, newSessionAmount, newSessionDuration, newSessionTier, sec, sessionCurrentValue, sessionError, sessionsShowMore, setNewSessionAmount, setNewSessionDuration, setNewSessionTier, userSessions }) {
  return (
    <div className={sec('overview')}>
      <CollapsiblePanel title="Trading sessions" count={userSessions.length} defaultOpen style={{ marginTop: 16 }}>

        {sessionError && <div className="form-error u-m-16-20-0">{sessionError}</div>}

        <div className="ud-sess-form">
          <select
            value={newSessionTier}
            onChange={(e) => {
              setNewSessionTier(e.target.value)
              const t = getTier(e.target.value)
              if (t) setNewSessionDuration(t.durationDays)
            }}
          >
            {ALL_TIERS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.hidden ? `⭐ ${t.name}` : t.name} (limit {describePayoutRule(payoutRuleOf(t))}, {t.leverageRange.min}x–{t.leverageRange.max}x, {t.durationRange.min}–{t.durationRange.max}d, {formatMoney(t.minDeposit)}{Number.isFinite(t.maxDeposit) ? `–${formatMoney(t.maxDeposit)}` : '+'})
              </option>
            ))}
          </select>
          <input
            type="number"
            value={newSessionDuration}
            onChange={(e) => setNewSessionDuration(e.target.value)}
            placeholder="Duration (days)"
            title={(() => {
              const t = getTier(newSessionTier)
              return t ? `Range: ${t.durationRange.min}–${t.durationRange.max} days` : ''
            })()}
          />
          <input
            type="number"
            value={newSessionAmount}
            onChange={(e) => setNewSessionAmount(e.target.value)}
            placeholder="Amount (USD)" aria-label="Session amount in USD" className="u-x4ivrz0"
          />
          <button className="tx-btn deposit" onClick={handleStartSession}>
            Start session
          </button>
        </div>

        {userSessions.length === 0 ? (
          <div className="empty-state"><p>No sessions yet.</p></div>
        ) : (
          <>
            <table className="ud-sess">
              <thead>
                <tr><th>Tier</th><th className="u-ta-right">Amount</th><th className="u-ta-right">Leverage</th><th>Started</th><th>Status</th><th className="u-ta-right">Result</th><th></th></tr>
              </thead>
              <tbody>
                {userSessions.slice(0, sessionsShowMore.limit).map((s) => {
                  const tier = getTier(s.tierId)
                  const isAwaiting = s.status === 'awaiting_start'
                  const liveValue = s.status === 'active' ? sessionCurrentValue(s) : s.endValue
                  const livePnl = s.status === 'active' ? liveValue - s.amount : s.rawPnl
                  const wasCapped = s.status === 'closed' && s.payout < s.rawPnl
                  return (
                    <tr key={s.id}>
                      <td className="u-fw-600">{tier?.name || s.tierId}</td>
                      <td className="mono-inline u-ta-right" data-label="Amount">{formatMoney(s.amount)}</td>
                      <td className="mono-inline u-ta-right" data-label="Leverage">{isAwaiting ? '—' : `${s.leverage}x`}</td>
                      <td data-label="Started" className="u-c-text-muted_fs-13">{isAwaiting ? `Committed ${formatDate(s.committedAt)}` : formatDate(s.startedAt)}</td>
                      <td data-label="Status">
                        <span className={'status-pill status-' + (s.status === 'active' || s.status === 'awaiting_start' ? 'pending' : s.status === 'cancelled' ? 'rejected' : 'approved')}>
                          {isAwaiting ? 'awaiting start' : s.status}
                        </span>
                        {s.status === 'active' && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>{formatTimeLeft(s.expiresAt)}</span>
                        )}
                      </td>
                      <td data-label="Result" className={`mono-inline ${(isAwaiting ? undefined : (livePnl >= 0 ? 'pnl-up' : 'pnl-down')) ?? ''}`} style={{ textAlign: 'right', fontWeight: isAwaiting ? 400 : 600 }}>
                        {isAwaiting
                          ? <span style={{ color: 'var(--text-muted)', fontFamily: 'inherit', fontWeight: 400 }}>{s.durationDays}-day session once started</span>
                          : s.status === 'active'
                          ? <>{livePnl >= 0 ? '+' : ''}{formatMoney(livePnl)} (live)</>
                          : <>
                              {s.payout >= 0 ? '+' : ''}{formatMoney(s.payout)}
                              {wasCapped && (
                                <span style={{ color: isSessionUnlocked(s.id) ? 'var(--success)' : 'var(--text-muted)', fontSize: 11, fontWeight: 400 }}>
                                  {' '}(payout limit reached — extra {formatMoney(s.excessPending || (s.rawPnl - s.payout))} {isSessionUnlocked(s.id) ? 'unlocked, ready to certify' : 'locked until fee paid'})
                                </span>
                              )}
                              {s.closedReason === 'auto_expired' && <span style={{ color: 'var(--text-muted)', fontSize: 11, fontWeight: 400 }}> (auto-expired)</span>}
                            </>
                        }
                      </td>
                      <td className="u-ta-right">
                        {s.status === 'active' && (
                          <button className="tx-btn withdraw u-p-6-10_fs-12" onClick={() => closeSession(s.id)}>
                            Close session
                          </button>
                        )}
                        {isAwaiting && (
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button className="tx-btn deposit u-p-6-10_fs-12" onClick={() => beginAwaitingSession(s.id)}>
                              Begin session
                            </button>
                            <button className="tx-btn withdraw u-p-6-10_fs-12" onClick={() => cancelAwaitingSession(s.id)}>
                              Cancel
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {sessionsShowMore.hasMore && (
              <div style={{ padding: '14px 20px' }}>
                <button className="tx-btn u-p-7-14_fs-12_5" onClick={sessionsShowMore.showMore}>
                  Show more ({userSessions.length - sessionsShowMore.limit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </CollapsiblePanel>
      </div>
  )
}
