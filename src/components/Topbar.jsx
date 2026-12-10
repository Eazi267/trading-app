import { useLanguage } from '../context/LanguageContext.jsx'
import { useState, useRef, useEffect } from 'react'
import { useNavigate, Link, NavLink } from 'react-router-dom'
import { Bell, Moon, Sun, Wifi, WifiOff, User, LogOut, ChevronRight, Home, Menu, Palette } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { cleanScheme } from '../config/palettes.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotifications } from '../context/NotificationContext.jsx'
import { getNotificationMeta, notificationTarget } from '../config/notificationTypes.js'
import { useNavModel } from './navModel.jsx'

function timeAgo(iso) {
  const ms = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export default function Topbar({ pageTitle, onMenuClick }) {
  const { theme, setTheme, priceFeedStatus, priceSources } = useApp()
  const { settings: siteSettings } = useSettings()
  const siteScheme = cleanScheme(siteSettings.colorScheme)
  const modeLocked = Boolean(siteScheme?.enforced && siteScheme.forceMode) // admin forces light or dark
  const appearanceLocked = Boolean(siteScheme?.enforced) && modeLocked // nothing left to personalise
  const allLive = Object.values(priceSources || {}).every((s) => s === 'live')
  const { currentUser, logout } = useAuth()
  const { getNotificationsForUser, getUnreadCount, markAsRead, markAllAsRead } = useNotifications()
  const navigate = useNavigate()
  const { primary } = useNavModel()
  const { t: tr } = useLanguage()
  const [notifOpen, setNotifOpen] = useState(false)
  const [avatarOpen, setAvatarOpen] = useState(false)
  const notifRef = useRef(null)
  const avatarRef = useRef(null)

  function handleLogout() {
    logout()
    navigate('/login')
  }

  function initials(name) {
    return name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  }

  useEffect(() => {
    function handleClick(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false)
      if (avatarRef.current && !avatarRef.current.contains(e.target)) setAvatarOpen(false)
    }
    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [])

  const myNotifications = currentUser ? getNotificationsForUser(currentUser.id) : []
  const unreadCount = currentUser ? getUnreadCount(currentUser.id) : 0
  const recentNotifications = myNotifications.slice(0, 6)

  return (
    <>
      <div className="topbar-wrap">
      <div className="topbar-row">
        <button className="icon-btn mobile-menu-btn" onClick={onMenuClick} aria-label="Open menu">
          <Menu size={18} />
        </button>
        <span title="Price feed status" className={'badge-demo' + (priceFeedStatus.error ? ' badge-feed-warning' : '')}>
          {priceFeedStatus.error ? <WifiOff size={13} /> : <Wifi size={13} />}
          <span className="bd-long">
            {priceFeedStatus.error
              ? ' Price feed unavailable — showing last known price'
              : priceFeedStatus.lastUpdated
                ? (allLive ? ` Live prices · updated ${timeAgo(priceFeedStatus.lastUpdated)}` : ` Some prices simulated · updated ${timeAgo(priceFeedStatus.lastUpdated)}`)
                : ' Connecting to live prices…'}
          </span>
          <span className="bd-short">{priceFeedStatus.error ? ' Feed down' : !priceFeedStatus.lastUpdated ? ' Connecting' : allLive ? ' Live' : ' Simulated'}</span>
        </span>
        <nav className="top-pill" aria-label="Main">
          {primary.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => 'top-pill-item' + (isActive ? ' active' : '')}>{tr(label)}</NavLink>
          ))}
        </nav>
        <div className="topbar-right">
          <div className="notif-wrap" ref={notifRef}>
            <button
              className="icon-btn u-pos-relative"
              onClick={() => {
                setNotifOpen((o) => !o)
                if (!notifOpen && currentUser) markAllAsRead(currentUser.id)
              }}
            >
              <Bell size={16} />
              {unreadCount > 0 && <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
            </button>
            {notifOpen && (
              <div className="dropdown-panel">
                <div className="dropdown-head">Notifications</div>
                {recentNotifications.length === 0 ? (
                  <div className="dropdown-item u-c-text-muted">Nothing yet — real events will show up here.</div>
                ) : (
                  recentNotifications.map((n) => {
                    const { icon: Icon, colorVar } = getNotificationMeta(n.type)
                    return (
                      <div className="dropdown-item u-cur-pointer" key={n.id} onClick={() => { markAsRead(n.id); setNotifOpen(false); navigate(notificationTarget(n, currentUser?.role === 'admin') || '/notifications') }}>
                        <span className="dropdown-item-icon" style={{ color: colorVar }}><Icon size={14} /></span>
                        <span>
                          <strong style={{ display: 'block', fontSize: 12.5 }}>{n.title}</strong>
                          <span className="u-fs-11_5_c-text-muted">{timeAgo(n.date)}</span>
                        </span>
                      </div>
                    )
                  })
                )}
                <Link to="/notifications" className="dropdown-link" style={{ justifyContent: 'center', borderTop: '1px solid var(--border)' }}>
                  View all
                </Link>
              </div>
            )}
          </div>

          {!modeLocked && (
            <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Switch light or dark">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          )}

          <div className="avatar-wrap" ref={avatarRef}>
            <div
              className="avatar"
              onClick={() => setAvatarOpen((o) => !o)}
              style={currentUser?.avatar ? { background: `url(${currentUser.avatar}) center/cover` } : undefined}
            >
              {!currentUser?.avatar && (currentUser ? initials(currentUser.name) : '--')}
            </div>
            {avatarOpen && (
              <div className="dropdown-panel dropdown-panel-right">
                <Link className="dropdown-link" to="/settings" onClick={() => setAvatarOpen(false)}><User size={14} /> Profile</Link>
                {/* On phones the floating settings button is hidden (it covered buttons); appearance lives here. */}
                {!appearanceLocked && <button className="dropdown-link dropdown-phone-only" onClick={() => { setAvatarOpen(false); window.dispatchEvent(new CustomEvent('pulse:open-configurator')) }}><Palette size={14} /> Appearance</button>}
                <div className="dropdown-divider" />
                <button className="dropdown-link" onClick={handleLogout}><LogOut size={14} /> Log out</button>
              </div>
            )}
          </div>
        </div>
      </div>
      </div>

      <div className="breadcrumb">
        <Home size={12} /> {tr('Pages')} <ChevronRight size={12} /> <span>{tr(pageTitle)}</span>
      </div>
    </>
  )
}
