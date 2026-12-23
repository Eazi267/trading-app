import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, Flag } from 'lucide-react'
import { apiRequest } from '../api/client.js'
import { useLanguage } from '../context/LanguageContext.jsx'
import PasswordField from './PasswordField.jsx'

// Stage 56: the client's STANDING support access (Settings > Security), switched on once like binding a wallet.
// While it is on, a signed-in Super Admin (own password + written reason) can help when the client is not around: save the
// withdrawal wallet, record a deposit, request a withdrawal to the client's own wallet, add payment proof. One key per account
// at a time (a 4-character ID so the client can tell which one was used). The client can reset it or turn it off whenever they like.
// Everything support does is marked "Recorded by support", the client is told every time, and each visit can be reported.
export default function SupportAccessPanel({ on }) {
  const { t: tr, lang } = useLanguage()
  const [status, setStatus] = useState(null)   // { active, history } from the server
  const [asking, setAsking] = useState(null)   // 'on' | 'reset' while the password box is open
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [reporting, setReporting] = useState(null) // visitId whose report form is open
  const [reportNote, setReportNote] = useState('')
  const [reportDone, setReportDone] = useState(null) // { visitId, caseId, cancelledPendingRequests, walletFrozen }
  const boxRef = useRef(null)

  // Arriving from a notification ("/settings#support-access") brings the card into view.
  useEffect(() => {
    if (window.location.hash === '#support-access') setTimeout(() => boxRef.current?.scrollIntoView?.({ block: 'start' }), 150)
  }, [])

  async function report(visitId) {
    setBusy(true); setError('')
    const r = await apiRequest('/api/support-key/disputes', { method: 'POST', body: { visitId, reason: reportNote } })
    setBusy(false)
    if (r.error) return setError(r.error)
    setReportDone({ visitId, ...r }); setReporting(null); setReportNote('')
    setNote(tr('Support access is now off. You can switch it on again whenever you like.'))
    load()
  }

  async function load() {
    const r = await apiRequest('/api/support-key')
    if (!r.error) setStatus(r)
  }
  useEffect(() => { load() }, [])

  async function confirmAsk() {
    setBusy(true); setError(''); setNote('')
    const r = await apiRequest('/api/support-key', { method: 'POST', body: { password } })
    setBusy(false)
    if (r.error) return setError(r.error)
    setNote(asking === 'reset' ? tr('Key reset. The old key no longer works and any open visit was ended.') : tr('Support access is on.'))
    setAsking(null); setPassword('')
    load()
  }
  async function turnOff() {
    setBusy(true); setError('')
    const r = await apiRequest('/api/support-key', { method: 'DELETE' })
    setBusy(false)
    if (r.error) return setError(r.error)
    setNote(tr('Support access is off. Nobody at support can open your account.'))
    load()
  }

  const when = (iso) => { try { return new Date(iso).toLocaleString(lang === 'en' ? undefined : lang, { dateStyle: 'medium', timeStyle: 'short' }) } catch { return iso } }
  const how = (h) => ({
    exit: tr('Finished'), idle: tr('Ended after no activity'), expired: tr('Time limit reached'),
    signed_out: tr('Ended when support signed out'), replaced: tr('Replaced by a newer visit'),
    disputed: tr('Ended when you reported it'), revoked: tr('Ended when you reset or turned off support access')
  }[h] || tr('Ended'))
  const money = (v) => (v == null || v === '' ? '' : ' $' + Number(v).toFixed(2))
  const what = (a) => ({
    wallet: tr('Saved a withdrawal wallet') + (a.method ? ` (${String(a.method).toUpperCase()}${a.endsWith ? ' …' + a.endsWith : ''})` : ''),
    deposit: tr('Recorded a deposit') + money(a.amount),
    withdrawal: tr('Requested a withdrawal') + money(a.amount),
    proof: tr('Added proof to a deposit')
  }[a.kind] || a.kind)
  const active = status?.active

  return (
    <div className={'dz-card pk-sec' + (on ? ' on' : '')} id="support-access" ref={boxRef}>
      <div className="dz-card-head"><h3><KeyRound size={15} className="st-ico" />{tr('Support access')}</h3></div>
      <p className="dz-muted st-hint">{tr('Switch this on if you want support to be able to help when you are not around, for example when a session ends in the middle of your night, or you sent a deposit and did not record it. A support Super Admin can then save your withdrawal wallet, record a deposit, request a withdrawal to your own wallet or add payment proof for you.')}</p>
      <p className="dz-muted st-hint">{tr('Support can never change your password, email or security settings. Every step is marked "Recorded by support", you are told each time, another admin must approve anything involving money, and you can report a visit, reset the key or switch this off at any moment.')}</p>

      {active ? (
        <div className="sa-state sa-on" role="status">
          <strong>{tr('Support access is ON')}</strong> · {tr('Key')} <span className="mono">{active.hint}</span> · {when(active.createdAt)}
          <div className="dz-muted">
            {active.lastUsedAt ? `${tr('Last used by')} ${active.lastUsedBy || tr('support')}, ${when(active.lastUsedAt)} (${active.useCount})` : tr('Not used yet.')}
          </div>
        </div>
      ) : status ? (
        <div className="sa-state" role="status"><strong>{tr('Support access is OFF')}</strong> · {tr('Nobody at support can open your account.')}</div>
      ) : (
        <div className="sa-state" role="status"><span className="dz-muted">…</span></div>
      )}
      {note && <p className="st-ok">{note}</p>}
      {error && <div className="form-error u-mb-14">{error}</div>}

      {asking ? (
        <div className="st-form">
          <label className="st-f st-wide">
            <span className="pg-label">{tr('Your current password')}</span>
            <PasswordField variant="plain" value={password} onChange={(e) => setPassword(e.target.value)} style={{}} className="pg-field" autoComplete="current-password" />
          </label>
          {asking === 'reset' && <p className="dz-muted st-hint st-wide">{tr('A new key replaces the old one at once, and any visit that is open is ended. Support access stays on.')}</p>}
          <div className="st-wide sa-actions">
            <button type="button" className="btn-primary dz-btn" onClick={confirmAsk} disabled={busy || !password}>{asking === 'reset' ? tr('Reset key') : tr('Turn on support access')}</button>
            <button type="button" className="dz-btn dz-btn-o" onClick={() => { setAsking(null); setPassword(''); setError('') }}>{tr('Cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="sa-actions">
          {!status ? null : active ? (
            <>
              <button type="button" className="dz-btn dz-btn-o" onClick={() => { setAsking('reset'); setError(''); setNote('') }}>{tr('Reset key')}</button>
              <button type="button" className="dz-btn dz-btn-o" onClick={turnOff} disabled={busy}>{tr('Turn off')}</button>
            </>
          ) : (
            <button type="button" className="btn-primary dz-btn" onClick={() => { setAsking('on'); setError(''); setNote('') }}>{tr('Turn on support access')}</button>
          )}
        </div>
      )}

      <div className="sa-history">
        <div className="pg-label">{tr('Support visits to your account')}</div>
        {status && status.history.length === 0 && <p className="dz-muted st-hint">{tr('Support has not opened your account.')}</p>}
        {status?.history.map((h) => (
          <div className="sa-visit" key={h.visitId}>
            <div className="sa-row">
              <span>{when(h.startedAt)}</span>
              <span>{h.adminName}</span>
              <span className="dz-muted">{h.endedAt ? how(h.endedHow) : tr('Still open')}</span>
            </div>
            {h.reason && <p className="sa-reason"><span className="dz-muted">{tr('Reason given')}:</span> {h.reason}</p>}
            <ul className="sa-did" aria-label={tr('What support did')}>
              {h.actions.length === 0 && <li className="dz-muted">{tr('Nothing was changed in this visit.')}</li>}
              {h.actions.map((a, j) => <li key={j}><span className="dz-muted">{when(a.at)}</span> {what(a)}</li>)}
            </ul>
            {h.disputed || reportDone?.visitId === h.visitId ? (
              <p className="st-ok">
                {tr('You reported this visit. Support is looking at it.')}{' '}
                {reportDone?.visitId === h.visitId && reportDone.caseId && <Link to={`/support?case=${reportDone.caseId}`}>{tr('Open the case')}</Link>}
              </p>
            ) : reporting === h.visitId ? (
              <div className="st-form">
                <label className="st-f st-wide">
                  <span className="pg-label">{tr('Tell us what was wrong (optional)')}</span>
                  <textarea className="pg-field" rows={3} maxLength={1000} value={reportNote} onChange={(e) => setReportNote(e.target.value)} />
                </label>
                <p className="dz-muted st-hint st-wide">{tr('This cancels anything support typed in that is still waiting, freezes a wallet support saved until a different admin has checked, and opens a case in your Support area.')}</p>
                <div className="st-wide sa-actions">
                  <button type="button" className="btn-primary dz-btn" onClick={() => report(h.visitId)} disabled={busy}>{tr('Send report')}</button>
                  <button type="button" className="dz-btn dz-btn-o" onClick={() => { setReporting(null); setReportNote(''); setError('') }}>{tr('Cancel')}</button>
                </div>
              </div>
            ) : (
              <button type="button" className="sa-report" onClick={() => { setReporting(h.visitId); setError(''); setReportDone(null) }}><Flag size={13} /> {tr('Report this visit')}</button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
