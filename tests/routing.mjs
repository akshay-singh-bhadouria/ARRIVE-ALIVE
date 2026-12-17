import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir, readFile} from 'node:fs/promises'

// Recorded OSRM responses, mock place searches, and simulated GPS. No live routing calls.
const samples = JSON.parse(await readFile('tests/osrm-samples.json'))
const full = process.env.REPLAY_FULL === '1'
if (full) {
  for (const key of ['indore','india']) samples[key] = JSON.parse(await readFile('.check/'+key+'-route.json'))
}
const cities = { Bhopal:[77.4126,23.2599], Indore:[75.8577,22.7196], Jabalpur:[79.932451,23.170152] }
const browser = await chromium.launch({channel:'chrome'})
await mkdir('.check',{recursive:true})
try {
  const page = await browser.newPage({viewport:{width:1270,height:850},permissions:['geolocation'],
    geolocation:{latitude:23.170152,longitude:79.932451,accuracy:12}})
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  if (!full) await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('https://photon.komoot.io/**',r=>{
    const name = new URL(r.request().url()).searchParams.get('q')
    return r.fulfill({json:{features:[{properties:{name},geometry:{type:'Point',coordinates:cities[name]}}]}})
  })
  let mode = 'indore'
  const requests = []
  await page.route('**/route/v1/driving/**',async r=>{
    const url = new URL(r.request().url())
    requests.push({url,time:Date.now()})
    if (mode==='offline') return r.abort()
    if (mode==='limit') return r.fulfill({status:429,headers:{'Retry-After':'20','Access-Control-Expose-Headers':'Retry-After'}})
    if (mode==='bad') return r.fulfill({json:{code:'Ok',routes:[{geometry:{type:'LineString',coordinates:[]}}]}})
    if (mode==='missing') return r.fulfill({status:400,json:{code:'NoRoute'}})
    if (mode==='slow') {
      await new Promise(resolve=>setTimeout(resolve,900))
      return r.fulfill({json:samples.india})
    }
    return r.fulfill({json:samples[mode]})
  })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  const button = name=>page.getByRole('button',{name,exact:true})
  const find = button('Find driving routes')
  const rows = page.locator('.route-option')
  const choose = async(field,name)=>{
    const input = page.getByRole('combobox',{name:field})
    await input.fill(name)
    await input.press('Enter')
    await page.getByRole('option').click()
  }
  await page.locator('.map canvas').waitFor()
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/maplibre-gl.js?')).name
    const {Map}=(await import(url)).default
    const fire = Map.prototype.fire
    Map.prototype.fire=function(...args){
      window.camera=this
      Map.prototype.fire=fire
      return fire.apply(this,args)
    }
  })
  await page.mouse.move(650,350)
  const rendered = async index => page.waitForFunction(i=>{
    const map = window.camera
    return map?.loaded() && map.queryRenderedFeatures({layers:['chosen-line']}).some(f=>f.properties.index===i)
  },index)
  assert.ok(await find.isDisabled())
  await choose('Source','Bhopal')
  assert.ok(await find.isDisabled())
  await choose('Destination','Indore')
  assert.equal(requests.length,0)
  await find.click()
  await rendered(0)
  assert.equal(await rows.count(),2)
  assert.match(await rows.first().innerText(),/3 hr 27 min/)
  assert.match(await rows.first().innerText(),/188.4 km/)
  assert.match(requests[0].url.pathname,/77.412600,23.259900;75.857700,22.719600$/)
  assert.equal(requests[0].url.searchParams.get('alternatives'),'2')
  assert.equal(requests[0].url.searchParams.get('overview'),'full')
  assert.ok(await page.evaluate(()=>window.camera.queryRenderedFeatures({layers:['alternative-line']}).length>0))
  await page.screenshot({path:'.check/routes-desktop.png'})
  const tap = await page.evaluate(()=>{
    const map = window.camera
    const line = map.queryRenderedFeatures({layers:['alternative-line']})[0].geometry.coordinates
    const p = map.project(line[Math.floor(line.length/2)])
    const frame = map.getCanvas().getBoundingClientRect()
    return [frame.x+p.x, frame.y+p.y]
  })
  await page.mouse.click(...tap)
  await rendered(1)
  await rows.first().click()
  await rendered(0)
  await rows.nth(1).click()
  await rendered(1)
  await button('Day map').click()
  await rendered(1)
  assert.equal(requests.length,1)
  await page.setViewportSize({width:390,height:844})
  await page.locator('.mobile-summary').waitFor()
  assert.match(await page.locator('.mobile-summary').innerText(),/256.2 km/)
  await page.waitForTimeout(400)
  await rendered(1)
  await page.waitForTimeout(350)
  await page.screenshot({path:'.check/routes-mobile.png'})
  await button('Journey Planner').click()
  await rows.first().click()
  await rendered(0)
  await page.setViewportSize({width:1270,height:850})
  await button('Swap locations').click()
  await page.waitForFunction(()=>window.camera.loaded() && !window.camera.queryRenderedFeatures({layers:['chosen-line','alternative-line']}).length)
  assert.equal(await rows.count(),0)
  console.log('Road geometry, alternatives, time, distance, theme, mobile selection and swap OK')
  await choose('Source','Jabalpur')
  mode='india'
  await find.click()
  await rendered(0)
  assert.equal(await rows.count(),1)
  assert.match(await rows.innerText(),/312.6 km/)
  await button('Clear routes').click()
  mode='slow'
  await Promise.all([page.waitForRequest('**/route/v1/driving/**'),find.click()])
  await button('Clear source').click()
  await page.waitForTimeout(1000)
  assert.equal(await rows.count(),0)
  assert.ok(await find.isDisabled())
  await button('Use current location as source').click()
  await page.locator('.vehicle-icon').waitFor()
  mode='missing'
  await find.click()
  await page.getByText(/No driving route found/).waitFor()
  assert.match(requests.at(-1).url.pathname,/79.932,23.170;77.412600,23.259900$/)
  for(const [key,re] of [['offline',/Cannot reach/],['bad',/Invalid road data/],['limit',/limit reached/]]) {
    mode=key
    await button('Retry route').click()
    await page.getByText(re).waitFor()
  }
  const total = requests.length
  await button('Retry route').click()
  await page.getByText(/Routing is busy/).waitFor()
  assert.equal(requests.length,total)
  assert.ok(requests.slice(1).every((r,i)=>r.time-requests[i].time>=1000))
  assert.deepEqual(errors,[])
  console.log('Single route, cancellation, rounded GPS, no route, offline, invalid geometry and rate limits OK')
} finally {await browser.close()}
