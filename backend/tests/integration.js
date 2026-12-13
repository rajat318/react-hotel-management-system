import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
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
    assert.equal(
      result.status,
      status,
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
      for (const { image } of (await a('/rooms')).rooms)
        await request(app)
          .get('/frontend/uploads/rooms/' + image)
          .expect(200)
      await a('/account', 'get', null, 401)
      await admin('/admin/dashboard', 'get', null, 401)
      for (const [i, c] of users.entries()) {
        await c(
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
  if (e.BROWSER_TEST === 'true' || process.argv.includes('--browser'))
    await t.test('Chrome at mobile and desktop widths', async () => {
      const { browserCheck } = await import('./browser.js')
      await browserCheck(app, email, password)
    })
  const future = (n) =>
    new Date(Date.parse(today()) + 86400000 * n).toISOString().slice(0, 10)
  const stay = { check_in: future(2), check_out: future(5), guests: 2 }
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
      await loser(p + '/cancel', 'post', {}, 404)
      assert.equal((await winner('/account')).bookings.length, 1)
      await admin('/admin/rooms/1', 'patch', { status: 'maintenance' }, 409)
      await admin('/admin/rooms/1', 'delete', null, 409)
      await admin('/admin/bookings?q=Guest')
      await admin('/admin/bookings/' + n)
      await winner(p + '/reviews', 'post', { rating: 4, comment: 'Early' }, 409)
      await winner(p + '/cancel', 'post', {})
      assert.ok((await loser(url)).available)
      await admin('/admin' + p, 'patch', { status: 'confirmed' })
      await admin('/admin' + p, 'patch', { status: 'cancelled' })
    },
  )
  await t.test('reviews, moderation, dashboard, CSV and reports', async () => {
    const { insertId: n } = await query(
      'INSERT INTO bookings(user_id,room_id,check_in,check_out,total_price) VALUES(1,2,?,?,2500)',
      [future(-2), future(-1)],
    )
    await admin('/admin/bookings/' + n, 'patch', { status: 'completed' })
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
