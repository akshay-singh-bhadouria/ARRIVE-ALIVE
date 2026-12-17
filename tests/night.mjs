import {test} from 'node:test'
import assert from 'node:assert/strict'
import {solar,autoDay,dayTheme} from '../src/features/night/solar.ts'
import {lighting,evidence,lightingRoute} from '../src/features/night/lighting.ts'
import {assess} from '../src/features/night/assessment.ts'
import {simulate,preset} from '../src/features/night/demo.ts'
import {contextualSpeech,createNightGate} from '../src/features/night/warnings.ts'
import {policies,createScheduler,curveSpeech} from '../src/features/alerts/scheduler.ts'
import {signSpeech} from '../src/features/signage/warnings.ts'
import {pathOf} from '../src/features/curves/geometry.ts'
import {scan,defaults} from '../src/features/signage/engine.ts'

const delhi=(month,minutes)=>solar(Date.UTC(2026,month-1,21,0,minutes-330),28.61,77.21,330)
test('Delhi IST reference events within two minutes of published solstice tables',()=>{
  for(const [month,...expected] of [[6,'04:56','05:23','19:21','19:48'],[12,'06:43','07:09','17:28','17:54']]){
    const events=delhi(month,720)
    for(const [i,key] of ['dawn','sunrise','sunset','dusk'].entries()){
      const reference=Date.parse('2026-'+String(month).padStart(2,'0')+'-21T'+expected[i]+':00+05:30')
      assert.ok(Math.abs(events[key]-reference)<120000,key)
    }
  }
})
test('dawn, dusk, night and daytime are independent of browser offset',()=>{
  for(const [minute,name] of [[400,'Night'],[415,'Dawn'],[740,'Daylight'],[1060,'Dusk'],[1080,'Night']]){
    const d=delhi(12,minute)
    assert.equal(d.phase,name)
    assert.equal(solar(d.timestamp,28.61,77.21,-420).phase,name)
  }
})
test('civil date boundaries, invalid values, polar missing events',()=>{
  const t=Date.parse('2025-12-31T20:00:00Z')
  const ist=solar(t,28.61,77.21,330),utc=solar(t,28.61,77.21,0)
  assert.ok(ist.sunrise>t && utc.sunrise<t)
  assert.equal(ist.elevation,utc.elevation)
  for(const values of [[NaN,20,80],[t,91,80],[t,20,181],[t,NaN,80],[t,20,Infinity]])
    assert.equal(solar(...values).phase,'Unavailable')
  assert.equal(solar(t,89,0,0).sunrise,null)
})
test('theme hysteresis, held state on GPS loss and explicit overrides',()=>{
  assert.equal(autoDay(false,0),true)
  assert.equal(autoDay(true,-0.9),true)
  assert.equal(autoDay(false,-0.7),false)
  assert.equal(autoDay(true,-2),false)
  assert.equal(autoDay(true,null),true)
  assert.equal(dayTheme('Always day',false),true)
  assert.equal(dayTheme('Always night',true),false)
  assert.equal(dayTheme('Automatic',true),true)
})
test('OSM lighting, conditional precedence, lamps alone and absent tags',()=>{
  for(const lit of ['yes','24/7'])assert.equal(lighting({lit}),'Mapped lit')
  for(const lit of ['limited','automatic'])assert.equal(lighting({lit}),'Conditional / limited')
  assert.equal(lighting({lit:'no'}),'Mapped unlit')
  assert.equal(lighting({lit:'yes','lit:conditional':'no @ (23:00-05:00)'}),'Conditional / limited')
  assert.equal(lighting({highway:'motorway'}),'Unknown')
  const road={id:7,tags:{},nodes:[{tags:{highway:'street_lamp'}}]}
  assert.match(evidence(road),/1 mapped lamp/)
  assert.equal(lighting(road.tags),'Unknown')
})
test('connected lighting span excludes parallel ways, honors direction and works with signage off',()=>{
  const geometry=[0,50,100,150,200].map(x=>[x/111195,0])
  const way=(id,ids,points,lit)=>({id,tags:{highway:'secondary',lit},geometry:points,nodes:ids.map(id=>({id,endpoint:true}))})
  const a=way(1,[1,2,3],geometry.slice(0,3),'yes')
  const b=way(2,[3,4,5],geometry.slice(2),'no')
  const other=way(3,[6,7,8],geometry.slice(2).map(([x])=>[x,.00003]),'no')
  const match={road:a,segment:geometry.slice(0,2),direction:'forward',confidence:'high'}
  const run=roads=>lightingRoute('Mapped lit',scan({path:pathOf(geometry),metres:10},roads,match,50,{...defaults,monitor:false}).spans)
  const route=run([a,b,other])
  assert.equal(route.lines.length,1)
  assert.ok(Math.abs(route.changes[0].metres-90)<1)
  assert.equal(run([a,other]).changes.length,0)
  assert.equal(run([a,{...b,tags:{...b.tags,oneway:'-1'}}]).changes.length,0)
  const unknown=run([a,{...b,tags:{highway:'secondary'}}])
  assert.equal(unknown.lines.length,0)
  assert.equal(unknown.changes[0].state,'Unknown')
})
test('demo cases, speed-dependent lead, passing, invalid GPS and unknown lighting silence',()=>{
  const states=Array.from({length:10},(_,i)=>simulate(preset(i)))
  assert.equal(states[0].status,'Daylight monitoring')
  assert.equal(states[1].sun.phase,'Dusk')
  assert.equal(states[2].status,'Night monitoring')
  assert.equal(states[3].cap,null)
  assert.equal(states[4].status,'Elevated night caution')
  assert.ok(states[4].unlitCurve && states[5].sign)
  assert.equal(states[6].visibility,'Poor')
  assert.ok(states[7].warning)
  assert.equal(simulate({...preset(7),speed:10}).warning,null)
  assert.equal(simulate({...preset(7),position:230}).warning,null)
  assert.equal(states[8].status,'Lighting information unavailable')
  assert.equal(states[8].warning,null)
  assert.equal(states[9].status,'Monitoring unavailable')
})
test('night context modifies existing messages and reuses caps without extra weather multipliers',()=>{
  const n=simulate(preset(4)),s=simulate(preset(5))
  assert.equal(n.cap,n.sharp.advisory)
  const input={sun:n.sun,road:n.road,spans:[],signs:[],kmh:55,enabled:true,curve:{state:'urgent',hazard:n.sharp},
    reports:{visibility:{value:'Poor',time:n.sun.timestamp},weather:{value:'Fog',time:n.sun.timestamp}},advisory:22,limit:20}
  assert.equal(assess(input).cap,20)
  assert.equal(assess({...input,advisory:null}).cap,null)
  assert.equal(assess({...input,enabled:false}).status,'Monitoring unavailable')
  assert.match(contextualSpeech(curveSpeech(input.curve,'en'),'en',n,'curve'),/mapped unlit/)
  assert.match(contextualSpeech(signSpeech(s.sign,'en'),'en',s,'sign'),/pedestrians/)
  assert.match(contextualSpeech(signSpeech(s.sign,'hi'),'hi',s,'sign'),/पैदल यात्रियों/)
})
test('one entry per route, cooldown across sections, higher priorities and cancellation',()=>{
  const n=simulate(preset(7)),route={},gate=createNightGate(),scheduler=createScheduler()
  const event=gate.candidate(route,n,100)
  assert.equal(scheduler.update(event,100).play,'night')
  gate.commit(event)
  assert.equal(scheduler.update(gate.candidate(route,n,200),200).play,undefined)
  assert.equal(scheduler.update(null,300).cancel,true)
  gate.commit(null)
  assert.equal(gate.candidate(route,n,200000),null)
  assert.equal(gate.candidate(route,undefined,500),null)
  assert.ok(gate.candidate({},n,500))
  for(const kind of ['above','sign','curve','advisory'])assert.ok(policies[kind].priority>policies.night.priority)
})
