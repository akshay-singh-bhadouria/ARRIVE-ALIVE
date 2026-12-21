import { useEffect, useRef, useState } from 'react'
import { searchPlaces } from './geocoder'
import type { Field, Panel, Place } from './types'
import type { LocationController } from '../location/useLocation'

type Entry = { text: string; place: Place | null }
const empty: Entry = { text: '', place: null }

export function useSearch(location: LocationController) {
  const [entries, setEntries] = useState({ source: empty, destination: empty })
  const [panel, setPanel] = useState<Panel | null>(null)
  const [highlight, setHighlight] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  function dismiss() {
    pending.current?.abort()
    setPanel(null)
    setHighlight(0)
  }

  function edit(field: Field, text: string) {
    dismiss()
    setEntries(prev => ({ ...prev, [field]: { text, place: null } }))
  }

  async function submit(field: Field) {
    dismiss()
    const query = entries[field].text.trim().replace(/\s+/g, ' ')
    if (query.length < 2 || !/[\p{L}\p{N}]/u.test(query)) {
      setPanel({field, mode:'notice', message:'Enter at least two characters and include a letter or number.'})
      return
    }
    if (entries[field].place?.gps) return
    const request = new AbortController()
    pending.current = request
    setPanel({field, mode:'loading', message:'Searching…'})
    try {
      const items = await searchPlaces(query, request.signal)
      if (request.signal.aborted) return
      setPanel({field, mode:'results', items, message: items.length ? undefined : 'No places found. Try adding a district or state.'})
    } catch (error) {
      if (!request.signal.aborted) setPanel({field, mode:'error', message: (error as Error).message})
    }
  }

  function select(field: Field, place: Place) {
    dismiss()
    const other = entries[field === 'source' ? 'destination' : 'source'].place
    if (other && other.latitude === place.latitude && other.longitude === place.longitude) {
      setPanel({field, mode:'notice', message:'Choose different starting and destination points.'})
      return
    }
    location.suspend()
    setEntries(prev => ({ ...prev, [field]: {text: place.name, place} }))
    if (other) setExpanded(false)
  }

  function chooseGps() {
    dismiss()
    setPanel({field:'source', mode:'gps', message:'Waiting for your current location…'})
    if (!location.tracking) location.locate()
  }

  useEffect(() => {
    if (!location.tracking) {
      setEntries(prev => {
        if (!prev.source.place?.gps && !prev.destination.place?.gps) return prev
        return { source: prev.source.place?.gps ? empty : prev.source,
          destination: prev.destination.place?.gps ? empty : prev.destination }
      })
    }
    if (panel?.mode !== 'gps') return
    const fix = location.fix
    if (fix && Date.now() - fix.timestamp < 20000) {
      select('source', { name:'Current location', latitude:fix.latitude, longitude:fix.longitude,
        area:'', category:'GPS', gps:true })
    } else if (!location.tracking || location.status === 'lost' || location.status === 'weak') {
      setPanel({field:'source', mode:'notice', message: location.message || 'No recent location. Try again.'})
    }
  }, [location.tracking, location.fix, location.message, location.status, panel?.mode])

  function swap() {
    dismiss()
    setEntries(prev => ({ source: prev.destination, destination: prev.source }))
  }

  return { entries, panel, highlight, setHighlight, expanded, setExpanded, dismiss, edit, submit, select, swap, chooseGps }
}

export type SearchController = ReturnType<typeof useSearch>
