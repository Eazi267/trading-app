import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../context/LanguageContext.jsx'

// Phone only: a row of section tabs that sticks under the top bar and follows where you are on the page.
export default function PhoneRail({ items }) {
  const { t } = useLanguage()
  const [active, setActive] = useState('')
  const railRef = useRef(null)
  const key = items.map((i) => i.href).join('|')

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.href.slice(1))).filter(Boolean)
    if (els.length === 0 || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (hit) setActive('#' + hit.target.id)
    }, { rootMargin: '-130px 0px -55% 0px', threshold: 0 })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // keep the current tab in view inside the row, without moving the page
  useEffect(() => {
    const rail = railRef.current
    const el = rail?.querySelector('a.on')
    if (!rail || !el) return
    rail.scrollTo({ left: Math.max(0, el.offsetLeft - (rail.clientWidth - el.offsetWidth) / 2), behavior: 'smooth' })
  }, [active])

  if (items.length === 0) return null
  return (
    <nav className="fx-rail" aria-label={t('Page sections')}>
      <div className="fx-rail-in" ref={railRef}>
        {items.map((i) => (
          <a key={i.href} href={i.href} className={active === i.href ? 'on' : ''} aria-current={active === i.href ? 'location' : undefined}>{i.label}</a>
        ))}
      </div>
    </nav>
  )
}
