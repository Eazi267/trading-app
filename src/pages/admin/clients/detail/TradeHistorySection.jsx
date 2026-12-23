import CollapsiblePanel from '../../../../components/CollapsiblePanel.jsx'
import { Repeat, TrendingDown, TrendingUp } from 'lucide-react'
import { formatDate, formatMoney } from './helpers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function TradeHistorySection({ ordersShowMore, sec, userOrders }) {
  return (
    <div className={sec('trading')}>
      {/* ---------- Trade history (legacy buy/sell + new open/close position, same audit log) ---------- */}
      <CollapsiblePanel title="Trade history" count={userOrders.length} style={{ marginTop: 16 }}>
        {userOrders.length === 0 ? (
          <div className="empty-state"><p>No trades yet.</p></div>
        ) : (
          <>
            <div className="u-p-16">
              {userOrders.slice(0, ordersShowMore.limit).map((o) => (
                <div key={o.id} className={'entity-card' + (o.pnl != null ? (o.pnl >= 0 ? ' entity-card-accent-profit' : ' entity-card-accent-loss') : '')}>
                  <div className="icon-badge">{o.pnl != null ? (o.pnl >= 0 ? <TrendingUp size={17} /> : <TrendingDown size={17} />) : <Repeat size={17} />}</div>
                  <div className="entity-card-body">
                    <div className="entity-card-title u-tt-capitalize">{o.type.replace('_', ' ')} · {o.symbol}</div>
                    <div className="entity-card-meta">
                      <span>{o.units != null ? `${o.units.toFixed(4)} units` : `${formatMoney(o.marginAmount)} @ ${o.leverage}x`}</span>
                      <span>@ {formatMoney(o.price)}</span>
                      <span>{o.executedByAdminName ? `By ${o.executedByAdminName}` : 'By client'}</span>
                      <span>{formatDate(o.date)}</span>
                    </div>
                  </div>
                  {o.pnl != null && (
                    <div className={`mono-inline ${(o.pnl >= 0 ? 'pnl-up' : 'pnl-down') ?? ''} u-fs-16_flex-none`}>
                      {o.pnl >= 0 ? '+' : ''}{formatMoney(o.pnl)}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {ordersShowMore.hasMore && (
              <div className="u-p-0-20-16">
                <button className="tx-btn u-p-7-14_fs-12_5" onClick={ordersShowMore.showMore}>
                  Show more ({userOrders.length - ordersShowMore.limit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </CollapsiblePanel>
      </div>
  )
}
