import type {AlertEvent,Language} from '../alerts/scheduler'
import {nightRules,type Assessment} from './assessment.ts'

export const nightMessage={
  en:'Mapped unlit road ahead. Drive cautiously.',
  hi:'आगे मैप में बिना स्ट्रीट लाइट वाली सड़क दर्ज है। सावधानी से वाहन चलाएँ।',
}

export function contextualSpeech(base:string,language:Language,night:Assessment|undefined,kind:'curve'|'sign'){
  if (!night?.dark) return base
  const hi=language==='hi'
  if (kind==='curve' && night.sharp) {
    const message=night.unlitCurve ? (hi?'इस मोड़ पर सड़क बिना रोशनी के दर्ज है।':'The bend is mapped unlit.') :
      (hi?'दृश्यता के अनुसार गति कम करें।':'Adjust speed to visible conditions.')
    return base.replace(/Drive cautiously\.$|सावधानी से वाहन चलाएँ।$/,message)
  }
  if (kind==='sign' && night.sign) {
    const message=night.sign.kind==='crossing' ? (hi?'पैदल यात्रियों का ध्यान रखें।':'Watch for crossing pedestrians.') :
      (hi?'दृश्यता के अनुसार गति रखें।':'Adjust speed to visible conditions.')
    return base.replace(/Proceed cautiously\.$|सावधानी से आगे बढ़ें।$/,message)
  }
  return base
}

// Keep one in-memory record per upcoming section. A long unlit stretch has
// no further entry events until lighting changes again.
export function createNightGate(){
  let route:object|undefined
  let speaking=''
  let last=-Infinity
  const seen=new Set<string>()
  function candidate(selected:object|undefined,night:Assessment|undefined,time:number):AlertEvent|null {
    if (route!==selected) {
      route=selected
      speaking=''
      seen.clear()
      last=-Infinity
    }
    if (!selected || !night?.warning) return null
    const key='unlit/'+night.warning.road.id
    if (speaking!==key && (seen.has(key) || time-last<nightRules.cooldown)) return null
    return {key,kind:'night',timestamp:time}
  }
  function commit(event:AlertEvent|null){
    speaking=event?.key??''
    if (event && !seen.has(speaking)) { seen.add(speaking); last=event.timestamp }
  }
  return {candidate,commit}
}
