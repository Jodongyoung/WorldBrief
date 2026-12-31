// 대만·대한민국·북한의 고해상도 국가 경계를 src/map/detailedBorders.json으로 뽑는다.  실행: node scripts/buildDetailedBorders.mjs
//
// 전 세계 경계는 가벼운 Natural Earth 110m(world-atlas/countries-110m.json)를 쓰는데, 확대해서 자주 보는
// 이 세 곳은 110m로는 해안선이 각지게 나온다. 그래서 Natural Earth 10m(world-atlas/countries-10m.json)에서
// 세 나라만 골라 번들에 넣는다. world-atlas 버전을 올렸을 때만 다시 돌리면 된다.
//
// 울릉도와 독도(동도·서도)는 Natural Earth 10m로도 거칠어서(울릉도 15점, 독도는 세모 하나)
// OpenStreetMap의 윤곽을 줄여 둔 scripts/islandOutlines.json으로 바꿔 넣는다 (© OpenStreetMap contributors, ODbL).
import { readFile, writeFile } from 'node:fs/promises'
import { feature } from 'topojson-client'

const SOURCE = new URL('../node_modules/world-atlas/countries-10m.json', import.meta.url)
const TARGET = new URL('../src/map/detailedBorders.json', import.meta.url)
const ISLANDS = new URL('./islandOutlines.json', import.meta.url)
const ISLAND_OWNER = '410' // 울릉도·독도는 대한민국 경계에 넣는다
const ISLAND_BOX = [130.7, 37.1, 132.0, 37.7] // 이 범위의 Natural Earth 폴리곤(울릉도·독도)은 위 윤곽으로 대신한다 [서, 남, 동, 북]
const CODES = { 158: '대만', 410: '대한민국', 408: '북한' } // ISO 3166-1 숫자 코드
const DIGITS = 3 // 소수 셋째 자리 ≈ 100m. 나라 단위로 볼 때는 충분하다
const MIN_AREA = 0.0015 // 이보다 작은 섬(약 15㎢ 미만)은 뺀다. 제주도·울릉도·펑후는 남는다

const round = (value) => Number(value.toFixed(DIGITS))
// 반올림으로 겹친 점을 지운 고리
function simplify(ring) {
  const points = []
  for (const [lng, lat] of ring) {
    const point = [round(lng), round(lat)]
    const last = points.at(-1)
    if (!last || last[0] !== point[0] || last[1] !== point[1]) points.push(point)
  }
  return points
}
// 고리의 넓이 (도² 단위, 크기 비교용)
const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)) / 2

const inIslandBox = ([lng, lat]) => lng > ISLAND_BOX[0] && lat > ISLAND_BOX[1] && lng < ISLAND_BOX[2] && lat < ISLAND_BOX[3]
// 섬 윤곽은 이미 다듬어 둔 좌표라 반올림하지 않고 고리만 닫는다
const islands = Object.values(JSON.parse(await readFile(ISLANDS, 'utf8'))).map((ring) => [[...ring, ring[0]]])

const world = JSON.parse(await readFile(SOURCE, 'utf8'))
const borders = {}
for (const country of feature(world, world.objects.countries).features) {
  if (!CODES[Number(country.id)]) continue
  const polygons = country.geometry.type === 'Polygon' ? [country.geometry.coordinates] : country.geometry.coordinates
  const kept = polygons
    .map((polygon) => polygon.map(simplify).filter((ring) => ring.length >= 4))
    .filter((polygon) => polygon.length && area(polygon[0]) >= MIN_AREA)
    .filter((polygon) => country.id !== ISLAND_OWNER || !inIslandBox(polygon[0][0]))
  if (country.id === ISLAND_OWNER) kept.push(...islands)
  borders[country.id] = { type: 'MultiPolygon', coordinates: kept }
  const points = kept.flat(2).length
  console.log(`${CODES[Number(country.id)]} (${country.id}): 폴리곤 ${polygons.length}개 중 ${kept.length}개 · 점 ${points}개`)
}
if (Object.keys(borders).length !== Object.keys(CODES).length) throw new Error('세 나라를 모두 찾지 못했습니다')
await writeFile(TARGET, JSON.stringify(borders) + '\n')
console.log('저장: src/map/detailedBorders.json')
