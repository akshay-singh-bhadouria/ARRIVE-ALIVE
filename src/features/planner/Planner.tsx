import { ArrowDownUp, ChevronDown, LocateFixed, Search } from 'lucide-react'
import { RoutePanel, routeSummary } from '../routing/RoutePanel'
import type { Routing } from '../routing/useRouting'
import { LocationInput } from '../search/LocationInput'
import { SearchResults } from '../search/SearchResults'
import type { SearchController } from '../search/useSearch'
import '../search/search.css'

import type { Safety } from '../safety/useRoadSafety'
export function Planner({ search, routing, safety }: { search: SearchController; routing: Routing; safety:Safety }) {
  const { expanded, setExpanded, entries } = search
  const active = routing.routes[routing.selected]
  const pendingField = (['source', 'destination'] as const).find(field =>
    entries[field].text.trim() && !entries[field].place)
  return (
    <aside className="planner bg-panel" data-expanded={expanded} onKeyDown={event => {
      if (event.key === 'Escape') search.dismiss()
    }}>
      <h1>
        <span className="hidden md:block">Journey Planner</span>
        <button className="flex w-full items-center justify-between md:hidden"
          aria-label="Journey Planner" aria-expanded={expanded} aria-controls="plan" onClick={() => { search.dismiss(); setExpanded(!expanded) }}>
          {active && !expanded ? <span className="mobile-summary">{routeSummary(active)} · {routing.routes.length === 1 ? 'View route' : 'Compare routes'}</span> : 'Journey Planner'}
          <ChevronDown className={expanded ? '' : 'rotate-180'} size={20} />
        </button>
      </h1>
      <div id="plan">
        <div className="relative grid gap-3">
          <LocationInput field="source" search={search} />
          <LocationInput field="destination" search={search} />
          <button className="swap" aria-label="Swap locations" disabled={!entries.source.text && !entries.destination.text}
            onClick={search.swap}><ArrowDownUp size={16} /></button>
        </div>
        <button className="gps-source" onClick={search.chooseGps}>
          <LocateFixed size={16} />Use current location as source
        </button>
        <SearchResults search={search} />
        {!search.panel && (pendingField ? (
          <button className="find flex w-full items-center justify-center gap-2 bg-accent text-base"
            onClick={() => {
              document.getElementById('location-' + pendingField)?.focus()
              search.submit(pendingField)
            }}>
            <Search size={18} />Search for {pendingField === 'source' ? 'starting point' : 'destination'}
          </button>
        ) : <RoutePanel routing={routing} safety={safety} />)}
      </div>
    </aside>
  )
}
