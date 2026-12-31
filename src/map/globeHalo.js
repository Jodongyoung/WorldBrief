// 지구본 테두리의 푸른 광채. 지도 캔버스 뒤에 둔 원 하나를 지구본 크기와 위치에 맞춰 옮긴다.
// 크기를 transform으로만 바꾸므로 지도가 움직여도 광채를 다시 그리지 않아 가볍다.

const BOX = 720 // index.css의 .globe-halo 상자 크기(px)
const GLOBE = 600 // 상자 안에서 지구본 테두리가 놓이는 지름(px)
const FADE_FROM = 3.5 // 이 배율부터 옅어져
const FADE_TO = 5 // 여기서 사라진다 (지구본 테두리가 화면 밖으로 나간다)
const MAX_PITCH = 20 // 기울이면 테두리가 원에서 벗어나므로 이 각도까지만 보인다

const clamp = (value) => Math.min(Math.max(value, 0), 1)

/** element를 지구본에 붙여 둔다. 스타일(지구본 투영)이 준비된 뒤에 부른다 */
export function attachGlobeHalo(map, element) {
  const update = () => {
    const zoom = map.getZoom()
    const opacity = clamp((FADE_TO - zoom) / (FADE_TO - FADE_FROM)) * clamp(1 - map.getPitch() / MAX_PITCH)
    // 보이지 않을 때는 합성 대상에서도 뺀다
    element.style.visibility = opacity ? 'visible' : 'hidden'
    if (!opacity) return
    element.style.opacity = opacity
    const center = map.getCenter()
    // 화면에 비친 구의 반지름: 시점 거리 D, 구 반지름 R일 때 D·R / √(D² + 2DR)
    const radius = (512 * 2 ** zoom) / (2 * Math.PI * Math.cos((center.lat * Math.PI) / 180))
    const distance = map.getContainer().clientHeight / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360)
    const visible = (distance * radius) / Math.sqrt(distance * distance + 2 * distance * radius)
    const { x, y } = map.project(center)
    element.style.transform = `translate(${x - BOX / 2}px, ${y - BOX / 2}px) scale(${(2 * visible) / GLOBE})`
  }
  map.on('move', update)
  map.on('resize', update)
  update()
}
