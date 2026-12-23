import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Inbox, CheckCheck, ChevronDown, RotateCcw, X } from 'lucide-react'
import { useApp } from '../../../../context/AppContext.jsx'
import { useAuth } from '../../../../context/AuthContext.jsx'
import { apiRequest } from '../../../../api/client.js'
import { FILTERS, splitReady, countByFilter, waitStats, waitText } from './queueModel.js'
import QueueCard from './QueueCard.jsx'
import SessionResultCard from './SessionResultCard.jsx'
import { money } from './parts.jsx'

function useNow(ms) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

// Typing in a field, or a dialog being open, must never trigger a queue shortcut.
function shortcutsBlocked(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return true
  const el = e.target
  if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return true
  if (document.querySelector('[role="dialog"], .md-overlay, .cm')) return true
  return false
}

// "Needs you": everything waiting on an admin's decision, one card each, oldest first, with what is needed to decide it
// on the card itself. Keyboard: ↑ ↓ move, Enter arms the main action (press Enter again to do it), D opens Decline, Esc cancels.
export default function NeedsYouQueue({ queue, className = '', onViewTx }) {
  const { approveTransaction, rejectTransaction, applyFee, transactions } = useApp()
  const { users } = useAuth()
  const now = useNow(30000)
  const [filter, setFilter] = useState('all')
  const [activeKey, setActiveKey] = useState(null)
  const [armed, setArmed] = useState(null) // { key }
  const [declineKey, setDeclineKey] = useState(null)
  const [panel, setPanel] = useState(null) // { key, kind: 'status' | 'sent' }: the status-message / mark-as-sent panel of one card
  const [busyKey, setBusyKey] = useState(null)
  const [errors, setErrors] = useState({})
  const [waitingOpen, setWaitingOpen] = useState(true)
  const [limit, setLimit] = useState(30)
  const [info, setInfo] = useState({})
  // Stage 61: what you just declined stays here for a while, so a slip can be taken back (Reopen) without hunting for it.
  const [justDeclined, setJustDeclined] = useState([])
  const busyRef = useRef(false)

  const recentDeclines = justDeclined.filter((x) => now - x.at < 15 * 60 * 1000)
  const counts = useMemo(() => countByFilter(queue), [queue])
  const visible = useMemo(() => (filter === 'all' ? queue : queue.filter((i) => i.filter === filter)), [queue, filter])
  const { ready, waiting } = useMemo(() => splitReady(visible), [visible])
  const allReady = useMemo(() => splitReady(queue).ready, [queue])
  const stats = waitStats(allReady, now)
  const shownReady = ready.slice(0, limit)
  const order = useMemo(() => [...shownReady, ...(waitingOpen ? waiting : [])], [shownReady, waiting, waitingOpen])

  // What each pending withdrawal's client can actually take out right now.
  const withdrawalKey = queue.filter((i) => i.kind === 'tx' && i.tx.type === 'withdrawal').map((i) => i.tx.id).join(',')
  useEffect(() => {
    if (!withdrawalKey) { setInfo({}); return undefined }
    let alive = true
    apiRequest('/api/transactions/pending-context').then((r) => {
      if (!alive || !r.items) return
      const m = {}
      for (const x of r.items) m[x.id] = { clientWithdrawable: x.clientWithdrawable, clientLocked: x.clientLocked }
      setInfo(m)
    })
    return () => { alive = false }
  }, [withdrawalKey, transactions])

  const userById = useCallback((id) => users.find((u) => String(u.id) === String(id)), [users])

  // ---- what the main button of a card does -------------------------------------------------------------------
  function primaryOf(item) {
    if (item.kind === 'tx') {
      const t = item.tx
      if (t.type === 'capped_profit_release') return null
      // Stage 62: the main button says what the admin is confirming. A withdrawal that has not been sent yet first needs
      // "Mark as sent…" (opens the payout reference panel); only after that can it be confirmed.
      if (t.type === 'withdrawal') {
        if (!t.sentAt) return { id: 'sent', label: 'Mark as sent…', verb: 'mark as sent', opens: 'sent', amountText: money(t.amount), aria: 'Mark as sent' }
        return { id: 'tx', label: 'Confirm sent', verb: 'confirm it was sent', amountText: money(t.amount), aria: 'Confirm sent' }
      }
      if (t.type === 'deposit' || t.type === 'fee_payment') return { id: 'tx', label: 'Confirm received', verb: 'confirm received', amountText: money(t.amount), aria: 'Confirm received' }
      return { id: 'tx', label: 'Approve', verb: 'approve', amountText: money(t.amount), aria: 'Approve' }
    }
    const { settlement, release, canRelease } = item
    if (settlement && release && canRelease) return { id: 'both', label: 'Certify and release', verb: 'certify and release', amountText: money(Number(settlement.amount) + Number(release.amount)) }
    if (settlement) return { id: 'settlement', label: Number(settlement.amount) < 0 ? 'Certify the loss' : 'Certify the result', verb: 'certify', amountText: money(settlement.amount) }
    if (release && canRelease) return { id: 'release', label: 'Release the extra', verb: 'release', amountText: money(release.amount) }
    return null
  }

  function setError(key, msg) { setErrors((e) => ({ ...e, [key]: msg || '' })) }

  async function guarded(key, fn) {
    if (busyRef.current) return
    busyRef.current = true
    setBusyKey(key); setError(key, ''); setArmed(null)
    try { await fn() } finally { busyRef.current = false; setBusyKey(null) }
  }

  const approve = useCallback((item, which) => guarded(item.key, async () => {
    const ids = item.kind === 'tx'
      ? [item.tx.id]
      : which === 'both' ? [item.settlement.id, item.release.id]
      : which === 'settlement' ? [item.settlement.id] : [item.release.id]
    for (const id of ids) {
      const r = await approveTransaction(id)
      if (r?.error) { setError(item.key, r.error); return }
    }
  }), [approveTransaction]) // eslint-disable-line react-hooks/exhaustive-deps

  const decline = useCallback((item, part, reason) => guarded(item.key, async () => {
    const id = item.kind === 'tx' ? item.tx.id : part === 'settlement' ? item.settlement.id : item.release.id
    const r = await rejectTransaction(id, reason || undefined)
    if (r?.error) { setError(item.key, r.error); return }
    setDeclineKey(null)
    const tx = item.kind === 'tx' ? item.tx : (part === 'settlement' ? item.settlement : item.release)
    const what = tx.type === 'session_settlement' ? 'session result' : tx.type === 'capped_profit_release' ? 'held-profit release' : tx.type.replace(/_/g, ' ')
    setJustDeclined((list) => [{ id: tx.id, text: `${item.userName} · ${what} ${money(tx.amount)}`, at: Date.now() }, ...list.filter((x) => x.id !== tx.id)].slice(0, 5))
  }), [rejectTransaction]) // eslint-disable-line react-hooks/exhaustive-deps

  async function chargeFee(item, amount, note) {
    let result = { ok: true }
    await guarded(item.key, async () => {
      result = await applyFee(item.userId, amount, note, null, item.sessionId)
    })
    return result
  }

  // ---- keyboard ------------------------------------------------------------------------------------------------
  const keyState = useRef({})
  keyState.current = { order, activeKey, armed, declineKey, primaryOf, approve, panel }
  useEffect(() => {
    function onKey(e) {
      const { order: list, activeKey: ak, armed: ar, declineKey: dk, primaryOf: po, approve: ap, panel: pn } = keyState.current
      if (e.key === 'Escape') {
        if (ar || dk || pn) { setArmed(null); setDeclineKey(null); setPanel(null) }
        return
      }
      if (shortcutsBlocked(e) || list.length === 0) return
      const idx = list.findIndex((i) => i.key === ak)
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'j' || e.key === 'k') {
        e.preventDefault()
        const down = e.key === 'ArrowDown' || e.key === 'j'
        const next = idx === -1 ? 0 : Math.max(0, Math.min(list.length - 1, idx + (down ? 1 : -1)))
        setActiveKey(list[next].key); setArmed(null); setDeclineKey(null); setPanel(null)
        document.querySelector(`[data-qkey="${list[next].key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        return
      }
      const item = idx === -1 ? null : list[idx]
      if (!item) return
      if (e.key === 'Enter') {
        // never fire when Enter is meant for a button or link that has focus
        if (['BUTTON', 'A'].includes(e.target?.tagName)) return
        const p = po(item)
        if (!p) return
        e.preventDefault()
        if (p.opens) { setArmed(null); setDeclineKey(null); setPanel((x) => (x?.key === item.key && x.kind === p.opens ? null : { key: item.key, kind: p.opens })); return }
        if (ar?.key === item.key) ap(item, p.id)
        else { setArmed({ key: item.key }); setDeclineKey(null) }
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault()
        setArmed(null); setDeclineKey((k) => (k === item.key ? null : item.key))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // an armed Enter lapses after a few seconds so a stray press later does nothing
  useEffect(() => {
    if (!armed) return undefined
    const id = setTimeout(() => setArmed(null), 6000)
    return () => clearTimeout(id)
  }, [armed])

  function renderCard(item) {
    const common = {
      item,
      now,
      active: activeKey === item.key,
      armed: armed?.key === item.key,
      busy: busyKey === item.key,
      error: errors[item.key],
      primary: primaryOf(item),
      declineOpen: declineKey === item.key,
      onActivate: () => setActiveKey(item.key),
      onToggleDecline: () => { setArmed(null); setPanel(null); setDeclineKey((k) => (k === item.key ? null : item.key)) },
      panel: panel?.key === item.key ? panel.kind : null,
      onTogglePanel: (kind, open) => { setArmed(null); setDeclineKey(null); setPanel((x) => { const isOpen = x?.key === item.key && x.kind === kind; const want = open == null ? !isOpen : open; return want ? { key: item.key, kind } : (isOpen ? null : x) }) },
      onDecline: (part, reason) => decline(item, part, reason)
    }
    const p = common.primary
    if (item.kind === 'session') {
      return <SessionResultCard key={item.key} {...common} onApprove={() => p && approve(item, p.id)} onApproveOnly={() => approve(item, 'settlement')} onChargeFee={(amount, note) => chargeFee(item, amount, note)} />
    }
    const wallet = item.tx.type === 'withdrawal' ? userById(item.tx.userId)?.boundWallet : null
    return <QueueCard key={item.key} {...common} info={info[item.tx.id]} wallet={wallet} transactions={transactions} onApprove={() => (p?.opens ? common.onTogglePanel(p.opens) : approve(item, 'tx'))} onViewTx={onViewTx} />
  }

  const total = queue.length

  return (
    <section className={'dz-card ny ' + className} aria-label="Needs you" data-testid="needs-you">
      <div className="ny-head">
        <div className="ny-bignum" aria-live="polite">
          <b className="mono" data-testid="needs-you-count">{allReady.length}</b>
          <span>{allReady.length === 1 ? 'needs you' : 'need you'}</span>
        </div>
        <div className="ny-stats">
          {allReady.length > 0 && <span>Avg wait <b>{waitText(stats.avgMs)}</b></span>}
          {allReady.length > 0 && <span>Longest <b>{waitText(stats.maxMs)}</b></span>}
          {total - allReady.length > 0 && <span>{total - allReady.length} waiting on clients</span>}
        </div>
      </div>

      {recentDeclines.length > 0 && (
        <div className="ny-undo" role="status" data-testid="just-declined">
          {recentDeclines.map((d) => (
            <div key={d.id} className="ny-undo-row">
              <span>Declined: <b>{d.text}</b>. Done by mistake?</span>
              <button type="button" className="ny-btn ny-btn-ghost" onClick={() => onViewTx && onViewTx(transactions.find((t) => t.id === d.id) || { id: d.id })}><RotateCcw size={13} /> Reopen…</button>
              <button type="button" className="ny-undo-x" aria-label="Dismiss" onClick={() => setJustDeclined((l) => l.filter((x) => x.id !== d.id))}><X size={13} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="ny-filters" role="tablist" aria-label="Filter the queue">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={'ny-filter' + (filter === f.id ? ' on' : '')} onClick={() => { setFilter(f.id); setLimit(30) }}>
            {f.label}<span className="ny-count">{counts[f.id] || 0}</span>
          </button>
        ))}
      </div>

      {total === 0 ? (
        <div className="ny-empty"><CheckCheck size={26} /><b>You’re all caught up</b><span>Nothing is waiting for a decision.</span></div>
      ) : visible.length === 0 ? (
        <div className="ny-empty"><Inbox size={22} /><span>Nothing in this filter.</span></div>
      ) : (
        <>
          {ready.length > 0 && (
            <div className="ny-group" data-testid="needs-you-list">
              <h3 className="ny-group-h">Needs you <span className="ny-count">{ready.length}</span></h3>
              <div className="ny-list">{shownReady.map(renderCard)}</div>
              {ready.length > limit && <button type="button" className="ny-btn ny-btn-ghost ny-more" onClick={() => setLimit((n) => n + 30)}>Show more ({ready.length - limit} left)</button>}
            </div>
          )}
          {waiting.length > 0 && (
            <div className="ny-group ny-group-wait" data-testid="waiting-list">
              <button type="button" className="ny-group-h ny-group-toggle" onClick={() => setWaitingOpen((o) => !o)} aria-expanded={waitingOpen}>
                Waiting on the client <span className="ny-count">{waiting.length}</span>
                <ChevronDown size={14} className={waitingOpen ? 'is-up' : ''} />
              </button>
              {waitingOpen && <div className="ny-list">{waiting.map(renderCard)}</div>}
            </div>
          )}
        </>
      )}

      <p className="ny-legend">
        <span><kbd className="ny-kbd">↑</kbd><kbd className="ny-kbd">↓</kbd> move</span>
        <span><kbd className="ny-kbd">↵</kbd> confirm (press twice)</span>
        <span><kbd className="ny-kbd">D</kbd> decline</span>
        <span><kbd className="ny-kbd">Esc</kbd> cancel</span>
      </p>
    </section>
  )
}
