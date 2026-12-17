export type Fix = {
  latitude: number
  longitude: number
  accuracy: number
  speedMps: number | null
  heading: number | null
  timestamp: number
}

export type GpsStatus = 'inactive' | 'locating' | 'active' | 'weak' | 'lost' | 'denied' | 'unavailable'

export type LocationState = {
  status: GpsStatus
  tracking: boolean
  following: boolean
  fix: Fix | null
  message?: string
}
