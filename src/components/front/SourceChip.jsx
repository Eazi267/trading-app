import { useLanguage } from '../../context/LanguageContext.jsx'

// Says where a price comes from. Every price on the public pages carries one of these.
export default function SourceChip({ source, feedError, dotOnly = false }) {
  const { t } = useLanguage()
  let kind = 'live'
  let label = t('Live feed')
  if (source === 'simulated') { kind = 'sim'; label = t('Simulated') }
  else if (feedError || source === 'delayed') { kind = 'warn'; label = t('Feed delayed') }
  return <span className={`fx-chip ${kind}${dotOnly ? ' dot' : ''}`} title={label}>{dotOnly ? <span className="sr-only">{label}</span> : label}</span>
}
