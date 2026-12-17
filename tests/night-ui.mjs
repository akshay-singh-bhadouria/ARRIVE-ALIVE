import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
await mkdir('.check',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1280,height:800},timezoneId:'Asia/Kolkata'})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const points=Array.from({length:23},(_,i)=>[79.932+i*.000098,23.17])
  let requests=0, routes=0
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('https://photon.komoot.io/**',r=>{
    const name=new URL(r.request().url()).searchParams.get('q')
    return r.fulfill({json:{features:[{properties:{name},geometry:{type:'Point',coordinates:name==='Start'?points[0]:points.at(-1)}}]}})
  })
  await page.route('**/route/v1/driving/**',r=>{
    routes++
    const route={distance:220,duration:30,geometry:{type:'LineString',coordinates:points}}
    return r.fulfill({json:{code:'Ok',routes:[route,route]}})
  })
  await page.route('**/api/interpreter',r=>{
    requests++
    const way=(id,first,last,lit)=>({type:'way',id,tags:{highway:'primary',maxspeed:'80',lit},
      nodes:points.slice(first,last+1).map((_,i)=>100+i+first),
      geometry:points.slice(first,last+1).map(([lon,lat])=>({lon,lat}))})
    return r.fulfill({json:{elements:[way(1,0,12,'yes'),way(2,12,22,'no'),
      {type:'node',id:104,tags:{highway:'street_lamp'}}]}})
  })
  await page.addInitScript(()=>{
    performance.setResourceTimingBufferSize(2000)
    const log=window.log={watches:0,speech:[],pulses:[]}
    const api=new EventTarget()
    api.getVoices=()=>[{localService:true,lang:'en-IN',name:'English'}]
    api.speak=line=>log.speech.push(line.text)
    api.cancel=()=>{}
    Object.defineProperty(window,'speechSynthesis',{value:api})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}})
    Object.defineProperty(navigator,'vibrate',{value:p=>{log.pulses.push(p);return true}})
    Object.defineProperty(navigator,'geolocation',{value:{
      watchPosition(success,error){
        window.read=([longitude,latitude])=>success({coords:{longitude,latitude,accuracy:4,heading:90,speed:14},timestamp:Date.now()})
        window.lose=()=>error({code:2})
        return log.watches++
      },clearWatch(){},
    }})
  })
  let now=Date.parse('2026-12-21T12:00:00+05:30')
  await page.clock.setFixedTime(new Date(now))
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const settings=async()=>{
    await click('Road Safety')
    const details=page.locator('.night-settings')
    if(!await details.evaluate(el=>el.open)) await details.locator('summary').click()
  }
  const read=async i=>{
    await page.clock.setFixedTime(new Date(now+=1000))
    await page.evaluate(p=>window.read(p),points[i])
  }
  const row=page.locator('.night-row')
  const log=()=>page.evaluate(()=>window.log)
  const theme=page.getByLabel('Map theme',{exact:true})
  await settings()
  await click('Night demo')
  const demo=page.locator('.night-demo')
  for(const [index,label] of ['Daylight','Dusk','Night monitoring','Night caution','Sharp curve','Pedestrian crossing',
    'Reported fog','Advance warning','Lighting information unavailable','Monitoring unavailable'].entries()){
    await demo.locator('select').first().selectOption(String(index))
    assert.ok((await demo.innerText()).includes(label),label)
  }
  await demo.locator('select').first().selectOption('7')
  await demo.locator('input').nth(1).press('Home')
  assert.doesNotMatch(await demo.innerText(),/Advance warning/)
  await demo.locator('input').first().press('Home')
  await demo.locator('input').last().press('End')
  await demo.locator('select').nth(1).selectOption('limited')
  await demo.locator('select').last().selectOption('Poor')
  assert.deepEqual(await log(),{watches:0,speech:[],pulses:[]})
  assert.equal(routes+requests,0)
  await click('End night demo')
  await theme.selectOption('Automatic')
  await click('Enable alerts')
  await read(1)
  await page.getByRole('button',{name:'Night map',exact:true}).waitFor()
  assert.match(await row.innerText(),/Daylight/)
  await click('Night map')
  assert.match(await row.innerText(),/Daylight/)
  now=Date.parse('2026-12-21T21:00:00+05:30')
  await page.clock.setFixedTime(new Date(now))
  await page.reload()
  await page.locator('.map canvas').waitFor()
  await page.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>e.name.includes('/maplibre-gl.js?'))?.name
      ?? (await (await fetch('/src/features/map/InteractiveMap.tsx')).text()).match(/"([^"]*\/maplibre-gl\.js\?[^"]+)"/)[1]
    const {Map}=(await import(url)).default
    const fire=Map.prototype.fire
    Map.prototype.fire=function(...args){window.camera=this;Map.prototype.fire=fire;return fire.apply(this,args)}
  })
  await page.mouse.move(650,350)
  for(const [name,text] of [['Source','Start'],['Destination','Terminus']]){
    const input=page.getByRole('combobox',{name})
    await input.fill(text)
    await input.press('Enter')
    await page.getByRole('option').click()
  }
  await click('Find driving routes')
  await page.locator('.route-option').first().waitFor()
  await settings()
  assert.equal(await theme.inputValue(),'Always night')
  await theme.selectOption('Automatic')
  await click('Enable alerts')
  await read(1)
  await page.locator('.limit[data-mapped=true]').waitFor()
  await read(3)
  await row.filter({hasText:'unlit ~90 m'}).waitFor()
  assert.equal((await log()).speech.length,1)
  assert.match((await log()).speech[0],/Mapped unlit road/)
  await read(4)
  assert.equal((await log()).speech.length,1)
  const lines=async()=>page.evaluate(async()=>(await window.camera.getSource('lighting').getData()).features.length)
  await page.waitForFunction(()=>window.camera?.loaded())
  assert.equal(await lines(),1)
  await click('Night Safety Assist')
  const dialog=page.getByRole('dialog')
  assert.match(await dialog.innerText(),/Solar elevation/)
  assert.match(await dialog.innerText(),/mapped lamp/)
  assert.match(await dialog.innerText(),/lit=no/)
  await click('Close')
  await click('Day map')
  await page.waitForFunction(()=>window.camera.loaded())
  assert.equal(await lines(),1)
  assert.match(await row.innerText(),/Night/)
  await click('Night map')
  await page.evaluate(()=>window.camera.jumpTo({zoom:15}))
  await page.waitForFunction(()=>window.camera.loaded() && window.camera.queryRenderedFeatures({layers:['unlit-route']}).length>0)
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(400)
    await page.screenshot({path:'.check/night-'+width+'.png'})
    const issues=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const p=box('.telemetry')
      const clipped=['.curve-panel','.speedometer','.night-row','.road-warning','.advisory-message'].filter(s=>{
        const b=box(s)
        return b.top<p.top || b.bottom>p.bottom || b.right>p.right
      })
      return clipped.concat(['.controls','.appearance','.vehicle-icon','.planner','.map-credit'].filter(s=>{
        const b=box(s)
        return p.left<b.right && p.right>b.left && p.top<b.bottom && p.bottom>b.top
      }))
    })
    assert.deepEqual(issues,[],width+' '+issues)
  }
  await page.setViewportSize({width:1280,height:800})
  await settings()
  await page.getByRole('switch',{name:'Road lighting overlay'}).click()
  await page.getByRole('switch',{name:'Night-specific voice warnings'}).click()
  await click('Done')
  assert.equal(await lines(),0)
  await page.locator('.route-option').nth(1).click()
  assert.doesNotMatch(await row.innerText(),/unlit ~/i)
  await read(6)
  assert.equal((await log()).speech.length,1)
  await page.evaluate(()=>window.lose())
  await row.filter({hasText:'Unavailable'}).waitFor()
  assert.equal(await lines(),0)
  assert.equal(routes,1)
  assert.ok(requests<=2)
  assert.deepEqual(errors,[])
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('arrive-alive:night:v1')))
  assert.deepEqual(stored,{theme:'Always night',voice:false,monitor:true,overlay:false})
  console.log('Night demo isolation, solar and manual themes, lighting layer, settings, warnings, loss and five layouts OK')
} finally {await browser.close()}
