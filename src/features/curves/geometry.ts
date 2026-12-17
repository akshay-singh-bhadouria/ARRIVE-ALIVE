import { haversineMeters } from '../speed/measurement.ts'
import type { Point } from '../safety/types'

const rad = Math.PI/180
export const delta = (a:number,b:number)=>((b-a+540)%360)-180
export function metric([x,y]:Point,[lon,lat]:Point):Point {
  return [(x-lon)*111195*Math.cos(lat*rad),(y-lat)*111195]
}
export function bearing(a:Point,b:Point) {
  const [x,y] = metric(b,a)
  return (Math.atan2(x,y)/rad+360)%360
}
export function distance([longitude,latitude]:Point,b:Point) {
  return haversineMeters({longitude,latitude},{longitude:b[0],latitude:b[1]})
}

export function project(point:Point,a:Point,b:Point) {
  const [x,y] = metric(point,a)
  const [u,v] = metric(b,a)
  const fraction = Math.max(0,Math.min(1,(x*u+y*v)/(u*u+v*v || 1)))
  return {fraction,offset:Math.hypot(x-fraction*u,y-fraction*v)}
}

export type Path = {points:Point[]; metres:number[]; length:number}
export function pathOf(input:Point[]):Path|null {
  const points:Point[] = [], metres:number[] = []
  let length = 0
  for (const point of input) {
    if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) ||
        Math.abs(point[0])>180 || Math.abs(point[1])>=90) return null
    const last = points.at(-1)
    if (last) {
      const gap = distance(last,point)
      if (gap < 0.5) continue
      if (gap > 5000 || Math.abs(last[0]-point[0])>180) return null
      length += gap
    }
    points.push(point)
    metres.push(length)
  }
  return points.length >= 2 && length <= 5_000_000 ? {points,metres,length} : null
}

// Index of the first original vertex at or beyond a distance along the path.
export function indexAt(path:Path,m:number) {
  let lo=1, hi=path.points.length-1
  while (lo<hi) {
    const mid=(lo+hi)>>1
    if (path.metres[mid]<m) lo=mid+1
    else hi=mid
  }
  return lo
}
export function sample(path:Path,m:number):Point {
  const i=indexAt(path,m), a=path.points[i-1], b=path.points[i]
  const t=Math.min(1,Math.max(0,(m-path.metres[i-1])/(path.metres[i]-path.metres[i-1])))
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
}
export function curvature(turn:number,length:number) {
  const inverseMetres=Math.abs(turn)*rad/length
  return {inverseMetres,radius:1/inverseMetres}
}
