import { useState } from 'react'
import { COUNTRIES, COUNTRY_DIAL } from '../config/currencies.js'

// Country picker. Listed countries come from COUNTRIES; "Other" reveals a
// text box so the person types their own country name. The stored value is
// the real country name (e.g. "Bolivia"), or one of the listed names.
export function CountryField({ value, onChange, className = 'pg-field', wrapClass, icon }) {
  const wrap = (node, key) => (wrapClass ? <div className={wrapClass} key={key} style={key === 'o' ? { marginTop: 8 } : undefined}>{icon}{node}</div> : node)
  const isOther = !COUNTRIES.includes(value) || value === 'Other'
  const [otherPicked, setOtherPicked] = useState(isOther)
  const showOther = otherPicked || isOther
  function pick(v) {
    if (v === 'Other') { setOtherPicked(true); onChange('') } else { setOtherPicked(false); onChange(v) }
  }
  return (
    <>
      {wrap(
        <select className={className} value={showOther ? 'Other' : value} onChange={(e) => pick(e.target.value)}>
          {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>, 's')}
      {showOther && wrap(
        <input className={className} style={wrapClass ? undefined : { marginTop: 8 }} value={value === 'Other' ? '' : value} onChange={(e) => onChange(e.target.value)} placeholder="Type your country name" maxLength={60} />, 'o')}
    </>
  )
}

// Dial code + local number. The code is filled in from the country and
// can be edited — for countries not on our list, the person types it.
export function PhoneFields({ code, local, onCode, onLocal }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input className="pg-field" style={{ width: 84, flex: 'none' }} value={code} onChange={(e) => onCode(e.target.value.replace(/[^\d+]/g, ''))} placeholder="+234" inputMode="tel" aria-label="Dialling code" maxLength={6} />
      <input className="pg-field" style={{ flex: 1, minWidth: 0 }} type="tel" value={local} onChange={(e) => onLocal(e.target.value)} placeholder="Phone number" aria-label="Phone number" />
    </div>
  )
}

export function dialFor(country) { return COUNTRY_DIAL[country] || '' }

// "+234 801 234 5678" -> { code: '+234', local: '801 234 5678' }
export function splitPhone(phone, country) {
  const v = (phone || '').trim()
  if (!v) return { code: dialFor(country), local: '' }
  if (!v.startsWith('+')) return { code: dialFor(country), local: v }
  const known = [...new Set(Object.values(COUNTRY_DIAL))].sort((a, b) => b.length - a.length).find((c) => v.startsWith(c))
  if (known) return { code: known, local: v.slice(known.length).trim() }
  const m = v.match(/^(\+\d{1,4})\s*(.*)$/)
  return m ? { code: m[1], local: m[2] } : { code: '', local: v }
}

export function joinPhone(code, local) {
  const l = (local || '').trim()
  if (!l) return ''
  const c = (code || '').trim()
  return c ? `${c.startsWith('+') ? c : '+' + c} ${l}` : l
}
