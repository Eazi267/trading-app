import { useEffect, useState } from 'react'

// Dots under a swipeable row: shows which card is in front. Purely a hint (swiping is the control).
export default function SnapDots({ targetRef, count }) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const el = targetRef.current
    if (!el) return undefined
    const update = () => {
      const mid = el.scrollLeft + el.clientWidth / 2
      let best = 0
      let gap = Infinity
      Array.from(el.children).forEach((kid, n) => {
        const d = Math.abs(kid.offsetLeft + kid.offsetWidth / 2 - mid)
        if (d < gap) { gap = d; best = n }
      })
      setIndex(best)
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    return () => el.removeEventListener('scroll', update)
  }, [targetRef, count])
  if (count < 2) return null
  return <div className="fx-dots" aria-hidden="true">{Array.from({ length: count }, (_, n) => <i key={n} className={n === index ? 'on' : ''} />)}</div>
}
