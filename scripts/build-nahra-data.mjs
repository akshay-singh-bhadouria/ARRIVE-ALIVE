// Builds src/data/nahra.generated.ts from real OpenStreetMap extracts (data/osm)
// plus a clearly labelled DEMO Panchayat survey layer for Nahra (Nanhwara),
// Gram Panchayat Gwari, Patan tehsil, Jabalpur, Madhya Pradesh.
//
//   node scripts/build-nahra-data.mjs
//
// Real:  road geometry, road classes/refs, village points, health facility
//        locations and the phone numbers present in OSM.
// Demo:  potholes, obstacles, surface condition, crashes, speed telemetry,
//        volunteers and report history. Every demo record carries source:'demo'.
import { readFileSync, writeFileSync } from 'node:fs'

const osmRoads = JSON.parse(readFileSync('data/osm/roads-gwari-3km.json', 'utf8')).elements
const osmPlaces = JSON.parse(readFileSync('data/osm/places-facilities.json', 'utf8')).elements

// ---------- geometry helpers ----------
const R = 6371008.8
const rad = d => d * Math.PI / 180
function dist([lo1, la1], [lo2, la2]) {
  const x = rad(lo2 - lo1) * Math.cos(rad((la1 + la2) / 2))
  return Math.hypot(x, rad(la2 - la1)) * R
}
function bearing([lo1, la1], [lo2, la2]) {
  const y = Math.sin(rad(lo2 - lo1)) * Math.cos(rad(la2))
  const x = Math.cos(rad(la1)) * Math.sin(rad(la2)) - Math.sin(rad(la1)) * Math.cos(rad(la2)) * Math.cos(rad(lo2 - lo1))
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}
const turn = (a, b) => ((b - a + 540) % 360) - 180
function cumulative(line) {
  const c = [0]
  for (let i = 1; i < line.length; i++) c.push(c[i - 1] + dist(line[i - 1], line[i]))
  return c
}
function pointAt(line, cum, d) {
  d = Math.max(0, Math.min(d, cum.at(-1)))
  let i = cum.findIndex(v => v >= d)
  if (i <= 0) return line[0]
  const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
  return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]
}
const round = (p, n = 6) => p.map(v => +v.toFixed(n))
// Deterministic pseudo random so the demo is reproducible.
let seed = 20261220
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)

// Detect sharp curves: heading change over a +/-35 m window. Radius from chord/angle.
// Advisory speed from IRC:73 style formula v = sqrt(127 R (e + f)), e+f = 0.15.
function detectCurves(line) {
  const cum = cumulative(line)
  const found = []
  for (let d = 40; d < cum.at(-1) - 40; d += 10) {
    const a = pointAt(line, cum, d - 35), m = pointAt(line, cum, d), b = pointAt(line, cum, d + 35)
    const delta = Math.abs(turn(bearing(a, m), bearing(m, b)))
    if (delta < 40) continue
    const radius = 70 / rad(delta)
    const prev = found.at(-1)
    if (prev && d - prev.d < 80) { if (delta > prev.delta) Object.assign(prev, { d, delta, radius, at: m }); continue }
    found.push({ d, delta, radius, at: m })
  }
  return found.map(c => ({
    at: round(c.at), km: +(c.d / 1000).toFixed(2), angle: Math.round(c.delta),
    radiusM: Math.round(c.radius), advisory: Math.max(15, Math.floor(Math.sqrt(127 * c.radius * 0.15) / 5) * 5),
  }))
}

// ---------- roads ----------
const way = id => osmRoads.find(e => e.id === id)
const geom = e => e.geometry.map(g => [g.lon, g.lat])
const village = n => { const e = osmPlaces.find(p => p.tags?.name === n && p.tags.place); return [e.lon, e.lat] }
const GWARI = village('Gwari')
// Nanhwara is not mapped in OSM; Census places it ~6 km from Patan in GP Gwari.
// We use an approximate centre just north-east of Gwari and say so in the UI.
const NAHRA = [79.7092, 23.2248]

function jitterPath(a, b, n, amp) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = Math.sin(Math.PI * t) * amp * (rnd() - 0.5)
    pts.push(round([a[0] + (b[0] - a[0]) * t + w, a[1] + (b[1] - a[1]) * t + w * 0.6]))
  }
  return pts
}
function nearestOn(line, p) {
  let best = line[0], bd = Infinity
  for (const q of line) { const d = dist(p, q); if (d < bd) { bd = d; best = q } }
  return best
}

const sh = geom(way(192297090)), mdr = geom(way(1058949129)).reverse(), unc = geom(way(1336761754))
const SH_GWARI_KM = 8.7 // chainage of the Gwari / Nahra village junction on SH-21A (from OSM geometry)
const GWARI_JN = round(pointAt(sh, cumulative(sh), SH_GWARI_KM * 1000))
const ter = geom(way(1580564651)), trk = geom(way(1054487415)).reverse()

const roadSpecs = [
  { id: 'R1', osmId: 192297090, line: sh, name: 'SH-21A Jabalpur–Patan Road', nameHi: 'एसएच-21ए जबलपुर–पाटन मार्ग', ref: 'SH-21A',
    category: 'State Highway', owner: 'MPRDC / PWD', surface: 'pucca', surfaceDetail: 'Bituminous', widthM: 7, lanes: 2, limit: 80,
    lit: 0.04, condition: 3, avgSpeed: 64, p85: 82, overspeedShare: 0.31, users: 'Trucks, buses, tractors, two-wheelers' },
  { id: 'R2', osmId: 1058949129, line: mdr, name: 'MDR-3720 Gwari–Kumgawan Road', nameHi: 'एमडीआर-3720 ग्वारी–कुमगवां मार्ग', ref: 'MDR-3720',
    category: 'Major District Road', owner: 'PWD', surface: 'pucca', surfaceDetail: 'Bituminous (worn)', widthM: 5.5, lanes: 2, limit: 60,
    lit: 0, condition: 2, avgSpeed: 52, p85: 68, overspeedShare: 0.24, users: 'Two-wheelers, tractors, school vans' },
  { id: 'R3', osmId: 1580564651, line: ter, name: 'Khaira–Amarpur–Pipariya Road', nameHi: 'खैरा–अमरपुर–पिपरिया मार्ग',
    category: 'Rural Road (PMGSY)', owner: 'MPRRDA (PMGSY)', surface: 'pucca', surfaceDetail: 'Bituminous', widthM: 3.75, lanes: 1, limit: 50,
    lit: 0, condition: 3, avgSpeed: 44, p85: 58, overspeedShare: 0.19, users: 'Two-wheelers, autos, pedestrians' },
  { id: 'R4', osmId: 1336761754, line: unc, name: 'Kumgawan–Jamuniyan Link', nameHi: 'कुमगवां–जामुनिया संपर्क मार्ग',
    category: 'Village Road', owner: 'Gram Panchayat', surface: 'partly', surfaceDetail: 'Gravel / WBM', widthM: 3.5, lanes: 1, limit: 30,
    lit: 0, condition: 2, avgSpeed: 31, p85: 39, overspeedShare: 0.22, users: 'Two-wheelers, bullock carts, pedestrians' },
  { id: 'R5', osmId: 1054487415, line: trk, name: 'Sahsan–Noni Farm Track', nameHi: 'सहसन–नोनी खेत मार्ग',
    category: 'Farm Track', owner: 'Gram Panchayat', surface: 'kachcha', surfaceDetail: 'Earthen', widthM: 3, lanes: 1, limit: 20,
    lit: 0, condition: 1, avgSpeed: 22, p85: 29, overspeedShare: 0.12, users: 'Tractors, two-wheelers, cattle' },
  { id: 'R6', line: jitterPath(GWARI_JN, NAHRA, 6, 0.0012), name: 'Nahra Village Approach (CC Road)', nameHi: 'नहरा ग्राम पहुँच मार्ग (सीसी रोड)',
    category: 'Panchayat Road', owner: 'Gram Panchayat', surface: 'pucca', surfaceDetail: 'Cement concrete', widthM: 3.5, lanes: 1, limit: 25,
    lit: 0.4, condition: 4, avgSpeed: 27, p85: 34, overspeedShare: 0.28, users: 'Schoolchildren, two-wheelers, pedestrians' },
  { id: 'R7', line: jitterPath(NAHRA, round(nearestOn(mdr, [79.716, 23.213])), 9, 0.002), name: 'Nahra–MDR Kachcha Path', nameHi: 'नहरा–एमडीआर कच्चा मार्ग',
    category: 'Panchayat Road', owner: 'Gram Panchayat', surface: 'kachcha', surfaceDetail: 'Earthen (waterlogs in monsoon)', widthM: 3, lanes: 1, limit: 20,
    lit: 0, condition: 1, avgSpeed: 18, p85: 24, overspeedShare: 0.09, users: 'Farmers, tractors, two-wheelers' },
  { id: 'R8', line: jitterPath(NAHRA, village('Khaira'), 10, 0.0025), name: 'Nahra–Khaira Gravel Road', nameHi: 'नहरा–खैरा मुरम मार्ग',
    category: 'Panchayat Road', owner: 'Gram Panchayat', surface: 'partly', surfaceDetail: 'Murram / gravel', widthM: 3, lanes: 1, limit: 25,
    lit: 0, condition: 2, avgSpeed: 26, p85: 33, overspeedShare: 0.16, users: 'Two-wheelers, cycles, school students' },
]

// ---------- hazards (DEMO survey + citizen + app reports) ----------
const H = (road, km, type, severity, status, reportedBy, daysAgo, note, noteHi, extra = {}) => ({ road, km, type, severity, status, reportedBy, daysAgo, note, noteHi, ...extra })
const hazardSpecs = [
  H('R1', 7.35, 'pothole', 3, 'open', 'driver-app', 2, 'Cluster of 4 deep potholes (~12 cm) on left lane', 'बाईं लेन पर 4 गहरे गड्ढे (~12 सेमी)', { count: 4, depthCm: 12, areaM2: 6 }),
  H('R1', 5.9, 'pothole', 2, 'assigned', 'survey', 9, 'Two potholes near culvert', 'पुलिया के पास दो गड्ढे', { count: 2, depthCm: 8, areaM2: 2.5 }),
  H('R1', 8.5, 'school', 3, 'open', 'survey', 30, 'Govt. Middle School gate opens onto highway — no zebra / no school sign', 'सरकारी माध्यमिक विद्यालय का गेट सीधे हाईवे पर — ज़ेबरा/स्कूल बोर्ड नहीं'),
  H('R1', SH_GWARI_KM, 'junction', 3, 'open', 'survey', 30, 'Unsignalised T-junction with Gwari village road, poor sight distance', 'ग्वारी ग्राम मार्ग से बिना संकेत T-जंक्शन, दृश्यता कम'),
  H('R1', 8.1, 'speed_breaker_unmarked', 2, 'open', 'citizen', 4, 'Unpainted speed breaker — invisible at night', 'बिना पेंट का स्पीड ब्रेकर — रात में नहीं दिखता'),
  H('R1', 10.4, 'cattle', 2, 'open', 'citizen', 1, 'Stray cattle sit on road after sunset near dairy', 'शाम के बाद डेयरी के पास सड़क पर आवारा मवेशी'),
  H('R1', 7.6, 'unlit', 2, 'open', 'survey', 30, '1.2 km unlit stretch between MDR junction and Gwari', 'एमडीआर जंक्शन से ग्वारी तक 1.2 किमी अंधेरा हिस्सा'),
  H('R1', 7.0, 'missing_sign', 2, 'in_progress', 'survey', 21, 'No "village ahead / speed limit 50" sign for northbound traffic', 'उत्तर दिशा में "आगे गाँव / गति सीमा 50" बोर्ड नहीं', {}),
  H('R2', 0.45, 'narrow_bridge', 3, 'open', 'survey', 30, 'Narrow culvert, no parapet / no reflectors', 'संकरी पुलिया, रेलिंग/रिफ्लेक्टर नहीं'),
  H('R2', 1.3, 'pothole', 3, 'open', 'driver-app', 3, 'Series of potholes across both lanes (~10 cm)', 'दोनों लेन में गड्ढों की श्रृंखला (~10 सेमी)', { count: 7, depthCm: 10, areaM2: 11 }),
  H('R2', 2.2, 'broken_shoulder', 2, 'open', 'survey', 30, 'Edge drop of 15 cm — two-wheelers skid', 'किनारे पर 15 सेमी गिरावट — दोपहिया फिसलते हैं'),
  H('R2', 3.1, 'pothole', 2, 'resolved', 'citizen', 40, 'Pothole patched by PWD', 'पीडब्ल्यूडी द्वारा गड्ढा भरा गया', { count: 1, depthCm: 6, areaM2: 1 }),
  H('R2', 3.7, 'encroachment', 1, 'open', 'citizen', 12, 'Sand/gravel heap on carriageway', 'सड़क पर रेत/गिट्टी का ढेर'),
  H('R2', 4.6, 'cattle', 2, 'open', 'driver-app', 5, 'Cattle crossing to pond in evenings', 'शाम को तालाब की ओर मवेशी पार करते हैं'),
  H('R3', 1.9, 'pothole', 2, 'open', 'citizen', 6, 'Potholes at Amarpur bus stop', 'अमरपुर बस स्टॉप पर गड्ढे', { count: 3, depthCm: 7, areaM2: 3 }),
  H('R3', 3.4, 'waterlogging', 2, 'open', 'survey', 30, 'Low dip — waterlogs after rain, edges wash out', 'नीचा भाग — बारिश में पानी भरता है'),
  H('R4', 0.6, 'pothole', 2, 'open', 'survey', 30, 'Gravel washed out, deep ruts', 'मुरम बह गई, गहरी लकीरें', { count: 5, depthCm: 9, areaM2: 5 }),
  H('R5', 2.5, 'waterlogging', 3, 'open', 'citizen', 8, 'Track impassable after rain (slush)', 'बारिश के बाद कीचड़, रास्ता बंद'),
  H('R6', 0.25, 'school', 3, 'open', 'survey', 30, 'Primary school & Anganwadi on approach road', 'पहुँच मार्ग पर प्राथमिक शाला व आँगनवाड़ी'),
  H('R6', 0.05, 'junction', 3, 'open', 'survey', 30, 'Village road meets SH-21A at blind angle', 'ग्राम मार्ग SH-21A से अंधे कोण पर मिलता है'),
  H('R7', 0.8, 'waterlogging', 2, 'open', 'citizen', 15, 'Waterlogged stretch near canal', 'नहर के पास पानी भरा हिस्सा'),
  H('R8', 1.1, 'pothole', 1, 'open', 'citizen', 7, 'Small potholes, cycle riders affected', 'छोटे गड्ढे, साइकिल सवार प्रभावित', { count: 4, depthCm: 5, areaM2: 2 }),
]

// ---------- crashes (DEMO, past 24 months) ----------
const C = (road, km, monthsAgo, severity, killed, injured, vehicle, cause, hour) => ({ road, km, monthsAgo, severity, killed, injured, vehicle, cause, hour })
const crashSpecs = [
  C('R1', 6.85, 3, 'fatal', 1, 1, 'Motorcycle vs car', 'Car overspeeding through MDR junction', 21),
  C('R1', 8.72, 5, 'grievous', 0, 2, 'Motorcycle vs truck', 'Turning from village road, truck at speed', 19),
  C('R1', 8.5, 14, 'fatal', 1, 0, 'Pedestrian (child)', 'Hit near school gate, vehicle ~70 km/h', 8),
  C('R1', 10.45, 8, 'grievous', 0, 3, 'Car vs cattle', 'Night, unlit, cattle on road', 22),
  C('R1', 7.36, 2, 'minor', 0, 1, 'Motorcycle', 'Pothole, rider fell', 18),
  C('R1', 12.6, 19, 'fatal', 2, 1, 'Motorcycle vs bus', 'Overtaking at speed, unlit', 23),
  C('R2', 0.5, 11, 'grievous', 0, 2, 'Tractor-trolley', 'Narrow culvert, no reflectors', 20),
  C('R2', 1.35, 1, 'minor', 0, 1, 'Motorcycle', 'Pothole series, rider skidded', 17),
  C('R2', 2.2, 6, 'grievous', 0, 1, 'Motorcycle', 'Shoulder drop, lost control', 19),
  C('R3', 1.9, 9, 'minor', 0, 2, 'Auto-rickshaw', 'Pothole avoidance, collision', 9),
]

// ---------- assemble ----------
const typeHazardSeverity = { pothole: 1, school: 1, junction: 1 }
void typeHazardSeverity
const roads = roadSpecs.map(s => {
  const cum = cumulative(s.line)
  const curves = detectCurves(s.line).map((c, i) => ({ ...c, id: `${s.id}-C${i + 1}`, signed: rnd() < 0.25 }))
  return {
    id: s.id, osmId: s.osmId ?? null, source: s.osmId ? 'osm' : 'demo',
    name: s.name, nameHi: s.nameHi, ref: s.ref ?? null, category: s.category, owner: s.owner,
    surface: s.surface, surfaceDetail: s.surfaceDetail, widthM: s.widthM, lanes: s.lanes, speedLimit: s.limit,
    litShare: s.lit, condition: s.condition, lengthKm: +(cum.at(-1) / 1000).toFixed(2),
    telemetry: { avgSpeed: s.avgSpeed, p85: s.p85, overspeedShare: s.overspeedShare, trips30d: Math.round(200 + rnd() * 2600), source: 'demo' },
    users: s.users, lastInspected: `2026-${rnd() < 0.5 ? '11' : '10'}-${String(5 + Math.floor(rnd() * 20)).padStart(2, '0')}`,
    curves, geometry: s.line.map(p => round(p)),
  }
})
const today = new Date('2026-12-20T10:00:00+05:30').getTime()
const hazards = hazardSpecs.map((h, i) => {
  const road = roadSpecs.find(r => r.id === h.road), cum = cumulative(road.line)
  const km = Math.min(h.km, cum.at(-1) / 1000 - 0.02)
  return { id: `H${String(i + 1).padStart(3, '0')}`, roadId: h.road, km: +km.toFixed(2), at: round(pointAt(road.line, cum, km * 1000)),
    type: h.type, severity: h.severity, status: h.status, reportedBy: h.reportedBy,
    reportedAt: today - h.daysAgo * 86400000 - Math.round(rnd() * 8) * 3600000, note: h.note, noteHi: h.noteHi,
    confirmations: h.reportedBy === 'survey' ? 1 : 1 + Math.floor(rnd() * 9),
    count: h.count ?? null, depthCm: h.depthCm ?? null, areaM2: h.areaM2 ?? null, source: 'demo' }
})
const crashes = crashSpecs.map((c, i) => {
  const road = roadSpecs.find(r => r.id === c.road), cum = cumulative(road.line)
  const d = new Date(today); d.setMonth(d.getMonth() - c.monthsAgo); d.setDate(3 + Math.floor(rnd() * 24)); d.setHours(c.hour, Math.floor(rnd() * 60))
  return { id: `X${String(i + 1).padStart(2, '0')}`, roadId: c.road, km: c.km, at: round(pointAt(road.line, cum, c.km * 1000)),
    date: d.toISOString(), severity: c.severity, killed: c.killed, injured: c.injured, vehicle: c.vehicle, cause: c.cause, source: 'demo' }
})

// Facilities: locations, names and phones from OSM. Capabilities are DEMO assumptions.
const facilityInfo = {
  'CHC Patan': { kind: 'CHC', level: 'Basic emergency, 108 base', trauma: false, beds: 30, ambulance: true },
  'Hospital Gadaghat Patan': { kind: 'Hospital', level: 'General', trauma: false, beds: 20, ambulance: false },
  'Lucky Star Hospital and Health Care Centre': { kind: 'Private hospital', level: 'General', trauma: false, beds: 15, ambulance: true },
  'Community Health Centre, Shahpura': { kind: 'CHC', level: 'Basic emergency, 108 base', trauma: false, beds: 30, ambulance: true },
  'PHC Belkhadu': { kind: 'PHC', level: 'First aid & stabilisation', trauma: false, beds: 6, ambulance: false },
  'District Hospital (Victoria) Jabalpur': { kind: 'District hospital', level: 'Trauma & surgery', trauma: true, beds: 600, ambulance: true },
  'Aditya Superspeciality Hospital and Trauma Centre': { kind: 'Trauma centre', level: 'Level-II trauma (private)', trauma: true, beds: 100, ambulance: true },
  'CHC Panagar': { kind: 'CHC', level: 'Basic emergency', trauma: false, beds: 30, ambulance: true },
}
const facilities = osmPlaces.filter(p => facilityInfo[p.tags?.name]).map(p => {
  const at = round([p.lon ?? p.center.lon, p.lat ?? p.center.lat]), km = dist(NAHRA, at) * 1.3 / 1000
  return { id: 'F' + p.id, osmId: p.id, name: p.tags.name, phone: p.tags.phone ?? p.tags['contact:phone'] ?? null, at,
    roadKm: +km.toFixed(1), etaMin: Math.round(km / 42 * 60 + 4), ...facilityInfo[p.tags.name], capabilitySource: 'demo' }
}).sort((a, b) => a.roadKm - b.roadKm)
const villages = osmPlaces.filter(p => p.tags?.place && dist(GWARI, [p.lon, p.lat]) < 6500)
  .map(p => ({ name: p.tags.name, at: round([p.lon, p.lat]), source: 'osm' }))
villages.push({ name: 'Nahra (Nanhwara)', at: round(NAHRA), source: 'approx', home: true })

const responders = [
  { id: 'V1', role: 'Trained first-aid volunteer (Gram Rakshak)', place: 'Gwari bus stand', at: round([GWARI[0] - 0.0004, GWARI[1] + 0.0003]), phone: 'Demo', kit: 'First-aid kit, stretcher' },
  { id: 'V2', role: 'ASHA worker', place: 'Nahra Anganwadi', at: round([NAHRA[0] - 0.0006, NAHRA[1] - 0.0002]), phone: 'Demo', kit: 'First-aid kit' },
  { id: 'V3', role: 'Dhaba owner (Good Samaritan point)', place: 'SH-21A near km 12', at: round(pointAt(sh, cumulative(sh), 12200)), phone: 'Demo', kit: 'Phone, water, torch, cones' },
  { id: 'V4', role: 'Tractor owner (rescue / extrication help)', place: 'Kumgawan', at: round(village('Kumgawan')), phone: 'Demo', kit: 'Tractor, rope, jack' },
  { id: 'V5', role: 'Village Kotwar', place: 'Khaira', at: round(village('Khaira')), phone: 'Demo', kit: 'Phone, local knowledge' },
]

// ---------- drive simulation path: MDR-3720 westbound → SH-21A north → Gwari junction → Nahra village ----------
const shCum = cumulative(sh)
const drivePath = [...mdr].reverse()                       // MDR-3720 from Kumgawan end to SH-21A junction
const jIdx = 29                                             // SH-21A vertex shared with MDR-3720 (OSM)
const gIdx = shCum.findIndex(v => v >= SH_GWARI_KM * 1000)
drivePath.push(...sh.slice(jIdx + 1, gIdx), GWARI_JN)
const junctionD = Math.round(cumulative(drivePath).at(-1) - dist(sh[jIdx], GWARI_JN) - 0)
const r6 = roadSpecs.find(r => r.id === 'R6').line
drivePath.push(...r6.slice(1))
const pathCum = cumulative(drivePath)
const mdrLen = Math.round(cumulative(mdr).at(-1))
const villageD = Math.round(pathCum.at(-1) - cumulative(r6).at(-1))

// Map points (hazards, curves, crashes) on roads R1/R2 to drive distance.
function project(p) {
  let best = { d: Infinity, at: 0 }
  const k = Math.cos(rad(p[1]))
  for (let i = 1; i < drivePath.length; i++) {
    const [ax, ay] = [drivePath[i - 1][0] * k, drivePath[i - 1][1]], [bx, by] = [drivePath[i][0] * k, drivePath[i][1]]
    const [px, py] = [p[0] * k, p[1]], vx = bx - ax, vy = by - ay
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)))
    const q = [drivePath[i - 1][0] + (drivePath[i][0] - drivePath[i - 1][0]) * t, drivePath[i - 1][1] + (drivePath[i][1] - drivePath[i - 1][1]) * t]
    const d = dist(p, q)
    if (d < best.d) best = { d, at: pathCum[i - 1] + (pathCum[i] - pathCum[i - 1]) * t }
  }
  return best
}
const events = []
for (const h of hazards) { const pr = project(h.at); if (pr.d < 25) events.push({ d: Math.round(pr.at), kind: 'hazard', ref: h.id }) }
for (const r of roads.filter(r => ['R1', 'R2', 'R6'].includes(r.id))) for (const c of r.curves) { const pr = project(c.at); if (pr.d < 25) events.push({ d: Math.round(pr.at), kind: 'curve', ref: c.id }) }
for (const c of crashes) { const pr = project(c.at); if (pr.d < 25) events.push({ d: Math.round(pr.at), kind: 'blackspot', ref: c.id }) }
events.sort((a, b) => a.d - b.d)
void junctionD
// Speed zones along drive (limit km/h). Later zones override earlier ones.
const zones = [
  { from: 0, to: mdrLen, limit: 60, road: 'R2', label: 'MDR-3720' },
  { from: mdrLen, to: villageD, limit: 80, road: 'R1', label: 'SH-21A' },
  { from: villageD - 1500, to: villageD, limit: 50, road: 'R1', label: 'Gwari village stretch' },
  { from: villageD, to: Math.round(pathCum.at(-1)), limit: 25, road: 'R6', label: 'Nahra village road' },
]
for (const e of events) {
  const h = hazards.find(x => x.id === e.ref)
  if (h?.type === 'school') zones.push({ from: e.d - 250, to: e.d + 200, limit: 25, road: h.roadId, label: 'School zone' })
  if (h?.type === 'junction') zones.push({ from: e.d - 200, to: e.d + 120, limit: 40, road: h.roadId, label: 'Village junction' })
}

const out = {
  meta: {
    title: 'Nahra (Nanhwara), Gram Panchayat Gwari, Patan tehsil, Jabalpur, MP',
    titleHi: 'नहरा (नन्हवारा), ग्राम पंचायत ग्वारी, तहसील पाटन, जबलपुर, म.प्र.',
    center: round(NAHRA), gwari: round(GWARI), generated: '2026-12-20', today,
    attribution: 'Road geometry, villages and facility locations © OpenStreetMap contributors (ODbL). Survey, crash, telemetry and responder data are DEMO values.',
  },
  roads, hazards, crashes, facilities, villages, responders,
  drive: { path: drivePath.map(p => round(p)), lengthM: Math.round(pathCum.at(-1)), junctionD: mdrLen, villageD, events, zones },
}
writeFileSync('src/data/nahra.generated.ts',
  '// AUTO-GENERATED by scripts/build-nahra-data.mjs — do not edit by hand.\n' +
  "import type { Dataset } from './types'\n\nexport const NAHRA: Dataset = " + JSON.stringify(out) + '\n')
console.log(`roads ${roads.length}, curves ${roads.reduce((a, r) => a + r.curves.length, 0)}, hazards ${hazards.length}, crashes ${crashes.length}, facilities ${facilities.length}, villages ${villages.length}, drive ${out.drive.lengthM} m, events ${events.length}`)
console.log(roads.map(r => `${r.id} ${r.lengthKm}km curves:${r.curves.length}`).join('\n'))
console.log(facilities.map(f => `${f.name} ${f.roadKm}km ${f.etaMin}min ${f.phone}`).join('\n'))
console.log(events.map(e => `${e.d} ${e.kind} ${e.ref}`).join(' | '))
