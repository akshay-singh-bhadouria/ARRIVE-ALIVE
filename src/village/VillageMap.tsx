import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Map as LibreMap, Marker, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { mapStyle } from '../features/map/mapStyle'
import { NAHRA } from '../data/nahra.generated'
import type { Hazard, LngLat } from '../data/types'
import { hazardMeta } from '../data/store'
import type { Incident } from '../data/store'

export type Pin = { id: string; at: LngLat; kind: 'hazard' | 'crash' | 'facility' | 'responder' | 'village' | 'incident' | 'home'; html: string; title: string; color?: string; dim?: boolean }

type Props = {
  roadColors: Record<string, string>
  selectedRoad?: string | null
  onRoad?: (id: string) => void
  pins: Pin[]
  onPin?: (pin: Pin) => void
  vehicle?: { at: LngLat; heading: number } | null
  follow?: boolean
  line?: LngLat[] | null
  lineColor?: string
  focus?: LngLat[] | null
  day?: boolean
  onClick?: (at: LngLat) => void
  className?: string
}

const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

export function hazardPins(hazards: Hazard[], filter?: (h: Hazard) => boolean): Pin[] {
  return hazards.filter(h => !filter || filter(h)).map(h => ({
    id: h.id, at: h.at, kind: 'hazard', color: hazardMeta[h.type].color, dim: h.status === 'resolved',
    html: hazardMeta[h.type].glyph, title: `${hazardMeta[h.type].label} · ${h.status}`,
  }))
}
export function basePins(opts: { crashes?: boolean; facilities?: boolean; responders?: boolean; villages?: boolean; incidents?: Incident[] }): Pin[] {
  const pins: Pin[] = []
  if (opts.villages !== false) for (const v of NAHRA.villages) pins.push({ id: 'v-' + v.name, at: v.at, kind: v.home ? 'home' : 'village', html: v.name, title: v.name })
  if (opts.crashes) for (const c of NAHRA.crashes) pins.push({ id: c.id, at: c.at, kind: 'crash', html: c.severity === 'fatal' ? '✖' : '•', title: `${c.severity} crash · ${c.vehicle}`, color: c.severity === 'fatal' ? '#DC2626' : '#F97316' })
  if (opts.facilities) for (const f of NAHRA.facilities) pins.push({ id: f.id, at: f.at, kind: 'facility', html: f.trauma ? 'T' : 'H', title: f.name })
  if (opts.responders) for (const r of NAHRA.responders) pins.push({ id: r.id, at: r.at, kind: 'responder', html: '+', title: r.role })
  for (const i of opts.incidents ?? []) if (i.status !== 'closed' && i.status !== 'cancelled') pins.push({ id: i.id, at: i.at, kind: 'incident', html: 'SOS', title: 'Active emergency' })
  return pins
}

export function VillageMap({ roadColors, selectedRoad, onRoad, pins, onPin, vehicle, follow, line, lineColor = '#B8EE65', focus, day = false, onClick, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<LibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const markers = useRef(new Map<string, Marker>())
  const car = useRef<Marker | null>(null)
  const handlers = useRef({ onRoad, onPin, onClick })
  handlers.current = { onRoad, onPin, onClick }

  useEffect(() => {
    if (!box.current) return
    let m: LibreMap
    try {
      m = new LibreMap({ container: box.current, style: mapStyle(day), center: NAHRA.meta.center, zoom: 12.6, attributionControl: false, maxZoom: 18 })
    } catch { return }
    const add = () => {
      if (m.getSource('v-roads')) return
      m.addSource('v-roads', { type: 'geojson', data: empty })
      m.addSource('v-line', { type: 'geojson', data: empty })
      m.addLayer({ id: 'v-roads-hit', type: 'line', source: 'v-roads', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 18 } })
      m.addLayer({ id: 'v-roads-casing', type: 'line', source: 'v-roads', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['case', ['get', 'selected'], '#ffffff', '#0b0f0c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 16, 14] } })
      m.addLayer({ id: 'v-roads-line', type: 'line', source: 'v-roads', filter: ['!=', ['get', 'surface'], 'kachcha'], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 9] } })
      m.addLayer({ id: 'v-roads-kachcha', type: 'line', source: 'v-roads', filter: ['==', ['get', 'surface'], 'kachcha'],
        paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 9], 'line-dasharray': [1.2, 0.8] } })
      m.addLayer({ id: 'v-line', type: 'line', source: 'v-line', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-dasharray': [2, 1.2], 'line-opacity': 0.9 } })
      setReady(r => !r || r)
    }
    m.on('load', add)
    m.on('error', () => { /* tiles may fail offline; overlays still render */ })
    // If base tiles never load (offline), still add overlays.
    const t = window.setTimeout(() => { if (m.isStyleLoaded()) add() }, 4000)
    m.on('click', e => {
      const f = m.getLayer('v-roads-hit') ? m.queryRenderedFeatures(e.point, { layers: ['v-roads-hit'] })[0] : undefined
      if (f?.properties?.id && handlers.current.onRoad) handlers.current.onRoad(String(f.properties.id))
      handlers.current.onClick?.([e.lngLat.lng, e.lngLat.lat])
    })
    m.on('mouseenter', 'v-roads-hit', () => { m.getCanvas().style.cursor = 'pointer' })
    m.on('mouseleave', 'v-roads-hit', () => { m.getCanvas().style.cursor = '' })
    setMap(m)
    const ms = markers.current
    return () => { window.clearTimeout(t); ms.forEach(x => x.remove()); ms.clear(); car.current?.remove(); car.current = null; m.remove(); setMap(null); setReady(false) }
  }, [day])

  // roads
  useEffect(() => {
    if (!map || !ready) return
    map.getSource<GeoJSONSource>('v-roads')?.setData({ type: 'FeatureCollection', features: NAHRA.roads.map(r => ({
      type: 'Feature', properties: { id: r.id, color: roadColors[r.id] ?? '#888', surface: r.surface, selected: r.id === selectedRoad },
      geometry: { type: 'LineString', coordinates: r.geometry } })) })
  }, [map, ready, roadColors, selectedRoad])

  useEffect(() => {
    if (!map || !ready) return
    map.getSource<GeoJSONSource>('v-line')?.setData(line && line.length > 1 ? { type: 'Feature', properties: { color: lineColor }, geometry: { type: 'LineString', coordinates: line } } : empty)
  }, [map, ready, line, lineColor])

  // pins
  useEffect(() => {
    if (!map) return
    const keep = new Set(pins.map(p => p.id))
    markers.current.forEach((mk, id) => { if (!keep.has(id)) { mk.remove(); markers.current.delete(id) } })
    for (const p of pins) {
      const sig = `${p.kind}|${p.html}|${p.color}|${p.dim}|${p.at.join(',')}`
      const old = markers.current.get(p.id)
      if (old && old.getElement().dataset.sig === sig) continue
      old?.remove()
      const label = p.kind === 'village' || p.kind === 'home'
      const el = document.createElement(label ? 'div' : 'button')
      if (!label) (el as HTMLButtonElement).type = 'button'
      el.className = `vpin vpin-${p.kind}${p.dim ? ' vpin-dim' : ''}`
      el.dataset.sig = sig
      el.title = p.title
      if (!label) el.setAttribute('aria-label', p.title)
      el.innerHTML = p.html
      if (p.color) el.style.setProperty('--pin', p.color)
      el.addEventListener('click', ev => { ev.stopPropagation(); handlers.current.onPin?.(p) })
      const mk = new Marker({ element: el }).setLngLat(p.at).addTo(map)
      markers.current.set(p.id, mk)
    }
  }, [map, pins])

  // vehicle
  useEffect(() => {
    if (!map) return
    if (!vehicle) { car.current?.remove(); car.current = null; return }
    if (!car.current) {
      const el = document.createElement('div')
      el.className = 'vcar'
      el.innerHTML = '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M20 4 L32 34 L20 27 L8 34 Z" fill="#B8EE65" stroke="#0b0f0c" stroke-width="2.5" stroke-linejoin="round"/></svg>'
      car.current = new Marker({ element: el, rotationAlignment: 'map' }).setLngLat(vehicle.at).addTo(map)
    }
    car.current.setLngLat(vehicle.at).setRotation(vehicle.heading)
    if (follow) map.easeTo({ center: vehicle.at, zoom: Math.max(map.getZoom(), 15), duration: 400 })
  }, [map, vehicle, follow])

  // fit
  const focusKey = focus ? focus.map(p => p.join(',')).join(';') : ''
  useEffect(() => {
    if (!map || !focus || !focus.length) return
    const b = new LngLatBounds(focus[0], focus[0])
    focus.forEach(p => b.extend(p))
    map.fitBounds(b, { padding: 60, maxZoom: 15.5, duration: 700 })
  }, [map, focusKey])

  return <div className={'vmap ' + (className ?? '')}>
    <div ref={box} className="vmap-surface" />
    <div className="vmap-credit">© OpenStreetMap contributors · demo overlays</div>
  </div>
}
