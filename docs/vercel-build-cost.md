# Vercel 빌드 CPU와 반복 오류를 줄인 자리

2026-12-14. Vercel 주간 비용($15, 그중 빌드 CPU $8.31)과 배포 로그의 반복 오류를 줄이려고
손댄 곳을 적어 둔다. 새 기능은 없다 — 나가는 데이터와 화면은 그대로다.

## 1. 문서·테스트만 바뀐 배포는 빌드하지 않는다

`vercel.json`의 `ignoreCommand`가 `scripts/vercel-ignore-build.mjs`를 부른다.

| 바뀐 것 | 프리뷰 배포 | 프로덕션(main) |
|---|---|---|
| `docs/`, `*.md`, `.github/`, `e2e/`, `*.test.ts` 등 | 빌드 건너뜀 | 마지막 성공 배포 뒤로 이것만 바뀌었으면 건너뜀 |
| README 자동 갱신 커밋(`readme-sync.yml`) | 해당 없음 | 빌드 건너뜀 |
| `src/`, `public/`, `package.json`, `next.config.*` 등 | 빌드 | 빌드 |

- Vercel 규칙 그대로다. 스크립트가 **exit 0**이면 빌드를 건너뛰고, **exit 1**이면 빌드한다.
- 변경 목록을 못 읽으면(얕은 클론·git 없음) **빌드**한다. 모르면 빌드하는 쪽이 안전하다.
- 건너뛰기 목록에 `src/`·`public/`는 없다. 목록은 `SKIP_RULES` 한 곳에만 있다.

확인: `node scripts/vercel-ignore-build.mjs --files docs/a.md README.md`

### 운영 배포는 1시간에 한 번 묶는다 (2026-12-25)

미리보기를 끈 뒤에도 main 머지마다 운영 빌드가 한 번씩 돌았다. 빌드 한 번이 Enhanced 8코어 × 약 3분 반 ≈ 30 CPU분(약 $0.10)이고,
머지가 몰린 12월 22일(Vercel 청구일 기준)에는 운영 빌드 96번, 2,984 CPU분($10.44)이 나왔다. 1분 안에 PR 대여섯 개를 머지해도
동시 빌드(On-Demand Concurrent Builds)가 켜져 있어 각각 따로 빌드됐다. 필성이 1시간 묶음을 골랐다.

- `vercel.json`에서 `main` 자동 배포를 껐다(`"main": false`). 머지해도 Vercel이 바로 빌드하지 않는다.
- `.github/workflows/vercel-hourly-deploy.yml`이 매시 7분에 `scripts/vercel-hourly-deploy-check.mjs`로
  마지막 배포 뒤 바뀐 파일을 보고, 앱 코드가 바뀌었을 때만 Vercel 배포 훅을 부른다.
  운영 배포 성공을 확인한 커밋은 태그 `deploy/vercel-production`에 남는다.
- 머지 뒤 운영 반영은 최대 1시간(+ 빌드 3~4분) 늦다. 급하면 Actions에서 이 워크플로를 손으로 돌린다(force를 켜면 무조건 배포).
- 12월 20~23일 기록으로 치면 운영 빌드 193번이 53번이 된다(-72%).
- 시크릿 `VERCEL_PRODUCTION_DEPLOY_HOOK`(main 브랜치 배포 훅 주소)이 있어야 한다. 없으면 워크플로가 실패로 표시된다.
- 배포 훅 호출 뒤 GitHub에 새로 기록된 Vercel 운영 배포가 같은 커밋으로 성공해야 표시를 옮긴다.
  실패하거나 20분 안에 성공을 확인하지 못하면 작업이 실패하고 표시는 그대로 남아 다음 시간에 다시 시도한다.
- Cloudflare Workers Builds와 인제스트 워커 배포(`deploy-ingest.yml`)는 이 변경과 상관없이 머지마다 그대로 돈다.

### 프로덕션에서 건너뛰는 경우 (2026-12-19, 2026-12-25에 하나 뺌)

2026-12-25부터 README 자동 갱신 커밋을 HEAD만 보고 건너뛰는 규칙은 뺐다. 1시간 묶음 배포에서는 HEAD가 README 커밋이어도
그 앞의 코드 머지가 아직 운영에 없을 수 있다. README 커밋은 이제 Vercel 배포를 따로 일으키지 않으므로 규칙이 필요 없다.
아래는 그 전 기록이다.

2026-12-14에는 프로덕션을 항상 빌드했다. 그런데 `readme-sync.yml`이 머지마다 README만 고친 커밋을
main에 하나 더 올려서, 같은 코드를 프로덕션에서 두 번씩 빌드했다(12월 19일 오전 11:20~오후 2시
프로덕션 빌드 16번 중 4번).

- **README 자동 갱신 커밋**: 작성자가 `github-actions[bot]`이고, 부모가 하나이고, 부모 대비
  `README.md` 한 파일만 바뀐 커밋이다. 부모는 방금 머지된 커밋이고 그 커밋이 자기 배포를 따로 받으므로
  건너뛴다. 이 커밋은 머지 빌드가 아직 도는 1분 안에 들어오기 때문에 아래 두 번째 규칙으로는 잡히지 않는다.
- **마지막 성공 배포 뒤로 문서·테스트만 바뀐 경우**: 비교 기준은 HEAD^가 아니라
  `VERCEL_GIT_PREVIOUS_SHA`(이 브랜치에서 마지막으로 성공한 배포)다. 그 사이에 배포되지 못한
  코드 커밋이 있으면 빌드한다. 이 값이 비었으면(브랜치 첫 배포) 빌드한다.

건너뛴 배포는 Vercel 목록에 Canceled로, GitHub 커밋 상태에는 "Canceled by Ignored Build Step"(성공)으로 남는다.
운영 주소는 바로 앞 머지 배포에 그대로 붙어 있다. 머지 빌드가 실패하면 README 커밋이 다시 빌드해 주지
않으므로, 그때는 머지 배포를 Vercel에서 다시 배포한다.

### PR 브랜치는 Vercel이 배포하지 않는다 (2026-12-19)

`vercel.json`의 `git.deploymentEnabled`가 `main`과 `dev`만 켜고 나머지 브랜치(`**`)는 끈다. 12월 19일 0시 22분부터 오후 1시 53분까지 Vercel 배포 100번 중 61번이 PR 브랜치 미리보기였다(브랜치 36개, 한 브랜치에 최대 5번). 필성이 끄기로 정했다.

- PR에는 Vercel 미리보기 주소와 「Vercel Preview Comments」 검사가 더는 붙지 않는다. GitHub 검사(lint·테스트·e2e·보안)와 Cloudflare Workers Builds는 그대로 돈다.
- 미리보기가 꼭 필요하면 그 브랜치를 `dev`에 올려 개발자 화면으로 보거나, `vercel deploy`로 손으로 한 번 배포한다.
- 같은 브랜치 이름이 켜는 규칙과 끄는 규칙에 함께 걸리면 Vercel은 배포한다. 그래서 `main`·`dev`는 `**`에 걸려도 배포된다. 브랜치 이름에 `/`가 들어가므로 `*`가 아니라 `**`를 쓴다.
- Cloudflare Workers Builds의 브랜치 빌드는 Cloudflare 대시보드 설정이라 이 파일로 못 끈다.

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
