import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import mysql from 'mysql2/promise'
import request from 'supertest'
import sharp from 'sharp'

if (existsSync('.env.node.test')) process.loadEnvFile('.env.node.test')
const e = process.env
assert.ok(
  e.NODE_ENV === 'test' &&
    e.DB_HOST === '127.0.0.1' &&
    e.DB_USER &&
    e.DB_PASSWORD &&
    e.DB_SSL === 'false',
  'Use .env.node.test with loopback test credentials',
)
e.DB_NAME = 'hotelnode' + randomBytes(8).toString('hex')
e.JWT_SECRET = randomBytes(48).toString('hex')
const { app } = await import('../app.js')
const { env, config } = await import('../config/index.js')
const { query, pool } = await import('../database/db.js')
const { today } = await import('../validation.js')
const { adminEmail, createAdmin } = await import('../administrator.js')
const password = randomBytes(3).toString('hex')
const api = '/api/v1'
async function client(admin = false, server = app) {
  const agent = request.agent(server)
  const tokens = {}
  for (const prefix of admin ? ['', '/admin'] : [''])
    tokens[prefix] = (
      await agent.get(api + prefix + '/auth/csrf').expect(200)
    ).body.data.csrfToken
  return async (path, method = 'get', body, status = 200) => {
    const r = agent[method](api + path).set(
      'X-CSRF-Token',
      tokens[admin && path.startsWith('/admin/') ? '/admin' : ''],
    )
    if (Buffer.isBuffer(body)) r.attach('image', body, 'room.png')
    else if (body) r.send(body)
    const result = await r
    assert.ok(
      Array.isArray(status)
        ? status.includes(result.status)
        : result.status === status,
      method +
        ' ' +
        path +
        ' ' +
        result.status +
        ' ' +
        (result.body.error?.code || ''),
    )
    return result.body.data ?? result
  }
}
test('isolated hotel migration', async (t) => {
  const { database, ...options } = env.db
  const db = await mysql.createConnection(options)
  t.after(async () => {
    await pool.end()
    await db.end()
  })
  await db.query('CREATE DATABASE ' + database + ' CHARACTER SET utf8mb4')
  t.after(async () => {
    const c = await mysql.createConnection(options)
    try {
      await c.query('DROP DATABASE ' + database)
    } finally {
      await c.end()
    }
  })
  await db.changeUser({ database })
  for (const s of readFileSync('backend/database/aiven.sql', 'utf8').split(';'))
    if (s.trim()) await db.query(s)
  assert.equal((await query('SELECT * FROM users')).length, 0)
  await t.test('configuration, protected schemas, assets and SPA', async () => {
    for (const v of [
      { DB_NAME: 'hotel_db' },
      { DB_NAME: 'react_hotel_management_dev' },
      { DB_HOST: 'remote.example' },
      { NODE_ENV: 'production' },
      { JWT_SECRET: 'short' },
      { DB_PORT: '0' },
      { DB_SSL: 'true', DB_SSL_CA: 'bad' },
      { EMAIL_ENABLED: 'true' },
    ])
      assert.throws(() => config({ ...e, ...v }))
    await request(app).get('/health').expect(200)
    for (const p of [
      '/',
      '/rooms/1',
      '/admin/login',
      '/admin/dashboard',
      '/account',
    ])
      await request(app).get(p).expect(200).expect('Content-Type', /html/)
    for (const p of [
      '/.env',
      '/.env.node.test',
      '/backend/database/aiven.sql',
      '/api/v1/missing',
    ])
      await request(app).get(p).expect(404)
    await request(app)
      .post(api + '/auth/login')
      .send({})
      .expect(403)
  })
  const a = await client(),
    b = await client(),
    admin = await client(true)
  const users = [a, b],
    email = (i) => (i === 2 ? adminEmail : 'test' + i + '@example.invalid')
  await t.test(
    'catalog, account creation, roles, PHP bcrypt compatibility and login',
    async () => {
      const list = await a('/rooms?type=1&max_price=2500&guests=2')
      assert.equal(list.total, 2)
      assert.equal((await a('/rooms?featured=1')).total, 3)
      await a('/rooms/1')
      await a('/settings/public')
      for (const { image } of (await a('/facilities')).facilities)
        await request(app)
          .get('/frontend/uploads/facilities/' + image)
          .expect(200)
      const images = new Set()
      for (const { image, room_number } of (await a('/rooms')).rooms) {
        assert.equal(image, 'room-' + room_number + '.webp')
        const photo = await request(app)
          .get('/frontend/uploads/rooms/' + image)
          .expect(200)
          .expect('Content-Type', /image\/webp/)
        const metadata = await sharp(photo.body).metadata()
        assert.deepEqual([metadata.width, metadata.height], [1600, 1000])
        images.add(createHash('sha256').update(photo.body).digest('hex'))
      }
      assert.equal(images.size, 6)
      await a('/account', 'get', null, 401)
      await admin('/admin/dashboard', 'get', null, 401)
      for (const [i, c] of users.entries()) {
        const registered = await c(
          '/auth/register',
          'post',
          {
            name: 'Guest',
            role: 'admin',
            email: email(i),
            password,
            confirm_password: password,
          },
          201,
        )
        assert.deepEqual(registered, {
          role: 'user',
          user: { id: i + 1, name: 'Guest' },
        })
        const session = await c('/auth/session')
        assert.equal(session.authenticated, true)
        assert.deepEqual(session.user, registered.user)
        await c('/account')
        await c('/admin/dashboard', 'get', null, 401)
        await c('/auth/logout', 'post', {})
        assert.equal((await c('/auth/session')).authenticated, false)
        await c('/account', 'get', null, 401)
        if (!i) {
          const [u] = await query('SELECT password FROM users WHERE id=1')
          await query('UPDATE users SET password=? WHERE id=1', [
            u.password.replace('$2b$', '$2y$'),
          ])
        }
        await c('/auth/login', 'post', { email: email(i), password })
        assert.equal((await c('/auth/session')).role, 'user')
        await c('/admin/dashboard', 'get', null, 401)
      }
      await a('/auth/forgot-password', 'post', {}, 503)
      await a('/auth/reset-password', 'post', {}, 503)
      await a('/account/profile', 'patch', { role: 'admin' }, 422)
      await a('/account/profile', 'patch', {
        name: 'Updated',
        phone: '1234567890',
        address: 'Test',
      })
      const short = password.slice(1)
      await assert.rejects(createAdmin(short, query), { code: 'WEAK_PASSWORD' })
      await a(
        '/auth/register',
        'post',
        {
          name: 'Guest',
          email: email(3),
          password: short,
          confirm_password: short,
        },
        422,
      )
      await a(
        '/auth/register',
        'post',
        {
          name: 'Guest',
          email: adminEmail,
          password,
          confirm_password: password,
        },
        409,
      )
      await createAdmin(password, query)
      await assert.rejects(createAdmin(password, query), {
        code: 'ER_DUP_ENTRY',
      })
      assert.equal(
        (await admin('/auth/login', 'post', { email: adminEmail, password }))
          .role,
        'admin',
      )
      assert.ok((await admin('/admin/auth/session')).authenticated)
      await admin('/account', 'get', null, 401)
    },
  )
  await t.test(
    'duplicate and failed registrations issue no session',
    async () => {
      const visitor = await client()
      const input = {
        name: 'Guest',
        email: email(0).toUpperCase(),
        password,
        confirm_password: password,
      }
      const duplicate = await visitor('/auth/register', 'post', input, 409)
      assert.equal(duplicate.body.error.code, 'EMAIL_EXISTS')
      assert.equal((await visitor('/auth/session')).authenticated, false)
      await visitor(
        '/auth/register',
        'post',
        { ...input, email: email(4), confirm_password: password + 'x' },
        422,
      )
      assert.equal((await visitor('/auth/session')).authenticated, false)
      assert.equal(
        (await query('SELECT id FROM users WHERE email=?', [email(4)])).length,
        0,
      )
    },
  )
  if (e.BROWSER_TEST === 'true' || process.argv.includes('--browser'))
    await t.test('Chrome at mobile and desktop widths', async () => {
      const { browserCheck } = await import('./browser.js')
      // Browser navigation and API tests should not consume each other's IP quota.
      const isolated = await import('../app.js?browser')
      await browserCheck(isolated.app, email, password)
    })
  const future = (n) =>
    new Date(Date.parse(today()) + 86400000 * n).toISOString().slice(0, 10)
  const stay = { check_in: future(2), check_out: future(5), guests: 2 }
  if (e.BROWSER_TEST === 'true' || process.argv.includes('--browser')) {
    await t.test(
      'automatic customer session, reload, logout and booking returns',
      async () => {
        const { registrationBrowserCheck } = await import('./browser.js')
        const isolated = await import('../app.js?registration')
        await registrationBrowserCheck(isolated.app, email, password, stay)
      },
    )
  }
  const url = '/rooms/1/availability?' + new URLSearchParams(stay)
  const offer = await a(url)
  const body = {
    ...stay,
    room_id: 1,
    name: '=Guest',
    email: email(0),
    nightly_rate: offer.nightly_rate,
    payment_method: 'pay_at_hotel',
    request_key: randomUUID(),
  }
  await t.test(
    'concurrent booking, replay, ownership, cancellation, reactivation, invoice',
    async () => {
      assert.equal(offer.total, '7500.00')
      assert.equal(offer.room_image, 'room-101.webp')
      await a('/bookings', 'post', { ...body, payment_method: 'card' }, 422)
      await a('/bookings', 'post', { ...body, nightly_rate: '1.00' }, 409)
      const attempts = await Promise.allSettled(
        users.map((c) => c('/bookings', 'post', body, 201)),
      )
      const i = attempts.findIndex((r) => r.status === 'fulfilled')
      assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
      assert.match(attempts[1 - i].reason.message, /409 ROOM_UNAVAILABLE/)
      const winner = users[i],
        loser = users[1 - i],
        n = attempts[i].value.id,
        p = '/bookings/' + n
      assert.equal((await winner('/bookings', 'post', body)).created, false)
      await winner('/bookings', 'post', { ...body, name: 'Other' }, 409)
      assert.equal(
        (await winner(url + '&request_key=' + body.request_key)).booking_id,
        n,
      )
      assert.equal((await loser(url)).available, false)
      assert.equal((await winner(p + '/invoice')).total, '7500.00')
      await winner(p)
      await loser(p, 'get', null, 404)
      await loser(p + '/invoice', 'get', null, 404)
      assert.deepEqual((await loser('/account')).bookings, [])
      await loser(p + '/cancel', 'post', {}, 404)
      const { bookings } = await winner('/account')
      assert.equal(bookings.length, 1)
      assert.equal(bookings[0].room_image, offer.room_image)
      await admin('/admin/rooms/1', 'patch', { status: 'maintenance' }, 409)
      await admin('/admin/rooms/1', 'delete', null, 409)
      await admin('/admin/bookings?q=Guest')
      await admin('/admin/bookings/' + n)
      await winner(p + '/reviews', 'post', { rating: 4, comment: 'Early' }, 409)
      const path = '/admin' + p
      const paid = { payment_status: 'paid' }
      const visitor = await client(true)
      await visitor('/auth/login', 'post', { email: email(i), password })
      await visitor(path, 'patch', paid, 401)
      await visitor(path + '/invoice', 'get', null, 401)
      await admin(path, 'patch', { status: 'completed' }, 409)
      await admin(path, 'patch', { ...paid, status: 'cancelled' }, 422)
      await admin(path, 'patch', { payment_status: 'refunded' }, 422)
      const cancelled = await winner(p + '/cancel', 'post', {})
      assert.equal(cancelled.payment_status, 'not_applicable')
      assert.equal(
        (await winner('/account')).bookings[0].payment_status,
        'not_applicable',
      )
      assert.equal(
        (await admin(path + '/invoice')).payment_status,
        'not_applicable',
      )
      assert.equal(
        (await admin('/admin/dashboard')).summary.pending_bookings,
        0,
      )
      assert.equal(
        Number((await admin('/admin/reports')).summary.outstanding),
        0,
      )
      assert.match((await admin('/admin/reports/csv')).text, /Not Applicable/)
      await admin(path, 'patch', paid, 409)
      assert.ok((await loser(url)).available)
      await admin(path, 'patch', { status: 'confirmed' })
      assert.equal(
        (await admin('/admin/dashboard')).summary.pending_bookings,
        1,
      )
      assert.equal((await admin(path, 'patch', paid)).payment_status, 'paid')
      await admin(path, 'patch', paid, 409)
      await admin(path, 'patch', { status: 'cancelled' })
      assert.equal((await winner(p + '/invoice')).payment_status, 'paid')
      const { summary } = await admin('/admin/dashboard')
      assert.equal(Number(summary.collected), 7500)
      assert.equal(Number(summary.outstanding), 0)
    },
  )
  await t.test('reviews, moderation, dashboard, CSV and reports', async () => {
    const { insertId: n } = await query(
      'INSERT INTO bookings(user_id,room_id,check_in,check_out,total_price) VALUES(1,2,?,?,2500)',
      [future(-2), future(-1)],
    )
    const path = '/admin/bookings/' + n
    await admin(path, 'patch', { status: 'completed' })
    await admin(path, 'patch', { status: 'cancelled' }, 409)
    await admin(path, 'patch', { payment_status: 'paid' }, 409)
    await a(
      '/bookings/' + n + '/reviews',
      'post',
      { rating: 5, comment: 'Excellent' },
      201,
    )
    await a(
      '/bookings/' + n + '/reviews',
      'post',
      { rating: 5, comment: 'Again' },
      409,
    )
    const v = (await admin('/admin/reviews?status=pending')).items[0]
    await admin('/admin/reviews/' + v.id, 'patch', { status: 'approved' })
    assert.equal((await a('/rooms/2')).averageRating, 5)
    assert.equal((await admin('/admin/dashboard')).summary.total_bookings, 2)
    assert.equal(
      (await admin('/admin/reports?from=' + future(-3) + '&to=' + today()))
        .occupancy.occupied_nights,
      1,
    )
    assert.match((await admin('/admin/reports/csv')).text, /'=Guest/)
  })
  const conflict =
    'This room is already booked for your selected dates. Please choose another room or different dates.'
  const reserve = (customer, start, end, status = 201) =>
    customer(
      '/bookings',
      'post',
      {
        ...body,
        check_in: future(start),
        check_out: future(end),
        request_key: randomUUID(),
      },
      status,
    )
  await t.test(
    'same and different guests, boundaries, search, cancellation and reactivation',
    async () => {
      const original = await reserve(a, 10, 15)
      for (const [start, end] of [
        [10, 15],
        [8, 12],
        [12, 17],
        [11, 13],
        [9, 16],
      ]) {
        for (const customer of users) {
          const response = await reserve(customer, start, end, 409)
          assert.equal(response.body.error.code, 'ROOM_UNAVAILABLE')
          assert.equal(response.body.error.message, conflict)
        }
      }
      const dates = new URLSearchParams({
        check_in: future(10),
        check_out: future(15),
        guests: 2,
      })
      const search = async () =>
        (await a('/rooms?type=1&max_price=2500&' + dates)).rooms.map(
          (r) => r.id,
        )
      assert.deepEqual(await search(), [2])
      assert.ok(
        !(await b('/rooms?featured=1&' + dates)).rooms.some((r) => r.id === 1),
      )
      assert.equal(
        (await a('/rooms/1/availability?' + dates)).unavailable_message,
        conflict,
      )
      await reserve(a, 7, 10)
      await reserve(b, 15, 18)
      await reserve(a, 20, 21)
      await a('/bookings/' + original.id + '/cancel', 'post', {})
      assert.deepEqual(await search(), [1, 2])
      await reserve(b, 10, 15)
      const result = await admin(
        '/admin/bookings/' + original.id,
        'patch',
        { status: 'confirmed' },
        409,
      )
      assert.equal(result.body.error.message, conflict)
      assert.deepEqual(await search(), [2])
    },
  )
  await t.test(
    'racing independent requests from one customer cannot overlap',
    async () => {
      const results = await Promise.allSettled([
        reserve(a, 22, 25),
        reserve(a, 23, 26),
      ])
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
      assert.match(
        results.find((r) => r.status === 'rejected').reason.message,
        /409 ROOM_UNAVAILABLE/,
      )
    },
  )
  await t.test(
    'simultaneous identical submissions return one pay-at-hotel booking',
    async () => {
      const payload = {
        ...body,
        check_in: future(30),
        check_out: future(32),
        request_key: randomUUID(),
      }
      const results = await Promise.all([
        a('/bookings', 'post', payload, [200, 201]),
        a('/bookings', 'post', payload, [200, 201]),
      ])
      assert.equal(results[0].id, results[1].id)
      assert.equal(results.filter((r) => r.created).length, 1)
      const rows = await query(
        'SELECT payment_method,payment_status FROM bookings WHERE room_id=1 AND check_in=?',
        [payload.check_in],
      )
      assert.deepEqual(rows, [
        { payment_method: 'pay_at_hotel', payment_status: 'pending' },
      ])
    },
  )
  if (e.BROWSER_TEST === 'true' || process.argv.includes('--browser')) {
    await t.test(
      'checkout conflict, recheck, repeated clicks and room search',
      async () => {
        const { bookingBrowserCheck } = await import('./browser.js')
        const isolated = await import('../app.js?checkout')
        await bookingBrowserCheck(
          isolated.app,
          email(0),
          password,
          stay,
          adminEmail,
          conflict,
          async () => {
            const booking = await reserve(b, 2, 5)
            return () => b('/bookings/' + booking.id + '/cancel', 'post', {})
          },
        )
      },
    )
  }
  await t.test(
    'room inventory, uploads, staff, payroll and settings',
    async () => {
      await admin('/admin/rooms?type_id=1')
      const room = await admin(
        '/admin/rooms',
        'post',
        { room_number: 'Z', capacity: 2, type_id: 1, price_per_night: '50' },
        201,
      )
      const p = '/admin/rooms/' + room.id
      await admin(p)
      await admin(p, 'patch', { capacity: 3 })
      await admin('/admin/room-types/1', 'patch', { description: 'Test' })
      await admin(p + '/image', 'post', Buffer.from('invalid'), 422)
      const photo = await sharp({
        create: { width: 8, height: 8, channels: 3, background: 'blue' },
      })
        .png()
        .toBuffer()
      const image = await admin(p + '/image', 'post', photo)
      await request(app)
        .get(api + '/room-images/' + image.image)
        .expect(200)
        .expect('Content-Type', /webp/)
      await admin(p, 'delete')
      await admin('/admin/staff')
      const s = await admin(
        '/admin/staff',
        'post',
        { name: 'Test', role: 'Manager' },
        201,
      )
      const path = '/admin/staff/' + s.id
      await admin(path)
      await admin(path, 'patch', { monthly_salary: '7000' })
      const pay = {
        salary_month: today().slice(0, 7),
        payment_date: today(),
        payment_status: 'paid',
        amount: '7000',
      }
      await admin(path + '/salary', 'post', pay)
      await admin(path + '/salary', 'post', { ...pay, amount: 1 }, 409)
      await admin(path + '/salary')
      await admin('/admin/settings')
      await admin('/admin/settings', 'patch', { maintenance_mode: true })
      assert.equal((await a('/settings/public')).maintenanceMode, true)
    },
  )
  await t.test('blocking and logout', async () => {
    await admin('/admin/customers?q=Guest')
    await admin('/admin/customers/2')
    await admin('/admin/customers/2', 'patch', { status: 'blocked' })
    await b('/account', 'get', null, 401)
    await a('/auth/logout', 'post', {})
    await a('/account', 'get', null, 401)
    await admin('/admin/auth/logout', 'post', {})
    await admin('/admin/settings', 'get', null, 401)
  })
  await t.test('failed logins share a rate limit across roles', async () => {
    // Use fresh limiter stores so browser traffic cannot exhaust the global quota.
    const isolated = await import('../app.js?login-limit')
    const login = await client(false, isolated.app)
    for (let i = 0; i < 16; i++)
      await login(
        '/auth/login',
        'post',
        { email: email(i % 2 ? 2 : 0), password: password + 'x' },
        i === 15 ? 429 : 401,
      )
  })
})
