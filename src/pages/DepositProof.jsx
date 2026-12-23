import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowDownToLine, ArrowRight, CheckCircle2, Receipt, ShieldCheck } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import ScreenshotUploader from '../components/ScreenshotUploader.jsx'
import CopyButton from '../components/CopyButton.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { METHOD_LABELS } from '../config/paymentMethods.js'
import { statusLabel, statusTone, coinLine } from '../utils/txView.js'
import { TxTrack } from '../components/TxProgress.jsx'
import { depositAddressOf } from '../utils/depositAddress.js'
import { useIdemKey } from '../utils/idemKey.js'
import { forgetEvidence } from '../components/EvidenceImages.jsx'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}
function formatTime(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

// Stage 58: where a client lands right after "Request deposit" — and what the "Add proof" links open later.
// Stage 60: fee payments land here too. It shows the request that was just made, what a fee payment covers, WHERE TO SEND the
// money (the admin's network details), and one place to add the proof: a screenshot, the transaction ID, or both. Nothing here changes the request's status: proof only marks it "ready for review", exactly like
// the Submit proof button inside the transaction sheet (same server route, same audit entry).
export default function DepositProof() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t: tr } = useLanguage()
  const { currentUser } = useAuth()
  const { settings } = useSettings()
  const { transactions, dataReady, submitDepositProof } = useApp()
  const [shots, setShots] = useState([])
  const [reference, setReference] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [sentNow, setSentNow] = useState(false)
  const idem = useIdemKey()

  const title = tr('Send your payment')
  if (!dataReady) return <Layout pageTitle={title}><PageSkeleton /></Layout>
  // Staff have their own request queue; this page is for the client who made the request.
  if (currentUser?.role === 'admin') return <Navigate to="/transactions" replace />
  const t = transactions.find((x) => String(x.id) === String(id) && x.userId === currentUser.id && (x.type === 'deposit' || x.type === 'fee_payment'))
  if (!t) return <Navigate to="/transactions" replace />

  const coin = coinLine(t, METHOD_LABELS)
  const info = settings.cryptoDepositInfo?.[t.depositMethod]?.[t.depositChain] || ''
  const hasProof = !!t.clientConfirmed || sentNow
  const reviewed = t.status !== 'pending'
  const isFee = t.type === 'fee_payment'
  // What a fee payment covers: each fee it was set against when it was sent (oldest first), and anything left over.
  const covers = isFee && Array.isArray(t.feeAllocations)
    ? t.feeAllocations.map((a) => ({ ...a, fee: transactions.find((x) => String(x.id) === String(a.feeId)) }))
    : []

  async function submit() {
    if (busyRef.current) return
    if (shots.length === 0 && !reference.trim()) return setError(tr('Add a screenshot or the transaction ID.'))
    busyRef.current = true
    setBusy(true)
    try {
      const result = await submitDepositProof(t.id, shots, idem.keyFor({ id: t.id, sizes: shots.map((x) => x.length), reference: reference.trim() }), reference.trim())
      forgetEvidence(t.id)
      if (result.error) return setError(result.error)
      idem.done()
      setError('')
      setSentNow(true)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <Layout pageTitle={title}>
      <div className="dpf" data-testid="deposit-proof">
        <Link to={isFee ? '/balance' : '/transactions'} className="dpf-back"><ArrowRight size={14} style={{ transform: 'rotate(180deg)' }} /> {isFee ? tr('Balance') : tr('Deposit / Withdraw')}</Link>

        <div className="dz-card dpf-card">
          <div className="bb-hero">
            <div className={'bb-hero-ico ' + (hasProof && !reviewed ? 'in' : 'out')} aria-hidden="true">
              {hasProof && !reviewed ? <CheckCircle2 size={24} /> : <ArrowDownToLine size={22} />}
            </div>
            <div className="bb-hero-label">
              {reviewed ? tr('This request has already been reviewed.') : hasProof ? tr('Proof received') : t.type === 'fee_payment' ? tr('Payment request sent') : tr('Deposit request sent')}
              {coin ? ` · ${coin}` : ''}
            </div>
            <div className="bb-hero-amount mono">{t.type === 'deposit' ? '+' : ''}{formatMoney(t.amount)}</div>
            <span className={'status-pill bb-status bb-' + statusTone(t) + ' status-' + t.status}><i aria-hidden="true" />{tr(statusLabel(t))}</span>
          </div>

          <TxTrack t={t} tr={tr} className="dpf-steps" />

          <div className="bb-rows dpf-rows">
            <div className="bb-row"><span className="u-c-text-muted">{tr('Order No.')}</span>
              <span className="bb-copy"><span className="bb-addr mono-inline">{t.ref || `#${t.id}`}</span><CopyButton value={String(t.ref || t.id)} label={tr('Copy')} size={12} /></span>
            </div>
            <div className="bb-row"><span className="u-c-text-muted">{tr('Time')}</span><span>{formatTime(t.date)}</span></div>
          </div>
        </div>

        {isFee && covers.length > 0 && (
          <div className="dz-card dpf-card" data-testid="dpf-covers">
            <div className="dz-card-head"><h3><Receipt size={14} style={{ marginRight: 6, verticalAlign: -2 }} />{tr('This payment covers')}</h3></div>
            <div className="bb-rows">
              {covers.map((c, i) => (
                <div key={i} className="bb-row">
                  <span className="u-c-text-muted">{(c.fee?.note || tr('Fee')) + (c.fee ? ` · ${new Date(c.fee.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : '')}</span>
                  <span className="mono-inline">{formatMoney(Number(c.amount))}</span>
                </div>
              ))}
              {t.spilloverAmount > 0 && (
                <div className="bb-row"><span className="u-c-text-muted">{tr('More than you owe (stays with your fee balance)')}</span><span className="mono-inline">{formatMoney(t.spilloverAmount)}</span></div>
              )}
            </div>
          </div>
        )}

        {t.status === 'pending' && !hasProof && (
          <div className="dz-card dpf-card" data-testid="dpf-send">
            <div className="dz-card-head"><h3>{tr('Send your payment')}</h3></div>
            <p className="dpf-send-line" data-testid="dpf-send-line">{(coin ? tr('Send {amount} using {coin}') : tr('Send {amount}')).replace('{amount}', formatMoney(t.amount)).replace('{coin}', coin)}</p>
            {info ? (
              <div className="dep-info">
                <div className="dep-info-text">{info}</div>
                <div className="dep-info-actions">
                  <span className="dep-copy"><CopyButton value={depositAddressOf(info) || info} label={tr('Copy address')} size={14} /> {tr('Copy address')}</span>
                </div>
              </div>
            ) : (
              <p className="dz-muted dpf-hint">{settings.depositInstructions || tr('Your account manager will tell you where to send it.')}</p>
            )}
          </div>
        )}

        {t.status === 'pending' && !hasProof && (
          <div className="dz-card dpf-card">
            <div className="dz-card-head"><h3>{tr('Add proof of payment')}</h3></div>
            <p className="dz-muted dpf-hint">{tr('Once you have sent it, add the transaction ID, a screenshot of the transfer, or both. One of them is enough.')}</p>
            <label className="pg-label" htmlFor="dpf-ref">{tr('Transaction ID or reference')}</label>
            <input id="dpf-ref" type="text" className="pg-field dpf-ref" maxLength={500} autoComplete="off" spellCheck={false} value={reference} onChange={(e) => { setReference(e.target.value); setError('') }} placeholder={tr('Paste the transaction hash or bank reference')} />
            <ScreenshotUploader label={tr('Screenshots (optional if you added the ID)')} images={shots} onChange={(next) => { setShots(next); setError('') }} />
            {error && <div className="form-error u-mt-8" role="alert">{error}</div>}
            <button className="btn-primary pg-start-btn dpf-submit" disabled={busy} onClick={submit}>
              <ShieldCheck size={16} /> {busy ? tr('Sending…') : tr('Submit proof')}
            </button>
            <button type="button" className="dpf-later" onClick={() => navigate('/transaction-history')}>{tr("I'll add it later")}</button>
            <p className="dz-muted dpf-fine">{tr('You can add proof any time from this request in your history. It stays open until your account manager reviews it.')}</p>
          </div>
        )}

        {hasProof && t.status === 'pending' && (
          <div className="dz-card dpf-card dpf-done" role="status">
            <p>{tr('Your account manager will review it and credit your balance once it is confirmed. You will get a notification.')}</p>
            <div className="dpf-actions">
              <Link className="btn-primary pg-start-btn" to="/transaction-history">{tr('View history')}</Link>
              <Link className="dpf-later" to="/dashboard">{tr('Back to dashboard')}</Link>
            </div>
          </div>
        )}

        {reviewed && (
          <div className="dz-card dpf-card dpf-done">
            <div className="dpf-actions">
              <Link className="btn-primary pg-start-btn" to="/transaction-history">{tr('View history')}</Link>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
