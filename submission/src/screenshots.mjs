// Captures the screenshots used in the pitch deck and idea document.
//   npm run dev -- --host 127.0.0.1   (in another terminal)
//   node submission/src/screenshots.mjs
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const base = process.argv[2] ?? 'http://127.0.0.1:5173/'
const out = 'submission/src/img/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
await page.goto(base + '#/panchayat'); await page.evaluate(() => localStorage.clear()); await page.reload()
await page.waitForTimeout(3000)
await page.screenshot({ path: out + 'portal-overview.png' })
await page.getByRole('tab', { name: 'Roads' }).click()
await page.getByText('MDR-3720 Gwari–Kumgawan Road').first().click()
await page.waitForTimeout(1800)
await page.screenshot({ path: out + 'portal-road.png' })

// Driver alert with a hazard/curve banner visible.
const app = await ctx.newPage()
await app.goto(base + '#/drive'); await app.waitForTimeout(2000)
await app.locator('select').first().selectOption('4')
await app.getByRole('button', { name: /Start drive/ }).click()
await app.locator('.drive-banner.hazard').waitFor({ timeout: 120000 })
await app.getByRole('button', { name: 'Pause' }).click()
await app.waitForTimeout(900)
await app.screenshot({ path: out + 'drive-alert.png' })
await app.locator('.phone').screenshot({ path: out + 'phone.png' })

// Overspeed alerts reach the portal.
await page.bringToFront()
await page.getByRole('tab', { name: 'Alerts' }).click(); await page.waitForTimeout(800)
await page.screenshot({ path: out + 'portal-alerts.png' })

// Emergency
await app.bringToFront()
await app.getByRole('button', { name: /Simulate crash/ }).click()
await app.getByText('Crash detected').waitFor(); await app.waitForTimeout(1300)
await app.screenshot({ path: out + 'crash-countdown.png' })
await app.getByRole('button', { name: /Send help now/ }).click()
await app.waitForTimeout(3500)
await app.screenshot({ path: out + 'emergency.png' })
await browser.close()
console.log('screenshots written to', out)
