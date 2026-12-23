import { useState } from 'react'
import { ArrowUp, ArrowDown, Trash2, Plus, RotateCcw } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import { SUPPORT_TOPICS, activeSupportTopics } from '../../../../config/supportTopics.js'
import { inputStyle, labelStyle, ModalSaveButton, useSavedFlag } from './shared.jsx'
import { moveItem, makeId, clone } from './listHelpers.js'

const CASE_TYPES = [
  { value: 'account', label: 'Account / money' },
  { value: 'general', label: 'General question' },
  { value: 'other', label: 'Other' }
]

// Support page = personal, tracked cases (a client opens one and a person replies). Everything the client sees
// on /support is set here: the intro, the reply-time line, and the topics with the problems they can pick.
// The FAQ is a separate tile (Help centre). Edits are a draft until Save.
export default function SupportPageModal({ openModal, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'support'} onClose={() => setOpenModal(null)} wide title="Support page"
      description="What clients see when they open a support case at /support: intro, reply time, and the topics they choose from.">
      <SupportEditor settings={settings} updateSettings={updateSettings} />
    </Modal>
  )
}

// Only the fields that matter, so "same as the built-in list" can be detected.
const plain = (topics) => JSON.stringify(topics.map((t) => ({ l: t.label.trim(), h: (t.hint || '').trim(), c: t.category, s: t.subs.map((s) => [s.label.trim(), (s.tip || '').trim(), s.category || '']) })))

function SupportEditor({ settings, updateSettings }) {
  const [intro, setIntro] = useState(settings.supportIntro || '')
  const [responseTime, setResponseTime] = useState(settings.supportResponseTime || '')
  const [hours, setHours] = useState(settings.supportHours || '')
  const [suggestFaq, setSuggestFaq] = useState(settings.supportSuggestFaq !== false)
  const [topics, setTopics] = useState(() => clone(activeSupportTopics(settings)))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, flash] = useSavedFlag()

  const patchTopic = (id, changes) => setTopics((l) => l.map((t) => (t.id === id ? { ...t, ...changes } : t)))
  const patchSub = (tid, sid, changes) => setTopics((l) => l.map((t) => (t.id === tid ? { ...t, subs: t.subs.map((s) => (s.id === sid ? { ...s, ...changes } : s)) } : t)))
  const addTopic = () => setTopics((l) => [...l, { id: makeId('topic'), label: '', hint: '', category: 'general', subs: [{ id: makeId('sub'), label: '', tip: '' }] }])
  const addSub = (tid) => setTopics((l) => l.map((t) => (t.id === tid ? { ...t, subs: [...t.subs, { id: makeId('sub'), label: '', tip: '' }] } : t)))
  const removeSub = (tid, sid) => setTopics((l) => l.map((t) => (t.id === tid ? { ...t, subs: t.subs.filter((s) => s.id !== sid) } : t)))
  const moveSub = (tid, i, dir) => setTopics((l) => l.map((t) => (t.id === tid ? { ...t, subs: moveItem(t.subs, i, dir) } : t)))

  async function save() {
    for (const t of topics) {
      if (!t.label.trim()) { setError('Every topic needs a name. Fill it in or remove the empty topic.'); return }
      if (t.subs.length === 0) { setError(`"${t.label}" needs at least one problem the client can pick.`); return }
      if (t.subs.some((s) => !s.label.trim())) { setError(`"${t.label}" has a problem with no name. Fill it in or remove it.`); return }
    }
    if (topics.length === 0) { setError('Keep at least one topic, or press "Use the built-in topics".'); return }
    setBusy(true)
    const same = plain(topics) === plain(SUPPORT_TOPICS) // untouched built-ins are stored as "empty = built-in"
    const result = await updateSettings({
      supportIntro: intro.trim(),
      supportResponseTime: responseTime.trim(),
      supportHours: hours.trim(),
      supportSuggestFaq: suggestFaq,
      supportTopics: same ? [] : topics.map((t) => ({
        id: t.id, label: t.label.trim(), hint: (t.hint || '').trim(), category: t.category,
        subs: t.subs.map((s) => ({ id: s.id, label: s.label.trim(), tip: (s.tip || '').trim(), ...(s.category ? { category: s.category } : {}) }))
      }))
    })
    setBusy(false)
    if (result?.error) { setError(result.error); return }
    setError('')
    flash()
  }

  return (
    <>
      <label style={labelStyle}>
        Intro text <span style={{ opacity: 0.7 }}>(empty = the standard sentence)</span>
        <textarea value={intro} maxLength={500} rows={2} onChange={(e) => setIntro(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Open a case for anything you need help with…" />
      </label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <label style={{ ...labelStyle, flex: '1 1 220px' }}>
          Typical reply time
          <input type="text" value={responseTime} maxLength={80} onChange={(e) => setResponseTime(e.target.value)} style={inputStyle} placeholder="e.g. Within 24 hours" />
        </label>
        <label style={{ ...labelStyle, flex: '1 1 220px' }}>
          Support hours
          <input type="text" value={hours} maxLength={120} onChange={(e) => setHours(e.target.value)} style={inputStyle} placeholder="e.g. Mon to Fri, 09:00 to 18:00 UTC" />
        </label>
      </div>
      <p style={{ ...labelStyle, margin: '6px 0 0' }}>Only promise a reply time your team can really keep. Empty boxes are not shown to clients.</p>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, fontSize: 13 }}>
        <input type="checkbox" checked={suggestFaq} onChange={(e) => setSuggestFaq(e.target.checked)} />
        Show matching Help centre answers while a client opens a case (matched by category)
      </label>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 0 8px', gap: 10, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 14 }}>Topics ({topics.length})</strong>
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="tx-btn" style={{ padding: '7px 12px', fontSize: 13 }} onClick={() => setTopics(clone(SUPPORT_TOPICS))}><RotateCcw size={13} /> Use the built-in topics</button>
          <button type="button" className="tx-btn deposit" style={{ padding: '7px 12px', fontSize: 13 }} onClick={addTopic}><Plus size={13} /> Add topic</button>
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {topics.map((t, i) => (
          <div key={t.id} style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="text" value={t.label} maxLength={60} onChange={(e) => patchTopic(t.id, { label: e.target.value })} style={{ ...inputStyle, marginTop: 0, fontWeight: 600, flex: '1 1 160px', width: 'auto' }} placeholder="Topic name" aria-label="Topic name" />
              <select value={t.category} onChange={(e) => patchTopic(t.id, { category: e.target.value })} style={{ ...inputStyle, marginTop: 0, width: 'auto' }} aria-label="Case type">
                {CASE_TYPES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <button type="button" className="tx-btn" style={{ padding: '6px 9px' }} onClick={() => setTopics((l) => moveItem(l, i, -1))} disabled={i === 0} aria-label="Move topic up"><ArrowUp size={13} /></button>
              <button type="button" className="tx-btn" style={{ padding: '6px 9px' }} onClick={() => setTopics((l) => moveItem(l, i, 1))} disabled={i === topics.length - 1} aria-label="Move topic down"><ArrowDown size={13} /></button>
              <button type="button" className="tx-btn withdraw" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setTopics((l) => l.filter((x) => x.id !== t.id))}><Trash2 size={13} /> Remove topic</button>
            </div>
            <input type="text" value={t.hint || ''} maxLength={100} onChange={(e) => patchTopic(t.id, { hint: e.target.value })} style={inputStyle} placeholder="Short description shown under the name (optional)" aria-label="Topic description" />

            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {t.subs.map((s, j) => (
                <div key={s.id} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', paddingLeft: 10, borderLeft: '2px solid var(--border)' }}>
                  <input type="text" value={s.label} maxLength={120} onChange={(e) => patchSub(t.id, s.id, { label: e.target.value })} style={{ ...inputStyle, marginTop: 0, flex: '2 1 180px', width: 'auto' }} placeholder="Problem the client can pick" aria-label="Problem" />
                  <input type="text" value={s.tip || ''} maxLength={200} onChange={(e) => patchSub(t.id, s.id, { tip: e.target.value })} style={{ ...inputStyle, marginTop: 0, flex: '3 1 220px', width: 'auto' }} placeholder="Hint shown to the client (optional)" aria-label="Hint" />
                  <select value={s.category || ''} onChange={(e) => patchSub(t.id, s.id, { category: e.target.value })} style={{ ...inputStyle, marginTop: 0, width: 'auto' }} aria-label="Case type for this problem">
                    <option value="">Same as topic</option>
                    {CASE_TYPES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <button type="button" className="tx-btn" style={{ padding: '6px 8px' }} onClick={() => moveSub(t.id, j, -1)} disabled={j === 0} aria-label="Move problem up"><ArrowUp size={12} /></button>
                  <button type="button" className="tx-btn" style={{ padding: '6px 8px' }} onClick={() => moveSub(t.id, j, 1)} disabled={j === t.subs.length - 1} aria-label="Move problem down"><ArrowDown size={12} /></button>
                  <button type="button" className="tx-btn withdraw" style={{ padding: '6px 8px' }} onClick={() => removeSub(t.id, s.id)} disabled={t.subs.length === 1} aria-label="Remove problem"><Trash2 size={12} /></button>
                </div>
              ))}
              <div><button type="button" className="tx-btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => addSub(t.id)}><Plus size={12} /> Add problem</button></div>
            </div>
          </div>
        ))}
      </div>

      <p style={{ ...labelStyle, margin: '12px 0 0' }}>
        The case type decides which group the case lands in for your team (account, general or other). Changes apply to cases opened after you save; cases already open are not changed.
      </p>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, margin: '10px 0 0' }}>{error}</p>}
      <ModalSaveButton onClick={busy ? undefined : save} saved={saved}>{busy ? 'Saving…' : 'Save support page'}</ModalSaveButton>
    </>
  )
}
