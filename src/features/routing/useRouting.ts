import { useCallback, useEffect, useRef, useState } from 'react'
import type { Stops } from '../search/types'
import { osrm, type DrivingRoute, type RoutingProvider } from './provider'
import type {Preview} from '../comparison/preview'

const empty: DrivingRoute[] = []

export function useRouting({source, destination}: Stops, suspend: () => void,
  collapse: (value: boolean) => void, provider: RoutingProvider = osrm) {
  const [routes, setRoutes] = useState(empty)
  const [selected, setSelected] = useState(0)
  const [preview,publish]=useState<Preview>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const pending = useRef<AbortController | null>(null)

  function clear() {
    pending.current?.abort()
    pending.current = null
    setRoutes(empty)
    publish(undefined)
    setSelected(0)
    setLoading(false)
    setError('')
  }

  useEffect(() => {
    clear()
    return () => pending.current?.abort()
  }, [source, destination, provider])

  const select = useCallback((index: number) => {
    suspend()
    setSelected(index)
  }, [suspend])
  const choose = useCallback((index: number) => {
    select(index)
    collapse(false)
  }, [select, collapse])

  async function calculate() {
    if (!source || !destination || pending.current) return
    const request = new AbortController()
    pending.current = request
    setLoading(true)
    setError('')
    try {
      const result = await provider.calculate(source, destination, request.signal)
      if (!request.signal.aborted) {
        setRoutes(result)
        choose(0)
      }
    } catch (err) {
      if (!request.signal.aborted) setError((err as Error).message)
    } finally {
      if (pending.current === request) {
        pending.current = null
        setLoading(false)
      }
    }
  }

  return { routes, selected, error, loading, clear, calculate, choose, select, provider,publish,
    preview:preview?.row.route===routes[selected]?preview:undefined,
    ready: !!source && !!destination, gps: !!(source?.gps || destination?.gps) }
}
export type Routing = ReturnType<typeof useRouting>
