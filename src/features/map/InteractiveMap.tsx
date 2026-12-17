import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Compass, Maximize, Minimize, Minus, Moon, Plus, RotateCcw, Sun, type LucideIcon } from 'lucide-react'
import { Map as LibreMap, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import type { Routing } from '../routing/useRouting'
import { routeData } from '../routing/routeLayers'
import { CurveLayer } from '../curves/CurveLayer'
import { SignLayer } from '../signage/SignLayer'
import type { Sign } from '../signage/engine'
import type { Night } from '../night/useNight'
import { LightingLayer } from '../night/LightingLayer'
import { HistoryLayer } from '../blackspots/HistoryLayer'
import type { Blackspots } from '../blackspots/useBlackspots'
import type { Forecast } from '../curves/predict'
import 'maplibre-gl/dist/maplibre-gl.css'
import { initialView, provider } from './mapConfig'
import { mapStyle } from './mapStyle'
import './map.css'
import { LocationControls, LocationNotice } from '../location/LocationControls'
import { LocationMarker } from '../location/LocationMarker'
import type { LocationController } from '../location/useLocation'
import type { Stops } from '../search/types'
import { PlaceMarkers } from '../search/PlaceMarkers'

type ButtonProps = { label: string; icon: LucideIcon; action: () => void; rotation?: number }

function MapButton({ label, icon: Icon, action, rotation = 0 }: ButtonProps) {
  return (
    <button type="button" title={label} aria-label={label} onClick={action}>
      <Icon size={19} style={{ transform: `rotate(${rotation}deg)` }} />
    </button>
  )
}

type Status = 'loading' | 'ready' | 'network' | 'unsupported'

import { HazardLayer } from '../hazards/HazardLayer'
import { PreviewLayer } from '../comparison/PreviewLayer'
import type { Hazards } from '../hazards/useHazards'
export function InteractiveMap({ children, location, source, destination, routing, segment, curve, sign, night, history, hazards }: Stops & {
  hazards:Hazards
  history:Blackspots
  night:Night
  sign?:Sign
  curve:Forecast
  segment?: [number,number][]
  children?: ReactNode; location: LocationController; routing: Routing
}) {
  const frame = useRef<HTMLElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const [instance, setInstance] = useState<LibreMap | null>(null)
  const { suspend } = location
  const [attempt, retry] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  const [fullscreen, setFullscreen] = useState(false)
  const day=night.day
  const [bearing, setBearing] = useState(0)
  const [fullscreenError, setFullscreenError] = useState(false)
  const dayRef = useRef(day)
  const { routes, selected, choose } = routing
  const preview=!location.tracking && hazards.mode!=='pick'?routing.preview:undefined
  const data = useMemo(() => routeData(routes, selected), [routes, selected])
  const road = useMemo<GeoJSON.FeatureCollection>(() => ({
    type:'FeatureCollection', features:segment ? [{type:'Feature', properties:{},
      geometry:{type:'LineString',coordinates:segment}}] : [],
  }),[segment])

  useEffect(() => {
    if (!surface.current) return
    let map: LibreMap
    setStatus('loading')
    setBearing(0)
    try {
      map = new LibreMap({
        container: surface.current, style: mapStyle(dayRef.current), ...initialView,
        attributionControl: false, maxZoom: 19, minZoom: 2,
      })
    } catch {
      setStatus('unsupported')
      return
    }
    setInstance(map)
    const keyboardPan = (event: KeyboardEvent) => {
      if (event.key.startsWith('Arrow') && !event.shiftKey) suspend()
    }
    map.on('dragstart', suspend)
    map.getCanvas().addEventListener('keydown', keyboardPan)
    const timeout = window.setTimeout(() => setStatus('network'), 20000)
    const loaded = () => {
      window.clearTimeout(timeout)
      setStatus(current => current === 'loading' ? 'ready' : current)
    }
    const failed = () => {
      window.clearTimeout(timeout)
      setStatus('network')
    }
    const rotated = () => setBearing(map.getBearing())
    const changed = () => {
      setFullscreen(document.fullscreenElement === frame.current)
      map.resize()
    }
    map.on('load', loaded)
    map.on('error', failed)
    map.on('rotate', rotated)
    window.addEventListener('offline', failed)
    if (!navigator.onLine) failed()
    document.addEventListener('fullscreenchange', changed)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('offline', failed)
      document.removeEventListener('fullscreenchange', changed)
      map.off('load', loaded)
      map.off('error', failed)
      map.off('rotate', rotated)
      map.off('dragstart', suspend)
      map.getCanvas().removeEventListener('keydown', keyboardPan)
      map.remove()
      setInstance(null)
    }
  }, [attempt, suspend])

  useEffect(() => {
    if (!instance) return
    const draw = () => instance.getSource<GeoJSONSource>('driving')?.setData(data)
    draw()
    instance.on('style.load', draw)
    return () => { instance.off('style.load', draw) }
  }, [instance, data])

  useEffect(() => {
    if (!instance || routes.length < 2 || hazards.mode==='pick') return
    const pick = ({point: {x,y}}: MapMouseEvent) => {
      const [line] = instance.queryRenderedFeatures([[x-5,y-5],[x+5,y+5]], {
        layers: ['chosen-line', 'alternative-line'],
      })
      const index = line?.properties.index
      if (Number.isInteger(index) && routes[index]) choose(index)
    }
    instance.on('click', pick)
    return () => { instance.off('click', pick) }
  }, [instance, routes, choose, hazards.mode])

  useEffect(()=>{
    if (!instance) return
    const draw = ()=>instance.getSource<GeoJSONSource>('current-road')?.setData(road)
    draw()
    instance.on('style.load',draw)
    return ()=>{instance.off('style.load',draw)}
  },[instance,road])

  useEffect(()=>{
    if (!instance || dayRef.current===day) return
    dayRef.current=day
    instance.setStyle(mapStyle(day,data,road))
  },[day,data,instance,road])
  function toggleAppearance() { night.change({theme:day?'Always night':'Always day'}) }

  async function toggleFullscreen() {
    setFullscreenError(false)
    try {
      if (fullscreen) await document.exitFullscreen()
      else await frame.current?.requestFullscreen()
    } catch {
      setFullscreenError(true)
    }
  }

  return (
    <section ref={frame} className="map" aria-label="Interactive map">
      <div className="map-surface" ref={surface} />
      {instance && (preview?<PreviewLayer map={instance} preview={preview} day={day}/>:<>
        <LightingLayer map={instance} night={night}/>
        <HistoryLayer map={instance} history={history} day={day}/>
        <CurveLayer map={instance} curve={curve} day={day}/>
        {sign && <SignLayer map={instance} item={sign}/>}
      </>)}
      {instance && <HazardLayer map={instance} h={hazards} suspend={suspend} day={day}/>}
      {instance && <PlaceMarkers map={instance} source={source} destination={destination}
        following={location.following} routes={routes} />}
      {instance && location.fix && <LocationMarker map={instance} fix={location.fix}
        following={location.following} recenter={location.recenter} />}
      <div className="map-tools appearance" role="group" aria-label="Map display">
        <MapButton icon={day ? Moon : Sun} label={day ? 'Night map' : 'Day map'} action={toggleAppearance} />
        {document.fullscreenEnabled && <MapButton icon={fullscreen ? Minimize : Maximize}
          label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} action={toggleFullscreen} />}
        <LocationControls location={location} />
      </div>
      <div className="map-tools controls" role="group" aria-label="Map camera">
        <MapButton icon={Compass} rotation={-45 - bearing} label="Reset north" action={() => instance?.resetNorthPitch()} />
        <MapButton icon={Plus} label="Zoom in" action={() => instance?.zoomIn()} />
        <MapButton icon={Minus} label="Zoom out" action={() => instance?.zoomOut()} />
        <MapButton icon={RotateCcw} label="Reset map view" action={() => { suspend(); instance?.easeTo(initialView) }} />
      </div>
      {(status !== 'ready' || fullscreenError) && (
        <div role="status" className="map-notice">
          {status === 'loading' ? 'Loading map…' : status === 'unsupported' ? 'Map unavailable. Check WebGL support.'
            : status === 'network' ? 'Map data unavailable.' : 'Fullscreen unavailable.'}
          {status === 'network' || status === 'unsupported'
            ? <button onClick={() => retry(attempt + 1)}>Retry</button>
            : fullscreenError && <button onClick={() => setFullscreenError(false)}>Dismiss</button>}
        </div>
      )}
      {status === 'ready' && !fullscreenError && <LocationNotice location={location} />}
      {children}
      <div className="map-credit">
        {!!routes.length && <>
          <a href={routing.provider.creditUrl} target="_blank" rel="noreferrer">{routing.provider.name}</a>
          <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>
        </>}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
        {provider.credit && <a href={provider.creditUrl} target="_blank" rel="noreferrer">{provider.credit}</a>}
      </div>
    </section>
  )
}
