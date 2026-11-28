import Modal from './Modal.jsx'
import { getTier } from '../config/tiers.js'

function money(n) {
  return Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}
function when(iso) {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'
}

// Read-only summary of ONE investment session. Every figure is taken
// from the session / order / transaction records — nothing is derived
// beyond display formatting. Used by Sessions.jsx (row click) and the
// notification deep link (?session=<id>).
export default function SessionDetailModal({ session, orders, transactions, onClose }) {
  if (!session) return null
  const tier = getTier(session.tierId)
  const cancelled = session.status === 'cancelled'
  const settlement = transactions.find((t) => t.sessionId === session.id && t.type === 'session_settlement')
  const trades = orders.filter((o) => o.sessionId === session.id)
  const capped = !cancelled && session.status === 'closed' && session.payout < session.rawPnl
  const rows = [
    ['Status', session.status.replace('_', ' ')],
    ['Committed', money(session.amount)],
    ['Started', when(session.startedAt)],
    ['Closed', when(session.closedAt)],
    ['Planned duration', session.durationDays ? `${session.durationDays} days` : '—'],
    ['Leverage', session.leverage ? `${session.leverage}×` : '—'],
  ]
  if (!cancelled && session.status === 'closed') {
    rows.push(['Result before cap', money(session.rawPnl)])
    rows.push(['Paid out', money(session.payout)])
    if (capped) rows.push(['Over tier cap, pending review', money(session.excessPending || session.rawPnl - session.payout)])
    rows.push(['Certification', settlement ? settlement.status : '—'])
  }
  return (
    <Modal open onClose={onClose} title={`${tier?.name || session.tierId} session`} description={cancelled ? 'Cancelled before it started — funds released.' : undefined}>
      <div className="sd-rows">
        {rows.map(([k, v]) => (
          <div key={k} className="sd-row"><span>{k}</span><b>{v}</b></div>
        ))}
      </div>
      <h4 className="sd-sub">Trades in this session</h4>
      {trades.length === 0 ? (
        <p className="sd-none">No trades recorded for this session.</p>
      ) : (
        <div className="sd-rows">
          {trades.map((o) => (
            <div key={o.id} className="sd-row">
              <span>{o.type === 'open_position' ? 'Opened' : 'Closed'} {o.symbol} {o.direction || ''} · {when(o.date)}</span>
              <b>{o.pnl != null ? money(o.pnl) : '—'}</b>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
