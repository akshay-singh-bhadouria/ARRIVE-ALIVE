import {useEffect,useLayoutEffect,useMemo,useState} from 'react'
import type { DrivingRoute } from '../routing/provider'
import type { Context } from '../advisory/model'
import type { Advisory } from '../advisory/useAdvisory'
import type { Fix } from '../location/types'
import { analyse } from './detect'
import { pathOf } from './geometry'
import { forecast,locate,predictionRules,unavailable,type Progress,type Forecast } from './predict'

export function useCurves(route:DrivingRoute|undefined,assessment:(Context & {fix:Fix|null})|null,
  advisory:Advisory,active:boolean):Forecast {
  const analysis=useMemo(()=>{
    if (!active || !route) return null
    const curves=analyse(route.coordinates,route.exclusions)
    const path=curves?.path ?? pathOf(route.coordinates)
    return path ? {curves,path} : null
  },[route,active])
  const [expired,setExpired]=useState<DrivingRoute>()
  const [track,setTrack]=useState<{analysis:typeof analysis;progress:Progress|null}>({analysis:null,progress:null})
  useEffect(()=>{
    if (!route) return
    const timer=window.setTimeout(()=>setExpired(route),Math.max(0,route.calculatedAt+predictionRules.routeAgeMs-Date.now()))
    return ()=>window.clearTimeout(timer)
  },[route])
  useLayoutEffect(()=>{
    const now=Date.now()
    const fix=assessment?.fix, speed=assessment?.speed
    setTrack(old=>{
      const previous=old.analysis===analysis ? old.progress : null
      if (!analysis || !fix || !speed?.valid || speed.timestamp!==fix.timestamp || speed.rawKmh===null ||
          !['high','moderate'].includes(speed.confidence) || !assessment.match) return {analysis,progress:null}
      if (previous?.timestamp===fix.timestamp && assessment.match.confidence==='high') return old
      return {analysis,progress:locate(analysis.path,fix,assessment.match,speed.rawKmh,now,previous)}
    })
  },[analysis,assessment])
  const progress=track.progress
  if (!route) return unavailable('Select a driving route')
  if (!active) return unavailable('Enable road monitoring')
  const now=Date.now()
  if (expired===route || now-route.calculatedAt>=predictionRules.routeAgeMs || now<route.calculatedAt) return unavailable('Recalculate stale route')
  if (!analysis) return unavailable('Insufficient geometry')
  if (!assessment || analysis!==track.analysis || !progress?.forward || progress.timestamp!==assessment.speed.timestamp ||
    now-progress.timestamp>=predictionRules.freshMs || !assessment.speed.rawKmh) return unavailable('Awaiting forward route match')
  const curve=analysis.curves ? forecast(analysis.curves,progress.metres,assessment.speed.rawKmh,advisory.result?.kmh??null,
    assessment.limit?.kmh??null,advisory.reports,now,assessment.limit?.reason==='uncertain') : unavailable('Insufficient geometry')
  return {...curve,progress:{path:analysis.path,metres:progress.metres}}
}
