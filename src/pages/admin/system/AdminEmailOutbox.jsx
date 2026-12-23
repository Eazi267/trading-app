import { useEffect, useState } from 'react'
import { Mail, MailX, MailWarning, Search, Settings as SettingsIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import Layout from '../../../components/Layout.jsx'
import Modal from '../../../components/Modal.jsx'
import { apiRequest } from '../../../api/client.js'
import { useAuth } from '../../../context/AuthContext.jsx'
import { hasPermission } from '../../../config/adminTiers.js'

// "Sent emails": every email the platform sent to a client (welcome, support, confirmations, tests), newest first.
// One-time codes (verification, password reset, confirmation codes) are never listed: their text is secret.

const STATUS = {
  sent: { text: 'sent', pill: 'approved', Icon: Mail },
  failed: { text: 'failed', pill: 'rejected', Icon: MailX },
  logged: { text: 'test mode', pill: 'pending', Icon: MailWarning },
  skipped: { text: 'not sent', pill: 'pending', Icon: MailWarning }
}
const KINDS = [['', 'All types'], ['welcome', 'Welcome'], ['manual', 'Sent by staff'], ['automatic', 'Automatic (deposits, withdrawals)'], ['test', 'Tests']]
const STATUSES = [['', 'Any result'], ['sent', 'Sent'], ['failed', 'Failed'], ['logged', 'Test mode'], ['skipped', 'Not sent']]

const when = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function Detail({ id, onClose }) {
  const [mail, setMail] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setMail(null); setError('')
    if (!id) return
    apiRequest(`/api/admin/email/history/${id}`).then((r) => (r.error ? setError(r.error) : setMail(r.email)))
  }, [id])
  const st = mail && (STATUS[mail.status] || STATUS.skipped)
  return (
    <Modal open={!!id} onClose={onClose} title={mail?.subject || 'Email'} description={mail ? `${mail.kindLabel}` : ''}>
      {error && <div className="form-error">{error}</div>}
      {!mail && !error && <p className="dz-muted">Loading…</p>}
      {mail && (
        <div className="em-detail">
          <dl>
            <dt>To</dt><dd>{mail.toEmail} ({mail.clientName})</dd>
            <dt>Sent</dt><dd>{new Date(mail.createdAt).toLocaleString()}</dd>
            <dt>Result</dt><dd><span className={'status-pill status-' + st.pill}>{st.text}</span></dd>
            {mail.provider && <dt>Via</dt>}{mail.provider && <dd>{mail.provider}</dd>}
            <dt>Sent by</dt><dd>{mail.sentByName || 'Automatic'}</dd>
            {mail.caseRef && <dt>Support case</dt>}{mail.caseRef && <dd>{mail.caseRef}</dd>}
            {mail.error && <dt>Reason</dt>}{mail.error && <dd style={{ color: 'var(--danger)' }}>{mail.error}</dd>}
          </dl>
          <div className="dz-muted u-mb-6">What was written</div>
          <div className="em-body">{mail.bodyText || 'The text of this email was not kept.'}</div>
        </div>
      )}
    </Modal>
  )
}

export default function AdminEmailOutbox() {
  const { currentUser } = useAuth()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [setup, setSetup] = useState(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q.trim()); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({ page: String(page) })
    if (debounced) params.set('q', debounced)
    if (kind) params.set('kind', kind)
    if (status) params.set('status', status)
    apiRequest(`/api/admin/email/history?${params}`).then((r) => {
      if (cancelled) return
      if (r.error) setError(r.error); else { setError(''); setData(r) }
    })
    return () => { cancelled = true }
  }, [debounced, kind, status, page])

  useEffect(() => { apiRequest('/api/admin/email/status').then((r) => r.setup && setSetup(r.setup)) }, [])

  const real = setup && (setup.mode === 'smtp' || setup.mode === 'resend')
  const canSettings = hasPermission(currentUser, 'manageSettings')
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <Layout pageTitle="Sent emails">
      <header className="dz-head">
        <h1 className="dz-title">Sent emails</h1>
        <div className="dz-muted">Every email the platform sent to a client: welcome emails, support emails, deposit and withdrawal messages and tests. Open one to read exactly what was written. One-time codes are never listed, because their text is secret.</div>
      </header>

      {setup && !real && (
        <div className={'em-banner ' + (setup.mode === 'console' ? 'warn' : 'bad')}>
          <div className="icon-badge"><MailWarning size={17} /></div>
          <div>
            <strong>{setup.mode === 'console' ? 'Test mode: nothing here was really delivered' : 'No email provider is connected'}</strong>
            <div className="dz-muted u-m-2-0-0">
              {setup.mode === 'console' ? 'Emails are only written to the server log. ' : 'Emails cannot leave the server yet. '}
              {canSettings
                ? <>Follow the guide in <Link to="/admin/business-settings">Business Settings → Email settings</Link>.</>
                : 'Ask a super admin to connect a provider in Business Settings → Email settings.'}
            </div>
          </div>
        </div>
      )}

      {data && (
        <div className="em-sum" aria-label="Last 7 days">
          <div><b>{data.last7Days.sent}</b><span>sent, last 7 days</span></div>
          <div><b style={data.last7Days.failed ? { color: 'var(--danger)' } : undefined}>{data.last7Days.failed}</b><span>failed</span></div>
          <div><b>{data.last7Days.notDelivered}</b><span>test mode / not sent</span></div>
        </div>
      )}

      <div className="dz-card">
        <div className="em-filters">
          <label className="cl-search" style={{ flex: '1 1 220px' }}>
            <Search size={15} />
            <input type="text" placeholder="Search by client, address or subject…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search sent emails" />
          </label>
          <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1) }} aria-label="Type of email">
            {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Result">
            {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>

        {error && <div className="form-error">{error}</div>}
        {!data && !error && <div className="dz-empty">Loading…</div>}
        {data && (
          <>
            <div className="dz-card-head"><h3>{data.total} email{data.total === 1 ? '' : 's'}</h3></div>
            {data.emails.length === 0 ? (
              <div className="dz-empty">{debounced || kind || status ? 'No emails match these filters.' : 'No email has been sent yet. Welcome emails appear here when someone signs up.'}</div>
            ) : (
              <div className="rf-list">
                {data.emails.map((e) => {
                  const st = STATUS[e.status] || STATUS.skipped
                  return (
                    <button key={e.id} type="button" className="em-item" onClick={() => setOpenId(e.id)}>
                      <span className="rf-av"><st.Icon size={15} /></span>
                      <span className="rf-who">
                        <strong>{e.subject}</strong>
                        <span className="dz-muted">To {e.clientName} · {e.toEmail} · {when(e.createdAt)}</span>
                        <span className="dz-muted">{e.kindLabel}{e.caseRef ? ` · case ${e.caseRef}` : ''}{e.sentByName ? ` · by ${e.sentByName}` : ''}</span>
                      </span>
                      <span className={'status-pill status-' + st.pill}>{st.text}</span>
                    </button>
                  )
                })}
              </div>
            )}
            {pages > 1 && (
              <div className="em-pager">
                <button type="button" className="em-btn" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>Newer</button>
                <span>Page {page} of {pages}</span>
                <button type="button" className="em-btn" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages}>Older</button>
              </div>
            )}
          </>
        )}
      </div>

      {canSettings && (
        <p className="dz-muted" style={{ marginTop: 12 }}>
          <SettingsIcon size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
          Change the sender, welcome email or support wording in <Link to="/admin/business-settings">Business Settings → Email settings</Link>.
        </p>
      )}
      <Detail id={openId} onClose={() => setOpenId(null)} />
    </Layout>
  )
}
