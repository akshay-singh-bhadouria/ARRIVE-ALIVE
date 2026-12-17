import type { Direction, Limit } from './types'

export function parseLimit(value?: string): number | null {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)\s*(km\/h|kph|mph|knots)?$/i)
  if (!match) return null
  const unit = match[2]?.toLowerCase()
  const speed = Number(match[1]) * (unit === 'mph' ? 1.609344 : unit === 'knots' ? 1.852 : 1)
  return speed > 0 && speed <= 300 ? speed : null
}

const uncertain: Limit = {kmh:null, reason:'uncertain'}
const missing: Limit = {kmh:null, reason:'missing'}

// Passenger cars only. Reject combinations whose priority or applicability is unclear.
export function resolveLimit(tags: Record<string,string>, direction: Direction): Limit {
  const classes = ['motorcar', 'motor_vehicle', 'vehicle', '']
  const irrelevant = /^(hgv|bus|psv|bicycle|motorcycle|moped|goods|trailer|coach|taxi|agricultural|foot|advisory|type|source|practical|signed)$/
  const values = new Map<string, number>()
  for (const [key, value] of Object.entries(tags)) {
    const [base,...parts] = key.split(':')
    if (base !== 'maxspeed') continue
    if (parts.some(p=>irrelevant.test(p))) continue
    const vehicle = parts.find(p=>classes.includes(p)) || ''
    const side = parts.find(p=>p==='forward'||p==='backward') || ''
    if (parts.length !== Number(!!vehicle) + Number(!!side)) return uncertain
    const speed = parseLimit(value)
    const name = vehicle + ':' + side
    if (speed === null || (values.has(name) && values.get(name) !== speed)) return uncertain
    values.set(name, speed)
  }
  if (!values.size) return missing
  function directional(side:string) {
    for (const vehicle of classes) {
      const specific = values.get(vehicle + ':' + side)
      if (specific !== undefined) return specific
      const both = values.get(vehicle + ':')
      if (both !== undefined) {
        if (classes.some(c=>values.has(c + ':' + side) && values.get(c + ':' + side) !== both)) return null
        return both
      }
    }
    return null
  }
  const forward = directional('forward')
  const backward = directional('backward')
  const kmh = direction === 'forward' ? forward : direction === 'backward' ? backward :
    forward === backward ? forward : null
  return kmh === null ? uncertain : { kmh, reason:'mapped' }
}
