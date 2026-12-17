import {areaKey,cacheConfig,type roadCache} from '../safety/roads.ts'
import {bearing,sample,type Path} from '../curves/geometry.ts'
import {projection,travel} from '../safety/match.ts'
import {roadAt} from '../hazards/predict.ts'
import type {Span} from '../night/lighting'
import type {Road} from '../safety/types'

export const budget={cells:4,ms:60000,routeM:400000,vertices:40000,step:20,work:2000000,spans:160}
export type Cell={key:string;roads:Road[];expires:number}
type Cache=ReturnType<typeof roadCache>

// Interleave candidates and spread samples across their lengths. Reuse shared boxes.
export function plan(paths:Path[]){
  const keys:string[]=[]
  for(const fraction of [.5,.15,.85,.35,.65,0,1]){
    for(const path of paths){
      const [x,y]=sample(path,path.length*fraction)
      const key=areaKey(y,x)
      if(!keys.includes(key)&&!keys.some(k=>inside(k,x,y)))keys.push(key)
      if(keys.length===budget.cells)return keys
    }
  }
  return keys
}
function inside(key:string,x:number,y:number){
  const [lat,lon]=key.split(',').map(Number)
  return Math.abs(y-lat)<=.00195 && Math.abs(x-lon)<=.00195
}

function pause(ms:number,signal:AbortSignal){
  return new Promise<void>((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(signal.reason)}
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms)
    signal.addEventListener('abort',abort,{once:true})
  })
}
export async function collect(keys:string[],cache:Cache,signal:AbortSignal,update:(cells:Cell[])=>void){
  const cells:Cell[]=[]
  const pending:string[]=[]
  for(const key of new Set(keys.slice(0,budget.cells))){
    const hit=cache.peek(key)
    if(hit)cells.push({key,...hit})
    else pending.push(key)
  }
  update([...cells])
  for(const key of pending){
    signal.throwIfAborted()
    if(cache.exhausted()||cache.wait()>cacheConfig.interval)throw Error('Road provider cooling down or page budget reached.')
    if(cache.wait())await pause(cache.wait()+5,signal)
    signal.throwIfAborted()
    const entry=cache.peek(key)??await cache.load(key,signal)
    signal.throwIfAborted()
    cells.push({key,...entry})
    update([...cells])
  }
}

export type Section=Span & {cell:Cell;direction:'forward'|'backward'}
export function matchSections(path:Path,cells:Cell[]){
  const sections:Section[]=[]
  const sizes=cells.map(c=>c.roads.reduce((n,r)=>n+r.geometry.length,0))
  let work=0
  const count=Math.ceil(path.length/budget.step)
  for(let i=0;i<count;i++){
    const start=i*path.length/count,end=(i+1)*path.length/count
    const mid=sample(path,(start+end)/2)
    const a=sample(path,start),b=sample(path,end)
    const index=cells.findIndex(c=>inside(c.key,...mid)&&inside(c.key,...a)&&inside(c.key,...b))
    if(index<0)continue
    const cell=cells[index]
    work+=sizes[index]
    if(work>budget.work||sections.length>=budget.spans)return {sections,limited:true}
    const hit=roadAt(mid[1],mid[0],cell.roads)
    if(!hit||/^(footway|steps|path|cycleway|pedestrian|construction|proposed|bridleway|platform|corridor)$/.test(hit.road.tags.highway))continue
    const {road}=hit
    const match=travel(road.tags,bearing(a,b),hit.bearing)
    if(!match?.direction||match.deviation>20||
      [a,b].some(([longitude,latitude])=>projection({longitude,latitude},road.geometry).distance>4))continue
    const last=sections.at(-1)
    if(last?.road===road && last.direction===match.direction && last.end===start){
      last.end=end
      last.line.push(b)
    }else sections.push({road,direction:match.direction,start,end,line:[a,b],cell})
  }
  return {sections,limited:false}
}

