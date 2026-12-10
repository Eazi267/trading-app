import { CountryField } from '../components/CountryPhoneFields.jsx'
import { useState, useEffect, useRef } from 'react'
import { apiRequest } from '../api/client.js'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { Mail, User, Gift, ArrowRight, ShieldCheck, TrendingUp, Globe2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { COUNTRIES, guessCountryFromTimezone } from '../config/currencies.js'
import { useLanguage } from '../context/LanguageContext.jsx'
import LanguageMenu from '../components/LanguageMenu.jsx'
import PasswordField from '../components/PasswordField.jsx'

export default function Signup() {
  const [searchParams] = useSearchParams()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Prefilled from the browser's own timezone, not an IP lookup —
  // see guessCountryFromTimezone's comment for why. Always just a
  // starting point: countryWasGuessed only controls whether we show
  // the "detected" hint, and flips off the moment the client touches
  // the dropdown themselves.
  const guessedCountry = guessCountryFromTimezone()
  const [country, setCountry] = useState(guessedCountry || COUNTRIES[0])
  const [countryWasGuessed, setCountryWasGuessed] = useState(!!guessedCountry)
  // Better guess: the server reads the visitor's country from the CDN header
  // (no IP stored, no third party). Only applied if the person hasn't chosen
  // a country themselves in the meantime.
  const userPicked = useRef(false)
  useEffect(() => {
    let alive = true
    apiRequest('/api/geo').then((r) => {
      if (alive && !userPicked.current && r?.country) { setCountry(r.country); setCountryWasGuessed(true) }
    })
    return () => { alive = false }
  }, [])
  const [referralCodeUsed, setReferralCodeUsed] = useState(searchParams.get('ref') || '')
  const [error, setError] = useState('')
  const { signup } = useAuth()
  const { brand } = useSettings()
  const { t } = useLanguage()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!country.trim()) return setError('Enter your country name.')
    const result = await signup({ name, email, password, referralCodeUsed, country: country.trim() })
    if (result.error) setError(result.error)
    else navigate('/dashboard')
  }

  return (
    <div className="login-split">
      <div className="login-hero">
        <div className="login-hero-top">
          <div className="login-hero-mark"><brand.LogoIcon size={22} /></div>
          <div className="login-hero-brand">{brand.name}</div>
          <h2>{t('Create your account and get started today.')}</h2>
          <p>{t('Track live market prices, manage your portfolio, and stay in control of every account you oversee.')}</p>
          <div className="login-hero-features">
            <div className="login-hero-feature"><TrendingUp size={16} /> {t('Live-updating market prices')}</div>
            <div className="login-hero-feature"><ShieldCheck size={16} /> {t('Secure, role-based account access')}</div>
            <div className="login-hero-feature"><Globe2 size={16} /> {t('Built for multi-account management')}</div>
          </div>
        </div>
        <div className="login-hero-foot">{t('Built for account managers who value transparency.')}</div>
      </div>

      <div className="login-form-side">
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="auth-brand"><span className="auth-brand-mark"><brand.LogoIcon size={18} /></span>{brand.name}</div>
          <div className="u-ta-right"><LanguageMenu /></div>
          <h1>{t('Create account')}</h1>
          <p className="login-sub">{t('Join')} {brand.name} {t('in a few seconds')}</p>

          {error && <div className="form-error">{error}</div>}

          <label>{t('Full name')}</label>
          <div className="field-input-wrap">
            <User size={16} />
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Doe" required />
          </div>

          <label>{t('Email')}</label>
          <div className="field-input-wrap">
            <Mail size={16} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required />
          </div>

          <label>{t('Password')}</label>
          <PasswordField
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
            minLength={8}
          />

          <label>{t('Country')}</label>
          <CountryField value={country} onChange={(v) => { userPicked.current = true; setCountry(v); setCountryWasGuessed(false) }} className="" wrapClass="field-input-wrap" icon={<Globe2 size={16} />} />
          {countryWasGuessed && (
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '-10px 0 16px' }}>
              {t("We guessed this from your location — change it if it isn't right.")}
            </p>
          )}

          <label>{t('Referral code (optional)')}</label>
          <div className="field-input-wrap">
            <Gift size={16} />
            <input type="text" value={referralCodeUsed} onChange={(e) => setReferralCodeUsed(e.target.value)} placeholder="e.g. JAN4F2A" />
          </div>

          <button type="submit" className="btn-primary">
            {t('Create account')} <ArrowRight size={16} />
          </button>

          <p className="demo-note">
            {t('By creating an account you agree to our')} <Link to="/terms" target="_blank">{t('Terms')}</Link> {t('and')} <Link to="/privacy" target="_blank">{t('Privacy Policy')}</Link>.
          </p>

          <p className="demo-note">
            {t('Already have an account?')} <Link to="/login">{t('Log in')}</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
