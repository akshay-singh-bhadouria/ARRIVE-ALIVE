import {useCallback,useEffect,useRef,useState} from 'react'
import type {LocationController} from '../location/useLocation'
import type {Measurement} from '../speed/measurement'
import type {Road} from '../safety/types'
import type {Forecast} from '../curves/predict'
import type {Signage} from '../signage/useSignage'
import {localRepository as db} from './repository'
import {duplicate,stationary,validate,type Place,type Report} from './model'
import {assessRouteHazards,roadAt} from './predict'
import {assessAnimals} from '../animals/assessment'
import type {Night} from '../night/useNight'
import {categories,type Category} from './model'

const storage='arrive-alive:hazards:v1'
function preferences(){
  const prefs={monitor:true,overlay:true,voice:true,context:false,hidden:[] as Category[]}
  try{
    const saved=JSON.parse(localStorage.getItem(storage)??'{}')
    for(const key of ['monitor','overlay','voice','context'] as const)
      if(typeof saved?.[key]==='boolean')prefs[key]=saved[key]
    if(Array.isArray(saved?.hidden))prefs.hidden=categories.filter(c=>saved.hidden.includes(c))
  }catch{ /* Session defaults */ }
  return prefs
}

export function useHazards(location:LocationController,speed:Measurement,roads:Road[],curve:Forecast,signage:Signage,aboveAdvisory:boolean,night:Night){
  const [prefs,setPrefs]=useState(preferences)
  function change(patch:Partial<typeof prefs>){
    if(!passenger&&!stationary(speed,Date.now()))return
    const next={...prefs,...patch}
    setPrefs(next)
    try{localStorage.setItem(storage,JSON.stringify(next))}catch{setNotice('Preferences only saved for this session.')}
  }
  const [records,setRecords]=useState<Report[]>([])
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [mode,setMode]=useState<'closed'|'panel'|'pick'>('closed')
  const [place,setPlace]=useState<Place|null>(null)
  const [passenger,setPassenger]=useState(false)
  const [notice,setNotice]=useState('')
  const channel=useRef<BroadcastChannel|null>(null)
  const refresh=useCallback(async()=>{
    try{
      setRecords(await db.list(Date.now()))
      setError('')
    }catch{
      setRecords([])
      setError('Local storage unavailable. Check storage permissions or reload.')
    }
  },[])
  useEffect(()=>{
    void refresh()
    const update=()=>{if(!document.hidden)void refresh()}
    document.addEventListener('visibilitychange',update)
    try{
      channel.current=new BroadcastChannel('arrive-alive-local-reports')
      channel.current.onmessage=update
    }catch{ /* Visibility refresh still works */ }
    return ()=>{channel.current?.close();document.removeEventListener('visibilitychange',update)}
  },[refresh])
  useEffect(()=>{
    const next=Math.min(...records.filter(r=>r.status==='active').map(r=>r.expires))
    if(!Number.isFinite(next))return
    const timer=window.setTimeout(()=>void refresh(),Math.max(1,next-Date.now()))
    return ()=>window.clearTimeout(timer)
  },[records,refresh])
  const now=Date.now(),canAct=passenger||stationary(speed,now)
  const fix=location.fix
  const gpsReady=!!fix && now>=fix.timestamp && now-fix.timestamp<5000 && fix.accuracy>0
  function choose(latitude:number,longitude:number,accuracy:number|null){
    if(!passenger && !stationary(speed,Date.now()))return
    const road=roadAt(latitude,longitude,roads)?.road
    setPlace({latitude,longitude,accuracy,locationSource:accuracy===null?'map':'gps',
      roadId:road?.id??null,roadName:(road?.tags['name:en']||road?.tags.name||road?.tags.ref)?.slice(0,140)??null})
    setMode('panel')
  }
  function close(){
    setMode('closed');setPassenger(false);setPlace(null);setNotice('')
  }
  async function apply(action:'save'|'remove'|'reset',items:Report[]=[],previous?:Report){
    if(busy || (!passenger&&!stationary(speed,Date.now())))return false
    setBusy(true)
    try{
      const time=Date.now()
      if(action==='reset')await db.reset()
      else if(action==='remove' && previous)await db.remove(previous)
      else {
        const batch:Report[]=[]
        for(const item of items){
          const r=validate(item,time)
          if(item.status==='active' && r.status==='expired')throw Error('Report expired during review. Go back and check the observation time.')
          const related=[...records,...batch].find(s=>s.status==='active' && duplicate(s,r))
          r.duplicateGroup=related?.duplicateGroup??related?.id??null
          batch.push(r)
        }
        await db.save(batch,previous)
      }
      channel.current?.postMessage('changed')
      await refresh()
      setNotice(action==='reset'?'Local reports cleared.':action==='remove'?'Report deleted.':'Saved on this device.')
      setPlace(null)
      return true
    }catch(e){
      setNotice(e instanceof Error?e.message:'Could not save. Check storage permissions.')
      return false
    }finally{setBusy(false)}
  }
  const progress=prefs.monitor?curve.progress:undefined
  const kmh=speed.valid?speed.rawKmh:null
  const assessment=assessRouteHazards(records.filter(r=>!prefs.hidden.includes(r.category)),roads,signage.spans,progress,kmh,speed.timestamp,now,aboveAdvisory)
  const animals=assessAnimals(roads,signage.spans,prefs.hidden.includes('animal')?undefined:progress,assessment,kmh,speed.timestamp,now,
    {phase:night.sun.phase,visibility:night.visibility,adverse:night.adverse})
  const prediction=assessment.nearest
  return {records,assessment,animals,prefs,change,mode,setMode,place,setPlace,passenger,setPassenger,notice,setNotice,error,canAct,busy,apply,close,
    gpsReady,selectGps:()=>{if(fix && gpsReady)choose(fix.latitude,fix.longitude,fix.accuracy)},
    pick:(lat:number,lon:number)=>choose(lat,lon,null),prediction,speed}
}
export type Hazards=ReturnType<typeof useHazards>
