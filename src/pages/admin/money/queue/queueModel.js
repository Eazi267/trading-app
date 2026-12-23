// The "Needs you" queue (Stage 61): plain functions that turn the raw pending records into the cards the admin sees.
// No React and no money maths beyond adding the two parts of one session result, so it is easy to test.
//
// One card per thing the admin has to decide:
//   - a deposit, a withdrawal or a fee payment            -> one card each
//   - a finished session whose result went over the tier's payout limit -> ONE "Session result" card that joins the
//     certification (the part that is paid) and the held extra (the part waiting for a release fee)
//
// "Ready" = the admin can decide it now. "Waiting" = it is waiting on the client first (no proof sent yet, or the
// release fee for the held extra has not been paid). Waiting cards stay on the page, just below the ready ones.

import { txStage } from '../../../../utils/txView.js'

export const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'deposit', label: 'Deposits' },
  { id: 'withdrawal', label: 'Withdrawals' },
  { id: 'fee', label: 'Fees' },
  { id: 'session', label: 'Sessions' }
]

const SESSION_TYPES = ['session_settlement', 'capped_profit_release']

function filterOf(type) {
  if (type === 'deposit') return 'deposit'
  if (type === 'withdrawal') return 'withdrawal'
  if (type === 'fee_payment') return 'fee'
  if (SESSION_TYPES.includes(type)) return 'session'
  return 'all'
}

const same = (a, b) => a != null && b != null && String(a) === String(b)

// The release fee tied to one session: the paid one if there is one, else the one still owed. A waived fee does not count.
export function releaseFeeFor(sessionId, transactions) {
  const fees = transactions.filter((t) => t.type === 'fee' && same(t.linkedSessionId, sessionId) && t.feeStatus !== 'waived')
  return fees.find((f) => f.feeStatus === 'paid') || fees.find((f) => f.feeStatus === 'outstanding') || null
}

export function buildQueue({ pending, sessions, transactions }) {
  const items = []
  const bySession = new Map()

  for (const t of pending) {
    if (SESSION_TYPES.includes(t.type) && t.sessionId) {
      let g = bySession.get(String(t.sessionId))
      if (!g) {
        g = { key: 's:' + t.sessionId, kind: 'session', filter: 'session', sessionId: t.sessionId, userId: t.userId, userName: t.userName, settlement: null, release: null, date: t.date }
        bySession.set(String(t.sessionId), g)
        items.push(g)
      }
      if (t.type === 'session_settlement') g.settlement = t
      else g.release = t
      if (new Date(t.date) < new Date(g.date)) g.date = t.date
    } else {
      items.push({ key: 't:' + t.id, kind: 'tx', filter: filterOf(t.type), tx: t, userId: t.userId, userName: t.userName, date: t.date })
    }
  }

  for (const it of items) {
    if (it.kind === 'tx') {
      const t = it.tx
      // Stage 62: the formal flow. A deposit or fee payment is the admin's turn once the client's proof is in (processing);
      // before that it waits on the client. A withdrawal is always the admin's turn: first "mark as sent" (awaiting payout),
      // then "confirm sent" (processing).
      it.stage = txStage(t)
      const waitsOnClient = (t.type === 'deposit' || t.type === 'fee_payment') && it.stage === 'awaiting_proof'
      it.ready = !waitsOnClient
      it.waitingReason = it.ready ? null : 'No proof sent yet'
      // Held extra profit that is not tied to a session can never be unlocked by a release fee (and the server refuses it).
      if (t.type === 'capped_profit_release') { it.ready = false; it.waitingReason = 'Not tied to a session, so no release fee can unlock it' }
      continue
    }
    // a session card
    const session = sessions.find((s) => same(s.id, it.sessionId)) || null
    const fee = releaseFeeFor(it.sessionId, transactions)
    const feePaid = fee?.feeStatus === 'paid'
    const feePayment = fee && !feePaid
      ? pending.find((p) => p.type === 'fee_payment' && Array.isArray(p.feeAllocations) && p.feeAllocations.some((a) => same(a.feeId, fee.id))) || null
      : null
    Object.assign(it, { session, fee, feePaid, feePayment })
    it.canRelease = !!it.release && feePaid
    it.ready = !!it.settlement || it.canRelease
    it.waitingReason = it.ready ? null
      : feePayment ? 'Client sent the release fee, review it first'
      : fee ? 'Waiting for the client to pay the release fee'
      : 'Release fee not charged yet'
    // A session card with nothing to certify and nothing releasable still needs the admin to charge the fee, so it is "ready" until a fee exists.
    if (!it.ready && !fee) { it.ready = true; it.waitingReason = null }
  }

  items.sort((a, b) => new Date(a.date) - new Date(b.date)) // longest wait first
  return items
}

export function splitReady(items) {
  return { ready: items.filter((i) => i.ready), waiting: items.filter((i) => !i.ready) }
}

export function countByFilter(items) {
  const counts = { all: items.length, deposit: 0, withdrawal: 0, fee: 0, session: 0 }
  for (const i of items) counts[i.filter] = (counts[i.filter] || 0) + 1
  return counts
}

// Real timestamps only: the average and the longest wait of the cards that are ready.
export function waitStats(items, now = Date.now()) {
  const ages = items.map((i) => Math.max(0, now - new Date(i.date).getTime()))
  if (ages.length === 0) return { avgMs: 0, maxMs: 0 }
  return { avgMs: ages.reduce((a, b) => a + b, 0) / ages.length, maxMs: Math.max(...ages) }
}

export function waitText(ms) {
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} h${mins % 60 ? ` ${mins % 60} min` : ''}`
  const days = Math.floor(hours / 24)
  return `${days} d${hours % 24 ? ` ${hours % 24} h` : ''}`
}

// 'fresh' | 'slow' | 'late': only colours the age chip, no rule is applied to the request.
export function ageTone(ms) {
  if (ms >= 24 * 3600 * 1000) return 'late'
  if (ms >= 6 * 3600 * 1000) return 'slow'
  return 'fresh'
}

// How the session result splits, for the dot meter and the summary line. Money is kept in cents.
export function sessionSplit(item) {
  const cents = (n) => Math.round(Number(n || 0) * 100)
  const s = item.session
  const held = item.release ? cents(item.release.amount) : cents(s?.excessPending)
  const paid = item.settlement ? cents(item.settlement.amount) : cents(s?.payout)
  const result = s?.rawPnl != null ? cents(s.rawPnl) : paid + held
  return { result: result / 100, paid: paid / 100, held: held / 100, hasHeld: held > 0 }
}

export const DECLINE_REASONS = {
  deposit: ['Payment not received', "Amount doesn't match", 'Wrong network', 'Proof unclear'],
  fee_payment: ['Payment not received', "Amount doesn't match", 'Wrong network', 'Proof unclear'],
  withdrawal: ['Above what can be withdrawn', 'Needs more checks', 'Wallet not confirmed'],
  session_settlement: ['Result needs review'],
  capped_profit_release: ['Extra profit not released']
}
