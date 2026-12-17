import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measure, nativeKmh, withoutSpeed, haversineMeters, speedConfig} from '../src/features/speed/measurement.ts'

const start = withoutSpeed('inactive')
function sample(previous, seconds, speedMps, meters = 0, accuracy = 3, age = 0) {
  const timestamp = 100000 + seconds * 1000
  return measure(previous, {latitude:0, longitude:meters / 111194.92664456,
    timestamp, speedMps, accuracy, heading:null}, timestamp + age)
}
function blank(session, status) {
  assert.equal(session.reading.valid,false)
  assert.equal(session.reading.filteredKmh,null)
  assert.equal(session.reading.status,status)
}

test('native meters per second, measured zero and invalid speeds', () => {
  assert.equal(nativeKmh(10),36)
  assert.equal(nativeKmh(0),0)
  for (const invalid of [null,undefined,-1,NaN,Infinity,100]) {
    assert.equal(nativeKmh(invalid), null)
    blank(sample(start,0,invalid),'acquiring')
  }
  const zero = sample(start,0,0)
  assert.equal(zero.reading.valid,true)
  assert.equal(zero.reading.filteredKmh,0)
  assert.equal(zero.reading.source,'native')
  assert.equal(sample(start,0,50).reading.filteredKmh,180)
})

test('constant speed, noise reduction, acceleration, deceleration and immediate stop', () => {
  const cruise = sample(sample(start,0,10),1,10,10)
  assert.equal(cruise.reading.filteredKmh,36)
  const jitter = sample(cruise,2,11,20)
  assert.equal(jitter.reading.rawKmh,39.6)
  assert.ok(jitter.reading.filteredKmh>36 && jitter.reading.filteredKmh<39.6)
  const faster = sample(cruise,2,15,24)
  assert.ok(faster.reading.filteredKmh>50 && faster.reading.filteredKmh<=54)
  const slower = sample(faster,3,10,36)
  assert.ok(slower.reading.filteredKmh<40)
  assert.equal(sample(slower,4,0,40).reading.filteredKmh,0)
})

test('Haversine distance, coordinate fallback and preference for native speed', () => {
  assert.ok(Math.abs(haversineMeters({latitude:0,longitude:0},{latitude:0,longitude:1}) - 111194.93)<0.1)
  const initial = sample(start,0,null)
  blank(initial,'acquiring')
  const estimate = sample(initial,2,null,30)
  assert.equal(estimate.reading.source,'estimate')
  assert.ok(Math.abs(estimate.reading.filteredKmh-54)<0.01)
  const next = sample(estimate,4,null,60)
  assert.ok(Math.abs(next.reading.filteredKmh-54)<0.01)
  assert.equal(sample(next,5,5,75).reading.filteredKmh,18)
  assert.equal(sample(next,5,0,75).reading.filteredKmh,0)
})

test('stationary drift and uncertainty do not imply a measured speed', () => {
  let session = sample(start,0,null,0,8)
  for (let t=1;t<=4;t++) {
    session=sample(session,t,null,t%2 ? 2 : -1,8)
    blank(session,'low')
  }
  blank(sample(start,1,12,0,75),'low')
  blank(sample(start,1,null,0,25),'low')
  blank(sample(start,1,12,0,-1),'unavailable')
  blank(sample(start,1,12,NaN),'unavailable')
})

test('duplicate, reversed and short intervals cannot create speed', () => {
  const initial = sample(start,0,null)
  assert.equal(sample(initial,0,40,500),initial)
  assert.equal(sample(initial,-1,null,100),initial)
  const early = sample(initial,0.2,null,10)
  blank(early,'acquiring')
  assert.equal(sample(early,1,null,20).reading.source,'estimate')
  blank(sample(initial,8,null,80),'acquiring')
})

test('jump, stale samples, signal loss and recovery break the filter and location history', () => {
  const initial = sample(start,0,null)
  const jump = sample(initial,1,null,5000)
  blank(jump,'low')
  blank(sample(jump,2,null,20),'acquiring')
  const moving = sample(start,1,20)
  const stale = sample(moving,2,25,0,4,speedConfig.staleMs)
  blank(stale,'stale')
  assert.equal(stale.anchor,null)
  assert.equal(sample(stale,10,2).reading.filteredKmh,7.2)
  const lost = withoutSpeed('unavailable')
  blank(sample(lost,3,null,30),'acquiring')
  assert.equal(sample(lost,4,10).reading.filteredKmh,36)
})
