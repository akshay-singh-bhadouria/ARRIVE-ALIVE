// Pure, deterministic state transitions for the three verticals. Every user
// action becomes an Op (with its own id and timestamp) that is applied here.
// The same ops are stored in order in Postgres (table `ops`), so every device
// that replays them arrives at the same state: the driver's phone, the
// Panchayat laptop and the emergency screen stay in step.
import { NAHRA } from './nahra.generated'
import type { Hazard, HazardType, LngLat, Status } from './types'

export type Incident = {
  id: string; at: LngLat; roadId: string | null; time: number
  trigger: 'sos' | 'crash-detect'; speedBefore: number | null; gForce: number | null
  status: 'alerting' | 'dispatched' | 'at-hospital' | 'closed' | 'cancelled'
  hospitalId: string; responderIds: string[]; note?: string
}
export type SpeedEvent = { id: string; at: LngLat; roadId: string; time: number; speed: number; limit: number; label: string }
export type Notice = { id: string; time: number; kind: 'report' | 'overspeed' | 'incident' | 'status' | 'broadcast'; text: string; ref?: string; read?: boolean }
export type Broadcast = { id: string; time: number; text: string; textHi: string; roadId: string | null }

export type State = {
  version: 1
  hazards: Hazard[]
  incidents: Incident[]
  speedEvents: SpeedEvent[]
  notices: Notice[]
  broadcasts: Broadcast[]
}

export type ReportInput = { type: HazardType; at: LngLat; roadId: string; km: number; severity: number; note: string; by: Hazard['reportedBy'] }

type Base = { id: string; t: number }
export type Op = Base & (
  | { kind: 'reset' }
  | { kind: 'status'; hazard: string; status: Status; assignee?: string }
  | { kind: 'report'; input: ReportInput }
  | { kind: 'speeding'; event: Omit<SpeedEvent, 'id' | 'time'> }
  | { kind: 'incident'; incident: Omit<Incident, 'id' | 'time' | 'status'> }
  | { kind: 'incident-status'; incident: string; status: Incident['status'] }
  | { kind: 'broadcast'; text: string; textHi: string; roadId: string | null }
  | { kind: 'read' }
)
export const OP_KINDS = ['reset', 'status', 'report', 'speeding', 'incident', 'incident-status', 'broadcast', 'read'] as const

export const initialState = (): State => ({ version: 1, hazards: NAHRA.hazards.map(h => ({ ...h })), incidents: [], speedEvents: [], notices: [], broadcasts: [] })

export const statusLabel: Record<Status, string> = { open: 'Open', assigned: 'Assigned', in_progress: 'Work in progress', resolved: 'Resolved' }
export const hazardMeta: Record<HazardType, { label: string; hi: string; color: string; glyph: string }> = {
  pothole: { label: 'Pothole', hi: 'गड्ढा', color: '#E8AA46', glyph: '◍' },
  school: { label: 'School zone', hi: 'स्कूल क्षेत्र', color: '#60A5FA', glyph: '✎' },
  junction: { label: 'Dangerous junction', hi: 'खतरनाक चौराहा', color: '#F472B6', glyph: '✚' },
  speed_breaker_unmarked: { label: 'Unmarked speed breaker', hi: 'बिना निशान स्पीड ब्रेकर', color: '#FACC15', glyph: '▬' },
  cattle: { label: 'Cattle on road', hi: 'सड़क पर मवेशी', color: '#A3E635', glyph: '♞' },
  unlit: { label: 'Unlit stretch', hi: 'अंधेरा हिस्सा', color: '#94A3B8', glyph: '☾' },
  missing_sign: { label: 'Missing sign', hi: 'संकेत बोर्ड नहीं', color: '#FB923C', glyph: '⚑' },
  narrow_bridge: { label: 'Narrow culvert / bridge', hi: 'संकरी पुलिया', color: '#F87171', glyph: '⌒' },
  broken_shoulder: { label: 'Broken edge / shoulder', hi: 'टूटा किनारा', color: '#FDBA74', glyph: '╲' },
  encroachment: { label: 'Obstruction on road', hi: 'सड़क पर अवरोध', color: '#C084FC', glyph: '▲' },
  waterlogging: { label: 'Waterlogging', hi: 'जलभराव', color: '#38BDF8', glyph: '≈' },
  crash_site: { label: 'Crash site', hi: 'दुर्घटना स्थल', color: '#DC2626', glyph: '✖' },
}
export const label = (t: HazardType) => hazardMeta[t]?.label ?? t
export const roadName = (id: string) => NAHRA.roads.find(r => r.id === id)?.name ?? id

const notice = (op: Base, n: number, kind: Notice['kind'], text: string, ref?: string): Notice => ({ id: `N${op.id}${n || ''}`, time: op.t, kind, text, ref })
const withNotice = (s: State, n: Notice): Notice[] => [n, ...s.notices].slice(0, 80)

/** Apply one op. Unknown or malformed ops leave the state unchanged. */
export function apply(s: State, op: Op): State {
  switch (op.kind) {
    case 'reset': return initialState()
    case 'status': {
      const h = s.hazards.find(x => x.id === op.hazard)
      if (!h) return s
      return { ...s,
        hazards: s.hazards.map(x => x.id === op.hazard ? { ...x, status: op.status, assignee: op.assignee ?? x.assignee, updatedAt: op.t } : x),
        notices: withNotice(s, notice(op, 0, 'status', `${label(h.type)} ${h.id} → ${statusLabel[op.status]}${op.assignee ? ` (${op.assignee})` : ''}`, h.id)) }
    }
    case 'report': {
      const i = op.input
      // Merge with an existing open report of the same type within 60 m (crowd confirmation).
      const near = s.hazards.find(h => h.status !== 'resolved' && h.type === i.type && h.roadId === i.roadId && Math.abs(h.km - i.km) < 0.06)
      if (near) return { ...s,
        hazards: s.hazards.map(h => h === near ? { ...h, confirmations: h.confirmations + 1, updatedAt: op.t } : h),
        notices: withNotice(s, notice(op, 0, 'report', `${label(i.type)} reconfirmed by ${i.by === 'driver-app' ? 'a driver' : 'a citizen'} (${near.confirmations + 1} confirmations)`, near.id)) }
      const h: Hazard = { id: op.id, type: i.type, at: i.at, roadId: i.roadId, km: i.km, severity: i.severity, note: i.note, noteHi: i.note,
        reportedBy: i.by, status: 'open', reportedAt: op.t, confirmations: 1, count: null, depthCm: null, areaM2: null, source: 'live' }
      return { ...s, hazards: [h, ...s.hazards], notices: withNotice(s, notice(op, 0, 'report', `New ${label(i.type).toLowerCase()} reported on ${roadName(i.roadId)}`, h.id)) }
    }
    case 'speeding': {
      const e = op.event
      return { ...s, speedEvents: [{ ...e, id: op.id, time: op.t }, ...s.speedEvents].slice(0, 500),
        notices: withNotice(s, notice(op, 0, 'overspeed', `Overspeeding ${Math.round(e.speed)} km/h in ${e.limit} zone · ${e.label}`)) }
    }
    case 'incident': {
      const i = op.incident
      const inc: Incident = { ...i, id: op.id, time: op.t, status: 'alerting' }
      return { ...s, incidents: [inc, ...s.incidents],
        notices: withNotice(s, notice(op, 0, 'incident', `${i.trigger === 'crash-detect' ? 'Crash detected' : 'SOS raised'} on ${i.roadId ? roadName(i.roadId) : 'unknown road'}`, inc.id)) }
    }
    case 'incident-status':
      if (!s.incidents.some(i => i.id === op.incident)) return s
      return { ...s, incidents: s.incidents.map(i => i.id === op.incident ? { ...i, status: op.status } : i),
        notices: withNotice(s, notice(op, 0, 'incident', `Emergency ${op.incident.slice(-4)} → ${op.status}`, op.incident)) }
    case 'broadcast':
      return { ...s, broadcasts: [{ id: op.id, time: op.t, text: op.text, textHi: op.textHi, roadId: op.roadId }, ...s.broadcasts].slice(0, 30),
        notices: withNotice(s, notice(op, 0, 'broadcast', `Broadcast sent: ${op.text}`)) }
    case 'read': return { ...s, notices: s.notices.map(n => ({ ...n, read: true })) }
    default: return s
  }
}
