// 분쟁의 정적 메타데이터와 기본 브리핑(기본 경과).
// 배경·전개·타임라인은 널리 알려진 대표적 사실을 정리한 것이고, 손실 금액과 일부 좌표는 대략적인 추정이다.
// 뉴스 피드(public/data/conflictsFeed.json)가 있으면 feed.js가 최신 기사를 기본 경과 위에 얹고,
// 없으면 이 파일의 값이 그대로 쓰인다. 피드는 scripts/updateConflictsFeed.mjs가 만든다.

/**
 * @typedef {'ongoing' | 'imminent' | 'ceasefire' | 'ended'} ConflictStatus
 *
 * @typedef {object} Facility
 * @property {keyof typeof FACILITY_TYPES} type  시설 종류
 * @property {string} name                       시설 이름
 * @property {string} [note]                     피해 내용
 * @property {[number, number]} [coords]         [경도, 위도]. 있으면 브리핑에서 눌러 지도로 갈 수 있다
 *
 * @typedef {object} KoreaImpact  한국 영향 비교. 손으로 넣은 참고치이며 나중에 금융 API 값으로 바꿀 수 있게 항목을 나눴다
 * @property {'HIGH' | 'MEDIUM' | 'LOW'} level
 * @property {string | null} fxPeak     원·달러 환율 고점. 분쟁과 묶어 말할 수치가 없으면 null
 * @property {string | null} fxCurrent  원·달러 환율 현재값
 * @property {string | null} oilImpact  유가·원자재 영향
 * @property {string[]} keySectors      영향받는 분야
 * @property {string} summary           한 줄 요약
 * @property {{ label: string, value: string }[]} [indicators]  근거가 있는 정량 지표 (2~3개)
 * @property {string} [indicatorNote]   지표 칸에 못 담은 수치
 * @property {string} [indicatorSource] 지표의 출처
 *
 * @typedef {object} TimelineEvent
 * @property {string} date    ISO 날짜 (YYYY-MM-DD)
 * @property {string} title   사건 한 줄
 * @property {string} target  타격/피해 시설
 * @property {string} impact  피해 설명
 * @property {string} [district]                    사건이 난 지역/구
 * @property {string} [facility]                    타격 시설
 * @property {[number, number]} [coords]            [경도, 위도]. 있으면 확대한 지도에 점으로 표시
 * @property {'high' | 'medium' | 'low'} [severity] 피해 정도 (피해 반경 크기)
 * @property {FacilityType} [facilityType]          피해 시설 유형 (기사 제목에서 판별)
 *
 * @typedef {object} Conflict
 * @property {string} id
 * @property {string} name                       분쟁명
 * @property {string} region                     지역/국가
 * @property {[number, number]} coordinates      [경도, 위도]
 * @property {string[]} countryCodes             색칠할 국가의 ISO 3166-1 숫자 코드 (예: '804')
 * @property {string[]} queryKeywords            해외 뉴스 검색어(영어). 비우면 수집하지 않는다
 * @property {string} [newsQueryKo]              국내 뉴스 검색식(Google 뉴스). 있으면 한국어 기사를 먼저 찾는다
 * @property {number} [newsDays]                 국내 뉴스를 찾을 기간(일). 없으면 수집 스크립트의 기본 기간
 * @property {(string | RegExp)[]} [matchKeywords]  기사 제목에 하나는 있어야 하는 국가·지역·세력 이름 (영문은 소문자)
 * @property {ConflictStatus} status
 * @property {string} startDate                  ISO 날짜 (YYYY-MM-DD)
 * @property {string | null} endDate             종전일. 끝나지 않았으면 null
 * @property {{ aggressor: string[], defender: string[] }} belligerents  침공/공격 측, 방어/대응 측
 * @property {Facility[]} destroyedFacilities    파괴된 주요 시설
 * @property {{ amountUsd: number | null, description: string }} economicLoss  추정 경제적 손실(미국 달러). 산정 전이면 amountUsd는 null
 * @property {'curated'} [provenance]            실제 보도를 사람이 정리한 항목이면 'curated'. 없으면 기본 경과
 * @property {string} background                 발발 배경·원인
 * @property {string} development                주요 전개
 * @property {string} summary                    현재 상황 (끝난 분쟁은 결말)
 * @property {TimelineEvent[]} timeline          기본 경과: 발발(startDate)부터의 주요 사건. 그보다 앞선 역사는 background에 적는다. 순서는 상관없다(화면에서 최신순 정렬)
 * @property {string} lastUpdated                ISO 날짜
 */

// 상태별 이름, 색, 국가 영역 색칠의 불투명도. 화면에 나열하는 순서도 이 순서를 따른다
export const STATUS = {
  ongoing: { label: '진행 중', color: '#ef4444', opacity: 0.35 },
  imminent: { label: '임박·우려', color: '#a855f7', opacity: 0.34 },
  ceasefire: { label: '휴전·긴장', color: '#f59e0b', opacity: 0.32 },
  ended: { label: '종전', color: '#94a3b8', opacity: 0.28 },
}
export const STATUS_ORDER = Object.keys(STATUS)

export const FACILITY_TYPES = {
  power: '발전·에너지',
  bridge: '교량',
  port: '항만',
  airport: '공항',
  residential: '주거지',
  hospital: '의료',
  industry: '산업',
  fuel: '정유·유류',
  military: '군사·군수',
  heritage: '문화유산',
  other: '기타',
}

// Google 뉴스 검색식: 나라 이름만으로 찾지 않고 군사·분쟁 낱말을 함께 묶고, 연예·문화 기사는 뺀다
const NEWS_EXCLUDE = ['공연', '콘서트', '연예', '드라마', '영화']
function koQuery(place, terms) {
  return `${place} (${terms.join(' OR ')}) ${NEWS_EXCLUDE.map((word) => `-${word}`).join(' ')}`
}

/** @type {Conflict[]} */
export const CONFLICTS = [
  {
    id: 'ukraine',
    koreaImpact: {
      level: 'MEDIUM',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '2022년 러시아산 공급 불안으로 원유·유연탄 급등',
      keySectors: ['에너지', '곡물·식품', '비료·원자재'],
      summary: '대러 교역이 줄고, 원자재·곡물 급등이 식품 물가로 번짐',
      indicators: [
        { label: '대러 교역 · 2022', value: '-23%' },
        { label: '원유·유연탄 · 발발 1주', value: '+20~80%' },
        { label: '가공식품 물가 · 추정', value: '+3.4~6.8%' },
      ],
      indicatorNote: '추가 상승 압력(추정): 외식 +0.6~1.2% · 배합사료 +5.3~10.6%',
      indicatorSource: '한국무역협회 · 한국건설산업연구원 · 한국농촌경제연구원(2022)',
    },
    name: '러시아–우크라이나 전쟁',
    region: '우크라이나 동부·남부',
    coordinates: [35.2, 48.4],
    countryCodes: ['804'],
    queryKeywords: ['Ukraine strike', 'Ukraine drone attack', 'Kyiv power plant'],
    newsQueryKo: koQuery('우크라이나', ['전쟁', '공습', '포격', '미사일', '드론', '타격', '전선', '러시아군']),
    matchKeywords: ['우크라', '러시아', '젤렌스키', '푸틴', '크림', '돈바스', 'ukraine', 'ukrainian', 'russia', 'russian'],
    status: 'ongoing',
    startDate: '2022-02-24',
    endDate: null,
    belligerents: {
      aggressor: ['러시아'],
      defender: ['우크라이나'],
    },
    destroyedFacilities: [
      { type: 'power', name: '카호우카 수력발전소·댐', note: '2023년 6월 붕괴, 하류 침수', coords: [33.37, 46.78] },
      { type: 'power', name: '트리필스카 화력발전소', note: '2024년 4월 미사일 공격으로 파괴 (키이우주)', coords: [30.75, 50.13] },
      { type: 'bridge', name: '안토니우카 교량', note: '드니프로강 도하로 차단', coords: [32.72, 46.67] },
      { type: 'port', name: '오데사 항 곡물 터미널', note: '2023년 7월 이후 반복 타격으로 저장·선적 설비 손상', coords: [30.74, 46.49] },
      { type: 'residential', name: '마리우폴 시가지', note: '2022년 봄 포위전으로 주거 건물 대부분 파손', coords: [37.55, 47.1] },
    ],
    economicLoss: {
      amountUsd: 176_000_000_000,
      description: '주택·교통·에너지 등 직접 물적 피해 기준. 복구 비용은 이보다 크게 추산된다.',
    },
    background:
      '2014년 러시아의 크림반도 병합과 돈바스 분쟁 이후 갈등이 이어졌다. 우크라이나의 NATO 가입 추진 등을 둘러싼 대립 끝에 2022년 2월 24일 러시아가 전면 침공했다.',
    development:
      '러시아군은 개전 초 키이우 점령에 실패하고 북부에서 물러났다. 2022년 가을 우크라이나가 하르키우주와 헤르손을 되찾은 뒤로는 동부·남부 전선의 소모전과 에너지 기반시설에 대한 장거리 타격이 반복됐다.',
    summary:
      '전선의 소모전과 장거리 타격이 이어지는 가운데 포로 교환과 종전 논의가 병행되고 있다. 최신 동향은 위 타임라인의 뉴스 항목을 참고.',
    timeline: [
      { date: '2022-02-24', title: '러시아, 우크라이나 전면 침공 개시', target: '키이우·하르키우·헤르손 등 전역', impact: '수도 인근까지 지상군 진입', district: '키이우', coords: [30.52, 50.45], severity: 'high' },
      { date: '2022-05-20', title: '마리우폴 함락', target: '아조우스탈 제철소', impact: '석 달 가까운 포위전 끝에 수비대 항복', district: '마리우폴', facility: '아조우스탈 제철소', coords: [37.61, 47.1], severity: 'high' },
      { date: '2022-10-08', title: '크림대교 폭발', target: '케르치 해협 크림대교', impact: '도로 상판 일부 붕괴, 통행 일시 중단', district: '크림대교', coords: [36.53, 45.3], severity: 'medium' },
      { date: '2022-11-11', title: '우크라이나군, 헤르손 탈환', target: '헤르손 시', impact: '러시아군 드니프로강 동안으로 철수', district: '헤르손', coords: [32.62, 46.64], severity: 'medium' },
      { date: '2023-06-06', title: '카호우카 댐 붕괴', target: '카호우카 수력발전소·댐', impact: '하류 광범위 침수, 저수지 고갈', district: '노바카호우카', facility: '카호우카 댐', coords: [33.37, 46.78], severity: 'high' },
      { date: '2024-02-17', title: '우크라이나군, 아우디이우카에서 철수', target: '도네츠크주 아우디이우카', impact: '러시아군이 도시 장악', district: '아우디이우카', coords: [37.75, 48.14], severity: 'medium' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'sudan',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '제한적',
      keySectors: [],
      summary: '한국과의 교역 비중이 작아 직접 영향은 제한적',
    },
    name: '수단 내전',
    region: '수단 하르툼·다르푸르',
    coordinates: [32.53, 15.5],
    countryCodes: ['729'],
    queryKeywords: ['Sudan RSF', 'El Fasher', 'Khartoum attack'],
    newsQueryKo: koQuery('수단', ['내전', '교전', '공습', '포격', '반군', '군부', 'RSF', '신속지원군', '사상자']),
    matchKeywords: [/(?<!(교통|이동|결제|지급|운송|통신|생계|모든|온갖|가능한|유일한|최후의|마지막|외교적|법적|군사적|강경|대응|보복|압박|방어|공격|억제|협상|운반|전달|투자|재테크|소통) ?)수단/, '신속지원군', '다르푸르', 'rsf', 'sudan', 'sudanese', 'darfur'],
    status: 'ongoing',
    startDate: '2023-04-15',
    endDate: null,
    belligerents: {
      aggressor: ['신속지원군(RSF)'],
      defender: ['수단 정부군(SAF)'],
    },
    destroyedFacilities: [
      { type: 'airport', name: '하르툼 국제공항', note: '개전 첫날부터 교전, 활주로·터미널 파손', coords: [32.553, 15.59] },
      { type: 'bridge', name: '샴바트 교량', note: '2023년 11월 붕괴, 옴두르만–바흐리 연결 차단', coords: [32.52, 15.65] },
      { type: 'fuel', name: '알자일리 정유소', note: '교전과 화재로 가동 중단', coords: [32.62, 16.25] },
      { type: 'hospital', name: '엘파셰르 병원', note: '포위전 중 반복 피격, 다수 운영 불능', coords: [25.35, 13.63] },
      { type: 'residential', name: '옴두르만 주거 지구', note: '시가전으로 광범위 파괴', coords: [32.48, 15.65] },
    ],
    economicLoss: {
      amountUsd: 30_000_000_000,
      description: '수도권 기반시설 파괴와 농업·교역 중단에 따른 손실 추정.',
    },
    background:
      '2019년 바시르 정권이 무너진 뒤 민정 이양이 추진됐으나 2021년 10월 군부가 다시 쿠데타를 일으켰다. 이후 정부군 수장 부르한과 신속지원군(RSF) 수장 다갈로가 RSF의 정규군 통합 문제 등으로 대립했고, 2023년 4월 15일 하르툼에서 무력 충돌이 시작됐다.',
    development:
      '수도권 시가전이 다르푸르와 중부로 번졌다. RSF는 2023년 말 와드마다니를 장악했고, 정부군은 2025년 3월 하르툼 대통령궁을 되찾았다. 2025년 10월에는 RSF가 오랜 포위 끝에 엘파셰르를 장악했다.',
    summary:
      '정부군과 신속지원군의 대치가 이어지고 있다. 대규모 피란과 식량 위기가 겹쳐 인도적 상황이 매우 나쁘다.',
    timeline: [
      { date: '2023-04-15', title: '하르툼에서 정부군–신속지원군 무력 충돌 발발', target: '하르툼 국제공항·대통령궁 일대', impact: '수도 전역 시가전', district: '하르툼', coords: [32.55, 15.59], severity: 'high' },
      { date: '2023-06-14', title: '서다르푸르 주지사 피살', target: '엘제네이나', impact: '도시에서 대규모 민간인 피해와 피란 발생', district: '엘제네이나', coords: [22.45, 13.45], severity: 'high' },
      { date: '2023-12-18', title: '신속지원군, 와드마다니 진입·장악', target: '게지라주 주도 와드마다니', impact: '피란민 수십만 명 재이동', district: '와드마다니', coords: [33.52, 14.4], severity: 'medium' },
      { date: '2025-03-21', title: '정부군, 하르툼 대통령궁 탈환', target: '하르툼 대통령궁', impact: '수도 중심부 통제권 회복', district: '하르툼', facility: '대통령궁', coords: [32.53, 15.61], severity: 'medium' },
      { date: '2025-10-26', title: '신속지원군, 엘파셰르 장악', target: '북다르푸르 주도 엘파셰르', impact: '장기간 포위 끝 함락, 민간인 피해 보고', district: '엘파셰르', coords: [25.35, 13.63], severity: 'high' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'myanmar',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '제한적',
      keySectors: ['현지 진출 기업'],
      summary: '현지에 진출한 기업의 사업 위험 외에는 영향이 제한적',
    },
    name: '미얀마 내전',
    region: '미얀마 샨·라카인·사가잉',
    coordinates: [96.1, 21.9],
    countryCodes: ['104'],
    queryKeywords: ['Myanmar junta airstrike', 'Myanmar military', 'Myanmar rebels'],
    newsQueryKo: koQuery('미얀마', ['내전', '교전', '공습', '포격', '반군', '군부', '무력', '사상자']),
    newsDays: 7,
    matchKeywords: ['미얀마', 'myanmar', 'burma'],
    status: 'ongoing',
    startDate: '2021-02-01',
    endDate: null,
    belligerents: {
      aggressor: ['미얀마 군부(국가행정평의회)'],
      defender: ['국민통합정부(NUG)·시민방위군', '소수민족 무장 조직 연합'],
    },
    destroyedFacilities: [
      { type: 'residential', name: '사가잉 파지지 마을', note: '2023년 4월 공습으로 주민 다수 사망 (좌표는 대략)', coords: [95.4, 23.2] },
      { type: 'other', name: '사가잉 렛옛꼰 마을 학교', note: '2022년 9월 헬기 공격 피해 (좌표는 대략)', coords: [95.15, 22.47] },
      { type: 'military', name: '라시오 북동부사령부', note: '2024년 8월 저항 세력에 함락', coords: [97.75, 22.94] },
      { type: 'airport', name: '탄드웨 공항', note: '2024년 교전 중 아라칸군이 점령, 운영 중단', coords: [94.3, 18.46] },
    ],
    economicLoss: {
      amountUsd: 12_000_000_000,
      description: '쿠데타 이후 성장 손실과 국경 교역 차질을 합한 추정.',
    },
    background:
      '2020년 11월 총선에서 아웅산 수치의 민주주의민족동맹(NLD)이 압승하자 군부는 부정선거를 주장했고, 2021년 2월 1일 쿠데타로 수치 등 정부 인사를 구금했다. 전국적인 민주화 시위를 군이 유혈 진압하면서 무장 저항으로 번졌다.',
    development:
      '민주 진영의 국민통합정부(NUG)와 시민방위군이 소수민족 무장 조직과 손잡았다. 2023년 10월 삼형제동맹의 "1027 작전" 이후 군부는 샨주 북부와 라카인주에서 거점을 잇달아 잃었고, 2024년 8월에는 라시오의 북동부사령부가 함락됐다.',
    summary:
      '군부와 저항 세력의 교전이 국경 지대를 중심으로 계속된다. 군부는 공습에 의존하고 있으며 주요 교역로의 통제권이 자주 바뀐다.',
    timeline: [
      { date: '2021-02-01', title: '군부 쿠데타, 아웅산 수치 구금', target: '네피도 정부·의회', impact: '비상사태 선포, 민선 정부 붕괴', district: '네피도', coords: [96.13, 19.76], severity: 'high' },
      { date: '2021-03-27', title: '"국군의 날" 시위 유혈 진압', target: '양곤·만달레이 등 전국 시위대', impact: '하루 동안 100명 넘게 사망', district: '양곤', coords: [96.16, 16.84], severity: 'high' },
      { date: '2022-09-16', title: '사가잉 렛옛꼰 마을 학교 헬기 공격', target: '마을 학교', impact: '어린이 포함 민간인 사망', district: '사가잉', facility: '마을 학교', coords: [95.15, 22.47], severity: 'medium' },
      { date: '2023-04-11', title: '사가잉 파지지 마을 공습', target: '마을 행사장', impact: '민간인 다수 사망 (쿠데타 이후 최대 규모 공습 피해 중 하나)', district: '사가잉', facility: '파지지 마을', coords: [95.4, 23.2], severity: 'high' },
      { date: '2023-10-27', title: '삼형제동맹 "1027 작전" 개시', target: '샨주 북부 군부 거점·국경 교역로', impact: '국경 도시와 초소 다수 상실', district: '샨주 북부', coords: [98.87, 23.48], severity: 'medium' },
      { date: '2024-08-03', title: '라시오 북동부사령부 함락', target: '라시오 북동부사령부', impact: '지역 사령부가 저항 세력에 넘어간 첫 사례', district: '라시오', facility: '북동부사령부', coords: [97.75, 22.94], severity: 'high' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'gaza',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '중동 확전 우려 시 유가 변동성 확대',
      keySectors: ['원유·에너지', '건설·플랜트'],
      summary: '직접 영향은 작지만 중동 전역으로 번지면 에너지 위험이 커짐',
    },
    name: '가자 전쟁',
    region: '가자 지구·이스라엘 남부',
    coordinates: [34.4, 31.42],
    countryCodes: ['376', '275'],
    queryKeywords: ['Gaza ceasefire', 'Gaza strike', 'Gaza aid'],
    newsQueryKo: koQuery('가자지구', ['전쟁', '공습', '포격', '휴전', '하마스', '이스라엘군', '사상자', '구호']),
    matchKeywords: ['가자', '하마스', '이스라엘', '팔레스타인', 'gaza', 'hamas', 'israel', 'israeli', 'palestinian'],
    status: 'ceasefire',
    startDate: '2023-10-07',
    endDate: null,
    belligerents: {
      aggressor: ['하마스 등 가자 무장 조직 (2023.10.7 기습)'],
      defender: ['이스라엘 (가자 공습·지상 작전)'],
    },
    destroyedFacilities: [
      { type: 'residential', name: '가자시티 주거지', note: '건물 대다수 파손', coords: [34.46, 31.5] },
      { type: 'hospital', name: '알시파 병원', note: '두 차례 군사 작전으로 기능 상실', coords: [34.44, 31.52] },
      { type: 'power', name: '가자 발전소', note: '개전 직후 연료 차단으로 가동 중단', coords: [34.4, 31.44] },
      { type: 'port', name: '가자 어항', note: '시설 파괴', coords: [34.43, 31.52] },
      { type: 'residential', name: '이스라엘 남부 접경 마을(베에리 등)', note: '2023년 10월 7일 기습 당시 피해', coords: [34.49, 31.42] },
    ],
    economicLoss: {
      amountUsd: 53_000_000_000,
      description: '가자 지구 재건·복구 소요 추정. 이스라엘 측 전비와 경제 손실은 별도.',
    },
    background:
      '2007년 하마스가 가자 지구를 장악한 뒤 이스라엘·이집트의 봉쇄와 무력 충돌이 반복됐다. 2023년 10월 7일 하마스 등 무장 조직이 이스라엘 남부를 기습해 약 1,200명이 숨지고 250여 명이 인질로 끌려가면서 전쟁이 시작됐다.',
    development:
      '이스라엘은 대규모 공습에 이어 가자 북부와 칸유니스, 라파로 지상 작전을 넓혔다. 2023년 11월과 2025년 1월 두 차례 휴전·인질 교환이 있었으나 교전이 재개됐고, 2025년 10월 다시 휴전이 발효됐다.',
    summary:
      '휴전 합의가 유지되고 있으나 산발적 충돌과 합의 위반 공방이 이어진다. 구호 물자 반입과 재건 방식이 핵심 쟁점이다.',
    timeline: [
      { date: '2023-10-07', title: '하마스, 이스라엘 남부 기습', target: '접경 마을·군 기지·음악 축제장', impact: '약 1,200명 사망, 250여 명 인질', district: '이스라엘 남부', coords: [34.47, 31.39], severity: 'high' },
      { date: '2023-10-27', title: '이스라엘, 가자 지상 작전 확대', target: '가자 북부', impact: '가자시티 포위로 이어짐', district: '가자 북부', coords: [34.5, 31.54], severity: 'high' },
      { date: '2023-11-24', title: '첫 일시 휴전·인질 교환', target: '라파 국경 검문소', impact: '일주일간 인질과 수감자 맞교환', district: '라파', coords: [34.25, 31.25], severity: 'low' },
      { date: '2024-05-07', title: '이스라엘군, 라파 검문소 장악', target: '라파 국경 검문소(가자 쪽)', impact: '라파 지상 작전 시작, 구호 반입 차질', district: '라파', coords: [34.25, 31.29], severity: 'medium' },
      { date: '2025-01-19', title: '휴전 발효 (같은 해 3월 교전 재개)', target: '가자 전역', impact: '인질·수감자 교환 재개', severity: 'low' },
      { date: '2025-10-10', title: '휴전 다시 발효', target: '가자 전역', impact: '생존 인질 석방, 이스라엘군 일부 후퇴', severity: 'low' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'korea',
    koreaImpact: {
      level: 'MEDIUM',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: null,
      keySectors: ['금융·외환', '방위산업', '관광'],
      summary: '긴장이 높아지면 원화와 투자심리에 영향, 대체로 단기 변동',
    },
    name: '한반도 정전 체제',
    region: '한반도 군사분계선',
    coordinates: [127.0, 38.0],
    countryCodes: ['410', '408'],
    queryKeywords: ['North Korea missile', 'Korean Peninsula', 'Korea DMZ'],
    newsQueryKo: koQuery('북한', ['미사일', '발사', '도발', '핵', '탄도', '군사분계선', '포격', '훈련']),
    matchKeywords: ['북한', '김정은', '한반도', '군사분계선', '남북', '합참', 'dmz', 'north korea', 'north korean', 'korean peninsula'],
    status: 'ceasefire',
    startDate: '1950-06-25',
    endDate: null,
    belligerents: {
      aggressor: ['북한', '중국(참전)'],
      defender: ['대한민국', '유엔군(미국 등 16개국)'],
    },
    destroyedFacilities: [
      { type: 'bridge', name: '한강 인도교', note: '1950년 6월 28일 폭파', coords: [126.958, 37.517] },
      { type: 'power', name: '수풍 수력발전소', note: '1952년 6월 유엔군 공습 피해', coords: [124.96, 40.46] },
      { type: 'residential', name: '서울 시가지', note: '네 차례 주인이 바뀌며 대부분 파괴', coords: [126.98, 37.57] },
      { type: 'residential', name: '평양 시가지', note: '전쟁 중 폭격으로 대부분 파괴', coords: [125.75, 39.03] },
      { type: 'industry', name: '흥남 공업 지대', note: '공습과 1950년 12월 철수 작전 중 파괴', coords: [127.62, 39.83] },
    ],
    economicLoss: {
      amountUsd: 3_000_000_000,
      description: '1953년 정전 당시 남측 물적 피해 추정(당시 화폐 가치).',
    },
    background:
      '1945년 해방과 함께 38선을 경계로 남북이 나뉘었고, 1948년 각각 정부가 들어섰다. 1950년 6월 25일 북한군이 38선 전역에서 남침하면서 전쟁이 시작됐다.',
    development:
      '유엔군은 낙동강 방어선에서 버틴 뒤 1950년 9월 인천상륙작전으로 전세를 뒤집었으나, 10월 중국군이 참전하면서 전선이 다시 내려왔다. 1951년 이후에는 38선 부근에서 고지전이 이어졌다.',
    summary:
      '1953년 7월 27일 정전협정 이후 평화협정 없이 휴전 상태가 이어지고 있다. 미사일 시험과 접경 지역 긴장이 주기적으로 높아진다.',
    timeline: [
      { date: '1950-06-25', title: '북한군 남침, 한국전쟁 발발', target: '38선 전역', impact: '사흘 만에 서울 함락', district: '개성', coords: [126.55, 37.97], severity: 'high' },
      { date: '1950-06-28', title: '한강 인도교 폭파', target: '한강 인도교', impact: '피란민 피해, 한강 이북 국군 퇴로 차단', district: '서울', facility: '한강 인도교', coords: [126.958, 37.517], severity: 'high' },
      { date: '1950-09-15', title: '인천상륙작전', target: '인천 월미도·시가지', impact: '9월 28일 서울 수복으로 이어짐', district: '인천', coords: [126.62, 37.47], severity: 'medium' },
      { date: '1950-10-25', title: '중국군 참전', target: '평안북도 운산 일대 유엔군', impact: '유엔군 후퇴, 이듬해 1·4 후퇴로 이어짐', district: '운산', coords: [125.8, 40.1], severity: 'medium' },
      { date: '1953-07-27', title: '정전협정 체결', target: '판문점', impact: '군사분계선과 비무장지대 설정', district: '판문점', coords: [126.68, 37.96], severity: 'low' },
      { date: '2010-11-23', title: '연평도 포격', target: '연평도 군부대·민가', impact: '군인 2명·민간인 2명 사망', district: '연평도', coords: [125.7, 37.67], severity: 'medium' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'karabakh',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: null,
      keySectors: [],
      summary: '교전이 끝나 한국 경제에 미치는 영향은 제한적',
    },
    name: '나고르노카라바흐 분쟁',
    region: '아제르바이잔·아르메니아',
    coordinates: [46.75, 39.82],
    countryCodes: ['031', '051'],
    queryKeywords: ['Armenia Azerbaijan peace', 'Nagorno-Karabakh'],
    newsQueryKo: koQuery('(아르메니아 OR 아제르바이잔 OR 나고르노카라바흐)', ['평화협정', '교전', '충돌', '휴전', '국경', '군사']),
    matchKeywords: ['아르메니아', '아제르바이잔', '카라바흐', 'armenia', 'armenian', 'azerbaijan', 'azerbaijani', 'karabakh'],
    status: 'ended',
    startDate: '2020-09-27',
    endDate: '2023-09-20',
    belligerents: {
      aggressor: ['아제르바이잔'],
      defender: ['아르메니아', '아르차흐(나고르노카라바흐) 자치 세력'],
    },
    destroyedFacilities: [
      { type: 'residential', name: '스테파나케르트 주거지', note: '2020년 포격 피해, 2023년 주민 이탈', coords: [46.75, 39.82] },
      { type: 'heritage', name: '슈샤 가잔체초츠 대성당', note: '2020년 10월 포격으로 손상', coords: [46.748, 39.759] },
      { type: 'residential', name: '간자 주거지(아제르바이잔)', note: '2020년 10월 미사일 피격', coords: [46.36, 40.68] },
      { type: 'bridge', name: '라츤 회랑 도로', note: '2022년 12월부터 봉쇄로 통행 차단', coords: [46.55, 39.64] },
    ],
    economicLoss: {
      amountUsd: 5_000_000_000,
      description: '2020년 전쟁과 2023년 작전의 물적 피해 및 피란민 정착 비용 추정.',
    },
    background:
      '소련 말기 아제르바이잔 안의 아르메니아계 다수 지역인 나고르노카라바흐의 귀속을 두고 충돌이 시작됐다. 1994년까지 이어진 1차 전쟁에서 아르메니아계가 이 지역과 주변을 장악했고, 2020년 9월 27일 아제르바이잔이 탈환 공세에 나섰다.',
    development:
      '44일간의 전쟁에서 아제르바이잔이 슈샤 등 상당 지역을 되찾았고 2020년 11월 러시아 중재로 휴전했다. 2022년 12월부터 라츤 회랑이 봉쇄돼 역내 물자가 끊겼다.',
    summary:
      '2023년 9월 아제르바이잔의 군사 작전으로 자치 세력이 해산하며 교전이 끝났다. 이후 양국은 평화협정 문안에 합의하고 후속 절차를 밟고 있다.',
    timeline: [
      { date: '2020-09-27', title: '아제르바이잔 공세 개시 (2차 전쟁)', target: '접촉선 전역', impact: '44일간 교전', district: '스테파나케르트', coords: [46.75, 39.82], severity: 'high' },
      { date: '2020-11-10', title: '슈샤 함락 직후 러시아 중재 휴전', target: '슈샤', impact: '아제르바이잔이 탈환 지역 유지, 러시아 평화유지군 배치', district: '슈샤', coords: [46.75, 39.76], severity: 'medium' },
      { date: '2022-12-12', title: '라츤 회랑 봉쇄 시작', target: '아르메니아–카라바흐 연결 도로', impact: '식량·의약품·연료 반입 차단', district: '라츤', coords: [46.55, 39.64], severity: 'medium' },
      { date: '2023-09-19', title: '아제르바이잔 군사 작전 개시', target: '역내 방어 진지·통신 시설', impact: '하루 만에 방어선 붕괴', district: '스테파나케르트', coords: [46.75, 39.82], severity: 'high' },
      { date: '2023-09-20', title: '휴전 합의', target: '자치 세력', impact: '무장 해제 수용, 이후 주민 대부분 아르메니아로 이동', severity: 'low' },
      { date: '2023-09-28', title: '자치 세력 해산 발표', target: '아르차흐 자치 기구', impact: '2024년 1월 1일부로 해산' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'iraq',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: null,
      keySectors: ['건설·플랜트', '원유·에너지'],
      summary: '종전. 이라크는 원유 도입·건설 수주 상대국으로 정세 점검 대상',
    },
    name: '이라크 전쟁',
    region: '이라크',
    coordinates: [44.37, 33.31],
    countryCodes: ['368'],
    queryKeywords: [], // 오래전에 끝난 분쟁이라 최근 뉴스를 수집하지 않는다
    status: 'ended',
    startDate: '2003-03-20',
    endDate: '2011-12-18',
    belligerents: {
      aggressor: ['미국', '영국 등 다국적군'],
      defender: ['이라크(후세인 정권)', '이후 저항·무장 세력'],
    },
    destroyedFacilities: [
      { type: 'power', name: '바그다드 전력·통신 시설', note: '개전 초 공습으로 마비', coords: [44.37, 33.31] },
      { type: 'bridge', name: '바그다드 티그리스강 교량', note: '교전·폭탄 공격으로 여러 곳 손상', coords: [44.39, 33.33] },
      { type: 'airport', name: '바그다드 국제공항', note: '2003년 4월 교전으로 손상', coords: [44.23, 33.26] },
      { type: 'port', name: '움카스르 항', note: '개전 초 교전·기뢰로 운영 중단', coords: [47.93, 30.03] },
      { type: 'heritage', name: '이라크 국립박물관', note: '2003년 4월 약탈 피해', coords: [44.385, 33.328] },
      { type: 'heritage', name: '사마라 알아스카리 사원', note: '2006년 2월 폭파로 황금 돔 붕괴', coords: [43.87, 34.2] },
    ],
    economicLoss: {
      amountUsd: 1_100_000_000_000,
      description: '미국의 직접 전비와 이라크 기반시설 피해를 합한 추정.',
    },
    background:
      '9·11 테러 이후 미국 부시 행정부는 후세인 정권이 대량살상무기를 보유하고 테러 조직과 연계돼 있다고 주장했다. 유엔 안보리의 명시적 무력 사용 승인 없이 2003년 3월 20일 미국·영국 주도 다국적군이 침공했고, 대량살상무기는 끝내 발견되지 않았다.',
    development:
      '개전 3주 만에 바그다드가 함락됐으나 이후 저항 세력의 공격과 종파 갈등이 커졌다. 2006년 사마라 알아스카리 사원 폭파를 계기로 종파 간 유혈 충돌이 격화됐고, 미국은 2007년 병력을 증파했다.',
    summary:
      '2011년 12월 미군 철수로 공식 종료됐다. 전후 치안 공백은 이후 역내 불안정의 배경이 됐다.',
    timeline: [
      { date: '2003-03-20', title: '다국적군 침공 개시', target: '바그다드 지휘·통신 시설', impact: '공습과 함께 남부에서 지상군 진입', district: '바그다드', coords: [44.37, 33.31], severity: 'high' },
      { date: '2003-04-09', title: '바그다드 함락', target: '바그다드 피르도스 광장', impact: '후세인 동상 철거, 정권 붕괴', district: '바그다드', facility: '피르도스 광장', coords: [44.42, 33.31], severity: 'high' },
      { date: '2003-12-13', title: '사담 후세인 체포', target: '티크리트 인근 아드다우르', impact: '2006년 12월 처형', district: '티크리트 인근', coords: [43.79, 34.45], severity: 'low' },
      { date: '2004-11-07', title: '2차 팔루자 전투 개시', target: '팔루자 시가지', impact: '전쟁 중 가장 격렬한 시가전, 시가지 대부분 파손', district: '팔루자', coords: [43.78, 33.35], severity: 'high' },
      { date: '2006-02-22', title: '사마라 알아스카리 사원 폭파', target: '알아스카리 사원', impact: '황금 돔 붕괴, 종파 간 유혈 충돌 격화', district: '사마라', facility: '알아스카리 사원', coords: [43.87, 34.2], severity: 'high' },
      { date: '2011-12-18', title: '마지막 미군 부대 철수', target: '쿠웨이트 국경', impact: '전쟁 공식 종료' },
    ],
    lastUpdated: '2026-12-30',
  },
  // 교전 없는 임박·우려 상태
  {
    id: 'taiwan-strait',
    koreaImpact: {
      level: 'HIGH',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '충돌 시 해상 운임·원자재 변동성 확대 우려',
      keySectors: ['반도체', '해상물류', '전자·부품'],
      summary: '실제 교전은 없음. 충돌·봉쇄 시 주요 해상로와 반도체 공급망에 직접 충격',
    },
    name: '대만 해협 긴장',
    region: '대만·대만 해협',
    coordinates: [120.96, 23.7],
    countryCodes: ['158'],
    queryKeywords: ['Taiwan Strait military', 'PLA Taiwan'],
    newsQueryKo: koQuery('대만', ['해협', '중국군', '군사', '훈련', '봉쇄', '침공', '무력', '전투기', '함정']),
    matchKeywords: ['대만', '타이완', '양안', 'taiwan', 'taiwanese'],
    status: 'imminent',
    startDate: '2022-08-04', // 포위 훈련이 시작된 날을 긴장 고조의 기점으로 잡았다
    endDate: null,
    belligerents: {
      aggressor: ['중국'],
      defender: ['대만'],
    },
    destroyedFacilities: [],
    economicLoss: {
      amountUsd: null,
      description: '교전 피해 없음. 군사 훈련에 따른 해상·항공 운송 차질은 산정하지 않았다.',
    },
    background:
      '1949년 국공내전 끝에 중화민국 정부가 대만으로 옮겨 간 뒤 양안은 분단 상태다. 중국은 대만을 자국 영토로 보고 무력 사용 가능성을 배제하지 않으며, 대만은 이를 받아들이지 않는다.',
    development:
      '1995~96년 미사일 위기 이후 한동안 잠잠하던 긴장은 2022년 8월 펠로시 미국 하원의장의 대만 방문 직후 중국군의 포위 훈련으로 다시 높아졌다. 이후 "연합리검"(2023·2024), "해협뇌정"(2025) 등 대규모 훈련이 거듭됐다.',
    summary:
      '실제 교전은 없다. 중국 군용기·함정의 상시 활동과 대만을 둘러싼 대규모 훈련이 반복되며 긴장이 이어진다.',
    timeline: [
      { date: '2022-08-04', title: '펠로시 방문 직후 대만 포위 실사격 훈련', target: '대만 주변 6개 해역', impact: '탄도미사일 발사, 선박·항공편 우회', district: '핑탄', coords: [119.79, 25.5], severity: 'high' },
      { date: '2023-04-08', title: '"연합리검" 훈련', target: '대만 주변 해·공역', impact: '사흘간 포위·타격 연습', severity: 'medium' },
      { date: '2024-05-23', title: '"연합리검-2024A" 훈련', target: '대만 본섬과 진먼·마쭈 주변', impact: '라이칭더 총통 취임 사흘 뒤 실시', district: '진먼', coords: [118.32, 24.44], severity: 'medium' },
      { date: '2024-10-14', title: '"연합리검-2024B" 훈련', target: '대만 주변 해·공역', impact: '하루 동안 군용기 최다 규모 투입', severity: 'medium' },
      { date: '2025-04-01', title: '"해협뇌정-2025A" 훈련', target: '대만 해협 중부·남부', impact: '봉쇄·정밀 타격 연습', severity: 'medium' },
    ],
    lastUpdated: '2026-12-30',
  },
  // 실제 보도를 바탕으로 직접 정리한 항목 (목업 아님). 초기 보도라 세부 내용은 바뀔 수 있다
  {
    id: 'us-cuba-2026',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '제한적',
      keySectors: [],
      summary: '원유 공급 비중이 작아 직접 영향은 제한적. 지정학 위험은 점검 필요',
    },
    name: '미국–쿠바 군사 충돌',
    region: '쿠바 아바나',
    coordinates: [-82.3666, 23.1136],
    countryCodes: ['192'],
    queryKeywords: ['US strikes Cuba', 'Cuba airstrikes Havana', 'US Cuba conflict'],
    newsQueryKo: koQuery('쿠바', ['공습', '미군', '군사', '봉쇄', '제재', '침공', '타격', '안보리', '충돌']),
    matchKeywords: ['쿠바', '아바나', 'cuba', 'cuban', 'havana'],
    provenance: 'curated',
    status: 'ongoing',
    startDate: '2026-12-28',
    endDate: null,
    belligerents: {
      aggressor: ['미국'],
      defender: ['쿠바'],
    },
    destroyedFacilities: [
      { type: 'port', name: '아바나 항 해군 조선소', note: '미국 측 발표 기준. 피해 규모는 독립적으로 확인되지 않음 (좌표는 아바나 항 기준)', coords: [-82.34, 23.13] },
      { type: 'other', name: '아바나 항 군사 시설(창고)', note: '미국 측은 드론 보관·시험 시설이라고 주장, 쿠바는 부인 (좌표는 아바나 항 기준)', coords: [-82.35, 23.12] },
    ],
    economicLoss: {
      amountUsd: null,
      description: '산정 중 (원유 공급 비중 제한적, 지정학적 리스크 모니터링)',
    },
    background:
      '1959년 쿠바 혁명 이후 미국은 1961년 쿠바와 단교했고, 1962년 미사일 위기를 거치며 금수 조치와 적대 관계가 60년 넘게 이어졌다. 2015년 국교를 회복했으나 다시 악화됐고, 2026년 초부터 미국은 쿠바 연료 공급 차단 등 압박을 강화했다. 미국은 아바나의 시설이 공격용 드론과 관련돼 있다고 주장했다.',
    development:
      '2026년 12월 28일(현지 시각) 미군이 아바나의 군사 시설과 해군 조선소를 제한적으로 공습했다. 쿠바는 미국의 주장을 부인하며 부당한 공격이라고 규정하고 미국과의 외교 관계 단절을 발표했다.',
    summary:
      '미국은 추가 공습 계획은 없다고 하면서도 쿠바가 보복하면 더 강하게 대응하겠다고 밝혀 추가 군사 조치 가능성은 열려 있다. 초기 보도라 세부 내용은 바뀔 수 있다.',
    timeline: [
      {
        date: '2026-12-28',
        title: '미군, 아바나 군사 시설·해군 조선소 공습',
        target: '아바나 항 군사 시설 및 해군 조선소',
        impact: '쿠바 측 발표 부상 1명',
        district: '아바나 (Havana)',
        facility: '군사 시설 및 해군 조선소',
        coords: [-82.35, 23.13],
        severity: 'high',
        sourceName: 'CBS News',
        sourceUrl: 'https://www.cbsnews.com/news/cuba-us-military-strikes/',
      },
      {
        date: '2026-12-28',
        title: '미국 FAA, 쿠바 영공 비행 제한 유지',
        target: '미국 항공사의 쿠바 영공 이용',
        impact: '카리브해 노선 결항·우회',
        sourceName: 'Flightradar24',
        sourceUrl: 'https://www.flightradar24.com/blog/aviation-news/airspace-restrictions-in-place-following-us-strikes-on-cuba/',
      },
      {
        date: '2026-12-28',
        title: '쿠바, 유엔 긴급회의 소집 요청',
        target: '유엔 안전보장이사회',
        impact: '12월 29일 긴급회의 예정',
        sourceName: 'Il Sole 24 ORE',
        sourceUrl: 'https://en.ilsole24ore.com/art/trump-attacks-cuba-cbs-says-no-further-operations-are-planned-AJMYxeyC',
      },
    ],
    lastUpdated: '2026-12-30',
  },
  // ── 2000년대 이후 주요 현대 분쟁 ──
  // 2026년 사건은 2026년 말 보도를 바탕으로 정리했다. 세부 내용은 바뀔 수 있다
  {
    id: 'us-iran',
    // 환율: 2026-07-02 주간거래 종가(고점), 2026-12-30 종가. 유가: EIA 현물 2026-02-27 → 04-07 (2차 인용)
    koreaImpact: {
      level: 'HIGH',
      fxPeak: '1,555.8원',
      fxCurrent: '1,333원대',
      oilImpact: '브렌트유 현물 배럴당 71달러대 → 최고 138달러 급등',
      keySectors: ['원유·에너지', '해상물류', '석유화학'],
      summary: '중동산 원유 의존도 70% 안팎, 호르무즈 봉쇄 시 운임·수입물가 직격',
      indicators: [
        { label: '브렌트 현물 · 2.27→4.7', value: '+94%' },
        { label: '중동산 원유 의존도', value: '약 70%' },
      ],
    },
    name: '미국·이스라엘–이란 전쟁',
    region: '이란·페르시아만',
    coordinates: [51.39, 35.69],
    countryCodes: ['364'],
    queryKeywords: ['Iran strikes', 'US Iran ceasefire', 'Strait of Hormuz'],
    newsQueryKo: koQuery('이란', ['전쟁', '공습', '미사일', '핵시설', '호르무즈', '휴전', '미군', '타격', '제재']),
    matchKeywords: ['이란', '테헤란', '호르무즈', 'iran', 'iranian', 'tehran', 'hormuz'],
    provenance: 'curated',
    status: 'ongoing', // 2026년 7월 휴전 양해각서가 깨진 뒤 공식 휴전이 없고 해상 봉쇄·선박 피격이 이어진다
    startDate: '2025-06-22',
    endDate: null,
    belligerents: {
      aggressor: ['미국', '이스라엘'],
      defender: ['이란'],
    },
    destroyedFacilities: [
      { type: 'military', name: '포르도 우라늄 농축 시설', note: '2025년 6월 미군 벙커버스터 공습. 피해 정도는 평가가 엇갈림', coords: [50.99, 34.88] },
      { type: 'military', name: '나탄즈 농축 시설', note: '2025년 6월 이스라엘·미국 공습', coords: [51.73, 33.72] },
      { type: 'military', name: '이스파한 핵기술센터', note: '2025년 6월 순항미사일 공습', coords: [51.82, 32.57] },
      { type: 'military', name: '알우데이드 공군기지(카타르)', note: '2025년 6월 이란 미사일 공격, 대부분 요격돼 피해 경미', coords: [51.31, 25.12] },
      { type: 'other', name: '테헤란 지도부 시설', note: '2026년 2월 28일 공습. 세부 위치·피해는 확인 필요 (좌표는 테헤란 중심)', coords: [51.39, 35.69] },
    ],
    economicLoss: {
      amountUsd: 91_100_000_000,
      description: '이란의 군사·민간 기반시설 피해 추정(Policy Center for the New South, 2026년 10월). 주변국 손실과 미국 전비(국방부 발표 약 290억 달러, 2026년 5월 기준)는 별도.',
    },
    background:
      '1979년 이란 혁명과 미국 대사관 인질 사건 이후 양국은 단교 상태다. 2018년 미국이 핵합의(JCPOA)에서 탈퇴해 제재를 되살렸고, 2020년 1월 미국이 솔레이마니 사령관을 사살하며 긴장이 커졌다. 2025년 6월 13일 이스라엘이 이란 핵·군사 시설을 공습하면서 직접 충돌로 번졌다.',
    development:
      '2025년 6월 22일 미군이 포르도·나탄즈·이스파한 핵시설을 공습했고, 이틀 뒤 휴전이 이뤄졌다. 2026년 2월 28일 미국과 이스라엘이 다시 대규모 공습에 나서 하메네이 최고지도자 등 지도부가 숨졌고, 이란은 이스라엘과 역내 미군 기지에 보복했다. 40일간의 교전 끝에 4월 8일 파키스탄 중재로 휴전했고 6월 중순 60일 휴전 양해각서를 맺었으나, 7월에 다시 공습이 오가며 흔들렸다.',
    summary:
      '2026년 가을 이후 대규모 공습은 잦아들었고 11월 미국은 군사 행동이 사실상 끝났다고 밝혔다. 그러나 12월 28~29일 보도 기준으로 협상은 교착 상태다. 이란은 제재 해제와 미국의 해상 봉쇄 해제를 협상 조건으로 내걸고 있고, 호르무즈 해협·오만 인근에서 선박 피격 보고가 이어진다.',
    timeline: [
      { date: '2025-06-22', title: '미군, 이란 핵시설 3곳 공습', target: '포르도·나탄즈·이스파한', impact: '미국의 첫 이란 본토 직접 공습', district: '포르도', facility: '농축 시설', coords: [50.99, 34.88], severity: 'high' },
      { date: '2025-06-23', title: '이란, 카타르 알우데이드 미군 기지에 미사일 발사', target: '알우데이드 공군기지', impact: '대부분 요격, 인명 피해 없음', district: '카타르', facility: '알우데이드 기지', coords: [51.31, 25.12], severity: 'low' },
      { date: '2025-06-24', title: '이스라엘–이란 휴전 발효', target: '양국', impact: '12일간의 교전 중단', severity: 'low' },
      { date: '2026-02-28', title: '미국·이스라엘, 이란 대규모 공습 개시', target: '테헤란 지도부·군사 시설', impact: '하메네이 최고지도자 등 지도부 사망 (보도)', district: '테헤란', coords: [51.39, 35.69], severity: 'high' },
      { date: '2026-04-08', title: '파키스탄 중재로 미국–이란 휴전', target: '양국', impact: '40일간 교전 뒤 2주 휴전, 이후 연장', severity: 'low' },
      { date: '2026-12-28', title: '오만 인근 해상에서 유조선 피격 보고', target: '호르무즈 해협 동쪽 항로의 유조선', impact: '영국 해사무역기구(UKMTO) 보고. 기뢰인지 발사체인지는 주장이 엇갈림', district: '오만 인근 해상', coords: [56.6, 25.9], severity: 'medium' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'yemen',
    koreaImpact: {
      level: 'MEDIUM',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '홍해 우회에 따른 운임 변동성 확대',
      keySectors: ['해상물류', '자동차·가전 수출', '원유·에너지'],
      summary: '홍해 항로가 막히면 유럽행 수출의 운송 기간과 운임이 늘어남',
      indicators: [
        { label: '컨테이너 운임지수(SCFI) · 2023.12→2024.1', value: '+122%' },
      ],
      indicatorSource: '상하이발 운임 기준(한국발 운임과 다를 수 있음)',
    },
    name: '예멘 내전·홍해 사태',
    region: '예멘·홍해',
    coordinates: [44.21, 15.35],
    countryCodes: ['887'],
    queryKeywords: ['Houthi attack', 'Yemen strikes', 'Red Sea shipping attack'],
    newsQueryKo: koQuery('(예멘 OR 후티 OR 홍해)', ['반군', '공습', '미사일', '드론', '선박', '공격', '휴전', '내전']),
    matchKeywords: ['예멘', '후티', '홍해', '사나', 'yemen', 'yemeni', 'houthi', 'houthis', 'red sea'],
    status: 'ongoing', // 2026년 7월 휴전이 깨진 뒤 후티–사우디 공습 공방이 이어진다
    startDate: '2014-09-21',
    endDate: null,
    belligerents: {
      aggressor: ['후티 반군(안사르 알라)'],
      defender: ['예멘 정부', '사우디아라비아 주도 연합군', '미국·영국(홍해 작전)'],
    },
    destroyedFacilities: [
      { type: 'port', name: '호데이다 항', note: '연합군·이스라엘 공습으로 크레인·부두 반복 손상', coords: [42.94, 14.83] },
      { type: 'airport', name: '사나 국제공항', note: '여러 차례 공습, 2025년 5월 이스라엘 공습으로 운영 중단', coords: [44.22, 15.48] },
      { type: 'other', name: '사나 장례식장', note: '2016년 10월 연합군 공습, 100명 넘게 사망', coords: [44.21, 15.33] },
      { type: 'fuel', name: '라스이사 유류 터미널', note: '2025년 4월 미군 공습, 2026년 12월 사우디 연합군 공습', coords: [42.67, 15.2] },
      { type: 'residential', name: '사다 시가지', note: '후티 근거지로 장기간 공습 피해', coords: [43.76, 16.94] },
    ],
    economicLoss: {
      amountUsd: 126_000_000_000,
      description: '유엔개발계획(UNDP)이 2021년 11월 발표한 추정: 전쟁으로 6년간 잃은 잠재 경제 성장. 물적 피해 집계가 아니라 모형 추정이며 이후 기간은 포함하지 않는다.',
    },
    background:
      '2011년 "아랍의 봄"으로 살레 대통령이 물러난 뒤 정치 전환이 흔들렸다. 북부의 후티 반군이 세력을 넓혀 2014년 9월 21일 수도 사나를 장악하면서 내전이 시작됐다.',
    development:
      '2015년 3월 사우디아라비아 주도 연합군이 개입해 공습과 봉쇄가 이어졌다. 2022년 4월 유엔 중재 휴전 이후 대규모 교전은 줄었으나, 2023년 11월부터 후티가 가자 전쟁을 이유로 홍해 상선을 공격했고 2024년 1월부터 미국·영국이 후티 거점을 공습했다. 2025년 5월 미국과 후티는 상호 공격 중단에 합의했다.',
    summary:
      '4년간 이어지던 휴전이 2026년 7월 후티의 사우디 아브하 공항 공격을 계기로 깨졌고, 이후 양측이 공습을 주고받고 있다. 12월에도 사우디 주도 연합군의 사다·사나·라스이사 항 공습과 후티의 사우디 남부 전력·에너지 시설 공격 주장이 이어졌다. 사상자 수는 대부분 후티 측 발표다.',
    timeline: [
      { date: '2014-09-21', title: '후티 반군, 수도 사나 장악', target: '사나 정부 청사', impact: '정부가 남부 아덴으로 이동', district: '사나', coords: [44.21, 15.35], severity: 'high' },
      { date: '2015-03-26', title: '사우디 주도 연합군 공습 개시', target: '사나 공항·후티 군사 시설', impact: '내전이 국제전 양상으로 확대', district: '사나', facility: '사나 국제공항', coords: [44.22, 15.48], severity: 'high' },
      { date: '2016-10-08', title: '사나 장례식장 공습', target: '사나 장례식장', impact: '100명 넘게 사망', district: '사나', facility: '장례식장', coords: [44.21, 15.33], severity: 'high' },
      { date: '2022-04-02', title: '유엔 중재 휴전 발효', target: '예멘 전역', impact: '공식 휴전은 10월 만료됐으나 대규모 교전은 재개되지 않음', severity: 'low' },
      { date: '2023-11-19', title: '후티, 홍해에서 화물선 "갤럭시 리더" 나포', target: '홍해 상선', impact: '상선 공격 시작, 선사들 희망봉 우회', district: '호데이다 앞바다', coords: [42.6, 15.0], severity: 'medium' },
      { date: '2026-12-12', title: '사우디 연합군, 사다 구금 시설 공습', target: '사다의 후티 보안·정보기관 구금 시설', impact: '55명 사망·27명 부상 (후티 측 매체 발표)', district: '사다', facility: '구금 시설', coords: [43.76, 16.94], severity: 'high' },
      { date: '2026-12-19', title: '사나 북부 공습, 연합군은 라스이사 항 타격 발표', target: '사나 북부 도로·주유소, 라스이사 항', impact: '사나에서 10명 사망·33명 부상 (후티 보건부 발표)', district: '라스이사', facility: '라스이사 항', coords: [42.67, 15.2], severity: 'high' },
      { date: '2024-01-12', title: '미국·영국, 후티 거점 공습', target: '사나·호데이다 등의 미사일·레이더 시설', impact: '홍해 항행 보호 작전 본격화', district: '호데이다', coords: [42.95, 14.8], severity: 'medium' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'syria',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: null,
      keySectors: ['건설·플랜트'],
      summary: '교역 비중이 작아 직접 영향은 제한적',
    },
    name: '시리아 내전',
    region: '시리아',
    coordinates: [36.29, 33.51],
    countryCodes: ['760'],
    queryKeywords: [],
    newsQueryKo: koQuery('시리아', ['내전', '교전', '공습', '충돌', '과도정부', '이스라엘군', '사상자', '무력']),
    matchKeywords: ['시리아', '다마스쿠스', '알레포', 'syria', 'syrian', 'damascus'],
    status: 'ended',
    startDate: '2011-03-15',
    endDate: '2024-12-08',
    belligerents: {
      aggressor: ['아사드 정권', '러시아·이란(지원)'],
      defender: ['반정부 무장 세력', '쿠르드 주도 시리아민주군(SDF)'],
    },
    destroyedFacilities: [
      { type: 'heritage', name: '알레포 우마이야 모스크 첨탑', note: '2013년 4월 교전 중 붕괴', coords: [37.157, 36.199] },
      { type: 'heritage', name: '팔미라 벨 신전', note: '2015년 8월 이슬람국가(IS)가 폭파', coords: [38.27, 34.55] },
      { type: 'residential', name: '알레포 동부 시가지', note: '2016년 포위·공습으로 광범위 파괴', coords: [37.19, 36.2] },
      { type: 'residential', name: '라카 시가지', note: '2017년 탈환 작전 중 대부분 파괴', coords: [39.01, 35.95] },
      { type: 'residential', name: '홈스 구시가', note: '2012~2014년 포위전 피해', coords: [36.72, 34.73] },
      { type: 'military', name: '샤이라트 공군기지', note: '2017년 4월 미군 순항미사일 공습', coords: [36.94, 34.49] },
    ],
    economicLoss: {
      amountUsd: 216_000_000_000,
      description: '세계은행의 재건 비용 추정(2025년 10월 21일 발표). 추정 범위는 1,400억~3,450억 달러다.',
    },
    background:
      '2011년 3월 "아랍의 봄"의 영향으로 남부 다라에서 반정부 시위가 시작됐다. 아사드 정권이 시위를 무력으로 진압하자 군 이탈자와 반정부 세력이 무장하면서 내전으로 번졌다.',
    development:
      '이슬람국가(IS)의 부상, 2015년 러시아의 군사 개입, 2016년 알레포 함락을 거치며 정권이 주요 도시를 되찾았고 전선은 수년간 굳어졌다. 2024년 11월 말 반군이 북서부에서 전격 공세에 나섰다.',
    summary:
      '2024년 12월 8일 반군이 다마스쿠스에 들어가고 아사드가 러시아로 망명하면서 정권이 무너졌다. 이후 과도정부가 들어섰다. 2026년 1월 정부군이 알레포의 쿠르드 지역과 동부의 시리아민주군 관할 지역을 장악했고, 4월 미군이 철수를 마쳤으며, 8월 미국이 시리아를 테러지원국 명단에서 뺐다. 스웨이다의 드루즈 세력과의 갈등과 이스라엘의 남부 공습은 계속되고 있다 (2026년 8월까지의 자료 기준).',
    timeline: [
      { date: '2011-03-15', title: '반정부 시위 시작', target: '다라·다마스쿠스', impact: '무력 진압으로 사상자 발생, 전국 확산', district: '다라', coords: [36.1, 32.62], severity: 'medium' },
      { date: '2013-08-21', title: '구타 화학무기 공격', target: '다마스쿠스 외곽 동구타', impact: '사린 가스로 수백 명 이상 사망', district: '동구타', coords: [36.4, 33.52], severity: 'high' },
      { date: '2015-09-30', title: '러시아, 시리아 공습 개시', target: '반정부 세력 거점', impact: '전세가 정권 쪽으로 기울기 시작', district: '흐메이밈 기지', coords: [35.95, 35.4], severity: 'medium' },
      { date: '2016-12-22', title: '정부군, 알레포 전역 장악', target: '알레포 동부', impact: '수개월 포위 끝에 반군·주민 철수', district: '알레포', coords: [37.16, 36.2], severity: 'high' },
      { date: '2017-10-17', title: '시리아민주군, 라카 탈환', target: 'IS가 수도로 삼은 라카', impact: '시가지 대부분 파괴', district: '라카', coords: [39.01, 35.95], severity: 'high' },
      { date: '2024-12-08', title: '반군 다마스쿠스 입성, 아사드 정권 붕괴', target: '다마스쿠스', impact: '아사드 러시아 망명, 13년 넘은 내전 종결', district: '다마스쿠스', coords: [36.29, 33.51], severity: 'high' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'libya',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '산유 차질 시 일시적 변동',
      keySectors: ['건설·플랜트'],
      summary: '과거 수주 사업이 있던 곳이나 현재 직접 영향은 제한적',
    },
    name: '리비아 내전',
    region: '리비아',
    coordinates: [13.19, 32.89],
    countryCodes: ['434'],
    queryKeywords: ['Libya clashes', 'Tripoli fighting', 'Libya militia', 'Haftar forces'],
    newsQueryKo: koQuery('리비아', ['내전', '교전', '충돌', '무장', '민병대', '공습', '휴전', '군벌', '하프타르', '트리폴리']),
    newsDays: 14, // 국내 보도가 드물어 더 긴 기간을 찾는다
    matchKeywords: ['리비아', '트리폴리', '벵가지', '하프타르', 'libya', 'libyan', 'tripoli', 'benghazi'],
    status: 'ceasefire',
    startDate: '2011-02-15',
    endDate: null,
    belligerents: {
      aggressor: ['리비아국민군(LNA, 하프타르·동부)'],
      defender: ['트리폴리 정부(GNA·GNU, 서부)'],
    },
    destroyedFacilities: [
      { type: 'airport', name: '트리폴리 국제공항', note: '2014년 7월 민병대 교전으로 파괴돼 폐쇄. 2026년 12월 12년 만에 재개장했다고 보도됨', coords: [13.16, 32.66] },
      { type: 'military', name: '밥 알아지지야 단지', note: '카다피 관저 겸 사령부. 2011년 나토 공습 뒤 함락', coords: [13.17, 32.87] },
      { type: 'residential', name: '시르테 시가지', note: '2011년 최후 전투와 2016년 IS 격퇴전으로 파괴', coords: [16.59, 31.21] },
      { type: 'residential', name: '벵가지 도심', note: '2014~2017년 시가전 피해', coords: [20.07, 32.12] },
      { type: 'fuel', name: '에스시데르 석유 터미널', note: '2016년 1월 IS 공격으로 저장 탱크 화재', coords: [18.35, 30.63] },
    ],
    economicLoss: {
      amountUsd: 174_000_000_000,
      description: '유엔 서아시아경제사회위원회(ESCWA)의 2011~2020년 분쟁 비용 추정 7,830억 리비아 디나르를 공식 환율로 환산한 값(2021년 보고서 기준, 보수적). 2020년 발표 때의 환율로는 약 5,760억 달러였다.',
    },
    background:
      '2011년 2월 "아랍의 봄" 속에 벵가지에서 카다피 정권에 반대하는 시위가 일어났고, 정권의 무력 진압이 내전으로 번졌다. 유엔 안보리 결의에 따라 3월 나토가 군사 개입했다.',
    development:
      '2011년 10월 카다피가 숨진 뒤에도 무장 세력이 난립했고, 2014년부터 나라가 트리폴리의 서부 정부와 하프타르가 이끄는 동부 세력으로 갈렸다. 하프타르는 2019년 4월 트리폴리 공세에 나섰으나 실패했다.',
    summary:
      '2020년 10월 휴전 이후 전면전은 멈췄으나 동서 분열은 이어지고 있다. 통합 선거가 미뤄진 가운데 트리폴리에서 민병대 간 충돌이 간헐적으로 일어난다. 2026년 12월에는 트리폴리 국제공항 재개장과 동부 실권자 하프타르가 아들에게 군 지휘권을 넘겼다는 보도가 있었다.',
    timeline: [
      { date: '2011-02-15', title: '벵가지에서 반정부 시위 시작', target: '벵가지', impact: '무력 진압 뒤 봉기로 확산', district: '벵가지', coords: [20.07, 32.12], severity: 'medium' },
      { date: '2011-03-19', title: '나토 주도 다국적군 공습 개시', target: '카다피 군 방공망·기갑 부대', impact: '벵가지로 향하던 정부군 저지', district: '벵가지 외곽', coords: [20.07, 32.0], severity: 'high' },
      { date: '2011-08-23', title: '반군, 트리폴리 밥 알아지지야 점령', target: '카다피 관저·사령부', impact: '수도 함락', district: '트리폴리', facility: '밥 알아지지야', coords: [13.17, 32.87], severity: 'high' },
      { date: '2011-10-20', title: '카다피 사망', target: '시르테', impact: '42년 집권 종식', district: '시르테', coords: [16.59, 31.21], severity: 'high' },
      { date: '2014-07-13', title: '트리폴리 국제공항 전투', target: '트리폴리 국제공항', impact: '공항 파괴, 나라가 동서 두 정부로 갈림', district: '트리폴리', facility: '국제공항', coords: [13.16, 32.66], severity: 'high' },
      { date: '2020-10-23', title: '유엔 중재 휴전 합의', target: '동서 양측 군사위원회', impact: '전면전 중단', severity: 'low' },
      { date: '2025-05-12', title: '트리폴리에서 수년 만의 최대 교전', target: '트리폴리 도심', impact: '무장 조직 지도자 알키클리 피살 뒤 충돌, 이틀 뒤 휴전 발표', district: '트리폴리', coords: [13.19, 32.89], severity: 'medium' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'afghanistan',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: null,
      keySectors: [],
      summary: '종전. 한국 경제에 미치는 영향은 제한적',
    },
    name: '아프가니스탄 전쟁',
    region: '아프가니스탄',
    coordinates: [69.17, 34.53],
    countryCodes: ['004'],
    queryKeywords: [], // 끝난 분쟁이라 최근 뉴스를 수집하지 않는다
    status: 'ended',
    startDate: '2001-10-07',
    endDate: '2021-08-30',
    belligerents: {
      aggressor: ['미국', '나토 등 다국적군'],
      defender: ['탈레반', '알카에다'],
    },
    destroyedFacilities: [
      { type: 'hospital', name: '쿤두즈 국경없는의사회 병원', note: '2015년 10월 미군 오폭으로 42명 사망', coords: [68.86, 36.72] },
      { type: 'airport', name: '카불 국제공항 애비 게이트', note: '2021년 8월 26일 자살 폭탄 공격, 약 180명 사망', coords: [69.21, 34.57] },
      { type: 'military', name: '토라보라 동굴 진지', note: '2001년 12월 집중 폭격', coords: [70.21, 34.12] },
      { type: 'residential', name: '칸다하르 시가지', note: '2001년 탈레반 근거지로 공습 피해', coords: [65.71, 31.61] },
    ],
    economicLoss: {
      amountUsd: 2_300_000_000_000,
      description: '미국의 전쟁 비용 추정(브라운대 전쟁비용 프로젝트). 아프가니스탄의 물적 피해는 별도.',
    },
    background:
      '2001년 9·11 테러 이후 미국은 테러를 저지른 알카에다와 그 지도자 빈라덴을 보호하던 탈레반 정권에 인도를 요구했다. 탈레반이 거부하자 2001년 10월 7일 미국과 동맹국이 공습을 시작했다.',
    development:
      '탈레반 정권은 두 달 만에 무너졌으나 조직을 재건해 장기 게릴라전을 벌였다. 2011년 빈라덴이 파키스탄에서 사살됐고, 2020년 2월 미국과 탈레반이 도하에서 철군에 합의했다.',
    summary:
      '2021년 8월 15일 탈레반이 카불을 다시 장악했고 8월 30일 미군이 철수를 마치며 20년 전쟁이 끝났다. 이후 탈레반이 집권하고 있다.',
    timeline: [
      { date: '2001-10-07', title: '미국·영국, 아프가니스탄 공습 개시', target: '카불·칸다하르의 탈레반·알카에다 시설', impact: '"항구적 자유 작전" 시작', district: '카불', coords: [69.17, 34.53], severity: 'high' },
      { date: '2001-11-13', title: '카불 함락', target: '카불', impact: '탈레반 수도 포기, 북부동맹 입성', district: '카불', coords: [69.17, 34.53], severity: 'medium' },
      { date: '2011-05-02', title: '오사마 빈라덴 사살', target: '파키스탄 아보타바드 은신처', impact: '9·11 주모자 사망', district: '아보타바드', coords: [73.24, 34.17], severity: 'medium' },
      { date: '2015-10-03', title: '쿤두즈 병원 오폭', target: '국경없는의사회 외상 병원', impact: '환자·의료진 42명 사망', district: '쿤두즈', facility: '국경없는의사회 병원', coords: [68.86, 36.72], severity: 'high' },
      { date: '2021-08-15', title: '탈레반, 카불 재장악', target: '카불 대통령궁', impact: '아프간 정부 붕괴', district: '카불', coords: [69.18, 34.52], severity: 'high' },
      { date: '2021-08-30', title: '미군 철수 완료', target: '카불 국제공항', impact: '20년 전쟁 종료', district: '카불', facility: '국제공항', coords: [69.21, 34.57], severity: 'low' },
    ],
    lastUpdated: '2026-12-30',
  },
  {
    id: 'tigray',
    koreaImpact: {
      level: 'LOW',
      fxPeak: null,
      fxCurrent: null,
      oilImpact: '제한적',
      keySectors: [],
      summary: '한국과의 교역 비중이 작아 직접 영향은 제한적',
    },
    name: '에티오피아 티그라이 전쟁',
    region: '에티오피아 티그라이',
    coordinates: [39.47, 13.49],
    countryCodes: ['231'],
    queryKeywords: ['Tigray fighting', 'TPLF Ethiopia'],
    newsQueryKo: koQuery('티그라이', ['내전', '교전', '전쟁', '공습', '반군', '충돌', '휴전', '에티오피아']),
    newsDays: 14, // 국내 보도가 드물어 더 긴 기간을 찾는다
    matchKeywords: ['티그라이', '메켈레', 'tigray', 'tigrayan', 'tplf', 'mekelle'],
    status: 'ongoing', // 2022년 평화 합의로 멈췄다가 2026년에 교전이 재개됐다
    startDate: '2020-11-04',
    endDate: null,
    belligerents: {
      aggressor: ['에티오피아 연방군', '에리트레아군·암하라 민병대'],
      defender: ['티그라이 인민해방전선(TPLF)'],
    },
    destroyedFacilities: [
      { type: 'hospital', name: '메켈레 아이데르 병원', note: '봉쇄로 의약품·연료 고갈, 기능 마비', coords: [39.47, 13.5] },
      { type: 'bridge', name: '테케제강 교량', note: '2021년 7월 파괴, 구호 물자 수송로 차단 (좌표는 대략)', coords: [38.75, 13.35] },
      { type: 'residential', name: '데데비트 피란민 수용소', note: '2022년 1월 7일 공습으로 56명 이상 사망 (좌표는 대략)', coords: [38.03, 14.05] },
      { type: 'heritage', name: '알네자시 모스크', note: '교전 중 포격 피해', coords: [39.6, 13.88] },
    ],
    economicLoss: {
      amountUsd: 20_000_000_000,
      description: '에티오피아 재무장관이 밝힌 북부 재건 비용(2020~2022년 전쟁 기준). 300억 달러라는 추정도 있으며 2026년 재개된 교전 피해는 포함하지 않는다.',
    },
    background:
      '2018년 아비 총리 집권 뒤 오랫동안 연방 정치를 주도하던 티그라이 인민해방전선(TPLF)과 연방정부의 갈등이 깊어졌다. 2020년 티그라이가 연방정부의 연기 결정을 무시하고 지방선거를 치렀고, 11월 4일 TPLF 측이 연방군 북부사령부를 공격했다며 연방정부가 군사 작전을 시작했다.',
    development:
      '연방군은 에리트레아군과 함께 한 달 만에 주도 메켈레를 장악했으나, 2021년 6월 티그라이군이 메켈레를 되찾고 암하라·아파르로 남진했다. 봉쇄로 식량과 의약품이 끊겨 민간인 피해가 컸다.',
    summary:
      '2022년 11월 2일 프리토리아 합의로 2년 전쟁은 멈췄으나, 합의 이행 갈등과 TPLF 내분 속에 2026년 초부터 폭력이 재발해 8월에 격화됐다. 9월 티그라이 지도부가 연방정부와의 새 전쟁을 선언했고, 10월 3일 TPLF가 메켈레에서 물러나면서 연방군과 친정부 티그라이평화군(TPF)이 주도를 장악했다. TPLF는 거점을 옮겨 싸움을 이어가겠다고 밝혔고, 12월에도 중부 라마 일대의 매복·드론 공격 보도가 이어진다 (2026년 12월 말 보도 기준).',
    timeline: [
      { date: '2020-11-04', title: '연방정부, 티그라이 군사 작전 개시', target: '메켈레 일대 TPLF 거점', impact: '통신·전력 차단, 전면전 시작', district: '메켈레', coords: [39.47, 13.49], severity: 'high' },
      { date: '2020-11-28', title: '연방군, 메켈레 장악 발표', target: '티그라이 주도 메켈레', impact: 'TPLF 지도부 산악 지대로 후퇴', district: '메켈레', coords: [39.47, 13.49], severity: 'medium' },
      { date: '2021-06-28', title: '티그라이군, 메켈레 탈환', target: '메켈레', impact: '연방정부 일방적 휴전 선언', district: '메켈레', coords: [39.47, 13.49], severity: 'medium' },
      { date: '2021-11-02', title: '에티오피아 국가비상사태 선포', target: '암하라주 데시에·콤볼차 방면', impact: '티그라이군 남진으로 수도 위협', district: '데시에', coords: [39.63, 11.13], severity: 'medium' },
      { date: '2022-01-07', title: '데데비트 피란민 수용소 공습', target: '피란민 수용소', impact: '56명 이상 사망', district: '데데비트', facility: '피란민 수용소', coords: [38.03, 14.05], severity: 'high' },
      { date: '2022-11-02', title: '프리토리아 평화 합의', target: '연방정부·TPLF', impact: '적대 행위 영구 중단 합의 (2026년 사실상 붕괴)' },
      { date: '2026-08-01', title: '서부 티그라이에서 교전 발생', target: '서부 티그라이', impact: '연방정부와 TPLF가 서로 책임을 돌림 (보도일 기준)', severity: 'medium' },
      { date: '2026-09-23', title: '티그라이 지도부, 연방정부와의 새 전쟁 선언', target: '에티오피아 연방정부', impact: '평화 합의 붕괴 (보도일 기준)', severity: 'high' },
      { date: '2026-10-03', title: '연방군·티그라이평화군, 메켈레 장악', target: '티그라이 주도 메켈레와 공항', impact: 'TPLF는 민간인 피해 우려를 들어 "일시 철수"했다고 발표', district: '메켈레', coords: [39.47, 13.49], severity: 'high' },
    ],
    lastUpdated: '2026-12-30',
  },
]

/** 타임라인 사건 하나를 가리키는 키. 지도의 타격 지점과 브리핑의 항목을 잇는다 */
export const eventKey = (conflictId, event) => `${conflictId}|${event.date}|${event.title}`

/** 파괴된 시설 하나를 가리키는 키. 지도의 지점과 브리핑의 시설 항목을 잇는다 */
export const facilityKey = (conflictId, facility) => `${conflictId}|facility|${facility.name}`
