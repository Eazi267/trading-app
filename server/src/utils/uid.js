import { pool } from '../db.js'
import { getIdPrefix, ensureIdPrefix } from './idPrefix.js'

// Every public ID in Pulse (account, transaction, support case) has the same shape:
//
//     XM - C - K7R4 - M2QX - 9
//     XM    company letters (Business Settings)
//     C     what it is: C client / A admin account, D deposit, W withdrawal ... T support case (list in migration 035)
//     K7R4-M2QX   8 random characters. NOT a running number and NOT a date, so an ID tells nobody how many
//                 accounts or transactions exist, or when they were made.
//     9     check character: a mistyped or misread ID is caught instead of silently pointing at something else
//
// The random part comes from the database (random_ref(), migration 035), which uses a strong random source.
// Transactions and support cases get theirs from a trigger; accounts get theirs here.

export const REF_ALPHABET = '23456789BCDFGHJKMNPQRSTVWXZ' // 27 symbols: no vowels, no 0/O, no 1/I/L
const WEIGHTS = [1, 2, 4, 5, 7, 8, 10, 11, 13]
const SHAPE = /^([A-Z]{2,4})-([A-Z])-([2-9BCDFGHJKMNPQRSTVWXZ]{4})-([2-9BCDFGHJKMNPQRSTVWXZ]{4})-([2-9BCDFGHJKMNPQRSTVWXZ])$/

// The check character for a type letter and the 8 random characters. Must give the same answer as ref_check() in SQL.
export function refCheck(letter, body) {
  let total = (letter.charCodeAt(0) - 64) * WEIGHTS[0]
  for (let i = 0; i < 8; i++) total += REF_ALPHABET.indexOf(body[i]) * WEIGHTS[i + 1]
  return REF_ALPHABET[total % 27]
}

// Is this text a well-formed ID of the new kind (any company letters)? Returns the parts, or null.
export function parseRef(value) {
  const m = SHAPE.exec(String(value || '').trim().toUpperCase())
  if (!m) return null
  const [, prefix, letter, a, b, check] = m
  if (refCheck(letter, a + b) !== check) return null
  return { prefix, letter, body: a + b, check }
}

export const isValidRef = (value) => parseRef(value) !== null

// An ID the way a person might type it: capitals, no spaces, any dash style.
export function cleanRefInput(text) {
  return String(text || '').toUpperCase().replace(/[\s‐-―−]+/g, '-').replace(/^-+|-+$/g, '')
}

// A new, unused account ID. (The unique index on users.uid is the final guard; a clash is about 1 in 300 billion.)
export async function generateUid(role = 'user') {
  const prefix = await getIdPrefix()
  const letter = role === 'admin' ? 'A' : 'C'
  for (let attempt = 0; attempt < 10; attempt++) {
    const { rows } = await pool.query('SELECT random_ref($1, $2) AS ref', [prefix, letter])
    const taken = await pool.query('SELECT 1 FROM users WHERE uid = $1', [rows[0].ref])
    if (!taken.rows[0]) return rows[0].ref
  }
  throw new Error('Could not find an unused account ID. Try again.')
}

// Runs at startup (safe to repeat): fills in an ID wherever one is missing (an account, transaction or support case
// created before IDs existed). IDs that are already there are NEVER touched here: an ID, once given out, does not
// change by itself. Replacing old-style IDs is a deliberate admin action (utils/reissueIds.js).
export async function backfillIds() {
  const lock = await pool.query('SELECT pg_try_advisory_lock(7270001) AS ok')
  if (!lock.rows[0].ok) return
  try {
    const prefix = await ensureIdPrefix()
    if (!prefix) return
    const { rows: missing } = await pool.query('SELECT id, role FROM users WHERE uid IS NULL ORDER BY created_at, id')
    for (const u of missing) {
      await pool.query('UPDATE users SET uid = $1 WHERE id = $2', [await generateUid(u.role), u.id])
    }
    const tx = await pool.query(
      `UPDATE transactions SET ref = random_ref($1, ref_letter(type::text)) WHERE ref IS NULL`, [prefix])
    const cases = await pool.query(`UPDATE support_cases SET ref = random_ref($1, 'T') WHERE ref IS NULL`, [prefix])
    if (missing.length || tx.rowCount || cases.rowCount) {
      console.log(`IDs: gave ${missing.length} account(s), ${tx.rowCount} transaction(s) and ${cases.rowCount} support case(s) an ID (prefix ${prefix}).`)
    }
  } finally {
    await pool.query('SELECT pg_advisory_unlock(7270001)')
  }
}
