import {phaseAt} from '../night/solar.ts'
import type {Evidence} from './evidence'

export const scenarios=[
  'Faster with more sharp curves','Longer with fewer comparable cautions','Nighttime lighting differences',
  'Active reported hazard','Mapped animal crossing warning','Missing official blackspot dataset',
  'Unequal road metadata coverage','Conflicting safety evidence','Single available route','Provider unavailable'
]
const clock=Date.UTC(2030,0,15,0,30) // 06:00 IST, fixed demo day

// Table-only fixtures. No live routes, map geometry, repository, browser GPS or preferences.
export function simulation(index:number,minutes:number):Evidence[]{
  if(index===9)return []
  const departure=clock+(minutes-360)*60000
  return Array.from({length:index===8?1:2},(_,i)=>{
    const meters=i?24000:20000,seconds=i?2100:1500
    const phase=phaseAt(departure+seconds*500,23.17,79.932)
    const matched=index===6 && i?meters/4:meters
    const high=index===0||index===1||index===7?(i?1:4):index===6?(i?0:2):1
    const unlit=index===2&&!i?10000:0
    const poor=index===7&&i?5000:0
    const expiry=departure+seconds*500>=clock+15*60000
    const hazard=index===3&&!i
    return {
      route:{meters,seconds,coordinates:[],exclusions:[],summary:'Synthetic',calculatedAt:clock},
      curves:{low:0,moderate:0,high,hairpins:0,groups:0,coverage:1,uncertain:0,complete:true},
      overlay:{curves:[],roads:[],unlit:[],animalWays:[],signs:new Map(),history:[],animalNodes:new Map()},
      metres:{matched,lit:matched-unlit,unlit,dark:phase==='Daylight'?0:matched,
        darkUnlit:phase==='Daylight'?0:unlit,surface:matched,rough:matched,poor,width:matched,narrow:0,lanes:matched,limit:matched,history:0},
      unknown:meters-matched,limited:false,valid:true,phases:[phase],departure,conditions:{},now:clock,limits:[],widths:[],lanes:[],
      reports:hazard&&!expiry?[{id:'simulation',category:'animal',source:'synthetic',verification:'unverified',status:'active',
        observed:clock,expires:clock+900000,created:clock,updated:clock,direction:'both',severity:'moderate',description:null,
        schemaVersion:1,accuracy:null,roadId:null,roadName:null,locationSource:'map',latitude:0,longitude:0,duplicateGroup:null}]:[],
      expired:hazard&&expiry?1:0,contexts:[],animals:index===4&&!i?1:0,historical:null,version:undefined,
      retrieved:clock,reviewed:undefined,authority:undefined,storageError:undefined,
      transitions:0,signs:0,crossings:0,junctions:0,calming:0,narrowings:0,bridges:0
    }
  })
}

