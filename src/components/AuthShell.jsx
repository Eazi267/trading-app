import { Link } from 'react-router-dom'
import { ArrowLeft, TrendingUp, ShieldCheck, Globe2 } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { DEFAULT_FRONT_PAGE, getFrontPage, pick } from '../config/frontPage.js'
import LanguageMenu from './LanguageMenu.jsx'
import BrandMark from './BrandMark.jsx'
import Spark from './front/Spark.jsx'
import SourceChip from './front/SourceChip.jsx'
import { formatPrice } from './front/Ticker.jsx'
import usePhone from './front/usePhone.js'

const POINT_ICONS = [TrendingUp, ShieldCheck, Globe2, TrendingUp]

// A small live look at three prices, drawn from the same feed as the front page (labelled with its source).
function MiniMarket() {
  const { prices, history, priceSources, priceFeedStatus } = useApp()
  const { t } = useLanguage()
  const symbols = Object.keys(prices || {}).slice(0, 3)
  if (symbols.length === 0) return null
  return (
    <div className="auth-mini" aria-label={t('Market pricing')}>
      <div className="auth-mini-head"><span>{t('Market pricing')}</span></div>
      {symbols.map((s) => (
        <div className="auth-mini-row" key={s}>
          <span className="auth-mini-sym">{s}</span>
          <Spark history={history} symbol={s} height={26} width={80} fill={false} tone="direction" />
          <b>{formatPrice(prices[s])}</b>
          <SourceChip source={priceSources?.[s]} feedError={priceFeedStatus?.error} dotOnly />
        </div>
      ))}
    </div>
  )
}

// The frame shared by Login and Sign up: a rich side panel (wording from Business Settings → Front page) and the form.
export default function AuthShell({ mode = 'login', children }) {
  const { settings, brand } = useSettings()
  const { t } = useLanguage()
  const A = getFrontPage(settings).auth
  const D = DEFAULT_FRONT_PAGE.auth
  const signup = mode === 'signup'
  // On a phone the dark panel becomes a slim header (with Back + language on it) and the form rises from below as a sheet.
  const compact = usePhone('(max-width: 860px)')
  const headline = signup ? pick(A.signupHeadline, D.signupHeadline, t, true) : pick(A.loginHeadline, D.loginHeadline, t, true)
  const text = signup ? pick(A.signupText, D.signupText, t) : pick(A.loginText, D.loginText, t)
  const points = A.points.map((p) => t(p))
  const footnote = pick(A.footnote, D.footnote, t)

  const topbar = (
    <div className="auth-topbar">
      <Link to="/" className="auth-back"><ArrowLeft size={15} /> {t('Back to home')}</Link>
      <LanguageMenu />
    </div>
  )

  return (
    <div className={`login-split auth-shell${compact ? ' auth-compact' : ''}`}>
      <aside className="login-hero auth-panel">
        <div className="auth-orbs" aria-hidden="true"><i /><i /><i /></div>
        {compact && topbar}
        <div className="login-hero-top">
          <Link to="/" className="auth-lockup">
            <span className="login-hero-mark"><BrandMark size={22} /></span>
            <span className="login-hero-brand">{brand.name}</span>
          </Link>
          <h2>{headline}</h2>
          {text && <p>{text}</p>}
          {points.length > 0 && (
            <div className="login-hero-features">
              {points.map((p, i) => {
                const Icon = POINT_ICONS[i % POINT_ICONS.length]
                return <div className="login-hero-feature" key={p}><Icon size={16} /> {p}</div>
              })}
            </div>
          )}
          <MiniMarket />
        </div>
        {footnote && <div className="login-hero-foot">{footnote}</div>}
      </aside>

      <div className="login-form-side">
        <div className="auth-frame">
          {!compact && topbar}
          {children}
        </div>
      </div>
    </div>
  )
}
