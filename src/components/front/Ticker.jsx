import SourceChip from './SourceChip.jsx'
import { useLanguage } from '../../context/LanguageContext.jsx'

export function formatPrice(price) {
  return Number(price).toLocaleString(undefined, {
    minimumFractionDigits: price > 100 ? 2 : 4,
    maximumFractionDigits: price > 100 ? 2 : 4
  })
}

// A slow-moving strip of every instrument and its price. The list is repeated once so the loop has no gap; the
// repeat is hidden from screen readers. Pauses when hovered or touched, and stands still with reduced motion.
export default function Ticker({ prices, priceSources, feedError }) {
  const { t } = useLanguage()
  const symbols = Object.keys(prices || {})
  if (symbols.length === 0) return null
  const row = (copy) => symbols.map((s) => (
    <span className="fx-tick" key={`${copy}-${s}`}>
      <b>{s}</b>
      <i>{formatPrice(prices[s])}</i>
      <SourceChip source={priceSources?.[s]} feedError={feedError} dotOnly />
    </span>
  ))
  return (
    <div className="fx-ticker" role="region" aria-label={t('Market pricing')}>
      <div className="fx-ticker-track">
        <div className="fx-ticker-set">{row('a')}</div>
        <div className="fx-ticker-set" aria-hidden="true">{row('b')}</div>
      </div>
    </div>
  )
}
