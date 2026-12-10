import { formatMoney } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function MarketPricesSection({ getRecentRange, prices, sec }) {
  return (
    <div className={sec('trading')}>
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Market prices</h3></div>
        <div className="stats-grid u-p-16-20">
          {Object.entries(prices).map(([symbol, price]) => {
            const { high, low } = getRecentRange(symbol)
            return (
              <div className="stat-card" key={symbol}>
                <div className="stat-label">{symbol}</div>
                <div className="stat-value">{formatMoney(price)}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                  Range: {formatMoney(low)} – {formatMoney(high)}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      </div>
  )
}
