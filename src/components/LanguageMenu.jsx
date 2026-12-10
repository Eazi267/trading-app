import { Languages } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext.jsx'

// Small always-available switcher (the pop-up is only a first-visit offer).
export default function LanguageMenu() {
  const { lang, setLang, languages, t } = useLanguage()
  return (
    <label className="lang-menu" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
      <Languages size={15} aria-hidden />
      <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('Language')} style={{ background: 'transparent', color: 'inherit', border: '1px solid var(--border, #444)', borderRadius: 8, padding: '4px 6px', fontSize: 13 }}>
        {languages.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
      </select>
    </label>
  )
}
