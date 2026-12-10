import { Router } from 'express'
import { pool } from '../db.js'
import { requireAuth, requirePermission, requireRole } from '../middleware/auth.js'
import { logAudit } from '../utils/auditLog.js'

const router = Router()

// node-pg turns a DATE column into a JS Date, which JSON-encodes as a
// full timestamp. The client expects a plain "YYYY-MM-DD" (it appends
// "T23:59:59" to find the end of the last day), so format it here.
function dateOnly(value) {
  if (!value) return value
  if (typeof value === 'string') return value.slice(0, 10)
  const pad = (n) => String(n).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function publicCampaign(row) {
  return {
    id: row.id,
    name: row.name,
    bonusAmount: Number(row.bonus_amount),
    startDate: dateOnly(row.start_date),
    endDate: dateOnly(row.end_date),
    note: row.note,
    active: row.active,
    createdAt: row.created_at
  }
}

router.post('/campaigns', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const { name, bonusAmount, startDate, endDate, note } = req.body || {}
  if (!name?.trim()) return res.status(400).json({ error: 'Give the campaign a name.' })
  if (!bonusAmount || bonusAmount <= 0) return res.status(400).json({ error: 'Enter a bonus amount above zero.' })
  if (!startDate || !endDate) return res.status(400).json({ error: 'Set a start and end date.' })
  if (new Date(endDate) < new Date(startDate)) return res.status(400).json({ error: 'End date must be on or after the start date.' })

  const { rows } = await pool.query(
    `INSERT INTO referral_campaigns (name, bonus_amount, start_date, end_date, note, created_by_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [name.trim(), bonusAmount, startDate, endDate, note?.trim() || null, req.user.id]
  )
  await logAudit({ action: 'referral_campaign_created', actor: req.user, details: { campaignId: rows[0].id, name: rows[0].name, bonusAmount } })
  res.status(201).json({ campaign: publicCampaign(rows[0]) })
})

// Every campaign, with real stats derived from actual referral_bonus
// transactions — never a separate counter that could drift, same as
// getCampaignStats() on the frontend.
router.get('/campaigns', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM referral_campaigns ORDER BY created_at DESC')
  const withStats = await Promise.all(rows.map(async (c) => {
    const { rows: stats } = await pool.query(
      "SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total_paid FROM transactions WHERE type = 'referral_bonus' AND details->>'campaignId' = $1",
      [String(c.id)]
    )
    return { ...publicCampaign(c), stats: { count: Number(stats[0].count), totalPaid: Number(stats[0].total_paid) } }
  }))
  res.json({ campaigns: withStats })
})

router.patch('/campaigns/:id', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const { name, bonusAmount, startDate, endDate, note } = req.body || {}
  const { rows } = await pool.query(
    `UPDATE referral_campaigns SET
       name = COALESCE($1, name), bonus_amount = COALESCE($2, bonus_amount),
       start_date = COALESCE($3, start_date), end_date = COALESCE($4, end_date), note = COALESCE($5, note)
     WHERE id = $6 RETURNING *`,
    [name?.trim(), bonusAmount, startDate, endDate, note, req.params.id]
  )
  if (!rows[0]) return res.status(404).json({ error: 'Campaign not found.' })
  await logAudit({ action: 'referral_campaign_updated', actor: req.user, details: { campaignId: rows[0].id } })
  res.json({ campaign: publicCampaign(rows[0]) })
})

router.post('/campaigns/:id/active', requireAuth, requirePermission('manageSettings'), async (req, res) => {
  const { active } = req.body || {}
  const { rows } = await pool.query('UPDATE referral_campaigns SET active = $1 WHERE id = $2 RETURNING *', [!!active, req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'Campaign not found.' })
  await logAudit({ action: active ? 'referral_campaign_activated' : 'referral_campaign_deactivated', actor: req.user, details: { campaignId: rows[0].id } })
  res.json({ campaign: publicCampaign(rows[0]) })
})

// ADMIN-ONLY, read-only: who referred whom. Powers the Referral Network page.
// Every client who referred someone, or was referred, appears once with their
// tier, settled balance (same rules as everywhere else: calculated from records,
// never stored) and the referral bonuses they have earned. Demo clients are
// included unless ?includeDemo=0, and flagged so the page can label them.
router.get('/network', requireAuth, requireRole('admin'), async (req, res) => {
  const includeDemo = !['0', 'false'].includes(String(req.query.includeDemo))
  const demoFilter = includeDemo ? '' : 'AND u.is_demo_generated = false'
  const { rows } = await pool.query(
    `WITH linked AS (
       SELECT DISTINCT id FROM (
         SELECT id FROM users WHERE referred_by IS NOT NULL
         UNION SELECT referred_by FROM users WHERE referred_by IS NOT NULL
       ) x
     )
     SELECT u.id, u.name, u.uid, u.tier, u.referred_by, u.created_at, u.is_demo_generated, u.deactivated_at,
            (SELECT COUNT(*) FROM users r WHERE r.referred_by = u.id) AS referral_count,
            COALESCE((SELECT SUM(CASE
                WHEN t.type IN ('deposit','session_settlement','capped_profit_release','referral_bonus','signup_bonus','event_bonus') THEN t.amount
                WHEN t.type = 'withdrawal' THEN -t.amount
                WHEN t.type IN ('reversal', 'adjustment') THEN CASE WHEN t.details->>'direction' = 'debit' THEN -t.amount ELSE t.amount END
                ELSE 0 END)
              FROM transactions t WHERE t.user_id = u.id AND t.status = 'approved'), 0) AS balance,
            COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.user_id = u.id AND t.type = 'referral_bonus' AND t.status = 'approved'), 0) AS bonus_earned
       FROM users u JOIN linked l ON l.id = u.id
      WHERE u.role = 'user' ${demoFilter}`
  )
  const ids = new Set(rows.map((r) => r.id))
  const nodes = rows.map((r) => ({
    id: r.id, name: r.name, uid: r.uid, tier: r.tier,
    referredBy: ids.has(r.referred_by) ? r.referred_by : null,
    joinedAt: r.created_at, isDemo: r.is_demo_generated, deactivated: !!r.deactivated_at,
    referrals: Number(r.referral_count), balance: Number(r.balance), bonusEarned: Number(r.bonus_earned)
  }))
  res.json({ nodes })
})

export default router
