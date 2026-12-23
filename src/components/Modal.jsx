import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// Rendered via a portal straight to <body>, not inline where it's
// called. Reason: Layout.jsx wraps every page in a div with the
// `fade-in-up` animation class, which animates `transform`. Once
// that animation settles, the div is left with `transform:
// translateY(0)` — and ANY non-none transform on an ancestor makes
// it the containing block for descendant `position: fixed`
// elements, per the CSS spec. Without the portal, this modal's
// "fixed to the viewport" positioning was actually resolving
// relative to that page-content div instead — which is exactly why
// it rendered anchored inline in the page rather than centered over
// the whole screen. The portal sidesteps the whole problem by
// leaving that DOM subtree entirely.
export default function Modal({ open, onClose, title, description, children, wide = false }) {
  // Phones: drag the top of the sheet down to close it (the same gesture as BottomSheet). Desktop dialogs ignore it.
  const [dragY, setDragY] = useState(0)
  const drag = useRef(null)
  // The page behind a dialog must not scroll while it is open.
  useEffect(() => {
    if (!open) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])

  // Escape closes the dialog, like any native one.
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  function onGrabStart(e) { if (window.innerWidth <= 600) drag.current = { y: e.touches[0].clientY, t: Date.now() } }
  function onGrabMove(e) { if (drag.current) setDragY(Math.max(0, e.touches[0].clientY - drag.current.y)) }
  function onGrabEnd() {
    const d = drag.current
    drag.current = null
    // a long pull, or a quick flick, closes it; anything less springs back
    const quick = d && dragY > 40 && Date.now() - d.t < 260
    setDragY(0)
    if (d && (dragY > 110 || quick)) onClose?.()
  }

  // Layout lives in styles/dash.css (.md-*), not in inline styles, so the phone rules there can turn
  // the dialog into a bottom sheet. Inline styles always beat stylesheet rules, which is why the old
  // phone "sheet" rules never applied.
  return createPortal(
    <div className="md-wrap" onClick={onClose}>
      <div
        className={'md-box' + (wide ? ' md-wide' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: 'none', animation: 'none' } : undefined}
      >
        <div className="md-top" onTouchStart={onGrabStart} onTouchMove={onGrabMove} onTouchEnd={onGrabEnd} onTouchCancel={onGrabEnd}>
        <span className="md-grab" aria-hidden="true" />
        <div className="md-head">
          <div>
            <h2 className="md-title">{title}</h2>
            {description && <p className="md-desc">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="md-close">
            <X size={18} />
          </button>
        </div>
        </div>
        <div className="md-body">{children}</div>
      </div>
    </div>,
    document.body
  )
}
