import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// Synthetic Photon fixtures and browser location. No public services are contacted.
const browser = await chromium.launch({channel:'chrome'})
await mkdir('.check', {recursive:true})
try {
  const page = await browser.newPage({viewport:{width:1250,height:820},permissions:['geolocation'],
    geolocation:{latitude:23.180123, longitude:79.989123, accuracy:8}})
  page.setDefaultTimeout(7000)
  const errors = []
  const requests = []
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*.mvt', r => r.fulfill({status:204}))
  function place(name, lat, lon, kind='city') {
    return {type:'Feature', properties:{name, osm_value:kind, city:'Test district', state:'Madhya Pradesh',country:'India'},
      geometry:{type:'Point',coordinates:[lon,lat]}}
  }
  const fixtures = {
    Jabalpur:[place('Jabalpur',23.17,79.93),place('Jabalpur station',23.16,79.94,'station')],
    Bhopal:[place('Bhopal',23.26,77.41)],
    Bhitoni:[place('Bhitoni',23.1,79.59,'village')],
    Duplicate:[place('Same point',23.17,79.93)],
    Slow:[place('Obsolete',21,78)],
  }
  await page.route('**/api/places?**',async route=>{
    const url = new URL(route.request().url())
    assert.equal(url.origin, new URL(page.url()).origin)
    const q = url.searchParams.get('q')
    assert.equal(url.searchParams.get('lat'),'23')
    assert.equal(url.searchParams.get('lon'),'79')
    requests.push({q, at:Date.now()})
    if(q==='Slow') await new Promise(resolve=>setTimeout(resolve,900))
    if(q==='Failure' && requests.filter(r=>r.q===q).length===1) return route.abort()
    if(q==='Limit') return route.fulfill({status:429,headers:{'Retry-After':'5','Access-Control-Expose-Headers':'Retry-After'}})
    await route.fulfill({json:{type:'FeatureCollection',features:fixtures[q] || []}})
  })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  await page.locator('.map canvas').waitFor()
  const input = name => page.getByRole('combobox',{name,exact:true})
  const button = name => page.getByRole('button',{name,exact:true})
  const options = page.getByRole('option')
  const search = async (field,q) => {
    await input(field).fill(q)
    await input(field).press('Enter')
  }
  const select = async (field,q) => {
    await search(field,q)
    await options.first().click()
    await page.locator('[data-stop='+field.toLowerCase()+']').waitFor()
  }
  const panel = page.locator('.search-results')
  const checkPins = async () => {
    await page.waitForTimeout(400)
    const issues = await page.evaluate(()=>{
      const box = selector=>document.querySelector(selector).getBoundingClientRect()
      const frame=box('.map')
      const blockers=['.telemetry','.appearance','.controls','.map-credit'].map(box)
      const pins = [...document.querySelectorAll('[data-stop],.stop-name')].map(e=>e.getBoundingClientRect())
      return pins.filter(a=>a.left < frame.left || a.right > frame.right || a.top < frame.top || a.bottom > frame.bottom ||
        blockers.some(b=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top)).map(a=>a.toJSON())
    })
    assert.deepEqual(issues,[])
  }
  await search('Source','  ')
  await panel.getByText(/at least/).waitFor()
  await input('Source').fill('Jabalpur')
  await page.waitForTimeout(400)
  assert.equal(requests.length,0)
  await button('Search for starting point').waitFor()
  await button('Search source').click()
  await options.first().waitFor()
  await input('Source').press('ArrowDown')
  assert.equal(await options.nth(1).getAttribute('aria-selected'),'true')
  await input('Source').press('Escape')
  assert.equal(await panel.count(),0)
  await search('Source','  jABalpur ')
  await options.first().waitFor()
  await input('Source').press('Enter')
  assert.equal(await input('Source').inputValue(),'Jabalpur')
  assert.equal(requests.length,1)
  await input('Destination').fill('Bhopal')
  await button('Search for destination').click()
  await options.first().click()
  await page.locator('[data-stop=destination]').waitFor()
  await checkPins()
  const source = page.locator('[data-stop=source]')
  const dest = page.locator('[data-stop=destination]')
  assert.ok((await source.boundingBox()).x > (await dest.boundingBox()).x)
  await button('Swap locations').click()
  assert.equal(await input('Destination').inputValue(),'Jabalpur')
  assert.equal(await source.innerText(),'Bhopal')
  await button('Clear source').click()
  assert.equal(await source.count(),0)
  await search('Source','Duplicate')
  await options.first().click()
  await panel.getByText(/different starting/).waitFor()
  assert.equal(await source.count(),0)
  console.log('Explicit submission, validation, keyboard, cache, markers, viewport, swap and duplicate detection OK')
  await Promise.all([page.waitForRequest(r=>r.url().includes('q=Slow')),search('Source','Slow')])
  await search('Source','Bhopal')
  await options.first().waitFor()
  await page.waitForTimeout(1000)
  assert.match(await options.first().innerText(),/Bhopal/)
  await search('Source','Unknown')
  await panel.getByText(/No places/).waitFor()
  await search('Source','Failure')
  await button('Retry').click()
  await panel.getByText(/No places/).waitFor()
  await search('Source','Limit')
  await panel.getByText(/limit reached/).waitFor()
  await button('Retry').click()
  await panel.getByText(/limit reached/).waitFor()
  assert.equal(requests.filter(r=>r.q==='Limit').length,1)
  assert.ok(requests.slice(1).every((r,i)=>r.at - requests[i].at >= 1400))
  console.log('Stale responses, empty results, failure recovery and throttling OK')
  await button('Use current location as source').click()
  await page.locator('.vehicle-icon').waitFor()
  await source.waitFor()
  assert.equal(await source.innerText(),'Current location')
  assert.equal(requests.at(-1).q,'Limit')
  await button('Stop tracking').click()
  await source.waitFor({state:'detached'})
  await page.setViewportSize({width:390,height:844})
  await button('Journey Planner').click()
  await page.waitForTimeout(5100)
  await search('Source','Bhitoni')
  await options.first().waitFor()
  assert.match(await options.first().innerText(),/village/)
  await page.screenshot({path:'.check/mobile-search.png'})
  await options.first().click()
  await source.waitFor()
  for (const [width,height] of [[390,844],[320,568],[568,320],[844,390],[768,1024]]) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(250)
    await page.screenshot({path:'.check/stops-'+width+'.png'})
    await checkPins()
  }
  assert.equal(await page.locator('[data-stop]').count(),2)
  assert.ok(await button('Find driving routes').isEnabled())
  await page.setViewportSize({width:390,height:844})
  await button('Journey Planner').click()
  await input('Source').fill('Bhopal')
  await input('Destination').fill('Bhitoni')
  await button('Search for starting point').click()
  await options.first().click()
  await button('Search for destination').click()
  await options.first().click()
  assert.equal(await button('Journey Planner').getAttribute('aria-expanded'),'false')
  await button('Journey Planner').click()
  assert.equal(await source.innerText(),'Bhopal')
  assert.equal(await dest.innerText(),'Bhitoni')
  assert.ok(await button('Find driving routes').isEnabled())
  assert.deepEqual(errors,[])
  console.log('GPS source and cleanup, rural search, mobile layouts and routing eligibility OK')
} finally {
  await browser.close()
}
