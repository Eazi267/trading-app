import { useEffect, useState } from 'react'
import { Mail, Send, Eye } from 'lucide-react'
import { Link } from 'react-router-dom'
import CollapsiblePanel from './CollapsiblePanel.jsx'
import { apiRequest } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { hasPermission } from '../config/adminTiers.js'

const field = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, fontFamily: 'inherit' }
const STATUS_TEXT = { sent: 'sent', logged: 'test mode (not delivered)', skipped: 'not sent (no provider)', failed: 'failed' }

// The emails an admin can send from here. needs = what must be filled in first.
//   finance: deposit / withdrawal confirmations (tied to one of the client's transactions)
//   support: support emails (tied to one of the client's support cases) and a custom support message
//   custom: a free message (finance or support)
const SUPPORT_TYPES = [
  { value: 'support_received', label: 'Support: we received your request', needsCase: true, needsMessage: false, hint: 'Optional: add a line of your own to the standard wording.' },
  { value: 'support_reply', label: 'Support: reply to a case', needsCase: true, needsMessage: true, hint: 'Your reply goes into the standard wording.' },
  { value: 'support_more_info', label: 'Support: we need more information', needsCase: true, needsMessage: true, hint: 'Say exactly what you need from the client.' },
  { value: 'support_resolved', label: 'Support: your case is resolved', needsCase: true, needsMessage: false, hint: 'Optional: add a closing line of your own.' },
  { value: 'support_custom', label: 'Support: custom message', needsCase: false, needsMessage: true, custom: true, hint: 'Your own subject and text, ending with the support signature.' }
]

// "Email this client": deposit / withdrawal confirmations, support emails, or a custom message.
// Every email is recorded in the list below and on the Sent emails page.
export default function ClientEmailPanel({ userId, email, transactions }) {
  const { currentUser } = useAuth()
  const canFinance = hasPermission(currentUser, 'finance')
  const canSupport = hasPermission(currentUser, 'support')
  const [template, setTemplate] = useState(canFinance ? 'deposit' : 'custom')
  const [txId, setTxId] = useState('')
  const [caseId, setCaseId] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState([])
  const [cases, setCases] = useState([])
  const [mode, setMode] = useState('smtp')

  async function loadHistory() {
    const r = await apiRequest(`/api/admin/email/${userId}`)
    if (r.emails) setHistory(r.emails)
    if (r.cases) setCases(r.cases)
  }
  useEffect(() => {
    loadHistory()
    apiRequest('/api/admin/controls').then((r) => r.emailMode && setMode(r.emailMode))
  }, [userId])

  const support = SUPPORT_TYPES.find((s) => s.value === template)
  const isCustom = template === 'custom' || support?.custom
  const isTx = template === 'deposit' || template === 'withdrawal'
  const txOptions = (transactions || []).filter((t) => t.type === template)
  const delivers = mode === 'smtp' || mode === 'resend'

  function reset() { setResult(null); setPreview(null) }

  function bodyFor(extra = {}) {
    if (isTx) return { template, transactionId: txId, ...extra }
    if (isCustom) return { template, subject, message, ...(support?.custom && caseId ? { caseId } : {}), ...extra }
    return { template, caseId, message, ...extra }
  }

  async function showPreview() {
    setBusy(true); reset()
    const r = await apiRequest(`/api/admin/email/${userId}`, { method: 'POST', body: bodyFor({ preview: true }) })
    setBusy(false)
    if (r.error) setResult({ error: r.error }); else setPreview(r.preview)
  }

  async function send() {
    setBusy(true); reset()
    const r = await apiRequest(`/api/admin/email/${userId}`, { method: 'POST', body: bodyFor() })
    setBusy(false)
    setResult(r.error ? { error: r.error } : r.status === 'failed' ? { error: r.message } : { ok: r.message })
    if (r.status) loadHistory()
    if (!r.error && r.status !== 'failed') { setSubject(''); setMessage('') }
  }

  const ready = isTx ? !!txId
    : isCustom ? subject.trim() && message.trim()
    : caseId && (!support?.needsMessage || message.trim())

  return (
    <CollapsiblePanel title="Email this client" style={{ marginTop: 16 }}>
      <div style={{ padding: '4px 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="u-fs-12_5_c-text-muted">
          <Mail size={13} style={{ verticalAlign: -2, marginRight: 5 }} />To: <strong>{email}</strong>
          {!delivers && <span style={{ color: 'var(--danger)' }}> · {mode === 'console' ? 'test mode: emails are NOT delivered' : 'no email provider set up: nothing will be delivered'}</span>}
        </div>

        <select value={template} onChange={(e) => { setTemplate(e.target.value); setTxId(''); setCaseId(''); reset() }} style={field} aria-label="Type of email">
          {canFinance && <option value="deposit">Deposit confirmation</option>}
          {canFinance && <option value="withdrawal">Withdrawal confirmation</option>}
          <option value="custom">Custom message</option>
          {canSupport && SUPPORT_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>

        {isTx && (
          <select value={txId} onChange={(e) => { setTxId(e.target.value); reset() }} style={field} aria-label="Transaction">
            <option value="">{txOptions.length ? `Choose a ${template}…` : `This client has no ${template}s`}</option>
            {txOptions.map((t) => (
              <option key={t.id} value={t.id}>{t.ref || `#${t.id}`} · ${Number(t.amount).toFixed(2)} · {t.status}</option>
            ))}
          </select>
        )}

        {support && (
          <select value={caseId} onChange={(e) => { setCaseId(e.target.value); reset() }} style={field} aria-label="Support case">
            <option value="">{support.needsCase ? (cases.length ? 'Choose the support case…' : 'This client has no support cases') : (cases.length ? 'Related case (optional)' : 'No related case')}</option>
            {cases.map((c) => <option key={c.id} value={c.id}>{c.ref || 'Case'} · {c.subject} · {c.status}</option>)}
          </select>
        )}

        {isCustom && (
          <input type="text" value={subject} maxLength={150} onChange={(e) => { setSubject(e.target.value); reset() }} placeholder="Subject" style={field} aria-label="Subject" />
        )}
        {(isCustom || support) && (
          <textarea
            value={message} maxLength={5000} onChange={(e) => { setMessage(e.target.value); reset() }} rows={5} style={{ ...field, resize: 'vertical' }}
            placeholder={isCustom ? "Write the message. The client's name and the site name are added automatically." : support.needsMessage ? 'Write your message to the client' : 'Optional: add your own line'}
            aria-label="Message"
          />
        )}
        {support && <div className="u-fs-12_c-text-muted">{support.hint} The wording is set in Business Settings → Email settings. Only what you type here is used: internal case notes are never included.</div>}
        {isTx && <div className="u-fs-12_c-text-muted">The wording follows the transaction's status (received / approved / declined). Internal rejection reasons are never included.</div>}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="tx-btn deposit u-xu90e4u" onClick={send} disabled={busy || !ready}>
            <Send size={14} /> Send email
          </button>
          <button type="button" className="em-btn" onClick={showPreview} disabled={busy || !ready}>
            <Eye size={14} /> Preview
          </button>
        </div>
        {result?.error && <div className="form-error">{result.error}</div>}
        {result?.ok && <div style={{ fontSize: 13, color: 'var(--success)' }}>{result.ok}</div>}
        {preview && (
          <div className="em-detail">
            <div className="dz-muted">Preview, nothing has been sent. To: {preview.to}</div>
            <div style={{ fontWeight: 600, margin: '6px 0' }}>{preview.subject}</div>
            <div className="em-body">{preview.text}</div>
          </div>
        )}

        {history.length > 0 && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
              Emails sent to this client {(canFinance || canSupport) && <Link to="/admin/email-outbox" style={{ marginLeft: 6, color: 'var(--accent-bright)' }}>All sent emails</Link>}
            </div>
            {history.map((e) => (
              <div key={e.id} className="entity-card u-ai-flex-start">
                <div className="u-flex-1_minw-0">
                  <div style={{ fontSize: 13, fontWeight: 600, wordBreak: 'break-word' }}>{e.subject}</div>
                  <div className="u-fs-12_c-text-muted">
                    {e.kindLabel}{e.caseRef ? ` · case ${e.caseRef}` : ''}{e.sentByName ? ` · by ${e.sentByName}` : ''} · {new Date(e.createdAt).toLocaleString()} · {STATUS_TEXT[e.status] || e.status}
                  </div>
                  {e.status === 'failed' && e.error && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{e.error}</div>}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </CollapsiblePanel>
  )
}
