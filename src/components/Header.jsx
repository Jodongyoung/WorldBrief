import { useEffect, useRef, useState } from 'react'
import { STATUS, STATUS_ORDER } from '../data/conflicts.js'

const FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'ongoing', label: '진행 중' },
  { key: 'imminent', label: '임박·우려' },
  { key: 'ceasefire', label: '휴전' },
  { key: 'ended', label: '종전' },
]
/**
 * 필터 옆의 접이식 분쟁 목록. 지금 고른 필터에 해당하는 분쟁을 상태별로 묶어 보여 주고,
 * 하나를 누르면 onSelect(id)를 부르고 닫힌다. 바깥을 누르거나 Esc를 눌러도 닫힌다.
 */
function ConflictMenu({ conflicts, filter, onSelect }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => root.current?.contains(event.target) || setOpen(false)
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation() // 목록만 닫고 열려 있는 브리핑은 그대로 둔다
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const groups = STATUS_ORDER.filter((status) => filter === 'all' || status === filter)
    .map((status) => ({ status, items: conflicts.filter((conflict) => conflict.status === status) }))
    .filter(({ items }) => items.length)
  const pick = (id) => {
    setOpen(false)
    onSelect(id)
  }
  return (
    <div className="conflict-menu" ref={root}>
      <button type="button" className="conflict-menu-toggle" aria-expanded={open} aria-controls="conflict-menu-list" onClick={() => setOpen(!open)}>
        {open ? '접기 ▲' : '목록 보기 ▼'}
      </button>
      {open && (
        <div className="conflict-menu-list" id="conflict-menu-list">
          {groups.length === 0 && <p className="conflict-menu-empty">해당하는 분쟁이 없습니다.</p>}
          {groups.map(({ status, items }) => (
            <section key={status} style={{ '--status': STATUS[status].color }}>
              {filter === 'all' && (
                <h2>
                  {STATUS[status].label} <span>{items.length}</span>
                </h2>
              )}
              <ul>
                {items.map((conflict) => (
                  <li key={conflict.id}>
                    <button type="button" onClick={() => pick(conflict.id)}>
                      <i aria-hidden="true" />
                      <span className="conflict-menu-name">
                        <b>{conflict.name}</b>
                        <small>{conflict.region}</small>
                      </span>
                      <em>{STATUS[status].label}</em>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** 상단 바: 브랜드 · 상태 필터와 분쟁 목록 */
export default function Header({ filter, onFilter, conflicts, onSelect }) {
  const countOf = (key) => (key === 'all' ? conflicts.length : conflicts.filter((conflict) => conflict.status === key).length)
  return (
    <header className="topbar glass">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true" />
        <h1>GlobalSignal</h1>
        <p>실시간 글로벌 분쟁·안보 상황판</p>
      </div>

      <div className="filter-group">
      <div className="filters" role="group" aria-label="상태별 필터">
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            style={{ '--status': STATUS[key]?.color ?? '#e2e8f0' }}
            onClick={() => onFilter(key)}
          >
            {label}
            <span className="filter-count">{countOf(key)}</span>
          </button>
        ))}
      </div>
      <ConflictMenu conflicts={conflicts} filter={filter} onSelect={onSelect} />
      </div>

      {/* 브랜드와 같은 폭의 빈자리: 필터를 가운데에 둔다 */}
      <div className="session" aria-hidden="true" />
    </header>
  )
}
