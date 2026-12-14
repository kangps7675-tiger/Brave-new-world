# Vercel 빌드 CPU와 반복 오류를 줄인 자리

2026-12-14. Vercel 주간 비용($15, 그중 빌드 CPU $8.31)과 배포 로그의 반복 오류를 줄이려고
손댄 곳을 적어 둔다. 새 기능은 없다 — 나가는 데이터와 화면은 그대로다.

## 1. 문서·테스트만 바뀐 프리뷰는 빌드하지 않는다

`vercel.json`의 `ignoreCommand`가 `scripts/vercel-ignore-build.mjs`를 부른다.

| 바뀐 것 | 프리뷰 배포 | 프로덕션(main) |
|---|---|---|
| `docs/`, `*.md`, `.github/`, `e2e/`, `*.test.ts` 등 | 빌드 건너뜀 | 빌드 |
| `src/`, `public/`, `package.json`, `next.config.*` 등 | 빌드 | 빌드 |

- Vercel 규칙 그대로다. 스크립트가 **exit 0**이면 빌드를 건너뛰고, **exit 1**이면 빌드한다.
- 프로덕션(`VERCEL_ENV=production`)과 `main` 브랜치는 문서만 바뀌어도 **항상 빌드**한다.
- 변경 목록을 못 읽으면(얕은 클론·git 없음) **빌드**한다. 모르면 빌드하는 쪽이 안전하다.
- 건너뛰기 목록에 `src/`·`public/`는 없다. 목록은 `SKIP_RULES` 한 곳에만 있다.

확인: `node scripts/vercel-ignore-build.mjs --files docs/a.md README.md`

## 2. D1이 없는 환경(Vercel)에서는 조용히 빈 목록

`getDb()`는 D1 바인딩도 HTTP 자격 증명도 없으면 `D1UnavailableError`를 던진다.
예전에는 공식 문서 경로가 요청마다 이걸 `console.error`로 두 번씩 찍었다. 지금은:

- 응답: `200` + `docs: []` + `dbUnavailable: true` + 이유 문구. **"문서 없음"이 아니라 "읽지 못함"**이다.
- 로그: 프로세스당 `console.warn` 한 줄.
- Cloudflare Workers(운영 본진)에서는 바인딩이 있으므로 예전 그대로 D1을 읽는다.

## 3. 막힌 상류는 잠시 부르지 않는다 (`src/lib/upstreamCooldown.ts`)

| 응답 | 기억하는 시간 | 이유 |
|---|---|---|
| `403` | 6시간 | 사이트가 우리를 막았다(아산정책연구원·ISW는 Cloudflare가 데이터센터 IP를 막는다). 다시 물어도 같은 답 |
| `429` | 15분 | 요청 제한. 잠깐 쉬면 풀린다 |
| 그 밖(5xx·타임아웃) | 기억하지 않음 | 일시 장애일 수 있으니 다음 요청이 다시 시도한다 |

- 연구기관 피드(`/api/deep-report-sources`, `/api/deep-report-sources/body`)가 이걸 쓴다.
  쿨다운 중인 기관은 상류를 부르지 않고, 응답의 `sources[].error`에 이유가 남는다.
- OpenSky(`/api/adsb-traffic`, `/api/reefwatch`)도 같은 장치를 쓴다. 리프워치는 쿨다운 중에
  마지막으로 받은 항적(30분 안)을 그대로 보여 주고 언제 것인지 밝힌다.
- IODA(`/api/internet-outages`)도 403·429면 잠시 쉬고, 1시간 안의 마지막 성공 응답을 `stale`로 내보낸다.

## 4. 같은 오류 로그는 5분에 한 번 (`src/lib/apiRouteLog.ts`)

`logApiRoute(route, "error", message)`가 같은 라우트·같은 메시지로 반복되면 5분 동안 한 번만
찍고, 그동안 접은 횟수를 다음 줄에 `suppressed`로 붙인다. warn·info는 접지 않는다.

## 5. 해상 보도 수집은 20초에서 끊는다 (`src/lib/maritime/navalNewsFeeds.ts`)

- 피드 23곳을 8초 타임아웃으로 6곳씩 돌리면 운 나쁜 날 32초가 피드에만 들어간다.
  여기에 D1 조회와 제목 번역이 겹치면 60초에 잘려 화면이 아무것도 못 받는다.
- 지금은 전체 20초 예산을 두고, 넘으면 남은 피드는 "못 받음"으로 세고 그때까지 받은 것으로 답한다.
- `/api/naval-activity`는 성공한 수집을 인스턴스당 5분 재사용한다. 하나도 못 받았으면 기억하지 않는다.

## 6. Yahoo 시세는 깨져도 나머지를 살린다 (`src/lib/stockTickersFetch.ts`)

- 가격·등락이 문자열로 와도 숫자로 읽는다. 없으면 `null`이다 — 0%로 둔갑시키지 않는다.
- 묶음 호출이 통째로 실패하면 종목별로 다시 물어 읽힌 것만 쓴다.
- 한 건도 못 읽었을 때만 실패로 던진다(그때는 12분 캐시에 빈 값이 앉지 않는다).
