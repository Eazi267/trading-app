import { PAYOUT_CAP_MODES, payoutRuleOf, maxTotalPayout } from '../../../../config/tiers.js'

// The "Payout limit" control of one tier (Stage 49). It sits inside the Investment tiers window, once per tier.
//
// WHAT IT DECIDES: the most ONE session of this tier can pay out in total (the starting amount plus the profit).
//   multiple  N x the session amount        e.g. 3x: a $100 session pays at most $300 back
//   flat      one fixed amount              e.g. $5,000: no session of this tier ever pays more than that
//   lowest    whichever of the two is lower  protects small sessions AND big ones
//   none      no limit
// Never cuts the starting amount; never caps a loss. A gain above the limit is not lost: it becomes a separate
// pending amount that an admin reviews. A change applies to sessions that START after you save; a session that is
// already running keeps the rule it started with.
//
// The example lines below the inputs show the real numbers for the smallest and largest session the tier accepts,
// computed with the same function the client's screen uses, so an admin sees what a rule means before saving it.

const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })

function example(rule, amount) {
  const total = maxTotalPayout(rule, amount)
  if (total === Infinity) return `A ${usd(amount)} session: no limit.`
  const profit = Math.round((total - amount) * 100) / 100
  return `A ${usd(amount)} session pays at most ${usd(total)} back (${usd(profit)} profit).`
}

export default function PayoutRuleField({ tier, list, index, updateTierField }) {
  const rule = payoutRuleOf(tier)
  const set = (field, value) => updateTierField(list, index, field, value) // field may be an object of changes
  // Switching to a type that needs a flat amount starts it at a visible, valid number (twice the multiple of the smallest
  // session, never below that session) so the tier can always be saved; the examples below show what it means.
  // The admin is expected to change it.
  function changeMode(mode) {
    const needsFlat = mode === 'flat' || mode === 'lowest'
    if (needsFlat && rule.flat == null) {
      const start = Number(tier.minDeposit) > 0 ? Number(tier.minDeposit) : 100
      set({ payoutCapMode: mode, maxPayoutFlat: Math.round(start * Math.max(rule.multiplier, 2) * 100) / 100 })
    } else {
      set('payoutCapMode', mode)
    }
  }
  const usesMultiple = rule.mode === 'multiple' || rule.mode === 'lowest'
  const usesFlat = rule.mode === 'flat' || rule.mode === 'lowest'
  const smallest = Number(tier.minDeposit) > 0 ? Number(tier.minDeposit) : 100
  const largest = Number.isFinite(tier.maxDeposit) ? Number(tier.maxDeposit) : Math.max(smallest * 10, 10000)
  const flatTooLow = usesFlat && rule.flat != null && rule.flat <= smallest
  const flatMissing = usesFlat && rule.flat == null

  return (
    <div className="u-fs-11_5_c-text-muted" style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 2 }}>
      <label className="u-fs-11_5_c-text-muted" style={{ display: 'block' }}>
        Payout limit (most one session can pay out in total)
        <select value={rule.mode} onChange={(e) => changeMode(e.target.value)} className="u-x12n61w">
          {PAYOUT_CAP_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>

      {(usesMultiple || usesFlat) && (
        <div className="responsive-grid-2 u-d-grid_grid-template-column-1fr-1fr_gap-8" style={{ marginTop: 8 }}>
          {usesMultiple && (
            <label className="u-fs-11_5_c-text-muted">
              Times the session amount (3 = 300%)
              <input type="number" min="1" step="any" value={tier.maxPayoutMultiplier} onChange={(e) => set('maxPayoutMultiplier', Number(e.target.value))} className="u-x12n61w" />
            </label>
          )}
          {usesFlat && (
            <label className="u-fs-11_5_c-text-muted">
              Flat amount (USD)
              <input type="number" min="0" step="any" value={rule.flat ?? ''} placeholder="e.g. 5000" onChange={(e) => set('maxPayoutFlat', e.target.value === '' ? null : Number(e.target.value))} className="u-x12n61w" />
            </label>
          )}
        </div>
      )}

      <div style={{ marginTop: 8, lineHeight: 1.5 }}>
        {flatMissing ? (
          <span style={{ color: 'var(--danger)' }}>Enter the flat amount, or this tier cannot be saved.</span>
        ) : (
          <>
            <div>{example(rule, smallest)}</div>
            {largest !== smallest && <div>{example(rule, largest)}</div>}
          </>
        )}
        {flatTooLow && <div style={{ color: 'var(--warning, #b7791f)' }}>This amount is not above the smallest session ({usd(smallest)}), so a session of this tier can never be paid a profit. Raise it unless that is what you want.</div>}
        {rule.mode === 'none' && <div style={{ color: 'var(--warning, #b7791f)' }}>With no limit, one lucky session can pay any amount. Every settlement still needs an admin to certify it before it reaches the client.</div>}
        <div style={{ opacity: 0.85 }}>Losses are never capped. Anything above the limit is held for your review, not lost. Applies to sessions that start after you save; running sessions keep the rule they started with.</div>
      </div>
    </div>
  )
}
