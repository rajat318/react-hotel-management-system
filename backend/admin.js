import bcrypt from 'bcrypt'
import { query, pool } from './database/db.js'
import { email, password, text } from './validation.js'
try {
  const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = process.env
  await query(
    "INSERT INTO users(name,email,password,role) VALUES(?,?,?,'admin')",
    [
      text(ADMIN_NAME, 100, true),
      email(ADMIN_EMAIL),
      await bcrypt.hash(password(ADMIN_PASSWORD), 12),
    ],
  )
  console.log('Administrator created.')
} catch {
  console.error(
    'Admin creation failed. Check credentials, database and email uniqueness.',
  )
  process.exitCode = 1
} finally {
  await pool.end()
}
