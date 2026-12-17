import {indexGeography} from '../animals/geography.ts'
import type { Point, Road, RoadNode } from './types'

import {boundedJson} from './boundedJson.ts'

export interface RoadProvider {
  lookup(area:string, signal:AbortSignal):Promise<Road[]>
}

export function areaKey(latitude:number, longitude:number) {
  return [latitude,longitude].map(n=>(Math.round(n*500)/500).toFixed(3)).join(',')
}

export function decodeRoads(data:unknown):Road[] {
  const body = data as {remark?:string; elements?:unknown[]}
  if (body?.remark || !Array.isArray(body?.elements)) throw new Error('Incomplete road data')
  const roads:Road[] = []
  const tagged=new Map<number,Road['tags']>()
  for (const raw of body.elements) {
    const node=raw as {type:string;id:number;tags?:Road['tags']}
    if (node?.type==='node' && Number.isSafeInteger(node.id) && node.tags &&
        Object.values(node.tags).every(value=>typeof value==='string')) tagged.set(node.id,node.tags)
  }
  for (const raw of body.elements) {
    const way = raw as {type:string;id:number;tags:Road['tags'];nodes?:number[];geometry?:{lat:number;lon:number}[]}
    if (way?.type !== 'way' || !Number.isSafeInteger(way.id) || !way.tags?.highway ||
      !Object.values(way.tags).every(v=>typeof v === 'string') || !Array.isArray(way.geometry)) continue
    // Clipped Overpass output can contain gaps. Never connect across one.
    let geometry:Point[] = []
    let nodes:RoadNode[]=[]
    const refs=Array.isArray(way.nodes) && way.nodes.length===way.geometry.length && way.nodes.every(Number.isSafeInteger)
      ? way.nodes : null
    const finish = () => {
      if (geometry.length >= 2) roads.push({id:way.id, tags:way.tags, geometry,nodes:refs?nodes:undefined})
      geometry = []
      nodes=[]
    }
    for (const [i,node] of way.geometry.entries()) {
      if (node && Number.isFinite(node.lon) && Number.isFinite(node.lat) &&
        Math.abs(node.lat)<=90 && Math.abs(node.lon)<=180) {
        geometry.push([node.lon,node.lat])
        if (refs) nodes.push({id:refs[i],tags:tagged.get(refs[i]),endpoint:i===0 || i===refs.length-1})
      }
      else finish()
    }
    finish()
  }
  indexGeography(roads,body.elements)
  return roads
}

export function overpass(endpoint:string):RoadProvider {
  return {async lookup(area,signal) {
    const [lat,lon] = area.split(',').map(Number)
    const box = [lat-.002,lon-.002,lat+.002,lon+.002].map(n=>n.toFixed(3)).join(',')
    const data = '[out:json][timeout:10];way[highway](' + box + ')->.roads;.roads out body geom(' + box +
      ');node(w.roads)(' + box + ')[~"^(hazard|traffic_sign(:.*)?|highway|lit(:conditional)?|railway|traffic_calming|maxspeed(:.*)?|junction|bridge|crossing|school_zone|narrow)$"~"."];out body;'+
      '(node[place=village]('+box+');way[landuse~"^(forest|farmland|meadow)$"]('+box+');'+
      'way[natural~"^(grassland|wood)$"]('+box+');way[boundary=protected_area]('+box+');'+
      'way[man_made=wildlife_crossing]('+box+'););out 100 geom('+box+');'
    const response = await fetch(endpoint, {method:'POST',signal,credentials:'omit',cache:'no-store',
      referrerPolicy:'strict-origin',body:new URLSearchParams({data})})
    if (!response.ok) {
      const error = new Error('Road lookup failed')
      const header = response.headers.get('Retry-After')
      const retryAt = header && /^\d+$/.test(header) ? Date.now()+Number(header)*1000 : Date.parse(header||'')
      throw Object.assign(error,{retryAt})
    }
    return decodeRoads(await boundedJson(response,2*1024*1024))
  }}
}

export const cacheConfig = {ttl:600000, capacity:16, interval:8000, timeout:18000, backoff:30000}
type Entry = {roads:Road[]; expires:number}

export function roadCache(provider:RoadProvider, config=cacheConfig, now=Date.now, budget=Infinity) {
  const entries = new Map<string,Entry>()
  let active: {key:string; abort:AbortController; promise:Promise<Entry>}|undefined
  let next = 0
  let failures = 0
  function cancel() {
    active?.abort.abort()
    active = undefined
  }
  function peek(key:string) {
    const item = entries.get(key)
    if (item && item.expires > now()) return item
    entries.delete(key)
  }
  function load(key:string,planning?:AbortSignal):Promise<Entry> {
    if(planning && (active || planning.aborted))return Promise.reject(new Error('Road lookup busy'))
    if (active?.key === key) return active.promise
    cancel()
    const cached = peek(key)
    if (cached) return Promise.resolve(cached)
    if (budget<=0) return Promise.reject(new Error('Lookup budget exhausted'))
    if (now() < next) return Promise.reject(new Error('Wait before requesting another area'))
    budget--
    next = now()+config.interval
    const abort = new AbortController()
    const stop=()=>abort.abort()
    planning?.addEventListener('abort',stop,{once:true})
    let expired = false
    const timer = setTimeout(()=>{expired=true; abort.abort()},config.timeout)
    const promise = provider.lookup(key,abort.signal).then(roads=>{
      abort.signal.throwIfAborted()
      failures = 0
      const item = {roads,expires:now()+config.ttl}
      if (entries.size >= config.capacity) entries.delete(entries.keys().next().value!)
      entries.set(key,item)
      return item
    }).catch(error=>{
      if (expired || !abort.signal.aborted) {
        const retryAt = Number(error?.retryAt)
        next = Math.max(next, now()+config.backoff * 2 ** Math.min(4,failures++), Number.isFinite(retryAt) ? retryAt : 0)
      }
      throw error
    }).finally(()=>{
      clearTimeout(timer)
      planning?.removeEventListener('abort',stop)
      if (active?.abort === abort) active = undefined
    })
    active = {key,abort,promise}
    return promise
  }
  return {load,peek,cancel,exhausted:()=>budget<=0,wait:()=>Math.max(0,next-now()),clear:()=>{cancel();entries.clear()}}
}
