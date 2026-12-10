// Re-enter the TEST deposits for your restored accounts, as approved deposits dated TODAY (nothing is backdated).
//   node seedTestData.js            (dry run: shows what it would add)
//   node seedTestData.js --commit   (adds them)
// Amounts come from the totals visible in your old screenshots. Session profits are NOT typed in: run real sessions
// in the app (Market Conditions Panel makes that easy) so results are calculated, not entered by hand.
// Every deposit carries a note saying it is re-entered test data, and each one is written to the audit log.
import { pool } from './src/db.js'
import { logAudit } from './src/utils/auditLog.js'

const commit = process.argv.includes('--commit')
const NOTE = 'Test data re-entered after data loss'
const SEEDS = [
  { email: 'sjhan8965@gmail.com', deposits: [200] },
  { email: 'shahidulislam77777@gmail.com', deposits: [10, 10, 379] }
]

const { rows: admins } = await pool.query("SELECT id, name FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")
if (!admins.length) { console.log('No admin account found. Run restoreAccounts.js first.'); await pool.end(); process.exit(1) }
const admin = admins[0]

let added = 0
for (const seed of SEEDS) {
  const { rows } = await pool.query('SELECT id, name FROM users WHERE email = $1', [seed.email])
  if (!rows.length) { console.log(`skip (account not found): ${seed.email}`); continue }
  const user = rows[0]
  const { rows: existing } = await pool.query('SELECT 1 FROM transactions WHERE user_id = $1 AND note = $2 LIMIT 1', [user.id, NOTE])
  if (existing.length) { console.log(`skip (already seeded): ${seed.email}`); continue }
  for (const amount of seed.deposits) {
    if (!commit) { console.log(`would add: $${amount.toFixed(2)} deposit for ${seed.email}`); added++; continue }
    const { rows: tx } = await pool.query(
      `INSERT INTO transactions (user_id, type, amount, method, chain, status, reviewed_by, reviewed_at, note)
       VALUES ($1, 'deposit', $2, 'usdt', 'BEP20 (BSC)', 'approved', $3, now(), $4) RETURNING id`,
      [user.id, amount.toFixed(2), admin.id, NOTE]
    )
    await logAudit({ action: 'deposit_approved', actor: admin, targetUserId: user.id, targetUserName: user.name,
      details: { transactionId: tx[0].id, amount, note: NOTE } })
    console.log(`added: $${amount.toFixed(2)} deposit for ${seed.email}`)
    added++
  }
}
console.log(`\n${commit ? 'Added' : 'Would add'} ${added} deposit(s).${commit ? '' : '  (dry run: add --commit to really add them)'}`)
await pool.end()
