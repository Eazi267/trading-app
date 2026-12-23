import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import CollapsiblePanel from '../../../../components/CollapsiblePanel.jsx'
import CopyButton from '../../../../components/CopyButton.jsx'
import { METHOD_LABELS } from '../../../../config/paymentMethods.js'
import { formatDate, formatMoney } from './helpers.js'
import SupportTag from '../../../../components/SupportTag.jsx'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function TransactionHistorySection({ deleteError, deleteReason, deletingTxId, handleDeleteTransaction, sec, setDeleteError, setDeleteReason, setDeletingTxId, setViewingTx, transactionsShowMore, userTransactions }) {
  return (
    <div className={sec('money')}>
      <CollapsiblePanel title="Deposit / withdrawal history" count={userTransactions.length} style={{ marginTop: 16 }}>
        {deleteError && <div className="form-error u-m-0-20-16">{deleteError}</div>}
        {userTransactions.length === 0 ? (
          <div className="empty-state"><p>No requests yet.</p></div>
        ) : (
          <div className="u-p-16">
            {userTransactions.slice(0, transactionsShowMore.limit).map((t) => {
              const wasCorrected = t.requestedAmount != null && t.requestedAmount !== t.amount
              return (
                <div key={t.id} className="entity-card">
                  <div className="icon-badge">{t.type === 'withdrawal' ? <ArrowUpFromLine size={17} /> : <ArrowDownToLine size={17} />}</div>
                  <div className="entity-card-body">
                    <div className="entity-card-title u-tt-capitalize">{t.type.replace('_', ' ')} · {formatMoney(t.amount)}</div>
                    <div className="entity-card-meta">
                      <span>{formatDate(t.date)}</span>
                      {t.type === 'withdrawal' && t.withdrawalMethod && (
                        <span>{METHOD_LABELS[t.withdrawalMethod] || t.withdrawalMethod}{t.withdrawalChain ? ` (${t.withdrawalChain})` : ''}{t.destinationAddress ? ` → ${t.destinationAddress}` : ''}{t.destinationAddress && <CopyButton value={t.destinationAddress} label="Copy address" size={12} style={{ marginLeft: 4 }} />}</span>
                      )}
                      {(t.type === 'deposit' || t.type === 'fee_payment') && t.depositMethod && (
                        <span>via {METHOD_LABELS[t.depositMethod] || t.depositMethod}{t.depositChain ? ` (${t.depositChain})` : ''}{t.depositReference ? ` · ${t.depositReference}` : ''}</span>
                      )}
                      {wasCorrected && (
                        <span className="u-c-accent-bright">requested {formatMoney(t.requestedAmount)}</span>
                      )}
                      {t.recordedBySupport && <SupportTag by={t.recordedByAdminName} plain />}
                      <span className={'status-pill status-' + t.status}>{t.status}</span>
                    </div>
                  </div>
                {deletingTxId === t.id ? (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: 'none' }}>
                    <input
                      type="text"
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                      placeholder="Reason (required)"
                      style={{ width: 150, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12 }}
                    />
                    <button className="tx-btn withdraw u-p-6-10_fs-12" onClick={() => handleDeleteTransaction(t.id)}>
                      Confirm
                    </button>
                    <button
                      className="tx-btn"
                      style={{ padding: '6px 10px', fontSize: 12, background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
                      onClick={() => { setDeletingTxId(null); setDeleteReason(''); setDeleteError('') }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
                    <button
                      className="tx-btn u-p-6-10_fs-12"
                      onClick={() => setViewingTx(t)}
                    >
                      View
                    </button>
                    {/* Delete removed on purpose: money records are never deleted. Use Reverse in the transaction's View window. */}
                  </div>
                )}
              </div>
              )
            })}
          </div>
        )}
        {transactionsShowMore.hasMore && (
          <div className="u-p-0-20-16">
            <button className="tx-btn u-p-7-14_fs-12_5" onClick={transactionsShowMore.showMore}>
              Show more ({userTransactions.length - transactionsShowMore.limit} remaining)
            </button>
          </div>
        )}
        <p style={{ fontSize: 12, color: 'var(--text-muted)', padding: '12px 20px 16px' }}>
          Deleting is for fixing genuine data errors — like a leftover duplicate from a bug — not for changing
          real results. Every deletion requires a reason and is kept in a permanent audit log even after the
          record itself is gone.
        </p>
      </CollapsiblePanel>
      </div>
  )
}
