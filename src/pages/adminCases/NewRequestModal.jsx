import { useEffect, useMemo, useState } from 'react'
import Modal from '../../components/Modal.jsx'
import { apiRequest } from '../../api/client.js'
import { KINDS, KIND_BY_ID, GROUPS, ACCOUNT_KINDS, usd, when } from './caseKinds.js'
import { CASE_CATEGORIES } from '../../context/SupportContext.jsx'

// Stage 42 — ask for a change for one client. Nothing here changes anything: it creates a REQUEST that a Super Admin
// must approve. Only things that can really be acted on right now are offered (from /api/support-actions/context).
// Stage 45: the support case is PICKED from the client's real cases on the support desk (no typing a case number).
// A typed reference is still possible for a problem that did not come through the support desk (a phone call, say).

const empty = { kind: '', amount: '', targetId: '', caseRef: '', reason: '', clientNote: '', track: '', decision: 'approve', docsChecked: false }

export default function NewRequestModal({ open, onClose, clients, presetClientId, presetCaseId, onCreated }) {
  const [search, setSearch] = useState('')
  const [clientId, setClientId] = useState(null)
  const [ctx, setCtx] = useState(null)
  const [f, setF] = useState(empty)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [caseId, setCaseId] = useState(null) // the picked support case
  const [manualRef, setManualRef] = useState(false) // true = type a reference instead of picking a case
  const [closeCase, setCloseCase] = useState(true) // mark the case resolved when this fix is done
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  useEffect(() => {
    if (!open) return
    setSearch(''); setF(empty); setError(''); setCtx(null)
    setCaseId(presetCaseId || null); setManualRef(false); setCloseCase(true)
    setClientId(presetClientId || null)
  }, [open, presetClientId, presetCaseId])

  useEffect(() => {
    if (!clientId) { setCtx(null); return }
    let alive = true
    apiRequest(`/api/support-actions/context/${clientId}`).then((r) => {
      if (!alive) return
      if (r.error) return setError(r.error)
      setCtx(r)
      // A client with no support cases at all can only be handled by a typed reference.
      if (r.cases.length === 0) setManualRef(true)
    })
    return () => { alive = false }
  }, [clientId])

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    return clients.filter((c) => `${c.name} ${c.email} ${c.uid || ''}`.toLowerCase().includes(q)).slice(0, 6)
  }, [search, clients])

  const waiting = new Set((ctx?.waiting || []).map((w) => `${w.kind}:${w.targetId}`))
  const free = (kind, id) => !waiting.has(`${kind}:${id}`)
  const kind = KIND_BY_ID[f.kind]
  const cases = ctx?.cases || []
  const pickedCase = cases.find((c) => c.id === caseId) || null
  // A preset case that is not this client's (or no longer exists) is dropped, never silently attached.
  useEffect(() => { if (ctx && caseId && !pickedCase) setCaseId(null) }, [ctx, caseId, pickedCase])
  const caseOk = manualRef ? f.caseRef.trim().length >= 3 : !!pickedCase

  // What can be picked for the chosen kind.
  const options = (() => {
    if (!ctx) return []
    if (f.kind === 'complete_transaction' || f.kind === 'cancel_transaction') {
      return ctx.pendingTransactions.filter((t) => !t.certification && free(f.kind, t.id)).map((t) => ({ id: t.id, label: `${String(t.type).replace(/_/g, ' ')} ${t.ref || '#' + t.id} · ${usd(t.amount)} · ${when(t.createdAt)}` }))
    }
    if (f.kind === 'release_certification') {
      return ctx.pendingTransactions.filter((t) => t.certification && free(f.kind, t.id)).map((t) => ({ id: t.id, label: `${String(t.type).replace(/_/g, ' ')} ${t.ref || '#' + t.id} · ${usd(t.amount)}` }))
    }
    if (f.kind === 'close_session') return ctx.sessions.filter((s) => free(f.kind, s.id)).map((s) => ({ id: s.id, label: `Session #${s.id} · ${usd(s.amount)} · ${s.status === 'active' ? 'running' : 'not started'}` }))
    if (f.kind === 'release_bonus_lock') return ctx.lockedBonuses.filter((b) => free(f.kind, b.transactionId)).map((b) => ({ id: b.transactionId, label: `${b.ref || '#' + b.transactionId} · ${usd(b.amount)} · ${b.lockType === 'sessions' ? `${Math.min(b.sessionsDone ?? 0, b.sessionsNeeded)} of ${b.sessionsNeeded} sessions` : 'locked for days'}` }))
    if (f.kind === 'waive_fee') return ctx.fees.filter((x) => free(f.kind, x.id)).map((x) => ({ id: x.id, label: `${x.ref || '#' + x.id} · ${usd(x.owed)} owed${x.note ? ' · ' + x.note : ''}` }))
    return []
  })()
  // Account-level kinds act on the whole account (no "which one?"): say why one can't be asked right now.
  const isAccountKind = ACCOUNT_KINDS.includes(f.kind)
  const acct = ctx?.account
  const blocked = (() => {
    if (!ctx || !isAccountKind) return null
    if (!free(f.kind, clientId)) return 'A request for exactly this is already waiting for this client.'
    if (f.kind === 'deactivate_account' && acct.closed) return 'This account is already closed.'
    if (f.kind === 'reactivate_account' && !acct.closed) return 'This account is not closed.'
    if (f.kind === 'unbind_wallet' && !acct.wallet) return 'No wallet is bound for this client.'
    if (f.kind === 'reset_two_factor' && !acct.twoFactor) return 'Two-factor login is not turned on for this client.'
    if (f.kind === 'resend_verification') {
      if (acct.closed) return 'This account is closed. Reactivate it first.'
      if (acct.emailVerified) return 'This email address is already verified.'
    }
    return null
  })()
  const facts = (() => {
    if (!ctx || !isAccountKind || blocked) return null
    if (f.kind === 'deactivate_account') return `Balance ${usd(ctx.balance.total)} stays on the account. ${ctx.sessions.length ? `${ctx.sessions.length} session(s) in progress will NOT be stopped.` : 'No session is in progress.'}`
    if (f.kind === 'unbind_wallet') return `Wallet to unbind: ${acct.wallet}`
    if (f.kind === 'resend_verification') return `The code will be emailed to ${ctx.client.email}.`
    return null
  })()
  const needsTarget = ['complete_transaction', 'cancel_transaction', 'release_certification', 'close_session', 'release_bonus_lock', 'waive_fee'].includes(f.kind)
  const pendingVerifications = ctx ? [['identity', 'Identity (ID document)', ctx.verification.identity], ['enhanced', 'Proof of address', ctx.verification.enhanced]].filter(([, , s]) => s === 'pending') : []
  const showNote = f.kind === 'credit' || f.kind === 'deduct' || f.kind === 'cancel_transaction' || (f.kind === 'finish_verification' && f.decision === 'reject')
  const noteLabel = f.kind === 'cancel_transaction' ? 'Reason shown to the client (optional)'
    : f.kind === 'finish_verification' ? 'Reason shown to the client (required)' : 'Note shown to the client on the record (optional)'

  async function submit() {
    setError('')
    const params = {}
    if (f.kind === 'credit' || f.kind === 'deduct') params.amount = f.amount
    else if (f.kind === 'finish_verification') Object.assign(params, { track: f.track, decision: f.decision, docsChecked: f.docsChecked })
    else if (!isAccountKind) params.targetId = f.targetId
    setBusy(true)
    const caseFields = manualRef ? { caseRef: f.caseRef } : { supportCaseId: caseId, closeCase: closeCase && pickedCase?.status === 'open' }
    const result = await apiRequest('/api/support-actions', { method: 'POST', body: { kind: f.kind, userId: clientId, ...caseFields, reason: f.reason, clientNote: showNote ? f.clientNote : '', params } })
    setBusy(false)
    if (result.error) return setError(result.error)
    onCreated(result.action)
  }

  const client = ctx?.client || clients.find((c) => c.id === clientId)

  return (
    <Modal wide open={open} onClose={onClose} title="New case request" description="Ask for a change for one client. Nothing changes until a Super Admin approves it.">
      {!clientId ? (
        <div>
          <label className="pg-label">Find the client (name, email or ID)</label>
          <input className="pg-field" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Start typing…" />
          <div className="cs-pick">
            {matches.map((c) => (
              <button type="button" key={c.id} className="cs-pick-row" onClick={() => setClientId(c.id)}>
                <strong>{c.name}</strong> <span className="dz-muted">{c.email} · {c.uid}</span>{c.deactivatedAt && <span className="cs-tag">Closed</span>}
              </button>
            ))}
            {search.trim() && matches.length === 0 && <p className="dz-muted">No client matches that.</p>}
          </div>
        </div>
      ) : (
        <div className="st-form">
          <div className="st-f st-wide cs-client">
            <span><strong>{client?.name}</strong> <span className="dz-muted">{client?.email} · {client?.uid}</span>{acct?.closed && <span className="cs-tag">Closed account</span>}</span>
            {!presetClientId && <button type="button" className="dz-btn-o" onClick={() => { setClientId(null); setF(empty); setCaseId(null); setManualRef(false) }}>Change</button>}
            {ctx && <span className="dz-muted">Balance {usd(ctx.balance.total)} · available {usd(ctx.balance.available)}{ctx.balance.locked > 0 ? ` · locked bonus ${usd(ctx.balance.locked)}` : ''}</span>}
          </div>

          <div className="st-f st-wide">
            <span className="pg-label">Which support case is this for?</span>
            {!ctx && <span className="dz-muted">Loading this client's cases…</span>}
            {ctx && !manualRef && (
              <>
                <div className="cs-cases" role="radiogroup" aria-label="Support case">
                  {cases.map((c) => (
                    <button type="button" key={c.id} role="radio" aria-checked={c.id === caseId} className={'cs-case' + (c.id === caseId ? ' on' : '') + (c.status === 'resolved' ? ' done' : '')} onClick={() => setCaseId(c.id)}>
                      <span className="cs-case-top">
                        <strong>{c.subject}</strong>
                        <span className={'cs-tag' + (c.status === 'open' ? ' open' : '')}>{c.status === 'open' ? 'Open' : 'Resolved'}</span>
                      </span>
                      <span className="dz-muted cs-case-meta">{c.label} · {CASE_CATEGORIES[c.category] || c.category} · opened {when(c.createdAt)}{c.relatedTransactionRef ? ` · about ${c.relatedTransactionRef}` : ''}</span>
                      {c.preview && <span className="cs-case-prev">“{c.preview}”</span>}
                      {(c.fixesWaiting > 0 || c.fixesDone > 0) && (
                        <span className="dz-muted cs-case-meta">{c.fixesDone > 0 ? `${c.fixesDone} fix${c.fixesDone > 1 ? 'es' : ''} done` : ''}{c.fixesDone > 0 && c.fixesWaiting > 0 ? ' · ' : ''}{c.fixesWaiting > 0 ? `${c.fixesWaiting} waiting for approval` : ''}</span>
                      )}
                    </button>
                  ))}
                </div>
                <button type="button" className="cs-link" onClick={() => { setManualRef(true); setCaseId(null) }}>This did not come through the support desk. Type a reference instead.</button>
              </>
            )}
            {ctx && manualRef && (
              <>
                <input className="pg-field" maxLength={60} value={f.caseRef} onChange={(e) => set('caseRef', e.target.value)} placeholder="e.g. PHONE-0612 or the ticket number from another tool" />
                <span className="dz-muted st-hint">{cases.length === 0 ? 'This client has no support cases yet, so type where the problem came from (a phone call, an email, another ticket tool).' : 'Use this only when the problem did not come through a case on the support desk.'}</span>
                {cases.length > 0 && <button type="button" className="cs-link" onClick={() => setManualRef(false)}>Pick one of this client's support cases instead.</button>}
              </>
            )}
            {ctx && !manualRef && pickedCase?.status === 'open' && (
              <label className="cs-check">
                <input type="checkbox" checked={closeCase} onChange={(e) => setCloseCase(e.target.checked)} />
                <span>When this fix is done, mark the case resolved and tell the client. <span className="dz-muted">Leave this empty if you still need to ask for another fix for the same case.</span></span>
              </label>
            )}
            {ctx && !manualRef && pickedCase?.status === 'resolved' && <span className="dz-muted st-hint">This case is already resolved, so it stays as it is. The fix is still recorded against it.</span>}
          </div>

          <label className="st-f st-wide">
            <span className="pg-label">What do you want to do?</span>
            <select className="pg-field" value={f.kind} onChange={(e) => setF({ ...empty, kind: e.target.value, caseRef: f.caseRef, reason: f.reason })}>
              <option value="">Choose…</option>
              {GROUPS.map((g) => (
                <optgroup key={g} label={g}>
                  {KINDS.filter((k) => k.group === g).map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                </optgroup>
              ))}
            </select>
            {kind && <span className="dz-muted st-hint">{kind.help}</span>}
          </label>

          {isAccountKind && (blocked
            ? <div className="st-f st-wide cs-blocked">{blocked}</div>
            : facts && <div className="st-f st-wide dz-muted">{facts}</div>)}

          {(f.kind === 'credit' || f.kind === 'deduct') && (
            <label className="st-f">
              <span className="pg-label">Amount (USD)</span>
              <input className="pg-field" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0.00" />
            </label>
          )}

          {needsTarget && (
            <label className="st-f st-wide">
              <span className="pg-label">Which one?</span>
              {options.length === 0
                ? <span className="dz-muted">{ctx ? 'Nothing of this kind is waiting for this client right now (or a request for it is already waiting).' : 'Loading…'}</span>
                : (
                  <select className="pg-field" value={f.targetId} onChange={(e) => set('targetId', e.target.value)}>
                    <option value="">Choose…</option>
                    {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                )}
            </label>
          )}

          {f.kind === 'finish_verification' && (
            pendingVerifications.length === 0
              ? <span className="st-f st-wide dz-muted">{ctx ? 'This client has no verification waiting for review.' : 'Loading…'}</span>
              : (
                <>
                  <label className="st-f">
                    <span className="pg-label">Which verification?</span>
                    <select className="pg-field" value={f.track} onChange={(e) => set('track', e.target.value)}>
                      <option value="">Choose…</option>
                      {pendingVerifications.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label className="st-f">
                    <span className="pg-label">Decision</span>
                    <select className="pg-field" value={f.decision} onChange={(e) => set('decision', e.target.value)}>
                      <option value="approve">Approve</option>
                      <option value="reject">Reject</option>
                    </select>
                  </label>
                  {f.decision === 'approve' && (
                    <label className="st-f st-wide cs-check">
                      <input type="checkbox" checked={f.docsChecked} onChange={(e) => set('docsChecked', e.target.checked)} />
                      <span>I have looked at the submitted documents and they are valid. (Approving without checking them is not allowed.)</span>
                    </label>
                  )}
                </>
              )
          )}

          {showNote && (
            <label className="st-f st-wide">
              <span className="pg-label">{noteLabel}</span>
              <input className="pg-field" maxLength={300} value={f.clientNote} onChange={(e) => set('clientNote', e.target.value)} placeholder="Short and polite, the client can read this" />
            </label>
          )}

          <label className="st-f st-wide">
            <span className="pg-label">Why? (admins only, kept in the audit log) <span className="dz-muted">{f.reason.length}/1000</span></span>
            <textarea className="pg-field" rows={3} maxLength={1000} value={f.reason} onChange={(e) => set('reason', e.target.value)} placeholder="What happened and why this is the right fix" />
          </label>

          {error && <div className="form-error st-wide" role="alert">{error}</div>}
          <div className="st-wide u-d-flex_gap-10_wrap-wrap">
            <button type="button" className="btn-primary" disabled={busy || !f.kind || !!blocked || !caseOk} onClick={submit}>{busy ? 'Sending…' : 'Send for approval'}</button>
            <button type="button" className="dz-btn-o" onClick={onClose}>Close</button>
          </div>
          <p className="dz-muted st-hint st-wide">This only creates a request. A Super Admin has to approve it, and enter their password, before anything changes for the client.</p>
        </div>
      )}
    </Modal>
  )
}
