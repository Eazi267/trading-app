import { Link } from 'react-router-dom'
import { Hourglass, Play, CheckCircle2, XCircle, Ban, Flag, Clock3, LifeBuoy, ReceiptText } from 'lucide-react'
import Modal from './Modal.jsx'
import { getTier } from '../config/tiers.js'
import { useLanguage } from '../context/LanguageContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { heldMessage as heldMsg } from '../utils/heldProfit.js'
import { analyseTrades, durationParts, moneyBreakdown, sessionStage, sessionTimeline } from '../utils/sessionAnalysis.js'

function money(n) {
  return Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}
function signed(n) {
  const v = Number(n || 0)
  return (v > 0 ? '+' : '') + money(v)
}
function when(iso) {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'
}
function whenShort(iso) {
  return iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
}
const fill = (text, vars) => Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(v), text)
const tone = (n) => (n > 0 ? 'pnl-up' : n < 0 ? 'pnl-down' : '')

// Stage 61: one investment session, explained. A client taps a past (or running) session and sees
//   1. WHERE IT STANDS right now (waiting, running, ended and being certified, certified, not certified, cancelled),
//   2. a TIMELINE of what really happened (every line comes from a real record, with its date),
//   3. the MONEY breakdown (committed, result, the payout limit, paid out, held, what reached the balance),
//   4. a TRADE analysis (win rate, best and worst trade, how long trades were held, markets, a bar per trade),
//   5. what happens NEXT, and the right action (pay the release fee, ask support).
// Every figure is read from the session / order / transaction records. Nothing is estimated and nothing can be changed here.
// Used by Sessions.jsx (row click, active and waiting cards too) and the notification deep link (?session=<id>).
export default function SessionDetailModal({ session, orders, transactions, onClose }) {
  const { t: tr } = useLanguage()
  const { sessionCurrentValue } = useApp()
  if (!session) return null

  const tier = getTier(session.tierId)
  const stage = sessionStage(session, transactions)
  const sessionOrders = (orders || []).filter((o) => String(o.sessionId) === String(session.id))
  const trades = analyseTrades(sessionOrders)
  const breakdown = moneyBreakdown(session, transactions)
  const steps = sessionTimeline(session, transactions, trades)
  const held = stage.held || null
  const cert = stage.cert || null
  const running = session.status === 'active'
  const liveValue = running ? Number(sessionCurrentValue(session)) : null
  const liveResult = running ? Math.round((liveValue - Number(session.amount)) * 100) / 100 : null

  const timeLeft = (() => {
    if (!running || !session.expiresAt) return null
    const ms = new Date(session.expiresAt).getTime() - Date.now()
    if (ms <= 0) return tr('Ending now')
    const p = durationParts(ms)
    if (p.d > 0) return fill(tr('{d}d {h}h left'), { d: p.d, h: p.h })
    return fill(tr('{h}h {m}m left'), { h: p.h, m: p.m })
  })()
  const dur = (ms) => {
    const p = durationParts(ms)
    if (!p) return '—'
    if (p.under) return tr('under a minute')
    if (p.d > 0) return fill(tr('{d}d {h}h'), { d: p.d, h: p.h })
    if (p.h > 0) return fill(tr('{h}h {m}m'), { h: p.h, m: p.m })
    return fill(tr('{m}m'), { m: p.m })
  }

  // ---- 1. where it stands ----------------------------------------------------------------------------------------
  const HEADLINES = {
    awaiting_start: { icon: Hourglass, tone: 'wait', title: tr('Waiting to start'), sub: tr('Your money is set aside. The session starts when it is opened, and you can cancel until then.') },
    running: { icon: Play, tone: 'live', title: tr('Running'), sub: tr('This session is running. It ends by itself when the timer runs out.') },
    waiting_certification: { icon: Hourglass, tone: 'wait', title: tr('Finished — waiting for certification'), sub: tr('The session has ended. A person checks the result before it reaches your balance.') },
    certified: { icon: CheckCircle2, tone: 'good', title: tr('Certified'), sub: tr('The result was certified and applied to your balance.') },
    not_certified: { icon: XCircle, tone: 'bad', title: tr('Not certified'), sub: tr('This result was not certified, so nothing was applied to your balance for it.') },
    closed: { icon: Flag, tone: 'wait', title: tr('Finished'), sub: tr('The session has ended.') },
    cancelled: { icon: Ban, tone: 'idle', title: tr('Cancelled'), sub: tr('Cancelled before it started — funds released.') }
  }
  const head = HEADLINES[stage.key]
  const HeadIcon = head.icon

  // ---- 2. timeline wording ---------------------------------------------------------------------------------------
  const reasonText = { manual: tr('Ended manually'), auto_expired: tr('Ended automatically — the timer ran out'), support_force_close: tr('Ended by our support team') }
  function stepText(s) {
    switch (s.id) {
      case 'committed': return [tr('Money set aside'), money(s.amount)]
      case 'cancelled': return [tr('Cancelled'), tr('Funds released')]
      case 'start': return [tr('Waiting to be started'), '']
      case 'started': return [tr('Session started'), [s.leverage ? `${s.leverage}× ${tr('leverage')}` : '', s.days ? `${s.days} ${tr('days')}` : ''].filter(Boolean).join(' · ')]
      case 'trades': return [tr('Trades placed'), fill(tr('{opened} opened · {closed} closed'), { opened: s.opened, closed: s.closed })]
      case 'running': return [tr('Ends automatically'), '']
      case 'ended': return [tr('Session ended'), reasonText[s.reason] || reasonText.manual]
      case 'reopened': return [tr('Put back under review'), tr('The result was taken back for another look.')]
      case 'certification': return [tr('Waiting for certification'), money(s.amount)]
      case 'certified': return [tr('Result certified'), signed(s.amount)]
      case 'not_certified': return [tr('Result not certified'), '']
      case 'fee_set': return [tr('Release fee set'), money(s.amount)]
      case 'fee_paid': return [s.state === 'done' ? tr('Release fee paid') : tr('Release fee to be paid'), '']
      case 'fee_needed': return [tr('Release fee to be set'), '']
      case 'release': return [tr('Extra waiting to be released'), money(s.amount)]
      case 'released': return [tr('Extra released to your balance'), money(s.amount)]
      case 'release_declined': return [tr('Extra not released'), money(s.amount)]
      default: return [s.id, '']
    }
  }

  // ---- 5. what happens next --------------------------------------------------------------------------------------
  const nextText = {
    awaiting_start: tr('Next: the session starts and you get a notification. You can cancel it until then.'),
    running: tr('Next: when the timer runs out the session ends by itself and its result goes to certification.'),
    waiting_certification: tr('Next: a person certifies the result and you get a notification. Nothing is needed from you.'),
    certified: held && held.state !== 'released' ? '' : tr('Nothing more to do for this session.'),
    not_certified: tr('Next: if you think this is wrong, contact support and mention this session.'),
    closed: '',
    cancelled: tr('Nothing more to do for this session.')
  }[stage.key]
  const heldMessage = held ? heldMsg(held, tr, money) : ''

  const settlementId = cert?.tx?.id
  const best = trades.best
  const worst = trades.worst

  return (
    <Modal open onClose={onClose} title={`${tier?.name || session.tierId} ${tr('session')}`} description={tr('Everything below comes from your real records.')} wide>
      <div className="sx" data-testid="session-breakdown" data-stage={stage.key}>
        {/* 1. status */}
        <div className={'sx-hero is-' + head.tone} data-testid="session-status">
          <span className="sx-hero-ic"><HeadIcon size={20} /></span>
          <div className="sx-hero-body">
            <b>{head.title}</b>
            <p>{head.sub}</p>
            {running && (
              <div className="sx-live">
                <span><Clock3 size={13} /> {timeLeft}</span>
                <span>{tr('Value now')} <b className="mono">{money(liveValue)}</b></span>
                <span>{tr('Result so far')} <b className={'mono ' + tone(liveResult)}>{signed(liveResult)}</b></span>
              </div>
            )}
          </div>
          {breakdown && (
            <div className="sx-hero-num">
              <small>{tr('Result')}</small>
              <b className={'mono ' + tone(breakdown.paid)}>{signed(breakdown.paid)}</b>
              {breakdown.returnPct != null && <small className={tone(breakdown.result)}>{breakdown.returnPct > 0 ? '+' : ''}{breakdown.returnPct}%</small>}
            </div>
          )}
        </div>

        {held && (
          <div className={'sd-held is-' + held.state} role="note">
            <b>{tr('Over the payout limit')}</b>
            <p>{fill(tr('Your result went over this tier’s payout limit. {paid} was paid out. The rest is held until a release fee is paid.'), { paid: money(held.paid) })}</p>
            <p className="sd-held-now">{heldMessage}</p>
            {held.state === 'fee_owed' && <Link to="/balance?fees=1" className="btn-primary sd-held-cta" onClick={onClose}>{tr('Pay release fee')}</Link>}
          </div>
        )}

        {/* 2. timeline */}
        <h4 className="sd-sub">{tr('What happened')}</h4>
        <ol className="sx-steps" data-testid="session-timeline">
          {steps.map((s, i) => {
            const [title, detail] = stepText(s)
            return (
              <li key={s.id + i} className={'sx-step is-' + s.state} data-step={s.id}>
                <span className="sx-dot" aria-hidden="true" />
                <div className="sx-step-body">
                  <b>{title}</b>
                  {detail && <span>{detail}</span>}
                  {s.date && <time className="sx-when" dateTime={new Date(s.date).toISOString()}>{whenShort(s.date)}</time>}
                </div>
              </li>
            )
          })}
        </ol>
        {nextText && <p className="sx-next" data-testid="session-next">{nextText}</p>}

        {/* 3. money */}
        <h4 className="sd-sub">{tr('The money')}</h4>
        <div className="sd-rows" data-testid="session-money">
          <div className="sd-row"><span>{tr('Committed')}</span><b>{money(session.amount)}</b></div>
          {breakdown && breakdown.endValue != null && <div className="sd-row"><span>{tr('Value when it ended')}</span><b>{money(breakdown.endValue)}</b></div>}
          {breakdown && <div className="sd-row"><span>{tr('Result before the limit')}</span><b className={tone(breakdown.result)}>{signed(breakdown.result)}</b></div>}
          {breakdown && breakdown.returnPct != null && <div className="sd-row"><span>{tr('Return on the amount committed')}</span><b className={tone(breakdown.result)}>{breakdown.returnPct > 0 ? '+' : ''}{breakdown.returnPct}%</b></div>}
          <div className="sd-row"><span>{tr('Payout limit')}</span><b>{session.payoutRule ? `${session.payoutRule}${session.maxPayout != null ? ` (${fill(tr('at most {amount} back in total'), { amount: money(session.maxPayout) })})` : ''}` : '—'}</b></div>
          {breakdown && <div className="sd-row"><span>{tr('Paid out')}</span><b className={tone(breakdown.paid)}>{signed(breakdown.paid)}</b></div>}
          {held && <div className="sd-row"><span>{tr('Held above the limit')}</span><b>{money(held.held)}</b></div>}
          {breakdown && <div className="sd-row"><span>{tr('Applied to your balance')}</span><b>{cert && cert.state === 'certified' ? signed(breakdown.appliedToBalance) : tr('Not yet')}</b></div>}
          <div className="sd-row"><span>{tr('Started')}</span><b>{when(session.startedAt)}</b></div>
          <div className="sd-row"><span>{tr('Closed')}</span><b>{when(session.closedAt)}</b></div>
          <div className="sd-row"><span>{tr('Planned duration')}</span><b>{session.durationDays ? `${session.durationDays} ${tr('days')}` : '—'}</b></div>
          <div className="sd-row"><span>{tr('Leverage')}</span><b>{session.leverage ? `${session.leverage}×` : '—'}</b></div>
        </div>

        {/* 4. trade analysis */}
        {session.status !== 'cancelled' && session.status !== 'awaiting_start' && (
          <>
            <h4 className="sd-sub">{tr('Trade analysis')}</h4>
            {trades.total === 0 ? (
              <p className="sd-none">{tr('No trades were placed in this session.')}</p>
            ) : (
              <div data-testid="session-trades">
                <div className="sx-stats">
                  <div className="sx-stat"><small>{tr('Trades')}</small><b>{trades.total}</b><span>{trades.openCount > 0 ? fill(tr('{n} still open'), { n: trades.openCount }) : fill(tr('{n} closed'), { n: trades.closedCount })}</span></div>
                  <div className="sx-stat"><small>{tr('Win rate')}</small><b>{trades.winRate != null ? `${trades.winRate}%` : '—'}</b><span>{fill(tr('{w} won · {l} lost'), { w: trades.wins, l: trades.losses })}</span></div>
                  <div className="sx-stat"><small>{tr('Closed trades total')}</small><b className={'mono ' + tone(trades.totalPnl)}>{trades.closedCount ? signed(trades.totalPnl) : '—'}</b><span>{tr('added up')}</span></div>
                  <div className="sx-stat"><small>{tr('Average hold time')}</small><b>{trades.avgHoldMs != null ? dur(trades.avgHoldMs) : '—'}</b><span>{tr('per closed trade')}</span></div>
                  <div className="sx-stat"><small>{tr('Best trade')}</small><b className={'mono ' + tone(best?.pnl)}>{best ? signed(best.pnl) : '—'}</b><span>{best ? best.symbol : ''}</span></div>
                  <div className="sx-stat"><small>{tr('Worst trade')}</small><b className={'mono ' + tone(worst?.pnl)}>{worst ? signed(worst.pnl) : '—'}</b><span>{worst ? worst.symbol : ''}</span></div>
                </div>
                {trades.series.length > 0 && (
                  <div className="sx-bars" role="img" aria-label={fill(tr('{n} closed trades: {w} won, {l} lost'), { n: trades.closedCount, w: trades.wins, l: trades.losses })}>
                    {(() => {
                      const max = Math.max(...trades.series.map((x) => Math.abs(x.pnl)), 0.01)
                      return trades.series.map((x) => (
                        <span key={x.key} className={'sx-bar ' + (x.pnl >= 0 ? 'is-up' : 'is-down')} style={{ height: `${Math.max(8, Math.round((Math.abs(x.pnl) / max) * 100))}%` }} title={`${x.symbol} ${signed(x.pnl)}`} />
                      ))
                    })()}
                  </div>
                )}
                <div className="sd-rows">
                  <div className="sd-row"><span>{tr('Long / short')}</span><b>{trades.long} / {trades.short}</b></div>
                  <div className="sd-row"><span>{tr('Highest leverage used')}</span><b>{trades.maxLeverage ? `${trades.maxLeverage}×` : '—'}</b></div>
                  <div className="sd-row"><span>{tr('Markets traded')}</span><b>{trades.markets.map((m) => (m.count > 1 ? `${m.symbol} ×${m.count}` : m.symbol)).join(', ') || '—'}</b></div>
                </div>
                <h4 className="sd-sub">{tr('Every trade')}</h4>
                <div className="sd-rows">
                  {[...sessionOrders].sort((a, b) => new Date(b.date) - new Date(a.date)).map((o) => (
                    <div key={o.id} className="sd-row">
                      <span>{o.type === 'open_position' ? tr('Opened') : tr('Closed')} {o.symbol} {o.direction || ''} · {when(o.date)}</span>
                      <b className={tone(o.pnl)}>{o.pnl != null ? signed(o.pnl) : '—'}</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* 5. what to do */}
        <div className="sx-actions">
          {stage.key === 'not_certified' && <Link to="/support" className="btn-primary sx-btn" onClick={onClose}><LifeBuoy size={15} /> {tr('Ask support about this session')}</Link>}
          {settlementId && <Link to={`/transaction-history?tx=${settlementId}`} className="tx-btn sx-btn" onClick={onClose}><ReceiptText size={15} /> {tr('See it in your history')}</Link>}
          {stage.key !== 'not_certified' && stage.key !== 'cancelled' && stage.key !== 'awaiting_start' && stage.key !== 'running' && <Link to="/support" className="sx-link" onClick={onClose}>{tr('Something look wrong? Ask support')}</Link>}
        </div>
      </div>
    </Modal>
  )
}
