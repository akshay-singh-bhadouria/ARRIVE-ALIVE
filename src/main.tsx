import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans/index.css'
import { Header, type View } from './components/Header'
import { Planner } from './features/planner/Planner'
import { InteractiveMap } from './features/map/InteractiveMap'
import { Telemetry } from './features/telemetry/Telemetry'
import { useLocation } from './features/location/useLocation'
import { useSearch } from './features/search/useSearch'
import { useRouting } from './features/routing/useRouting'
import { useSpeed } from './features/speed/useSpeed'
import { useRoadSafety } from './features/safety/useRoadSafety'
import { Portal } from './village/Portal'
import { DriveDemo } from './village/DriveDemo'
import { EmergencyFlow, type EmergencyInput } from './village/Emergency'
import { NAHRA } from './data/nahra.generated'
import { project, cumulative } from './village/geo'
import type { LngLat } from './data/types'
import './styles.css'

function viewFromHash(): View {
  const h = window.location.hash
  return h.startsWith('#/panchayat') ? 'panchayat' : h.startsWith('#/drive') ? 'drive' : 'navigate'
}

/** Nearest Nahra demo road to a point, if within 60 m. */
function roadNear(at: LngLat) {
  let best: { id: string; d: number } | null = null
  for (const r of NAHRA.roads) { const p = project(r.geometry, cumulative(r.geometry), at); if (!best || p.d < best.d) best = { id: r.id, d: p.d } }
  return best && best.d < 60 ? best.id : null
}

function App() {
  const [view, setView] = useState<View>(viewFromHash)
  const [sos, setSos] = useState<EmergencyInput | null>(null)
  useEffect(() => {
    const on = () => setView(viewFromHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const location = useLocation()
  const search = useSearch(location)
  const stops = { source: search.entries.source.place, destination: search.entries.destination.place }
  const routing = useRouting(stops, location.suspend, search.setExpanded)
  const speed = useSpeed(location)
  const safety = useRoadSafety(location, speed, routing.routes[routing.selected])
  function openSos() {
    // Live GPS if available, otherwise the Nahra demo location.
    const at: LngLat = location.fix ? [location.fix.longitude, location.fix.latitude] : NAHRA.meta.center
    setSos({ at, roadId: roadNear(at), trigger: 'sos', speedBefore: location.fix?.speedMps != null ? location.fix.speedMps * 3.6 : null })
  }
  return (
    <div className="app">
      <Header status={location.status} safety={safety} view={view} onSos={openSos} />
      {view === 'navigate' && <main className="workspace">
        <Planner search={search} routing={routing} safety={safety} />
        <InteractiveMap location={location} {...stops} routing={routing} segment={safety.match?.segment} curve={safety.curve} sign={safety.signage.signs[0]} night={safety.night} history={safety.history} hazards={safety.hazards}>
          <Telemetry location={location} reading={speed} safety={safety} />
        </InteractiveMap>
      </main>}
      {view === 'panchayat' && <main className="village-view"><Portal /></main>}
      {view === 'drive' && <main className="village-view"><DriveDemo /></main>}
      {sos && <EmergencyFlow input={sos} onClose={() => setSos(null)} />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
