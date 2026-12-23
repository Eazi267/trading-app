import { useEffect, useState } from 'react'
import { Eye, KeyRound } from 'lucide-react'
import { apiRequest } from '../../api/client.js'
import Modal from '../Modal.jsx'
import PasswordField from '../PasswordField.jsx'
import { useAuth } from '../../context/AuthContext.jsx'

// "Sign in as this client" (Stage 54 view only, Stage 55 assist). Two ways in:
//   View only: look at the account, change nothing. 30 minutes.
//   Assist:    only possible when the CLIENT has switched on "Support access" in their Settings (a standing permission they can reset
//              or turn off any time). It lets you bind their withdrawal wallet, record a deposit, request a withdrawal or add proof.
//              The client is told each time (with your reason), sees "Recorded by support" on everything you do, and can report the visit.
//              Everything is logged under YOUR name. No countdown.
// Both ask for a reason (goes in the audit log) and your OWN password (proves it is really you at the keyboard).
export default function ViewAsDialog({ open, onClose, client }) {
  const { startViewAs, startAssist } = useAuth()
  const [mode, setMode] = useState('view')
  const [reason, setReason] = useState('')
  const [perm, setPerm] = useState(null) // { enabled, hint, since, lastUsedAt } from the server, or null while loading
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setMode('view'); setReason(''); setPassword(''); setError(''); setBusy(false); setPerm(null) } }, [open])
  // Is the client's support access switched on? Ask once when the dialog opens, so the choice below is honest.
  useEffect(() => {
    if (!open || !client?.id) return
    let live = true
    apiRequest(`/api/view-as/assist-status/${client.id}`).then((r) => { if (live && !r.error) setPerm(r) })
    return () => { live = false }
  }, [open, client?.id])

  async function submit(e) {
    e?.preventDefault()
    if (busy) return
    const why = reason.trim()
    if (why.length < 5) return setError('Write a short reason (at least 5 characters). It is kept in the audit log.')
    if (mode === 'assist' && perm && !perm.enabled) return setError('This client has not switched on Support access in their Settings, so you can only view.')
    if (!password) return setError('Enter your own password to confirm it is you.')
    setBusy(true)
    setError('')
    const result = mode === 'assist' ? await startAssist(client.id, why, password) : await startViewAs(client.id, why, password)
    if (result?.error) { setError(result.error); setBusy(false) }
    // On success the page reloads as the client, so there is nothing more to do here.
  }

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={`Sign in as ${client?.name || 'this client'}`} description="Look at their account exactly as they see it, to help them.">
      <form onSubmit={submit} className="va-form">
        <div className="va-modes" role="radiogroup" aria-label="How do you want to sign in?">
          <button type="button" role="radio" aria-checked={mode === 'view'} className={'va-mode' + (mode === 'view' ? ' on' : '')} onClick={() => { setMode('view'); setError('') }}>
            <Eye size={15} /> <strong>View only</strong><span>Look, change nothing. 30 minutes.</span>
          </button>
          <button type="button" role="radio" aria-checked={mode === 'assist'} className={'va-mode' + (mode === 'assist' ? ' on' : '')} onClick={() => { setMode('assist'); setError('') }}>
            <KeyRound size={15} /> <strong>Assist</strong><span>{perm == null ? 'Checking their Support access…' : perm.enabled ? `Support access is ON (key ${perm.hint}).` : 'Support access is OFF.'}</span>
          </button>
        </div>

        {mode === 'view' ? (
          <ul className="va-rules">
            <li><strong>View only.</strong> You can look at every page but cannot change anything.</li>
            <li><strong>30 minutes</strong>, then it ends by itself. Start again if you need longer.</li>
            <li><strong>Logged.</strong> The start, the reason and the end appear in the audit log under your name.</li>
          </ul>
        ) : (
          <ul className="va-rules">
            {perm && !perm.enabled && <li><strong>Not available:</strong> this client has not switched on <strong>Support access</strong> (Settings, Security). Ask them to, or use View only.</li>}
            <li>Works because the client switched on <strong>Support access</strong>. They can <strong>reset it or turn it off</strong> any time, which ends your visit.</li>
            <li>You can <strong>bind their withdrawal wallet</strong>, <strong>record a deposit</strong>, <strong>request a withdrawal</strong> (to their own bound wallet) or <strong>add proof</strong>. Everything else stays view only.</li>
            <li>The client is <strong>told by email and in the website</strong> with <strong>your reason below</strong>, sees <strong>"Recorded by support"</strong> on what you do, and can <strong>report the visit</strong>.</li>
            <li>Another admin must <strong>approve</strong> what you record. A wallet you bind waits <strong>24 hours</strong> before withdrawals to it open.</li>
            <li>No countdown: press <strong>Finish</strong> when done. It also ends after a period with no activity.</li>
          </ul>
        )}

        <label className="st-f st-wide">
          <span className="pg-label">Why are you opening this account? {mode === 'assist' ? 'The client will see this.' : ''} <span className="dz-muted">{reason.length}/300</span></span>
          <textarea className="pg-field" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={mode === 'assist' ? 'e.g. Session ended overnight (client time), withdrawal needed. Or: deposit sent offsite, not recorded.' : 'e.g. Client cannot find where to bind a wallet (support case #…)'} autoFocus />
        </label>
        <label className="st-f st-wide">
          <span className="pg-label">Your password</span>
          <PasswordField variant="plain" className="pg-field" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" style={{ width: '100%' }} />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="va-actions">
          <button type="submit" className="btn-primary" disabled={busy || (mode === 'assist' && perm && !perm.enabled)}>{mode === 'assist' ? <KeyRound size={14} /> : <Eye size={14} />} {busy ? 'Opening…' : (mode === 'assist' ? 'Start assisting' : 'Open their account')}</button>
          <button type="button" className="dz-btn-o" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}
