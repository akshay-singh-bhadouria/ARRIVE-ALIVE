import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Advisory } from './useAdvisory'
import { fields, options, recommend, rules, type Recommendation, type Reports } from './model'
import './advisory.css'

function reason(result:Recommendation) {
  if (result.pendingSince !== null) return 'Holding lower value during recheck'
  return result.factors.map(f=>f.label).join(' · ') || (result.road.limit.kmh ? 'Mapped baseline' : 'Prototype baseline')
}

function Explanation({result,synthetic=false}:{result:Recommendation|null;synthetic?:boolean}) {
  if (!result) return <p>Advisory speed unavailable. A fresh speed, high-confidence road match and enough road or condition evidence are required.</p>
  const {road,reports,baseline,kmh,target,factors,timestamp} = result
  const {limit,widthM,lanes} = road
  return <>
    <p><strong>{kmh} km/h advisory · {result.confidence} confidence</strong><br/>
      {limit.kmh ? 'Mapped limit '+limit.kmh+' km/h' : 'Legal limit unknown. Follow posted signs.'}</p>
    <div className="calculation">
      <div>{limit.kmh ? 'Mapped' : 'Prototype'} baseline <b>{baseline} km/h</b></div>
      {factors.map(f=><div key={f.label}>{f.label} <b>× {f.multiplier}</b></div>)}
      <div>Rounded down <b>{target} km/h</b></div>
      {result.pendingSince !== null && <small>Holding {kmh} km/h until the higher result persists for {rules.relaxMs/1000} seconds.</small>}
    </div>
    <p><strong>Mapped · {result.completeness}</strong><br/>
      {road.highway} · Surface {road.surface ?? 'unknown'} · Smoothness {road.smoothness ?? 'unknown'} ·
      Width {widthM ? widthM+' m' : 'unknown'} · Lanes {lanes ?? 'unknown'}<br/>
      One-way {road.oneway ?? 'unknown'} · Calming {road.calming ?? 'unknown'} · Junction {road.junction ?? 'unknown'} · Bridge {road.bridge ?? 'unknown'}</p>
    <p><strong>Manual reports</strong><br/>
      {fields.map(field=>field+' — '+(reports[field]?.value ?? 'Unknown')).join(' · ')}</p>
    <p>Model {result.version} · {new Date(timestamp).toLocaleString()} local<br/>
      {synthetic ? 'Synthetic inputs only' : result.sources.join(' · ')+' · High road match'}</p>
  </>
}

export function AdvisoryIndicator({advisory}:{advisory:Advisory}) {
  const [open,setOpen] = useState(false)
  return <div className="speed">
    <dt>Advisory</dt>
    <dd className="live-channels">
      <button className="why" onClick={()=>setOpen(true)} aria-haspopup="dialog" aria-label="Why this speed?">
        <span className="advisory">{advisory.result?.kmh ?? '—'}</span>
        <span>Why this speed?</span>
      </button>
      {open && <dialog className="safety-dialog explanation" ref={showExplanation} onClose={()=>setOpen(false)} aria-label="Why this speed?">
        <h2>Why this speed?</h2>
        <Explanation result={advisory.result}/>
        <p>Uncalibrated prototype. Evidence counts describe data availability. They cannot establish safe driving speeds. Follow posted signs.</p>
        <form method="dialog"><button>Close</button></form>
      </dialog>}
    </dd>
  </div>
}

export function AdvisoryMessage({advisory}:{advisory:Advisory}) {
  const {result,state} = advisory
  const label = state === 'above' ? 'Above advisory' : state === 'approaching' ? 'Near advisory' : 'Below advisory'
  return <div className="advisory-message" data-advisory={state} role="status">
    {result ? <><strong>{label}</strong><span className="truncate">{reason(result)}</span></> : 'Advisory speed unavailable'}
  </div>
}

const examples = ['Paved road','Narrow rural road','Unpaved road','Wet road','Poor visibility','Missing mapped speed limit','Insufficient road information']
function showExplanation(dialog:HTMLDialogElement|null) {
  dialog?.showModal()
}

function Example() {
  const [index,setIndex] = useState(0)
  const timestamp = Date.UTC(2026,0,1,6)
  const tags:Record<string,string> = index === 6 ? {highway:'secondary'} : {
    highway:index === 1 ? 'unclassified' : 'secondary', width:index === 1 ? '3' : '7',
    lanes:index === 1 ? '1' : '2', surface:index === 2 ? 'gravel' : 'asphalt', smoothness:'good',
  }
  const reports:Reports = index === 3 ? {moisture:{value:'Wet',time:timestamp}} :
    index === 4 ? {visibility:{value:'Poor',time:timestamp}} : {}
  const result = recommend({
    match:{road:{tags:{...tags},id:0,geometry:[]},direction:'forward',confidence:'high',segment:[]},
    limit:index >= 5 ? {reason:'missing',kmh:null} : {reason:'mapped',kmh:60},
    speed:{status:'native',valid:true,rawKmh:50,filteredKmh:50,confidence:'high',source:'native',timestamp},
  },reports,timestamp)
  return <div className="example">
    <strong>Synthetic demo only · No demo alerts</strong>
    <label>Example<select value={index} onChange={e=>setIndex(Number(e.target.value))}>
      {examples.map((name,i)=><option key={name} value={i}>{name}</option>)}
    </select></label>
    <Explanation result={result} synthetic/>
  </div>
}

export function RoadConditions({advisory}:{advisory:Advisory}) {
  const [demo,setDemo] = useState(false)
  const labels = {moisture:'Road moisture',weather:'Weather condition',visibility:'Visibility'}
  return <details className="alert-settings conditions">
    <summary>Road Conditions <ChevronDown size={16}/></summary>
    <div className="alert-prefs">
      <small>Manual reports only. Set while parked. Changes apply immediately and expire individually after {rules.reportMs/60000} minutes. GPS and time do not detect weather or visibility.</small>
      {fields.map(field=><label key={field}>{labels[field]}
        <select value={advisory.reports[field]?.value ?? 'Unknown'} onChange={e=>advisory.report(field,e.target.value)}>
          {options[field].map(value=><option key={value}>{value}</option>)}
        </select>
      </label>)}
      <div className="alert-tests">
        <button onClick={advisory.reset}>Reset reports</button>
        <button aria-expanded={demo} onClick={()=>setDemo(!demo)}>{demo ? 'End demo' : 'Advisory demo'}</button>
      </div>
      {demo && <Example/>}
    </div>
  </details>
}
