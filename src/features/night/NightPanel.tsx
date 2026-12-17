import {useState} from 'react'
import {ChevronDown,ChevronRight,Moon,Sun,Sunrise} from 'lucide-react'
import {themes,type Night} from './useNight'
import {examples,preset,simulate} from './demo'
import {nightRules,type Assessment} from './assessment'
import {evidence} from './lighting'
import './night.css'

function clock(t:number|null) {
  return t===null?'—':new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
}
function nextChange(result:Assessment){
  const change=result.changes[0]
  return change?change.state.replace('Mapped ','').replace('Conditional / limited','limited')+' ~'+Math.round(change.metres)+' m':null
}
function Explanation({night:n}:{night:Night}){
  const {sun}=n
  return <>
    <h2>Night Safety Assist</h2>
    <p><strong>{n.status}</strong><br/>{n.reasons.join(' · ')||'No additional caution inferred from available data.'}</p>
    <p><strong>Astronomical estimate · {sun.phase}</strong><br/>
      Solar elevation {sun.elevation===null?'—':sun.elevation.toFixed(1)+'°'} · {new Date(sun.timestamp).toLocaleString()}<br/>
      Civil dawn {clock(sun.dawn)} · Sunrise {clock(sun.sunrise)}<br/>
      Sunset {clock(sun.sunset)} · Civil dusk {clock(sun.dusk)}<br/>Device time zone · {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
    <p><strong>Mapped lighting · {n.current}</strong><br/>
      {n.road?evidence(n.road):'No reliable road match'}<br/>
      Road lookup {clock(n.retrieved)} · GPS {clock(n.timestamp)}</p>
    {n.changes.slice(0,4).map(c=><p key={c.road.id+'-'+c.metres}>{c.from} → {c.state} · ~{Math.round(c.metres)} m ahead<br/>{evidence(c.road)}</p>)}
    <p><strong>Reported conditions</strong><br/>Visibility {n.visibility} · Weather {n.weather}</p>
    {n.cap!==null && <p>Prototype curve advisory {n.cap} km/h. Uses the existing curve estimate and applicable caps. No additional night multiplier.</p>}
    <p>Model {nightRules.version} · {n.confidence} confidence<br/>
      {n.completeness}/4 inputs available across sun, lighting, visibility report and route coverage. This count describes data availability only.</p>
    <p>Actual visibility, lamp operation and brightness are unknown. Caution levels and advance distances are unvalidated.</p>
  </>
}

function show(node:HTMLDialogElement|null){node?.showModal()}
export function NightPanel({night:n}:{night:Night}){
  const [open,setOpen]=useState(false)
  const Icon=n.sun.phase==='Daylight'?Sun:n.sun.phase==='Night'?Moon:Sunrise
  const overlay=n.prefs.overlay && n.lines.length>0
  const next=nextChange(n)
  const reason=n.reasons.find(s=>!s.startsWith('Mapped unlit road in'))
  const summary=n.cap!==null?'Curve advisory '+n.cap+' km/h':reason??n.status
  return <div className="night-row" data-caution={n.reasons.length>0}>
    <button aria-label="Night Safety Assist" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Icon size={17}/>
      <span className="night-copy">
        <strong>{n.sun.phase} · {n.current==='Unknown'?'Lighting unknown':n.current}{next?' → '+next:''}</strong>
        <span>{summary} · Visibility {n.visibility}</span>
      </span>
      <ChevronRight size={14}/>
    </button>
    {open && <dialog ref={show} className="safety-dialog explanation" aria-label="Night Safety Assist" onClose={()=>setOpen(false)}>
      <Explanation night={n}/>
      {overlay && <span className="light-key">Mapped unlit</span>}
      <form method="dialog"><button>Close</button></form>
    </dialog>}
  </div>
}

const toggles={monitor:'Night safety monitoring',voice:'Night-specific voice warnings',overlay:'Road lighting overlay'}
export function NightSettings({night}:{night:Night}){
  const [demo,setDemo]=useState(false)
  return <details className="alert-settings night-settings">
    <summary>Night Safety Assist <ChevronDown size={16}/></summary>
    <div className="alert-prefs">
      <small>Uses GPS and existing road data when enabled. Set visibility under Road Conditions. Map appearance is independent.</small>
      <label>Map theme<select aria-label="Map theme" value={night.prefs.theme} onChange={e=>night.change({theme:themes[e.target.selectedIndex]})}>
        {themes.map(t=><option key={t}>{t}</option>)}
      </select></label>
      {(Object.keys(toggles) as (keyof typeof toggles)[]).map(key=><label key={key}>{toggles[key]}
        <input type="checkbox" role="switch" checked={night.prefs[key]} onChange={()=>night.change({[key]:!night.prefs[key]})}/>
      </label>)}
      <span className="light-key">Mapped unlit · Unknown lighting stays neutral</span>
      <div className="alert-tests"><button aria-expanded={demo} onClick={()=>setDemo(!demo)}>{demo?'End night demo':'Night demo'}</button></div>
      {demo && <Demo/>}
    </div>
  </details>
}

function Demo(){
  const [config,set]=useState(()=>preset(0))
  const n=simulate(config)
  const {time,position,speed}=config
  return <div className="night-demo">
    <small>Synthetic · Delhi, 21 Dec 2026 IST · No device alerts</small>
    <label>Night scenario<select value={config.index} onChange={e=>set(preset(Number(e.target.value)))}>
      {examples.map((v,i)=><option key={i} value={i}>{v}</option>)}
    </select></label>
    <label>Time · {String(Math.floor(time/60)).padStart(2,'0')}:{String(time%60).padStart(2,'0')}
      <input type="range" min={0} max={1439} value={time} onChange={e=>set({...config,time:+e.target.value})}/></label>
    <label>Speed · {speed} km/h<input type="range" min={10} max={120} value={speed} onChange={e=>set({...config,speed:+e.target.value})}/></label>
    <label>Travel · {position} m<input type="range" min={0} max={290} value={position} onChange={e=>set({...config,position:+e.target.value})}/></label>
    <label>Simulated lighting<select value={config.lit} onChange={e=>set({...config,lit:e.target.value})}>
      {['yes','no','limited','unknown'].map(v=><option key={v}>{v}</option>)}
    </select></label>
    <label>Simulated visibility<select value={config.visibility} onChange={e=>set({...config,visibility:e.target.value})}>
      {['Unknown','Normal','Poor'].map(v=><option key={v}>{v}</option>)}
    </select></label>
    <div className="night-preview" data-day={n.day}>
      <strong>{n.sun.phase} · {n.current}</strong><br/>
      Auto preview · {n.day?'Day':'Night'} theme<br/>
      {n.status} · {nextChange(n)??'No transition shown'}<br/>
      {n.reasons.join(' · ')} {n.warning?'· Advance warning':''}
    </div>
  </div>
}
