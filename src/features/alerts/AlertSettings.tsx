import { Volume2, Vibrate, VolumeX, ChevronDown } from 'lucide-react'
import type { Alerts } from './useAlerts'
import type { Language } from './scheduler'
import './alerts.css'

export function AlertSettings({alerts}: {alerts:Alerts}) {
  const {prefs,change,problem,voice,voiceApi,vibrationApi,test,testBlocked} = alerts
  const language = prefs.language === 'hi' ? 'Hindi' : 'English'
  const speechStatus = !voiceApi ? 'Speech unsupported' : !voice ? 'No local ' + language + ' voice' :
    problem.voice || 'Local · ' + voice.name
  const vibrationStatus = !vibrationApi ? 'Unsupported on this browser' : problem.vibration || 'Browser API available'
  return (
    <details className="alert-settings" open>
      <summary>Voice &amp; vibration <ChevronDown size={16} /></summary>
      <div className="alert-prefs">
        <label>
          <span>Voice alerts<small>{speechStatus}</small></span>
          <input aria-label="Voice alerts" type="checkbox" role="switch" checked={prefs.voice}
            disabled={!voiceApi} onChange={e=>change({voice:e.target.checked})} />
        </label>
        <label>
          <span>Vibration alerts<small>{vibrationStatus}</small></span>
          <input aria-label="Vibration alerts" type="checkbox" role="switch" checked={prefs.vibration}
            disabled={!vibrationApi} onChange={e=>change({vibration:e.target.checked})} />
        </label>
        <label>
          Approaching-limit voice
          <input type="checkbox" role="switch" checked={prefs.approaching} disabled={!prefs.voice || !voiceApi}
            onChange={e=>change({approaching:e.target.checked})} />
        </label>
        <label>Language
          <select value={prefs.language} onChange={e=>change({language:e.target.value as Language})}>
            <option value="en">English</option><option value="hi" lang="hi">हिन्दी · Hindi</option>
          </select>
        </label>
        <label>Volume
          <input aria-label="Voice volume" type="range" min="0" max="1" step="0.05" value={prefs.volume}
            onChange={e=>change({volume:Number(e.target.value)})} />
          <output>{Math.round(prefs.volume*100)}%</output>
        </label>
        <label>Speech rate
          <input aria-label="Speech rate" type="range" min="0.7" max="1.3" step="0.1" value={prefs.rate}
            onChange={e=>change({rate:Number(e.target.value)})} />
          <output>{prefs.rate.toFixed(1)}×</output>
        </label>
        <label>Mute alerts
          <input type="checkbox" role="switch" checked={prefs.muted} onChange={e=>change({muted:e.target.checked})} />
        </label>
        <div className="alert-tests">
          <button type="button" disabled={testBlocked || !voice || !prefs.volume} onClick={()=>test('voice')}>
            <Volume2 size={16} />Test voice
          </button>
          <button type="button" disabled={testBlocked || !vibrationApi} onClick={()=>test('vibration')}>
            <Vibrate size={16} />Test vibration
          </button>
        </div>
        <small role="status">{alerts.testNote || (prefs.muted ? 'Muted. Visual warnings stay on.' :
          testBlocked ? 'Tests paused during a warning.' : 'Tests use a sample phrase or one short pulse.')}</small>
        <small>Preferences save on change. Check device sound and vibration before driving. Hidden tabs or locked screens may pause alerts.</small>
      </div>
    </details>
  )
}

export function AlertStatus({alerts}: {alerts:Alerts}) {
  const Icon = alerts.status === 'Vibration only' ? Vibrate : alerts.status.startsWith('Voice') ? Volume2 : VolumeX
  return <span className="alert-status" title={alerts.status}>
    <Icon size={14} aria-hidden="true" />{alerts.status}
  </span>
}
