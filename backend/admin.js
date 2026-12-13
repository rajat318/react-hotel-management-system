import promptPassword from '@inquirer/password'
import { pool } from './database/db.js'
import { env } from './config/index.js'
import { adminEmail, createAdmin } from './administrator.js'
import { password } from './validation.js'

try {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw Error('Run this command in an interactive terminal.')
  }
  if (
    process.argv.includes('--cloud') &&
    (!env.db.ssl || ['localhost', '127.0.0.1', '::1'].includes(env.db.host))
  ) {
    throw Error('Configure a remote MySQL host and verified TLS for --cloud.')
  }
  console.log(`Creating ${adminEmail} on ${env.db.host}/${env.db.database}`)
  const secret = await promptPassword({
    message: 'Admin password',
    validate(value) {
      try {
        password(value)
        return true
      } catch (error) {
        return error.message
      }
    },
  })
  const confirmation = await promptPassword({ message: 'Confirm password' })
  if (secret !== confirmation) throw Error('Passwords do not match.')
  await createAdmin(secret)
  console.log('Administrator created.')
} catch (error) {
  console.error(
    error.code === 'ER_DUP_ENTRY'
      ? 'Email already registered. No account changed.'
      : error.constructor === Error && !error.code
        ? error.message
        : 'Admin creation cancelled or failed.',
  )
  process.exitCode = 1
} finally {
  await pool.end()
}
