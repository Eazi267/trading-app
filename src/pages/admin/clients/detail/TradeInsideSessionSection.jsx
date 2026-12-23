import { TrendingDown, TrendingUp } from 'lucide-react'
import { getTier } from '../../../../config/tiers.js'
import { positionEquity } from '../../../../context/AppContext.jsx'
import { formatMoney, formatTimeLeft, sessionProgress } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function TradeInsideSessionSection({ activeSessions, canTrade, durationError, durationInput, getEffectivePricesForSession, handleClosePosition, handleOpenPosition, handleSetDuration, handleSetLeverage, leverageError, leverageInput, prices, sec, selectedSession, sessionCurrentValue, sessionScenarios, setDurationInput, setLeverageInput, setSelectedSessionId, setTradeDirection, setTradeMargin, setTradeSymbol, tradeDirection, tradeError, tradeMargin, tradeSymbol }) {
  return (
    <div className={sec('trading')}>
      {/* ---------- Per-session leveraged trading ---------- */}
      {canTrade && (
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Trade inside a session</h3></div>

        {activeSessions.length === 0 ? (
          <div className="empty-state"><p>No active sessions for this client yet — start one below first.</p></div>
        ) : (
          <>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <label style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>Active session</label>
              <select
                value={selectedSession?.id || ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, minWidth: 260 }}
              >
                {activeSessions.map((s) => {
                  const tier = getTier(s.tierId)
                  return (
                    <option key={s.id} value={s.id}>
                      {tier?.name || s.tierId} — {formatMoney(s.amount)} — {formatTimeLeft(s.expiresAt)}
                    </option>
                  )
                })}
              </select>
            </div>

            {selectedSession && (() => {
              const effectivePrices = getEffectivePricesForSession(selectedSession.id)
              const scenario = sessionScenarios[selectedSession.id]
              return (
              <>
                {Object.keys(scenario || {}).length > 0 && (
                  <div style={{ margin: '16px 20px 0', padding: '10px 14px', borderRadius: 10, background: 'var(--accent-bg)', border: '1px solid var(--accent)', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>Modelled pricing active:</strong>
                    {Object.entries(scenario).map(([sym, sc]) => (
                      <span key={sym}>{' '}{sym}: {sc.reset ? `returning to market (${sc.reset.level})` : `${{ bullish: 'upward bias', bearish: 'downward bias', neutral: 'no bias' }[sc.mode]} · intensity ${sc.strength} · variance ${sc.volatility} · ${sc.speed}x update rate`}.</span>
                    ))}
                    {' '}This session's price is currently set by the Market Conditions Panel, not tracking the real market feed shown above.
                  </div>
                )}

                <div className="stats-grid ud-sess-stats u-p-16-20-0">
                  <div className="stat-card">
                    <div className="stat-label">Session cash (uncommitted)</div>
                    <div className="stat-value">{formatMoney(selectedSession.cash)}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-label">Live session value</div>
                    <div className="stat-value">{formatMoney(sessionCurrentValue(selectedSession))}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-label">Time left</div>
                    <div className="stat-value">{formatTimeLeft(selectedSession.expiresAt)}</div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${sessionProgress(selectedSession)}%` }} />
                    </div>
                  </div>
                </div>

                <div className="u-p-16-20-0">
                  <div className="stat-label u-mb-6">
                    Leverage — currently {selectedSession.leverage}x
                    {(() => {
                      const tier = getTier(selectedSession.tierId)
                      return tier ? ` (range ${tier.leverageRange.min}x–${tier.leverageRange.max}x for ${tier.name})` : ''
                    })()}
                  </div>
                  {leverageError && <div className="form-error u-mb-8">{leverageError}</div>}
                  <div className="ud-ctl u-d-flex_gap-8_ai-center">
                    <input
                      type="number"
                      value={leverageInput}
                      onChange={(e) => setLeverageInput(e.target.value)}
                      placeholder={`New leverage (x)`} className="u-xl3lk3h"
                    />
                    <button className="tx-btn u-p-8-14_fs-13" onClick={handleSetLeverage}>
                      Apply
                    </button>
                    <span className="ud-help u-fs-12_c-text-muted">
                      Only affects positions opened from now on — open positions keep the leverage they started with.
                    </span>
                  </div>
                </div>

                <div className="u-p-16-20-0">
                  <div className="stat-label u-mb-6">
                    Duration — {formatTimeLeft(selectedSession.expiresAt)} remaining
                    {(() => {
                      const tier = getTier(selectedSession.tierId)
                      return tier ? ` (range ${tier.durationRange.min}–${tier.durationRange.max} days for ${tier.name})` : ''
                    })()}
                  </div>
                  {durationError && <div className="form-error u-mb-8">{durationError}</div>}
                  <div className="ud-ctl u-d-flex_gap-8_ai-center">
                    <input
                      type="number"
                      value={durationInput}
                      onChange={(e) => setDurationInput(e.target.value)}
                      placeholder="New duration (days, from start)"
                      style={{ width: 200, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
                    />
                    <button className="tx-btn u-p-8-14_fs-13" onClick={handleSetDuration}>
                      Apply
                    </button>
                    <span className="ud-help u-fs-12_c-text-muted">
                      Recalculates the deadline from when the session started — extend or shorten it.
                    </span>
                  </div>
                </div>

                {tradeError && <div className="form-error u-m-16-20-0">{tradeError}</div>}

                <div className="ud-open" style={{ padding: '16px 20px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
                  <select
                    value={tradeSymbol}
                    onChange={(e) => setTradeSymbol(e.target.value)} className="u-x14kgx4"
                  >
                    {Object.keys(prices).map((symbol) => (
                      <option key={symbol} value={symbol}>{symbol}</option>
                    ))}
                  </select>
                  <span className="ud-px u-fs-13_c-text-secondary">
                    @ {formatMoney(effectivePrices[tradeSymbol])}
                  </span>
                  <div className="segment-tabs" style={{ margin: 0, padding: 3 }}>
                    <button
                      type="button"
                      className={'segment-tab' + (tradeDirection === 'long' ? ' active tab-accent-success' : '') + ' u-p-7-14'}
                      onClick={() => setTradeDirection('long')}
                    >
                      <TrendingUp size={14} /> Long
                    </button>
                    <button
                      type="button"
                      className={'segment-tab' + (tradeDirection === 'short' ? ' active tab-accent-danger' : '') + ' u-p-7-14'}
                      onClick={() => setTradeDirection('short')}
                    >
                      <TrendingDown size={14} /> Short
                    </button>
                  </div>
                  <input
                    type="number"
                    value={tradeMargin}
                    onChange={(e) => setTradeMargin(e.target.value)}
                    placeholder="Margin amount (USD)" className="u-x4ivrz0"
                  />
                  <button className="tx-btn deposit u-p-8-14_fs-13" onClick={handleOpenPosition}>
                    Open {tradeDirection} position ({selectedSession.leverage}x)
                  </button>
                  <span className="ud-help u-fs-12_c-text-muted">
                    Committed from this session's own cash — never the client's wider balance.
                  </span>
                </div>

                {selectedSession.positions.length === 0 ? (
                  <div className="empty-state"><p>No open positions in this session.</p></div>
                ) : (
                  <table className="ud-pos">
                    <thead>
                      <tr><th>Symbol</th><th className="u-ta-right">Margin</th><th className="u-ta-right">Entry price</th><th className="u-ta-right">Current price</th><th className="u-ta-right">Live P&L</th><th></th></tr>
                    </thead>
                    <tbody>
                      {selectedSession.positions.map((p) => {
                        const currentPrice = effectivePrices[p.symbol]
                        const livePnl = positionEquity(p, effectivePrices) - p.marginAmount
                        const isShort = p.direction === 'short'
                        return (
                          <tr key={p.id}>
                            <td className="u-fw-600">
                              {p.symbol}
                              <span className={'status-pill ' + (isShort ? 'status-rejected' : 'status-approved')} style={{ marginLeft: 8, fontSize: 10.5 }}>
                                {isShort ? 'short' : 'long'}
                              </span>
                            </td>
                            <td className="mono-inline u-ta-right" data-label="Margin">{formatMoney(p.marginAmount)}</td>
                            <td className="mono-inline u-ta-right" data-label="Entry price">{formatMoney(p.entryPrice)}</td>
                            <td className="mono-inline u-ta-right" data-label="Current price">{formatMoney(currentPrice)}</td>
                            <td data-label="Live P&L" className={`mono-inline ${(livePnl >= 0 ? 'pnl-up' : 'pnl-down') ?? ''}`} style={{ textAlign: 'right', fontWeight: 600 }}>
                              {livePnl >= 0 ? '+' : ''}{formatMoney(livePnl)}
                            </td>
                            <td className="u-ta-right">
                              <button className="tx-btn withdraw u-p-6-10_fs-12" onClick={() => handleClosePosition(p.id)}>
                                Close
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </>
              )
            })()}
          </>
        )}
      </div>
      )}
      </div>
  )
}
