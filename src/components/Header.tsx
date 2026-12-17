import { ReportControl } from '../features/hazards/ReportControl'
import { ChartNoAxesColumn, Navigation, Siren } from 'lucide-react'
import { SafetyControl } from '../features/safety/SafetyControl'
import type { Safety } from '../features/safety/useRoadSafety'
import { GpsStatus } from '../features/location/GpsStatus'
import type { GpsStatus as Status } from '../features/location/types'

export function Header({ status, safety }: { status: Status; safety:Safety }) {
  return (
    <header className="border-b border-line bg-panel">
      <div className="brand flex items-center gap-2.5">
        <img src="/logo.svg" width="39" height="36" alt="" />
        <span>ARRIVE <span className="text-accent">ALIVE</span></span>
      </div>
      <nav aria-label="Main" className="flex h-full">
        <a href="./" aria-current="page"><Navigation size={17} />Navigate</a>
        <SafetyControl safety={safety} />
        <ReportControl h={safety.hazards} />
        <button disabled><ChartNoAxesColumn size={18} />Analytics</button>
      </nav>
      <GpsStatus status={status} />
      <button disabled className="sos flex items-center justify-center gap-2" aria-label="SOS unavailable">
        <Siren size={18} />SOS
      </button>
    </header>
  )
}
