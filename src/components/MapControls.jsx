import { STATUS, STATUS_ORDER } from '../data/conflicts.js'

const two = (value) => String(value).padStart(2, '0')
// ISO 시각 → 'YYYY.MM.DD HH:mm' (보는 사람의 시간대)
function formatStamp(iso) {
  const date = new Date(iso)
  return `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`
}

/** 지도 왼쪽 아래: 지구본 전체 보기 버튼, 마커 범례, 위성지도·전황 갱신일 */
export default function MapControls({ onReset, updatedAt, children }) {
  return (
    <div className="map-controls">
      {children}
      <button type="button" className="reset-button glass" onClick={onReset}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" />
        </svg>
        지구본 전체 보기
      </button>
      <ul className="legend glass" aria-label="마커 범례">
        {STATUS_ORDER.map((status) => (
          <li key={status} style={{ '--status': STATUS[status].color }}>
            <i data-status={status} />
            {STATUS[status].label}
          </li>
        ))}
      </ul>
      <p className="map-stamp glass" title="위성 사진은 실시간 파괴 현황이 아니며, 최신 사건은 뉴스 기반 타격 핀과 타임라인으로 반영됩니다">
        <span>위성지도: Esri (지역별 촬영일 상이)</span>
        <span>
          전황 갱신: {updatedAt ? <time dateTime={updatedAt}>{formatStamp(updatedAt)}</time> : '정적 데이터'}
        </span>
      </p>
    </div>
  )
}
