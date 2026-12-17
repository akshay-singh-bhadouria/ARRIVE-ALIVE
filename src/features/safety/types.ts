export type Point = [number, number]
export type RoadNode = { id:number; tags?:Record<string,string>; endpoint:boolean }
export type Road = { id: number; tags: Record<string, string>; geometry: Point[]; nodes?:RoadNode[] }
export type Direction = 'forward' | 'backward' | null
export type Match = {
  road: Road
  direction: Direction
  confidence: 'high' | 'moderate'
  segment: Point[]
}
export type Limit = { kmh: number | null; reason: 'mapped' | 'missing' | 'uncertain' }
export type WarningKind = 'unavailable' | 'below' | 'approaching' | 'above' | 'significant'
export type WarningEvent = {
  type: WarningKind
  currentKmh: number | null
  limitKmh: number | null
  excessKmh: number | null
  roadId: number | null
  confidence: Match['confidence'] | 'unconfirmed'
  timestamp: number | null
}
