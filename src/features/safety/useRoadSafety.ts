import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { LocationController } from '../location/useLocation'
import type { DrivingRoute } from '../routing/provider'
import type { Measurement } from '../speed/measurement'
import { areaKey, overpass, roadCache } from './roads'
import { matchRoad, maxMatchAccuracy, stabilize, type MatchMemory } from './match'
import { resolveLimit } from './limits'
import { evaluateWarning } from './warning'
import type { Road, WarningEvent } from './types'
import { useAlerts } from '../alerts/useAlerts'
import { useAdvisory } from '../advisory/useAdvisory'
import { useCurves } from '../curves/useCurves'
import { useSignage } from '../signage/useSignage'
import { useNight } from '../night/useNight'
import { useBlackspots } from '../blackspots/useBlackspots'
import { useHazards } from '../hazards/useHazards'
import type { Fix } from '../location/types'
import type { Context } from '../advisory/model'

const demo = 'https://overpass.private.coffee/api/interpreter'
const configured = import.meta.env.VITE_OVERPASS_URL || (import.meta.env.DEV ? demo : '')
function resolveEndpoint(value:string) {
  if (!value) return null
  try {
    const url = new URL(value,window.location.origin)
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password) return null
    if (!import.meta.env.DEV && url.hostname === 'overpass.private.coffee') return null
    return url
  } catch { return null }
}
const endpoint = resolveEndpoint(configured)
const initial = {id:null, pending:null, time:0}
type Area = {key:string; roads?:Road[]; error?:boolean; expires?:number}

export function useRoadSafety(location:LocationController, speed:Measurement, route?:DrivingRoute) {
  const [enabled,setEnabled] = useState(false)
  const [area,setArea] = useState<Area|null>(null)
  const cache = useMemo(()=>roadCache(overpass(endpoint?.href || ''), undefined, Date.now,
    endpoint?.hostname === 'overpass.private.coffee' ? 12 : Infinity),[])
  const [visible,setVisible] = useState(!document.hidden)
  const {fix,tracking} = location
  const active = enabled && tracking && visible
  const eligible = active && fix && fix.accuracy > 0 && fix.accuracy <= maxMatchAccuracy &&
    speed.status !== 'stale' && speed.status !== 'unavailable' && Date.now()-fix.timestamp < 5000
  const key = eligible ? areaKey(fix.latitude,fix.longitude) : null

  useEffect(()=>{
    const change = ()=>setVisible(!document.hidden)
    document.addEventListener('visibilitychange',change)
    return ()=>document.removeEventListener('visibilitychange',change)
  },[])
  useEffect(()=>{
    if (!tracking) setEnabled(false)
    if (!tracking || !enabled) cache.clear()
    return ()=>cache.cancel()
  },[tracking,enabled,cache])

  useEffect(()=>{
    if (!key) { setArea(null); return }
    let disposed = false
    let timer:number
    async function refresh(cell:string) {
      const cached = cache.peek(cell)
      if (!cached && cache.exhausted()) {
        setArea({key:cell,error:true})
        return
      }
      if (!cached && cache.wait()) {
        setArea(old=>old?.key === cell && old.error ? old : {key:cell})
        timer = window.setTimeout(()=>refresh(cell),cache.wait())
        return
      }
      try {
        const item = cached || await cache.load(cell)
        if (disposed) return
        setArea({key:cell,...item})
        timer = window.setTimeout(()=>{
          setArea(null)
          refresh(cell)
        },Math.max(1,item.expires-Date.now()))
      } catch {
        if (disposed) return
        setArea({key:cell,error:true})
        timer = window.setTimeout(()=>refresh(cell),Math.max(1000,cache.wait()))
      }
    }
    refresh(key)
    return ()=>{ disposed=true; window.clearTimeout(timer); cache.cancel() }
  },[key,cache])

  const memory = useRef<MatchMemory>(initial)
  const previous = useRef<WarningEvent|null>(null)
  const [assessment,setAssessment] = useState<Context & {event:WarningEvent;area:Area|null;fix:Fix|null}|null>(null)
  useLayoutEffect(()=>{
    const usable = key && fix && area?.key === key && area.roads && area.expires! > Date.now()
    const candidate = usable ? matchRoad(fix,area.roads!,speed.valid ? speed.rawKmh : null,memory.current.id,route?.coordinates) : null
    const result = stabilize(memory.current,candidate,fix?.timestamp ?? 0)
    memory.current = usable ? result.memory : initial
    const match = result.match
    const limit = match ? resolveLimit(match.road.tags,match.direction) : null
    const event = evaluateWarning(previous.current,speed,match,limit?.kmh ?? null,Date.now())
    previous.current = event
    setAssessment({match,event,area,limit,speed,fix})
  },[fix,key,area,speed,route])

  const valid = key && area?.key === key && area === assessment?.area && assessment?.event.timestamp === speed.timestamp
  const event = valid ? assessment?.event : null
  const advisory = useAdvisory(assessment)
  const curve = useCurves(route,assessment,advisory,active)
  const signage = useSignage(route,curve,valid?assessment?.match:null,area,speed.rawKmh,active)
  const night=useNight(location,active,valid?assessment?.match:null,speed,event?.limitKmh??null,advisory,curve,signage)
  const history=useBlackspots(active,speed,curve,signage,night,advisory.result?.kmh??null,event?.limitKmh??null)
  const hazards=useHazards(location,speed,valid && area?.roads?area.roads:[],curve,signage,advisory.state==='above',night)
  const alerts = useAlerts(enabled && tracking, event, speed, advisory,curve,signage,night,history,hazards)
  return { cache,enabled:enabled && tracking, provider:endpoint?.host,
    demo:endpoint?.hostname === 'overpass.private.coffee',
    enable:()=>{ if (endpoint) { setEnabled(true); if (!tracking) location.locate() } },
    disable:()=>setEnabled(false),
    match:valid ? assessment?.match : null,
    event, alerts, advisory, curve, signage, night, history, hazards, hasRoute:!!route,
    reason:valid ? assessment?.limit?.reason : '',
    loading:!!key && (area?.key !== key || (!area.error && !area.roads)),
    error:area?.key === key && area?.error,
    exhausted:cache.exhausted(),
  }
}

export type Safety = ReturnType<typeof useRoadSafety>
