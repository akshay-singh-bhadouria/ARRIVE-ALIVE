import { Satellite } from 'lucide-react'
import type { LocationState } from '../location/types'
import { Speedometer } from '../speed/Speedometer'
import type { Measurement } from '../speed/measurement'
import type { Safety } from '../safety/useRoadSafety'
import { SpeedLimitSign, Warning } from '../safety/Warnings'
import { AlertStatus } from '../alerts/AlertSettings'
import { AdvisoryIndicator, AdvisoryMessage } from '../advisory/Advisory'
import { dialSpeed } from '../advisory/model'
import { CurvePanel } from '../curves/CurvePanel'
import { UpcomingSigns } from '../signage/Signage'
import { NightPanel } from '../night/NightPanel'
import { HistoryPanel } from '../blackspots/History'

function ReservedSpeed({ label, kind }: { label: string; kind: 'limit' | 'advisory' }) {
  return (
    <div className="speed">
      <dt>{label}</dt>
      <dd>
        <span className={kind} aria-hidden="true">--</span>
        <span className="sr-only">Unavailable</span>
        <span className="units">km/h</span>
      </dd>
    </div>
  )
}

export function Telemetry({ location, reading, safety }: {location: LocationState; reading:Measurement; safety:Safety}) {
  const tags = safety.match?.road.tags
  const name = tags?.['name:en'] || tags?.name || tags?.ref || tags?.highway.replaceAll('_',' ')
  const accuracy = reading.status !== 'stale' ? location.fix?.accuracy : null
  const red = safety.event?.type === 'above' || safety.event?.type === 'significant'
  return (
    <section aria-label="Speed information" className="telemetry"
      data-warning={safety.enabled ? safety.event?.type ?? 'unavailable' : undefined}>
      <dl>
        <Speedometer reading={reading} comparison={dialSpeed(safety.advisory.result,reading,safety.event?.currentKmh,red)} />
        {safety.enabled ? <SpeedLimitSign limit={safety.event?.limitKmh ?? null} /> :
          <ReservedSpeed label="Speed limit" kind="limit" />}
        {safety.enabled ? <AdvisoryIndicator advisory={safety.advisory}/> : <ReservedSpeed label="Advisory" kind="advisory" />}
      </dl>
      <div className="telemetry-meta">
        <span className="gps-accuracy" title="Horizontal GPS accuracy">
          <Satellite size={15} /><span className="sr-only">GPS accuracy</span>
          {accuracy ? '±' + Math.ceil(accuracy) + ' m' : '—'}
        </span>
        {safety.enabled ? <>
          <span className="road-name truncate" title={name}>{name || 'Road not confirmed'}</span>
          <span className="road-confidence">OSM · {safety.match ? safety.match.confidence + ' match' : 'unconfirmed'}</span>
        </> : null}
        <AlertStatus alerts={safety.alerts} />
      </div>
      {safety.enabled && <Warning safety={safety} />}
      {safety.enabled && <AdvisoryMessage advisory={safety.advisory}/>}
      {safety.enabled && safety.hasRoute && <CurvePanel curve={safety.curve}/>}
      {safety.enabled && <UpcomingSigns signage={safety.signage}/>}
      {safety.enabled && safety.night.prefs.monitor && <NightPanel night={safety.night}/>}
      {safety.enabled && <HistoryPanel history={safety.history}/>}
    </section>
  )
}
