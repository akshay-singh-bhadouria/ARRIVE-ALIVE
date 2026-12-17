import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

await mkdir('.check',{recursive:true})
const browser = await chromium.launch({channel:'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1280,height:800}})
  const errors = []
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/*.mvt', r=>r.fulfill({status:204}))
  await page.addInitScript(()=>{
    window.watches = 0
    window.cleared = 0
    Object.defineProperty(navigator,'geolocation',{value:{
      watchPosition(success,fail) {
        window.read = ({speed=null,accuracy=4,latitude=23.17,age=0}) =>
          success({timestamp:Date.now()-age,coords:{speed,accuracy,latitude,longitude:79.93,heading:null}})
        window.lose = () => fail({code:2})
        return window.watches++
      },
      clearWatch(){window.cleared++},
    }})
  })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  const state = async (status,value='—')=>{
    await page.waitForFunction(([s,v])=>{
      const dial=document.querySelector('.speedometer')
      return dial?.dataset.state===s && dial.querySelector('.dial-value').textContent===v
    },[status,value],{timeout:4000})
  }
  let time = Date.now()
  async function read(data) {
    time += 1000 + (data.age || 0)
    await page.clock.setFixedTime(new Date(time))
    await page.evaluate(d=>window.read(d),data)
  }
  const button = name=>page.getByRole('button',{name,exact:true})
  await state('inactive')
  assert.equal(await page.evaluate(()=>window.watches),0)
  await button('Use my location').click()
  await state('acquiring')
  await read({speed:0})
  await state('native','0')
  await read({speed:10,accuracy:80})
  await state('low')
  await read({speed:25})
  await state('native','90')
  assert.equal(await page.locator('.dial-progress').getAttribute('stroke-dashoffset'),'0.4375')
  assert.match(await page.locator('.gps-accuracy').innerText(),/±4 m/)
  await page.evaluate(()=>window.lose())
  await state('unavailable')
  await read({speed:50})
  await state('native','180')
  assert.equal(await page.locator('.dial-progress').getAttribute('stroke-dashoffset'),'0')
  for (const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(240)
    await state('native','180')
    const clipped = await page.evaluate(()=>{
      const box = document.querySelector('.telemetry').getBoundingClientRect()
      return [...document.querySelectorAll('.telemetry dl > div,.telemetry-meta,.dial-value,.speed-source')].some(el=>{
        const r=el.getBoundingClientRect()
        return r.top<box.top || r.left<box.left || r.right>box.right || r.bottom>box.bottom ||
          r.width===0 || r.height===0
      })
    })
    assert.equal(clipped,false,'telemetry clipping at '+width)
    await page.screenshot({path:'.check/speed-'+width+'.png'})
  }
  await page.evaluate(()=>window.lose())
  await state('unavailable')
  await read({})
  await state('acquiring')
  await read({latitude:23.1703})
  await state('estimate','120')
  assert.equal(await page.locator('.speed-source').innerText(),'Estimated')
  await page.evaluate(()=>window.lose())
  await state('unavailable')
  await read({speed:15,age:4150})
  await state('native','54')
  await page.clock.setFixedTime(new Date(time + 900))
  await state('stale')
  await read({speed:10})
  await state('native','36')
  await button('Stop tracking').click()
  await state('inactive')
  assert.deepEqual(await page.evaluate(()=>[window.watches,window.cleared]),[1,1])
  assert.deepEqual(errors,[])
  console.log('Simulated GPS: speed states, dial saturation, five layouts, expiry, recovery and single watcher OK')
} finally { await browser.close() }
