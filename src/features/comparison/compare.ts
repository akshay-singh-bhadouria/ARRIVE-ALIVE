import type {Evidence} from './evidence'

export const modes=['Fastest','Safety-first','Balanced'] as const
export type Mode=typeof modes[number]
export function fastest(rows:Evidence[]){
  return rows.reduce((best,r,i)=>r.route.seconds<rows[best].route.seconds?i:best,0)
}
export function compare(a:Evidence,b:Evidence){
  const advantages:string[]=[],disadvantages:string[]=[],unknown:string[]=[]
  let veto=!!a.storageError||!!b.storageError,absoluteImprovement=false
  // Only a jointly covered category can support a preference. Both cumulative
  // exposure and exposure per km must agree or tie. No weighted sum.
  function factor(name:string,x:number,y:number,covered:boolean){
    if(!covered){unknown.push(name);if(x!==y)veto=true;return}
    const delta=x-y,rate=x/a.route.meters-y/b.route.meters
    if(delta<-.001)absoluteImprovement=true
    if(delta<-.001||rate< -1e-9)advantages.push(name)
    if(delta>.001||rate>1e-9)disadvantages.push(name)
  }
  const complete=(x:number,y:number)=>x>=a.route.meters-.01 && y>=b.route.meters-.01 && !a.limited && !b.limited
  const curves=!!a.curves?.complete && !!b.curves?.complete
  factor('sharp bends',a.curves?.high??0,b.curves?.high??0,curves)
  factor('moderate bends',a.curves?.moderate??0,b.curves?.moderate??0,curves)
  factor('hairpins',a.curves?.hairpins??0,b.curves?.hairpins??0,curves)
  factor('grouped bends',a.curves?.groups??0,b.curves?.groups??0,curves)
  const x=a.metres,y=b.metres
  // Unequal observation opportunity must never become an advantage. Treat
  // unavailable, partial and full coverage separately for each input.
  for(const key of ['matched','width','lanes','rough','surface','limit','history'] as const){
    if(Math.abs(x[key]/a.route.meters-y[key]/b.route.meters)>1e-6)veto=true
  }
  if(!!a.curves?.complete!==!!b.curves?.complete ||
    Math.abs((x.lit+x.unlit)/a.route.meters-(y.lit+y.unlit)/b.route.meters)>1e-6)veto=true
  factor('poor surface',x.poor,y.poor,complete(x.surface,y.surface)&&complete(x.rough,y.rough))
  factor('narrow roads',x.narrow,y.narrow,complete(x.width,y.width)&&complete(x.lanes,y.lanes))
  if(a.phases.some(p=>p!=='Daylight')||b.phases.some(p=>p!=='Daylight')){
    factor('unlit after dark',x.darkUnlit,y.darkUnlit,complete(x.lit+x.unlit,y.lit+y.unlit))
  }
  // Presence-only records cannot establish a lower exposure. A differing
  // warning inventory is a trade-off for review rather than a winning vote.
  const cautions=(r:Evidence)=>[r.animals,r.historical,r.bridges,r.crossings,r.calming,r.junctions,r.narrowings,r.transitions,
    ...r.reports.map(v=>v.id).sort()]
  const review=JSON.stringify(cautions(a))!==JSON.stringify(cautions(b)) || a.reports.some(r=>r.category==='closure')
  return {advantages,disadvantages,unknown,review,veto,
    dominates:absoluteImprovement && !disadvantages.length && !review && !veto && a.valid && b.valid && !a.limited && !b.limited}
}
export function recommend(rows:Evidence[],mode:Mode,minutes=15){
  const best=fastest(rows)
  const fallback=(reason:string)=>({index:best,supported:false,reason})
  if(!rows.length)return {index:-1,supported:false,reason:'Provider unavailable. No routes to compare.'}
  if(rows.length<2)return fallback('One route returned. No comparison available.')
  if(mode==='Fastest')return fallback('Lowest OSRM travel time. No safety preference applied.')
  const winner=rows.findIndex((a,i)=>rows.every((b,j)=>i===j||compare(a,b).dominates))
  if(winner<0)return fallback('No clear safety preference. Evidence is incomplete, tied or conflicting. Fastest option by time only.')
  if(mode==='Balanced' && rows[winner].route.seconds-rows[best].route.seconds>minutes*60)
    return fallback('Route '+(winner+1)+' exceeds your extra-time preference. Fastest option by time only.')
  return {index:winner,supported:true,reason:'Lower comparable caution exposure across alternatives. Other conditions may be unknown.'}
}

