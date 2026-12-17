import type { Evidence,Kind } from './tags'

const red='#cc2429'
function Symbol({kind}:{kind:Kind}){
  switch(kind){
    case 'hump':case 'calming':return <path d="M16 46h5q11-22 22 0h5v3H16Z"/>
    case 'junction':return <path d="M29 24h6v9h8v6h-8v11h-6V39h-8v-6h8Z"/>
    case 'bend':return <path d="M25 50V39q0-9 9-9h2v-6l8 9-8 9v-6h-2q-3 0-3 4v10Z"/>
    case 'crossing':case 'school':return <g>
      <circle cx="33" cy="26" r="3.5"/>
      <path d="m24 37 7-6 7 6 4 1m-11-6-2 9-6 7m6-7 8 7" fill="none" stroke="currentColor" strokeWidth="3.5"/>
      {kind==='school'?<><circle cx="41" cy="35" r="2.5"/><path d="M39 38h4l3 10h-8Z"/></>:<path d="M17 50h30v2H17Z"/>}
    </g>
    case 'rail':return <path d="M19 39h26v4H19zm4-7h4v17h-4zm7-6h4v23h-4zm7 6h4v17h-4Z"/>
    case 'signals':return <g><rect x="26" y="21" width="12" height="29" rx="3"/>
      {['#ff3636','#ffbd37','#62d571'].map((c,i)=><circle key={i} cx="32" cy={27+i*8} r="3" fill={c}/>)}</g>
    case 'narrow':case 'narrow_bridge':return <path d={kind==='narrow'?'M21 49 28 34V27m15 22-7-15V27':'M21 49l7-8V31l-3-4m18 22-7-8V31l3-4'}
      fill="none" stroke="currentColor" strokeWidth="4"/>
    default:return null
  }
}

export function SignIcon({item}:{item:Evidence}){
  const {kind,limit}=item
  const regulatory=['speed','no_left_turn','no_right_turn'].includes(kind)
  return <svg className="road-symbol" viewBox="0 0 64 64" aria-hidden="true" color="#111" fill="currentColor">
    {kind==='stop'?<><path d="M20 3h24l17 17v24L44 61H20L3 44V20Z" fill={red} stroke="white" strokeWidth="3"/>
      <text x="32" y="39" fontSize="18" fontWeight="900" textAnchor="middle" fill="white">STOP</text></>:
    kind==='give_way'?<path d="M5 8h54L32 56Z" stroke={red} strokeWidth="7" strokeLinejoin="round" fill="white"/>:
    kind==='no_entry'?<><circle cx="32" cy="32" r="30" fill={red} stroke="white" strokeWidth="2"/><path fill="white" d="M10 26h44v12H10Z"/></>:
    kind==='bridge'||kind==='lower'?<><rect x="2" y="2" width="60" height="60" rx="7" fill={kind==='bridge'?'#165898':'#292316'} stroke="white" strokeWidth="3"/>
      {kind==='bridge'?<path fill="white" d="M9 24h46v6H9zm5 8h6v15h-6zm30 0h6v15h-6zM8 52q12-8 24 0t24 0v4H8Z"/>:
      <text x="32" y="41" fontSize="23" fill="#ffd284" textAnchor="middle" fontWeight="800">↓{limit}</text>}</>:
    regulatory?<><circle cx="32" cy="32" r="27" fill="white" stroke={red} strokeWidth="7"/>
      {kind==='speed'?<text x="32" y="41" textAnchor="middle" fontWeight="900" fontSize={Number.isInteger(limit)?String(limit).length>2?21:26:16}>{Number(limit!.toFixed(1))}</text>:
        <><path transform={kind==='no_right_turn'?'translate(64 0) scale(-1 1)':undefined} d="M36 49V31H26v7L15 27l11-11v8h17v25Z"/>
          <path d="M13 13l38 38" stroke={red} strokeWidth="6"/></>}</>:
    <><path d="M32 5 61 57H3Z" fill="white" stroke={red} strokeLinejoin="round" strokeWidth="5"/><Symbol kind={kind}/></>}
  </svg>
}
