import { useEffect, useRef, useState } from 'react'
import { Eye, KeyRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { apiRequest } from '../api/client.js'

// "Sign in as this client" (Stage 54). Shown on every client screen while a super admin is looking at a client's
// account: who is being viewed, that nothing can be changed, a countdown, and the way back.
// Admin-only feature, so it is not translated (like the rest of the admin area).
//
// Layout: the banner is pinned to the top of the window; the page is pushed down by its height (body.has-view-as
// + --va-h in styles/viewas.css) so the sidebar and the top bar sit underneath it instead of being covered.

function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function ViewAsBanner() {
  const { viewAs, currentUser, exitViewAs } = useAuth()
  const ref = useRef(null)
  const [now, setNow] = useState(() => Date.now())
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const assist = viewAs?.mode === 'assist'
  const left = viewAs && !assist ? viewAs.endsAt - now : 1

  // Tick once a second.
  useEffect(() => {
    if (!viewAs || assist) return undefined
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [viewAs, assist])

  // Assist mode has no countdown, but the server can still end it (idle for a while, or the client reported the visit).
  // Ask once a minute whether it is still on; if not, leave properly. (This check does not count as activity.)
  useEffect(() => {
    if (!assist) return undefined
    const t = setInterval(async () => {
      const r = await apiRequest('/api/auth/me')
      if (!r.network && !r.error && !r.viewAs && !leavingRef.current) { leavingRef.current = true; exitViewAs(currentUser?.id) }
    }, 60000)
    return () => clearInterval(t)
  }, [assist, exitViewAs, currentUser])

  // Tell the stylesheet how tall the banner is (it grows to two lines on a narrow phone).
  useEffect(() => {
    if (!viewAs || !ref.current) return undefined
    const el = ref.current
    const apply = () => document.documentElement.style.setProperty('--va-h', `${el.offsetHeight}px`)
    apply()
    document.body.classList.add('has-view-as')
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      document.body.classList.remove('has-view-as')
      document.documentElement.style.removeProperty('--va-h')
    }
  }, [viewAs])

  // Time is up: end it properly (the server has already stopped honouring it) and go back to the admin area.
  useEffect(() => {
    if (viewAs && !assist && left <= 0 && !leaving) { setLeaving(true); exitViewAs() }
  }, [viewAs, assist, left, leaving, exitViewAs])

  if (!viewAs) return null

  const leave = () => { if (!leaving) { setLeaving(true); leavingRef.current = true; exitViewAs() } }

  return (
    <div className={'va-bar' + (assist ? ' va-bar--assist' : '')} ref={ref} role="region" aria-label={assist ? "Assisting a client's account" : "Viewing a client's account for support"}>
      {assist ? <KeyRound size={16} className="va-eye" aria-hidden="true" /> : <Eye size={16} className="va-eye" aria-hidden="true" />}
      <div className="va-text">
        <strong className="va-name">{assist ? 'Assisting' : 'Viewing'} {currentUser?.name || 'this client'}</strong>
        <span className="va-sub">
          {assist
            ? `assist mode · you can bind a wallet, record a deposit or request a withdrawal · logged under your name (${viewAs.adminName}) and shown to the client`
            : `view only · nothing can be changed · opened by ${viewAs.adminName}`}
        </span>
      </div>
      {assist
        ? <span className="va-clock" title="Assist mode has no countdown. It ends when you press Finish, or after a period with no activity.">Assist</span>
        : <span className="va-clock" title="Time left. The look ends by itself, and every start and end is in the audit log.">{clock(left)}</span>}
      <button type="button" className="va-back" onClick={leave} disabled={leaving}>{leaving ? 'Leaving…' : (assist ? 'Finish' : 'Back to admin')}</button>
    </div>
  )
}
