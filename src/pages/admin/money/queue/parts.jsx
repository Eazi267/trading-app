import { useEffect, useRef, useState } from 'react'
import { Camera, ChevronDown } from 'lucide-react'
import CopyButton from '../../../../components/CopyButton.jsx'
import EvidenceImages from '../../../../components/EvidenceImages.jsx'
import { ageTone, waitText } from './queueModel.js'

export function money(n) {
  return Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

// One labelled fact in a card: "Transaction ID  0xabc…  [copy]"
export function Fact({ label, children, copy, copyLabel }) {
  return (
    <div className="ny-fact">
      <dt>{label}</dt>
      <dd>
        <span className={copy ? 'ny-copyable mono-inline' : undefined}>{children}</span>
        {copy ? <CopyButton value={copy} label={copyLabel || `Copy ${label.toLowerCase()}`} size={13} /> : null}
      </dd>
    </div>
  )
}

// "waiting 14 min", coloured by how long. `now` comes from the queue so every chip ticks together.
export function WaitChip({ date, now }) {
  const ms = Math.max(0, now - new Date(date).getTime())
  return <span className={'ny-chip ny-age ny-age-' + ageTone(ms)} title="How long this has been waiting">{waitText(ms)}</span>
}

// A row of dots that shows how a session result split: paid / held. Pure decoration of two real numbers.
export function DotMeter({ paid, held, total = 24 }) {
  const sum = paid + held
  if (!(sum > 0)) return null
  let paidDots = Math.round((paid / sum) * total)
  if (held > 0 && paidDots >= total) paidDots = total - 1
  if (paid > 0 && paidDots < 1) paidDots = 1
  return (
    <span className="ny-dots" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < paidDots ? 'is-paid' : 'is-held'} />)}
    </span>
  )
}

// Proof screenshots load only when opened (they are large). Collapsed by default.
export function ProofStrip({ txId, count }) {
  const [open, setOpen] = useState(false)
  if (!count) return null
  return (
    <div className="ny-proof">
      <button type="button" className="ny-link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Camera size={13} /> {open ? 'Hide' : 'Show'} {count} proof screenshot{count === 1 ? '' : 's'} <ChevronDown size={12} className={open ? 'is-up' : ''} />
      </button>
      {open && <div className="ny-proof-row"><EvidenceImages txId={txId} size={{ maxWidth: 150, maxHeight: 120 }} alt="Proof screenshot" /></div>}
    </div>
  )
}

// "Why are you declining?" — optional. The reason goes into the audit log with the decision.
export function DeclinePanel({ reasons = [], parts, busy, onConfirm, onCancel }) {
  const [reason, setReason] = useState('')
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus({ preventScroll: false }) }, [])
  return (
    <div className="ny-panel ny-decline" role="group" aria-label="Decline">
      <div className="ny-panel-title">Decline — optional reason (saved in the audit log)</div>
      {reasons.length > 0 && (
        <div className="ny-reasons">
          {reasons.map((r) => (
            <button key={r} type="button" className={'ny-reason' + (reason === r ? ' on' : '')} onClick={() => setReason(r)}>{r}</button>
          ))}
        </div>
      )}
      <input
        ref={ref}
        className="pg-field ny-reason-input"
        type="text"
        maxLength={200}
        value={reason}
        placeholder="Reason (optional)"
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && parts.length === 1) { e.preventDefault(); onConfirm(parts[0].id, reason.trim()) }
          if (e.key === 'Escape') { e.stopPropagation(); onCancel() }
        }}
      />
      <div className="ny-panel-actions">
        {parts.map((p) => (
          <button key={p.id} type="button" className="ny-btn ny-btn-danger" disabled={busy} onClick={() => onConfirm(p.id, reason.trim())}>{p.label}</button>
        ))}
        <button type="button" className="ny-btn ny-btn-ghost" onClick={onCancel}>Keep it</button>
      </div>
    </div>
  )
}
