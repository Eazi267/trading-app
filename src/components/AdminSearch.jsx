import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Search, Users, LifeBuoy, ArrowLeftRight, FileText, CornerDownLeft } from 'lucide-react'
import { apiRequest } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { ADMIN_PAGES, adminCan } from '../config/adminNav.js'
import { clientPath, casePath } from '../utils/adminLinks.js'

// Stage 49 — the search box in the admin top bar (Step E of the admin rearrangement).
// Press "/" or Ctrl+K anywhere (or tap the magnifier) and type: pages you can open are matched on this device,
// clients / cases / transactions come from the server (GET /api/admin/search), which only returns what this
// admin's role is allowed to see. Arrow keys + Enter open a result, Esc closes. Searching only reads, so it is
// not written to the audit log.

const MIN_CHARS = 2
const DELAY_MS = 250

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const words = (s) => String(s || '').replace(/_/g, ' ')

function typing(e) {
  const el = e.target
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

export default function AdminSearch() {
  const { currentUser } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState(null) // { clients, cases, transactions } for the CURRENT query
  const [state, setState] = useState('idle') // idle | loading | error
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const latest = useRef(0) // answers to older keystrokes are ignored

  const isAdmin = currentUser?.role === 'admin'

  // Open with "/" or Ctrl/Cmd+K (but never while typing in a field).
  useEffect(() => {
    if (!isAdmin) return undefined
    function onKey(e) {
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setOpen(true); return }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) { e.preventDefault(); setOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isAdmin])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0)
    else { setQuery(''); setFound(null); setState('idle'); setError(''); setActive(0) }
  }, [open])

  // Ask the server a moment after the last keystroke.
  useEffect(() => {
    if (!open) return undefined
    const q = query.trim()
    if (q.length < MIN_CHARS) { latest.current += 1; setFound(null); setState('idle'); return undefined }
    setState('loading')
    const mine = ++latest.current
    const timer = setTimeout(async () => {
      const result = await apiRequest(`/api/admin/search?q=${encodeURIComponent(q)}`)
      if (mine !== latest.current) return
      if (result.error) { setState('error'); setError(result.error); setFound(null); return }
      setFound(result); setState('idle'); setActive(0)
    }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [query, open])

  // Pages this admin may open (the same list the menu uses), filtered by what was typed.
  const pages = useMemo(() => {
    if (!isAdmin) return []
    const q = query.trim().toLowerCase()
    return ADMIN_PAGES
      .filter((p) => p.nav !== false && adminCan(currentUser, p.path) && (!p.when || p.when(settings)))
      .filter((p) => !q || p.label.toLowerCase().includes(q) || (p.short || '').toLowerCase().includes(q))
      .slice(0, q ? 4 : 8)
      .map((p) => ({ key: `page:${p.path}`, group: 'Pages', icon: FileText, title: p.label, subtitle: p.path, to: p.path }))
  }, [isAdmin, currentUser, settings, query])

  const rows = useMemo(() => {
    const list = [...pages]
    for (const c of found?.clients || []) {
      const tags = [c.demo ? 'Demo' : '', c.deactivated ? 'Deactivated' : ''].filter(Boolean).join(', ')
      list.push({ key: `client:${c.id}`, group: 'Clients', icon: Users, title: c.name, subtitle: [c.uid, c.email, tags].filter(Boolean).join(' · '), to: clientPath(c.id) })
    }
    for (const c of found?.cases || []) {
      list.push({ key: `case:${c.id}`, group: 'Cases', icon: LifeBuoy, title: c.subject, subtitle: [c.ref, c.userName, c.status].filter(Boolean).join(' · '), to: casePath(c.id) })
    }
    for (const t of found?.transactions || []) {
      list.push({ key: `tx:${t.id}`, group: 'Transactions', icon: ArrowLeftRight, title: t.ref || 'Transaction', subtitle: [words(t.type), money(t.amount), words(t.status), t.userName].filter(Boolean).join(' · '), to: clientPath(t.userId, { tab: 'money', tx: t.id }) })
    }
    return list
  }, [pages, found])

  if (!isAdmin) return null

  function go(row) {
    if (!row) return
    setOpen(false)
    navigate(row.to)
  }

  function onInputKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, rows.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); go(rows[active]) }
  }

  const q = query.trim()
  const searched = q.length >= MIN_CHARS
  const serverCount = (found?.clients?.length || 0) + (found?.cases?.length || 0) + (found?.transactions?.length || 0)

  let lastGroup = null
  const panel = open && createPortal(
    <div className="as-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
      <div className="as-panel" role="dialog" aria-modal="true" aria-label="Search">
        <div className="as-input">
          <Search size={16} />
          <input ref={inputRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onInputKey}
            placeholder="Search clients, cases, transactions or pages…" aria-label="Search" aria-controls="as-results" autoComplete="off" spellCheck={false} maxLength={60} />
          <kbd>Esc</kbd>
        </div>
        <div className="as-results" id="as-results" role="listbox">
          {!searched && <div className="as-hint">Type a name, email, account ID, case or transaction ID. Pages you can open are listed below.</div>}
          {rows.map((r, i) => {
            const head = r.group !== lastGroup
            lastGroup = r.group
            const Icon = r.icon
            return (
              <div key={r.key}>
                {head && <div className="as-group">{r.group}</div>}
                <button type="button" role="option" aria-selected={i === active} className={'as-row' + (i === active ? ' on' : '')}
                  onPointerMove={(e) => { if (e.pointerType === 'mouse' && active !== i) setActive(i) }} onClick={() => go(r)}>
                  <span className="as-ico"><Icon size={15} /></span>
                  <span className="as-txt"><strong>{r.title}</strong><span>{r.subtitle}</span></span>
                  {i === active && <CornerDownLeft size={13} className="as-enter" />}
                </button>
              </div>
            )
          })}
          {searched && state === 'loading' && <div className="as-hint">Searching…</div>}
          {searched && state === 'error' && <div className="as-hint as-err" role="alert">{error}</div>}
          {searched && state === 'idle' && found && serverCount === 0 && <div className="as-hint">No clients, cases or transactions match "{q}".</div>}
        </div>
      </div>
    </div>,
    document.body
  )

  return (
    <>
      <button type="button" className="icon-btn as-open" onClick={() => setOpen(true)} aria-label="Search (press /)" title="Search (press /)">
        <Search size={16} />
      </button>
      {panel}
    </>
  )
}
