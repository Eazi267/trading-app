import { METHOD_LABELS } from '../../../../config/paymentMethods.js'
import { Wallet } from 'lucide-react'
import { formatDate } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function WithdrawalWalletSection({ canSupport, sec, targetUser, unbindWallet, userId }) {
  return (
    <div className={sec('account')}>
      {canSupport && (
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Withdrawal wallet</h3></div>
        <div className="u-p-16-20">
          {targetUser.boundWallet ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', marginBottom: 12 }}>
                <div className="icon-badge"><Wallet size={16} /></div>
                <div className="u-minw-0">
                  <div className="u-fs-13_fw-600">
                    {METHOD_LABELS[targetUser.boundWallet.method] || targetUser.boundWallet.method}
                    {targetUser.boundWallet.chain ? ` · ${targetUser.boundWallet.chain}` : ''}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', wordBreak: 'break-all' }}>{targetUser.boundWallet.address}</div>
                  <div className="u-fs-11_c-text-muted_mt-2">Bound {formatDate(targetUser.boundWallet.boundAt)}</div>
                </div>
              </div>
              <button className="tx-btn withdraw u-p-8-14_fs-13" onClick={() => unbindWallet(userId)}>
                Unbind wallet
              </button>
            </>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>No wallet bound yet — the client will be asked to bind one before their first crypto withdrawal.</p>
          )}
        </div>
      </div>
      )}
      </div>
  )
}
