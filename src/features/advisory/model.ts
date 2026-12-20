import type { Limit, Match } from '../safety/types'
import type { Measurement } from '../speed/measurement'

// Uncalibrated hackathon assumptions. See docs/phases/ADVISORY.md before changing rules.
export const rules = {
  version:'P9.1', noLimitKmh:45, narrowM:4, narrowLaneM:2.8,
  narrow:0.8, unpaved:0.75, rough:0.75, calming:0.65, junction:0.7,
  wet:0.85, rain:0.8, fog:0.6, poorVisibility:0.55,
  reportMs:30*60_000, freshMs:5000, relaxMs:5000, approachKmh:5,
}

export const options = {
  moisture:['Unknown','Dry','Wet'],
  weather:['Unknown','Clear','Rain','Fog'],
  visibility:['Unknown','Normal','Poor'],
} as const
export type Field = keyof typeof options
export type Reports = { [K in Field]?: {value:typeof options[K][number]; time:number} }
export const fields = Object.keys(options) as Field[]
export function currentReports(reports:Reports, now:number):Reports {
  return Object.fromEntries(Object.entries(reports).filter(([,item])=>
    now >= item.time && now-item.time < rules.reportMs && item.value !== 'Unknown'))
}

const paved = ['paved','asphalt','concrete','concrete:plates','concrete:lanes','paving_stones','sett','cobblestone']
const unpaved = ['unpaved','gravel','fine_gravel','compacted','dirt','earth','ground','sand','mud','grass','rock']
export const rough = ['bad','very_bad','horrible','very_horrible']
export function characteristics(tags:Record<string,string>, limit:Limit) {
  const known = (key:string, values:string[])=>values.includes(tags[key]) ? tags[key] : null
  const width = Number(tags.width?.trim().match(/^(\d+(?:\.\d+)?)\s*m?$/i)?.[1])
  const lanes = Number(tags.lanes?.trim().match(/^\d+$/)?.[0])
  return {
    highway:known('highway',['motorway','trunk','primary','secondary','tertiary','residential','unclassified',
      'service','living_street','track','road','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link']),
    surface:known('surface',[...paved,...unpaved]),
    smoothness:known('smoothness',['excellent','good','intermediate',...rough,'impassable']),
    widthM:width > 0 && Number.isFinite(width) ? width : null,
    lanes:lanes > 0 && Number.isSafeInteger(lanes) ? lanes : null,
    oneway:known('oneway',['yes','true','1','-1','no','false','0','reversible','alternating']),
    calming:known('traffic_calming',['no','yes','bump','hump','table','cushion','chicane','island','choker','rumble_strip','dip']),
    junction:known('junction',['no','roundabout','circular','jughandle','yes']),
    bridge:known('bridge',['no','yes','viaduct','movable','aqueduct','cantilever','trestle','suspension','low_water_crossing']),
    limit,
  }
}

export type Context = {match:Match|null; limit:Limit|null; speed:Measurement}
type Factor = {label:string; multiplier:number}
export type Recommendation = {
  context:string; roadId:number; timestamp:number; version:string
  road:ReturnType<typeof characteristics>; reports:Reports; sources:string[]
  baseline:number; factors:Factor[]; confidence:'limited'|'moderate'; completeness:string
  target:number; kmh:number; pendingSince:number|null
}

export function roadConcerns({widthM,lanes,surface}:ReturnType<typeof characteristics>) {
  const factors:Factor[]=[]
  if (widthM && (widthM < rules.narrowM || (lanes && widthM/lanes < rules.narrowLaneM)))
    factors.push({label:'Mapped narrow road',multiplier:rules.narrow})
  if (surface && unpaved.includes(surface)) factors.push({label:'Mapped unpaved surface',multiplier:rules.unpaved})
  return factors
}

export function recommend({match,limit,speed}:Context, reports:Reports, now:number):Recommendation|null {
  const {timestamp,rawKmh} = speed
  if (!match || match.confidence !== 'high' || !limit || limit.reason === 'uncertain' ||
    !speed.valid || !['high','moderate'].includes(speed.confidence) ||
    rawKmh === null || !Number.isFinite(rawKmh) || rawKmh < 0 ||
    timestamp === null || !Number.isFinite(timestamp) || now < timestamp || now-timestamp >= rules.freshMs) return null

  const road = characteristics(match.road.tags,limit)
  const {highway,widthM,lanes,surface,smoothness,calming,junction} = road
  if (!highway || smoothness === 'impassable') return null
  const active = currentReports(reports,now)
  const core = [widthM,lanes,surface,smoothness].filter(v=>v!==null).length
  const factors:Factor[] = roadConcerns(road)
  const add = (label:string,multiplier:number)=>factors.push({label,multiplier})
  if (smoothness && rough.includes(smoothness)) add('Mapped rough surface',rules.rough)
  if (calming && calming !== 'no') add('Mapped traffic calming',rules.calming)
  if (junction && junction !== 'no') add('Mapped junction',rules.junction)
  if (active.weather?.value === 'Rain') add('Reported rain',rules.rain)
  else if (active.moisture?.value === 'Wet') add('Reported wet road',rules.wet)
  if (active.visibility?.value === 'Poor') add('Reported poor visibility',rules.poorVisibility)
  else if (active.weather?.value === 'Fog') add('Reported fog',rules.fog)

  const mapped = limit.reason === 'mapped'
  if (mapped ? (!limit.kmh || !Number.isFinite(limit.kmh) || (!factors.length && core < 2)) : core < 4) return null
  const baseline = limit.kmh ?? rules.noLimitKmh
  const target = Math.floor(factors.reduce((value,f)=>value*f.multiplier,baseline))
  if (target < 1) return null
  return {
    context:match.road.id+'/'+match.direction, roadId:match.road.id, timestamp, version:rules.version,
    road, reports:active, sources:['OSM matched way','GPS',...(Object.keys(active).length ? ['Manual reports'] : [])],
    baseline, factors, confidence:mapped && core === 4 && speed.confidence === 'high' ? 'moderate' : 'limited',
    completeness:core+'/4 core road fields', target, kmh:target, pendingSince:null,
  }
}

// Hold the previous number only on the same confirmed way. Never retain old observations.
export function stabilize(previous:Recommendation|null, next:Recommendation|null):Recommendation|null {
  if (!next || !previous || previous.context !== next.context ||
    next.timestamp < previous.timestamp || next.timestamp-previous.timestamp >= rules.freshMs ||
    next.target <= previous.kmh) return next
  const pendingSince = previous.target === next.target ? previous.pendingSince ?? next.timestamp : next.timestamp
  return next.timestamp-pendingSince >= rules.relaxMs ? next : {...next,kmh:previous.kmh,pendingSince}
}

export type AdvisoryState = 'unavailable'|'below'|'approaching'|'above'
function band(kmh:number, recommendation:number):AdvisoryState {
  const delta = kmh-recommendation
  return delta > 0 ? 'above' : delta >= -rules.approachKmh ? 'approaching' : 'below'
}

export function advisoryWarning(result:Recommendation|null,speed:Measurement):AdvisoryState {
  if (!result || !speed.valid || speed.timestamp !== result.timestamp ||
    speed.rawKmh === null || speed.rawKmh < 0 || !Number.isFinite(speed.rawKmh)) return 'unavailable'
  return band(speed.rawKmh,result.kmh)
}

// Keep Phase 7's red warning comparison. Otherwise bypass smoothing only across a band boundary.
export function dialSpeed(result:Recommendation|null, speed:Measurement, mapped:number|null|undefined, red:boolean) {
  const display = mapped ?? speed.filteredKmh
  if (!red && result && display !== null && band(display,result.kmh) !== advisoryWarning(result,speed)) {
    return speed.rawKmh
  }
  return display
}
