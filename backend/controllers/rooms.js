import multer from 'multer'
import sharp from 'sharp'
import { randomBytes } from 'node:crypto'
import { query, transaction } from '../database/db.js'
import {
  choice,
  fields,
  ensure,
  found,
  id,
  money,
  send,
  text,
  today,
} from '../validation.js'
import { filters, page } from '../services/pages.js'
import { lockRoom } from '../services/stays.js'
export function rooms(api) {
  api.get('/rooms', async ({ query: b }, res) => {
    const f = filters(b, ['r.room_number', 't.name'], 'r.status', [
      'available',
      'maintenance',
    ])
    if (b.type_id) f.add('r.type_id=?', id(b.type_id))
    const data = await page(
      b,
      'r.*,t.name AS type_name,EXISTS(SELECT 1 FROM bookings b WHERE b.room_id=r.id) AS has_bookings',
      'rooms r LEFT JOIN room_types t ON r.type_id=t.id',
      f,
      'r.room_number,r.id',
    )
    send(res, {
      ...data,
      room_types: await query('SELECT * FROM room_types ORDER BY name,id'),
    })
  })
  api.get('/rooms/:id', async (req, res) =>
    send(
      res,
      found(
        (await query('SELECT * FROM rooms WHERE id=?', [id(req.params.id)]))[0],
      ),
    ),
  )
  async function save(req, res) {
    const n = req.params.id && id(req.params.id)
    const keys = [
      'room_number',
      'type_id',
      'price_per_night',
      'capacity',
      'description',
      'amenities',
      'status',
    ]
    fields(req.body, keys)
    const result = await transaction(async (q) => {
      const old = n ? await lockRoom(q, n) : {}
      const b = { status: 'available', ...old, ...req.body }
      const number = text(b.room_number, 20, true),
        type = id(b.type_id),
        capacity = id(b.capacity, 100),
        status = choice(b.status, ['maintenance', 'available'])
      ensure((await q('SELECT id FROM room_types WHERE id=?', [type])).length)
      const values = [
        number,
        type,
        money(b.price_per_night),
        capacity,
        text(b.description ?? '', 2000),
        text(b.amenities ?? '', 1000),
        status,
      ]
      let roomId = n
      if (n) {
        const [{ largest }] = await q(
          "SELECT MAX(guests) AS largest FROM bookings WHERE room_id=? AND booking_status IN ('confirmed','completed') AND check_out>?",
          [n, today()],
        )
        ensure(
          !largest ||
            ((status !== 'maintenance' || status === old.status) &&
              capacity >= largest &&
              number === old.room_number &&
              type === old.type_id),
          409,
          'ROOM_HAS_RESERVATIONS',
          'Resolve current reservations first.',
        )
        await q(
          'UPDATE rooms SET ' +
            keys.map((k) => k + '=?').join(',') +
            ' WHERE id=?',
          [...values, n],
        )
      } else
        roomId = (
          await q(
            'INSERT INTO rooms(' + keys.join(',') + ') VALUES(?,?,?,?,?,?,?)',
            values,
          )
        ).insertId
      return (await q('SELECT * FROM rooms WHERE id=?', [roomId]))[0]
    })
    send(res, result, n ? 200 : 201)
  }
  api.post('/rooms', save)
  api.patch('/rooms/:id', save)
  api.delete('/rooms/:id', async (req, res) => {
    const n = id(req.params.id)
    await transaction(async (q) => {
      await lockRoom(q, n)
      ensure(
        !(
          await q(
            'SELECT id FROM bookings WHERE room_id=? UNION ALL SELECT id FROM reviews WHERE room_id=? LIMIT 1',
            [n, n],
          )
        ).length,
        409,
        'ROOM_IN_USE',
        'Room history prevents deletion.',
      )
      await q('DELETE FROM rooms WHERE id=?', [n])
    })
    send(res, { id: n })
  })
  api.patch('/room-types/:id', async (req, res) => {
    fields(req.body, ['name', 'description'])
    const n = id(req.params.id)
    send(
      res,
      await transaction(async (q) => {
        const b = {
          ...found(
            (await q('SELECT * FROM room_types WHERE id=? FOR UPDATE', [n]))[0],
          ),
          ...req.body,
        }
        const name = text(b.name, 100, true),
          description = text(b.description ?? '', 2000)
        await q('UPDATE room_types SET name=?,description=? WHERE id=?', [
          name,
          description,
          n,
        ])
        return { id: n, name, description }
      }),
    )
  })
  const upload = multer({ limits: { fileSize: 2097152, files: 1, fields: 0 } })
  api.post('/rooms/:id/image', upload.single('image'), async (req, res) => {
    const n = id(req.params.id)
    let bytes
    try {
      const image = sharp(req.file.buffer, {
        limitInputPixels: 4096 ** 2,
        failOn: 'warning',
      })
      const m = await image.metadata()
      ensure(
        ['jpeg', 'png', 'webp'].includes(m.format) &&
          req.file.mimetype === 'image/' + m.format &&
          m.width <= 4096 &&
          m.height <= 4096 &&
          !(m.pages > 1),
      )
      bytes = await image.rotate().webp().toBuffer()
      ensure(bytes.length <= 2097152)
    } catch {
      ensure(
        false,
        422,
        'INVALID_IMAGE',
        'Choose a valid JPEG, PNG or WebP up to 2 MB and 4096 pixels.',
      )
    }
    const image = 'upload_' + randomBytes(16).toString('hex') + '.webp'
    await transaction(async (q) => {
      await lockRoom(q, n)
      await q('DELETE FROM room_images WHERE room_id=?', [n])
      await q(
        'INSERT INTO room_images(room_id,filename,content) VALUES(?,?,?)',
        [n, image, bytes],
      )
      await q('UPDATE rooms SET image=? WHERE id=?', [image, n])
    })
    send(res, { image })
  })
}
