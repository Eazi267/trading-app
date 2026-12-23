import { Link } from 'react-router-dom'
import { LifeBuoy, Wrench } from 'lucide-react'
import CollapsiblePanel, { useShowMore } from '../../../../components/CollapsiblePanel.jsx'
import IdLink from '../../../../components/admin/IdLink.jsx'
import { CASE_CATEGORIES } from '../../../../context/SupportContext.jsx'
import { casePath, fixesPath } from '../../../../utils/adminLinks.js'
import { formatDate } from './helpers.js'

// Stage 47: everything support-related for ONE client in one place: their cases (from the Support Inbox) and the
// fixes asked for on them (from Case Resolutions), each linking to the full page. Nothing here changes data itself.
const FIX_STATUS = { pending: 'Waiting for approval', executed: 'Done', rejected: 'Rejected', cancelled: 'Cancelled' }

export default function SupportSection({ sec, userId, cases, canSupport, canResolve, fixes, fixesLoaded, highlightFix }) {
  const casesMore = useShowMore(cases.length, 8)
  const fixesMore = useShowMore(fixes.length, 8)
  const openCases = cases.filter((c) => c.status === 'open').length
  const pendingFixes = fixes.filter((a) => a.status === 'pending').length
  return (
    <div className={sec('support')}>
      {canSupport && (
        <CollapsiblePanel title="Support cases" count={cases.length} defaultOpen headerExtra={openCases > 0 ? <span className="cs-tag open">{openCases} open</span> : null} style={{ marginTop: 16 }}>
          {cases.length === 0 ? (
            <div className="empty-state"><p>This client has not opened any support cases.</p></div>
          ) : (
            <div className="rf-list hub-list">
              {cases.slice(0, casesMore.limit).map((c) => (
                <div key={c.id} className="rf-item hub-row">
                  <span className="rf-av"><LifeBuoy size={15} /></span>
                  <span className="rf-who">
                    <strong>{c.subject}{c.unreadForAdmin && <span className="cs-tag open">New reply</span>}</strong>
                    <span className="dz-muted">
                      <IdLink to={casePath(c.id)} value={c.ref || `Case #${c.id}`} label="Open this case in the Support Inbox" /> · {CASE_CATEGORIES[c.category] || c.category} · {c.status === 'resolved' ? 'Resolved' : 'Open'} · {formatDate(c.lastMessageAt)}
                    </span>
                  </span>
                  <span className="hub-actions">
                    <Link to={casePath(c.id)} className="dz-btn-o">Open</Link>
                    {canResolve && c.status !== 'resolved' && <Link to={fixesPath({ clientId: userId, caseId: c.id })} className="dz-btn-o"><Wrench size={12} /> Request a fix</Link>}
                  </span>
                </div>
              ))}
              {casesMore.hasMore && <button type="button" className="tx-btn hub-more" onClick={casesMore.showMore}>Show more ({cases.length - casesMore.limit} remaining)</button>}
            </div>
          )}
        </CollapsiblePanel>
      )}

      {canResolve && (
        <CollapsiblePanel title="Fixes asked for" count={fixesLoaded ? fixes.length : null} defaultOpen headerExtra={pendingFixes > 0 ? <span className="cs-tag">{pendingFixes} waiting for approval</span> : null} style={{ marginTop: 16 }}>
          {!fixesLoaded ? (
            <div className="empty-state"><p>Loading…</p></div>
          ) : fixes.length === 0 ? (
            <div className="empty-state"><p>No fixes have been asked for on this client.</p></div>
          ) : (
            <div className="rf-list hub-list">
              {fixes.slice(0, fixesMore.limit).map((a) => (
                <div key={a.id} id={'fix-' + a.id} className={'rf-item hub-row' + (String(a.id) === String(highlightFix) ? ' hub-hl' : '')}>
                  <span className="rf-av"><Wrench size={15} /></span>
                  <span className="rf-who">
                    <strong>{a.summary}<span className={'cs-tag ib-fix-' + a.status}>{FIX_STATUS[a.status] || a.status}</span></strong>
                    <span className="dz-muted">
                      {a.kindLabel} · asked by {a.requestedByName} · {formatDate(a.requestedAt)}
                      {a.supportCaseId ? <> · Case <IdLink to={casePath(a.supportCaseId)} value={a.caseRef || `#${a.supportCaseId}`} label="Open this case" /></> : a.caseRef ? <> · Ref {a.caseRef}</> : null}
                    </span>
                  </span>
                  <span className="hub-actions"><Link to={fixesPath()} className="dz-btn-o">Fixes &amp; approvals</Link></span>
                </div>
              ))}
              {fixesMore.hasMore && <button type="button" className="tx-btn hub-more" onClick={fixesMore.showMore}>Show more ({fixes.length - fixesMore.limit} remaining)</button>}
            </div>
          )}
        </CollapsiblePanel>
      )}
    </div>
  )
}
