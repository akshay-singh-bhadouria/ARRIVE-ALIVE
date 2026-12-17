export type Field = 'source' | 'destination'
export type Place = {
  name: string
  area: string
  category: string
  longitude: number
  latitude: number
  gps?: boolean
}
export type Stops = Record<Field, Place | null>
export interface Geocoder {
  search(query: string, signal: AbortSignal): Promise<Place[]>
}
export type Panel = {
  field: Field
  mode: 'loading' | 'results' | 'error' | 'notice' | 'gps'
  message?: string
  items?: Place[]
}
