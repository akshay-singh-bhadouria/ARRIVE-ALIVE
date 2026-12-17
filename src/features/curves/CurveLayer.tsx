import { useEffect,useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Marker,type Map,type GeoJSONSource } from 'maplibre-gl'
import { CornerUpLeft,CornerUpRight,Shuffle } from 'lucide-react'
import type { Forecast } from './predict'

export function CurveLayer({map,curve,day}:{map:Map;curve:Forecast;day:boolean}) {
  const h=curve.hazard, bend=h?.bend, urgent=curve.state==='urgent'
  const marker=useMemo(()=>new Marker({element:document.createElement('div'),anchor:'bottom',offset:[0,-8]}),[])
  useEffect(()=>{
    const draw=()=>map.getSource<GeoJSONSource>('curve')?.setData({type:'FeatureCollection',features:bend ? [
      {type:'Feature',properties:{urgent},geometry:{type:'LineString',coordinates:bend.line}},
    ]:[]})
    draw()
    map.on('style.load',draw)
    return ()=>{map.off('style.load',draw)}
  },[bend,map,urgent,day])
  const show=!!h && !h.inside
  useEffect(()=>{
    if (!show || !bend) return
    marker.setLngLat(bend.line[0]).addTo(map)
    const element=marker.getElement()
    const container=map.getContainer()
    const panel=container.parentElement?.querySelector('.telemetry')
    // Slide the label to the left of the entrance when the bottom panel is close.
    // Drop the label if the entrance itself is obscured. Never move the actual line.
    const place=()=>{
      const {x,y}=map.project(bend.line[0])
      const frame=container.getBoundingClientRect()
      const rect=panel?.getBoundingClientRect()
      const width=element.offsetWidth
      const right=rect && y>rect.top-frame.top ? rect.left-frame.left-5 : frame.width-4
      const shift=Math.min(right-x-width/2,Math.max(0,width/2+4-x))
      element.style.visibility=x<0 || x>right+12 || y<element.offsetHeight+8 || y>frame.height ? 'hidden':'visible'
      element.style.translate=shift+'px 0'
    }
    place()
    map.on('move',place)
    const observer=new ResizeObserver(place)
    observer.observe(element)
    if (panel) observer.observe(panel)
    return ()=>{map.off('move',place);observer.disconnect();marker.remove()}
  },[marker,show,bend,map])
  if (!h || !show) return null
  const Icon=h.bend.group ? Shuffle : h.bend.turn<0 ? CornerUpLeft : CornerUpRight
  return createPortal(<span className="curve-pin" data-urgent={urgent}>
    <Icon size={15}/> {Math.round(h.metres)} m
  </span>,marker.getElement())
}
