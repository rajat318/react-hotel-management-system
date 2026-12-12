import mysql from 'mysql2/promise'
import { env } from '../config/index.js'
export const pool = mysql.createPool(env.db)
function runner(db) {
  return async (sql, args = []) => (await db.execute(sql, args))[0]
}
export const query = runner(pool)
export async function transaction(fn) {
  const db = await pool.getConnection()
  try {
    // Locked room rows serialize writers. Reads after waiting must see the latest committed stay.
    await db.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED')
    await db.beginTransaction()
    const result = await fn(runner(db))
    await db.commit()
    return result
  } catch (e) {
    await db.rollback()
    throw e
  } finally {
    db.release()
  }
}
