import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import promptPassword from '@inquirer/password'
import bcrypt from 'bcrypt'
import { createInterface } from 'node:readline/promises'
import { adminEmail, createAdmin } from './administrator.js'
import { password } from './validation.js'
import { connectAiven } from './check-aiven.js'

const aiven = process.argv.includes('--aiven')
const report = { created: false, verified: false, live: false }
let connection
try {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw Error('Run this command in an interactive terminal.')
  }
  if (aiven) {
    process.title = 'Grand Azure | Aiven administrator setup'
    console.log('Grand Azure | Aiven defaultdb | Administrator setup')
    connection = await connectAiven()
    const [[target]] = await connection.query('SELECT DATABASE() AS db')
    if (target.db !== 'defaultdb') throw Error('Unexpected database.')
  } else {
    const { env } = await import('./config/index.js')
    if (
      process.argv.includes('--cloud') &&
      (!env.db.ssl || ['localhost', '127.0.0.1', '::1'].includes(env.db.host))
    ) {
      throw Error('Configure a remote MySQL host and verified TLS for --cloud.')
    }
    connection = (await import('./database/db.js')).pool
  }
  const query = async (sql, args) => (await connection.execute(sql, args))[0]
  const find = () =>
    query('SELECT role,status,password FROM users WHERE email=?', [adminEmail])
  const existing = await find()
  if (existing.length)
    throw Object.assign(new Error(), { code: 'ER_DUP_ENTRY' })
  console.log('PASS Email is available. Choose a unique admin password.')
  const secret = await promptPassword({
    message: 'New admin password (hidden)',
    validate(value) {
      try {
        password(value)
        return true
      } catch (error) {
        return error.message
      }
    },
  })
  await promptPassword({
    message: 'Confirm new admin password (hidden)',
    validate: (value) =>
      value === secret || 'Passwords do not match. Repeat the new password.',
  })
  await createAdmin(secret, query)
  report.created = true
  console.log('PASS Administrator created.')
  const rows = await find()
  const [account] = rows
  if (
    rows.length !== 1 ||
    account.role !== 'admin' ||
    account.status !== 'active' ||
    bcrypt.getRounds(account.password) !== 12 ||
    !(await bcrypt.compare(secret, account.password))
  ) {
    throw Error(
      'Account verification failed. Check the existing account before retrying.',
    )
  }
  report.verified = true
  console.log('PASS One active administrator and bcrypt hash verified.')
  if (aiven && process.argv.includes('--verify-live')) {
    await connection.end()
    connection = null
    const { verifyAdmin } = await import('./tests/live-admin.js')
    await verifyAdmin(adminEmail, secret)
    report.live = true
    console.log(
      'PASS Live admin sign-in, dashboard redirect and dashboard API.',
    )
  }
} catch (error) {
  report.error = /^[A-Z_0-9]+$/.test(error.code) ? error.code : 'SETUP_FAILED'
  console.error(
    'FAIL',
    error.code === 'ER_DUP_ENTRY'
      ? 'Email already registered. No account changed.'
      : 'Setup or verification failed. Check the last successful step.',
  )
  process.exitCode = 1
} finally {
  await connection?.end()
  if (aiven && process.stdin.isTTY && process.stdout.isTTY) {
    if (process.env.ADMIN_SUMMARY === '1') {
      writeFileSync(
        join(tmpdir(), 'grand-azure-admin-' + process.pid + '.json'),
        JSON.stringify(report),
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
