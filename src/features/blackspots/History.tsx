import {useState} from 'react'
import {ChevronDown,ChevronRight,History} from 'lucide-react'
import type {Blackspots} from './useBlackspots'
import type {Dataset,RecordData} from './import'
import {demo,examples} from './demo'
import './history.css'

const titles={official:'Official historical blackspot',cluster:'Documented historical cluster',
  rectified:'Rectified historical location',unverified:'Unverified import',synthetic:'Synthetic example'}

function RecordDetails({record:r}:{record:RecordData}){
  return <div className="history-details">
    <strong>{r.name} · {titles[r.designation]}</strong>
    <p>{r.id} · {r.road} · {r.district}, {r.state}<br/>
      {r.chainage && <>Chainage {r.chainage}<br/></>}
      {r.lengthM!==null && <>Reported length {r.lengthM} m<br/></>}
      Reporting period {r.period??'unknown'} · Rectification {r.rectification}</p>
    <p>Accidents {r.accidents??'—'} · Fatalities {r.fatalities??'—'} · Injuries {r.injuries??'—'}<br/>
      A dash indicates an unavailable count.</p>
    <p>Geometry {r.geometry?.type??'unresolved'} · {r.designation==='unverified'?'Claimed accuracy ':'Accuracy '}{r.accuracy} {r.accuracyM!==null?'±'+r.accuracyM+' m':''} · Direction {r.direction}</p>
    <p>{r.authority} · {r.version}<br/>Published {r.published??'unknown'} · Verified {r.verifiedOn??'never'}<br/>
      <a href={r.sourceUrl} rel="noopener noreferrer" target="_blank">Original source · {new URL(r.sourceUrl).hostname}</a>
      {r.page!==null && ' · p. '+r.page}</p>
    <small>Historical records cannot establish current conditions or crash probability.</small>
  </div>
}

function DatasetInfo({data}:{data:Dataset}){
  const [index,set]=useState(0)
  const records=data.records
  const list=(key:'authority'|'version'|'state'|'period'|'published')=>{
    const values=Array.from(new Set(records.map(r=>r[key]??'unknown')))
    return values.slice(0,4).join(', ')+(values.length>4?' and '+(values.length-4)+' more':'')||'—'
  }
  return <>
    <p><strong>{data.name}</strong><br/>{records.length} schema-valid · {data.errors.length} invalid · {data.unresolved} geographically unresolved<br/>
      Authority {list('authority')} · Version {list('version')}<br/>
      Period {list('period')} · Published {list('published')}<br/>
      Regions in file {list('state')}<br/>
      {data.review?'Reviewed '+data.review.verifiedOn+' · Coverage limited to reviewed ways. Other regions unavailable.':'No verified regional coverage. File metadata is self-reported.'}</p>
    {data.errors.length>0 && <details><summary>Validation errors</summary>
      {data.errors.slice(0,10).map(e=><small key={e}>{e}</small>)}</details>}
    {records.length>0 && <details><summary>Inspect records</summary>
      <label>Record number<input type="number" min="1" max={records.length} value={index+1}
        onChange={e=>set(Math.max(0,Math.min(records.length-1,Math.floor(+e.target.value)-1)))}/></label>
      <RecordDetails record={records[index]}/>
    </details>}
  </>
}

function Demo(){
  const [index,setIndex]=useState(0)
  const [speed,setSpeed]=useState(55)
  const [pos,setPos]=useState(80)
  const {assessment,prediction:p}=demo(index,pos,speed)
  return <div className="history-demo">
    <strong>Synthetic only · No live alerts</strong>
    <label>Example track<select aria-label="Blackspot scenario" value={index} onChange={e=>{
      const i=+e.target.value
      setIndex(i);setPos(i===1?240:i===2?315:80)
    }}>{examples.map((v,i)=><option key={i} value={i}>{v}</option>)}</select></label>
    <label>Speed · {speed} km/h<input type="range" min={10} max={120} value={speed} onChange={e=>setSpeed(+e.target.value)}/></label>
    <label>Travel · {pos} m<input type="range" min={0} max={490} value={pos} onChange={e=>setPos(+e.target.value)}/></label>
    <svg viewBox="0 0 520 58" aria-label="Synthetic demonstration track">
      <path d="M10 30H510" stroke="var(--line)" strokeWidth="9"/>
      {assessment.hits.map(h=><g key={h.record.id} fill={index===7?'#899593':'#8ad3ed'}>
        {h.exit>h.entry && <path d={'M'+(h.entry+10)+' 30H'+(h.exit+10)} stroke="currentColor" strokeDasharray="9 5" strokeWidth="6"/>}
        <rect x={h.entry+2} y={22} width={16} height={16} transform={'rotate(45 '+(h.entry+10)+' 30)'}/>
        <text x={h.entry+10} y="14" textAnchor="middle" fontSize="15">{h.record.id}</text>
      </g>)}
      <path transform={'translate('+pos+' 0)'} d="M2 19 24 30 2 41Z" fill="var(--accent)"/>
    </svg>
    <p>{p.hit?.record.name} · {p.status} {p.metres!==undefined && '· '+Math.round(p.metres)+' m · ~'+Math.round(p.seconds!)+' s'}<br/>
      {index===4?'Synthetic sharp curve · Shared warning':index===5?'Synthetic night · Unlit road':index===6?'Parallel road excluded':
        index===7?'Rectified · Silent':index===8?'Approximate record excluded':p.lead?'Warning lead ~'+Math.round(p.lead)+' m':''}</p>
  </div>
}

const choices={monitor:'Blackspot monitoring',voice:'Blackspot voice warnings',overlay:'Blackspot map overlay',rectified:'Show rectified locations'}
export function HistorySettings({history:h}:{history:Blackspots}){
  const [show,set]=useState(false)
  return <details className="alert-settings history-settings">
    <summary>Accident blackspots <ChevronDown size={16}/></summary>
    <div className="alert-prefs">
      <strong>{h.prediction.status}</strong>
      <small>No verified dataset bundled. No live coverage for Jabalpur or other regions without a reviewed file. Missing data does not imply lower risk.</small>
      {!h.dataset && <small>Dataset unavailable · 0 validated · 0 invalid · 0 unresolved</small>}
      {(Object.keys(choices) as (keyof typeof choices)[]).map(key=><label key={key}>{choices[key]}
        <input type="checkbox" role="switch" checked={h.prefs[key]} onChange={()=>h.toggle(key)}/>
      </label>)}
      <small>Authorised CSV, JSON or GeoJSON · 5 MiB maximum. Stays in this tab. Only reviewed files can activate warnings.</small>
      <input type="file" aria-label="Import blackspot dataset" accept=".csv,.json,.geojson" onChange={e=>{
        const file=e.target.files?.[0]
        if(file)void h.read(file)
        e.target.value=''
      }}/>
      <small role="status">{h.note}</small>
      {h.dataset && <DatasetInfo data={h.dataset}/>}
      <div className="alert-tests">
        {h.dataset && <button onClick={()=>void h.read()}>Clear file</button>}
        <button aria-expanded={show} onClick={()=>set(!show)}>{show?'End blackspot demo':'Blackspot demo'}</button>
      </div>
      {show && <Demo/>}
    </div>
  </details>
}

function showModal(node:HTMLDialogElement|null){node?.showModal()}

export function HistoryPanel({history:h}:{history:Blackspots}){
  const [open,set]=useState(false)
  const p=h.prediction,r=p.hit?.record
  if(!h.dataset || !h.prefs.monitor)return null
  return <div className="history-row" data-active={!!r && r.rectification!=='rectified'}>
    <button aria-label="Accident blackspot details" aria-haspopup="dialog" onClick={()=>set(true)}>
      <History size={16}/><span><strong>{r?.name??'Accident blackspots'} {r && '· '+Math.round(p.metres!)+' m · ~'+Math.round(p.seconds!)+' s'}</strong>
        <small>{p.status}{r?' · '+(r.rectification==='rectified'?'Rectified':r.designation==='cluster'?'Cluster':'Blackspot')+' · '+r.authority:''}</small></span><ChevronRight size={14}/>
    </button>
    {open && <dialog className="safety-dialog explanation" ref={showModal} onClose={()=>set(false)} aria-label="Accident blackspot details">
      <h2>{p.status}</h2>
      {r?<><p>{Math.round(p.metres!)} m · ~{Math.round(p.seconds!)} s · {p.hit?.confidence} geographic confidence</p>
        <RecordDetails record={r}/>
        <p>{p.night?'Twilight or night · ':''}{p.overlap?'Other mapped caution nearby · ':''}
          {p.advisory!=null?'Independent road advisory '+p.advisory+' km/h':'Remain alert. No additional speed estimate.'}</p>
      </>:<p>Coverage requires reviewed data and a confirmed route position. Check Road Safety for dataset information.</p>}
      <form method="dialog"><button>Close</button></form>
    </dialog>}
  </div>
}
