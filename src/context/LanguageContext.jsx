import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react'
import { DICT, LANGUAGES, COUNTRY_LANGUAGE } from '../i18n/translations.js'

// Stage 33. One tiny context: the chosen language, t() to translate, and a suggestion for the pop-up.
// The choice lives in this browser (localStorage); text with no translation simply stays English.
const LanguageContext = createContext(null)
const KEY = 'pulse_lang'
const ASKED = 'pulse_lang_asked'

function read(k) { try { return localStorage.getItem(k) } catch { return null } }
function write(k, v) { try { localStorage.setItem(k, v) } catch { /* private window: choice lasts this visit only */ } }

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => (LANGUAGES.some((l) => l.code === read(KEY)) ? read(KEY) : 'en'))
  const [asked, setAsked] = useState(() => !!read(ASKED))

  useEffect(() => {
    const meta = LANGUAGES.find((l) => l.code === lang)
    document.documentElement.lang = lang
    document.documentElement.dir = meta?.rtl ? 'rtl' : 'ltr'
  }, [lang])

  const setLang = useCallback((code) => { setLangState(code); write(KEY, code); write(ASKED, '1'); setAsked(true) }, [])
  const dismiss = useCallback(() => { write(ASKED, '1'); setAsked(true) }, [])
  const t = useCallback((text) => (lang === 'en' ? text : DICT[lang]?.[text] ?? text), [lang])

  // The language to OFFER for a detected country (or, with no country, the browser's language).
  const suggestFor = useCallback((country) => {
    const fromCountry = COUNTRY_LANGUAGE[country]
    const fromBrowser = (navigator.language || 'en').slice(0, 2).toLowerCase()
    const code = fromCountry || (LANGUAGES.some((l) => l.code === fromBrowser) ? fromBrowser : 'en')
    return code === 'en' ? null : code
  }, [])

  const value = useMemo(() => ({ lang, setLang, t, asked, dismiss, suggestFor, languages: LANGUAGES }), [lang, setLang, t, asked, dismiss, suggestFor])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}
