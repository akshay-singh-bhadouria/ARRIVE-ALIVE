import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

await mkdir('.check',{recursive:true})
const browser = await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(9000)
  const errors=[]
  let requests=0, now=Date.now()
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*.mvt',r=>r.fulfill({status:204}))
  await page.route('**/api/interpreter',r=>{
    requests++
    const way=(id,lat,tags)=>({id,type:'way',geometry:[{lon:79.931,lat},{lon:79.933,lat}],
      tags:{highway:'primary',surface:'asphalt',width:'7',lanes:'2',smoothness:'good',...tags}})
    return r.fulfill({json:{elements:[way(1,23.17,{maxspeed:'60'}),way(2,23.1705,{})]}})
  })
  await page.addInitScript(()=>{
    window.mock={speech:[],patterns:[],watches:0}
    const api=new EventTarget()
    api.getVoices=()=>[{localService:true,lang:'en-IN',name:'English'}]
    api.speak=line=>window.mock.speech.push(line.text)
    api.cancel=()=>{}
    Object.defineProperty(window,'speechSynthesis',{value:api})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}})
    Object.defineProperty(navigator,'vibrate',{value:pattern=>{window.mock.patterns.push(pattern);return true}})
    Object.defineProperty(navigator,'geolocation',{value:{
      watchPosition(success,error){
        window.read=([kmh,latitude])=>success({coords:{latitude,longitude:79.932,accuracy:4,heading:90,speed:kmh/3.6},timestamp:Date.now()})
        window.lose=()=>error({code:2})
        return window.mock.watches++
      },clearWatch(){},
    }})
  })
  await page.goto(process.env.APP_URL || 'http://127.0.0.1:5173')
  await page.clock.setFixedTime(new Date(now))
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const read=async (kmh,lat=23.17)=>{
    await page.clock.setFixedTime(new Date(now+=1000))
    await page.evaluate(args=>window.read(args),[kmh,lat])
  }
  const state=name=>page.locator('[data-advisory="'+name+'"]').waitFor()
  const value=()=>page.locator('.why .advisory').innerText()
  const mock=()=>page.evaluate(()=>window.mock)
  await click('Road Safety')
  await page.getByText('Road Conditions',{exact:true}).click()
  await click('Advisory demo')
  for(const [i,text] of ['60 km/h advisory','48 km/h advisory','45 km/h advisory','51 km/h advisory',
    '33 km/h advisory','Legal limit unknown','Advisory speed unavailable'].entries()){
    await page.getByLabel('Example').selectOption(String(i))
    assert.ok((await page.locator('.example').innerText()).includes(text))
  }
  await click('End demo')
  assert.equal(requests,0)
  assert.deepEqual(await mock(),{speech:[],patterns:[],watches:0})
  await page.getByLabel('Road moisture').selectOption('Wet')
  await click('Enable alerts')
  await read(53)
  await state('above')
  assert.equal(await value(),'51')
  assert.equal(await page.locator('.telemetry').getAttribute('data-warning'),'below')
  assert.match((await mock()).speech[0],/advisory/)
  assert.deepEqual((await mock()).patterns.at(-1),[120])
  await click('Why this speed?')
  assert.match(await page.getByRole('dialog').innerText(),/Reported wet road/)
  await click('Close')
  await read(63)
  await page.locator('[data-warning=above]').waitFor()
  await state('above')
  assert.match((await mock()).speech.at(-1),/mapped speed limit/)
  assert.equal((await mock()).speech.length,2)
  for(const [width,height] of [[1280,800],[390,844],[320,568],[568,320],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    await page.screenshot({path:'.check/advisory-'+width+'.png'})
    const issues=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect()
      const panel=box('.telemetry')
      const clipping=['.why','.advisory-message','.road-warning','.speedometer'].filter(s=>{
        const b=box(s)
        return b.left<panel.left||b.right>panel.right||b.top<panel.top||b.bottom>panel.bottom
      })
      return clipping.concat(['.controls','.vehicle-icon','.map-credit','.planner','.appearance'].filter(s=>{
        const b=box(s)
        return b.left<panel.right&&b.right>panel.left&&b.bottom>panel.top&&b.top<panel.bottom
      }))
    })
    assert.deepEqual(issues,[],width+'px '+issues)
  }
  await click('Road Safety')
  await click('Reset reports')
  await click('Done')
  await read(50)
  assert.equal(await value(),'51')
  for(let i=0;i<5;i++) await read(50)
  await state('below')
  assert.equal(await value(),'60')
  await read(50,23.1705)
  await read(50,23.1705)
  await state('above')
  assert.equal(await value(),'45')
  assert.equal(await page.locator('.limit').innerText(),'—')
  assert.match(await page.locator('.road-warning').innerText(),/Follow posted signs/)
  assert.match((await mock()).speech.at(-1),/advisory/)
  await page.evaluate(()=>window.lose())
  await state('unavailable')
  assert.equal(await value(),'—')
  assert.equal(requests,1)
  assert.equal((await mock()).watches,1)
  assert.deepEqual(errors,[])
  console.log('Synthetic demo isolation, simulated GPS, priority, reports, relaxation, missing limit, signal loss and five layouts OK')
} finally {await browser.close()}
