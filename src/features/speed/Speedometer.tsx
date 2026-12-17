import { speedConfig, type Measurement } from './measurement'
import './speedometer.css'

const labels = {
  inactive: 'GPS inactive', acquiring: 'Acquiring speed', native: 'GPS speed',
  estimate: 'Estimated', low: 'Low confidence', stale: 'Stale reading', unavailable: 'Unavailable',
}

export function Speedometer({ reading, maximum = speedConfig.dialMaxKmh, comparison }: {
  reading: Measurement; maximum?: number; comparison?: number | null
}) {
  const speed = reading.valid ? comparison ?? reading.filteredKmh : null
  const value = speed === null ? '—' : speed > 0 && speed < 1 ? '<1' : String(Math.round(speed))
  const fraction = speed === null ? 0 : Math.min(speed / maximum, 1)
  const arc = 'M12 68 A58 58 0 0 1 128 68'
  return (
    <div className="speedometer" data-state={reading.status} title="Browser speed estimate. Not a certified speedometer.">
      <dt className="sr-only">Current speed</dt>
      <dd>
        <svg viewBox="0 0 140 84" aria-hidden="true">
          <path d={arc} className="dial-track" />
          <path d={arc} pathLength="1" strokeDasharray="1" strokeDashoffset={1 - fraction}
            className="dial-progress" opacity={fraction ? 1 : 0} />
          {Array.from({length: 9}, (_, i) => (
            <path key={i} d={i % 2 ? 'M70 18v3' : 'M70 18v5'} transform={'rotate(' + (i*22.5-90) + ' 70 68)'}
              stroke="currentColor" strokeWidth={i % 2 ? 1 : 1.6} />
          ))}
          <text className="dial-end" x="12" y="81">0</text>
          <text className="dial-end" x="128" y="81">{maximum}</text>
          <text className="dial-value" x="70" y="64">{value}</text>
          <text className="dial-unit" x="70" y="79">km/h</text>
        </svg>
        <span className="sr-only">{speed === null ? 'Speed unavailable' : value + ' km/h'}</span>
        <span className="speed-source">{labels[reading.status]}</span>
      </dd>
    </div>
  )
}
