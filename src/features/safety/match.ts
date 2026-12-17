import type { Fix } from '../location/types'
import type { Direction, Match, Point, Road } from './types'

export const maxMatchAccuracy = 20
const angle = (a:number, b:number) => Math.abs(((a - b + 540) % 360) - 180)

// Equirectangular projection is local to the GPS fix. Project onto the finite
// segment, not an infinite line through the road or the nearest OSM node.
export function projection(fix: Pick<Fix,'latitude'|'longitude'>, path: Point[]) {
  const xScale = 111195 * Math.cos(fix.latitude * Math.PI / 180)
  let nearest = Infinity, index = 0, bearing = 0
  for (let i=1; i<path.length; i++) {
    const [lon, lat] = path[i-1]
    const x = (lon - fix.longitude) * xScale
    const y = (lat - fix.latitude) * 111195
    const dx = (path[i][0]-lon) * xScale
    const dy = (path[i][1]-lat) * 111195
    const length2 = dx*dx + dy*dy
    if (length2 < 0.01) continue
    const t = Math.min(1, Math.max(0, -(x*dx + y*dy)/length2))
    const distance = Math.hypot(x + t*dx, y + t*dy)
    if (distance < nearest) {
      nearest = distance
      index = i
      bearing = (Math.atan2(dx, dy)*180/Math.PI + 360)%360
    }
  }
  return {distance:nearest, index, bearing}
}

export function travel(tags:Road['tags'], heading:number|null, bearing:number) {
  const rule = tags['oneway:motorcar'] ?? tags['oneway:motor_vehicle'] ?? tags.oneway ??
    (tags.junction === 'roundabout' || tags.highway === 'motorway' ? 'yes' : 'no')
  if (!['yes','true','1','-1','no','false','0'].includes(rule) ||
    Object.keys(tags).some(k=>k.startsWith('oneway:') && k.includes('conditional'))) return null
  if (heading === null) return {direction:null, deviation:0}
  const diff = angle(heading,bearing)
  const direction: Direction = diff <= 90 ? 'forward' : 'backward'
  const deviation = Math.min(diff,180-diff)
  if (deviation > 42 || (rule === '-1' && direction === 'forward') ||
    (['yes','true','1'].includes(rule) && direction === 'backward')) return null
  return {direction,deviation}
}

export function matchRoad(fix:Fix, roads:Road[], speed:number|null, previous:number|null, route?:Point[]): Match|null {
  if (!(fix.accuracy > 0 && fix.accuracy <= maxMatchAccuracy)) return null
  const heading = speed !== null && speed >= 8 && fix.heading !== null && fix.heading >= 0 && fix.heading < 360
    ? fix.heading : null
  const guide = route?.length ? projection(fix,route) : null
  const tolerance = Math.max(5,fix.accuracy)
  const candidates = []
  for (const road of roads) {
    const {tags,geometry} = road
    if (!tags.highway || /^(footway|cycleway|steps|pedestrian|path|construction|proposed|bridleway|platform|corridor)$/.test(tags.highway)) continue
    const p = projection(fix,geometry)
    if (p.distance > tolerance + 5) continue
    const travelInfo = travel(tags,heading,p.bearing)
    if (!travelInfo) continue
    const difference = guide ? angle(guide.bearing,p.bearing) : 90
    const onRoute = guide && guide.distance <= tolerance &&
      Math.abs(guide.distance-p.distance) < 3 && Math.min(difference,180-difference) < 15
    const score = p.distance + travelInfo.deviation * 0.24 - (previous === road.id ? 1 : 0) - (onRoute ? 0.75 : 0)
    candidates.push({road,...p,...travelInfo,score})
  }
  candidates.sort((a,b)=>a.score-b.score)
  const [best,runner] = candidates
  if (!best || best.distance > tolerance + 2) return null
  if (runner && (runner.score-best.score < Math.max(4,fix.accuracy*0.85) ||
    (Math.abs(best.distance-runner.distance) < tolerance && Math.abs(best.deviation-runner.deviation)<15))) return null
  const {road,index,direction,distance} = best
  return { road, direction, confidence:distance <= 5 && fix.accuracy <= 10 ? 'high' : 'moderate',
    segment:road.geometry.slice(index-1,index+1) }
}

// Require a second independent fix before changing ways. Never carry the old
// road's limit across the uncertain transition.
export type MatchMemory = { id:number|null; pending:number|null; time:number }
export function stabilize(last:MatchMemory, candidate:Match|null, timestamp:number) {
  const id = candidate?.road.id ?? null
  if (last.id !== null && id !== null && last.id !== id &&
      (last.pending !== id || timestamp <= last.time)) {
    return {match:null, memory:{id:last.id,pending:id,time:timestamp}}
  }
  return {match:candidate, memory:{id:id ?? last.id,pending:null,time:timestamp}}
}
