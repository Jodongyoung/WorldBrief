import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { AttributionControl, Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { STYLE_URL, setupBasemap } from './basemap.js'
import { attachGlobeHalo } from './globeHalo.js'
import {
  FILL_LAYER,
  STRIKE_LAYERS,
  boundsOf,
  setActiveStrike,
  setConflicts,
  setHovered,
  setSelected,
  setReplayLayers,
  setupConflictLayers,
} from './conflictLayers.js'

// 번들러가 워커 파일 위치를 바꾸므로 직접 알려 준다
setWorkerUrl(workerUrl)

const HOME_CENTER = [42, 26] // 처음 보이는 지구본의 중심 (경도, 위도)
const FLIGHT_MS = 3000 // 시연에서 회전과 확대가 눈에 따라오는 길이
// 천천히 출발해 천천히 멈춘다 (easeInOutCubic)
const flightEasing = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const REPLAY_ZOOM = 4.5 // 주변 나라가 함께 보여 어디인지 알 수 있는 배율
const FOCUS_MAX_ZOOM = 6 // 작은 나라도 이보다 더 확대하지 않는다
const FOCUS_PITCH = 30
const SATELLITE_NOTICE =
  '위성 사진은 실시간 파괴 현황이 아니며, 최신 사건은 뉴스 기반 타격 핀과 타임라인으로 반영됩니다'
const POINT_ZOOM = 7.4 // 사건 지점으로 갈 때의 배율: 타격 반경과 이름이 보이고 위성사진도 남아 있다
const NARROW = 720 // 이보다 좁은 창에서는 패널이 아래에서 올라온다 (index.css와 맞춘다)
const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 }
const MAX_PIXEL_RATIO = 1.5 // 고해상도 화면에서 그리는 픽셀 수를 줄인다 (2배 화면 기준 약 44% 감소)
const LEVEL_MS = 600 // 기울기를 되돌리는 시간
const LEVEL_ZOOM_MARGIN = 1 // 지구본 전체 배율보다 이만큼 더 확대한 곳까지는 기울기를 두지 않는다
const MOVING_CLASS = 'map-moving' // 지도가 움직이는 동안 패널의 배경 흐림을 끈다 (index.css)

// 지구본이 화면에 꽉 차는 배율
const globeZoom = () =>
  Math.log2((Math.min(window.innerWidth, window.innerHeight) * 0.8 * Math.PI * Math.cos(0.45)) / 512)

// 기울어진 시점을 수직으로 되돌린다 (중심·배율·방위는 그대로).
// 분쟁을 고를 때 준 기울기가 남은 채로 축소하면, 화면 가운데는 지표의 한 점에 묶여 있어서
// 지구본 몸통이 화면 아래로 내려가 보인다. 다른 이동이 진행 중이면 그 이동에 맡긴다
function level(map) {
  if (map.isMoving() || map.getPitch() < 0.5) return
  map.easeTo({ pitch: 0, duration: LEVEL_MS, essential: true })
}

// 분쟁 위치의 작은 점. 이름은 지도 라벨 레이어가 그린다
function createMarker({ id, name, status }) {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'conflict-marker'
  element.dataset.id = id
  element.dataset.status = status
  element.setAttribute('aria-label', name)
  return element
}

/**
 * 위성사진 지구본 위에 분쟁 국가를 상태별 색으로 칠한다.
 * 화면 전체에 고정돼 있어 패널이 열리고 닫혀도 지도 크기와 위치가 바뀌지 않는다.
 */
export default function MapView({ ref, conflicts, focusable, replay, replayEvent, replayRun, replayFlightMs, selectedId, strikeKey, onSelect, onStrike }) {
  const container = useRef(null)
  const mapRef = useRef(null)
  const halo = useRef(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  // 마커의 클릭 처리기는 만들 때 한 번만 붙이므로 최신 값은 여기서 읽는다
  const latest = useRef({})
  useEffect(() => {
    latest.current = { onSelect, onStrike, focusable, replayEvent, replayFlightMs }
  })

  useEffect(() => {
    const map = new MapLibreMap({
      container: container.current,
      style: STYLE_URL,
      center: HOME_CENTER,
      zoom: globeZoom(),
      minZoom: 1,
      maxZoom: 18,
      maxPitch: 70,
      attributionControl: false,
      pixelRatio: Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO),
      fadeDuration: 150, // 글자가 나타나고 사라지는 동안 계속 다시 그리는 시간을 줄인다
    })
    mapRef.current = map
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: [SATELLITE_NOTICE, '분쟁 데이터: 뉴스 피드·기본 경과 정리 · 국가 경계: Natural Earth · 울릉도·독도 윤곽: © OpenStreetMap contributors'],
      }),
      'bottom-right',
    )
    // 출처는 접힌 ⓘ 단추로 시작한다 (누르면 펼쳐진다)
    const attribution = container.current.querySelector('.maplibregl-ctrl-attrib')
    attribution?.classList.remove('maplibregl-compact-show')
    attribution?.removeAttribute('open')
    attribution?.querySelector('summary, button')?.setAttribute('title', SATELLITE_NOTICE)
    let loaded = false
    map.on('error', ({ error }) => {
      console.warn(`지도 오류: ${error?.message ?? error}`)
      if (!loaded) setFailed(true)
    })
    // 타일을 다 받을 때까지 기다리지 않고, 스타일만 준비되면 바로 마커를 얹는다
    map.once('style.load', () => {
      loaded = true
      setupBasemap(map)
      setupConflictLayers(map)
      attachGlobeHalo(map, halo.current)
      setFailed(false)
      setReady(true)
    })

    // 나라 영역에 마우스를 올리면 그 분쟁의 나라들을 함께 강조한다
    let hovered = null
    const conflictAt = (point) =>
      map.getLayer(FILL_LAYER)
        ? (map.queryRenderedFeatures(point, { layers: [FILL_LAYER] })[0]?.properties.id ?? null)
        : null
    // 사건·시설 지점(원). 확대해서 원이 보일 때만 잡힌다
    const strikeAt = (point) =>
      map.getLayer(STRIKE_LAYERS[0]) ? (map.queryRenderedFeatures(point, { layers: STRIKE_LAYERS })[0] ?? null) : null
    const hover = (id, onStrikePoint = false) => {
      map.getCanvas().style.cursor = id || onStrikePoint ? 'pointer' : ''
      if (id === hovered) return
      hovered = id
      setHovered(map, id)
    }
    // 드래그·비행 중에는 매 프레임 지형을 조회하지 않는다
    map.on('mousemove', (event) => map.isMoving() || hover(conflictAt(event.point), Boolean(strikeAt(event.point))))
    // 움직이는 동안은 React 상태가 아니라 클래스 하나만 바꾼다
    const moving = (on) => document.body.classList.toggle(MOVING_CLASS, on)
    map.on('movestart', () => moving(true))
    map.on('moveend', () => moving(false))
    // 지구본이 통째로 보일 만큼 축소했으면 기울기를 푼다
    map.on('moveend', () => {
      if (map.getZoom() < globeZoom() + LEVEL_ZOOM_MARGIN) level(map)
    })
    map.on('mouseout', () => hover(null))
    map.on('click', (event) => {
      // 원을 누르면 그 지점으로, 아니면 나라 영역의 분쟁으로
      const strike = strikeAt(event.point)
      if (strike) {
        const { id, key } = strike.properties
        latest.current.onStrike?.({ id, key, coords: strike.geometry.coordinates.slice(0, 2) })
        return
      }
      const id = conflictAt(event.point)
      if (id) latest.current.onSelect(id)
    })

    return () => {
      mapRef.current = null
      moving(false)
      map.remove()
    }
  }, [])

  useImperativeHandle(ref, () => ({
    // 지구본 전체 보기
    reset: () =>
      mapRef.current?.flyTo({
        center: HOME_CENTER,
        zoom: globeZoom(),
        pitch: 0,
        bearing: 0,
        padding: NO_PADDING,
        duration: FLIGHT_MS,
        easing: flightEasing,
      }),
    // 사건 지점 하나로 간다. 패널에 가리지 않는 영역 가운데에 오게 중심을 민다
    focusPoint: (coords, { left = 0, right = 0 } = {}) => {
      const narrow = window.innerWidth < NARROW
      mapRef.current?.flyTo({
        center: coords,
        zoom: Math.max(mapRef.current.getZoom(), POINT_ZOOM),
        pitch: FOCUS_PITCH,
        bearing: 0,
        offset: narrow ? [0, -window.innerHeight * 0.24] : [(left - right) / 2, 20],
        duration: FLIGHT_MS,
        easing: flightEasing,
        essential: true,
      })
    },
    // 고른 지역이 패널에 가리지 않는 영역 가운데에 오게 한다
    focus: (id, { left = 0, right = 0 } = {}) => {
      const map = mapRef.current
      const conflict = latest.current.focusable.find((item) => item.id === id)
      if (!map || !conflict) return
      const narrow = window.innerWidth < NARROW
      const padding = narrow
        ? { top: 120, left: 30, right: 30, bottom: window.innerHeight * 0.52 + 30 }
        : { top: 130, left: left + 60, right: right + 60, bottom: 90 }
      const bounds = boundsOf(conflict)
      // 기울인 시점은 fitBounds가 맞춰 주지 않으므로 수직 기준으로 맞춘 뒤 기울인다
      const camera = bounds && map.cameraForBounds(bounds, { padding, maxZoom: FOCUS_MAX_ZOOM })
      map.flyTo({
        ...(camera ?? { center: conflict.coordinates, zoom: FOCUS_MAX_ZOOM - 1 }),
        pitch: FOCUS_PITCH,
        bearing: 0,
        duration: FLIGHT_MS,
        easing: flightEasing,
        essential: true,
      })
    },
  }))

  // 색칠 영역·라벨과 위치 점(MapLibre 마커). 점은 지구본 뒤편으로 넘어가면 숨는다
  useEffect(() => {
    if (!ready) return
    setConflicts(mapRef.current, conflicts)
    // 리플레이에서는 분쟁 대표 점 대신 사건 핀만 보여 준다
    const markers = (replay ? [] : conflicts).map((conflict) => {
      const element = createMarker(conflict)
      element.addEventListener('click', (event) => {
        event.stopPropagation()
        latest.current.onSelect(conflict.id)
      })
      return new Marker({ element, opacity: '1', opacityWhenCovered: '0' })
        .setLngLat(conflict.coordinates)
        .addTo(mapRef.current)
    })
    return () => markers.forEach((marker) => marker.remove())
  }, [ready, conflicts, replay])

  useEffect(() => {
    if (ready) setReplayLayers(mapRef.current, replay)
  }, [ready, replay])

  useEffect(() => {
    if (!ready) return
    setSelected(mapRef.current, selectedId)
    for (const element of container.current.querySelectorAll('.conflict-marker')) {
      element.setAttribute('aria-pressed', String(element.dataset.id === selectedId))
    }
  }, [ready, conflicts, selectedId])

  useEffect(() => {
    if (ready) setActiveStrike(mapRef.current, strikeKey)
  }, [ready, conflicts, strikeKey])

  // 선택을 풀면(패널 닫기, ESC, 필터) 고를 때 준 기울기도 함께 푼다
  const hadSelection = useRef(false)
  useEffect(() => {
    if (ready && hadSelection.current && !selectedId) level(mapRef.current)
    hadSelection.current = Boolean(selectedId)
  }, [ready, selectedId])

  // 리플레이의 새 사건: 그 자리에 파동을 띄우고 카메라를 옮긴다
  const eventKeyNow = replayEvent?.key
  useEffect(() => {
    if (!ready || !eventKeyNow) return undefined
    const map = mapRef.current
    const { coords } = latest.current.replayEvent
    const element = document.createElement('div')
    element.className = 'replay-pulse'
    const marker = new Marker({ element, opacity: '1', opacityWhenCovered: '0' }).setLngLat(coords).addTo(map)
    map.flyTo({
      center: coords,
      zoom: REPLAY_ZOOM,
      pitch: 0,
      bearing: 0,
      padding: NO_PADDING,
      offset: [0, window.innerWidth < NARROW ? -40 : 0],
      duration: latest.current.replayFlightMs,
      easing: flightEasing,
    })
    return () => marker.remove()
  }, [ready, eventKeyNow, replayRun])

  return (
    <>
      {/* 뒤에서부터: 별이 있는 우주, 지구본 광채, 지도(지구본 바깥은 투명) */}
      <div className="space" aria-hidden="true" />
      <div ref={halo} className="globe-halo" aria-hidden="true" />
      <div ref={container} className="map" />
      {failed && (
        <div className="notice" role="alert">
          바탕 지도를 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.
        </div>
      )}
    </>
  )
}
