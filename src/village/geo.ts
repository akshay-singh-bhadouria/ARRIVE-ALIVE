import type { LngLat } from '../data/types'

const R = 6371008.8
const rad = (d: number) => d * Math.PI / 180
export function distance([lo1, la1]: LngLat, [lo2, la2]: LngLat) {
  const x = rad(lo2 - lo1) * Math.cos(rad((la1 + la2) / 2))
  return Math.hypot(x, rad(la2 - la1)) * R
}
export function bearing([lo1, la1]: LngLat, [lo2, la2]: LngLat) {
  const y = Math.sin(rad(lo2 - lo1)) * Math.cos(rad(la2))
  const x = Math.cos(rad(la1)) * Math.sin(rad(la2)) - Math.sin(rad(la1)) * Math.cos(rad(la2)) * Math.cos(rad(lo2 - lo1))
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360
}
export const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180
export function cumulative(line: LngLat[]) {
  const c = [0]
  for (let i = 1; i < line.length; i++) c.push(c[i - 1] + distance(line[i - 1], line[i]))
  return c
}
export function pointAt(line: LngLat[], cum: number[], d: number): LngLat {
  d = Math.max(0, Math.min(d, cum[cum.length - 1]))
  let i = 1
  while (i < cum.length - 1 && cum[i] < d) i++
  const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
  return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]
}
/** Bearing of travel at distance d (looking `span` metres ahead). */
export function headingAt(line: LngLat[], cum: number[], d: number, span = 25) {
  return bearing(pointAt(line, cum, d - span), pointAt(line, cum, d + span))
}
/** Nearest point on a polyline: distance from p and chainage (m). */
export function project(line: LngLat[], cum: number[], p: LngLat) {
  let best = { d: Infinity, at: 0 }
  const k = Math.cos(rad(p[1]))
  for (let i = 1; i < line.length; i++) {
    const ax = line[i - 1][0] * k, ay = line[i - 1][1], bx = line[i][0] * k, by = line[i][1]
    const vx = bx - ax, vy = by - ay
    const t = Math.max(0, Math.min(1, ((p[0] * k - ax) * vx + (p[1] - ay) * vy) / (vx * vx + vy * vy || 1)))
    const q: LngLat = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]
    const dd = distance(p, q)
    if (dd < best.d) best = { d: dd, at: cum[i - 1] + (cum[i] - cum[i - 1]) * t }
  }
  return best
}
export const fmtKm = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`
export const inr = (n: number) => '₹' + n.toLocaleString('en-IN')
export function ago(t: number, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}
