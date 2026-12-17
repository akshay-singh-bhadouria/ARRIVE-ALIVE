import type {Point,Road} from '../safety/types'

export type Lighting='Mapped lit'|'Mapped unlit'|'Conditional / limited'|'Unknown'
export type Span={road:Road;start:number;end:number;line:Point[];direction?:'forward'|'backward'}
export function lighting(tags:Road['tags']):Lighting {
  if ('lit:conditional' in tags || ['automatic','limited'].includes(tags.lit)) return 'Conditional / limited'
  if (tags.lit==='no') return 'Mapped unlit'
  return tags.lit==='yes'||tags.lit==='24/7'?'Mapped lit':'Unknown'
}
export function evidence(road:Road) {
  const tags=Object.entries(road.tags).filter(([k])=>k==='lit'||k==='lit:conditional').map(p=>p.join('='))
  const lamps=road.nodes?.filter(n=>n.tags?.highway==='street_lamp').length??0
  return 'OSM way '+road.id+' · '+(tags.join(', ')||'No lighting tag')+(lamps?' · '+lamps+' mapped lamp(s) on way':'')
}
export function lightingRoute(current:Lighting,spans:Span[]) {
  let prior=current
  const changes=[]
  const lines:Point[][]=[]
  for(const span of spans){
    const state=lighting(span.road.tags)
    if (state==='Mapped unlit') lines.push(span.line)
    if (prior!==state) changes.push({from:prior,state,metres:span.start,road:span.road})
    prior=state
  }
  return {changes,lines}
}
