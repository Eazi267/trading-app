import { Link } from 'react-router-dom'
import { ArrowRight, Building2 } from 'lucide-react'
import { useSettings } from '../context/SettingsContext.jsx'
import { openCookieSettings } from '../utils/consent.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { DEFAULT_FRONT_PAGE, getFrontPage, pick } from '../config/frontPage.js'

// Bottom of every public page: a closing call to action (visitors only; the words come from Business Settings →
// Front page) and the legal links.
export default function PublicFooter() {
  const { settings, brand } = useSettings()
  const { currentUser } = useAuth()
  const { t } = useLanguage()
  const cta = getFrontPage(settings).cta
  const D = DEFAULT_FRONT_PAGE.cta
  const ctaText = pick(cta.text, D.text, t)

  return (
    <footer className="home-footer">
      {!currentUser && (
        <div className="home-cta">
          <div className="home-cta-glow" aria-hidden="true" />
          <h2>{pick(cta.title, D.title, t, true)}</h2>
          {ctaText && <p className="home-cta-text">{ctaText}</p>}
          <Link to="/signup" className="btn-primary home-cta-btn">
            {pick(cta.button, D.button, t, true)} <ArrowRight size={16} />
          </Link>
        </div>
      )}
      <div className="home-footer-links" style={{ display: 'flex', gap: 18, justifyContent: 'center', marginTop: 20, fontSize: 12.5, flexWrap: 'wrap' }}>
        <Link to="/about" style={{ color: 'var(--text-muted)' }}>{t('About Us')}</Link>
        <Link to="/terms" style={{ color: 'var(--text-muted)' }}>{t('Terms')}</Link>
        <Link to="/privacy" style={{ color: 'var(--text-muted)' }}>{t('Privacy Policy')}</Link>
        <Link to="/cookies" style={{ color: 'var(--text-muted)' }}>{t('Cookies')}</Link>
        <button type="button" onClick={openCookieSettings} style={{ color: 'var(--text-muted)', background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer' }}>{t('Cookie settings')}</button>
        <Link to="/help" style={{ color: 'var(--text-muted)' }}>{t('Help')}</Link>
      </div>
      <p className="home-copy">© {new Date().getFullYear()} {brand.name}</p>
      {settings.companyAddress && (
        <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Building2 size={12} /> {settings.companyAddress}
        </p>
      )}
    </footer>
  )
}
