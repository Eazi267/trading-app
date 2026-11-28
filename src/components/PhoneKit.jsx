import { Children, useEffect, useRef, useState } from 'react'

// Small building blocks used by the phone-only layouts (PhoneHome, PhoneAnalytics).
// They only render markup; every number still comes from the page that uses them.

// Pill tabs. Scrolls sideways on its own if there are more tabs than fit.
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="pk-seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}{o.count != null && o.count > 0 ? <i>{o.count}</i> : null}
        </button>
      ))}
    </div>
  )
}

// A row of cards you swipe sideways. Each one snaps into place; dots show which one is showing.
export function SwipeCards({ children, label }) {
  const ref = useRef(null)
  const [index, setIndex] = useState(0)
  const cards = Children.toArray(children)

  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const onScroll = () => {
      const first = el.firstElementChild
      if (!first) return
      const step = first.getBoundingClientRect().width + 10
      setIndex(Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / step))))
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [cards.length])

  function goTo(i) {
    const el = ref.current
    const first = el?.firstElementChild
    if (!el || !first) return
    el.scrollTo({ left: i * (first.getBoundingClientRect().width + 10), behavior: 'smooth' })
  }

  return (
    <div className="pk-swipe">
      <div className="pk-track" ref={ref} aria-label={label} role="region">
        {cards.map((c, i) => <div className="pk-slide" key={i}>{c}</div>)}
      </div>
      {cards.length > 1 && (
        <div className="pk-dots" role="tablist" aria-label="Card position">
          {cards.map((_, i) => <button key={i} type="button" role="tab" aria-selected={i === index} aria-label={`Card ${i + 1}`} className={i === index ? 'on' : ''} onClick={() => goTo(i)} />)}
        </div>
      )}
    </div>
  )
}

// Section tabs that only exist on phones. On wide screens every section simply shows,
// so desktop layouts are untouched. Sections opt in with className "pk-sec" + " on" when active.
export function PhoneTabs({ options, value, onChange, label }) {
  return <div className="pk-phone-only"><Segmented options={options} value={value} onChange={onChange} label={label} /></div>
}
