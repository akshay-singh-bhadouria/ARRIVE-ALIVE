import {useEffect,useMemo} from 'react'
import {createPortal} from 'react-dom'
import {Marker,type Map,type GeoJSONSource} from 'maplibre-gl'
import {History} from 'lucide-react'
import type {Blackspots} from './useBlackspots'

export function HistoryLayer({map,history,day}:{map:Map;history:Blackspots;day:boolean}){
  const hit=history.prefs.overlay?history.prediction.hit:undefined
  const record=hit?.record,geometry=record?.geometry
  const repaired=record?.rectification==='rectified'
  const marker=useMemo(()=>new Marker({element:document.createElement('div'),anchor:'bottom',offset:[0,-26]}),[])
  useEffect(()=>{
    const draw=()=>map.getSource<GeoJSONSource>('history')?.setData({type:'FeatureCollection',
      features:geometry?.type==='LineString'?[{type:'Feature',properties:{repaired},geometry}]:[]})
    draw()
    map.on('style.load',draw)
    return ()=>{map.off('style.load',draw)}
  },[map,geometry,repaired,day])
  useEffect(()=>{
    if(!geometry || !hit)return
    const location=geometry.type==='Point'?geometry.coordinates:hit.entrance
    const el=marker.getElement()
    marker.setLngLat(location).addTo(map)
    const frame=map.getContainer()
    const place=()=>{
      const p=map.project(location), box=frame.getBoundingClientRect()
      const left=box.left+p.x-el.offsetWidth/2,top=box.top+p.y-el.offsetHeight-26
      const overlap=Array.from(frame.parentElement!.querySelectorAll('.telemetry,.history-row,.curve-pin,.sign-pin,.vehicle-icon,.map-tools,.map-credit')).some(other=>{
        const b=other.getBoundingClientRect()
        return left<b.right && left+el.offsetWidth>b.left && top<b.bottom && top+el.offsetHeight>b.top
      })
      el.style.visibility=overlap || top<box.top || left<box.left || left+el.offsetWidth>box.right?'hidden':'visible'
    }
    place()
    map.on('render',place)
    return ()=>{map.off('render',place);marker.remove()}
  },[map,marker,geometry,hit])
  if(!geometry || !record)return null
  return createPortal(<span className="history-pin" data-repaired={repaired} title={record.name+' · '+record.authority}>
    <History size={15}/>{repaired?'Rectified':geometry.type==='Point'?'Point':'Section'}
  </span>,marker.getElement())
}
