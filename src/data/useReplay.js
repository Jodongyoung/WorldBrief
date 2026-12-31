// 타격 타임라인 리플레이: 좌표가 있는 사건을 오래된 순으로 하나씩 더해 가며 보여 준다.
import { useEffect, useMemo, useState } from 'react'
import { eventKey } from './conflicts.js'

// 배속별 다음 사건까지의 간격(step)과 카메라 이동 시간(flight). 도착한 뒤 잠깐 머물도록 flight가 더 짧다
export const SPEEDS = {
  1: { step: 1500, flight: 1100 },
  2: { step: 800, flight: 600 },
}

/**
 * @param {import('./conflicts.js').Conflict[]} conflicts 지금 필터에 해당하는 분쟁
 */
export default function useReplay(conflicts) {
  const [active, setActive] = useState(false)
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [conflictId, setConflictId] = useState('') // '': 필터에 해당하는 분쟁 전부
  const [speed, setSpeed] = useState(1)
  const [run, setRun] = useState(0) // 분쟁을 새로 고를 때마다 늘려, 첫 사건이 같아도 카메라가 다시 가게 한다

  const allEvents = useMemo(() => {
    const byKey = new Map()
    for (const conflict of conflicts) {
      for (const event of conflict.timeline ?? []) {
        if (!event.coords) continue
        const key = eventKey(conflict.id, event)
        byKey.set(key, {
          key,
          id: conflict.id,
          conflictName: conflict.name,
          date: event.date,
          title: event.title,
          coords: event.coords,
        })
      }
    }
    return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date))
  }, [conflicts])

  // 드롭다운의 분쟁별 건수
  const options = useMemo(
    () =>
      conflicts.flatMap(({ id, name }) => {
        const count = allEvents.filter((event) => event.id === id).length
        return count ? [{ id, name, count }] : []
      }),
    [conflicts, allEvents],
  )
  // 고른 분쟁이 필터에서 빠졌으면 전부 보기로 본다
  const chosen = options.some((option) => option.id === conflictId) ? conflictId : ''
  const events = useMemo(
    () => (chosen ? allEvents.filter((event) => event.id === chosen) : allEvents),
    [allEvents, chosen],
  )

  const index = Math.max(0, Math.min(position, events.length - 1))
  const current = active ? (events[index] ?? null) : null
  const atEnd = index >= events.length - 1
  const isPlaying = active && playing && !atEnd

  useEffect(() => {
    if (!isPlaying) return undefined
    const timer = setTimeout(() => setPosition(index + 1), SPEEDS[speed].step)
    return () => clearTimeout(timer)
  }, [isPlaying, index, speed])

  // 지도에 넘길 분쟁: 지금 시점까지 사건이 있었던 분쟁만, 그때까지의 사건만. 날짜가 없는 시설 지점은 뺀다
  const shown = useMemo(() => {
    if (!active) return conflicts
    const keys = new Set(events.slice(0, index + 1).map((event) => event.key))
    return conflicts.flatMap((conflict) => {
      const timeline = (conflict.timeline ?? []).filter((event) => keys.has(eventKey(conflict.id, event)))
      return timeline.length ? [{ ...conflict, timeline, destroyedFacilities: [] }] : []
    })
  }, [active, conflicts, events, index])

  const rewind = () => {
    setPosition(0)
    setPlaying(false)
  }
  const choose = (id) => {
    rewind()
    setConflictId(id)
    setRun((value) => value + 1)
  }

  return {
    active,
    events,
    options,
    total: allEvents.length,
    conflictId: chosen,
    speed,
    flightMs: SPEEDS[speed].flight,
    run,
    index,
    current,
    shown,
    isPlaying,
    start: (id = '') => {
      choose(id)
      setActive(true)
    },
    choose,
    toggleSpeed: () => setSpeed((value) => (value === 1 ? 2 : 1)),
    stop: () => {
      rewind()
      setActive(false)
    },
    rewind,
    pause: () => setPlaying(false),
    toggle: () => {
      if (isPlaying) return setPlaying(false)
      if (atEnd) setPosition(0) // 끝에서 누르면 처음부터
      setPlaying(true)
    },
    seek: (next) => {
      setPlaying(false)
      setPosition(next)
    },
  }
}
