import type {Point,Road} from '../safety/types'
import type {Span} from '../night/lighting'
import {distance,project} from '../curves/geometry.ts'

type Feature={label:string;points:Point[]}
const index=new WeakMap<Road[],Feature[]>()
function label(t:Road['tags']){
  if(t.man_made==='wildlife_crossing')return 'Wildlife passage structure'
  if(t.place==='village')return 'Village surroundings'
  if(t.boundary==='protected_area')return 'Protected area'
  if(t.landuse==='forest'||t.natural==='wood')return 'Forest or woodland'
  if(t.landuse==='farmland')return 'Farmland'
  if(t.landuse==='meadow'||t.natural==='grassland')return 'Grassland or meadow'
}
// Preserve clipped geometry gaps. Never infer a polygon from a partial boundary.
export function indexGeography(roads:Road[],elements:unknown[]){
  const features:Feature[]=[]
  for(const raw of elements){
    const e=raw as {type:string;tags:Road['tags'];geometry?:{lon:number;lat:number}[];lon:number;lat:number}
    const name=e?.tags && label(e.tags)
    if(!name||features.length>=100)continue
    const line=e.type==='node'?[e]:e.geometry
    if(!Array.isArray(line)||line.length>2000)continue
    let points:Point[]=[]
    for(const p of line){
      if(p && Number.isFinite(p.lon)&&Number.isFinite(p.lat)&&Math.abs(p.lon)<=180&&Math.abs(p.lat)<=90){
        if(!points.length)features.push({label:name,points})
        points.push([p.lon,p.lat])
      }else points=[]
    }
  }
  index.set(roads,features)
}

function nearby(point:Point,{points,label}:Feature){
  const radius=label==='Village surroundings'?150:40
  if(points.length===1)return distance(point,points[0])<=radius
  let inside=false
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    if(project(point,a,b).offset<=radius)return true
    if((a[1]>point[1])!==(b[1]>point[1]) &&
      point[0]<a[0]+(point[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]))inside=!inside
  }
  return inside && points[0][0]===points.at(-1)![0] && points[0][1]===points.at(-1)![1]
}
export function ruralContext(roads:Road[],spans:Span[]){
  const labels=new Set<string>()
  for(const feature of index.get(roads)??[]){
    if(!labels.has(feature.label)&&spans.some(s=>s.line.some(p=>nearby(p,feature))))labels.add(feature.label)
  }
  return [...labels]
}

