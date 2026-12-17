import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchRoad,stabilize} from '../src/features/safety/match.ts'
import {parseLimit,resolveLimit} from '../src/features/safety/limits.ts'
import {evaluateWarning} from '../src/features/safety/warning.ts'
import {roadCache,decodeRoads,areaKey,overpass} from '../src/features/safety/roads.ts'

// Synthetic road fixtures. Coordinates, tags and speeds are not real road observations.
const fix={latitude:0,longitude:0,accuracy:5,heading:90}
const road=(id,y=0,tags={})=>({id,tags:{highway:'primary',...tags},geometry:[[-.001,y/111195],[.001,y/111195]]})
const locate=(roads,overrides={},route)=>matchRoad({...fix,...overrides},roads,42,1,route)
const main=road(1)
const matched=locate([main])

test('projects to finite segments, rejects missing metadata, distant roads and poor GPS',()=>{
  assert.equal(matched.road.id,1)
  assert.equal(matched.direction,'forward')
  assert.equal(matched.segment.length,2)
  assert.equal(locate([{...main,tags:{}}]),null)
  assert.equal(locate([road(1,34)]),null)
  assert.equal(locate([main],{accuracy:30}),null)
  assert.equal(locate([main],{longitude:0.01}),null)
  assert.equal(matchRoad(fix,[main],0,null).direction,null)
})
test('parallel and service roads remain ambiguous inside accuracy, route cannot override GPS',()=>{
  assert.equal(locate([main,road(2,4,{highway:'service'})],{},main.geometry),null)
  const service=road(2,18,{highway:'service'})
  assert.equal(locate([main,service],{latitude:18/111195},main.geometry).road.id,2)
  const flyover={...road(3,0,{bridge:'yes'}),geometry:[[0,-.001],[0,.001]]}
  assert.equal(locate([main,flyover],{heading:null}),null)
  assert.equal(locate([main,flyover],{heading:0}).road.id,3)
  assert.equal(locate([main,flyover]).road.id,1)
})
test('oneway and reverse oneway plus transition confirmation',()=>{
  assert.equal(locate([road(1,0,{oneway:'-1'})]),null)
  assert.equal(locate([road(1,0,{oneway:'yes'})],{heading:270}),null)
  assert.equal(locate([road(1,0,{oneway:'-1'})],{heading:270}).direction,'backward')
  const other=locate([road(2)])
  const transition=stabilize({id:1,pending:null,time:0},other,1000)
  assert.equal(transition.match,null)
  assert.equal(stabilize(transition.memory,other,1000).match,null)
  assert.equal(stabilize(transition.memory,other,2000).match.road.id,2)
})
test('numeric, explicit speed units and missing or non-numeric tags',()=>{
  assert.equal(parseLimit('40'),40)
  assert.equal(parseLimit('50 km/h'),50)
  assert.equal(parseLimit('30 mph'),48.28032)
  assert.equal(parseLimit('10 knots'),18.52)
  for(const value of [undefined,'signals','IN:rural','none','-20','50;80','0','80xyz'])assert.equal(parseLimit(value),null)
  assert.equal(resolveLimit({highway:'motorway'},null).reason,'missing')
})
test('direction, passenger-car overrides, unsupported conditional, lane and vehicle rules',()=>{
  const tags={maxspeed:'60','maxspeed:forward':'40','maxspeed:backward':'55'}
  assert.equal(resolveLimit(tags,'forward').kmh,40)
  assert.equal(resolveLimit(tags,'backward').kmh,55)
  assert.equal(resolveLimit(tags,null).kmh,null)
  assert.equal(resolveLimit({maxspeed:'60','maxspeed:motorcar':'45'},null).kmh,45)
  assert.equal(resolveLimit({maxspeed:'60','maxspeed:hgv':'40'},null).kmh,60)
  for(const key of ['maxspeed:conditional','maxspeed:lanes','maxspeed:motorcar:conditional','maxspeed:unknown']) {
    assert.equal(resolveLimit({maxspeed:'60',[key]:'30 @ (wet)'},'forward').reason,'uncertain')
  }
})
const reading=(raw,filtered=raw)=>({rawKmh:raw,filteredKmh:filtered,timestamp:1000,confidence:'high',valid:true})
const warn=(raw,prev=null,filtered=raw,limit=50,match=matched)=>evaluateWarning(prev,reading(raw,filtered),match,limit,1050)
test('all warning boundaries, raw onset, release hysteresis and exact excess',()=>{
  assert.equal(warn(44).type,'below')
  assert.equal(warn(45).type,'approaching')
  assert.equal(warn(50).type,'approaching')
  assert.equal(warn(50.01,null,49).type,'above')
  const severe=warn(62,null,52)
  assert.equal(severe.type,'significant')
  assert.equal(severe.excessKmh,12)
  assert.equal(severe.roadId,1)
  assert.equal(warn(59,severe).type,'significant')
  assert.equal(warn(57,severe).type,'above')
  assert.equal(warn(49.8,severe,50.4).type,'above')
  assert.equal(warn(49.8,severe,49.9).type,'approaching')
  assert.equal(warn(44,warn(46)).type,'approaching')
  assert.equal(warn(42,warn(46)).type,'below')
})
test('road/limit changes and invalid, stale or lost GPS reset alerts',()=>{
  const prev=warn(65)
  assert.equal(warn(59,prev,59,50,locate([road(2)])).type,'above')
  assert.equal(warn(59,prev,59,51).type,'above')
  assert.equal(warn(70,prev,70,null).type,'unavailable')
  assert.equal(warn(70,prev,70,50,null).type,'unavailable')
  assert.equal(evaluateWarning(prev,reading(55),matched,50,7000).type,'unavailable')
  const lost=evaluateWarning(prev,{...reading(55),valid:false},matched,50,1200)
  assert.equal(lost.type,'unavailable')
  assert.equal(warn(59,lost).type,'above')
})
test('clipped geometries retain tags and cannot bridge gaps or partial results',()=>{
  const pt={lat:0,lon:0}
  const elements=[{type:'way',id:1,tags:main.tags,geometry:[pt,pt,null,pt,pt]}]
  assert.equal(decodeRoads({elements}).length,2)
  assert.throws(()=>decodeRoads({elements,remark:'Timeout'}))
  assert.equal(areaKey(23.170152,79.932451),'23.170,79.932')
})
test('bounded cache, deduplication, expiry, request spacing and failed provider backoff',async()=>{
  let time=0, count=0
  const config={interval:100,ttl:250,capacity:1,backoff:300,timeout:300}
  const cache=roadCache({async lookup(key){count++;if(key==='fail')throw Error('offline');return [main]}},config,()=>time)
  const p=cache.load('a')
  assert.equal(cache.load('a'),p)
  await p
  await cache.load('a')
  assert.equal(count,1)
  await assert.rejects(cache.load('b'))
  time+=110
  await cache.load('b')
  assert.equal(cache.peek('a'),undefined)
  time+=260
  assert.equal(cache.peek('b'),undefined)
  await assert.rejects(cache.load('fail'))
  assert.equal(cache.wait(),300)
  time+=301
  await assert.rejects(cache.load('fail'))
  assert.equal(cache.wait(),600)
})
test('cancellation, timeout and malformed network response',async()=>{
  const cache=roadCache({lookup:(_,signal)=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))))},
    {interval:0,timeout:10,ttl:100,capacity:1,backoff:200})
  const task=cache.load('a')
  cache.cancel()
  await assert.rejects(task)
  await assert.rejects(cache.load('b'))
  assert.ok(cache.wait()>0)
  const original=global.fetch
  try {
    global.fetch=async()=>new Response('busy',{status:429,headers:{'Retry-After':'60'}})
    await assert.rejects(overpass('https://example.invalid').lookup('23.170,79.932',new AbortController().signal),
      err=>err.retryAt>Date.now())
  } finally {global.fetch=original}
})
