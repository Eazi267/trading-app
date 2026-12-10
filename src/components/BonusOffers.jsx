import { useEffect, useState } from 'react'
import { Gift, Lock } from 'lucide-react'
import { apiRequest } from '../api/client.js'
import { useLanguage } from '../context/LanguageContext.jsx'

// Stage 41. Shown on the Deposit tab: the deposit bonuses this client can get, with the exact bonus for the amount
// typed. It only DESCRIBES the offer: the offer that counts is saved on the deposit when it is submitted, and the bonus
// is paid when an admin approves that deposit. Money is worked out by the server, never here.

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// "It can be withdrawn after you complete 3 sessions" / "after 7 days" — split into fixed phrases so each is translatable.
export function LockPhrase({ lock }) {
  const { t: tr } = useLanguage()
  if (!lock || lock.type === 'none' || !Number(lock.value)) return null
  const n = Number(lock.value)
  return lock.type === 'sessions'
    ? <>{tr('Withdrawable after you complete')} <b>{n}</b> {n === 1 ? tr('session') : tr('sessions')}</>
    : <>{tr('Withdrawable after')} <b>{n}</b> {n === 1 ? tr('day') : tr('days')}</>
}

// One bonus that carries a withdrawal lock: how far along it is. Used on the Balance page and in a bonus's detail view.
export function BonusLockStatus({ item }) {
  const { t: tr } = useLanguage()
  if (!item) return null
  if (!item.locked) return <span className="bo-chip open"><Lock size={11} /> {tr('Unlocked')}</span>
  if (item.lockType === 'sessions') {
    const done = Math.min(item.sessionsDone ?? 0, item.sessionsNeeded)
    return (
      <div className="u-w-100pct">
        <span className="bo-chip"><Lock size={11} /> {tr('Locked')} · {done} / {item.sessionsNeeded} {item.sessionsNeeded === 1 ? tr('session done') : tr('sessions done')}</span>
        <div className="bo-bar"><i style={{ width: `${Math.round((done / item.sessionsNeeded) * 100)}%` }} /></div>
      </div>
    )
  }
  return <span className="bo-chip"><Lock size={11} /> {tr('Locked until')} {new Date(item.unlocksAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
}

function Reason({ offer }) {
  const { t: tr } = useLanguage()
  switch (offer.reasonCode) {
    case 'held': return tr('A deposit you already requested is holding this bonus.')
    case 'kyc': return tr('Verify your identity to qualify for this bonus.')
    case 'min_deposit': return <>{tr('Deposit at least')} {money(offer.minDeposit)} {tr('to qualify.')}</>
    case 'budget_used': return tr("This event's bonus budget has been used up.")
    case 'budget_small': return tr("This event's remaining bonus budget is too small for a deposit this size.")
    default: return offer.reason || null
  }
}

export default function BonusOffers({ amount }) {
  const { t: tr } = useLanguage()
  const [offers, setOffers] = useState([])

  useEffect(() => {
    let alive = true
    const n = Number(amount)
    const timer = setTimeout(async () => {
      const result = await apiRequest('/api/bonuses/offers' + (n > 0 ? `?amount=${encodeURIComponent(n)}` : ''))
      if (alive && result.offers) setOffers(result.offers)
    }, 350)
    return () => { alive = false; clearTimeout(timer) }
  }, [amount])

  if (offers.length === 0) return null
  const eligible = offers.filter((o) => o.eligible)
  const lockLine = eligible.find((o) => o.lock && o.lock.type !== 'none')

  return (
    <div className="bo-box" role="region" aria-label={tr('Bonus on this deposit')}>
      <div className="bo-head"><Gift size={15} /> {tr('Bonus on this deposit')}</div>
      {offers.map((o) => (
        <div key={`${o.kind}-${o.eventId ?? 'first'}`} className={'bo-offer' + (o.eligible ? '' : ' off')}>
          <div className="bo-top">
            <strong>{o.kind === 'first_deposit' ? tr('First-deposit bonus') : o.name}</strong>
            <span className="bo-pct mono">{Number(o.percent)}%</span>
          </div>
          {o.description && <div className="bo-sub">{o.description}</div>}
          <div className="bo-sub">
            {o.maxBonus != null && <span>{tr('Maximum bonus')} {money(o.maxBonus)}</span>}
            {o.minDeposit > 0 && <span>{tr('Minimum deposit')} {money(o.minDeposit)}</span>}
            {o.requireKyc && <span>{tr('Identity verification required')}</span>}
            {o.endsAt && <span>{tr('Ends')} {new Date(o.endsAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>}
          </div>
          {o.eligible && o.estimatedBonus != null && (
            <div className="bo-win">{tr('You would receive')} <b className="mono">{money(o.estimatedBonus)}</b></div>
          )}
          {!o.eligible && <div className="bo-why"><Reason offer={o} /></div>}
        </div>
      ))}
      {eligible.length > 1 && <p className="bo-note">{tr('If more than one bonus applies, you receive the larger one.')}</p>}
      {lockLine && (
        <p className="bo-note"><Lock size={12} /> {tr('You can trade with the bonus straight away.')} <LockPhrase lock={lockLine.lock} />.</p>
      )}
      <p className="bo-note">{tr('The bonus is added when your deposit is approved.')}</p>
    </div>
  )
}
