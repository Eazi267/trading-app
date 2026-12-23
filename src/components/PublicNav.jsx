import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import LanguageMenu from './LanguageMenu.jsx'

// The top bar of every public page (front page, About, Help, Privacy, "page not found"…).
// `links` (optional) are shortcuts to parts of the same page, shown on wide screens: [{ href: '#tiers', label: 'Tiers' }].
export default function PublicNav({ links = [] }) {
  const { currentUser } = useAuth()
  const { brand } = useSettings()
  const { t } = useLanguage()

  return (
    <nav className="home-nav">
      <Link to="/" className="home-nav-brand" style={{ textDecoration: 'none', color: 'inherit' }}>
        <div className="home-nav-mark">
          {brand.logoImageDataUrl ? (
            <img src={brand.logoImageDataUrl} alt={brand.name} className="u-w-18_h-18_object-fit-contain" />
          ) : (
            <brand.LogoIcon size={18} />
          )}
        </div>
        <span className="home-nav-name">{brand.name}</span>
      </Link>
      {links.length > 0 && (
        <div className="home-nav-links">
          {links.map((l) => (l.to
            ? <Link key={l.to} to={l.to}>{l.label}</Link>
            : <a key={l.href} href={l.href}>{l.label}</a>))}
        </div>
      )}
      <div className="home-nav-actions">
        <LanguageMenu />
        {currentUser ? (
          <Link to="/dashboard" className="btn-primary home-nav-cta">
            <span className="cta-long">{t('Go to dashboard')}</span><span className="cta-short">{t('Dashboard')}</span> <ArrowRight size={15} />
          </Link>
        ) : (
          <>
            <Link to="/login" className="home-nav-login">{t('Log in')}</Link>
            <Link to="/signup" className="btn-primary home-nav-cta home-nav-signup">
              <span className="cta-long">{t('Get started')}</span><span className="cta-short">{t('Sign up')}</span> <ArrowRight size={15} />
            </Link>
          </>
        )}
      </div>
    </nav>
  )
}
