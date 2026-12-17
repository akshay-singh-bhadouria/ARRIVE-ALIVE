import type { FeatureCollection, LineString } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import type { DrivingRoute } from './provider'

export function routeData(routes: DrivingRoute[], selected: number): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: routes.map(({coordinates}, index) => ({
      type: 'Feature',
      properties: {index, active: index === selected},
      geometry: {type: 'LineString', coordinates},
    })),
  }
}

export function routeLayers(day: boolean): LayerSpecification[] {
  const layers: LayerSpecification[] = []
  for (const active of [false, true]) {
    for (const casing of [true, false]) {
      const width = (active ? 6 : 4) + (casing ? 3 : 0)
      layers.push({
        id: (active ? 'chosen' : 'alternative') + (casing ? '-edge' : '-line'),
        type: 'line', source: 'driving',
        filter: ['==', ['get','active'], active],
        layout: {'line-cap':'round','line-join':'round'},
        paint: {
          'line-color': casing ? (day ? '#ffffff' : '#101512') :
            active ? (day ? '#176540' : '#b8ee65') : (day ? '#667792' : '#93a8c8'),
          'line-width': ['interpolate',['linear'],['zoom'],6,width * 0.8,13,width,18,width * 1.6],
        },
      })
    }
  }
  return layers
}
