import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LifeBuoy, Plus, ShieldCheck, Clock, CheckCircle2, XCircle, Ban } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import Modal from '../components/Modal.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { hasPermission } from '../config/adminTiers.js'
import { apiRequest } from '../api/client.js'
import NewRequestModal from './adminCases/NewRequestModal.jsx'
import { TIER_LABEL, when } from './adminCases/caseKinds.js'
import { clientPath, casePath } from '../utils/adminLinks.js'

// Stage 42 — Case Resolutions. Permitted admins ASK for a change to solve a support case; a Super Admin approves it.
//  - Support Admin asks  -> a Super Admin approves (and re-enters their password).
//  - Super Admin asks    -> a second, separate confirmation by the same or another Super Admin (password again).
// Nothing changes for the client until the approval. Everything here is read from the real records and audited.
// (Admin pages stay in English on purpose — only client pages are translated.)

const TABS = [
  { id: 'pending', label: 'Waiting', icon: Clock },
  { id: 'executed', label: 'Done', icon: CheckCircle2 },
  { id: 'closed', label: 'Rejected / cancelled', icon: XCircle },
  { id: 'all', label: 'All', icon: ShieldCheck }
]

function StatusPill({ a }) {
  if (a.status === 'pending') return <span className="status-pill cs-pill cs-wait">Waiting for approval</span>
  if (a.status === 'executed') return <span className="status-pill cs-pill cs-done">Done</span>
  if (a.status === 'rejected') return <span className="status-pill cs-pill cs-no">Rejected</span>
  return <span className="status-pill cs-pill cs-off">Cancelled</span>
}

// What the result record says happened, in a sentence (plus whether the support case was closed with it).
function resultLine(a) {
  const line = fixLine(a)
  if (!line) return null
  return a.result?.caseClosed ? `${line} The support case was marked resolved and the client was told.` : line
}

function fixLine(a) {
  const r = a.result
  if (!r) return null
  if (a.kind === 'credit' || a.kind === 'deduct') return `Recorded ${r.ref || '#' + r.transactionId}. Balance after: $${Number(r.balanceAfter).toFixed(2)}.`
  if (a.kind === 'close_session') return r.outcome === 'cancelled' ? 'The unstarted session was cancelled.' : `Session closed. ${r.note || ''}`
  if (a.kind === 'waive_fee') return `Fee ${r.ref || '#' + r.feeId} marked waived.`
  if (a.kind === 'release_bonus_lock') return 'The bonus can now be withdrawn.'
  if (a.kind === 'deactivate_account') return `Account closed.${r.runningSessions ? ` ${r.runningSessions} session(s) were still in progress and were not stopped.` : ''}`
  if (a.kind === 'reactivate_account') return 'Account is open again.'
  if (a.kind === 'unbind_wallet') return `Wallet unbound (${r.unbound}).`
  if (a.kind === 'reset_two_factor') return 'Two-factor login is off and the client was signed out everywhere.'
  if (a.kind === 'sign_out_everywhere') return 'Signed out of all devices.'
  if (a.kind === 'resend_verification') return `Code emailed to ${r.email}${r.mode === 'console' ? ' (test mode: printed in the server log, not really sent)' : ''}.`
  if (a.kind === 'finish_verification') return `Verification ${r.decision === 'approve' ? 'approved' : 'rejected'}.`
  return r.status === 'rejected' ? 'The item was rejected.' : 'The item was approved.'
}

export default function AdminCases() {
  const { currentUser, users } = useAuth()
  const [params, setParams] = useSearchParams()
  const canApprove = hasPermission(currentUser, 'approveResolutions')
  const [actions, setActions] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('pending')
  const [newOpen, setNewOpen] = useState(false)
  const [preset, setPreset] = useState(null)
  const [presetCase, setPresetCase] = useState(null)
  const [another, setAnother] = useState(null) // { clientId, caseId } after sending a fix for a case: offer to add one more
  const [deciding, setDeciding] = useState(null) // { action, mode: 'approve' | 'reject' }
  const [password, setPassword] = useState('')
  const [note, setNote] = useState('')
  const [decideError, setDecideError] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState('')

  const clients = users.filter((u) => u.role === 'user')

  const load = useCallback(async () => {
    const result = await apiRequest('/api/support-actions')
    if (result.error) return setError(result.error)
    setError('')
    setActions(result.actions)
  }, [])
  useEffect(() => { load() }, [load])

  // Arriving from a client's page (?client=ID) opens the request form for that client; arriving from a case in the
  // Support Inbox (?client=ID&case=ID) opens it with that support case already chosen.
  useEffect(() => {
    const id = parseInt(params.get('client'), 10)
    if (!Number.isInteger(id)) return
    const caseId = parseInt(params.get('case'), 10)
    setPreset(id); setPresetCase(Number.isInteger(caseId) ? caseId : null); setNewOpen(true); setParams({}, { replace: true })
  }, [params, setParams])

  const shown = (actions || []).filter((a) => tab === 'all' || (tab === 'closed' ? ['rejected', 'cancelled'].includes(a.status) : a.status === tab))
  const waitingCount = (actions || []).filter((a) => a.status === 'pending').length

  function openDecide(action, mode) { setDeciding({ action, mode }); setPassword(''); setNote(''); setDecideError('') }

  async function submitDecision() {
    setDecideError('')
    setBusy(true)
    const result = await apiRequest(`/api/support-actions/${deciding.action.id}/decide`, { method: 'POST', body: { decision: deciding.mode, password, note } })
    setBusy(false)
    if (result.error) return setDecideError(result.error)
    setFlash(deciding.mode === 'approve' ? `Done: ${result.action.summary}.` : 'Request rejected.'); setAnother(null)
    setDeciding(null)
    load()
  }

  async function cancel(action) {
    const result = await apiRequest(`/api/support-actions/${action.id}/cancel`, { method: 'POST' })
    if (result.error) return setError(result.error)
    setFlash('Request cancelled.'); setAnother(null)
    load()
  }

  const isOwn = (a) => a.requestedBy === currentUser.id

  return (
    <Layout pageTitle="Case Resolutions">
      <header className="dz-head">
        <h1 className="dz-title">Case resolutions</h1>
        <div className="dz-muted">
          Fix a client's problem here: credit or deduct money, finish or cancel a stuck item, release a bonus, waive a fee or finish a verification.
          You ask; a Super Admin approves and enters their password. A Super Admin's own requests need a second confirmation. Nothing changes until then.
        </div>
      </header>

      <div className="dz-card">
        <div className="dz-card-head cs-head">
          <h3><LifeBuoy size={15} className="st-ico" />Requests</h3>
          <button type="button" className="btn-primary" onClick={() => { setPreset(null); setPresetCase(null); setNewOpen(true) }}><Plus size={14} /> New request</button>
        </div>
        <div className="cs-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={'cs-tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
              <t.icon size={13} /> {t.label}{t.id === 'pending' && waitingCount > 0 ? ` (${waitingCount})` : ''}
            </button>
          ))}
        </div>
        {flash && (
          <div className="st-ok u-mb-10 cs-flash">
            <span>{flash}</span>
            {another && <button type="button" className="dz-btn-o" onClick={() => { setPreset(another.clientId); setPresetCase(another.caseId); setNewOpen(true) }}><Plus size={13} /> Add another fix for this case</button>}
          </div>
        )}
        {error && <div className="form-error u-mb-10">{error}</div>}
        {actions === null && !error && <p className="dz-muted">Loading…</p>}
        {actions && shown.length === 0 && <p className="dz-muted">{tab === 'pending' ? 'Nothing is waiting for approval.' : 'Nothing here yet.'}</p>}

        <div className="cs-list">
          {shown.map((a) => (
            <article key={a.id} className="cs-row">
              <div className="cs-row-top">
                <strong>{a.summary}</strong>
                <StatusPill a={a} />
              </div>
              <div className="cs-meta">
                <span>For <Link to={clientPath(a.userId, { tab: 'support' })}>{a.clientName}</Link> <span className="dz-muted">({a.clientUid})</span></span>
                <span>
                  {a.supportCaseId ? <Link to={casePath(a.supportCaseId)}><b>{a.caseRef}</b></Link> : <>Case <b>{a.caseRef}</b></>}
                  {a.caseSubject && <span className="dz-muted"> · {a.caseSubject}</span>}
                  {a.closeCase && a.status === 'pending' && <span className="cs-tag">Closes the case when done</span>}
                  {a.result?.caseClosed && <span className="cs-tag cs-ok">Case resolved</span>}
                </span>
                <span>Asked by {a.requestedByName} <span className="dz-muted">({TIER_LABEL[a.requestedTier] || a.requestedTier}) · {when(a.requestedAt)}</span></span>
              </div>
              <p className="cs-why"><span className="dz-muted">Why:</span> {a.reason}</p>
              {a.clientNote && <p className="cs-why"><span className="dz-muted">Client sees:</span> {a.clientNote}</p>}
              {a.status !== 'pending' && a.decidedByName && (
                <p className="cs-why">
                  <span className="dz-muted">{a.status === 'executed' ? 'Approved by' : a.status === 'rejected' ? 'Rejected by' : 'Cancelled by'}</span> {a.decidedByName} <span className="dz-muted">· {when(a.decidedAt)}</span>
                  {a.selfConfirmed && a.status === 'executed' && <span className="cs-tag">Confirmed by the same Super Admin who asked</span>}
                  {a.decisionNote && <> <span className="dz-muted">— “{a.decisionNote}”</span></>}
                </p>
              )}
              {a.status === 'executed' && resultLine(a) && <p className="cs-result">{resultLine(a)}</p>}
              {a.status === 'pending' && (
                <div className="cs-actions">
                  {canApprove && (
                    <button type="button" className="btn-primary" onClick={() => openDecide(a, 'approve')}>
                      <ShieldCheck size={14} /> {isOwn(a) ? 'Confirm my request' : 'Approve'}
                    </button>
                  )}
                  {canApprove && <button type="button" className="dz-btn-o" onClick={() => openDecide(a, 'reject')}><Ban size={14} /> Reject</button>}
                  {isOwn(a) && <button type="button" className="dz-btn-o" onClick={() => cancel(a)}>Cancel my request</button>}
                  {!canApprove && !isOwn(a) && <span className="dz-muted">Waiting for a Super Admin.</span>}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>

      <NewRequestModal open={newOpen} onClose={() => setNewOpen(false)} clients={clients} presetClientId={preset} presetCaseId={presetCase}
        onCreated={(a) => {
          setNewOpen(false); setTab('pending'); setFlash(`Sent for approval: ${a.summary}.`)
          setAnother(a.supportCaseId ? { clientId: a.userId, caseId: a.supportCaseId } : null)
          load()
        }} />

      <Modal open={!!deciding} onClose={() => setDeciding(null)}
        title={deciding?.mode === 'reject' ? 'Reject this request' : deciding && isOwn(deciding.action) ? 'Confirm your own request' : 'Approve this request'}
        description={deciding ? `${deciding.action.summary} — for ${deciding.action.clientName} (case ${deciding.action.caseRef})` : ''}>
        {deciding && (
          <div className="st-form">
            {deciding.mode === 'approve' ? (
              <>
                <p className="dz-muted st-wide st-hint">
                  {isOwn(deciding.action)
                    ? 'You asked for this yourself, so this is the second, separate confirmation. Read it once more: it will be applied to the client’s account immediately.'
                    : `${deciding.action.requestedByName} asked for this. Approving applies it to the client's account immediately.`}
                </p>
                <label className="st-f st-wide">
                  <span className="pg-label">Your password (asked every time)</span>
                  <input className="pg-field" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                <label className="st-f st-wide">
                  <span className="pg-label">Note (optional)</span>
                  <input className="pg-field" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
              </>
            ) : (
              <label className="st-f st-wide">
                <span className="pg-label">Why are you rejecting it? (the person who asked will see this)</span>
                <input className="pg-field" autoFocus maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
            )}
            {decideError && <div className="form-error st-wide" role="alert">{decideError}</div>}
            <div className="st-wide u-d-flex_gap-10">
              <button type="button" className="btn-primary" disabled={busy || (deciding.mode === 'approve' ? !password : note.trim().length < 5)} onClick={submitDecision}>
                {busy ? 'Working…' : deciding.mode === 'approve' ? (isOwn(deciding.action) ? 'Confirm and apply' : 'Approve and apply') : 'Reject'}
              </button>
              <button type="button" className="dz-btn-o" onClick={() => setDeciding(null)}>Back</button>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  )
}
