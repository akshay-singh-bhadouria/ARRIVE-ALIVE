// Transparent road-risk index (0–100) and intervention planner for the
// Panchayat portal. This is a PRIORITISATION heuristic for a Gram Sachiv,
// not a validated crash-prediction model. Weights are documented in README.
import { NAHRA } from './nahra.generated'
import type { Hazard, HazardType, Road } from './types'

export type RiskPart = { key: string; label: string; points: number; max: number; why: string }
export type Risk = { score: number; band: 'Critical' | 'High' | 'Moderate' | 'Low'; parts: RiskPart[] }

export const bandColor: Record<Risk['band'], string> = { Critical: '#DC2626', High: '#F97316', Moderate: '#E8AA46', Low: '#65A30D' }

const cap = (v: number, m: number) => Math.round(Math.max(0, Math.min(m, v)) * 10) / 10

export function roadRisk(road: Road, hazards: Hazard[]): Risk {
  const open = hazards.filter(h => h.roadId === road.id && h.status !== 'resolved')
  const crashes = NAHRA.crashes.filter(c => c.roadId === road.id)
  const t = road.telemetry
  const unsigned = road.curves.filter(c => !c.signed && c.advisory < road.speedLimit)
  const fatal = crashes.filter(c => c.severity === 'fatal').length, grievous = crashes.filter(c => c.severity === 'grievous').length
  const exposure = open.filter(h => h.type === 'school' || h.type === 'junction').length
  const parts: RiskPart[] = [
    { key: 'speed', label: 'Speeding', max: 30, points: cap(t.overspeedShare * 60 + Math.max(0, t.p85 - road.speedLimit) / road.speedLimit * 30, 30),
      why: `${Math.round(t.overspeedShare * 100)}% of trips over limit; 85th-percentile ${t.p85} km/h vs limit ${road.speedLimit}` },
    { key: 'crash', label: 'Crash history (24 mo)', max: 25, points: cap(fatal * 10 + grievous * 5 + (crashes.length - fatal - grievous) * 2, 25),
      why: `${crashes.length} crashes · ${fatal} fatal · ${grievous} grievous` },
    { key: 'hazard', label: 'Open hazards', max: 20, points: cap(open.reduce((a, h) => a + h.severity * 2.5, 0), 20),
      why: `${open.length} open (${open.filter(h => h.type === 'pothole').length} pothole sites)` },
    { key: 'curve', label: 'Unsigned sharp curves', max: 10, points: cap(unsigned.length / Math.max(road.lengthKm, 0.5) * 4, 10),
      why: `${unsigned.length} curves need chevrons (safe speed below limit)` },
    { key: 'surface', label: 'Surface, lighting, condition', max: 10,
      points: cap((road.surface === 'kachcha' ? 5 : road.surface === 'partly' ? 3 : 0) + (1 - road.litShare) * 2 + (5 - road.condition) * 0.75, 10),
      why: `${road.surface === 'pucca' ? 'Pucca' : road.surface === 'kachcha' ? 'Kachcha' : 'Partly pucca'} · ${Math.round(road.litShare * 100)}% lit · condition ${road.condition}/5` },
    { key: 'exposure', label: 'Vulnerable users', max: 5, points: cap(exposure * 2.5, 5), why: `${exposure} school / junction exposure points` },
  ]
  const score = Math.round(parts.reduce((a, p) => a + p.points, 0))
  return { score, parts, band: score >= 55 ? 'Critical' : score >= 38 ? 'High' : score >= 20 ? 'Moderate' : 'Low' }
}

// Indicative unit costs (2026, ₹, rural MP) — to be replaced by the district Schedule of Rates.
// CMF = crash modification factor (share of target crashes remaining), indicative values
// from the FHWA CMF Clearinghouse / iRAP countermeasure literature; needs local validation.
type Fix = { title: string; titleHi: string; cost: number; fund: string; cmf: number; target: string }
const fixes: Record<HazardType, (h: Hazard) => Fix> = {
  pothole: h => ({ title: `Patch ${h.count ?? 1} pothole(s), ~${h.areaM2 ?? 1} m² (cold-mix)`, titleHi: 'गड्ढों की मरम्मत', cost: Math.max(2500, Math.round((h.areaM2 ?? 1) * 950 / 100) * 100), fund: 'PWD maintenance / 15th FC tied grant', cmf: 0.8, target: 'two-wheeler falls' }),
  school: () => ({ title: 'School-zone kit: 25 km/h signs, zebra, 2 rumble-strip sets, warden', titleHi: 'स्कूल ज़ोन किट', cost: 48000, fund: '15th FC tied grant / Road Safety Fund', cmf: 0.6, target: 'pedestrian (child) crashes' }),
  junction: () => ({ title: 'Junction treatment: STOP sign, studs, rumble strips, solar blinker, mirror', titleHi: 'चौराहा सुधार', cost: 62000, fund: 'PWD / District Road Safety Committee', cmf: 0.65, target: 'turning crashes' }),
  speed_breaker_unmarked: () => ({ title: 'Paint breaker (thermoplastic) + advance warning sign', titleHi: 'स्पीड ब्रेकर पेंट व बोर्ड', cost: 6500, fund: 'Gram Panchayat own funds', cmf: 0.8, target: 'night two-wheeler falls' }),
  cattle: () => ({ title: 'Cattle-caution signs + reflective collars (gaushala tie-up)', titleHi: 'मवेशी चेतावनी बोर्ड व रिफ्लेक्टिव पट्टे', cost: 9000, fund: 'Gram Panchayat / Animal Husbandry Dept.', cmf: 0.75, target: 'night animal collisions' }),
  unlit: () => ({ title: '10 solar street lights + retro-reflective road studs', titleHi: '10 सोलर स्ट्रीट लाइट', cost: 260000, fund: '15th FC untied grant / MLA LAD', cmf: 0.7, target: 'night crashes' }),
  missing_sign: () => ({ title: '"Village ahead" + speed-limit sign pair (both directions)', titleHi: 'गाँव/गति सीमा बोर्ड', cost: 9000, fund: 'PWD', cmf: 0.9, target: 'speed-related crashes' }),
  narrow_bridge: () => ({ title: 'Object hazard markers, parapet paint, delineators', titleHi: 'पुलिया पर हैज़र्ड मार्कर', cost: 26000, fund: 'PWD', cmf: 0.7, target: 'run-off / culvert crashes' }),
  broken_shoulder: () => ({ title: 'Fill & compact shoulder with murram (100 m)', titleHi: 'किनारे की भराई (मनरेगा)', cost: 40000, fund: 'MGNREGA convergence', cmf: 0.8, target: 'edge-drop skids' }),
  encroachment: () => ({ title: 'Notice & remove material from carriageway', titleHi: 'सड़क से अवरोध हटाना', cost: 0, fund: 'GP order (no cost)', cmf: 0.9, target: 'obstruction crashes' }),
  waterlogging: () => ({ title: 'Raise level + side drain / pipe culvert', titleHi: 'नाली व पुलिया निर्माण (मनरेगा)', cost: 150000, fund: 'MGNREGA / PMGSY maintenance', cmf: 0.85, target: 'skids, road closure' }),
  crash_site: () => ({ title: 'Site inspection by PWD + police', titleHi: 'स्थल निरीक्षण', cost: 0, fund: 'District Road Safety Committee', cmf: 1, target: '—' }),
}

export type Action = Fix & { id: string; roadId: string; hazardId?: string; priority: number; km: number }

export function interventions(road: Road, hazards: Hazard[]): Action[] {
  const risk = roadRisk(road, hazards)
  const out: Action[] = hazards.filter(h => h.roadId === road.id && h.status !== 'resolved')
    .map(h => ({ ...fixes[h.type](h), id: 'A-' + h.id, roadId: road.id, hazardId: h.id, km: h.km, priority: 0 }))
  const unsigned = road.curves.filter(c => !c.signed && c.advisory < road.speedLimit)
  if (unsigned.length) out.push({ id: 'A-' + road.id + '-curves', roadId: road.id, km: unsigned[0].km, priority: 0,
    title: `Chevrons + curve-warning signs on ${unsigned.length} sharp curve(s)`, titleHi: 'तीखे मोड़ों पर शेवरॉन बोर्ड',
    cost: unsigned.length * 15000, fund: 'PWD / Road Safety Fund', cmf: 0.75, target: 'run-off-road curve crashes' })
  if (road.telemetry.overspeedShare >= 0.2) out.push({ id: 'A-' + road.id + '-speed', roadId: road.id, km: 0, priority: 0,
    title: 'Speed management: limit repeaters + transverse bar markings at village entries', titleHi: 'गति प्रबंधन: बोर्ड व ट्रांसवर्स बार मार्किंग',
    cost: 38000, fund: 'PWD / District Road Safety Committee', cmf: 0.8, target: 'speed-related crashes' })
  if (road.surface !== 'pucca') out.push({ id: 'A-' + road.id + '-upgrade', roadId: road.id, km: 0, priority: 0,
    title: `Upgrade ${road.lengthKm} km ${road.surface === 'kachcha' ? 'earthen' : 'gravel'} road to WBM with side drains`, titleHi: 'कच्ची सड़क को पक्का करना',
    cost: Math.round(road.lengthKm * 1800000 / 100000) * 100000, fund: 'PMGSY-IV / MGNREGA convergence', cmf: 0.85, target: 'all-weather access, skids' })
  // Priority = (risk reduction share × road risk) per lakh rupees, with a floor so cheap fixes rank high.
  for (const a of out) a.priority = Math.round((1 - a.cmf) * risk.score * 100 / Math.max(0.05, a.cost / 100000)) / 100
  return out.sort((a, b) => b.priority - a.priority)
}

export function goldenHour() {
  const f = NAHRA.facilities
  const firstCare = f.filter(x => x.ambulance)[0]
  const trauma = f.filter(x => x.trauma)[0]
  return { firstCare, trauma, ambulanceEta: firstCare.etaMin, traumaEta: trauma.etaMin + firstCare.etaMin }
}
