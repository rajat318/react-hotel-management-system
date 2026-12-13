import { readFileSync, writeFileSync } from 'node:fs'
import { X509Certificate } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import password from '@inquirer/password'
import mysql from 'mysql2/promise'

export function compareTables(schema, tables) {
  const expected = Array.from(
    schema.matchAll(/^CREATE TABLE (?:IF NOT EXISTS )?\x60?(\w+)/gim),
    (match) => match[1],
  )
  if (!expected.length) throw Error('Empty schema')
  const missing = expected.filter((name) => !tables.includes(name))
  return {
    count: tables.length,
    present: expected.filter((name) => tables.includes(name)),
    missing,
    caseMismatch: missing.filter((name) =>
      tables.some((table) => table.toLowerCase() === name.toLowerCase()),
    ),
  }
}

export async function connectAiven() {
  const { DB_HOST: host, DB_USER: user, DB_PORT, DB_SSL_CA } = process.env
  const port = Number(DB_PORT)
  if (
    !/^[a-z0-9.-]+\.aivencloud\.com$/i.test(host) ||
    !user ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw Object.assign(new Error('Invalid Aiven settings'), {
      code: 'INVALID_AIVEN_SETTINGS',
    })
  const secret = await password({
    message: 'Aiven password (hidden)',
    validate: (value) => !!value,
  })
  let ca = DB_SSL_CA?.replaceAll('\\n', '\n')
  if (!ca) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    try {
      for (;;) {
        const file = await rl.question('Full path to Aiven CA file (ca.pem): ')
        try {
          ca = readFileSync(file.trim().replace(/^["']|["']$/g, ''), 'utf8')
          new X509Certificate(ca)
          break
        } catch {
          console.log(
            'Cannot read a certificate there. Try the full file path.',
          )
        }
      }
    } finally {
      rl.close()
    }
  }
  return mysql.createConnection({
    host,
    port,
    user,
    password: secret,
    database: 'defaultdb',
    ssl: {
      ca,
      rejectUnauthorized: true,
      verifyIdentity: true,
      minVersion: 'TLSv1.2',
    },
    connectTimeout: 15000,
  })
}

async function inspect() {
  const schema = readFileSync(
    new URL('./database/aiven.sql', import.meta.url),
    'utf8',
  )
  const connection = await connectAiven()
  try {
    const [rows] = await connection.query('SHOW TABLES')
    const tables = rows.map((row) => Object.values(row)[0])
    console.log('SHOW TABLES in defaultdb')
    console.table(tables)
    return compareTables(schema, tables)
  } finally {
    await connection.end()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Use an interactive terminal.')
    process.exitCode = 1
  } else {
    process.title = 'Grand Azure | Read-only Aiven check'
    console.log('Grand Azure | defaultdb | Read-only schema check')
    const result = await inspect().catch((error) => ({
      error: /^[A-Z_0-9]+$/.test(error.code) ? error.code : 'CHECK_FAILED',
    }))
    if (result.error) {
      console.error('Check failed:', result.error)
      process.exitCode = 1
    } else {
      console.log('Missing tables:', result.missing.join(', ') || 'None')
      console.log('Case differences:', result.caseMismatch.join(', ') || 'None')
    }
    if (process.env.SCHEMA_SUMMARY === '1') {
      // Only schema names from the repository and counts leave the terminal.
      writeFileSync(
        join(tmpdir(), 'grand-azure-schema-' + process.pid + '.json'),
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
