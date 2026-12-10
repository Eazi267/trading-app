import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail, ArrowRight, ShieldCheck, TrendingUp, Globe2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import LanguageMenu from '../components/LanguageMenu.jsx'
import PasswordField from '../components/PasswordField.jsx'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [challenge, setChallenge] = useState(null)
  const [code, setCode] = useState('')
  const { login, completeTwoFactor } = useAuth()
  const { brand } = useSettings()
  const { t } = useLanguage()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (challenge) {
      const second = await completeTwoFactor(challenge, code)
      if (second.user) navigate('/dashboard')
      else setError(second.error)
      return
    }
    const result = await login(email, password)
    if (result.twoFactor) { setChallenge(result.twoFactor.challenge); return }
    if (result.user) {
      navigate('/dashboard')
    } else {
      setError(result.error)
    }
  }

  return (
    <div className="login-split">
      <div className="login-hero">
        <div className="login-hero-top">
          <div className="login-hero-mark"><brand.LogoIcon size={22} /></div>
          <div className="login-hero-brand">{brand.name}</div>
          <h2>{t('Markets move fast. Your dashboard should too.')}</h2>
          <p>{t('A clean, modern space to track prices, manage your portfolio, and stay on top of every account you oversee.')}</p>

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
          <h1>{t('Welcome back')}</h1>
          <p className="login-sub">{t('Log in to your account')}</p>

          {error && <div className="form-error">{error}</div>}

          <label>{t('Email')}</label>
          <div className="field-input-wrap">
            <Mail size={16} />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="username"
              required
            />
          </div>

          <label>{t('Password')}</label>
          <PasswordField
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />

          {!challenge && (
            <p style={{ textAlign: 'right', fontSize: 13, margin: '6px 0 0' }}>
              <a href="/forgot-password" className="u-c-accent-bright">{t('Forgot password?')}</a>
            </p>
          )}

          {challenge && (
            <>
              <label>{t('6-digit code from your authenticator app')}</label>
              <div className="field-input-wrap">
                <ShieldCheck size={16} />
                <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456 (or a recovery code)" autoFocus required />
              </div>
            </>
          )}

          <button type="submit" className="btn-primary">
            {t('Log in')} <ArrowRight size={16} />
          </button>

          <p className="demo-note">
            {t('New here?')} <a href="/signup" className="u-c-accent-bright">{t('Create an account')}</a>
          </p>
        </form>
      </div>
    </div>
  )
}