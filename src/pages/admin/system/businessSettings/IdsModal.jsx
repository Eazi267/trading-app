import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import { apiRequest } from '../../../../api/client.js'
import { useSettings } from '../../../../context/SettingsContext.jsx'
import { clientPath, casePath } from '../../../../utils/adminLinks.js'
import { ModalSaveButton, useSavedFlag } from './shared.jsx'

// "IDs and references" (Stage 46): the company letters, what every ID looks like, replacing old-style IDs on existing
// records, and finding anything by its ID (current or old).

const KIND_LABEL = { account: 'Accounts', transaction: 'Transactions', case: 'Support cases' }
const KIND_ONE = { account: 'Account', transaction: 'Transaction', case: 'Support case' }

function linkFor(m) {
  if (m.kind === 'case') return casePath(m.id)
  if (m.kind === 'transaction') return clientPath(m.userId, { tab: 'money', tx: m.id })
  return clientPath(m.userId)
}

export default function IdsModal({ open, onClose }) {
  const { settings, updateSettings } = useSettings()
  const [letters, setLetters] = useState(null) // null = untouched, show the saved letters
  const [lettersError, setLettersError] = useState('')
  const [saved, flashSaved] = useSavedFlag()
  const [status, setStatus] = useState(null)
  const [statusError, setStatusError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [updateError, setUpdateError] = useState('')
  const [q, setQ] = useState('')
  const [found, setFound] = useState(null)
  const [findError, setFindError] = useState('')

  const shown = letters ?? settings.idPrefix ?? ''
  const pfx = shown || 'XM'

  async function loadStatus() {
    const r = await apiRequest('/api/admin/ids/status')
    if (r.error) return setStatusError(r.error)
    setStatusError(''); setStatus(r)
  }
  useEffect(() => {
    if (!open) return
    setLetters(null); setLettersError(''); setConfirming(false); setPassword(''); setDone(''); setUpdateError(''); setQ(''); setFound(null); setFindError('')
    loadStatus()
  }, [open])

  function saveLetters() {
    if (letters === null || letters === settings.idPrefix) return flashSaved()
    if (!/^[A-Z]{2,4}$/.test(letters)) return setLettersError('The company letters must be 2 to 4 letters, for example XM.')
    updateSettings({ idPrefix: letters })
    flashSaved()
    setTimeout(loadStatus, 600)
  }

  async function runUpdate() {
    setBusy(true); setUpdateError('')
    const r = await apiRequest('/api/admin/ids/update-existing', { method: 'POST', body: { password } })
    setBusy(false)
    if (r.error) return setUpdateError(r.error)
    setPassword(''); setConfirming(false); setStatus(r.status)
    setDone(`Done. Updated ${r.counts.account} account${r.counts.account === 1 ? '' : 's'}, ${r.counts.transaction} transaction${r.counts.transaction === 1 ? '' : 's'} and ${r.counts.case} support case${r.counts.case === 1 ? '' : 's'}.`)
  }

  async function find(e) {
    e?.preventDefault()
    setFindError(''); setFound(null)
    const r = await apiRequest(`/api/admin/ids/lookup?q=${encodeURIComponent(q)}`)
    if (r.error) return setFindError(r.error)
    setFound(r.matches)
  }

  return (
    <Modal wide open={open} onClose={onClose} title="IDs and references" description="How accounts, transactions and support cases are numbered.">
      <div className="ids-sec">
        <h4 className="ids-h">What an ID looks like</h4>
        <div className="ids-examples">
          <div><span className="dz-muted">Client account</span><code>{pfx}-C-K7R4-M2QX-Q</code></div>
          <div><span className="dz-muted">Deposit</span><code>{pfx}-D-8WTH-4NBZ-9</code></div>
          <div><span className="dz-muted">Support case</span><code>{pfx}-T-Q3VG-XPD6-R</code></div>
        </div>
        <ul className="ids-list dz-muted">
          <li><b>{pfx}</b> are your company letters. <b>C</b>/<b>A</b> client/staff account, <b>D</b> deposit, <b>W</b> withdrawal, <b>F</b> fee, <b>S</b> session result, <b>T</b> support case (and a letter for each other kind).</li>
          <li>The two blocks of 4 are <b>random</b>: no running number, no date. Nobody can work out how many accounts or transactions you have by opening two of them.</li>
          <li>The last character is a <b>check character</b>: a mistyped or misread ID is rejected instead of pointing at something else.</li>
          <li>Only digits 2 to 9 and consonants are used (no vowels, no 0/O, 1/I/L), so IDs are easy to read out loud and never spell a word.</li>
        </ul>
      </div>

      <div className="ids-sec">
        <h4 className="ids-h">Company letters</h4>
        <label className="st-f">
          <span className="pg-label">2 to 4 letters</span>
          <input className="pg-field ids-letters" type="text" value={shown} maxLength={4} placeholder="e.g. XM" onChange={(e) => { setLetters(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase()); setLettersError('') }} />
        </label>
        <div className="dz-muted ids-note">New accounts, transactions and cases use the new letters straight away. Existing IDs only change when you press <b>Update existing IDs</b> below.</div>
        {lettersError && <div className="form-error u-mt-8">{lettersError}</div>}
        <ModalSaveButton onClick={saveLetters} saved={saved}>Save letters</ModalSaveButton>
      </div>

      <div className="ids-sec">
        <h4 className="ids-h">Existing IDs</h4>
        {statusError && <div className="form-error">{statusError}</div>}
        {status && (
          <table className="ids-table">
            <thead><tr><th></th><th>Total</th><th>Up to date</th><th>Other letters</th><th>Old style</th></tr></thead>
            <tbody>
              {Object.entries(status.kinds).map(([k, v]) => (
                <tr key={k}><td>{KIND_LABEL[k]}</td><td>{v.total}</td><td>{v.current}</td><td>{v.otherLetters}</td><td>{v.oldStyle}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="dz-muted ids-note">
          <b>Up to date</b> = new style with your current letters. <b>Other letters</b> = new style but with letters you used before (only the letters change). <b>Old style</b> = running numbers and dates (a new random ID is made).
        </div>
        {done && (
          <div className="st-ok u-mt-8 cs-flash">
            <span>{done} Reload the page so every screen shows the new IDs.</span>
            <button type="button" className="dz-btn-o" onClick={() => window.location.reload()}>Reload now</button>
          </div>
        )}
        {status && status.toUpdate === 0 && !done && <div className="st-ok u-mt-8">Every ID is already up to date.</div>}
        {status && status.toUpdate > 0 && !confirming && (
          <button type="button" className="btn-primary u-mt-10" onClick={() => { setConfirming(true); setDone('') }}>Update {status.toUpdate} existing ID{status.toUpdate === 1 ? '' : 's'}…</button>
        )}
        {confirming && (
          <div className="ids-confirm">
            <strong>Replace {status.toUpdate} ID{status.toUpdate === 1 ? '' : 's'} with new {pfx} IDs?</strong>
            <ul className="ids-list">
              <li>Do this <b>while you are still testing</b>, before real clients have emails or statements that quote their ID.</li>
              <li>The old ID is kept and still <b>finds</b> the record (client search, "Find an ID" below), but it is no longer the ID shown.</li>
              <li>IDs quoted in notifications and bonus records are updated. The audit log, emails already sent and messages in support cases keep what was written then.</li>
              <li>It is all-or-nothing: if anything fails, nothing changes. An audit entry is written.</li>
            </ul>
            <label className="st-f">
              <span className="pg-label">Your password</span>
              <input className="pg-field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {updateError && <div className="form-error u-mt-8">{updateError}</div>}
            <div className="cs-actions">
              <button type="button" className="btn-primary" disabled={busy || !password} onClick={runUpdate}>{busy ? 'Updating…' : 'Update IDs'}</button>
              <button type="button" className="dz-btn-o" disabled={busy} onClick={() => { setConfirming(false); setPassword(''); setUpdateError('') }}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      <div className="ids-sec">
        <h4 className="ids-h">Find an ID</h4>
        <form className="ids-find" onSubmit={find}>
          <input className="pg-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Paste a current or old ID, or part of one" aria-label="ID to find" />
          <button type="submit" className="dz-btn-o" disabled={q.trim().length < 4}><Search size={14} /> Find</button>
        </form>
        {findError && <div className="form-error u-mt-8">{findError}</div>}
        {found && found.length === 0 && <div className="dz-muted ids-note">Nothing has that ID.</div>}
        {found && found.length > 0 && (
          <div className="ids-found">
            {found.map((m) => (
              <div key={m.kind + m.id} className="ids-hit">
                <div><b>{KIND_ONE[m.kind]}</b> · {m.label}<div className="dz-muted">{m.userName} · now <code>{m.current}</code>{m.matchedOld && <span className="cs-tag"> old ID</span>}</div></div>
                <Link className="dz-btn-o" to={linkFor(m)} onClick={onClose}>Open</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
