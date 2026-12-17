import type { Fix } from '../location/types'
import type { Match, Point } from '../safety/types'
import type { Reports } from '../advisory/model'
import { currentReports } from '../advisory/model.ts'
import type { Analysis,Bend } from './detect.ts'
import { bearing,delta,project,type Path } from './geometry.ts'

export const predictionRules = {
  routeAgeMs:4*3600_000, freshMs:5000, accuracy:10, minKmh:8, headingError:32,
  range:750, minLead:65, maxLead:550, seconds:{low:6,moderate:10,high:14},
  conditionSeconds:3, excessSeconds:3, lateral:1.6, radiusFactor:0.8, urgentSeconds:7,
}
export type Progress = {metres:number; timestamp:number; forward:boolean}
export type Forecast = {
  progress?:{path:Path;metres:number}
  state:'unavailable'|'clear'|'upcoming'|'caution'|'urgent'|'passed'
  range?:number; reason?:string; hazard?:{
    bend:Bend; metres:number; seconds:number; lead:number; advisory:number|null; inside:boolean
  }
}
export const unavailable=(reason:string):Forecast=>({state:'unavailable',reason})

// Require both an unambiguous route projection and an independent high-quality OSM road match.
export function locate(path:Path,fix:Fix,match:Match|null,kmh:number,now:number,previous:Progress|null):Progress|null {
  const r=predictionRules
  if (!match || match.confidence!=='high' || !match.direction || match.segment.length!==2 ||
      (match.road.tags.junction && match.road.tags.junction!=='no') ||
      !(fix.accuracy>0 && fix.accuracy<=r.accuracy) || !Number.isFinite(kmh) || kmh<r.minKmh ||
      fix.heading===null || !(fix.heading>=0 && fix.heading<360) ||
      !(now>=fix.timestamp && now-fix.timestamp<r.freshMs)) return null
  const point:Point=[fix.longitude,fix.latitude]
  const hits:{metres:number;offset:number;heading:number;foot:Point}[]=[]
  for(let i=1;i<path.points.length;i++) {
    const a=path.points[i-1], b=path.points[i]
    if (Math.min(a[1],b[1])-0.0002>point[1] || Math.max(a[1],b[1])+0.0002<point[1]) continue
    const {offset,fraction:t}=project(point,a,b)
    if (offset>15) continue
    hits.push({offset,metres:path.metres[i-1]+t*(path.metres[i]-path.metres[i-1]),heading:bearing(a,b),
      foot:[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]})
  }
  const best=hits.sort((a,b)=>a.offset-b.offset)[0]
  if (!best || best.offset>Math.min(8,fix.accuracy+2) || Math.abs(delta(best.heading,fix.heading))>r.headingError ||
    hits.some(h=>Math.abs(h.metres-best.metres)>22 && h.offset-best.offset<=fix.accuracy+2)) return null
  const [a,b]=match.segment
  const roadHeading=match.direction==='forward' ? bearing(a,b) : bearing(b,a)
  if (project(best.foot,a,b).offset>4 || Math.abs(delta(roadHeading,best.heading))>25) return null
  const {timestamp}=fix, metres=best.metres
  const seed={timestamp,metres,forward:false}
  if (!previous || timestamp-previous.timestamp>=r.freshMs) return seed
  const advance=metres-previous.metres
  if (timestamp<=previous.timestamp || advance<=0 || advance>kmh/3.6*(timestamp-previous.timestamp)/1000*2+fix.accuracy*2) return seed
  return {timestamp,metres,forward:true}
}

export function curveCap(bend:Bend,condition:number|null,limit:number|null) {
  const r=predictionRules
  if (bend.quality!=='dense') return null
  const estimate=3.6*Math.sqrt(r.lateral*r.radiusFactor*bend.radius)
  const value=Math.floor(Math.min(estimate,condition??Infinity,limit??Infinity))
  return value>0 && Number.isFinite(value) ? value : null
}
export function leadDistance(kmh:number,severity:Bend['severity'],advisory:number|null,reports:Reports,now:number) {
  const r=predictionRules, active=currentReports(reports,now)
  const adverse=active.visibility?.value==='Poor' || active.moisture?.value==='Wet' ||
    active.weather?.value==='Fog' || active.weather?.value==='Rain'
  const seconds=r.seconds[severity]+(adverse?r.conditionSeconds:0)+(advisory!==null && kmh>advisory?r.excessSeconds:0)
  return Math.min(r.maxLead,Math.max(r.minLead,kmh/3.6*seconds))
}

export function forecast(analysis:Analysis,position:number,kmh:number,condition:number|null,limit:number|null,
  reports:Reports,now:number,unclear=false):Forecast {
  const r=predictionRules
  const range=Math.min(r.range,analysis.path.length-position)
  const bend=analysis.bends.find(b=>b.end>=position && b.start<=position+range)
  if (!bend) {
    if (analysis.bends.some(b=>position>b.end && position-b.end<35)) return {state:'passed'}
    if (analysis.uncertain.some(([from,to])=>from<=position+range && to>=position)) return unavailable('Uncertain geometry')
    return {state:'clear',range}
  }
  const metres=Math.max(0,bend.start-position), seconds=metres*3.6/kmh
  const advisory=unclear ? null : curveCap(bend,condition,limit)
  const lead=leadDistance(kmh,bend.severity,advisory??condition,reports,now)
  const urgent=bend.severity==='high' && (seconds<=r.urgentSeconds || (advisory!==null && kmh>advisory))
  const state=metres>lead ? 'upcoming' : urgent ? 'urgent' : 'caution'
  return {state,hazard:{bend,metres,seconds,lead,advisory,inside:position>=bend.start}}
}
