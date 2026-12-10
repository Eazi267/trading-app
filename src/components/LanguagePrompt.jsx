import { useEffect, useState } from 'react'
import { Languages } from 'lucide-react'
import Modal from './Modal.jsx'
import { apiRequest } from '../api/client.js'
import { useLanguage } from '../context/LanguageContext.jsx'
import { guessCountryFromTimezone } from '../config/currencies.js'
import { getConsent } from '../utils/consent.js'
import { DICT } from '../i18n/translations.js'

// Pop-up offered ONCE when the visitor's country (server header, else timezone) points to a language we have
// and the site is still in English. Texts are shown in the offered language so the person can read them.
export default function LanguagePrompt() {
  const { lang, setLang, asked, dismiss, suggestFor, languages } = useLanguage()
  const [offer, setOffer] = useState(null)
  // Wait until the cookie banner has been answered, so the two never stack on top of each other.
  const [cookiesDone, setCookiesDone] = useState(() => !!getConsent())
  useEffect(() => {
    if (cookiesDone) return undefined
    const id = setInterval(() => { if (getConsent()) setCookiesDone(true) }, 700)
    return () => clearInterval(id)
  }, [cookiesDone])

  useEffect(() => {
    if (asked || lang !== 'en' || !cookiesDone) return undefined
    let alive = true
    const decide = (country) => { const code = suggestFor(country); if (alive && code) setOffer(code) }
    apiRequest('/api/geo').then((r) => decide(r?.country || guessCountryFromTimezone())).catch(() => decide(guessCountryFromTimezone()))
    return () => { alive = false }
  }, [asked, lang, cookiesDone, suggestFor])

  if (!offer || asked) return null
  const meta = languages.find((l) => l.code === offer)
  return (
    <LanguageOffer meta={meta} onSwitch={() => { setLang(offer); setOffer(null) }} onKeep={() => { dismiss(); setOffer(null) }} />
  )
}

function LanguageOffer({ meta, onSwitch, onKeep }) {
  const d = (k) => DICT[meta.code]?.[k] || k
  return (
    <Modal open onClose={onKeep} title={`${d('View this site in')} ${meta.native}?`} description={d('We noticed you may prefer another language.')}>
      <div className="u-xy4ecj4">
        <Languages size={20} />
        <span style={{ fontSize: 13, opacity: 0.8 }}>{d('You can change this any time in the language menu.')}</span>
      </div>
      <div className="u-d-flex_gap-10_wrap-wrap">
        <button type="button" className="btn-primary" onClick={onSwitch} dir={meta.rtl ? 'rtl' : 'ltr'}>{meta.native}</button>
        <button type="button" className="dz-btn-o" onClick={onKeep}>{DICT[meta.code]?.['Keep English']} · English</button>
      </div>
    </Modal>
  )
}
