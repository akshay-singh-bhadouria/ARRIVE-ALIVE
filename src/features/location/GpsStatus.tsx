import { Satellite } from 'lucide-react'
import type { GpsStatus as Status } from './types'

const labels = {
  inactive: 'GPS inactive', locating: 'Locating…', active: 'GPS active', weak: 'Low accuracy',
  lost: 'Signal lost', denied: 'Permission denied', unavailable: 'GPS unavailable',
}

export function GpsStatus({ status }: { status: Status }) {
  return (
    <div className="status flex items-center gap-2 text-muted" role="status" data-gps={status}>
      <Satellite size={17} />
      {labels[status]}
    </div>
  )
}
