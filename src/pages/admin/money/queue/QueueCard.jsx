import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpFromLine, Receipt, TrendingUp, Camera, ChevronDown, Check, X, TriangleAlert, MessageSquareText, Send } from 'lucide-react'
import ScreenshotUploader from '../../../../components/ScreenshotUploader.jsx'
import SupportTag from '../../../../components/SupportTag.jsx'
import { fetchEvidence, forgetEvidence } from '../../../../components/EvidenceImages.jsx'
import { useApp } from '../../../../context/AppContext.jsx'
import { METHOD_LABELS } from '../../../../config/paymentMethods.js'
import { clientPath } from '../../../../utils/adminLinks.js'
import { coinLine, isLifecycle } from '../../../../utils/txView.js'
import { TxLine } from '../../../../components/TxProgress.jsx'
import { StatusMessagePanel, MarkSentPanel } from '../../../../components/TxAdminPanels.jsx'
import { DECLINE_REASONS } from './queueModel.js'
import { Fact, WaitChip, ProofStrip, DeclinePanel, money } from './parts.jsx'

const TYPE_LABEL = { deposit: 'Deposit', withdrawal: 'Withdrawal', fee_payment: 'Fee payment', session_settlement: 'Session result', capped_profit_release: 'Held profit' }

export function TypeIcon({ type, size = 18 }) {
  if (type === 'deposit') return <ArrowDownToLine size={size} />
  if (type === 'withdrawal') return <ArrowUpFromLine size={size} />
  if (type === 'fee_payment') return <Receipt size={size} />
  return <TrendingUp size={size} />
}

// The buttons and the "press Enter again" bar shared by every card.
export function CardActions({ primary, busy, armed, onPrimary, onDecline, active, extra }) {
  return (
    <>
      {armed && (
        <div className="ny-armed" role="status">
          <b>Press Enter again to {primary?.verb || 'approve'}</b>
          {primary?.amountText ? <span> {primary.amountText}</span> : null}
          <span className="ny-armed-esc">Esc to cancel</span>
        </div>
      )}
      <div className="ny-actions">
        <div className="ny-actions-extra">{extra}</div>
        <button type="button" className="ny-btn ny-btn-ghost ny-decline-btn" disabled={busy} onClick={onDecline}>
          <X size={15} /> Decline {active && <kbd className="ny-kbd">D</kbd>}
        </button>
        {primary && (
          <button type="button" className="ny-btn ny-btn-primary" disabled={busy} onClick={onPrimary} aria-label={primary.aria || undefined}>
            <Check size={15} /> {busy ? 'Working…' : primary.label} {active && !busy && <kbd className="ny-kbd">↵</kbd>}
          </button>
        )}
      </div>
    </>
  )
}

export default function QueueCard({ item, now, active, armed, busy, error, primary, info, wallet, transactions, declineOpen, panel, onTogglePanel, onActivate, onApprove, onDecline, onToggleDecline, onViewTx }) {
  const { correctTransactionAmount } = useApp()
  const t = item.tx
  const [correcting, setCorrecting] = useState(false)
  const [draft, setDraft] = useState({ amount: '', screenshots: [], note: '' })
  const [correctError, setCorrectError] = useState('')
  const wasCorrected = t.requestedAmount != null && t.requestedAmount !== t.amount
  const canCorrect = t.type === 'deposit' || t.type === 'withdrawal'
  const isMoneyIn = t.type === 'deposit' || t.type === 'fee_payment'
  const coin = coinLine(t, METHOD_LABELS)
  const flow = isLifecycle(t)
  const sent = t.type === 'withdrawal' && !!t.sentAt

  async function startCorrecting() {
    setCorrecting(true); setCorrectError('')
    setDraft({ amount: t.amount, screenshots: [], note: t.correctionNote || '' })
    if (t.correctionCount > 0) {
      const ev = await fetchEvidence(t.id)
      setDraft((d) => ({ ...d, screenshots: ev.correction || [] }))
    }
  }
  async function saveCorrection() {
    const value = parseFloat(draft.amount)
    if (!value || value <= 0) { setCorrectError('Enter the amount that actually arrived.'); return }
    const r = await correctTransactionAmount(t.id, value, draft.screenshots, draft.note)
    forgetEvidence(t.id)
    if (r?.error) { setCorrectError(r.error); return }
    setCorrecting(false)
  }

  // fee payment: what the payment covers
  const covers = t.type === 'fee_payment' && Array.isArray(t.feeAllocations)
    ? t.feeAllocations.map((a) => ({ amount: Number(a.amount), fee: transactions.find((x) => String(x.id) === String(a.feeId)) }))
    : []

  const overBalance = t.type === 'withdrawal' && info?.clientWithdrawable != null && t.amount > info.clientWithdrawable + 0.005
  const chainMismatch = t.type === 'withdrawal' && wallet?.chain && t.withdrawalChain && wallet.chain !== t.withdrawalChain

  const offers = t.type === 'deposit' && Array.isArray(t.details?.bonusOffers) && t.details.bonusOffers.length > 0
    ? [...t.details.bonusOffers].sort((x, y) => Number(y.estimatedBonus) - Number(x.estimatedBonus) || (x.kind === 'first_deposit' ? -1 : 1))
    : []
  const offerLabel = (o) => `${o.kind === 'first_deposit' ? 'First-deposit bonus' : o.name} ${Number(o.percent)}%`

  return (
    <article
      className={`ny-card ny-t-${t.type}${active ? ' is-active' : ''}${armed ? ' is-armed' : ''}${item.ready ? '' : ' is-waiting'}`}
      data-qkey={item.key}
      data-testid="queue-card"
      onPointerDown={onActivate}
    >
      <div className="ny-main">
        <span className="ny-ic" aria-hidden="true"><TypeIcon type={t.type} /></span>
        <div className="ny-body">
          <div className="ny-title">
            <Link to={clientPath(t.userId, { tab: 'money', tx: t.id })} className="ad-link ny-client">{t.userName}</Link>
            <b className="ny-type">{TYPE_LABEL[t.type] || t.type}</b>
            {t.recordedBySupport && <SupportTag by={t.recordedByAdminName} plain />}
          </div>
          <div className="ny-chips">
            {isMoneyIn && (t.clientConfirmed
              ? <span className="ny-chip ny-chip-good">Proof sent</span>
              : <span className="ny-chip ny-chip-wait">No proof yet</span>)}
            {t.type === 'withdrawal' && (sent
              ? <span className="ny-chip ny-chip-good">Sent · processing</span>
              : <span className="ny-chip ny-chip-wait">Not sent yet</span>)}
            {coin && <span className="ny-chip">{coin}</span>}
            {Array.isArray(t.details?.reopens) && t.details.reopens.length > 0 && <span className="ny-chip ny-chip-wait" title="A declined request that an admin put back for another decision">Reopened</span>}
            <WaitChip date={t.date} now={now} />
          </div>
        </div>
        <div className="ny-amt mono">
          {money(t.amount)}
          {wasCorrected && <small>requested {money(t.requestedAmount)}</small>}
        </div>
        {flow && <TxLine t={t} className="ny-lc" />}
      </div>

      <dl className="ny-facts">
        {isMoneyIn && (
          <Fact label="Transaction ID" copy={t.depositReference || undefined}>{t.depositReference || <em className="ny-none">not given</em>}</Fact>
        )}
        {t.type === 'withdrawal' && (wallet?.address
          ? <Fact label="Send to" copy={wallet.address} copyLabel="Copy wallet address">{wallet.address}</Fact>
          : <Fact label="Send to">{t.withdrawalMethod === 'bank' ? 'Bank transfer — use the details on the client’s account' : <em className="ny-none">no wallet on file</em>}</Fact>)}
        {sent && t.sentReference && <Fact label="Payout reference" copy={t.sentReference} copyLabel="Copy payout reference">{t.sentReference}</Fact>}
        {t.type === 'withdrawal' && info?.clientWithdrawable != null && (
          <Fact label="Can withdraw now">{money(info.clientWithdrawable)}{info.clientLocked > 0 ? <small className="ny-sub"> + {money(info.clientLocked)} locked bonus</small> : null}</Fact>
        )}
        {covers.length > 0 && (
          <Fact label="This payment covers">
            <span className="ny-covers">
              {covers.map((c, i) => <span key={i}>{c.fee?.note || 'Fee'} <b className="mono-inline">{money(c.amount)}</b></span>)}
              {t.spilloverAmount > 0 && <span>Left over, added to the balance <b className="mono-inline">{money(t.spilloverAmount)}</b></span>}
            </span>
          </Fact>
        )}
        {t.type === 'deposit' && t.verificationStatus === 'unavailable' && <Fact label="Blockchain check"><span className="ny-sub">not connected, review by hand</span></Fact>}
      </dl>

      {(overBalance || chainMismatch) && (
        <div className="ny-warn" role="note">
          <TriangleAlert size={14} />
          <span>
            {overBalance && <>This is more than the client can withdraw right now ({money(info.clientWithdrawable)}). Approving will be refused. </>}
            {chainMismatch && <>Requested network {t.withdrawalChain} differs from the bound wallet’s network ({wallet.chain}).</>}
          </span>
        </div>
      )}
      {offers.length > 0 && (
        <p className="ny-note">
          Bonus on approval: {offerLabel(offers[0])}, about {money(Number(offers[0].estimatedBonus))}, worked out on the amount you confirm.
          {offers.length > 1 && ` Also eligible: ${offers.slice(1).map((o) => `${offerLabel(o)} (about ${money(Number(o.estimatedBonus))})`).join(', ')}. Only the larger is paid.`}
        </p>
      )}
      {wasCorrected && (
        <p className="ny-note">Requested {money(t.requestedAmount)} → confirmed {money(t.amount)}{t.correctionCount > 0 ? ` · ${t.correctionCount} screenshot${t.correctionCount === 1 ? '' : 's'}` : ''}</p>
      )}
      {!item.ready && item.waitingReason && <p className="ny-note ny-note-wait">{item.waitingReason}</p>}

      <ProofStrip txId={t.id} count={t.clientConfirmed ? t.clientProofCount : 0} />

      {error && <div className="form-error ny-error" role="alert">{error}</div>}

      <CardActions
        primary={primary}
        busy={busy}
        armed={armed}
        active={active}
        onPrimary={onApprove}
        onDecline={onToggleDecline}
        extra={
          <>
            {canCorrect && (
              <button type="button" className="ny-btn ny-btn-ghost" onClick={() => (correcting ? setCorrecting(false) : startCorrecting())} aria-expanded={correcting}>
                <Camera size={14} /> {wasCorrected ? 'Edit correction' : 'Correct amount'}
                <ChevronDown size={12} className={correcting ? 'is-up' : ''} />
              </button>
            )}
            {flow && (
              <button type="button" className="ny-btn ny-btn-ghost" onClick={() => onTogglePanel('status')} aria-expanded={panel === 'status'}>
                <MessageSquareText size={14} /> Status message{t.progress ? ' ✓' : ''}
              </button>
            )}
            {t.type === 'withdrawal' && (
              <button type="button" className="ny-btn ny-btn-ghost" onClick={() => onTogglePanel('sent')} aria-expanded={panel === 'sent'}>
                <Send size={14} /> {sent ? 'Sent details' : 'Mark as sent…'}
              </button>
            )}
            <button type="button" className="ny-link" onClick={() => onViewTx(t)}>Details</button>
          </>
        }
      />

      {panel === 'status' && flow && <div className="ny-panel"><StatusMessagePanel key={'m' + t.id} tx={t} /></div>}
      {panel === 'sent' && t.type === 'withdrawal' && <div className="ny-panel"><MarkSentPanel key={'s' + t.id + (t.sentAt || '')} tx={t} onDone={() => onTogglePanel('sent', false)} /></div>}

      {declineOpen && (
        <DeclinePanel
          reasons={DECLINE_REASONS[t.type] || []}
          parts={[{ id: 'tx', label: 'Decline request' }]}
          busy={busy}
          onConfirm={(part, reason) => onDecline(part, reason)}
          onCancel={onToggleDecline}
        />
      )}

      {correcting && (
        <div className="ny-panel ny-correct">
          <p className="ny-panel-title">Fix this before approving if the client sent more or less than they requested. The amount below is what actually lands on their balance, not what they typed.</p>
          {correctError && <div className="form-error u-mb-10">{correctError}</div>}
          <div className="st-form">
            <label className="st-f">
              <span className="pg-label">Actual amount received (USD)</span>
              <input className="pg-field" type="number" inputMode="decimal" step="0.01" value={draft.amount} onChange={(e) => setDraft((d) => ({ ...d, amount: e.target.value }))} />
            </label>
            <label className="st-f">
              <span className="pg-label">Note (optional)</span>
              <input className="pg-field" type="text" value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} placeholder="e.g. network fee deducted" />
            </label>
          </div>
          <ScreenshotUploader label="Evidence (transaction hash, wallet balance, bank receipt, etc.)" images={draft.screenshots} onChange={(screenshots) => setDraft((d) => ({ ...d, screenshots }))} />
          <button type="button" className="ny-btn ny-btn-primary" onClick={saveCorrection}>Save correction</button>
        </div>
      )}
    </article>
  )
}
