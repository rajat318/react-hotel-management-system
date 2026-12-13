import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compareTables } from '../check-aiven.js'

const schema = readFileSync(
  new URL('../database/aiven.sql', import.meta.url),
  'utf8',
)

test('empty database reports all schema tables including room_images', () => {
  const result = compareTables(schema, [])
  assert.equal(result.missing.length, 12)
  assert.ok(result.missing.includes('room_images'))
  assert.deepEqual(compareTables(schema, result.missing).missing, [])
})

test('distinguishes case differences and excludes unrelated names from summary', () => {
  const result = compareTables(schema, ['Rooms', 'users', 'unrelated'])
  assert.deepEqual(result.present, ['users'])
  assert.deepEqual(result.caseMismatch, ['rooms'])
  assert.ok(result.missing.includes('rooms'))
  assert.equal(result.count, 3)
  assert.ok(!JSON.stringify(result).includes('unrelated'))
})

test('refuses to report success when the schema cannot be parsed', () => {
  assert.throws(() => compareTables('', []), /Empty schema/)
})
