import { randomUUID } from 'crypto'
import { pool } from '../db.js'
import { getIdPrefix } from './idPrefix.js'

// "Update existing IDs": the deliberate, one-time tool for replacing old-style IDs (running numbers, dates, an old company
// prefix) with the random structured kind. An ID never changes by itself; this only runs when a Super Admin asks.
//
// What it does, in ONE database transaction (all or nothing):
//   1. Every account, transaction and support case whose ID is not a well-formed new-style ID with the CURRENT company
//      letters gets a new one.
//        - already new-style but with other company letters: only the letters change, the random part stays.
//        - old style: a brand new random ID.
//   2. The old value is written to id_aliases, so the old ID still finds the record (search, ID lookup).
//   3. Places that quote an ID as text are updated to the new one: notifications, the details of bonus transactions,
//      and the saved summaries of case resolutions. Things that are history by design stay exactly as they were
//      written: the audit log (append-only), emails already sent, messages typed in a case.

// Fixed text on purpose, never built from user input.
const KINDS = [
  { kind: 'account', table: 'users', col: 'uid', letter: "CASE WHEN role = 'admin' THEN 'A' ELSE 'C' END" },
  { kind: 'transaction', table: 'transactions', col: 'ref', letter: 'ref_letter(type::text)' },
  { kind: 'case', table: 'support_cases', col: 'ref', letter: "'T'" }
]

const TOKEN = /\b[A-Z]{2,4}-[A-Z]-[0-9A-Z]+(?:-[0-9A-Z]+){1,3}\b/g

export async function idsStatus() {
  const prefix = await getIdPrefix()
  const kinds = {}
  for (const k of KINDS) {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE ref_valid(${k.col}) AND ${k.col} LIKE $1 || '-%')::int AS current,
              count(*) FILTER (WHERE ref_valid(${k.col}) AND ${k.col} NOT LIKE $1 || '-%')::int AS other_letters,
              count(*) FILTER (WHERE NOT ref_valid(${k.col}))::int AS old_style
         FROM ${k.table} WHERE ${k.col} IS NOT NULL`, [prefix])
    kinds[k.kind] = { total: rows[0].total, current: rows[0].current, otherLetters: rows[0].other_letters, oldStyle: rows[0].old_style }
  }
  const toUpdate = Object.values(kinds).reduce((n, k) => n + k.otherLetters + k.oldStyle, 0)
  return { prefix, kinds, toUpdate }
}

// Replaces every old ID quoted inside a text (or inside JSON turned into text) using the old -> new map.
function patchText(text, map) {
  let changed = false
  const out = text.replace(TOKEN, (t) => { const n = map.get(t); if (n) { changed = true; return n } return t })
  return changed ? out : null
}

async function patchQuotedIds(db, map) {
  let touched = 0
  // [table, columns that hold text, columns that hold JSON]
  const targets = [
    ['notifications', ['title', 'message'], ['meta']],
    ['transactions', [], ['details']],
    ['support_actions', [], ['params', 'result']]
  ]
  for (const [table, textCols, jsonCols] of targets) {
    const cols = [...textCols, ...jsonCols]
    const where = cols.map((c) => `${c}::text ~ '[A-Z]{2,4}-[A-Z]-[0-9A-Z]+-[0-9A-Z]+'`).join(' OR ')
    const { rows } = await db.query(`SELECT id, ${cols.map((c) => `${c}::text AS ${c}`).join(', ')} FROM ${table} WHERE ${where}`)
    for (const row of rows) {
      const sets = []; const values = [row.id]
      for (const c of cols) {
        if (row[c] === null) continue
        const patched = patchText(row[c], map)
        if (patched === null) continue
        values.push(patched)
        sets.push(`${c} = $${values.length}${jsonCols.includes(c) ? '::jsonb' : ''}`)
      }
      if (sets.length) { await db.query(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = $1`, values); touched++ }
    }
  }
  return touched
}

// The run itself. Returns counts, or { error } when someone else is already running it.
export async function reissueIds({ actorId }) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const lock = await db.query('SELECT pg_try_advisory_xact_lock(7270002) AS ok')
    if (!lock.rows[0].ok) { await db.query('ROLLBACK'); return { error: 'IDs are already being updated. Wait a moment and look again.' } }
    const prefix = await getIdPrefix()
    const batch = randomUUID()
    const map = new Map()
    const counts = {}
    for (const k of KINDS) {
      const { rows } = await db.query(
        `WITH old AS (
           SELECT id, ${k.col} AS old_value, ${k.letter} AS letter FROM ${k.table}
            WHERE ${k.col} IS NOT NULL AND NOT (ref_valid(${k.col}) AND ${k.col} LIKE $1 || '-%')
         ), upd AS (
           UPDATE ${k.table} t
              SET ${k.col} = CASE WHEN ref_valid(old.old_value) THEN $1 || substr(old.old_value, strpos(old.old_value, '-'))
                                  ELSE random_ref($1, old.letter) END
             FROM old WHERE t.id = old.id
           RETURNING t.id, t.${k.col} AS new_value
         )
         SELECT old.id, old.old_value, upd.new_value FROM old JOIN upd USING (id)`, [prefix])
      counts[k.kind] = rows.length
      if (!rows.length) continue
      await db.query(
        `INSERT INTO id_aliases (kind, entity_id, old_value, new_value, batch, changed_by)
         SELECT $1, t.id, t.old_value, t.new_value, $2, $3 FROM unnest($4::int[], $5::text[], $6::text[]) AS t(id, old_value, new_value)`,
        [k.kind, batch, actorId, rows.map((r) => r.id), rows.map((r) => r.old_value), rows.map((r) => r.new_value)])
      for (const r of rows) map.set(r.old_value, r.new_value)
    }
    // A resolution that points at a support case shows that case's (possibly new) reference.
    await db.query('UPDATE support_actions a SET case_ref = sc.ref FROM support_cases sc WHERE a.support_case_id = sc.id AND a.case_ref IS DISTINCT FROM sc.ref')
    const quoted = map.size ? await patchQuotedIds(db, map) : 0
    await db.query('COMMIT')
    return { prefix, batch, counts, quoted, total: counts.account + counts.transaction + counts.case }
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    db.release()
  }
}

// Finds what an ID belongs to, whether it is the current ID or an old one that was replaced.
// Returns [{ kind, id, current, matchedOld, userId, userName, label }].
export async function lookupId(q) {
  const exact = q
  const found = []
  const seen = new Set()
  const push = (item) => { const key = item.kind + ':' + item.id; if (!seen.has(key)) { seen.add(key); found.push(item) } }
  const loadByIds = async (kind, ids, matchedOld) => {
    if (!ids.length) return
    if (kind === 'account') {
      const { rows } = await pool.query('SELECT id, uid, name, role FROM users WHERE id = ANY($1)', [ids])
      rows.forEach((r) => push({ kind, id: r.id, current: r.uid, matchedOld, userId: r.id, userName: r.name, label: `${r.role === 'admin' ? 'Staff' : 'Client'} account` }))
    } else if (kind === 'transaction') {
      const { rows } = await pool.query('SELECT t.id, t.ref, t.type, t.amount::text AS amount, t.user_id, u.name FROM transactions t JOIN users u ON u.id = t.user_id WHERE t.id = ANY($1)', [ids])
      rows.forEach((r) => push({ kind, id: r.id, current: r.ref, matchedOld, userId: r.user_id, userName: r.name, label: `${String(r.type).replace(/_/g, ' ')} · $${Number(r.amount).toFixed(2)}` }))
    } else {
      const { rows } = await pool.query('SELECT sc.id, sc.ref, sc.subject, sc.user_id, u.name FROM support_cases sc JOIN users u ON u.id = sc.user_id WHERE sc.id = ANY($1)', [ids])
      rows.forEach((r) => push({ kind, id: r.id, current: r.ref, matchedOld, userId: r.user_id, userName: r.name, label: `Support case · ${r.subject}` }))
    }
  }
  const direct = await Promise.all([
    pool.query('SELECT id FROM users WHERE upper(uid) = $1', [exact]),
    pool.query('SELECT id FROM transactions WHERE upper(ref) = $1', [exact]),
    pool.query('SELECT id FROM support_cases WHERE upper(ref) = $1', [exact])
  ])
  await loadByIds('account', direct[0].rows.map((r) => r.id), false)
  await loadByIds('transaction', direct[1].rows.map((r) => r.id), false)
  await loadByIds('case', direct[2].rows.map((r) => r.id), false)
  const old = await pool.query('SELECT DISTINCT kind, entity_id FROM id_aliases WHERE upper(old_value) = $1', [exact])
  for (const kind of ['account', 'transaction', 'case']) await loadByIds(kind, old.rows.filter((r) => r.kind === kind).map((r) => r.entity_id), true)
  // A piece of an ID (for example "K7R4-M2QX") finds it too.
  if (!found.length && exact.length >= 6) {
    const like = '%' + exact.replace(/[%_\\]/g, '') + '%'
    const part = await Promise.all([
      pool.query('SELECT id FROM users WHERE upper(uid) LIKE $1 LIMIT 10', [like]),
      pool.query('SELECT id FROM transactions WHERE upper(ref) LIKE $1 LIMIT 10', [like]),
      pool.query('SELECT id FROM support_cases WHERE upper(ref) LIKE $1 LIMIT 10', [like])
    ])
    await loadByIds('account', part[0].rows.map((r) => r.id), false)
    await loadByIds('transaction', part[1].rows.map((r) => r.id), false)
    await loadByIds('case', part[2].rows.map((r) => r.id), false)
  }
  return found
}
