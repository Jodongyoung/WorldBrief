# World Situation Room 3D

전 세계 분쟁 지역의 상황을 3D 지구본 위에서 브리핑 형태로 살펴보는 웹 애플리케이션입니다.

> 기본 브리핑은 **목업 데이터**이며 실제 현황·수치와 다를 수 있습니다. 뉴스 피드를 갱신하면 타임라인 등 일부가 해외 기사로 바뀝니다.

## 주요 기능

- **3D 지구본**: 위성사진 지구본에서 시작해 확대하면 벡터 지도와 3D 건물로 이어집니다.
- **분쟁 마커**: 진행 중(빨강, 펄스) · 휴전·긴장(주황) · 종전(회색)으로 구분합니다.
- **브리핑 패널**: 마커를 누르면 해당 지역으로 이동하고 교전 당사국, 파괴된 주요 시설, 추정 경제적 손실, 상황 요약을 보여 줍니다.
- **상태 필터**: 상단 바에서 상태별 건수를 확인하고 마커를 걸러 봅니다.

## 실행

```bash
npm install
npm run dev      # http://localhost:5173
npm run lint
npm run build
```

API 키나 환경 변수 없이 실행됩니다. 발표용 전쟁·분쟁 상황판 버전이라 로그인·증시·알림 기능은 없습니다.

## 뉴스 피드 갱신

```bash
npm run update:feed
```

- 분쟁마다 `queryKeywords`로 [GDELT DOC 2.0 API](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/)(키 불필요)에서 최근 기사를 찾아 `public/data/conflictsFeed.json`에 저장합니다.
- `GEMINI_API_KEY` 또는 `ANTHROPIC_API_KEY` 환경 변수가 있으면 LLM이 기사 제목을 한국어 브리핑으로 정리합니다. 없으면 기사 제목·날짜·출처·링크만 저장합니다.
- 수집에 실패한 분쟁은 기존 피드 내용을 유지합니다. GDELT는 요청 제한이 빡빡해 전체 갱신에 몇 분 걸릴 수 있습니다.
- 앱은 로딩 때 피드를 받아 정적 데이터와 `id` 기준으로 합칩니다. 피드는 브리핑 내용만 바꾸며 좌표·국가 코드·상태는 건드리지 못합니다. 피드가 없으면 목업 데이터로 동작합니다.

## 코드 구성

| 경로 | 역할 |
|---|---|
| `src/data/conflicts.js` | 분쟁의 정적 메타데이터(좌표·국가 코드·검색어)와 기본 목업 브리핑, 스키마(JSDoc) |
| `src/data/feed.js` | 피드 스키마, 검증, 정적 데이터와의 병합 |
| `scripts/updateConflictsFeed.mjs` | GDELT 수집과 LLM 요약 |
| `src/map/basemap.js` | 바탕 지도: Esri 위성사진 + 대기권 + OpenFreeMap `liberty` 전환, 3D 건물, 한글 라벨 |
| `src/map/MapView.jsx` | MapLibre 지도, 분쟁 마커, `flyTo` 이동 |
| `src/components/` | 상단 바(`Header`), 브리핑 패널(`BriefingPanel`), 지도 컨트롤(`MapControls`) |
