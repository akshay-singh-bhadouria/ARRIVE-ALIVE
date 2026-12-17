import {bearing,curvature,delta,indexAt,pathOf,sample,type Path} from './geometry.ts'
import type {Point} from '../safety/types'

export const geometryRules = {
  spacing:10, chord:15, turnDeg:1.25, minTurn:18, minLength:30,
  maxGap:35, denseGap:20, maxVertexTurn:48, junctionBuffer:18,
  sharpRadius:85, moderateRadius:200, hairpinTurn:140, groupGap:100,
}
export type Bend = {
  start:number; end:number; length:number; turn:number; radius:number; inverseMetres:number
  severity:'low'|'moderate'|'high'; quality:'dense'|'limited'
  type:'Gentle curve'|'Moderate curve'|'Sharp curve'|'Hairpin bend'
  group?:'S-bend'|'Consecutive bends'; line:Point[]
}
export type Analysis = {path:Path; bends:Bend[]; uncertain:[number,number][]}

function classify(radius:number,angle:number):Pick<Bend,'severity'|'type'> {
  const r=geometryRules
  if (angle>=r.hairpinTurn && radius<=r.moderateRadius) return {severity:'high',type:'Hairpin bend'}
  if (radius<=r.sharpRadius) return {severity:'high',type:'Sharp curve'}
  if (radius<=r.moderateRadius) return {severity:'moderate',type:'Moderate curve'}
  return {severity:'low',type:'Gentle curve'}
}

export function analyse(points:Point[],exclusions:Point[]=[]):Analysis|null {
  const path=pathOf(points), r=geometryRules
  if (!path || path.points.length<5 || path.length<r.minLength+2*r.chord) return null
  const {metres,points:raw}=path
  const key=([x,y]:Point)=>x.toFixed(6)+','+y.toFixed(6)
  const excluded=new Set(exclusions.filter(p=>Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(key))
  const bends:Bend[]=[], uncertain:[number,number][]=[]
  let start=0,last=0,turn=0
  function finish() {
    const total=turn
    turn=0
    if (Math.abs(total)<r.minTurn) return
    const from=Math.max(0,start-r.spacing/2), to=Math.min(path!.length,last+r.spacing/2)
    const first=indexAt(path!,from)-1, final=indexAt(path!,to)
    let support=0, maxGap=0, largest=0, opposing=0
    let firstTurn=Infinity, lastTurn=0
    for (let j=first;j<=final;j++) {
      if (j>first) maxGap=Math.max(maxGap,metres[j]-metres[j-1])
      if (j===0 || j===raw.length-1 || metres[j]<from || metres[j]>to) continue
      const change=delta(bearing(raw[j-1],raw[j]),bearing(raw[j],raw[j+1]))*Math.sign(total)
      if (change>0.75) {
        support++
        firstTurn=Math.min(firstTurn,metres[j])
        lastTurn=metres[j]
      }
      largest=Math.max(largest,Math.abs(change))
      if (change<0) opposing-=change
    }
    // Interpolation must never turn a sparse corner into a supported curve.
    if (to-from<r.minLength || support<3 || largest>r.maxVertexTurn ||
        largest>0.6*Math.abs(total) || opposing>0.25*Math.abs(total) || maxGap>r.maxGap) {
      uncertain.push([from,to])
      return
    }
    for(let i=indexAt(path!,from-r.junctionBuffer)-1;i<raw.length && metres[i]<=to+r.junctionBuffer;i++){
      if (excluded.has(key(raw[i]))) return
    }
    // Trim smoothing spillover to the first and last supported direction changes.
    const length=lastTurn-firstTurn
    if (length<r.minLength) { uncertain.push([from,to]); return }
    const shape=curvature(total,length)
    const line=raw.slice(indexAt(path!,firstTurn),indexAt(path!,lastTurn)+1)
    const bend:Bend={start:firstTurn,end:lastTurn,length,turn:total,...shape,line,
      ...classify(shape.radius,Math.abs(total)),quality:support>=5 && maxGap<=r.denseGap ? 'dense':'limited'}
    const previous=bends.at(-1)
    if (previous && firstTurn-previous.end<=r.groupGap) {
      previous.group=previous.turn*total<0 ? 'S-bend':'Consecutive bends'
    }
    bends.push(bend)
  }
  // Overlapping chords smooth quantisation while preserving the sign of each bend.
  for(let m=r.chord;m<=path.length-r.chord;m+=r.spacing) {
    const centre=sample(path,m)
    const d=delta(bearing(sample(path,m-r.chord),centre),bearing(centre,sample(path,m+r.chord)))
    if (Math.abs(d)<r.turnDeg) { finish(); continue }
    if (turn*d<0) finish()
    if (!turn) start=m
    turn+=d*r.spacing/r.chord
    last=m
  }
  finish()
  return {path,bends,uncertain}
}
