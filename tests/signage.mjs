import {test} from 'node:test'
import assert from 'node:assert/strict'
import samples from './osrm-samples.json' with {type:'json'}
import {decodeRoads,overpass} from '../src/features/safety/roads.ts'
import {classify,transition} from '../src/features/signage/tags.ts'
import {simulate} from '../src/features/signage/demo.ts'
import {defaults,scan,warningLead} from '../src/features/signage/engine.ts'
import {createSignGate,signSpeech} from '../src/features/signage/warnings.ts'
import {pathOf} from '../src/features/curves/geometry.ts'
import {locate} from '../src/features/curves/predict.ts'
import {policies} from '../src/features/alerts/scheduler.ts'

const point=(x,y=0)=>[x/111195,y/111195]
const coords=[point(0),point(50),point(100),point(100,50),point(100,100),point(100,150)]
const path=pathOf(coords)
const way=(id,ids,points,tags={})=>({type:'way',id,nodes:ids,tags:{highway:'secondary',...tags},geometry:points.map(([lon,lat])=>({lon,lat}))})
const node=(id,tags)=>({type:'node',id,tags})
const main=way(1,[1,2,3,4,5,6],coords,{maxspeed:'80'})
const run=(elements,options={})=>{
  const roads=decodeRoads({elements})
  const match={confidence:'high',direction:'forward',road:roads[0],segment:roads[0].geometry.slice(0,2),...options.match}
  return scan({path,metres:10},roads,match,60,{...defaults,...options.prefs},options.curve).signs
}

test('tag vocabulary, physical provenance and unsupported inferences',()=>{
  const kinds=t=>classify(t,'forward',null).map(s=>s.kind)
  for(const [tags,kind] of [[{highway:'stop',direction:'forward'},'stop'],[{highway:'give_way',direction:'forward'},'give_way'],
    [{traffic_calming:'hump'},'hump'],[{highway:'traffic_signals'},'signals'],[{junction:'roundabout'},'junction'],
    [{highway:'crossing'},'crossing'],[{railway:'level_crossing'},'rail'],[{school_zone:'yes'},'school'],
    [{bridge:'yes'},'bridge'],[{bridge:'yes',narrow:'yes'},'narrow_bridge'],[{narrow:'yes'},'narrow'],
    [{'traffic_sign:forward':'no_left_turn'},'no_left_turn'],[{'traffic_sign:forward':'IN:no_entry'},'no_entry']]){
    assert.deepEqual(kinds(tags),[kind])
  }
  for(const t of [{},{amenity:'school'},{traffic_sign:'IN:unknown'},{highway:'stop'}, {traffic_sign:'no_entry',direction:'90'},
    {'traffic_sign:backward':'stop'}, {highway:'give_way',direction:'backward'}, {highway:'crossing',foot:'no'}])
    assert.deepEqual(kinds(t),[])
  const [sign]=classify({'traffic_sign:backward':'maxspeed[40]'},'backward',null)
  assert.equal(sign.source,'Mapped sign')
  assert.equal(sign.limit,40)
  assert.equal(classify({traffic_calming:'bump'},'forward',null)[0].source,'Road feature')
})

test('connected route distance, parallel, flyover, ambiguous direction and unrelated node rejection',()=>{
  const [item]=run([main,node(5,{railway:'level_crossing'})])
  assert.ok(Math.abs(item.metres-190)<1)
  assert.equal(item.id,'node/5')
  const service=way(2,[7,8,9],coords.slice(0,3).map(([x,y])=>[x,y+.00003]),{highway:'service'})
  const flyover=way(3,[10,11,12],[point(50,-40),point(50),point(50,40)],{bridge:'yes'})
  assert.deepEqual(run([main,service,flyover,node(8,{highway:'crossing'}),node(11,{traffic_calming:'hump'}),node(22,{school_zone:'yes'})]),[])
  assert.deepEqual(run([main,node(2,{'traffic_sign:backward':'stop'})]),[])
  assert.deepEqual(run([main,node(2,{highway:'stop',direction:'forward'}),way(4,[2,9],[coords[1],point(50,30)])]),[])
  assert.deepEqual(run([main,node(2,{highway:'crossing'})],{match:{confidence:'moderate'}}),[])
  assert.deepEqual(run([main,node(2,{highway:'crossing'})],{match:{direction:null}}),[])
})

test('speed reduction requires an actual connected boundary, known limits and applicable travel direction',()=>{
  const first=way(1,[1,2,3],coords.slice(0,3),{maxspeed:'80'})
  const second=way(2,[3,4,5,6],coords.slice(2),{'maxspeed:forward':'40','maxspeed:backward':'90'})
  const [lower]=run([first,second])
  assert.equal(lower.kind,'lower')
  assert.equal(lower.limit,40)
  assert.equal(first.tags.maxspeed,'80')
  assert.equal(transition(second,'backward',80),null)
  assert.equal(transition(second,null,80),null)
  assert.equal(transition(second,'forward',null),null)
  assert.deepEqual(run([first,second],{prefs:{changes:false}}),[])
  for(const extra of [{'maxspeed:conditional':'20 @ (wet)'},{oneway:'-1'}]){
    assert.deepEqual(run([first,{...second,tags:{...second.tags,...extra}}]),[])
  }
  assert.deepEqual(run([first,{...second,nodes:[30,4,5,6]}]),[])
  assert.deepEqual(run([first,second,{...second,id:3}]),[])
})

test('priority, deduplication, passing, curve overlap, display preferences and lead',()=>{
  assert.ok(warningLead(90,'high')>warningLead(30,'high'))
  assert.equal(simulate(6,0,60).signs[0].kind,'rail')
  assert.equal(simulate(6,0,10).signs[0].kind,'hump')
  assert.equal(simulate(0,201,60).signs.length,0)
  assert.equal(simulate(7,0,60).signs.length,0)
  assert.equal(simulate(8,0,60),null)
  assert.equal(run([main,node(2,{'traffic_sign:forward':'speed_bump',traffic_calming:'bump'})]).length,1)
  assert.deepEqual(run([main,node(2,{'traffic_sign:forward':'sharp_bend'})],{curve:{hazard:{metres:45}}}),[])
  assert.deepEqual(run([main,node(2,{bridge:'yes'})],{prefs:{information:false}}),[])
  assert.deepEqual(run([main,node(2,{traffic_calming:'bump'})],{prefs:{monitor:false}}),[])
})

test('signal loss, reversal and sparse recorded route do not yield usable progress',()=>{
  const fix={latitude:0,longitude:0.0001,accuracy:4,timestamp:1000,heading:270}
  const match={confidence:'high',direction:'backward',road:main,segment:coords.slice(0,2)}
  assert.equal(locate(path,fix,match,55,1000,null),null)
  assert.equal(locate(path,{...fix,heading:90},null,55,1000,null),null)
  assert.equal(pathOf(samples.india.routes[0].geometry.coordinates),null)
})

test('sign gate suppresses replays after interruptions and resets for new routes',()=>{
  const gate=createSignGate(),route={}
  const sign=simulate(0,100,60).signs[0]
  const event=gate.candidate(route,sign,1000)
  assert.equal(event.kind,'sign')
  gate.commit(event)
  assert.match(signSpeech(sign,'en'),/100 metres/)
  assert.match(signSpeech(sign,'hi'),/स्पीड ब्रेकर/)
  gate.commit(null)
  assert.equal(gate.candidate(route,sign,9000),null)
  assert.equal(gate.candidate({},sign,9000).kind,'sign')
  assert.ok(policies.above.priority>policies.urgentSign.priority && policies.urgentCurve.priority>policies.sign.priority)
})

test('bounded combined lookup, aligned node IDs after clipping, provider failures',async()=>{
  const original=global.fetch
  try{
    global.fetch=async(_,opts)=>{
      const query=opts.body.get('data')
      assert.match(query,/node\(w\.roads\)/)
      assert.match(query,/traffic_sign/)
      const clipped=structuredClone(main)
      clipped.geometry[0]=null
      return Response.json({elements:[clipped,node(2,{traffic_calming:'hump'})]})
    }
    const provider=overpass('https://example.invalid/')
    const [road]=await provider.lookup('23.170,79.932',new AbortController().signal)
    assert.equal(road.nodes[0].id,2)
    assert.equal(road.nodes[0].endpoint,false)
    global.fetch=async()=>new Response('',{status:503})
    await assert.rejects(provider.lookup('23.170,79.932',new AbortController().signal))
  }finally{global.fetch=original}
})
