import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { ShieldCheck } from 'lucide-react'
import type { Safety } from './useRoadSafety'
import './safety.css'
import { AlertSettings } from '../alerts/AlertSettings'
import { RoadConditions } from '../advisory/Advisory'
import { CurveDemo } from '../curves/CurvePanel'
import { SignSettings } from '../signage/Signage'
import { NightSettings } from '../night/NightPanel'
import { HistorySettings } from '../blackspots/History'

export function SafetyControl({safety}:{safety:Safety}) {
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button className="safety-control" aria-pressed={safety.enabled} aria-haspopup="dialog"
      onClick={()=>dialog.current?.showModal()}><ShieldCheck size={18} />Road Safety</button>
    {createPortal(<dialog ref={dialog} className="safety-dialog" aria-labelledby="road-heading"
      onClose={safety.alerts.closeTest}>
      <h2 id="road-heading">Mapped &amp; advisory speed alerts</h2>
      <p className="context">Amber recommendations use uncalibrated prototype rules. They cannot guarantee safety or establish legal limits.</p>
      {safety.provider ? <>
        <p className="context">Enabling starts GPS and shares your approximate area (440 m grid) and IP with
          <strong> {safety.provider}</strong> for roads, crossing warnings and nearby land use. Speed, reports and exact GPS coordinates stay on-device for these lookups.
          {safety.demo && ' Development only, up to 12 lookups per page.'}</p>
        <p className="context">Passenger-car demo. Mapped limits can be wrong. Follow posted signs.
          Disabling alerts leaves GPS on. Stopping GPS ends monitoring.</p>
      </> : <p className="context">Road monitoring needs a configured Overpass server. GPS speed still works.</p>}
      <RoadConditions advisory={safety.advisory}/>
      <NightSettings night={safety.night}/>
      <HistorySettings history={safety.history}/>
      <SignSettings signage={safety.signage}/>
      <CurveDemo/>
      <p className="context">Curve monitoring needs a selected route, fresh speed and forward progress on a confirmed road.</p>
      <AlertSettings alerts={safety.alerts} />
      <form method="dialog" className="flex justify-end gap-3">
        <button>{safety.enabled ? 'Done' : 'Cancel'}</button>
        {safety.provider && <button onClick={safety.enabled ? safety.disable : safety.enable}>
          {safety.enabled ? 'Disable alerts' : 'Enable alerts'}
        </button>}
      </form>
    </dialog>,document.body)}
  </>
}
