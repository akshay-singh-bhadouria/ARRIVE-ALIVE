import test from 'node:test'
import assert from 'node:assert/strict'
import {compare,recommend} from '../src/features/comparison/compare.ts'
import {simulation,scenarios} from '../src/features/comparison/demo.ts'
import {previewData} from '../src/features/comparison/preview.ts'
import {collect,budget} from '../src/features/comparison/corridor.ts'
import {roadCache} from '../src/features/safety/roads.ts'

const choice=(i,t=480,m=15)=>recommend(simulation(i,t),'Balanced',m)
test('ten fixture-only scenarios, tolerance boundary, light and report expiry',()=>{
  assert.equal(scenarios.length,10)
  assert.equal(choice(0).index,1)
  assert.equal(choice(1,480,10).index,1)
  assert.equal(choice(1,480,9).index,0)
  assert.equal(choice(2,1320).supported,true)
  assert.equal(choice(2,720).supported,false)
  assert.equal(simulation(3,360)[0].reports.length,1)
  assert.equal(simulation(3,365)[0].expired,1)
  assert.equal(simulation(4,480)[0].animals,1)
  assert.equal(simulation(5,480)[0].historical,null)
  for(const i of [3,4,5,6,7,8,9])assert.equal(choice(i,i===3?360:480).supported,false)
  assert.equal(choice(9).index,-1)
})
test('asymmetric loss never wins, unknown curves cannot dominate and extra distance cannot dilute counts',()=>{
  const [a,b]=simulation(0,480)
  for(const key of ['matched','limit','width','lanes','surface','rough','lit']){
    const degraded={...b,metres:{...b.metres,[key]:0}}
    assert.equal(compare(degraded,a).dominates,false,key)
    assert.equal(compare(a,degraded).dominates,false,key)
  }
  assert.equal(compare({...b,curves:null},a).dominates,false)
  assert.equal(compare({...b,limited:true},a).dominates,false)
  assert.equal(compare({...b,curves:a.curves},a).dominates,false)
  assert.equal(compare({...b,curves:{...b.curves,moderate:10}},a).dominates,false)
})
test('preview filters co-located points, expired reports and synthetic records without inventing sections',()=>{
  const row=simulation(3,360)[0]
  const view=hidden=>previewData({row,hidden},row.now)
  assert.equal(view([]).pins.length,0)
  row.reports[0].source='local'
  row.overlay.animalNodes.set('a',[0,0])
  row.overlay.signs.set(3,{point:[0,0],item:{kind:'crossing'}})
  assert.equal(view([]).pins.length,1)
  assert.match(view([]).pins[0].label,/Pedestrian crossing/)
  assert.equal(view(['animals','signs']).pins.length,0)
  row.overlay.history.push({record:{geometry:{type:'Point',coordinates:[1,1]},name:'Test'}})
  assert.equal(view([]).lines.history.length,0)
  assert.equal(previewData({row,hidden:['history','signs','animals']},row.now+1000000).pins.length,0)
  row.reports[0].category='pothole'
  assert.equal(previewData({row,hidden:['history','signs','animals']},row.now+1000000).pins.length,0)
})
test('request count is bounded, provider failure preserves prior samples, cancellation during spacing prevents fetch',async()=>{
  let calls=0
  const cache=roadCache({lookup:async()=>{calls++;return []}},
    {capacity:16,interval:0,backoff:0,ttl:600000,timeout:100})
  await collect(Array.from({length:200},(_,i)=>String(i)),cache,new AbortController().signal,()=>{})
  assert.equal(calls,budget.cells)
  const cancel=new AbortController()
  const pending=collect(['new'],{...cache,wait:()=>500},cancel.signal,()=>{})
  cancel.abort()
  await assert.rejects(pending)
  assert.equal(calls,budget.cells)
  let rows=[]
  const broken=roadCache({lookup:async key=>{if(key==='bad')throw Error('provider failed');return []}},
    {capacity:16,interval:0,backoff:0,ttl:600000,timeout:100})
  await assert.rejects(collect(['ok','bad'],broken,new AbortController().signal,c=>{rows=c}))
  assert.equal(rows[0].key,'ok')
})

