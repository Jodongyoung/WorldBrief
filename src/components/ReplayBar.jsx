/** 하단 상태 바 위의 타격 타임라인 리플레이 바 */
export default function ReplayBar({ replay, onStart, onStop, onToggle, onSeek, onChoose }) {
  const { active, events, options, total, conflictId, speed, index, current, isPlaying } = replay
  return (
    <div className="replay-slot">
      <div className="replay glass" data-active={active || undefined}>
        <div className="replay-mode" role="group" aria-label="보기 방식">
          <button type="button" aria-pressed={!active} onClick={active ? onStop : undefined}>
            전체 보기
          </button>
          <button type="button" aria-pressed={active} onClick={active ? undefined : () => onStart()}>
            리플레이
          </button>
        </div>

        {active && (
          <>
            <button type="button" className="replay-play" onClick={onToggle} disabled={events.length < 2}>
              {isPlaying ? '일시정지' : '재생'}
            </button>
            <select value={conflictId} onChange={(event) => onChoose(event.target.value)} aria-label="리플레이할 분쟁">
              <option value="">전체 보기(필터 기준) ({total}건)</option>
              {options.map(({ id, name, count }) => (
                <option key={id} value={id}>
                  {name} ({count}건)
                </option>
              ))}
            </select>
            <button type="button" className="replay-speed" onClick={replay.toggleSpeed} title="누르면 배속이 바뀝니다">
              {speed === 1 ? '1x (1.5초)' : '2x (0.8초)'}
            </button>
            <input
              type="range"
              min="0"
              max={Math.max(events.length - 1, 0)}
              value={index}
              disabled={events.length < 2}
              onChange={(event) => onSeek(Number(event.target.value))}
              aria-label="리플레이 시점"
              aria-valuetext={current ? `${current.date} ${current.title}` : undefined}
            />
            <p className="replay-now">
              {current ? (
                <>
                  <time dateTime={current.date}>{current.date.replaceAll('-', '.')}</time>
                  <span title={`${current.conflictName} · ${current.title}`}>
                    {/* 분쟁을 하나 골랐으면 이름은 드롭다운에 이미 있다 */}
                    {!conflictId && <b>{current.conflictName} </b>}
                    {current.title}
                  </span>
                  <small>
                    {index + 1}/{events.length}
                  </small>
                </>
              ) : (
                <span>이 필터에는 위치가 있는 사건이 없습니다.</span>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
