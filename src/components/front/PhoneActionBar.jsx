import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext.jsx'

// Phone only: the main action stays under the thumb once the top button has scrolled away.
// It steps aside while the hero button or the closing call to action is on screen.
export default function PhoneActionBar({ loggedIn, href, label }) {
  const { t } = useLanguage()
  const [hidden, setHidden] = useState({ hero: true, end: false })

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const watch = [['hero', document.getElementById('fx-hero-cta')], ['end', document.querySelector('.home-cta')]]
    const io = new IntersectionObserver((entries) => {
      setHidden((prev) => {
        const next = { ...prev }
        entries.forEach((e) => { next[e.target === watch[0][1] ? 'hero' : 'end'] = e.isIntersecting })
        return next
      })
    })
    watch.forEach(([, el]) => el && io.observe(el))
    return () => io.disconnect()
  }, [])

  const show = !hidden.hero && !hidden.end
  return (
    <div className={`fx-abar${show ? ' show' : ''}`} role="region" aria-label={t('Quick actions')}>
      <Link to={href} className="btn-primary fx-abar-main" tabIndex={show ? 0 : -1}>{label} <ArrowRight size={17} /></Link>
      {!loggedIn && <Link to="/login" className="fx-abar-alt" tabIndex={show ? 0 : -1}>{t('Log in')}</Link>}
    </div>
  )
}
