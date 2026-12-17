import type {Point} from '../safety/types'
import {pathOf} from '../curves/geometry.ts'
import {reviewed,type Review} from './sources.ts'

type Geometry={type:'Point';coordinates:Point}|{type:'LineString';coordinates:Point[]}
export type Designation='official'|'cluster'|'rectified'|'unverified'|'synthetic'
export type RecordData={
  id:string;name:string;road:string;district:string;state:string;chainage:string|null
  designation:Designation;claimed:string;period:string|null;authority:string;sourceUrl:string
  published:string|null;version:string;verifiedOn:string|null;page:number|null
  accidents:number|null;fatalities:number|null;injuries:number|null;lengthM:number|null
  accuracy:'verified'|'approximate'|'unknown';accuracyM:number|null;wayId:number|null
  direction:'forward'|'backward'|'both'|'unknown';rectification:'rectified'|'partial'|'unknown'|'unrectified'
  geometry:Geometry|null
}
export type Dataset={name:string;records:RecordData[];errors:string[];review:Review|null;unresolved:number}
export const maxBytes=5*1024*1024
type Row=Record<string,unknown>

function csv(text:string):Row[]{
  const rows:string[][]=[]
  let row:string[]=[],value='',quoted=false,closed=false
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n'
    if (quoted) {
      if (c!=='"') value+=c
      else if (text[i+1]==='"') { value+='"'; i++ }
      else {quoted=false;closed=true}
    } else if (c===',' || c==='\n' || c==='\r'){
      row.push(value.trim())
      value=''
      closed=false
      if(c!==','){
        if(row.some(Boolean)) rows.push(row)
        row=[]
        if(c==='\r' && text[i+1]==='\n') i++
      }
    } else if (c==='"' && !value && !closed) quoted=true
    else if (closed || c==='"') throw Error('Malformed CSV quoting')
    else value+=c
  }
  if (quoted) throw Error('Unclosed CSV quote')
  const header=rows.shift()
  if(!header || header.includes('') || new Set(header).size!==header.length) throw Error('Invalid CSV headers')
  return rows.map(r=>r.length===header.length?Object.fromEntries(header.map((k,i)=>[k,r[i]])):{})
}

function parseRows(text:string,name:string):unknown[]{
  if (/\.csv$/i.test(name)) return csv(text)
  const body=JSON.parse(text)
  if (Array.isArray(body)) return body
  if (body?.type==='FeatureCollection' && Array.isArray(body.features)) {
    return body.features.map((f:{type:string;geometry:Geometry;properties:Row;id?:string})=>
      f?.type==='Feature' && f.properties && 'geometry' in f?
        {...f.properties,id:f.properties.id??f.id,geometry:f.geometry}:{})
  }
  throw Error('Expected a JSON array, CSV or GeoJSON FeatureCollection')
}
function missing(value:unknown){return value==null || value===''}
function numeric(value:unknown,key:string){
  if(missing(value)) return null
  if(typeof value!=='number' && !(typeof value==='string' && /^-?\d+(\.\d+)?$/.test(value))) throw Error('Invalid '+key)
  const number=Number(value)
  if(!Number.isFinite(number)) throw Error('Invalid '+key)
  return number
}
function point(p:unknown):p is Point {
  return Array.isArray(p) && p.length===2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
    Math.abs(p[0])<=180 && Math.abs(p[1])<90
}
function geometry(r:Row):Geometry|null {
  const lat=numeric(r.latitude,'latitude'),lon=numeric(r.longitude,'longitude')
  if(lat!==null || lon!==null){
    if(lat===null || lon===null || !point([lon,lat]) || !missing(r.geometry)) throw Error('Invalid or conflicting point')
    return {type:'Point',coordinates:[lon,lat]}
  }
  if(missing(r.geometry)) return null
  const g=typeof r.geometry==='string'?JSON.parse(r.geometry):r.geometry
  if(g?.type==='Point' && point(g.coordinates)) return g
  if(g?.type==='LineString' && Array.isArray(g.coordinates) && g.coordinates.length<=2000 &&
    g.coordinates.every(point) && pathOf(g.coordinates)?.points.length===g.coordinates.length) return g
  throw Error('Invalid Point or LineString')
}

function parse(r:Row,review:Review|null):RecordData{
  if(!r || typeof r!=='object' || Array.isArray(r)) throw Error('Expected a record')
  function field(key:string,optional=false){
    const raw=r[key]
    if(optional && missing(raw)) return ''
    if(typeof raw!=='string' || !raw.trim() || raw.length>500) throw Error('Missing or invalid '+key)
    return raw.trim()
  }
  function date(key:string){
    const val=field(key,true)
    if (!val) return null
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val) || !Number.isFinite(Date.parse(val)) ||
        new Date(val).toISOString().slice(0,10)!==val || Date.parse(val)>Date.now()) throw Error('Invalid '+key)
    return val
  }
  function choice<T extends string>(key:string,allowed:T[],fallback:T):T {
    const v=field(key,true)||fallback
    if(!allowed.includes(v as T)) throw Error('Unsupported '+key)
    return v as T
  }
  function number(key:string,positive=false,integer=true){
    const v=numeric(r[key],key)
    if(v!==null && ((positive?v<=0:v<0) || (integer&&!Number.isSafeInteger(v)))) throw Error('Invalid '+key)
    return v
  }
  const authority=field('authority'),sourceUrl=field('sourceUrl'),version=field('version')
  const url=new URL(sourceUrl)
  if(url.protocol!=='https:' || url.username || url.password) throw Error('Expected HTTPS source URL')
  const claimed=choice('designation',['official','cluster','rectified','unverified'],'unverified')
  const rectification=choice('rectification',['rectified','partial','unrectified','unknown'],'unknown')
  const published=date('published'),verifiedOn=date('verifiedOn'),period=field('period',true)||null
  if(published && verifiedOn && verifiedOn<published) throw Error('Verification predates publication')
  if(claimed==='rectified' && rectification!=='rectified') throw Error('Missing rectification evidence')
  if(review && (authority!==review.authority || sourceUrl!==review.sourceUrl || version!==review.version ||
    !period || !published || !review.definition || !review.license || !review.verifiedOn || published>review.verifiedOn))
    throw Error('Provenance mismatch')
  return {
    id:field('id'),name:field('name'),road:field('road'),state:field('state'),district:field('district'),
    chainage:field('chainage',true)||null,authority,sourceUrl,version,published,period,rectification,claimed,
    designation:review ? rectification==='rectified'?'rectified':claimed : 'unverified',
    verifiedOn:review?.verifiedOn??null,page:number('page',true),accidents:number('accidents'),
    fatalities:number('fatalities'),injuries:number('injuries'),lengthM:number('lengthM',true,false),
    direction:choice('direction',['forward','backward','both','unknown'],'unknown'),
    accuracy:choice('accuracy',['verified','approximate','unknown'],'unknown'),accuracyM:number('accuracyM',true,false),
    wayId:number('wayId',true),geometry:geometry(r),
  }
}

export function precise(r:RecordData){
  return !!(r.geometry && r.wayId && r.accuracy==='verified' && r.accuracyM && r.accuracyM<=10 && r.direction!=='unknown')
}

export async function importDataset(name:string,bytes:ArrayBuffer,registry=reviewed):Promise<Dataset>{
  if (bytes.byteLength>maxBytes) throw Error('File exceeds 5 MiB')
  const digest=globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n=>n.toString(16).padStart(2,'0')).join(''):''
  const review=registry.find(r=>digest && r.sha256===digest)??null
  const rows=parseRows(new TextDecoder('utf-8',{fatal:true}).decode(bytes),name)
  if(!rows.length || rows.length>20000) throw Error('Expected 1–20,000 records')
  const ids=new Set<string>(), keys=new Set<string>(), records:RecordData[]=[],errors:string[]=[]
  rows.forEach((raw,i)=>{
    try{
      const r=parse(raw as Row,review)
      const key=JSON.stringify([r.sourceUrl,r.period,r.road,r.direction,r.geometry??[r.name,r.chainage]])
      if(ids.has(r.id)||keys.has(key)) throw Error('Duplicate record')
      ids.add(r.id);keys.add(key);records.push(r)
    }catch(error){errors.push('Record '+(i+1)+' · '+(error instanceof Error?error.message:'Invalid record'))}
  })
  return {name,records,errors,review,unresolved:records.filter(r=>!precise(r)).length}
}
