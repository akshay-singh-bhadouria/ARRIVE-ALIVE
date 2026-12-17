import {projection} from '../safety/match.ts'
import type {Road} from '../safety/types'
import type {Span} from '../night/lighting'
import type {Path} from '../curves/geometry'
import {positionOf} from '../blackspots/engine.ts'
import {warningLead} from '../signage/engine.ts'
import {duplicate,lifetime,state,types,type Report} from './model.ts'
import type {AlertEvent,Language} from '../alerts/scheduler'

// Prototype matching and lead adjustments. Base times come from signage.warningLead.
export const reportRules={
  roadOffsetM:4,ambiguityM:6,maxAccuracyM:10,preciseM:5,reachedM:5,passedM:25,
  minKmh:8,freshMs:5000,lateFraction:0.75,lateFactor:0.85,limitedFactor:0.9,cooldownMs:10000,
}
const rules=reportRules

export function roadAt(latitude:number,longitude:number,roads:Road[]){
  const hits=roads.map(road=>({road,...projection({latitude,longitude},road.geometry)}))
    .filter(h=>h.distance<=rules.roadOffsetM+rules.ambiguityM).sort((a,b)=>a.distance-b.distance)
  const first=hits[0]
  return first && first.distance<=rules.roadOffsetM && !hits.some(h=>h.road.id!==first.road.id && h.distance-first.distance<=rules.ambiguityM) ?first:undefined
}

export type Prediction={
  status:'Monitoring unavailable'|'No relevant active reports found'|'Upcoming reported hazard'|'Approaching reported hazard'|
    'Reported hazard location reached'|'Reported hazard passed'|'Report expired'|'Location uncertain'
  report?:Report;metres?:number;seconds?:number;timestamp?:number;lead?:number;confidence?:'High'|'Limited';age?:number
}
const projections=new WeakMap<Path,WeakMap<Report,number|null>>()
export function reportPosition(path:Path,r:Report){
  const cache=projections.get(path)??new WeakMap<Report,number|null>()
  projections.set(path,cache)
  if(!cache.has(r))cache.set(r,positionOf(path,[r.longitude,r.latitude]))
  return cache.get(r)
}
export function matchesReport(r:Report,span:Span,roads:Road[]){
  return span.road.id===r.roadId && !!span.direction &&
    (r.direction==='both'||r.direction===span.direction) &&
    (r.accuracy===null||r.accuracy<=rules.maxAccuracyM) &&
    roadAt(r.latitude,r.longitude,roads)?.road.id===r.roadId
}
type Hit=Required<Prediction>
export function assessRouteHazards(records:Report[],roads:Road[],spans:Span[],progress:{path:Path;metres:number}|undefined,
  speed:number|null,time:number|null,now:number,aboveAdvisory=false,simulation=false){
  const candidates:Hit[]=[]
  function result(status:Prediction['status']){
    const active=candidates.sort((a,b)=>a.metres-b.metres)
    return {active,nearest:(active[0]??{status}) as Prediction,
      categories:[...new Set(active.map(h=>h.report.category))],
      closures:active.filter(h=>h.report.category==='closure'),
      coverage:'Matched forward road spans only. Local reports may be incomplete, outdated or incorrect.'}
  }
  if(!progress || !spans.length || !speed || !Number.isFinite(speed) || speed<rules.minKmh || time===null ||
    !(now>=time && now-time<rules.freshMs))return result('Monitoring unavailable')
  const {path,metres}=progress
  let fallback:Prediction['status']='No relevant active reports found'
  for(const r of records){
    if((r.source==='synthetic')!==simulation||r.status==='resolved'||r.observed>now)continue
    const span=spans.find(s=>s.road.id===r.roadId)
    if(!span)continue
    if(state(r,now)==='expired'){fallback='Report expired';continue}
    if(!span.direction||r.direction==='unknown'||(r.accuracy!==null && r.accuracy>rules.maxAccuracyM)){
      fallback='Location uncertain';continue
    }
    if(r.direction!=='both' && span.direction!==r.direction)continue
    const at=reportPosition(path,r)
    if(at==null)continue
    const ahead=at-metres
    if(ahead>span.end+1 || ahead<span.start-rules.passedM)continue
    if(!matchesReport(r,span,roads)){fallback='Location uncertain';continue}
    if(ahead<0){fallback='Reported hazard passed';continue}
    if(ahead<span.start-1 && span.start>0)continue
    const limited=r.locationSource==='map'||(r.accuracy??0)>rules.preciseM
    const age=now-r.observed
    const high=aboveAdvisory||r.severity==='high'||['closure','accident','tree','obstruction','water'].includes(r.category)
    const lead=warningLead(speed,high?'high':'caution')*(limited?rules.limitedFactor:1)*
      (age>lifetime(r.category)*rules.lateFraction?rules.lateFactor:1)
    const status=ahead<=rules.reachedM?'Reported hazard location reached':ahead<=lead?'Approaching reported hazard':'Upcoming reported hazard'
    candidates.push({report:r,status,metres:Math.max(0,ahead),seconds:Math.max(0,ahead)*3.6/speed,
      timestamp:time,lead,confidence:limited?'Limited':'High',age})
  }
  return result(fallback)
}
export function forecastReports(...args:Parameters<typeof assessRouteHazards>){
  return assessRouteHazards(...args).nearest
}

export function reportSpeech(r:Report,language:Language){
  const [name,hindi]=types[r.category]
  return language==='hi'?'आगे '+hindi+' की सूचना है। सतर्क रहें।':
    name.replace(/^Reported /,'')+' reported ahead. Stay alert.'
}

export function createReportGate(){
  let route:object|undefined,playing='',last=-Infinity
  const mapped=new Set<string>()
  const sent:Report[]=[]
  function candidate(selected:object|undefined,p:Prediction|undefined,time:number,now:number,crossing?:string):AlertEvent|null {
    if(route!==selected){route=selected;sent.length=0;mapped.clear();playing='';last=-Infinity}
    if(selected && crossing && now>=time && now-time<rules.freshMs){
      const key='crossing/'+crossing
      if(key!==playing && (mapped.has(key)||time-last<rules.cooldownMs))return null
      return {key,kind:'report',timestamp:time}
    }
    const r=p?.report
    if(!selected||!r||p.status!=='Approaching reported hazard'||p.timestamp!==time||
      state(r,now)!=='active'||now<time||now-time>=rules.freshMs)return null
    const key='report/'+r.id
    if(key!==playing && (time-last<rules.cooldownMs||sent.some(s=>s.id===r.id || duplicate(s,r))))return null
    return {key,kind:'report',timestamp:time}
  }
  function commit(event:AlertEvent|null,r?:Report){
    playing=event?.key??''
    if(event && playing.startsWith('crossing/')){mapped.add(playing);last=event.timestamp;return}
    if(event && r && !sent.some(s=>s.id===r.id)){sent.push(r);last=event.timestamp}
  }
  return {candidate,commit}
}
