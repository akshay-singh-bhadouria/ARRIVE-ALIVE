import test from 'node:test'
import assert from 'node:assert/strict'
import {scenario,simulate,scenarios} from '../src/features/hazards/demo.ts'
import {serializeReports,parseReports,types} from '../src/features/hazards/model.ts'
import {assessRouteHazards,createReportGate,reportSpeech} from '../src/features/hazards/predict.ts'
import {assessAnimals,animalSpeech} from '../src/features/animals/assessment.ts'
import {pathOf} from '../src/features/curves/geometry.ts'
import {decodeRoads} from '../src/features/safety/roads.ts'
import {createScheduler} from '../src/features/alerts/scheduler.ts'

const now=1800000000000
const run=(i,patch={})=>simulate({...scenario(i),...patch})
test('all isolated scenarios, report filtering, expiry and duplicate review',()=>{
  assert.equal(scenarios.length,21)
  for(let i=0;i<21;i++)assert.ok(run(i).animals.status)
  for(const i of [2,6,9,10,13,19])assert.equal(run(i).route.active.length,0)
  assert.equal(run(7).route.active.length,2)
  assert.ok(run(8).duplicate)
  assert.equal(run(0,{category:'closure'}).route.closures.length,1)
  assert.equal(run(1,{age:15}).animals.recent,undefined)
  assert.match(run(12).animals.status,/Recent/)
  assert.equal(run(12,{progress:140}).animals.metres,undefined)
})
test('mapped evidence, light and limited visibility, changing speed, silence for broad context',()=>{
  assert.ok(run(14).animals.warning)
  assert.equal(run(14,{speed:10}).animals.warning,undefined)
  assert.equal(run(14,{progress:130}).animals.warning,undefined)
  for(const i of [15,16]){
    const a=run(i).animals
    assert.match(a.status,/General rural/)
    assert.equal(a.metres,undefined)
    assert.equal(a.warning,undefined)
  }
  assert.deepEqual(run(16).animals.context,['Farmland','Village surroundings'])
  for(const i of [17,18])assert.match(run(i).animals.status,/Combined/)
  for(const phase of ['Dawn','Dusk','Night'])assert.ok(run(14,{phase}).animals.reduced)
  assert.match(run(20).animals.status,/Insufficient/)
  assert.match(run(14,{speed:0}).animals.status,/unavailable/)
})
test('GeoJSON and JSON round trips exclude claims and reject malformed geometry, conflicts and oversized files',()=>{
  const r={...run(1).route.nearest.report,source:'local',verification:'self-reported'}
  for(const geo of [true,false]){
    const data=serializeReports([r],geo)
    const [item]=parseReports(data,[],now)
    assert.deepEqual(item,{...r,source:'imported',verification:'unverified'})
    assert.throws(()=>parseReports(data,[r],now))
    assert.throws(()=>parseReports(data+' '.repeat(2097152),[],now))
  }
  const data=JSON.parse(serializeReports([r],true))
  for(const change of [{type:'LineString'},{coordinates:[0,91]},{coordinates:[0]},{coordinates:['0',0]}]){
    const copy=structuredClone(data)
    Object.assign(copy.features[0].geometry,change)
    assert.throws(()=>parseReports(JSON.stringify(copy),[],now))
  }
})
test('road node alignment, ambiguity, direction and stale samples',()=>{
  const geometry=Array.from({length:22},(_,i)=>({lon:i*.00009,lat:0}))
  const way={type:'way',id:1,nodes:geometry.map((_,i)=>100+i),geometry,tags:{highway:'primary',lit:'yes'}}
  function check(direction,parallel=false,age=0){
    const roads=decodeRoads({elements:[way,{type:'node',id:112,tags:{direction,hazard:'animal_crossing'}},
      {type:'way',geometry,tags:{man_made:'wildlife_crossing'}},
      ...(parallel?[{...way,id:2,geometry:geometry.map(p=>({...p,lat:.00003}))}]:[])]})
    const line=roads[0].geometry
    const spans=[{road:roads[0],start:0,end:170,direction:'forward',line}]
    const progress={path:pathOf(line),metres:40}
    const route=assessRouteHazards([],roads,spans,progress,50,now,now)
    return assessAnimals(roads,spans,progress,route,50,now-age,now,{phase:'Night',adverse:false,visibility:'Unknown'})
  }
  assert.ok(check('forward').warning)
  assert.equal(check('forward').reduced,false)
  assert.equal(check('forward',true).warning,undefined)
  assert.equal(check('backward').warning,undefined)
  assert.deepEqual(check('backward').context,['Wildlife passage structure'])
  assert.equal(check('forward',false,5000).warning,undefined)
})
test('reported wording, mapped wording, same-route suppression and higher priority interrupts',()=>{
  for(const category of Object.keys(types)){
    assert.match(reportSpeech({category},'hi'),/सूचना/)
    assert.match(reportSpeech({category},'en'),/reported ahead/)
  }
  assert.match(animalSpeech('hi',false,false),/चेतावनी/)
  assert.match(animalSpeech('en',true,true),/reported ahead.*limited/)
  const gate=createReportGate(),route={}
  const event=gate.candidate(route,undefined,now,now,'node/1')
  gate.commit(event)
  gate.commit(null)
  assert.equal(gate.candidate(route,undefined,now+20000,now+20000,'node/1'),null)
  assert.equal(gate.candidate(route,undefined,now,now+5000,'node/2'),null)
  for(const kind of ['night','sign','history','curve']){
    const scheduler=createScheduler()
    assert.equal(scheduler.update(event,now).play,'report')
    assert.equal(scheduler.update({key:kind,kind,timestamp:now+1},now+1).play,undefined)
    assert.equal(scheduler.update({key:'limit',kind:'above',timestamp:now+2},now+2).play,'above')
  }
})

