import type { Geocoder, Place } from './types'

// Use a Photon-compatible instance for anything beyond occasional development searches.
const endpoint = import.meta.env.VITE_PHOTON_URL || '/api/places'

function parseFeature(feature: unknown): Place[] {
  if (!feature || typeof feature !== 'object') return []
  const { geometry, properties } = feature as {
    geometry?: { type: string; coordinates: unknown[] }
    properties?: Record<string, unknown>
  }
  if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates) || !properties) return []
  const [longitude, latitude] = geometry.coordinates
  if (typeof longitude !== 'number' || typeof latitude !== 'number' ||
    !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return []

  const text = (key: string) => typeof properties[key] === 'string' ? properties[key].trim() : ''
  const street = [text('housenumber'), text('street')].filter(Boolean).join(' ')
  const name = text('name') || street
  if (!name) return []
  const locality = [text('city'), text('district'), text('county')].find(s => s && s !== name)
  const area = [...new Set([street, locality, text('state'), text('country')])]
    .filter(value => value && value !== name).join(', ')
  const category = (text('osm_value') === 'administrative' ? text('type') :
    text('osm_value') || text('type')).replaceAll('_', ' ')
  return [{name, area, category, longitude, latitude}]
}

class SearchError extends Error {}

export const photon: Geocoder = {
  async search(query, signal) {
    const url = new URL(endpoint, window.location.href)
    // Fixed regional bias. The user's GPS fix is never part of a search.
    url.search = new URLSearchParams(endpoint === '/api/places' ? {q: query} :
      {q: query, lang: 'en', limit: '8', lat: '23', lon: '79', zoom: '5'}).toString()
    const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'strict-origin' })
    if (response.status === 429) {
      const after = response.headers.get('Retry-After')
      const retryAt = after && /^\d+$/.test(after) ? Date.now() + Number(after) * 1000 : Date.parse(after || '')
      throw new RateLimit(retryAt || Date.now() + 60000)
    }
    if (!response.ok) throw new SearchError('Search service unavailable. Try again later.')
    const data = await response.json()
    if (!Array.isArray(data?.features)) throw new SearchError('Invalid response from search service.')
    const places: Place[] = data.features.flatMap(parseFeature)
    if (data.features.length && !places.length) throw new SearchError('No usable location data returned.')
    return places
  },
}

class RateLimit extends Error {
  constructor(readonly until: number) { super() }
}

export function createSearch(provider: Geocoder) {
  const cache = new Map<string, {items: Place[]; expires: number}>()
  let nextRequest = 0
  let cooldown = 0
  // One shared queue for both fields, including retries. Superseded searches never start.
  let tail = Promise.resolve()
  function search(query: string, signal: AbortSignal) {
    const task = tail.then(async () => {
      signal.throwIfAborted()
      const key = query.toLowerCase()
      const entry = cache.get(key)
      if (entry && entry.expires > Date.now()) return entry.items
      const limited = () => new SearchError('Search limit reached. Retry in ' +
        Math.max(1, Math.ceil((cooldown - Date.now()) / 1000)) + ' seconds.')
      if (cooldown > Date.now()) throw limited()
      const wait = nextRequest - Date.now()
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
      signal.throwIfAborted()
      nextRequest = Date.now() + 1500
      const controller = new AbortController()
      const cancel = () => controller.abort()
      signal.addEventListener('abort', cancel)
      const timer = setTimeout(cancel, 12000)
      try {
        const items = await provider.search(query, controller.signal)
        if (cache.size >= 48) cache.delete(cache.keys().next().value!)
        cache.set(key, { items, expires: Date.now() + 30 * 60000 })
        return items
      } catch (error) {
        if (error instanceof RateLimit) {
          cooldown = error.until
          throw limited()
        }
        if (error instanceof SearchError) throw error
        throw new SearchError(controller.signal.aborted ? 'Search timed out.' : 'Search failed. Check your connection.')
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
      }
    })
    tail = task.then(() => {}, () => {})
    return task
  }
  return search
}

export const searchPlaces = createSearch(photon)
