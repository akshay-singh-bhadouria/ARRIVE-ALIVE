import {useEffect,useMemo,useState} from 'react'
import type {Map,GeoJSONSource} from 'maplibre-gl'
import {History} from 'lucide-react'
import {Pin} from '../hazards/HazardLayer'
import {HazardIcon} from '../hazards/Icons'
import {SignIcon} from '../signage/SignIcon'
import {previewData,type Preview,type Pin as Item} from './preview'

export function PreviewLayer({map,preview,day}:{map:Map;preview:Preview;day:boolean}){
  const data=useMemo(()=>previewData(preview,Date.now()),[preview])
  const [visible,setVisible]=useState<Item[]>([])
  useEffect(()=>{
    const draw=()=>{
      for(const [source,lines] of Object.entries(data.lines)){
        map.getSource<GeoJSONSource>(source)?.setData({type:'FeatureCollection',features:lines.map(coordinates=>({
          type:'Feature',geometry:{type:'LineString',coordinates},properties:{urgent:false,repaired:false}
        }))})
      }
    }
    function arrange(){
      const placed:{x:number;y:number}[]=[],next:Item[]=[]
      const {clientWidth:w,clientHeight:h}=map.getContainer()
      for(const pin of data.pins){
        const {x,y}=map.project(pin.point)
        if(x<16||y<32||x>w-16||y>h||placed.some(p=>Math.abs(x-p.x)<34&&Math.abs(y-p.y)<34))continue
        placed.push({x,y})
        next.push(pin)
        if(next.length===48)break
      }
      setVisible(next)
    }
    draw()
    arrange()
    map.on('style.load',draw)
    map.on('moveend',arrange)
    map.on('resize',arrange)
    return ()=>{
      map.off('style.load',draw)
      map.off('moveend',arrange)
      map.off('resize',arrange)
      for(const source of Object.keys(data.lines))
        map.getSource<GeoJSONSource>(source)?.setData({type:'FeatureCollection',features:[]})
    }
  },[data,map,day])
  return visible.map(p=><Pin map={map} key={p.point.join(',')} lon={p.point[0]} lat={p.point[1]}>
    <span className="plan-icon" role="img" aria-label={p.label} title={p.label}>
      {p.category?<HazardIcon category={p.category}/>:p.sign?<SignIcon item={p.sign}/>:<History size={20}/>}
    </span>
  </Pin>)
}

