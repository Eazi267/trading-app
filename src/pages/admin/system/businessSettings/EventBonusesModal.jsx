import { useCallback, useEffect, useState } from 'react'
import Modal from '../../../../components/Modal.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { apiRequest } from '../../../../api/client.js'
import { inputStyle, labelStyle } from './shared.jsx'

// Stage 41: event bonuses — special, time-limited deposit offers. A client who deposits inside the window and meets the
// conditions gets a percentage of that deposit as a separate bonus transaction. Rules, in short:
//  - one bonus per client per event; if a first-deposit bonus ALSO applies, the client gets only the larger one;
//  - an event is judged by when the deposit was SUBMITTED, so a deposit sent in time is still honoured if approval
//    happens after the event ends;
//  - events are never deleted (switch them off), so what was offered stays readable;
//  - every create / edit / on-off is written to the audit log.
// (Admin pages stay in English on purpose — only client pages are translated.)

const usd = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const AUDIENCES = [
  { value: 'all', label: 'All clients' },
  { value: 'new_clients', label: 'New clients only (no earlier approved deposit)' },
  { value: 'vip', label: 'VIP clients only' }
]
const LOCK_OPTIONS = [
  { value: 'none', label: 'No lock' },
  { value: 'sessions', label: 'Until N sessions are done' },
  { value: 'days', label: 'For N days' }
]

// <input type="datetime-local"> works in the browser's local time; the server stores exact moments.
function toLocalInput(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function statusOf(ev) {
  if (!ev.active) return { label: 'Off', cls: '' }
  const now = Date.now()
  if (now < new Date(ev.startsAt).getTime()) return { label: 'Upcoming', cls: '' }
  if (now > new Date(ev.endsAt).getTime()) return { label: 'Ended', cls: '' }
  return { label: 'Active now', cls: 'on' }
}

const blank = () => {
  const start = new Date(); start.setMinutes(0, 0, 0); start.setHours(start.getHours() + 1)
  const end = new Date(start.getTime() + 7 * 24 * 3600 * 1000)
  return { id: null, name: '', description: '', percent: '50', startsAt: toLocalInput(start), endsAt: toLocalInput(end), minDeposit: '50', maxBonusPerClient: '200', totalBudget: '', audience: 'all', requireKyc: false, lockType: 'sessions', lockValue: '2', active: true }
}

function fromEvent(ev) {
  return {
    id: ev.id, name: ev.name, description: ev.description || '', percent: String(ev.percent),
    startsAt: toLocalInput(ev.startsAt), endsAt: toLocalInput(ev.endsAt), minDeposit: String(ev.minDeposit),
    maxBonusPerClient: ev.maxBonusPerClient == null ? '' : String(ev.maxBonusPerClient),
    totalBudget: ev.totalBudget == null ? '' : String(ev.totalBudget), audience: ev.audience, requireKyc: ev.requireKyc,
    lockType: ev.lock?.type || 'none', lockValue: String(ev.lock?.value ?? 2), active: ev.active
  }
}

function EventForm({ draft, setDraft, onSaved, onCancel }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value })

  async function save() {
    setError('')
    const start = new Date(draft.startsAt), end = new Date(draft.endsAt)
    if (!draft.name.trim()) return setError('Give the event a name.')
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return setError('Set the start and end time.')
    if (end <= start) return setError('The end time must be after the start time.')
    const lockValue = Number(draft.lockValue)
    if (draft.lockType !== 'none' && (!Number.isInteger(lockValue) || lockValue < 1 || lockValue > 365)) return setError('The lock must be a whole number from 1 to 365.')
    const body = {
      name: draft.name.trim(), description: draft.description.trim(), percent: Number(draft.percent),
      startsAt: start.toISOString(), endsAt: end.toISOString(), minDeposit: Number(draft.minDeposit || 0),
      maxBonusPerClient: draft.maxBonusPerClient === '' ? null : Number(draft.maxBonusPerClient),
      totalBudget: draft.totalBudget === '' ? null : Number(draft.totalBudget),
      audience: draft.audience, requireKyc: draft.requireKyc,
      lock: { type: draft.lockType, value: draft.lockType === 'none' ? null : lockValue }
    }
    setBusy(true)
    const result = draft.id
      ? await apiRequest(`/api/bonuses/events/${draft.id}`, { method: 'PATCH', body })
      : await apiRequest('/api/bonuses/events', { method: 'POST', body })
    setBusy(false)
    if (result.error) return setError(result.error)
    // A brand-new event is created switched on; honour an "off" choice straight away.
    if (!draft.id && !draft.active && result.event) await apiRequest(`/api/bonuses/events/${result.event.id}/active`, { method: 'POST', body: { active: false } })
    onSaved()
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
      <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>Event name (clients see this)
        <input value={draft.name} maxLength={80} onChange={set('name')} placeholder="e.g. Weekend Boost" style={inputStyle} />
      </label>
      <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>Short description (optional)
        <input value={draft.description} maxLength={300} onChange={set('description')} placeholder="One line shown under the name" style={inputStyle} />
      </label>
      <label style={labelStyle}>Bonus (% of the deposit)
        <input type="number" min="1" max="300" step="any" value={draft.percent} onChange={set('percent')} style={inputStyle} />
      </label>
      <label style={labelStyle}>Minimum deposit (USD)
        <input type="number" min="0" step="1" value={draft.minDeposit} onChange={set('minDeposit')} style={inputStyle} />
      </label>
      <label style={labelStyle}>Starts
        <input type="datetime-local" value={draft.startsAt} onChange={set('startsAt')} style={inputStyle} />
      </label>
      <label style={labelStyle}>Ends
        <input type="datetime-local" value={draft.endsAt} onChange={set('endsAt')} style={inputStyle} />
      </label>
      <label style={labelStyle}>Max bonus per client (USD, empty = no cap)
        <input type="number" min="0" step="1" value={draft.maxBonusPerClient} onChange={set('maxBonusPerClient')} style={inputStyle} />
      </label>
      <label style={labelStyle}>Total budget for the event (USD, empty = no limit)
        <input type="number" min="0" step="1" value={draft.totalBudget} onChange={set('totalBudget')} style={inputStyle} />
      </label>
      <label style={labelStyle}>Who can get it
        <select value={draft.audience} onChange={set('audience')} style={inputStyle}>
          {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
      </label>
      <label style={labelStyle}>Withdrawal lock
        <select value={draft.lockType} onChange={set('lockType')} style={inputStyle}>
          {LOCK_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      {draft.lockType !== 'none' && (
        <label style={labelStyle}>{draft.lockType === 'sessions' ? 'Number of sessions' : 'Number of days'}
          <input type="number" min="1" max="365" step="1" value={draft.lockValue} onChange={set('lockValue')} style={inputStyle} />
        </label>
      )}
      <div className="u-xdfzyg">
        <span><strong className="u-fs-13_5">Identity-verified clients only</strong><div className="u-fs-12_c-text-muted">Clients whose verification is not complete see the offer but cannot receive it.</div></span>
        <ToggleSwitch checked={draft.requireKyc} onChange={(v) => setDraft({ ...draft, requireKyc: v })} />
      </div>
      {!draft.id && (
        <div className="u-xdfzyg">
          <span><strong className="u-fs-13_5">Switched on</strong><div className="u-fs-12_c-text-muted">It only runs inside the dates above, and you can switch it off at any time.</div></span>
          <ToggleSwitch checked={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} />
        </div>
      )}
      <p className="u-xsiiglh">
        Each client gets this bonus once. A deposit is judged by when it was <em>submitted</em>. If a first-deposit bonus also applies, the client receives only the larger of the two. Changing an event later does not change deposits already submitted.
      </p>
      {error && <div role="alert" style={{ gridColumn: '1 / -1', color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10 }}>
        <button type="button" className="btn-primary bs-save" disabled={busy} onClick={save}>{busy ? 'Saving…' : draft.id ? 'Save changes' : 'Create event'}</button>
        <button type="button" className="dz-btn-o" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

function EventsPanel() {
  const [events, setEvents] = useState(null)
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const result = await apiRequest('/api/bonuses/events')
    if (result.error) return setError(result.error)
    setEvents(result.events)
  }, [])
  useEffect(() => { load() }, [load])

  async function toggle(ev) {
    const result = await apiRequest(`/api/bonuses/events/${ev.id}/active`, { method: 'POST', body: { active: !ev.active } })
    if (result.error) return setError(result.error)
    load()
  }

  if (draft) return <EventForm draft={draft} setDraft={setDraft} onCancel={() => setDraft(null)} onSaved={() => { setDraft(null); load() }} />

  return (
    <div>
      <button type="button" className="btn-primary bs-save" onClick={() => setDraft(blank())}>New event</button>
      {error && <div role="alert" style={{ marginTop: 10, color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
      {events === null && !error && <p className="u-c-text-muted_fs-13">Loading…</p>}
      {events && events.length === 0 && <p className="u-c-text-muted_fs-13">No events yet. Create one to offer a special deposit bonus for a set period.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
        {(events || []).map((ev) => {
          const st = statusOf(ev)
          const remaining = ev.totalBudget == null ? null : Math.max(0, ev.totalBudget - ev.stats.paidTotal - ev.stats.reserved)
          return (
            <div key={ev.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                <span>
                  <strong>{ev.name}</strong>{' '}
                  <span className={'status-pill ' + (st.cls === 'on' ? 'status-approved' : 'status-pending')}>{st.label}</span>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {ev.percent}% · min {usd(ev.minDeposit)}{ev.maxBonusPerClient != null ? ` · max ${usd(ev.maxBonusPerClient)} each` : ''} · {ev.audience === 'all' ? 'all clients' : ev.audience === 'vip' ? 'VIP only' : 'new clients'}{ev.requireKyc ? ' · verified only' : ''}
                  </div>
                  <div className="u-fs-12_5_c-text-muted">
                    {new Date(ev.startsAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} → {new Date(ev.endsAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    {ev.lock?.type !== 'none' && ` · withdrawal locked ${ev.lock.type === 'sessions' ? `for ${ev.lock.value} session(s)` : `for ${ev.lock.value} day(s)`}`}
                  </div>
                  <div style={{ fontSize: 12.5, marginTop: 4 }}>
                    Paid: <b>{ev.stats.paidCount}</b> bonuses, <b>{usd(ev.stats.paidTotal)}</b>
                    {ev.stats.reserved > 0 && <> · waiting on pending deposits: <b>{usd(ev.stats.reserved)}</b></>}
                    {remaining != null && <> · budget left: <b>{usd(remaining)}</b> of {usd(ev.totalBudget)}</>}
                  </div>
                </span>
                <span style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button type="button" className="dz-btn-o" onClick={() => setDraft(fromEvent(ev))}>Edit</button>
                  <button type="button" className="dz-btn-o" onClick={() => toggle(ev)}>{ev.active ? 'Switch off' : 'Switch on'}</button>
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function EventBonusesModal({ openModal, setOpenModal }) {
  return (
    <Modal wide open={openModal === 'events'} onClose={() => setOpenModal(null)} title="Event bonuses" description="Special deposit offers for a set period, such as a holiday weekend. Clients who deposit inside the window and meet your conditions get a percentage of the deposit as a separate bonus.">
      <EventsPanel />
    </Modal>
  )
}
