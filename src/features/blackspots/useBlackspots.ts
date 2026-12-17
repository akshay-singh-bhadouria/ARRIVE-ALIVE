import {useMemo,useRef,useState} from 'react'
import type {Forecast} from '../curves/predict'
import type {Signage} from '../signage/useSignage'
import type {Night} from '../night/useNight'
import type {Measurement} from '../speed/measurement'
import {assessRoute,indexDataset,predict,type Prediction} from './engine'
import {importDataset,maxBytes,type Dataset} from './import'

const storage='arrive-alive:blackspots:v1'
function load(){
  const settings={monitor:true,voice:true,overlay:true,rectified:false}
  try{
    const saved=JSON.parse(localStorage.getItem(storage)??'{}')
    for(const k of Object.keys(settings) as (keyof typeof settings)[]) if(typeof saved[k]==='boolean') settings[k]=saved[k]
  }catch{ /* Session defaults */ }
  return settings
}
export function useBlackspots(enabled:boolean,speed:Measurement,curve:Forecast,signage:Signage,night:Night,
  advisory:number|null,limit:number|null){
  const [prefs,setPrefs]=useState(load)
  const [dataset,setDataset]=useState<Dataset|null>(null)
  const [note,setNote]=useState('')
  const sequence=useRef(0)
  function toggle(field:keyof typeof prefs){
    const updated={...prefs,[field]:!prefs[field]}
    setPrefs(updated)
    try{localStorage.setItem(storage,JSON.stringify(updated))}catch{ /* In memory only */ }
  }
  async function read(file?:File){
    const token=++sequence.current
    setDataset(null)
    setNote(file?'Reading locally…':'')
    if(!file)return
    try{
      if(file.size>maxBytes)throw Error('File exceeds 5 MiB')
      const loaded=await importDataset(file.name,await file.arrayBuffer())
      if(token!==sequence.current)return
      setDataset(loaded)
      setNote(loaded.review?'Reviewed file match':'Unverified import · Information only. Live warnings unavailable.')
    }catch(error){
      if(token===sequence.current)setNote(error instanceof Error?error.message:'Cannot read file')
    }
  }
  const index=useMemo(()=>dataset?indexDataset(dataset):null,[dataset])
  const {progress,hazard}=curve
  let prediction:Prediction={status:'Dataset unavailable'}
  if(!prefs.monitor || !enabled) prediction={status:'Monitoring unavailable'}
  else if(index) {
    if(!progress || !signage.spans.length || !speed.valid || speed.timestamp===null || speed.rawKmh===null)
      prediction={status:'Monitoring unavailable'}
    else {
      const assessment=assessRoute(index,{...progress,spans:signage.spans},prefs.rectified)
      const hazards=signage.signs.filter(s=>s.active).map(s=>s.metres)
      if(hazard && curve.state!=='upcoming') hazards.push(hazard.metres)
      if(night.warning)hazards.push(night.warning.metres)
      prediction=predict(assessment,{kmh:speed.rawKmh,now:Date.now(),timestamp:speed.timestamp,metres:progress.metres,
        hazards,night:night.dark,limit,advisory,curveCap:hazard && curve.state!=='upcoming'?hazard.advisory:null})
    }
  }
  return {prefs,toggle,dataset,note,read,prediction}
}
export type Blackspots=ReturnType<typeof useBlackspots>
