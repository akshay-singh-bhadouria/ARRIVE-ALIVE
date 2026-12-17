import type {AlertEvent,Language} from '../alerts/scheduler'
import {rules,type Prediction} from './engine.ts'

export function historicalSpeech(prediction:Prediction,language:Language){
  const inside=prediction.status==='Inside documented section'
  const cluster=prediction.hit?.record.designation==='cluster'
  if(language==='hi')return inside?'आप ऐतिहासिक रूप से दुर्घटना संभावित सड़क क्षेत्र में हैं। सावधानी से वाहन चलाएँ।':
    cluster?'आगे कई दुर्घटनाएँ दर्ज हुई हैं। सतर्क रहें।':'आगे दुर्घटना संभावित क्षेत्र दर्ज है। सुरक्षित तरीके से गति कम करें और सतर्क रहें।'
  return inside?'Inside a documented historical accident section. Drive cautiously.':
    cluster?'Historical accident cluster ahead. Remain alert.':'Documented accident blackspot ahead. Reduce speed when safe and remain alert.'
}

export function createHistoryGate(){
  let route:object|undefined, dataset:object|undefined
  const delivered=new Set<string>()
  let playing='', last=-Infinity
  function candidate(selected:object|undefined,data:object|undefined,p:Prediction|undefined,time:number):AlertEvent|null{
    if(selected!==route || dataset!==data){
      route=selected;dataset=data;delivered.clear();playing='';last=-Infinity
    }
    const r=p?.hit?.record
    if(!data || !selected || !r || !p || p.timestamp!==time || !['official','cluster'].includes(r.designation) ||
      r.rectification==='rectified' || !['Approaching','Inside documented section'].includes(p.status))return null
    const id='history/'+r.id
    if(p.overlap){delivered.add(id);return null}
    if(playing!==id && (delivered.has(id) || time-last<rules.cooldownMs))return null
    return {key:id,kind:'history',timestamp:time}
  }
  function commit(event:AlertEvent|null){
    playing=event?.key??''
    if(event){last=event.timestamp;delivered.add(event.key)}
  }
  return {candidate,commit}
}
