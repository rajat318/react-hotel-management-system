import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import express from 'express'
import { resolve } from 'node:path'

// Exercise the production bundle with read-only fixtures, including protected pages.
const app = express()
const dist = resolve('frontend/react/dist')
const user = { id: 1, name: 'Guest', email: 'guest@example.invalid' }
const rooms = Array.from({ length: 6 }, (_, i) => ({
  id: i + 1,
  room_number: String(101 + i),
  type_name: 'Standard',
  capacity: 2,
  price_per_night: '2500.00',
  status: 'available',
}))
const stay = {
  check_in: '2035-02-10',
  check_out: '2035-02-12',
  guests: 2,
  nights: 2,
}
const quote = {
  stay,
  guest: user,
  room: { id: 1, number: '101', type: 'Standard' },
  nightly_rate: '2500.00',
  total: '5000.00',
  available: true,
}
const fixtures = {
  '/settings/public': { hotel: { name: 'Grand Azure Hotel' } },
  '/rooms': { rooms, roomTypes: [], total: rooms.length },
  '/rooms/1': { room: rooms[0], reviews: [], totalReviews: 0 },
  '/rooms/1/availability': quote,
  '/facilities': { facilities: [{ id: 1, name: 'Swimming Pool' }] },
  '/account': { profile: user, bookings: [] },
  '/bookings/1/invoice': {
    ...quote,
    ...stay,
    id: 1,
    hotel: { name: 'Grand Azure Hotel' },
    created_at: stay.check_in,
    booking_status: 'confirmed',
    payment_method: 'pay_at_hotel',
    payment_status: 'pending',
    currency: 'INR',
  },
}
let signedIn = false
app.use('/api/v1', (req, res) => {
  const data =
    req.path === '/auth/session'
      ? {
          authenticated: signedIn,
          role: signedIn ? 'user' : null,
          user: signedIn ? user : null,
        }
      : fixtures[req.path]
  if (!data || req.method !== 'GET') return res.sendStatus(404)
  res.json({ success: true, data })
})
app.use(express.static(dist))
app.use((_req, res) => res.sendFile(resolve(dist, 'index.html')))
const routes = [
  ['/', '.hero'],
  ['/rooms', '.room-result-count'],
  ['/rooms/1', '.room-booking-card'],
  ['/about', '.about-grid'],
  ['/facilities', '.facility-content'],
  ['/login', '#login-email'],
  ['/register', '#register-name'],
  ['/forgot-password', '.auth-card'],
  ['/reset-password', '.auth-card'],
  ['/my-bookings', '.account-history', true],
  ['/account', '.account-dashboard', true],
  ['/logout', '.auth-logout-card button', true],
  ['/checkout?room_id=1&' + new URLSearchParams(stay), '.booking-form', true],
  ['/invoice/1', '.booking-invoice', true],
]
const server = app.listen(0, '127.0.0.1')
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const origin = 'http://127.0.0.1:' + server.address().port
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('https://**/*', (route) => route.abort())
  for (const [width, height] of [
    [1440, 900],
    [820, 1024],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    for (const [path, selector, customer = false] of routes) {
      signedIn = customer
      await page.goto(origin + path)
      await page.locator(selector).first().waitFor()
      const problem = await page.evaluate(async () => {
        await document.fonts.ready
        const nav = document.querySelector('.navbar')
        const box = () => nav.getBoundingClientRect()
        if (document.querySelectorAll('.navbar').length !== 1)
          return 'multiple navbars'
        if (scrollY !== 0 || box().top !== 0) return 'offset at load ' + scrollY
        const main = document.querySelector('.customer-main')
        if (
          main.getBoundingClientRect().top !== box().bottom ||
          main.firstElementChild.getBoundingClientRect().top !== box().bottom
        )
          return 'gap or overlap'
        if (document.documentElement.scrollWidth > innerWidth + 1)
          return 'horizontal overflow'
        const height = box().height
        for (const top of [250, document.documentElement.scrollHeight, 0]) {
          scrollTo({ top, behavior: 'instant' })
          await new Promise(requestAnimationFrame)
          if (
            box().top !== 0 ||
            box().height !== height ||
            !nav.contains(document.elementFromPoint(15, 10))
          )
            return 'navbar moved or covered'
        }
        return null
      })
      assert.equal(problem, null, path + ' at ' + width + ' ' + problem)
    }
    signedIn = false
    await page.goto(origin)
    await page.waitForSelector('.hero')
    const stable = await page.evaluate(async () => {
      const nav = document.querySelector('.navbar')
      scrollTo({ top: 600, behavior: 'smooth' })
      const start = performance.now()
      while (scrollY < 599 && performance.now() - start < 2500) {
        await new Promise(requestAnimationFrame)
        if (nav.getBoundingClientRect().top !== 0) return false
      }
      return scrollY >= 599
    })
    assert.ok(stable, 'navbar moved during smooth scroll at ' + width)
    if (width <= 900) await page.click('.navbar-menu-toggle')
    await page.click('.navbar a[href="/rooms"]')
    await page.waitForSelector('.room-result-count')
    assert.equal(
      await page.evaluate(() => scrollY),
      0,
      'retained scroll at ' + width,
    )
    for (const [path, selector] of [
      ['/maintenance', '.maintenance-page'],
      ['/not-found', '.foundation-page'],
    ]) {
      await page.goto(origin + path)
      assert.equal((await page.locator(selector).boundingBox()).y, 0)
    }
    console.log(
      'PASS',
      width,
      routes.length,
      'customer pages, navigation, maintenance and 404',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  server.close()
}
