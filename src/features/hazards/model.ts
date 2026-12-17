import {distance} from '../curves/geometry.ts'
import type {Measurement} from '../speed/measurement'

const hour=60,day=24*hour
// Display name, Hindi speech subject, lifetime in minutes, duplicate tolerance in metres.
export const types={
  pothole:['Pothole','सड़क पर गड्ढे',7*day,12],
  damage:['Damaged road','क्षतिग्रस्त सड़क',7*day,35],
  animal:['Animal crossing','जानवरों के सड़क पार करने',15,50],
  pedestrians:['Pedestrians on roadway','सड़क पर पैदल यात्रियों',15,40],
  tree:['Fallen tree','गिरे हुए पेड़',6*hour,20],
  water:['Waterlogging or flooding','जलभराव',4*hour,50],
  obstruction:['Road obstruction','सड़क पर बाधा',4*hour,20],
  work:['Roadwork','सड़क निर्माण कार्य',day,60],
  accident:['Reported accident','दुर्घटना',2*hour,30],
  fog:['Fog or poor visibility','कम दृश्यता',30,100],
  gravel:['Loose gravel','सड़क पर बजरी',day,40],
  closure:['Reported road closure','सड़क बंद होने',4*hour,40],
  other:['Other road hazard','सड़क पर खतरे',2*hour,15],
} as const
export type Category=keyof typeof types
export const categories=Object.keys(types) as Category[]
export type Place={latitude:number;longitude:number;accuracy:number|null;locationSource:'gps'|'map';roadId:number|null;roadName:string|null}
export type Report=Place & {
  schemaVersion:1;id:string;category:Category;direction:'forward'|'backward'|'both'|'unknown'
  severity:'low'|'moderate'|'high';description:string|null;observed:number;created:number;updated:number;expires:number
  status:'active'|'resolved'|'expired';source:'local'|'imported'|'synthetic';verification:'self-reported'|'unverified';duplicateGroup:string|null
}
export const maxReports=1000,maxBytes=2*1024*1024
export const lifetime=(type:Category)=>types[type][2]*60000
export const state=(r:Report,now:number)=>r.status==='resolved'?'resolved':r.status==='expired'||now>=r.expires?'expired':'active'
export function stationary(speed:Measurement,now:number){
  return speed.valid && speed.confidence==='high' && speed.rawKmh===0 && speed.filteredKmh===0 &&
    speed.timestamp!==null && now>=speed.timestamp && now-speed.timestamp<5000
}
export function duplicate(a:Report,b:Report){
  return (a.source==='synthetic')===(b.source==='synthetic') && a.id!==b.id && a.category===b.category && a.roadId!==null && a.roadId===b.roadId &&
    a.direction!=='unknown' && b.direction!=='unknown' &&
    (a.direction===b.direction || a.direction==='both'|| b.direction==='both') &&
    Math.abs(a.observed-b.observed)<=Math.min(lifetime(a.category),6*3600000) &&
    distance([a.longitude,a.latitude],[b.longitude,b.latitude])<=types[a.category][3]
}

const identifier=(s:unknown)=>typeof s==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s)
const optional=(s:unknown)=>s===null || (typeof s==='string' && s.length<=140 && !/\p{Cc}/u.test(s))
export function validate(input:unknown,now:number,importing=false):Report {
  if(!input || typeof input!=='object')throw Error('Invalid report')
  const r=input as Report
  const {schemaVersion,id,latitude,longitude,category,locationSource,accuracy,roadId,roadName,direction,
    severity,description,observed,created,updated,expires,status,source,verification,duplicateGroup}=r
  if(schemaVersion!==1 || !identifier(id) || !categories.includes(category))throw Error('Invalid version, ID or category')
  if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180 ||
    !['map','gps'].includes(locationSource) || (locationSource==='map'?accuracy!==null:
      accuracy===null||!Number.isFinite(accuracy)||accuracy<=0||accuracy>100000))throw Error('Invalid location or accuracy')
  if((roadId!==null && (!Number.isSafeInteger(roadId)||roadId<=0)) || !optional(roadName) || !optional(description) ||
    !['forward','backward','both','unknown'].includes(direction)||!['low','moderate','high'].includes(severity) ||
    !(duplicateGroup===null || identifier(duplicateGroup))) throw Error('Invalid road, direction, description or severity')
  if(![observed,created,updated,expires].every(t=>Number.isSafeInteger(t)&&t>0) || created>updated ||
    observed>updated || updated>now || expires!==observed+lifetime(category))throw Error('Invalid observation, update or expiry time')
  if(!['resolved','active','expired'].includes(status) || (status==='expired'&&expires>now) ||
    !['local','imported','synthetic'].includes(source) || !['self-reported','unverified'].includes(verification))
    throw Error('Invalid status or source')
  // Rebuild from an allowlist. External confidence, group IDs and votes have no authority.
  const local=!importing && source==='local'
  return {schemaVersion,id,latitude,longitude,category,locationSource,accuracy,roadId,roadName,direction,severity,description,
    observed,created,updated,expires,status:state(r,now),source:source==='synthetic'?'synthetic':local?'local':'imported',
    verification:local?'self-reported':'unverified',duplicateGroup:importing?null:duplicateGroup}
}

export function serializeReports(reports:Report[],geo=false){
  const features=geo?reports.map(({longitude,latitude,...properties})=>({
    type:'Feature',id:properties.id,properties,geometry:{type:'Point',coordinates:[longitude,latitude]}
  })):undefined
  const text=JSON.stringify(geo?{schemaVersion:1,type:'FeatureCollection',features}:{schemaVersion:1,reports})
  if(new TextEncoder().encode(text).length>maxBytes)throw Error('Export exceeds 2 MiB')
  return text
}

function fromFeature(value:unknown){
  const f=value as GeoJSON.Feature
  if(f?.type!=='Feature'||f.geometry?.type!=='Point'||!Array.isArray(f.geometry.coordinates)||
    f.geometry.coordinates.length!==2||!f.properties||'latitude' in f.properties||'longitude' in f.properties||
    (f.id!==undefined && f.id!==f.properties.id))throw Error('Invalid GeoJSON point or ID')
  const [longitude,latitude]=f.geometry.coordinates
  return {...f.properties,longitude,latitude}
}

export function parseReports(text:string,existing:Report[],now:number){
  if(new TextEncoder().encode(text).length>maxBytes)throw Error('Maximum file size is 2 MiB')
  const data=JSON.parse(text)
  if(data?.type!==undefined){
    if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>maxReports||
      'reports' in data||'crs' in data)throw Error('Expected a version 1 GeoJSON FeatureCollection')
    data.reports=data.features.map(fromFeature)
  }
  if(data?.schemaVersion!==1 || !Array.isArray(data.reports) || !data.reports.length ||
    data.reports.length+existing.length>maxReports)throw Error('Expected version 1 JSON with 1–1,000 reports including existing records')
  const ids=new Set(existing.map(r=>r.id))
  const added:Report[]=[]
  for(const input of data.reports){
    const r=validate(input,now,true)
    if(r.source==='synthetic')throw Error('Synthetic records belong in Assist simulations only.')
    if(ids.has(r.id))throw Error('Duplicate ID. No reports imported.')
    ids.add(r.id)
    added.push(r)
  }
  return added
}
