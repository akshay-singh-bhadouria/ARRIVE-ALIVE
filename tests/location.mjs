import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// All coordinates are simulated. No GPS hardware or real user location is used.
const url = process.env.APP_URL || 'http://127.0.0.1:5173'
const point = { latitude: 23.16934, longitude: 79.93342, accuracy: 9 }
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
await mkdir('.check', {recursive:true})
try {
  const context = await browser.newContext({
    geolocation: point, permissions: ['geolocation'], viewport: { width: 1100, height: 760 },
  })
  // Keep simulated position tests independent of the public tile service.
  await context.route('**/*.mvt', route => route.fulfill({ status: 204 }))
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push(e.message))
  const click = name => page.getByRole('button', {name, exact:true}).click()
  const status = value => page.locator('[data-gps="' + value + '"]').waitFor()
  const locate = () => click('Use my location')
  const stop = () => click('Stop tracking')
  const marker = page.locator('.vehicle-icon')
  const centerDistance = () => page.evaluate(() => {
    const frame = document.querySelector('.map').getBoundingClientRect()
    const pin = document.querySelector('.vehicle-icon').getBoundingClientRect()
    return Math.hypot(pin.left + pin.width/2 - frame.left - frame.width/2,
      pin.top + pin.height/2 - frame.top - frame.height/2)
  })
  const ready = async () => {
    await page.locator('.map canvas').waitFor()
    await page.locator('.map-notice').waitFor({state:'hidden'})
    await status('inactive')
  }
  await page.goto(url)
  await ready()
  await locate()
  await status('active')
  await marker.waitFor()
  assert.ok(await centerDistance() < 2)
  const diameter = async () => (await page.locator('.accuracy').boundingBox()).width
  assert.ok((await diameter()) > 44 && (await diameter()) < 49)
  assert.equal(await page.locator('.status').evaluate(el=>getComputedStyle(el).color),'rgb(184, 238, 101)')
  await context.setGeolocation({...point, latitude:point.latitude + 0.0005, accuracy:120})
  await status('weak')
  await page.waitForTimeout(550)
  assert.ok(await centerDistance() < 2)
  assert.ok(await diameter() > 150)
  await stop()
  await status('inactive')
  assert.equal(await marker.count(),0)
  console.log('Chrome emulation: permission granted, accurate and weak fixes, following, radius and stop OK')

  const cdp = await context.newCDPSession(page)
  await cdp.send('Browser.setPermission', {
    permission:{name:'geolocation'},setting:'denied',origin:new URL(url).origin,
    browserContextId: (await cdp.send('Target.getTargetInfo')).targetInfo.browserContextId,
  })
  await locate()
  await status('denied')
  assert.equal(await marker.count(),0)
  console.log('Chrome permission denial OK')

  await page.addInitScript(() => {
    const mode = location.search
    if (mode === '?insecure') Object.defineProperty(window,'isSecureContext',{value:false})
    if (mode === '?unsupported') Object.defineProperty(navigator,'geolocation',{value:undefined})
    if (mode !== '?simulated') return
    window.watches = 0
    window.cleared = []
    Object.defineProperty(navigator, 'geolocation', {value:{
      watchPosition(success,error,options) {
        window.fix = (change={}, age=0) => success({
          coords:{latitude:23.16934,longitude:79.93342,accuracy:8,heading:null,...change},
          timestamp: Date.now()-age,
        })
        window.fail = code => error({code})
        window.highAccuracy = options.enableHighAccuracy
        return window.watches++
      },
      clearWatch(id) { window.cleared.push(id) },
    }})
  })
  for (const [mode, text] of [['unsupported','unsupported'],['insecure','HTTPS']]) {
    await page.goto(url + '/?' + mode)
    await ready()
    await locate()
    await status('unavailable')
    assert.ok((await page.locator('.gps-notice').innerText()).includes(text))
  }
  console.log('Unsupported and insecure context fallbacks OK')
  await page.goto(url + '/?simulated')
  await ready()
  assert.equal(await page.evaluate(() => window.watches),0)
  await locate()
  await status('locating')
  await page.evaluate(() => window.fail(3))
  await status('unavailable')
  assert.match(await page.locator('.gps-notice').innerText(),/timed out/)
  assert.deepEqual(await page.evaluate(() => window.cleared),[0])
  await locate()
  await page.evaluate(() => window.fail(2))
  await status('unavailable')
  await locate()
  assert.ok(await page.evaluate(() => window.highAccuracy))
  await page.evaluate(() => window.fix({},25000))
  await status('lost')
  assert.equal(await marker.count(),0)
  await page.evaluate(() => window.fix({latitude:91}))
  assert.equal(await marker.count(),0)
  await page.evaluate(() => window.fix({},19000))
  await status('active')
  await marker.waitFor()
  await status('lost')
  assert.equal(await marker.count(),0)
  await page.evaluate(() => window.fix({accuracy:6000}))
  await status('weak')
  assert.equal(await marker.count(),0)
  await page.evaluate(() => window.fix({heading:75}))
  await status('active')
  await marker.waitFor()
  assert.match(await marker.locator('svg').getAttribute('style'),/75deg/)
  await page.screenshot({path:'.check/location.png'})
  await page.mouse.move(665,355)
  await page.mouse.down()
  await page.mouse.move(790,355,{steps:8})
  await page.mouse.up()
  await page.locator('.locate[aria-pressed=false]').waitFor()
  await page.evaluate(() => window.fix({latitude:23.1695}))
  await marker.locator('.position-dot').waitFor()
  await page.waitForTimeout(550)
  assert.ok(await centerDistance() > 55)
  await click('Recenter on my location')
  assert.ok(await centerDistance() < 2)
  assert.equal(await page.evaluate(() => window.watches),3)
  await page.evaluate(() => window.fail(2))
  await status('lost')
  assert.equal(await marker.count(),0)
  await page.evaluate(() => window.fix({heading:0}))
  await status('active')
  await marker.locator('svg').waitFor()
  console.log('Timeout, invalid/stale fixes, heading, manual pan, recenter, signal recovery OK')
  for (const [width,height] of [[390,844],[320,568],[568,320],[844,390]]) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(160)
    await page.screenshot({path:'.check/gps-'+width+'.png'})
    const overlap = await page.evaluate(() => {
      const boxes = ['.brand','.status','.sos','.appearance','.controls','.telemetry','.map-credit','.vehicle-icon']
        .map(selector=>document.querySelector(selector).getBoundingClientRect())
      return boxes.some((a,i)=>a.right>innerWidth || a.left<0 || boxes.some((b,j)=>
        i!==j && a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top))
    })
    assert.equal(overlap,false,'GPS overlap at '+width)
  }
  await stop()
  await page.evaluate(() => window.fix())
  await status('inactive')
  assert.equal(await marker.count(),0)
  assert.deepEqual(await page.evaluate(() => window.cleared),[0,1,2])

  // Mount an isolated hook with the app's own React runtime to exercise unmount.
  const cleanup = await page.evaluate(async () => {
    const modules = performance.getEntriesByType('resource').map(r=>r.name)
    const react = (await import(modules.find(s=>s.includes('/react.js?')))).default
    const {createRoot} = (await import(modules.find(s=>s.includes('/react-dom_client.js?')))).default
    const {useLocation} = await import('/src/features/location/useLocation.ts')
    const root = createRoot(document.createElement('div'))
    await new Promise(resolve=>{
      function Harness() {
        const location = useLocation()
        react.useEffect(()=>{location.locate(); resolve()},[])
        return null
      }
      root.render(react.createElement(Harness))
    })
    root.unmount()
    return window.cleared
  })
  assert.deepEqual(cleanup,[0,1,2,3])
  assert.deepEqual(errors,[])
  console.log('Responsive tracking, late callback protection and unmount cleanup OK')
} finally {
  await browser.close()
}
