import { useEffect, useRef } from 'react'
import { Building2, Hospital, MapPin, Milestone, Trees, X } from 'lucide-react'
import type { SearchController } from './useSearch'

function icon(category: string) {
  if (/hospital|clinic/.test(category)) return Hospital
  if (/city|town/.test(category)) return Building2
  if (/village|hamlet/.test(category)) return Trees
  if (/road|street|primary|secondary/.test(category)) return Milestone
  return MapPin
}

export function SearchResults({ search }: { search: SearchController }) {
  const { panel, highlight } = search
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({block:'nearest'})
  }, [highlight, panel])
  if (!panel) return null
  return (
    <section className="search-results" aria-label="Place search">
      <div className="flex items-center justify-between">
        <h2 className="eyebrow">{panel.items?.length ? 'Choose your ' + (panel.field === 'source' ? 'starting point' : 'destination') : panel.field + ' search'}</h2>
        <button aria-label="Dismiss results" onClick={search.dismiss}><X size={16} /></button>
      </div>
      {panel.message && <p role="status">{panel.message}</p>}
      {panel.mode === 'error' && <button className="retry" onClick={() => {
        document.getElementById('location-' + panel.field)?.focus()
        search.submit(panel.field)
      }}>Retry</button>}
      {!!panel.items?.length && (
        <div id="places" role="listbox" aria-label="Matching places">
          {panel.items.map((place, index) => {
            const Icon = icon(place.category)
            const selected = index === highlight
            return (
              <button key={index} id={'place-' + index} role="option" aria-selected={selected}
                ref={selected ? active : undefined} tabIndex={-1}
                onClick={() => search.select(panel.field, place)}>
                <Icon size={18} />
                <span>
                  <strong>{place.name}</strong>
                  <small>{[place.area, place.category].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {panel.mode !== 'gps' && <div className="search-credit">
        <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>
        {' · '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </div>}
    </section>
  )
}
