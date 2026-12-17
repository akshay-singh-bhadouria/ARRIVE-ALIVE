import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createScheduler,fromWarning,reliable,policies,messages} from '../src/features/alerts/scheduler.ts'
import {localVoice} from '../src/features/alerts/browser.ts'

const event = {type:'above',timestamp:1000,currentKmh:59,limitKmh:50,excessKmh:9,roadId:5,confidence:'high'}
const sample = (kind,timestamp,key='5/50')=>({kind,timestamp,key})

test('reject missing limits, stale samples, unconfirmed matches and invalid values',()=>{
  assert.equal(reliable(event,1000,5000),true)
  for(const patch of [{timestamp:-4000},{timestamp:1050},{currentKmh:null},{currentKmh:NaN},
    {limitKmh:0},{limitKmh:null},{roadId:null},{confidence:'unconfirmed'},{confidence:'moderate'},{type:'unavailable'}])
    assert.equal(reliable({...event,...patch},1000,5000),false)
  assert.equal(fromWarning({...event,currentKmh:48},true),null)
  assert.equal(fromWarning({...event,type:'below'},true),null)
  const near={...event,type:'approaching',currentKmh:47}
  assert.equal(fromWarning(near,false),null)
  assert.equal(fromWarning(near,true).kind,'approaching')
})
test('one normal alert, no duplicate or stale replay, reminder at 20s',()=>{
  const engine=createScheduler()
  const first=sample('above',1000)
  assert.equal(engine.update(first,1000).play,'above')
  for(let now=2000;now<21000;now+=1000) assert.equal(engine.update(sample('above',now),now).play,undefined)
  assert.equal(engine.update(first,21000).play,undefined)
  assert.equal(engine.update(sample('above',21000),21000).play,'above')
  assert.equal(engine.update(sample('above',21000),21000).play,undefined)
})
test('immediate escalation, 15 second severe reminder and cancellation on slowing',()=>{
  const engine=createScheduler()
  engine.update(sample('approaching',0),0)
  assert.deepEqual(engine.update(sample('above',500),500),{cancel:true,play:'above'})
  assert.deepEqual(engine.update(sample('significant',1000),1000),{cancel:true,play:'significant'})
  assert.equal(engine.update(sample('significant',15999),15999).play,undefined)
  assert.equal(engine.update(sample('significant',16000),16000).play,'significant')
  assert.deepEqual(engine.update(sample('above',16500),16500),{cancel:true})
  assert.deepEqual(engine.update(null,17000),{cancel:true})
  assert.equal(engine.update(sample('above',17500),17500).play,undefined)
  assert.equal(engine.update(sample('above',22000),22000).play,'above')
})
test('road and limit identity replace old warnings, resets clear history',()=>{
  const engine=createScheduler()
  engine.update(sample('above',100),100)
  assert.deepEqual(engine.update(sample('above',200,'6/50'),200),{cancel:true,play:'above'})
  assert.deepEqual(engine.update(sample('above',300,'6/40'),300),{cancel:true,play:'above'})
  engine.reset()
  assert.equal(engine.update(sample('above',400,'6/40'),400).play,'above')
})
test('matching local voices only, separate bilingual tests and finite vibration patterns',()=>{
  const remote={lang:'hi-IN',localService:false}
  const en={lang:'en-US',localService:true}
  const hi={lang:'hi-IN',localService:true}
  assert.equal(localVoice({getVoices:()=>[remote,en]},'hi'),undefined)
  assert.equal(localVoice({getVoices:()=>[remote,en,hi]},'hi'),hi)
  assert.equal(localVoice({getVoices:()=>[remote,en,hi]},'en'),en)
  assert.equal(localVoice(null,'en'),undefined)
  assert.match(messages.en.above,/mapped speed limit/)
  assert.match(messages.hi.significant,/गति चेतावनी/)
  assert.match(messages.en.test,/test/)
  assert.match(messages.hi.test,/जाँच/)
  assert.deepEqual(policies.above.pattern,[200,150,200])
  assert.deepEqual(policies.significant.pattern,[300,150,300,150,300])
  assert.deepEqual(policies.approaching.pattern,[])
})
