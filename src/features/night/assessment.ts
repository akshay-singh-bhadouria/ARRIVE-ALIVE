import {characteristics,currentReports,roadConcerns,type Reports} from '../advisory/model.ts'
import type {Road} from '../safety/types'
import {warningLead,type Sign} from '../signage/engine.ts'
import {labels} from '../signage/tags.ts'
import type {Forecast} from '../curves/predict'
import type {Solar} from './solar'
import {lighting,lightingRoute,type Span} from './lighting.ts'

export const nightRules={version:'N1',minUnlitMetres:20,cooldown:120000}
export type Context={
  sun:Solar;road?:Road;spans:Span[];kmh:number|null;reports:Reports;signs:Sign[];curve:Forecast
  advisory:number|null;limit:number|null;enabled:boolean
}

export function assess({sun,road,spans,kmh,reports,signs,curve,advisory,limit,enabled}:Context) {
  const valid=enabled && sun.phase!=='Unavailable'
  const dark=valid && sun.phase!=='Daylight'
  const current=road?lighting(road.tags):'Unknown'
  const {changes,lines}=lightingRoute(current,spans)
  const active=currentReports(reports,sun.timestamp)
  const visibility=active.visibility?.value??'Unknown', weather=active.weather?.value??'Unknown'
  const adverse=visibility==='Poor'||weather==='Rain'||weather==='Fog'
  const approaching=changes.find(c=>c.state==='Mapped unlit')
  const lead=kmh && kmh>=8?warningLead(kmh,'caution'):0
  const next=approaching && approaching.metres>0 && approaching.metres<=lead &&
    spans.some(s=>s.road===approaching.road && s.end-s.start>=nightRules.minUnlitMetres) ? approaching : null
  const sign=signs.find(s=>s.active && ['junction','crossing','school','rail','hump','calming','narrow','narrow_bridge'].includes(s.kind))
  const h=curve.hazard
  const sharp=h && h.bend.severity==='high' && (curve.state==='urgent'||curve.state==='caution') ? h:null
  const atCurve=sharp && spans.find(s=>s.start<=sharp.metres && s.end>sharp.metres)
  const unlitCurve=!!atCurve && lighting(atCurve.road.tags)==='Mapped unlit'
  const factors=road?roadConcerns(characteristics(road.tags,{reason:'missing',kmh:null})).map(f=>f.label):[]
  const reasons:string[]=[]
  if (dark) {
    if (sharp) reasons.push(sharp.bend.type+(unlitCurve?' on mapped unlit road':''))
    if (sign) reasons.push(labels[sign.kind][0]+' ahead')
    if (next) reasons.push('Mapped unlit road in ~'+Math.round(next.metres)+' m')
    if (current==='Mapped unlit') reasons.push('Current road mapped unlit')
    if (current==='Conditional / limited') reasons.push('Lighting may vary')
    if (visibility==='Poor') reasons.push('Reported poor visibility')
    if (weather==='Rain'||weather==='Fog') reasons.push('Reported '+weather.toLowerCase())
    reasons.push(...factors)
  }
  const elevated=unlitCurve || ((!!sharp || !!sign || factors.length>0) && (adverse || !!next || current==='Mapped unlit')) ||
    (adverse && (!!next || current==='Mapped unlit'))
  const status=!valid?'Monitoring unavailable':!dark?'Daylight monitoring':
    elevated?'Elevated night caution':reasons.length?'Night caution':
    current==='Unknown'?'Lighting information unavailable':'Night monitoring'
  // Only surface a stricter, already-supported Phase 10 estimate. No extra discount.
  const cap=dark && sharp?.advisory && advisory && (adverse || unlitCurve) ?
    Math.min(advisory,sharp.advisory,limit??Infinity):null
  const completeness=Number(sun.phase!=='Unavailable')+Number(current!=='Unknown')+
    Number(visibility!=='Unknown')+Number(spans.length>0)
  const confidence=!valid?'Unavailable':current!=='Unknown' && spans.length?'Moderate':'Limited'
  return {status,dark,current,changes,lines,reasons,visibility,weather,adverse,confidence,completeness,
    warning:dark && next && current!=='Mapped unlit'?next:null,lead,unlitCurve,cap,road,sun,
    sign:dark?sign:undefined,sharp:dark?sharp:null}
}
export type Assessment=ReturnType<typeof assess>
