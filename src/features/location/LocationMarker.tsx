import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LngLat, Marker, MercatorCoordinate, type Map as LibreMap } from 'maplibre-gl'
import type { Fix } from './types'
import { weakAccuracy } from './useLocation'

type Props = {
  map: LibreMap
  fix: Fix
  following: boolean
  recenter: number
}

function navigationZoom(fix: Fix) {
  // Leave room for the reported uncertainty on narrow screens.
  const radius = MercatorCoordinate.fromLngLat([fix.longitude, fix.latitude]).meterInMercatorCoordinateUnits()
  return Math.min(17.5, Math.log2(100 / (512 * radius * Math.max(1, fix.accuracy))))
}

// Keep the vehicle in the unobstructed map area on short landscape displays.
function followOffset(map: LibreMap): [number, number] {
  const container = map.getContainer()
  const panel = container.parentElement?.querySelector('.telemetry')?.getBoundingClientRect()
  if (!panel?.height) return [0, 0]
  const frame = container.getBoundingClientRect()
  const x = frame.width / 2
  const y = frame.height / 2
  const above = panel.top - frame.top
  const left = panel.left - frame.left
  // Leave the horizontal approach corridor visible for signs and bend labels
  // even when the vehicle itself fits just to the left of the telemetry.
  if (x + 32 < left && above>110) return [0,Math.min(0,above-y-44)]
  if (y + 32 < above || x + 32 < left) return [0, 0]
  return above > 110 ? [0, above / 2 - y] : [left / 2 - x, Math.min(y - 30, 45)]
}

export function LocationMarker({ map, fix, following, recenter }: Props) {
  const [element] = useState(() => document.createElement('div'))
  const marker = useRef<Marker | null>(null)
  const previous = useRef<number | null>(null)
  const followed = useRef<number | null>(null)
  const weak = useRef(false)

  useEffect(() => {
    element.className = 'vehicle'
    const pin = new Marker({
      element, rotationAlignment: 'map', pitchAlignment: 'map', subpixelPositioning: true,
    })
    marker.current = pin
    return () => {
      pin.remove()
      marker.current = null
      previous.current = null
      followed.current = null
    }
  }, [element, map])

  useEffect(() => {
    const pin = marker.current
    if (!pin) return
    const target = new LngLat(fix.longitude, fix.latitude)
    const last = previous.current
    previous.current = fix.timestamp
    if (!last) pin.setLngLat(target).addTo(map)

    const origin = pin.getLngLat()
    const smooth = last && fix.timestamp - last < 5000 &&
      origin.distanceTo(target) < 250 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const start = performance.now()
    const move = (now: number) => {
      const progress = Math.min(1, Math.max(0, now - start) / 400)
      pin.setLngLat([
        origin.lng + (fix.longitude - origin.lng) * progress,
        origin.lat + (fix.latitude - origin.lat) * progress,
      ])
      if (progress < 1) frame = requestAnimationFrame(move)
    }
    if (smooth && Math.abs(origin.lng - fix.longitude) < 180) frame = requestAnimationFrame(move)
    else pin.setLngLat(target)

    const radius = MercatorCoordinate.fromLngLat(target).meterInMercatorCoordinateUnits() * fix.accuracy
    const resize = () => {
      const diameter = 2 * radius * 512 * 2 ** map.getZoom()
      element.style.setProperty('--diameter', diameter + 'px')
    }
    resize()
    map.on('zoom', resize)
    return () => {
      cancelAnimationFrame(frame)
      map.off('zoom', resize)
    }
  }, [element, fix, map])

  useEffect(() => {
    if (!following) {
      followed.current = null
      return
    }
    const center = new LngLat(fix.longitude, fix.latitude)
    const reset = followed.current !== recenter || map.getCenter().distanceTo(center) > 250
    const zoom = navigationZoom(fix)
    const adjustZoom = reset || (weak.current && fix.accuracy <= weakAccuracy) || zoom < map.getZoom() - 1
    map.easeTo({ center, offset: followOffset(map), duration: reset ? 0 : 400,
      zoom: adjustZoom ? zoom : map.getZoom(), easing: t => t })
    weak.current = fix.accuracy > weakAccuracy
    followed.current = recenter
    const resize = () => map.easeTo({ center, offset: followOffset(map), duration: 0 })
    map.on('resize', resize)
    return () => { map.off('resize', resize) }
  }, [map, following, fix, recenter])

  return createPortal(
    <div className="vehicle-icon" role="img" aria-label="Current location">
      <div className="accuracy" />
      {fix.heading === null ? <div className="position-dot" /> : (
        <svg viewBox="0 0 40 40" width="40" height="40" style={{transform: 'rotate(' + fix.heading + 'deg)'}}>
          <path d="M20 2 35 36 20 29 5 36Z" fill="var(--accent)" stroke="#132018" strokeWidth="3" strokeLinejoin="round" />
          <path d="M20 6 32 33 20 27Z" fill="#93cd46" />
        </svg>
      )}
    </div>, element)
}
