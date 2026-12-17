import { useEffect, useLayoutEffect, useState } from 'react'
import { advisoryWarning, currentReports, recommend, rules, stabilize,
  type Context, type Field, type Reports, type Recommendation } from './model'

export function useAdvisory(context:Context|null) {
  const [reports,setReports] = useState<Reports>({})
  const [result,setResult] = useState<Recommendation|null>(null)
  useEffect(()=>{
    const expires = Math.min(...Object.values(reports).map(r=>r.time+rules.reportMs))
    if (!Number.isFinite(expires)) return
    const expire = ()=>setReports(old=>currentReports(old,Date.now()))
    const timer = window.setTimeout(expire,Math.max(1,expires-Date.now()))
    document.addEventListener('visibilitychange',expire)
    return ()=>{
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange',expire)
    }
  },[reports])
  useLayoutEffect(()=>{
    const next = context && recommend(context,reports,Date.now())
    setResult(previous=>stabilize(previous,next))
  },[context,reports])
  const state = context ? advisoryWarning(result,context.speed) : 'unavailable'
  function report(field:Field,value:string) {
    const time = Date.now()
    setReports(old=>currentReports({...old,[field]:{value,time}},time))
  }
  return {reports,report,reset:()=>setReports({}),result,state}
}

export type Advisory = ReturnType<typeof useAdvisory>
