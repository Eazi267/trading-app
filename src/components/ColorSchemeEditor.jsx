import { useMemo, useState } from 'react'
import { Shuffle, Wand2, RotateCcw, Check } from 'lucide-react'
import { PALETTES, TINTS, VIVIDS, tokensFor, schemeFromSeed, randomScheme, cleanScheme, isHex } from '../config/palettes.js'
import { useSettings } from '../context/SettingsContext.jsx'

// Admin: pick the site's colour scheme. Everything on this card is a PREVIEW until "Apply to the whole site".
// The preview boxes carry their own copy of the colours, so choosing here never changes the page you are on.

function Preview({ scheme, mode, brandName }) {
  const style = useMemo(() => tokensFor(scheme, mode), [scheme, mode])
  return (
    <div className="cs-prev" style={{ ...style, background: 'var(--bg)', color: 'var(--text)', borderColor: 'var(--border)' }}>
      <div className="cs-prev-top">
        <span className="cs-prev-mark" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>{(brandName || 'P').slice(0, 1)}</span>
        <b>{brandName || 'Your brand'}</b>
        <span className="cs-prev-mode">{mode === 'dark' ? 'Dark' : 'Light'}</span>
      </div>
      <div className="cs-prev-card" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <small style={{ color: 'var(--text-muted)' }}>Total balance</small>
        <div className="cs-prev-num">$12,480.50</div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>Updated just now</div>
        <div className="cs-prev-row">
          <span className="cs-prev-btn" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>Deposit</span>
          <span className="cs-prev-btn" style={{ border: '1px solid var(--border)', color: 'var(--text)' }}>Withdraw</span>
        </div>
        <div className="cs-prev-row">
          <span className="cs-prev-pill" style={{ background: 'var(--accent-bg)', color: 'var(--accent-bright)' }}>Tier 2</span>
          <span style={{ color: 'var(--accent-bright)', fontSize: 12, fontWeight: 600 }}>View details</span>
        </div>
      </div>
    </div>
  )
}

export default function ColorSchemeEditor({ onDone }) {
  const { settings, updateSettings, brand } = useSettings()
  const saved = cleanScheme(settings.colorScheme)
  // The draft: what is being previewed. null = the original gold look.
  const [draft, setDraft] = useState(saved)
  const [enforced, setEnforced] = useState(saved ? saved.enforced : true)
  const [forceMode, setForceMode] = useState(saved ? saved.forceMode : null)
  const [hex, setHex] = useState(saved?.accent || '#c8952a')
  const [justSaved, setJustSaved] = useState(false)

  const previewScheme = draft || { accent: '#c8952a', tint: 'warm', vivid: 'normal' }
  function pick(next) {
    setDraft(next)
    if (next) setHex(next.accent)
    setJustSaved(false)
  }
  function patch(part) {
    pick({ name: 'Custom', ...(draft || { accent: hex, tint: 'warm', vivid: 'normal' }), ...part, name: 'Custom' })
  }
  const same = (p) => draft && draft.accent === p.accent && draft.tint === p.tint && draft.vivid === p.vivid

  async function apply() {
    // null clears the scheme: back to the original gold look
    await updateSettings({ colorScheme: draft ? { ...draft, enforced, forceMode: enforced ? forceMode : null } : null })
    setJustSaved(true)
  }

  return (
    <div className="cs">
      <div className="cs-left">
      <div className="cs-side cs-side-a">
      <div className="cs-previews">
        <Preview scheme={previewScheme} mode="light" brandName={brand?.name} />
        <Preview scheme={previewScheme} mode="dark" brandName={brand?.name} />
      </div>
      <div className="cs-current">
        {draft ? <><b>{draft.name}</b> <span>{draft.accent} · {TINTS.find((t) => t.id === draft.tint)?.label} surfaces · {VIVIDS.find((v) => v.id === draft.vivid)?.label}</span></> : <><b>Original gold</b> <span>the site's built-in look</span></>}
      </div>

      </div>
      <div className="cs-side cs-side-b">
      <h4 className="cs-h">Who sees it</h4>
      <label className="cs-switch">
        <input type="checkbox" checked={enforced} onChange={(e) => setEnforced(e.target.checked)} />
        <span><b>Use for everyone</b><small>{enforced ? "Clients and admins all see this scheme. The personal accent colour choice is hidden." : "This is only the default. People can still pick their own accent colour."}</small></span>
      </label>
      {enforced && (
        <div className="cs-field">
          <span>Light or dark</span>
          <div className="cs-chips" role="radiogroup" aria-label="Light or dark">
            {[[null, 'Let people choose'], ['light', 'Always light'], ['dark', 'Always dark']].map(([id, label]) => (
              <button type="button" role="radio" aria-checked={forceMode === id} key={String(id)} className={'cs-chip' + (forceMode === id ? ' on' : '')} onClick={() => setForceMode(id)}>{label}</button>
            ))}
          </div>
        </div>
      )}

      <div className="cs-save">
        <button type="button" className="btn-primary" onClick={apply}>Apply to the whole site</button>
        {saved && (
          <button type="button" className="cs-ghost" onClick={async () => { pick(null); await updateSettings({ colorScheme: null }); setJustSaved(true) }}><RotateCcw size={14} /> Back to original gold</button>
        )}
      </div>
      {justSaved && <p className="cs-ok" role="status"><Check size={14} /> Saved. Every page now uses this scheme.</p>}
      {onDone && <button type="button" className="cs-ghost" style={{ marginTop: 6 }} onClick={onDone}>Close</button>}
      </div>
      </div>
      <div className="cs-main">
      <h4 className="cs-h">Choose a palette</h4>
      <div className="cs-grid" role="listbox" aria-label="Colour palettes">
        <button type="button" role="option" aria-selected={!draft} className={'cs-tile' + (!draft ? ' on' : '')} onClick={() => pick(null)}>
          <span className="cs-dots"><i style={{ background: '#c8952a' }} /><i style={{ background: '#f4f0e8' }} /><i style={{ background: '#0b0c0e' }} /></span>
          <span className="cs-name">Original gold</span>
          {!draft && <Check size={13} className="cs-tick" />}
        </button>
        {PALETTES.map((p) => {
          const light = tokensFor(p, 'light'), dark = tokensFor(p, 'dark')
          return (
            <button type="button" role="option" aria-selected={same(p)} key={p.name} className={'cs-tile' + (same(p) ? ' on' : '')} onClick={() => pick({ ...p })}>
              <span className="cs-dots"><i style={{ background: light['--accent'] }} /><i style={{ background: light['--bg'] }} /><i style={{ background: dark['--bg'] }} /></span>
              <span className="cs-name">{p.name}</span>
              {same(p) && <Check size={13} className="cs-tick" />}
            </button>
          )
        })}
      </div>

      <h4 className="cs-h">Or make your own</h4>
      <div className="cs-own">
        <label className="cs-field">
          <span>Brand colour</span>
          <span className="cs-hexrow">
            <input type="color" value={isHex(hex) ? hex : '#c8952a'} onChange={(e) => { setHex(e.target.value); patch({ accent: e.target.value }) }} aria-label="Pick brand colour" />
            <input type="text" value={hex} maxLength={7} spellCheck={false} onChange={(e) => { setHex(e.target.value); if (isHex(e.target.value)) patch({ accent: e.target.value.toLowerCase() }) }} aria-label="Brand colour hex code" />
          </span>
        </label>
        <div className="cs-field">
          <span>Background tint</span>
          <div className="cs-chips" role="radiogroup" aria-label="Background tint">
            {TINTS.map((t) => <button type="button" role="radio" aria-checked={draft?.tint === t.id} key={t.id} className={'cs-chip' + (draft?.tint === t.id ? ' on' : '')} onClick={() => patch({ tint: t.id })}>{t.label}</button>)}
          </div>
        </div>
        <div className="cs-field">
          <span>Colour strength</span>
          <div className="cs-chips" role="radiogroup" aria-label="Colour strength">
            {VIVIDS.map((v) => <button type="button" role="radio" aria-checked={draft?.vivid === v.id} key={v.id} className={'cs-chip' + (draft?.vivid === v.id ? ' on' : '')} onClick={() => patch({ vivid: v.id })}>{v.label}</button>)}
          </div>
        </div>
        <div className="cs-actions">
          <button type="button" className="cs-ghost" onClick={() => pick(randomScheme())}><Shuffle size={14} /> Surprise me</button>
          <button type="button" className="cs-ghost" onClick={() => pick(schemeFromSeed(brand?.name || 'site', `From "${brand?.name || 'site'}"`))}><Wand2 size={14} /> From my site name</button>
        </div>
        <p className="cs-hint">Text on buttons and accent-coloured text are checked automatically, so any colour you pick stays readable in light and dark.</p>
      </div>

      </div>
    </div>
  )
}
