// Restore a Pulse backup — run with:  npm run restore -- backups/pulse-YYYYMMDD-HHMMSS.dump
// SAFE BY DEFAULT: without --commit it only lists what the backup contains. With --commit it REPLACES the tables in the
// database named by DATABASE_URL with the backup's contents (everything newer than the backup is lost), so stop the API first.
import 'dotenv/config'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { findPgTool } from './backup.js'

const file = process.argv[2]
const commit = process.argv.includes('--commit')
if (!file || file.startsWith('--') || !fs.existsSync(file)) { console.error('Usage: npm run restore -- <backup file> [--commit]'); process.exit(1) }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set. Check server/.env'); process.exit(1) }
const pgRestore = findPgTool('pg_restore')
if (!pgRestore) { console.error('Could not find pg_restore. Set PG_BIN in server/.env (see npm run backup message).'); process.exit(1) }

const args = commit
  ? ['--dbname=' + process.env.DATABASE_URL, '--clean', '--if-exists', '--no-owner', '--single-transaction', file]
  : ['--list', file]
if (!commit) console.log('DRY RUN: listing the backup contents. Add --commit to really restore.\n')
const child = spawn(pgRestore, args, { stdio: 'inherit' })
child.on('close', (code) => {
  if (code === 0) console.log(commit ? '\nRestore complete. Start the API and check your data.' : '\nNothing was changed.')
  else console.error('\npg_restore failed (exit ' + code + '). With --single-transaction nothing was changed.')
  process.exit(code ?? 1)
})
