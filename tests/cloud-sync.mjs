// Two-device test of the live database sync (Vercel functions + Neon Postgres).
// Device A = Panchayat portal, device B = driver phone, in separate browser
// contexts that share no storage: anything B sees from A, or A from B, came
// through /api/ops and the database.
//   node tests/cloud-sync.mjs [baseUrl]     (default: the production deployment)
// Ends by pressing "Reset demo data", so the shared database is left clean.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'https://arrive-alive-six.vercel.app/'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const timing = {}

async function device(hash, viewport) {
  const ctx = await browser.newContext({ viewport })
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(e.message))
  p.on('dialog', d => d.accept())
  await p.goto(base + hash)
  return p
}
async function within(label, fn) {
  const t0 = Date.now()
  await fn()
  timing[label] = `${((Date.now() - t0) / 1000).toFixed(1)} s`
}

const portal = await device('#/panchayat', { width: 1440, height: 900 })
await portal.getByText(/Live · Neon Postgres/).waitFor({ timeout: 20000 })
await portal.getByText(/8 roads · 22 surveyed hazards/).waitFor({ timeout: 10000 })
const phone = await device('#/drive', { width: 1280, height: 860 })
await phone.waitForTimeout(3000)

// 1. driver one-tap report → portal live feed
await phone.getByTitle('Report Waterlogging').click()
await portal.getByRole('tab', { name: 'Alerts' }).click()
await within('report: phone → portal', () => portal.locator('.notice', { hasText: /waterlogging reported|reconfirmed/i }).first().waitFor({ timeout: 15000 }))

// 2. portal broadcast → driver phone
const token = `Sync test ${Date.now().toString(36)}`
await portal.getByRole('tab', { name: 'Roads' }).click()
await portal.getByText('MDR-3720 Gwari–Kumgawan Road').first().click()
await portal.getByPlaceholder(/Repair work/).fill(token)
await portal.getByRole('button', { name: 'Send' }).click()
await within('broadcast: portal → phone', () => phone.locator('.alog-row', { hasText: token }).first().waitFor({ timeout: 15000 }))

// 3. crash detected on the phone → emergency banner on the portal
await phone.bringToFront()
await phone.getByRole('button', { name: /Start drive|Resume/ }).click()
await phone.waitForFunction(() => !/(^|\s)0\.0 \//.test(document.querySelector('.roadline')?.textContent ?? ''), null, { timeout: 30000 })
await phone.getByRole('button', { name: /Simulate crash/ }).click()
await phone.getByRole('button', { name: /Send help now/ }).click()
await portal.bringToFront()
await within('crash: phone → portal', () => portal.locator('.live-incident').waitFor({ timeout: 15000 }))

// 4. a third device opening later replays the same state from the database
const late = await device('#/panchayat', { width: 1280, height: 800 })
await late.locator('.live-incident').waitFor({ timeout: 15000 })

// 5. clean up: reset demo data, all devices return to the survey baseline
await portal.getByRole('tab', { name: 'Alerts' }).click()
await portal.getByRole('button', { name: /Reset demo data/ }).click()
await within('reset: portal → other devices', () => late.locator('.live-incident').waitFor({ state: 'detached', timeout: 15000 }))

assert.deepEqual(errors, [], 'no page errors')
console.log(JSON.stringify({ base, timing }, null, 2))
console.log('cloud-sync: all checks passed')
await browser.close()
