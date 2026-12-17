import {useEffect,useState,useRef,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Marker,type Map,type MapMouseEvent} from 'maplibre-gl'
import type {Hazards} from './useHazards'
import {types} from './model'
import {HazardIcon} from './Icons'

export function Pin({map,lat,lon,children}:{map:Map;lat:number;lon:number;children:ReactNode}){
  const [node]=useState(()=>document.createElement('div'))
  useEffect(()=>{
    const marker=new Marker({element:node,anchor:'bottom'}).setLngLat([lon,lat]).addTo(map)
    return ()=>{marker.remove()}
  },[map,node,lat,lon])
  return createPortal(<span className="haz-marker">{children}</span>,node)
}
export function HazardLayer({map,h,suspend,day}:{map:Map;h:Hazards;suspend:()=>void;day:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const picking=h.mode==='pick'
  const p=h.prediction,r=p.report
  const a=h.animals
  const animal=a.metres!==undefined || (h.prefs.context && a.context.length>0)
  useEffect(()=>{
    if(picking)suspend()
  },[picking,suspend])
  useEffect(()=>{
    if(!picking)return
    const pin=({lngLat}:MapMouseEvent)=>h.pick(lngLat.lat,lngLat.wrap().lng)
    map.on('click',pin)
    return ()=>{map.off('click',pin)}
  },[map,picking,h])
  if(picking)return <aside className="haz-banner pick-hazard">
    {h.canAct?'Tap the reported location':'Selection locked · Check movement'}
    <button onClick={()=>h.setMode('panel')}>Cancel</button></aside>
  if(!r&&!animal)return null
  return <>
    {h.prefs.overlay && <>
      {h.assessment.active.filter(({report})=>!report.duplicateGroup||!h.assessment.active.some(v=>v.report.id===report.duplicateGroup)).slice(0,8).map(({report,age})=>
        <Pin key={report.id} map={map} lat={report.latitude} lon={report.longitude}>
          <HazardIcon category={report.category}/>{report.source==='local'?'Local':'Unverified'} · {Math.floor(age/60000)}m ago
        </Pin>)}
      {a.crossings.filter(c=>c.point).slice(0,5).map(c=><Pin key={c.key} map={map} lon={c.point![0]} lat={c.point![1]}>
        <HazardIcon category="animal"/>OSM warning</Pin>)}
    </>}
    <button className="haz-banner haz-telemetry" data-day={day} aria-label="Route caution details" onClick={()=>dialog.current?.showModal()}>
      <HazardIcon category={r?.category??'animal'}/>
      <span>{r && <><b>{types[r.category][0]} · {Math.round(p.metres!)} m · ~{Math.ceil(p.seconds!)} s</b>
        <small>{p.status} · {r.severity} severity</small>
        <small>{r.source==='local'?'Local, self-reported':'Imported, unverified'} · {Math.floor(p.age!/60000)} min ago · {p.confidence} location confidence</small>
        {['animal','pedestrians'].includes(r.category)&&<small>May no longer be present.</small>}</>}
        {animal && <><b>Animal Crossing Assist {a.metres!==undefined && '· '+Math.round(a.metres)+' m'}</b>
          <small>{a.source}{a.report && ' · '+Math.floor(a.report.age/60000)+' min ago'} · Presence unknown</small>
          {!r && <small>{a.status}</small>}
          {h.prefs.context && <small>{a.context.join(' · ')}</small>}</>}
      </span>
    </button>
    <dialog ref={dialog} className="safety-dialog hazard-dialog" aria-label="Route caution details">
      <div className="haz-head"><h2>Route cautions</h2><button onClick={()=>dialog.current?.close()}>Close</button></div>
      <strong>Local reports — this device only.</strong>
      <p>Stay alert and adjust to conditions. Reports do not set speed limits or advisory speeds.</p>
      {h.assessment.active.map(({report:item,metres,confidence})=><article key={item.id}>
        <b>{types[item.category][0]} · {Math.round(metres)} m ahead · {item.severity} severity</b>
        <p>{item.source} · {item.verification} · {item.description||'No description'}<br/>
          Observed {new Date(item.observed).toLocaleString()}<br/>Expires {new Date(item.expires).toLocaleString()}<br/>
          {item.roadName} · Matched OSM way {item.roadId} · {item.direction} · {confidence} geographic confidence · {item.accuracy===null?'Manual pin':'GPS ±'+item.accuracy+' m'}</p>
      </article>)}
      <small>{h.assessment.coverage}</small>
      <h3>Animal Crossing Assist {a.metres!==undefined && '· '+Math.round(a.metres)+' m'}</h3>
      <p>{a.status} · {a.source} · {a.conditions.phase} · {a.light} · Reported visibility {a.conditions.visibility}<br/>
        {a.context.join(' · ')} {a.feature && 'OSM way '+a.feature.roadId}</p>
      <strong>Actual animal presence: Unknown</strong><p>{a.limitations}</p>
    </dialog>
  </>
}

