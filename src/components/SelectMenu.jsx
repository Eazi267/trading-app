import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

// Stage 60: a dropdown that looks like the rest of the site instead of the browser's grey list.
//   <SelectMenu value={v} onChange={setV} options={[{ value, label, hint?, group? }]} placeholder="Choose…" ariaLabel="…" />
// - Options that share a `group` are shown under one heading (list them next to each other).
// - Works with the keyboard like a normal select: Enter / Space / ArrowDown open it, arrows move, Home / End jump,
//   typing a letter jumps to the matching option, Enter picks, Escape closes (and does NOT close a dialog around it).
// - On a phone (600px wide or less) the list opens as a bottom sheet with big rows; on a computer it opens under the button
//   (or above it when there is no room underneath).
// - The list is drawn straight into <body> (like Modal.jsx), so a dialog's scrolling never cuts it off.
// onChange gets the option's value (a string), not an event.
export default function SelectMenu({ value, onChange, options = [], placeholder = 'Choose…', ariaLabel, id, disabled = false, className = '', size = 'md', testId }) {
  const uid = useId()
  const listId = `sm-${uid}`
  const triggerRef = useRef(null)
  const popRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState(null)
  const typed = useRef({ text: '', at: 0 })

  const flat = useMemo(() => options.map((o) => ({ ...o, value: String(o.value) })), [options])
  const selected = flat.find((o) => o.value === String(value ?? ''))

  const place = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    if (window.innerWidth <= 600) { setPos({ sheet: true }); return }
    const r = el.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 12
    const above = r.top - 12
    const up = below < 220 && above > below
    setPos({ sheet: false, left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 260) - 8)), width: Math.max(r.width, 260), top: up ? undefined : r.bottom + 6, bottom: up ? window.innerHeight - r.top + 6 : undefined, maxHeight: Math.max(160, Math.min(380, up ? above : below)) })
  }, [])

  function openMenu() {
    if (disabled) return
    const at = flat.findIndex((o) => o.value === String(value ?? ''))
    setActive(at >= 0 ? at : 0)
    place()
    setOpen(true)
  }
  function closeMenu(focusBack = true) {
    setOpen(false)
    if (focusBack) triggerRef.current?.focus()
  }
  function pick(i) {
    const o = flat[i]
    if (!o || o.disabled) return
    onChange?.(o.value)
    closeMenu()
  }

  // Move focus into the list while it is open, so the keys below work.
  useLayoutEffect(() => { if (open && popRef.current) popRef.current.focus({ preventScroll: true }) }, [open, pos])

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!open || !popRef.current) return
    const row = popRef.current.querySelector(`[data-i="${active}"]`)
    row?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  // Close on a click or touch outside, on a scroll elsewhere, on resize. Escape is handled first (capture phase) so a dialog around the menu stays open.
  useEffect(() => {
    if (!open) return undefined
    const outside = (e) => {
      if (popRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return
      setOpen(false)
      // Like a native menu: the click that closes the list does nothing else (so a tap beside the list never also closes the dialog around it).
      // It cleans itself up after a moment in case no click follows (for example a scroll gesture).
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); window.removeEventListener('click', eat, true) }
      window.addEventListener('click', eat, true)
      setTimeout(() => window.removeEventListener('click', eat, true), 600)
    }
    const onScroll = (e) => { if (!popRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closeMenu() } }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', place)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', place)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open, place])

  function onTriggerKey(e) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openMenu() }
  }

  function step(from, dir) {
    let i = from
    for (let n = 0; n < flat.length; n++) {
      i = (i + dir + flat.length) % flat.length
      if (!flat[i].disabled) return i
    }
    return from
  }

  function onListKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => step(a, 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => step(a, -1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(step(-1, 1)) }
    else if (e.key === 'End') { e.preventDefault(); setActive(step(flat.length, -1)) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
    else if (e.key === 'Tab') { setOpen(false) }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // type-ahead: "cre" jumps to "Credit money"
      const now = Date.now()
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now }
      const hit = flat.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text))
      if (hit >= 0) setActive(hit)
    }
  }

  const rows = []
  let lastGroup = null
  flat.forEach((o, i) => {
    if (o.group && o.group !== lastGroup) rows.push(<div key={`g-${o.group}`} className="sm-group" role="presentation">{o.group}</div>)
    lastGroup = o.group || null
    const on = o.value === String(value ?? '')
    rows.push(
      <div
        key={o.value}
        id={`${listId}-${i}`}
        data-i={i}
        role="option"
        aria-selected={on}
        aria-disabled={o.disabled || undefined}
        className={'sm-opt' + (on ? ' on' : '') + (i === active ? ' hot' : '') + (o.disabled ? ' off' : '')}
        onPointerMove={(e) => { if (e.pointerType === 'mouse' && active !== i && !o.disabled) setActive(i) }}
        onClick={() => pick(i)}
      >
        <span className="sm-opt-text"><span className="sm-opt-label">{o.label}</span>{o.hint && <span className="sm-opt-hint">{o.hint}</span>}</span>
        {on && <Check size={16} aria-hidden="true" />}
      </div>
    )
  })

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        data-testid={testId}
        className={'pg-field sm-trigger sm-' + size + (selected ? '' : ' empty') + (className ? ' ' + className : '')}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={onTriggerKey}
      >
        <span className="sm-value">{selected ? selected.label : placeholder}</span>
        <ChevronDown size={size === 'sm' ? 13 : 16} aria-hidden="true" className="sm-chev" />
      </button>
      {open && pos && createPortal(
        <>
          {pos.sheet && <div className="sm-backdrop" aria-hidden="true" />}
          <div
            ref={popRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={ariaLabel}
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            data-testid={testId ? `${testId}-list` : undefined}
            className={'sm-pop' + (pos.sheet ? ' sm-sheet' : '')}
            style={pos.sheet ? undefined : { left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
            onKeyDown={onListKey}
          >
            {pos.sheet && <div className="sm-sheet-head"><span className="sm-grab" aria-hidden="true" /><strong>{ariaLabel || placeholder}</strong></div>}
            <div className="sm-rows">{rows}</div>
          </div>
        </>,
        document.body
      )}
    </>
  )
}
