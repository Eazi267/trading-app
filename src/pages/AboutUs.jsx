import DOMPurify from 'dompurify'
import PublicNav from '../components/PublicNav.jsx'
import PublicFooter from '../components/PublicFooter.jsx'
import { useSettings } from '../context/SettingsContext.jsx'

export default function AboutUs() {
  const { settings, brand } = useSettings()

  return (
    <div className="home">
      <PublicNav />
      <div className="u-x50zhpd">
        <h1 className="page-title">About Us</h1>
        {settings.aboutUsHtml ? (
          // Admin-authored only (edited in AdminBusinessSettings.jsx,
          // an admin-only route) — same trust boundary as an admin
          // already having full account-management access.
          <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(settings.aboutUsHtml) }} />
        ) : (
          <p className="u-c-text-muted">{brand.name} hasn't added an About Us page yet.</p>
        )}
      </div>
      <PublicFooter />
    </div>
  )
}
