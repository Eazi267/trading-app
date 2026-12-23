import { KeyRound } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext.jsx'

// Small chip shown next to anything a Super Admin did for the client while assisting them with the client's
// support key (Stage 55). Used in the client's history and in the admin lists, so everyone sees the same label.
//   <SupportTag by="Ada" />            client pages (translated)
//   <SupportTag by="Ada" plain />      admin pages (English only, like the rest of the admin area)
export default function SupportTag({ by, plain = false }) {
  const { t: tr } = useLanguage()
  const label = plain ? 'Recorded by support' : tr('Recorded by support')
  return (
    <span className="support-tag" title={by ? `${label} (${by})` : label}>
      <KeyRound size={11} aria-hidden="true" /> {label}{by ? ` · ${by}` : ''}
    </span>
  )
}
