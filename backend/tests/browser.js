import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
export async function browserCheck(app, email, password) {
  const server = app.listen(0, '127.0.0.1')
  try {
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: [
        '--disable-gpu',
        '--renderer-process-limit=1',
        '--disable-extensions',
      ],
    })
    try {
      const page = await browser.newPage()
      const origin = 'http://127.0.0.1:' + server.address().port
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('response', (r) => {
        if (r.url().startsWith(origin) && r.status() >= 400)
          errors.push(r.status() + ' ' + r.url())
      })
      await page.route('https://**/*', (route) => route.abort())
      page.setDefaultTimeout(6000)
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 850 })
        for (const path of [
          '/',
          '/rooms',
          '/rooms/1',
          '/facilities',
          '/register',
          '/login',
          '/account',
          '/admin/login',
          '/admin/dashboard',
          '/admin/rooms',
          '/admin/reports',
        ]) {
          if (width === 1440 && path.endsWith('login')) continue
          if (width === 390 && path === '/admin/login') {
            await page.goto(origin + '/admin/dashboard')
            await page.waitForURL(origin + '/login')
            assert.equal(
              (
                await page.request.get(origin + '/api/v1/admin/dashboard')
              ).status(),
              401,
            )
          }
          await page.goto(origin + path, { waitUntil: 'networkidle' })
          if (path.endsWith('login')) {
            const admin = path.startsWith('/admin')
            await page.fill('[name=email]', email(admin ? 2 : 0))
            await page.fill('[name=password]', password)
            await page.click('button[type=submit]')
            await page.waitForURL(
              (url) => url.pathname === (admin ? '/admin/dashboard' : '/'),
            )
            await page.waitForLoadState('networkidle')
          }
          assert.ok(await page.locator('#root').innerText(), path)
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            path + ' overflows at ' + width,
          )
          assert.deepEqual(errors, [])
        }
      }
    } finally {
      await browser.close()
    }
  } finally {
    server.close()
  }
}

export async function bookingBrowserCheck(
  app,
  email,
  password,
  stay,
  conflict,
  reserve,
) {
  const server = app.listen(0, '127.0.0.1')
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const origin = 'http://127.0.0.1:' + server.address().port
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.route('https://**/*', (route) => route.abort())
    await page.goto(origin + '/login')
    await page.fill('#login-email', email)
    await page.fill('#login-password', password)
    await page.click('form button[type=submit]')
    await page.waitForURL(origin + '/')
    const params = new URLSearchParams(stay)
    const detail = origin + '/rooms/1?' + params
    await page.goto(detail)
    await page.click('.room-booking-submit')
    const submit = page.locator('.booking-form button[type=submit]')
    await submit.waitFor()
    const release = await reserve()
    let posts = 0
    page.on('request', (r) => {
      if (r.url() === origin + '/api/v1/bookings' && r.method() === 'POST')
        posts++
    })
    const doubleSubmit = () =>
      submit.evaluate((button) => {
        button.click()
        button.form.requestSubmit()
      })
    await doubleSubmit()
    await page.getByText(conflict, { exact: true }).waitFor()
    assert.ok(await submit.isDisabled())
    assert.equal(posts, 1)
    await page.getByRole('button', { name: 'Recheck availability' }).click()
    await page
      .locator('.booking-form .alert-warning')
      .filter({ hasText: conflict })
      .waitFor()
    assert.ok(await submit.isDisabled())
    await page.goto(detail)
    await page.getByText(conflict, { exact: true }).waitFor()
    assert.ok(await page.locator('.room-booking-submit').isDisabled())
    await page.goto(origin + '/rooms?' + params)
    await page.locator('.room-result-count').waitFor()
    const room = page.locator('a[href^="/rooms/1?"]')
    assert.equal(await room.count(), 0)
    await release()
    await page.click('.room-filter-form button[type=submit]')
    await room.first().click()
    await page.click('.room-booking-submit')
    await doubleSubmit()
    await page.waitForURL(/\/invoice\/\d+$/)
    assert.equal(posts, 2)
  } finally {
    await browser?.close()
    server.close()
  }
}
