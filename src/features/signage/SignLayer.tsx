import {useEffect,useMemo} from 'react'
import {createPortal} from 'react-dom'
import {Marker,type Map} from 'maplibre-gl'
import {SignIcon} from './SignIcon'
import type {Sign} from './engine'

export function SignLayer({map,item}:{map:Map;item:Sign}){
  const marker=useMemo(()=>new Marker({element:document.createElement('div'),anchor:'bottom',offset:[0,-12]}),[])
  const [x,y]=item.point
  useEffect(()=>{
    marker.setLngLat([x,y]).addTo(map)
    const el=marker.getElement()
    const frame=map.getContainer()
    const place=()=>{
      const pos=map.project([x,y]), bounds=frame.getBoundingClientRect()
      const left=bounds.left+pos.x-el.offsetWidth/2, right=left+el.offsetWidth
      const bottom=bounds.top+pos.y-12, top=bottom-el.offsetHeight
      const overlaps=Array.from(frame.parentElement!.querySelectorAll('.telemetry,.curve-pin,.vehicle-icon,.map-tools,.map-credit')).some(other=>{
        const b=other.getBoundingClientRect()
        return left<b.right && right>b.left && bottom>b.top && top<b.bottom
      })
      el.style.visibility=overlaps || left<bounds.left || right>bounds.right || top<bounds.top || bottom>bounds.bottom?'hidden':'visible'
    }
    const observer=new ResizeObserver(place)
    observer.observe(el)
    map.on('render',place)
    place()
    return ()=>{observer.disconnect();map.off('render',place);marker.remove()}
  },[marker,map,x,y])
  return createPortal(<span className="sign-pin" data-active={item.active} title={item.source}>
    <SignIcon item={item}/><span>{Math.round(item.metres)} m</span>
  </span>,marker.getElement())
}
