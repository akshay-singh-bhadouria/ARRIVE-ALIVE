import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {scenario} from '../src/features/curves/scenarios.ts'

await mkdir('.check',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(12000)
  const errors=[],requests=[]
  const {points}=scenario(1)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('https://photon.komoot.io/**',r=>{
    const name=new URL(r.request().url()).searchParams.get('q')
    return r.fulfill({json:{features:[{properties:{name},geometry:{type:'Point',coordinates:name==='Origin'?points[0]:points.at(-1)}}]}})
  })
  await page.route('**/route/v1/driving/**',r=>{
    requests.push(new URL(r.request().url()))
    const route={distance:637,duration:45,geometry:{type:'LineString',coordinates:points}}
    return r.fulfill({json:{code:'Ok',routes:[route,{...route,legs:[{steps:[
      {maneuver:{type:'roundabout',location:points[30]},geometry:{coordinates:points.slice(30,46)}}]}]}]}})
  })
  await page.route('**/api/interpreter',r=>r.fulfill({json:{elements:[
    {id:4,type:'way',geometry:points.map(([lon,lat])=>({lon,lat})),tags:{highway:'primary',maxspeed:'70',width:'7',surface:'asphalt'}}
  ]}}))
  await page.addInitScript(()=>{
    const mock=window.mock={watches:0,voice:[],vibration:[],cancel:0}
    const api=new EventTarget()
    api.getVoices=()=>[{localService:true,lang:'en-IN',name:'Local'}]
    api.speak=line=>{mock.voice.push(line.text);api.speaking=true}
    api.cancel=()=>{mock.cancel++;api.speaking=false}
    Object.defineProperty(window,'speechSynthesis',{value:api})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}})
    Object.defineProperty(navigator,'vibrate',{value:p=>{mock.vibration.push(p);return true}})
    Object.defineProperty(navigator,'geolocation',{value:{watchPosition(success,error){
      window.read=([[longitude,latitude],speed,heading])=>success({coords:{longitude,latitude,speed:speed/3.6,heading,accuracy:4},timestamp:Date.now()})
      window.lose=()=>error({code:2})
      return mock.watches++
    },clearWatch(){}}})
  })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  await page.locator('.map canvas').waitFor()
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const state=s=>page.locator('[data-curve="'+s+'"]').waitFor()
  const mock=()=>page.evaluate(()=>window.mock)
  await click('Road Safety')
  await page.getByText('Curve demo · Synthetic').click()
  const demo=page.locator('.curve-demo')
  for(let i=0;i<8;i++){
    await demo.locator('select').selectOption(String(i))
    assert.match(await demo.innerText(),i===5?/clear/i:i>5?/unavailable/i:/radius/)
  }
  await demo.locator('select').selectOption('1')
  const before=await demo.innerText()
  await demo.locator('input').first().press('Home')
  assert.notEqual(await demo.innerText(),before)
  await demo.locator('input').last().press('End')
  assert.match(await demo.innerText(),/clear/i)
  await click('Cancel')
  assert.equal(requests.length,0)
  assert.deepEqual(await mock(),{watches:0,voice:[],vibration:[],cancel:0})
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/maplibre-gl.js?')).name
    const {Map}=(await import(url)).default
    const fire=Map.prototype.fire
    Map.prototype.fire=function(...args){window.camera=this;Map.prototype.fire=fire;return fire.apply(this,args)}
  })
  await page.mouse.move(650,350)
  for(const [name,value] of [['Source','Origin'],['Destination','Terminus']]){
    const input=page.getByRole('combobox',{name})
    await input.fill(value)
    await input.press('Enter')
    await page.getByRole('option').click()
  }
  await click('Find driving routes')
  await page.locator('.route-option').first().waitFor()
  assert.equal(requests[0].searchParams.get('overview'),'full')
  assert.equal(requests[0].searchParams.get('steps'),'true')
  await click('Road Safety')
  await click('Enable alerts')
  let now=Date.now()
  const read=async(i,speed=65,heading=90)=>{
    await page.clock.setFixedTime(new Date(now+=1000))
    await page.evaluate(args=>window.read(args),[points[i],speed,heading])
  }
  await read(1)
  await page.locator('.limit[data-mapped=true]').waitFor()
  await state('unavailable')
  await read(3)
  await state('urgent')
  assert.equal((await mock()).voice.length,1)
  assert.match((await mock()).voice[0],/275 metres/)
  await click('Upcoming road hazard')
  assert.match(await page.getByRole('dialog').innerText(),/55 m radius/)
  await click('Close')
  await page.evaluate(()=>window.camera.jumpTo({zoom:15}))
  const highlighted=()=>page.waitForFunction(()=>window.camera.loaded() &&
    window.camera.queryRenderedFeatures({layers:['curve-line']}).length>0)
  await highlighted()
  await click('Day map')
  await highlighted()
  await page.locator('.curve-pin').waitFor()
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(400)
    await page.screenshot({path:'.check/curve-'+width+'.png'})
    const issues=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const p=box('.telemetry')
      const issues=['.curve-panel','.speedometer','.road-warning','.advisory-message'].filter(s=>{
        const b=box(s)
        return b.top<p.top || b.bottom>p.bottom || b.right>p.right
      })
      return issues.concat(['.controls','.appearance','.vehicle-icon','.planner','.map-credit'].filter(s=>{
        const b=box(s)
        return p.left<b.right && p.right>b.left && p.top<b.bottom && p.bottom>b.top
      }))
    })
    assert.deepEqual(issues,[],width+' '+issues)
  }
  await page.setViewportSize({width:1280,height:800})
  await read(5,75)
  await page.locator('[data-warning=above]').waitFor()
  assert.match((await mock()).voice.at(-1),/mapped speed limit/)
  assert.ok((await mock()).cancel>0)
  await read(6,55,270)
  await state('unavailable')
  assert.equal(await page.locator('.curve-pin').count(),0)
  await read(7)
  await read(9)
  await state('urgent')
  await page.locator('.route-option').nth(1).click()
  await state('unavailable')
  await read(10)
  await state('clear')
  await page.evaluate(()=>window.lose())
  await state('unavailable')
  assert.equal(requests.length,1)
  assert.deepEqual(errors,[])
  console.log('Synthetic demo, OSRM steps, projection, warning priority, map themes, five layouts, reversal, route change, loss OK')
} finally {await browser.close()}
