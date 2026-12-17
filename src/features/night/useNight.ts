import {useState,useEffect} from 'react'
import type {LocationController} from '../location/useLocation'
import {weakAccuracy} from '../location/useLocation'
import type {Match} from '../safety/types'
import type {Signage} from '../signage/useSignage'
import type {Advisory} from '../advisory/useAdvisory'
import type {Forecast} from '../curves/predict'
import type {Measurement} from '../speed/measurement'
import {autoDay,dayTheme,solar,type Theme} from './solar'
import {assess} from './assessment'

const storage='arrive-alive:night:v1'
export const themes:Theme[]=['Automatic','Always day','Always night']
type Settings={theme:Theme;monitor:boolean;voice:boolean;overlay:boolean}
function load():Settings{
  const settings:Settings={theme:'Always night',monitor:true,voice:true,overlay:true}
  try {
    const saved=JSON.parse(localStorage.getItem(storage)??'{}')
    if (themes.includes(saved?.theme)) settings.theme=saved.theme
    for(const name of ['monitor','voice','overlay'] as const)
      if (typeof saved?.[name]==='boolean') settings[name]=saved[name]
  } catch { /* In-memory fallback */ }
  return settings
}

export function useNight(location:LocationController,active:boolean,match:Match|null|undefined,speed:Measurement,
  limit:number|null,advisory:Advisory,curve:Forecast,signage:Signage){
  const [prefs,set]=useState(load)
  function change(patch:Partial<Settings>){
    const next={...prefs,...patch}
    set(next)
    try {localStorage.setItem(storage,JSON.stringify(next))} catch { /* Session only */ }
  }
  const now=Date.now(),fix=location.fix
  const usable=fix && location.tracking && fix.accuracy>0 && fix.accuracy<=weakAccuracy &&
    now>=fix.timestamp && now-fix.timestamp<20000
  const sun=solar(now,usable?fix.latitude:NaN,usable?fix.longitude:NaN)
  const [previous,remember]=useState(false)
  const automatic=autoDay(previous,sun.elevation)
  useEffect(()=>remember(automatic),[automatic])
  const enabled=active && prefs.monitor
  const reliable=enabled && speed.valid && speed.timestamp===fix?.timestamp && now-fix.timestamp<5000 &&
    match?.confidence==='high'
  const assessment=assess({sun,enabled,road:reliable?match.road:undefined,spans:reliable?signage.spans:[],
    reports:advisory.reports,curve:reliable?curve:{state:'unavailable'},signs:reliable?signage.signs:[],
    kmh:reliable?speed.rawKmh:null,advisory:advisory.result?.kmh??null,limit})
  return {...assessment,prefs,change,day:dayTheme(prefs.theme,automatic),retrieved:reliable?signage.retrieved:null,
    timestamp:reliable?speed.timestamp:null}
}
export type Night=ReturnType<typeof useNight>
