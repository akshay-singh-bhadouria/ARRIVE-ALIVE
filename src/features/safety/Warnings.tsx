import type { Safety } from './useRoadSafety'

export function SpeedLimitSign({limit}:{limit:number|null}) {
  return <div className="speed">
    <dt>Mapped limit</dt>
    <dd>
      <span className="limit" data-mapped={!!limit}>{limit ? Number(limit.toFixed(1)) : '—'}</span>
      <span className="units">km/h</span>
    </dd>
  </div>
}

export function Warning({safety}:{safety:Safety}) {
  const {match,event,error,loading,reason} = safety
  const type = event?.type
  if (event && (type === 'above' || type === 'significant')) {
    const amount = event.excessKmh!
    return <div className="road-warning" role="alert">
      <strong>{type==='significant' ? 'OVERSPEEDING' : 'Above mapped limit'}</strong>
      <span>{amount < 0.1 ? '<0.1' : Number(amount.toFixed(1))} km/h over · Reduce speed when safe.</span>
    </div>
  }
  const text = error && safety.exhausted ? 'Demo lookup limit reached' :
    error ? 'Road data unavailable' : loading ? 'Checking nearby roads…' :
    !match ? 'Road not confirmed' : !event?.limitKmh ?
      'Speed limit unavailable' + (reason === 'uncertain' ? ' · Restrictions unclear' : '') :
    type==='below' ? 'Below mapped limit' : type==='approaching' ? 'Approaching mapped limit' : 'Monitoring unavailable'
  return <div className="road-warning" role="status"><span>{text}</span>
    {match && !event?.limitKmh && <span>Legal limit unknown · Follow posted signs</span>}
  </div>
}
