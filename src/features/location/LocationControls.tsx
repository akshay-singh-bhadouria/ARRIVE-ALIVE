import { CircleStop, LocateFixed, X } from 'lucide-react'
import type { LocationController } from './useLocation'
import './location.css'

export function LocationControls({ location }: { location: LocationController }) {
  const label = location.tracking ? 'Recenter on my location' : 'Use my location'
  return (
    <>
      <button title={label} aria-label={label} aria-pressed={location.following}
        className="locate" onClick={location.locate}><LocateFixed size={20} /></button>
      {location.tracking && (
        <button title="Stop tracking" aria-label="Stop tracking" onClick={location.stop}>
          <CircleStop size={19} />
        </button>
      )}
    </>
  )
}

export function LocationNotice({ location }: { location: LocationController }) {
  if (!location.message) return null
  return (
    <div role="status" className="map-notice gps-notice">
      {location.message}
      <button aria-label="Dismiss location message" onClick={location.dismiss}><X size={16} /></button>
    </div>
  )
}
