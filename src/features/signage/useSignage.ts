import {useState} from 'react'
import type { DrivingRoute } from '../routing/provider'
import type { Forecast } from '../curves/predict'
import type { Match,Road } from '../safety/types'
import {cacheConfig} from '../safety/roads'
import { defaults,scan } from './engine'

const key='arrive-alive:signage:v1'
function load(){
  const prefs={...defaults}
  try {
    const stored=JSON.parse(localStorage.getItem(key)??'{}')
    for(const field of Object.keys(prefs) as (keyof typeof defaults)[]) {
      if (typeof stored?.[field]==='boolean') prefs[field]=stored[field]
    }
  } catch { /* Use defaults when storage is unavailable. */ }
  return prefs
}

export function useSignage(route:DrivingRoute|undefined,curve:Forecast,match:Match|null|undefined,
  area:{roads?:Road[];expires?:number}|null,kmh:number|null,enabled:boolean){
  const [prefs,setPrefs]=useState(load)
  function toggle(field:keyof typeof defaults){
    const next={...prefs,[field]:!prefs[field]}
    setPrefs(next)
    try {localStorage.setItem(key,JSON.stringify(next))} catch { /* In-memory preferences */ }
  }
  const now=Date.now()
  const available=area?.roads && area.expires && area.expires>now && area.expires-now<=cacheConfig.ttl
  const result=enabled && available && route && match && curve.progress && kmh
    ? scan(curve.progress,area.roads!,match,kmh,prefs,curve) : null
  const status=!prefs.monitor?'Monitoring off':!route?'No selected route':!enabled?'Enable road monitoring':
    !available?'Road data unavailable':!result?'Insufficient positioning confidence':
    result.signs.length?'Monitoring active':result.range?'No mapped features detected in '+result.range+' m':'Road data unavailable'
  return {prefs,toggle,status,signs:result?.signs??[],spans:result?.spans??[],retrieved:(area?.expires??0)-cacheConfig.ttl,route}
}
export type Signage=ReturnType<typeof useSignage>
