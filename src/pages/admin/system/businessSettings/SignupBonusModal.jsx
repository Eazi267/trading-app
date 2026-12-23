import { useState } from 'react'
import Modal from '../../../../components/Modal.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Stage 41: the first-deposit bonus. Two ways to pay it:
//  - a fixed amount when the client signs up (the original way), or
//  - a percentage of the client's FIRST approved deposit (new). Example: 100% and a $50 deposit = a $50 bonus,
//    so $100 reaches the account, each part recorded as its own transaction.
// Everything is saved together with Save, so the server always sees a complete, checked set of rules.
// (Admin pages stay in English on purpose — only client pages are translated.)

const LOCK_OPTIONS = [
  { value: 'none', label: 'No lock' },
  { value: 'sessions', label: 'Until N sessions are done' },
  { value: 'days', label: 'For N days' }
]

function SignupForm({ settings, updateSettings, signupBonusAmount, setSignupBonusAmount, signupSaved, flashSignup }) {
  const rules = settings.firstDepositBonus || {}
  const [enabled, setEnabled] = useState(!!settings.signupBonusEnabled)
  const [mode, setMode] = useState(settings.signupBonusMode || 'fixed')
  const [percent, setPercent] = useState(String(rules.percent ?? 100))
  const [minDeposit, setMinDeposit] = useState(String(rules.minDeposit ?? 10))
  const [maxBonus, setMaxBonus] = useState(rules.maxBonus == null ? '' : String(rules.maxBonus))
  const [lockType, setLockType] = useState(rules.lock?.type || 'none')
  const [lockValue, setLockValue] = useState(String(rules.lock?.value ?? 3))
  const [error, setError] = useState('')

  const example = (() => {
    const p = Number(percent), cap = maxBonus === '' ? Infinity : Number(maxBonus)
    if (!Number.isFinite(p) || p <= 0) return null
    const bonus = Math.min(Math.round(50 * p) / 100, cap)
    return `A $50.00 first deposit earns a $${bonus.toFixed(2)} bonus, so $${(50 + bonus).toFixed(2)} reaches the account.`
  })()

  async function save() {
    setError('')
    const updates = { signupBonusEnabled: enabled, signupBonusMode: mode, signupBonusAmount: Math.max(0, Number(signupBonusAmount) || 0) }
    if (mode === 'first_deposit_percent') {
      const p = Number(percent)
      if (!Number.isFinite(p) || p <= 0 || p > 300) return setError('The percentage must be more than 0 and at most 300.')
      const min = Number(minDeposit || 0)
      if (!Number.isFinite(min) || min < 0) return setError('The minimum deposit cannot be negative.')
      const cap = maxBonus === '' ? null : Number(maxBonus)
      if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) return setError('The maximum bonus must be more than 0, or left empty for no cap.')
      const lv = Number(lockValue)
      if (lockType !== 'none' && (!Number.isInteger(lv) || lv < 1 || lv > 365)) return setError('The lock must be a whole number from 1 to 365.')
      updates.firstDepositBonus = { percent: p, minDeposit: min, maxBonus: cap, lock: { type: lockType, value: lockType === 'none' ? null : lv } }
    }
    const result = await updateSettings(updates)
    if (result?.error) return setError(result.error)
    flashSignup()
  }

  return (
    <>
      <div className="u-xhkpowp">
        <span>
          <strong className="u-fs-13_5">First-deposit bonus enabled</strong>
          <div className="u-fs-12_c-text-muted">Off by default. Turn on once the rules below are set, then press Save.</div>
        </span>
        <ToggleSwitch checked={enabled} onChange={setEnabled} />
      </div>

      <div style={{ ...labelStyle, marginTop: 14 }}>How is it paid?</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
        <label className="u-x1pcj71">
          <input type="radio" name="bonusMode" checked={mode === 'fixed'} onChange={() => setMode('fixed')} />
          <span><strong>A fixed amount when they sign up</strong><div className="u-fs-12_c-text-muted">The original way: the same amount for every new client, whatever they deposit.</div></span>
        </label>
        <label className="u-x1pcj71">
          <input type="radio" name="bonusMode" checked={mode === 'first_deposit_percent'} onChange={() => setMode('first_deposit_percent')} />
          <span><strong>A percentage of their first deposit</strong><div className="u-fs-12_c-text-muted">Paid when an admin approves the client's first deposit, worked out on the amount actually approved.</div></span>
        </label>
      </div>

      {mode === 'fixed' ? (
        <label style={{ ...labelStyle, display: 'block', marginTop: 14 }}>
          Signup bonus amount (USD)
          <input type="number" min="0" step="1" value={signupBonusAmount} onChange={(e) => setSignupBonusAmount(e.target.value)} style={{ ...inputStyle, maxWidth: 200 }} />
        </label>
      ) : (
        <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <label style={labelStyle}>Bonus (% of the first deposit)
            <input type="number" min="1" max="300" step="any" value={percent} onChange={(e) => setPercent(e.target.value)} style={inputStyle} />
          </label>
          <label style={labelStyle}>Minimum first deposit (USD)
            <input type="number" min="0" step="1" value={minDeposit} onChange={(e) => setMinDeposit(e.target.value)} style={inputStyle} />
          </label>
          <label style={labelStyle}>Maximum bonus (USD, empty = no cap)
            <input type="number" min="0" step="1" value={maxBonus} onChange={(e) => setMaxBonus(e.target.value)} style={inputStyle} />
          </label>
          <label style={labelStyle}>Withdrawal lock
            <select value={lockType} onChange={(e) => setLockType(e.target.value)} style={inputStyle}>
              {LOCK_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          {lockType !== 'none' && (
            <label style={labelStyle}>{lockType === 'sessions' ? 'Number of sessions' : 'Number of days'}
              <input type="number" min="1" max="365" step="1" value={lockValue} onChange={(e) => setLockValue(e.target.value)} style={inputStyle} />
            </label>
          )}
          <p className="u-xsiiglh">
            {example && <><strong>Example:</strong> {example} </>}
            The client can trade with the bonus at once; only withdrawing it waits for the lock. The bonus is its own transaction, shown in their history and statements.
          </p>
        </div>
      )}

      {error && <div role="alert" style={{ marginTop: 12, color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
      <ModalSaveButton onClick={save} saved={signupSaved} />
    </>
  )
}

export default function SignupBonusModal({ flashSignup, openModal, setOpenModal, setSignupBonusAmount, settings, signupBonusAmount, signupSaved, updateSettings }) {
  return (
    <Modal open={openModal === 'signup'} onClose={() => setOpenModal(null)} title="Signup bonus" description="A real transaction granted once per real client. Choose a fixed amount at sign-up, or a percentage of their first deposit.">
      <SignupForm settings={settings} updateSettings={updateSettings} signupBonusAmount={signupBonusAmount} setSignupBonusAmount={setSignupBonusAmount} signupSaved={signupSaved} flashSignup={flashSignup} />
    </Modal>
  )
}
