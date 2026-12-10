import OtherSettingsModal from './adminBusinessSettings/OtherSettingsModal.jsx'
import AboutModal from './adminBusinessSettings/AboutModal.jsx'
import CookiesModal from './adminBusinessSettings/CookiesModal.jsx'
import TermsModal from './adminBusinessSettings/TermsModal.jsx'
import PrivacyModal from './adminBusinessSettings/PrivacyModal.jsx'
import HelpPageModal from './adminBusinessSettings/HelpPageModal.jsx'
import BlockchainModal from './adminBusinessSettings/BlockchainModal.jsx'
import EmailSettingsModal from './adminBusinessSettings/EmailSettingsModal.jsx'
import WithdrawalSetupModal from './adminBusinessSettings/WithdrawalSetupModal.jsx'
import DepositSetupModal from './adminBusinessSettings/DepositSetupModal.jsx'
import InvestmentTiersModal from './adminBusinessSettings/InvestmentTiersModal.jsx'
import CurrencyModal from './adminBusinessSettings/CurrencyModal.jsx'
import SignupBonusModal from './adminBusinessSettings/SignupBonusModal.jsx'
import EventBonusesModal from './adminBusinessSettings/EventBonusesModal.jsx'
import CompanyInfoModal from './adminBusinessSettings/CompanyInfoModal.jsx'
import LogoModal from './adminBusinessSettings/LogoModal.jsx'
import IdsModal from './adminBusinessSettings/IdsModal.jsx'
import { useState } from 'react'
import ColorSchemeEditor from '../components/ColorSchemeEditor.jsx'
import { Image, Info, Hash, Gift, PartyPopper, DollarSign, ArrowDownToLine, ArrowUpFromLine, Mail, HelpCircle, FileText, Shield, Palette, Settings as SettingsIcon, ShieldCheck, Layers } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import Modal from '../components/Modal.jsx'
import { useSettings } from '../context/SettingsContext.jsx'

import { SettingRow, useSavedFlag } from './adminBusinessSettings/shared.jsx'

export default function AdminBusinessSettings() {
  const { settings, updateSettings, resetSettings, brand } = useSettings()
  const [openModal, setOpenModal] = useState(null) // which row's modal is open, or null

  // --- Investment tiers ---
  // Direct-to-settings updates (no separate draft state), same
  // pattern as the deposit/withdrawal method toggles elsewhere in
  // this file — every keystroke is already the saved value, nothing
  // extra to sync or lose on an accidental navigation away.
  function updateTierField(list, index, field, value) {
    const next = [...settings[list]]
    next[index] = { ...next[index], [field]: value }
    updateSettings({ [list]: next })
  }
  function updateTierRange(list, index, rangeKey, subKey, value) {
    const next = [...settings[list]]
    next[index] = { ...next[index], [rangeKey]: { ...next[index][rangeKey], [subKey]: value } }
    updateSettings({ [list]: next })
  }
  function addTier() {
    const n = settings.tiers.length + 1
    updateSettings({
      tiers: [...settings.tiers, {
        id: `tier_${Date.now()}`, name: `Tier ${n}`, description: '',
        maxPayoutMultiplier: 3, minDeposit: 100, maxDeposit: 999,
        durationDays: 3, durationRange: { min: 1, max: 7 },
        leverageRange: { min: 1, max: 100 }, defaultLeverage: 2
      }]
    })
  }
  function removeTier(index) {
    if (settings.tiers.length <= 1) return // at least one visible tier must always exist
    updateSettings({ tiers: settings.tiers.filter((_, i) => i !== index) })
  }
  function addVipTier() {
    updateSettings({
      vipTiers: [...settings.vipTiers, {
        id: `vip_${Date.now()}`, name: 'New VIP tier', description: 'Admin-assigned only.',
        maxPayoutMultiplier: 10, minDeposit: 0, maxDeposit: Infinity,
        durationDays: 7, durationRange: { min: 1, max: 30 },
        leverageRange: { min: 1, max: 1000 }, defaultLeverage: 10, hidden: true
      }]
    })
  }
  function removeVipTier(index) {
    updateSettings({ vipTiers: settings.vipTiers.filter((_, i) => i !== index) })
  }

  // --- Brand + logo/favicon ---
  const [brandName, setBrandName] = useState(settings.brandName)
  const [brandTagline, setBrandTagline] = useState(settings.brandTagline)
  const [brandSaved, flashBrand] = useSavedFlag()
  function handleFileUpload(field, file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => updateSettings({ [field]: reader.result })
    reader.readAsDataURL(file)
  }

  // --- Company info ---
  const [companyInfo, setCompanyInfo] = useState({
    companyAddress: settings.companyAddress, companyPhone: settings.companyPhone,
    companyEmail: settings.companyEmail, metaTitle: settings.metaTitle, metaDescription: settings.metaDescription
  })
  const [companySaved, flashCompany] = useSavedFlag()

  // --- Signup bonus ---
  const [signupBonusAmount, setSignupBonusAmount] = useState(settings.signupBonusAmount)
  const [signupSaved, flashSignup] = useSavedFlag()

  // --- Currency ---

  // --- Deposit / withdrawal ---
  const [depositCfg, setDepositCfg] = useState({ depositMin: settings.depositMin, depositMax: settings.depositMax, depositInstructions: settings.depositInstructions })
  // Local draft of the per-method/per-network reference text, keyed
  // the same way settings.cryptoDepositInfo is (method -> chain ->
  // text). Edited freely here, only written back to settings on Save
  // — same "draft state, commit on save" pattern as depositCfg above.
  const [cryptoInfoDraft, setCryptoInfoDraft] = useState(settings.cryptoDepositInfo || {})
  const [cryptoInfoSaved, flashCryptoInfo] = useSavedFlag()
  const [withdrawalCfg, setWithdrawalCfg] = useState({ withdrawalMin: settings.withdrawalMin, withdrawalMax: settings.withdrawalMax, withdrawalInstructions: settings.withdrawalInstructions })
  const [depositSaved, flashDeposit] = useSavedFlag()
  const [withdrawalSaved, flashWithdrawal] = useSavedFlag()

  // --- Welcome email ---
  const [emailCfg, setEmailCfg] = useState({
    welcomeEmailSubject: settings.welcomeEmailSubject, welcomeEmailBody: settings.welcomeEmailBody,
    emailFromName: settings.emailFromName, emailFromAddress: settings.emailFromAddress
  })
  const [emailSaved, flashEmail] = useSavedFlag()

  // --- Blockchain verification ---
  const [blockchainProviderName, setBlockchainProviderName] = useState(settings.blockchainProviderName)
  const [blockchainSaved, flashBlockchain] = useSavedFlag()

  // --- Help Q&A ---
  const [qaQuestion, setQaQuestion] = useState('')
  const [qaAnswer, setQaAnswer] = useState('')
  function handleAddQA() {
    if (!qaQuestion.trim() || !qaAnswer.trim()) return
    updateSettings({ helpQA: [...settings.helpQA, { id: Date.now(), question: qaQuestion.trim(), answer: qaAnswer.trim() }] })
    setQaQuestion(''); setQaAnswer('')
  }

  // --- About / Privacy ---
  const [aboutHtml, setAboutHtml] = useState(settings.aboutUsHtml)
  const [privacyHtml, setPrivacyHtml] = useState(settings.privacyPolicyHtml)
  const [aboutSaved, flashAbout] = useSavedFlag()
  const [privacySaved, flashPrivacy] = useSavedFlag()
  const [termsHtml, setTermsHtml] = useState(settings.termsHtml || '')
  const [cookieHtml, setCookieHtml] = useState(settings.cookiePolicyHtml || '')
  const [termsSaved, flashTerms] = useSavedFlag()
  const [cookieSaved, flashCookie] = useSavedFlag()

  // --- Custom color ---
  const [customColor, setCustomColor] = useState(settings.customPrimaryColor || '#ea580c')

  const usd = (n) => (n === undefined || n === null || n === '' ? '—' : `$${Number(n).toLocaleString()}`)
  const GROUPS = [
    { title: 'Brand and company', rows: [
      { key: 'logo', icon: Image, label: 'Site logo and icon', hint: settings.brandName },
      { key: 'ids', icon: Hash, label: 'IDs and references', hint: `${settings.idPrefix || 'XM'}-C-…  random, no running numbers` },
      { key: 'company', icon: Info, label: 'Company info', hint: settings.companyEmail || 'Address, phone, email, page title' },
      { key: 'color', icon: Palette, label: 'Colour scheme', hint: '40+ palettes or build your own' }
    ] },
    { title: 'Money', rows: [
      { key: 'currency', icon: DollarSign, label: 'Currency setup', hint: `Default equivalent: ${settings.currencyCode || 'USD'}` },
      { key: 'tiers', icon: Layers, label: 'Investment tiers', hint: `${(settings.tiers || []).length} tiers, ${(settings.vipTiers || []).length} VIP` },
      { key: 'deposit', icon: ArrowDownToLine, label: 'Deposit setup', hint: `${usd(settings.depositMin)} to ${usd(settings.depositMax)}` },
      { key: 'withdrawal', icon: ArrowUpFromLine, label: 'Withdrawal setup', hint: `${usd(settings.withdrawalMin)} to ${usd(settings.withdrawalMax)}` },
      { key: 'signup', icon: Gift, label: 'Signup bonus', hint: !settings.signupBonusEnabled ? 'Off' : settings.signupBonusMode === 'first_deposit_percent' ? `On, ${Number(settings.firstDepositBonus?.percent ?? 0)}% of first deposit` : `On, ${usd(settings.signupBonusAmount)}` },
      { key: 'events', icon: PartyPopper, label: 'Event bonuses', hint: 'Timed deposit offers' }
    ] },
    { title: 'Messages and content', rows: [
      { key: 'email', icon: Mail, label: 'Email settings', hint: settings.emailFromName || 'Welcome email and sender' },
      { key: 'help', icon: HelpCircle, label: 'Help page', hint: `${(settings.helpQA || []).length} questions` },
      { key: 'about', icon: FileText, label: 'About us page', hint: 'Public page content' },
      { key: 'privacy', icon: Shield, label: 'Privacy policy', hint: settings.privacyPolicyHtml ? 'Your own text' : 'Standard template shown' },
      { key: 'terms', icon: FileText, label: 'Terms of service', hint: settings.termsHtml ? 'Your own text' : 'Standard template shown' },
      { key: 'cookies', icon: Shield, label: 'Cookie policy', hint: settings.cookiePolicyHtml ? 'Your own text' : 'Standard template shown' }
    ] },
    { title: 'Verification and other', rows: [
      { key: 'blockchain', icon: ShieldCheck, label: 'Blockchain verification', hint: settings.blockchainProviderName || 'Provider shown on deposits' },
      { key: 'other', icon: SettingsIcon, label: 'Other setup', hint: 'Feature switches and reset' }
    ] }
  ]

  return (
    <Layout pageTitle="Business Settings">
      <header className="dz-head">
        <h1 className="dz-title">Business Settings</h1>
        <div className="dz-muted">These settings are what make one deployment of this platform different from another, all without touching any code. Open a card to edit it.</div>
      </header>

      {GROUPS.map((g) => (
        <section key={g.title} className="bs-group">
          <h2 className="bs-title">{g.title}</h2>
          <div className="bs-grid">
            {g.rows.map((row) => (
              <SettingRow key={row.key} icon={row.icon} label={row.label} hint={row.hint} onClick={() => setOpenModal(row.key)} />
            ))}
          </div>
        </section>
      ))}

      <IdsModal open={openModal === 'ids'} onClose={() => setOpenModal(null)} />

      {/* ---------- Logo & icon ---------- */}
      <LogoModal brandName={brandName} brandSaved={brandSaved} brandTagline={brandTagline} flashBrand={flashBrand} handleFileUpload={handleFileUpload} openModal={openModal} setBrandName={setBrandName} setBrandTagline={setBrandTagline} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />

      {/* ---------- Company info ---------- */}
      <CompanyInfoModal companyInfo={companyInfo} companySaved={companySaved} flashCompany={flashCompany} openModal={openModal} setCompanyInfo={setCompanyInfo} setOpenModal={setOpenModal} updateSettings={updateSettings} />

      {/* ---------- Signup bonus ---------- */}
      <SignupBonusModal flashSignup={flashSignup} openModal={openModal} setOpenModal={setOpenModal} setSignupBonusAmount={setSignupBonusAmount} settings={settings} signupBonusAmount={signupBonusAmount} signupSaved={signupSaved} updateSettings={updateSettings} />

      {/* ---------- Event bonuses ---------- */}
      <EventBonusesModal openModal={openModal} setOpenModal={setOpenModal} />

      {/* ---------- Currency ---------- */}
      <CurrencyModal openModal={openModal} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />

      {/* ---------- Investment tiers ---------- */}
      <InvestmentTiersModal addTier={addTier} addVipTier={addVipTier} openModal={openModal} removeTier={removeTier} removeVipTier={removeVipTier} setOpenModal={setOpenModal} settings={settings} updateTierField={updateTierField} updateTierRange={updateTierRange} />

      {/* ---------- Deposit setup ---------- */}
      <DepositSetupModal cryptoInfoDraft={cryptoInfoDraft} cryptoInfoSaved={cryptoInfoSaved} depositCfg={depositCfg} depositSaved={depositSaved} flashCryptoInfo={flashCryptoInfo} flashDeposit={flashDeposit} openModal={openModal} setCryptoInfoDraft={setCryptoInfoDraft} setDepositCfg={setDepositCfg} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />

      {/* ---------- Withdrawal setup ---------- */}
      <WithdrawalSetupModal flashWithdrawal={flashWithdrawal} openModal={openModal} setOpenModal={setOpenModal} setWithdrawalCfg={setWithdrawalCfg} settings={settings} updateSettings={updateSettings} withdrawalCfg={withdrawalCfg} withdrawalSaved={withdrawalSaved} />

      {/* ---------- Email settings ---------- */}
      <EmailSettingsModal emailCfg={emailCfg} emailSaved={emailSaved} flashEmail={flashEmail} openModal={openModal} setEmailCfg={setEmailCfg} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />

      {/* ---------- Blockchain verification ---------- */}
      <BlockchainModal blockchainProviderName={blockchainProviderName} blockchainSaved={blockchainSaved} flashBlockchain={flashBlockchain} openModal={openModal} setBlockchainProviderName={setBlockchainProviderName} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />

      {/* ---------- Help page ---------- */}
      <HelpPageModal handleAddQA={handleAddQA} openModal={openModal} qaAnswer={qaAnswer} qaQuestion={qaQuestion} setOpenModal={setOpenModal} setQaAnswer={setQaAnswer} setQaQuestion={setQaQuestion} settings={settings} updateSettings={updateSettings} />

      {/* ---------- Privacy policy ---------- */}
      <PrivacyModal flashPrivacy={flashPrivacy} openModal={openModal} privacyHtml={privacyHtml} privacySaved={privacySaved} setOpenModal={setOpenModal} setPrivacyHtml={setPrivacyHtml} updateSettings={updateSettings} />

      {/* ---------- Terms of service ---------- */}
      <TermsModal brand={brand} flashTerms={flashTerms} openModal={openModal} setOpenModal={setOpenModal} setTermsHtml={setTermsHtml} settings={settings} termsHtml={termsHtml} termsSaved={termsSaved} updateSettings={updateSettings} />

      {/* ---------- Cookie policy ---------- */}
      <CookiesModal brand={brand} cookieHtml={cookieHtml} cookieSaved={cookieSaved} flashCookie={flashCookie} openModal={openModal} setCookieHtml={setCookieHtml} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />

      {/* ---------- About us ---------- */}
      <AboutModal aboutHtml={aboutHtml} aboutSaved={aboutSaved} flashAbout={flashAbout} openModal={openModal} setAboutHtml={setAboutHtml} setOpenModal={setOpenModal} updateSettings={updateSettings} />

      {/* ---------- Site colour scheme ---------- */}
      <Modal wide open={openModal === 'color'} onClose={() => setOpenModal(null)} title="Colour scheme" description="Choose how the whole site looks. Preview first, then apply.">
        <ColorSchemeEditor onDone={() => setOpenModal(null)} />
      </Modal>

      {/* ---------- Other setup ---------- */}
      <OtherSettingsModal openModal={openModal} resetSettings={resetSettings} setBrandName={setBrandName} setBrandTagline={setBrandTagline} setOpenModal={setOpenModal} settings={settings} updateSettings={updateSettings} />
    </Layout>
  )
}
