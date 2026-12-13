import {
  occupied,
  stayDates,
  requireCurrentStay,
} from '../services/availability.js'
import { query } from '../database/db.js'
import { id, money, send, found, ensure } from '../validation.js'
export async function settings(q = query) {
  const rows = await q(
    "SELECT setting_key,setting_value FROM settings WHERE setting_key IN ('hotel_name','hotel_phone','hotel_address','hotel_email','maintenance_mode')",
  )
  const result = Object.fromEntries(
    rows.map((r) => [r.setting_key, r.setting_value]),
  )
  result.maintenance_mode = result.maintenance_mode === '1'
  return result
}
export function hotel(s) {
  return {
    name: s.hotel_name,
    email: s.hotel_email,
    phone: s.hotel_phone,
    address: s.hotel_address,
  }
}
const rooms =
  'SELECT r.*,t.name AS type_name FROM rooms r JOIN room_types t ON t.id=r.type_id'
export function catalog(api) {
  api.get('/settings/public', async (req, res) => {
    const s = await settings()
    send(res, { hotel: hotel(s), maintenanceMode: s.maintenance_mode })
  })
  api.get('/facilities', async ({ query: b }, res) =>
    send(res, {
      facilities: await query(
        'SELECT * FROM facilities ORDER BY id' +
          (b.limit ? ' LIMIT ' + id(b.limit, 100) : ''),
      ),
    }),
  )
  api.get('/rooms', async ({ query: b }, res) => {
    const featured = ['true', '1'].includes(b.featured)
    let sql = rooms + " WHERE r.status='available'"
    const args = []

    if (b.type) {
      sql += ' AND r.type_id=?'
      args.push(id(b.type))
    }
    if (b.guests) {
      sql += ' AND r.capacity>=?'
      args.push(id(b.guests, 100))
    }
    if (b.max_price) {
      sql += ' AND r.price_per_night<=?'
      args.push(money(b.max_price))
    }
    if (b.check_in || b.check_out) {
      const dates = stayDates(b)
      requireCurrentStay(dates)
      sql +=
        ' AND NOT EXISTS (SELECT 1 FROM bookings WHERE room_id=r.id AND ' +
        occupied +
        ')'
      args.push(dates.check_out, dates.check_in)
    }
    const list = await query(
      sql + ' ORDER BY r.id' + (featured ? ' LIMIT 3' : ''),
      args,
    )
    send(res, {
      rooms: list,
      roomTypes: await query('SELECT id,name FROM room_types ORDER BY id'),
      total: list.length,
    })
  })
  api.get('/rooms/:id', async (req, res) => {
    const n = id(req.params.id)
    const room = found((await query(rooms + ' WHERE r.id=?', [n]))[0])
    const reviews = await query(
      "SELECT r.id,r.rating,r.comment,r.created_at,u.name AS user_name FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.room_id=? AND r.status='approved' ORDER BY r.created_at DESC",
      [n],
    )
    send(res, {
      room,
      reviews,
      averageRating: reviews.length
        ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length
        : null,
      totalReviews: reviews.length,
    })
  })
  api.get('/room-images/:file', async (req, res) => {
    const file = req.params.file
    ensure(/^upload_[a-f0-9]{32}\.webp$/.test(file), 404)
    res
      .type('webp')
      .send(
        found(
          (
            await query('SELECT content FROM room_images WHERE filename=?', [
              file,
            ])
          )[0],
        ).content,
      )
  })
}
