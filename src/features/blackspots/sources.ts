// Review is independent of file contents. Add a digest only after checking
// publication, reuse rights, designation, geographic accuracy and OSM bindings.
export type Review={
  sha256:string; authority:string; sourceUrl:string; version:string; license:string
  definition:string; verifiedOn:string; coveredWays:number[]
}
export const reviewed:Review[]=[]
