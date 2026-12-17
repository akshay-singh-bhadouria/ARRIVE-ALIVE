import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans/index.css'
import { Header } from './components/Header'
import { Planner } from './features/planner/Planner'
import { InteractiveMap } from './features/map/InteractiveMap'
import { Telemetry } from './features/telemetry/Telemetry'
import { useLocation } from './features/location/useLocation'
import { useSearch } from './features/search/useSearch'
import { useRouting } from './features/routing/useRouting'
import { useSpeed } from './features/speed/useSpeed'
import { useRoadSafety } from './features/safety/useRoadSafety'
import './styles.css'

function App() {
  const location = useLocation()
  const search = useSearch(location)
  const stops = { source: search.entries.source.place, destination: search.entries.destination.place }
  const routing = useRouting(stops, location.suspend, search.setExpanded)
  const speed = useSpeed(location)
  const safety = useRoadSafety(location, speed, routing.routes[routing.selected])
  return (
    <div className="app">
      <Header status={location.status} safety={safety} />
      <main className="workspace">
        <Planner search={search} routing={routing} safety={safety} />
        <InteractiveMap location={location} {...stops} routing={routing} segment={safety.match?.segment} curve={safety.curve} sign={safety.signage.signs[0]} night={safety.night} history={safety.history} hazards={safety.hazards}>
          <Telemetry location={location} reading={speed} safety={safety} />
        </InteractiveMap>
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
