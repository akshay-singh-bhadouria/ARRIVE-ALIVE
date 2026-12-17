import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

await mkdir('.check',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(10000)
  const errors=[]
  let requests=0,routes=0
  const points=Array.from({length:24},(_,i)=>[79.932+i*.000098,23.17])
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('https://photon.komoot.io/**',r=>{
    const name=new URL(r.request().url()).searchParams.get('q')
    return r.fulfill({json:{features:[{properties:{name},geometry:{type:'Point',coordinates:name==='Origin'?points[0]:points.at(-1)}}]}})
  })
  await page.route('**/route/v1/driving/**',r=>{
    routes++
    const route={distance:230,duration:30,geometry:{type:'LineString',coordinates:points}}
    return r.fulfill({json:{code:'Ok',routes:[route,route]}})
  })
  await page.route('**/api/interpreter',r=>{
    requests++
    const road=(id,start,end,maxspeed)=>{
      const coords=points.slice(start,end+1)
      return {type:'way',id,tags:{highway:'secondary',maxspeed},nodes:coords.map((_,i)=>100+start+i),
        geometry:coords.map(([lon,lat])=>({lon,lat}))}
    }
    return r.fulfill({json:{elements:[road(1,0,15,'80'),road(2,15,23,'40'),
      {type:'node',id:108,tags:{traffic_calming:'hump'}},{type:'node',id:109,tags:{'traffic_sign:backward':'stop'}},
      {type:'node',id:112,tags:{highway:'crossing'}},{type:'node',id:118,tags:{school_zone:'yes'}}]}})
  })
  await page.addInitScript(()=>{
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
        window.read=([[longitude,latitude],heading])=>success({coords:{longitude,latitude,accuracy:4,heading,speed:15},timestamp:Date.now()})
        window.lose=()=>error({code:2})
        return log.watches++
      },clearWatch(){},
    }})
  })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const toggle=name=>page.getByRole('switch',{name,exact:true}).click()
  const log=()=>page.evaluate(()=>window.log)
  await page.locator('.map canvas').waitFor()
  await click('Road Safety')
  await page.getByText('Digital signage',{exact:true}).click()
  await page.getByText('No selected route',{exact:true}).waitFor()
  await click('Signage demo')
  const demo=page.locator('.sign-demo')
  for(const [i,text] of ['Speed breaker','Pedestrian crossing','School zone','Railway crossing','Junction','40 km/h',
    'Railway crossing','Opposite carriageway excluded','Road data unavailable'].entries()){
    await demo.locator('select').selectOption(String(i))
    assert.ok((await demo.innerText()).includes(text),text)
  }
  await demo.locator('select').selectOption('6')
  await demo.locator('input').first().press('Home')
  assert.match(await demo.locator('.sign-row').first().innerText(),/Speed breaker/)
  await demo.locator('input').last().press('End')
  assert.match(await demo.innerText(),/remaining/)
  await click('End signage demo')
  await click('Cancel')
  assert.deepEqual(await log(),{watches:0,speech:[],pulses:[]})
  assert.equal(requests+routes,0)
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
  const read=async(i,heading=90)=>{
    await page.clock.setFixedTime(new Date(now+=1000))
    await page.evaluate(args=>window.read(args),[points[i],heading])
  }
  const panel=page.locator('.upcoming-signs')
  const hidden=()=>panel.waitFor({state:'detached'})
  await read(1)
  await page.locator('.limit[data-mapped=true]').waitFor()
  await hidden()
  await read(3)
  await panel.waitFor()
  assert.match(await panel.innerText(),/40 km\/h/)
  assert.equal(await page.locator('.limit').innerText(),'80')
  assert.match((await log()).speech[0],/Lower mapped speed limit/)
  await click('Upcoming road signs')
  const dialog=page.getByRole('dialog')
  assert.equal(await dialog.locator('.sign-row').count(),4)
  assert.match(await dialog.innerText(),/node\/108/)
  assert.doesNotMatch(await dialog.innerText(),/Stop/)
  await click('Close')
  await click('Zoom out')
  await click('Zoom out')
  await page.locator('.sign-pin').waitFor()
  await click('Day map')
  await page.locator('.sign-pin').waitFor()
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(400)
    await page.screenshot({path:'.check/signs-'+width+'.png'})
    const issues=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const p=box('.telemetry')
      const clipped=['.curve-panel','.speedometer','.upcoming-signs','.road-warning','.advisory-message'].filter(s=>{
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
  await read(4)
  assert.equal((await log()).speech.length,1)
  await click('Road Safety')
  await toggle('Advance signage voice warnings')
  await toggle('Upcoming speed-limit changes')
  await click('Done')
  assert.match(await panel.innerText(),/Speed breaker/)
  await read(6)
  await read(7)
  await read(9)
  assert.match(await panel.innerText(),/Pedestrian crossing/)
  assert.equal((await log()).speech.length,1)
  await read(8,270)
  await hidden()
  await read(7)
  await read(8)
  await panel.waitFor()
  await page.locator('.route-option').nth(1).click()
  await hidden()
  await read(10)
  await panel.waitFor()
  await page.evaluate(()=>window.lose())
  await hidden()
  assert.equal(await page.locator('.sign-pin').count(),0)
  await click('Road Safety')
  await toggle('Digital signage monitoring')
  await toggle('Show informational signs')
  await click('Done')
  assert.equal(requests,1)
  assert.equal(routes,1)
  assert.equal((await log()).watches,1)
  await page.reload()
  await click('Road Safety')
  await page.getByText('Digital signage',{exact:true}).click()
  assert.equal(await page.getByRole('switch',{name:'Digital signage monitoring'}).isChecked(),false)
  assert.deepEqual(errors,[])
  console.log('Synthetic signage only: demo isolation, priority, provenance, settings, speech, pass, reversal, route change, loss, themes and five layouts OK')
}finally{await browser.close()}
