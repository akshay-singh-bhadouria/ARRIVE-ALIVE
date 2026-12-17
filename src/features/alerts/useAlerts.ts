import { useEffect, useRef, useState } from 'react'
import type { WarningEvent } from '../safety/types'
import { warningConfig } from '../safety/warning'
import type { Measurement } from '../speed/measurement'
import type { Advisory } from '../advisory/useAdvisory'
import type { Forecast } from '../curves/predict'
import { curveAlert,curveSpeech } from './scheduler'
import type { Signage } from '../signage/useSignage'
import type { Night } from '../night/useNight'
import type { Blackspots } from '../blackspots/useBlackspots'
import {createReportGate,reportSpeech} from '../hazards/predict'
import type {Hazards} from '../hazards/useHazards'
import {animalSpeech} from '../animals/assessment'
import { createHistoryGate,historicalSpeech } from '../blackspots/warnings'
import { contextualSpeech,createNightGate,nightMessage } from '../night/warnings'
import { createSignGate,signSpeech } from '../signage/warnings'
import { createOutput, hasVibration, localVoice, speechApi, type Channel } from './browser'
import { createScheduler, fromWarning, messages, policies, reliable, type Preferences } from './scheduler'

const storageKey = 'arrive-alive:alerts:v1'
const defaults: Preferences = {
  voice:true, vibration:true, muted:false, approaching:false, language:'en', rate:1, volume:0.85,
}

function loadPreferences(): Preferences {
  const values = {...defaults}
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    for (const key of ['voice','vibration','muted','approaching'] as const) {
      if (typeof saved[key] === 'boolean') values[key] = saved[key]
    }
    if (saved.language === 'hi') values.language = 'hi'
    if (Number.isFinite(saved.rate) && saved.rate >= 0.7 && saved.rate <= 1.3) values.rate = saved.rate
    if (Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1) values.volume = saved.volume
  } catch { /* Preferences remain usable in memory. */ }
  return values
}

export function useAlerts(enabled: boolean, event: WarningEvent | null | undefined, speed: Measurement, advisory?:Advisory, curve?:Forecast, signage?:Signage, night?:Night,history?:Blackspots,hazards?:Hazards) {
  const report=hazards?.prediction,animals=hazards?.animals,reportVoice=hazards?.prefs.voice
  const crossing=animals?.warning && (report?.status!=='Approaching reported hazard'||animals.warning.metres<(report.metres??Infinity))?animals.warning:undefined
  const [prefs,setPrefs] = useState(loadPreferences)
  const [problem,setProblem] = useState({voice:'', vibration:''})
  const [testNote,setTestNote] = useState('')
  const [scheduler] = useState(createScheduler)
  const [gate] = useState(createSignGate)
  const [nightGate]=useState(createNightGate)
  const [historyGate]=useState(createHistoryGate)
  const [reportGate]=useState(createReportGate)
  const prediction=history?.prediction
  const sign=signage?.signs[0]
  const [output] = useState(() => createOutput((channel,message) => {
    setProblem(old => ({...old, [channel]:message}))
    setTestNote('')
  }))
  const [voice,setVoice] = useState(() => localVoice(speechApi(),prefs.language))
  const [visible,setVisible] = useState(!document.hidden)
  const blockedThrough = useRef(-Infinity)
  const automatic = useRef(false)
  const api = speechApi()
  const vibrationApi = hasVibration()
  const voiceReady = !!voice && prefs.voice && prefs.volume > 0 && !problem.voice
  const vibrationReady = vibrationApi && prefs.vibration && !problem.vibration
  const muted = prefs.muted || (!prefs.vibration && (!prefs.voice || prefs.volume === 0))
  const now = Date.now()
  const mapped = reliable(event,now,warningConfig.freshnessMs)
  const result = advisory?.result
  const advisoryReady = !!result && result.timestamp === event?.timestamp && result.roadId === event.roadId &&
    event.confidence === 'high' && now >= result.timestamp && now-result.timestamp < warningConfig.freshnessMs
  const caution = advisoryReady && advisory?.state === 'above'
  const predictive = curve?.state==='caution' || curve?.state==='urgent' || curve?.state==='upcoming' || curve?.state==='clear'
  const fresh = enabled && visible && speed.valid && speed.timestamp === event?.timestamp && (mapped || advisoryReady || predictive || !!sign || !!night?.warning || !!prediction?.hit || !!report?.report || !!crossing)
  const status = muted ? 'Alerts muted' : !fresh ? 'Monitoring unavailable' :
    voiceReady && vibrationReady ? 'Voice + vibration' : voiceReady ? 'Voice only' :
      vibrationReady ? 'Vibration only' : problem.voice || problem.vibration ? 'Alerts blocked' : 'Alerts unsupported'

  useEffect(() => {
    const refresh = () => setVoice(localVoice(api, prefs.language))
    refresh()
    api?.addEventListener?.('voiceschanged',refresh)
    const retry = window.setTimeout(refresh, 1500)
    return () => {
      api?.removeEventListener?.('voiceschanged',refresh)
      window.clearTimeout(retry)
    }
  }, [api,prefs.language])

  useEffect(() => {
    const hide = () => {
      blockedThrough.current = Date.now()
      scheduler.reset()
      automatic.current = false
      output.cancel()
      setVisible(false)
      setTestNote('')
    }
    const show = () => document.hidden ? hide() : setVisible(true)
    document.addEventListener('visibilitychange',show)
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',show)
    return () => {
      document.removeEventListener('visibilitychange',show)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',show)
      scheduler.reset()
      output.cancel()
    }
  }, [output,scheduler])

  useEffect(() => {
    // Phase 7 commits its assessment in a layout effect. Coalesce the transient
    // render between a GPS fix and that assessment before touching device APIs.
    let obsolete = false
    let expiry: number | undefined
    const stop = () => {
      reportGate.commit(null)
      historyGate.commit(null)
      nightGate.commit(null)
      gate.commit(null)
      if (automatic.current) output.cancel()
      automatic.current = false
      scheduler.reset()
    }
    queueMicrotask(() => {
      if (obsolete) return
      const now = Date.now()
      if (document.hidden || muted || !fresh || !event || event.timestamp === null ||
          event.timestamp <= blockedThrough.current || now < event.timestamp || now-event.timestamp >= warningConfig.freshnessMs) {
        stop()
        return
      }
      expiry = window.setTimeout(stop, event.timestamp + warningConfig.freshnessMs - now)
      const warning = mapped ? fromWarning(event, prefs.approaching && voiceReady) : null
      const regular = caution && (!warning || warning.kind === 'approaching')
        ? {kind:'advisory' as const,key:event.roadId+'/'+event.limitKmh,timestamp:event.timestamp} : warning
      const bend = curveAlert(curve,event.timestamp)
      const other = bend && (!regular || policies[bend.kind].priority>policies[regular.kind].priority) ? bend : regular
      const pending=gate.candidate(signage?.route,sign,event.timestamp)
      const canNotify=vibrationReady || (voiceReady && signage?.prefs.voice)
      const existing=pending && canNotify && (!other || policies[pending.kind].priority>policies[other.kind].priority) ? pending : other
      const unlit=nightGate.candidate(signage?.route,night,event.timestamp)
      const regularAlert=unlit && !sign?.active && !bend && (vibrationReady || (night?.prefs.voice && voiceReady)) &&
        (!existing || policies[existing.kind].priority<policies.night.priority) ? unlit : existing
      const past=historyGate.candidate(signage?.route,history?.dataset??undefined,prediction,event.timestamp)
      const prior=past && (vibrationReady || (history?.prefs.voice && voiceReady)) &&
        (!regularAlert || policies[regularAlert.kind].priority<policies.history.priority) ? past : regularAlert
      const reported=(vibrationReady || (voiceReady && reportVoice))?
        reportGate.candidate(signage?.route,report,event.timestamp,now,crossing?.key):null
      const alert=reported && (!prior || policies[prior.kind].priority<policies.report.priority)?reported:prior
      const action = scheduler.update(alert,now)
      if(!reported || alert!==reported)reportGate.commit(null)
      else if(action.play)reportGate.commit(reported,report?.report)
      else if(!reportVoice && automatic.current)output.silence()
      if (!past || alert!==past) historyGate.commit(null)
      else if (action.play) historyGate.commit(past)
      else if (!history?.prefs.voice && automatic.current) output.silence()
      if (!unlit || alert!==unlit) nightGate.commit(null)
      else if (action.play) nightGate.commit(unlit)
      else if (!night?.prefs.voice && automatic.current) output.silence()
      if (!pending || alert!==pending) gate.commit(null)
      else if (action.play) gate.commit(pending)
      else if (!signage?.prefs.voice && automatic.current) output.silence()
      if (action.cancel && automatic.current) {
        output.cancel()
        automatic.current = false
      }
      if (!action.play) return
      if (!automatic.current) output.cancel()
      automatic.current = true
      setTestNote('')
      const context=night?.prefs.voice?night:undefined
      if (action.play==='report') {
        if(voiceReady && reportVoice){
          if(crossing || report?.report?.category==='animal')output.speak(animalSpeech(prefs.language,!!animals?.reduced,!crossing),prefs)
          else if(report?.report)output.speak(reportSpeech(report.report,prefs.language),prefs)
        }
      } else if (action.play==='history') {
        if(voiceReady && history?.prefs.voice && prediction)output.speak(historicalSpeech(prediction,prefs.language),prefs)
      } else if (action.play==='night') {
        if (voiceReady && context) output.speak(nightMessage[prefs.language],prefs)
      } else if (action.play==='sign' || action.play==='urgentSign') {
        if (voiceReady && signage?.prefs.voice && sign) output.speak(contextualSpeech(signSpeech(sign,prefs.language),
          prefs.language,context?.sign===sign?context:undefined,'sign'),prefs)
      } else if (voiceReady) output.speak(action.play==='curve' || action.play==='urgentCurve'
        ? contextualSpeech(curveSpeech(curve!,prefs.language),prefs.language,context,'curve') : messages[prefs.language][action.play],prefs)
      if (vibrationReady) output.vibrate(policies[action.play].pattern)
    })
    return () => {
      obsolete = true
      window.clearTimeout(expiry)
    }
  }, [fresh,event,mapped,caution,curve,muted,prefs,voiceReady,vibrationReady,output,scheduler,gate,sign,signage,night,nightGate,history,historyGate,prediction,report,reportGate,crossing,animals,reportVoice])

  function change(patch: Partial<Preferences>) {
    const next = {...prefs,...patch}
    if (next.muted || !next.voice || next.volume === 0 || next.language !== prefs.language ||
      (!next.approaching && !caution && event?.type === 'approaching')) output.silence()
    if (next.muted || !next.vibration) output.stopVibration()
    if (patch.language) {
      setVoice(localVoice(api,patch.language))
      setProblem(old=>({...old,voice:''}))
    }
    setTestNote('')
    setPrefs(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Session only. */ }
  }

  const testBlocked = prefs.muted || !visible || (fresh && (!!crossing || report?.status==='Approaching reported hazard' || sign?.active || !!night?.warning || !!prediction?.hit || caution || !!curveAlert(curve,0) || (!!event && !!fromWarning(event, prefs.approaching))))
  function test(channel:Channel) {
    if (testBlocked || document.hidden) return
    setProblem(old=>({...old,[channel]:''}))
    const requested = channel === 'voice'
      ? output.speak(messages[prefs.language].test,prefs)
      : output.vibrate([100])
    if (requested) setTestNote(channel === 'voice' ? 'Voice test requested.' : 'Test pulse requested.')
  }
  function closeTest() {
    if (!automatic.current) output.cancel()
    setTestNote('')
  }
  return {prefs,change,voice,voiceApi:!!api,vibrationApi,problem,test,testNote,testBlocked,closeTest,status}
}

export type Alerts = ReturnType<typeof useAlerts>
