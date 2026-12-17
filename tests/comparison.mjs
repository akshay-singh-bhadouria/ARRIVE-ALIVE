import test from 'node:test'
import assert from 'node:assert/strict'
import {prepare,assess} from '../src/features/comparison/evidence.ts'
import {recommend,compare} from '../src/features/comparison/compare.ts'
import {plan,collect,budget} from '../src/features/comparison/corridor.ts'
import {scenario} from '../src/features/curves/scenarios.ts'
import {indexDataset} from '../src/features/blackspots/engine.ts'
import {decodeRoads,roadCache} from '../src/features/safety/roads.ts'
import {boundedJson} from '../src/features/safety/boundedJson.ts'
import {pathOf} from '../src/features/curves/geometry.ts'

const now=Date.parse('2026-06-01T06:30:00Z')
const points=Array.from({length:151},(_,i)=>[79.932+i*.000098,23.17])
const base=(coordinates=points,seconds=600)=>prepare({coordinates,seconds,meters:pathOf(coordinates).length,calculatedAt:now,exclusions:[]})
const input={cells:[],conditions:{},now,departure:now,records:[],history:null}
const route=base()
const line=assess(route,input),bend=assess(base(scenario(1).points,100),input)
const way={type:'way',id:10,tags:{highway:'primary',width:'3',lanes:'1',smoothness:'bad',surface:'gravel',lit:'no',maxspeed:'60'},
  nodes:points.map((_,i)=>100+i),geometry:points.map(([lon,lat])=>({lon,lat}))}
const roads=decodeRoads({elements:[way,{type:'node',id:220,tags:{highway:'crossing',traffic_calming:'hump',hazard:'animal_crossing'}},
  {type:'node',id:999,tags:{place:'village'},lon:points[121][0],lat:23.17}]})
const cells=[{key:'23.170,79.944',roads,expires:now+600000}]
const record={id:'a',roadId:10,source:'imported',verification:'unverified',direction:'forward',status:'active',
  category:'animal',observed:now-20000,expires:now+880000,latitude:23.17,longitude:points[120][0],accuracy:3}

test('provider time, geometry dominance, one route and balanced time cap',()=>{
  assert.equal(bend.curves.high,1)
  const rows=[line,bend]
  assert.equal(recommend(rows,'Fastest').index,1)
  assert.equal(recommend(rows,'Safety-first').index,0)
  assert.equal(recommend(rows,'Balanced',8).index,1)
  assert.equal(recommend(rows,'Balanced',15).index,0)
  assert.equal(recommend([line],'Safety-first').supported,false)
  assert.ok(assess(base(scenario(2).points),input).curves.hairpins)
  assert.ok(assess(base(scenario(4).points),input).curves.groups)
})
test('conflicts, unequal coverage, normalised exposure and missing evidence never win by report count',()=>{
  const first={...bend,route:{...bend.route,meters:100}}
  const second={...bend,curves:{...bend.curves,high:2},route:{...bend.route,meters:1000}}
  assert.equal(compare(first,second).dominates,false)
  assert.equal(compare(second,first).dominates,false)
  assert.equal(recommend([line,{...line,reports:[record]}],'Safety-first').supported,false)
  assert.equal(recommend([line,{...bend,curves:null}],'Safety-first').supported,false)
  assert.equal(recommend([line,{...bend,metres:{...bend.metres,poor:100}}],'Balanced').supported,false)
  assert.equal(line.historical,null)
  assert.equal(line.unknown,line.route.meters)
})
test('complete route projection beyond live range, partial tags, lighting, signals and arrival expiry',()=>{
  const history=indexDataset({review:{version:'fixture',coveredWays:[10]},records:[{id:'test',wayId:10,
    geometry:{type:'Point',coordinates:points[120]},accuracy:'verified',accuracyM:4,direction:'forward',designation:'official'}]})
  const options={...input,cells,history,records:[record,{...record,id:'b'}],conditions:{weather:{time:now,value:'Fog'}}}
  const a=assess(route,options)
  assert.ok(a.metres.matched>300 && a.unknown>1000)
  assert.equal(a.metres.poor,a.metres.matched)
  assert.equal(a.metres.narrow,a.metres.matched)
  assert.equal(a.metres.unlit,a.metres.matched)
  assert.equal(a.metres.darkUnlit,0)
  assert.equal(a.crossings,1)
  assert.equal(a.calming,1)
  assert.equal(a.animals,1)
  assert.equal(a.historical,1)
  assert.deepEqual(a.contexts,['Village surroundings'])
  assert.deepEqual(a.limits,[60])
  assert.equal(a.reports.length,1)
  assert.equal(a.conditions.weather.value,'Fog')
  const later=assess(route,{...options,departure:now+43200000})
  assert.ok(later.metres.darkUnlit>0)
  assert.equal(later.reports.length,0)
  assert.equal(later.conditions.weather,undefined)
  assert.equal(assess(route,{...options,now:now+600001}).metres.matched,0)
  assert.equal(assess(route,{...options,records:[{...record,direction:'backward'}]}).reports.length,0)
})
test('sample cells, overlapping routes, ambiguity, geometry and response budgets',async()=>{
  assert.deepEqual(plan([route.path,route.path]),plan([route.path]))
  assert.ok(plan([route.path]).length<=budget.cells)
  const parallel={...way,id:11,geometry:way.geometry.map(p=>({...p,lat:p.lat+.00003}))}
  const other=decodeRoads({elements:[way,parallel]})
  assert.equal(assess(route,{...input,cells:[{...cells[0],roads:other}]}).metres.matched,0)
  assert.equal(prepare({...route.route,meters:budget.routeM+1}).path,null)
  await assert.rejects(boundedJson(new Response('x'.repeat(200)),100))
})
test('cache hits, duplicate cells, failure after partial results, retry and cancellation',async()=>{
  let requests=0,received=[]
  const cache=roadCache({lookup:async key=>{
    requests++
    if(key==='bad')throw Error('unavailable')
    return roads
  }},{ttl:600000,interval:0,timeout:2000,capacity:5,backoff:0})
  const fetch=keys=>collect(keys,cache,new AbortController().signal,v=>{received=v})
  await assert.rejects(fetch(['a','a','bad']))
  assert.equal(received.length,1)
  await fetch(['a','b'])
  assert.equal(requests,3)
  const abort=new AbortController()
  const slow=roadCache({lookup:(_key,signal)=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))})
  const pending=collect(['c'],slow,abort.signal,()=>{})
  abort.abort()
  await assert.rejects(pending)
})

