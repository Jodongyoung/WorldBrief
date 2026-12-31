import { useEffect, useMemo, useRef, useState } from 'react'
import MapView from './map/MapView.jsx'
import Header from './components/Header.jsx'
import BriefingPanel from './components/BriefingPanel.jsx'
import MapControls from './components/MapControls.jsx'
import useConflicts from './data/useConflicts.js'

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

  const [strikeKey, setStrikeKey] = useState(null) // 브리핑에서 고른 타임라인 사건

  const select = (id) => {
    setSelectedId(id)
    setStrikeKey(null)
    map.current.focus(id, { right: PANEL_INSET })
  }
  // 타임라인 사건이나 파괴된 시설의 위치로 가고 그 지점을 강조한다 (key: eventKey 또는 facilityKey)
  const locate = (key, coords) => {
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
    // 걸러져 사라지는 분쟁의 패널은 닫는다
    if (next !== 'all' && selected && selected.status !== next) setSelectedId(null)
  }
  const reset = () => {
    setSelectedId(null)
    setStrikeKey(null)
    map.current.reset()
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
        conflicts={visible}
        selectedId={selected?.id ?? null}
        strikeKey={selected ? strikeKey : null}
        onSelect={select}
        onStrike={selectStrike}
      />
      <Header filter={filter} onFilter={changeFilter} conflicts={conflicts} onSelect={select} />
      <MapControls onReset={reset} updatedAt={updatedAt} />
      {selected && (
        <BriefingPanel
          key={selected.id}
          conflict={selected}
          activeKey={strikeKey}
          onLocate={locate}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  )
}
