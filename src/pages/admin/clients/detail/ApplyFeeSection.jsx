import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { formatDate, formatMoney } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function ApplyFeeSection({ canFinance, feeAmount, feeDiscountAmount, feeDiscountEnabled, feeDiscountHours, feeError, feeLinkedSessionId, feeNote, handleApplyFee, isSessionUnlocked, sec, setFeeAmount, setFeeDiscountAmount, setFeeDiscountEnabled, setFeeDiscountHours, setFeeLinkedSessionId, setFeeNote, transactions, userSessions }) {
  return (
    <div className={sec('money')}>
      {canFinance && (
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Apply a fee</h3></div>
        {feeError && <div className="form-error u-m-16-20-0">{feeError}</div>}
        <div style={{ padding: '16px 20px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="number"
            value={feeAmount}
            onChange={(e) => setFeeAmount(e.target.value)}
            placeholder="Fee amount (USD)" className="u-xl3lk3h"
          />
          <input
            type="text"
            value={feeNote}
            onChange={(e) => setFeeNote(e.target.value)}
            placeholder="Reason (optional)"
            style={{ flex: 1, minWidth: 180, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
          />
          <button className="tx-btn withdraw u-p-8-14_fs-13" onClick={handleApplyFee}>
            Charge fee
          </button>
        </div>
        {(() => {
          const lockedCappedSessions = userSessions.filter((s) =>
            s.status === 'closed' &&
            transactions.some((t) => t.type === 'capped_profit_release' && t.sessionId === s.id && t.status === 'pending') &&
            !isSessionUnlocked(s.id)
          )
          if (lockedCappedSessions.length === 0) return null
          return (
            <div style={{ padding: '0 20px 14px' }}>
              <label className="u-fs-12_5_c-text-muted">
                Link to a capped session (optional — required to unlock its extra profit above the tier cap)
                <select
                  value={feeLinkedSessionId}
                  onChange={(e) => setFeeLinkedSessionId(e.target.value)}
                  style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
                >
                  <option value="">No link — general fee</option>
                  {lockedCappedSessions.map((s) => {
                    const excess = transactions.find((t) => t.type === 'capped_profit_release' && t.sessionId === s.id && t.status === 'pending')
                    return (
                      <option key={s.id} value={s.id}>
                        Session from {formatDate(s.closedAt)} — {formatMoney(excess?.amount || 0)} locked above cap
                      </option>
                    )
                  })}
                </select>
              </label>
            </div>
          )
        })()}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 20px 12px', fontSize: 13, justifyContent: 'space-between' }}>
          <span>Add a temporary discount</span>
          <ToggleSwitch checked={feeDiscountEnabled} onChange={setFeeDiscountEnabled} />
        </div>
        {feeDiscountEnabled && (
          <div style={{ padding: '0 20px 16px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="number"
              value={feeDiscountAmount}
              onChange={(e) => setFeeDiscountAmount(e.target.value)}
              placeholder="Discount amount (USD)"
              />
            <input
              type="number"
              value={feeDiscountHours}
              onChange={(e) => setFeeDiscountHours(e.target.value)}
              placeholder="Lasts (hours)"
              style={{ width: 140, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}
            />
          </div>
        )}
        <p className="u-fs-12_c-text-muted_p-0-20-16">
          Recorded immediately as an outstanding invoice in this client's Transaction History, but it does not deduct from their balance yet. It only debits once the client deposits that exact amount and you approve it — that's what actually settles the fee. A discount only lowers what's owed for the set number of hours; after that it reverts to the full amount automatically, no separate step needed.
        </p>
      </div>
      )}
      </div>
  )
}
