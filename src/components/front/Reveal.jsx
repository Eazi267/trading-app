import { useEffect, useRef, useState } from 'react'

// Fades a block in (and lifts it a little) the first time it scrolls into view.
// Nothing is ever left hidden: with reduced-motion, an old browser, or before JavaScript runs, content is simply visible.
export default function Reveal({ as: Tag = 'div', className = '', delay = 0, children, ...rest }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!el || reduce || typeof IntersectionObserver === 'undefined') { setShown(true); return undefined }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect() }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag ref={ref} className={`fx-reveal${shown ? ' in' : ''} ${className}`.trim()} style={delay ? { '--rd': `${delay}ms` } : undefined} {...rest}>
      {children}
    </Tag>
  )
}
