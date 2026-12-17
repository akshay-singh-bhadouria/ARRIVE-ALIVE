import type {Point} from '../safety/types'
import {pathOf,project,sample,distance,type Path} from '../curves/geometry.ts'
import {warningLead} from '../signage/engine.ts'
import type {Span} from '../night/lighting'
import {precise,type Dataset,type RecordData} from './import.ts'

export const rules={alignmentM:5,passM:30,rangeM:650,overlapM:40,freshMs:5000,cooldownMs:30000}
export type Hit={record:RecordData;entry:number;exit:number;entrance:Point;confidence:'High'}
type Index={byWay:Map<number,RecordData[]>;coverage:Set<number>;version:string;verifiedOn?:string;authority?:string}
export type Position={path:Path;metres:number;spans:Span[]}
export type Assessment={hits:Hit[];covered:boolean;limitation:string}

export function indexDataset(dataset:Dataset,simulation=false):Index|null {
  if (!simulation && !dataset.review) return null
  const byWay=new Map<number,RecordData[]>()
  const coverage=new Set(dataset.review?.coveredWays??[])
  for(const r of dataset.records){
    if (!precise(r) || r.designation==='unverified' || (r.designation==='synthetic')!==simulation) continue
    const id=r.wayId!
    coverage.add(id)
    if (!byWay.has(id)) byWay.set(id,[])
    byWay.get(id)!.push(r)
  }
  return {byWay,coverage,version:dataset.review?.version??'Synthetic',verifiedOn:dataset.review?.verifiedOn,authority:dataset.review?.authority}
}

export function positionOf(path:Path,point:Point){
  let best=Infinity,at:number|null=null
  for(let i=1;i<path.points.length;i++){
    const {offset,fraction}=project(point,path.points[i-1],path.points[i])
    if(offset>rules.alignmentM) continue
    const m=path.metres[i-1]+fraction*(path.metres[i]-path.metres[i-1])
    if(at!==null && Math.abs(at-m)>15) return null
    if(offset<best){best=offset;at=m}
  }
  return at
}

// Cache projections by immutable route and reviewed record. Never create
// sections by expanding a point or interpolating a chainage description.
const cache=new WeakMap<Path,WeakMap<RecordData,Hit|null>>()
function intersection(path:Path,record:RecordData):Hit|null{
  const g=record.geometry!
  const coordinates=g.type==='Point'?[g.coordinates]:g.coordinates
  const offsets=coordinates.map(p=>positionOf(path,p))
  if(offsets.some(x=>x===null)) return null
  const first=offsets[0]!,last=offsets.at(-1)!
  const entry=Math.min(first,last),exit=Math.max(first,last)
  if(g.type==='LineString'){
    const section=pathOf(g.coordinates)
    if(!section || Math.abs(section.length-(exit-entry))>Math.max(5,section.length*0.05)) return null
    for(let i=1;i<offsets.length;i++) if((offsets[i]!-offsets[i-1]!)*(last-first)<=0) return null
    for(let m=0;m<section.length;m+=5){
      const corresponding=first+(last-first)*m/section.length
      if(distance(sample(section,m),sample(path,corresponding))>rules.alignmentM) return null
    }
  }
  return {record,entry,exit,entrance:first<=last?coordinates[0]:coordinates.at(-1)!,confidence:'High'}
}

// Exposed for route assessment. Coverage is limited to supplied matched spans.
export function assessRoute(index:Index,{path,metres,spans}:Position,showRectified=false,range:number=rules.rangeM):Assessment {
  const hits:Hit[]=[]
  const projections=cache.get(path)??new WeakMap<RecordData,Hit|null>()
  cache.set(path,projections)
  let covered=false
  for(const span of spans){
    if(!span.direction || !index.coverage.has(span.road.id)) continue
    covered=true
    for(const r of index.byWay.get(span.road.id)??[]){
      if(r.direction!=='both' && r.direction!==span.direction) continue
      if(r.rectification==='rectified' && !showRectified) continue
      if(!projections.has(r)) projections.set(r,intersection(path,r))
      const hit=projections.get(r)
      if(!hit || hit.exit<metres-rules.passM || hit.entry>metres+range) continue
      const anchor=Math.max(metres,hit.entry)
      if(anchor<metres+span.start || anchor>metres+span.end || hits.includes(hit)) continue
      hits.push(hit)
    }
  }
  hits.sort((a,b)=>a.entry-b.entry)
  return {hits,covered,limitation:'Only reviewed ways within the connected route scan. Other regions are unknown.'}
}

export type Context={kmh:number;timestamp:number;now:number;metres:number;advisory:number|null;curveCap:number|null;
  limit:number|null;hazards:number[];night:boolean}
export type Status='Monitoring unavailable'|'Dataset unavailable'|'No dataset coverage'|'No relevant record in available coverage'|
  'Upcoming'|'Approaching'|'Inside documented section'|'Passed'
export type Prediction={status:Status;hit?:Hit;metres?:number;seconds?:number;lead?:number;advisory?:number|null;
  overlap?:boolean;night?:boolean;timestamp?:number}

export function predict(assessment:Assessment|null,context:Context|null):Prediction{
  if(!assessment) return {status:'Dataset unavailable'}
  if(!context || !Number.isFinite(context.kmh) || context.kmh<8 || !(context.now>=context.timestamp &&
      context.now-context.timestamp<rules.freshMs)) return {status:'Monitoring unavailable'}
  if(!assessment.covered) return {status:'No dataset coverage'}
  const active=assessment.hits.filter(h=>h.exit>=context.metres)
  const hit=active.find(h=>h.record.rectification!=='rectified')??active[0]
  if(!hit) return {status:assessment.hits.length?'Passed':'No relevant record in available coverage'}
  const metres=Math.max(0,hit.entry-context.metres)
  const lead=warningLead(context.kmh,hit.record.designation==='cluster'?'caution':'high')
  const inside=hit.exit>hit.entry && context.metres>=hit.entry
  const status=inside?'Inside documented section':metres<=lead?'Approaching':'Upcoming'
  const cap=Math.min(context.advisory??Infinity,context.curveCap??Infinity,context.limit??Infinity)
  const advisory=context.advisory===null && context.curveCap===null?null:cap
  const overlap=context.hazards.some(m=>m>=metres-rules.overlapM && m<=hit.exit-context.metres+rules.overlapM)
  return {status,hit,metres,seconds:metres*3.6/context.kmh,lead,advisory,overlap,night:context.night,timestamp:context.timestamp}
}
