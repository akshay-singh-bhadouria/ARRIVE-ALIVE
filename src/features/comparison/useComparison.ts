import {useEffect,useMemo,useRef,useState} from 'react'
import type {Safety} from '../safety/useRoadSafety'
import type {Routing} from '../routing/useRouting'
import {indexDataset} from '../blackspots/engine'
import {assess,prepare} from './evidence'
import {budget,collect,plan,type Cell} from './corridor'
import {recommend,type Mode} from './compare'
import type {Layer} from './preview'

function loadMinutes(){
  try{
    const stored=localStorage.getItem('arrive-alive:extra-minutes')
    if(stored && /^\d{1,3}$/.test(stored))return Number(stored)
  }catch{ /* use default */ }
  return 15
}
export function useComparison(routing:Routing,safety:Safety){
  const {routes}=routing
  const [mode,setMode]=useState<Mode>()
  const [minutes,setMinutes]=useState(loadMinutes)
  const [planned,setPlanned]=useState('')
  const [now,tick]=useState(Date.now)
  const [cells,setCells]=useState<Cell[]>([])
  const [busy,setBusy]=useState(false)
  const [note,setNote]=useState('')
  const job=useRef<AbortController|null>(null)
  const bases=useMemo(()=>routes.map(prepare),[routes])
  const keys=useMemo(()=>plan(bases.flatMap(b=>b.path?[b.path]:[])),[bases])
  const history=useMemo(()=>safety.history.dataset?indexDataset(safety.history.dataset):null,[safety.history.dataset])
  const records=safety.hazards.records,conditions=safety.advisory.reports,storageError=safety.hazards.error
  const date=new Date(planned).getTime()
  const invalid=!!planned && (!Number.isFinite(date)||date+60000<now||new Date(date).getFullYear()>2100)
  const departure=planned&&!invalid?Math.max(date,now):now
  const rows=useMemo(()=>bases.map(b=>assess(b,{cells,records,history,conditions,departure,now,storageError})),
    [bases,cells,records,history,conditions,departure,now,storageError])
  const choice=recommend(rows,mode??'Fastest',minutes)
  const [hidden,setHidden]=useState<Layer[]>([])
  const [showLayers,toggleLayers]=useState(false)
  const {publish,selected}=routing
  useEffect(()=>{
    publish({row:rows[selected],hidden})
    return ()=>publish(undefined)
  },[rows,selected,hidden,publish])
  useEffect(()=>{
    const expiry=Math.min(...cells.map(c=>c.expires).filter(t=>t>now))
    const timer=setTimeout(()=>tick(Date.now()),Math.max(1,Math.min(60000,expiry-Date.now())))
    return ()=>clearTimeout(timer)
  },[now,cells])
  useEffect(()=>()=>{job.current?.abort();job.current=null},[])
  function changeMinutes(value:number){
    if(!Number.isInteger(value)||value<0||value>999)return
    setMinutes(value)
    try{localStorage.setItem('arrive-alive:extra-minutes',String(value))}catch{ /* Session only */ }
  }
  async function lookup(){
    if(job.current||!safety.provider)return
    const controller=new AbortController()
    job.current=controller
    setBusy(true)
    setNote('')
    let timeout=false
    const timer=setTimeout(()=>{timeout=true;controller.abort()},budget.ms)
    try{
      await collect(keys,safety.cache,controller.signal,next=>{
        tick(Date.now());setCells(next)
        setNote(next.length+' of '+keys.length+' areas loaded.')
      })
    }catch{
      if(job.current===controller)setNote((timeout?'Timed out.':controller.signal.aborted?'Cancelled.':'Provider busy or unavailable.')+' Partial results only. Retry later.')
    }finally{
      clearTimeout(timer)
      if(job.current===controller){job.current=null;setBusy(false)}
    }
  }
  const status=!busy && cells.some(c=>c.expires<=now)?'Cached evidence expired. Reload for fresh data.':note
  return {rows,mode,minutes,changeMinutes,planned,setPlanned,invalid,choice,keys,busy,note:status,lookup,hidden,setHidden,showLayers,toggleLayers,
    cancel:()=>job.current?.abort(),select:setMode}
}

