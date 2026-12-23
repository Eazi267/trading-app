import { useState } from 'react'
import { ArrowUp, ArrowDown, Eye, EyeOff, Trash2, Plus } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import { activeSupportTopics } from '../../../../config/supportTopics.js'
import { effectiveHelpQA, helpStandInActive } from '../../../../config/helpStandIn.js'
import { inputStyle, labelStyle, ModalSaveButton, useSavedFlag } from './shared.jsx'
import { moveItem, makeId } from './listHelpers.js'

// Help centre = the FAQ shown on /help. Quick self-service answers, written here.
// Personal problems that need a person go through the Support page instead (its own tile).
// Everything is edited in a draft and only applied when you press Save, so closing the window undoes the lot.
export default function HelpPageModal({ openModal, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'help'} onClose={() => setOpenModal(null)} wide title="Help centre (FAQ)"
      description="Quick answers clients can read without opening a case. Open this page at /help. Anything that needs a person goes to the Support page.">
      <HelpEditor settings={settings} updateSettings={updateSettings} />
    </Modal>
  )
}

function HelpEditor({ settings, updateSettings }) {
  const [title, setTitle] = useState(settings.helpTitle || '')
  const [intro, setIntro] = useState(settings.helpIntro || '')
  const standIn = helpStandInActive(settings)
  const [items, setItems] = useState(() => effectiveHelpQA(settings).map((q) => ({
    id: String(q.id), question: q.question || '', answer: q.answer || '', category: q.category || '', hidden: q.hidden === true
  })))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, flash] = useSavedFlag()

  // Suggestions for the category box: categories already used + the names of the support topics.
  // Giving a question the same category as a support topic makes it appear as a quick answer inside that topic.
  const topicNames = activeSupportTopics(settings).map((t) => t.label)
  const categories = [...new Set([...items.map((i) => i.category.trim()), ...topicNames].filter(Boolean))]

  const patch = (id, changes) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...changes } : i)))
  const add = () => setItems((list) => [{ id: makeId('qa'), question: '', answer: '', category: '', hidden: false }, ...list])
  const remove = (id) => setItems((list) => list.filter((i) => i.id !== id))

  async function save() {
    const kept = items.filter((i) => i.question.trim() || i.answer.trim())
    if (kept.some((i) => !i.question.trim() || !i.answer.trim())) {
      setError('Every question needs both a question and an answer. Fill them in or remove the empty one.')
      return
    }
    setBusy(true)
    const result = await updateSettings({
      helpTitle: title.trim(),
      helpIntro: intro.trim(),
      // The first Save makes this list the admin's own for good (the starter questions never come back by themselves).
      helpQAStandIn: false,
      helpQA: kept.map((i) => ({ id: i.id, question: i.question.trim(), answer: i.answer.trim(), category: i.category.trim(), hidden: i.hidden }))
    })
    setBusy(false)
    if (result?.error) { setError(result.error); return }
    setError('')
    setItems(kept)
    flash()
  }

  return (
    <>
      {standIn && (
        <p role="status" className="fp-standin-note">
          <strong>Starter questions.</strong> Clients see these now, until you press Save. Reword them, hide or delete the ones that do not fit your business, and add your own. After your first Save this is your list.
        </p>
      )}
      <label style={labelStyle}>
        Page title <span style={{ opacity: 0.7 }}>(empty = "Help centre")</span>
        <input type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} style={inputStyle} placeholder="Help centre" />
      </label>
      <label style={{ ...labelStyle, display: 'block', marginTop: 10 }}>
        Short intro under the title
        <textarea value={intro} maxLength={500} rows={2} onChange={(e) => setIntro(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Quick answers to common questions…" />
      </label>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 0 8px', gap: 10, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 14 }}>Questions ({items.length})</strong>
        <button type="button" className="tx-btn deposit" style={{ padding: '7px 12px', fontSize: 13 }} onClick={add}><Plus size={13} /> Add question</button>
      </div>
      <datalist id="help-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>

      {items.length === 0 && <p style={{ ...labelStyle, margin: '4px 0 0' }}>No questions yet. Add the ones clients ask most.</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {items.map((q, i) => (
          <div key={q.id} style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', opacity: q.hidden ? 0.65 : 1 }}>
            <input type="text" value={q.question} maxLength={300} onChange={(e) => patch(q.id, { question: e.target.value })} style={{ ...inputStyle, marginTop: 0, fontWeight: 600 }} placeholder="Question" aria-label="Question" />
            <textarea value={q.answer} maxLength={4000} rows={3} onChange={(e) => patch(q.id, { answer: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Answer (line breaks are kept)" aria-label="Answer" />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="text" list="help-categories" value={q.category} maxLength={60} onChange={(e) => patch(q.id, { category: e.target.value })} style={{ ...inputStyle, marginTop: 0, width: 200, flex: '1 1 160px' }} placeholder="Category (optional)" aria-label="Category" />
              <button type="button" className="tx-btn" style={{ padding: '6px 9px' }} onClick={() => setItems((l) => moveItem(l, i, -1))} disabled={i === 0} aria-label="Move up"><ArrowUp size={13} /></button>
              <button type="button" className="tx-btn" style={{ padding: '6px 9px' }} onClick={() => setItems((l) => moveItem(l, i, 1))} disabled={i === items.length - 1} aria-label="Move down"><ArrowDown size={13} /></button>
              <button type="button" className="tx-btn" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => patch(q.id, { hidden: !q.hidden })}>
                {q.hidden ? <><EyeOff size={13} /> Hidden</> : <><Eye size={13} /> Shown</>}
              </button>
              <button type="button" className="tx-btn withdraw" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => remove(q.id)}><Trash2 size={13} /> Remove</button>
            </div>
          </div>
        ))}
      </div>

      <p style={{ ...labelStyle, margin: '12px 0 0' }}>
        Tip: give a question the same category as a Support topic (for example "Deposits") and it shows as a quick answer while a client opens a case about that topic.
        Hidden questions stay saved but clients do not see them.
      </p>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, margin: '10px 0 0' }}>{error}</p>}
      <ModalSaveButton onClick={busy ? undefined : save} saved={saved}>{busy ? 'Saving…' : 'Save help centre'}</ModalSaveButton>
    </>
  )
}
