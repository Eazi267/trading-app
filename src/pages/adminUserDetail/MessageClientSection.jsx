import { Send } from 'lucide-react'
import { formatDate } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function MessageClientSection({ canSupport, getNotificationsForUser, handleSendMessage, messageBody, messageError, messageSent, messageTitle, sec, setMessageBody, setMessageTitle, userId }) {
  return (
    <div className={sec('contact')}>
      {canSupport && (
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Message this client</h3></div>
        {messageError && <div className="form-error u-m-16-20-0">{messageError}</div>}
        {messageSent && <div style={{ margin: '16px 20px 0', fontSize: 13, color: 'var(--success)' }}>Sent — it'll appear in their notifications right away.</div>}
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            type="text"
            value={messageTitle}
            onChange={(e) => setMessageTitle(e.target.value)}
            placeholder='Title (e.g. "Discount applied")' className="u-x14kgx4"
          />
          <textarea
            value={messageBody}
            onChange={(e) => setMessageBody(e.target.value)}
            placeholder="Write a custom message for this client..."
            rows={3}
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, fontFamily: 'inherit', resize: 'vertical' }}
          />
          <div>
            <button className="tx-btn deposit u-xu90e4u" onClick={handleSendMessage}>
              <Send size={14} /> Send
            </button>
          </div>
        </div>

        {(() => {
          const priorMessages = getNotificationsForUser(userId)
            .filter((n) => n.type === 'admin_message')
            .slice(0, 5)
          if (priorMessages.length === 0) return null
          return (
            <>
              <div style={{ padding: '4px 20px 0', fontSize: 12, color: 'var(--text-muted)' }}>Recently sent</div>
              <div style={{ padding: '8px 16px 16px' }} className="stagger-in">
                {priorMessages.map((n) => (
                  <div key={n.id} className="entity-card u-ai-flex-start">
                    <div className="icon-badge"><Send size={15} /></div>
                    <div className="entity-card-body">
                      <div className="entity-card-title">{n.title}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{n.message}</div>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', flex: 'none' }}>{formatDate(n.date)}</div>
                  </div>
                ))}
              </div>
            </>
          )
        })()}
      </div>
      )}
      </div>
  )
}
