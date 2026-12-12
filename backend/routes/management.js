import { query, transaction } from '../database/db.js'
import { settings } from './catalog.js'
import { rooms } from '../controllers/rooms.js'
import { staff } from '../controllers/staff.js'
import {
  fields,
  choice,
  found,
  ensure,
  id,
  text,
  email,
  phone,
  send,
} from '../validation.js'
import { filters, page } from '../services/pages.js'
const customerColumns =
  'u.id,u.name,u.email,u.status,u.created_at,(SELECT COUNT(*) FROM bookings WHERE user_id=u.id) AS booking_count'
async function customer(q, n, lock = false) {
  return found(
    (
      await q(
        'SELECT ' +
          customerColumns +
          ",u.phone,u.address FROM users u WHERE u.role='user' AND u.id=?" +
          (lock ? ' FOR UPDATE' : ''),
        [n],
      )
    )[0],
  )
}
export function management(api) {
  rooms(api)
  staff(api)
  api.get('/customers', async ({ query: b }, res) => {
    const f = filters(b, ['u.name', 'u.email'], 'u.status', [
      'active',
      'blocked',
    ])
    f.add("u.role='user'")
    send(
      res,
      await page(
        b,
        customerColumns,
        'users u',
        f,
        'u.created_at DESC,u.id DESC',
      ),
    )
  })
  api.get('/customers/:id', async (req, res) =>
    send(res, await customer(query, id(req.params.id))),
  )
  api.patch('/customers/:id', async (req, res) => {
    fields(req.body, ['status'])
    const n = id(req.params.id),
      status = choice(req.body.status, ['active', 'blocked'])
    send(
      res,
      await transaction(async (q) => {
        const u = await customer(q, n, true)
        if (u.status !== status) {
          await q(
            "UPDATE users SET status=?,password_version=password_version+? WHERE id=? AND role='user'",
            [status, Number(status === 'blocked'), n],
          )
          if (status === 'blocked')
            await q('DELETE FROM password_resets WHERE user_id=?', [n])
        }
        return { ...u, status }
      }),
    )
  })
  api.get('/reviews', async ({ query: b }, res) => {
    const f = filters(b, ['u.name', 'r.room_number', 'v.comment'], 'v.status', [
      'approved',
      'pending',
      'rejected',
    ])
    send(
      res,
      await page(
        b,
        'v.id,v.booking_id,u.name AS customer_name,r.room_number,v.rating,v.comment,v.status,v.created_at',
        'reviews v JOIN users u ON v.user_id=u.id JOIN rooms r ON r.id=v.room_id',
        f,
        'v.created_at DESC,v.id DESC',
      ),
    )
  })
  api.patch('/reviews/:id', async (req, res) => {
    fields(req.body, ['status'])
    const n = id(req.params.id),
      status = choice(req.body.status, ['approved', 'rejected'])
    found(
      (await query('UPDATE reviews SET status=? WHERE id=?', [status, n]))
        .affectedRows,
    )
    send(res, { id: n, status })
  })
  api.get('/settings', async (req, res) => send(res, await settings()))
  api.patch('/settings', async (req, res) => {
    const validators = {
      hotel_name: (v) => text(v, 150, true),
      hotel_email: (v) => (v === '' ? '' : email(v)),
      hotel_phone: (v) => phone(v, 32),
      hotel_address: (v) => text(v, 500),
      maintenance_mode: (v) => {
        ensure(typeof v === 'boolean')
        return v ? '1' : '0'
      },
    }
    fields(req.body, Object.keys(validators))
    send(
      res,
      await transaction(async (q) => {
        for (const k of Object.keys(req.body).sort()) {
          const value = validators[k](req.body[k])
          await q(
            'INSERT INTO settings(setting_key,setting_value) VALUES(?,?) ON DUPLICATE KEY UPDATE setting_value=?',
            [k, value, value],
          )
        }
        return settings(q)
      }),
    )
  })
}
