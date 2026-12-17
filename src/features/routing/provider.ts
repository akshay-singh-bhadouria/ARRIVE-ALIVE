import type { Place } from '../search/types'

import { boundedJson } from '../safety/boundedJson'

export type DrivingRoute = {
  meters: number
  seconds: number
  coordinates: [number, number][]
  summary: string
  calculatedAt: number
  exclusions: [number,number][]
}

export interface RoutingProvider {
  name: string
  host: string
  creditUrl: string
  calculate(from: Place, to: Place, signal: AbortSignal): Promise<DrivingRoute[]>
}

const base = (import.meta.env.VITE_ROUTING_URL || 'https://routing.openstreetmap.de/routed-car').replace(/\/+$/, '')
const endpoint = new URL(base + '/route/v1/driving/', window.location.origin)
const publicDemo = endpoint.hostname === 'routing.openstreetmap.de'
const throttleKey = 'arrive-alive:routing:' + endpoint.origin
let nextAllowed = 0

// Only a cooldown timestamp is shared between tabs, never a query or route.
function deferUntil(time: number) {
  nextAllowed = Math.max(nextAllowed, time)
  try { localStorage.setItem(throttleKey, String(nextAllowed)) } catch { /* Private browsing */ }
}

async function reserve(signal: AbortSignal) {
  try { nextAllowed = Math.max(nextAllowed, Number(localStorage.getItem(throttleKey)) || 0) } catch { /* In-memory fallback */ }
  const delay = nextAllowed - Date.now()
  if (delay > 1200) throw new Error('Routing is busy. Retry in ' + Math.ceil(delay / 1000) + ' seconds.')
  if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay))
  signal.throwIfAborted()
  deferUntil(Date.now() + 1200)
}

function coordinate(place: Place) {
  const digits = place.gps ? 3 : 6
  return [place.longitude, place.latitude].map(n => n.toFixed(digits)).join(',')
}

function parseRoute(raw: unknown): DrivingRoute {
  const route = raw as { distance?: number; duration?: number; geometry?: {type?: string; coordinates?: unknown}
    legs?: {summary?: string; steps?: {
      maneuver?:{type?:string;location?:[number,number]}
      intersections?:{location?:[number,number];bearings?:number[]}[]
      geometry?:{coordinates?:[number,number][]}
    }[]}[] }
  const coords = route?.geometry?.coordinates
  if (route?.geometry?.type !== 'LineString' || !Array.isArray(coords) || coords.length < 2 ||
    !coords.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 &&
      Number.isFinite(p[1]) && Math.abs(p[1]) <= 90) ||
    typeof route.distance !== 'number' || !Number.isFinite(route.distance) || route.distance < 0 ||
    typeof route.duration !== 'number' || !Number.isFinite(route.duration) || route.duration < 0) {
    throw new Error('Invalid road data returned. Try again.')
  }
  if (!route.distance || !route.duration) throw new Error('Both places match the same road point. Choose different places.')
  const summary = route.legs?.[0]?.summary
  const exclusions:[number,number][] = []
  for (const step of route.legs?.[0]?.steps ?? []) {
    const type = step.maneuver?.type ?? ''
    if (step.maneuver?.location && !['depart','arrive','notification','new name'].includes(type)) {
      exclusions.push(step.maneuver.location)
    }
    if (/roundabout|rotary/.test(type)) {
      for (const point of step.geometry?.coordinates ?? []) exclusions.push(point)
    }
    for (const junction of step.intersections ?? []) {
      if (junction.location && (junction.bearings?.length ?? 0)>2) exclusions.push(junction.location)
    }
  }
  return {meters:route.distance, seconds:route.duration, coordinates:coords, calculatedAt:Date.now(), exclusions,
    summary: typeof summary === 'string' ? summary : ''}
}

async function request(path: string, signal: AbortSignal) {
  await reserve(signal)
  const url = new URL(path, endpoint)
  url.search = new URLSearchParams({alternatives:'2', geometries:'geojson', overview:'full', steps:'true'}).toString()
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.throwIfAborted()
  signal.addEventListener('abort', abort)
  const timer = window.setTimeout(abort, 20000)
  try {
    const response = await fetch(url, {signal:controller.signal, credentials:'omit', cache:'no-store', referrerPolicy:'strict-origin'})
    if (response.status === 429) {
      const header = response.headers.get('Retry-After') || ''
      const retry = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header)
      deferUntil(retry || Date.now() + 60000)
      throw new Error('Routing request limit reached. Retry in ' + Math.ceil((nextAllowed - Date.now()) / 1000) + ' seconds.')
    }
    const body = await boundedJson(response,16*1024*1024).catch(() => null)
    if (body?.code === 'NoSegment') throw new Error('No drivable road near a stop. Choose a nearby road or town.')
    if (body?.code === 'NoRoute' || (body?.code === 'Ok' && body.routes?.length === 0)) {
      throw new Error('No driving route found between these places.')
    }
    if (!response.ok || body?.code !== 'Ok' || !Array.isArray(body.routes)) {
      throw new Error('Routing service unavailable. Try again later.')
    }
    return body.routes.map(parseRoute) as DrivingRoute[]
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Routing timed out. Try again.', {cause: error})
    if (error instanceof TypeError) throw new Error('Cannot reach the routing service. Check your connection.', {cause: error})
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

export const osrm: RoutingProvider = {
  name: publicDemo ? 'OSRM · FOSSGIS' : 'OSRM',
  creditUrl: publicDemo ? 'https://routing.openstreetmap.de/about.html' : 'https://project-osrm.org/',
  host: endpoint.host,
  async calculate(from, to, signal) {
    const a = coordinate(from)
    const b = coordinate(to)
    if (a === b) throw new Error('Choose two distinct road locations.')
    const send = () => request(a + ';' + b, signal)
    return navigator.locks ? navigator.locks.request(throttleKey, {signal}, send) : send()
  },
}

