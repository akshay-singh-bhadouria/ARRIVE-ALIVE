import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

await mkdir('.check',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(7000)
  const errors=[],requests=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('**/api/interpreter',r=>{
    requests.push(new URLSearchParams(r.request().postData()).get('data'))
    const road=(id,lat,tags)=>({type:'way',id,tags:{name:'Test road '+id,highway:'secondary',...tags},
      geometry:[{lat,lon:79.931},{lat,lon:79.933}]})
    return r.fulfill({json:{elements:[road(1,23.17,{maxspeed:'50'}),road(2,23.1705,{}),
      road(3,23.1695,{maxspeed:'60','maxspeed:conditional':'40 @ (wet)'})]}})
  })
  await page.addInitScript(()=>{
    Object.defineProperty(window,'speechSynthesis',{value:undefined})
    Object.defineProperty(navigator,'vibrate',{value:undefined})
    window.watches=0
    Object.defineProperty(navigator,'geolocation',{value:{
      watchPosition(success,error) {
        window.read = ({speed=40,latitude=23.17,accuracy=4})=>success({
          coords:{latitude,longitude:79.932451,accuracy,heading:90,speed:speed/3.6},timestamp:Date.now()})
        window.lose=()=>error({code:2})
        return window.watches++
      },clearWatch(){},
    }})
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const warning=type=>page.locator('[data-warning="'+type+'"]').waitFor()
  const read=async data=>{
    await page.clock.setFixedTime(new Date(time+=1000))
    await page.evaluate(d=>window.read(d),data)
  }
  let time=Date.now()
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  await page.locator('.map canvas').waitFor()
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/maplibre-gl.js?')).name
    const {Map}=(await import(url)).default
    const fire=Map.prototype.fire
    Map.prototype.fire=function(...args){
      window.camera=this
      Map.prototype.fire=fire
      return fire.apply(this,args)
    }
  })
  await page.mouse.move(660,355)
  await button('Road Safety').click()
  assert.match(await page.getByRole('dialog').innerText(),/approximate area/)
  await button('Cancel').click()
  assert.equal(await page.evaluate(()=>window.watches),0)
  assert.equal(requests.length,0)
  await button('Road Safety').click()
  await button('Enable alerts').click()
  await read({})
  await warning('below')
  assert.equal(await page.locator('.limit').innerText(),'50')
  assert.match(await page.locator('.road-confidence').innerText(),/high/)
  const highlighted=()=>page.waitForFunction(()=>window.camera?.loaded() &&
    window.camera.queryRenderedFeatures({layers:['matched-road']}).length>0)
  await highlighted()
  await button('Day map').click()
  await highlighted()
  await read({speed:48})
  await warning('approaching')
  await read({speed:51})
  await warning('above')
  await read({speed:62})
  await warning('significant')
  assert.match(await page.getByRole('alert').innerText(),/12 km\/h over/)
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    await page.screenshot({path:'.check/safety-'+width+'.png'})
    const issues=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const panel=box('.telemetry')
      const covers=['.controls','.appearance','.vehicle-icon','.map-credit','.planner']
      const overlap=covers.filter(s=>{
        const b=box(s)
        return panel.left<b.right && panel.right>b.left && panel.top<b.bottom && panel.bottom>b.top
      })
      const clipped=['.speedometer','.speed','.road-warning','.telemetry-meta'].filter(s=>{
        const b=box(s)
        return b.top<panel.top || b.bottom>panel.bottom || b.right>panel.right || b.left<panel.left
      })
      return [...overlap,...clipped]
    })
    assert.deepEqual(issues,[], 'Overlap at '+width+' '+issues)
  }
  await read({accuracy:40})
  await warning('unavailable')
  assert.equal(await page.locator('.limit').innerText(),'—')
  await read({speed:62})
  await warning('significant')
  await read({latitude:23.1705})
  await warning('unavailable')
  await read({latitude:23.1705})
  await page.getByText('Speed limit unavailable',{exact:true}).waitFor()
  await read({latitude:23.1695})
  await read({latitude:23.1695})
  await page.getByText(/Restrictions unclear/).waitFor()
  await page.evaluate(()=>window.lose())
  await warning('unavailable')
  assert.equal(await page.locator('.road-name').innerText(),'Road not confirmed')
  assert.equal(requests.length,1)
  assert.ok(requests[0].includes('23.168,79.930,23.172,79.934'))
  assert.ok(!requests[0].includes('79.932451'))
  await button('Road Safety').click()
  await button('Disable alerts').click()
  await page.locator('.telemetry:not([data-warning])').waitFor()
  assert.equal(await page.evaluate(()=>window.watches),1)
  assert.deepEqual(errors,[])
  console.log('Simulated GPS and roads: disclosure, warning states, theme, five layouts, missing and conditional limits, signal loss and opt-out OK')
} finally {await browser.close()}
