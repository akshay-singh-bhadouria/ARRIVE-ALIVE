import {parseLimit,resolveLimit} from '../safety/limits.ts'
import type { Road,Direction } from '../safety/types'

export const labels={
  stop:['Stop','रुकने का संकेत'],give_way:['Give way','रास्ता दें'],no_entry:['No entry','प्रवेश निषेध'],
  no_left_turn:['No left turn','बाएँ मुड़ना मना है'],no_right_turn:['No right turn','दाएँ मुड़ना मना है'],
  speed:['Speed limit sign','गति सीमा का संकेत'],lower:['Lower mapped speed limit','मैप में दर्ज गति सीमा कम है'],
  bend:['Sharp bend','तीखा मोड़'],junction:['Junction','चौराहा'],hump:['Speed breaker','स्पीड ब्रेकर'],
  calming:['Traffic calming','गति नियंत्रण'],crossing:['Pedestrian crossing','पैदल पार पथ'],
  school:['School zone','स्कूल क्षेत्र'],rail:['Railway crossing','रेलवे क्रॉसिंग'],narrow_bridge:['Narrow bridge','संकरी पुलिया'],
  narrow:['Road narrows','संकरी सड़क'],signals:['Traffic signals','ट्रैफिक सिग्नल'],bridge:['Bridge','पुल'],
} as const
export type Kind=keyof typeof labels
export type Evidence={kind:Kind;tag:string;source:'Mapped sign'|'Road feature'|'Mapped restriction';limit?:number}
export type Travel=NonNullable<Direction>
const aliases:Record<string,Kind>={
  stop:'stop',give_way:'give_way',yield:'give_way',no_entry:'no_entry',no_left_turn:'no_left_turn',no_right_turn:'no_right_turn',
  sharp_bend:'bend',dangerous_bend:'bend',junction:'junction',crossroads:'junction',speed_bump:'hump',speed_hump:'hump',
  pedestrian_crossing:'crossing',school:'school',school_zone:'school',level_crossing:'rail',railway_crossing:'rail',
  narrow_bridge:'narrow_bridge',road_narrows:'narrow',traffic_signals:'signals',bridge:'bridge',
}
export function oneWay(tags:Road['tags']):Travel|null {
  const value=tags['oneway:motorcar']??tags['oneway:motor_vehicle']??tags.oneway
  if (['yes','true','1'].includes(value)) return 'forward'
  return value==='-1'?'backward':null
}

export function classify(tags:Road['tags'],direction:Travel,one:Travel|null,shared=false):Evidence[] {
  const results:Evidence[]=[]
  const directional='traffic_sign:'+direction
  const sides=[tags.direction,tags['traffic_sign:direction']].filter(Boolean)
  if (sides.some(s=>s!==direction && s!=='both')) return []
  const sided=!!(tags['traffic_sign:forward'] || tags['traffic_sign:backward'])
  const key=sided ? directional : 'traffic_sign'
  const assigned=(!sided || !!tags[key]) && !shared && (sided || sides.length>0 || one===direction)
  const conditional=Object.keys(tags).some(k=>k.includes('conditional'))
  const add=(kind:Kind,k:string,source:Evidence['source']='Road feature',limit?:number)=>{
    results.push({kind,tag:k+'='+tags[k],source,limit})
  }
  if (assigned && !conditional && tags[key]) {
    for (const token of tags[key].toLowerCase().split(';').map(v=>v.trim().replace(/^in:/,''))) {
      if (Object.hasOwn(aliases,token)) add(aliases[token],key,'Mapped sign')
      const numeric=token.match(/^maxspeed\[(\d+(?: km\/h| mph)?)\]$/)
      if (numeric || token==='maxspeed') {
        const mapped=resolveLimit(tags,direction)
        const limit=numeric ? parseLimit(numeric[1]) : mapped.kmh
        if (limit && mapped.reason!=='uncertain' && (!mapped.kmh || mapped.kmh===limit))
          add('speed',key,'Mapped sign',limit)
      }
    }
  }
  const highway=tags.highway
  if (assigned && !conditional && (highway==='stop'||highway==='give_way')) add(highway,'highway')
  if (highway==='traffic_signals' && (!tags['traffic_signals:direction'] || tags['traffic_signals:direction']===direction)) add('signals','highway')
  if (highway==='crossing' && tags.crossing!=='no' && tags.foot!=='no' &&
      (tags.bicycle!=='designated' || tags.foot==='designated')) add('crossing','highway')
  if (tags.railway==='level_crossing') add('rail','railway')
  if (['bump','hump','table','cushion'].includes(tags.traffic_calming)) add('hump','traffic_calming')
  else if (['yes','chicane','island','rumble_strip','dip','choker'].includes(tags.traffic_calming)) add('calming','traffic_calming')
  if (['roundabout','circular','yes','jughandle'].includes(tags.junction) || highway==='mini_roundabout')
    add('junction',highway==='mini_roundabout'?'highway':'junction')
  if (tags.school_zone==='yes') add('school','school_zone')
  const bridge=['yes','viaduct','movable','suspension','trestle'].includes(tags.bridge)
  if (tags.narrow==='yes' && bridge) results.push({kind:'narrow_bridge',tag:'bridge='+tags.bridge+', narrow=yes',source:'Road feature'})
  else if (tags.narrow==='yes') add('narrow','narrow')
  else if (bridge) add('bridge','bridge')
  return results
}

export function transition(road:Road,direction:Travel,before:number|null):Evidence|null {
  const {kmh}=resolveLimit(road.tags,direction)
  if (!before || !kmh || kmh>=before) return null
  const tag=Object.entries(road.tags).filter(([k])=>k==='maxspeed'||k.startsWith('maxspeed:')).map(pair=>pair.join('=')).join(', ')
  return {kind:'lower',tag,source:'Mapped restriction',limit:kmh}
}
