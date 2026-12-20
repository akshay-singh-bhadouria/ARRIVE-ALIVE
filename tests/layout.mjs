import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

await mkdir('.check', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173', {waitUntil: 'networkidle'})
  for (const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[360,740],[568,320],[320,568],[844,390],[667,375]]) {
    await page.setViewportSize({width,height})
    await page.locator('.map').waitFor({timeout: 5000})
    const mobile = width < 768
    const panel = page.getByRole('button',{name:'Journey Planner'})
    const check = async (expanded = false) => {
      const issues = await page.evaluate((expanded) => {
        const selectors = ['.brand','nav','.status','.sos','.planner']
        selectors.push('.map-credit')
        if (!expanded) selectors.push('.controls','.telemetry','.appearance')
        const boxes = selectors.map(s => document.querySelector(s).getBoundingClientRect())
        return selectors.filter((s,i) => {
          const b = boxes[i]
          return b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 ||
            boxes.some((a,j) => i !== j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
        })
      }, expanded)
      await page.screenshot({path: '.check/' + width + (expanded ? '-open' : '') + '.png'})
      assert.deepEqual(issues, [], 'Layout overlap at ' + width + ': ' + issues)
    }
    await check()
    assert.equal(await page.locator('#plan').isVisible(), !mobile)
    if (mobile) {
      await panel.click()
      assert.equal(await page.locator('#plan').isVisible(), true)
      await check(true)
      await panel.click()
      assert.equal(await page.locator('#plan').isVisible(), false)
    }
    assert.equal(await page.locator('header button:enabled:not(.safety-control,.report-control,.sos),.find:enabled').count(), 0)
    assert.ok(await page.getByRole('button',{name:'Report Hazard'}).isVisible())
    assert.ok(await page.locator('.safety-control').isEnabled())
    assert.equal(await page.locator('.planner input:enabled').count(), 2)
    console.log(width,height,'OK')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
