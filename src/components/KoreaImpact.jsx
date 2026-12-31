const LEVELS = {
  HIGH: '상 · 직격',
  MEDIUM: '중 · 간접',
  LOW: '하 · 제한적',
}

/** 브리핑의 '한국 영향 비교' 카드. 값이 없는 칸은 그리지 않는다 */
export default function KoreaImpact({ impact }) {
  const { level, fxPeak, fxCurrent, oilImpact, keySectors = [], summary } = impact
  const { indicators = [], indicatorNote, indicatorSource } = impact
  const hasFx = Boolean(fxPeak || fxCurrent)
  return (
    <section className="korea-impact">
      <h3>
        한국 영향 비교
        <span className="impact-level" data-level={level}>
          {LEVELS[level]}
        </span>
      </h3>
      {(hasFx || oilImpact) && (
        <div className="impact-metrics">
          {hasFx && (
            <div>
              <h4>원·달러 환율</h4>
              <dl>
                {fxPeak && <dt>피크</dt>}
                {fxPeak && <dd>{fxPeak}</dd>}
                {fxCurrent && <dt>현재</dt>}
                {fxCurrent && <dd>{fxCurrent}</dd>}
              </dl>
            </div>
          )}
          {oilImpact && (
            <div>
              <h4>유가·원자재</h4>
              <p>{oilImpact}</p>
            </div>
          )}
        </div>
      )}
      {indicators.length > 0 && (
        <dl className="impact-indicators">
          {indicators.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {indicatorNote && <p className="impact-note">{indicatorNote}</p>}
      {indicatorSource && <p className="impact-note">출처: {indicatorSource}</p>}
      {keySectors.length > 0 && (
        <ul className="impact-sectors" aria-label="영향 분야">
          {keySectors.map((sector) => (
            <li key={sector}>{sector}</li>
          ))}
        </ul>
      )}
      <p className="impact-summary">{summary}</p>
      <p className="impact-note">2026.12 기준 참고치 · 실시간 시세 아님</p>
    </section>
  )
}
