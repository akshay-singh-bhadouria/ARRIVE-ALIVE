import {solar,autoDay} from './solar.ts'
import {assess} from './assessment.ts'
import {scenario} from '../curves/scenarios.ts'
import {forecast} from '../curves/predict.ts'
import {scan} from '../signage/engine.ts'
import type {Road} from '../safety/types'
import type {Reports} from '../advisory/model'

export const examples=['Daylight · lit road','Sunset transition','Night · lit highway','Night · unlit rural road',
  'Sharp curve · unlit road','Pedestrian crossing','Fog and poor visibility','Lit to unlit','Unknown lighting','GPS unavailable']
export function preset(index:number){
  return {index,time:index===0?720:index===1?1060:1260,speed:60,position:80,
    lit:index===3||index===4?'no':index===8?'unknown':'yes',visibility:index===6?'Poor':'Unknown'}
}
export function simulate(config:ReturnType<typeof preset>){
  const {index,time,speed,position,lit,visibility}=config
  const timestamp=Date.UTC(2026,11,21,0,time-330)
  const sun=solar(timestamp,index===9?NaN:28.61,77.21,330)
  const {analysis,points}=scenario(index===4?1:5)
  const reports:Reports={}
  if (visibility==='Poor'||visibility==='Normal') reports.visibility={value:visibility,time:timestamp}
  if (index===6) reports.weather={value:'Fog',time:timestamp}
  function way(id:number,start:number,end:number,value:string):Road {
    const geometry=points.slice(start,end+1)
    return {id,geometry,tags:{highway:index===2?'trunk':'secondary',lit:value},
      nodes:geometry.map((_,i)=>({id:start+i+1,endpoint:i===0||i===geometry.length-1,
        tags:index===5 && start+i===20?{highway:'crossing'}:undefined}))}
  }
  const roads=index===7?[way(1,0,20,lit),way(2,20,30,'no')]:[way(1,0,30,lit)]
  // Include the actual example arc in the mapped lighting span.
  if(index===4) roads[0]=way(1,0,points.length-1,lit)
  const road=roads[index===7 && position>=200?1:0]
  const segment=road.geometry.slice(Math.floor(position/10)-(road.id===2?20:0)).slice(0,2)
  const curve=forecast(analysis!,position,speed,60,80,reports,timestamp)
  const {spans,signs}=scan({path:analysis!.path,metres:position},roads,
    {confidence:'high',direction:'forward',segment,road},speed)
  const result=assess({sun,kmh:speed,road:index===9?undefined:road,spans:index===9?[]:spans,
    reports,curve,signs,enabled:true,advisory:60,limit:80})
  return {...result,day:autoDay(false,sun.elevation)}
}
