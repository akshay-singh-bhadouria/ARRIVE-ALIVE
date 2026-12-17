import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LngLatBounds, Marker, type Map as LibreMap } from 'maplibre-gl'
import { CircleDot, MapPin } from 'lucide-react'
import type { Field, Place, Stops } from './types'
import type { DrivingRoute } from '../routing/provider'
import './markers.css'

function PlaceMarker({map, field, place, below}: {
  map: LibreMap; field: Field; place: Place; below: boolean
}) {
  const [element] = useState(() => document.createElement('div'))
  useEffect(() => {
    element.className = 'stop-marker'
    const marker = new Marker({element}).setLngLat([place.longitude, place.latitude]).addTo(map)
    return () => { marker.remove() }
  }, [map, element, place])
  const Icon = field === 'source' ? CircleDot : MapPin
  return createPortal(
    <div role="img" aria-label={field + ': ' + place.name} data-stop={field} data-below={below} title={place.name}>
      <div className="stop-name"><Icon size={16} /><span>{place.name}</span></div>
    </div>, element)
}

function frameStops(map: LibreMap, places: Place[], routes: DrivingRoute[]) {
  const frame = map.getContainer().getBoundingClientRect()
  const panel = map.getContainer().parentElement?.querySelector('.telemetry')?.getBoundingClientRect()
  if (!frame.width || !frame.height || !panel?.height) return
  const bounds = new LngLatBounds()
  for (const place of places) bounds.extend([place.longitude, place.latitude])
  for (const route of routes) {
    for (const point of route.coordinates) bounds.extend(point)
  }
  if (bounds.getEast() - bounds.getWest() > 180) {
    bounds.setNorthEast([bounds.getWest() + 360, bounds.getNorth()])
    bounds.setSouthWest([Math.max(...places.map(p => p.longitude)), bounds.getSouth()])
  }
  // Reserve the telemetry footprint and room for the two name tags.
  const side = Math.min(frame.width * 0.37, 150)
  const padding = { left: side, right: side, top: 68, bottom: frame.bottom - panel.top + 60 }
  if (panel.top - frame.top < 175) {
    // Short landscape screens have space to the left of the telemetry panel.
    const compact = window.matchMedia('(max-height: 405px) and (min-width: 520px) and (max-width: 767px)').matches
    const gap = Math.min(64, (panel.left - frame.left) * 0.37)
    padding.left = compact ? 142 : gap
    padding.right = frame.right - panel.left + (compact ? 53 : gap)
    padding.top = compact ? 53 : 148
    padding.bottom = 54
  } else if (window.innerHeight <= 580) {
    padding.top = 105
  } else if (routes.length && frame.width < 550 && panel.top - frame.top > 420) {
    // Fit the route below the map tools instead of leaving wide gutters on phones.
    padding.top = 245
    padding.left = padding.right = Math.min(frame.width * 0.21 + 5, 88)
  }
  const camera = map.cameraForBounds(bounds, { padding, maxZoom: places.length === 1 ? 14 : 17 })
  if (camera) map.jumpTo({ ...camera, pitch: 0 })
}

export function PlaceMarkers({ map, source, destination, following, routes }: Stops & {
  map: LibreMap; following: boolean; routes: DrivingRoute[]
}) {
  const previous = useRef<(Stops & {routes: DrivingRoute[]}) | null>(null)
  useEffect(() => {
    // Panning out of GPS follow mode should not undo the user's pan.
    const changed = previous.current?.source !== source || previous.current?.destination !== destination ||
      previous.current?.routes !== routes
    previous.current = { source, destination, routes }
    if (following || (!source && !destination)) return
    const places = [source, destination].filter((place): place is Place => !!place)
    const update = () => frameStops(map, places, routes)
    const frame = requestAnimationFrame(() => {
      if (!changed) return
      map.resize()
      update()
    })
    map.on('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      map.off('resize', update)
    }
  }, [map, source, destination, following, routes])
  const sourceAbove = !source || !destination || source.latitude >= destination.latitude
  return <>
    {source && <PlaceMarker map={map} field="source" place={source} below={!sourceAbove} />}
    {destination && <PlaceMarker map={map} field="destination" place={destination} below={!!source && sourceAbove} />}
  </>
}
