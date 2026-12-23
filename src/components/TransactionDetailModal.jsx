import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert, Send, Camera, Flag, KeyRound, ArrowDownToLine, ArrowUpFromLine, Receipt, Gift, Wrench, RotateCcw, TrendingUp } from 'lucide-react'
import Modal from './Modal.jsx'
import EvidenceImages, { forgetEvidence } from './EvidenceImages.jsx'
import ScreenshotUploader from './ScreenshotUploader.jsx'
import CopyButton from './CopyButton.jsx'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { METHOD_LABELS } from '../config/paymentMethods.js'
import { apiRequest } from '../api/client.js'
import { hasPermission } from '../config/adminTiers.js'
import { BonusLockStatus, LockPhrase } from './BonusOffers.jsx'
import SupportTag from './SupportTag.jsx'
import { isCreditTx, statusLabel, statusTone, coinLine, isLifecycle } from '../utils/txView.js'
import { TxTrack } from './TxProgress.jsx'
import { StatusMessagePanel, MarkSentPanel } from './TxAdminPanels.jsx'
import { useIdemKey } from '../utils/idemKey.js'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}
function formatDateTime(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
function formatType(type) {
  if (type === 'signup_bonus') return 'First-deposit bonus'
  if (type === 'adjustment') return 'Account adjustment'
  return type.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function HeroIcon({ type }) {
  if (type === 'deposit') return <ArrowDownToLine size={22} />
  if (type === 'withdrawal') return <ArrowUpFromLine size={22} />
  if (type === 'session_settlement' || type === 'capped_profit_release') return <TrendingUp size={22} />
  if (type === 'referral_bonus' || type === 'signup_bonus' || type === 'event_bonus') return <Gift size={22} />
  if (type === 'reversal') return <RotateCcw size={22} />
  if (type === 'adjustment') return <Wrench size={22} />
  return <Receipt size={22} />
}

// Shared by the client's own transaction views (Transactions.jsx,
// TransactionHistory.jsx) and the admin's (Transactions.jsx's
// AdminTransactionsView, AdminUserDetail.jsx) — one modal, one place
// the "which fields does an admin see that a client doesn't" line
// gets drawn, rather than three separate implementations drifting
// apart from each other on exactly the question this feature is
// about (data transparency).
export default function TransactionDetailModal({ transaction, isAdmin, onClose }) {
  const { appealTransaction, disputeTransaction, submitDepositProof, transactions, refreshTransactions, bonusLocks } = useApp()
  const { currentUser } = useAuth()
  const [appealNote, setAppealNote] = useState('')
  const [appealSent, setAppealSent] = useState(false)
  const [appealCaseId, setAppealCaseId] = useState(null)
  const [appealError, setAppealError] = useState('')
  const [disputing, setDisputing] = useState(false)
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeNote, setDisputeNote] = useState('')
  const [disputeError, setDisputeError] = useState('')
  const [disputeBusy, setDisputeBusy] = useState(false)
  const [disputeCaseId, setDisputeCaseId] = useState(null)
  const [proofShots, setProofShots] = useState([])
  const proofIdem = useIdemKey() // Stage 58: a double tap on Submit proof sends one request
  const [proofBusy, setProofBusy] = useState(false)
  const [proofError, setProofError] = useState('')
  const [submittingProof, setSubmittingProof] = useState(false)
  const [reversing, setReversing] = useState(false)
  const [reverseReason, setReverseReason] = useState('')
  const [reverseError, setReverseError] = useState('')
  const [reverseBusy, setReverseBusy] = useState(false)
  // Stage 61: take a declined request back to "waiting for review"
  const [reopening, setReopening] = useState(false)
  const [reopenReason, setReopenReason] = useState('')
  const [reopenError, setReopenError] = useState('')
  const [reopenBusy, setReopenBusy] = useState(false)

  if (!transaction) return null
  // the live copy from the app's list, so a status message or a "sent" mark shows up here right after it is saved
  const t = (transactions || []).find((x) => String(x.id) === String(transaction.id)) || transaction
  const wasCorrected = t.requestedAmount != null && t.requestedAmount !== t.amount
  const isOwner = !isAdmin && currentUser?.id === t.userId
  const canAppeal = isOwner && wasCorrected && !t.appealed
  const coin = coinLine(t, METHOD_LABELS)
  const showSign = ['deposit', 'withdrawal', 'signup_bonus', 'event_bonus', 'referral_bonus', 'session_settlement', 'capped_profit_release', 'fee_payment'].includes(t.type)
  const showSteps = isLifecycle(t)
  const canSubmitProof = isOwner && t.status === 'pending' && (t.type === 'deposit' || t.type === 'fee_payment') && !t.clientConfirmed

  async function handleDispute() {
    if (!disputeReason) return setDisputeError('Choose what is wrong first.')
    setDisputeBusy(true); setDisputeError('')
    const result = await disputeTransaction(t.id, disputeReason, disputeNote)
    setDisputeBusy(false)
    if (result.caseId) setDisputeCaseId(result.caseId) // sent now, or already open
    if (result.error && !result.caseId) return setDisputeError(result.error)
  }

  async function handleAppeal() {
    const result = await appealTransaction(t.id, appealNote)
    if (result.error) return setAppealError(result.error)
    setAppealError('')
    setAppealSent(true)
    setAppealCaseId(result.caseId)
  }

  // Admin: cancel the effect of a mistaken APPROVED deposit/withdrawal by
  // adding an offsetting reversal entry (the original is never edited).
  const alreadyReversed = (transactions || []).some((x) => x.type === 'reversal' && String(x.details?.reversesTransactionId) === String(t.id))
  const canReverse = isAdmin && hasPermission(currentUser, 'finance') && t.status === 'approved' && (t.type === 'deposit' || t.type === 'withdrawal') && !alreadyReversed

  async function handleReverse() {
    setReverseBusy(true)
    const result = await apiRequest(`/api/transactions/${t.id}/reverse`, { method: 'POST', body: { reason: reverseReason } })
    setReverseBusy(false)
    if (result.error) return setReverseError(result.error)
    await refreshTransactions()
    setReversing(false)
    setReverseReason('')
    onClose()
  }

  // Admin: a DECLINED request can be put back to "waiting for review" (declined by mistake). Nothing is edited behind
  // anyone's back: a reason is required, it is audited, the client is told, and the history stays on the request.
  // Stage 62: while a deposit, withdrawal or fee payment is waiting, finance admins can post the status line the client sees,
  // and (withdrawals) mark the payout as sent.
  const canManageFlow = isAdmin && hasPermission(currentUser, 'finance') && t.status === 'pending' && isLifecycle(t)
  const REOPENABLE = ['deposit', 'withdrawal', 'fee_payment', 'session_settlement', 'capped_profit_release']
  const canReopen = isAdmin && hasPermission(currentUser, 'finance') && t.status === 'rejected' && REOPENABLE.includes(t.type)
  const reopenHistory = Array.isArray(t.details?.reopens) ? t.details.reopens : []
  const REOPEN_QUICK = ['Declined by mistake', 'Checked again — it is fine', 'The client sent what was missing']

  async function handleReopen() {
    if (reopenBusy) return
    setReopenBusy(true); setReopenError('')
    try {
      const result = await apiRequest(`/api/transactions/${t.id}/reopen`, { method: 'POST', body: { reason: reopenReason } })
      if (result.error) return setReopenError(result.error)
      await refreshTransactions()
      setReopening(false)
      setReopenReason('')
      onClose()
    } finally {
      setReopenBusy(false)
    }
  }

  async function handleSubmitProof() {
    if (proofBusy) return
    setProofBusy(true)
    try {
      const result = await submitDepositProof(t.id, proofShots, proofIdem.keyFor({ id: t.id, sizes: proofShots.map((x) => x.length) }))
      forgetEvidence(t.id)
      if (result.error) return setProofError(result.error)
      proofIdem.done()
      setProofError('')
      setSubmittingProof(false)
    } finally {
      setProofBusy(false)
    }
  }

  return (
    <Modal open={!!transaction} onClose={onClose} title={formatType(t.type)}>
      <div style={{ padding: '0 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="bb-hero">
          <div className={'bb-hero-ico ' + (isCreditTx(t) ? 'in' : 'out')} aria-hidden="true"><HeroIcon type={t.type} /></div>
          <div className="bb-hero-label">{formatType(t.type)}{coin ? ` · ${coin}` : ''}</div>
          <div className="bb-hero-amount mono">{showSign ? (isCreditTx(t) ? '+' : '−') : ''}{formatMoney(t.amount)}</div>
          <span className={'status-pill bb-status bb-' + statusTone(t) + ' status-' + t.status}><i aria-hidden="true" />{statusLabel(t)}</span>
        </div>

        {showSteps && <TxTrack t={t} />}

        {t.recordedBySupport && (
          <div className="support-note" role="note">
            <KeyRound size={16} aria-hidden="true" />
            <div>
              <strong>Recorded by support{t.recordedByAdminName ? ` (${t.recordedByAdminName})` : ''}.</strong>{' '}
              {isOwner
                ? 'A support admin did this for you because support access is switched on in your Settings. If you did not agree to it, dispute it below.'
                : 'Done during an assisted visit, with the client\'s standing support access. A different admin must approve it.'}
              {isOwner && !disputeCaseId && !disputing && (
                <div><button type="button" className="tx-dispute-btn" onClick={() => { setDisputing(true); setDisputeReason('support_not_agreed') }}><Flag size={14} /> I did not agree to this</button></div>
              )}
            </div>
          </div>
        )}

        <div className="bb-card">
          <div className="bb-card-title">Details</div>
          <div className="bb-rows">
            {t.type === 'withdrawal' && t.withdrawalMethod && (
              <>
                <div className="bb-row"><span className="u-c-text-muted">Coin</span><span>{METHOD_LABELS[t.withdrawalMethod] || t.withdrawalMethod}</span></div>
                {t.withdrawalChain && <div className="bb-row"><span className="u-c-text-muted">Network</span><span>{t.withdrawalChain}</span></div>}
                {t.destinationAddress && (
                  <div className="bb-row">
                    <span className="u-c-text-muted">Withdrawal address</span>
                    <span className="bb-copy"><span className="bb-addr mono-inline">{t.destinationAddress}</span><CopyButton value={t.destinationAddress} label="Copy address" size={12} /></span>
                  </div>
                )}
                {t.sentReference && (
                  <div className="bb-row" data-testid="tx-payout-ref">
                    <span className="u-c-text-muted">Payout reference</span>
                    <span className="bb-copy"><span className="bb-addr mono-inline">{t.sentReference}</span><CopyButton value={t.sentReference} label="Copy payout reference" size={12} /></span>
                  </div>
                )}
              </>
            )}
            {(t.type === 'deposit' || t.type === 'fee_payment') && t.depositMethod && (
              <>
                <div className="bb-row"><span className="u-c-text-muted">Coin</span><span>{METHOD_LABELS[t.depositMethod] || t.depositMethod}</span></div>
                {t.depositChain && <div className="bb-row"><span className="u-c-text-muted">Network</span><span>{t.depositChain}</span></div>}
                {t.depositReference && (
                  <div className="bb-row">
                    <span className="u-c-text-muted">TxID / reference</span>
                    <span className="bb-copy"><span className="bb-addr mono-inline">{t.depositReference}</span><CopyButton value={t.depositReference} label="Copy reference" size={12} /></span>
                  </div>
                )}
              </>
            )}
            {(t.type === 'deposit' || t.type === 'fee_payment') && t.clientConfirmed && (
              <div className="bb-row" data-testid="tx-proof-row">
                <span className="u-c-text-muted">Proof</span>
                <span>{t.clientProofCount > 0 ? `${t.clientProofCount} screenshot${t.clientProofCount === 1 ? '' : 's'}` : 'Transaction ID'}{t.clientProofCount > 0 && t.depositReference ? ' + transaction ID' : ''}{t.clientConfirmedAt ? ` · ${formatDateTime(t.clientConfirmedAt)}` : ''}</span>
              </div>
            )}
            {t.type === 'fee_payment' && Array.isArray(t.feeAllocations) && t.feeAllocations.length > 0 && (
              <div className="bb-row" data-testid="tx-covers-row" style={{ alignItems: 'flex-start' }}>
                <span className="u-c-text-muted">Pays toward</span>
                <span style={{ display: 'grid', gap: 3, textAlign: 'right' }}>
                  {t.feeAllocations.map((a, i) => {
                    const fee = (transactions || []).find((x) => String(x.id) === String(a.feeId))
                    return <span key={i}>{(fee?.note || 'Fee') + (fee ? ` (${new Date(fee.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})` : '')}: {formatMoney(Number(a.amount))}</span>
                  })}
                  {t.spilloverAmount > 0 && <span>Over what was owed: {formatMoney(t.spilloverAmount)}</span>}
                </span>
              </div>
            )}
            <div className="bb-row">
              <span className="u-c-text-muted">Order No.</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="mono-inline" style={{ wordBreak: 'break-all', textAlign: 'right' }}>{t.ref || `#${t.id}`}</span>
                <CopyButton value={String(t.ref || t.id)} label="Copy transaction ID" size={12} />
              </span>
            </div>
            <div className="bb-row">
              <span className="u-c-text-muted">Time</span>
              <span>{formatDateTime(t.date)}</span>
            </div>
            {(t.type === 'signup_bonus' || t.type === 'event_bonus') && t.details?.percent != null && (
              <>
                {t.details.eventName && (
                  <div className="u-d-flex_jc-space-between_gap-12">
                    <span className="u-c-text-muted">Event</span>
                    <span className="u-ta-right">{t.details.eventName}</span>
                  </div>
                )}
                <div className="u-d-flex_jc-space-between_gap-12">
                  <span className="u-c-text-muted">Calculated</span>
                  <span className="u-ta-right">
                    {Number(t.details.percent)}% of the {formatMoney(Number(t.details.depositAmount))} deposit
                    {t.details.depositRef ? ` (${t.details.depositRef})` : ''}
                    {t.details.maxBonus != null ? `, capped at ${formatMoney(Number(t.details.maxBonus))}` : ''}
                  </span>
                </div>
                {t.details.lock && t.details.lock.type !== 'none' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                    <span className="u-c-text-muted">Withdrawal lock</span>
                    <span className="u-ta-right">
                      {(() => {
                        const live = isOwner ? bonusLocks.items.find((i) => i.transactionId === t.id) : null
                        return live ? <BonusLockStatus item={live} /> : <LockPhrase lock={t.details.lock} />
                      })()}
                    </span>
                  </div>
                )}
              </>
            )}
            {t.type === 'fee_payment' && (
              <div className="u-d-flex_jc-space-between">
                <span className="u-c-text-muted">Applied</span>
                <span className="u-ta-right">
                  {t.spilloverAmount > 0
                    ? `${formatMoney(t.amount - t.spilloverAmount)} to Fee Balance, ${formatMoney(t.spilloverAmount)} to main balance`
                    : 'Fully to Fee Balance'}
                </span>
              </div>
            )}
          </div>
        </div>

        {t.clientConfirmed && (
          <div className="u-xizpg3v">
            <div className="u-x51ltsl">
              {isOwner ? "You've marked this as sent" : 'Client marked this as sent'}
            </div>
            <div className="u-fs-13_c-text">
              {isOwner
                ? (t.status === 'pending' ? "Your proof has been submitted — your account manager will review it shortly." : "Your proof was submitted.")
                : (t.status === 'pending' ? 'Awaiting your review — check the proof below before approving or correcting.' : t.status === 'rejected' ? 'This request was declined. The proof they sent is kept below.' : 'The proof they sent is kept below.')}
            </div>
            {t.clientProofCount > 0 && (
              <div className="u-x1incfu">
                <EvidenceImages txId={t.id} kind="proof" alt="Proof" />
              </div>
            )}
          </div>
        )}

        {canSubmitProof && (
          <div className="u-xgh06us">
            {!submittingProof ? (
              <button className="tx-btn deposit" style={{ padding: '8px 16px', fontSize: 13 }} onClick={() => setSubmittingProof(true)}>
                <Camera size={14} /> I've completed this {t.type === 'fee_payment' ? 'payment' : 'deposit'}
              </button>
            ) : (
              <>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
                  Attach a screenshot showing the transfer went through — your account manager reviews it before approving.
                </div>
                <ScreenshotUploader label="Proof of payment" images={proofShots} onChange={setProofShots} />
                {proofError && <div className="form-error u-mt-8">{proofError}</div>}
                <button className="tx-btn deposit u-mt-10_p-8-16_fs-13" disabled={proofBusy} onClick={handleSubmitProof}>
                  Submit proof
                </button>
              </>
            )}
          </div>
        )}

        {wasCorrected && (
          <div className="u-xizpg3v">
            <div className="u-x51ltsl">Amount corrected</div>
            <div className="u-fs-13_c-text">
              You requested <strong>{formatMoney(t.requestedAmount)}</strong> — your account manager confirmed <strong>{formatMoney(t.amount)}</strong> actually arrived.
            </div>
            {t.correctionNote && <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>Note: {t.correctionNote}</div>}
            {t.correctionCount > 0 && (
              <div className="u-x1incfu">
                <EvidenceImages txId={t.id} kind="correction" alt="Evidence" />
              </div>
            )}

            {canAppeal && !appealSent && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--accent-dark)' }}>
                <textarea
                  value={appealNote}
                  onChange={(e) => setAppealNote(e.target.value)}
                  placeholder="Add anything support should know (optional)"
                  style={{ width: '100%', minHeight: 60, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, fontFamily: 'inherit', resize: 'none' }}
                />
                {appealError && <div className="form-error u-mt-8">{appealError}</div>}
                <button className="tx-btn withdraw" style={{ marginTop: 8, padding: '8px 16px', fontSize: 13 }} onClick={handleAppeal}>
                  <ShieldAlert size={14} /> Appeal this to support
                </button>
              </div>
            )}
            {t.appealed && (
              <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Send size={12} /> Appealed — support has been notified.
              </div>
            )}
            {appealSent && !t.appealed && (
              <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--success)' }}>
                Sent to support.{appealCaseId && <> <Link to={`/support?case=${appealCaseId}`} style={{ color: 'inherit', textDecoration: 'underline' }}>View case</Link></>}
              </div>
            )}
          </div>
        )}

        {isOwner && (
          <div className="tx-dispute">
            {disputeCaseId ? (
              <div style={{ fontSize: 13, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Send size={13} /> Sent to support.
                <Link to={`/support?case=${disputeCaseId}`} style={{ color: 'inherit', textDecoration: 'underline' }} onClick={onClose}>Open the case</Link>
              </div>
            ) : !disputing ? (
              <button type="button" className="tx-dispute-btn" onClick={() => setDisputing(true)}>
                <Flag size={14} /> Something wrong? Dispute this
              </button>
            ) : (
              <div className="tx-dispute-form">
                <div className="tx-dispute-title">What is wrong with this {t.type.replace(/_/g, ' ')}?</div>
                <div className="tx-dispute-reasons" role="radiogroup" aria-label="Problem">
                  {[...(t.recordedBySupport ? [['support_not_agreed', 'Support did this without my agreement']] : []), ['not_credited', 'Funds sent, not credited'], ['wrong_amount', 'Wrong amount'], ['rejected_wrongly', 'Rejected by mistake'], ['delayed', 'Taking too long'], ['not_mine', 'I do not recognise it'], ['other', 'Something else']].map(([id, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={disputeReason === id} className={'tx-dispute-chip' + (disputeReason === id ? ' on' : '')} onClick={() => setDisputeReason(id)}>{label}</button>
                  ))}
                </div>
                <textarea
                  value={disputeNote}
                  onChange={(e) => setDisputeNote(e.target.value)}
                  placeholder={disputeReason === 'other' ? 'Describe the problem' : 'Anything support should know (optional)'}
                  maxLength={2000}
                  className="tx-dispute-note"
                />
                {disputeError && <div className="form-error u-mt-8">{disputeError}</div>}
                <div className="tx-dispute-actions">
                  <button type="button" className="tx-btn" onClick={() => { setDisputing(false); setDisputeError('') }}>Cancel</button>
                  <button type="button" className="tx-btn deposit" disabled={disputeBusy} onClick={handleDispute}>{disputeBusy ? 'Sending…' : 'Send to support'}</button>
                </div>
                <div className="dz-muted" style={{ fontSize: 11.5, marginTop: 8 }}>This opens a support case with this transaction attached, so you will not need to explain which one.</div>
              </div>
            )}
          </div>
        )}

        {isAdmin && (
          <div className="u-xgh06us">
            <div className="u-x75p6vm">
              Admin only
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
              <div className="u-d-flex_jc-space-between">
                <span className="u-c-text-muted">Client user ID</span>
                <span className="mono-inline" >{t.userId}</span>
              </div>
              {t.reviewedByAdminName && (
                <div className="u-d-flex_jc-space-between">
                  <span className="u-c-text-muted">Reviewed by</span>
                  <span>{t.reviewedByAdminName}{t.reviewedAt ? ` · ${formatDateTime(t.reviewedAt)}` : ''}</span>
                </div>
              )}
              {t.appealed && (
                <div className="u-d-flex_jc-space-between">
                  <span className="u-c-text-muted">Appealed</span>
                  <span>{formatDateTime(t.appealedAt)}</span>
                </div>
              )}
              {alreadyReversed && (
                <div className="u-c-text-muted">This transaction has been reversed.</div>
              )}
              {reopenHistory.length > 0 && (
                <div className="u-c-text-muted" data-testid="reopen-history">
                  Reopened {reopenHistory.length === 1 ? 'once' : `${reopenHistory.length} times`}
                  {' — last by '}{reopenHistory[reopenHistory.length - 1].byName || 'an admin'}
                  {reopenHistory[reopenHistory.length - 1].at ? ` · ${formatDateTime(reopenHistory[reopenHistory.length - 1].at)}` : ''}
                  {reopenHistory[reopenHistory.length - 1].reason ? ` — “${reopenHistory[reopenHistory.length - 1].reason}”` : ''}
                </div>
              )}
            </div>
            {canManageFlow && (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }} data-testid="flow-panels">
                {t.type === 'withdrawal' && <MarkSentPanel key={'s' + t.id + (t.sentAt || '')} tx={t} />}
                <StatusMessagePanel key={'m' + t.id} tx={t} />
              </div>
            )}
            {canReopen && !reopening && (
              <button type="button" className="tx-btn" style={{ marginTop: 10, padding: '7px 12px', fontSize: 12.5 }} onClick={() => setReopening(true)}>
                Reopen this declined request…
              </button>
            )}
            {canReopen && reopening && (
              <div className="u-mt-10" data-testid="reopen-panel">
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                  This puts the request back to “waiting for review” so you can approve or decline it again. Nothing moves until it is approved. The reopen is recorded in the audit log and the client is told it is back under review.
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  {REOPEN_QUICK.map((q) => (
                    <button key={q} type="button" className="tx-btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setReopenReason(q)}>{q}</button>
                  ))}
                </div>
                <textarea rows={2} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="Reason (required, 5–500 characters)" aria-label="Reason for reopening" style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12.5, resize: 'vertical' }} />
                {reopenError && <div role="alert" style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 6 }}>{reopenError}</div>}
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="button" className="tx-btn" disabled={reopenBusy} onClick={handleReopen}>{reopenBusy ? 'Reopening…' : 'Confirm reopen'}</button>
                  <button type="button" className="tx-btn" disabled={reopenBusy} onClick={() => { setReopening(false); setReopenError('') }}>Cancel</button>
                </div>
              </div>
            )}
            {canReverse && !reversing && (
              <button type="button" className="tx-btn" style={{ marginTop: 10, padding: '7px 12px', fontSize: 12.5 }} onClick={() => setReversing(true)}>
                Reverse this {t.type}…
              </button>
            )}
            {canReverse && reversing && (
              <div className="u-mt-10">
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {t.type === 'deposit'
                    ? "This takes the deposited money back out of the client's balance (refused if they no longer have it available)."
                    : "This returns the withdrawn money to the client's balance."}{' '}
                  The original stays in the history; an offsetting entry is added and the client is notified.
                </div>
                <textarea rows={2} value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="Reason (required, 5–500 characters)" style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 12.5, resize: 'vertical' }} />
                {reverseError && <div role="alert" style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 6 }}>{reverseError}</div>}
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="button" className="tx-btn" disabled={reverseBusy} onClick={handleReverse}>{reverseBusy ? 'Reversing…' : 'Confirm reversal'}</button>
                  <button type="button" className="tx-btn" disabled={reverseBusy} onClick={() => { setReversing(false); setReverseError('') }}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
