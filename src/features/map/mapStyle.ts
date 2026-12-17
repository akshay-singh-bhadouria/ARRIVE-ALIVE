import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { provider } from './mapConfig'
import { routeData, routeLayers } from '../routing/routeLayers'

const name: ExpressionSpecification = ['coalesce', ['get', 'name_en'], ['get', 'name'], '']
const font = ['DM Sans Variable', 'Arial']
const source = 'geography'

export function mapStyle(day: boolean, data = routeData([], 0), road: GeoJSON.FeatureCollection = {type:'FeatureCollection',features:[]}): StyleSpecification {
  const ground = day ? '#e9ece6' : '#161c1e'
  const water = day ? '#9ecedf' : '#214458'
  const label = day ? '#253336' : '#f1f4ef'
  const minor = day ? '#495958' : '#c5d0ce'
  const halo = day ? '#f8faf5' : '#111719'
  const layers: LayerSpecification[] = [
    { id: 'ground', type: 'background', paint: { 'background-color': ground } },
    {
      id: 'land', type: 'fill', source, 'source-layer': 'land',
      paint: { 'fill-color': ['match', ['get', 'kind'],
        ['forest', 'wood', 'park', 'grass', 'meadow', 'recreation_ground'], day ? '#c5dfba' : '#21362e',
        ['industrial', 'railway', 'commercial'], day ? '#dcdedb' : '#303539',
        ['residential', 'retail'], day ? '#f4f3ee' : '#262e32', ground] },
    },
    { id: 'buildings', type: 'fill', source, 'source-layer': 'buildings', minzoom: 14,
      paint: { 'fill-color': day ? '#dadbd6' : '#384043' } },
    ...['ocean', 'water_polygons'].map(id => ({
      id, type: 'fill' as const, source, 'source-layer': id, paint: { 'fill-color': water },
    })),
    { id: 'rivers', type: 'line', source, 'source-layer': 'water_lines',
      paint: { 'line-color': water, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 15, 5] } },
  ]

  const roads = [
    { id: 'paths', kinds: ['path','footway','cycleway','track','steps'], width: 0.35, min: 14, color: day ? '#bdc4bc' : '#50595a' },
    { id: 'local', kinds: ['service','residential','unclassified','living_street','road'], width: 0.7, min: 11, color: day ? '#fff' : '#465155' },
    { id: 'connector', kinds: ['tertiary'], width: 1.1, min: 9, color: day ? '#fff' : '#667479' },
    { id: 'secondary', kinds: ['secondary'], width: 1.6, min: 7, color: day ? '#fff' : '#849195' },
    { id: 'primary', kinds: ['primary'], width: 2, min: 5, color: day ? '#f2bf71' : '#b9a37d' },
    { id: 'highway', kinds: ['trunk','motorway'], width: 2.7, min: 4, color: day ? '#e99343' : '#e4ad61' },
  ]
  for (const { id, kinds, width, min, color } of roads) {
    for (const casing of [true, false]) {
      const edge = casing ? 1.6 : 0
      layers.push({
        id: casing ? id + '-edge' : id, type: 'line', source, 'source-layer': 'streets', minzoom: min,
        filter: ['in', ['get', 'kind'], ['literal', kinds]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': casing ? (day ? '#c8cec8' : '#181e21') : color,
          'line-width': ['interpolate', ['exponential', 1.3], ['zoom'],
            5, width * 0.25, 11, width + edge, 15, width * 3.6 + edge, 19, width * 14 + edge],
        },
      })
    }
  }

  layers.push({ id:'matched-road', type:'line', source:'current-road', minzoom:12,
    layout:{'line-cap':'round'}, paint:{'line-color':day ? '#006d86' : '#82dcf0',
      'line-opacity':0.42,'line-width':14,'line-dasharray':[0.4,0.6]} })
  layers.push(...routeLayers(day))
  layers.push({id:'planned-road-line',type:'line',source:'planned-road',
    paint:{'line-color':day?'#99570c':'#ffbf60','line-width':3,'line-dasharray':[1,1.5]}})
  layers.push({id:'planned-animal-line',type:'line',source:'planned-crossing',
    paint:{'line-offset':-4,'line-color':day?'#8a4920':'#ff9753','line-width':3,'line-dasharray':[3,1]}})
  layers.push({id:'historical-sections',type:'line',source:'history',
    paint:{'line-offset':-7,'line-width':4,'line-dasharray':[2,1.5],
      'line-color':['case',['==',['get','repaired'],true],'#899593',day?'#ae4649':'#e17b78']}})
  layers.push({id:'unlit-route',type:'line',source:'lighting',
    layout:{'line-join':'round'},paint:{'line-color':day?'#bc6609':'#ffba4d','line-width':4,
      'line-dasharray':[2,1.6],'line-offset':7}})
  layers.push({id:'curve-line',type:'line',source:'curve',layout:{'line-cap':'round','line-join':'round'},
    paint:{'line-color':day?'#d17a08':'#e8aa46','line-width':['case',['==',['get','urgent'],true],9,7]}})
  layers.push({
    id: 'street-names', source, type: 'symbol', 'source-layer': 'street_labels',
    filter: ['!=', ['get', 'kind'], 'rail'],
    layout: {
      'symbol-placement': 'line', 'symbol-spacing': 320, 'text-font': font,
      'text-field': ['coalesce', ['get', 'ref'], name], 'text-size': 12,
    },
    paint: { 'text-color': minor, 'text-halo-color': halo, 'text-halo-width': 1.6 },
  })
  for (const [kind, min, size] of [
    ['locality', 13, 12], ['suburb', 12, 13], ['village', 10, 13],
    ['town', 7, 15], ['city', 4, 20], ['state', 3, 16], ['country', 0, 18],
  ] as const) {
    layers.push({
      id: kind, source, type: 'symbol', 'source-layer': 'place_labels', minzoom: min,
      maxzoom: kind === 'country' ? 6 : kind === 'state' ? 8 : 24,
      filter: ['==', ['get', 'kind'], kind],
      layout: {
        'text-field': name, 'text-font': font, 'text-size': size,
        'text-padding': size < 15 ? 14 : 6, 'text-letter-spacing': 0.03,
      },
      paint: { 'text-color': size < 15 ? minor : label, 'text-halo-color': halo, 'text-halo-width': 2 },
    })
  }
  return {
    version: 8,
    sources: {
      [source]: { type: 'vector', tiles: [provider.tiles], maxzoom: provider.maxzoom },
      driving: { type: 'geojson', data },
        curve: {type:'geojson',data:{type:'FeatureCollection',features:[]}},
        lighting:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
        history:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
        'planned-road':{type:'geojson',data:{type:'FeatureCollection',features:[]}},
        'planned-crossing':{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      'current-road': {type:'geojson', data:road},
    },
    layers,
  }
}
