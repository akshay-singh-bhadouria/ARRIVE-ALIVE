import { Route, Waypoints } from 'lucide-react'
import { Comparison } from '../comparison/Comparison'
import { SideBySide } from '../comparison/SideBySide'
import type { Safety } from '../safety/useRoadSafety'
import type { DrivingRoute } from './provider'
import type { Routing } from './useRouting'
import './routing.css'

function duration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60))
  const hours = Math.floor(minutes / 60)
  return hours ? hours + ' hr' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '') : minutes + ' min'
}

function distance(meters: number) {
  return meters < 1000 ? Math.max(1, Math.round(meters)) + ' m' : (meters / 1000).toFixed(1) + ' km'
}

export function routeSummary(route: DrivingRoute) {
  return duration(route.seconds) + ' · ' + distance(route.meters)
}

export function RoutePanel({routing,safety}: {routing: Routing;safety:Safety}) {
  const { routes, ready, loading, error, provider, gps } = routing
  return (
    <section className="route-panel" aria-label="Driving routes">
      {!routes.length && <>
        {ready && !loading && <p className="route-note">
          Sends both stops to {provider.host}, which may log requests.
          {gps && ' GPS is rounded to three decimals and may match a nearby road.'}
        </p>}
        <button className="find flex w-full items-center justify-center gap-2 bg-accent text-base"
          disabled={!ready} onClick={loading ? routing.clear : routing.calculate}>
          <Route size={18} strokeWidth={2.4} />{loading ? 'Cancel search' : error ? 'Retry route' : 'Find driving routes'}
        </button>
      </>}
      <div className="route-title flex items-center justify-between border-t border-line">
        <h2 className="eyebrow">Driving routes</h2>
        <SideBySide/>
        {!!routes.length && <button onClick={routing.clear}>Clear routes</button>}
      </div>
      <div aria-live="polite">
        {!routes.length && <div className="route-empty">
          <Waypoints size={30} strokeWidth={1.5} />
          <p className={error ? 'text-warning' : ''}>{loading ? 'Finding driving routes…' : error ||
            (ready ? 'Ready to calculate road distance and travel time.' : 'Select a starting point and destination.')}</p>
        </div>}
      </div>
      {!!routes.length && <Comparison key={routes[0].calculatedAt} routing={routing} safety={safety} duration={duration} distance={distance}/>}
      {ready && <a className="route-credit" href={provider.creditUrl} target="_blank" rel="noreferrer">{provider.name}</a>}
    </section>
  )
}
