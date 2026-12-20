// Vertical 2: driver alert app, demonstrated on a simulated drive over the REAL
// OSM geometry of MDR-3720 → SH-21A → Nahra village road. The alert engine is
// the same one a phone would run on live GPS: it only needs position along the
// road, speed, and the shared hazard / zone data published by the Panchayat.
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Bike, Gauge, Megaphone, Moon, Pause, Play, RotateCcw, Siren, Sun, Volume2, VolumeX, Zap } from 'lucide-react'
import { NAHRA } from '../data/nahra.generated'
import { actions, hazardMeta, roadName, useStore, getState } from '../data/store'
import type { Hazard, HazardType, LngLat, Zone } from '../data/types'
import { cumulative, headingAt, pointAt, project, turn } from './geo'
import { VillageMap, hazardPins, basePins } from './VillageMap'
import { EmergencyFlow, type EmergencyInput } from './Emergency'
import { beep, buzz, say, type Lang } from './voice'
import './village.css'

const PATH = NAHRA.drive.path
const CUM = cumulative(PATH)
const LEN = CUM[CUM.length - 1]
const roadCum = Object.fromEntries(NAHRA.roads.map(r => [r.id, cumulative(r.geometry)]))

type Item = { key: string; d: number; kind: 'hazard' | 'curve' | 'blackspot'; type?: HazardType; hazard?: Hazard; fixed?: boolean
  safe: number; dir?: 'left' | 'right'; advisory?: number; crashes?: number }
export type Alert = { id: string; kind: 'overspeed' | 'hazard' | 'curve' | 'blackspot' | 'zone' | 'broadcast' | 'fixed' | 'report'
  title: string; sub: string; color: string; glyph: string; d?: number; time: number }

const safeFor: Partial<Record<HazardType, number>> = { pothole: 25, school: 25, junction: 35, speed_breaker_unmarked: 15, cattle: 30, narrow_bridge: 30, broken_shoulder: 35, waterlogging: 20, encroachment: 30 }

function zoneAt(d: number): Zone {
  // Where zones overlap (e.g. school zone inside a village stretch) the lowest limit applies.
  d = Math.max(0, d)
  let z: Zone | null = null
  for (const x of NAHRA.drive.zones) if (d >= x.from && d < x.to && (!z || x.limit <= z.limit)) z = x
  return z ?? NAHRA.drive.zones[0]
}

function buildItems(hazards: Hazard[], night: boolean): Item[] {
  const items: Item[] = []
  const seen = new Set<string>()
  for (const e of NAHRA.drive.events) {
    if (e.kind === 'hazard') {
      const h = hazards.find(x => x.id === e.ref)
      if (!h) continue
      if (h.type === 'unlit' && !night) continue
      seen.add(h.id)
      items.push({ key: h.id, d: e.d, kind: 'hazard', type: h.type, hazard: h, fixed: h.status === 'resolved', safe: safeFor[h.type] ?? 40 })
    } else if (e.kind === 'curve') {
      const c = NAHRA.roads.flatMap(r => r.curves).find(x => x.id === e.ref)
      if (!c) continue
      const t = turn(headingAt(PATH, CUM, e.d - 30, 20), headingAt(PATH, CUM, e.d + 30, 20))
      items.push({ key: c.id, d: e.d, kind: 'curve', safe: c.advisory, advisory: c.advisory, dir: t < 0 ? 'left' : 'right' })
    }
  }
  // Blackspots: group crashes along the route within 200 m.
  const bs = NAHRA.drive.events.filter(e => e.kind === 'blackspot').sort((a, b) => a.d - b.d)
  for (let i = 0; i < bs.length;) {
    let j = i; while (j + 1 < bs.length && bs[j + 1].d - bs[i].d < 200) j++
    items.push({ key: 'B' + bs[i].ref, d: bs[i].d, kind: 'blackspot', safe: 999, crashes: j - i + 1 })
    i = j + 1
  }
  // Live reports made after the data was generated (from other drivers / citizens).
  for (const h of hazards) {
    if (seen.has(h.id) || h.source !== 'live' || h.status === 'resolved') continue
    const p = project(PATH, CUM, h.at)
    if (p.d < 35) items.push({ key: h.id, d: p.at, kind: 'hazard', type: h.type, hazard: h, safe: safeFor[h.type] ?? 40 })
  }
  return items.sort((a, b) => a.d - b.d)
}

const r10 = (m: number) => Math.max(10, Math.round(m / 10) * 10)
function phrase(i: Item, m: number, lang: Lang): { title: string; sub: string; speak: string } {
  const dist = r10(m)
  if (i.kind === 'curve') {
    const dirHi = i.dir === 'left' ? 'बायाँ' : 'दायाँ'
    return { title: `Sharp ${i.dir} curve`, sub: `${dist} m · safe speed ${i.advisory} km/h`,
      speak: lang === 'hi' ? `${dist} मीटर आगे तीखा ${dirHi} मोड़। सुरक्षित गति ${i.advisory}।` : `Sharp ${i.dir} curve in ${dist} metres. Safe speed ${i.advisory}.` }
  }
  if (i.kind === 'blackspot') return { title: 'Accident-prone spot', sub: `${i.crashes} crash${i.crashes! > 1 ? 'es' : ''} here in 2 years`,
    speak: lang === 'hi' ? `दुर्घटना संभावित क्षेत्र। यहाँ ${i.crashes} दुर्घटनाएँ हो चुकी हैं। सावधान रहें।` : `Accident-prone spot ahead. ${i.crashes} crashes here recently. Take care.` }
  const meta = hazardMeta[i.type!]
  if (i.type === 'school') return { title: 'School zone ahead', sub: `${dist} m · children crossing · 25 km/h`,
    speak: lang === 'hi' ? `आगे स्कूल क्षेत्र है। बच्चे सड़क पार करते हैं। गति पच्चीस रखें।` : `School zone ahead. Children crossing. Slow to twenty five.` }
  const extra = i.hazard?.depthCm ? ` · ~${i.hazard.depthCm} cm deep` : ''
  return { title: `${meta.label} ahead`, sub: `${dist} m${extra} · ${i.hazard?.confirmations ?? 1}× reported`,
    speak: lang === 'hi' ? `${dist} मीटर आगे ${meta.hi}। धीरे चलें।` : `${meta.label} in ${dist} metres. Slow down.` }
}

type Sim = { d: number; v: number; t: number; alerted: Set<string>; zone: string; lastLimit: number; overSince: number | null; lastOverVoice: number
  logged: Set<string>; warnedZones: Set<string>; maxV: number; overSec: number; alerts: number; heeded: number; fixedSeen: number; seenBroadcast: Set<string>; start: number; done: boolean; obey: Map<string, number> }
const fresh = (): Sim => ({ d: 0, v: 9, t: 0, alerted: new Set(), zone: '', lastLimit: 60, overSince: null, lastOverVoice: 0, logged: new Set(), warnedZones: new Set(), maxV: 0, overSec: 0,
  alerts: 0, heeded: 0, fixedSeen: 0, seenBroadcast: new Set(getState().broadcasts.map(b => b.id)), start: Date.now(), done: false, obey: new Map() })

export function DriveDemo() {
  const store = useStore()
  const [running, setRunning] = useState(false)
  const [warp, setWarp] = useState(4)
  const [mode, setMode] = useState<'auto' | 'manual'>('auto')
  const [manual, setManual] = useState(60)
  const [responds, setResponds] = useState(true)
  const [lang, setLang] = useState<Lang>('en')
  const [voice, setVoice] = useState(true)
  const [night, setNight] = useState(true)
  const [follow, setFollow] = useState(true)
  const [log, setLog] = useState<Alert[]>([])
  const [banner, setBanner] = useState<Alert | null>(null)
  const [emg, setEmg] = useState<EmergencyInput | null>(null)
  const [, setFrame] = useState(0)
  const sim = useRef<Sim>(fresh())
  const cfg = useRef({ warp, mode, manual, responds, lang, voice, night })
  cfg.current = { warp, mode, manual, responds, lang, voice, night }
  const items = useMemo(() => buildItems(store.hazards, night), [store.hazards, night])
  const itemsRef = useRef(items); itemsRef.current = items

  function push(a: Omit<Alert, 'id' | 'time'>, speak?: string, urgent = false) {
    const al = { ...a, id: Math.random().toString(36).slice(2), time: Date.now() }
    setLog(l => [al, ...l].slice(0, 40))
    setBanner(al)
    if (speak) { say(speak, cfg.current.lang, cfg.current.voice, urgent); buzz(urgent ? [250, 120, 250] : 180) }
    else if (a.kind !== 'fixed') beep(660, 120)
  }

  // simulation loop
  useEffect(() => {
    if (!running) return
    let raf = 0, last = performance.now(), lastPaint = 0
    const step = (now: number) => {
      const s = sim.current, c = cfg.current
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)) * c.warp
      last = now
      const zone = zoneAt(s.d), limit = zone.limit
      const L = Math.max(140, s.v * 7 + s.v * s.v / 5)
      const ahead = itemsRef.current.filter(i => i.d > s.d - 5 && i.d - s.d < L)
      // new alerts
      for (const i of ahead) {
        if (s.alerted.has(i.key)) continue
        s.alerted.add(i.key)
        if (i.fixed) {
          s.fixedSeen++
          push({ kind: 'fixed', title: `${hazardMeta[i.type!].label} repaired`, sub: 'Fixed by Gram Panchayat / PWD, no alert needed', color: '#65A30D', glyph: '✓', d: i.d })
          continue
        }
        const p = phrase(i, i.d - s.d, c.lang)
        s.alerts++
        if (c.responds) s.obey.set(i.key, i.d)
        push({ kind: i.kind, title: p.title, sub: p.sub, d: i.d,
          color: i.kind === 'curve' ? '#F97316' : i.kind === 'blackspot' ? '#DC2626' : hazardMeta[i.type!].color,
          glyph: i.kind === 'curve' ? (i.dir === 'left' ? '↰' : '↱') : i.kind === 'blackspot' ? '✖' : hazardMeta[i.type!].glyph }, p.speak)
      }
      // zone change
      if (zone.label !== s.zone) {
        if (s.zone && limit < s.lastLimit) push({ kind: 'zone', title: `Speed limit ${limit}`, sub: zone.label, color: '#E5E7EB', glyph: String(limit) },
          c.lang === 'hi' ? `${zone.label === 'Nahra village road' ? 'गाँव की सड़क' : 'गाँव क्षेत्र'}। गति सीमा ${limit}।` : `${zone.label}. Speed limit ${limit}.`)
        if (s.zone && limit < s.lastLimit && c.responds) s.warnedZones.add(zone.label)   // heeds the "speed limit" voice prompt
        s.zone = zone.label; s.lastLimit = limit
      }
      // driver model
      let target = c.mode === 'manual' ? c.manual : limit * (limit >= 60 ? 1.18 : 1.3)
      if (c.mode === 'auto') {
        for (const i of itemsRef.current) {
          if (i.fixed || i.d < s.d - 15 || i.d - s.d > L + 40) continue
          if (c.responds && s.obey.has(i.key)) target = Math.min(target, i.kind === 'blackspot' ? limit : i.safe)
          else if (i.kind === 'curve') target = Math.min(target, i.safe * 1.4)          // physics forces some slowing anyway
        }
        // A driver who heeds alerts drops below the limit once warned and keeps to it for the rest of the zone.
        if (c.responds && s.warnedZones.has(zone.label)) target = Math.min(target, limit - 4)
      }
      const dv = Math.max(-3.2 * dt, Math.min(1.3 * dt, target / 3.6 - s.v))
      s.v = Math.max(0, s.v + dv)
      s.d += s.v * dt; s.t += dt
      const kmh = s.v * 3.6
      s.maxV = Math.max(s.maxV, kmh)
      // overspeed
      if (kmh > limit + 2) {
        s.overSec += dt
        if (s.overSince === null) s.overSince = s.t
        if (Date.now() - s.lastOverVoice > 6000) {
          s.lastOverVoice = Date.now()
          s.warnedZones.add(zone.label)
          push({ kind: 'overspeed', title: 'Over speed limit', sub: `${Math.round(kmh)} km/h in ${limit} zone`, color: '#DC2626', glyph: '!' },
            c.lang === 'hi' ? `आप गति सीमा ${limit} से तेज़ हैं। कृपया धीमे चलें।` : `You are over the speed limit of ${limit}. Slow down.`, true)
        }
        const key = zone.label + '|' + Math.floor(s.d / 400)
        if (s.t - (s.overSince ?? s.t) > 2 && !s.logged.has(key)) {
          s.logged.add(key)
          actions.speeding({ at: pointAt(PATH, CUM, s.d), roadId: zone.road, speed: kmh, limit, label: `${roadName(zone.road)} · ${zone.label}` })
        }
      } else if (s.overSince !== null) { s.overSince = null; if (c.responds) s.heeded++ }
      // broadcasts from the Panchayat
      for (const b of getState().broadcasts) {
        if (s.seenBroadcast.has(b.id)) continue
        s.seenBroadcast.add(b.id)
        push({ kind: 'broadcast', title: 'Gram Panchayat message', sub: b.text, color: '#B8EE65', glyph: '📢' },
          c.lang === 'hi' ? `ग्राम पंचायत संदेश। ${b.textHi}` : `Message from Gram Panchayat. ${b.text}`)
      }
      if (s.d >= LEN) { s.d = LEN; s.v = 0; s.done = true; setRunning(false); say(c.lang === 'hi' ? 'आप नहरा पहुँच गए। सुरक्षित यात्रा के लिए धन्यवाद।' : 'You have arrived at Nahra. Thank you for driving safely.', c.lang, c.voice) }
      if (now - lastPaint > 90) { lastPaint = now; setFrame(f => f + 1) }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [running])

  // React to broadcasts while paused too
  useEffect(() => {
    const s = sim.current
    for (const b of store.broadcasts) if (!s.seenBroadcast.has(b.id) && !running) {
      s.seenBroadcast.add(b.id)
      push({ kind: 'broadcast', title: 'Gram Panchayat message', sub: b.text, color: '#B8EE65', glyph: '📢' }, (cfg.current.lang === 'hi' ? 'ग्राम पंचायत संदेश। ' : 'Message from Gram Panchayat. ') + b.text)
    }
  }, [store.broadcasts])

  const s = sim.current
  const at = pointAt(PATH, CUM, s.d) as LngLat
  const heading = headingAt(PATH, CUM, s.d)
  const zone = zoneAt(s.d)
  const kmh = Math.round(s.v * 3.6)
  const over = kmh > zone.limit + 2
  const next = items.find(i => !i.fixed && i.d > s.d + 1)
  const route = useMemo(() => PATH, [])
  const pins = useMemo(() => [...basePins({ crashes: true }), ...hazardPins(store.hazards, h => h.status !== 'resolved')], [store.hazards])
  const roadColors = useMemo(() => Object.fromEntries(NAHRA.roads.map(r => [r.id, r.surface === 'kachcha' ? '#A16207' : '#5b6b62'])), [])

  function reset() { setRunning(false); sim.current = fresh(); setLog([]); setBanner(null); setFrame(f => f + 1) }
  function report(type: HazardType) {
    const roadId = zone.road, rc = roadCum[roadId], road = NAHRA.roads.find(r => r.id === roadId)!
    const km = project(road.geometry, rc, at).at / 1000
    actions.report({ type, at, roadId, km: +km.toFixed(2), severity: 2, note: `${hazardMeta[type].label} reported from driver app (one tap)`, by: 'driver-app' })
    push({ kind: 'report', title: 'Report sent to Gram Panchayat', sub: `${hazardMeta[type].label} · ${roadName(roadId)}`, color: '#B8EE65', glyph: '✓' })
  }
  function crash() {
    const speed = s.v * 3.6
    const g = Math.max(2.5, Math.round(s.v / 0.35 / 9.81 * 10) / 10)
    s.v = 0; setRunning(false)
    setEmg({ at, roadId: zone.road, trigger: 'crash-detect', speedBefore: speed, gForce: g })
  }
  const progress = s.d / LEN
  const score = Math.max(0, Math.round(100 - s.overSec / Math.max(1, s.t) * 160))

  return <div className="drive">
    <div className="phone">
      <div className="phone-notch" />
      <div className="screen">
        <div className="appbar">
          <b>ARRIVE <span className="text-accent">ALIVE</span></b>
          <div className="appbar-tools">
            <button onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} aria-label="Language">{lang === 'en' ? 'EN' : 'हि'}</button>
            <button onClick={() => setVoice(!voice)} aria-label={voice ? 'Mute voice' : 'Unmute voice'}>{voice ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
          </div>
        </div>
        <div className="screen-map">
          <VillageMap roadColors={roadColors} pins={pins} vehicle={{ at, heading }} follow={follow} line={route} lineColor="#B8EE65" day={!night}
            focus={s.d === 0 ? route : null} />
          {banner && Date.now() - banner.time < 7000 && <div className={'drive-banner ' + banner.kind} style={{ ['--c' as string]: banner.color }}>
            <span className="glyph">{banner.glyph}</span><span><b>{banner.title}</b><small>{banner.kind === 'hazard' || banner.kind === 'curve' ? (banner.d ? `${r10(Math.max(0, banner.d - s.d))} m · ` : '') + banner.sub.split(' · ').slice(1).join(' · ') : banner.sub}</small></span></div>}
          {over && <div className="over-flash" />}
          <button className="follow" onClick={() => setFollow(!follow)}>{follow ? 'Free map' : 'Follow'}</button>
        </div>
        <div className="dash">
          <div className={'speedo' + (over ? ' over' : '')}>
            <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" className="track" /><circle cx="60" cy="60" r="52" className="val"
              style={{ strokeDasharray: `${Math.min(1, kmh / 120) * 245} 400` }} /></svg>
            <b>{kmh}</b><small>km/h</small>
          </div>
          <div className="dlimit"><span>{zone.limit}</span><small>{zone.label}</small></div>
          <div className="nexthaz">
            {next ? <>
              <small>Next</small>
              <b>{next.kind === 'curve' ? `Sharp ${next.dir} curve` : next.kind === 'blackspot' ? 'Blackspot' : hazardMeta[next.type!].label}</b>
              <em>{r10(next.d - s.d)} m</em></> : <small>No hazards ahead</small>}
          </div>
        </div>
        <div className="roadline"><Bike size={14} />{roadName(zone.road)}<span>{(s.d / 1000).toFixed(1)} / {(LEN / 1000).toFixed(1)} km</span></div>
        <div className="reportbar">
          {(['pothole', 'cattle', 'encroachment', 'waterlogging'] as HazardType[]).map(t =>
            <button key={t} onClick={() => report(t)} title={'Report ' + hazardMeta[t].label}><span style={{ color: hazardMeta[t].color }}>{hazardMeta[t].glyph}</span>{hazardMeta[t].label.split(' ')[0]}</button>)}
          <button className="sosbtn" onClick={() => { setRunning(false); setEmg({ at, roadId: zone.road, trigger: 'sos', speedBefore: kmh }) }}><Siren size={15} />SOS</button>
        </div>
      </div>
    </div>

    <div className="drive-side">
      <div className="card">
        <h2>Village drive simulation · Nahra</h2>
        <p className="muted">Real OpenStreetMap geometry: <b>MDR-3720</b> westbound → <b>SH-21A</b> north → <b>Nahra village road</b> ({(LEN / 1000).toFixed(1)} km). Hazards come from the shared Panchayat data. Open the <a href="#/panchayat" target="_blank" rel="noreferrer">Panchayat portal</a> in another tab to watch reports and overspeeding arrive live.</p>
        <div className="progress"><i style={{ width: progress * 100 + '%' }} /></div>
        <div className="dcontrols">
          <button className="primary" onClick={() => { if (s.done) reset(); setRunning(!running); if (!running) say(lang === 'hi' ? 'यात्रा शुरू। सुरक्षित चलें।' : 'Drive started. Alerts are on.', lang, voice) }}>
            {running ? <><Pause size={16} />Pause</> : <><Play size={16} />{s.d > 0 && !s.done ? 'Resume' : 'Start drive'}</>}</button>
          <button onClick={reset}><RotateCcw size={16} />Reset</button>
          <button className="danger" onClick={crash} disabled={s.d === 0}><Zap size={16} />Simulate crash</button>
        </div>
        <div className="opts">
          <label>Time speed<select value={warp} onChange={e => setWarp(+e.target.value)}>{[1, 2, 4, 6, 8].map(w => <option key={w} value={w}>{w}×</option>)}</select></label>
          <label>Driver<select value={mode} onChange={e => setMode(e.target.value as 'auto' | 'manual')}><option value="auto">Auto (habitual speeder)</option><option value="manual">Manual throttle</option></select></label>
          {mode === 'manual' ? <label className="wide">Target speed <b>{manual} km/h</b><input type="range" min={0} max={110} step={5} value={manual} onChange={e => setManual(+e.target.value)} /></label>
            : <label className="check"><input type="checkbox" checked={responds} onChange={e => setResponds(e.target.checked)} />Driver responds to alerts</label>}
          <label className="check"><input type="checkbox" checked={night} onChange={e => setNight(e.target.checked)} />{night ? <Moon size={14} /> : <Sun size={14} />}Night drive</label>
        </div>
      </div>
      <div className="card stats">
        <div><span>Max speed</span><b>{Math.round(s.maxV)}</b><small>km/h</small></div>
        <div><span>Time over limit</span><b>{Math.round(s.overSec)}</b><small>s ({Math.round(s.overSec / Math.max(1, s.t) * 100)}%)</small></div>
        <div><span>Alerts</span><b>{s.alerts}</b><small>{s.fixedSeen} skipped (fixed)</small></div>
        <div><span>Safety score</span><b style={{ color: score > 80 ? '#65A30D' : score > 55 ? '#E8AA46' : '#DC2626' }}>{score}</b><small>/100</small></div>
      </div>
      {s.done && <div className="card done-card"><b>Trip complete.</b> {Math.round(s.overSec)} s over the limit, max {Math.round(s.maxV)} km/h.
        {responds ? ' Untick “Driver responds to alerts” and rerun to compare against a driver who ignores alerts.' : ' Tick “Driver responds to alerts” and rerun to see the difference.'}</div>}
      <div className="card">
        <h3>Alert log <small>voice + vibration on a real phone</small></h3>
        {log.length === 0 && <p className="muted">Press <b>Start drive</b>. Alerts fire ~7 s before each hazard, curve and blackspot, plus overspeed warnings against the zone limit.</p>}
        <div className="alog">{log.map(a => <div key={a.id} className={'alog-row ' + a.kind}><span className="glyph" style={{ background: a.color }}>{a.glyph}</span>
          <span><b>{a.title}</b><small>{a.sub}</small></span><em>{new Date(a.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</em></div>)}</div>
      </div>
      <div className="card fine-card">
        <p><AlertTriangle size={13} /> Simulation only: positions advance along the route at the simulated speed instead of reading GPS. The live GPS version of this engine is the <a href="#/">Navigate</a> tab (mapped limits, curves and hazards from OSM).</p>
        <p><Gauge size={13} /> Curve safe speeds use v = √(127·R·(e+f)) with e+f = 0.15. Zone limits: SH-21A 80, village stretch 50, MDR 60, school 25, village road 25 (demo assumptions).</p>
        <p><Megaphone size={13} /> In the portal, mark a pothole on MDR-3720 as <b>Mark fixed</b>, then reset and rerun. The alert disappears.</p>
      </div>
    </div>
    {emg && <EmergencyFlow input={emg} lang={lang} voice={voice} onClose={() => setEmg(null)} />}
  </div>
}
