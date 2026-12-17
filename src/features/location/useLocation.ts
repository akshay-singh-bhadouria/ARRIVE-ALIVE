import { useCallback, useEffect, useRef, useState } from 'react'
import type { Fix, LocationState } from './types'

const inactive: LocationState = { status: 'inactive', tracking: false, following: false, fix: null }
const freshness = 20_000
export const weakAccuracy = 60
type Session = { id?: number; timer?: number }
const lost = { status: 'lost', fix: null, message: 'Signal lost. Waiting for location.' } as const

export function useLocation() {
  const [state, setState] = useState<LocationState>(inactive)
  const [recenter, setRecenter] = useState(0)
  const session = useRef<Session | null>(null)

  const clear = useCallback(() => {
    const current = session.current
    session.current = null
    if (current?.id !== undefined) navigator.geolocation.clearWatch(current.id)
    window.clearTimeout(current?.timer)
  }, [])

  useEffect(() => {
    function checkAge() {
      if (document.hidden) return
      setState(s => s.fix && Date.now() - s.fix.timestamp >= freshness ? { ...s, ...lost } : s)
    }
    document.addEventListener('visibilitychange', checkAge)
    return () => {
      document.removeEventListener('visibilitychange', checkAge)
      clear()
    }
  }, [clear])

  function locate() {
    if (session.current) {
      setRecenter(value => value + 1)
      setState(s => ({ ...s, following: true }))
      return
    }
    function unavailable(message: string, denied = false) {
      clear()
      setState({ ...inactive, status: denied ? 'denied' : 'unavailable', message })
    }
    if (!window.isSecureContext) return unavailable('Location requires HTTPS or localhost.')
    if (!navigator.geolocation?.watchPosition) return unavailable('Browser location is unsupported.')

    const current: Session = {}
    session.current = current
    setState({ status: 'locating', tracking: true, following: true, fix: null })
    let lastTime = 0
    function signalLost() {
      if (session.current === current) setState(s => ({ ...s, ...lost }))
    }
    function received({ coords, timestamp }: GeolocationPosition) {
      if (session.current !== current || timestamp < lastTime) return
      const { latitude, longitude, accuracy, heading } = coords
      const age = Date.now() - timestamp
      if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite) ||
        Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
        age >= freshness || age < -1000 || accuracy < 0) {
        signalLost()
        return
      }
      lastTime = timestamp
      window.clearTimeout(current.timer)
      current.timer = window.setTimeout(signalLost, freshness - Math.max(age, 0))
      const weak = accuracy > weakAccuracy
      const fix: Fix | null = accuracy > 5000 ? null : {
        latitude, longitude, accuracy, timestamp,
        speedMps: coords.speed ?? null,
        heading: !weak && heading !== null && heading >= 0 && heading < 360 ? heading : null,
      }
      setState(s => ({
        ...s, fix, status: weak ? 'weak' : 'active',
        message: !fix ? 'Location too imprecise. Waiting for a better fix.' : undefined,
      }))
    }
    function failed(error: GeolocationPositionError) {
      if (session.current !== current) return
      if (error.code === 1) return unavailable('Allow location in site settings to try again.', true)
      if (lastTime) return signalLost()
      unavailable(error.code === 3 ? 'Location timed out. Try again.' : 'Location unavailable. Check device settings.')
    }
    try {
      current.id = navigator.geolocation.watchPosition(received, failed,
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
    } catch {
      unavailable('Location unavailable. Check site settings.')
    }
  }

  const suspend = useCallback(() => setState(s => s.following ? { ...s, following: false } : s), [])
  function stop() {
    clear()
    setState(inactive)
  }
  return { ...state, recenter, locate, suspend, stop, dismiss: () => setState(s => ({...s, message: undefined})) }
}

export type LocationController = ReturnType<typeof useLocation>
