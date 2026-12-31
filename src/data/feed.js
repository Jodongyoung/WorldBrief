// 뉴스 피드(public/data/conflictsFeed.json)를 검증하고 정적 분쟁 데이터에 합친다.
// 브라우저와 scripts/updateConflictsFeed.mjs가 같이 쓰므로 React나 DOM에 기대지 않는다.
//
// 피드는 브리핑 내용만 바꿀 수 있다. 지도가 기대는 값(id, name, coordinates, countryCodes,
// status, belligerents)은 피드에 무엇이 들어 있든 정적 데이터의 것을 그대로 쓴다.
import { FACILITY_TYPES, STATUS } from './conflicts.js'

/**
 * @typedef {object} FeedEntry                      분쟁 하나의 동적 브리핑
 * @property {string} [lastUpdated]                 ISO 타임스탬프
 * @property {string} [summary]
 * @property {import('./conflicts.js').ConflictStatus} [statusSuggestion]  제안일 뿐, 지도 상태는 바꾸지 않는다
 * @property {import('./conflicts.js').Facility[]} [destroyedFacilities]
 * @property {string} [economicLoss]                최근 보도 기준 손실 설명
 * @property {FeedEvent[]} timeline
 *
 * @typedef {import('./conflicts.js').TimelineEvent & { sourceUrl?: string, sourceName?: string }} FeedEvent
 *
 * @typedef {object} Feed
 * @property {string} updatedAt                     내용이 마지막으로 바뀐 시각 (ISO). 예전 파일은 generatedAt
 * @property {Record<string, FeedEntry>} conflicts  분쟁 id → 브리핑
 */

export const FEED_PATH = 'data/conflictsFeed.json'
const SEVERITIES = ['high', 'medium', 'low']

const text = (value, max = 500) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined
// 링크로 쓸 값은 http(s)만 받는다
const httpUrl = (value) => (typeof value === 'string' && /^https?:\/\//i.test(value) ? value : undefined)
const lngLat = (value) =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every(Number.isFinite) &&
  Math.abs(value[0]) <= 180 &&
  Math.abs(value[1]) <= 90
    ? [value[0], value[1]]
    : undefined
// 값이 없는 키는 빼서 JSON을 깔끔하게 유지한다
const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined))

function cleanEvent(raw) {
  const date = text(raw?.date, 10)
  const title = text(raw?.title, 300)
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return null
  return compact({
    date,
    title,
    target: text(raw.target, 200) ?? '',
    impact: text(raw.impact, 300) ?? '',
    district: text(raw.district, 60),
    facility: text(raw.facility, 80),
    coords: lngLat(raw.coords),
    severity: SEVERITIES.includes(raw.severity) ? raw.severity : undefined,
    facilityType: Object.hasOwn(FACILITY_TYPES, raw.facilityType ?? '') ? raw.facilityType : undefined,
    sourceUrl: httpUrl(raw.sourceUrl),
    sourceName: text(raw.sourceName, 80),
    originalTitle: text(raw.originalTitle, 300), // 한국어로 옮기기 전의 영문 제목
    similar: Number.isInteger(raw.similar) && raw.similar > 0 ? Math.min(raw.similar, 99) : undefined, // 같은 내용이라 이 기사로 묶인 다른 기사 수
    lang: raw.lang === 'en' ? 'en' : undefined, // 'en': 번역하지 못한 영문 제목
    isEstimated: raw.isEstimated === true ? true : undefined, // 정확한 위치를 못 찾아 분쟁 대표 좌표 근처에 둔 것
  })
}

function cleanFacility(raw) {
  const name = text(raw?.name, 120)
  if (!name) return null
  return compact({ type: raw.type in FACILITY_TYPES ? raw.type : 'other', name, note: text(raw.note, 200) })
}

/**
 * 피드 항목 하나를 스키마에 맞게 다듬는다. 쓸 내용이 하나도 없으면 null.
 * @returns {FeedEntry | null}
 */
export function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null
  const array = (value) => (Array.isArray(value) ? value : [])
  const entry = compact({
    lastUpdated: text(raw.lastUpdated, 40),
    sourceHash: text(raw.sourceHash, 40), // 수집 스크립트용: 이 항목을 만든 기사 묶음의 표시
    summary: text(raw.summary, 600),
    statusSuggestion: raw.statusSuggestion in STATUS ? raw.statusSuggestion : undefined,
    destroyedFacilities: array(raw.destroyedFacilities).map(cleanFacility).filter(Boolean).slice(0, 10),
    economicLoss: text(raw.economicLoss, 300),
    timeline: array(raw.timeline).map(cleanEvent).filter(Boolean).slice(0, 12),
  })
  const useful =
    entry.summary || entry.economicLoss || entry.destroyedFacilities.length || entry.timeline.length
  return useful ? entry : null
}

/** 피드의 갱신 시각(ISO). 없거나 날짜가 아니면 null */
export function feedUpdatedAt(feed) {
  const stamp = feed?.updatedAt ?? feed?.generatedAt
  return typeof stamp === 'string' && !Number.isNaN(Date.parse(stamp)) ? stamp : null
}

const MAX_NEWS_FACILITIES = 5
// 뉴스 사건 가운데 시설 피해로 판별된 것을 "파괴된 주요 시설" 항목으로 바꾼다. 이미 있는 이름은 뺀다
function newsFacilities(timeline, known) {
  const names = new Set(known.map((facility) => facility.name))
  return timeline.flatMap((event) => {
    const name = event.target || event.facility
    if (!event.facilityType || !name || names.has(name)) return []
    names.add(name)
    return [{ type: event.facilityType, name, note: event.title, date: event.date, sourceUrl: event.sourceUrl, coords: event.coords, isEstimated: event.isEstimated, fresh: true }]
  }).slice(0, MAX_NEWS_FACILITIES)
}

/**
 * 정적 분쟁 목록에 피드를 id 기준으로 합친다.
 * 피드가 없거나 망가졌거나 해당 분쟁이 비어 있으면 정적 데이터를 그대로 돌려준다.
 * @param {import('./conflicts.js').Conflict[]} conflicts
 * @param {Feed | null | undefined} feed
 */
export function mergeFeed(conflicts, feed) {
  const entries = feed && typeof feed.conflicts === 'object' ? feed.conflicts : null
  if (!entries) return conflicts
  return conflicts.map((conflict) => {
    const entry = sanitizeEntry(entries[conflict.id])
    if (!entry) return conflict
    const facilities = entry.destroyedFacilities.length ? entry.destroyedFacilities : conflict.destroyedFacilities
    return {
      ...conflict,
      summary: entry.summary ?? conflict.summary,
      // 기준 목록 뒤에 뉴스에서 새로 감지한 시설 피해(fresh: true)를 잇는다
      destroyedFacilities: [...facilities, ...newsFacilities(entry.timeline, facilities)],
      // 새로 수집한 기사 가운데 피해가 감지된 건수. 기준 손실 금액은 바꾸지 않는다
      newsDamage: entry.timeline.filter((event) => event.impact).length,
      // 수집한 기사(origin: 'news')를 앞에, 기본 경과(conflicts.js의 역사 타임라인)를 뒤에 둔다
      timeline: [...entry.timeline.map((event) => ({ ...event, origin: 'news' })), ...conflict.timeline],
      economicLoss: entry.economicLoss
        ? { ...conflict.economicLoss, update: entry.economicLoss }
        : conflict.economicLoss,
      statusSuggestion: entry.statusSuggestion,
      lastUpdated: entry.lastUpdated ?? conflict.lastUpdated,
      fromFeed: true,
    }
  })
}
