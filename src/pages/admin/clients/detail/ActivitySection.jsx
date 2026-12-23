import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { AuditEntryRow } from '../../../../components/admin/AuditEntry.jsx'
import { useAudit } from '../../../../context/AuditContext.jsx'
import { auditPath } from '../../../../utils/adminLinks.js'

// Stage 47: this client's slice of the Audit Log, so "what happened on this account?" is answered on the account
// page. Loaded from the server (filtered there) the first time the tab is opened.
export default function ActivitySection({ sec, userId, active }) {
  const { fetchAuditLog } = useAudit()
  const [entries, setEntries] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { setEntries(null); setError('') }, [userId])
  useEffect(() => {
    if (!active || entries !== null) return
    let alive = true
    fetchAuditLog({ targetUserId: userId, limit: 100 }).then((r) => {
      if (!alive) return
      if (r.error) setError(r.error)
      else { setEntries(r.entries); setHasMore(r.hasMore) }
    })
    return () => { alive = false }
  }, [active, entries, userId, fetchAuditLog])

  return (
    <div className={sec('activity')}>
      <div className="panel hub-panel">
        <div className="dz-card-head hub-head">
          <h3>Account activity</h3>
          <Link to={auditPath({ clientId: userId })}>Open in Audit Log <ArrowRight size={12} /></Link>
        </div>
        <p className="dz-muted hub-note">Everything done to this account by an admin or by the system, newest first. Read-only.</p>
        {error ? <div className="form-error">{error}</div>
          : entries === null ? <div className="dz-empty">Loading…</div>
          : entries.length === 0 ? <div className="dz-empty">Nothing has been recorded for this client yet.</div>
          : <div className="rf-list">{entries.map((e) => <AuditEntryRow key={e.id} entry={e} hideClient />)}</div>}
        {hasMore && <p className="dz-muted hub-note">Showing the latest 100. Open the Audit Log for the full history.</p>}
      </div>
    </div>
  )
}
