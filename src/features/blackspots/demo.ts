import {pathOf} from '../curves/geometry.ts'
import type {Point,Road} from '../safety/types'
import {assessRoute,indexDataset,predict} from './engine.ts'
import type {RecordData} from './import'

export const examples=['Approaching a point','Entering a section','Passing a section','Multiple locations','Sharp curve',
  'Unlit road at night','Unrelated parallel road','Rectified location','Insufficient accuracy','Missing coverage']

// A local synthetic axis, never displayed on the geographic map.
export function demo(index:number,metres:number,kmh:number){
  const point=(m:number,y=0):Point=>[m/111195,y/111195]
  const line=[point(0),point(500)]
  const path=pathOf(line)!
  const road:Road={id:1,tags:{},geometry:line}
  const section=[1,2,4,5,7].includes(index)
  const r:RecordData={id:'Synthetic A',name:'Synthetic A',road:'Synthetic track',state:'Synthetic',district:'Synthetic',
    geometry:section?{type:'LineString',coordinates:[point(200),point(300)]}:{type:'Point',coordinates:point(200,index===6?6:0)},
    accuracy:index===8?'approximate':'verified',accuracyM:index===8?null:3,wayId:index===6?2:1,direction:'forward',
    chainage:null,designation:'synthetic',claimed:'synthetic',authority:'Synthetic demo',sourceUrl:'',published:null,
    period:null,version:'Demo',verifiedOn:null,page:null,accidents:null,fatalities:null,injuries:null,lengthM:null,
    rectification:index===7?'rectified':'unknown'}
  const records=index===9?[]:[r]
  if(index===3)records.push({...r,id:'Synthetic B',name:'Synthetic B',geometry:{type:'Point',coordinates:point(365)}})
  const data=indexDataset({name:'Synthetic',records,errors:[],review:null,unresolved:0},true)!
  if(index!==9)data.coverage.add(1)
  const assessment=assessRoute(data,{path,metres,spans:[{road,line,direction:'forward',start:0,end:500-metres}]},true)
  const prediction=predict(assessment,{kmh,metres,now:0,timestamp:0,advisory:null,limit:null,curveCap:null,
    hazards:index===4?[Math.max(0,210-metres)]:[],night:index===5})
  return {assessment,prediction}
}
