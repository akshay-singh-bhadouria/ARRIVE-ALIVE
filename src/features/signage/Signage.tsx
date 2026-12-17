import {useState} from 'react'
import {ChevronDown,ChevronRight} from 'lucide-react'
import type {Signage} from './useSignage'
import type {Sign} from './engine'
import {labels} from './tags'
import {examples,simulate} from './demo'
import {SignIcon} from './SignIcon'
import './signage.css'

function name(sign:Sign){
  if (sign.kind==='lower') return 'Mapped limit ↓ '+Number(sign.limit!.toFixed(1))+' km/h'
  return labels[sign.kind][0]+(sign.limit?' · '+Number(sign.limit.toFixed(1))+' km/h':'')
}
function message(s:Sign){
  if(s.kind==='lower') return 'Lower limit ahead'
  if(s.kind==='speed') return 'Check posted limit'
  if(s.source==='Mapped sign') return 'Check physical signs'
  return s.active?'Proceed cautiously':'Ahead on route'
}

function SignRow({sign}:{sign:Sign}){
  return <span className="sign-row" data-active={sign.active}>
    <SignIcon item={sign}/>
    <span><strong>{name(sign)}</strong>
      <small>{sign.source} · {sign.confidence} · {message(sign)}</small>
    </span>
    <b>{Math.round(sign.metres)} m</b>
  </span>
}

function show(node:HTMLDialogElement|null){ node?.showModal() }
export function UpcomingSigns({signage}:{signage:Signage}){
  const [open,setOpen]=useState(false)
  const [first]=signage.signs
  if (!first) return null
  return <div className="upcoming-signs">
    <button aria-label="Upcoming road signs" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <SignRow sign={first}/><ChevronRight size={14}/>
    </button>
    {open && <dialog className="safety-dialog explanation sign-details" aria-label="Upcoming road signs" ref={show} onClose={()=>setOpen(false)}>
      <h2>Upcoming road signs</h2>
      <p>Matched route · OSM lookup {new Date(signage.retrieved).toLocaleTimeString()}. Mapping dates and physical sign condition are unknown. Follow posted signs.</p>
      {signage.signs.map(s=><section key={s.id+s.kind}>
        <SignRow sign={s}/>
        <p>OSM {s.id} · {s.tag}<br/>
          On the connected route, {s.direction} along the mapped way · ~{Math.round(s.seconds)} s ahead<br/>
          Near {s.point[1].toFixed(4)}, {s.point[0].toFixed(4)} · {s.confidence} match confidence · {s.priority} priority</p>
      </section>)}
      <form method="dialog"><button>Close</button></form>
    </dialog>}
  </div>
}

const choices={monitor:'Digital signage monitoring',voice:'Advance signage voice warnings',
  information:'Show informational signs',changes:'Upcoming speed-limit changes'}

function Demo(){
  const [index,setIndex]=useState(0)
  const [speed,setSpeed]=useState(60)
  const [position,setPosition]=useState(0)
  const result=simulate(index,position,speed)
  return <div className="alert-prefs sign-demo">
    <small>Synthetic route only. No device alerts or live observations.</small>
    <label>Sign scenario<select value={index} onChange={e=>{setIndex(Number(e.target.value));setPosition(0)}}>
      {examples.map((name,i)=><option key={name} value={i}>{name}</option>)}
    </select></label>
    <label>Speed · {speed} km/h<input type="range" min={10} max={110} value={speed} onChange={e=>setSpeed(Number(e.target.value))}/></label>
    <label>Travel · {position} m<input type="range" min={0} max={390} value={position} onChange={e=>setPosition(Number(e.target.value))}/></label>
    {!result?'Road data unavailable':result.signs.length?result.signs.map(s=><div key={s.id+s.kind}>
      <SignRow sign={s}/><small>{s.active?'Warning window':'Preview'} · {s.priority} priority · lead {Math.round(s.lead)} m</small>
    </div>):index===7?'Opposite carriageway excluded':'No mapped features remaining'}
  </div>
}

export function SignSettings({signage}:{signage:Signage}){
  const [demo,setDemo]=useState(false)
  return <details className="alert-settings digital-signs">
    <summary>Digital signage <ChevronDown size={16}/></summary>
    <div className="alert-prefs">
      <strong>{signage.status}</strong>
      <small>Uses the same road lookup. Coverage is incomplete. Follow physical signs. Global voice, vibration and mute settings apply.</small>
      {(Object.keys(choices) as (keyof typeof choices)[]).map(field=><label key={field}>
        {choices[field]}<input type="checkbox" role="switch" checked={signage.prefs[field]}
          onChange={()=>signage.toggle(field)}/>
      </label>)}
      <div className="alert-tests"><button aria-expanded={demo} onClick={()=>setDemo(!demo)}>{demo?'End signage demo':'Signage demo'}</button></div>
      {demo && <Demo/>}
    </div>
  </details>
}
