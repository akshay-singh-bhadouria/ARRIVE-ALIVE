import {test} from 'node:test'
import assert from 'node:assert/strict'
import {importDataset} from '../src/features/blackspots/import.ts'
import {indexDataset,assessRoute,predict} from '../src/features/blackspots/engine.ts'
import {createHistoryGate,historicalSpeech} from '../src/features/blackspots/warnings.ts'
import {demo} from '../src/features/blackspots/demo.ts'
import {policies,createScheduler} from '../src/features/alerts/scheduler.ts'
import {pathOf} from '../src/features/curves/geometry.ts'

const bytes=s=>new TextEncoder().encode(s).buffer
const xy=(x,y=0)=>[x/111195,y/111195]
const base={id:'test-only',name:'Synthetic fixture',road:'Example',state:'Test',district:'Demo',
  authority:'Fixture',sourceUrl:'https://example.invalid/fixture',published:'2022-01-01',version:'A',
  period:'2018–20',designation:'official',accuracy:'verified',accuracyM:4,direction:'forward',wayId:3,
  geometry:{type:'Point',coordinates:xy(100,80)}}
const json=rows=>importDataset('fixture.json',bytes(JSON.stringify(rows)))
async function reviewed(rows){
  const raw=bytes(JSON.stringify(rows))
  const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',raw)).toString('hex')
  return importDataset('fixture.json',raw,[{...base,sha256,license:'Test only',definition:'Test',verifiedOn:'2023-01-01',coveredWays:[3]}])
}
test('local import never self-certifies. Unavailable counts remain null',async()=>{
  const data=await json([{...base,verifiedOn:'2025-01-01',official:true}])
  assert.equal(data.records[0].designation,'unverified')
  assert.equal(data.records[0].verifiedOn,null)
  assert.equal(data.records[0].accidents,null)
  assert.equal(indexDataset(data),null)
  const trusted=await reviewed([base])
  assert.equal(trusted.records[0].designation,'official')
  assert.equal((await reviewed([{...base,authority:'Changed'}])).errors.length,1)
})
test('CSV, quoted names, chainage, null GeoJSON and unresolved accuracy',async()=>{
  const data=await importDataset('fixture.csv',bytes('id,name,road,state,district,authority,sourceUrl,version,chainage\r\n1,"A, B",road,Test,Demo,A,https://example.invalid,v1,km 10'))
  assert.equal(data.records[0].name,'A, B')
  assert.equal(data.records[0].geometry,null)
  assert.equal(data.unresolved,1)
  const geo=await importDataset('demo.geojson',bytes(JSON.stringify({type:'FeatureCollection',features:[
    {type:'Feature',properties:base,geometry:null},{type:'Feature',properties:{...base,id:'b'},geometry:base.geometry}]})))
  assert.equal(geo.records.length,2)
  assert.equal(geo.unresolved,1)
  await assert.rejects(importDataset('bad.csv',bytes('id,name\n1,"broken')))
})
test('reject duplicates, invalid geometry, counts, dates, missing sources, synthetic and unsupported classifications',async()=>{
  for(const patch of [{id:''},{name:null},{authority:''},{sourceUrl:'javascript:void(0)'},{geometry:{type:'Point',coordinates:[185,10]}},
    {geometry:{type:'LineString',coordinates:[[0,0],[0,0]]}},{geometry:null,latitude:23},{accidents:-1},{injuries:1.5},
    {published:'2024-02-31'},{accuracyM:-3},{direction:'maybe'},{designation:'synthetic'},{designation:'risk'}])
    assert.equal((await json([{...base,...patch}])).errors.length,1,JSON.stringify(patch))
  assert.equal((await json([base,base,{...base,id:'other'}])).errors.length,2)
})
const line=[xy(0),xy(100),xy(100,200)]
const path=pathOf(line)
const position={path,metres:30,spans:[{road:{id:3},direction:'forward',start:0,end:270,line}]}
const ctx={kmh:65,now:2000,timestamp:1000,metres:30,advisory:null,curveCap:null,limit:80,hazards:[],night:false}
const assessment=async patch=>assessRoute(indexDataset(await reviewed([{...base,...patch}])),position)
test('along-route distance, entrance, speed-dependent lead, missing vs uncovered',async()=>{
  const a=await assessment({})
  const p=predict(a,ctx)
  assert.ok(Math.abs(p.metres-150)<1)
  assert.equal(p.status,'Approaching')
  assert.equal(predict(a,{...ctx,kmh:12}).status,'Upcoming')
  assert.equal(predict(a,{...ctx,metres:181}).status,'Passed')
  assert.equal(predict(null,ctx).status,'Dataset unavailable')
  assert.equal(predict(a,null).status,'Monitoring unavailable')
  assert.equal(predict(a,{...ctx,now:6000}).status,'Monitoring unavailable')
  assert.equal(predict({...a,hits:[]},ctx).status,'No relevant record in available coverage')
  assert.equal(demo(9,0,60).prediction.status,'No dataset coverage')
})
test('exclude parallel, opposite, wrong way identity, unresolved, overlapping and approximate',async()=>{
  for(const patch of [{wayId:55},{direction:'backward'},{direction:'unknown'},{accuracy:'approximate'},
    {geometry:null},{accuracyM:20},{geometry:{type:'Point',coordinates:xy(108,80)}}])
    assert.equal((await assessment(patch)).hits.length,0)
  const index=indexDataset(await reviewed([base]))
  const loop=pathOf([...line,...line.slice().reverse()])
  assert.equal(assessRoute(index,{...position,path:loop}).hits.length,0)
})
test('section intersection, rectification, multiple examples, no arbitrary speed',async()=>{
  const a=await assessment({geometry:{type:'LineString',coordinates:[xy(100,10),xy(100,80)]}})
  assert.equal(predict(a,{...ctx,metres:120}).status,'Inside documented section')
  assert.equal(predict(a,ctx).advisory,null)
  assert.equal(predict(a,{...ctx,advisory:50,curveCap:32}).advisory,32)
  const repaired=indexDataset(await reviewed([{...base,rectification:'rectified'}]))
  assert.equal(assessRoute(repaired,position).hits.length,0)
  assert.equal(assessRoute(repaired,position,true).hits[0].record.designation,'rectified')
  assert.equal(demo(1,240,60).prediction.status,'Inside documented section')
  assert.equal(demo(2,315,60).prediction.status,'Passed')
  assert.equal(demo(3,0,60).assessment.hits.length,2)
  assert.equal(demo(4,90,60).prediction.overlap,true)
  assert.equal(demo(6,0,60).assessment.hits.length,0)
})
test('historical event priority, GPS loss, route changes, overlap and duplicate suppression',async()=>{
  const p=predict(await assessment({}),ctx)
  const gate=createHistoryGate(),route={},data={},scheduler=createScheduler()
  const event=gate.candidate(route,data,p,1000)
  assert.equal(scheduler.update(event,1000).play,'history')
  gate.commit(event)
  assert.equal(scheduler.update(gate.candidate(route,data,p,1000),1000).play,undefined)
  assert.ok(policies.above.priority>policies.history.priority)
  assert.equal(scheduler.update(null,1100).cancel,true)
  gate.commit(null)
  assert.equal(gate.candidate(route,data,p,1000),null)
  assert.equal(gate.candidate({},data,p,1000).kind,'history')
  assert.equal(gate.candidate({},data,{...p,overlap:true},1000),null)
  assert.equal(gate.candidate({},data,demo(0,100,60).prediction,0),null)
  assert.match(historicalSpeech(p,'hi'),/दुर्घटना/)
})
