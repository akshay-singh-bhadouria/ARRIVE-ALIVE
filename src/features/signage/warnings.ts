import type { Sign } from './engine'
import type { Language,AlertEvent } from '../alerts/scheduler'
import { labels } from './tags.ts'

export function signSpeech(sign:Sign,language:Language){
  const step=sign.metres>=100?25:10
  const m=Math.round(sign.metres/step)*step
  const [english,hindi]=labels[sign.kind]
  if (language==='hi') return (m?'लगभग '+m+' मीटर ':'')+'आगे '+hindi+'। सावधानी से आगे बढ़ें।'
  return english+' ahead'+(m?' in approximately '+m+' metres':'')+'. Proceed cautiously.'
}

// Remember only feature identities in memory for the lifetime of the selected route.
export function createSignGate(){
  let route:object|undefined
  const delivered=new Set<string>()
  let current='',lastTime=-Infinity
  function candidate(selected:object|undefined,sign:Sign|undefined,timestamp:number):AlertEvent|null {
    if (selected!==route) {
      route=selected
      delivered.clear()
      current=''
      lastTime=-Infinity
    }
    if (!sign?.active || !selected) return null
    const key='sign/'+sign.id+'/'+sign.kind+'/'+sign.direction
    const high=sign.priority==='high'
    if (key!==current && (delivered.has(key) || (!high && timestamp-lastTime<5000))) return null
    return {key,timestamp,kind:high?'urgentSign':'sign'}
  }
  function commit(event:AlertEvent|null) {
    current=event?.key??''
    if (event && !delivered.has(current)){
      delivered.add(current)
      lastTime=event.timestamp
    }
  }
  return {candidate,commit}
}
