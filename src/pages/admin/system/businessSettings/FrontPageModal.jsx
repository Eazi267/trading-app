import { useState } from 'react'
import { ArrowUp, ArrowDown, Trash2, Plus, ExternalLink, RotateCcw } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import { DEFAULT_FRONT_PAGE, FRONT_ICON_KEYS, mergeFrontPage, SECTION_KEYS } from '../../../../config/frontPage.js'
import { inputStyle, labelStyle, ModalSaveButton, useSavedFlag } from './shared.jsx'
import { moveItem, clone } from './listHelpers.js'

// The words on the public front page (/) and on the side panel of Login and Sign up.
// Until you save, the built-in stand-in text is what visitors see. Everything is edited in a draft and only
// applied when you press Save, so closing the window undoes the lot. Clients read your text exactly as you
// write it; only the untouched stand-in text is translated for visitors who pick another language.
export default function FrontPageModal({ openModal, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'front'} onClose={() => setOpenModal(null)} wide title="Front page"
      description="The words on your public front page and on the Login and Sign up pages. Stand-in text is shown until you change it.">
      <FrontEditor settings={settings} updateSettings={updateSettings} onEditFaq={() => setOpenModal('help')} />
    </Modal>
  )
}

const SECTION_LABELS = {
  ticker: 'Live price strip', stats: 'Numbers band', tiers: 'Tiers', markets: 'Instruments list',
  features: 'Features', steps: 'How it works', trust: 'Trust strip', faq: 'Common questions'
}

// One collapsible block with a small tag that says whether it still holds the stand-in text.
function Block({ title, standIn, children, defaultOpen = false }) {
  return (
    <details className="fp-block" open={defaultOpen}>
      <summary>
        <span>{title}</span>
        <span className={'fp-tag' + (standIn ? '' : ' own')}>{standIn ? 'Stand-in text' : 'Your text'}</span>
      </summary>
      <div className="fp-body">{children}</div>
    </details>
  )
}

function Field({ label, hint, value, onChange, max, rows, placeholder }) {
  const common = { value: value ?? '', maxLength: max, onChange: (e) => onChange(e.target.value), style: { ...inputStyle, ...(rows ? { resize: 'vertical' } : {}) }, placeholder }
  return (
    <label style={{ ...labelStyle, display: 'block', marginTop: 10 }}>
      {label} {hint && <span style={{ opacity: 0.7 }}>{hint}</span>}
      {rows ? <textarea rows={rows} {...common} /> : <input type="text" {...common} />}
    </label>
  )
}

function ListButtons({ i, n, onUp, onDown, onRemove }) {
  return (
    <div className="fp-rowbtns">
      <button type="button" className="tx-btn" onClick={onUp} disabled={i === 0} aria-label="Move up"><ArrowUp size={13} /></button>
      <button type="button" className="tx-btn" onClick={onDown} disabled={i === n - 1} aria-label="Move down"><ArrowDown size={13} /></button>
      <button type="button" className="tx-btn withdraw" onClick={onRemove} aria-label="Remove"><Trash2 size={13} /></button>
    </div>
  )
}

// A list of short lines (hero points, trust points, side-panel points).
function LineList({ label, items, max, onChange }) {
  return (
    <div style={{ marginTop: 12 }}>
      <div className="fp-listhead">
        <span style={labelStyle}>{label}</span>
        <button type="button" className="tx-btn" disabled={items.length >= max} onClick={() => onChange([...items, ''])}><Plus size={12} /> Add</button>
      </div>
      {items.length === 0 && <p style={{ ...labelStyle, margin: '4px 0 0' }}>None. This part is hidden.</p>}
      {items.map((text, i) => (
        <div key={i} className="fp-line">
          <input type="text" value={text} maxLength={160} style={{ ...inputStyle, marginTop: 0 }} aria-label={`${label} ${i + 1}`}
            onChange={(e) => onChange(items.map((t, j) => (j === i ? e.target.value : t)))} />
          <ListButtons i={i} n={items.length} onUp={() => onChange(moveItem(items, i, -1))} onDown={() => onChange(moveItem(items, i, 1))} onRemove={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
    </div>
  )
}

// A list of cards: title + description (+ an icon for features).
function ItemList({ label, items, max, withIcon, onChange }) {
  const patch = (i, ch) => onChange(items.map((it, j) => (j === i ? { ...it, ...ch } : it)))
  return (
    <div style={{ marginTop: 12 }}>
      <div className="fp-listhead">
        <span style={labelStyle}>{label} ({items.length})</span>
        <button type="button" className="tx-btn" disabled={items.length >= max} onClick={() => onChange([...items, { ...(withIcon ? { icon: 'Sparkles' } : {}), title: '', body: '' }])}><Plus size={12} /> Add</button>
      </div>
      {items.map((it, i) => (
        <div key={i} className="fp-item">
          <div className="fp-itemtop">
            {withIcon && (
              <select value={it.icon} onChange={(e) => patch(i, { icon: e.target.value })} aria-label="Icon" style={{ ...inputStyle, marginTop: 0, width: 'auto', flex: 'none' }}>
                {FRONT_ICON_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            )}
            <input type="text" value={it.title} maxLength={160} placeholder="Title" aria-label="Title" style={{ ...inputStyle, marginTop: 0, fontWeight: 600 }} onChange={(e) => patch(i, { title: e.target.value })} />
          </div>
          <textarea value={it.body} maxLength={600} rows={2} placeholder="Short description" aria-label="Description" style={{ ...inputStyle, resize: 'vertical' }} onChange={(e) => patch(i, { body: e.target.value })} />
          <ListButtons i={i} n={items.length} onUp={() => onChange(moveItem(items, i, -1))} onDown={() => onChange(moveItem(items, i, 1))} onRemove={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
    </div>
  )
}

function FrontEditor({ settings, updateSettings, onEditFaq }) {
  const [d, setD] = useState(() => clone(mergeFrontPage(settings.frontPage)))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, flash] = useSavedFlag()
  const same = (key) => JSON.stringify(d[key]) === JSON.stringify(DEFAULT_FRONT_PAGE[key])
  const set = (key, changes) => setD((cur) => ({ ...cur, [key]: { ...cur[key], ...changes } }))

  async function save() {
    setBusy(true)
    const result = await updateSettings({ frontPage: d })
    setBusy(false)
    if (result?.error) { setError(result.error); return }
    setError('')
    flash()
  }

  return (
    <>
      <p className="fp-intro">
        Open a block to change its words. The tag shows whether a block still has the built-in <strong>stand-in text</strong>.
        Change it before you go live: visitors read it as your real wording.
      </p>

      <Block title="Top of the page (hero)" standIn={same('hero') && same('heroPoints')} defaultOpen>
        <Field label="Small badge" hint="(empty = no badge)" value={d.hero.badge} max={80} onChange={(v) => set('hero', { badge: v })} />
        <Field label="Headline, first part" value={d.hero.titleStart} max={160} onChange={(v) => set('hero', { titleStart: v })} />
        <Field label="Headline, highlighted part" hint="(shown in the accent colour)" value={d.hero.titleAccent} max={160} onChange={(v) => set('hero', { titleAccent: v })} />
        <Field label="Intro text" hint="(your business tagline from Site logo and icon is shown in front of it)" value={d.hero.lead} max={400} rows={3} onChange={(v) => set('hero', { lead: v })} />
        <Field label="Main button" value={d.hero.primaryCta} max={40} onChange={(v) => set('hero', { primaryCta: v })} />
        <Field label="Second link" hint="(empty = hidden)" value={d.hero.secondaryCta} max={40} onChange={(v) => set('hero', { secondaryCta: v })} />
        <LineList label="Short points under the buttons" items={d.heroPoints} max={6} onChange={(v) => setD((c) => ({ ...c, heroPoints: v }))} />
      </Block>

      <Block title="Floating facts next to the price card" standIn={same('chips')}>
        <p style={{ ...labelStyle, margin: '4px 0 0' }}>Two small cards that float over the price card at the top of the page. Switch one off to hide it.</p>
        <label className="fp-switch" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={d.chips.aShow !== false} onChange={(e) => set('chips', { aShow: e.target.checked })} />
          First fact (shows your highest payout limit)
        </label>
        <div className="fp-itemtop" style={{ marginTop: 8 }}>
          <select value={d.chips.aIcon} onChange={(e) => set('chips', { aIcon: e.target.value })} aria-label="First fact icon" style={{ ...inputStyle, marginTop: 0, width: 'auto', flex: 'none' }}>
            {FRONT_ICON_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <input type="text" value={d.chips.aLabel} maxLength={80} aria-label="First fact label" style={{ ...inputStyle, marginTop: 0 }} onChange={(e) => set('chips', { aLabel: e.target.value })} />
        </div>
        <p style={{ ...labelStyle, margin: '6px 0 0' }}>The number itself (for example 1000%) is worked out from your tiers, so it can never be wrong. Change the tiers in Investment tiers and it follows.</p>
        <label className="fp-switch" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={d.chips.bShow !== false} onChange={(e) => set('chips', { bShow: e.target.checked })} />
          Second fact (words only)
        </label>
        <div className="fp-itemtop" style={{ marginTop: 8 }}>
          <select value={d.chips.bIcon} onChange={(e) => set('chips', { bIcon: e.target.value })} aria-label="Second fact icon" style={{ ...inputStyle, marginTop: 0, width: 'auto', flex: 'none' }}>
            {FRONT_ICON_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <input type="text" value={d.chips.bLabel} maxLength={80} aria-label="Second fact small text" style={{ ...inputStyle, marginTop: 0 }} onChange={(e) => set('chips', { bLabel: e.target.value })} />
        </div>
        <Field label="Second fact, big text" value={d.chips.bValue} max={80} onChange={(v) => set('chips', { bValue: v })} />
      </Block>

      <Block title="Which parts of the page show" standIn={same('show')}>
        <div className="fp-switches">
          {SECTION_KEYS.map((k) => (
            <label key={k} className="fp-switch">
              <input type="checkbox" checked={d.show[k] !== false} onChange={(e) => set('show', { [k]: e.target.checked })} />
              {SECTION_LABELS[k]}
            </label>
          ))}
        </div>
        <p style={{ ...labelStyle, margin: '8px 0 0' }}>The tiers, prices and numbers come from your real settings and cannot be typed in here.</p>
      </Block>

      <Block title="Tiers" standIn={same('tiers')}>
        <Field label="Title" value={d.tiers.title} max={80} onChange={(v) => set('tiers', { title: v })} />
        <Field label="Intro" hint="(empty = hidden)" value={d.tiers.intro} max={400} rows={2} onChange={(v) => set('tiers', { intro: v })} />
        <Field label="Note under the tier cards" hint="(empty = hidden)" value={d.tiers.note} max={400} rows={2} onChange={(v) => set('tiers', { note: v })} />
      </Block>

      <Block title="Instruments list" standIn={same('markets')}>
        <Field label="Title" value={d.markets.title} max={80} onChange={(v) => set('markets', { title: v })} />
        <Field label="Intro" hint="(empty = hidden)" value={d.markets.intro} max={400} rows={2} onChange={(v) => set('markets', { intro: v })} />
      </Block>

      <Block title="Features" standIn={same('features')}>
        <Field label="Title" value={d.features.title} max={80} onChange={(v) => set('features', { title: v })} />
        <Field label="Intro" hint="(empty = hidden)" value={d.features.intro} max={400} rows={2} onChange={(v) => set('features', { intro: v })} />
        <ItemList label="Feature cards" items={d.features.items} max={8} withIcon onChange={(items) => set('features', { items })} />
      </Block>

      <Block title="How it works" standIn={same('steps')}>
        <Field label="Title" value={d.steps.title} max={80} onChange={(v) => set('steps', { title: v })} />
        <Field label="Intro" hint="(empty = hidden)" value={d.steps.intro} max={400} rows={2} onChange={(v) => set('steps', { intro: v })} />
        <ItemList label="Steps" items={d.steps.items} max={8} onChange={(items) => set('steps', { items })} />
      </Block>

      <Block title="Trust strip" standIn={same('trust')}>
        <LineList label="Trust points" items={d.trust} max={6} onChange={(v) => setD((c) => ({ ...c, trust: v }))} />
        <p style={{ ...labelStyle, margin: '8px 0 0' }}>Your company email and phone from Company info are added to this strip automatically.</p>
      </Block>

      <Block title="Common questions (heading)" standIn={same('faq')}>
        <Field label="Title" value={d.faq.title} max={80} onChange={(v) => set('faq', { title: v })} />
        <Field label="Intro" hint="(empty = hidden)" value={d.faq.intro} max={400} rows={2} onChange={(v) => set('faq', { intro: v })} />
        <p style={{ ...labelStyle, margin: '10px 0 0' }}>
          The questions themselves are edited in the Help centre, so the front page and the /help page always match.{' '}
          <button type="button" className="fp-linkbtn" onClick={onEditFaq}>Edit the questions</button>
        </p>
      </Block>

      <Block title="Final call to action" standIn={same('cta')}>
        <Field label="Title" value={d.cta.title} max={80} onChange={(v) => set('cta', { title: v })} />
        <Field label="Text" hint="(empty = hidden)" value={d.cta.text} max={400} rows={2} onChange={(v) => set('cta', { text: v })} />
        <Field label="Button" value={d.cta.button} max={40} onChange={(v) => set('cta', { button: v })} />
        <p style={{ ...labelStyle, margin: '8px 0 0' }}>Shown at the bottom of every public page for visitors who are not signed in.</p>
      </Block>

      <Block title="Login and Sign up side panel" standIn={same('auth')}>
        <Field label="Login headline" value={d.auth.loginHeadline} max={160} onChange={(v) => set('auth', { loginHeadline: v })} />
        <Field label="Login text" value={d.auth.loginText} max={400} rows={2} onChange={(v) => set('auth', { loginText: v })} />
        <Field label="Sign up headline" value={d.auth.signupHeadline} max={160} onChange={(v) => set('auth', { signupHeadline: v })} />
        <Field label="Sign up text" value={d.auth.signupText} max={400} rows={2} onChange={(v) => set('auth', { signupText: v })} />
        <LineList label="Points" items={d.auth.points} max={4} onChange={(v) => set('auth', { points: v })} />
        <Field label="Line at the bottom of the panel" hint="(empty = hidden)" value={d.auth.footnote} max={160} onChange={(v) => set('auth', { footnote: v })} />
      </Block>

      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, margin: '12px 0 0' }}>{error}</p>}
      <ModalSaveButton onClick={busy ? undefined : save} saved={saved}>{busy ? 'Saving…' : 'Save front page'}</ModalSaveButton>
      <div className="fp-foot">
        <a href="/" target="_blank" rel="noreferrer" className="tx-btn"><ExternalLink size={13} /> Open the front page</a>
        <button type="button" className="tx-btn" onClick={() => { setD(clone(DEFAULT_FRONT_PAGE)); setError('') }}><RotateCcw size={13} /> Put back all stand-in text</button>
      </div>
      <p style={{ ...labelStyle, margin: '6px 0 0' }}>"Put back all stand-in text" only changes this window. Press Save to apply it.</p>
    </>
  )
}
