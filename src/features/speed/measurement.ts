import type { Fix, GpsStatus } from '../location/types'

// Measurement quality settings. The dial range is independent of the plausibility checks.
export const speedConfig = {
  dialMaxKmh: 160,
  maxPlausibleKmh: 300,
  staleMs: 5000,
  maxFutureMs: 1000,
  nativeAccuracyM: 35,
  estimateAccuracyM: 20,
  minIntervalMs: 800,
  minDisplacementM: 4,
  emaWeight: 0.55,
  fastWeight: 0.85,
  fastChangeKmh: 8,
}

type SpeedSource = 'native' | 'estimate'
type SpeedState = 'inactive' | 'acquiring' | 'native' | 'estimate' | 'low' | 'stale' | 'unavailable'
export type Measurement = {
  status: SpeedState
  source: SpeedSource | null
  rawKmh: number | null
  filteredKmh: number | null
  confidence: 'high' | 'moderate' | 'low' | 'unknown'
  timestamp: number | null
  valid: boolean
}

export type SpeedSession = { reading: Measurement; anchor: Fix | null }

type Missing = Exclude<SpeedState, SpeedSource>
export function withoutSpeed(status: Missing, timestamp: number | null = null): SpeedSession {
  return {
    anchor: null,
    reading: {
      status, timestamp, rawKmh:null, filteredKmh:null, source:null,
      confidence: status === 'low' ? 'low' : 'unknown', valid:false,
    },
  }
}

export function gpsState(status: GpsStatus): Missing {
  if (status === 'inactive') return 'inactive'
  if (status === 'locating') return 'acquiring'
  if (status === 'weak') return 'low'
  return 'unavailable'
}

export function nativeKmh(mps: number | null) {
  if (mps === null || !Number.isFinite(mps) || mps < 0) return null
  const speed = mps * 3.6
  return speed <= speedConfig.maxPlausibleKmh ? speed : null
}

type Point = Pick<Fix, 'latitude' | 'longitude'>
export function haversineMeters(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
    Math.sin((b.longitude - a.longitude) * rad / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, h)))
}

function accepted(previous: Measurement, fix: Fix, rawKmh: number, source: SpeedSource): SpeedSession {
  // Short EMA for jitter, heavier weight on the newest sample during a change.
  // Never carry momentum through a measured stop, source change or data gap.
  const last = previous.filteredKmh
  let filteredKmh = rawKmh
  if (last !== null && previous.source === source && rawKmh !== 0 && previous.timestamp !== null &&
    fix.timestamp - previous.timestamp < speedConfig.staleMs) {
    const delta = rawKmh - last
    const weight = Math.abs(delta) >= speedConfig.fastChangeKmh ? speedConfig.fastWeight : speedConfig.emaWeight
    filteredKmh = last + weight * delta
  }
  return {
    anchor: fix.accuracy <= speedConfig.estimateAccuracyM ? fix : null,
    reading: {
      rawKmh, filteredKmh, source, status:source, timestamp:fix.timestamp, valid:true,
      confidence: source === 'native' ? 'high' : 'moderate',
    },
  }
}

// Retain one reference fix, never a trail. Short or ambiguous displacements can
// accumulate against that reference, but never across a stale interval.
export function measure(previous: SpeedSession, fix: Fix, now: number): SpeedSession {
  const { latitude, longitude, accuracy, timestamp } = fix
  if (![latitude,longitude,accuracy,timestamp].every(Number.isFinite) || Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 || accuracy <= 0 || timestamp > now + speedConfig.maxFutureMs) {
    return withoutSpeed('unavailable')
  }
  if (now - timestamp >= speedConfig.staleMs) return withoutSpeed('stale', timestamp)
  const prior = previous.reading
  if (prior.timestamp !== null && timestamp <= prior.timestamp) return previous
  if (accuracy > speedConfig.nativeAccuracyM) return withoutSpeed('low', timestamp)

  const native = nativeKmh(fix.speedMps)
  if (native !== null) return accepted(prior, fix, native, 'native')
  if (accuracy > speedConfig.estimateAccuracyM) return withoutSpeed('low', timestamp)

  const start = previous.anchor
  if (!start || timestamp - start.timestamp >= speedConfig.staleMs) {
    return { ...withoutSpeed('acquiring', timestamp), anchor:fix }
  }
  const elapsed = timestamp - start.timestamp
  if (elapsed < speedConfig.minIntervalMs) {
    // High-frequency updates shouldn't blank a fresh estimate between estimates.
    if (prior.source === 'estimate') return previous
    return { ...withoutSpeed('acquiring', timestamp), anchor:start }
  }
  const distance = haversineMeters(start, fix)
  const uncertainty = Math.max(speedConfig.minDisplacementM, accuracy + start.accuracy)
  if (distance <= uncertainty) return { ...withoutSpeed('low', timestamp), anchor:start }
  const estimated = distance / (elapsed / 1000) * 3.6
  if (!Number.isFinite(estimated) || estimated > speedConfig.maxPlausibleKmh) return withoutSpeed('low', timestamp)
  return accepted(prior, fix, estimated, 'estimate')
}
