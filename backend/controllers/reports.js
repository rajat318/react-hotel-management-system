import { query } from '../database/db.js'
import { filters, page } from '../services/pages.js'
import {
  change,
  invoice,
  markPaid,
  payment,
  source,
} from '../services/stays.js'
import { id, fields, date, days, today, send, ensure } from '../validation.js'
const guest =
  "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.guest.name')),u.name)"
const columns =
  "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.room.number')),r.room_number) AS room_number,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.room.type')),t.name) AS room_type,b.check_in,b.check_out,b.total_price," +
  payment +
  ' AS payment_status,b.booking_status,b.created_at'
const list = 'b.id,' + guest + ' AS guest_name,'
const order = 'b.created_at DESC,b.id DESC'
const statuses = ['confirmed', 'cancelled', 'completed']
const recorded =
  "b.payment_status='paid' AND b.payment_method IN ('cash','pay_at_hotel')"
const pending =
  "b.payment_status='pending' AND b.booking_status IN ('confirmed','completed')"
const amount = (condition) =>
  'COALESCE(SUM(CASE WHEN ' + condition + ' THEN b.total_price END),0.00)'
const shift = (s, n) =>
  new Date(Date.parse(s) + n * 86400000).toISOString().slice(0, 10)
async function occupancy(from, to) {
  const last = to || (from ? shift(from, 29) : today())
  const first = from || shift(last, -29),
    end = shift(last, 1)
  const [{ rooms }] = await query('SELECT COUNT(*) AS rooms FROM rooms')
  const rows = await query(
    "SELECT room_id,check_in,check_out FROM bookings WHERE booking_status IN ('confirmed','completed') AND check_in<? AND check_out>? ORDER BY room_id,check_in",
    [end, first],
  )
  let occupied = 0,
    previous,
    until
  for (const b of rows) {
    if (previous !== b.room_id) {
      previous = b.room_id
      until = first
    }
    const start = b.check_in > until ? b.check_in : until
    const stop = b.check_out < end ? b.check_out : end
    if (stop > start) {
      occupied += days(start, stop)
      until = stop
    }
  }
  const total = rooms * days(first, end)
  return {
    from: first,
    to: last,
    occupied_nights: occupied,
    room_nights: total,
    percent: total ? Math.round((1000 * occupied) / total) / 10 : null,
  }
}
function cell(v) {
  const s = String(v ?? '')
  return (
    '"' +
    (/^[\t\n\r]|^\s*[=+@\-＝＋－＠]/u.test(s) ? "'" : '') +
    s.replaceAll('"', '""') +
    '"'
  )
}
export function reports(api) {
  api.get('/dashboard', async (req, res) => {
    const [summary] = await query(
      "SELECT (SELECT COUNT(*) FROM rooms) AS total_rooms,(SELECT COUNT(*) FROM users WHERE role='user' AND status='active') AS active_customers,COUNT(*) AS total_bookings,COUNT(CASE WHEN " +
        pending +
        ' THEN 1 END) AS pending_bookings,' +
        amount(recorded) +
        ' AS collected,' +
        amount(pending) +
        ' AS outstanding FROM bookings b',
    )
    send(res, {
      summary: { ...summary, currency: 'INR' },
      recent_bookings: await query(
        'SELECT ' +
          list +
          columns +
          ' FROM ' +
          source +
          ' ORDER BY ' +
          order +
          ' LIMIT 8',
      ),
    })
  })
  api.get('/bookings', async ({ query: b }, res) => {
    const f = filters(
      b,
      ['CAST(b.id AS CHAR)', guest, 'r.room_number'],
      'b.booking_status',
      statuses,
    )
    if (b.customer_id) f.add('b.user_id=?', id(b.customer_id))
    send(res, await page(b, list + columns, source, f, order))
  })
  api.get(['/bookings/:id', '/bookings/:id/invoice'], async (req, res) =>
    send(res, await invoice(id(req.params.id))),
  )
  api.patch('/bookings/:id', async (req, res) => {
    fields(req.body, ['status', 'payment_status'])
    ensure(Object.keys(req.body).length === 1)
    const n = id(req.params.id)
    if ('payment_status' in req.body) {
      ensure(req.body.payment_status === 'paid')
      await markPaid(n)
    } else {
      await change(n, req.body.status)
    }
    send(res, await invoice(n))
  })
  api.get(['/reports', '/reports/csv'], async (req, res) => {
    const b = req.query,
      f = filters(b, [], 'b.booking_status', statuses)
    if (b.from) f.add('b.created_at>=?', date(b.from))
    if (b.to) f.add('b.created_at<DATE_ADD(?, INTERVAL 1 DAY)', date(b.to))
    ensure(!b.from || !b.to || b.from <= b.to)
    if (req.path.endsWith('/csv')) {
      const rows = await query(
        'SELECT ' +
          list +
          "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.invoice_snapshot,'$.guest.email')),u.email) AS guest_email," +
          columns +
          ' FROM ' +
          source +
          f.where +
          ' ORDER BY ' +
          order,
        f.args,
      )
      for (const row of rows) {
        if (row.payment_status === 'not_applicable')
          row.payment_status = 'Not Applicable'
      }
      res.attachment('hotel-bookings-' + today() + '.csv').type('text/csv')
      return res.send(
        'Booking ID,Guest,Email,Room,Type,Check In,Check Out,Total,Payment Status,Booking Status,Created At\r\n' +
          rows.map((r) => Object.values(r).map(cell).join(',')).join('\r\n'),
      )
    }
    const [summary] = await query(
      "SELECT COUNT(*) AS total_bookings,COUNT(CASE WHEN booking_status='confirmed' THEN 1 END) AS confirmed,COUNT(CASE WHEN booking_status='completed' THEN 1 END) AS completed,COUNT(CASE WHEN booking_status='cancelled' THEN 1 END) AS cancelled," +
        amount("booking_status IN ('confirmed','completed')") +
        ' AS booked_value,' +
        amount(recorded) +
        ' AS recorded_payments,' +
        amount(pending) +
        ' AS outstanding,' +
        amount("booking_status='completed'") +
        ' AS completed_value FROM bookings b' +
        f.where,
      f.args,
    )
    send(res, {
      ...(await page(b, list + columns, source, f, order)),
      summary,
      occupancy: await occupancy(b.from, b.to),
    })
  })
}
