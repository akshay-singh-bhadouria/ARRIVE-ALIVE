import { useMemo,useState } from 'react'
import { ChevronDown,ChevronRight } from 'lucide-react'
import { forecast,locate,predictionRules,unavailable,type Forecast } from './predict'
import { scenarios,scenario } from './scenarios'
import { metric,sample } from './geometry'
import './curves.css'

function summary(curve:Forecast) {
  const h=curve.hazard
  if (!h) return curve.state==='passed' ? 'Curve passed' : curve.state==='clear'
    ? 'No qualifying bend in next '+Math.floor(curve.range!)+' m' : 'Curve monitoring unavailable'
  const type=h.bend.group || h.bend.type
  const side=h.bend.turn<0?'Left':'Right'
  return side+' · '+type+(h.inside?' · In bend':' · '+Math.round(h.metres)+' m · ~'+Math.round(h.seconds)+' s')
}

function detail(curve:Forecast) {
  const h=curve.hazard
  if (!h) return curve.reason
  return h.bend.severity+' severity · '+(h.bend.quality==='dense'?'moderate':'limited')+' confidence · '+
    (h.advisory===null?'No estimate':'Curve ~'+h.advisory+' km/h')
}

function CurveDetails({curve,demo=false}:{curve:Forecast;demo?:boolean}) {
  const h=curve.hazard, r=predictionRules
  return <>
    <p><strong>{summary(curve)}</strong><br/>{detail(curve)}</p>
    {h && <>
      <p>{h.bend.type} · {Math.round(Math.abs(h.bend.turn))}° heading change · ~{Math.round(h.bend.radius)} m radius ·
        ~{Math.round(h.bend.length)} m long · {h.bend.quality} geometry</p>
      <p>Warning distance ~{Math.round(h.lead)} m. Timing uses current speed, severity, available advisory and reported conditions.</p>
      <p>Dense curves use √({r.lateral} m/s² × {r.radiusFactor} × radius) converted to km/h and capped by available advisory and mapped limit.</p>
    </>}
    <p>{demo?'Synthetic geometry only.':'OSRM route geometry with OpenStreetMap road matching.'} Geometric estimates are unvalidated.
      Banking, grip and vehicle stability are unknown. Follow signs. Warning distances cannot guarantee stopping room.</p>
  </>
}

function openDialog(node:HTMLDialogElement|null) { node?.showModal() }

export function CurvePanel({curve}:{curve:Forecast}) {
  const [open,setOpen]=useState(false)
  const message=curve.state==='urgent'?'Reduce speed when safe':curve.state==='caution'?'Use caution':'Upcoming road hazard'
  return <div className="curve-panel" data-curve={curve.state}>
    <button onClick={()=>setOpen(true)} aria-haspopup="dialog" aria-label="Upcoming road hazard">
      <span><strong>{summary(curve)}</strong>
        {curve.hazard && <small>{detail(curve)}</small>}
        <small className="curve-note">{curve.hazard ? message : curve.reason}</small>
      </span><ChevronRight size={15}/>
    </button>
    {open && <dialog className="safety-dialog explanation" ref={openDialog} aria-label="Curve details" onClose={()=>setOpen(false)}>
      <h2>Upcoming road hazard</h2>
      <CurveDetails curve={curve}/>
      <form method="dialog"><button>Close</button></form>
    </dialog>}
  </div>
}

export function CurveDemo() {
  const [index,setIndex]=useState(1)
  const [kmh,setSpeed]=useState(60)
  const [position,setPosition]=useState(80)
  const {points,analysis}=useMemo(()=>scenario(index),[index])
  const away=index===7
  const metres=away ? 280-position : position
  const vehicle=analysis ? sample(analysis.path,metres) : points[0]
  const reverse=away && analysis && !locate(analysis.path,{
    longitude:vehicle[0],latitude:vehicle[1],heading:270,accuracy:4,timestamp:1000,speedMps:kmh/3.6,
  },{confidence:'high',direction:'backward',segment:[points[0],points[29]],
    road:{id:0,tags:{},geometry:points}},kmh,1000,null)
  const curve=!analysis ? unavailable('Insufficient geometry') : reverse ? unavailable('Travelling away')
    : forecast(analysis,metres,kmh,null,null,{},0)
  const xy=(p:typeof points[number])=>metric(p,points[0])
  const data=points.map(xy)
  const xs=data.map(p=>p[0]),ys=data.map(p=>-p[1])
  const left=Math.min(...xs)-22, top=Math.min(...ys)-22
  const [x,y]=xy(vehicle)
  return <details className="alert-settings">
    <summary>Curve demo · Synthetic <ChevronDown size={16}/></summary>
    <div className="alert-prefs curve-demo">
      <small>Simulated movement only. No GPS changes or demo alerts.</small>
      <label>Scenario<select value={index} onChange={e=>{setIndex(Number(e.target.value));setPosition(80)}}>
        {scenarios.map((name,i)=><option key={i} value={i}>{name}</option>)}
      </select></label>
      <label>Speed · {kmh} km/h<input type="range" min={10} max={120} step={5} value={kmh} onChange={e=>setSpeed(Number(e.target.value))}/></label>
      <label>Travel · {position} m<input type="range" min={0} max={away ? 280 : Math.floor(analysis?.path.length??80)} disabled={!analysis}
        value={position} onChange={e=>setPosition(Number(e.target.value))}/></label>
      <svg viewBox={[left,top,Math.max(...xs)-left+22,Math.max(...ys)-top+22].join(' ')} aria-label="Synthetic road">
        <polyline points={data.map(([u,v])=>[u,-v].join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="7"/>
        {curve.hazard && <polyline points={curve.hazard.bend.line.map(xy).map(([u,v])=>[u,-v].join(',')).join(' ')}
          fill="none" stroke="var(--warning)" strokeWidth="10"/>}
        {analysis && <circle cx={x} cy={-y} r="11" fill="white" stroke="var(--base)" strokeWidth="4"/>}
      </svg>
      <strong>Simulation · {curve.state}</strong>
      <CurveDetails curve={curve} demo/>
    </div>
  </details>
}
