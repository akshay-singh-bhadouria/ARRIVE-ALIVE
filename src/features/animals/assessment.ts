import {positionOf} from '../blackspots/engine.ts'
import {roadAt,reportRules,type assessRouteHazards} from '../hazards/predict.ts'
import {warningLead} from '../signage/engine.ts'
import {lighting,type Span} from '../night/lighting.ts'
import {ruralContext} from './geography.ts'
import type {Phase} from '../night/solar'
import type {Language} from '../alerts/scheduler'
import type {Road,Point} from '../safety/types'

type Route=ReturnType<typeof assessRouteHazards>
type Progress=Parameters<typeof assessRouteHazards>[3]
type Crossing={key:string;source:string;metres:number;point?:Point;roadId:number}
type Conditions={phase:Phase;adverse:boolean;visibility:string}
export function mapped(roads:Road[],spans:Span[],progress:NonNullable<Progress>){
  const hits:Crossing[]=[]
  for(const {road,start,end,direction} of spans){
    if(!direction)continue
    function applies(t:Road['tags']){
      return (!t.direction||t.direction===direction) &&
        (!t['traffic_sign:direction']||t['traffic_sign:direction']===direction) &&
        !t['hazard:conditional'] && !t['access:conditional']
    }
    if(road.tags.hazard==='animal_crossing' && applies(road.tags)){
      hits.push({key:'way/'+road.id,source:'OSM animal warning section',metres:start,roadId:road.id})
    }
    road.nodes?.forEach(({id,tags:t},i)=>{
      if(!t||!applies(t))return
      const sign=t['traffic_sign:'+direction]??t.traffic_sign
      if(!sign && (t['traffic_sign:forward']||t['traffic_sign:backward']))return
      const code=sign==='DE:142-10'||sign==='DE:142-20'
      if(!code && t.hazard!=='animal_crossing')return
      const point=road.geometry[i]
      if(!point || roadAt(point[1],point[0],roads)?.road.id!==road.id)return
      const at=positionOf(progress.path,point)
      if(at===null)return
      const metres=at-progress.metres
      if(metres<Math.max(0,start-1)||metres>end+1)return
      hits.push({key:'node/'+id,metres,point,roadId:road.id,
        source:code||sign==='hazard'?'OSM animal warning sign':'OSM documented crossing hazard'})
    })
  }
  // Prefer a specific upcoming sign over a section the driver has already entered.
  return hits.sort((a,b)=>Number(a.metres<=5)-Number(b.metres<=5)||a.metres-b.metres)
}

export function assessAnimals(roads:Road[],spans:Span[],progress:Progress,route:Route,
  speed:number|null,time:number|null,now:number,conditions:Conditions){
  const valid=!!progress && !!spans.length && speed!==null && Number.isFinite(speed) && speed>=reportRules.minKmh &&
    time!==null && now>=time && now-time<reportRules.freshMs
  const context=valid?ruralContext(roads,spans):[]
  const crossings=valid?mapped(roads,spans,progress):[]
  const recent=valid?route.active.find(p=>p.report.category==='animal' && p.report.expires>now):undefined
  const first=crossings[0]
  const useReport=recent && (!first || recent.metres<=first.metres+25)
  const report=useReport?recent:undefined
  const feature=useReport?undefined:first
  const metres=report?.metres??feature?.metres
  const roadId=report?.report.roadId??feature?.roadId
  const road=spans.find(s=>s.road.id===roadId)?.road??spans[0]?.road
  const light=road?lighting(road.tags):'Unknown'
  const dim=['Night','Dawn','Dusk'].includes(conditions.phase)
  const reduced=conditions.adverse || (dim && light!=='Mapped lit')
  const status=!valid?'Assessment unavailable':metres===undefined?
    (context.length?'General rural animal awareness':'Insufficient geographical evidence'):
    reduced?'Combined crossing and poor-visibility caution':report?'Recent animal crossing reported':'Mapped animal crossing caution'
  const source=report?(report.report.source==='synthetic'?'Synthetic animal report':report.report.source==='local'?'Local animal report':'Imported unverified animal report'):
    feature?.source??(context.length?'OSM surroundings':'Unknown data coverage')
  const warning=feature && speed && feature.metres>5 && feature.metres<=warningLead(speed,'caution')?feature:undefined
  return {status,source,metres,conditions,light,context,crossings,report,recent,feature,warning,reduced,
    limitations:'Animal presence is unknown. Surroundings and wildlife structures do not establish carriageway crossings. Light affects visibility only. Map and report coverage is incomplete.'}
}
export type Animals=ReturnType<typeof assessAnimals>
export function animalSpeech(language:Language,reduced:boolean,reported:boolean){
  if(language==='hi')return (reported?'आगे जानवरों के सड़क पार करने की सूचना है।':'आगे जानवरों के सड़क पार करने की चेतावनी दर्ज है।')+
    (reduced?' दृश्यता सीमित हो सकती है।':' सतर्क रहें।')
  return (reported?'Animal crossing reported ahead.':'Mapped animal crossing warning ahead.')+
    (reduced?' Visibility may be limited.':reported?' Stay alert.':' Drive cautiously.')
}

