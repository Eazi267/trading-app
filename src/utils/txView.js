// Shared by the transaction screens (list rows, history, detail sheet) so a deposit or a withdrawal reads the same everywhere.
// The look follows the familiar exchange style: status words people already know (Completed / Under review / Rejected), a coin and
// network line, a day header, and a short progress track in the detail. Only wording and layout live here, no money maths.

export const CREDIT_TYPES = ['deposit', 'signup_bonus', 'event_bonus', 'referral_bonus', 'session_settlement', 'capped_profit_release']

export function isCreditTx(t) {
  return CREDIT_TYPES.includes(t.type) || ((t.type === 'reversal' || t.type === 'adjustment') && t.details?.direction !== 'debit')
}

// Stage 62: deposits, withdrawals and fee payments move through one short, formal line:
//   awaiting proof (a withdrawal: awaiting payout)  ->  processing  ->  successful
// The server works the stage out (`t.stage`); the fallback below gives the same answer for an object that does not carry it.
// The stored status (pending / approved / rejected) never changes, and a pending request never moves a balance.
export const LIFECYCLE_TYPES = ['deposit', 'withdrawal', 'fee_payment']

export function isLifecycle(t) {
  return LIFECYCLE_TYPES.includes(t.type)
}

// 'awaiting_proof' | 'processing' | 'successful' | 'declined' | null (null = not a lifecycle type)
export function txStage(t) {
  if (!isLifecycle(t)) return null
  if (t.stage) return t.stage
  if (t.status === 'approved') return 'successful'
  if (t.status === 'rejected') return 'declined'
  if (t.type === 'withdrawal') return t.sentAt || t.details?.sent ? 'processing' : 'awaiting_proof'
  return t.clientConfirmed ? 'processing' : 'awaiting_proof'
}

// The three words of the line, for this kind of request
export function stageNames(t) {
  return [t.type === 'withdrawal' ? 'Awaiting payout' : 'Awaiting proof', 'Processing', 'Successful']
}

// The words shown for a status. The stored status (pending / approved / rejected) never changes.
export function statusLabel(t) {
  const stage = txStage(t)
  if (stage === 'awaiting_proof') return stageNames(t)[0]
  if (stage === 'processing') return 'Processing'
  if (stage === 'successful') return 'Successful'
  if (t.status === 'approved') return 'Completed'
  if (t.status === 'rejected') return 'Rejected'
  if (t.status === 'pending') return 'Under review'
  return t.status ? t.status.charAt(0).toUpperCase() + t.status.slice(1) : ''
}

// The three dots of the compact line: [{ key, label, state: 'done' | 'current' | 'todo' }]. null when the request was declined
// (the status chip says so) or is not a lifecycle type.
export function lifecycleLine(t) {
  const stage = txStage(t)
  if (!stage || stage === 'declined') return null
  const [a, b, c] = stageNames(t)
  const at = { awaiting_proof: 0, processing: 1, successful: 2 }[stage]
  const state = (i) => (stage === 'successful' || i < at ? 'done' : i === at ? 'current' : 'todo')
  return [
    { key: 'awaiting_proof', label: a, state: state(0) },
    { key: 'processing', label: b, state: state(1) },
    { key: 'successful', label: c, state: state(2) }
  ]
}

// The admin's custom message, as one line: "Awaiting blockchain confirmation 2/16". '' when there is none.
export function progressText(t) {
  const p = t.progress
  if (!p || !p.label) return ''
  return p.total ? `${p.label} ${p.current ?? 0}/${p.total}` : p.label
}

// 'good' | 'wait' | 'bad' decides the colour (green / amber / red)
export function statusTone(t) {
  if (t.status === 'approved') return 'good'
  if (t.status === 'rejected') return 'bad'
  return 'wait'
}

// "USDT · TRC20" for a deposit or withdrawal, '' for other types
export function coinLine(t, labels = {}) {
  const method = t.type === 'withdrawal' ? t.withdrawalMethod : (t.type === 'deposit' || t.type === 'fee_payment') ? t.depositMethod : null
  const chain = t.type === 'withdrawal' ? t.withdrawalChain : (t.type === 'deposit' || t.type === 'fee_payment') ? t.depositChain : null
  if (!method) return ''
  const name = labels[method] || String(method).toUpperCase()
  return chain ? `${name} · ${chain}` : name
}

// The progress track in the detail sheet: [{ label, at, state: 'done' | 'current' | 'todo' | 'bad', note?, progress? }]
// Deposit / fee payment:  Submitted > Awaiting proof / Proof received > Processing > Successful
// Withdrawal:             Requested > Awaiting payout / Payout sent    > Processing > Successful
// `progress` (the admin's status message) rides on the step the request is on now.
export function txSteps(t) {
  const stage = txStage(t)
  const isWithdrawal = t.type === 'withdrawal'
  const declined = stage === 'declined'
  const reviewed = t.status !== 'pending'
  const steps = [{ label: isWithdrawal ? 'Requested' : 'Submitted', at: t.date, state: 'done' }]

  if (isWithdrawal) {
    const sent = !!(t.sentAt || t.details?.sent)
    steps.push({ label: sent || reviewed ? 'Payout sent' : 'Awaiting payout', at: t.sentAt || t.details?.sent?.at || null, state: sent || reviewed ? 'done' : 'current' })
  } else {
    const proofIn = !!t.clientConfirmed
    steps.push({ label: proofIn || reviewed ? 'Proof received' : 'Awaiting proof', at: proofIn ? t.clientConfirmedAt : null, state: proofIn || reviewed ? 'done' : 'current' })
  }

  const processingState = stage === 'processing' ? 'current' : (stage === 'successful' ? 'done' : declined ? 'todo' : 'todo')
  steps.push({ label: 'Processing', at: null, state: processingState })

  if (t.status === 'approved') steps.push({ label: 'Successful', at: t.reviewedAt, state: 'done' })
  else if (declined) steps.push({ label: 'Rejected', at: t.reviewedAt, state: 'bad' })
  else steps.push({ label: 'Successful', at: null, state: 'todo' })
  // the admin's status message sits on whichever step the request is on now (only while it is still waiting)
  if (t.status === 'pending' && t.progress) {
    const cur = steps.find((x) => x.state === 'current')
    if (cur) cur.progress = t.progress
  }
  return steps
}

// Day header for the history list: Today / Yesterday / "Dec 15, 2026"
export function dayLabel(iso, now = new Date()) {
  const d = new Date(iso)
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(now) - start(d)) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}
