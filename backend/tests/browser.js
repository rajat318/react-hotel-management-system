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
