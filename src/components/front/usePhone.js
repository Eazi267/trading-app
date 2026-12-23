import { useEffect, useState } from 'react'

// True while the screen is phone-sized. The phone gets its own layout (not a shrunk desktop page), so a few parts are built differently there.
export default function usePhone(query = '(max-width: 720px)') {
  const read = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  const [on, setOn] = useState(read)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia(query)
    const change = () => setOn(mq.matches)
    change()
    if (mq.addEventListener) mq.addEventListener('change', change)
    else mq.addListener(change)
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', change); else mq.removeListener(change) }
  }, [query])
  return on
}
