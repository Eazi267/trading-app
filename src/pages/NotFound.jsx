import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import PublicNav from '../components/PublicNav.jsx'
import PublicFooter from '../components/PublicFooter.jsx'
import Layout from '../components/Layout.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'

// Shown for any address that does not exist (a mistyped link, an old bookmark, "/admin" on its own).
// Before this page existed those addresses showed a blank screen, which looks broken. Signed-in people
// keep their menu (Layout); visitors get the public header and footer.
export default function NotFound() {
  const { t: tr } = useLanguage()
  const { currentUser, loading } = useAuth()
  if (loading) return null

  const body = (
    <div className="nf">
      <span className="nf-ico"><Compass size={30} /></span>
      <h1 className="nf-title">{tr('Page not found')}</h1>
      <p className="nf-text">{tr('This address does not exist. The link may be mistyped or the page may have moved.')}</p>
      <div className="nf-actions">
        <Link to={currentUser ? '/dashboard' : '/'} className="btn-primary nf-btn">
          {currentUser ? tr('Go to my dashboard') : tr('Go to the home page')}
        </Link>
        <Link to="/help" className="nf-link">{tr('Help centre')}</Link>
      </div>
    </div>
  )

  if (currentUser) return <Layout pageTitle={tr('Page not found')}>{body}</Layout>
  return (
    <div className="home">
      <PublicNav />
      <div className="u-x50zhpd">{body}</div>
      <PublicFooter />
    </div>
  )
}
