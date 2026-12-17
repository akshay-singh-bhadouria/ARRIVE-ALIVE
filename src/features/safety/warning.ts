import type { Measurement } from '../speed/measurement'
import type { Match, WarningEvent, WarningKind } from './types'

export const warningConfig = { approachingKmh:5, significantKmh:10, releaseKmh:2, freshnessMs:5000 }

export function evaluateWarning(previous:WarningEvent|null, reading:Measurement, match:Match|null,
  limit:number|null, now:number, config=warningConfig):WarningEvent {
  const {timestamp, rawKmh, filteredKmh} = reading
  const base = {roadId:match?.road.id ?? null, confidence:match?.confidence ?? 'unconfirmed', timestamp,
    limitKmh:match ? limit : null} as const
  if (!match || !limit || limit <= 0 || !Number.isFinite(limit) || !reading.valid ||
      reading.confidence === 'low' || reading.confidence === 'unknown' ||
      timestamp === null || now-timestamp >= config.freshnessMs || rawKmh === null || filteredKmh === null ||
      rawKmh < 0 || filteredKmh < 0 || !Number.isFinite(rawKmh) || !Number.isFinite(filteredKmh)) {
    return {...base, type:'unavailable',currentKmh:null,excessKmh:null}
  }
  const prior = previous?.roadId === match.road.id && previous.limitKmh === limit &&
    previous.timestamp !== null && timestamp-previous.timestamp < config.freshnessMs ? previous.type : null
  // Raise immediately on a validated raw exceedance. On deceleration only,
  // require the EMA to confirm a small drop before clearing an existing alert.
  const hold = (prior==='above' || prior==='significant') && rawKmh <= limit &&
    rawKmh > limit-config.releaseKmh && filteredKmh > limit
  const currentKmh = hold || (rawKmh <= limit && filteredKmh <= limit &&
    (rawKmh >= limit-config.approachingKmh) === (filteredKmh >= limit-config.approachingKmh)) ? filteredKmh : rawKmh
  const delta = currentKmh - limit
  const near = config.approachingKmh + (prior && prior!=='below' && prior!=='unavailable' ? config.releaseKmh : 0)
  let type:WarningKind = delta >= -near ? 'approaching' : 'below'
  if (delta > 0) type = delta >= config.significantKmh ||
    (prior==='significant' && delta >= config.significantKmh-config.releaseKmh) ? 'significant' : 'above'
  return {...base, type, currentKmh, excessKmh:Math.max(0,delta)}
}
