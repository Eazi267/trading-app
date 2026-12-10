import Modal from '../../components/Modal.jsx'
import ToggleSwitch from '../../components/ToggleSwitch.jsx'
import { ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function EmailSettingsModal({ emailCfg, emailSaved, flashEmail, openModal, setEmailCfg, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'email'} onClose={() => setOpenModal(null)} title="Email settings" description="No real email leaves this platform yet — see the note below. Everything here is stored and ready for when a real provider is connected.">
        <div className="u-xhkpowp">
          <span>
            <strong className="u-fs-13_5">Email sending enabled</strong>
            <div className="u-fs-12_c-text-muted">
              Off by default. Turn off if you already forward client emails through your own system — this
              keeps Pulse from also trying to send and creating duplicates.
            </div>
          </span>
          <ToggleSwitch checked={settings.emailSendingEnabled} onChange={(val) => updateSettings({ emailSendingEnabled: val })} />
        </div>

        <p className="u-xiut06i">
          Real sending needs a backend to hold a mail provider's API key — that can't live safely in the browser.
          Until that's wired up, every email the app would send is logged to the <strong>Email Outbox</strong> page
          instead, so you can see exactly what would go out.
        </p>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <label style={{ ...labelStyle, flex: 1 }}>
            From name
            <input type="text" placeholder="Your Company" value={emailCfg.emailFromName} onChange={(e) => setEmailCfg({ ...emailCfg, emailFromName: e.target.value })} style={inputStyle} />
          </label>
          <label style={{ ...labelStyle, flex: 1 }}>
            From address
            <input type="email" placeholder="support@yourdomain.com" value={emailCfg.emailFromAddress} onChange={(e) => setEmailCfg({ ...emailCfg, emailFromAddress: e.target.value })} style={inputStyle} />
          </label>
        </div>
        <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '-8px 0 16px' }}>
          Use your own domain, not a shared one — otherwise real email providers flag it as spoofed.
        </p>

        <label style={labelStyle}>
          Welcome email subject
          <input type="text" value={emailCfg.welcomeEmailSubject} onChange={(e) => setEmailCfg({ ...emailCfg, welcomeEmailSubject: e.target.value })} style={inputStyle} />
        </label>
        <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
          Welcome email body
          <textarea rows={4} value={emailCfg.welcomeEmailBody} onChange={(e) => setEmailCfg({ ...emailCfg, welcomeEmailBody: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
        </label>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '4px 0 0' }}>Use {'{{name}}'} to insert the client's name.</p>
        <ModalSaveButton onClick={() => { updateSettings(emailCfg); flashEmail() }} saved={emailSaved} />
      </Modal>
  )
}
