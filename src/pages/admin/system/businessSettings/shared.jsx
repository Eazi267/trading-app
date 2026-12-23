import { useState } from 'react'
import { ChevronRight, Coins, Bitcoin, Landmark } from 'lucide-react'

// Shared bits for the Business Settings page and its dialogs (round 3 split).
export const METHOD_ICONS = { usdt: Coins, btc: Bitcoin, bank: Landmark }

export const inputStyle = { display: 'block', width: '100%', marginTop: 6, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface-2)', color: 'var(--text)', fontSize: 14, boxSizing: 'border-box' }

export const SAMPLE_ABOUT_HTML = `<h2>About Us</h2>
<p>We help account managers oversee client portfolios with a transparent, auditable record of every deposit, withdrawal, and result.</p>
<h2>Our approach</h2>
<p>Every balance is calculated from real transaction records — never a number typed in by hand. Session results are reviewed by a real account manager before they ever touch a client's balance.</p>
<p>Plain text works fine too — you don't need any tags at all if you'd rather just write it out.</p>`

export const SAMPLE_PRIVACY_HTML = `<h2>Privacy Policy</h2>
<p>We collect only the information needed to manage your account: your name, email, and the documents you submit for identity verification.</p>
<h2>How we use it</h2>
<ul>
  <li>To manage your deposits, withdrawals, and sessions</li>
  <li>To verify your identity where required</li>
  <li>To contact you about your account</li>
</ul>
<p>We never sell your information to third parties.</p>`
export const labelStyle = { fontSize: 12.5, color: 'var(--text-muted)' }

// One card in the settings grid: icon, label, a one-line status, and
// a chevron. Tapping opens the matching focused dialog.
export function SettingRow({ icon: Icon, label, hint, onClick }) {
  return (
    <button type="button" className="bs-card" onClick={onClick}>
      <span className="bs-ico"><Icon size={18} /></span>
      <span className="bs-text">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <ChevronRight size={16} className="bs-chev" />
    </button>
  )
}

export function ModalSaveButton({ onClick, saved, children = 'Save' }) {
  return (
    <div className="u-mt-14 bs-savebar">
      <button type="button" className="btn-primary bs-save" onClick={onClick}>
        {children}
      </button>
      {saved && <span style={{ marginLeft: 10, fontSize: 12.5, color: 'var(--success)' }}>Saved.</span>}
    </div>
  )
}

export function useSavedFlag() {
  const [saved, setSaved] = useState(false)
  function flash() {
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }
  return [saved, flash]
}
