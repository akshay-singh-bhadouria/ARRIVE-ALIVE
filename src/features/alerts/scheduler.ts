import type { WarningEvent } from '../safety/types'
import type { Forecast } from '../curves/predict'

export const policies = {
  report:{priority:1.7,reminderMs:Infinity,pattern:[100,130,120]},
  history:{priority:1.4,reminderMs:Infinity,pattern:[100,120,100]},
  night: {priority:1.25,reminderMs:Infinity,pattern:[100]},
  sign: {priority:1.55, reminderMs:Infinity, pattern:[90,110,90]},
  urgentSign: {priority:1.9, reminderMs:Infinity, pattern:[180,90,120]},
  curve: { priority: 1.6, reminderMs: Infinity, pattern:[100,100,100] },
  urgentCurve: { priority: 1.8, reminderMs: Infinity, pattern:[180,100,180] },
  approaching: { priority: 1, reminderMs: Infinity, pattern: [] },
  advisory: { priority: 1.5, reminderMs: 20_000, pattern: [120] },
  above: { priority: 2, reminderMs: 20_000, pattern: [200, 150, 200] },
  significant: { priority: 3, reminderMs: 15_000, pattern: [300, 150, 300, 150, 300] },
}
export type AlertKind = keyof typeof policies
export type AlertEvent = { kind: AlertKind; key: string; timestamp: number }
export type Language = 'en' | 'hi'
export type Preferences = {
  voice: boolean; vibration: boolean; approaching: boolean; muted: boolean
  language: Language; volume: number; rate: number
}

export const messages = {
  en: {
    advisory: 'Caution. Your speed is above the current advisory recommendation. Reduce speed when safe.',
    approaching: 'Approaching the mapped speed limit.',
    above: 'You are above the mapped speed limit. Reduce speed when safe.',
    significant: 'Speed warning. Reduce your speed when safe.',
    test: 'This is a voice test for Arrive Alive.',
  },
  hi: {
    advisory: 'सावधान। आपकी गति सुझाई गई गति से अधिक है। सुरक्षित तरीके से गति कम करें।',
    approaching: 'आप मानचित्र में दर्ज गति सीमा के करीब हैं।',
    above: 'आप मानचित्र में दर्ज गति सीमा से अधिक गति पर हैं। सुरक्षित तरीके से गति कम करें।',
    significant: 'गति चेतावनी। सुरक्षित तरीके से अपनी गति कम करें।',
    test: 'यह आवाज़ की जाँच है।',
  },
}

export function curveAlert(curve:Forecast|undefined,timestamp:number):AlertEvent|null {
  const h=curve?.hazard
  if (!h || h.inside || (curve?.state!=='caution' && curve?.state!=='urgent')) return null
  return {kind:curve.state==='urgent'?'urgentCurve':'curve',key:'bend/'+h.bend.start,timestamp}
}

export function curveSpeech(curve:Forecast,language:Language) {
  const {bend,metres}=curve.hazard!
  const step=metres>=100 ? 25 : 10
  const distance=Math.round(metres/step)*step
  const multiple=!!bend.group
  if (language==='hi') {
    const what=multiple?'कई मोड़':bend.severity==='high'?'तीखा मोड़':'मोड़'
    return (distance?'लगभग '+distance+' मीटर ':'')+'आगे '+what+'। सावधानी से वाहन चलाएँ।'
  }
  const what=multiple?'Multiple bends':bend.type
  return what+' ahead'+(distance?' in approximately '+distance+' metres':'')+'. Drive cautiously.'
}

// Only the event adapter knows about roads. No coordinates or measured values
// reach the speech catalogue or the browser output services.
export function reliable(event: WarningEvent | null | undefined, now: number, freshnessMs: number) {
  return !!event && event.type !== 'unavailable' && event.confidence === 'high' &&
    event.roadId !== null && Number.isFinite(event.roadId) &&
    event.limitKmh !== null && Number.isFinite(event.limitKmh) && event.limitKmh > 0 &&
    event.currentKmh !== null && Number.isFinite(event.currentKmh) && event.currentKmh >= 0 &&
    event.timestamp !== null && now >= event.timestamp && now - event.timestamp < freshnessMs
}

export function fromWarning(event: WarningEvent, approaching: boolean): AlertEvent | null {
  const { type, currentKmh, limitKmh, timestamp } = event
  if (currentKmh === null || limitKmh === null || timestamp === null) return null
  if (type === 'unavailable' || type === 'below') return null
  if (type === 'approaching' ? !approaching || currentKmh > limitKmh : currentKmh <= limitKmh) return null
  return {kind:type, key:event.roadId + '/' + limitKmh, timestamp}
}

type Decision = { cancel: boolean; play?: AlertKind }

// Run on new samples, never on an unattended repeating timer. Brief re-entry
// cooldown suppresses boundary chatter without delaying higher-priority alerts.
export function createScheduler(rules = policies, cooldownMs = 5000) {
  let last: AlertEvent | null = null
  let sent: AlertEvent | null = null
  let sentAt = -Infinity
  let lastBend:AlertEvent|null = null
  let bendAt = -Infinity
  let awaitingEntry = false
  function reset() {
    last = sent = null
    sentAt = -Infinity
    lastBend = null
    bendAt = -Infinity
    awaitingEntry = false
  }
  function update(next: AlertEvent | null, now: number): Decision {
    if (!next) {
      const cancel = last !== null
      last = null
      awaitingEntry = true
      return {cancel}
    }
    if (last && next.timestamp < last.timestamp) return {cancel:false}
    const previous = last
    const rule = rules[next.kind]
    const changed = next.key !== previous?.key || next.kind !== previous.kind
    const cancel = !!previous && changed
    last = next
    // Allow urgent escalation, but avoid a cascade of overlapping contextual prompts.
    if(sent && sent.key!==next.key && now-sentAt<cooldownMs &&
      ['report','history','sign','night','curve'].includes(next.kind) &&
      rule.priority<=rules[sent.kind].priority)return {cancel}
    const predictive = next.kind==='curve' || next.kind==='urgentCurve'
    // A mapped alert may interrupt a bend. Don't replay the same warning
    // immediately when the mapped warning clears or the lead boundary jitters.
    if (predictive && lastBend?.key===next.key &&
        rule.priority<=rules[lastBend.kind].priority && now-bendAt<cooldownMs) return {cancel}
    if (sent && sent.key!==next.key && (predictive || sent===lastBend) &&
        rule.priority<rules[sent.kind].priority && now-sentAt<cooldownMs) return {cancel}
    if (sent?.key === next.key) {
      if (next.timestamp <= sent.timestamp) return {cancel}
      const elapsed = now - sentAt
      const higher = rule.priority > rules[sent.kind].priority
      if (!higher && elapsed < cooldownMs) return {cancel}
      if (!awaitingEntry && previous?.key === next.key && !higher) {
        // A downgrade stops the obsolete message without announcing a lesser
        // warning. Approaching is announced only on entry from below.
        if (rule.priority < rules[previous.kind].priority) {
          sent = next
          sentAt = now
          return {cancel}
        }
        if (elapsed < rule.reminderMs) return {cancel}
      }
    }
    if (predictive) { lastBend=next; bendAt=now }
    sent = next
    awaitingEntry = false
    sentAt = now
    return {cancel, play:next.kind}
  }
  return {update, reset}
}
