import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Search, ArrowDownToLine, ArrowUpFromLine, ListChecks, LifeBuoy, CornerDownLeft } from 'lucide-react'
import { useNavModel } from './navModel.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'

// Stage 57 — the quick-find menu for CLIENTS (admins already have their own search, components/AdminSearch.jsx).
// Press Ctrl+K (Cmd+K on a Mac) or "/" anywhere, or click the Search button in the top bar, type a few letters of a page
// or an action, use the arrow keys + Enter. Esc closes. It only jumps to pages the person can already open from the menu,
// so it can't show or do anything new, and it keeps nothing.
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')

function typing(e) {
  const el = e.target
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

export default function CommandMenu() {
  const { t: tr } = useLanguage()
  const { currentUser } = useAuth()
  const { sections } = useNavModel()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const isClient = currentUser?.role === 'user'

  useEffect(() => {
    if (!isClient) return undefined
    function onKey(e) {
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setOpen((o) => !o); return }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) { e.preventDefault(); setOpen(true) }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isClient])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0)
    else { setQuery(''); setActive(0) }
  }, [open])

  const entries = useMemo(() => {
    const actions = [
      { group: 'Actions', label: 'Deposit funds', to: '/transactions?tab=deposit', icon: ArrowDownToLine },
      { group: 'Actions', label: 'Withdraw funds', to: '/transactions?tab=withdraw', icon: ArrowUpFromLine },
      { group: 'Actions', label: 'Start a session', to: '/sessions', icon: ListChecks },
      { group: 'Actions', label: 'Open a support case', to: '/support', icon: LifeBuoy }
    ]
    const pages = sections.flatMap((s) => s.links).map((l) => ({ group: 'Pages', label: l.label, to: l.to, icon: l.icon }))
    const q = query.trim().toLowerCase()
    return [...actions, ...pages]
      .map((e) => ({ ...e, text: tr(e.label) }))
      .filter((e) => !q || e.text.toLowerCase().includes(q) || e.label.toLowerCase().includes(q))
  }, [sections, query, tr])

  useEffect(() => { setActive(0) }, [query])

  if (!isClient) return null

  function go(entry) { setOpen(false); navigate(entry.to) }
  function onInputKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, entries.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && entries[active]) { e.preventDefault(); go(entries[active]) }
  }

  let lastGroup = null
  return (
    <>
      <button type="button" className="icon-btn cm-trigger" onClick={() => setOpen(true)} aria-label={tr('Quick find')} title={`${tr('Quick find')} (${isMac ? '⌘K' : 'Ctrl K'})`}>
        <Search size={18} />
        <span className="cm-hint kbd" aria-hidden="true">{isMac ? '⌘K' : 'Ctrl K'}</span>
      </button>
      {open && createPortal(
        <div className="cm-back" onClick={() => setOpen(false)}>
          <div className="cm" role="dialog" aria-modal="true" aria-label={tr('Quick find')} onClick={(e) => e.stopPropagation()}>
            <div className="cm-input">
              <Search size={18} />
              <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onInputKey} placeholder={tr('Search pages and actions')} aria-label={tr('Search pages and actions')} />
              <span className="kbd">Esc</span>
            </div>
            <div className="cm-list" role="listbox">
              {entries.length === 0 && <div className="cm-empty">{tr('Nothing matches that.')}</div>}
              {entries.map((e, i) => {
                const head = e.group !== lastGroup ? <div className="cm-group" key={'g' + e.group}>{tr(e.group)}</div> : null
                lastGroup = e.group
                const Icon = e.icon
                return (
                  <div key={e.group + e.to + e.label}>
                    {head}
                    <button type="button" role="option" aria-selected={i === active} className={'cm-item' + (i === active ? ' on' : '')} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActive(i) }} onClick={() => go(e)}>
                      {Icon && <Icon size={18} />}
                      <span>{e.text}</span>
                      {i === active && <CornerDownLeft size={14} />}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
