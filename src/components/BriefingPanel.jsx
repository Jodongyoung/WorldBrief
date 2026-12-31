import { Fragment, useEffect, useRef, useState } from 'react'
import { FACILITY_TYPES, STATUS, eventKey, facilityKey } from '../data/conflicts.js'
import KoreaImpact from './KoreaImpact.jsx'

const formatDate = (iso) => iso.replaceAll('-', '.')

const DAY = 24 * 60 * 60 * 1000

// 시작일부터 종전일(없으면 오늘)까지의 기간
function duration(startDate, endDate) {
  const start = new Date(startDate)
  const end = endDate ? new Date(endDate) : new Date()
  let months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth()
  if (end.getDate() < start.getDate()) months -= 1
  if (months < 1) return `${Math.max(Math.floor((end - start) / DAY) + 1, 1)}일째`
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years && rest) return `${years}년 ${rest}개월`
  if (years) return `${years}년`
  return `${Math.max(rest, 1)}개월`
}

const dayStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

// 오늘·어제는 날짜 대신 말로 보여 준다
function relativeDay(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  const days = Math.round((dayStart(new Date()) - new Date(year, month - 1, day).getTime()) / DAY)
  return days === 0 ? '오늘' : days === 1 ? '어제' : null
}

// 당사국·세력 태그를 묶는 두 편
const SIDES = [
  { key: 'aggressor', label: '침공·공격 측' },
  { key: 'defender', label: '방어·대응 측' },
]

const TIMELINE_PREVIEW = 3 // 처음에 보여 주는 최신 사건 수

/**
 * 타임라인: 수집한 뉴스(최신순)를 먼저, 그 아래에 기본 경과(최신순)를 잇고 처음에는 몇 건만 보여 준다.
 * 한국어로 옮기지 못한 영문 뉴스는 맨 뒤(더보기 안쪽)에 따로 모은다.
 * 좌표가 있는 사건은 "지도에서 보기" 버튼으로만 onLocate(key, coords)를 불러 지도를 옮긴다 (카드 자체는 눌리지 않는다).
 */
function Timeline({ conflictId, events, activeKey, onLocate }) {
  const [expanded, setExpanded] = useState(false)
  const byDate = (a, b) => b.date.localeCompare(a.date)
  const foreign = events.filter((event) => event.origin === 'news' && event.lang === 'en').toSorted(byDate)
  const news = events.filter((event) => event.origin === 'news' && event.lang !== 'en').toSorted(byDate)
  const base = events.filter((event) => event.origin !== 'news').toSorted(byDate)
  const sorted = [...news, ...base, ...foreign]
  const foreignStart = news.length + base.length
  const older = sorted.length - TIMELINE_PREVIEW
  // 지도에서 고른 사건이 접힌 쪽에 있으면 펼쳐서 보여 준다
  const activeHidden = sorted.slice(TIMELINE_PREVIEW).some((event) => eventKey(conflictId, event) === activeKey)
  const open = expanded || activeHidden
  const shown = open ? sorted : sorted.slice(0, TIMELINE_PREVIEW)
  const hiddenForeign = sorted.slice(TIMELINE_PREVIEW).filter((event) => event.lang === 'en').length
  return (
    <>
    <ol className="timeline">
      {shown.map((event, index) => {
        const recent = relativeDay(event.date)
        const fromNews = event.origin === 'news'
        const key = eventKey(conflictId, event)
        const located = Boolean(event.coords)
        return (
          <Fragment key={key}>
          {/* 뉴스가 끝나고 기본 경과가 시작되는 자리 */}
          {news.length > 0 && base.length > 0 && index === news.length && <li className="timeline-divider">이전 주요 경과</li>}
          {foreign.length > 0 && index === foreignStart && <li className="timeline-divider">영문 보도 (번역 전)</li>}
          <li
            data-recent={recent ? '' : undefined}
            data-located={located ? '' : undefined}
            data-active={located && key === activeKey ? '' : undefined}
          >
            <p className="timeline-date">
              {recent && <b>{recent}</b>}
              <time dateTime={event.date}>{formatDate(event.date)}</time>
              <span className="timeline-origin" data-origin={fromNews ? 'news' : 'base'}>
                {fromNews ? '뉴스 자동 수집' : '기본 경과'}
              </span>
              {event.lang === 'en' && <span className="timeline-lang">영문</span>}
              {located && (
                <button
                  type="button"
                  className="timeline-pin"
                  aria-pressed={key === activeKey}
                  onClick={() => onLocate(key, event.coords)}
                >
                  지도에서 보기
                </button>
              )}
              {event.isEstimated && <span className="estimated" title="정확한 위치를 찾지 못해 분쟁 대표 좌표 근처에 표시합니다">(추정 위치)</span>}
            </p>
            <h4 lang={event.lang} title={event.originalTitle}>
              {event.title}
              {event.similar > 0 && <span className="timeline-similar" title="같은 내용을 다룬 다른 기사 수"> 외 {event.similar}건</span>}
            </h4>
            {(event.target || event.impact) && (
              <dl>
                {event.target && <dt>대상</dt>}
                {event.target && <dd>{event.target}</dd>}
                {event.impact && <dt>피해</dt>}
                {event.impact && <dd>{event.impact}</dd>}
              </dl>
            )}
            {(event.sourceName || event.sourceUrl) && (
              <p className="timeline-source">
                {event.sourceName}
                {event.sourceUrl && (
                  <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer">
                    원문 ↗
                  </a>
                )}
              </p>
            )}
          </li>
          </Fragment>
        )
      })}
    </ol>
    {older > 0 && (
      <button type="button" className="timeline-more" aria-expanded={open} onClick={() => setExpanded(!open)}>
        {open ? '접기' : `이전 상황 더보기 (${older}건${hiddenForeign ? ` · 영문 뉴스 ${hiddenForeign}건 포함` : ''})`}
      </button>
    )}
    </>
  )
}

// 데이터가 어디서 왔는지: 수집한 뉴스가 얹힌 것 / 실제 보도를 사람이 정리 / 기본 경과만
const SOURCES = {
  feed: { badge: '실제 뉴스 피드', note: '뉴스 자동 수집(원문 링크) + 기본 경과' },
  curated: { badge: '큐레이션', note: '실제 보도를 수동 정리 · 초기 보도라 변동 가능' },
  base: { badge: '기본 경과', note: '대표적 사실 정리 · 수집된 최신 뉴스 없음' },
}
function sourceOf(conflict) {
  if (conflict.timeline?.some((event) => event.origin === 'news')) return 'feed'
  return conflict.provenance === 'curated' ? 'curated' : 'base'
}

// 미국 달러 금액을 조·억 단위로 나눈다
function formatLoss(amountUsd) {
  if (amountUsd >= 1e12) {
    const value = amountUsd / 1e12
    return { value: value.toLocaleString('ko-KR', { maximumFractionDigits: 1 }), unit: '조 달러' }
  }
  return { value: Math.round(amountUsd / 1e8).toLocaleString('ko-KR'), unit: '억 달러' }
}

/** 오른쪽 브리핑 패널: 고른 분쟁의 상세 */
export default function BriefingPanel({ conflict, activeKey, onLocate, onReplay, onClose }) {
  const freshFacilities = conflict.destroyedFacilities.filter((facility) => facility.fresh).length
  const status = STATUS[conflict.status]
  // 고른 사건·시설(지도의 원을 눌렀을 때 포함)이 목록에서 보이게 스크롤한다
  const body = useRef(null)
  useEffect(() => {
    if (activeKey) body.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [activeKey, conflict.id])
  const source = sourceOf(conflict)
  const loss = conflict.economicLoss.amountUsd == null ? null : formatLoss(conflict.economicLoss.amountUsd)
  const endLabel = conflict.endDate
    ? formatDate(conflict.endDate)
    : { ceasefire: '휴전 중', imminent: '긴장 고조' }[conflict.status] ?? '진행 중'

  return (
    <aside className="briefing glass" aria-label={`${conflict.name} 브리핑`} style={{ '--status': status.color }}>
      <header className="briefing-head">
        <span className="badge" data-status={conflict.status}>
          <i />
          {status.label}
        </span>
        <button type="button" className="close-button" aria-label="브리핑 닫기" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h2>{conflict.name}</h2>
        <p className="briefing-region">{conflict.region}</p>
        <p className="briefing-period">
          {formatDate(conflict.startDate)} ~{' '}
          {conflict.status === 'ongoing' ? <b className="period-live">진행 중</b> : endLabel}
          <span>{duration(conflict.startDate, conflict.endDate)}</span>
        </p>
        {conflict.timeline?.some((event) => event.coords) && (
          <button type="button" className="briefing-replay" onClick={onReplay}>
            ▶ 이 분쟁 리플레이
          </button>
        )}
      </header>

      <div className="briefing-body" ref={body}>
        <section className="overview">
          <h3>{conflict.endDate ? '결말' : '현재 상황'}</h3>
          <p className="overview-summary">{conflict.summary}</p>
          <dl className="parties">
            {SIDES.map(({ key, label }) => (
              <Fragment key={key}>
                <dt>{label}</dt>
                <dd data-side={key}>
                  {conflict.belligerents[key].map((name) => (
                    <span key={name}>{name}</span>
                  ))}
                </dd>
              </Fragment>
            ))}
          </dl>
        </section>

        {conflict.koreaImpact && <KoreaImpact impact={conflict.koreaImpact} />}

        {conflict.timeline?.length > 0 && (
          <section>
            <h3>
              최근 상황 타임라인 <em>{conflict.timeline.length}</em>
            </h3>
            <Timeline conflictId={conflict.id} events={conflict.timeline} activeKey={activeKey} onLocate={onLocate} />
          </section>
        )}

        <section>
          <h3>추정 경제적 손실</h3>
          {loss && (
            <p className="loss">
              <small>약</small>
              <strong>{loss.value}</strong>
              <span>{loss.unit}</span>
            </p>
          )}
          <p className="loss-note">{conflict.economicLoss.description}</p>
          {conflict.economicLoss.update && <p className="loss-note">최근 보도: {conflict.economicLoss.update}</p>}
          {conflict.newsDamage > 0 && (
            <p className="loss-news">
              <b>최근 피해 뉴스 +{conflict.newsDamage}건 · 손실 압력 상승</b>
              <span>뉴스 기반 추정</span>
            </p>
          )}
        </section>

        <section hidden={conflict.destroyedFacilities.length === 0}>
          <h3>
            파괴된 주요 시설 <em>{conflict.destroyedFacilities.length}</em>
            {freshFacilities > 0 && <span className="fresh-badge" title="뉴스에서 새로 감지된 시설 피해">+{freshFacilities}</span>}
          </h3>
          <ul className="facilities">
            {conflict.destroyedFacilities.map((facility) => (
              <li
                key={facility.name}
                data-fresh={facility.fresh ? '' : undefined}
                data-located={facility.coords ? '' : undefined}
                data-active={facility.coords && facilityKey(conflict.id, facility) === activeKey ? '' : undefined}
                onClick={
                  facility.coords
                    ? (click) => click.target.closest('a') || onLocate(facilityKey(conflict.id, facility), facility.coords)
                    : undefined
                }
              >
                <span className="facility-type">{FACILITY_TYPES[facility.type]}</span>
                <div>
                  {facility.coords ? (
                    <button type="button" aria-pressed={facilityKey(conflict.id, facility) === activeKey}>
                      {facility.name}
                    </button>
                  ) : (
                    <b>{facility.name}</b>
                  )}
                  {facility.coords && <span className="timeline-pin">지도에서 보기</span>}
                  {facility.isEstimated && <span className="estimated" title="정확한 위치를 찾지 못해 분쟁 대표 좌표 근처에 표시합니다">(추정 위치)</span>}
                  {facility.fresh && <span className="fresh-badge">+신규</span>}
                  {facility.note && <p>{facility.note}</p>}
                  {facility.fresh && facility.sourceUrl && (
                    <p>
                      {formatDate(facility.date)} ·{' '}
                      <a href={facility.sourceUrl} target="_blank" rel="noopener noreferrer">
                        원문 ↗
                      </a>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {(conflict.background || conflict.development) && (
          <section>
            <h3>배경과 전개</h3>
            <dl className="summary-flow">
              {conflict.background && <dt>발발 배경</dt>}
              {conflict.background && <dd>{conflict.background}</dd>}
              {conflict.development && <dt>주요 전개</dt>}
              {conflict.development && <dd>{conflict.development}</dd>}
            </dl>
          </section>
        )}
      </div>

      <footer className="briefing-foot">
        <p className="source" data-source={source}>
          <b>{SOURCES[source].badge}</b>
          {SOURCES[source].note}
        </p>
        <time dateTime={conflict.lastUpdated}>갱신 {formatDate(conflict.lastUpdated.slice(0, 10))}</time>
      </footer>
    </aside>
  )
}
