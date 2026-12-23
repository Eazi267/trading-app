import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'
import { MAX_SIGNUP_BONUS } from '../utils/signupBonus.js'
import { checkFirstDepositConfig } from '../utils/depositBonuses.js'
import { checkHelpSettings } from '../utils/helpContent.js'
import { checkFrontPageSettings } from '../utils/frontPageContent.js'
import { checkNetworkOrder } from '../utils/networkOrder.js'
import { ALL_TIERS, DEFAULT_TIERS, DEFAULT_VIP_TIERS, normalizeTierLists, packTiersForStorage, setTierConfig, payoutRuleOf, describePayoutRule } from '../config/tiers.js'

const router = Router()

// Public on purpose — deposit instructions, crypto reference info,
// tier definitions, and the platform's brand config all need to be
// visible to a client before/without them needing a special
// permission, same as the frontend's SettingsContext being readable
// everywhere. Nothing written into `data` here should ever be a
// secret; if that changes, this route needs auth added at the same
// time.
router.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT data FROM settings WHERE id = 1')
  res.json({ settings: rows[0]?.data || {} })
})

// Shallow merge, same as the frontend's updateSettings(updates) —
// callers send only the keys they're changing, everything else is
// left untouched. A caller wanting to change a nested key (e.g.
// cryptoDepositInfo.usdt) still has to send that whole nested object,
// exactly like the frontend already does.
router.put('/', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const updates = { ...(req.body || {}) }
  const changedKeys = Object.keys(updates)
  const { rows: current } = await pool.query('SELECT data FROM settings WHERE id = 1')
  const currentData = current[0]?.data || {}

  // The letters at the start of every account and transaction ID.
  if ('idPrefix' in updates) {
    const letters = String(updates.idPrefix || '').trim().toUpperCase()
    if (!/^[A-Z]{2,4}$/.test(letters)) return res.status(400).json({ error: 'The ID prefix must be 2 to 4 letters (A to Z), for example PM.' })
    updates.idPrefix = letters
  }

  // Help centre (FAQ) and Support page texts — sizes limited, ids made safe, shape rebuilt from known fields.
  {
    const checked = checkHelpSettings(updates)
    if (checked.error) return res.status(400).json({ error: checked.error })
  }

  // Front page and Login / Sign up side-panel wording (Stage 51): same idea — limited sizes, known fields only.
  {
    const checked = checkFrontPageSettings(updates)
    if (checked.error) return res.status(400).json({ error: checked.error })
  }

  // Whether NEW client accounts start with support access switched on (Stage 59). Only true / false.
  if ('supportAccessDefaultOn' in updates && typeof updates.supportAccessDefaultOn !== 'boolean') {
    return res.status(400).json({ error: 'The support access default must be on or off.' })
  }

  // Order of the crypto networks in the client pickers (Stage 58): a small list of names per coin, cleaned before it is stored.
  if ('depositNetworkOrder' in updates) {
    const checked = checkNetworkOrder(updates.depositNetworkOrder)
    if (checked.error) return res.status(400).json({ error: checked.error })
    updates.depositNetworkOrder = checked.value
  }

  // Site colour scheme: three small choices from which the whole palette is built. Anything that is not
  // exactly that shape is refused, so a bad value can never break the look of the site for every visitor.
  if ('colorScheme' in updates && updates.colorScheme !== null) {
    const c = updates.colorScheme
    const ok = c && typeof c === 'object' && /^#[0-9a-fA-F]{6}$/.test(c.accent || '') &&
      ['neutral', 'warm', 'cool', 'match'].includes(c.tint) && ['soft', 'normal', 'vivid'].includes(c.vivid) &&
      typeof c.enforced === 'boolean' && (c.forceMode === null || c.forceMode === undefined || ['light', 'dark'].includes(c.forceMode))
    if (!ok) return res.status(400).json({ error: 'That colour scheme is not valid.' })
    updates.colorScheme = { name: String(c.name || 'Custom').slice(0, 40), accent: c.accent.toLowerCase(), tint: c.tint, vivid: c.vivid, enforced: c.enforced, forceMode: c.forceMode || null }
  }

  // The signup bonus pays real money to every new client, so its two
  // settings are checked: a true/false switch and a sane amount.
  if ('signupBonusEnabled' in updates && typeof updates.signupBonusEnabled !== 'boolean') {
    return res.status(400).json({ error: 'Signup bonus enabled must be on or off.' })
  }
  if ('signupBonusAmount' in updates) {
    const amount = updates.signupBonusAmount
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > MAX_SIGNUP_BONUS) {
      return res.status(400).json({ error: `Signup bonus must be a number between 0 and ${MAX_SIGNUP_BONUS.toLocaleString()}.` })
    }
  }

  // Signup bonus mode (Stage 41): 'fixed' pays a set amount at signup; 'first_deposit_percent' pays a percentage of
  // the client's first approved deposit instead. Its rules are checked and stored in cleaned form, and turning the
  // percentage mode on without valid rules is refused rather than silently paying nothing.
  if ('signupBonusMode' in updates && !['fixed', 'first_deposit_percent'].includes(updates.signupBonusMode)) {
    return res.status(400).json({ error: 'Choose a fixed amount or a percentage of the first deposit.' })
  }
  if ('firstDepositBonus' in updates) {
    const checked = checkFirstDepositConfig(updates.firstDepositBonus)
    if (checked.error) return res.status(400).json({ error: checked.error })
    updates.firstDepositBonus = checked.value
  }
  {
    const mode = 'signupBonusMode' in updates ? updates.signupBonusMode : currentData.signupBonusMode
    const enabled = 'signupBonusEnabled' in updates ? updates.signupBonusEnabled : currentData.signupBonusEnabled
    if (enabled === true && mode === 'first_deposit_percent') {
      const config = 'firstDepositBonus' in updates ? updates.firstDepositBonus : currentData.firstDepositBonus
      const checked = checkFirstDepositConfig(config)
      if (checked.error) return res.status(400).json({ error: checked.error })
    }
  }

  // Investment tiers drive real money rules (deposit limits, leverage,
  // payout cap), so a tier edit is validated and then applied to the
  // running server immediately — not just stored.
  let checkedTiers = null
  if ('tiers' in updates || 'vipTiers' in updates) {
    checkedTiers = normalizeTierLists(
      'tiers' in updates ? updates.tiers : currentData.tiers || DEFAULT_TIERS,
      'vipTiers' in updates ? updates.vipTiers : currentData.vipTiers || DEFAULT_VIP_TIERS
    )
    if (checkedTiers.error) return res.status(400).json({ error: checkedTiers.error })

    // A tier can't be deleted while sessions are still running on it —
    // they'd settle with no payout-cap rules at all.
    const keptIds = new Set([...checkedTiers.tiers, ...checkedTiers.vipTiers].map((t) => t.id))
    const removed = ALL_TIERS.filter((t) => !keptIds.has(t.id))
    if (removed.length > 0) {
      const { rows: live } = await pool.query(
        "SELECT tier_id, COUNT(*)::int AS n FROM trading_sessions WHERE tier_id = ANY($1) AND status IN ('active', 'awaiting_start') GROUP BY tier_id",
        [removed.map((t) => t.id)]
      )
      if (live.length > 0) {
        const name = removed.find((t) => t.id === live[0].tier_id)?.name || live[0].tier_id
        return res.status(400).json({ error: `Can't remove "${name}": ${live[0].n} session(s) are still running on it. Let them finish or cancel them first.` })
      }
    }

    // Store the cleaned version (known fields only, Infinity as a marker).
    if ('tiers' in updates) updates.tiers = packTiersForStorage(checkedTiers.tiers)
    if ('vipTiers' in updates) updates.vipTiers = packTiersForStorage(checkedTiers.vipTiers)
  }

  // Payout limit changes are money rules: say exactly what changed (old -> new) in the audit log, per tier, as plain text lines.
  const payoutRuleChanges = []
  if (checkedTiers) {
    const before = new Map(ALL_TIERS.map((t) => [t.id, describePayoutRule(payoutRuleOf(t))]))
    for (const t of [...checkedTiers.tiers, ...checkedTiers.vipTiers]) {
      const now = describePayoutRule(payoutRuleOf(t))
      if (!before.has(t.id)) payoutRuleChanges.push(`${t.name}: new tier, limit ${now}`)
      else if (before.get(t.id) !== now) payoutRuleChanges.push(`${t.name}: ${before.get(t.id)} -> ${now}`)
    }
  }

  const merged = { ...currentData, ...updates }
  const { rows } = await pool.query(
    'UPDATE settings SET data = $1, updated_at = now() WHERE id = 1 RETURNING data',
    [JSON.stringify(merged)]
  )
  if (checkedTiers) setTierConfig(checkedTiers.tiers, checkedTiers.vipTiers)

  await logAudit({
    action: 'settings_updated',
    actor: req.user,
    details: { changedKeys, ...(payoutRuleChanges.length ? { payoutRuleChanges } : {}) }
  })

  res.json({ settings: rows[0].data })
})

export default router
