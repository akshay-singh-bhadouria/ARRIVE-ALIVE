import {useEffect} from 'react'
import type {Map,GeoJSONSource} from 'maplibre-gl'
import type {Night} from './useNight'

export function LightingLayer({map,night}:{map:Map;night:Night}){
  const {day,lines,prefs}=night
  useEffect(()=>{
    const draw=()=>map.getSource<GeoJSONSource>('lighting')?.setData({
      type:'FeatureCollection',
      features:prefs.overlay?lines.map(coordinates=>({type:'Feature',properties:{},
        geometry:{type:'LineString',coordinates}})):[],
    })
    draw()
    map.on('style.load',draw)
    return ()=>{map.off('style.load',draw)}
  },[map,day,lines,prefs.overlay])
  return null
}
