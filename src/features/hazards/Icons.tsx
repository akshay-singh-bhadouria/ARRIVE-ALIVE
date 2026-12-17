import type {Category} from './model'
const paths:Record<Category,string>={
  pothole:'M3 5h18M2 13h5l3 4h4l3-4h5M9 10l2-2 3 2',
  damage:'M7 3 3 21M17 3l4 18M13 3l-3 6 5 2-5 4 2 6',
  animal:'M4 18v-7l2-2h9l2-5 4 2v4h-3l-2 4v5m-8 0v-5h8M4 11 2 7m16-2V2',
  pedestrians:'M13 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 13l5-5 4 1 2 4h4M12 9l-2 6-5 6m5-6 5 2 2 4',
  tree:'M2 20h20M4 17l13-8m-6 4-1-5m4 3 5 3m-7-7q1-6 6-3 6 1 3 6',
  water:'M2 13q3-3 5 0t5 0 5 0 5 0M2 18q3-3 5 0t5 0 5 0 5 0M12 2q-6 7 0 7t0-7Z',
  obstruction:'M3 7h18v8H3zM6 15v5m12-5v5M3 13l5-6m0 8 6-8m0 8 6-8',
  work:'M3 21h18M6 20 10 4h4l4 16M9 10h6M7 16h10',
  accident:'M4 20v-6h16v6M6 14l2-4h8l2 4M7 17h2m6 0h2M12 2v4M4 4l3 3m13-3-3 3',
  fog:'M2 10h15M6 14h16M2 18h12M6 6h14M18 18h3',
  gravel:'M2 19h20M3 15l3-5 4 5ZM13 15l2-4 5 4ZM10 8l2-4 3 4Z',
  closure:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 12h12',
  other:'M12 3 2 21h20ZM12 9v5m0 3v.2',
}
export function HazardIcon({category}:{category:Category}){
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={paths[category]}/></svg>
}
