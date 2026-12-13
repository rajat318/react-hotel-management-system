import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
async function checkPhotos(page, selector, count) {
  const images = page.locator(selector)
  await images.first().waitFor()
  assert.equal(await images.count(), count)
  const paths = await images.evaluateAll(async (elements) =>
    Promise.all(
      elements.map(async (image) => {
        image.loading = 'eager'
        await image.decode()
        const rect = image.getBoundingClientRect()
        if (
          image.naturalWidth !== 1600 ||
          image.naturalHeight !== 1000 ||
          rect.width <= 0 ||
          rect.right > innerWidth + 1
        )
          throw Error('Invalid photo layout: ' + image.src)
        return new URL(image.src).pathname
      }),
    ),
  )
  assert.equal(new Set(paths).size, count)
  for (const path of paths)
    assert.match(path, /^\/frontend\/uploads\/rooms\/room-\d+\.webp$/)
}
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
          if (path === '/' || path === '/rooms')
            await checkPhotos(page, '.room-card-image', path === '/' ? 3 : 6)
          if (path === '/rooms/1')
            await checkPhotos(page, '.room-detail-image', 1)
          if (path === '/admin/rooms') {
            await checkPhotos(page, '.management-room-thumbnail', 6)
            await page
              .getByRole('button', { name: 'Edit', exact: true })
              .first()
              .click()
            await checkPhotos(page, '.management-room-image', 1)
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
  adminEmail,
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
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await checkPhotos(page, '.booking-room-image', 1)
    }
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
    await page.waitForURL(/\/my-bookings$/)
    const confirmation = await page
      .getByText(/Booking #\d+ confirmed/)
      .innerText()
    const id = confirmation.match(/#(\d+)/)[1]
    const card = `.account-booking:has(a[href="/invoice/${id}"])`
    await page.locator('.navbar a[href="/my-bookings"]').waitFor()
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await checkPhotos(page, card + ' img', 1)
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
    }
    await page.locator(card + ' a').click()
    await page.waitForURL(/\/invoice\/\d+$/)
    assert.equal(posts, 2)
    const staff = await browser.newPage()
    staff.setDefaultTimeout(10000)
    await staff.route('https://**/*', (route) => route.abort())
    await staff.goto(origin + '/admin/login')
    await staff.fill('[name=email]', adminEmail)
    await staff.fill('[name=password]', password)
    await staff.click('button[type=submit]')
    await staff.waitForURL(origin + '/admin/dashboard')
    await staff.goto(origin + '/admin/bookings')
    await staff.getByText('View details for #' + id, { exact: true }).click()
    const pay = staff.getByRole('button', { name: 'Mark payment as paid' })
    await pay.waitFor()
    for (const width of [1440, 390]) {
      await staff.setViewportSize({ width, height: 844 })
      assert.ok(
        await staff.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      )
    }
    staff.once('dialog', (dialog) => dialog.dismiss())
    await pay.click()
    await staff.locator('.booking-badge-pending').waitFor()
    staff.once('dialog', (dialog) => dialog.accept())
    await pay.click()
    await staff.locator('.booking-badge-paid').waitFor()
    staff.once('dialog', (dialog) => dialog.accept())
    await staff.getByRole('button', { name: 'Cancel booking' }).click()
    await staff.locator('.booking-badge-cancelled').waitFor()
    await staff.getByRole('link', { name: 'View invoice' }).click()
    await staff.locator('.booking-invoice .booking-badge-paid').waitFor()
  } finally {
    await browser?.close()
    server.close()
  }
}

export async function registrationBrowserCheck(app, email, password, stay) {
  const server = app.listen(0, '127.0.0.1')
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const origin = 'http://127.0.0.1:' + server.address().port
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.route('https://**/*', (route) => route.abort())
    const account = page.locator('.navbar a[href="/account"]')
    const register = page.locator('.navbar a[href="/register"]')
    let logins = 0
    page.on('request', (r) => {
      if (r.url().endsWith('/auth/login')) logins++
    })
    async function submit(index) {
      await page.fill('#register-name', 'New Guest')
      await page.fill('#register-email', email(index))
      await page.fill('#register-password', password)
      await page.fill('#register-confirm-password', password)
      await page.click('.auth-card-register button[type=submit]')
    }
    async function logout() {
      await page.click('.navbar a[href="/logout"]')
      await page.click('.auth-logout-card button')
      await page.waitForURL(origin + '/')
      await register.waitFor()
      assert.equal(
        (await page.request.get(origin + '/api/v1/account')).status(),
        401,
      )
    }
    await page.goto(origin + '/register')
    await submit(0)
    await page.getByText('Email already registered.').waitFor()
    assert.equal(await account.count(), 0)
    await submit(5)
    await page.waitForURL(origin + '/')
    await account.waitFor()
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === 'hotel_user',
    )
    assert.ok(
      cookie?.httpOnly &&
        cookie.sameSite === 'Lax' &&
        cookie.expires > Date.now() / 1000,
    )
    await page.reload()
    await account.waitFor()
    assert.equal(
      (await page.request.get(origin + '/api/v1/account')).status(),
      200,
    )
    assert.equal(
      (await page.request.get(origin + '/api/v1/admin/dashboard')).status(),
      401,
    )
    await logout()
    const dates = new URLSearchParams(stay)
    const room = origin + '/rooms/1?' + dates
    await page.goto(room + '&next=https://example.invalid')
    await page.click('.room-register-prompt a')
    await submit(6)
    await page.waitForURL(room)
    await page.locator('.room-booking-submit:enabled').waitFor()
    assert.equal(await page.inputValue('#detail-check-in'), stay.check_in)
    await logout()
    const checkout = origin + '/checkout?room_id=1&' + dates
    await page.goto(checkout)
    await page.click('.booking-state a[href="/login"]')
    await page.click('.auth-switch a[href="/register"]')
    await submit(7)
    await page.waitForURL(checkout)
    await page.locator('.booking-form').waitFor()
    await account.waitFor()
    assert.equal(logins, 0)
  } finally {
    await browser?.close()
    server.close()
  }
}
