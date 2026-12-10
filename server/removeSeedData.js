// Removes the TEST deposits that seedTestData.js added (the ones whose note is "Test data re-entered after data loss").
//   node removeSeedData.js            (dry run: shows what it would remove, changes nothing)
//   node removeSeedData.js --commit   (really removes them)
// Only rows with that exact note are touched; real deposits and every other account are left alone.
// Each removal is written to the audit log as "transaction_deleted", so the history stays honest:
// the log still shows the deposit was added, and then removed.
import { pool } from './src/db.js'
import { logAudit } from './src/utils/auditLog.js'

const commit = process.argv.includes('--commit')
const NOTE = 'Test data re-entered after data loss'

const { rows: admins } = await pool.query("SELECT id, name FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")
const admin = admins[0] || null

const { rows } = await pool.query(
  `SELECT t.id, t.amount, t.user_id, u.email, u.name
     FROM transactions t JOIN users u ON u.id = t.user_id
    WHERE t.note = $1 AND t.type = 'deposit'
    ORDER BY t.id`, [NOTE]
)

if (!rows.length) { console.log('Nothing to remove: no seeded test deposits found.'); await pool.end(); process.exit(0) }

let removed = 0
for (const r of rows) {
  const label = `$${Number(r.amount).toFixed(2)} deposit (id ${r.id}) for ${r.email}`
  if (!commit) { console.log(`would remove: ${label}`); removed++; continue }
  try {
    await pool.query('DELETE FROM transactions WHERE id = $1', [r.id])
  } catch (err) {
    console.log(`could not remove ${label}: ${err.message}`)
    continue
  }
  await logAudit({ action: 'transaction_deleted', actor: admin, targetUserId: r.user_id, targetUserName: r.name,
    details: { transactionId: r.id, amount: Number(r.amount), type: 'deposit', reason: 'Seeded test deposit removed', note: NOTE } })
  console.log(`removed: ${label}`)
  removed++
}
console.log(`\n${commit ? 'Removed' : 'Would remove'} ${removed} deposit(s).${commit ? '' : '  (dry run: add --commit to really remove them)'}`)
await pool.end()
