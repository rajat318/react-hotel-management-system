import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { compareTables, connectAiven } from './check-aiven.js'
import { pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Only execute the audited version of aiven.sql. Review changes before updating.
const reviewed =
  '6bf24e6e9d8e1576a9981dd518ae134f60665bd6a9dc3be1f9af1dec28f5d5fd'
const counts = { room_types: 4, rooms: 6, facilities: 8, settings: 5 }

function requireCheck(ok, code) {
  if (!ok) throw Object.assign(new Error(code), { code })
}

export function plan(source) {
  const sql = source.replaceAll('\r\n', '\n')
  requireCheck(
    createHash('sha256').update(sql).digest('hex') === reviewed,
    'SCHEMA_CHANGED',
  )
  const statements = sql
    .replace(/^--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
  const ddl = statements
    .filter((s) => s.startsWith('CREATE TABLE'))
    .map((s) => s.replace(' IF NOT EXISTS', ''))
  const seeds = statements.filter((s) => /^(INSERT INTO|UPDATE) /.test(s))
  requireCheck(ddl.length === 12 && seeds.length === 18, 'PLAN_INVALID')
  return { ddl, seeds }
}

async function tables(db) {
  const [rows] = await db.query('SHOW TABLES')
  return rows.map((row) => Object.values(row)[0])
}

export async function initialize(db, source, pass) {
  const { ddl, seeds } = plan(source)
  const [[target]] = await db.query(
    'SELECT DATABASE() AS db, @@foreign_key_checks AS checksOn',
  )
  requireCheck(
    target.db === 'defaultdb' && Number(target.checksOn) === 1,
    'WRONG_DATABASE_OR_FK_DISABLED',
  )
  const [[lock]] = await db.query(
    "SELECT GET_LOCK('grand_azure_defaultdb_init',0) AS acquired",
  )
  requireCheck(Number(lock.acquired) === 1, 'INITIALIZER_BUSY')
  // The dedicated connection releases its advisory lock on close.
  requireCheck((await tables(db)).length === 0, 'DATABASE_NOT_EMPTY')
  pass('Verified empty defaultdb')
  await db.query('SET NAMES utf8mb4')
  for (const statement of ddl) await db.query(statement)
  const actual = await tables(db)
  const diff = compareTables(source, actual)
  requireCheck(
    actual.length === 12 && !diff.missing.length,
    'TABLE_CHECK_FAILED',
  )
  pass('All 12 tables created')
  const [constraints] = await db.query(
    'SELECT CONSTRAINT_TYPE AS kind FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()',
  )
  for (const [kind, n] of Object.entries({
    'PRIMARY KEY': 12,
    'FOREIGN KEY': 9,
    UNIQUE: 9,
    CHECK: 1,
  })) {
    requireCheck(
      constraints.filter((c) => c.kind === kind).length >= n,
      'CONSTRAINT_CHECK_FAILED',
    )
  }
  const [indexes] = await db.query(
    'SELECT DISTINCT INDEX_NAME AS idx FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()',
  )
  for (const idx of [
    'bookings_room_stay',
    'bookings_customer_request',
    'reviews_one_per_booking',
    'unique_staff_month',
    'password_recovery_limit_expiry',
  ]) {
    requireCheck(
      indexes.some((i) => i.idx === idx),
      'INDEX_CHECK_FAILED',
    )
  }
  pass('Primary keys, foreign keys, uniqueness, checks and indexes verified')
  await db.beginTransaction()
  try {
    for (const statement of seeds) {
      const [result] = await db.query(statement)
      const table = statement.match(/^INSERT INTO (\w+)/)?.[1]
      requireCheck(
        result.affectedRows === (table ? counts[table] : 1),
        'SEED_WRITE_FAILED',
      )
    }
    for (const name of diff.present) {
      const [[row]] = await db.query('SELECT COUNT(*) AS n FROM ' + name)
      requireCheck(Number(row.n) === (counts[name] ?? 0), 'ROW_COUNT_FAILED')
    }
    const [[catalog]] = await db.query(
      "SELECT COUNT(*) AS n FROM rooms r JOIN room_types t ON r.type_id=t.id WHERE r.image IS NOT NULL AND r.status='available'",
    )
    const [[facilities]] = await db.query(
      'SELECT COUNT(*) AS n FROM facilities WHERE image IS NOT NULL',
    )
    const [[settings]] = await db.query(
      "SELECT COUNT(*) AS n FROM settings WHERE (setting_key='maintenance_mode' AND setting_value='0') OR (setting_key='hotel_name' AND setting_value='Grand Azure Hotel') OR setting_key IN ('hotel_address','hotel_phone','hotel_email')",
    )
    requireCheck(
      catalog.n === 6 && facilities.n === 8 && settings.n === 5,
      'CATALOG_CHECK_FAILED',
    )
    await db.commit()
  } catch (error) {
    await db.rollback()
    throw error
  }
  pass(
    'Committed 4 room types, 6 rooms, 8 facilities and 5 settings. Other tables empty at verification.',
  )
  for (const [table, n] of Object.entries(counts)) {
    const [[row]] = await db.query('SELECT COUNT(*) AS n FROM ' + table)
    requireCheck(row.n === n, 'POST_COMMIT_CHECK_FAILED')
  }
  pass('Post-commit catalog verified')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    process.argv[2] !== '--initialize-empty'
  ) {
    console.error('Requires an interactive terminal and --initialize-empty.')
    process.exitCode = 1
  } else {
    process.title = 'Grand Azure | Initialize empty Aiven defaultdb'
    console.log('Initialize empty Aiven defaultdb only. No default accounts.')
    const result = { passed: [] }
    let db
    try {
      const source = readFileSync(
        new URL('./database/aiven.sql', import.meta.url),
        'utf8',
      )
      plan(source)
      db = await connectAiven()
      await initialize(db, source, (message) => {
        result.passed.push(message)
        console.log('PASS', message)
      })
      console.log('PASS Database initialization complete.')
    } catch (error) {
      result.error = /^[A-Z_0-9]+$/.test(error.code)
        ? error.code
        : 'INITIALIZATION_FAILED'
      console.error(
        'FAIL',
        result.error,
        'Inspect current tables before any retry. DDL commits separately.',
      )
      process.exitCode = 1
    } finally {
      await db?.end()
    }
    if (process.env.SCHEMA_SUMMARY === '1') {
      writeFileSync(
        join(tmpdir(), 'grand-azure-init-' + process.pid + '.json'),
        JSON.stringify(result),
        { flag: 'wx', mode: 0o600 },
      )
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    await rl.question(
      'Press Enter when finished reviewing to close this window.',
    )
    rl.close()
  }
}
