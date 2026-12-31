import { useEffect, useMemo, useRef, useState } from 'react'
import MapView from './map/MapView.jsx'
import Header from './components/Header.jsx'
import BriefingPanel from './components/BriefingPanel.jsx'
import MapControls from './components/MapControls.jsx'
import ReplayBar from './components/ReplayBar.jsx'
import useConflicts from './data/useConflicts.js'
import useReplay from './data/useReplay.js'

const PANEL_INSET = 432 // index.css의 .briefing 폭 + 여백

export default function App() {
  const map = useRef(null)
  const [filter, setFilter] = useState('all') // 'all' | ConflictStatus
  const [selectedId, setSelectedId] = useState(null)
  const { conflicts, updatedAt } = useConflicts() // 정적 데이터 + 뉴스 피드

  const visible = useMemo(
    () => (filter === 'all' ? conflicts : conflicts.filter((conflict) => conflict.status === filter)),
    [conflicts, filter],
  )
  const selected = visible.find((conflict) => conflict.id === selectedId)
  const replay = useReplay(visible)

  const [strikeKey, setStrikeKey] = useState(null) // 브리핑에서 고른 타임라인 사건

  // 리플레이 중에 분쟁이나 지점을 직접 고르면 재생을 멈추고 브리핑을 보여 준다
  const select = (id) => {
    replay.pause()
    setSelectedId(id)
    setStrikeKey(null)
    map.current.focus(id, { right: PANEL_INSET })
  }
  // 타임라인 사건이나 파괴된 시설의 위치로 가고 그 지점을 강조한다 (key: eventKey 또는 facilityKey)
  const locate = (key, coords) => {
    replay.pause()
    setStrikeKey(key)
    map.current.focusPoint(coords, { right: PANEL_INSET })
  }
  // 지도의 원(사건·시설 지점)을 직접 눌렀을 때: 그 분쟁의 브리핑을 열고 지점을 강조한다
  const selectStrike = ({ id, key, coords }) => {
    setSelectedId(id)
    locate(key, coords)
  }
  const changeFilter = (next) => {
    setFilter(next)
    if (next !== filter) {
      // 사건 목록이 바뀌므로 처음부터. 고른 분쟁이 걸러지면 전부 보기로 돌린다
      const kept = conflicts.some((item) => item.id === replay.conflictId && (next === 'all' || item.status === next))
      if (kept) replay.rewind()
      else replay.choose('')
    }
    // 걸러져 사라지는 분쟁의 패널은 닫는다
    if (next !== 'all' && selected && selected.status !== next) setSelectedId(null)
  }
  const reset = () => {
    replay.pause()
    setSelectedId(null)
    setStrikeKey(null)
    map.current.reset()
  }

  const startReplay = (id) => {
    setSelectedId(null)
    setStrikeKey(null)
    replay.start(id)
  }
  const chooseReplay = (id) => {
    setSelectedId(null)
    replay.choose(id)
  }
  const stopReplay = () => {
    replay.stop()
    reset()
  }
  const toggleReplay = () => {
    // 다시 재생할 때는 브리핑을 닫고 리플레이 화면으로 돌아간다
    if (!replay.isPlaying) setSelectedId(null)
    replay.toggle()
  }
  const seekReplay = (next) => {
    setSelectedId(null)
    replay.seek(next)
  }

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <MapView
        ref={map}
        conflicts={replay.shown}
        focusable={visible}
        replay={replay.active}
        replayEvent={replay.current}
        replayRun={replay.run}
        replayFlightMs={replay.flightMs}
        selectedId={selected?.id ?? null}
        strikeKey={(selected && strikeKey) || (replay.current?.key ?? null)}
        onSelect={select}
        onStrike={selectStrike}
      />
      <Header filter={filter} onFilter={changeFilter} conflicts={conflicts} onSelect={select} />
      <MapControls onReset={reset} updatedAt={updatedAt}>
        <ReplayBar replay={replay} onStart={startReplay} onStop={stopReplay} onToggle={toggleReplay} onSeek={seekReplay} onChoose={chooseReplay} />
      </MapControls>
      {selected && (
        <BriefingPanel
          key={selected.id}
          conflict={selected}
          activeKey={strikeKey}
          onLocate={locate}
          onReplay={() => startReplay(selected.id)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  )
}
