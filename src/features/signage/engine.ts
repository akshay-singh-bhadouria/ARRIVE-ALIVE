import type { Point,Match,Road } from '../safety/types'
import { resolveLimit } from '../safety/limits.ts'
import { bearing,delta,distance,indexAt,project,sample,type Path } from '../curves/geometry.ts'
import type { Forecast } from '../curves/predict'
import type { Span } from '../night/lighting'
import { classify,oneWay,transition,type Evidence,type Travel } from './tags.ts'

export const defaults={monitor:true,voice:true,information:true,changes:true}
export const signRules={range:650,tolerance:5,maxAngle:32,significantDrop:20,minimum:45,maximum:420,
  seconds:{high:14,caution:9,information:5},duplicateM:12}
export type Sign=Evidence & {
  id:string;point:Point;direction:Travel;at:number;metres:number;seconds:number;lead:number
  priority:'high'|'caution'|'information';confidence:'High'|'Moderate';active:boolean
}
type Edge={road:Road;from:number;to:number;direction:Travel}
type RoutePosition=NonNullable<Forecast['progress']>

function allowed(road:Road,direction:Travel) {
  const t=road.tags
  if (!/^(primary|trunk|motorway|secondary|tertiary|residential|unclassified|living_street|service|track|road)(_link)?$/.test(t.highway)) return false
  const rule=t['oneway:motorcar']??t['oneway:motor_vehicle']??t.oneway
  if (Object.keys(t).some(k=>k.startsWith('oneway')&&k.includes('conditional'))) return false
  if (rule && !['no','0','false'].includes(rule)) return oneWay(t)===direction
  return !!rule || (t.highway!=='motorway' && t.junction!=='roundabout') || direction==='forward'
}

// Walk only connected edges. Compare the whole forward edge with the selected
// route so a parallel road or a grade-separated crossing cannot join by proximity.
function endPosition(path:Path,start:number,edge:Edge,initial=false) {
  const {road,from,to}=edge
  const a=road.geometry[from], b=road.geometry[to], current=sample(path,start)
  const remaining=distance(current,b)
  if (remaining<0.4) return start
  if (project(current,a,b).offset>signRules.tolerance || remaining>signRules.range+10) return null
  let best=Infinity,end=0
  for (let i=indexAt(path,start);i<path.points.length && path.metres[i-1]<start+remaining+12;i++) {
    const {fraction,offset}=project(b,path.points[i-1],path.points[i])
    const m=path.metres[i-1]+fraction*(path.metres[i]-path.metres[i-1])
    if (m>=start && offset<best) {best=offset;end=m}
  }
  if (best>signRules.tolerance || Math.abs(end-start-remaining)>6 || end<=start) return null
  const roadHeading=bearing(a,b)
  if ((!initial || remaining>7) && Math.abs(delta(roadHeading,bearing(current,sample(path,end))))>signRules.maxAngle) return null
  for(let pos=start+6;pos<end;pos+=6) if(project(sample(path,pos),a,b).offset>signRules.tolerance) return null
  return end
}

export function warningLead(speed:number,priority:Sign['priority']) {
  return Math.min(signRules.maximum,Math.max(signRules.minimum,speed/3.6*signRules.seconds[priority]))
}

// Road arrays are immutable cache entries. Drop their indexes when the cache releases them.
type Network={edges:Map<number,Edge[]>;owners:Map<number,Set<number>>}
const networks=new WeakMap<Road[],Network>()
function network(roads:Road[]) {
  const cached=networks.get(roads)
  if (cached) return cached
  const edges=new Map<number,Edge[]>(), owners=new Map<number,Set<number>>()
  for(const road of roads) {
    const nodes=road.nodes
    if (!nodes) continue
    const forward=allowed(road,'forward'),backward=allowed(road,'backward')
    for(let i=0;i<nodes.length;i++) {
      const id=nodes[i].id
      if (!owners.has(id)) owners.set(id,new Set())
      owners.get(id)!.add(road.id)
      for(const step of [1,-1]){
        const direction=step===1?'forward':'backward'
        if (!nodes[i+step] || !(step===1?forward:backward)) continue
        if (!edges.has(id)) edges.set(id,[])
        edges.get(id)!.push({road,from:i,to:i+step,direction})
      }
    }
  }
  networks.set(roads,{edges,owners})
  return {edges,owners}
}

export function scan(position:RoutePosition,roads:Road[],match:Match,speed:number,prefs=defaults,curve?:Forecast) {
  const {path,metres}=position
  const signs:Sign[]=[]
  const spans:Span[]=[]
  let cursor=metres
  const result=()=>({signs:signs.slice(0,4),spans,range:Math.max(0,Math.floor(cursor-metres))})
  if (!match.direction || match.confidence!=='high' || !match.road.nodes ||
      !roads.includes(match.road) || !Number.isFinite(speed) || speed<=0) return result()
  const {edges,owners}=network(roads)
  const direction=match.direction
  const road=match.road
  const from=road.geometry.indexOf(match.segment[direction==='forward'?0:1])
  if (from<0 || !allowed(road,direction)) return result()
  let edge:Edge={road,from,to:from+(direction==='forward'?1:-1),direction}
  const limit=resolveLimit(road.tags,direction).kmh
  let continuousLimit=limit!==null
  let end=endPosition(path,cursor,edge,true)
  function record(e:Evidence,id:string,point:Point,dir:Travel) {
    if (!prefs.monitor) return
    const metresAhead=cursor-metres
    if (metresAhead<=1 || metresAhead>signRules.range) return
    if (e.kind==='bridge' && !prefs.information) return
    if (e.kind==='lower' && !prefs.changes) return
    if (e.kind==='bend' && curve?.hazard && Math.abs(curve.hazard.metres-metresAhead)<100) return
    const high=['stop','no_entry','rail'].includes(e.kind) ||
      (e.kind==='lower' && limit!==null && e.limit && limit-e.limit>=signRules.significantDrop)
    const priority=e.kind==='bridge'?'information':high?'high':'caution'
    const lead=warningLead(speed,priority)
    const item:Sign={...e,id,point,direction:dir,at:cursor,metres:metresAhead,seconds:metresAhead*3.6/speed,priority,lead,
      confidence:e.source==='Road feature'?'Moderate':'High',active:priority!=='information' && metresAhead<=lead}
    const duplicate=signs.findIndex(s=>Math.abs(s.at-cursor)<signRules.duplicateM &&
      (s.kind===e.kind || (s.limit && e.limit && s.limit===e.limit)))
    if (duplicate<0) signs.push(item)
    else if (e.kind==='lower' || (signs[duplicate].source==='Road feature' && e.source==='Mapped sign')) signs[duplicate]=item
  }
  const visited=new Set<number>()
  while (end!==null && end-metres<=signRules.range) {
    if (end>cursor) {
      const last=spans.at(-1)
      if (last?.road===edge.road) {
        last.end=end-metres
        last.line.push(sample(path,end))
      } else spans.push({road:edge.road,direction:edge.direction,start:cursor-metres,end:end-metres,line:[sample(path,cursor),sample(path,end)]})
    }
    cursor=end
    const node=edge.road.nodes![edge.to]
    if (visited.has(node.id)) break
    visited.add(node.id)
    const point=edge.road.geometry[edge.to]
    if (node.tags) for(const e of classify(node.tags,edge.direction,oneWay(edge.road.tags),owners.get(node.id)!.size>1))
      record(e,'node/'+node.id,point,edge.direction)
    const candidates=(edges.get(node.id)??[]).filter(next=>next.road.nodes![next.to].id!==edge.road.nodes![edge.from].id)
      .map(next=>({next,end:endPosition(path,cursor,next)})).filter(item=>item.end!==null && item.end>cursor)
    if (candidates.length!==1) break
    const next=candidates[0].next
    if (next.road!==edge.road) {
      if (!next.road.nodes![next.from].endpoint) break
      const id='way/'+next.road.id
      const change=continuousLimit && transition(next.road,next.direction,limit)
      if (change) record(change,id,point,next.direction)
      for(const e of classify(next.road.tags,next.direction,oneWay(next.road.tags))) record(e,id,point,next.direction)
      if (resolveLimit(next.road.tags,next.direction).kmh!==limit) continuousLimit=false
    }
    edge=next
    end=candidates[0].end
  }
  const rank=(s:Sign)=>s.active ? s.priority==='high'?3:2 : s.priority==='information'?0:1
  signs.sort((a,b)=>rank(b)-rank(a)||a.metres-b.metres)
  return result()
}
