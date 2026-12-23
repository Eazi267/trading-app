import { useEffect, useState } from 'react'
import { formatCurrency, resolveDisplayCurrency } from '../../../../config/currencies.js'
import { apiRequest } from '../../../../api/client.js'
import { formatMoney } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function ClientBalanceSection({ getBalanceBreakdown, sec, settings, targetUser, userId }) {
  // Stage 41: bonuses that are still locked against withdrawal. Read from the records by the server, never stored.
  const [bonusLocks, setBonusLocks] = useState({ items: [], lockedTotal: 0 })
  useEffect(() => {
    let alive = true
    apiRequest(`/api/bonuses/user/${userId}`).then((r) => { if (alive && r.items) setBonusLocks(r) })
    return () => { alive = false }
  }, [userId])
  const stillLocked = bonusLocks.items.filter((i) => i.locked)
  return (
    <div className={sec('overview')}>
      <div className="panel ud-bal-panel u-mb-16">
        <div className="panel-head"><h3>Client balance</h3></div>
        <div className="stats-grid ud-pad">
          {(() => {
            const { totalWithAwaiting: total, available, pending, sessionBalance, outstandingFees } = getBalanceBreakdown(userId)
            const clientCurrency = resolveDisplayCurrency(targetUser, settings.currencyCode)
            return (
              <>
                <div className="stat-card">
                  <div className="stat-label">Total balance</div>
                  <div className="stat-value">{formatMoney(total)}</div>
                  {clientCurrency.code !== 'USD' && (
                    <div className="u-fs-11_5_c-text-muted_mt-2">≈ {formatCurrency(total, clientCurrency.code)}</div>
                  )}
                </div>
                <div className="stat-card">
                  <div className="stat-label">Available</div>
                  <div className="stat-value">{formatMoney(available)}</div>
                  {clientCurrency.code !== 'USD' && (
                    <div className="u-fs-11_5_c-text-muted_mt-2">≈ {formatCurrency(available, clientCurrency.code)}</div>
                  )}
                </div>
                <div className="stat-card">
                  <div className="stat-label">Committed to active sessions</div>
                  <div className="stat-value">{formatMoney(pending)}</div>
                  {clientCurrency.code !== 'USD' && (
                    <div className="u-fs-11_5_c-text-muted_mt-2">≈ {formatCurrency(pending, clientCurrency.code)}</div>
                  )}
                </div>
                {sessionBalance !== 0 && (
                  <div className="stat-card u-border-color-accent">
                    <div className="stat-label">Session balance (awaiting certification)</div>
                    <div className={'stat-value ' + (sessionBalance >= 0 ? 'pnl-up' : 'pnl-down')}>
                      {sessionBalance >= 0 ? '+' : ''}{formatMoney(sessionBalance)}
                    </div>
                    {clientCurrency.code !== 'USD' && (
                      <div className="u-fs-11_5_c-text-muted_mt-2">
                        {sessionBalance >= 0 ? '≈ +' : '≈ '}{formatCurrency(sessionBalance, clientCurrency.code)}
                      </div>
                    )}
                  </div>
                )}
                {bonusLocks.lockedTotal > 0 && (
                  <div className="stat-card u-border-color-accent">
                    <div className="stat-label">Locked bonus (cannot be withdrawn yet)</div>
                    <div className="stat-value">{formatMoney(bonusLocks.lockedTotal)}</div>
                    <div className="u-fs-11_5_c-text-muted_mt-2">
                      {stillLocked.map((i) => `${i.ref}: ${formatMoney(i.amount)} — ${i.lockType === 'sessions' ? `${Math.min(i.sessionsDone ?? 0, i.sessionsNeeded)} of ${i.sessionsNeeded} sessions` : `until ${new Date(i.unlocksAt).toLocaleDateString()}`}`).join(' · ')}
                    </div>
                  </div>
                )}
                {outstandingFees > 0 && (
                  <div className="stat-card u-border-color-danger">
                    <div className="stat-label">Outstanding fees</div>
                    <div className="stat-value pnl-down">-{formatMoney(outstandingFees)}</div>
                    {clientCurrency.code !== 'USD' && (
                      <div className="u-fs-11_5_c-text-muted_mt-2">≈ -{formatCurrency(outstandingFees, clientCurrency.code)}</div>
                    )}
                  </div>
                )}
              </>
            )
          })()}
        </div>
      </div>
      </div>
  )
}
