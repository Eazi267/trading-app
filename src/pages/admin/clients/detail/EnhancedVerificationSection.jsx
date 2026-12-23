import KycImage from '../../../../components/KycImage.jsx'
import { formatDate } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function EnhancedVerificationSection({ canFinance, enhancedRejectReason, reviewEnhancedKyc, sec, setEnhancedRejectReason, targetUser, userId }) {
  return (
    <div className={sec('account')}>
      {canFinance && targetUser?.kycEnhanced && (
        <div className="panel u-mb-16">
          <div className="panel-head"><h3>Enhanced verification (proof of address)</h3></div>
          <div className="u-p-16-20">
            <div className="u-xy4ecj4">
              <span className={'status-pill status-' + (targetUser.kycEnhanced.status === 'verified' ? 'approved' : targetUser.kycEnhanced.status === 'rejected' ? 'rejected' : 'pending')}>
                {targetUser.kycEnhanced.status}
              </span>
              <span className="u-fs-12_5_c-text-muted">
                submitted {formatDate(targetUser.kycEnhanced.submittedAt)}
              </span>
            </div>

            <KycImage userId={targetUser.id} slot="enhanced" alt="Proof of address" style={{ width: 200, borderRadius: 8, border: '1px solid var(--border)', marginBottom: 14, display: 'block' }} />

            {targetUser.kycEnhanced.status === 'pending' ? (
              <div className="u-x1qrtux">
                <button className="tx-btn deposit u-p-8-14_fs-13" onClick={() => reviewEnhancedKyc(userId, true)}>
                  Approve
                </button>
                <input
                  type="text"
                  value={enhancedRejectReason}
                  onChange={(e) => setEnhancedRejectReason(e.target.value)}
                  placeholder="Reason for rejection" className="u-x1m9ly0"
                />
                <button
                  className="tx-btn withdraw u-p-8-14_fs-13"
                  onClick={async () => { const r = await reviewEnhancedKyc(userId, false, enhancedRejectReason); if (!r.error) setEnhancedRejectReason('') }}
                >
                  Reject
                </button>
              </div>
            ) : targetUser.kycEnhanced.status === 'rejected' ? (
              <p className="u-fs-12_5_c-danger_m-0">Rejected — reason given: {targetUser.kycEnhanced.reviewNote}</p>
            ) : (
              <p className="u-fs-12_5_c-success_m-0">Verified by {targetUser.kycEnhanced.reviewedByName}</p>
            )}
          </div>
        </div>
      )}
      </div>
  )
}
