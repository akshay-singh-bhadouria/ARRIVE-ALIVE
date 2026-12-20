// Captures the screenshots used in the pitch deck and idea document.
//   node submission/src/screenshots.mjs [baseUrl]    (default: the live deployment)
// Against a local `npm run dev` the app runs in offline mode (no database).
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const base = process.argv[2] ?? 'https://arrive-alive-six.vercel.app/'
// Start from (and leave behind) the survey baseline in the shared database.
async function resetLive() {
  const op = { id: 'Rshot' + Date.now().toString(36), t: Date.now(), kind: 'reset' }
  await fetch(base + 'api/ops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ops: [op] }) }).catch(() => {})
}
await resetLive()
const out = 'submission/src/img/'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
await page.goto(base + '#/panchayat'); await page.evaluate(() => localStorage.clear()); await page.reload()
await page.waitForTimeout(3000)
await page.getByText(/surveyed hazards|Offline demo/).waitFor({ timeout: 20000 })
await page.screenshot({ path: out + 'portal-overview.png' })
await page.getByRole('tab', { name: 'Roads' }).click()
await page.getByText('MDR-3720 Gwari–Kumgawan Road').first().click()
await page.waitForTimeout(1800)
await page.screenshot({ path: out + 'portal-road.png' })

// Driver alert with a hazard/curve banner visible.
const app = await ctx.newPage()
await app.goto(base + '#/drive'); await app.waitForTimeout(2000)
await app.locator('select').first().selectOption('4')
const heed = app.getByLabel('Driver responds to alerts')
if (await heed.isChecked()) await heed.click()
await app.getByRole('button', { name: /Start drive/ }).click()
await app.locator('.drive-banner.hazard').waitFor({ timeout: 120000 })
await app.getByRole('button', { name: 'Pause' }).click()
await app.waitForTimeout(900)
await app.screenshot({ path: out + 'drive-alert.png' })
await app.locator('.phone').screenshot({ path: out + 'phone.png' })


// Emergency
await app.bringToFront()
await app.getByRole('button', { name: /Simulate crash/ }).click()
await app.getByText('Crash detected').waitFor(); await app.waitForTimeout(1300)
await app.screenshot({ path: out + 'crash-countdown.png' })
await app.getByRole('button', { name: /Send help now/ }).click()
await app.waitForTimeout(3500)
await app.screenshot({ path: out + 'emergency.png' })

// Everything the phone produced (overspeed, report, crash) on the Panchayat desk.
await app.getByRole('button', { name: /Close|Back|×/ }).first().click().catch(() => {})
await app.getByTitle('Report Cattle on road').click().catch(() => {})
await page.bringToFront()
await page.getByRole('tab', { name: 'Alerts' }).click(); await page.waitForTimeout(4000)
await page.screenshot({ path: out + 'portal-alerts.png' })
await page.getByRole('tab', { name: 'Emergency' }).click(); await page.waitForTimeout(1500)
await page.screenshot({ path: out + 'portal-emergency.png' })
await resetLive()
await browser.close()
console.log('screenshots written to', out)
