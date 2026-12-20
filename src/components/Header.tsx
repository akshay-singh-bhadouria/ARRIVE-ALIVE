import { ReportControl } from '../features/hazards/ReportControl'
import { Car, Landmark, Navigation, Siren } from 'lucide-react'
import { SafetyControl } from '../features/safety/SafetyControl'
import type { Safety } from '../features/safety/useRoadSafety'
import { GpsStatus } from '../features/location/GpsStatus'
import type { GpsStatus as Status } from '../features/location/types'

export type View = 'navigate' | 'drive' | 'panchayat'

export function Header({ status, safety, view, onSos }: { status: Status; safety: Safety; view: View; onSos: () => void }) {
  const current = (v: View) => view === v ? 'page' as const : undefined
  return (
    <header className="border-b border-line bg-panel">
      <a href="#/" className="brand flex items-center gap-2.5">
        <img src="./logo.svg" width="39" height="36" alt="" />
        <span>ARRIVE <span className="text-accent">ALIVE</span></span>
      </a>
      <nav aria-label="Main" className="flex h-full">
        <a href="#/" aria-current={current('navigate')}><Navigation size={17} />Navigate</a>
        <a href="#/drive" aria-current={current('drive')}><Car size={17} />Drive</a>
        <a href="#/panchayat" aria-current={current('panchayat')}><Landmark size={17} />Panchayat</a>
        {view === 'navigate' && <SafetyControl safety={safety} />}
        {view === 'navigate' && <ReportControl h={safety.hazards} />}
      </nav>
      <GpsStatus status={status} />
      <button className="sos flex items-center justify-center gap-2" aria-label="SOS emergency" onClick={onSos}>
        <Siren size={18} />SOS
      </button>
    </header>
  )
}
