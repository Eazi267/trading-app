import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TrendingUp, TrendingDown, Check, Lock, Unlock, CircleDot, Receipt } from 'lucide-react'
import { getTier } from '../../../../config/tiers.js'
import { clientPath } from '../../../../utils/adminLinks.js'
import { getFeeOwedAmount } from '../../../../context/AppContext.jsx'
import { DECLINE_REASONS, sessionSplit } from './queueModel.js'
import { CardActions } from './QueueCard.jsx'
import { WaitChip, DotMeter, DeclinePanel, money } from './parts.jsx'

function when(iso) {
  return iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
}

// One step of the track: Result -> Release fee -> Extra.
function Step({ state, icon: Icon, title, detail }) {
  return (
    <li className={'ny-step is-' + state}>
      <span className="ny-step-dot" aria-hidden="true">{state === 'done' ? <Check size={12} /> : <Icon size={12} />}</span>
      <span className="ny-step-txt"><b>{title}</b><small>{detail}</small></span>
    </li>
  )
}

// ONE card for a finished session: what it earned, what was paid, what is held above the payout limit, and the release
// fee that unlocks the held part, all in one place, so nobody has to open the client page to finish the job.
export default function SessionResultCard({ item, now, active, armed, busy, error, primary, declineOpen, onActivate, onApprove, onDecline, onToggleDecline, onChargeFee, onApproveOnly }) {
  const { session, settlement, release, fee, feePaid, feePayment } = item
  const split = sessionSplit(item)
  const tier = session ? getTier(session.tierId) : null
  const loss = split.result < 0 || (settlement && settlement.amount < 0)
  const [feeOpen, setFeeOpen] = useState(false)
  const [feeAmount, setFeeAmount] = useState('')
  const [feeNote, setFeeNote] = useState('')
  const [feeError, setFeeError] = useState('')
  const defaultNote = `Release fee for ${tier?.name || 'a'} session${session?.closedAt ? ' closed ' + when(session.closedAt) : ''}`

  const owed = fee ? getFeeOwedAmount(fee) : 0
  const settlementDone = !settlement // not pending any more -> already certified
  const parts = []
  if (settlement) parts.push({ id: 'settlement', label: `Decline result (${money(settlement.amount)})` })
  if (release) parts.push({ id: 'release', label: `Decline held extra (${money(release.amount)})` })

  async function submitFee(e) {
    e?.preventDefault?.()
    const raw = String(feeAmount).trim()
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) { setFeeError('Enter an amount above zero, with up to two decimals.'); return }
    setFeeError('')
    const r = await onChargeFee(Number(raw), (feeNote.trim() || defaultNote).slice(0, 200))
    if (r?.error) setFeeError(r.error)
    else { setFeeOpen(false); setFeeAmount(''); setFeeNote('') }
  }

  const canChargeFee = split.hasHeld && !fee && !!release

  return (
    <article
      className={`ny-card ny-t-session${active ? ' is-active' : ''}${armed ? ' is-armed' : ''}${item.ready ? '' : ' is-waiting'}`}
      data-qkey={item.key}
      data-testid="queue-card"
      onPointerDown={onActivate}
    >
      <div className="ny-main">
        <span className="ny-ic" aria-hidden="true">{loss ? <TrendingDown size={18} /> : <TrendingUp size={18} />}</span>
        <div className="ny-body">
          <div className="ny-title">
            <Link to={clientPath(item.userId, { tab: 'trading' })} className="ad-link ny-client">{item.userName}</Link>
            <b className="ny-type">Session result</b>
          </div>
          <div className="ny-chips">
            {tier && <span className="ny-chip">{tier.name}{session?.amount != null ? ` · ${money(session.amount)} committed` : ''}</span>}
            {session?.closedAt && <span className="ny-chip">closed {when(session.closedAt)}</span>}
            {split.hasHeld && <span className="ny-chip ny-chip-hold">Over the payout limit</span>}
            {[item.settlement, item.release].some((x) => Array.isArray(x?.details?.reopens) && x.details.reopens.length > 0) && <span className="ny-chip ny-chip-wait" title="A declined request that an admin put back for another decision">Reopened</span>}
            <WaitChip date={item.date} now={now} />
          </div>
        </div>
        <div className={'ny-amt mono ' + (loss ? 'is-loss' : 'is-gain')}>
          {split.result >= 0 ? '+' : ''}{money(split.result)}
          <small>result before the limit</small>
        </div>
      </div>

      {split.hasHeld && (
        <div className="ny-split">
          <DotMeter paid={split.paid} held={split.held} />
          <div className="ny-split-legend">
            <span><i className="is-paid" /> Paid out <b className="mono-inline">{money(split.paid)}</b></span>
            <span><i className="is-held" /> Held above the limit <b className="mono-inline">{money(split.held)}</b></span>
          </div>
          {session?.payoutRule && (
            <p className="ny-rule">Payout limit: {session.payoutRule}{session.maxPayout != null ? ` (at most ${money(session.maxPayout)} back in total)` : ''}</p>
          )}
        </div>
      )}

      {split.hasHeld && (
        <ol className="ny-steps" aria-label="Steps for this session">
          <Step
            state={settlementDone ? 'done' : 'current'}
            icon={CircleDot}
            title={settlementDone ? 'Result certified' : 'Certify the result'}
            detail={settlementDone ? 'Paid part is on the balance' : `${money(split.paid)} waiting for you`}
          />
          <Step
            state={feePaid ? 'done' : fee ? 'current' : 'todo'}
            icon={Receipt}
            title="Release fee"
            detail={feePaid ? `Paid ${money(fee.amount)}` : feePayment ? `Client sent ${money(feePayment.amount)}, review it` : fee ? `${money(owed)} owed, waiting for the client` : 'Not charged yet'}
          />
          <Step
            state={release && feePaid ? 'current' : 'todo'}
            icon={release && feePaid ? Unlock : Lock}
            title="Release the extra"
            detail={release && feePaid ? `${money(split.held)} ready to release` : `${money(split.held)} held until the fee is paid`}
          />
        </ol>
      )}

      {!split.hasHeld && (
        <dl className="ny-facts">
          <div className="ny-fact"><dt>Result</dt><dd>{loss ? 'Loss' : 'Profit'} of {money(Math.abs(split.paid))}, moves to the main balance when certified</dd></div>
        </dl>
      )}

      {!item.ready && item.waitingReason && <p className="ny-note ny-note-wait">{item.waitingReason}</p>}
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
            {canChargeFee && (
              <button type="button" className={'ny-btn ' + (primary ? 'ny-btn-ghost' : 'ny-btn-primary')} onClick={() => setFeeOpen((o) => !o)} aria-expanded={feeOpen}>
                <Receipt size={14} /> Charge release fee
              </button>
            )}
            {settlement && release && feePaid && (
              <button type="button" className="ny-btn ny-btn-ghost" disabled={busy} onClick={onApproveOnly}>Certify result only</button>
            )}
          </>
        }
      />

      {feeOpen && canChargeFee && (
        <form className="ny-panel ny-fee-form" onSubmit={submitFee}>
          <p className="ny-panel-title">
            This puts a fee on the client’s account, tied to this session. When they pay it and you approve the payment, the held {money(split.held)} can be released. Nothing is taken from their balance until they pay.
          </p>
          {feeError && <div className="form-error u-mb-10">{feeError}</div>}
          <div className="st-form">
            <label className="st-f">
              <span className="pg-label">Fee amount (USD)</span>
              <input className="pg-field" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
            </label>
            <label className="st-f">
              <span className="pg-label">Note the client will see</span>
              <input className="pg-field" type="text" maxLength={200} value={feeNote} placeholder={defaultNote} onChange={(e) => setFeeNote(e.target.value)} />
            </label>
          </div>
          <div className="ny-panel-actions">
            <button type="submit" className="ny-btn ny-btn-primary" disabled={busy}>Charge fee</button>
            <button type="button" className="ny-btn ny-btn-ghost" onClick={() => setFeeOpen(false)}>Cancel</button>
          </div>
        </form>
      )}

      {declineOpen && (
        <DeclinePanel
          reasons={[...(settlement ? DECLINE_REASONS.session_settlement : []), ...(release ? DECLINE_REASONS.capped_profit_release : [])]}
          parts={parts}
          busy={busy}
          onConfirm={(part, reason) => onDecline(part, reason)}
          onCancel={onToggleDecline}
        />
      )}
    </article>
  )
}
