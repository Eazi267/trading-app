import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { pool } from '../db.js'
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js'
import { generateUid } from '../utils/uid.js'
import { generateReferralCode } from '../utils/referralCode.js'
import { planDemoClient, writeDemoActivity, DEMO_ARCHETYPE_LABELS } from '../utils/demoProfiles.js'
import { getCurrentPrices } from '../services/priceEngine.js'
import { logAudit } from '../utils/auditLog.js'
import { publicUser } from '../utils/publicUser.js'
import { ADMIN_TIERS } from '../config/adminTiers.js'
import { getTier } from '../config/tiers.js'
import { checkPassword } from '../utils/passwordPolicy.js'

const router = Router()

const DEMO_FIRST_NAMES = ['Olivia', 'Liam', 'Emma', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Isabella', 'Lucas', 'Mia', 'Elijah', 'Amelia', 'James', 'Harper', 'Benjamin', 'Evelyn', 'Henry', 'Abigail', 'Alexander', 'Ella', 'Sebastian', 'Scarlett', 'Jack', 'Grace', 'Owen', 'Chloe', 'Daniel', 'Victoria', 'Matthew', 'Riley', 'Samuel', 'Zoey', 'David', 'Lily', 'Joseph', 'Hannah', 'Carter', 'Layla', 'Wyatt', 'Chinedu', 'Adaeze', 'Tunde', 'Ngozi', 'Emeka', 'Amara', 'Kwame', 'Abena', 'Kofi', 'Zainab', 'Ibrahim', 'Fatima', 'Thabo', 'Naledi', 'Wanjiru', 'Omar', 'Priya', 'Arjun', 'Chen', 'Mateo']
const DEMO_LAST_NAMES = ['Bennett', 'Carter', 'Diaz', 'Evans', 'Foster', 'Grant', 'Hayes', 'Ibrahim', 'Jensen', 'Kelly', 'Lawson', 'Mitchell', 'Nguyen', 'Ortiz', 'Parker', 'Quinn', 'Reyes', 'Sullivan', 'Turner', 'Underwood', 'Vance', 'Walsh', 'Xu', 'Young', 'Zimmerman', 'Abbott', 'Brooks', 'Chavez', 'Dawson', 'Ellis', 'Okafor', 'Adeyemi', 'Balogun', 'Eze', 'Mensah', 'Osei', 'Njoroge', 'Dlamini', 'Nkosi', 'Sharma', 'Patel', 'Schmidt', 'Hassan']
const DEMO_EMAIL_DOMAINS = ['gmail.com', 'outlook.com', 'yahoo.com', 'proton.me']

function randomDemoName() {
  const first = DEMO_FIRST_NAMES[Math.floor(Math.random() * DEMO_FIRST_NAMES.length)]
  const last = DEMO_LAST_NAMES[Math.floor(Math.random() * DEMO_LAST_NAMES.length)]
  return `${first} ${last}`
}

async function demoEmailFor(name, client = pool) {
  const domain = DEMO_EMAIL_DOMAINS[Math.floor(Math.random() * DEMO_EMAIL_DOMAINS.length)]
  const base = name.toLowerCase().replace(/[^a-z]+/g, '.')
  let suffix = ''
  let n = 1
  let email = `${base}${suffix}@${domain}`
  while ((await client.query('SELECT 1 FROM users WHERE email = $1', [email])).rows.length) {
    suffix = String(n)
    email = `${base}${suffix}@${domain}`
    n += 1
  }
  return email
}

// publicUser() is now shared — see utils/publicUser.js.

// Closes the gap noted in every earlier batch: until now, the only
// way to create an admin was a manual SQL UPDATE. manageAdmins is
// super_admin-only (see config/adminTiers.js), same restriction as
// the frontend's Business Settings → Admin Accounts page.
router.post('/users', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { name, email, password, adminTier } = req.body || {}
  if (!name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' })
  }
  if (!Object.keys(ADMIN_TIERS).includes(adminTier)) {
    return res.status(400).json({ error: `adminTier must be one of: ${Object.keys(ADMIN_TIERS).join(', ')}` })
  }
  const passwordProblem = checkPassword(password, { email, name })
  if (passwordProblem) return res.status(400).json({ error: passwordProblem })

  const normalizedEmail = email.trim().toLowerCase()
  const { rows: existing } = await pool.query('SELECT 1 FROM users WHERE email = $1', [normalizedEmail])
  if (existing.length) return res.status(409).json({ error: 'An account with that email already exists.' })

  const passwordHash = await bcrypt.hash(password, 12)
  const uid = await generateUid('admin')
  const referralCode = await generateReferralCode(name)

  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, uid, referral_code, role, admin_tier)
     VALUES ($1, $2, $3, $4, $5, 'admin', $6) RETURNING *`,
    [name.trim(), normalizedEmail, passwordHash, uid, referralCode, adminTier]
  )
  const newAdmin = rows[0]

  await logAudit({
    action: 'admin_created',
    actor: req.user,
    targetUserId: newAdmin.id,
    targetUserName: newAdmin.name,
    details: { adminTier }
  })

  res.status(201).json({ user: publicUser(newAdmin) })
})

// Deactivate, never delete — the project's own non-negotiable rule
// (see principles-and-architecture), now enforced by there being no
// DELETE route for a user anywhere in this API, not just a UI
// convention. Reversible on purpose: re-activation is just clearing
// this same column, not a separate feature.
router.post('/users/:id/deactivate', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.id])
  const target = rows[0]
  if (!target) return res.status(404).json({ error: 'User not found.' })
  if (target.id === req.user.id) return res.status(400).json({ error: "You can't deactivate your own account." })

  const { rows: updated } = await pool.query(
    'UPDATE users SET deactivated_at = now() WHERE id = $1 RETURNING *',
    [target.id]
  )

  await logAudit({
    action: 'user_deactivated',
    actor: req.user,
    targetUserId: target.id,
    targetUserName: target.name
  })

  res.json({ user: publicUser(updated[0]) })
})

router.post('/users/:id/reactivate', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { rows } = await pool.query(
    'UPDATE users SET deactivated_at = NULL WHERE id = $1 RETURNING *',
    [req.params.id]
  )
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' })

  await logAudit({
    action: 'user_reactivated',
    actor: req.user,
    targetUserId: rows[0].id,
    targetUserName: rows[0].name
  })

  res.json({ user: publicUser(rows[0]) })
})

// The IDs an account had before "Update existing IDs" replaced them (so a client list search for an old ID still works).
async function previousUidsFor(ids) {
  const map = new Map()
  if (!ids.length) return map
  const { rows } = await pool.query("SELECT entity_id, old_value FROM id_aliases WHERE kind = 'account' AND entity_id = ANY($1) ORDER BY id", [ids])
  for (const r of rows) map.set(r.entity_id, [...(map.get(r.entity_id) || []), r.old_value])
  return map
}

// Full client roster — AdminUsers.jsx's own page. Demo-generated accounts
// are included (the UI labels them "Demo"); ?includeDemo=0 returns real only.
router.get('/users', requireAuth, requireRole('admin'), async (req, res) => {
  const { includeDemo, flagged } = req.query
  const conditions = ["role = 'user'"]
  if (includeDemo === '0' || includeDemo === 'false') conditions.push('is_demo_generated = false')
  if (flagged) conditions.push('flagged_for_review = true')
  const { rows } = await pool.query(`SELECT * FROM users WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`)
  const previous = await previousUidsFor(rows.map((r) => r.id))
  res.json({ users: rows.map((r) => ({ ...publicUser(r), previousUids: previous.get(r.id) || [] })) })
})

// Staff accounts for the Admin Accounts page. Kept separate from
// GET /users (which is clients only and feeds every other page) so no
// other screen suddenly sees admins mixed into its client lists.
router.get('/admins', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM users WHERE role = 'admin' ORDER BY created_at ASC")
  res.json({ users: rows.map(publicUser) })
})

router.get('/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' })
  const previous = await previousUidsFor([rows[0].id])
  res.json({ user: { ...publicUser(rows[0]), previousUids: previous.get(rows[0].id) || [] } })
})

// Admin assigns/changes a client's tier directly (e.g. after
// manually reviewing a flagged large account) — clears
// flaggedForReview at the same time, mirroring setUserTier() exactly.
router.post('/users/:id/tier', requireAuth, requirePermission('trade'), async (req, res) => {
  const { tierId } = req.body || {}
  if (tierId && !getTier(tierId)) return res.status(400).json({ error: 'That tier does not exist.' })
  const { rows } = await pool.query(
    'UPDATE users SET tier = $1, flagged_for_review = false WHERE id = $2 RETURNING *',
    [tierId || null, req.params.id]
  )
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' })
  await logAudit({ action: 'tier_changed', actor: req.user, targetUserId: rows[0].id, targetUserName: rows[0].name, details: { tierId } })
  res.json({ user: publicUser(rows[0]) })
})

// Unlocks (or revokes, if vipTierId is null) a hidden VIP tier for
// self-service — separate from `tier`, adds an extra card the client
// can pick rather than replacing their standard assignment.
router.post('/users/:id/vip', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { vipTierId } = req.body || {}
  if (vipTierId && !getTier(vipTierId)) return res.status(400).json({ error: 'That tier does not exist.' })
  const { rows } = await pool.query('UPDATE users SET vip_unlocked = $1 WHERE id = $2 RETURNING *', [vipTierId || null, req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' })
  await logAudit({ action: vipTierId ? 'vip_unlocked' : 'vip_revoked', actor: req.user, targetUserId: rows[0].id, targetUserName: rows[0].name, details: { vipTierId } })
  res.json({ user: publicUser(rows[0]) })
})

// Flags an account for manual review (e.g. a real deposit came in
// above the large-account threshold) — doesn't touch the tier, a
// human decides what happens next. userId is req.user.id when a
// system/self-trigger flags it, or an admin id when an admin flags
// it directly.
// A client may flag THEIR OWN account (the app does this automatically after
// a large deposit); only an admin may flag someone else.
router.post('/users/:id/flag', requireAuth, async (req, res) => {
  if (req.user.role !== 'admin' && String(req.params.id) !== String(req.user.id)) {
    return res.status(403).json({ error: 'Not authorized.' })
  }
  const { rows } = await pool.query('UPDATE users SET flagged_for_review = true WHERE id = $1 RETURNING *', [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' })
  await logAudit({ action: 'flagged_for_review', actor: req.user, targetUserId: rows[0].id, targetUserName: rows[0].name })
  res.json({ user: publicUser(rows[0]) })
})

router.post('/users/:id/admin-tier', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { adminTier } = req.body || {}
  if (!Object.keys(ADMIN_TIERS).includes(adminTier)) return res.status(400).json({ error: `adminTier must be one of: ${Object.keys(ADMIN_TIERS).join(', ')}` })
  const { rows } = await pool.query("SELECT * FROM users WHERE id = $1 AND role = 'admin'", [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'Admin not found.' })
  const previousTier = rows[0].admin_tier
  const { rows: updated } = await pool.query('UPDATE users SET admin_tier = $1 WHERE id = $2 RETURNING *', [adminTier, req.params.id])
  await logAudit({ action: 'admin_tier_changed', actor: req.user, targetUserId: updated[0].id, targetUserName: updated[0].name, details: { previousTier, newTier: adminTier } })
  res.json({ user: publicUser(updated[0]) })
})

// Flags a single client as individually requiring KYC even when the
// sitewide toggle (Settings) is off — independent switch, mirrors
// setKycRequired()'s own comment on why.
router.post('/users/:id/kyc-required', requireAuth, requirePermission('finance'), async (req, res) => {
  const { required } = req.body || {}
  const { rows } = await pool.query('UPDATE users SET kyc_required = $1 WHERE id = $2 RETURNING *', [!!required, req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'User not found.' })
  await logAudit({ action: required ? 'kyc_individually_required' : 'kyc_individual_requirement_removed', actor: req.user, targetUserId: rows[0].id, targetUserName: rows[0].name })
  res.json({ user: publicUser(rows[0]) })
})

// Support/admin only (matches the frontend gating this on the
// `support` permission literally: finance_admin and support_admin
// both carry it, and only those two).
router.post('/users/:id/wallet/unbind', requireAuth, requirePermission('support'), async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.id])
  const target = rows[0]
  if (!target) return res.status(404).json({ error: 'User not found.' })
  if (!target.bound_wallet) return res.status(400).json({ error: 'No wallet is bound for this client.' })

  const previous = target.bound_wallet
  const { rows: updated } = await pool.query('UPDATE users SET bound_wallet = NULL WHERE id = $1 RETURNING *', [target.id])
  await logAudit({
    action: 'wallet_unbound',
    actor: req.user,
    targetUserId: target.id,
    targetUserName: target.name,
    details: { previousMethod: previous.method, previousChain: previous.chain, previousAddress: previous.address }
  })
  res.json({ user: publicUser(updated[0]) })
})

// ADMIN-ONLY, demo tool. Creates `count` real client accounts with
// plausible names/emails — no balance or trade history, exactly like
// a real signup (no tier, no transactions). Tagged is_demo_generated
// so it can always be told apart from a genuine client and safely
// bulk-removed later, mirrors generateDemoClients() exactly.
router.post('/demo-clients', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const count = Number(req.body?.count)
  if (!count || count <= 0) return res.status(400).json({ error: 'Enter a number of clients above zero.' })
  if (count > 200) return res.status(400).json({ error: 'Generate at most 200 at a time.' })
  const minBalance = Math.max(10, Number(req.body?.minBalance) || 50)
  const maxBalance = Math.max(minBalance + 1, Number(req.body?.maxBalance) || 20000)

  // Demo accounts get a random password nobody knows, so ONE hash is shared by the whole batch
  // (hashing each one separately took several seconds on a slow computer and looked like nothing happened).
  const demoPasswordHash = await bcrypt.hash(Math.random().toString(36).slice(2, 12), 10)
  const prices = getCurrentPrices()
  const created = []
  const mix = {}
  const referralCounts = new Map()
  let totalDeposited = 0
  let sessions = 0
  // One transaction for the whole batch: either every client is created with its history, or none are.
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    for (let i = 0; i < count; i++) {
      const name = randomDemoName()
      const email = await demoEmailFor(name, db) // db: sees this batch's own unsaved rows
      const daysAgo = 3 + Math.floor(Math.random() * 120)
      const joinedAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000)
      const uid = await generateUid('user')
      const referralCode = await generateReferralCode(name, db)
      const plan = planDemoClient({ joinedAt, minBalance, maxBalance })
      const kyc = plan.kycVerified
        ? { documentType: 'id', hasFrontImage: false, hasBackImage: false, status: 'verified', submittedAt: joinedAt.toISOString(), reviewedAt: joinedAt.toISOString(), reviewedByName: 'Demo data', reviewNote: null }
        : null
      const { rows } = await db.query(
        `INSERT INTO users (name, email, password_hash, uid, referral_code, is_demo_generated, created_by_admin_id, created_at,
                            phone, country, preferred_currency, tier, kyc, email_verified_at, flagged_for_review)
         VALUES ($1,$2,$3,$4,$5,true,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [name, email, demoPasswordHash, uid, referralCode, req.user.id, joinedAt,
         plan.phone, plan.country, plan.preferredCurrency, plan.tier, kyc ? JSON.stringify(kyc) : null,
         plan.emailVerified ? joinedAt : null, plan.flagged]
      )
      await writeDemoActivity(db, rows[0].id, plan, req.user.id, prices)
      // About 4 in 10 demo clients were "referred" by someone from this batch who joined earlier
      // (busy referrers attract more: weight = 1 + people they already referred). The bonus is an
      // ordinary approved referral_bonus transaction, labelled demo, so balances stay record-based.
      const earlier = created.filter((c) => new Date(c.created_at) < joinedAt)
      if (earlier.length > 0 && Math.random() < 0.4) {
        const weights = earlier.map((c) => 1 + (referralCounts.get(c.id) || 0) * 2)
        let roll = Math.random() * weights.reduce((a, b) => a + b, 0)
        const referrer = earlier.find((_, idx) => (roll -= weights[idx]) <= 0) || earlier[0]
        referralCounts.set(referrer.id, (referralCounts.get(referrer.id) || 0) + 1)
        await db.query('UPDATE users SET referred_by = $1 WHERE id = $2', [referrer.id, rows[0].id])
        await db.query(
          `INSERT INTO transactions (user_id, type, amount, status, reviewed_by, reviewed_at, created_at, note, details)
           VALUES ($1, 'referral_bonus', 25, 'approved', $2, $3, $3, $4, $5)`,
          [referrer.id, req.user.id, new Date(joinedAt.getTime() + 86400000), `Referral bonus for ${name}`,
           JSON.stringify({ demo: true, referredUserId: rows[0].id, referredUserName: name, campaignName: 'Demo referral bonus' })]
        )
      }
      created.push(rows[0])
      mix[plan.archetype] = (mix[plan.archetype] || 0) + 1
      totalDeposited += plan.deposits.reduce((sum, d) => sum + d.amount, 0)
      sessions += plan.sessions.length
    }
    await db.query('COMMIT')
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }

  await logAudit({ action: 'demo_clients_generated', actor: req.user, details: { count: created.length, mix } })
  res.status(201).json({
    users: created.map(publicUser),
    summary: { count: created.length, totalDeposited: Math.round(totalDeposited * 100) / 100, sessions, mix: Object.entries(mix).map(([id, n]) => ({ id, label: DEMO_ARCHETYPE_LABELS[id], count: n })) }
  })
})

// Removes every account ever created by POST /demo-clients — real
// accounts (no is_demo_generated flag) are never touched, regardless
// of how this is called. Cascade-deletes any transactions/sessions
// that demo account created too, so no dangling FK references are
// left behind — deleting a demo user is safe specifically BECAUSE
// deactivate-never-delete is enforced for everyone else; this is the
// one deliberate, narrow exception, scoped to fake data only.
router.delete('/demo-clients', requireAuth, requirePermission('manageAdmins'), async (req, res) => {
  const { rows: demoUsers } = await pool.query('SELECT id FROM users WHERE is_demo_generated = true')
  const ids = demoUsers.map((u) => u.id)
  if (ids.length > 0) {
    await pool.query('DELETE FROM transactions WHERE user_id = ANY($1)', [ids])
    await pool.query('DELETE FROM positions WHERE session_id IN (SELECT id FROM trading_sessions WHERE user_id = ANY($1))', [ids])
    await pool.query('DELETE FROM trading_sessions WHERE user_id = ANY($1)', [ids])
    await pool.query('DELETE FROM users WHERE id = ANY($1)', [ids])
  }
  await logAudit({ action: 'demo_clients_removed', actor: req.user, details: { count: ids.length } })
  res.json({ removedIds: ids })
})

export default router
