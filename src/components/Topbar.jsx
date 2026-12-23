import { useLanguage } from '../context/LanguageContext.jsx'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, Link, NavLink } from 'react-router-dom'
import { Bell, Moon, Sun, Wifi, WifiOff, User, LogOut, ChevronRight, ChevronDown, Check, Home, Menu, Palette } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { cleanScheme } from '../config/palettes.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useNotifications } from '../context/NotificationContext.jsx'
import { getNotificationMeta, notificationTarget } from '../config/notificationTypes.js'
import { useNavModel } from './navModel.jsx'
import AdminSearch from './AdminSearch.jsx'
import CommandMenu from './CommandMenu.jsx'
import SourceChip from './front/SourceChip.jsx'
import { formatPrice } from './front/Ticker.jsx'

// Which price the little status badge follows. Bitcoin by default (the most used one); a person can pick another and it is remembered on this device.
const FEED_KEY = 'pulse_feed_symbol'
const FEED_DEFAULT = 'BTC/USD'
function readFeedSymbol() {
  try { return window.localStorage.getItem(FEED_KEY) || FEED_DEFAULT } catch { return FEED_DEFAULT }
}
function saveFeedSymbol(symbol) {
  try { window.localStorage.setItem(FEED_KEY, symbol) } catch { /* private mode: it just resets next time */ }
}
// Language-neutral age ("12s", "3m") so it reads the same in every language.
function feedAge(iso) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`
  return `${Math.floor(seconds / 86400)}d`
}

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
  const { theme, setTheme, prices, priceFeedStatus, priceSources } = useApp()
  const { settings: siteSettings } = useSettings()
  const siteScheme = cleanScheme(siteSettings.colorScheme)
  const modeLocked = Boolean(siteScheme?.enforced && siteScheme.forceMode) // admin forces light or dark
  const appearanceLocked = Boolean(siteScheme?.enforced) && modeLocked // nothing left to personalise
  const { currentUser, logout } = useAuth()
  const { getNotificationsForUser, getUnreadCount, markAsRead, markAllAsRead } = useNotifications()
  const navigate = useNavigate()
  const { primary } = useNavModel()
  const { t: tr } = useLanguage()
  const [notifOpen, setNotifOpen] = useState(false)
  const [avatarOpen, setAvatarOpen] = useState(false)
  const notifRef = useRef(null)
  const avatarRef = useRef(null)
  const feedBtnRef = useRef(null)
  const feedPopRef = useRef(null)
  const [feedSymbol, setFeedSymbol] = useState(readFeedSymbol)
  const [feedOpen, setFeedOpen] = useState(false)
  const [feedPos, setFeedPos] = useState({ top: 0, left: 0, width: 300 })

  const feedSymbols = Object.keys(prices || {})
  const feedSym = feedSymbols.includes(feedSymbol) ? feedSymbol : feedSymbols.includes(FEED_DEFAULT) ? FEED_DEFAULT : feedSymbols[0] || FEED_DEFAULT
  // live = straight from the market feed; delayed = last real price while the feed is catching up; anything else is a simulated price
  const feedSource = priceSources?.[feedSym]
  const feedKind = feedSource === 'live' ? 'live' : feedSource === 'delayed' ? 'delayed' : 'sim'
  const feedWord = feedKind === 'live' ? tr('Live feed') : feedKind === 'delayed' ? tr('Feed delayed') : tr('Simulated')
  const feedShort = feedKind === 'live' ? tr('Live') : feedKind === 'delayed' ? tr('Delayed') : tr('Simulated')
  const feedCoin = feedSym.split('/')[0]

  function toggleFeed() {
    if (!feedOpen && feedBtnRef.current) {
      const r = feedBtnRef.current.getBoundingClientRect()
      const width = Math.min(320, window.innerWidth - 24)
      setFeedPos({ top: r.bottom + 8, left: Math.max(12, Math.min(r.left, window.innerWidth - width - 12)), width })
    }
    setFeedOpen((o) => !o)
  }

  function chooseFeed(symbol) {
    setFeedSymbol(symbol)
    saveFeedSymbol(symbol)
    setFeedOpen(false)
    feedBtnRef.current?.focus()
  }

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
      if (!feedBtnRef.current?.contains(e.target) && !feedPopRef.current?.contains(e.target)) setFeedOpen(false)
    }
    function closeFeed(e) {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (e.type === 'scroll' && feedPopRef.current?.contains(e.target)) return
      setFeedOpen(false)
    }
    document.addEventListener('click', handleClick)
    document.addEventListener('keydown', closeFeed)
    window.addEventListener('resize', closeFeed)
    window.addEventListener('scroll', closeFeed, true)
    return () => {
      document.removeEventListener('click', handleClick)
      document.removeEventListener('keydown', closeFeed)
      window.removeEventListener('resize', closeFeed)
      window.removeEventListener('scroll', closeFeed, true)
    }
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
        <button
          type="button"
          ref={feedBtnRef}
          title={tr('Price feed status')}
          aria-haspopup="dialog"
          aria-expanded={feedOpen}
          onClick={toggleFeed}
          className={'badge-demo' + (priceFeedStatus.error ? ' badge-feed-warning' : '')}
        >
          {priceFeedStatus.error ? <WifiOff size={13} /> : <Wifi size={13} />}
          <span className="bd-long">
            {priceFeedStatus.error
              ? ` ${tr('Price feed unavailable — showing last known price')}`
              : priceFeedStatus.lastUpdated
                ? ` ${feedSym} · ${feedWord} · ${tr('Updated')} ${feedAge(priceFeedStatus.lastUpdated)}`
                : ` ${tr('Connecting to live prices…')}`}
          </span>
          <span className="bd-short">{priceFeedStatus.error ? ` ${tr('Feed down')}` : !priceFeedStatus.lastUpdated ? ` ${tr('Connecting')}` : ` ${feedCoin} ${feedShort}`}</span>
          <ChevronDown size={12} className="feed-caret" aria-hidden="true" />
        </button>
        {feedOpen && createPortal(
          <div ref={feedPopRef} className="feed-pop" role="dialog" aria-label={tr('Show this price in the top bar')} style={{ top: feedPos.top, left: feedPos.left, width: feedPos.width }}>
            <p className="feed-pop-title">{tr('Show this price in the top bar')}</p>
            <ul>
              {feedSymbols.map((symbol) => (
                <li key={symbol}>
                  <button type="button" className={'feed-opt' + (symbol === feedSym ? ' on' : '')} aria-pressed={symbol === feedSym} onClick={() => chooseFeed(symbol)}>
                    <span className="feed-opt-sym">{symbol}</span>
                    <SourceChip source={priceSources?.[symbol]} feedError={priceFeedStatus.error} />
                    <b>{formatPrice(prices[symbol])}</b>
                    <Check size={14} className="feed-opt-check" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="feed-pop-note">{tr('Remembered on this device. Each price shows its own source.')}</p>
          </div>,
          document.body
        )}
        <nav className="top-pill" aria-label="Main">
          {primary.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => 'top-pill-item' + (isActive ? ' active' : '')}>{tr(label)}</NavLink>
          ))}
        </nav>
        <div className="topbar-right">
          <AdminSearch />
          <CommandMenu />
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
