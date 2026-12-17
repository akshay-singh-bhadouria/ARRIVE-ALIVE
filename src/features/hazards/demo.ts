import {scenario as curveScenario} from '../curves/scenarios.ts'
import {forecast} from '../curves/predict.ts'
import {analyse} from '../curves/detect.ts'
import {pathOf} from '../curves/geometry.ts'
import {indexGeography} from '../animals/geography.ts'
import {assessAnimals} from '../animals/assessment.ts'
import {assessRouteHazards} from './predict.ts'
import {duplicate,lifetime,state,type Report,type Category} from './model.ts'
import type {Point,Road} from '../safety/types'
import type {Phase} from '../night/solar'

export const scenarios=[
  'Pothole','Recent animal crossing','Expired animal crossing','Fallen tree','Waterlogging',
  'Reported accident','Unrelated parallel road','Multiple upcoming hazards','Duplicate report',
  'Resolved report','Insufficient geographic accuracy','Hazard with a curve at night',
  'Recent cattle crossing report','Expired cattle crossing report','Mapped animal crossing warning',
  'Forest road without confirmed crossing','Agricultural road near a village','Documented crossing at night',
  'Crossing with reported poor visibility','Animal report on parallel road','Missing geographical data'
]
export function scenario(index:number){
  const categories:Category[]=['pothole','animal','animal','tree','water','accident']
  return {index,category:categories[index]??(index>=12?'animal':'pothole') as Category,
    speed:50,progress:40,age:[2,13].includes(index)?16:2,phase:([11,17].includes(index)?'Night':'Daylight') as Phase,
    severity:'moderate' as Report['severity'],status:(index===9?'resolved':'active') as Report['status']}
}
export function simulate(s:ReturnType<typeof scenario>){
  const {index:i,category,speed,age,progress,phase,severity,status}=s
  const now=1800000000000,observed=now-age*60000
  const geometry:Point[]=i===11?curveScenario(1).points.slice(18):Array.from({length:31},(_,j)=>[j*.00009,0])
  const analysis=i===11?analyse(geometry):null
  const bend=analysis && speed>0?forecast(analysis,progress,speed,null,null,{},now):undefined
  const road:Road={id:1,tags:{lit:'no'},geometry,nodes:geometry.map((_,j)=>({id:j+1,endpoint:false,
    tags:j===12 && [14,17,18].includes(i)?{hazard:'animal_crossing',...(i===17?{}:{traffic_sign:'hazard'})}:undefined}))}
  const roads=[road]
  const parallel=i===6||i===19
  const report:Report={schemaVersion:1,id:'demo',source:'synthetic',verification:'unverified',severity,status,
    latitude:parallel?0.00014:geometry[12][1],longitude:geometry[12][0],locationSource:'gps',accuracy:i===10?50:3,
    observed,created:observed,updated:observed,expires:observed+lifetime(category),category,direction:'both',
    roadId:parallel?2:1,roadName:null,description:null,duplicateGroup:null}
  const records=i>=14 && i!==19?[]:[report]
  if(i===7||i===8)records.push({...report,id:'other',longitude:geometry[i===7?19:12][0],
    category:i===7?'tree':category,expires:observed+lifetime(i===7?'tree':category)})
  const line=geometry.filter((_,j)=>j*10>=progress)
  const spans=[{road,start:0,end:300-progress,line,direction:'forward' as const}]
  const forward={path:pathOf(geometry)!,metres:progress}
  if(i===15||i===16)indexGeography(roads,[
    {type:'way',tags:{landuse:i===15?'forest':'farmland'},geometry:geometry.map(([lon])=>({lon,lat:.0001}))},
    ...(i===16?[{type:'node',tags:{place:'village'},lon:.001,lat:0}]:[])])
  const route=assessRouteHazards(records,roads,spans,forward,speed,now,now,false,true)
  const animals=assessAnimals(roads,spans,forward,route,speed,now,now,{phase,adverse:i===18,visibility:i===18?'Poor':'Unknown'})
  return {route,animals,bend,status:records.length?state(report,now):undefined,duplicate:records.length>1&&duplicate(report,records[1])}
}

