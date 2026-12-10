// Recreate your old test accounts from a simple list you write by hand.
//
//   1. Copy  restore-accounts.example.json  to  restore-accounts.json  and edit it.
//   2. node restoreAccounts.js restore-accounts.json          (dry run — shows what would happen)
//   3. node restoreAccounts.js restore-accounts.json --commit (really creates them)
//
// Each account gets the password YOU put in the file (it is hashed before it is
// stored — never saved as plain text). Delete restore-accounts.json afterwards,
// it holds passwords. Emails that already exist are skipped, so re-running is safe.
// Optional "createdAt": "2026-08-24" = the (approximate) date the account was first created. It only sets the
// account's created date; the audit log still honestly records "restored from a hand-written list" with today's date.
// Staff accounts: "role": "admin" with "adminTier": super_admin | finance_admin |
// trading_admin | support_admin.
import fs from 'fs'
import bcrypt from 'bcryptjs'
import { pool } from './src/db.js'
import { generateUid } from './src/utils/uid.js'
import { generateReferralCode } from './src/utils/referralCode.js'
import { checkPassword } from './src/utils/passwordPolicy.js'
import { logAudit } from './src/utils/auditLog.js'

const file = process.argv[2]
const commit = process.argv.includes('--commit')
if (!file) { console.log('Usage: node restoreAccounts.js restore-accounts.json [--commit]'); process.exit(1) }

const TIERS = ['super_admin', 'finance_admin', 'trading_admin', 'support_admin']
const list = JSON.parse(fs.readFileSync(file, 'utf8'))
let made = 0, skipped = 0

for (const a of list) {
  const email = String(a.email || '').trim().toLowerCase()
  const name = String(a.name || '').trim()
  const isAdmin = a.role === 'admin'
  if (!email || !name || !a.password) { console.log(`skip (needs name, email, password): ${email || '(no email)'}`); skipped++; continue }
  const problem = checkPassword(String(a.password), { email, name })
  if (problem) { console.log(`skip ${email}: ${problem}`); skipped++; continue }
  if (isAdmin && a.adminTier && !TIERS.includes(a.adminTier)) { console.log(`skip ${email}: unknown adminTier "${a.adminTier}"`); skipped++; continue }
  const { rows } = await pool.query('SELECT 1 FROM users WHERE email = $1', [email])
  if (rows.length) { console.log(`skip (already exists): ${email}`); skipped++; continue }
  if (!commit) { console.log(`would create: ${email} (${isAdmin ? 'admin ' + (a.adminTier || 'super_admin') : 'client'})`); made++; continue }
  const hash = await bcrypt.hash(String(a.password), 12)
  const uid = await generateUid(isAdmin ? 'admin' : 'user')
  const referralCode = await generateReferralCode(name)
  const createdAt = a.createdAt && !Number.isNaN(Date.parse(a.createdAt)) ? new Date(a.createdAt).toISOString() : new Date().toISOString()
  const { rows: made1 } = await pool.query(
    `INSERT INTO users (name, email, password_hash, uid, referral_code, country, role, admin_tier, email_verified_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now(), $9) RETURNING id`,
    [name, email, hash, uid, referralCode, a.country || null, isAdmin ? 'admin' : 'user', isAdmin ? (a.adminTier || 'super_admin') : null, createdAt]
  )
  await logAudit({ action: 'account_restored', actor: null, targetUserId: made1[0].id, targetUserName: name,
    details: { note: 'Recreated from a hand-written list after data loss; created date is approximate.', approximateCreatedAt: createdAt } })
  console.log(`created: ${email}  ${uid}`)
  made++
}
console.log(`\n${commit ? 'Created' : 'Would create'} ${made}, skipped ${skipped}.${commit ? '' : '  (dry run — add --commit to really create them)'}`)
await pool.end()
