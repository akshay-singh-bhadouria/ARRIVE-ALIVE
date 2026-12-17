import type {Evidence} from './evidence'
import type {Point} from '../safety/types'
import type {Evidence as Sign} from '../signage/tags'
import type {Category} from '../hazards/model'
import {types} from '../hazards/model.ts'
import {labels} from '../signage/tags.ts'

export const layers={
  curves:'Bends',roads:'Poor / narrow',unlit:'Unlit',signs:'Signs',history:'Blackspots',reports:'Reports',animals:'Animals'
}
export type Layer=keyof typeof layers
export type Preview={row:Evidence;hidden:Layer[]}
export type Pin={point:Point;label:string;category?:Category;sign?:Sign}

export function previewData({row,hidden}:Preview,now:number){
  const {overlay}=row
  const pins=new Map<string,Pin>()
  function add(pin:Pin){
    const key=pin.point.map(n=>n.toFixed(5)).join(',')
    const other=pins.get(key)
    if(other)other.label+=' · '+pin.label
    else pins.set(key,pin)
  }
  if(!hidden.includes('reports'))for(const r of row.reports){
    if(r.expires<=now||r.source==='synthetic'||(r.category==='animal'&&hidden.includes('animals')))continue
    add({point:[r.longitude,r.latitude],category:r.category,label:types[r.category][0]+' · '+r.verification})
  }
  if(!hidden.includes('animals'))for(const point of overlay.animalNodes.values())
    add({point,category:'animal',label:'Mapped animal crossing warning'})
  if(!hidden.includes('signs'))for(const {item,point} of overlay.signs.values())
    add({point,sign:item,label:labels[item.kind][0]})
  const history:Point[][]=[]
  if(!hidden.includes('history'))for(const hit of overlay.history){
    const g=hit.record.geometry
    if(g?.type==='LineString')history.push(g.coordinates)
    if(g?.type==='Point')add({point:g.coordinates,label:'Historical blackspot · '+hit.record.name})
  }
  const lines={curve:hidden.includes('curves')?[]:overlay.curves,history,
    lighting:hidden.includes('unlit')?[]:overlay.unlit,
    'planned-road':hidden.includes('roads')?[]:overlay.roads,
    'planned-crossing':hidden.includes('animals')?[]:overlay.animalWays}
  return {lines,pins:[...pins.values()]}
}

