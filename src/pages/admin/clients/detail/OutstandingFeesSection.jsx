import { Receipt } from 'lucide-react'
import { getFeeOwedAmount } from '../../../../context/AppContext.jsx'
import { formatDate, formatMoney, formatTimeLeft } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function OutstandingFeesSection({ canFinance, discountingFeeId, existingDiscountAmount, existingDiscountError, existingDiscountHours, getOutstandingFees, handleApplyDiscountToExisting, sec, setDiscountingFeeId, setExistingDiscountAmount, setExistingDiscountError, setExistingDiscountHours, userId }) {
  return (
    <div className={sec('money')}>
      {canFinance && getOutstandingFees(userId).length > 0 && (
        <div className="panel u-mb-16_border-color-danger">
          <div className="panel-head">
            <h3>Outstanding fees ({getOutstandingFees(userId).length})</h3>
            <span className="status-pill status-rejected">Withdrawals locked</span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', padding: '0 20px', marginTop: -6, marginBottom: 12 }}>
            This client can't withdraw until every fee below is fully paid through their Fee Balance.
          </p>
          {existingDiscountError && <div className="form-error u-m-0-20-16">{existingDiscountError}</div>}
          <div className="stagger-in u-p-16">
            {getOutstandingFees(userId).map((fee) => {
              const owed = getFeeOwedAmount(fee)
              const discounted = owed < fee.amount
              return (
                <div key={fee.id} className="entity-card entity-card-accent-loss" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div className="icon-badge"><Receipt size={17} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title">{fee.note || 'Fee'}</div>
                    <div className="entity-card-meta"><span>{formatDate(fee.date)}</span></div>
                    <div className="u-mt-10">
                      {discountingFeeId === fee.id ? (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <input
                            type="number"
                            value={existingDiscountAmount}
                            onChange={(e) => setExistingDiscountAmount(e.target.value)}
                            placeholder="Amount off"
                            style={{ width: 100, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12 }}
                          />
                          <input
                            type="number"
                            value={existingDiscountHours}
                            onChange={(e) => setExistingDiscountHours(e.target.value)}
                            placeholder="Hours"
                            style={{ width: 80, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12 }}
                          />
                          <button className="tx-btn deposit u-p-6-10_fs-12" onClick={() => handleApplyDiscountToExisting(fee.id)}>
                            Apply
                          </button>
                        </div>
                      ) : (
                        <button
                          className="tx-btn withdraw u-p-6-10_fs-12"
                          onClick={() => { setDiscountingFeeId(fee.id); setExistingDiscountError('') }}
                        >
                          {discounted ? 'Update discount' : 'Add discount'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="u-ta-right">
                    <div className="pnl-down mono-inline u-fs-15_fw-600">
                      {discounted && <span className="u-x1hnikr">{formatMoney(fee.amount)}</span>}
                      {formatMoney(owed)}
                    </div>
                    {discounted && fee.discountExpiresAt && (
                      <div style={{ fontSize: 11, color: 'var(--accent-bright)', marginTop: 2 }}>{formatTimeLeft(fee.discountExpiresAt)}</div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
      </div>
  )
}
