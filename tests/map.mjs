import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

await mkdir('.check', {recursive:true})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 }, hasTouch: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const click = name => page.getByRole('button', {name, exact:true}).click()
  const ready = async () => {
    await page.locator('.map canvas').waitFor()
    await page.locator('.map-notice').waitFor({state:'hidden',timeout:30000})
    assert.equal(await page.locator('.map canvas').count(), 1)
    assert.ok(await page.getByText('© OpenStreetMap contributors').isVisible())
  }
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  await ready()

  // Observe a single event from the Vite module without exposing the map in production.
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(e => e.name.includes('/maplibre-gl.js?')).name
    const {Map} = (await import(url)).default
    const fire = Map.prototype.fire
    Map.prototype.fire = function (...args) {
      window.camera = this
      Map.prototype.fire = fire
      return fire.apply(this,args)
    }
  })
  await page.mouse.move(650,340)
  await page.waitForFunction(() => window.camera?.loaded())
  const view = () => page.evaluate(() => {
    const map = window.camera
    return { zoom: map.getZoom(), lng: map.getCenter().lng, lat: map.getCenter().lat,
      bearing: map.getBearing(), color: map.getPaintProperty('ground','background-color') }
  })
  const idle = () => page.waitForFunction(() => !window.camera.isMoving() && window.camera.loaded())
  const start = await view()
  assert.ok(await page.evaluate(() => window.camera.queryRenderedFeatures({layers:['city']})
    .some(f => f.properties.name_en === 'Jabalpur')))
  assert.ok(await page.evaluate(() => window.camera.queryRenderedFeatures({layers:['highway']}).length > 0))
  console.log('Jabalpur, highways and attribution visible')
  await click('Day map')
  await idle()
  assert.notEqual((await view()).color, start.color)
  await page.waitForTimeout(500)
  await page.screenshot({path:'.check/day.png'})
  await click('Night map')
  await idle()
  assert.deepEqual(await view(),start)
  await click('Zoom in')
  await idle()
  assert.ok((await view()).zoom > start.zoom)
  await click('Zoom out')
  await idle()
  assert.ok(Math.abs((await view()).zoom-start.zoom) < 0.01)
  for (const button of ['left','right']) {
    await page.mouse.move(670,320)
    await page.mouse.down({button})
    await page.mouse.move(790,320,{steps:8})
    await page.mouse.up({button})
    await idle()
    if (button === 'left') assert.notEqual((await view()).lng,start.lng)
    else assert.notEqual((await view()).bearing,0)
  }
  await click('Reset north')
  await idle()
  assert.equal((await view()).bearing,0)
  await page.mouse.move(650,340)
  await page.mouse.wheel(0,-150)
  await page.waitForFunction(z => window.camera.getZoom() > z, start.zoom)
  await idle()
  await click('Reset map view')
  await idle()
  const reset = await view()
  for (const key of ['lng','lat','zoom']) assert.ok(Math.abs(reset[key]-start[key]) < 0.001)
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await click('Fullscreen')
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains('map'))
    await click('Exit fullscreen')
    await page.waitForFunction(() => !document.fullscreenElement)
    console.log('Fullscreen OK')
  }
  console.log('Themes, pan, zoom, scroll, compass and reset OK')
  await page.setViewportSize({width:390,height:844})
  // Wait for MapLibre's resize observer after exiting fullscreen before pinching.
  await page.waitForFunction(() => window.camera.getCanvas().clientWidth === 390 &&
    document.elementFromPoint(190,385) === window.camera.getCanvas())
  await idle()
  const cdp = await page.context().newCDPSession(page)
  for (const gap of [35,50,65,80,95,110,0]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: gap === 35 ? 'touchStart' : gap ? 'touchMove' : 'touchEnd',
      touchPoints: gap ? [{x:190-gap,y:385},{x:190+gap,y:385}] : [],
    })
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))
  }
  await page.waitForFunction(z => window.camera.getZoom() > z + 0.3, start.zoom)
  await idle()
  console.log('Touch pinch OK')
  await page.context().setOffline(true)
  await page.getByText('Map data unavailable.').waitFor({timeout:12000})
  await page.context().setOffline(false)
  await page.route('**/*.mvt', route => route.abort('failed'))
  await page.reload()
  await page.getByText('Map data unavailable.').waitFor({timeout:12000})
  await page.unroute('**/*.mvt')
  await click('Retry')
  await ready()
  console.log('Offline, blocked tiles and retry OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
