import {Check,Clock3,Layers,ShieldCheck,Scale} from 'lucide-react'
import type {Routing} from '../routing/useRouting'
import type {Safety} from '../safety/useRoadSafety'
import {types} from '../hazards/model'
import {useComparison} from './useComparison'
import {SideBySide} from './SideBySide'
import {layers,type Layer} from './preview'
import {compare,modes,fastest} from './compare'
import type {Evidence} from './evidence'
import './comparison.css'

type Format=(n:number)=>string
function stamp(t:number){
  return new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
}
function diff(n:number,format:Format){
  return n===0?'Same':(n>0?'+':'−')+format(Math.abs(n))
}
function percentage(n:number){
  return n>=.999999?'100%':n>0&&n<.01?'<1%':Math.floor(n*100)+'%'
}
function Details({row:r,rows,distance}: {row:Evidence;rows:Evidence[];distance:Format}){
  const {route,metres:m,curves:c}=r
  const length=(n:number)=>n?distance(n):'0 m'
  const cover=(n:number)=>percentage(n/route.meters)
  const range=(values:number[],unit:string)=>values.length?
    Math.min(...values)+(values.length>1?'–'+Math.max(...values):'')+unit:'Unknown'
  const light=m.lit+m.unlit
  return <details className="evidence">
    <summary>Evidence & trade-offs</summary>
    {rows.filter(other=>other!==r).map(other=>{
      const result=compare(r,other)
      return <p key={rows.indexOf(other)}><b>Compared with route {rows.indexOf(other)+1}</b><br/>
        {diff(route.seconds-other.route.seconds,s=>s<60?Math.round(s)+' s':+(s/60).toFixed(1)+' min')} time · {diff(route.meters-other.route.meters,distance)} distance<br/>
        {result.advantages.length>0 && <>Lower total or per km · {result.advantages.join(', ')}<br/></>}
        {result.disadvantages.length>0 && <>Higher total or per km · {result.disadvantages.join(', ')}<br/></>}
        {result.review && <>Different reports or mapped cautions require review.<br/></>}
        {result.veto && <>Unequal or incomplete coverage prevents a preference.<br/></>}
        {result.unknown.length>0 && <>Insufficient coverage · {result.unknown.join(', ')}</>}
        {!result.advantages.length&&!result.disadvantages.length&&!result.unknown.length && 'No difference in comparable factors.'}
      </p>
    })}
    <b>OSRM · {stamp(route.calculatedAt)}</b>
    <p>{c?.complete?<>Curves · {c.low} gentle, {c.moderate} moderate, {c.high} sharp including {c.hairpins} hairpins.
      {' '}{c.groups} grouped pairs · {(c.high*100000/route.meters).toFixed(1)} sharp per 100 km.<br/>
      {percentage(c.coverage)} closely spaced geometry · {c.uncertain} uncertain sections · Comparable</>:c?
        percentage(c.coverage)+' closely spaced geometry · Limited geometry. Counts withheld.':'Curve geometry insufficient or outside budget.'}</p>
    <b>Approximate journey</b>
    <p>{stamp(r.departure)} – {stamp(r.departure+route.seconds*1000)} · {r.phases.join(' / ')||'Daylight unknown'}.
      {' '}Section times assume constant average progress. No live traffic.<br/>
      At departure · reported weather {r.conditions.weather?.value??'unknown'}, visibility {r.conditions.visibility?.value??'unknown'}. No forecast.</p>
    <b>OpenStreetMap {r.retrieved && '· '+stamp(r.retrieved)}</b>
    <p>{length(m.matched)} matched · {length(r.unknown)} unassessed.
      {r.limited && ' Processing budget reached. Counts are partial.'}
      {!r.valid && ' Missing, sparse or inconsistent geometry, or analysis budget exceeded.'}</p>
    {m.matched>0 && <>
      <p>Limits · {range(r.limits,' km/h')} ({cover(m.limit)} covered) · {m.limit?r.transitions:'—'} observed transitions.<br/>
        Width · {range(r.widths,' m')} ({cover(m.width)}) · lanes {range(r.lanes,'')} ({cover(m.lanes)}).<br/>
        Narrow · {m.width&&m.lanes||m.narrow?length(m.narrow):'Unknown'} · {r.narrowings} narrowings including {r.bridges} narrow bridges.</p>
      <p>Poor or unpaved · {m.surface&&m.rough||m.poor?length(m.poor)+' ('+cover(m.poor)+' of route documented)':'Unknown'}.
        {' '}Surface coverage {cover(m.surface)} · smoothness {cover(m.rough)}.</p>
      <p>Lighting · {light?<>{length(m.lit)} lit · {length(m.unlit)} unlit ({cover(m.unlit)} of route) · {length(m.darkUnlit)} unlit in twilight or night.
        {' '}Coverage {cover(light)}. Working lights unknown.</>:'Unknown'}</p>
      <p>{r.signs} mapped signs and features · {r.crossings} crossings · {r.junctions} junctions or signals · {r.calming} calming features.
        {' '}{r.animals} mapped animal warnings. {r.contexts.length>0 && r.contexts.join(' · ')+'. '}Animal presence unknown.</p>
    </>}
    <b>Historical blackspots</b>
    <p>{r.historical===null?'Reviewed coverage unavailable.':r.historical+' matching records · '+cover(m.history)+' covered · '+r.version}</p>
    <b>Local reports — this device only.</b>
    <p>{r.reports.length?'Active at estimated passage, subject to change.':'No relevant reports established. Coverage unknown.'}
      {r.expired>0 && ' Excluded '+r.expired+' expiring before passage.'}</p>
    {r.reports.map(v=><p key={v.id}>{types[v.category][0]} · {v.source}, {v.verification} · observed {stamp(v.observed)} · expires {stamp(v.expires)}</p>)}
    <p>Counts cover recognised features only. Missing records cannot establish clear roads.</p>
  </details>
}

export function Comparison({routing,safety,duration,distance}:{routing:Routing;safety:Safety;duration:Format;distance:Format}){
  const c=useComparison(routing,safety)
  const {rows,choice}=c
  const quickest=fastest(rows)
  const alternatives=rows.length>1
  const icons=[Clock3,ShieldCheck,Scale]
  return <div className="comparison">
    {alternatives && <div className="route-modes" role="group" aria-label="Route preference">
      {modes.map((mode,i)=>{
        const Icon=icons[i]
        return <button key={mode} aria-pressed={c.mode===mode} onClick={()=>c.select(mode)}><Icon size={15}/>{mode}</button>
      })}
    </div>}
    {c.mode==='Balanced' && <label>Extra time accepted (min)<input type="number" min="0" max="999" value={c.minutes} onChange={e=>c.changeMinutes(Number(e.target.value))}/></label>}
    {(!alternatives||c.mode) && <div className="choice" role="status">
      <b>Route {choice.index+1} · {choice.supported?'Evidence preference':'Travel-time option'}</b>
      <p>{choice.reason}</p>
      {routing.selected!==choice.index && <button onClick={()=>routing.select(choice.index)}>Select route {choice.index+1}</button>}
    </div>}
    <div className="plan-controls">
      <SideBySide live={{rows,selected:routing.selected,choose:routing.select}}/>
      <button className="matrix-trigger" aria-expanded={c.showLayers} onClick={()=>c.toggleLayers(!c.showLayers)}><Layers size={15}/>Map layers</button>
    </div>
    {c.showLayers && <div>
      <div className="overlay-list">{(Object.keys(layers) as Layer[]).map(k=><label key={k}>
        <input type="checkbox" checked={!c.hidden.includes(k)} onChange={e=>c.setHidden(e.target.checked?c.hidden.filter(v=>v!==k):[...c.hidden,k])}/>
        {layers[k]}</label>)}</div>
      <p>Selected route preview only. Starting GPS returns the map to live warning layers.</p>
    </div>}
    {safety.provider && c.keys.length>0?<details className="lookup">
      <summary><Layers size={15}/>Road evidence · {c.busy?'Loading…':c.note?'Review':'Optional'}</summary>
      <p>Shares up to {c.keys.length} approximate route areas and your IP with {safety.provider}. Coverage may be partial.</p>
      <button onClick={c.busy?c.cancel:c.lookup}>{c.busy?'Cancel road lookup':c.note?'Retry road lookup':'Load road evidence'}</button>
      <p role="status">{c.note}</p>
    </details>:<p>Road lookup unavailable for this geometry or provider configuration.</p>}
    {rows.map((row,i)=>{
      const {route,curves,metres}=row
      const gap=route.seconds-rows[quickest].route.seconds
      return <section key={i}>
        <button aria-pressed={i===routing.selected} className="route-option w-full" onClick={()=>routing.choose(i)}>
          <span className="flex items-center justify-between"><strong>{duration(route.seconds)}</strong><span>{distance(route.meters)}</span></span>
          <span className="flex items-center gap-2"><span className="truncate">Route {i+1}{route.summary?' · Via '+route.summary:''}</span>
            {i===routing.selected && <Check size={16} className="ml-auto shrink-0"/>}</span>
          <span className="flex justify-between"><span>{gap?'+'+(gap<60?Math.ceil(gap)+' s':duration(gap)):'Fastest'}</span>
            <span>{percentage(metres.matched/route.meters)} road match</span></span>
          <span className="block text-left">ETA ≈ {stamp(row.departure+route.seconds*1000)}</span>
          <span className="block text-left">{curves?.complete?curves.high+' sharp bends':'Limited curve data'}
            {metres.poor>0 && ' · '+distance(metres.poor)+' poor surface'}
            {metres.darkUnlit>0 && ' · '+distance(metres.darkUnlit)+' unlit after dark'}
            {!!row.historical && ' · '+row.historical+' blackspots'}
            {row.reports.length>0 && ' · '+row.reports.length+' reports'}
            {row.animals>0 && ' · '+row.animals+' animal warnings'}</span>
        </button>
        <Details row={row} rows={rows} distance={distance}/>
      </section>
    })}
    <label>Departure · local time<input type="datetime-local" value={c.planned} onChange={e=>c.setPlanned(e.target.value)}/></label>
    {c.invalid && <small>Enter a future time through 2100. Using now.</small>}
    <p>{c.planned&&!c.invalid?'Planned departure':'Depart now'} · approximate times. No live traffic or safety guarantee.</p>
  </div>
}

