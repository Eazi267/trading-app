import { Link } from 'react-router-dom'
import { Receipt, Tag } from 'lucide-react'
import Modal from './Modal.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { getFeeOwedAmount } from '../context/AppContext.jsx'

function money(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}
function day(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Stage 59: what opens when a client taps "Fee balance" on the Balance page.
// Stage 62: "Pay this fee" no longer creates a payment request by itself (Stage 60 did, for the whole amount). It sends the client to the
// deposit section in fee mode, where they choose the amount (one tap for the full amount owed), pick coin and network, and confirm in a
// dialog. Only that confirmation creates the pending request, and an admin still has to approve it before anything is cleared.
export default function FeeBalanceSheet({ open, onClose, fees, totalOwed, hasPendingPayment, pendingPayment, timeLeftOf, onContinue }) {
  const { t: tr } = useLanguage()

  return (
    <Modal open={open} onClose={onClose} title={tr('Fee balance')} description={tr('Fees are separate from your main balance. You cannot withdraw until every fee is paid in full.')}>
      <div className="fbs" data-testid="fee-sheet">
        <div className="fbs-total">
          <span>{tr('Total owed')}</span>
          <b className="mono pnl-down">-{money(totalOwed)}</b>
        </div>
        <div className="fbs-list">
          {fees.map((fee) => {
            const owed = getFeeOwedAmount(fee)
            const left = fee.discountExpiresAt ? timeLeftOf(fee.discountExpiresAt) : null
            return (
              <div key={fee.id} className="fbs-row">
                <div className="icon-badge"><Receipt size={16} /></div>
                <div className="fbs-main">
                  <div className="fbs-title">{fee.note || tr('Fee')}</div>
                  <div className="fbs-meta">{day(fee.date)}{fee.amountPaid > 0 ? ` · ${money(fee.amountPaid)} ${tr('already paid')}` : ''}</div>
                  {left && <div className="fbs-disc"><Tag size={11} /> {tr('Discount')} — {left}</div>}
                </div>
                <b className="mono pnl-down fbs-amt">-{money(owed)}</b>
              </div>
            )
          })}
        </div>
        {hasPendingPayment && <p className="fbs-note" role="status">{pendingPayment && !pendingPayment.clientConfirmed ? tr('Your fee payment is waiting for your proof.') : tr('Your fee payment is waiting for approval.')}</p>}
        {hasPendingPayment && pendingPayment && !pendingPayment.clientConfirmed && (
          <Link className="btn-primary fbs-pay fbs-proof" to={`/deposit-proof/${pendingPayment.id}`} data-testid="fee-add-proof">{tr('Send it and add proof')}</Link>
        )}

        {!(hasPendingPayment && pendingPayment && !pendingPayment.clientConfirmed) && (
          <button type="button" className="btn-primary fbs-pay" disabled={hasPendingPayment} onClick={onContinue} data-testid="fee-pay">
            {hasPendingPayment ? tr('Awaiting approval') : tr('Pay this fee')}
          </button>
        )}
        {!hasPendingPayment && (
          <p className="fbs-fine">{tr('You will choose the amount and how you are sending it on the deposit page, and confirm before anything is requested. It needs admin approval, like any deposit, before it clears anything.')}</p>
        )}
      </div>
    </Modal>
  )
}
