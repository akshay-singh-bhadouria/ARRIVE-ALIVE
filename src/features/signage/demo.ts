import {pathOf} from '../curves/geometry.ts'
import type {Match,Point,Road} from '../safety/types'
import {scan} from './engine.ts'

export const examples=['Speed breaker','Pedestrian crossing','School zone','Railway crossing','Junction','Speed-limit reduction',
  'Consecutive signs','Opposite carriageway','Missing data']
const evidence:Record<string,string>[]=[{traffic_calming:'hump'},{highway:'crossing'},{school_zone:'yes'},
  {railway:'level_crossing'},{junction:'yes'}]

export function simulate(index:number,position:number,speed:number){
  const points:Point[]=Array.from({length:9},(_,i)=>[i*50/111195,0])
  const tags=new Map<number,Record<string,string>>()
  if (index<5) tags.set(4,evidence[index])
  if (index===6) {
    tags.set(2,evidence[0])
    tags.set(4,evidence[3])
    tags.set(5,evidence[1])
    tags.set(6,evidence[2])
  }
  function way(id:number,first:number,last:number,maxspeed:string):Road{
    const geometry=points.slice(first,last+1)
    return {id,geometry,tags:{highway:'secondary',maxspeed},
      nodes:geometry.map((_,i)=>({id:first+i+1,endpoint:i===0 || i===geometry.length-1,tags:tags.get(first+i)}))}
  }
  const roads=index===5?[way(1,0,4,'80'),way(2,4,8,'40')]:[way(1,0,8,'80')]
  if (index===7) {
    const opposite=way(3,0,8,'80')
    opposite.geometry=opposite.geometry.map(([x])=>[x,0.00006])
    opposite.nodes=opposite.nodes!.map(n=>({...n,id:100+n.id,tags:{'traffic_sign:backward':'stop'}}))
    roads.push(opposite)
  }
  const road=roads.at(index===5 && position>=200 ? 1:0)!
  const offset=Math.min(road.geometry.length-2,Math.floor(position/50)-(road.id===2?4:0))
  const match:Match={road,segment:road.geometry.slice(offset,offset+2),direction:'forward',confidence:'high'}
  return index===8 ? null : scan({path:pathOf(points)!,metres:position},roads,match,speed)
}
