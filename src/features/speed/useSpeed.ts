import { useEffect, useState } from 'react'
import type { LocationState } from '../location/types'
import { gpsState, measure, speedConfig, withoutSpeed } from './measurement'

export function useSpeed({ fix, status }: Pick<LocationState, 'fix' | 'status'>) {
  const [session, setSession] = useState(() => withoutSpeed(gpsState(status)))

  // Publish the fix and its measurement in the same commit. A one-render delay
  // could compare the preceding road's speed against a new road's limit.
  const [input, setInput] = useState<{fix:LocationState['fix']; status:LocationState['status']} | null>(null)
  if (!input || input.fix !== fix || input.status !== status) {
    setInput({fix,status})
    setSession(fix ? measure(session,fix,Date.now()) : withoutSpeed(gpsState(status)))
  }

  const { reading } = session
  useEffect(() => {
    if (reading.timestamp === null || reading.status === 'stale') return
    const expires = reading.timestamp + speedConfig.staleMs
    const expire = () => {
      if (Date.now() >= expires) {
        setSession(old => old.reading === reading ? withoutSpeed('stale', reading.timestamp) : old)
      }
    }
    const timer = window.setTimeout(expire, Math.max(0, expires - Date.now()))
    document.addEventListener('visibilitychange', expire)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [reading])

  return reading
}
