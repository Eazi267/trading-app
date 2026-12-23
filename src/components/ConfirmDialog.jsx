import { useEffect, useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import Modal from './Modal.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'

// Stage 62: one confirmation dialog for the actions that are not easy to take back (binding a withdrawal wallet, committing money to a
// session, requesting a withdrawal or a payment, cancelling or closing a session). The caller writes the words for the situation, so
// the person sees exactly what is about to happen to which money:
//   facts       [{ label, value, mono? }]  the specifics (amount, network, address, tier, length ...)
//   warning     one honest line about the risk, when there is one
//   checkLabel  an "I have checked ..." tick that must be ticked before the confirm button works (addresses)
// It is a double-tap guard too: the confirm button is disabled while the request runs and a second press is ignored.
// Focus starts on Cancel, so a stray Enter never commits anything.
export default function ConfirmDialog({ open, title, description, facts = [], warning, checkLabel, confirmLabel, cancelLabel, tone = 'primary', error, onConfirm, onCancel }) {
  const { t: tr } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState(false)
  const busyRef = useRef(false)
  const cancelRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    setChecked(false)
    const id = setTimeout(() => cancelRef.current?.focus(), 30)
    return () => clearTimeout(id)
  }, [open])

  if (!open) return null

  async function go() {
    if (busyRef.current || (checkLabel && !checked)) return
    busyRef.current = true
    setBusy(true)
    try { await onConfirm?.() } finally { busyRef.current = false; setBusy(false) }
  }

  return (
    <Modal open={open} onClose={() => { if (!busyRef.current) onCancel?.() }} title={title} description={description}>
      <div className="cfd" data-testid="confirm-dialog">
        {facts.length > 0 && (
          <dl className="cfd-facts">
            {facts.map((f) => (
              <div key={f.label} className="cfd-fact">
                <dt>{f.label}</dt>
                <dd className={f.mono ? 'mono-inline cfd-mono' : undefined}>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {warning && (
          <p className="cfd-warn" role="note"><TriangleAlert size={15} aria-hidden="true" /><span>{warning}</span></p>
        )}
        {checkLabel && (
          <label className="cfd-check">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-testid="confirm-check" />
            <span>{checkLabel}</span>
          </label>
        )}
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="cfd-actions">
          <button type="button" ref={cancelRef} className="dz-btn dz-btn-o cfd-btn" disabled={busy} onClick={onCancel} data-testid="confirm-cancel">{cancelLabel || tr('Cancel')}</button>
          <button type="button" className={'cfd-btn cfd-go ' + (tone === 'danger' ? 'cfd-danger' : 'btn-primary')} disabled={busy || (!!checkLabel && !checked)} onClick={go} data-testid="confirm-go">
            {busy ? tr('Working…') : (confirmLabel || tr('Confirm'))}
          </button>
        </div>
      </div>
    </Modal>
  )
}
