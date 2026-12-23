import { useState } from 'react'
import { Send, Undo2 } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { apiRequest } from '../api/client.js'
import { STATUS_PRESETS } from '../config/txStatusPresets.js'
import { TxMessage } from './TxProgress.jsx'

// Stage 62, admin side. Two small panels used by the transaction detail sheet and by the "Needs you" queue cards.
//   StatusMessagePanel: post, change or remove the formal status line the client sees on the transaction
//                       ("Awaiting blockchain confirmation 2/16"), optionally telling the client.
//   MarkSentPanel:      a withdrawal has been sent out (payout reference + note), which moves it to "Processing".
// Neither moves money. Both are finance-only on the server and are written to the audit log there.

const stamp = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '')
const whole = (v) => (v === '' || v == null ? null : Number(v))

export function StatusMessagePanel({ tx, onDone }) {
  const { refreshTransactions } = useApp()
  const now = tx.progress || null
  const [label, setLabel] = useState(now?.label || '')
  const [current, setCurrent] = useState(now?.current != null ? String(now.current) : '')
  const [total, setTotal] = useState(now?.total != null ? String(now.total) : '')
  const [notify, setNotify] = useState(!now) // the first message tells the client; later nudges are quiet unless ticked
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const presets = STATUS_PRESETS[tx.type] || []

  async function send(body, doneText) {
    if (busy) return
    setBusy(true); setError(''); setOk('')
    try {
      const r = await apiRequest(`/api/transactions/${tx.id}/progress`, { method: 'POST', body })
      if (r.error) return setError(r.error)
      await refreshTransactions()
      setOk(doneText)
      onDone && onDone()
    } finally {
      setBusy(false)
    }
  }

  function post() {
    const text = label.trim()
    if (text.length < 3) return setError('Write the message the client will see (at least 3 characters).')
    const c = whole(current)
    const t = whole(total)
    const hasCounter = current !== '' || total !== ''
    if (hasCounter && (!Number.isInteger(c) || !Number.isInteger(t) || t < 1 || c < 0 || c > t)) {
      return setError('The counter needs two whole numbers, for example 2 of 16 (the first cannot be more than the second).')
    }
    send({ label: text, ...(hasCounter ? { current: c, total: t } : {}), notifyClient: notify }, 'Posted. The client now sees this on the transaction.')
  }

  const canAdvance = now?.total != null && now.current != null && now.current < now.total
  function advance() {
    const next = Number(now.current) + 1
    setCurrent(String(next))
    send({ label: now.label, current: next, total: now.total, notifyClient: false }, `Updated to ${next}/${now.total}.`)
  }
  function clear() {
    send({ clear: true }, 'Removed. The client no longer sees a status message.')
    setLabel(''); setCurrent(''); setTotal('')
  }

  return (
    <div className="sm-panel" data-testid="status-panel">
      <h4>Status message the client sees</h4>
      <p className="sm-help">A short formal line on this transaction, for example while the network is still confirming. It changes nothing about the balance.</p>

      {now && (
        <div className="sm-now">
          <TxMessage progress={now} />
          <div className="sm-actions">
            {canAdvance && <button type="button" className="tx-btn" disabled={busy} onClick={advance}>Next step ({Number(now.current) + 1}/{now.total})</button>}
            <button type="button" className="tx-btn" disabled={busy} onClick={clear}>Remove message</button>
          </div>
        </div>
      )}

      <div className="sm-chips" role="group" aria-label="Quick messages">
        {presets.map((p) => (
          <button key={p.label} type="button" className={'sm-chip' + (label === p.label ? ' on' : '')} onClick={() => setLabel(p.label)}>{p.label}</button>
        ))}
      </div>

      <label className="sm-field">
        <span>Message (3–120 characters)</span>
        <input type="text" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Awaiting blockchain confirmation" aria-label="Status message" />
      </label>

      <div className="sm-counter">
        <span>Step counter (optional)</span>
        <input type="number" inputMode="numeric" min={0} step={1} value={current} onChange={(e) => setCurrent(e.target.value)} aria-label="Current step" placeholder="2" />
        <span>of</span>
        <input type="number" inputMode="numeric" min={1} step={1} value={total} onChange={(e) => setTotal(e.target.value)} aria-label="Total steps" placeholder="16" />
      </div>

      <label className="sm-check">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
        <span>Also send the client a notification</span>
      </label>

      {error && <div className="sm-err" role="alert">{error}</div>}
      {ok && <div className="sm-ok" role="status">{ok}</div>}
      <div className="sm-actions">
        <button type="button" className="tx-btn deposit" disabled={busy} onClick={post}>{busy ? 'Posting…' : now ? 'Update message' : 'Post message'}</button>
      </div>
    </div>
  )
}

export function MarkSentPanel({ tx, onDone }) {
  const { refreshTransactions } = useApp()
  const sent = !!tx.sentAt
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [undoing, setUndoing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(body) {
    if (busy) return
    setBusy(true); setError('')
    try {
      const r = await apiRequest(`/api/transactions/${tx.id}/mark-sent`, { method: 'POST', body })
      if (r.error) return setError(r.error)
      await refreshTransactions()
      setUndoing(false); setReason('')
      onDone && onDone()
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="sm-panel" data-testid="sent-panel">
        <h4><Send size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Marked as sent</h4>
        <div className="sm-sent">
          <span>{stamp(tx.sentAt)}{tx.details?.sent?.byName ? ` · by ${tx.details.sent.byName}` : ''}</span>
          {tx.sentReference && <span>Reference: <b className="mono-inline">{tx.sentReference}</b></span>}
          {tx.details?.sent?.note && <span>Note: {tx.details.sent.note}</span>}
        </div>
        <p className="sm-help">It is now processing. When the money has arrived on the chain, confirm it to finish the withdrawal and update the balance.</p>
        {!undoing ? (
          <div className="sm-actions"><button type="button" className="tx-btn" onClick={() => setUndoing(true)}><Undo2 size={13} /> It was not sent — take this back…</button></div>
        ) : (
          <>
            <label className="sm-field">
              <span>Why? (5–300 characters, saved in the audit log)</span>
              <input type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
            </label>
            {error && <div className="sm-err" role="alert">{error}</div>}
            <div className="sm-actions">
              <button type="button" className="tx-btn" disabled={busy} onClick={() => send({ undo: true, reason })}>{busy ? 'Working…' : 'Take the sent mark back'}</button>
              <button type="button" className="tx-btn" disabled={busy} onClick={() => { setUndoing(false); setError('') }}>Cancel</button>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="sm-panel" data-testid="sent-panel">
      <h4><Send size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Mark as sent</h4>
      <p className="sm-help">Only after the money has really gone out. This moves the withdrawal to Processing and tells the client. The balance does not change until you confirm it afterwards.</p>
      <label className="sm-field">
        <span>Payout reference / transaction hash (optional, shown to the client)</span>
        <input type="text" maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} aria-label="Payout reference" />
      </label>
      <label className="sm-field">
        <span>Note (optional, shown to the client)</span>
        <input type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Payout note" />
      </label>
      {error && <div className="sm-err" role="alert">{error}</div>}
      <div className="sm-actions">
        <button type="button" className="tx-btn deposit" disabled={busy} onClick={() => send({ reference, note })}>{busy ? 'Working…' : 'Mark as sent'}</button>
      </div>
    </div>
  )
}
