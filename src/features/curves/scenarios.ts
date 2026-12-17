import type { Point } from '../safety/types'
import {analyse} from './detect.ts'

export const scenarios=['Gentle highway curve','Sharp rural road bend','Hairpin bend','S-shaped road',
  'Consecutive bends','Intersection turn','Insufficient geometry','Travelling away']

// Local fixtures for the explicitly selected demo and tests only.
export function scenario(index:number) {
  const points:Point[]=[]
  let x=0,y=0,heading=0
  function add() {
    points.push([79.932+x/(111195*Math.cos(23.17*Math.PI/180)),23.17+y/111195])
  }
  function advance(length:number,turn=0) {
    x+=length*Math.cos(heading+turn/2)
    y+=length*Math.sin(heading+turn/2)
    heading+=turn
    add()
  }
  function arc(radius:number,degrees:number) {
    const turn=degrees*Math.PI/180
    const n=Math.ceil(Math.abs(turn)*radius/6)
    for(let i=0;i<n;i++) advance(Math.abs(turn)*radius/n,turn/n)
  }
  add()
  for(let i=0;i<30;i++) advance(10)
  const corner=points.at(-1)!
  if (index===0) arc(300,45)
  else if (index===2) arc(28,170)
  else arc(55,90)
  if (index===3 || index===4) {
    for(let i=0;i<5;i++) advance(10)
    arc(55,index===3?-90:90)
  }
  for(let i=0;i<25;i++) advance(10)
  const path=index===6 ? [points[0],corner,points.at(-1)!] : points
  return {points:path,analysis:analyse(path,index===5?[corner]:[])}
}
