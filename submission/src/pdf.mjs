// Renders submission/build/*.html to PDF with Chrome.  node submission/src/pdf.mjs
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const [src, out] of [['deck.html', 'ArriveAlive_PitchDeck.pdf'], ['idea.html', 'ArriveAlive_IdeaSubmission.pdf']]) {
  await page.goto(pathToFileURL(resolve('submission/build', src)).href, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.pdf({ path: resolve('submission', out), preferCSSPageSize: true, printBackground: true })
  console.log('wrote submission/' + out)
}
await browser.close()
