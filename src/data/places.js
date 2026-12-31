// 기사 제목에서 타격 위치를 찾기 위한 지역명-좌표 사전과 피해 키워드.
// 수집 스크립트(scripts/updateConflictsFeed.mjs)가 쓴다. 제목에 "그 분쟁의 지역명 + 피해 키워드"가
// 함께 나올 때만 좌표를 붙이므로, 제목에 지명이 없거나 사전에 없는 곳은 지도에 찍히지 않는다.
// 좌표는 도시 중심의 대략적인 값이며 실제 피해 지점이 아니다.

// 분쟁 id → [표시 이름, [경도, 위도], ...제목에서 찾을 다른 표기(영문은 소문자)]
export const PLACES = {
  ukraine: [
    ['키이우', [30.52, 50.45], 'kyiv', 'kiev', '키예프'],
    ['하르키우', [36.23, 49.99], 'kharkiv', '하르키우', '하리코프'],
    ['오데사', [30.72, 46.48], 'odesa', 'odessa'],
    ['자포리자', [35.14, 47.84], 'zaporizhzhia', 'zaporizhia', '자포리자'],
    ['드니프로', [35.05, 48.46], 'dnipro'],
    ['헤르손', [32.62, 46.64], 'kherson'],
    ['도네츠크', [37.8, 48.0], 'donetsk'],
    ['수미', [34.8, 50.91], 'sumy'],
    ['미콜라이우', [32.0, 46.97], 'mykolaiv'],
    ['르비우', [24.03, 49.84], 'lviv'],
    ['포크로우스크', [37.18, 48.28], 'pokrovsk', '포크롭스크'],
    ['크리비리흐', [33.39, 47.91], 'kryvyi rih'],
    ['체르니히우', [31.29, 51.5], 'chernihiv'],
    // 전선 너머 러시아·점령지의 자주 언급되는 곳
    ['브랸스크', [34.37, 53.25], 'bryansk'],
    ['벨고로드', [36.59, 50.6], 'belgorod'],
    ['쿠르스크', [36.19, 51.73], 'kursk'],
    ['세바스토폴', [33.52, 44.62], 'sevastopol'],
    ['모스크바', [37.62, 55.75], 'moscow'],
  ],
  sudan: [
    ['하르툼', [32.56, 15.5], 'khartoum'],
    ['엘파셰르', [25.35, 13.63], 'el fasher', 'al fashir', 'el-fasher', '알파시르'],
    ['옴두르만', [32.48, 15.65], 'omdurman'],
    ['포트수단', [37.22, 19.62], 'port sudan'],
    ['엘오베이드', [30.22, 13.18], 'el obeid', 'al-ubayyid'],
    ['니알라', [24.88, 12.05], 'nyala'],
  ],
  myanmar: [
    ['네피도', [96.13, 19.76], 'naypyidaw', 'naypyitaw'],
    ['양곤', [96.16, 16.84], 'yangon'],
    ['만달레이', [96.08, 21.97], 'mandalay'],
    ['라시오', [97.75, 22.94], 'lashio'],
    ['시트웨', [92.9, 20.15], 'sittwe'],
    ['사가잉', [95.98, 21.88], 'sagaing'],
    ['미야와디', [98.49, 16.69], 'myawaddy'],
  ],
  gaza: [
    ['가자시티', [34.46, 31.5], 'gaza city', '가자시'],
    ['칸유니스', [34.3, 31.35], 'khan younis', 'khan yunis'],
    ['라파', [34.25, 31.29], 'rafah'],
    ['데이르알발라', [34.35, 31.42], 'deir al-balah', 'deir el-balah'],
    ['자발리아', [34.48, 31.53], 'jabalia', 'jabaliya'],
    ['누세이라트', [34.39, 31.45], 'nuseirat'],
  ],
  korea: [
    ['평양', [125.75, 39.03], 'pyongyang'],
    ['개성', [126.55, 37.97], 'kaesong'],
    ['판문점', [126.68, 37.96], 'panmunjom'],
    ['원산', [127.44, 39.15], 'wonsan'],
    ['연평도', [125.7, 37.67], 'yeonpyeong'],
    ['백령도', [124.71, 37.96], 'baengnyeong'],
  ],
  karabakh: [
    ['스테파나케르트', [46.75, 39.82], 'stepanakert', 'khankendi', '한켄디'],
    ['슈샤', [46.75, 39.76], 'shusha', 'shushi'],
    ['라친', [46.55, 39.64], 'lachin'],
  ],
  iraq: [
    ['바그다드', [44.37, 33.31], 'baghdad'],
    ['모술', [43.13, 36.34], 'mosul'],
    ['바스라', [47.78, 30.51], 'basra'],
    ['에르빌', [44.01, 36.19], 'erbil', 'irbil', '아르빌'],
    ['키르쿠크', [44.39, 35.47], 'kirkuk'],
  ],
  'taiwan-strait': [
    ['타이베이', [121.56, 25.03], 'taipei'],
    ['가오슝', [120.3, 22.63], 'kaohsiung'],
    ['진먼', [118.32, 24.44], 'kinmen', '금문도'],
    ['지룽', [121.74, 25.13], 'keelung'],
    ['마쭈', [119.94, 26.16], 'matsu', '마조'],
    ['펑후', [119.58, 23.57], 'penghu'],
  ],
  'us-iran': [
    ['테헤란', [51.39, 35.69], 'tehran'],
    ['포르도', [50.99, 34.88], 'fordow', 'fordo'],
    ['나탄즈', [51.73, 33.72], 'natanz'],
    ['이스파한', [51.67, 32.65], 'isfahan', 'esfahan'],
    ['부셰르', [50.84, 28.97], 'bushehr'],
    ['반다르아바스', [56.27, 27.18], 'bandar abbas'],
    ['호르무즈 해협', [56.4, 26.6], 'strait of hormuz', 'hormuz', '호르무즈'],
    ['하르그섬', [50.33, 29.24], 'kharg', '카르그'],
    ['타브리즈', [46.29, 38.08], 'tabriz'],
  ],
  yemen: [
    ['사나', [44.21, 15.35], 'sanaa', "sana'a"],
    ['호데이다', [42.95, 14.8], 'hodeidah', 'hudaydah', '호데이다'],
    ['아덴', [45.03, 12.79], 'aden'],
    ['마리브', [45.32, 15.46], 'marib'],
    ['사다', [43.76, 16.94], 'saada'],
    ['타이즈', [44.02, 13.58], 'taiz'],
  ],
  syria: [
    ['다마스쿠스', [36.29, 33.51], 'damascus'],
    ['알레포', [37.16, 36.2], 'aleppo'],
    ['홈스', [36.72, 34.73], 'homs'],
    ['이들리브', [36.63, 35.93], 'idlib'],
    ['라카', [39.01, 35.95], 'raqqa'],
    ['데이르에조르', [40.14, 35.34], 'deir ez-zor', 'deir al-zor'],
    ['스웨이다', [36.57, 32.71], 'sweida', 'suwayda', '수웨이다'],
    ['라타키아', [35.78, 35.52], 'latakia'],
  ],
  libya: [
    ['트리폴리', [13.19, 32.89], 'tripoli'],
    ['벵가지', [20.07, 32.12], 'benghazi'],
    ['미스라타', [15.09, 32.38], 'misrata'],
    ['시르테', [16.59, 31.21], 'sirte'],
    ['토브루크', [23.96, 32.08], 'tobruk'],
  ],
  tigray: [
    ['메켈레', [39.47, 13.49], 'mekelle', 'mekele'],
    ['악숨', [38.72, 14.13], 'axum', 'aksum'],
    ['아디그라트', [39.46, 14.28], 'adigrat'],
    ['시레', [38.28, 14.1], 'shire'],
    ['알라마타', [39.56, 12.42], 'alamata'],
  ],
  'us-cuba-2026': [
    ['아바나', [-82.37, 23.11], 'havana'],
    ['관타나모', [-75.21, 20.14], 'guantanamo', 'guantánamo'],
    ['산티아고데쿠바', [-75.82, 20.02], 'santiago de cuba'],
    ['마리엘', [-82.75, 22.99], 'mariel'],
    ['시엔푸에고스', [-80.44, 22.15], 'cienfuegos'],
  ],
}

// [피해 유형, ...키워드]. 앞에 있을수록 먼저 고른다
export const DAMAGE_KEYWORDS = [
  ['공습', '공습', '공중 공격', 'airstrike', 'air strike', 'air raid', 'bombing', 'bombed'],
  ['발사', '발사', 'launch', 'launches', 'launched', 'test-fires', 'test-fired'],
  ['미사일 공격', '미사일', 'missile'],
  ['드론 공격', '드론', '무인기', 'drone'],
  ['포격', '포격', '포탄', 'shelling', 'shelled', 'artillery'],
  ['폭발', '폭발', 'explosion', 'blast'],
  ['정전', '정전', '단전', 'blackout', 'power outage', 'power cut'],
  ['시설 파괴', '파괴', '붕괴', 'destroyed', 'destroys'],
  ['교전', '교전', '충돌', 'clashes', 'fighting'],
  ['타격', '타격', '피격', '공격', 'strike', 'strikes', 'struck', 'attack', 'attacks', 'attacked'],
]

// [대상 이름, 시설 유형(conflicts.js의 FACILITY_TYPES), ...키워드]
export const TARGET_KEYWORDS = [
  ['발전소', 'power', '발전소', 'power plant', 'power station'],
  ['변전소·전력망', 'power', '변전소', '전력망', '전력 시설', '에너지 시설', '정전', 'substation', 'power grid', 'energy infrastructure', 'blackout'],
  ['정유·유류 시설', 'fuel', '정유', '유류', '저유소', '석유 시설', '가스 시설', 'refinery', 'oil depot', 'fuel depot'],
  ['항만', 'port', '항만', '항구', 'port', 'harbor', 'harbour'],
  ['공항', 'airport', '공항', '비행장', 'airport', 'airfield'],
  ['병원', 'hospital', '병원', 'hospital'],
  ['교량', 'bridge', '교량', 'bridge'],
  ['주거 지역', 'residential', '주택', '아파트', '주거', 'residential', 'apartment', 'homes'],
  ['조선소', 'industry', '조선소', 'shipyard'],
  ['군수 공장', 'military', '군수', '무기 공장', '탄약', 'arms factory', 'munitions'],
  ['공장·산업 시설', 'industry', '공장', '산업 단지', 'factory'],
  ['학교', 'other', '학교', 'school'],
  ['교회·종교 시설', 'other', '교회', '사원', '모스크', 'church', 'mosque'],
  ['군사 시설', 'military', '군사 시설', '군 기지', '기지', '방공', 'military base', 'barracks'],
]

const HEAVY = ['사망', '숨져', '숨졌', '희생', 'killed', 'dead', 'deaths', 'dies']

// 한글은 포함 여부로, 영문은 단어 단위로 찾는다 ("report" 안의 "port"를 잡지 않도록)
const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const has = (text, word) =>
  /[a-z]/.test(word) ? new RegExp(`(^|[^a-z])${escape(word)}([^a-z]|$)`).test(text) : text.includes(word)
const pick = (text, table) => table.find(([, ...words]) => words.some((word) => has(text, word)))?.[0]

/**
 * 기사 제목에서 피해 내용을 읽는다. 피해 키워드가 없으면 빈 객체.
 * 시설 낱말이 있으면 facility·facilityType을, 그 분쟁의 지역명이 있으면 district·coords를 붙인다.
 */
export function describe(conflictId, title) {
  const text = title.toLowerCase()
  const damage = pick(text, DAMAGE_KEYWORDS)
  if (!damage) return {}
  const place = (PLACES[conflictId] ?? []).find(([label, , ...aliases]) =>
    [label, ...aliases].some((name) => has(text, name)),
  )
  const target = TARGET_KEYWORDS.find(([, , ...words]) => words.some((word) => has(text, word)))
  return {
    ...(place ? { district: place[0], coords: place[1] } : {}),
    ...(target ? { facility: target[0], facilityType: target[1] } : {}),
    target: [place?.[0], target?.[0]].filter(Boolean).join(' '),
    impact: `${damage} 보도 (기사 제목 기준)`,
    severity: HEAVY.some((word) => has(text, word)) ? 'high' : 'medium',
  }
}

/** 기사 제목에서 타격 위치를 찾는다. 지역명과 피해 키워드가 둘 다 있어야 한다. 없으면 null */
export function locate(conflictId, title) {
  const found = describe(conflictId, title)
  return found.coords ? found : null
}
