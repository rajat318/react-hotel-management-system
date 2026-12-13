import bcrypt from 'bcrypt'
import { password } from './validation.js'

export const adminEmail = 'rajatbanerjee1224@gmail.com'

export async function createAdmin(secret, query) {
  const hash = await bcrypt.hash(password(secret), 12)
  await query(
    "INSERT INTO users(name,email,password,role) VALUES(?,?,?,'admin')",
    ['Rajat Banerjee', adminEmail, hash],
  )
}
