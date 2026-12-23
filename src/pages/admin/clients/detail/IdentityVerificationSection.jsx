import KycImage from '../../../../components/KycImage.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { docLabel } from '../../../../config/kycDocs.js'
import { formatDate } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function IdentityVerificationSection({ canFinance, kycRejectReason, reviewKycSubmission, sec, setKycRejectReason, setKycRequired, settings, targetUser, userId }) {
  return (
    <div className={sec('account')}>
      {canFinance && (
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Identity verification</h3></div>
        <div className="u-p-16-20">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid var(--border)', justifyContent: 'space-between' }}>
              <span>
                <strong className="u-fs-13_5">Require verification for this client</strong>
                <div className="u-fs-12_c-text-muted">
                  {settings.kycEnabled
                    ? 'Verification is already required sitewide — this only matters if that gets turned off later.'
                    : 'Verification is off sitewide, but this client specifically will still be required to verify before withdrawing.'}
                </div>
              </span>
              <ToggleSwitch checked={!!targetUser?.kycRequired} onChange={(val) => setKycRequired(userId, val)} />
            </div>

            {!targetUser?.kyc ? (
              <p className="u-fs-12_5_c-text-muted_m-0">No document submitted yet.</p>
            ) : (
              <>
                <div className="u-xy4ecj4">
                  <span className={'status-pill status-' + (targetUser.kyc.status === 'verified' ? 'approved' : targetUser.kyc.status === 'rejected' ? 'rejected' : 'pending')}>
                    {targetUser.kyc.status}
                  </span>
                  <span className="u-fs-12_5_c-text-muted">
                    {docLabel(targetUser.kyc.documentType)} · submitted {formatDate(targetUser.kyc.submittedAt)}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                  <div>
                    <div className="u-fs-11_c-text-muted_mb-4">Front</div>
                    <KycImage demo={!!targetUser.isDemoGenerated} userId={targetUser.id} slot="front" alt="Document front" style={{ width: 200, borderRadius: 8, border: '1px solid var(--border)' }} />
                  </div>
                  {targetUser.kyc.hasBackImage && (
                    <div>
                      <div className="u-fs-11_c-text-muted_mb-4">Back</div>
                      <KycImage demo={!!targetUser.isDemoGenerated} userId={targetUser.id} slot="back" alt="Document back" style={{ width: 200, borderRadius: 8, border: '1px solid var(--border)' }} />
                    </div>
                  )}
                </div>

                {targetUser.kyc.status === 'pending' ? (
                  <div className="u-x1qrtux">
                    <button className="tx-btn deposit u-p-8-14_fs-13" onClick={() => reviewKycSubmission(userId, true)}>
                      Approve
                    </button>
                    <input
                      type="text"
                      value={kycRejectReason}
                      onChange={(e) => setKycRejectReason(e.target.value)}
                      placeholder="Reason for rejection" className="u-x1m9ly0"
                    />
                    <button
                      className="tx-btn withdraw u-p-8-14_fs-13"
                      onClick={async () => { const r = await reviewKycSubmission(userId, false, kycRejectReason); if (!r.error) setKycRejectReason('') }}
                    >
                      Reject
                    </button>
                  </div>
                ) : targetUser.kyc.status === 'rejected' ? (
                  <p className="u-fs-12_5_c-danger_m-0">Rejected — reason given: {targetUser.kyc.reviewNote}</p>
                ) : (
                  <p className="u-fs-12_5_c-success_m-0">Verified by {targetUser.kyc.reviewedByName} on {formatDate(targetUser.kyc.reviewedAt)}</p>
                )}
              </>
            )}
          </div>
        </div>
      )}
      </div>
  )
}
