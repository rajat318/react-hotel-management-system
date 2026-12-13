import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialize, plan } from '../init-aiven.js'

const schema = readFileSync(
  new URL('../database/aiven.sql', import.meta.url),
  'utf8',
)
test('only audited schema and catalog seeds are accepted', () => {
  const { ddl, seeds } = plan(schema)
  assert.equal(ddl.length, 12)
  assert.equal(seeds.length, 18)
  assert.ok(ddl.every((s) => /^CREATE TABLE \w+ \(/.test(s)))
  assert.ok(
    seeds.every((s) =>
      /^(INSERT INTO (rooms|room_types|facilities|settings) |UPDATE (rooms|facilities) SET image=)/.test(
        s,
      ),
    ),
  )
  assert.throws(() => plan(schema + 'SELECT 1;'), { code: 'SCHEMA_CHANGED' })
})
for (const [db, checksOn, acquired, existing, code] of [
  ['other', 1, 1, [], 'WRONG_DATABASE_OR_FK_DISABLED'],
  ['defaultdb', 0, 1, [], 'WRONG_DATABASE_OR_FK_DISABLED'],
  ['defaultdb', 1, 0, [], 'INITIALIZER_BUSY'],
  ['defaultdb', 1, 1, [{ name: 'existing' }], 'DATABASE_NOT_EMPTY'],
]) {
  test('no writes when preflight fails: ' + db + ' ' + code, async () => {
    const connection = {
      async query(sql) {
        if (sql.startsWith('SELECT DATABASE')) return [[{ db, checksOn }]]
        if (sql.startsWith('SELECT GET_LOCK')) return [[{ acquired }]]
        if (sql === 'SHOW TABLES') return [existing]
        assert.fail('Unexpected write')
      },
    }
    await assert.rejects(
      initialize(connection, schema, () => {}),
      { code },
    )
  })
}

for (const failure of [true, false]) {
  test(
    failure
      ? 'seed errors roll back'
      : 'checks schema and commits catalog only once',
    async () => {
      const tables = []
      const events = []
      const totals = { rooms: 6, facilities: 8, settings: 5, room_types: 4 }
      const connection = {
        async query(sql) {
          if (sql.startsWith('SELECT DATABASE'))
            return [[{ db: 'defaultdb', checksOn: 1 }]]
          if (sql.startsWith('SELECT GET_LOCK')) return [[{ acquired: 1 }]]
          if (sql === 'SHOW TABLES') return [tables]
          if (sql.startsWith('SET NAMES')) return []
          if (sql.startsWith('CREATE TABLE'))
            return tables.push({ name: sql.split(' ')[2] })
          if (sql.includes('TABLE_CONSTRAINTS'))
            return [
              [...schema.matchAll(/PRIMARY KEY|FOREIGN KEY|UNIQUE|CHECK/g)].map(
                ([kind]) => ({ kind }),
              ),
            ]
          if (sql.includes('STATISTICS'))
            return [
              [...schema.matchAll(/KEY (\w+) \(/g)].map(([, idx]) => ({ idx })),
            ]
          if (sql.startsWith('INSERT INTO'))
            return [{ affectedRows: failure ? 0 : totals[sql.split(' ')[2]] }]
          if (sql.startsWith('UPDATE')) return [{ affectedRows: 1 }]
          if (sql.startsWith('SELECT COUNT'))
            return [[{ n: totals[sql.split(' ')[5]] ?? 0 }]]
          assert.fail('Unexpected statement')
        },
        beginTransaction() {
          events.push('begin')
        },
        rollback() {
          events.push('rollback')
        },
        commit() {
          events.push('commit')
        },
      }
      const run = initialize(connection, schema, () => {})
      if (failure) await assert.rejects(run, { code: 'SEED_WRITE_FAILED' })
      else await run
      assert.deepEqual(events, ['begin', failure ? 'rollback' : 'commit'])
    },
  )
}
