// 분쟁 국가 영역 색칠, 분쟁 이름 라벨, 확대하면 보이는 타격·사건 지점.
// 국가 경계는 Natural Earth 110m (world-atlas)이며 번들에 포함돼 네트워크 요청이 없다.
// 확대해서 자주 보는 대만·대한민국·북한만 Natural Earth 10m 경계로 그린다 (detailedBorders.json).
// 그 안의 울릉도·독도 윤곽은 OpenStreetMap에서 왔다.
import { feature } from 'topojson-client'
import world from 'world-atlas/countries-110m.json'
import detailedBorders from './detailedBorders.json'
import { STATUS, eventKey, facilityKey } from '../data/conflicts.js'
import { OVERLAY_ANCHOR } from './basemap.js'

export const FILL_LAYER = 'conflict-fill'
const AREAS = 'conflict-areas'
const POINTS = 'conflict-points'
const STRIKES = 'conflict-strikes'
const ISLETS = 'islet-labels'
// 영역으로는 너무 작아 확대하기 전에는 보이지 않는 섬. 점과 이름으로 위치를 알린다
const ISLET_LABELS = [{ name: '독도', coordinates: [131.8673, 37.2411] }]
const ISLET_LABEL_ZOOM = 4.5 // 이보다 축소하면 한반도 지명들과 겹치므로 숨긴다
const ISLET_DOT_MAX_ZOOM = 11 // 이보다 확대하면 섬 모양이 보이므로 점은 뺀다
const EMPTY = { type: 'FeatureCollection', features: [] }
/** 눌러서 고를 수 있는 지점(사건·시설) 레이어 */
export const STRIKE_LAYERS = ['strike-pin', 'strike-radius']
const STRIKE_ZOOM = 5 // 타격 지점이 보이기 시작하는 배율
const STRIKE_LABEL_ZOOM = 7
// 피해 정도별 반경(px): [STRIKE_ZOOM에서, 10 배율에서]
const STRIKE_RADIUS = { high: [14, 44], medium: [10, 30], low: [7, 20] }
const DETAIL_ZOOM = 6 // 이보다 확대하면 분쟁 이름을 숨기고 세부 지점 이름만 남긴다
const NEAR_DEG = 0.25 // 강조 고리에 닿을 만큼 가까운 지점들은 같은 자리로 보고 이름을 하나만 띄운다
// 이름을 원 밖에 두기 위한 거리(em): 원 반경(px) / 글자 크기 + 여유
const outside = (radius, size) => Math.round((radius / size + 0.5) * 10) / 10
let strikeFeatures = [] // 지금 지도에 올라가 있는 지점들 (강조할 때 가까운 지점을 찾는다)

const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
const crosses = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
function crossing(a, b, c, d) {
  const t =
    ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) /
    ((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]))
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
}

// 단순화된 경계는 선이 스스로 교차하는 곳이 있어(예: 수단) 색이 줄무늬로 깨진다.
// 교차점에서 생기는 작은 고리를 잘라 내 단순한 고리로 만든다
function untangle(ring) {
  let points = ring.slice(0, -1) // 닫는 점은 빼고 다룬다
  for (let again = true; again; ) {
    again = false
    const n = points.length
    search: for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue // 이웃한 변
        const [a, b, c, d] = [points[i], points[i + 1], points[j], points[(j + 1) % n]]
        if (!crosses(a, b, c, d)) continue
        const at = crossing(a, b, c, d)
        const inner = points.slice(i + 1, j + 1) // 교차점 사이의 고리
        const outer = [...points.slice(0, i + 1), at, ...points.slice(j + 1)]
        points = inner.length + 1 >= outer.length ? [at, ...inner] : outer
        again = true
        break search
      }
    }
  }
  return [...points, points[0]]
}

function clean(geometry) {
  const fix = (polygon) => polygon.map(untangle)
  return geometry.type === 'Polygon'
    ? { ...geometry, coordinates: fix(geometry.coordinates) }
    : { ...geometry, coordinates: geometry.coordinates.map(fix) }
}

// ISO 숫자 코드 → 국가 경계
const countries = new Map(
  feature(world, world.objects.countries).features.map((country) => [
    country.id,
    { ...country, geometry: clean(country.geometry) },
  ]),
)

// 색칠할 때 쓰는 경계: 고해상도 경계가 있는 나라는 그것으로, 나머지는 110m 그대로.
// 고해상도 경계는 scripts/buildDetailedBorders.mjs가 만든 MultiPolygon이고 스스로 교차하지 않아 clean을 거치지 않는다.
// 지도를 맞추는 범위(boundsOf)는 먼 섬 때문에 화면이 달라지지 않게 계속 110m 경계로 잰다
const shapeOf = (code) => detailedBorders[code] ?? countries.get(code).geometry

const byStatus = (pick, scale = 1) => [
  'match',
  ['get', 'status'],
  ...Object.keys(STATUS).flatMap((status) => [status, pick(status) * scale]),
  0,
]
const COLOR = ['match', ['get', 'status'], ...Object.entries(STATUS).flatMap(([k, v]) => [k, v.color]), '#94a3b8']
const only = (id) => ['==', ['get', 'id'], id ?? '']
const onlyStrike = (key) => ['==', ['get', 'key'], key ?? '']

function eachPosition(geometry, visit) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  for (const polygon of polygons) for (const ring of polygon) ring.forEach(visit)
}

/** 분쟁에 딸린 국가들을 모두 감싸는 범위 [[서, 남], [동, 북]] */
export function boundsOf(conflict) {
  const box = [
    [180, 90],
    [-180, -90],
  ]
  for (const code of conflict.countryCodes) {
    const country = countries.get(code)
    if (!country) continue
    eachPosition(country.geometry, ([lng, lat]) => {
      box[0] = [Math.min(box[0][0], lng), Math.min(box[0][1], lat)]
      box[1] = [Math.max(box[1][0], lng), Math.max(box[1][1], lat)]
    })
  }
  return box[0][0] <= box[1][0] ? box : null
}

export function setupConflictLayers(map) {
  map.addSource(AREAS, { type: 'geojson', data: EMPTY })
  map.addSource(POINTS, { type: 'geojson', data: EMPTY })
  map.addSource(STRIKES, { type: 'geojson', data: EMPTY })

  // 위성사진 위, 건물·지명 아래에 깔아 질감과 글자가 그대로 보이게 한다
  map.addLayer(
    {
      id: FILL_LAYER,
      type: 'fill',
      source: AREAS,
      paint: {
        'fill-color': COLOR,
        // 도시까지 확대하면 지도가 먼저 읽히도록 옅게
        'fill-opacity': [
          'interpolate',
          ['linear'],
          ['zoom'],
          7,
          byStatus((status) => STATUS[status].opacity),
          11,
          byStatus((status) => STATUS[status].opacity, 0.35),
        ],
      },
    },
    OVERLAY_ANCHOR,
  )
  map.addLayer(
    {
      id: 'conflict-hover',
      type: 'fill',
      source: AREAS,
      filter: only(null),
      paint: { 'fill-color': COLOR, 'fill-opacity': 0.22 },
    },
    OVERLAY_ANCHOR,
  )
  map.addLayer(
    {
      id: 'conflict-line',
      type: 'line',
      source: AREAS,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': COLOR,
        'line-width': ['match', ['get', 'status'], 'ongoing', 2, 1.4],
        'line-opacity': 0.95,
      },
    },
    OVERLAY_ANCHOR,
  )
  map.addLayer(
    {
      id: 'conflict-selected',
      type: 'line',
      source: AREAS,
      filter: only(null),
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 1.6, 'line-gap-width': 2, 'line-opacity': 0.9 },
    },
    OVERLAY_ANCHOR,
  )

  // 타격·사건 지점: 피해 반경, 중심 핀, 이름. 확대했을 때만 보인다
  const radiusAt = (index) => [
    'match',
    ['get', 'severity'],
    ...Object.entries(STRIKE_RADIUS).flatMap(([severity, radius]) => [severity, radius[index]]),
    STRIKE_RADIUS.medium[index],
  ]
  // 임박·우려는 보라, 나머지는 빨강 계열
  const strikeColor = ['case', ['==', ['get', 'status'], 'imminent'], STATUS.imminent.color, STATUS.ongoing.color]
  map.addLayer({
    id: 'strike-radius',
    type: 'circle',
    source: STRIKES,
    minzoom: STRIKE_ZOOM,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], STRIKE_ZOOM, radiusAt(0), 10, radiusAt(1)],
      'circle-color': strikeColor,
      'circle-opacity': 0.22,
      'circle-stroke-color': strikeColor,
      'circle-stroke-width': 1.2,
      'circle-stroke-opacity': 0.7,
    },
  })
  map.addLayer({
    id: 'strike-pin',
    type: 'circle',
    source: STRIKES,
    minzoom: STRIKE_ZOOM,
    paint: {
      'circle-radius': 4,
      'circle-color': '#ffffff',
      'circle-stroke-color': COLOR,
      'circle-stroke-width': 2.2,
    },
  })
  // 독도처럼 작은 섬의 위치 점과 이름
  map.addSource(ISLETS, {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: ISLET_LABELS.map(({ name, coordinates }) => ({
        type: 'Feature',
        properties: { name },
        geometry: { type: 'Point', coordinates },
      })),
    },
  })
  map.addLayer({
    id: 'islet-dot',
    type: 'circle',
    source: ISLETS,
    minzoom: ISLET_LABEL_ZOOM,
    maxzoom: ISLET_DOT_MAX_ZOOM,
    paint: {
      'circle-radius': 2.5,
      'circle-color': '#ffffff',
      'circle-stroke-color': 'rgba(5, 9, 20, 0.9)',
      'circle-stroke-width': 1,
    },
  })
  map.addLayer({
    id: 'islet-label',
    type: 'symbol',
    source: ISLETS,
    minzoom: ISLET_LABEL_ZOOM,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], ISLET_LABEL_ZOOM, 11, 12, 14],
      'text-variable-anchor': ['top', 'bottom', 'left'],
      'text-radial-offset': ['interpolate', ['linear'], ['zoom'], ISLET_LABEL_ZOOM, 0.5, 14, 3],
      'text-padding': 2,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(5, 9, 20, 0.92)',
      'text-halo-width': 1.6,
    },
  })

  map.addLayer({
    id: 'strike-label',
    type: 'symbol',
    source: STRIKES,
    minzoom: STRIKE_LABEL_ZOOM,
    layout: {
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 12,
      // 이름은 원 안이 아니라 원 바로 아래(자리가 없으면 위)에 둔다. 겹치면 하나만 보인다
      'text-variable-anchor': ['top', 'bottom'],
      'text-radial-offset': [
        'interpolate', ['linear'], ['zoom'],
        STRIKE_ZOOM, ['match', ['get', 'severity'], ...Object.entries(STRIKE_RADIUS).flatMap(([k, r]) => [k, outside(r[0], 12)]), 1],
        10, ['match', ['get', 'severity'], ...Object.entries(STRIKE_RADIUS).flatMap(([k, r]) => [k, outside(r[1], 12)]), 3],
      ],
      'text-padding': 4,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(5, 9, 20, 0.92)',
      'text-halo-width': 1.6,
    },
  })

  // 브리핑에서 고른 사건: 흰 고리와 큰 이름으로 강조한다 (배율과 상관없이 보인다)
  map.addLayer({
    id: 'strike-active',
    type: 'circle',
    source: STRIKES,
    filter: onlyStrike(null),
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], STRIKE_ZOOM, 16, 10, 40],
      'circle-color': strikeColor,
      'circle-opacity': 0.28,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2.4,
    },
  })
  map.addLayer({
    id: 'strike-active-label',
    type: 'symbol',
    source: STRIKES,
    filter: onlyStrike(null),
    layout: {
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 14,
      'text-max-width': 14,
      'text-anchor': 'top',
      // 가장 큰 원(피해 반경·강조 고리) 바로 아래
      'text-offset': [
        'interpolate', ['linear'], ['zoom'],
        STRIKE_ZOOM, ['literal', [0, outside(16, 14)]],
        10, ['literal', [0, outside(44, 14)]],
      ],
      // 항상 보이고, 자리를 차지해서 겹치는 바탕 지도 지명과 다른 지점 이름을 밀어낸다
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(5, 9, 20, 0.95)',
      'text-halo-width': 2,
    },
  })

  // 강조 고리 위에 바탕 지도 지명이 얹히지 않게, 보이지 않는 글자로 고리 자리를 차지해 둔다
  map.addLayer({
    id: 'strike-active-guard',
    type: 'symbol',
    source: STRIKES,
    filter: onlyStrike(null),
    layout: {
      'text-field': 'OO',
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], STRIKE_ZOOM, 24, 10, 64],
      'text-allow-overlap': true,
    },
    paint: { 'text-opacity': 0 },
  })

  // 분쟁 이름: 맨 위 레이어라 자리가 겹치는 바탕 지도 지명은 이 이름에 밀려 숨는다.
  // 크게 확대하면 세부 지점 이름과 겹치지 않게 숨긴다
  map.addLayer({
    id: 'conflict-label',
    type: 'symbol',
    source: POINTS,
    maxzoom: DETAIL_ZOOM,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 1.5, 11, 5, 14],
      'text-variable-anchor': ['top', 'left', 'right', 'bottom'],
      'text-radial-offset': 0.9,
      'text-padding': 4,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(5, 9, 20, 0.92)',
      'text-halo-width': 1.8,
    },
  })
}

/** 타임라인 사건과 파괴된 시설 가운데 좌표가 있는 것을 모아 점으로 만든다 */
export function strikePoints(conflicts) {
  return {
    type: 'FeatureCollection',
    features: conflicts.flatMap(({ id, status, timeline = [], destroyedFacilities = [] }) => [
      ...destroyedFacilities
        .filter((facility) => facility.coords)
        .map((facility) => ({
          type: 'Feature',
          properties: { id, key: facilityKey(id, facility), status, severity: 'low', label: `${facility.name}${facility.isEstimated ? ' (추정 위치)' : ''}` },
          geometry: { type: 'Point', coordinates: facility.coords },
        })),
      ...timeline
        .filter((event) => event.coords)
        .map(({ coords, district, facility, title, date, isEstimated, severity = 'medium' }) => ({
          type: 'Feature',
          properties: {
            id,
            key: eventKey(id, { date, title }),
            status,
            severity,
            date,
            label: `${[district, facility].filter(Boolean).join(' · ') || title}${isEstimated ? ' (추정 위치)' : ''}`,
          },
          geometry: { type: 'Point', coordinates: coords },
        })),
    ]),
  }
}

/** 화면에 보일 분쟁 목록으로 색칠 영역, 라벨, 타격 지점을 바꾼다 */
export function setConflicts(map, conflicts) {
  map.getSource(AREAS).setData({
    type: 'FeatureCollection',
    features: conflicts.flatMap(({ id, status, countryCodes }) =>
      countryCodes
        .filter((code) => countries.has(code))
        .map((code) => ({
          type: 'Feature',
          properties: { id, status },
          geometry: shapeOf(code),
        })),
    ),
  })
  map.getSource(POINTS).setData({
    type: 'FeatureCollection',
    features: conflicts.map(({ id, name, coordinates }) => ({
      type: 'Feature',
      properties: { id, name },
      geometry: { type: 'Point', coordinates },
    })),
  })
  const strikes = strikePoints(conflicts)
  strikeFeatures = strikes.features
  map.getSource(STRIKES).setData(strikes)
}

/** 리플레이 화면: 축소해도 타격 지점이 보이고, 지점 이름을 가리는 분쟁 이름은 숨긴다 (분쟁 이름은 리플레이 바에 나온다) */
export function setReplayLayers(map, on) {
  for (const layer of STRIKE_LAYERS) map.setLayerZoomRange(layer, on ? 0 : STRIKE_ZOOM, 24)
  map.setLayoutProperty('conflict-label', 'visibility', on ? 'none' : 'visible')
}

export const setHovered = (map, id) => map.setFilter('conflict-hover', only(id))
export const setSelected = (map, id) => map.setFilter('conflict-selected', only(id))
/** 브리핑에서 고른 사건·시설(eventKey·facilityKey)의 지점을 강조한다. null이면 강조를 푼다 */
export function setActiveStrike(map, key) {
  map.setFilter('strike-active', onlyStrike(key))
  map.setFilter('strike-active-label', onlyStrike(key))
  map.setFilter('strike-active-guard', onlyStrike(key))
  // 강조한 지점과 같은 자리(사건과 시설이 겹치는 곳 등)의 이름은 모두 숨겨 이름이 하나만 보이게 한다
  const active = strikeFeatures.find((feature) => feature.properties.key === key)
  const [lng, lat] = active?.geometry.coordinates ?? []
  const near = active
    ? strikeFeatures
        .filter(({ geometry: { coordinates } }) => Math.abs(coordinates[0] - lng) < NEAR_DEG && Math.abs(coordinates[1] - lat) < NEAR_DEG)
        .map((feature) => feature.properties.key)
    : []
  map.setFilter('strike-label', near.length ? ['!', ['in', ['get', 'key'], ['literal', near]]] : null)
}
