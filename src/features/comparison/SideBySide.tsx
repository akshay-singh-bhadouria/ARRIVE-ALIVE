import {useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Columns2,FlaskConical,X} from 'lucide-react'
import {modes,recommend,type Mode} from './compare'
import type {Evidence} from './evidence'
import {scenarios,simulation} from './demo'
import {types} from '../hazards/model'
import './sideBySide.css'

function stamp(t:number){
  return new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
}
function length(m:number){
  return m===0?'0 m':m<1000?Math.round(m)+' m':(m/1000).toFixed(2)+' km'
}
function coverage(m:number,total:number){
  const p=m*100/total
  return (p>=99.999?'100':p>0&&p<1?'<1':Math.floor(p))+'%'
}
function Table({rows,selected,choose,demo=false}:{rows:Evidence[];selected?:number;choose?:(i:number)=>void;demo?:boolean}){
  const date=(t:number)=>demo?new Date(t+19800000).toISOString().slice(11,16)+' IST':stamp(t)
  const fields:[string,(r:Evidence)=>ReactNode][]=[
    ['Travel time',r=>Math.floor(r.route.seconds/60)+' min '+Math.floor(r.route.seconds%60)+' s'],
    ['Distance',r=>length(r.route.meters)],
    ['Arrival ≈',r=>date(r.departure+1000*r.route.seconds)],
    ['Light at travel',r=>r.phases.join(' / ')||'—'],
    ['Sharp incl. hairpins',r=>r.curves?.complete?r.curves.high+' · '+(100000*r.curves.high/r.route.meters).toFixed(1)+'/100 km':'—'],
    ['Hairpins',r=>r.curves?.complete?r.curves.hairpins:'—'],
    ['Curve geometry',r=>r.curves?coverage(r.curves.coverage,1)+' dense · '+(r.curves.complete?'usable':'limited'):'—'],
    ['Road match',r=>length(r.metres.matched)+' · '+coverage(r.metres.matched,r.route.meters)],
    ['Unassessed',r=>length(r.unknown)],
    ['Poor / unpaved',r=>r.metres.poor||r.metres.surface&&r.metres.rough?length(r.metres.poor):'—'],
    ['Surface / smoothness',r=>coverage(r.metres.surface,r.route.meters)+' / '+coverage(r.metres.rough,r.route.meters)],
    ['Narrow roads',r=>r.metres.narrow||r.metres.width&&r.metres.lanes?length(r.metres.narrow):'—'],
    ['Width / lanes',r=>coverage(r.metres.width,r.route.meters)+' / '+coverage(r.metres.lanes,r.route.meters)],
    ['Lit / unlit',r=>r.metres.lit+r.metres.unlit?length(r.metres.lit)+' / '+length(r.metres.unlit):'—'],
    ['Unlit in low light',r=>r.metres.lit+r.metres.unlit?length(r.metres.darkUnlit):'—'],
    ['Lighting coverage',r=>coverage(r.metres.lit+r.metres.unlit,r.route.meters)],
    ['Crossings / calming',r=>r.metres.matched&&!r.limited?r.crossings+' / '+r.calming:'—'],
    ['Historical records',r=>r.historical??'—'],
    ['Reviewed coverage',r=>r.version?r.version+' · '+coverage(r.metres.history,r.route.meters):'Unavailable'],
    ['Source review',r=>r.reviewed?[r.authority,r.reviewed].join(' · '):'—'],
    ['Active reports',r=>r.metres.matched&&!r.limited&&!r.storageError?r.reports.length+' matched':'—'],
    ['Reported evidence',r=>r.reports.map(v=>types[v.category][0]+' · '+v.verification+' · '+date(v.observed)).join(', ')||(r.expired?'Expired by passage':'—')],
    ['Animal warnings',r=>r.metres.matched&&!r.limited?r.animals+' mapped · '+(r.storageError?'—':r.reports.filter(v=>v.category==='animal').length)+' reported':'—'],
    ['Rural context',r=>r.contexts.join(', ')||'Unknown'],
    ['OSRM calculated',r=>date(r.route.calculatedAt)],
    ['OSM retrieved',r=>r.retrieved?date(r.retrieved):'—'],
    ['Reports checked',r=>r.storageError?'Storage unavailable':date(r.now)]
  ]
  return <>
    <div className="matrix-scroll" tabIndex={0} aria-label="Route comparison table">
      <table><thead><tr><th scope="col">Measure</th>{rows.map((_,i)=><th key={i} scope="col">
        {choose?<button aria-pressed={selected===i} onClick={()=>choose(i)}>Route {i+1} · {i===selected?'Selected':'Select'}</button>:'Synthetic '+(i+1)}
      </th>)}</tr></thead><tbody>
        {fields.map(([name,format])=><tr key={name}><th scope="row">{name}</th>
          {rows.map((row,i)=><td key={i}>{format(row)}</td>)}</tr>)}
      </tbody></table>
    </div>
    <p>— unavailable. Percentages measure distance coverage. Counts and lengths apply only to assessed sections. Sign and animal coverage is limited to matched roads. Report coverage is unknown.</p>
    <p>{demo?'All entries and source times are simulated.':'OSRM geometry · OpenStreetMap tags · reviewed historical imports · device reports. Times are approximate.'}</p>
  </>
}

function Demo(){
  const [index,setIndex]=useState(0)
  const [mode,setMode]=useState<Mode>('Safety-first')
  const [time,setTime]=useState('08:00')
  const [minutes,setMinutes]=useState(15)
  const [hour,min]=time.split(':').map(Number)
  const rows=simulation(index,hour*60+min)
  const result=recommend(rows,mode,minutes)
  return <>
    <div className="demo-controls">
      <label>Scenario<select value={index} onChange={e=>{
        const n=+e.target.value
        setIndex(n);setTime(n===2?'22:00':n===3?'06:00':'08:00')
      }}>{scenarios.map((s,i)=><option key={s} value={i}>{i+1}. {s}</option>)}</select></label>
      <label>Preference<select value={mode} onChange={e=>setMode(e.target.value as Mode)}>
        {modes.map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Departure · IST<input type="time" min="06:00" value={time} onChange={e=>{
        if(e.target.value>='06:00')setTime(e.target.value)
      }}/></label>
      {mode==='Balanced' && <label>Extra minutes<input type="number" min="0" max="999" value={minutes}
        onChange={e=>setMinutes(Math.max(0,Math.min(999,+e.target.value)))}/></label>}
    </div>
    <p>Simulation starts 15 Jan 2030 at 06:00 IST. No navigation or saved changes.</p>
    <p role="status">{rows.length>0 && <b>Synthetic {result.index+1} · </b>}{result.reason}</p>
    {rows.length>0 && <Table rows={rows} demo/>}
  </>
}

function open(el:HTMLDialogElement|null){el?.showModal()}
type Props={rows:Evidence[];selected:number;choose:(i:number)=>void}
export function SideBySide({live}:{live?:Props}){
  const [visible,set]=useState(false)
  const label=live?'Compare details':'Route demo'
  return <>
    <button className="matrix-trigger" onClick={()=>set(true)} aria-haspopup="dialog">
      {live?<Columns2 size={15}/>:<FlaskConical size={15}/>}{label}
    </button>
    {visible && createPortal(<dialog className="route-matrix" ref={open} aria-label={label}
      onCancel={()=>set(false)}>
      <div className="matrix-head"><h2>{live?'Route comparison':'Synthetic route demo'}</h2>
        <button aria-label="Close comparison" onClick={()=>set(false)}><X size={18}/></button></div>
      {live?<Table {...live} choose={i=>{live.choose(i);set(false)}}/>:<Demo/>}
    </dialog>,document.body)}
  </>
}

