import { useEffect, useState } from 'react'
import { Send, BookOpen, ChevronDown } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { apiRequest } from '../../../../api/client.js'
import { ModalSaveButton, inputStyle, labelStyle, useSavedFlag } from './shared.jsx'

// Business Settings -> Email settings.
//  1. Is the server really able to send email? (status + "send me a test email")
//  2. Step-by-step set-up for Gmail (testing) and Brevo (launch)
//  3. Sender name, reply-to, welcome email, support emails, signature (all saved on the server, not in public settings)
// The provider's password is NEVER typed here: it lives in server/.env, so it can't leak through the website.

const GMAIL_ENV = `EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=yourname@gmail.com
SMTP_PASS=the16letterapppassword
EMAIL_FROM=Your Site <yourname@gmail.com>`

const BREVO_ENV = `EMAIL_PROVIDER=smtp
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=the login Brevo shows you
SMTP_PASS=the SMTP key you generated
EMAIL_FROM=Your Site <support@yourdomain.com>`

function StatusCard({ setup, onTest, testing, testResult }) {
  if (!setup) return <div className="em-status"><small>Checking the email set-up…</small></div>
  const real = setup.mode === 'smtp' || setup.mode === 'resend'
  const tone = real ? 'em-ok' : setup.mode === 'console' ? 'em-warn' : 'em-bad'
  const title = real ? 'Real email is switched on'
    : setup.mode === 'console' ? 'Test mode: emails are written to the server log, not delivered'
    : setup.chosen === 'none' ? 'Email is not set up yet' : 'Email is half set up'
  return (
    <div className={'em-status ' + tone}>
      <div className="em-status-top"><span className="em-dot" /><strong>{title}</strong></div>
      {real && <small>Sending through <strong>{setup.mode === 'smtp' ? setup.host : 'Resend'}</strong> as <strong>{setup.fromAddress}</strong>. The sender address comes from the server file, so nobody can change it from this page.</small>}
      {!real && setup.missing?.length > 0 && (
        <>
          <small>The server file <span className="em-code">server/.env</span> is missing:</small>
          <div className="em-missing">{setup.missing.map((m) => <code key={m}>{m}</code>)}</div>
        </>
      )}
      {!real && setup.mode !== 'console' && !setup.missing?.length && <small>Open the steps below to connect a provider.</small>}
      <div className="em-row">
        <button type="button" className="em-btn" onClick={onTest} disabled={testing}><Send size={14} /> {testing ? 'Sending…' : 'Send test email to me'}</button>
        {testResult && <span className={'em-result ' + (testResult.ok ? 'good' : 'bad')}>{testResult.text}</span>}
      </div>
    </div>
  )
}

function SetupGuide() {
  const [tab, setTab] = useState('gmail')
  return (
    <details className="em-guide">
      <summary><BookOpen size={15} /> Step-by-step: connect a mail provider <ChevronDown size={15} style={{ marginLeft: 'auto' }} /></summary>
      <div className="em-guide-body">
        <p className="em-note" style={{ margin: '8px 0 0' }}>
          Why a provider? Websites cannot send email on their own. A provider (Gmail, Brevo…) is the post office: your server hands it the letter and it delivers it. You only do this once.
        </p>
        <div className="em-tabs" role="group" aria-label="Choose a provider">
          <button type="button" className="em-tab" aria-pressed={tab === 'gmail'} onClick={() => setTab('gmail')}>Gmail (for testing)</button>
          <button type="button" className="em-tab" aria-pressed={tab === 'brevo'} onClick={() => setTab('brevo')}>Brevo (for launch)</button>
        </div>

        {tab === 'gmail' ? (
          <>
            <p className="em-note">Fastest way to see real emails arrive. Free, but limited to about 500 a day and the sender is your Gmail address. Use a Gmail account made just for this.</p>
            <ol>
              <li>Sign in to that Gmail account. Open <strong>Google Account → Security</strong> and turn on <strong>2-Step Verification</strong> (Google only allows app passwords after this).</li>
              <li>Open <span className="em-code">myaccount.google.com/apppasswords</span>, name it after your site, press <strong>Create</strong> and copy the 16-letter password. Google shows it once.</li>
              <li>Open the file <span className="em-code">server/.env</span> in VS Code and add these lines, with your own address and password (no spaces in the password):</li>
            </ol>
            <pre className="em-pre">{GMAIL_ENV}</pre>
            <ol start={4}>
              <li>Stop the server (Ctrl+C in its terminal) and start it again with <span className="em-code">npm run dev</span>. The server only reads <span className="em-code">.env</span> when it starts.</li>
              <li>Come back here and press <strong>Send test email to me</strong>. The card above turns green when it works.</li>
            </ol>
          </>
        ) : (
          <>
            <p className="em-note">A proper email service for real clients. Free plan available, better delivery, and it lets you send from your own address. Do this before you launch.</p>
            <ol>
              <li>Create a free account at <span className="em-code">brevo.com</span>.</li>
              <li>Add and confirm a <strong>sender</strong>: the address clients will see (for example <span className="em-code">support@yourdomain.com</span>). Brevo emails that address a confirmation link. Menu name: <em>Senders, Domains &amp; Dedicated IPs</em>.</li>
              <li>Open <span className="em-code">app.brevo.com/settings/keys/smtp</span>. On the <strong>SMTP</strong> tab copy the <strong>Login</strong> and press <strong>Generate a new SMTP key</strong>. Use the SMTP key, not an API key.</li>
              <li>Add these lines to <span className="em-code">server/.env</span>. <span className="em-code">EMAIL_FROM</span> must be the sender you confirmed in step 2:</li>
            </ol>
            <pre className="em-pre">{BREVO_ENV}</pre>
            <ol start={5}>
              <li>Restart the server, then press <strong>Send test email to me</strong>.</li>
              <li>Once you own a domain, also <strong>authenticate it</strong> in Brevo (it shows a few DNS records to add where you bought the domain). Without that, many inboxes put your emails in spam.</li>
            </ol>
          </>
        )}
        <p className="em-note"><strong>Keep it secret.</strong> The password stays in <span className="em-code">server/.env</span> only. Never paste it into this website, a chat or GitHub. If it leaks, make a new one and delete the old one.</p>
        <p className="em-note"><strong>If the test fails</strong>, the red message tells you which part to check: password, server name and port, or sender address.</p>
      </div>
    </details>
  )
}

const same = (a, b) => a.subject === b.subject && a.body === b.body

export default function EmailSettingsModal({ openModal, setOpenModal }) {
  const open = openModal === 'email'
  const [setup, setSetup] = useState(null)
  const [cfg, setCfg] = useState(null)
  const [error, setError] = useState('')
  const [saved, flashSaved] = useSavedFlag()
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  useEffect(() => {
    if (!open) return
    setError(''); setTestResult(null)
    apiRequest('/api/admin/email/status').then((r) => r.setup && setSetup(r.setup))
    apiRequest('/api/admin/email/templates').then((r) => (r.error ? setError(r.error) : setCfg(r)))
  }, [open])

  async function sendTest() {
    setTesting(true); setTestResult(null)
    const r = await apiRequest('/api/admin/email/test', { method: 'POST' })
    setTesting(false)
    if (r.setup) setSetup(r.setup)
    setTestResult(r.status === 'sent' ? { ok: true, text: r.message } : { ok: false, text: r.message || r.error || 'The test failed.' })
  }

  function setTpl(key, patch) {
    setCfg((c) => ({ ...c, templates: { ...c.templates, [key]: { ...c.templates[key], ...patch } } }))
  }

  async function save() {
    setSaving(true); setError('')
    const templates = {}
    for (const [key, t] of Object.entries(cfg.templates)) {
      // Wording identical to the standard text is stored as "no change", so later improvements to the standard text still reach it.
      templates[key] = same(t, t.default) ? null : { subject: t.subject, body: t.body }
    }
    const r = await apiRequest('/api/admin/email/templates', {
      method: 'PUT',
      body: {
        fromName: cfg.fromName, replyTo: cfg.replyTo, welcomeEnabled: cfg.welcomeEnabled,
        signature: cfg.signature === cfg.defaults.signature ? '' : cfg.signature, templates
      }
    })
    setSaving(false)
    if (r.error) return setError(r.error)
    setCfg(r); flashSaved()
  }

  const keys = cfg ? Object.keys(cfg.templates) : []
  const supportKeys = keys.filter((k) => k !== 'welcome')

  return (
    <Modal open={open} onClose={() => setOpenModal(null)} title="Email settings" description="Connect a mail provider, then choose how your welcome and support emails read." wide>
      <StatusCard setup={setup} onTest={sendTest} testing={testing} testResult={testResult} />
      <SetupGuide />

      {error && <div className="form-error u-mb-10">{error}</div>}
      {!cfg ? (!error && <p className="em-note">Loading…</p>) : (
        <>
          <section className="em-section" style={{ marginTop: 4 }}>
            <h3>Sender</h3>
            <p className="em-note" style={{ margin: '0 0 8px' }}>
              The address itself ({setup?.fromAddress || 'EMAIL_FROM in server/.env'}) is fixed on the server and must be one your provider verified. Here you choose the name people see and where their replies go.
            </p>
            <div className="em-grid2">
              <label style={labelStyle}>
                Sender name
                <input type="text" maxLength={60} placeholder="Your Site Support" value={cfg.fromName} onChange={(e) => setCfg({ ...cfg, fromName: e.target.value })} style={inputStyle} />
              </label>
              <label style={labelStyle}>
                Reply-to address (optional)
                <input type="email" maxLength={120} placeholder="support@yourdomain.com" value={cfg.replyTo} onChange={(e) => setCfg({ ...cfg, replyTo: e.target.value })} style={inputStyle} />
              </label>
            </div>
          </section>

          <section className="em-section">
            <div className="em-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <span>
                <h3>Welcome email</h3>
                <div className="em-note">Sent once, right after someone signs up. A failure here never stops the sign-up.</div>
              </span>
              <ToggleSwitch checked={cfg.welcomeEnabled} onChange={(v) => setCfg({ ...cfg, welcomeEnabled: v })} />
            </div>
            {cfg.welcomeEnabled && (
              <div className="em-tpl-body" style={{ padding: '10px 0 0' }}>
                <label style={labelStyle}>
                  Subject
                  <input type="text" maxLength={150} value={cfg.templates.welcome.subject} onChange={(e) => setTpl('welcome', { subject: e.target.value })} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  Text
                  <textarea rows={9} maxLength={5000} value={cfg.templates.welcome.body} onChange={(e) => setTpl('welcome', { body: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
                </label>
                {!same(cfg.templates.welcome, cfg.templates.welcome.default) && (
                  <div><button type="button" className="em-btn" onClick={() => setTpl('welcome', { subject: cfg.templates.welcome.default.subject, body: cfg.templates.welcome.default.body })}>Use the standard wording</button></div>
                )}
              </div>
            )}
          </section>

          <section className="em-section">
            <h3>Support emails</h3>
            <p className="em-note" style={{ margin: '0 0 4px' }}>
              Staff with the support permission send these from a client's <strong>Contact</strong> tab. They are never sent automatically, and nothing from the case's internal notes is ever copied in.
            </p>
            {supportKeys.map((k) => {
              const t = cfg.templates[k]
              const changed = !same(t, t.default)
              return (
                <details key={k} className="em-tpl">
                  <summary><span>{t.label.replace(/^Support: /, '')}</span>{changed && <span className="em-badge">Edited</span>}</summary>
                  <div className="em-tpl-body">
                    <label style={labelStyle}>
                      Subject
                      <input type="text" maxLength={150} value={t.subject} onChange={(e) => setTpl(k, { subject: e.target.value })} style={inputStyle} />
                    </label>
                    <label style={labelStyle}>
                      Text
                      <textarea rows={7} maxLength={5000} value={t.body} onChange={(e) => setTpl(k, { body: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
                    </label>
                    {changed && <div><button type="button" className="em-btn" onClick={() => setTpl(k, { subject: t.default.subject, body: t.default.body })}>Use the standard wording</button></div>}
                  </div>
                </details>
              )
            })}
            <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
              Signature at the end of every support email
              <textarea rows={3} maxLength={400} value={cfg.signature} onChange={(e) => setCfg({ ...cfg, signature: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
            </label>
          </section>

          <div className="em-note" style={{ marginTop: 14 }}>
            Fill-in words you can use in subjects and texts:
            <div style={{ marginTop: 6 }}>
              <code className="em-code">{'{{name}}'}</code> the client's name · <code className="em-code">{'{{brand}}'}</code> your site name · <code className="em-code">{'{{email}}'}</code> their address · <code className="em-code">{'{{case}}'}</code> the case reference · <code className="em-code">{'{{message}}'}</code> what the staff member types when sending.
            </div>
          </div>

          <ModalSaveButton onClick={save} saved={saved}>{saving ? 'Saving…' : 'Save'}</ModalSaveButton>
        </>
      )}
    </Modal>
  )
}
