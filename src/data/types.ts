export type LngLat = [number, number]

export type Curve = {
  id: string; at: LngLat; km: number; angle: number; radiusM: number
  /** Safe-speed estimate from v = sqrt(127·R·(e+f)), e+f = 0.15 */
  advisory: number; signed: boolean
}

export type Road = {
  id: string; osmId: number | null; source: 'osm' | 'demo'
  name: string; nameHi: string; ref: string | null; category: string; owner: string
  surface: 'pucca' | 'kachcha' | 'partly'; surfaceDetail: string
  widthM: number; lanes: number; speedLimit: number; litShare: number
  /** 1 (very poor) … 5 (good) */
  condition: number; lengthKm: number
  telemetry: { avgSpeed: number; p85: number; overspeedShare: number; trips30d: number; source: string }
  users: string; lastInspected: string; curves: Curve[]; geometry: LngLat[]
}

export type HazardType = 'pothole' | 'school' | 'junction' | 'speed_breaker_unmarked' | 'cattle' | 'unlit' |
  'missing_sign' | 'narrow_bridge' | 'broken_shoulder' | 'encroachment' | 'waterlogging' | 'crash_site'
export type Status = 'open' | 'assigned' | 'in_progress' | 'resolved'

export type Hazard = {
  id: string; roadId: string; km: number; at: LngLat; type: HazardType; severity: number; status: Status
  reportedBy: 'survey' | 'citizen' | 'driver-app' | 'crash-detect'; reportedAt: number; note: string; noteHi: string
  confirmations: number; count: number | null; depthCm: number | null; areaM2: number | null; source: string
  assignee?: string; updatedAt?: number
}

export type Crash = {
  id: string; roadId: string; km: number; at: LngLat; date: string
  severity: 'fatal' | 'grievous' | 'minor'; killed: number; injured: number; vehicle: string; cause: string; source: string
}

export type Facility = {
  id: string; osmId: number; name: string; phone: string | null; at: LngLat; roadKm: number; etaMin: number
  kind: string; level: string; trauma: boolean; beds: number; ambulance: boolean; capabilitySource: string
}

export type Responder = { id: string; role: string; place: string; at: LngLat; phone: string; kit: string }

export type DriveEvent = { d: number; kind: 'hazard' | 'curve' | 'blackspot'; ref: string }
export type Zone = { from: number; to: number; limit: number; road: string; label: string }

export type Dataset = {
  meta: { title: string; titleHi: string; center: LngLat; gwari: LngLat; generated: string; today: number; attribution: string }
  roads: Road[]; hazards: Hazard[]; crashes: Crash[]; facilities: Facility[]
  villages: { name: string; at: LngLat; source: string; home?: boolean }[]
  responders: Responder[]
  drive: { path: LngLat[]; lengthM: number; junctionD: number; villageD: number; events: DriveEvent[]; zones: Zone[] }
}
