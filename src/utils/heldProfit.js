// Stage 61: where the extra profit above a tier's payout limit stands, for ONE session, in the client's words.
// It reads only real records: the session, its "held extra" transaction and the release fee tied to it.
import { getFeeOwedAmount } from '../context/AppContext.jsx'

export function heldProfitState(session, transactions) {
  if (!session || session.status !== 'closed' || !(session.payout < session.rawPnl)) return null
  const release = transactions.find((t) => t.type === 'capped_profit_release' && String(t.sessionId) === String(session.id)) || null
  const fees = transactions.filter((t) => t.type === 'fee' && String(t.linkedSessionId) === String(session.id) && t.feeStatus !== 'waived')
  const fee = fees.find((f) => f.feeStatus === 'paid') || fees.find((f) => f.feeStatus === 'outstanding') || null
  const held = release ? Number(release.amount) : Number(session.excessPending || session.rawPnl - session.payout)
  let state = 'needs_fee'
  if (release?.status === 'approved') state = 'released'
  else if (release?.status === 'rejected') state = 'declined'
  else if (fee?.feeStatus === 'paid') state = 'fee_paid'
  else if (fee) state = 'fee_owed'
  return { state, held, paid: Number(session.payout), result: Number(session.rawPnl), fee, owed: fee ? getFeeOwedAmount(fee) : 0 }
}

// The one sentence that says where it stands. `tr` is the page's translate function, `money` formats an amount.
export function heldMessage(h, tr, money) {
  if (!h) return ''
  const fill = (text, vars) => Object.entries(vars).reduce((out, [k, v]) => out.replace(`{${k}}`, v), text)
  return {
    released: fill(tr('The extra {amount} was released to your balance.'), { amount: money(h.held) }),
    declined: fill(tr('The extra {amount} was not released.'), { amount: money(h.held) }),
    fee_paid: fill(tr('Release fee paid. The extra {amount} is waiting for final review.'), { amount: money(h.held) }),
    fee_owed: fill(tr('Pay the {fee} release fee to release your extra {amount}.'), { fee: money(h.owed), amount: money(h.held) }),
    needs_fee: fill(tr('{amount} is held. Our team will set a release fee and let you know here.'), { amount: money(h.held) })
  }[h.state]
}
