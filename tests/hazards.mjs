import test from 'node:test'
import assert from 'node:assert/strict'
import {pathOf} from '../src/features/curves/geometry.ts'
import {categories,duplicate,lifetime,parseReports,state,stationary,validate} from '../src/features/hazards/model.ts'
import {createReportGate,forecastReports,reportSpeech,roadAt} from '../src/features/hazards/predict.ts'

const now=1800000000000
const geometry=Array.from({length:32},(_,i)=>[79.932+0.000098*i,23.17])
const path=pathOf(geometry),road={id:10,geometry}
const r={schemaVersion:1,id:'sample',category:'pothole',latitude:23.17,longitude:geometry[9][0],
  roadId:10,roadName:null,locationSource:'gps',accuracy:4,severity:'moderate',description:null,direction:'forward',
  observed:now,created:now,updated:now,expires:now+lifetime('pothole'),status:'active',source:'local',
  verification:'self-reported',duplicateGroup:null}
const predict=(item=r,m=60,speed=50,t=now,roads=[road])=>forecastReports([item],roads,
  [{road,direction:'forward',start:0,end:300}],{path,metres:m},speed,t,now)
test('only fresh reliable stationary readings unlock driver controls',()=>{
  const stopped={timestamp:now,valid:true,rawKmh:0,filteredKmh:0,confidence:'high'}
  assert.ok(stationary(stopped,now))
  for(const change of [{valid:false},{timestamp:now-5000},{confidence:'moderate'},{rawKmh:1},{filteredKmh:2},{rawKmh:null}])
    assert.ok(!stationary({...stopped,...change},now))
})
test('all thirteen retention periods and expiry boundary',()=>{
  assert.deepEqual(categories.map(c=>lifetime(c)/60000),[10080,10080,15,15,360,240,240,1440,120,30,1440,240,120])
  assert.equal(state(r,r.expires-1),'active')
  assert.equal(state(r,r.expires),'expired')
  assert.equal(state({...r,status:'resolved'},r.expires),'resolved')
})
test('untrusted file limits, timestamps, provenance and identifiers',()=>{
  const file=(...reports)=>JSON.stringify({schemaVersion:1,reports})
  const [imported]=parseReports(file({...r,votes:42,duplicateGroup:'other'}),[],now)
  assert.equal(imported.source,'imported')
  assert.equal(imported.verification,'unverified')
  assert.equal(imported.duplicateGroup,null)
  assert.ok(!('votes' in imported))
  for(const change of [{id:''},{schemaVersion:2},{category:'bogus'},{latitude:91},{longitude:-200},{accuracy:0},
    {description:'x'.repeat(141)},{observed:now+1},{updated:now+1},{expires:now},{source:'verified'},{severity:'urgent'}])
    assert.throws(()=>validate({...r,...change},now))
  for(const text of ['{','[]',file(r,r),file(...Array(1001).fill(r)),' '.repeat(2097153)])
    assert.throws(()=>parseReports(text,[],now))
  assert.throws(()=>parseReports(file(r),[r],now))
})
test('duplicates require same road, close location, time and compatible direction',()=>{
  const other={...r,id:'second'}
  assert.ok(duplicate(r,other))
  for(const change of [{roadId:11},{direction:'backward'},{category:'tree'},{latitude:24},{observed:now-7*3600000}])
    assert.ok(!duplicate(r,{...other,...change}))
})
test('projection, time to arrival, approach, reach, pass, loss and exclusions',()=>{
  const p=predict()
  assert.equal(p.status,'Approaching reported hazard')
  assert.ok(Math.abs(p.metres-30)<1 && Math.abs(p.seconds-2.16)<0.1)
  assert.ok(predict(r,60,100).lead>p.lead)
  assert.equal(predict(r,90).status,'Reported hazard location reached')
  assert.equal(predict(r,100).status,'Reported hazard passed')
  assert.equal(predict(r,0,10).status,'Upcoming reported hazard')
  assert.equal(predict(r,60,50,now-5000).status,'Monitoring unavailable')
  for(const change of [{source:'synthetic'},{status:'expired'},{status:'resolved'},{roadId:11},{direction:'backward'},
    {direction:'unknown'},{latitude:23.171},{accuracy:12}])assert.ok(!predict({...r,...change}).report)
  const parallel={id:11,geometry:geometry.map(([x,y])=>[x,y+.00004])}
  assert.ok(!roadAt(r.latitude,r.longitude,[road,parallel]))
  assert.ok(!predict(r,60,50,now,[road,parallel]).report)
})
test('language, suppression, cancellation and route reset',()=>{
  assert.match(reportSpeech(r,'hi'),/सूचना/)
  assert.match(reportSpeech(r,'en'),/reported ahead/)
  const gate=createReportGate(),route={},p=predict()
  const first=gate.candidate(route,p,now,now)
  assert.equal(first.kind,'report')
  gate.commit(first,r)
  assert.equal(gate.candidate(route,undefined,now,now),null)
  gate.commit(null)
  assert.equal(gate.candidate(route,{...p,timestamp:now+20000,report:{...r,id:'copy'}},now+20000,now+20000),null)
  assert.ok(gate.candidate({},p,now,now))
})

