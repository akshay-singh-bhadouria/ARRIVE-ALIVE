import { useEffect, useMemo, useRef, useState } from 'react'
import { Ambulance, CheckCircle2, HeartPulse, MapPin, Phone, Share2, ShieldCheck, Siren, Users, X } from 'lucide-react'
import { NAHRA } from '../data/nahra.generated'
import { actions, roadName } from '../data/store'
import type { LngLat } from '../data/types'
import { distance } from './geo'
import { buzz, say, type Lang } from './voice'
import { VillageMap, basePins } from './VillageMap'
import './village.css'

export type EmergencyInput = { at: LngLat; roadId: string | null; trigger: 'sos' | 'crash-detect'; speedBefore?: number | null; gForce?: number | null }

export function nearestHelp(at: LngLat) {
  const withEta = NAHRA.facilities.map(f => { const km = distance(at, f.at) * 1.3 / 1000; return { ...f, km, eta: Math.round(km / 42 * 60 + 4) } })
    .sort((a, b) => a.km - b.km)
  const ambulance = withEta.find(f => f.ambulance)!
  const trauma = withEta.find(f => f.trauma)!
  const firstCare = withEta[0]
  const responders = NAHRA.responders.map(r => ({ ...r, m: distance(at, r.at) })).sort((a, b) => a.m - b.m).slice(0, 3)
  return { ambulance, trauma, firstCare, responders }
}

const firstAid: [string, string][] = [
  ['Make the scene safe: hazard lights, warning triangle 50 m behind, switch off engine.', 'जगह सुरक्षित करें: हैज़र्ड लाइट, 50 मीटर पीछे चेतावनी त्रिकोण, इंजन बंद करें।'],
  ['Do NOT remove a rider’s helmet or move the neck unless there is fire or no breathing.', 'हेलमेट न उतारें, गर्दन न हिलाएँ, जब तक आग या साँस बंद होने का खतरा न हो।'],
  ['Press firmly on bleeding wounds with a clean cloth for 10 minutes.', 'खून बहने वाले घाव पर साफ कपड़े से 10 मिनट कसकर दबाएँ।'],
  ['If unconscious but breathing, roll onto side (recovery position) keeping head-neck aligned.', 'बेहोश पर साँस चल रही हो तो सिर-गर्दन सीधा रखते हुए करवट दिलाएँ।'],
  ['Keep the person warm, give nothing to eat or drink, and stay with them until the ambulance arrives.', 'व्यक्ति को गर्म रखें, कुछ खाने-पीने को न दें, एम्बुलेंस आने तक साथ रहें।'],
]

export function EmergencyFlow({ input, lang = 'en', voice = true, onClose }: { input: EmergencyInput; lang?: Lang; voice?: boolean; onClose: () => void }) {
  const [phase, setPhase] = useState<'countdown' | 'active' | 'cancelled'>(input.trigger === 'crash-detect' ? 'countdown' : 'active')
  const [count, setCount] = useState(10)
  const [now, setNow] = useState(Date.now())
  const start = useRef(Date.now())
  const created = useRef<string | null>(null)
  const help = useMemo(() => nearestHelp(input.at), [input.at])

  useEffect(() => {
    if (phase !== 'countdown') return
    buzz([400, 200, 400, 200, 400])
    say(lang === 'hi' ? 'दुर्घटना का पता चला। क्या आप ठीक हैं? दस सेकंड में मदद बुलाई जाएगी।' : 'Crash detected. Are you okay? Help will be called in ten seconds.', lang, voice, true)
    const t = window.setInterval(() => setCount(c => c - 1), 1000)
    return () => window.clearInterval(t)
  }, [phase, lang, voice])
  useEffect(() => { if (phase === 'countdown' && count <= 0) setPhase('active') }, [count, phase])
  useEffect(() => {
    if (phase !== 'active' || created.current) return
    created.current = actions.incident({ at: input.at, roadId: input.roadId, trigger: input.trigger, speedBefore: input.speedBefore ?? null, gForce: input.gForce ?? null,
      hospitalId: help.ambulance.id, responderIds: help.responders.map(r => r.id) })
    say(lang === 'hi' ? `मदद भेजी जा रही है। एम्बुलेंस लगभग ${help.ambulance.eta} मिनट में। पास के स्वयंसेवकों को सूचना दी गई।`
      : `Help is on the way. Ambulance in about ${help.ambulance.eta} minutes. Nearby volunteers have been alerted.`, lang, voice, true)
  }, [phase, input, help, lang, voice])
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t) }, [])

  const elapsed = Math.floor((now - start.current) / 1000)
  const left = Math.max(0, 3600 - elapsed)
  const maps = `https://maps.google.com/?q=${input.at[1].toFixed(5)},${input.at[0].toFixed(5)}`
  const text = `EMERGENCY: road crash on ${input.roadId ? roadName(input.roadId) : 'road'} near Nahra, Patan (Jabalpur). Location: ${maps}`
  async function share() {
    try { if (navigator.share) await navigator.share({ title: 'Emergency', text }); else await navigator.clipboard.writeText(text) } catch { /* cancelled */ }
  }

  if (phase === 'countdown') return <div className="emg-overlay" role="alertdialog" aria-label="Crash detected">
    <div className="emg-count">
      <Siren size={40} />
      <h2>{lang === 'hi' ? 'दुर्घटना का पता चला' : 'Crash detected'}</h2>
      <p>{input.gForce ? `${input.gForce} g deceleration` : ''}{input.speedBefore ? ` from ${Math.round(input.speedBefore)} km/h` : ''}</p>
      <div className="ring"><span>{count}</span></div>
      <p>{lang === 'hi' ? 'मदद अपने आप बुलाई जाएगी' : 'Calling for help automatically'}</p>
      <div className="row">
        <button className="ok" onClick={() => { setPhase('cancelled'); onClose() }}>{lang === 'hi' ? 'मैं ठीक हूँ' : "I'm OK, cancel"}</button>
        <button className="go" onClick={() => setPhase('active')}>{lang === 'hi' ? 'अभी मदद भेजें' : 'Send help now'}</button>
      </div>
    </div>
  </div>

  return <div className="emg-overlay" role="dialog" aria-label="Emergency assistance">
    <div className="emg">
      <header className="emg-head">
        <Siren size={20} /><div><b>{input.trigger === 'crash-detect' ? 'Auto crash alert sent' : 'SOS sent'}</b><small>{input.roadId ? roadName(input.roadId) : 'Current location'} · {input.at[1].toFixed(4)}, {input.at[0].toFixed(4)}</small></div>
        <div className="gh"><small>Golden hour</small><b>{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</b></div>
        <button className="x" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </header>
      <div className="emg-grid">
        <div className="emg-col">
          <a className="call108" href="tel:108"><Phone size={20} />Call 108 Ambulance</a>
          <div className="emg-actions"><a href="tel:112">112 Emergency</a><button onClick={share}><Share2 size={14} />Share location</button></div>
          <div className="emg-card"><h4><CheckCircle2 size={15} />Done automatically</h4>
            <ul className="done">
              <li>Location & road sent to Gram Panchayat desk</li>
              <li>{help.responders.length} nearest first responders alerted</li>
              <li>Pre-alert to {help.ambulance.name}</li>
              <li>Crash marked as blackspot evidence for the road</li>
            </ul></div>
          <div className="emg-card"><h4><Ambulance size={15} />Nearest help</h4>
            <Help icon="A" title={help.ambulance.name} sub={`Ambulance base · ${help.ambulance.km.toFixed(1)} km`} eta={help.ambulance.eta} phone={help.ambulance.phone} />
            {help.firstCare.id !== help.ambulance.id && <Help icon="H" title={help.firstCare.name} sub={`Stabilisation · ${help.firstCare.km.toFixed(1)} km`} eta={help.firstCare.eta} phone={help.firstCare.phone} />}
            <Help icon="T" title={help.trauma.name} sub={`Trauma care · ${help.trauma.km.toFixed(1)} km`} eta={help.trauma.eta} phone={help.trauma.phone} trauma />
          </div>
          <div className="emg-card"><h4><Users size={15} />Volunteers alerted</h4>
            {help.responders.map(r => <div key={r.id} className="help"><span className="ficon resp">+</span><span className="grow"><b>{r.role}</b><small>{r.place} · {r.kit}</small></span><em>{(r.m / 1000).toFixed(1)} km</em></div>)}
          </div>
        </div>
        <div className="emg-col">
          <VillageMap className="emg-map" roadColors={Object.fromEntries(NAHRA.roads.map(r => [r.id, '#4b5a52']))}
            pins={[...basePins({ facilities: true, responders: true, villages: false }), { id: 'me', at: input.at, kind: 'incident', html: 'SOS', title: 'Crash location' }]}
            line={[input.at, help.ambulance.at]} lineColor="#60A5FA" focus={[input.at, help.ambulance.at]} />
          <div className="emg-card"><h4><HeartPulse size={15} />First aid until help arrives</h4>
            <ol className="aid">{firstAid.map(([en, hi]) => <li key={en}>{lang === 'hi' ? hi : en}<small>{lang === 'hi' ? en : hi}</small></li>)}</ol>
          </div>
          <p className="fine"><ShieldCheck size={13} /> Good Samaritans who help crash victims are legally protected (Section 134A, Motor Vehicles Act). No police or hospital may detain them. <MapPin size={12} /> Route line is straight-line, approximate.</p>
        </div>
      </div>
    </div>
  </div>
}

function Help({ icon, title, sub, eta, phone, trauma }: { icon: string; title: string; sub: string; eta: number; phone: string | null; trauma?: boolean }) {
  return <div className="help"><span className={'ficon' + (trauma ? ' trauma' : '')}>{icon}</span><span className="grow"><b>{title}</b><small>{sub}</small></span>
    <em>~{eta} min</em>{phone ? <a className="call" href={'tel:' + phone.replace(/[^0-9+]/g, '')}><Phone size={14} /></a> : null}</div>
}
