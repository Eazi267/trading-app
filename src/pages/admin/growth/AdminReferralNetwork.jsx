import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Minus, Maximize2, Search, ArrowRight } from 'lucide-react'
import Layout from '../../../components/Layout.jsx'
import { apiRequest } from '../../../api/client.js'
import { ALL_TIERS } from '../../../config/tiers.js'
import { clientPath } from '../../../utils/adminLinks.js'

const money = (n) => Number(n).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const PALETTE = ['#8b93a7', '#4c8dff', '#2fbf8f', '#e0a526', '#c06bff', '#ff6b6b', '#27c4d6', '#ff9f43']
const RING = 70 // distance between generations, in graph units

// Lay out the referral "forest": each tree is a radial tree (referrer in the middle,
// the people they referred on rings around them). Deterministic: same data, same picture.
function buildLayout(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, { ...n, children: [] }]))
  const roots = []
  for (const n of byId.values()) {
    const parent = n.referredBy && byId.get(n.referredBy)
    if (parent) parent.children.push(n); else roots.push(n)
  }
  const leaves = (n) => (n.leaves = n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1)
  const depthOf = (n) => (n.children.length ? 1 + Math.max(...n.children.map(depthOf)) : 0)
  const place = (n, depth, a0, a1) => {
    const mid = (a0 + a1) / 2
    n.rx = depth === 0 ? 0 : Math.cos(mid) * depth * RING
    n.ry = depth === 0 ? 0 : Math.sin(mid) * depth * RING
    let a = a0
    n.children.sort((x, y) => y.leaves - x.leaves).forEach((c) => {
      const span = ((a1 - a0) * c.leaves) / n.leaves
      place(c, depth + 1, a, a + span)
      a += span
    })
  }
  const trees = roots.map((r) => {
    leaves(r)
    place(r, 0, 0, Math.PI * 2)
    const radius = depthOf(r) * RING + 34
    return { root: r, radius }
  }).sort((a, b) => b.radius - a.radius)

  // shelf-pack the trees left to right, wrapping rows
  // target a block about 1.5x wider than tall, so "fit to screen" stays readable
  const area = trees.reduce((sum, t) => sum + (t.radius * 2 + 20) ** 2, 0)
  const maxW = Math.max(Math.sqrt(area * 1.5), trees[0] ? trees[0].radius * 2 + 20 : 0)
  let x = 0, y = 0, rowH = 0
  const all = []
  const edges = []
  trees.forEach((t) => {
    const d = t.radius * 2
    if (x + d > maxW && x > 0) { x = 0; y += rowH + 20; rowH = 0 }
    const cx = x + t.radius, cy = y + t.radius
    const walk = (n) => {
      n.x = cx + n.rx; n.y = cy + n.ry
      all.push(n)
      n.children.forEach((c) => { edges.push({ from: n, to: c }); walk(c) })
    }
    walk(t.root)
    x += d + 20; rowH = Math.max(rowH, d)
  })
  return { all, edges, width: maxW, height: y + rowH }
}

export default function AdminReferralNetwork() {
  const [nodes, setNodes] = useState(null)
  const [error, setError] = useState('')
  const [includeDemo, setIncludeDemo] = useState(true)
  const [sizeBy, setSizeBy] = useState('balance')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(null)
  const [view, setView] = useState({ k: 1, x: 0, y: 0 })
  const boxRef = useRef(null)
  const pointers = useRef(new Map())
  const moved = useRef(false)

  useEffect(() => {
    let live = true
    setNodes(null); setError('')
    apiRequest(`/api/referrals/network?includeDemo=${includeDemo ? 1 : 0}`)
      .then((d) => { if (live) setNodes(d.nodes) })
      .catch((e) => { if (live) setError(e.message || 'Could not load the referral network.') })
    return () => { live = false }
  }, [includeDemo])

  const layout = useMemo(() => (nodes && nodes.length ? buildLayout(nodes) : null), [nodes])
  const tierColor = (id) => {
    const i = ALL_TIERS.findIndex((t) => t.id === id)
    return PALETTE[(i < 0 ? 0 : i) % PALETTE.length]
  }
  const tierName = (id) => ALL_TIERS.find((t) => t.id === id)?.name || id || 'No tier'

  const maxBal = useMemo(() => Math.max(1, ...(nodes || []).map((n) => n.balance)), [nodes])
  const maxRef = useMemo(() => Math.max(1, ...(nodes || []).map((n) => n.referrals)), [nodes])
  const radius = (n) => 7 + 15 * (sizeBy === 'balance' ? Math.sqrt(Math.max(0, n.balance) / maxBal) : Math.sqrt(n.referrals / maxRef))

  const q = query.trim().toLowerCase()
  const matches = (n) => !q || n.name.toLowerCase().includes(q) || (n.uid || '').toLowerCase().includes(q)

  // fit the whole picture into the box
  function fit() {
    if (!layout || !boxRef.current) return
    const r = boxRef.current.getBoundingClientRect()
    const k = Math.min(r.width / (layout.width + 40), r.height / (layout.height + 40), 1.4)
    setView({ k, x: (r.width - layout.width * k) / 2, y: (r.height - layout.height * k) / 2 })
  }
  useEffect(fit, [layout]) // eslint-disable-line react-hooks/exhaustive-deps

  function zoom(f, cx, cy) {
    const r = boxRef.current.getBoundingClientRect()
    cx = cx ?? r.width / 2; cy = cy ?? r.height / 2
    setView((v) => {
      const k = Math.min(4, Math.max(0.2, v.k * f))
      return { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k }
    })
  }
  const onDown = (e) => { pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = false; e.currentTarget.setPointerCapture?.(e.pointerId) }
  const onMove = (e) => {
    const p = pointers.current.get(e.pointerId)
    if (!p) return
    const pts = [...pointers.current.values()]
    if (pts.length === 2) { // pinch
      const other = pts.find((o) => o !== p)
      const before = Math.hypot(p.x - other.x, p.y - other.y)
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      const r = boxRef.current.getBoundingClientRect()
      if (before > 0) zoom(after / before, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top)
      moved.current = true
    } else {
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      if (Math.abs(dx) + Math.abs(dy) > 2) moved.current = true
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const onUp = (e) => pointers.current.delete(e.pointerId)
  const onWheel = (e) => { const r = boxRef.current.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top) }

  const stats = useMemo(() => {
    if (!nodes) return null
    const referrers = nodes.filter((n) => n.referrals > 0)
    const top = [...referrers].sort((a, b) => b.referrals - a.referrals || b.bonusEarned - a.bonusEarned)[0]
    const sizeOf = (id, seen = new Set()) => { seen.add(id); nodes.filter((n) => n.referredBy === id).forEach((c) => sizeOf(c.id, seen)); return seen.size }
    const largest = layout ? Math.max(0, ...layout.all.filter((n) => !n.referredBy || !nodes.some((m) => m.id === n.referredBy)).map((r) => sizeOf(r.id))) : 0
    return { referrers: referrers.length, referred: nodes.filter((n) => n.referredBy).length, top, largest, board: [...referrers].sort((a, b) => b.referrals - a.referrals || b.bonusEarned - a.bonusEarned).slice(0, 8) }
  }, [nodes, layout])

  const present = [...new Set((nodes || []).map((n) => n.tier))]
  const sel = picked && nodes?.find((n) => n.id === picked)

  return (
    <Layout pageTitle="Referral Network">
      <div className="rn">
        <header className="rn-head">
          <div>
            <h1 className="dz-title">Referral Network</h1>
            <p className="dz-muted">Who invited whom. Read-only: every number is calculated from real records.</p>
          </div>
          <label className="rn-toggle"><input type="checkbox" checked={includeDemo} onChange={(e) => setIncludeDemo(e.target.checked)} /> Include demo clients</label>
        </header>

        {error && <div className="dz-card rn-msg">{error}</div>}
        {!error && nodes === null && <div className="dz-card"><div className="skeleton" style={{ height: 320 }} /></div>}
        {nodes && nodes.length === 0 && <div className="dz-card rn-msg">No referrals yet. When a client signs up with someone's referral code, the link shows up here.</div>}

        {stats && nodes.length > 0 && (
          <>
            <div className="rn-stats">
              <div className="dz-card"><span className="dz-label">Referrers</span><strong className="mono">{stats.referrers}</strong></div>
              <div className="dz-card"><span className="dz-label">Referred clients</span><strong className="mono">{stats.referred}</strong></div>
              <div className="dz-card"><span className="dz-label">Top referrer</span><strong>{stats.top ? stats.top.name : '—'}</strong><em>{stats.top ? `${stats.top.referrals} referred` : ''}</em></div>
              <div className="dz-card"><span className="dz-label">Largest network</span><strong className="mono">{stats.largest}</strong><em>people</em></div>
            </div>

            <div className="rn-tools">
              <label className="rn-search"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a client or ID" aria-label="Find a client" /></label>
              <div className="dz-tabs" role="group" aria-label="Node size">
                <button type="button" className={sizeBy === 'balance' ? 'on' : ''} onClick={() => setSizeBy('balance')}>Size: balance</button>
                <button type="button" className={sizeBy === 'referrals' ? 'on' : ''} onClick={() => setSizeBy('referrals')}>Size: referrals</button>
              </div>
            </div>

            <div className="dz-card rn-canvas-card">
              <div className="rn-canvas" ref={boxRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
                {layout && (
                  <svg width="100%" height="100%" role="img" aria-label="Referral network graph">
                    <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                      {layout.edges.map((e) => (
                        <line key={`${e.from.id}-${e.to.id}`} x1={e.from.x} y1={e.from.y} x2={e.to.x} y2={e.to.y} className="rn-edge" />
                      ))}
                      {layout.all.map((n) => (
                        <g key={n.id} transform={`translate(${n.x} ${n.y})`} className={'rn-node' + (matches(n) ? '' : ' dim') + (picked === n.id ? ' on' : '')}
                           onClick={() => { if (!moved.current) setPicked(n.id) }}>
                          <circle r={radius(n)} fill={tierColor(n.tier)} />
                          {n.isDemo && <circle r={radius(n) + 3} className="rn-demo" />}
                          {view.k > 0.8 && <text y={radius(n) + 12} textAnchor="middle">{n.name.split(' ')[0]}</text>}
                        </g>
                      ))}
                    </g>
                  </svg>
                )}
                <div className="rn-zoom">
                  <button type="button" onClick={() => zoom(1.25)} aria-label="Zoom in"><Plus size={16} /></button>
                  <button type="button" onClick={() => zoom(1 / 1.25)} aria-label="Zoom out"><Minus size={16} /></button>
                  <button type="button" onClick={fit} aria-label="Fit to screen"><Maximize2 size={15} /></button>
                </div>
              </div>
              <div className="rn-legend">
                {present.map((t) => <span key={t}><i style={{ background: tierColor(t) }} />{tierName(t)}</span>)}
                {includeDemo && <span><i className="rn-demo-key" />Demo client</span>}
              </div>
            </div>

            {sel && (
              <div className="dz-card rn-info">
                <div>
                  <strong>{sel.name}</strong> {sel.isDemo && <span className="dz-chip">Demo</span>}
                  <div className="dz-muted">{sel.uid} · {tierName(sel.tier)} · joined {new Date(sel.joinedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                  <div className="rn-info-nums">
                    <span><small>Balance</small><b className="mono">{money(sel.balance)}</b></span>
                    <span><small>Referred</small><b className="mono">{sel.referrals}</b></span>
                    <span><small>Bonuses earned</small><b className="mono">{money(sel.bonusEarned)}</b></span>
                    <span><small>Referred by</small><b>{nodes.find((m) => m.id === sel.referredBy)?.name || '—'}</b></span>
                  </div>
                </div>
                <Link to={clientPath(sel.id)} className="dz-btn dz-btn-o">Open account <ArrowRight size={13} /></Link>
              </div>
            )}

            <div className="dz-card">
              <div className="dz-card-head"><h3>Top referrers</h3></div>
              {stats.board.length === 0 ? <div className="dz-empty">No one has referred a client yet.</div> : stats.board.map((n, i) => (
                <button type="button" key={n.id} className="dz-line rn-row" onClick={() => setPicked(n.id)}>
                  <div><strong>{i + 1}. {n.name}</strong> {n.isDemo && <span className="dz-chip">Demo</span>}<div className="dz-muted">{n.uid} · {tierName(n.tier)}</div></div>
                  <span className="mono">{n.referrals} referred · {money(n.bonusEarned)}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Layout>
  )
}
