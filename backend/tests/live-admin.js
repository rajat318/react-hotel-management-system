import { chromium } from 'playwright-core'
import { randomUUID } from 'node:crypto'

// Explicit opt-in only. Keep the real password out of browser form state,
// browser storage and traces. Send it only to this site's HTTPS login API.
export async function verifyAdmin(email, secret) {
  const origin = 'https://grandazure.onrender.com'
  const login = origin + '/api/v1/auth/login'
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    page.setDefaultTimeout(60000)
    await page.route('**/*', async (route) => {
      const request = route.request()
      if (new URL(request.url()).origin !== origin) return route.abort()
      if (request.url() !== login || request.method() !== 'POST')
        return route.continue()
      try {
        const response = await route.fetch({
          postData: { email, password: secret },
          maxRedirects: 0,
        })
        await route.fulfill({ response })
      } catch {
        await route.abort()
      }
    })
    await page.goto(origin + '/login', {
      waitUntil: 'domcontentloaded',
      timeout: 90000,
    })
    await page.fill('#login-email', email)
    await page.fill('#login-password', randomUUID())
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url() === login),
      page.click('form button[type=submit]'),
    ])
    if (!response.ok() || (await response.json()).data?.role !== 'admin')
      throw Error('Sign-in failed')
    await page.waitForURL(origin + '/admin/dashboard')
    await page.getByText('Total rooms', { exact: true }).first().waitFor()
    const dashboard = await page.request.get(
      origin + '/api/v1/admin/dashboard',
      { maxRedirects: 0 },
    )
    if (!dashboard.ok() || !(await dashboard.json()).success)
      throw Error('Dashboard unavailable')
  } finally {
    await browser.close()
  }
}
