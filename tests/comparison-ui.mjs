import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pathOf} from '../src/features/curves/geometry.ts'

// Synthetic browser fixtures only. Existing routing tests replay recorded OSRM alternatives.
await mkdir('.check',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1280,height:840}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(15000)
  const straight=Array.from({length:31},(_,i)=>[79.931+i/15000,23.17])
  const detour=straight.map(([x,y],i)=>[x,y+Math.sin(i*Math.PI/30)*.0005])
  const routes=[straight,detour].map((coordinates,i)=>({distance:pathOf(coordinates).length,
    duration:i?60:90,geometry:{type:'LineString',coordinates}}))
  let queries=0,routing=0
  await page.addInitScript(()=>{
    window.watches=0
    Object.defineProperty(navigator,'geolocation',{value:{watchPosition(){return ++window.watches},clearWatch(){}}})
  })
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('https://photon.komoot.io/**',r=>{
    const name=new URL(r.request().url()).searchParams.get('q')
    return r.fulfill({json:{features:[{properties:{name},geometry:{type:'Point',coordinates:name==='Origin'?straight[0]:straight.at(-1)}}]}})
  })
  await page.route('**/route/v1/driving/**',r=>{routing++;return r.fulfill({json:{code:'Ok',routes}})})
  await page.route('**/api/interpreter',r=>{
    queries++
    return r.fulfill({json:{elements:[{type:'way',id:10,tags:{highway:'primary',maxspeed:'50',lit:'no',surface:'gravel'},
      geometry:straight.map(([lon,lat])=>({lon,lat})),nodes:straight.map((_,i)=>i+1)},
      {type:'node',id:10,tags:{highway:'crossing'}},
      {type:'node',id:22,tags:{hazard:'animal_crossing',traffic_sign:'hazard'}}]}})
  })
  await page.goto(process.env.APP_URL||'http://127.0.0.1:5173')
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.locator('.map canvas').waitFor()
  const before=await page.evaluate(()=>JSON.stringify(localStorage))
  await button('Route demo').click()
  const demo=page.getByRole('dialog',{name:'Route demo'})
  await demo.getByLabel('Preference').selectOption('Balanced')
  await demo.getByLabel('Extra minutes').fill('7')
  for(let i=0;i<10;i++){
    await demo.getByLabel('Scenario').selectOption(String(i))
    assert.equal(await demo.locator('thead th').count(),i===9?0:i===8?2:3)
    if(i===2){
      assert.match(await demo.innerText(),/Night/)
      await demo.getByLabel('Departure').fill('10:00')
      assert.match(await demo.innerText(),/Daylight/)
    }
  }
  assert.match(await demo.innerText(),/Provider unavailable/)
  await button('Close comparison').click()
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before)
  assert.equal(await page.evaluate(()=>window.watches),0)
  assert.equal(queries+routing,0)
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/maplibre-gl.js?')).name
    const {Map}=(await import(url)).default
    const fire=Map.prototype.fire
    Map.prototype.fire=function(...args){window.camera=this;Map.prototype.fire=fire;return fire.apply(this,args)}
  })
  await page.mouse.move(620,350)
  const source=(id,present)=>page.waitForFunction(([key,on])=>{
    const features=window.camera?.getSource(key)?.serialize().data?.features
    return features && Boolean(features.length)===on
  },[id,present])
  for(const [name,text] of [['Source','Origin'],['Destination','Terminus']]){
    const input=page.getByRole('combobox',{name})
    await input.fill(text)
    await input.press('Enter')
    await page.getByRole('option').click()
  }
  await button('Find driving routes').click()
  const rows=page.locator('.route-option')
  await rows.first().waitFor()
  await button('Fastest').click()
  assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
  await button('Select route 2').click()
  assert.equal(await rows.nth(1).getAttribute('aria-pressed'),'true')
  await button('Safety-first').click()
  assert.equal(await rows.nth(1).getAttribute('aria-pressed'),'true')
  await button('Select route 1').click()
  assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
  await button('Balanced').click()
  const minutes=page.getByLabel('Extra time accepted (min)')
  assert.equal(await minutes.inputValue(),'15')
  await minutes.fill('0')
  assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
  await button('Select route 2').waitFor()
  await minutes.fill('5')
  assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
  await page.locator('.comparison input[type=datetime-local]').fill('2031-06-01T23:00')
  await page.locator('.lookup summary').click()
  assert.equal(queries,0)
  await button('Load road evidence').click()
  await page.getByText('1 of 1 areas loaded.').waitFor()
  await page.getByText(/No clear safety preference/).waitFor()
  assert.equal(queries,1)
  await button('Retry road lookup').click()
  assert.equal(queries,1)
  await page.locator('.lookup summary').click()
  await source('lighting',true)
  await source('planned-road',true)
  await page.locator('.plan-icon').first().waitFor()
  await button('Map layers').click()
  await page.getByLabel('Unlit',{exact:true}).uncheck()
  await source('lighting',false)
  await page.getByLabel('Unlit',{exact:true}).check()
  await source('lighting',true)
  await button('Map layers').click()
  await button('Day map').click()
  await source('planned-road',true)
  await button('Compare details').click()
  const matrix=page.getByRole('dialog',{name:'Compare details'})
  assert.match(await matrix.innerText(),/Historical records/)
  assert.match(await matrix.innerText(),/Unavailable/)
  await page.screenshot({path:'.check/phase15b-table.png'})
  await matrix.getByText('Route 2 · Select').click()
  await source('lighting',false)
  await rows.first().click()
  await source('lighting',true)
  assert.equal(routing,1)
  await page.locator('.evidence summary').first().click()
  const details=await page.locator('.evidence').first().innerText()
  assert.match(details,/Reviewed coverage unavailable/)
  assert.match(details,/50 km\/h/)
  assert.match(details,/poor or unpaved/i)
  await page.screenshot({path:'.check/phase15-desktop.png'})
  await page.setViewportSize({width:390,height:844})
  await button('Journey Planner').click()
  for(const [width,height] of [[390,844],[320,568],[568,320]]){
    await page.setViewportSize({width,height})
    const panel=page.locator('.planner')
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'overflow at '+width)
    await page.locator('.route-modes').scrollIntoViewIfNeeded()
    await page.screenshot({path:'.check/phase15-'+width+'.png'})
  }
  await rows.first().click()
  assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
  assert.ok(await page.locator('.mobile-summary').isVisible())
  await button('Journey Planner').click()
  await button('Compare details').click()
  await page.screenshot({path:'.check/phase15b-mobile.png'})
  assert.ok(await matrix.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await button('Close comparison').click()
  await page.setViewportSize({width:1280,height:840})
  await button('Road Safety').click()
  await button('Enable alerts').click()
  await source('planned-road',false)
  assert.equal(await page.evaluate(()=>window.watches),1)
  assert.equal(await rows.first().getAttribute('aria-pressed'),'true')
  assert.deepEqual(errors,[])
  console.log('Preference modes, departure, consent, deduplication, cache, details, manual selection and responsive planner OK')
}finally{await browser.close()}

