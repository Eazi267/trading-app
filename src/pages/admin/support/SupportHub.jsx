import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LifeBuoy, Wrench, Megaphone } from 'lucide-react'
import Layout from '../../../components/Layout.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'
import { useSupport } from '../../../context/SupportContext.jsx'
import { hasPermission } from '../../../config/adminTiers.js'
import { apiRequest } from '../../../api/client.js'
import InboxTab from './InboxTab.jsx'
import FixesTab from './FixesTab.jsx'
import BroadcastTab from './BroadcastTab.jsx'

// Stage 48: ONE Support area. It used to be three separate pages (Support Inbox, Case Resolutions, Broadcast).
// A tab shows only if this admin's tier may use it. The open tab lives in the address (?tab=fixes), so a link can
// land on exactly the right one; the old addresses /admin/cases and /admin/broadcast redirect here.
const TABS = [
  { id: 'conversations', label: 'Conversations', icon: LifeBuoy, permission: 'support' },
  { id: 'fixes', label: 'Fixes & approvals', icon: Wrench, permission: 'resolve' },
  { id: 'broadcast', label: 'Broadcast', icon: Megaphone, permission: 'support' }
]

export default function SupportHub() {
  const { currentUser } = useAuth()
  const { cases } = useSupport()
  const [params, setParams] = useSearchParams()
  const tabs = TABS.filter((t) => hasPermission(currentUser, t.permission))
  const wanted = params.get('tab')
  const tab = (tabs.find((t) => t.id === wanted) || tabs[0])?.id
  const canResolve = hasPermission(currentUser, 'resolve')

  // The fixes list is loaded here so the tab badge and the Fixes tab always agree.
  const [actions, setActions] = useState(null)
  const [loadError, setLoadError] = useState('')
  const reload = useCallback(async () => {
    if (!canResolve) return
    const result = await apiRequest('/api/support-actions')
    if (result.error) return setLoadError(result.error)
    setLoadError('')
    setActions(result.actions)
  }, [canResolve])
  useEffect(() => { reload() }, [reload, tab])
  useEffect(() => {
    if (!canResolve) return
    const timer = setInterval(reload, 30000)
    return () => clearInterval(timer)
  }, [canResolve, reload])

  const unread = cases.filter((c) => c.unreadForAdmin).length
  const waiting = (actions || []).filter((a) => a.status === 'pending').length
  const badge = { conversations: unread, fixes: waiting }

  function goTab(id) {
    setParams(id === tabs[0].id ? {} : { tab: id })
  }

  return (
    <Layout pageTitle="Support">
      <header className="dz-head">
        <h1 className="dz-title">Support</h1>
        <div className="dz-muted">Talk to clients, fix their problems, and message everyone, all in one place.</div>
      </header>

      <div className="cd-tabs hub-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={'cd-tab' + (tab === t.id ? ' on' : '')} onClick={() => goTab(t.id)}>
            <t.icon size={14} /> {t.label}
            {badge[t.id] > 0 && <span className={'hub-badge' + (t.id === 'fixes' ? ' warn' : '')}>{badge[t.id]}</span>}
          </button>
        ))}
      </div>

      {tab === 'conversations' && <InboxTab />}
      {tab === 'fixes' && <FixesTab actions={actions} loadError={loadError} reload={reload} />}
      {tab === 'broadcast' && <BroadcastTab />}
    </Layout>
  )
}
