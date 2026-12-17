// NOAA fractional-year approximation. UTC drives the sun position. Civil dates
// select the event window only, never the daylight classification.
const dayMs=86400000, rad=Math.PI/180
export const horizon=-0.833
export type Phase='Daylight'|'Dawn'|'Dusk'|'Night'|'Unavailable'
export type Solar={phase:Phase;elevation:number|null;sunrise:number|null;sunset:number|null;
  dawn:number|null;dusk:number|null;timestamp:number}
export type Theme='Automatic'|'Always day'|'Always night'

function elevation(time:number,lat:number,lon:number) {
  const year=new Date(time).getUTCFullYear()
  const start=Date.UTC(year,0,1)
  const g=2*Math.PI*(time-start-dayMs/2)/(Date.UTC(year+1,0,1)-start)
  const {sin,cos}=Math
  const equation=229.18*(0.000075+0.001868*cos(g)-0.032077*sin(g)-0.014615*cos(2*g)-0.040849*sin(2*g))
  const declination=0.006918-0.399912*cos(g)+0.070257*sin(g)-0.006758*cos(2*g)+0.000907*sin(2*g)
    -0.002697*cos(3*g)+0.00148*sin(3*g)
  const angle=((time%dayMs)/240000+equation/4+lon-180)*rad
  const sine=sin(lat*rad)*sin(declination)+cos(lat*rad)*cos(declination)*cos(angle)
  return Math.asin(Math.max(-1,Math.min(1,sine)))/rad
}

export function phaseAt(time:number,lat:number,lon:number,height=elevation(time,lat,lon)):Phase{
  if(!Number.isFinite(height))return 'Unavailable'
  return height>=horizon?'Daylight':height< -6?'Night':elevation(time+30000,lat,lon)>height?'Dawn':'Dusk'
}
export function solar(time:number,lat:number,lon:number,offsetMinutes?:number):Solar {
  const result:Solar={phase:'Unavailable',timestamp:time,elevation:null,sunrise:null,sunset:null,dawn:null,dusk:null}
  const date=new Date(time)
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear()<1900 || date.getUTCFullYear()>2100 ||
    !Number.isFinite(lat) || Math.abs(lat)>90 || !Number.isFinite(lon) || Math.abs(lon)>180 ||
    (offsetMinutes!==undefined && (!Number.isFinite(offsetMinutes)||Math.abs(offsetMinutes)>840))) return result
  const angle=(t:number)=>elevation(t,lat,lon)
  const height=angle(time)
  result.elevation=height
  result.phase=phaseAt(time,lat,lon,height)
  const local=offsetMinutes===undefined
  const offset=(offsetMinutes??0)*60000
  const start=local ? date.setHours(0,0,0,0) : Math.floor((time+offset)/dayMs)*dayMs-offset
  const end=local ? date.setDate(date.getDate()+1) : start+dayMs
  let prev=angle(start)
  for(let t=start;t<end;t+=1800000) {
    const next=Math.min(end,t+1800000), value=angle(next)
    for(const level of [horizon,-6]){
      if ((prev>=level)===(value>=level)) continue
      const rising=value>prev
      let lo=t,hi=next
      while(hi-lo>1000){
        const mid=Math.floor((lo+hi)/2)
        if ((angle(mid)>=level)===rising) hi=mid
        else lo=mid
      }
      const key=level===horizon ? rising?'sunrise':'sunset' : rising?'dawn':'dusk'
      result[key]=hi
    }
    prev=value
  }
  return result
}

// Hold the last automatic theme across a one-degree deadband and missing fixes.
export function autoDay(previous:boolean,height:number|null){
  return height===null ? previous : height>=horizon+0.5 ? true : height<=horizon-0.5 ? false : previous
}
export function dayTheme(mode:Theme,automatic:boolean) {
  return mode==='Automatic'?automatic:mode==='Always day'
}
