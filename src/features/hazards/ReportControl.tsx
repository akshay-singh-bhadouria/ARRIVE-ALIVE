import {AssistSettings} from './AssistSettings'
import {serializeReports} from './model'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {TriangleAlert,X,MapPin,LocateFixed} from 'lucide-react'
import {HazardIcon} from './Icons'
import {categories,duplicate,lifetime,maxBytes,parseReports,state,types,validate,type Category,type Report} from './model'
import type {Hazards} from './useHazards'
import './hazards.css'

const when=(time:number)=>new Date(time).toLocaleString()
const localTime=(time:number)=>new Date(time-new Date(time).getTimezoneOffset()*60000).toISOString().slice(0,16)
type Review={action:'save'|'reset'|'remove';items:Report[];previous?:Report;title:string}
function summary(r:Report){
  return types[r.category][0]+' · '+r.severity+' · '+(r.roadName||r.latitude.toFixed(5)+', '+r.longitude.toFixed(5))
}

export function ReportControl({h}:{h:Hazards}){
  const [tab,setTab]=useState<'new'|'manage'|'assist'>('new')
  const [editing,edit]=useState<Report>()
  const [category,select]=useState<Category>('pothole')
  const [direction,orient]=useState<Report['direction']>('unknown')
  const [severity,rate]=useState<Report['severity']>('moderate')
  const [description,describe]=useState('')
  const [observed,observe]=useState('')
  const [review,confirm]=useState<Review>()
  const [ack,setAck]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    if(h.mode==='panel'){
      dialog.current?.showModal()
      dialog.current?.scrollTo(0,0)
    }
  },[h.mode,review,tab,h.notice])
  const locked=h.busy||!h.canAct
  const place=h.place
  function draft(r?:Report){
    edit(r);select(r?.category??'pothole');orient(r?.direction??'unknown');rate(r?.severity??'moderate')
    describe(r?.description??'');observe(r?localTime(r.observed):localTime(Date.now()))
    h.setPlace(r??null)
  }
  function close(){
    if(h.busy)return
    confirm(undefined);setAck(false);setTab('new');h.close();edit(undefined)
  }
  function prepare(){
    if(!place||locked)return
    const now=Date.now()
    try{
      const seen=editing && observed===localTime(editing.observed)?editing.observed:new Date(observed).getTime()
      if(seen>now || !Number.isFinite(seen))throw Error('Enter a valid observation time up to now.')
      if(seen+lifetime(category)<=now)throw Error('Observation already expired. Reconfirm only if seen again.')
      const r=validate({...place,id:editing?.id??crypto.getRandomValues(new Uint32Array(4)).join('-'),schemaVersion:1,category,severity,direction,
        description:description.trim()||null,observed:seen,created:editing?.created??now,updated:now,
        expires:seen+lifetime(category),status:'active',source:'local',verification:'self-reported',duplicateGroup:null},now)
      h.setNotice('')
      confirm({action:'save',items:[r],previous:editing,title:editing?'Save edits?':'Save local report?'})
    }catch(e){h.setNotice((e as Error).message)}
  }
  async function fileImport(file:File){
    try{
      if(file.size>maxBytes)throw Error('Maximum file size is 2 MiB')
      const items=parseReports(await file.text(),h.records,Date.now())
      confirm({action:'save',items,title:'Import '+items.length+' unverified report(s)?'})
    }catch(e){h.setNotice('Import failed. '+(e as Error).message)}
  }
  function download(geo=false){
    if(locked)return
    let payload:string
    try{payload=serializeReports(h.records,geo)}catch(e){h.setNotice((e as Error).message);return}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}))
    link.download='arrive-alive-hazards.'+(geo?'geojson':'json')
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),2000)
  }
  async function commit(){
    if(!review||locked)return
    if(await h.apply(review.action,review.items,review.previous)){
      confirm(undefined);draft();setTab('manage')
    }
  }
  const duplicates=review?.items.filter((item,i)=>item.status==='active' &&
    [...h.records,...review.items.slice(0,i)].some(other=>other.status==='active'&&duplicate(item,other)))??[]
  const permission=!h.passenger && !h.canAct
  return <>
    <button className="report-control" aria-label="Report Hazard" aria-haspopup="dialog"
      onClick={()=>{draft();h.setMode('panel')}}><TriangleAlert size={17}/>Report Hazard</button>
    {h.mode==='panel' && createPortal(<dialog ref={dialog} aria-label="Report Hazard" className="safety-dialog hazard-dialog"
      onCancel={e=>{e.preventDefault();close()}}>
      <div className="haz-head"><h2>Report Hazard</h2><button aria-label="Close reports" onClick={close}><X size={18}/></button></div>
      <strong>Local reports — this device only.</strong>
      <p>Report only when safely parked or as a passenger. GPS cannot prove you are parked.</p>
      {permission && <p className="haz-amber">Driver reporting locked · Movement detected or reliable stationary speed unavailable.</p>}
      {h.passenger?<button className="haz-secondary" onClick={()=>{h.setPassenger(false);setAck(false)}}>Leave passenger mode</button>:
      <div className="passenger"><label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> I am a passenger and I am not driving</label>
        {ack && <button onClick={()=>h.setPassenger(true)}>Confirm passenger mode</button>}</div>}
      {h.error && <p role="alert">{h.error}</p>}
      {h.notice && <p role="status" className="haz-note">{h.notice}</p>}
      {!review && <div className="haz-tabs">
        <button aria-pressed={tab==='new'} onClick={()=>{draft();setTab('new');h.setNotice('')}}>New report</button>
        <button aria-pressed={tab==='manage'} onClick={()=>{setTab('manage');h.setNotice('')}}>Manage ({h.records.length})</button>
        <button aria-pressed={tab==='assist'} onClick={()=>{setTab('assist');h.setNotice('')}}>Assist</button>
      </div>}
      {review?<section className="haz-review">
        <h3>{review.title}</h3>
        {duplicates.length>0 && <p className="haz-amber">Potential duplicate · {duplicates.length} similar report(s). Saving keeps separate records without adding confirmations.</p>}
        <div className="haz-preview">{review.items.map(r=><p key={r.id}>{r.source==='synthetic'?'Synthetic demo · ':''}{summary(r)} · {r.direction}<br/>
          Observed {when(r.observed)} · Expires {when(r.expires)}<br/>{r.description}
          {duplicates.includes(r) && <b> · Possible duplicate</b>}</p>)}
          {h.records.filter(r=>r.status==='active' && duplicates.some(d=>duplicate(d,r))).map(r=>
            <p key={r.id}>Existing · {summary(r)} · {r.direction} · {when(r.observed)}<br/>{r.description}</p>)}</div>
        <div className="haz-actions"><button onClick={()=>{confirm(undefined);h.setNotice('')}} disabled={h.busy}>Back</button>
          <button disabled={locked} onClick={commit}>Confirm {review.action==='save'?'save':review.action}</button></div>
      </section>:tab==='new'?<fieldset disabled={locked} className="haz-form">
        <legend>{editing?'Edit report':'What did you observe?'}</legend>
        <div className="haz-grid">{categories.map(c=><button key={c} aria-pressed={category===c} onClick={()=>select(c)}>
          <HazardIcon category={c}/>{types[c][0]}</button>)}</div>
        <div className="haz-actions">
          <button disabled={!h.gpsReady} onClick={h.selectGps}><LocateFixed size={16}/>Current GPS</button>
          <button onClick={()=>{h.setMode('pick');h.setNotice('')}}><MapPin size={16}/>Pick on map</button>
        </div>
        <small>{place?<>{place.roadName||(place.roadId?'OSM way '+place.roadId:'Road unknown')} · {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)} · {place.accuracy===null?'Manual pin · accuracy unknown':'GPS ±'+Math.ceil(place.accuracy)+' m'}
          {!place.roadId && ' · No road match. Information only.'}</>:'Select a location. Use the map location control to start GPS.'}</small>
        <label>Applies to<select value={direction} onChange={e=>orient(e.target.value as Report['direction'])}>
          <option value="unknown">Unknown · no warning</option><option value="both">Both directions</option>
          <option value="forward">OSM way forward</option><option value="backward">OSM way backward</option>
        </select></label>
        <label>Severity<select value={severity} onChange={e=>rate(e.target.value as Report['severity'])}>
          {['low','moderate','high'].map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Observed<input type="datetime-local" value={observed} max={localTime(Date.now())} onChange={e=>observe(e.target.value)}/></label>
        <input aria-label="Description" maxLength={140} placeholder="Optional note · no personal details" value={description} onChange={e=>describe(e.target.value)}/>
        <div className="haz-actions"><button onClick={close}>Cancel</button>
          <button disabled={!place} onClick={prepare}>{editing?'Review edits':'Submit report'}</button></div>
      </fieldset>:tab==='assist'?<AssistSettings h={h}/>:<section className="haz-list">
        <h3>My Reports · {h.records.filter(r=>r.status==='active').length} active · {h.records.filter(r=>r.status==='expired').length} expired</h3>
        <p>{h.prediction.status}. Warnings require Road Safety monitoring, a selected route, a matched road and a known direction. Reports can be outdated. Expiry does not establish that a road is clear.</p>
        <div className="haz-actions"><label className="haz-file">Import JSON / GeoJSON<input type="file" aria-label="Import JSON or GeoJSON" accept=".json,.geojson" disabled={locked}
          onChange={e=>{const file=e.target.files?.[0];if(file)void fileImport(file);e.target.value=''}}/></label>
          <button disabled={locked || !h.records.length} onClick={()=>download()}>Export JSON</button>
          <button disabled={locked || !h.records.length} onClick={()=>download(true)}>Export GeoJSON</button></div>
        <small>Export includes report locations and notes. No account or device sync.</small>
        {h.records.map(r=><article key={r.id}>
          <strong>{summary(r)}</strong>
          <p>{r.source==='synthetic'?'Synthetic demo · excluded':r.source==='local'?'Self-reported':'Imported · unverified'} · {state(r,Date.now())} · {r.direction}{r.duplicateGroup?' · Possible duplicate':''}<br/>
            Observed {when(r.observed)}<br/>Expires {when(r.expires)}<br/>{r.description}</p>
          <fieldset disabled={locked} className="haz-actions">
            {r.source==='local' && <>
              {r.status==='active' && <button onClick={()=>{draft(r);setTab('new')}}>Edit</button>}
              <button onClick={()=>{
                const now=Date.now()
                confirm({action:'save',previous:r,title:'Seen again now? Renew expiry?',items:[{...r,observed:now,updated:now,status:'active',expires:now+lifetime(r.category)}]})
              }}>Reconfirm</button>
              {r.status==='active' && <button onClick={()=>confirm({action:'save',previous:r,title:'Mark resolved?',items:[{...r,status:'resolved',updated:Date.now()}]})}>Resolve</button>}
            </>}
            <button onClick={()=>confirm({action:'remove',previous:r,title:'Delete '+types[r.category][0]+' report?',items:[]})}>Delete</button>
          </fieldset>
        </article>)}
        <button disabled={locked} onClick={()=>confirm({action:'reset',title:'Permanently clear all local reports?',items:[]})}>Reset local reports</button>
      </section>}
    </dialog>,document.body)}
  </>
}
