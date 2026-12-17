import {test} from 'node:test'
import assert from 'node:assert/strict'
import samples from './osrm-samples.json' with {type:'json'}
import {scenario} from '../src/features/curves/scenarios.ts'
import {analyse} from '../src/features/curves/detect.ts'
import {delta,sample,pathOf} from '../src/features/curves/geometry.ts'
import {curveCap,forecast,locate,leadDistance} from '../src/features/curves/predict.ts'
import {createScheduler,curveAlert,curveSpeech,policies} from '../src/features/alerts/scheduler.ts'

const {points,analysis}=scenario(1)
const bend=analysis.bends[0]
const straight=points.slice(0,30)
const predict=(m,s=60)=>forecast(analysis,m,s,null,null,{},1000)

test('straight, noisy spike, duplicates, uneven spacing and signed wrap',()=>{
  assert.equal(delta(359,2),3)
  assert.equal(delta(2,359),-3)
  assert.equal(analyse(straight).bends.length,0)
  const noisy=structuredClone(straight)
  noisy[15][1]+=0.00015
  assert.equal(analyse(noisy).bends.length,0)
  const uneven=points.filter((_,i)=>i%4!==1).flatMap(p=>[p,p])
  assert.ok(Math.abs(analyse(uneven).bends[0].radius-55)<8)
})
test('dense geometry radius, severity, direction, hairpin and grouped bends',()=>{
  assert.equal(bend.severity,'high')
  assert.ok(Math.abs(bend.radius-55)<3 && Math.abs(bend.turn+90)<3)
  assert.equal(scenario(0).analysis.bends[0].severity,'low')
  const scaled=points.map(([x,y])=>[79.932+2*(x-79.932),23.17+2*(y-23.17)])
  assert.equal(analyse(scaled).bends[0].severity,'moderate')
  assert.equal(scenario(2).analysis.bends[0].type,'Hairpin bend')
  assert.equal(scenario(3).analysis.bends[0].group,'S-bend')
  assert.equal(scenario(4).analysis.bends[0].group,'Consecutive bends')
  assert.ok(scenario(3).analysis.bends[1].turn>0)
})
test('ignore intersection turns and roundabout vertices, reject invalid and recorded sparse geometry',()=>{
  assert.equal(scenario(5).analysis.bends.length,0)
  assert.equal(analyse(points,points.slice(30,45)).bends.length,0)
  assert.equal(scenario(6).analysis,null)
  assert.equal(analyse([...points,[NaN,0]]),null)
  assert.equal(analyse([]),null)
  assert.equal(analyse(samples.india.routes[0].geometry.coordinates),null)
})
const match={confidence:'high',direction:'forward',segment:[points[0],points[29]],road:{tags:{}}}
const fix=(m,t)=>{const [longitude,latitude]=sample(analysis.path,m);return {longitude,latitude,heading:90,accuracy:4,timestamp:t}}
const first=locate(analysis.path,fix(30,1000),match,60,1000,null)
test('progress needs forward movement, good GPS, matched road, direction and freshness',()=>{
  assert.equal(first.forward,false)
  const good=fix(47,2000)
  const next=locate(analysis.path,good,match,60,2000,first)
  assert.ok(next.forward && Math.abs(next.metres-47)<0.1)
  for(const patch of [{heading:270},{heading:null},{accuracy:18},{latitude:23.171},{timestamp:-9999}]){
    assert.equal(locate(analysis.path,{...good,...patch},match,60,2000,first),null)
  }
  assert.equal(locate(analysis.path,good,null,60,2000,first),null)
  assert.equal(locate(analysis.path,good,match,0,2000,first),null)
  assert.equal(locate(analysis.path,fix(29,2000),match,60,2000,first).forward,false)
  assert.equal(locate(analysis.path,good,{...match,road:{tags:{junction:'roundabout'}}},60,2000,first),null)
  const loop=pathOf([...straight,...straight.slice().reverse()])
  assert.equal(locate(loop,good,match,60,2000,first),null)
  const parallel=pathOf([...straight,...straight.slice().reverse().map(([x,y])=>[x,y+.00003])])
  assert.equal(locate(parallel,good,match,60,2000,first),null)
})
test('along-road distance through first bend to second, approach, entry, exit and cancellation',()=>{
  const s=scenario(3).analysis
  const h=forecast(s,390,50,null,null,{},0).hazard
  assert.equal(h.metres,s.bends[1].start-390)
  assert.equal(predict(10,20).state,'upcoming')
  assert.equal(predict(260,20).state,'caution')
  assert.equal(predict(100).state,'urgent')
  assert.ok(Math.abs(predict(100).hazard.seconds-12)<0.1)
  assert.equal(curveAlert(predict(320),1),null)
  assert.equal(predict(400).state,'passed')
  assert.equal(predict(500).state,'clear')
})
test('lead varies by speed, severity, excess, conditions and caps',()=>{
  const lead=(kmh,severity='high',cap=null,reports={})=>leadDistance(kmh,severity,cap,reports,1000)
  assert.ok(lead(80)>lead(30))
  assert.ok(lead(60)>lead(60,'low'))
  assert.ok(lead(60,'high',40)>lead(60))
  assert.ok(lead(60,'high',null,{weather:{value:'Rain',time:0}})>lead(60))
  assert.equal(lead(250),550)
  assert.equal(curveCap(bend,18,25),18)
  assert.equal(curveCap(bend,35,20),20)
  assert.equal(curveCap({...bend,quality:'limited'},20,25),null)
})
test('rounded bilingual distance, one-time escalation, cancellation and priority',()=>{
  const c=predict(101)
  assert.match(curveSpeech(c,'en'),/200 metres/)
  assert.match(curveSpeech(c,'hi'),/200 मीटर/)
  const scheduler=createScheduler()
  assert.equal(scheduler.update(curveAlert(predict(260,20),100),100).play,'curve')
  assert.deepEqual(scheduler.update(curveAlert(c,200),200),{cancel:true,play:'urgentCurve'})
  assert.equal(scheduler.update(curveAlert(c,50000),50000).play,undefined)
  assert.equal(scheduler.update(null,50100).cancel,true)
  scheduler.reset()
  scheduler.update(curveAlert(c,100),100)
  assert.equal(scheduler.update({kind:'above',key:'4/60',timestamp:200},200).play,'above')
  assert.equal(scheduler.update(curveAlert(c,300),300).play,undefined)
  assert.ok(policies.above.priority>policies.urgentCurve.priority && policies.curve.priority>policies.advisory.priority)
})
