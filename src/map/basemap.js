// 바탕 지도: 멀리서는 위성사진 지구본, 확대하면 OpenFreeMap liberty 벡터 지도.
// 대한민국을 크게 확대하면(인증키가 있을 때) 브이월드 지도로 바뀐다.
// 프로젝트의 데이터와 무관하므로 다른 지도 프로젝트에 그대로 가져다 쓸 수 있다.
//   new Map({ style: STYLE_URL, ... }) → 'style.load'에서 setupBasemap(map)
//   → 자기 레이어는 map.addLayer(layer, OVERLAY_ANCHOR)로 위성사진 위에 얹는다

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
// 이 레이어 앞에 넣으면 위성사진·도로 위, 건물·글자 아래에 놓인다
export const OVERLAY_ANCHOR = 'building'

// 위성사진: Esri World Imagery (키 없이 쓴다)
const SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const SATELLITE_FULL = 6.5 // 이 배율까지는 위성사진만 보인다
const SATELLITE_GONE = 9 // 여기서 완전히 사라지고 벡터 지도만 남는다

// 장소 이름(학교·역·병원 등)이 보이기 시작하는 배율. 스타일 기본값보다 한 단계씩 일찍 켠다
const POI_ZOOM = { poi_r1: 14, poi_r7: 15, poi_r20: 16 }
const BUILDING_ZOOM = 14 // 3D 건물이 솟기 시작하는 기본 배율

// 브이월드(VWorld): 대한민국을 크게 확대했을 때만 얹는 국내 지도. 인증키가 없으면 쓰지 않는다
const VWORLD_KEY = import.meta.env?.VITE_VWORLD_KEY?.trim()
const VWORLD_LAYER = 'Base' // 어두운 지도는 'midnight'
const VWORLD_BOUNDS = [124.5, 33.0, 131.0, 38.7] // 남한 범위 [서, 남, 동, 북]. 밖에서는 타일을 요청하지 않는다
const VWORLD_ZOOM = 12 // 이 배율부터 보인다. 지구본·국가 단위 화면은 기존 지도 그대로다
const VWORLD_FADE = 0.6 // 이만큼 더 확대하는 동안 서서히 나타난다

const isColor = (value) => typeof value === 'string'
// 위성사진 위에서는 far, 벡터 지도 위에서는 near 색
const swap = (far, near) => ['interpolate', ['linear'], ['zoom'], 7.6, far, 7.9, near] // 중간 회색이 오래 보이지 않게 짧게 바꾼다

function addSatellite(map) {
  map.addSource('satellite', {
    type: 'raster',
    tiles: [SATELLITE_TILES],
    tileSize: 256,
    maxzoom: SATELLITE_GONE,
    attribution:
      '<a href="https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9" target="_blank">위성사진 © Esri</a>, Maxar, Earthstar Geographics',
  })
  map.addLayer(
    {
      id: 'satellite',
      type: 'raster',
      source: 'satellite',
      maxzoom: SATELLITE_GONE, // 확대한 뒤에는 타일을 아예 요청하지 않는다
      paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], SATELLITE_FULL, 1, SATELLITE_GONE, 0],
        'raster-fade-duration': 150,
      },
    },
    OVERLAY_ANCHOR,
  )
}

// 브이월드 타일에는 도로·건물·이름이 모두 그려져 있다. 바탕 지도의 맨 위에 불투명하게 얹어,
// 그 구간에서는 기존 지도의 장소·교통 이름과 3D 건물이 함께 가려져 글자가 겹치지 않는다.
// 이 뒤에 더하는 분쟁 지점(원·고리·이름)은 그 위에 그려진다.
function addVWorld(map) {
  if (!VWORLD_KEY) return
  map.addSource('vworld', {
    type: 'raster',
    tiles: [`https://api.vworld.kr/req/wmts/1.0.0/${VWORLD_KEY}/${VWORLD_LAYER}/{z}/{y}/{x}.png`],
    tileSize: 256,
    bounds: VWORLD_BOUNDS,
    minzoom: 6,
    maxzoom: 19,
    attribution: '<a href="https://www.vworld.kr" target="_blank">국내 지도 © 브이월드(국토교통부)</a>',
  })
  map.addLayer({
    id: 'vworld',
    type: 'raster',
    source: 'vworld',
    minzoom: VWORLD_ZOOM, // 그 전에는 타일을 아예 요청하지 않는다
    paint: {
      'raster-opacity': ['interpolate', ['linear'], ['zoom'], VWORLD_ZOOM, 0, VWORLD_ZOOM + VWORLD_FADE, 1],
      'raster-fade-duration': 150,
    },
  })
}

// 웹 메르카토르 위성사진은 위도 ±85.05°에서 끝나, 지구본에서는 마지막 줄의 픽셀이 극점까지 부채꼴로 늘어난다.
// 그 부분을 극지방 색으로 덮는다.
const MERCATOR_EDGE = 85.0511

// 남극 설원: 대륙 안쪽이라 흰색 하나로 넓게 덮어도 티가 나지 않는다.
// 가장자리가 선으로 보이지 않게 옅은 띠를 여러 겹 쌓는다 (안쪽일수록 겹쳐서 진해진다)
const SOUTH_COLOR = '#f3f6f9'
const SOUTH_BANDS = [80.5, 81.5, 82.5, 83.5, 84.3]
const SOUTH_ALPHA = 0.47

// 북극해: 단색으로 덮으면 원반이 보인다. 위성사진이 끝나는 줄(북위 85°)의 색을 경도 5°마다 뽑아 둔 것으로,
// 둘레의 색을 그대로 이어받아 극점까지 부드럽게 채운다. 서경 180°에서 시작해 동쪽으로 돈다
const NORTH_RING =
  '1c606f 1b5d6d 1b5e6e 195a6b 1a5d6d 175969 185a6a 185a6a 1b5d6d 1a5b6b 165564 164f5c 1b5c6c 1c5e6c 206573 1b5d6c 1b5e6e 1a5c6c 195b6b 1b5e6e 216977 256d7b 286f7d 266c7a 226673 155160 135365 145567 185a6a 206473 206574 1f6472 18525f 023a4c 023e4f 023c4e 094354 043446 094254 023648 013b4d 013c4f 014052 004153 004053 004154 004255 004257 004255 004355 004457 004457 004457 024557 024457 003f52 013e51 014154 013b4f 003a4e 013b4f 003a4e 013c50 013e51 094556 1c606f 1c5e6b 105062 0a485a 0c495b 0f4b5d 165768'
    .split(' ')
    .map((hex) => [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)))
const NORTH_STEP = 1.25 // 조각 하나의 경도 폭. 작을수록 조각 사이의 결이 보이지 않는다
const NORTH_FROM = 85 // 위성 타일이 끝나는 곳 바로 안쪽. 그린란드 북단(약 83.6°)과는 멀다

// 둘레의 한 지점(경도)에서의 색: 뽑아 둔 색을 조금 뭉갠 뒤 사이를 잇는다
function northColor(lng) {
  const count = NORTH_RING.length
  const smooth = (index) =>
    [0, 1, 2].map((channel) =>
      [-2, -1, 0, 1, 2].reduce(
        (sum, offset) => sum + NORTH_RING[(index + offset + count) % count][channel] * (3 - Math.abs(offset)),
        0,
      ) / 9,
    )
  const position = ((lng + 180) / 360) * count - 0.5 // 각 색은 5° 구간의 가운데 값이다
  const index = Math.floor(position)
  const from = smooth((index + count) % count)
  const to = smooth((index + 1) % count)
  const mix = position - index
  return `rgb(${from.map((value, channel) => Math.round(value + (to[channel] - value) * mix)).join(',')})`
}

const band = (west, east, south, north, properties) => ({
  type: 'Feature',
  properties,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  },
})

function addPolarCaps(map) {
  const features = SOUTH_BANDS.map((lat) =>
    band(-180, 180, -MERCATOR_EDGE, -lat, { color: SOUTH_COLOR, alpha: SOUTH_ALPHA }),
  )
  for (let west = -180; west < 180; west += NORTH_STEP) {
    const color = northColor(west + NORTH_STEP / 2)
    features.push(band(west, west + NORTH_STEP, NORTH_FROM, MERCATOR_EDGE, { color, alpha: 1 }))
  }
  map.addSource('polar-caps', { type: 'geojson', data: { type: 'FeatureCollection', features } })
  map.addLayer(
    {
      id: 'polar-caps',
      type: 'fill',
      source: 'polar-caps',
      maxzoom: SATELLITE_GONE,
      paint: {
        'fill-color': ['to-color', ['get', 'color']],
        'fill-antialias': false,
        // 위성사진과 함께 사라진다
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], SATELLITE_FULL, ['get', 'alpha'], SATELLITE_GONE, 0],
      },
    },
    OVERLAY_ANCHOR,
  )
}

// 위성사진 위에 놓이는 낮은 배율에서는 밝은 글자 + 어두운 후광, 확대하면 스타일의 원래 색
function contrastOnSatellite(map, layer) {
  if (layer.type === 'line' && layer.id.startsWith('boundary')) {
    const color = map.getPaintProperty(layer.id, 'line-color')
    map.setPaintProperty(layer.id, 'line-color', swap('#ffffff', isColor(color) ? color : '#9e9cab'))
    return
  }
  if (layer.type !== 'symbol' || !layer.layout?.['text-field'] || (layer.minzoom ?? 0) >= SATELLITE_GONE) return
  const color = map.getPaintProperty(layer.id, 'text-color')
  const halo = map.getPaintProperty(layer.id, 'text-halo-color')
  map.setPaintProperty(layer.id, 'text-color', swap('#ffffff', isColor(color) ? color : '#1e293b'))
  map.setPaintProperty(layer.id, 'text-halo-color', swap('#0b1220', isColor(halo) ? halo : '#ffffff'))
  map.setPaintProperty(layer.id, 'text-halo-width', 1.6)
}

// 글자를 한글로 바꾸고 장소 이름을 일찍 켠다. 지도 색은 건드리지 않는다
function localize(map, layer) {
  if (layer.type !== 'symbol' || !layer.layout?.['text-field']) return
  // 도로 번호 표지는 그대로 둔다
  if (!layer.id.includes('shield')) {
    map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:ko'], ['get', 'name']])
  }
  if (POI_ZOOM[layer.id]) map.setLayerZoomRange(layer.id, POI_ZOOM[layer.id], 24)
}

// 스타일에 들어 있는 3D 건물이 한 번에 튀어나오지 않고 서서히 솟게 한다
export function raiseBuildings(map, fromZoom = BUILDING_ZOOM) {
  if (!map.getLayer('building-3d')) return
  map.setLayerZoomRange('building-3d', fromZoom, 24)
  const rise = (property) => [
    'interpolate',
    ['linear'],
    ['zoom'],
    fromZoom,
    0,
    fromZoom + 1.2,
    ['coalesce', ['get', property], 0],
  ]
  map.setPaintProperty('building-3d', 'fill-extrusion-height', rise('render_height'))
  map.setPaintProperty('building-3d', 'fill-extrusion-base', rise('render_min_height'))
}

// 지구본 테두리의 푸른 대기권, 기울여 볼 때의 하늘과 옅은 안개
function addAtmosphere(map) {
  map.setProjection({ type: 'globe' })
  map.setSky({
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.8, 5.5, 0], // 지구본 테두리가 화면 밖인 배율에서는 그리지 않는다
    'sky-color': '#8ec5f5',
    'horizon-color': '#e6f1fb',
    'sky-horizon-blend': 0.6,
    'fog-color': '#eef4fa',
    'horizon-fog-blend': 0.6,
    'fog-ground-blend': 0.85,
  })
}

/** 스타일이 준비된 직후 한 번 부른다. */
export function setupBasemap(map) {
  addAtmosphere(map)
  for (const layer of map.getStyle().layers) {
    localize(map, layer)
    contrastOnSatellite(map, layer)
  }
  raiseBuildings(map)
  addSatellite(map)
  addPolarCaps(map) // 위성사진 바로 위. 나중에 얹는 분쟁 레이어보다는 아래
  addVWorld(map)
}
