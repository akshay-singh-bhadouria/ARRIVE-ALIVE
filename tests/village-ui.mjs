// End-to-end test of the three village verticals. Requires `npm run dev` running.
//   node tests/village-ui.mjs [baseUrl]
// Prints a JSON summary used for the "Results" section of the README.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const errors = []
const results = {}

async function open(hash) {
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(e.message))
  await p.goto(base + hash)
  await p.waitForTimeout(1500)
  return p
}
async function stats(p) {
  const t = await p.locator('.stats').innerText()
  const n = t.match(/-?\d+/g).map(Number)
  return { maxSpeed: n[0], overSec: n[1], overPct: n[2], alerts: n[3], skippedFixed: n[4], score: n[5] }
}
async function drive(p, { responds }) {
  await p.getByRole('button', { name: 'Reset' }).click()
  await p.locator('select').first().selectOption('8')
  const box = p.getByLabel('Driver responds to alerts')
  if ((await box.isChecked()) !== responds) await box.click()
  await p.getByRole('button', { name: /Start drive/ }).click()
  await p.locator('.done-card').waitFor({ timeout: 240000 })
  const s = await stats(p)
  const log = await p.locator('.alog-row').allInnerTexts()
  return { ...s, log }
}

// 0. reset shared demo data
const portal = await open('#/panchayat')
await portal.evaluate(() => localStorage.clear())
await portal.reload(); await portal.waitForTimeout(1500)
assert.match(await portal.locator('.kpis').innerText(), /Open hazards\s*21/)

// 1. driver ignoring alerts vs heeding alerts
const app = await open('#/drive')
await app.evaluate(() => { window.speechSynthesis?.cancel(); })
const ignore = await drive(app, { responds: false })
const heed = await drive(app, { responds: true })
results.ignoringDriver = { ...ignore, log: undefined }
results.heedingDriver = { ...heed, log: undefined }
const kinds = s => ({ curve: s.log.filter(l => /curve/i.test(l)).length, hazard: s.log.filter(l => /ahead|zone ahead/i.test(l)).length,
  blackspot: s.log.filter(l => /Accident-prone/.test(l)).length, overspeed: s.log.filter(l => /Over speed/.test(l)).length })
results.alertMix = kinds(heed)
assert.ok(heed.alerts >= 15, 'expected at least 15 route alerts')
assert.ok(heed.overSec < ignore.overSec, 'heeding driver should spend less time over the limit')

// 2. overspeed events reached the Panchayat portal
await portal.getByRole('tab', { name: 'Alerts' }).click()
await portal.waitForTimeout(500)
const feed = await portal.locator('.notice').count()
assert.ok(feed > 0, 'portal live feed should show events from the drive')
results.portalFeedEvents = feed
assert.ok(await portal.getByText('Overspeeding hotspots').isVisible())

// 3. resolve the MDR pothole series (H010) in the portal → driver gets "repaired" instead of an alert
await portal.getByRole('tab', { name: 'Roads' }).click()
await portal.getByText('MDR-3720 Gwari–Kumgawan Road').first().click()
await portal.waitForTimeout(400)
const row = portal.locator('.hazard', { hasText: 'Series of potholes across both lanes' })
for (const label of ['Assign', 'Start work', 'Mark fixed']) { await row.getByRole('button', { name: label }).click(); await portal.waitForTimeout(150) }
assert.match(await row.innerText(), /Resolved/)
await app.waitForTimeout(500)
const after = await drive(app, { responds: true })
assert.ok(after.log.some(l => /repaired/i.test(l)), 'driver should see the repaired notice')
assert.ok(after.skippedFixed >= 1)
results.fixedLoop = { skippedFixed: after.skippedFixed, alerts: after.alerts }

// 4. one-tap report from the driver appears in the portal
await app.getByRole('button', { name: 'Reset' }).click()
await app.getByTitle('Report Cattle on road').click()
await portal.getByRole('tab', { name: 'Alerts' }).click()
await portal.waitForTimeout(600)
assert.match(await portal.locator('.notice').first().innerText(), /cattle on road reported|reconfirmed/i)

// 5. broadcast from the portal reaches the driver
await portal.getByRole('tab', { name: 'Roads' }).click()
await portal.getByText('MDR-3720 Gwari–Kumgawan Road').first().click()
await portal.getByPlaceholder(/Repair work/).fill('Test broadcast — go slow')
await portal.getByRole('button', { name: 'Send' }).click()
await app.waitForTimeout(800)
assert.ok((await app.locator('.alog-row').allInnerTexts()).some(l => /Test broadcast/.test(l)), 'broadcast should reach driver app')

// 6. crash detection → incident in the portal
await app.bringToFront()
await app.getByRole('button', { name: /Start drive|Resume/ }).click()
await app.waitForFunction(() => !/(^|\s)0\.0 \//.test(document.querySelector('.roadline')?.textContent ?? ''), null, { timeout: 30000 })
await app.getByRole('button', { name: /Simulate crash/ }).click()
await app.getByText('Crash detected').waitFor()
await app.getByRole('button', { name: /Send help now/ }).click()
await app.getByText('Call 108 Ambulance').waitFor()
await portal.waitForTimeout(600)
assert.ok(await portal.locator('.live-incident').isVisible(), 'portal should show active emergency banner')

// 7. header SOS on the navigate page opens the emergency flow
const nav = await open('#/')
await nav.getByRole('button', { name: 'SOS emergency' }).click()
await nav.getByText('Call 108 Ambulance').waitFor()

assert.deepEqual(errors, [], 'no page errors')
console.log(JSON.stringify(results, null, 2))
console.log('village-ui: all checks passed')
await browser.close()
