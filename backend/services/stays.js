import {
  bookingConflict,
  occupied,
  stayDates,
  requireCurrentStay,
} from './availability.js'
import { createHash } from 'node:crypto'
import { query, transaction } from '../database/db.js'
import { id, ensure, found, days, text, today, email } from '../validation.js'
import { settings, hotel } from '../routes/catalog.js'
export function key(v) {
  ensure(
    typeof v === 'string' &&
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(
        v,
      ),
  )
  return v
}
export function stay(b) {
  const { check_in, check_out } = stayDates(b)
  return {
    check_in,
    check_out,
    guests: id(b.guests),
    nights: days(check_in, check_out),
  }
}
export async function previous(q, user, k) {
  return (
    await q(
      'SELECT id,request_hash FROM bookings WHERE user_id=? AND request_key=?',
      [user, key(k)],
    )
  )[0]
}
export async function lockRoom(q, n) {
  return found((await q('SELECT * FROM rooms WHERE id=? FOR UPDATE', [n]))[0])
}
async function overlaps(q, n, s) {
  return (
    (
      await q(
        'SELECT id FROM bookings WHERE room_id=? AND ' + occupied + ' LIMIT 1',
        [n, s.check_out, s.check_in],
      )
    ).length > 0
  )
}
export async function quote(q, n, s) {
  requireCurrentStay(s)
  const r = found(
    (
      await q(
        'SELECT r.*,t.name FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.id=?',
        [n],
      )
    )[0],
  )
  ensure(
    s.guests <= r.capacity,
    422,
    'INVALID_GUESTS',
    'The guest count exceeds room capacity.',
  )
  const cents = Number(r.price_per_night.replace('.', '')) * s.nights
  ensure(
    cents >= 0 && cents <= 9999999999,
    422,
    'INVALID_PRICE',
    'Invalid booking total.',
  )
  const unavailable =
    r.status !== 'available'
      ? 'This room is currently unavailable.'
      : (await overlaps(q, n, s))
        ? bookingConflict
        : null
  return {
    room: { id: n, number: r.room_number, type: r.name, capacity: r.capacity },
    room_image: r.image,
    stay: s,
    nightly_rate: r.price_per_night,
    total: (cents / 100).toFixed(2),
    available: !unavailable,
    unavailable_message: unavailable,
  }
}
export function create(user, b) {
  const n = id(b.room_id),
    s = stay(b),
    k = key(b.request_key)
  ensure(
    b.payment_method === 'pay_at_hotel',
    422,
    'INVALID_PAYMENT_METHOD',
    'Only Pay at Hotel is supported.',
  )
  const guest = {
    name: text(b.name, 100, true),
    email: email(b.email),
    phone: text(b.phone, 20),
    address: text(b.address, 500),
  }
  const requests = text(b.special_requests, 1000)
  const hash = createHash('sha256')
    .update(JSON.stringify([n, s, b.nightly_rate, guest, requests]))
    .digest('hex')
  return transaction(async (q) => {
    ensure(
      (
        await q(
          "SELECT id FROM users WHERE id=? AND status='active' AND role='user' FOR UPDATE",
          [user],
        )
      ).length,
      401,
    )
    const old = await previous(q, user, k)
    if (old) {
      ensure(
        old.request_hash === hash,
        409,
        'REQUEST_KEY_REUSED',
        'Start a new checkout for different details.',
      )
      return { id: old.id, created: false }
    }
    await lockRoom(q, n)
    const offer = await quote(q, n, s)
    ensure(offer.available, 409, 'ROOM_UNAVAILABLE', offer.unavailable_message)
    ensure(
      offer.nightly_rate === b.nightly_rate,
      409,
      'PRICE_CHANGED',
      'Refresh checkout to review the new rate.',
    )
    const snapshot = {
      guest,
      room: offer.room,
      nightly_rate: offer.nightly_rate,
      nights: s.nights,
      currency: 'INR',
      hotel: hotel(await settings(q)),
    }
    const result = await q(
      "INSERT INTO bookings(user_id,room_id,check_in,check_out,guests,total_price,payment_method,payment_status,booking_status,special_requests,request_key,request_hash,invoice_snapshot) VALUES(?,?,?,?,?,?,'pay_at_hotel','pending','confirmed',?,?,?,?)",
      [
        user,
        n,
        s.check_in,
        s.check_out,
        s.guests,
        offer.total,
        requests,
        k,
        hash,
        JSON.stringify(snapshot),
      ],
    )
    return { id: result.insertId, created: true }
  })
}
export function transitions(b) {
  if (b.booking_status === 'confirmed')
    return b.check_out <= today()
      ? ['completed']
      : b.check_in > today()
        ? ['cancelled']
        : []
  return b.booking_status === 'cancelled' && b.check_in >= today()
    ? ['confirmed']
    : []
}
export function change(n, status, user) {
  return transaction(async (q) => {
    const ref = found(
      (
        await q(
          'SELECT room_id FROM bookings WHERE id=?' +
            (user ? ' AND user_id=?' : ''),
          user ? [n, user] : [n],
        )
      )[0],
    )
    const r = await lockRoom(q, ref.room_id)
    const b = found(
      (await q('SELECT * FROM bookings WHERE id=? FOR UPDATE', [n]))[0],
    )
    ensure(
      transitions(b).includes(status),
      409,
      'INVALID_TRANSITION',
      'This stay cannot be changed to that status.',
    )
    if (status === 'confirmed') {
      ensure(
        r.status === 'available' && b.guests <= r.capacity,
        409,
        'ROOM_UNAVAILABLE',
        'Room unavailable.',
      )
      ensure(
        !(await overlaps(q, r.id, b)),
        409,
        'ROOM_UNAVAILABLE',
        bookingConflict,
      )
    }
    await q('UPDATE bookings SET booking_status=? WHERE id=?', [status, n])
    if (user) {
      return (
        await q(
          'SELECT ' +
            payment +
            ' AS payment_status FROM bookings b WHERE b.id=?',
          [n],
        )
      )[0]
    }
  })
}
function canMarkPaid(b) {
  return (
    ['confirmed', 'completed'].includes(b.booking_status) &&
    b.payment_status === 'pending' &&
    ['cash', 'pay_at_hotel'].includes(b.payment_method)
  )
}

export function markPaid(n) {
  return transaction(async (q) => {
    const b = found(
      (
        await q(
          'SELECT booking_status,payment_status,payment_method FROM bookings WHERE id=? FOR UPDATE',
          [n],
        )
      )[0],
    )
    ensure(
      canMarkPaid(b),
      409,
      'INVALID_TRANSITION',
      'This payment cannot be recorded.',
    )
    await q("UPDATE bookings SET payment_status='paid' WHERE id=?", [n])
  })
}

export const payment =
  "CASE WHEN b.booking_status='cancelled' AND b.payment_status='pending' THEN 'not_applicable' WHEN b.payment_status='paid' AND COALESCE(b.payment_method,'') NOT IN ('cash','pay_at_hotel') THEN 'unverified' ELSE b.payment_status END"
export const source =
  'bookings b JOIN users u ON u.id=b.user_id JOIN rooms r ON r.id=b.room_id LEFT JOIN room_types t ON t.id=r.type_id'
export async function invoice(n, user) {
  const b = found(
    (
      await query(
        'SELECT b.id,b.user_id,b.check_in,b.check_out,b.guests,b.total_price AS total,b.payment_method,' +
          payment +
          ' AS payment_status,b.booking_status,b.special_requests,b.created_at,b.invoice_snapshot,u.name,u.email,u.phone,u.address,r.room_number,t.name AS room_type FROM ' +
          source +
          ' WHERE b.id=?' +
          (user ? ' AND b.user_id=?' : ''),
        user ? [n, user] : [n],
      )
    )[0],
  )
  const {
    invoice_snapshot,
    name,
    email,
    phone,
    address,
    room_number,
    room_type,
    user_id,
    ...data
  } = b
  const snapshot = invoice_snapshot
    ? JSON.parse(invoice_snapshot)
    : {
        guest: { name, email, phone, address },
        room: { number: room_number, type: room_type },
        nightly_rate: null,
        nights: days(b.check_in, b.check_out),
        currency: 'INR',
        hotel: hotel(await settings()),
      }
  return {
    ...snapshot,
    ...data,
    invoice_number: 'INV-' + String(n).padStart(6, '0'),
    legacy_details: !invoice_snapshot,
    ...(!user && {
      customer_id: user_id,
      allowed_statuses: transitions(b),
      can_mark_paid: canMarkPaid(b),
    }),
  }
}
