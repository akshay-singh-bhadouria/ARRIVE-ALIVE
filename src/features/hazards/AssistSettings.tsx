import {useState} from 'react'
import {categories,types} from './model'
import {scenario,scenarios,simulate} from './demo'
import type {Hazards} from './useHazards'
import {HazardIcon} from './Icons'

function Demo(){
  const [s,set]=useState(()=>scenario(0))
  const {route,animals,bend,status,duplicate}=simulate(s)
  const options={category:categories,severity:['low','moderate','high'],status:['active','resolved','expired'],phase:['Daylight','Dawn','Dusk','Night']}
  return <section className="haz-form">
    <strong>Synthetic simulation · No live GPS, alerts or saved reports</strong>
    <select aria-label="Synthetic scenario" value={s.index} onChange={e=>set(scenario(+e.target.value))}>
      {scenarios.map((name,i)=><option key={name} value={i}>{i+1}. {name}</option>)}
    </select>
    <div className="haz-sample"><HazardIcon category={s.category}/>
      {status && <b> Synthetic · {status} · {route.nearest.status}</b>}
      {route.active.map(p=><small key={p.report.id}>{types[p.report.category][0]} · {Math.round(p.metres)} m · ~{Math.ceil(p.seconds)} s · {p.confidence} geographic confidence</small>)}
      {duplicate && <p>Potential duplicate · one warning</p>}
      {bend && <p>Curve · {bend.state} · {s.phase} · mapped unlit · {bend.state==='urgent'?'Urgent curve takes priority':'Shared alert priority'}</p>}
      <p>{animals.status} · {animals.source} {animals.metres!==undefined && Math.round(animals.metres)+' m'}</p>
      <small>{animals.context.join(' · ')} · Actual animal presence unknown</small>
    </div>
    {(['speed','progress','age'] as const).map((key,i)=><label key={key}>{['km/h','Route m','Age min'][i]} {s[key]}
      <input type="range" aria-label={key} min="0" max={[140,280,180][i]} value={s[key]} onChange={e=>set({...s,[key]:+e.target.value})}/>
    </label>)}
    {(['phase','category','severity','status'] as const).map(key=><label key={key}>{key}
      <select value={s[key]} onChange={e=>set({...s,[key]:e.target.value})}>
        {options[key].map(v=><option key={v} value={v}>{key==='category'?types[v as keyof typeof types][0]:v}</option>)}
      </select></label>)}
  </section>
}
export function AssistSettings({h}:{h:Hazards}){
  const [demo,toggle]=useState(false)
  const {prefs,change,animals:a}=h
  return <section className="haz-list">
    <strong>{demo?'Synthetic demonstrations':'Animal Crossing Assist'}</strong>
    {!demo && <>
    <p>{a.status} · {a.source} · {a.conditions.phase} · {a.light}<br/>{a.context.join(' · ')}</p>
    <small>Actual animal presence: Unknown. {a.limitations}</small>
    </>}
    <fieldset className="haz-options" disabled={!h.canAct||h.busy}>
      <button onClick={()=>toggle(!demo)}>{demo?'End simulation':'Synthetic scenarios'}</button>
      {demo?<Demo/>:<>
        {(['monitor','overlay','voice','context'] as const).map((k,i)=><label key={k}>
          <input type="checkbox" checked={prefs[k]} onChange={()=>change({[k]:!prefs[k]})}/>
          {['Monitor reports and animal crossings','Map markers','Spoken cautions','Show rural context on map'][i]}</label>)}
        <details><summary>Visible categories and warnings</summary>
          {categories.map(c=><label key={c}><input type="checkbox" checked={!prefs.hidden.includes(c)}
            onChange={e=>change({hidden:e.target.checked?prefs.hidden.filter(v=>v!==c):[...prefs.hidden,c]})}/>{types[c][0]}</label>)}
        </details>
      </>}
    </fieldset>
  </section>
}

