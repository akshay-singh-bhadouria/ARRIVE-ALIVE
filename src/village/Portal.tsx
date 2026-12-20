import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Ambulance, ArrowLeft, Bell, Building2, CheckCircle2, ChevronRight, Gauge, HeartPulse, Landmark, Map as MapIcon,
  Megaphone, Phone, RotateCcw, Route, Send, ShieldAlert, Siren, TrendingDown, Users, Wrench } from 'lucide-react'
import { NAHRA } from '../data/nahra.generated'
import { actions, hazardMeta, roadName, statusLabel, useStore, useSync } from '../data/store'
import type { Incident } from '../data/store'
import { bandColor, goldenHour, interventions, roadRisk } from '../data/risk'
import type { Hazard, Road, Status } from '../data/types'
import { basePins, hazardPins, VillageMap, type Pin } from './VillageMap'
import { ago, distance, inr } from './geo'
import './village.css'

type Tab = 'overview' | 'roads' | 'alerts' | 'emergency'
const surfaceText = { pucca: 'Pucca', kachcha: 'Kachcha', partly: 'Partly pucca' } as const
const surfaceColor = { pucca: '#65A30D', partly: '#E8AA46', kachcha: '#A16207' } as const

export function Portal() {
  const store = useStore()
  const [tab, setTab] = useState<Tab>('overview')
  const [roadId, setRoadId] = useState<string | null>(null)
  const [colorBy, setColorBy] = useState<'risk' | 'surface'>('risk')
  const [layers, setLayers] = useState({ hazards: true, crashes: true, facilities: true, responders: false })
  const [focus, setFocus] = useState<[number, number][] | null>(null)
  const [hazardId, setHazardId] = useState<string | null>(null)

  const risks = useMemo(() => Object.fromEntries(NAHRA.roads.map(r => [r.id, roadRisk(r, store.hazards)])), [store.hazards])
  const roadColors = useMemo(() => Object.fromEntries(NAHRA.roads.map(r => [r.id, colorBy === 'risk' ? bandColor[risks[r.id].band] : surfaceColor[r.surface]])), [risks, colorBy])
  const pins = useMemo<Pin[]>(() => [
    ...basePins({ crashes: layers.crashes, facilities: layers.facilities, responders: layers.responders, incidents: store.incidents }),
    ...(layers.hazards ? hazardPins(store.hazards, h => h.status !== 'resolved' || h.id === hazardId) : []),
  ], [layers, store.hazards, store.incidents, hazardId])
  const unread = store.notices.filter(n => !n.read).length
  const activeIncidents = store.incidents.filter(i => i.status === 'alerting' || i.status === 'dispatched')

  function openRoad(id: string) {
    setRoadId(id); setTab('roads'); setHazardId(null)
    setFocus(NAHRA.roads.find(r => r.id === id)!.geometry)
  }
  function openHazard(h: Hazard) { setRoadId(h.roadId); setTab('roads'); setHazardId(h.id); setFocus([h.at]) }
  function onPin(p: Pin) {
    if (p.kind === 'hazard') { const h = store.hazards.find(x => x.id === p.id); if (h) openHazard(h) }
    else if (p.kind === 'incident' || p.kind === 'facility' || p.kind === 'responder') { setTab('emergency'); setFocus([p.at]) }
    else if (p.kind === 'crash') { const c = NAHRA.crashes.find(x => x.id === p.id); if (c) openRoad(c.roadId) }
  }

  return <div className="portal">
    <aside className="portal-side">
      <div className="portal-title">
        <Landmark size={22} className="text-accent" />
        <div><h1>Gram Panchayat Road Safety Desk</h1>
          <p>{NAHRA.meta.title}</p><p className="hi">{NAHRA.meta.titleHi}</p></div>
      </div>
      <SyncChip />
      {activeIncidents.length > 0 && <button className="live-incident" onClick={() => { setTab('emergency'); setFocus([activeIncidents[0].at]) }}>
        <Siren size={18} /> {activeIncidents.length} active emergency · {roadName(activeIncidents[0].roadId ?? '')} <ChevronRight size={16} /></button>}
      <div className="ptabs" role="tablist">
        {([['overview', Gauge, 'Overview'], ['roads', Route, 'Roads'], ['alerts', Bell, 'Alerts'], ['emergency', HeartPulse, 'Emergency']] as const).map(([k, Icon, l]) =>
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); if (k !== 'roads') setRoadId(null); if (k === 'alerts' && unread > 0) actions.markRead() }}>
            <Icon size={16} />{l}{k === 'alerts' && unread > 0 && <span className="badge">{unread}</span>}</button>)}
      </div>
      <div className="portal-body">
        {tab === 'overview' && <Overview risks={risks} hazards={store.hazards} openRoad={openRoad} />}
        {tab === 'roads' && (roadId ? <RoadDetail road={NAHRA.roads.find(r => r.id === roadId)!} hazards={store.hazards} risk={risks[roadId]}
          highlight={hazardId} back={() => { setRoadId(null); setHazardId(null) }} focusOn={setFocus} />
          : <RoadList risks={risks} hazards={store.hazards} openRoad={openRoad} />)}
        {tab === 'alerts' && <Alerts openHazard={openHazard} />}
        {tab === 'emergency' && <Readiness incidents={store.incidents} focusOn={setFocus} />}
      </div>
    </aside>
    <section className="portal-map">
      <VillageMap roadColors={roadColors} selectedRoad={roadId} onRoad={openRoad} pins={pins} onPin={onPin} focus={focus} />
      <div className="map-legend">
        <div className="seg">
          <button aria-pressed={colorBy === 'risk'} onClick={() => setColorBy('risk')}>Risk</button>
          <button aria-pressed={colorBy === 'surface'} onClick={() => setColorBy('surface')}>Pucca / Kachcha</button>
        </div>
        <div className="keys">{colorBy === 'risk'
          ? (Object.keys(bandColor) as (keyof typeof bandColor)[]).map(b => <span key={b}><i style={{ background: bandColor[b] }} />{b}</span>)
          : (Object.keys(surfaceColor) as (keyof typeof surfaceColor)[]).map(s => <span key={s}><i style={{ background: surfaceColor[s] }} />{surfaceText[s]}</span>)}</div>
        <div className="toggles">{(Object.keys(layers) as (keyof typeof layers)[]).map(k =>
          <label key={k}><input type="checkbox" checked={layers[k]} onChange={e => setLayers({ ...layers, [k]: e.target.checked })} />{k[0].toUpperCase() + k.slice(1)}</label>)}</div>
      </div>
    </section>
  </div>
}

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: typeof Gauge; label: string; value: string; sub?: string; tone?: string }) {
  return <div className="kpi" style={tone ? { ['--tone' as string]: tone } : undefined}><Icon size={16} /><span>{label}</span><strong>{value}</strong>{sub && <em>{sub}</em>}</div>
}

function Overview({ risks, hazards, openRoad }: { risks: Record<string, ReturnType<typeof roadRisk>>; hazards: Hazard[]; openRoad: (id: string) => void }) {
  const roads = NAHRA.roads
  const km = (f: (r: Road) => boolean) => roads.filter(f).reduce((a, r) => a + r.lengthKm, 0)
  const total = km(() => true), pucca = km(r => r.surface === 'pucca'), kachcha = km(r => r.surface === 'kachcha'), partly = total - pucca - kachcha
  const open = hazards.filter(h => h.status !== 'resolved')
  const potholes = open.filter(h => h.type === 'pothole').reduce((a, h) => a + (h.count ?? 1), 0)
  const curves = roads.flatMap(r => r.curves)
  const unsigned = roads.reduce((a, r) => a + r.curves.filter(c => !c.signed && c.advisory < r.speedLimit).length, 0)
  const killed = NAHRA.crashes.reduce((a, c) => a + c.killed, 0), injured = NAHRA.crashes.reduce((a, c) => a + c.injured, 0)
  const gh = goldenHour()
  const plan = roads.flatMap(r => interventions(r, hazards)).sort((a, b) => b.priority - a.priority)
  const top = plan.slice(0, 6)
  const budget = top.reduce((a, x) => a + x.cost, 0)
  const resolved = hazards.filter(h => h.status === 'resolved').length
  const ranked = [...roads].sort((a, b) => risks[b.id].score - risks[a.id].score)
  return <div className="stack">
    <div className="kpis">
      <Kpi icon={Route} label="Roads mapped" value={`${roads.length} · ${total.toFixed(1)} km`} sub={`${NAHRA.roads.filter(r => r.source === 'osm').length} from OSM, ${NAHRA.roads.filter(r => r.source === 'demo').length} panchayat-surveyed`} />
      <Kpi icon={AlertTriangle} label="Open hazards" value={String(open.length)} sub={`${potholes} potholes · ${resolved} fixed`} tone="#E8AA46" />
      <Kpi icon={TrendingDown} label="Sharp curves" value={String(curves.length)} sub={`${unsigned} without chevron signs`} tone="#F97316" />
      <Kpi icon={ShieldAlert} label="Crashes (24 mo, demo)" value={String(NAHRA.crashes.length)} sub={`${killed} killed · ${injured} injured`} tone="#DC2626" />
      <Kpi icon={Ambulance} label="Ambulance ETA" value={`~${gh.ambulanceEta} min`} sub={`from ${gh.firstCare.name}`} tone="#60A5FA" />
      <Kpi icon={HeartPulse} label="Trauma care" value={`~${gh.traumaEta} min`} sub={`ambulance + transport · ${gh.traumaEta > 60 ? 'outside golden hour → stabilise at CHC' : 'within golden hour'}`} tone={gh.traumaEta > 60 ? '#DC2626' : '#65A30D'} />
    </div>
    <div className="card">
      <h3>Road surface</h3>
      <div className="bar">
        <i style={{ width: pucca / total * 100 + '%', background: surfaceColor.pucca }} />
        <i style={{ width: partly / total * 100 + '%', background: surfaceColor.partly }} />
        <i style={{ width: kachcha / total * 100 + '%', background: surfaceColor.kachcha }} />
      </div>
      <div className="bar-keys"><span>Pucca {pucca.toFixed(1)} km</span><span>Partly {partly.toFixed(1)} km</span><span>Kachcha {kachcha.toFixed(1)} km</span></div>
    </div>
    <div className="card">
      <h3>Riskiest roads <small>click to inspect</small></h3>
      {ranked.slice(0, 5).map(r => <button key={r.id} className="rank" onClick={() => openRoad(r.id)}>
        <span className="score" style={{ background: bandColor[risks[r.id].band] }}>{risks[r.id].score}</span>
        <span><b>{r.name}</b><small>{r.category} · {r.lengthKm} km · {surfaceText[r.surface]}</small></span><ChevronRight size={16} /></button>)}
    </div>
    <div className="card">
      <h3>Action plan: best safety per rupee <small>{inr(budget)} for top {top.length}</small></h3>
      {top.map(a => <button key={a.id} className="action" onClick={() => openRoad(a.roadId)}>
        <Wrench size={15} /><span><b>{a.title}</b><small>{roadName(a.roadId)} · {a.km ? `km ${a.km}` : 'whole road'} · {a.fund}</small></span>
        <em>{a.cost ? inr(a.cost) : 'No cost'}<small>−{Math.round((1 - a.cmf) * 100)}% {a.target}</small></em></button>)}
      <p className="fine">Costs are indicative estimates. Crash-reduction factors are indicative values from international countermeasure literature (FHWA CMF Clearinghouse, iRAP) and need local validation.</p>
    </div>
  </div>
}

function RoadList({ risks, hazards, openRoad }: { risks: Record<string, ReturnType<typeof roadRisk>>; hazards: Hazard[]; openRoad: (id: string) => void }) {
  const [filter, setFilter] = useState<'all' | 'pucca' | 'kachcha' | 'critical'>('all')
  const list = NAHRA.roads.filter(r => filter === 'all' || (filter === 'critical' ? ['Critical', 'High'].includes(risks[r.id].band) : filter === 'pucca' ? r.surface === 'pucca' : r.surface !== 'pucca'))
    .sort((a, b) => risks[b.id].score - risks[a.id].score)
  return <div className="stack">
    <div className="seg wide">{(['all', 'critical', 'pucca', 'kachcha'] as const).map(f => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'kachcha' ? 'Kachcha / partly' : f[0].toUpperCase() + f.slice(1)}</button>)}</div>
    {list.map(r => {
      const open = hazards.filter(h => h.roadId === r.id && h.status !== 'resolved')
      return <button key={r.id} className="road-row" onClick={() => openRoad(r.id)}>
        <span className="score" style={{ background: bandColor[risks[r.id].band] }}>{risks[r.id].score}</span>
        <span className="grow"><b>{r.name}</b><small className="hi">{r.nameHi}</small>
          <span className="chips"><i style={{ borderColor: surfaceColor[r.surface] }}>{surfaceText[r.surface]}</i><i>{r.lengthKm} km</i><i>{r.speedLimit} km/h</i>
            {open.length > 0 && <i className="warn">{open.length} hazards</i>}{r.curves.length > 0 && <i>{r.curves.length} sharp curves</i>}
            <i className="src">{r.source === 'osm' ? 'OSM' : 'Survey'}</i></span></span>
        <ChevronRight size={16} /></button>
    })}
  </div>
}

const nextStatus: Record<Status, { to: Status; label: string; who?: string } | null> = {
  open: { to: 'assigned', label: 'Assign', who: 'PWD Sub-division Patan' },
  assigned: { to: 'in_progress', label: 'Start work' },
  in_progress: { to: 'resolved', label: 'Mark fixed' },
  resolved: null,
}

function RoadDetail({ road, hazards, risk, highlight, back, focusOn }: { road: Road; hazards: Hazard[]; risk: ReturnType<typeof roadRisk>; highlight: string | null; back: () => void; focusOn: (p: [number, number][]) => void }) {
  const list = hazards.filter(h => h.roadId === road.id).sort((a, b) => (a.status === 'resolved' ? 1 : 0) - (b.status === 'resolved' ? 1 : 0) || b.severity - a.severity)
  const crashes = NAHRA.crashes.filter(c => c.roadId === road.id)
  const plan = interventions(road, hazards)
  const [msg, setMsg] = useState('')
  const t = road.telemetry
  return <div className="stack">
    <button className="back" onClick={back}><ArrowLeft size={16} />All roads</button>
    <div className="road-head">
      <span className="score big" style={{ background: bandColor[risk.band] }}>{risk.score}<small>{risk.band}</small></span>
      <div><h2>{road.name}</h2><p className="hi">{road.nameHi}</p>
        <p className="muted">{road.category} · {road.owner} · {road.source === 'osm' ? `OSM way ${road.osmId}` : 'Panchayat survey (demo)'}</p></div>
    </div>
    <div className="facts">
      <div><span>Surface</span><b style={{ color: surfaceColor[road.surface] }}>{surfaceText[road.surface]}</b><small>{road.surfaceDetail}</small></div>
      <div><span>Length</span><b>{road.lengthKm} km</b><small>{road.widthM} m · {road.lanes} lane{road.lanes > 1 ? 's' : ''}</small></div>
      <div><span>Condition</span><b>{'★'.repeat(road.condition)}{'☆'.repeat(5 - road.condition)}</b><small>inspected {road.lastInspected}</small></div>
      <div><span>Limit</span><b>{road.speedLimit} km/h</b><small>{Math.round(road.litShare * 100)}% street-lit</small></div>
      <div><span>Avg / 85th %</span><b style={{ color: t.p85 > road.speedLimit ? '#F97316' : undefined }}>{t.avgSpeed} / {t.p85}</b><small>{Math.round(t.overspeedShare * 100)}% trips speeding</small></div>
      <div><span>Users</span><b className="small">{road.users}</b><small>{t.trips30d} app trips / 30 d</small></div>
    </div>
    <div className="card">
      <h3>Why this score</h3>
      {risk.parts.map(p => <div key={p.key} className="part"><span>{p.label}<small>{p.why}</small></span>
        <div className="meter"><i style={{ width: p.points / p.max * 100 + '%' }} /></div><b>{p.points}/{p.max}</b></div>)}
    </div>
    <div className="card">
      <h3>Hazards on this road <small>{list.filter(h => h.status !== 'resolved').length} open</small></h3>
      {list.length === 0 && <p className="muted">No hazards reported.</p>}
      {list.map(h => <HazardRow key={h.id} h={h} highlight={h.id === highlight} focusOn={focusOn} />)}
    </div>
    {road.curves.length > 0 && <div className="card">
      <h3>Sharp curves (from geometry) <small>safe speed = √(127·R·0.15)</small></h3>
      <div className="curves">{road.curves.map(c => <button key={c.id} onClick={() => focusOn([c.at])}>
        <b>km {c.km}</b><span>{c.angle}° · R≈{c.radiusM} m</span><span className={c.advisory < road.speedLimit ? 'warn' : ''}>{c.advisory} km/h</span>
        <span className={c.signed ? 'ok' : 'warn'}>{c.signed ? 'Signed' : 'No chevrons'}</span></button>)}</div>
    </div>}
    {crashes.length > 0 && <div className="card">
      <h3>Crash history <small>demo records</small></h3>
      {crashes.map(c => <button key={c.id} className="crash" onClick={() => focusOn([c.at])}>
        <i className={c.severity}>{c.severity}</i><span><b>{c.vehicle}</b><small>{c.cause}</small></span>
        <em>{new Date(c.date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}<small>km {c.km}</small></em></button>)}
    </div>}
    <div className="card">
      <h3>Recommended fixes <small>{inr(plan.reduce((a, x) => a + x.cost, 0))} total</small></h3>
      {plan.map(a => <div key={a.id} className="action static"><Wrench size={15} />
        <span><b>{a.title}</b><small className="hi">{a.titleHi}</small><small>{a.fund}</small></span>
        <em>{a.cost ? inr(a.cost) : 'No cost'}<small>−{Math.round((1 - a.cmf) * 100)}% {a.target}</small></em></div>)}
    </div>
    <div className="card">
      <h3><Megaphone size={15} /> Broadcast to drivers on this road</h3>
      <p className="muted">Shows instantly in the driver alert app (open “Drive demo” in another tab).</p>
      <div className="broadcast">
        <input value={msg} placeholder="e.g. Repair work at km 1.3 — go slow" onChange={e => setMsg(e.target.value)} />
        <button disabled={!msg.trim()} onClick={() => { actions.broadcast(msg.trim(), msg.trim(), road.id); setMsg('') }}><Send size={15} />Send</button>
      </div>
      <div className="quick">{['Road work ahead — slow down to 20 km/h', 'Cattle fair today — expect animals on road', 'Waterlogging — avoid this road after dark'].map(q =>
        <button key={q} onClick={() => actions.broadcast(q, q, road.id)}>{q}</button>)}</div>
    </div>
  </div>
}

function HazardRow({ h, highlight, focusOn }: { h: Hazard; highlight: boolean; focusOn: (p: [number, number][]) => void }) {
  const m = hazardMeta[h.type], next = nextStatus[h.status]
  return <div className={'hazard' + (highlight ? ' hl' : '') + (h.status === 'resolved' ? ' done' : '')}>
    <button className="hicon" style={{ background: m.color }} onClick={() => focusOn([h.at])} aria-label="Show on map">{m.glyph}</button>
    <div className="grow">
      <b>{m.label} <small>km {h.km} · sev {h.severity}/3</small></b>
      <p>{h.note}</p><p className="hi">{h.noteHi}</p>
      <small>{h.reportedBy === 'driver-app' ? 'Driver app' : h.reportedBy === 'citizen' ? 'Citizen report' : h.reportedBy === 'crash-detect' ? 'Crash detection' : 'Panchayat survey'} · {ago(h.reportedAt)} · {h.confirmations} confirmation{h.confirmations > 1 ? 's' : ''}{h.assignee ? ` · ${h.assignee}` : ''}</small>
    </div>
    <div className="hstatus">
      <span className={'st ' + h.status}>{statusLabel[h.status]}</span>
      {next ? <button onClick={() => actions.setStatus(h.id, next.to, next.who)}>{next.label}</button>
        : <button className="ghost" onClick={() => actions.setStatus(h.id, 'open')}><RotateCcw size={13} />Reopen</button>}
    </div>
  </div>
}

function Alerts({ openHazard }: { openHazard: (h: Hazard) => void }) {
  const store = useStore()
  const queue = store.hazards.filter(h => h.status === 'open').sort((a, b) => b.severity * 10 + b.confirmations - (a.severity * 10 + a.confirmations))
  const hot = useMemo(() => {
    const by: Record<string, number> = {}
    store.speedEvents.forEach(e => { by[e.label] = (by[e.label] ?? 0) + 1 })
    return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4)
  }, [store.speedEvents])
  return <div className="stack">
    <div className="card">
      <h3>Live feed <small>from driver app, citizens & crash detection</small></h3>
      {store.notices.length === 0 && <p className="muted">No live events yet. Open <a href="#/drive">Drive demo</a> in another tab and start the drive. Reports, overspeeding and SOS events appear here instantly.</p>}
      {store.notices.slice(0, 25).map(n => <button key={n.id} className={'notice ' + n.kind} onClick={() => { const h = store.hazards.find(x => x.id === n.ref); if (h) openHazard(h) }}>
        <i>{n.kind === 'incident' ? <Siren size={14} /> : n.kind === 'overspeed' ? <Gauge size={14} /> : n.kind === 'broadcast' ? <Megaphone size={14} /> : n.kind === 'status' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}</i>
        <span>{n.text}<small>{ago(n.time)}</small></span></button>)}
    </div>
    {hot.length > 0 && <div className="card"><h3>Overspeeding hotspots <small>{store.speedEvents.length} events from app</small></h3>
      {hot.map(([k, n]) => <div key={k} className="part"><span>{k}</span><div className="meter"><i style={{ width: Math.min(100, n * 10) + '%' }} /></div><b>{n}</b></div>)}
      <p className="fine">Share with the police (Highway Patrol / Thana Patan) for targeted enforcement, and with PWD for traffic calming.</p></div>}
    <div className="card">
      <h3>Action queue <small>{queue.length} open, by severity × confirmations</small></h3>
      {queue.map(h => <button key={h.id} className="rank" onClick={() => openHazard(h)}>
        <span className="hicon sm" style={{ background: hazardMeta[h.type].color }}>{hazardMeta[h.type].glyph}</span>
        <span><b>{hazardMeta[h.type].label} · {roadName(h.roadId)}</b><small>km {h.km} · sev {h.severity} · {h.confirmations}× · {ago(h.reportedAt)}</small></span><ChevronRight size={16} /></button>)}
    </div>
    <button className="ghost reset" onClick={() => { if (confirm('Reset demo data to the original survey?')) actions.reset() }}><RotateCcw size={14} />Reset demo data</button>
  </div>
}

function Readiness({ incidents, focusOn }: { incidents: Incident[]; focusOn: (p: [number, number][]) => void }) {
  const gh = goldenHour()
  const c = NAHRA.meta.center
  return <div className="stack">
    {incidents.length > 0 && <div className="card danger">
      <h3><Siren size={15} /> Emergencies</h3>
      {incidents.slice(0, 6).map(i => {
        const f = NAHRA.facilities.find(x => x.id === i.hospitalId)
        return <div key={i.id} className="incident">
          <div className="grow" onClick={() => focusOn([i.at])}><b>{i.trigger === 'crash-detect' ? 'Auto crash detection' : 'SOS'} · {i.roadId ? roadName(i.roadId) : 'Unknown road'}</b>
            <small>{new Date(i.time).toLocaleTimeString('en-IN')} · {i.speedBefore ? `${Math.round(i.speedBefore)} km/h before impact · ` : ''}{i.gForce ? `${i.gForce} g · ` : ''}→ {f?.name}</small>
            <small>Responders alerted: {i.responderIds.map(r => NAHRA.responders.find(x => x.id === r)?.role).join(', ')}</small></div>
          <span className={'st ' + i.status}>{i.status}</span>
          {i.status === 'alerting' && <button onClick={() => actions.updateIncident(i.id, 'dispatched')}>Ambulance dispatched</button>}
          {i.status === 'dispatched' && <button onClick={() => actions.updateIncident(i.id, 'at-hospital')}>Reached hospital</button>}
          {i.status === 'at-hospital' && <button className="ghost" onClick={() => actions.updateIncident(i.id, 'closed')}>Close</button>}
        </div>
      })}
    </div>}
    <div className="kpis two">
      <Kpi icon={Ambulance} label="108 ambulance base" value={`~${gh.ambulanceEta} min`} sub={gh.firstCare.name} tone="#60A5FA" />
      <Kpi icon={HeartPulse} label="Nearest trauma centre" value={`~${gh.trauma.etaMin} min`} sub={gh.trauma.name} tone="#DC2626" />
    </div>
    <div className="card"><h3><Building2 size={15} /> Hospitals & health centres <small>by road distance from Nahra</small></h3>
      {NAHRA.facilities.map(f => <div key={f.id} className="facility" onClick={() => focusOn([c, f.at])}>
        <span className={'ficon' + (f.trauma ? ' trauma' : '')}>{f.trauma ? 'T' : 'H'}</span>
        <span className="grow"><b>{f.name}</b><small>{f.kind} · {f.level} · {f.beds} beds{f.ambulance ? ' · ambulance' : ''}</small></span>
        <em>{f.roadKm} km<small>~{f.etaMin} min</small></em>
        {f.phone ? <a className="call" href={'tel:' + f.phone.replace(/[^0-9+]/g, '')} onClick={e => e.stopPropagation()}><Phone size={14} /></a> : <span className="call off"><Phone size={14} /></span>}
      </div>)}
      <p className="fine">Names, locations and phone numbers from OpenStreetMap: verify before relying on them. Capability, beds and ambulance fields are demo assumptions to be filled in by the Panchayat with the Block Medical Officer.</p>
    </div>
    <div className="card"><h3><Users size={15} /> First responders in the village <small>demo roster</small></h3>
      {NAHRA.responders.map(r => <div key={r.id} className="facility" onClick={() => focusOn([r.at])}>
        <span className="ficon resp">+</span><span className="grow"><b>{r.role}</b><small>{r.place} · {r.kit}</small></span>
        <em>{(distance(c, r.at) / 1000).toFixed(1)} km</em></div>)}
      <p className="fine">Recommended: train 2 volunteers per village in Basic Trauma Life Support and register them as Good Samaritans (protected under Section 134A, Motor Vehicles Act).</p>
    </div>
    <div className="card"><h3><Phone size={15} /> Emergency numbers</h3>
      <div className="numbers"><a href="tel:108"><b>108</b>Ambulance</a><a href="tel:112"><b>112</b>Emergency</a><a href="tel:100"><b>100</b>Police</a><a href="tel:1033"><b>1033</b>NHAI helpline</a></div>
    </div>
    <a className="ghost reset" href="#/drive"><MapIcon size={14} />Test crash detection in Drive demo</a>
  </div>
}

/** Where the live data lives: shared Neon Postgres (deployed) or this browser only. */
function SyncChip() {
  const sync = useSync()
  const [db, setDb] = useState<{ roads: number; hazards: number; facilities: number; live_events: number } | null>(null)
  useEffect(() => {
    if (sync.mode !== 'cloud') return
    let on = true
    fetch('/api/health').then(r => r.json()).then(j => { if (on && j.ok) setDb(j) }).catch(() => {})
    return () => { on = false }
  }, [sync.mode])
  if (sync.mode === 'connecting') return <div className="sync-chip">Connecting to live database…</div>
  if (sync.mode === 'local') return <div className="sync-chip local" title="No API found: data is kept in this browser and synced between its tabs">● Offline demo · this browser only</div>
  return <div className="sync-chip live" title="Every device reads and writes the same event log in Postgres">
    ● Live · Neon Postgres{db ? ` · ${db.roads} roads · ${db.hazards} surveyed hazards · ${db.facilities} facilities` : ''}{sync.pending ? ` · ${sync.pending} syncing` : ''}</div>
}
