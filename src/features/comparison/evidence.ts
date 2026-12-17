import {analyse,geometryRules} from '../curves/detect.ts'
import {pathOf,sample} from '../curves/geometry.ts'
import {characteristics,roadConcerns,rough,currentReports,type Reports} from '../advisory/model.ts'
import {resolveLimit} from '../safety/limits.ts'
import {cacheConfig} from '../safety/roads.ts'
import {classify,oneWay,type Kind,type Evidence as Sign} from '../signage/tags.ts'
import type {Point} from '../safety/types'
import type {Hit} from '../blackspots/engine'
import {lighting} from '../night/lighting.ts'
import {phaseAt,type Phase} from '../night/solar.ts'
import {assessRoute,indexDataset,positionOf} from '../blackspots/engine.ts'
import {state,duplicate,type Report} from '../hazards/model.ts'
import {matchesReport,reportPosition} from '../hazards/predict.ts'
import {mapped} from '../animals/assessment.ts'
import {ruralContext} from '../animals/geography.ts'
import type {DrivingRoute} from '../routing/provider'
import {budget,matchSections,type Cell} from './corridor.ts'

export function prepare(route:DrivingRoute){
  const eligible=route.meters<=budget.routeM && route.coordinates.length<=budget.vertices
  const raw=eligible?pathOf(route.coordinates):null
  const path=raw && raw.length<=budget.routeM && Math.abs(raw.length-route.meters)<=route.meters*.05?raw:null
  const analysis=path?analyse(path.points,route.exclusions):null
  const bends=analysis?.bends
  let dense=0
  if(path && analysis){
    for(let i=1;i<path.metres.length;i++){
      const gap=path.metres[i]-path.metres[i-1]
      if(gap<=geometryRules.maxGap)dense+=gap
    }
  }
  const curves=bends && analysis && path?{
    low:bends.filter(b=>b.severity==='low').length,
    moderate:bends.filter(b=>b.severity==='moderate').length,
    high:bends.filter(b=>b.severity==='high').length,
    hairpins:bends.filter(b=>b.type==='Hairpin bend').length,
    groups:bends.filter(b=>b.group).length,
    coverage:dense/path.length,uncertain:analysis.uncertain.length,
    complete:dense>=path.length-.01 && !analysis.uncertain.length && bends.every(b=>b.quality==='dense')
  }:null
  const lines=bends?.filter(b=>b.severity!=='low' && b.quality==='dense').map(b=>b.line)??[]
  return {route,path,curves,lines}
}

type Input={cells:Cell[];records:Report[];history:ReturnType<typeof indexDataset>;conditions:Reports;departure:number;now:number;storageError?:string}
export function assess(base:ReturnType<typeof prepare>,input:Input){
  const {route,path,curves}=base
  const {history,departure,now}=input
  const cells=input.cells.filter(c=>c.expires>now)
  const {sections,limited}=path?matchSections(path,cells):{sections:[],limited:false}
  const scale=path?route.meters/path.length:1
  const eta=(at:number)=>departure+route.seconds*1000*at/(path?.length||1)
  const phases=new Set<Phase>()
  const signs=new Map<string,Kind>()
  const limits=new Set<number>(),lanes=new Set<number>(),widths=new Set<number>()
  const contexts=new Set<string>(),animals=new Set<string>()
  const reports:Report[]=[]
  const overlay={curves:base.lines,unlit:[] as Point[][],roads:[] as Point[][],animalWays:[] as Point[][],
    animalNodes:new Map<string,Point>(),signs:new Map<number,{point:Point;item:Sign}>(),history:[] as Hit[]}
  const metres={matched:0,lit:0,unlit:0,dark:0,darkUnlit:0,surface:0,rough:0,poor:0,
    width:0,narrow:0,lanes:0,limit:0,history:0}
  let transitions=0,expired=0,previous:number|null=null,priorEnd=-1
  let historical:number|null=null
  let truncated=limited
  if(path){
    const phase=(at:number)=>{
      const [lon,lat]=sample(path,at)
      const value=phaseAt(eta(at),lat,lon)
      phases.add(value)
      return value
    }
    const samples=Math.max(1,Math.ceil(path.length/2000))
    for(let i=0;i<=samples;i++)phase(i*path.length/samples)
    // Cap full-polyline projections even for unusually dense imports.
    let work=0
    function reserve(n:number){
      work+=n*path!.points.length
      if(work>8000000){truncated=true;return false}
      return true
    }
    for(const s of sections){
      const {road,direction,start,end}=s
      const length=(end-start)*scale
      metres.matched+=length
      const limit=resolveLimit(road.tags,direction)
      const info=characteristics(road.tags,limit)
      const concerns=roadConcerns(info)
      if(info.widthM){widths.add(info.widthM);metres.width+=length}
      if(info.lanes){lanes.add(info.lanes);metres.lanes+=length}
      if(info.surface)metres.surface+=length
      if(info.smoothness)metres.rough+=length
      const poor=concerns.some(f=>f.label==='Mapped unpaved surface')||
        (info.smoothness && [...rough,'impassable'].includes(info.smoothness))
      const narrow=concerns.some(f=>f.label==='Mapped narrow road')||road.tags.narrow==='yes'
      if(poor)metres.poor+=length
      if(narrow)metres.narrow+=length
      if(poor||narrow)overlay.roads.push(s.line)
      if(limit.kmh){
        limits.add(limit.kmh)
        metres.limit+=length
        if(previous && previous!==limit.kmh && Math.abs(priorEnd-start)<.01)transitions++
      }
      previous=limit.kmh
      priorEnd=end
      const light=lighting(road.tags),sky=phase((start+end)/2)
      if(light==='Mapped lit')metres.lit+=length
      if(light==='Mapped unlit'){metres.unlit+=length;overlay.unlit.push(s.line)}
      if(sky!=='Daylight' && sky!=='Unavailable'){
        metres.dark+=length
        if(light==='Mapped unlit')metres.darkUnlit+=length
      }
      const one=oneWay(road.tags)
      for(const e of classify(road.tags,direction,one))signs.set('way/'+road.id+'/'+e.kind,e.kind)
      for(const [i,node] of road.nodes?.entries()??[]){
        if(!node.tags || !road.geometry[i])continue
        const features=classify(node.tags,direction,one)
        if(!features.length || !reserve(1))continue
        const at=positionOf(path,road.geometry[i])
        if(at===null||at<start-1||at>end+1)continue
        overlay.signs.set(node.id,{point:road.geometry[i],item:features[0]})
        for(const e of features)signs.set('node/'+node.id+'/'+e.kind,e.kind)
      }
      if(history?.coverage.has(road.id))metres.history+=length
    }
    for(const cell of cells){
      const spans=sections.filter(s=>s.cell===cell)
      if(!spans.length)continue
      for(const name of ruralContext(cell.roads,spans))contexts.add(name)
      const nodes=spans.reduce((n,s)=>n+(s.road.nodes?.filter(v=>v.tags?.hazard||v.tags?.traffic_sign).length??0),0)
      if(reserve(nodes))for(const hit of mapped(cell.roads,spans,{path,metres:0})){
        animals.add(hit.key)
        if(hit.point)overlay.animalNodes.set(hit.key,hit.point)
        else {
          const segment=spans.find(s=>s.road.id===hit.roadId && s.start===hit.metres)
          if(segment)overlay.animalWays.push(segment.line)
        }
      }
    }
    if(history && metres.history){
      const cost=sections.flatMap(s=>history.byWay.get(s.road.id)??[]).reduce((n,r)=>
        n+(r.geometry?.type==='LineString'?r.geometry.coordinates.length:1),0)
      if(reserve(cost)){
        overlay.history=assessRoute(history,{path,metres:0,spans:sections},false,path.length).hits
        historical=overlay.history.length
      }
    }
    for(const r of input.records){
      if(r.source==='synthetic'||state(r,now)!=='active'||r.observed>now||!sections.some(s=>s.road.id===r.roadId))continue
      if(!reserve(1))break
      const at=reportPosition(path,r)
      if(at==null||!sections.some(s=>s.start<=at && at<=s.end && matchesReport(r,s,s.cell.roads)))continue
      if(eta(at)>=r.expires){expired++;continue}
      if(!reports.some(item=>duplicate(item,r)))reports.push(r)
    }
  }
  const count=(...kinds:Kind[])=>[...signs.values()].filter(k=>kinds.includes(k)).length
  const conditions=currentReports(input.conditions,departure)
  return {route,curves,overlay,metres,unknown:Math.max(0,route.meters-metres.matched),limited:truncated,
    valid:!!path,phases:[...phases],departure,conditions,now,limits:[...limits],widths:[...widths],lanes:[...lanes],
    reports,expired,contexts:[...contexts],animals:animals.size,historical,version:history?.version,
    reviewed:history?.verifiedOn,authority:history?.authority,storageError:input.storageError,
    retrieved:sections.length?Math.min(...sections.map(s=>s.cell.expires))-cacheConfig.ttl:null,
    transitions,signs:signs.size,crossings:count('crossing','rail'),junctions:count('junction','signals'),
    calming:count('hump','calming'),narrowings:count('narrow','narrow_bridge'),bridges:count('narrow_bridge')}
}
export type Evidence=ReturnType<typeof assess>

