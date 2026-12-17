import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advisoryWarning,characteristics,currentReports,dialSpeed,recommend,rules,stabilize} from '../src/features/advisory/model.ts'
import {evaluateWarning} from '../src/features/safety/warning.ts'
import {createScheduler,messages,policies} from '../src/features/alerts/scheduler.ts'

const tags={highway:'primary',surface:'asphalt',smoothness:'good',width:'7 m',lanes:'2'}
const context={
  match:{road:{id:4,tags},direction:'forward',confidence:'high'},
  speed:{timestamp:1000,rawKmh:55,filteredKmh:55,valid:true,confidence:'high'},
  limit:{reason:'mapped',kmh:60},
}
const wet={moisture:{value:'Wet',time:1000}}
const poor={visibility:{value:'Poor',time:1000}}
const missing={reason:'missing',kmh:null}
const model=(extra={},reports={},limit=context.limit)=>recommend({...context,limit,
  match:{...context.match,road:{id:4,tags:{...tags,...extra}}}},reports,1000)

test('parse metric width, lanes, direction, bridge, mapped restrictions and unknown fields',()=>{
  const road=characteristics({...tags,oneway:'-1',traffic_calming:'hump',junction:'roundabout',bridge:'yes'},context.limit)
  assert.deepEqual(road,{highway:'primary',widthM:7,lanes:2,surface:'asphalt',smoothness:'good',oneway:'-1',
    calming:'hump',junction:'roundabout',bridge:'yes',limit:context.limit})
  const empty=characteristics({width:'3-5',lanes:'2;1',surface:'unknown'},missing)
  assert.ok(Object.entries(empty).every(([k,v])=>k==='limit'||v===null))
})
test('baseline needs evidence, unknown limit needs all core fields, unresolved restrictions suppress advice',()=>{
  assert.equal(model().kmh,60)
  assert.equal(model({width:null,surface:null,smoothness:null}),null)
  assert.equal(model({}, {},missing).kmh,45)
  assert.equal(model({lanes:null},wet,missing),null)
  assert.equal(model({},{},{reason:'uncertain',kmh:null}),null)
  assert.equal(model({smoothness:'impassable'}),null)
  assert.equal(model({}, {},{reason:'mapped',kmh:2.5}).kmh,2)
})
test('isolated factors, combined reductions, no double counting wet/rain or poor/fog, no minimum floor',()=>{
  assert.equal(model({width:'3'}).kmh,48)
  assert.equal(model({width:'5.4'}).kmh,48)
  assert.equal(model({surface:'gravel'}).kmh,45)
  assert.equal(model({},wet).kmh,51)
  assert.equal(model({},poor).kmh,33)
  assert.equal(model({},{...wet,weather:{value:'Rain',time:0}}).kmh,48)
  assert.equal(model({},{...poor,weather:{value:'Fog',time:0}}).kmh,33)
  const result=model({width:'3',surface:'dirt',smoothness:'bad',junction:'roundabout',traffic_calming:'hump'},{...wet,...poor})
  assert.equal(result.factors.length,7)
  assert.equal(result.kmh,Math.floor(60*.8*.75*.75*.65*.7*.85*.55))
  assert.equal(model({width:'3'},poor,{reason:'mapped',kmh:1}),null)
})
test('stale reports, unreliable match, lost speed and old GPS samples invalidate evidence',()=>{
  assert.deepEqual(currentReports({...wet,visibility:{value:'Poor',time:2000}},1000+rules.reportMs),
    {visibility:{value:'Poor',time:2000}})
  assert.equal(recommend(context,wet,6000),null)
  assert.equal(recommend({...context,match:null},wet,1000),null)
  assert.equal(recommend({...context,match:{...context.match,confidence:'moderate'}},wet,1000),null)
  assert.equal(recommend({...context,speed:{...context.speed,valid:false}},wet,1000),null)
  assert.equal(stabilize(model(),null),null)
})
test('tighten immediately, hold increases across fresh samples, clear across loss or way changes',()=>{
  const base=model(), lower=model({},wet)
  assert.equal(stabilize(base,lower).kmh,51)
  let state=stabilize(lower,{...base,timestamp:2000})
  assert.equal(state.kmh,51)
  assert.equal(stabilize(state,{...base,context:'5/forward',timestamp:3000}).kmh,60)
  assert.equal(stabilize(state,{...base,timestamp:8000}).kmh,60)
  state=stabilize(state,{...base,timestamp:6000})
  assert.equal(state.kmh,51)
  assert.equal(stabilize(state,{...base,timestamp:7000}).kmh,60)
  assert.equal(stabilize(state,{...model({},poor),timestamp:6100}).kmh,33)
})
test('advisory comparisons remain independent of mapped events',()=>{
  const {speed,match}=context
  assert.equal(evaluateWarning(null,speed,match,60,1000).type,'approaching')
  assert.equal(advisoryWarning(model({},wet),speed),'above')
  assert.equal(advisoryWarning(model(),speed),'approaching')
  assert.equal(advisoryWarning(model(),{...speed,rawKmh:40}),'below')
  assert.equal(advisoryWarning(null,speed),'unavailable')
  assert.equal(evaluateWarning(null,speed,match,null,1000).type,'unavailable')
  assert.equal(advisoryWarning(model({},{},missing),speed),'above')
})
test('dial follows advisory crossing immediately while preserving mapped red comparison',()=>{
  const result=model({},wet)
  const reading={...context.speed,filteredKmh:48}
  assert.equal(dialSpeed(result,reading,48,false),55)
  assert.equal(dialSpeed(result,reading,null,false),55)
  assert.equal(dialSpeed(result,reading,53,false),53)
  assert.equal(dialSpeed(result,reading,61,true),61)
})
test('advisory cooldown, bilingual warning, gentle vibration and immediate mapped priority',()=>{
  const scheduler=createScheduler()
  const update=(kind,timestamp)=>scheduler.update({kind,timestamp,key:'4/60'},timestamp)
  assert.equal(update('advisory',1000).play,'advisory')
  assert.equal(update('advisory',2000).play,undefined)
  assert.equal(update('advisory',21000).play,'advisory')
  assert.deepEqual(update('above',22000),{cancel:true,play:'above'})
  assert.match(messages.hi.advisory,/सावधान/)
  assert.deepEqual(policies.advisory.pattern,[120])
})
