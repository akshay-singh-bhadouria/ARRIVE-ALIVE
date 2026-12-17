// Coordinates are [longitude, latitude]. Tile replacements must use Shortbread v1.
export const initialView = {
  center: [79.933, 23.169] as [number, number],
  zoom: 11.1,
  bearing: 0,
  pitch: 0,
}

export const provider = {
  tiles: import.meta.env.VITE_MAP_TILES || 'https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt',
  maxzoom: 14,
  credit: import.meta.env.VITE_TILE_CREDIT as string | undefined,
  creditUrl: import.meta.env.VITE_TILE_CREDIT_URL as string | undefined,
}
