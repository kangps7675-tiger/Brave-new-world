# CrossCheckGlobe

**근거로 확인하는 지정학 속보.** 지정학 속보를 3D 지구본 위에 찍고, 소식마다 출처와 확인 상태(확인·유력·자료 없음)를 붙입니다. 속보 하나에서 그 전선의 배경, 관련 공식 문서, 다음 공식 일정, 주요 인물 동향까지 이어서 볼 수 있습니다.

- **상태:** 베타. 가입 없이 볼 수 있습니다. 무료 범위는 아직 정하지 않았습니다.
- **이름:** 화면에 보이는 이름은 `CrossCheckGlobe`이고(2026-12-24 `VerdictGlobe`에서 개명), `src/lib/brand.ts`의 `BRAND_NAME`만 거쳐 씁니다. 인프라 식별자는 옛 이름 그대로 둡니다: 패키지명 `strait-desk`, localStorage 키 `straitdesk-*`, 설정 파일 `straitdesk.config.ts`, User-Agent `StraitDesk/…`, 엠블럼 컴포넌트 심볼 `VerdictGlobeEmblem*`. 바꾸면 방문자 설정이 초기화됩니다.
- **주소:** 대표 주소는 `https://www.crosscheckglobe.com`입니다(2026-12-24 가비아에서 `verdictglobe.com` → `crosscheckglobe.com` 전환, 비-www는 www로 308 리다이렉트). `NEXT_PUBLIC_SITE_URL` 기본값도 이 주소이고, canonical·OG·공유·메일 링크가 전부 이 값을 따라옵니다(`src/lib/siteUrl.ts`). 옛 도메인 `crosscheckglobe.com`·`www.crosscheckglobe.com`과 옛 주소 `https://conflict-view.vercel.app`은 옛 페이지 요청을 새 주소로 308 넘기고, API 출처 허용 목록에 호환용으로 남깁니다.
- **스택:** Next.js 14 · React 18 · TypeScript · MapLibre GL · Tailwind CSS · Cloudflare D1/R2 + 수집 워커(Cron) · Drizzle
- **언어:** UI 기본 한국어, English 전환 가능
- **작업 규칙:** [`CLAUDE.md`](CLAUDE.md) · [`AGENTS.md`](AGENTS.md) (문구 규칙, 새 레이어 추가 기준, 이름 규칙)
- **출처 표기 의무:** [출처 표기 · 라이선스 공개 의무](#출처-표기--라이선스-공개-의무) · 앱 「출처」 패널 · [`docs/copyright-checklist.md`](docs/copyright-checklist.md)

---

## 무엇을 보여주나

### 지구본 (데스크톱)

| 기능 | 내용 |
|------|------|
| **속보 수신함** | 중동, 러시아·우크라이나, 중국·대만, 한반도, 남아시아·동남아의 군사·외교 속보가 지구본 오른쪽에 종류별(타격·선박·정세·훈련)로 쌓입니다. 내보내기 전에 최근 72시간 보도와 맞춰 보고, 반대 보도가 있으면 띄우지 않습니다. 정말 급한 속보만 양피지로 한 번 펼쳐집니다. |
| **속보 등급** | 소식마다 두 축으로 등급을 붙입니다(`src/lib/intel/escalationAssessment.ts`). 축 1은 확전 계단(외교·수사 → 국지 교전 → 인프라·항로)이고, 핵·전략은 따로 셉니다. 축 2는 보도·위성 열점(FIRMS)·해운(UKMTO·AIS)·통신(IODA)·지진(USGS) 가운데 실제로 확인된 축의 수입니다. 자료를 못 받은 축은 0이 아니라 `unknown`으로 둡니다. |
| **사건 파일** | 마커에 올리면 콜아웃, 누르면 양피지 사건 파일이 열립니다. 주장별 대조표, 교차 확인, 시간순 기록, 연구기관 더 읽을거리가 붙습니다. 공유용 주소는 `/case/[id]`, `/e/[id]`. |
| **5대양 해양활동** | 각국 군사 해양활동을 대양·나라별로 나눠 보여 줍니다. 출처는 항행경보(NAVAREA) 중 군사성 경보, 미 해군 항모 전단, 승인된 함선 이동 관측입니다. [`docs/naval-activity-layer.md`](docs/naval-activity-layer.md) |
| **6대주 육상활동** | 각국 육상 군사활동을 대륙 → 국가 묶음 → 나라 순으로 보고, 지구본 위 원형 마커로도 올립니다. [`docs/land-activity.md`](docs/land-activity.md) |
| **국가 중대 일정** | 선거와 당대회를 가까운 날부터 보여 주고, 날짜의 근거가 된 공식 글과 헌법 원문을 엽니다. |
| **심층 보고 사이드바** | 한 주제를 줄글 브리핑·그래프·사진·출처로 묶어 보여 줍니다. 관보·공식 문서 사본은 안에서 펼쳐 보고, 보고서는 인쇄·PDF 저장으로 내보냅니다. |
| **뉴스 창 · 묻기 · 오늘의 등불** | 검증된 보도·전장별 뉴스·텔레그램 현지 채널을 한 창에서 보고, 「묻기」에 "홍해"처럼 적으면 그 전선으로 이동합니다. 6시간마다 사진 뉴스 한 건을 골라 「왜 중요?」와 함께 펼칩니다. |
| **해운 (첫 연재)** | 상선 피격 경보(UKMTO)를 그 배와 해역에 붙이고 주변 선박(AIS)·군함·항행경보를 같이 봅니다. 「무엇을 볼까요 → 해운 위험」에서 엽니다. |

### 따로 열리는 페이지

| 경로 | 내용 |
|------|------|
| `/landing` | 소개 페이지. 첫 화면(`/`)에서는 같은 내용이 지구본 위에 덮입니다. |
| `/leadership` | 주요국 조직도 및 인물동향. 인물별 발언·동향(여러 건, 화면 언어로 번역), 미 의회조사국(CRS) 보고서와 연구기관 글을 연결한 인물 정밀 보고서. |
| `/korea` | 한국 시사점 브리핑. 사건 하나가 한국 외교·경제에 미치는 파장을 출처와 함께. |
| `/strikes` | 타격 확인. 피격 선박 판정(확인·유력·가능). |
| `/investigate` | 기사 확인. 기사를 붙여 넣으면 장소와 시각을 뽑아 지도로 확인되는 것과 안 되는 것을 나눕니다. |
| `/chokepoints`, `/chokepoints/[slug]` | 해협별 상황(호르무즈·바브엘만데브·수에즈·말라카·대만해협·튀르키예 해협). |
| `/missile-tracker` | 북한 미사일 발표 추적. 한국 합참·일본 방위성·펜타곤 발표 비교와 공개 지명 기반 경로 재생. [`docs/missile-tracker.md`](docs/missile-tracker.md) |

**전체 경로 (자동 생성)** — `npm run readme:sync`가 `src/app`에서 다시 만듭니다.

<!-- AUTO:pages:start -->
| 경로 | 페이지 제목 |
|------|------|
| `/` | — |
| `/case/[id]` | (주소마다 다름) |
| `/chokepoints` | Maritime chokepoints — where war and trade meet |
| `/chokepoints/[slug]` | (주소마다 다름) |
| `/corrections` | — |
| `/e/[id]` | (주소마다 다름) |
| `/en` | — |
| `/investigate` | Article check · CrossCheckGlobe |
| `/ko` | — |
| `/korea` | 한국 시사점 브리핑 |
| `/landing` | CrossCheckGlobe — 지정학 속보, 어디까지 확인됐을까 |
| `/lead-record` | — |
| `/leadership` | 주요국 조직도 및 인물동향 |
| `/missile-tracker` | 북한 미사일 발표 추적 |
| `/sources` | — |
| `/strikes` | 피격 확인: 어떤 배가 맞았나 |
<!-- AUTO:pages:end -->

<!-- AUTO:api:start -->
<details><summary>API 라우트 160개</summary>

`/api/admin` · `/api/adsb` · `/api/adsb-emergency` · `/api/adsb-mil` · `/api/adsb-traffic` · `/api/air-raid-brief` · `/api/air-raid-history` · `/api/aircraft-photo` · `/api/aircraft-route` · `/api/ais` · `/api/ais-disguised` · `/api/alert-health` · `/api/allied-nuclear` · `/api/analysis` · `/api/article-citations` · `/api/ask-layers` · `/api/baseline` · `/api/bgp-routing` · `/api/briefing-stats` · `/api/bunker-sentiment` · `/api/case-comments` · `/api/cases` · `/api/central-banks` · `/api/cftc-cot` · `/api/claude` · `/api/commodity-overlay` · `/api/company-news` · `/api/conditional-alerts` · `/api/conflict-trends` · `/api/convergence-accuracy` · `/api/corporate-flash` · `/api/country-brief` · `/api/crink-quakes` · `/api/cross-check` · `/api/cross-strait-signal` · `/api/csis-new-analysis` · `/api/daily-ranks` · `/api/dark-fleet` · `/api/data-stream` · `/api/data-sync` · `/api/deep-report` · `/api/deep-report-sources` · `/api/deepstate` · `/api/dod-contracts` · `/api/dollar-liquidity` · `/api/dossier-claims` · `/api/dossier-reading` · `/api/drone-attacks` · `/api/dsca-fms` · `/api/easa-czib` · `/api/email` · `/api/eu-gas-storage` · `/api/firms-fires` · `/api/flash-physical` · `/api/flash-stars` · `/api/freight-indices` · `/api/gdelt` · `/api/gee-labels` · `/api/gps-jam` · `/api/incident-vessels` · `/api/infra-osm` · `/api/intel-hotspots` · `/api/internet-outages` · `/api/issues` · `/api/jmod-launches` · `/api/kalshi` · `/api/korea` · `/api/lamp-news` · `/api/land-activity` · `/api/layers` · `/api/lead-time-record` · `/api/leadership-latest` · `/api/leadership-reports` · `/api/liveuamap` · `/api/living-conflict` · `/api/m2-liquidity` · `/api/macro-briefing` · `/api/macro-desk` · `/api/macro-release` · `/api/macro-signals` · `/api/marine-weather` · `/api/maritime` · `/api/market-macro-news` · `/api/mediazona-casualties` · `/api/military-exercises` · `/api/missile-ranges` · `/api/missile-reports` · `/api/naval-activity` · `/api/naval-positions` · `/api/navarea` · `/api/neptun` · `/api/newfeeds` · `/api/newfeeds-attacks` · `/api/newfeeds-iran-news` · `/api/news-digest` · `/api/news-reactions` · `/api/news-stream` · `/api/notam` · `/api/official-docs` · `/api/official-records` · `/api/official-videos` · `/api/og` · `/api/ops-weather` · `/api/physical-corroboration` · `/api/pipeline-health` · `/api/pipelines-osm` · `/api/polymarket` · `/api/port-search` · `/api/portwatch` · `/api/power-grid` · `/api/push` · `/api/radar-outages` · `/api/reefwatch` · `/api/reference-monitor` · `/api/render` · `/api/report-explicit-coords` · `/api/retroactive-followups` · `/api/safecast` · `/api/satellites` · `/api/sea-forecast` · `/api/sea-state` · `/api/sea-weather` · `/api/sec-filings` · `/api/sec-financials` · `/api/sec-form4` · `/api/ship-movements` · `/api/sipri` · `/api/sitrep` · `/api/sound-stream` · `/api/sovereign-rates` · `/api/sp500-heatmap` · `/api/space-launches` · `/api/space-weather` · `/api/stock-tickers` · `/api/strait-replay` · `/api/strikes` · `/api/submarine-tunnels` · `/api/swpc` · `/api/telegram-alerts` · `/api/telegram-videos` · `/api/thinktank-videos` · `/api/track` · `/api/trader-live` · `/api/translate-text` · `/api/travel-advisories` · `/api/treasury-auctions` · `/api/tzeva-adom` · `/api/ucdp-annual` · `/api/ucdp-monthly` · `/api/ukmto` · `/api/ukraine-event-maps` · `/api/unsc-iaea` · `/api/us-carriers` · `/api/usgs-quakes` · `/api/verdict-accuracy` · `/api/video-news` · `/api/viina` · `/api/war-risk` · `/api/world-bank` · `/api/world-stats`

</details>
<!-- AUTO:api:end -->

### 휴대폰

작은 화면에서는 지구본 대신 앱형 화면(`MobileHomeView`)이 바로 열립니다. 웹과 같은 정보 브리핑을 휴대폰 화면에 맞춘 것입니다. 탭은 사건·지도·내 나라·더보기 넷이고, 오늘 핵심 3장, 사건별 심층 보고서, 내 나라(지금은 한국 시사점), 용어 뜻풀이, 메일 신청이 들어 있습니다. PWA 설치와 푸시 알림을 지원합니다.

### 이메일

Resend로 보냅니다. 확인 링크를 눌러야 발송이 시작되고, 두 메일은 따로 해지합니다.

- **매일 아침 브리핑:** 한국시간 오전 7시. 전선별 새 소식, 공식 문서 원문, 한국어판은 한국 시사점 포함.
- **분야별 심층 보고서:** 한국시간 07:30, 요일마다 한 분야. 고른 분야의 요일에만 받습니다. 아래 표는 `src/lib/deepReportCategories.ts`에서 자동으로 만듭니다.

<!-- AUTO:deep-report:start -->
| 요일 | 분야 | id |
|------|------|----|
| 월 | 외교·동맹 | `diplomacy` |
| 화 | 제재·경제안보 | `sanctions` |
| 수 | 군사력·무기 | `military` |
| 목 | 전장·분쟁 상황 | `battlefield` |
| 금 | 핵·군비통제 | `nuclear` |
| 토 | 해양·사이버·우주 | `domains` |
| 일 | 국내정치·지도부 | `politics` |
<!-- AUTO:deep-report:end -->

### 판정과 한계를 같이 표시합니다

- 확인 상태는 확인·유력·자료 없음으로 나눕니다. 피격 선박은 선명이 일치할 때만 **확인**, 정황이 하나로 좁혀질 때 **유력**, 그 밖은 **가능** 또는 판정 보류입니다.
- AIS 수신이 끊긴 구간은 "배가 없었다"가 아니라 **"자료가 없다"** 로 표시합니다.
- 공식 문서·연구기관 글은 핵심어가 겹칠 때만 근거로 붙입니다. 화면에는 제목·날짜·원문 링크만 싣고 본문은 옮기지 않습니다.
- 아직 없는 기능(직접 판정 등)은 화면과 랜딩에 「준비 중」으로 적습니다.

---

## 화면 구성

- **첫 화면:** 신규 방문자는 속보 중심 화면으로 들어옵니다. 기본 패키지는 `breaking`(`src/lib/viewPackages.ts`), 레이어는 `src/lib/firstScreenLayers.ts`의 `FIRST_SCREEN_BREAKING_ON/OFF`, 실제 초기값은 `src/lib/layerPrefs.ts`의 `firstVisitLayerPrefs`가 정합니다. `src/lib/firstScreen.test.ts`가 랜딩 문구와 첫 화면 레이어를 맞춰 지킵니다.
- **다른 패키지:** 「무엇을 볼까요」에서 해운 위험(`maritime`), 분쟁 감시, 전선 실시간 등으로 바꿀 수 있습니다.
- **우측 상황판(`RightDock`):** 속보 수신함, 5대양, 육상 활동, 국가 일정 칸이 들어 있습니다.
- **화면 모드:** 지정학 하나입니다. 위성(세슘) 모드는 2026-11 코드까지 걷어냈습니다(`CLAUDE.md` 참고).
- **새 레이어 기준:** 사건 파일의 증거·판정에 연결될 때만 노출합니다. 지도 백과성 레이어는 `src/lib/layerLab.ts`에서 꺼 둡니다.

---

## 데이터 소스

키는 서버 전용 환경 변수로만 둡니다(`NEXT_PUBLIC_` 금지). 레이어별 출처·주기·라이선스 필드의 정본은 [`src/data/sourceCatalog.ts`](src/data/sourceCatalog.ts)입니다.

| 용도 | 소스 | 변수 |
|------|------|------|
| 속보·뉴스 | GDELT · RSS · Liveuamap · 텔레그램 현지 채널 | `LIVEUAMAP_API_KEY` |
| 피습·나포 경보 | UKMTO (비공식 엔드포인트) | — |
| 항행 경보 | NAVAREA (NGA/JHOD) | — |
| 선박 위치 | MarineTraffic · Open Waters AIS · Datalastic | `MARINETRAFFIC_API_KEY` · `OPENWATERS_AIS_API_KEY` · `DATALASTIC_API_KEY` |
| 선박 제원·이력 | Datalastic `vessel_info` / `vessel_history` | `DATALASTIC_API_KEY` |
| 선박 사진 | Wikimedia Commons | — |
| 항공기 | ADS-B Exchange(RapidAPI), 실패 시 adsb.lol · OpenSky | `ADSBEXCHANGE_API_KEY` · `OPENSKY_CLIENT_ID` |
| 위성 열원 | NASA FIRMS | `FIRMS_MAP_KEY` · `NASA_FIRMS_API_KEY` |
| 해상 날씨 | Datalastic Weather · NOAA NCEP GFS-Wave | `DATALASTIC_API_KEY` |
| 전쟁위험 보험료 | 해운·보험 매체 보도 추출 → D1 (`/api/war-risk`) | `INGEST_CRON_SECRET` |
| 공식 문서 | 미 연방관보(Federal Register), 각국 외교·국방부, UN·NATO·IMO 등 공식 사이트 | — |
| 인물 동향 보고서 | 미 의회조사국(CRS, 의회도서관 API) · 연구기관 RSS | `CONGRESS_API_KEY` |
| 심층 보고서 근거 | 연구기관 RSS(목록: `src/lib/deepReport/sources.ts`) | — |
| 요약·번역 | Anthropic API (기능별 `LLM_*_ENABLED`로 켬) | `ANTHROPIC_API_KEY` |
| 메일 발송 | Resend | `RESEND_API_KEY` · `EMAIL_FROM` |

**심층 보고서 근거 연구기관 (자동 생성, `src/lib/deepReport/sources.ts`)**

<!-- AUTO:think-tanks:start -->
51곳: Atlantic Council · CSIS · Hudson Institute · American Enterprise Institute · Quincy Institute · War on the Rocks · CIMSEC · Federation of American Scientists · Arms Control Wonk · Jamestown Foundation · Inter-American Dialogue · International Crisis Group · RUSI · European Council on Foreign Relations · Bruegel · SIPRI · CEPA · International Centre for Defence and Security (Estonia) · Lowy Institute — The Interpreter · ASPI — The Strategist · CSIS Beyond Parallel (North Korea) · Korea Economic Institute of America · Sino-NK · James Martin Center for Nonproliferation Studies · CSIS ChinaPower · Global Taiwan Institute · MERICS (Mercator Institute for China Studies) · Riddle Russia · PISM (Polish Institute of International Affairs) · Foundation for Defense of Democracies · New Lines Institute · Bourse & Bazaar Foundation (Iran economy) · FDD Long War Journal · Modern War Institute (West Point) · Institute for the Study of War · Critical Threats Project (AEI) · Asan Institute for Policy Studies · 38 North (Stimson Center) · North Korea Leadership Watch · Daily NK (English) · Pacific Forum · Chatham House · CSIS Missile Threat · CSIS AMTI (Asia Maritime Transparency Initiative) · Bellingcat · IAEA · United Nations Press · U.S. Department of Justice · FBI Press Releases · CISA News · OFAC Recent Actions
<!-- AUTO:think-tanks:end -->

`API_STUB_MODE=false` 일 때 실데이터를 씁니다. `true`면 외부 호출 없이 `public/data/*-seed.json` 시드를 씁니다(운영 `.env.production`은 `false`).

---

## 빠른 시작

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

[http://localhost:3000](http://localhost:3000) 을 엽니다.

```bash
npm run build   # 프로덕션 빌드 (ci-build.js, 데이터 무결성 검사 포함)
npm run start   # 프로덕션 서버
npm run lint    # ESLint
npm test        # vitest
npm run verify:product-spec   # README·상한·폴링 수치 가드
```

### 수집 워커와 DB

```bash
npm run db:migrate:local    # D1 마이그레이션 (로컬)
npm run cf:ingest:dev       # 수집 워커 로컬 실행
```

수집 워커(`workers/cron-ingest`, `wrangler.ingest.toml`)는 5분·10분 주기로 속보·FIRMS·GDELT·UKMTO·항행경보 등을 D1/R2에 쌓고, 개장 전 트레이더 노트(아침 1통, 07:30 KST)와 심층 보고서(07:30 KST — 모닝 브리핑 구독자는 아침 한 통의 심층 절로) 메일을 보냅니다.

### 배포

- **웹 앱:** Vercel(`https://www.crosscheckglobe.com`)이 본진입니다. 저장소 연결 후 환경 변수 설정 ([`docs/vercel-cdn-and-workers-fs.md`](docs/vercel-cdn-and-workers-fs.md)). Cloudflare Workers 앱(`npm run cf:app:deploy`, OpenNext)은 미러입니다.
- **수집 워커:** `main`에 머지되면 `.github/workflows/deploy-ingest.yml`이 D1 원격 마이그레이션과 워커 배포를 합니다. 저장소 시크릿 `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`가 있어야 합니다. 손으로는 `npm run cf:ingest:deploy`. [`docs/cloudflare-deploy.md`](docs/cloudflare-deploy.md)
- **CI:** `.github/workflows/ci.yml`이 lint, 테스트, `verify:*` 가드, 타입 검사를 돌립니다.

---

## 환경 변수

값은 저장소에 두지 않습니다. 아래는 이름만 적습니다.

**Next 앱 (`.env.local`)**

| 변수 | 기본 | 설명 |
|------|------|------|
| `API_STUB_MODE` | `true` | stub 정책 (외부 API 차단, 시드 JSON). 운영은 `false` |
| `DATA_PROFILE` | `lite` | `lite` \| `full` — 서버 전용 |
| `DATALASTIC_API_KEY` | — | 선박 제원·이력·반경, 해역 날씨 |
| `AISSTREAM_API_KEY` | — | AISstream 선박 위치 |
| `ADSBEXCHANGE_API_KEY` | — | ADS-B Exchange (RapidAPI). 없으면 adsb.lol |
| `FIRMS_MAP_KEY` | — | NASA FIRMS (있으면 라이브) |
| `CONGRESS_API_KEY` | — | CRS 보고서 목록 |
| `ANTHROPIC_API_KEY` | — | 요약·번역 (`LLM_*_ENABLED`와 함께) |
| `CASE_EDITOR_SECRET` · `CASE_EVIDENCE_HMAC_SECRET` | — | 사건 파일 편집 API · 센서 근거 서명 |
| `INGEST_CRON_SECRET` | — | 수집 워커 인증 |
| `TELEGRAM_OSINT_ENABLED` | `true` | 텔레그램 OSINT |
| `FREESOUND_API_KEY` | — | 사운드 프록시 |
| `SYNC_POLL_MS` | `300000` | `/api/data-sync` 폴링 |
| `NEXT_PUBLIC_SITE_URL` · `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | — | 공개 주소 · 푸시 공개키 |

**예시 파일에 있는 변수 (자동 생성)** — 수집 워커는 `.dev.vars`, 운영은 Wrangler secret에 넣습니다.

<!-- AUTO:env:start -->
| 예시 파일 | 변수 이름 |
|------|------|
| `.env.example` | `CONGRESS_API_KEY` `OPENSKY_CLIENT_ID` `OPENSKY_CLIENT_SECRET` |
| `.env.local.example` | `ADSBEXCHANGE_API_KEY` `ADSBEXCHANGE_MIL_URL` `ADSB_API_KEY` `AISSTREAM_API_KEY` `ANTHROPIC_API_KEY` `ANTHROPIC_LIGHT_MODEL` `ANTHROPIC_MODEL` `API_STUB_MODE` `CASE_EDITOR_SECRET` `CASE_EVIDENCE_HMAC_SECRET` `CESIUM_GOOGLE_3D` `CESIUM_ION_TOKEN` `CLOUDFLARE_ACCOUNT_ID` `CLOUDFLARE_D1_API_TOKEN` `CLOUDFLARE_D1_DATABASE_ID` `CLOUDFLARE_R2_API_TOKEN` `CLOUDFLARE_R2_BUCKET` `CLOUDFLARE_RADAR_TOKEN` `DATABENTO_API_KEY` `DATA_PROFILE` `DEEPL_API_KEY` `FIRMS_MAP_KEY` `FRED_API_KEY` `FREESOUND_API_KEY` `GFW_API_TOKEN` `GIE_API_KEY` `GLOBE_THUMB_BAKE_TOKEN` `GOOGLE_TRANSLATE_API_KEY` `INVESTIGATE_PUBLIC_ENABLED` `LIVEUAMAP_API_KEY` `LIVEUAMAP_DAILY_BUDGET` `LIVEUAMAP_FEED_URL` `LIVEUAMAP_RESID_MAP` `LIVEUAMAP_USE_MOCK` `LLM_DAILY_LAMP_ENABLED` `LLM_NEWS_DIGEST_ENABLED` `LLM_RESULT_CACHE_D1` `MARINETRAFFIC_API_KEY` `NASA_FIRMS_API_KEY` `NEPTUN_ENABLED` `NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY` `NEXT_PUBLIC_DATA_CDN` `OFFICIAL_DOCS_WORKER_ORIGIN` `SENTINEL_HUB_CLIENT_ID` `SENTINEL_HUB_CLIENT_SECRET` `SHIP_MOVEMENT_ADMIN_SECRET` `SHIP_MOVEMENT_WARM_SECRET` `STATSOFTHEWORLD_API_KEY` `SYNC_POLL_MS` `TELEGRAM_API_HASH` `TELEGRAM_API_ID` `TELEGRAM_OSINT_ENABLED` `TELEGRAM_PHONE` `TELEGRAM_USE_EMBED` `TRANSLATE_DAILY_CHAR_BUDGET` `TRANSLATE_FREE_FALLBACK` `TZEVA_ADOM_ENABLED` `UCDP_ACCESS_TOKEN` `US_CARRIERS_POLL_MIN_INTERVAL_MINUTES` `US_CARRIERS_WARM_SECRET` |
| `.dev.vars.example` | `ADSB_LOL_API_KEY` `ADSB_LOL_DAILY_REQUESTS` `ADSB_WARM_URL` `AIS_WARM_URL` `CASE_EDITOR_SECRET` `CASE_EVIDENCE_HMAC_SECRET` `DEEPSTATE_SYNC_URL` `DISPUTE_HATCH_WARM_URL` `EMAIL_FROM` `EMAIL_PUBLIC_BASE` `INGEST_CRON_SECRET` `INVESTIGATE_PUBLIC_ENABLED` `LIVEUAMAP_SYNC_URL` `NASA_FIRMS_API_KEY` `NEWFEEDS_SYNC_URL` `NEWS_WARM_URL` `NEXTJS_ENV` `OPENSKY_CLIENT_ID` `OPENSKY_CLIENT_SECRET` `RESEND_API_KEY` `TUNNELS_WARM_URL` `UKRAINE_HATCH_WARM_URL` |
<!-- AUTO:env:end -->

전체 목록·템플릿: [`.env.example`](.env.example) · [`.env.local.example`](.env.local.example) · [`.dev.vars.example`](.dev.vars.example) · [`docs/시크릿-설정-가이드.md`](docs/시크릿-설정-가이드.md)

> **보안:** API 키·운영 플래그는 서버 전용. 클라이언트는 `initRuntimeConfig()` 경로만 사용합니다.

---

## 성능 · 최적화

**데이터 2층:** [docs/data-architecture-2tier.md](docs/data-architecture-2tier.md) (R2/D1 창고 + 실시간 폴링)

| 항목 | 동작 |
|------|------|
| stub 모드 | `public/data/*-seed.json` |
| live 가드 | `liveRenderGuard` — stub off 시 폴링·상한 보수화 (AIS 표시 상한 1500) |
| lite / full | `DATA_PROFILE` — 창고 해상도 옵션 |
| gzip JSON | `fetchJsonPreferGzip` · `compress-data-gzip.js` |
| JSON 워커 | `jsonParse.worker.ts` |
| 레이어 캡 | 일반 **30** · Ultra-Lite **16** — SSOT [`src/config/straitdesk.config.ts`](src/config/straitdesk.config.ts) → `layerExclusiveCap` · 패키지 hard **64** |
| `cameraBusyGuard` | tween/드래그 중 무거운 갱신 pause |

(위 레이어 캡 줄은 `npm run verify:product-spec`이 검사합니다.)

---

## 프로젝트 구조

```
src/
  app/                  # Next.js App Router 페이지 + API (/api/*)
  components/
    GlobeDashboard.tsx  # 지구본·레이어·패널 통합
    globe/              # 우측 상황판(RightDock), 사건 파일(ParchmentDossier·Dossier*), 5대양·육상 패널, 속보 등급 배지
    landing/            # 소개 페이지
    mobile/             # 휴대폰 앱형 화면(사건·지도·내 나라·더보기)
  lib/
    brand.ts            # 서비스명 SSOT
    intel/              # 속보 2축 등급
    leadership/         # 조직도·인물 동향·CRS·연구기관 보고서
    officialDocs/       # 공식 문서 수집·매칭·번역
    deepReport/ insight/  # 심층 보고서·아침 브리핑 작성과 발송
    land/               # 육상 활동 분류
    strikeMatch/        # 피격 선박 매칭 (확인/유력/가능)
    firstScreenLayers.ts · layerLab.ts · viewPackages.ts · liveRenderGuard.ts
  data/sourceCatalog.ts # 출처 문자열 정본
workers/cron-ingest/    # Cloudflare 수집 워커 (D1/R2, 메일 크론)
drizzle/                # D1 마이그레이션
docs/                   # 설계·체크리스트
public/data/            # stub 시드
```

### 에이전트 스킬

AI 에이전트(Claude Code, Codex, Cursor)가 읽는 스킬은 `.agents/skills/`에 있다. 전체 목록·출처·라이선스는 `.agents/skills/README.md`에 있고, `AGENTS.md`와 `CLAUDE.md`가 같은 폴더를 가리킨다.

- `.agents/skills/premium-terminal-landing/SKILL.md` — 랜딩 히어로·스크롤 스토리용 프리미엄 터미널 디자인. AI 양산형 슬롭 금지, 상단 1px sheen 조명, 다크 베이스 + 앰버 한 점(5% 이하), 투명도 기반 텍스트 계층, `transform`·`opacity` GPU 합성 스크롤 연동(스크롤 커튼·텍스트 필·고정 카드 스택)과 `prefers-reduced-motion` 대응. `LanguageGateOverlay`의 기준 구현은 `src/components/LanguageGateOverlay.tsx`와 `src/app/globals.css`의 `.landing-terminal-*` 규칙이다.
- `.agents/skills/extreme-fact-insight/SKILL.md` — 관측·주장·추론·미확인 4분류, 경쟁가설분석(ACH), 극단적 팩트주의 문체.
- `.agents/skills/verification-before-completion/SKILL.md` — 완료·사실 보고 전에 실제 도구 출력으로 확인하는 절차.

---

## 데이터 빌드

```bash
npm run data:build:lite
npm run data:build:full
npm run data:sync
npm run dev:live
node scripts/compress-data-gzip.js all
```

---

## 출처 표기 · 라이선스 공개 의무

> Public Domain·무료 공개 API·일반 npm 라이브러리는 별도 표기 의무 없이 제외.  
> 상세: [`docs/copyright-checklist.md`](docs/copyright-checklist.md) · 앱 **「출처」** 패널 (`MethodologySourcesPanel`)

### 신뢰도 축 (과장 금지)

이 제품에는 **두 개의 다른 축**이 있습니다. 둘 다 “진실 점수”가 아닙니다.

| 축 | 모듈 | 의미 |
|----|------|------|
| **매체 Tier (T1–3)** | `mediaTiers` · `NewsTrustTierPanel` | 기사·RSS의 편집독립 |
| **레이어 증거 종류** | `layerReliability` · EvidenceTier | 지도 레이어가 어떤 종류의 앎인가 + 신선도 |

**EvidenceTier 6단계** (`src/lib/evidenceTier.ts`):

| tier | 뜻 | 렌더 |
|------|-----|------|
| `observed` | 위성·항적처럼 기계가 잡아낸 신호 | 실선 |
| `reported` | 매체가 전하고 교차로 잡힌 내용 | 실선 |
| `claimed` | **교전 당사국 발표 · 독립 검증 없음** | 점선 |
| `unverified` | 한 경로만의 전언 | 점점선 |
| `model` | 우리가 계산한 점수 | 파선 |
| `synthetic` | 데모·플레이스홀더 — **프로덕션 자동 제외** | (미노출) |

`claimed` 는 ArmyInform(우크라 국방부 매체) 같은 당사자 발표용입니다.
관측과 시각적으로 구분되지 않으면 제품의 인식론이 무너집니다.

### 데이터 무결성 게이트

`npm run verify:data` — 빌드(`ci-build.js`)에서 자동 실행됩니다.
널섬(0,0) 좌표 · 빈/낡은 `.json.gz` · 합성 플레이스홀더 · 좌표 중복을 막습니다.
상세: [`docs/data-integrity.md`](docs/data-integrity.md) · 감사 원본: `DATA-AUDIT-2026-07-31.md`

> `status: "blocked"` 인 레이어는 출처 표기가 실제와 달라 **의도적으로 노출을 막은 것**입니다.
> 데이터 없음을 보여주는 편이, 잘못된 출처로 표기된 합성 데이터를 보여주는 것보다 낫습니다.

### 과거 스냅샷 (`?asOf=YYYY-MM-DD`)

하단 **기준일 스크러버**와 scene 딥링크의 `asOf`는 **일별 랭크·세계 긴장 지수(D1 `daily_entity_ranks`)** 를 그날로 바꿉니다.

- **재생하지 않는 것:** AIS · ADS-B · FIRMS · Telegram 등 라이브 점 (히스토리 모드에서 끄고, “현재 관측만” 고지)
- **다음 트렌치:** R2 `frames/{date}/{layerId}.json` 계약은 `historicalFrames.ts`에만 고정. 수집 cron은 아직 없음.

### 비공식(문서화되지 않은) 엔드포인트 사용 원칙

공식 API 문서가 없는 소스라도, 브라우저 네트워크 요청을 분석해 실제 사용 중인 엔드포인트를 확인하고 쓸 수 있다 — 단, 아래 원칙을 지킨다.

- **폴링 주기 여유 있게** — 신규 데이터 발생 빈도에 맞춰 최소 간격 설정 (며칠에 한 번 갱신되는 소스에 초 단위 폴링 금지)
- **User-Agent에 식별 정보 명시** — 익명 크롤러처럼 위장하지 않음
- **ToS·라이선스 우선 확인** — Open Government Licence 등 재사용 허용 근거가 있는지 먼저 확인, 명시적 금지가 있으면 사용 안 함
- **트래픽 규모 커지면 발행 기관에 공식 피드 문의** — 개인 프로젝트 수준을 넘어서면 리버스 엔지니어링 대신 정식 채널 요청
- **앱 내 「출처」 패널에 비공식 소스임을 명시** — 공식 경보 대체 불가 문구 포함 (NEPTUN·Tzeva Adom과 동일 원칙)

적용 사례: **UKMTO** (`sccd.royalnavy.mod.uk/api/ukmto/all`) — 공식 공개 API 없음, 클라이언트 JS 번들 분석으로 확인한 엔드포인트.

### ODbL — 출처·라이선스 링크 필수

| 대상 | 앱 내 사용 |
|------|------------|
| **VIINA** | 우크라 전선 — **렌더링 전용**, export 금지 |
| **OpenStreetMap** | 기지·DC·허브 등 |
| **OurAirports** | 공항 포인트 |

**VIINA 필수 문구 (ODbL 4.3)**  
> 본 지도에는 VIINA(ODbL v1.0)에 따라 제공된 정보가 포함됩니다. 데이터는 화면 렌더링 전용이며, 원본 추출·API 제공은 하지 않습니다.

### CC BY 4.0

| 대상 | 레이어 |
|------|--------|
| **Global Energy Monitor** | 유가스 파이프 · LNG |
| **World Bank Open Data** | 경제 중심지·양피지 보조 통계 |

### MIT License

| 저장소 | 사용 |
|--------|------|
| **[IRONSIGHT](https://github.com/NoblerWorks-HQ/IRONSIGHT)** | Telegram 채널 카탈로그 |

### 제공자 attribution · 이용약관

| 제공자 | 데이터 |
|--------|--------|
| **NEPTUN** | 우크라 드론·미사일·공습 |
| **GDELT** | 뉴스·사이버·선거 |
| **NASA FIRMS** | 위성 화재 |
| **UCDP** | 분쟁 사건 |
| **SIPRI** | 축 허브 무기거래 호·요약 (원 DB 재배포 없음) |
| **V-Dem** | 분쟁 외교사 렌즈 **개념 참고** (전수 데이터 미사용) |
| **Critical Node Atlas (MIT)** | 크리티컬 노드 |
| **TeleGeography** | 해저 케이블 |
| **PeeringDB** | IXP |
| **adsb.lol / AISstream** | 군용기·선박 |
| **Pikud HaOref** | 이스라엘 공습 |
| **Datalastic** | 선박 제원·이력·반경, 해역 날씨 (유료 API) |
| **NOAA NCEP GFS-Wave** | 해상 파고 예보 (미 정부 자료, 퍼블릭 도메인) |
| **UKMTO** (Royal Navy) | 홍해·호르무즈 등 상선 피습·나포 경보 (비공식 엔드포인트) |
| **The Space Devs** | 우주 발사 |
| **Freesound** | 긴장·경제·UI 앰비언트 |
| **Global Trade Alert** | 무역정책 조치 — 관세·보조금·수출제한 (CC BY 4.0) |
| **Yahoo Finance** | 티커 |
| **Google Translate** (비공식) | 뉴스·NEPTUN·TG 한국어 UI |

**OFAC / UN / EU / UK** — 제재·무기 금수 목록

### 이용 제한·면책

| 항목 | 내용 |
|------|------|
| **VIINA** | 렌더링 전용 · export 금지 |
| **NEPTUN · Tzeva Adom** | 비공식 피드 · **공식 경보 대체 불가** |
| **UKMTO** | 비공식(리버스 엔지니어링) 엔드포인트 · 예고 없이 변경/차단 가능 · **공식 경보 대체 불가** |
| **Telegram OSINT** | 채널 글은 운영자 소유 · AI/뉴스 파이프라인 **금지** |
| **사운드** | 시뮬레이션 UX용 · 실제 전장·경보 대체 아님 |

### 조직도·심층 보고서·공식 문서 출처

| 제공자 | 쓰는 곳 | 화면에 싣는 것 |
|--------|---------|----------------|
| **미 의회조사국 CRS** (의회도서관 API) | 인물 동향 보고서 | 제목·날짜·원문 링크 |
| **연구기관 RSS** (`src/lib/deepReport/sources.ts`) | 심층 보고서 근거, 인물 동향, 사건 파일 더 읽을거리 | 제목·날짜·원문 링크, 검증한 인용문 |
| **각국 정부·국제기구 공식 문서** (연방관보, 외교·국방부, UN·NATO·IMO 등) | 공식 문서 브리핑, 심층 보고서 | 제목·날짜·원문 링크, 사본 열람 |

이 출처들의 라이선스·상업 이용 여부는 아직 이 README에 정리하지 않았습니다. 정리하면 `sourceCatalog.ts`의 `dataLicense`·`commercialUse` 필드와 이 표에 적습니다.

문자열 단일 출처: [`src/data/sourceCatalog.ts`](src/data/sourceCatalog.ts)

---

---

## 개발 메모

- Windows·OneDrive: `next.config.mjs` dev 시 webpack 메모리 캐시 (청크 404 방지)
- `npm run dev:clean` — `.next` 삭제 후 dev
- 레이어 설정: `localStorage` `straitdesk-layers-v39` (`src/lib/layerPrefs.ts`의 `LAYER_PREFS_KEY`)
- 사운드 on/off: `soundPrefs` / 벨 토글
- TypeScript·ESLint: Next.js 기본 설정
- README의 `<!-- AUTO:…:start -->` ~ `<!-- AUTO:…:end -->` 칸은 손으로 고치지 않습니다. `npm run readme:sync`가 코드에서 다시 만들고, `main`에 머지되면 `.github/workflows/readme-sync.yml`이 같은 일을 하고 바뀐 게 있으면 커밋합니다. 칸 밖의 설명은 손으로 고칩니다.
