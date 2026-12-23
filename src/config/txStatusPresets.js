// Stage 62: quick-pick status messages an admin can post on a pending deposit, withdrawal or fee payment.
// They are only shortcuts: any other wording can be typed, and the counter (for example 2 of 16 confirmations) is optional.
// The client sees exactly what is posted, so keep them factual and never promise a time.
const MONEY_IN = [
  { label: 'Awaiting blockchain confirmation', counter: true },
  { label: 'Transfer found on the network, waiting for confirmations', counter: true },
  { label: 'Funds not visible on the network yet' },
  { label: 'Received, final checks in progress' }
]

export const STATUS_PRESETS = {
  deposit: MONEY_IN,
  fee_payment: MONEY_IN,
  withdrawal: [
    { label: 'Payout is being prepared' },
    { label: 'Sent to the network, awaiting blockchain confirmation', counter: true },
    { label: 'Waiting for the network to confirm', counter: true },
    { label: 'Extra security check in progress' }
  ]
}
