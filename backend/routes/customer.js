import { protect } from '../middleware/auth.js'
import { query, transaction } from '../database/db.js'
import {
  fields,
  ensure,
  found,
  id,
  phone,
  send,
  text,
  today,
} from '../validation.js'
import {
  change,
  create,
  invoice,
  payment,
  previous,
  quote,
  source,
  stay,
} from '../services/stays.js'
export function customer(api) {
  const user = protect('user')
  api.get('/rooms/:id/availability', user, async (req, res) => {
    const { id: uid, ...guest } = req.user
    const old =
      req.query.request_key &&
      (await previous(query, uid, req.query.request_key))
    send(
      res,
      old
        ? { booking_id: old.id }
        : {
            ...(await quote(query, id(req.params.id), stay(req.query))),
            guest,
          },
    )
  })
  api.post('/bookings', user, async (req, res) => {
    const data = await create(req.user.id, req.body)
    send(res, data, data.created ? 201 : 200)
  })
  api.get(['/bookings/:id', '/bookings/:id/invoice'], user, async (req, res) =>
    send(res, await invoice(id(req.params.id), req.user.id)),
  )
  api.get('/account', user, async (req, res) => {
    const rows = await query(
      'SELECT b.id,b.check_in,b.check_out,b.guests,b.total_price AS total,' +
        payment +
        ' AS payment_status,b.booking_status,b.invoice_snapshot,r.image AS room_image,r.room_number,t.name AS room_type,v.status AS review_status FROM ' +
        source +
        ' LEFT JOIN reviews v ON v.booking_id=b.id WHERE b.user_id=? ORDER BY b.check_in DESC,b.id DESC',
      [req.user.id],
    )
    const bookings = rows.map(
      ({ invoice_snapshot, room_type, room_number, ...b }) => {
        const past = b.check_out <= today(),
          cancelled = b.booking_status === 'cancelled'
        return {
          ...b,
          room: JSON.parse(invoice_snapshot)?.room ?? {
            number: room_number,
            type: room_type,
          },
          currency: 'INR',
          stay_group: cancelled
            ? 'cancelled'
            : past || b.booking_status === 'completed'
              ? 'completed'
              : 'upcoming',
          can_review: past && !cancelled && !b.review_status,
          can_cancel: b.booking_status === 'confirmed' && b.check_in > today(),
        }
      },
    )
    send(res, { profile: req.user, bookings })
  })
  api.patch('/account/profile', user, async (req, res) => {
    const b = req.body
    fields(b, ['name', 'phone', 'address'])
    const edits = {}
    if ('name' in b) {
      edits.name = text(b.name, 100, true)
      ensure(!/\p{Cc}/u.test(edits.name))
    }
    if ('phone' in b) edits.phone = phone(b.phone)
    if ('address' in b) edits.address = text(b.address, 500)
    await query(
      'UPDATE users SET ' +
        Object.keys(edits)
          .map((k) => k + '=?')
          .join(',') +
        ' WHERE id=?',
      [...Object.values(edits), req.user.id],
    )
    send(res, { ...req.user, ...edits })
  })
  api.post('/bookings/:id/cancel', user, async (req, res) => {
    const n = id(req.params.id)
    const booking = await change(n, 'cancelled', req.user.id)
    send(res, {
      id: n,
      booking_status: 'cancelled',
      payment_status: booking.payment_status,
      stay_group: 'cancelled',
      can_cancel: false,
      can_review: false,
    })
  })
  api.post('/bookings/:id/reviews', user, async (req, res) => {
    const n = id(req.params.id),
      uid = req.user.id
    await transaction(async (q) => {
      const b = found(
        (
          await q(
            'SELECT * FROM bookings WHERE id=? AND user_id=? FOR UPDATE',
            [n, uid],
          )
        )[0],
      )
      ensure(
        b.check_out <= today() &&
          ['confirmed', 'completed'].includes(b.booking_status),
        409,
        'REVIEW_UNAVAILABLE',
        'Reviews open after checkout.',
      )
      await q(
        'INSERT INTO reviews(user_id,room_id,booking_id,rating,comment) VALUES(?,?,?,?,?)',
        [
          uid,
          b.room_id,
          n,
          id(req.body.rating, 5),
          text(req.body.comment, 1000, true),
        ],
      )
    })
    send(res, { id: n, review_status: 'pending', can_review: false }, 201)
  })
}
