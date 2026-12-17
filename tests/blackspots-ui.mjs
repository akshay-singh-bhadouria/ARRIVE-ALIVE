import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir} from 'node:fs/promises'

await mkdir('.check',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const points=Array.from({length:22},(_,i)=>[79.932+0.000098*i,23.17])
  const fixture={id:'Synthetic-1',name:'Synthetic section',authority:'Synthetic test only',road:'Test',state:'Test',
    district:'Test',period:'2018–2020',published:'2021-01-01',accuracy:'verified',accuracyM:2,direction:'forward',
    wayId:10,sourceUrl:'https://example.invalid/test',version:'Test',designation:'official',
    geometry:{type:'LineString',coordinates:points.slice(7,15)}}
  const buffer=Buffer.from(JSON.stringify([fixture]))
  // In this mocked tab only, exercise the review path without shipping any approved data.
  const review={...fixture,sha256:createHash('sha256').update(buffer).digest('hex'),definition:'Simulation',license:'Test only',
    verifiedOn:'2024-01-01',coveredWays:[10]}
  await page.route('**/blackspots/sources.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export const reviewed='+JSON.stringify([review])}))
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  let requests=0
  await page.route('https://photon.komoot.io/**',r=>{
    const name=new URL(r.request().url()).searchParams.get('q')
    return r.fulfill({json:{features:[{properties:{name},geometry:{type:'Point',coordinates:name==='Origin'?points[0]:points.at(-1)}}]}})
  })
  await page.route('**/route/v1/driving/**',r=>r.fulfill({json:{code:'Ok',routes:[
    {distance:210,duration:30,geometry:{type:'LineString',coordinates:points}}]}}))
  await page.route('**/api/interpreter',r=>{
    requests++
    return r.fulfill({json:{elements:[{type:'way',id:10,tags:{highway:'primary',maxspeed:'80'},
      geometry:points.map(([lon,lat])=>({lon,lat})),nodes:points.map((_,i)=>101+i)}]}})
  })
  await page.addInitScript(()=>{
    window.log={watches:0,speech:[],patterns:[]}
    const api=new EventTarget()
    api.getVoices=()=>[{localService:true,lang:'en-IN',name:'English'}]
    api.speak=line=>window.log.speech.push(line.text)
    api.cancel=()=>{}
    Object.defineProperty(window,'speechSynthesis',{value:api})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text}}})
    Object.defineProperty(navigator,'vibrate',{value:p=>{window.log.patterns.push(p);return true}})
    Object.defineProperty(navigator,'geolocation',{value:{watchPosition(success,error){
      window.read=([longitude,latitude])=>success({coords:{latitude,longitude,accuracy:4,heading:90,speed:14},timestamp:Date.now()})
      window.lose=()=>error({code:2})
      return window.log.watches++
    },clearWatch(){}}})
  })
  await page.goto(process.env.APP_URL||'http://127.0.0.1:5173')
  await page.locator('.map canvas').waitFor()
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const settings=page.locator('.history-settings')
  const log=()=>page.evaluate(()=>window.log)
  await click('Road Safety')
  await settings.locator('summary').first().click()
  assert.match(await settings.innerText(),/Dataset unavailable/)
  await click('Blackspot demo')
  const demo=page.locator('.history-demo')
  for(const [i,label] of ['Approaching','Inside documented','Passed','Synthetic B','sharp curve','Unlit road','Parallel road excluded','Rectified','Approximate record excluded','No dataset coverage'].entries()){
    await demo.locator('select').selectOption(String(i))
    assert.ok((await demo.textContent()).includes(label),label)
  }
  await demo.locator('select').selectOption('0')
  await demo.locator('input').first().press('Home')
  assert.match(await demo.innerText(),/Upcoming/)
  await demo.locator('input').last().press('End')
  await click('End blackspot demo')
  const upload=b=>settings.locator('input[type=file]').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:b})
  await upload(Buffer.from(JSON.stringify([fixture,fixture])))
  await settings.getByRole('status').filter({hasText:/Unverified import/}).waitFor()
  assert.match(await settings.innerText(),/1 invalid/)
  await upload(buffer)
  await settings.getByText('Reviewed file match').waitFor()
  await click('Cancel')
  assert.deepEqual(await log(),{watches:0,speech:[],patterns:[]})
  assert.equal(requests,0)
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/maplibre-gl.js?')).name
    const {Map}=(await import(url)).default
    const fire=Map.prototype.fire
    Map.prototype.fire=function(...args){window.camera=this;Map.prototype.fire=fire;return fire.apply(this,args)}
  })
  await page.mouse.move(650,350)
  for(const [name,text] of [['Source','Origin'],['Destination','Terminus']]){
    const input=page.getByRole('combobox',{name})
    await input.fill(text)
    await input.press('Enter')
    await page.getByRole('option').click()
  }
  await click('Find driving routes')
  await page.locator('.route-option').first().waitFor()
  await click('Road Safety')
  await click('Enable alerts')
  let now=Date.now()
  const read=async i=>{
    await page.clock.setFixedTime(new Date(now+=1000))
    await page.evaluate(p=>window.read(p),points[i])
  }
  await read(1)
  await page.locator('.limit[data-mapped=true]').waitFor()
  await read(3)
  const row=page.locator('.history-row')
  await row.filter({hasText:'Approaching'}).waitFor()
  assert.match((await log()).speech[0],/blackspot/)
  await click('Accident blackspot details')
  assert.match(await page.getByRole('dialog').innerText(),/Accidents —/)
  await click('Close')
  await page.evaluate(()=>window.camera.jumpTo({zoom:15}))
  const rendered=()=>page.waitForFunction(()=>window.camera?.loaded() &&
    window.camera.queryRenderedFeatures({layers:['historical-sections']}).length>0)
  await rendered()
  await page.locator('.history-pin').waitFor()
  await click('Day map')
  await rendered()
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(400)
    await page.screenshot({path:'.check/history-'+width+'.png'})
    const issues=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const p=box('.history-row')
      const issues=['.controls','.appearance','.vehicle-icon','.map-credit','.planner','.night-row'].filter(s=>{
        const b=box(s)
        return p.left<b.right && p.right>b.left && p.top<b.bottom && p.bottom>b.top
      })
      if(p.left<0 || p.right>innerWidth || p.top<0 || p.bottom>innerHeight)issues.push('clipped')
      return issues
    })
    assert.deepEqual(issues,[],width+' '+issues)
  }
  await page.setViewportSize({width:1280,height:800})
  await read(5)
  await read(7)
  await read(9)
  await row.filter({hasText:'Inside documented'}).waitFor()
  assert.equal((await log()).speech.length,1)
  await page.evaluate(()=>window.lose())
  await row.filter({hasText:'Monitoring unavailable'}).waitFor()
  assert.equal(await page.locator('.history-pin').count(),0)
  await click('Road Safety')
  await page.getByRole('switch',{name:'Show rectified locations'}).click()
  await click('Clear file')
  await click('Done')
  assert.equal(await row.count(),0)
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/Synthetic-1|fixture.json/)
  assert.deepEqual(errors,[])
  console.log('Isolated fixture registry, local import, demo, priority, entry, GPS loss, themes and five layouts OK')
}finally{await browser.close()}
