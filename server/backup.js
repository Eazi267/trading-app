// Pulse database backup — run with:  npm run backup
// Makes one compressed snapshot of the whole database with pg_dump (Postgres' own backup tool) and keeps the newest
// KEEP copies. Read-only on the database: it never changes any data. Restore with:  npm run restore -- <file>
import 'dotenv/config'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const DIR = process.env.BACKUP_DIR || path.join(here, 'backups')
const KEEP = Number(process.env.BACKUP_KEEP || 14)
const EXE = process.platform === 'win32' ? '.exe' : ''

// Find pg_dump: PG_BIN override, then PATH, then the usual Windows install folders (newest version first).
export function findPgTool(name) {
  const candidates = []
  if (process.env.PG_BIN) candidates.push(path.join(process.env.PG_BIN, name + EXE))
  candidates.push(name + EXE)
  if (process.platform === 'win32') {
    const root = 'C:\\Program Files\\PostgreSQL'
    if (fs.existsSync(root)) {
      const versions = fs.readdirSync(root).filter((v) => /^\d+/.test(v)).sort((a, b) => parseInt(b) - parseInt(a))
      for (const v of versions) candidates.push(path.join(root, v, 'bin', name + EXE))
    }
  }
  for (const c of candidates) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8' })
    if (!r.error && r.status === 0) return c
  }
  return null
}

function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

async function main() {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set. Check server/.env'); process.exit(1) }
  const pgDump = findPgTool('pg_dump')
  if (!pgDump) {
    console.error('Could not find pg_dump. Install PostgreSQL client tools, or set PG_BIN in server/.env to the folder that contains it,')
    console.error('e.g. PG_BIN=C:\\Program Files\\PostgreSQL\\19\\bin')
    process.exit(1)
  }
  fs.mkdirSync(DIR, { recursive: true })
  const file = path.join(DIR, `pulse-${stamp()}.dump`)
  // -Fc = compressed "custom" format (restorable with pg_restore); --no-owner keeps it portable between PCs.
  const child = spawn(pgDump, ['--dbname=' + process.env.DATABASE_URL, '-Fc', '--no-owner', '-f', file], { stdio: ['ignore', 'inherit', 'inherit'] })
  const code = await new Promise((resolve) => child.on('close', resolve))
  if (code !== 0) { try { fs.unlinkSync(file) } catch { /* partial file */ } console.error('Backup FAILED (pg_dump exit code ' + code + '). No file was kept.\nIf the message above says "version mismatch", pg_dump is older than your database: set PG_BIN in server/.env to the bin folder of the SAME Postgres version as your server.'); process.exit(1) }
  const mb = (fs.statSync(file).size / 1048576).toFixed(2)
  console.log(`Backup saved: ${file} (${mb} MB)`)

  // Keep only the newest KEEP backups.
  const all = fs.readdirSync(DIR).filter((f) => /^pulse-\d{8}-\d{6}\.dump$/.test(f)).sort()
  for (const old of all.slice(0, Math.max(0, all.length - KEEP))) { fs.unlinkSync(path.join(DIR, old)); console.log('Removed old backup: ' + old) }

  console.log('\nIMPORTANT: copy the newest file to a second place (USB drive, OneDrive, another PC). A backup on the same drive dies with it.')
  console.log(process.env.KYC_ENCRYPTION_KEY
    ? 'Also keep a private copy of KYC_ENCRYPTION_KEY (from server/.env). Without it, stored ID documents in any backup cannot be read. Never store the key in the same folder as the backups.'
    : 'Note: KYC_ENCRYPTION_KEY is not set in server/.env.')
}
main()
