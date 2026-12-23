import { useLanguage } from '../context/LanguageContext.jsx'
import LanguageMenu from '../components/LanguageMenu.jsx'
import { useState, useRef } from 'react'
import { Camera, Lock, Wallet, ShieldAlert, Bitcoin, Coins } from 'lucide-react'
import { PhoneTabs } from '../components/PhoneKit.jsx'
import Layout from '../components/Layout.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSupport } from '../context/SupportContext.jsx'
import { CURRENCIES, COUNTRY_CURRENCY } from '../config/currencies.js'
import { CountryField, PhoneFields, splitPhone, joinPhone, dialFor } from '../components/CountryPhoneFields.jsx'
import { CRYPTO_CHAINS, METHOD_LABELS, orderedChains } from '../config/paymentMethods.js'
import { useSettings } from '../context/SettingsContext.jsx'
import PasswordField from '../components/PasswordField.jsx'
import CopyButton from '../components/CopyButton.jsx'
import TwoFactorPanel from '../components/TwoFactorPanel.jsx'
import SupportAccessPanel from '../components/SupportAccessPanel.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'

const METHOD_ICONS = { usdt: Coins, btc: Bitcoin }

export default function Settings() {
  const { t: tr, lang } = useLanguage()
  const { currentUser, updateProfile, changeEmail, changePassword, bindWallet } = useAuth()
  const { createCase } = useSupport()
  const [ptab, setPtab] = useState(() => (typeof window !== 'undefined' && window.location.hash === '#support-access' ? 'security' : 'profile')) // phone section
  const [walletMethod, setWalletMethod] = useState('usdt')
  const { settings } = useSettings()
  // Stage 58: networks listed in the order set in Business Settings; the first is pre-selected until the client picks one.
  const [walletChainPick, setWalletChain] = useState('')
  const walletChains = orderedChains(walletMethod, settings.depositNetworkOrder) || []
  const walletChain = walletChains.includes(walletChainPick) ? walletChainPick : (walletChains[0] || '')
  const [walletAddress, setWalletAddress] = useState('')
  const [walletError, setWalletError] = useState('')
  const [unlinkSent, setUnlinkSent] = useState(false)

  // Stage 62: binding is a one-time, hard-to-undo step (changing it later needs support), so the button only opens a confirmation
  // that shows the exact coin, network and address and asks the client to tick that they checked them.
  const [bindOpen, setBindOpen] = useState(false)
  const [bindError, setBindError] = useState('')
  function handleBindWallet() {
    if (!walletAddress.trim()) return setWalletError(tr('Enter your wallet address first.'))
    setWalletError('')
    setBindError('')
    setBindOpen(true)
  }
  async function confirmBindWallet() {
    const result = await bindWallet(walletMethod, CRYPTO_CHAINS[walletMethod] ? walletChain : null, walletAddress)
    if (result.error) return setBindError(result.error)
    setBindOpen(false)
    setWalletError('')
  }

 async function handleRequestUnlink() {
  const w = currentUser.boundWallet
  const result = await createCase({
    subject: 'Unlink withdrawal wallet',
    category: 'account',
    body: `I'd like to unlink my withdrawal wallet (currently ${METHOD_LABELS[w.method] || w.method}${w.chain ? ` on ${w.chain}` : ''}, ${w.address}) so I can bind a different one. Please help me unlink it.`
  })
  if (result.error) return setWalletError(result.error)
  setUnlinkSent(true)
}
  const fileRef = useRef(null)
  const [form, setForm] = useState({
    name: currentUser.name || '',
    email: currentUser.email || '',
    ...(() => { const sp = splitPhone(currentUser.phone, currentUser.country || 'Nigeria'); return { phoneCode: sp.code, phoneLocal: sp.local } })(),
    country: currentUser.country || 'Nigeria',
    // Defaults to whatever the client's country maps to, but is a
    // free choice from here on — someone living abroad from their
    // home country isn't stuck with the wrong equivalent currency.
    preferredCurrency: currentUser.preferredCurrency || COUNTRY_CURRENCY[currentUser.country || 'Nigeria'] || 'USD',
    avatar: currentUser.avatar || ''
  })
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [emailOpen, setEmailOpen] = useState(false)
  const [emailForm, setEmailForm] = useState({ newEmail: '', password: '' })
  const [emailMsg, setEmailMsg] = useState({ error: '', ok: '' })

  async function handleEmailChange() {
    setEmailMsg({ error: '', ok: '' })
    const result = await changeEmail(emailForm.newEmail, emailForm.password)
    if (result.error) return setEmailMsg({ error: result.error, ok: '' })
    setEmailForm({ newEmail: '', password: '' })
    setEmailOpen(false)
    setEmailMsg({ error: '', ok: 'Email changed. Log in with the new address from now on. We sent a verification code to it, and a notice to the old address.' })
  }

  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [pwError, setPwError] = useState('')
  const [pwSaved, setPwSaved] = useState(false)

  function handleChange(field, value) {
    setForm((f) => {
      const next = { ...f, [field]: value }
      // Changing country re-suggests a currency, but only if the
      // person hasn't already made an explicit currency choice this
      // session — don't fight a deliberate override.
      // Changing country also switches the +code at the start of the phone number.
      if (field === 'country' && dialFor(value)) next.phoneCode = dialFor(value)
      if (field === 'country' && !f._currencyTouched) {
        next.preferredCurrency = COUNTRY_CURRENCY[value] || next.preferredCurrency
      }
      if (field === 'preferredCurrency') next._currencyTouched = true
      return next
    })
    setSaved(false)
  }

  function handleAvatarPick(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => handleChange('avatar', reader.result)
    reader.readAsDataURL(file)
  }

  async function handleSave() {
    const { _currencyTouched, email: _email, phoneCode, phoneLocal, ...rest } = form // email has its own, password-protected change
    setSaveError('')
    const country = (rest.country || '').trim()
    if (!country) return setSaveError('Enter your country name.')
    const profileFields = { ...rest, country, phone: joinPhone(phoneCode, phoneLocal) }
    const result = await updateProfile(profileFields)
    if (result.error) return setSaveError(result.error)
    setSaved(true)
  }

  function handlePwChange(field, value) {
    setPwForm((f) => ({ ...f, [field]: value }))
    setPwError('')
    setPwSaved(false)
  }

  async function handlePasswordSave() {
    if (pwForm.next !== pwForm.confirm) {
      setPwError('New passwords do not match.')
      return
    }
    const result = await changePassword(pwForm.current, pwForm.next)
    if (result.error) {
      setPwError(result.error)
      return
    }
    setPwForm({ current: '', next: '', confirm: '' })
    setPwSaved(true)
  }

  const initials = form.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()

  return (
    <Layout pageTitle={tr('Settings')}>
      <header className="dz-head">
        <h1 className="dz-title">{tr('Settings')}</h1>
        <div className="dz-muted">{tr('Your profile, withdrawal wallet and password. Changes are saved and reflected everywhere right away.')}</div>
      </header>

      <PhoneTabs label={tr('Settings sections')} value={ptab} onChange={setPtab} options={[{ id: 'profile', label: tr('Profile') }, { id: 'security', label: tr('Security') }, { id: 'wallet', label: tr('Wallet') }]} />
      <div className="dz-grid st-grid">
        <div className="dz-main">
          <div className={'dz-card pk-sec' + (ptab === 'profile' ? ' on' : '')}>
            <div className="dz-card-head"><h3>{tr('Profile')}</h3><LanguageMenu /></div>
            <div className="st-avatar-row">
              <button
                type="button"
                className="st-avatar"
                aria-label={tr('Change photo')}
                onClick={() => fileRef.current.click()}
                style={form.avatar ? { background: `url(${form.avatar}) center/cover` } : undefined}
              >
                {!form.avatar && initials}
                <span className="st-avatar-cam"><Camera size={12} /></span>
              </button>
              <input type="file" accept="image/*" ref={fileRef} onChange={handleAvatarPick} className="u-d-none" />
              <div>
                <strong>{form.name || 'Your name'}</strong>
                <div className="dz-muted">{tr('Tap the photo to change it')}</div>
              </div>
            </div>

            <div className="st-form">
              <label className="st-f">
                <span className="pg-label">{tr('Display name')}</span>
                <input className="pg-field" type="text" value={form.name} onChange={(e) => handleChange('name', e.target.value)} />
              </label>
              <label className="st-f">
                <span className="pg-label">{tr('Email')}</span>
                <input className="pg-field" type="email" value={currentUser.email || ''} readOnly />
                {!emailOpen && <button type="button" className="dz-btn dz-btn-o u-mt-8" onClick={() => { setEmailOpen(true); setEmailMsg({ error: '', ok: '' }) }}>{tr('Change email')}</button>}
              </label>
              {emailMsg.ok && <div className="dz-note">{emailMsg.ok}</div>}
              {emailOpen && (
                <div className="st-f">
                  <span className="pg-label">{tr('New email')}</span>
                  <input className="pg-field" type="email" autoComplete="email" value={emailForm.newEmail} onChange={(e) => setEmailForm((f) => ({ ...f, newEmail: e.target.value }))} placeholder="name@example.com" />
                  <span className="pg-label u-mt-8">{tr('Your current password')}</span>
                  <input className="pg-field" type="password" autoComplete="current-password" value={emailForm.password} onChange={(e) => setEmailForm((f) => ({ ...f, password: e.target.value }))} />
                  {emailMsg.error && <div className="form-error u-mt-8">{emailMsg.error}</div>}
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button type="button" className="btn-primary dz-btn" onClick={handleEmailChange} disabled={!emailForm.newEmail || !emailForm.password}>{tr('Save new email')}</button>
                    <button type="button" className="dz-btn dz-btn-o" onClick={() => { setEmailOpen(false); setEmailMsg({ error: '', ok: '' }) }}>{tr('Cancel')}</button>
                  </div>
                </div>
              )}
              <label className="st-f">
                <span className="pg-label">{tr('Phone number')}</span>
                <PhoneFields code={form.phoneCode} local={form.phoneLocal} onCode={(v) => handleChange('phoneCode', v)} onLocal={(v) => handleChange('phoneLocal', v)} />
              </label>
              <label className="st-f">
                <span className="pg-label">{tr('Country')}</span>
                <CountryField value={form.country} onChange={(v) => handleChange('country', v)} />
              </label>
              <label className="st-f st-wide">
                <span className="pg-label">{tr('Display currency')}</span>
                <select className="pg-field" value={form.preferredCurrency} onChange={(e) => handleChange('preferredCurrency', e.target.value)}>
                  {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
                </select>
                <span className="dz-muted st-hint">{tr('Your balance is always tracked in USD. This only controls the approximate equivalent shown next to deposit and withdrawal amounts.')}</span>
              </label>
            </div>

            <button className="btn-primary pg-start-btn" onClick={handleSave}>{tr('Save changes')}</button>
            {saved && <p className="st-ok">{tr('Saved.')}</p>}
            {saveError && <div className="form-error u-mt-10">{saveError}</div>}
          </div>

          <div className={'dz-card pk-sec' + (ptab === 'security' ? ' on' : '')}>
            <div className="dz-card-head"><h3><Lock size={15} className="st-ico" />{tr('Change password')}</h3></div>
            {pwError && <div className="form-error u-mb-14">{pwError}</div>}
            <div className="st-form">
              <label className="st-f st-wide">
                <span className="pg-label">{tr('Current password')}</span>
                <PasswordField variant="plain" value={pwForm.current} onChange={(e) => handlePwChange('current', e.target.value)} style={{}} className="pg-field" autoComplete="current-password" />
              </label>
              <label className="st-f">
                <span className="pg-label">{tr('New password')}</span>
                <PasswordField variant="plain" value={pwForm.next} onChange={(e) => handlePwChange('next', e.target.value)} style={{}} className="pg-field" minLength={8} autoComplete="new-password" />
              </label>
              <label className="st-f">
                <span className="pg-label">{tr('Confirm new password')}</span>
                <PasswordField variant="plain" value={pwForm.confirm} onChange={(e) => handlePwChange('confirm', e.target.value)} style={{}} className="pg-field" minLength={8} autoComplete="new-password" />
              </label>
            </div>
            <button className="btn-primary pg-start-btn" onClick={handlePasswordSave}>{tr('Update password')}</button>
            {pwSaved && <p className="st-ok">{tr('Password updated.')}</p>}
          </div>

          {currentUser.role === 'admin' && <TwoFactorPanel />}
          {currentUser.role === 'user' && <SupportAccessPanel on={ptab === 'security'} />}
        </div>

        <aside className="dz-side st-side">
          <div className={'dz-card pk-sec' + (ptab === 'profile' ? ' on' : '')}>
            <div className="dz-label">{tr('Account ID')}</div>
            <div className="st-id">
              <span className="mono">{currentUser.uid}</span>
              <CopyButton value={currentUser.uid} label={tr('Copy account ID')} />
            </div>
            <p className="dz-muted st-hint">{tr("Have this ready when contacting support. It identifies your account precisely and can help you back in if you're ever locked out.")}</p>
          </div>

          <div className={'dz-card pk-sec' + (ptab === 'wallet' ? ' on' : '')}>
            <div className="dz-card-head"><h3><Wallet size={15} className="st-ico" />{tr('Withdrawal wallet')}</h3></div>
            {currentUser.boundWallet ? (
              <>
                <p className="dz-muted st-hint">
                  Withdrawals are only ever sent here. This keeps a withdrawal safe even if someone else gets into your account, since they can't redirect it without support's help.
                </p>
                <div className="st-wallet">
                  <div className="icon-badge">
                    {(() => { const Icon = METHOD_ICONS[currentUser.boundWallet.method] || Wallet; return <Icon size={16} /> })()}
                  </div>
                  <div className="u-minw-0">
                    <strong>
                      {METHOD_LABELS[currentUser.boundWallet.method] || currentUser.boundWallet.method}
                      {currentUser.boundWallet.chain ? ` · ${currentUser.boundWallet.chain}` : ''}
                    </strong>
                    <div className="st-addr">
                      <span>{currentUser.boundWallet.address}</span>
                      <CopyButton value={currentUser.boundWallet.address} label={tr('Copy wallet address')} />
                    </div>
                  </div>
                </div>
                {currentUser.boundWallet.boundBy === 'support' && (
                  <div className="support-note" role="note" id="wallet-by-support">
                    <ShieldAlert size={16} aria-hidden="true" />
                    <div>
                      <strong>{tr('Saved by support')}{currentUser.boundWallet.boundByAdminName ? ` (${currentUser.boundWallet.boundByAdminName})` : ''}.</strong>{' '}
                      {currentUser.boundWallet.disputed
                        ? tr('This wallet is under review, so withdrawals to it are paused.')
                        : (currentUser.boundWallet.holdUntil && new Date(currentUser.boundWallet.holdUntil) > new Date()
                            ? `${tr('Withdrawals to this wallet open on')} ${new Date(currentUser.boundWallet.holdUntil).toLocaleString(lang === 'en' ? undefined : lang, { dateStyle: 'medium', timeStyle: 'short' })}. `
                            : '')}
                      {!currentUser.boundWallet.disputed && (
                        <button type="button" className="sa-report" onClick={() => { setPtab('security'); setTimeout(() => document.getElementById('support-access')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 80) }}>
                          {tr('Not your address? Report the support visit')}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {unlinkSent ? (
                  <p className="st-ok">{tr("Request sent. Support will follow up to verify it's really you before unlinking anything.")}</p>
                ) : (
                  <button className="dz-btn-o st-unlink" onClick={handleRequestUnlink}>
                    <ShieldAlert size={14} /> Request to unlink
                  </button>
                )}
                {walletError && <div className="form-error u-mt-10">{walletError}</div>}
              </>
            ) : (
              <>
                <p className="dz-muted st-hint">
                  {tr("Bind one wallet address on one network before your first withdrawal. Every future withdrawal goes only there. This is a one-time setup; changing it later needs support's help, on purpose.")}
                </p>
                <div className="st-methods">
                  {Object.keys(METHOD_ICONS).map((m) => {
                    const Icon = METHOD_ICONS[m]
                    return (
                      <button
                        key={m}
                        type="button"
                        className={'pg-method' + (walletMethod === m ? ' on' : '')}
                        onClick={() => { setWalletMethod(m); setWalletChain('') }}
                      >
                        <Icon size={15} /> {METHOD_LABELS[m]}
                      </button>
                    )
                  })}
                </div>
                <select className="pg-field u-mb-10" value={walletChain} onChange={(e) => setWalletChain(e.target.value)}>
                  {walletChains.map((chain) => <option key={chain} value={chain}>{chain}</option>)}
                </select>
                <input className="pg-field u-mb-10" type="text" value={walletAddress} onChange={(e) => setWalletAddress(e.target.value)} placeholder={tr('Wallet address')} />
                {walletError && <div className="form-error">{walletError}</div>}
                <button className="btn-primary pg-start-btn" onClick={handleBindWallet}>{tr('Bind wallet')}</button>
                <ConfirmDialog
                  open={bindOpen}
                  title={tr('Bind this withdrawal wallet?')}
                  description={tr("Every withdrawal will be sent only to this address. Changing it later needs support's help, on purpose.")}
                  facts={[
                    { label: tr('Coin'), value: METHOD_LABELS[walletMethod] || walletMethod },
                    ...(CRYPTO_CHAINS[walletMethod] ? [{ label: tr('Network'), value: walletChain }] : []),
                    { label: tr('Address'), value: walletAddress.trim(), mono: true }
                  ]}
                  warning={tr("Funds sent to a wrong address or the wrong network can't be recovered.")}
                  checkLabel={tr('I have checked the address and the network are correct.')}
                  confirmLabel={tr('Yes, bind this wallet')}
                  error={bindError}
                  onConfirm={confirmBindWallet}
                  onCancel={() => { setBindOpen(false); setBindError('') }}
                />
              </>
            )}
          </div>
        </aside>
      </div>
    </Layout>
  )
}
