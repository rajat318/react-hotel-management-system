import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { password } from '../validation.js'
import { app } from '../app.js'

const server = app.listen(0, '127.0.0.1')
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  await page.route('https://**/*', route => route.abort())
  await page.route('**/api/v1/settings/public', route => route.fulfill({json:{success:true,data:{maintenanceMode:false}}}))
  await page.route('**/api/v1/auth/session', route => route.fulfill({json:{success:true,data:{authenticated:false}}}))
  const submitted = []
  // Capture valid submissions without creating customer records.
  await page.route('**/api/v1/auth/register', route => {
    submitted.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { success: true, data: {} } })
  })
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    await page.goto('http://127.0.0.1:' + server.address().port + '/register')
    const card = page.locator('.auth-card-register')
    await card.waitFor()
    const checkLayout = async () => {
      // A tall card scrolls behind the sticky bar. Check its document position
      // and wait for the browser to finish revealing the invalid field.
      await page.waitForFunction(() => {
        const nav = document.querySelector('.navbar').getBoundingClientRect()
        const card = document.querySelector('.auth-card-register').getBoundingClientRect()
        const field = document.activeElement
        if (nav.top !== 0 || card.top + scrollY <= nav.bottom) return false
        if (field === document.body) return true
        const box = field.getBoundingClientRect()
        return box.top >= nav.bottom && box.bottom <= innerHeight
      })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width)
    }
    await checkLayout()
    const first = card.locator('#register-password')
    const repeat = card.locator('#register-confirm-password')
    const submit = card.locator('[type=submit]')
    assert.match(await card.locator('#password-hint').innerText(), /6 characters/)
    await submit.click()
    await checkLayout()
    assert.equal(await card.locator('.register-error').count(), 4)
    await card.locator('[name=name]').fill('Demo Guest')
    await card.locator('[name=email]').fill('demo@example.invalid')
    await first.fill('a'.repeat(6))
    await repeat.fill('different')
    await card.getByRole('button', { name: 'Show password', exact: true }).click()
    assert.equal(await first.getAttribute('type'), 'text')
    assert.equal(await repeat.getAttribute('type'), 'password')
    await card.getByRole('button', { name: 'Show password confirmation' }).click()
    await card.getByRole('button', { name: 'Hide password', exact: true }).click()
    assert.equal(await first.getAttribute('type'), 'password')
    assert.equal(await repeat.getAttribute('type'), 'text')
    await submit.click()
    await card.getByText('Passwords do not match.').waitFor()
    const emoji = String.fromCodePoint(0x1f600)
    for (const value of [' '.repeat(6), 'a'.repeat(5), emoji.repeat(5), 'a'.repeat(73), emoji.repeat(19)]) {
      assert.throws(() => password(value), { code: 'WEAK_PASSWORD' })
      await first.fill(value)
      await repeat.fill(value)
      await submit.click()
      await card.locator('#register-password-error').waitFor()
      await checkLayout()
    }
    assert.equal(submitted.length, 0)
    const valid = width === 320 ? emoji.repeat(18) : 'a'.repeat(6)
    await first.fill(valid)
    await repeat.fill(valid)
    await submit.click()
    // A blocked session cookie must not cause a second registration attempt.
    await card.getByText(/account was created/i).waitFor()
    assert.ok(await submit.isDisabled())
    assert.equal(submitted.length, 1)
    const body = submitted.pop()
    assert.equal(password(body.password), valid)
    assert.equal(body.confirm_password, valid)
    assert.equal(await repeat.getAttribute('type'), 'password')
    assert.equal(await first.inputValue(), '')
    console.log('Registration passed at', width)
  }
} finally {
  await browser?.close()
  server.close()
  const { pool } = await import('../database/db.js')
  await pool.end()
}
