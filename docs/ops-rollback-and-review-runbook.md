# 운영 안정성 런북 — 배포 후 헬스체크 · 3분 롤백 · PR 독립 리뷰

CrossCheckGlobe 운영(`https://www.crosscheckglobe.com`)을 배포한 뒤 **누가 언제 무엇을 보고** 이상 여부를 판단하고, 문제가 생기면 **3분 안에 되돌리는** 절차다. 마지막 절은 비개발자 창업자가 다른 사람(또는 AI)이 올린 PR을 직접 판단할 때 쓰는 10항목 체크리스트다.

이 문서는 저장소에 실제로 있는 워크플로·스크립트·엔드포인트만 근거로 한다. 없는 장애 알림 시스템(슬랙 봇·모니터링 서비스·온콜 자동 호출 등)은 없다. 모든 확인은 사람이 직접 한다.

## 0. 지금 배포가 굴러가는 구조 (근거)

| 무엇 | 실제 파일·경로 | 어떻게 도나 |
|---|---|---|
| dev → main | `.github/workflows/promote-dev-to-main.yml` | 매시 2분(`cron: "2 * * * *"`)에 main을 dev로 fast-forward 또는 병합. Actions 탭에서 손으로도 실행 가능(`dev_wins`, `deploy_now` 입력). dev 커밋의 CI(ci.yml)가 성공해야 올라가고, 결과가 dev와 README.md 말고 다르면 멈춘다. |
| Vercel 운영 배포 | `.github/workflows/vercel-hourly-deploy.yml` | 매시 7분(`cron: "7 * * * *"`)에 main을 보고, 태그 `deploy/vercel-production` 뒤로 앱 코드가 바뀌었을 때만 Vercel 배포 훅(`VERCEL_PRODUCTION_DEPLOY_HOOK`)을 부른다. `force`를 켜면 바뀐 게 없어도 바로 배포. `vercel.json`에서 main 자동 배포는 꺼져 있어 이 훅이 운영 배포의 유일한 입구다. |
| dev 미리보기 | `.github/workflows/dev-preview.yml` | 손으로 실행(workflow_dispatch)할 때만 `VERCEL_DEV_DEPLOY_HOOK`으로 dev 빌드를 부른다. 주소: `https://brave-new-world-git-dev-kangps7675-6068s-projects.vercel.app` (Vercel 로그인 계정만 열림). |
| 인제스트 워커 | `.github/workflows/deploy-ingest.yml` | main에 `workers/cron-ingest/**`, `drizzle/**`, `src/lib/**`, `wrangler.ingest.toml`, `package.json`, `package-lock.json` 중 하나가 바뀌어 머지되면 **D1 원격 마이그레이션을 먼저 적용한 뒤** 워커 `conflict-view-ingest`를 배포한다. 손으로는 Actions → `Deploy ingest worker` → Run workflow. |
| README 자동 칸 | `.github/workflows/readme-sync.yml` | main에 `src/app/**` 등이 바뀌면 README 자동 칸을 다시 만들어 커밋한다. 운영 화면과 무관. |
| PR 검사 | `.github/workflows/ci.yml` + Cloudflare Workers Builds | `quality`(lint·vitest·검증 스크립트·tsc·`verify:security`), `e2e`(Playwright), `security`(npm audit 게이트·gitleaks) 잡이 PR마다 돈다. Cloudflare Workers Builds는 저장소 밖 Cloudflare 통합이 붙이는 별도 체크다. |
| Cloudflare 앱 미러 | `wrangler.jsonc` · `docs/cloudflare-deploy.md` | Vercel이 본진이고, OpenNext 기반 Cloudflare Workers 앱은 미러다. Workers Builds 대시보드가 빌드·배포한다. |
| 상태 확인 | `GET /api/pipeline-health` | 무료 1차 출처 5곳(USGS·연방관보·IODA·Polymarket Gamma·ADSB.lol 군용기)을 실제로 찔러 `ok`/`degraded`/`down`, 지연, 확인 시각, 핵심 데이터 신선도(`freshness`)를 돌려준다. 결과는 5분 기억한다(`cached`, `cacheTtlMs`). 라우트 자체가 실패하면 503 + `ok:false`. |
| 운영 자가진단 | `GET /api/pipeline-health?ops=1` + `Authorization: Bearer <INGEST_CRON_SECRET 또는 CASE_EDITOR_SECRET>` | 인증된 호출에만 `opsChecks`(시크릿 유무 불리언·D1 표 확인·봇 가드 모드·라이선스 플래그)가 붙는다. 인증 없이 부르면 401이며, `?ops=1` 응답은 CDN에 캐시하지 않는다. |

**알아 둘 함정 두 가지**

- dev에 머지하면 사람이 아무것도 안 해도 **매시 2분에 main으로 올라가고, 그 뒤 7분 배포에서 운영에 뜬다.** "dev까지만 올렸다"는 안전지대가 아니다.
- main에만 revert 커밋을 넣어도 다음 정시에 `promote-dev-to-main.yml`이 dev를 다시 main에 합친다. **원인 커밋은 dev에서 되돌려야** 한다(2절).

---

## 1. 배포 후 5분 헬스체크 체크리스트

운영 배포가 끝났다고 판단되는 시점(아래 1-1에서 확인)부터 5분 안에 순서대로 본다. 하나라도 비정상이면 2절로 간다.

### 1-1. 어떤 커밋이 올라갔는지 확인 (30초)

- [ ] GitHub Actions → `Vercel 운영 배포 (1시간 묶음)` 최근 실행이 초록이고, 로그에 `Vercel 배포 접수`가 찍혔는가.
- [ ] 저장소 태그 `deploy/vercel-production`이 지금 `main`의 최신 커밋을 가리키는가. (`git fetch --force origin refs/tags/deploy/vercel-production && git rev-parse deploy/vercel-production origin/main` — `vercel-hourly-deploy.yml`이 배포 직후 이 태그를 옮긴다.)
- [ ] 이번 변경에 `workers/cron-ingest/**`·`drizzle/**`·`src/lib/**`·`wrangler.ingest.toml`·`package.json`·`package-lock.json`이 들어 있으면 Actions → `Deploy ingest worker` 실행이 초록인지 확인한다. 초록이면 D1 마이그레이션 뒤 워커 배포까지 끝난 것이다.

### 1-2. 사이트 생존 확인 (1분)

운영 주소 `https://www.crosscheckglobe.com` 기준.

- [ ] 첫 화면이 200으로 뜨는가. (예: `curl -sS -o /dev/null -w "%{http_code}\n" https://www.crosscheckglobe.com/`)
- [ ] `GET https://www.crosscheckglobe.com/api/pipeline-health` 가 200이고 `"ok": true`인가.
- [ ] 응답의 `summary.down`이 0인가. `degraded`가 있으면 `sources`에서 어느 출처(`usgs`, `federal-register`, `ioda`, `polymarket-gamma`, `adsb-lol`)가 `error` 코드(`slow`, `unexpected_shape`, `http_*` 등)를 냈는지 적어 둔다.
- [ ] `freshnessSummary.ok === freshnessSummary.total`인가(핵심 해역 선박 수·에너지 선물 기준일 등이 비거나 묵지 않았는가). `allOk`는 출처 5곳과 신선도가 모두 `ok`일 때만 `true`다.
- [ ] 응답이 503이거나 `"ok": false`·`"error": "unavailable"`이면 즉시 2절. 5분 안에 다시 불러 `cached`가 `true`인지도 본다(5분 캐시라 같은 실패를 연달아 찌르면 같은 결과가 온다).

### 1-3. 운영 자가진단 (`ops=1`) (1분)

시크릿 값은 화면·로그·채팅에 남기지 않는다. 셸 환경변수에 이미 들어 있을 때만 아래처럼 부른다.

```bash
curl -sS -H "Authorization: Bearer $INGEST_CRON_SECRET" \
  "https://www.crosscheckglobe.com/api/pipeline-health?ops=1" | python3 -m json.tool
```

- [ ] 401이 아니고 200인가(시크릿이 없거나 틀리면 401).
- [ ] `opsChecks.secrets.*Configured` 가 이번 배포로 꺼져야 할 값과 다르지 않은가(기대: `ingestCronConfigured: true`, `caseEditorConfigured: true`; GFW·SAM.gov는 해당 키를 쓰는 경우만 `true`).
- [ ] `opsChecks.d1Schema.navalPositionOverridesTable` 이 `true`인가. `false`면 D1 마이그레이션이 안 붙은 것이고, `null`이면 확인 실패(`error`: `unavailable`/`timeout`/`query_failed`)이므로 "정상"으로 채우지 말고 적어 둔다.
- [ ] `opsChecks.security.botGuardMode` 가 `"enabled"`인가(`"disabled"`면 `BOT_GUARD=off`로 봇 가드가 풀린 상태).
- [ ] `opsChecks.licensing.commercialTierEnabled`·`gfwActive`·`gtaActive` 가 이번 배포 의도와 맞는가.

### 1-4. 화면에서 바로 보는 것 (1분)

- [ ] 운영 첫 화면에서 지구본·지도 타일·상단 크롬이 뜨고, 하단 상태줄(`PipelineHealthStrip`)이 뜨면 상태가 「정상」 또는 실패 시 「확인 불가」인지. 「정상」으로 채워 넣는 표시는 없다.
- [ ] 브라우저 개발자 도구의 Network에서 빨간 5xx가 반복되지 않는가. 특히 `/api/pipeline-health` 외에 이번 PR이 건드린 `/api/...` 경로.
- [ ] 모바일 폰 화면에서 핵심 동작(속보·하단 시트 열기)이 한 번에 열리는가.
- [ ] 인제스트가 걸린 배포라면 Cloudflare 대시보드 → Workers & Pages → `conflict-view-ingest` 의 최근 실행·로그(또는 로컬에서 `npm run cf:ingest:tail`)에 오류가 없는가. 스케줄은 워커가 돌 때만 갱신되므로 최대 몇 분 기다려 한 번 더 본다.

### 1-5. 5분 뒤에도 이상 없으면

- [ ] 1-2를 한 번 더 불러 `cached: false`로 새로 찌른 결과가 같고 `allOk: true`인지 확인하고 끝낸다.
- [ ] 이상이 있으면 다음 절로. 지금 시각, 본 커밋, 실패한 체크 항목, 응답 본문(시크릿 제외)을 남긴다.

---

## 2. 문제 발생 시 3분 내 신속 롤백 절차

원칙: **화면(Vercel)을 먼저 되돌리고, 원인은 dev에서 되돌린다.** main만 고치면 매시 2분 `promote-dev-to-main.yml`이 dev의 나쁜 커밋을 다시 올린다.

### 2-1. 0:00~0:30 — 롤백인가, 수정인가

- 사용자가 보는 화면이 깨졌거나(오류 경계·빈 화면·5xx) 배포 직후부터 악화됐으면 **고치려 하지 말고 바로 되돌린다.**
- 데이터가 조용히 0으로 보이는 등 데이터 문제라면 화면 롤백과 함께 1-2·1-3 응답을 먼저 저장해 둔다(롤백하면 현재 상태를 다시 못 볼 수 있다).

### 2-2. 0:30~1:30 — Vercel 즉시 롤백 (화면 먼저)

1. Vercel 대시보드 → 프로젝트 `brave-new-world` → Deployments.
2. 현재 Production으로 떠 있는 문제 배포 바로 전의 정상 Production 배포를 찾는다(커밋 메시지와 시각으로 확인).
3. 그 배포의 `…` 메뉴에서 **Promote to Production**(또는 Instant Rollback)을 실행한다. 새 빌드를 기다리지 않고 이전 배포가 곧바로 운영 주소에 붙는다.
4. 1-2의 사이트 생존 확인(첫 화면 200, `/api/pipeline-health` 200)을 다시 돌려 화면이 돌아왔는지 본다.

> Vercel 롤백은 `deploy/vercel-production` 태그를 옮기지 않는다. 그래서 롤백 직후에는 `vercel-hourly-deploy.yml`이 저절로 다시 나쁜 커밋을 배포하지 않지만, 나중에 dev에 새 커밋이 올라가면 나쁜 커밋이 포함된 채 다시 배포될 수 있다. 그래서 아래 2-3을 반드시 이어서 한다.

### 2-3. 1:30~2:30 — GitHub `main` 되돌리기 (원인은 dev에서)

1. 원인 커밋(PR)을 찾는다. `git log --oneline origin/main -10` 또는 GitHub PR 목록에서 이번 배포에 들어간 머지 커밋을 본다.
2. **dev에 revert PR을 만든다.** GitHub에서 원인 머지 커밋/PR의 `Revert`로 revert PR을 만들고 base를 `dev`로 둔다. 직접 하는 경우:
   ```bash
   git fetch origin dev
   git checkout -B revert-ops origin/dev
   git revert --no-edit <원인 커밋 SHA>
   git push origin revert-ops
   ```
   그 뒤 `dev`로 PR을 열어 CI(`quality`·`e2e`·`security`·Workers Builds)가 초록인지 확인하고 머지한다. 급하면 CI가 끝난 뒤 Actions → `dev를 main으로`(promote-dev-to-main.yml)에서 `deploy_now`를 켜고 실행해, dev를 main에 올리면서 다음 정시를 기다리지 않고 Vercel 운영 배포까지 부른다.
3. revert가 main에 들어가고 새 배포가 시작되면 `deploy/vercel-production` 태그가 revert 커밋으로 옮겨졌는지 확인한다. 그때까지는 2-2의 Vercel 롤백이 임시로 화면을 지킨다.

### 2-4. 2:30~3:00 — 인제스트 워커·D1 대응

- 이번 배포에 워커 변경이 없으면 할 일이 없다. `deploy-ingest.yml` 실행이 초록이었고 `/api/pipeline-health`의 데이터 신선도가 `ok`인지만 본다.
- 워커 변경이 있으면:
  1. `deploy-ingest.yml`은 **D1 마이그레이션을 먼저 적용하고** 워커를 배포한다. 되돌릴 때 D1에 이미 적용된 마이그레이션은 자동으로 되돌아가지 않는다. `drizzle/` 변경이 데이터를 지우거나 바꾸는 것이라면 무턱대고 재배포하지 말고, 어떤 SQL이 적용됐는지 `drizzle/`와 D1 콘솔에서 먼저 확인한다.
  2. 워커 코드만 문제면 Cloudflare 대시보드 → Workers & Pages → `conflict-view-ingest` → Deployments(배포 기록)에서 직전 정상 버전으로 되돌린다. 또는 직전 정상 커밋을 체크아웃한 작업 폴더에서 `npm run cf:ingest:deploy`로 직접 배포한다.
  3. Actions → `Deploy ingest worker`를 손으로 다시 돌릴 때는 **현재 main**을 배포한다. revert가 main에 들어간 뒤에 돌려야 예전 코드가 올라간다.
  4. Cloudflare Workers 앱 미러(`confilct-view`, `docs/cloudflare-deploy.md`)가 문제면 Cloudflare 대시보드의 Workers Builds 배포 기록에서 이전 성공 배포로 되돌린다.
- 마지막으로 1-2·1-3을 다시 돌려 `ok`·`allOk`·`opsChecks`를 확인하고, 롤백 시각·커밋·확인 결과를 기록한다.

---

## 3. 비개발자 창업자용 PR 독립 리뷰 체크리스트 (10항목)

다른 사람이나 AI가 올린 PR을 머지하기 전에, 코드를 다 읽지 않아도 아래 10개만 PR 화면과 CI 결과에서 확인한다. 하나라도 "모름/확인 안 됨"이면 머지를 멈추고 그 항목만 따로 확인한다.

| # | 항목 | 무엇을 보는가 | 저장소 근거 |
|---|---|---|---|
| 1 | **비용 — 호출·빌드가 늘지 않는가** | PR이 `setInterval`·`fetch(`·폴링 주기·캐시 시간을 바꾸면 왜인지 한 줄이라도 적혔는가. 유료 API를 새로 부르거나 상한을 풀지 않았는가. | `src/lib/visibleInterval.ts`, `src/lib/paidApiGuard.ts`, `src/lib/apiRateLimit.ts`, `docs/vercel-build-cost.md` |
| 2 | **시크릿 — 값이 코드·로그·응답에 없는가** | 키·토큰의 실제 값이 추가됐는지 본다. `ops=1` 응답은 있다/없다 불리언만 싣는다. | `npm run verify:security`(CI `quality` 잡), CI `security` 잡의 gitleaks, `src/lib/opsChecks.ts` |
| 3 | **인증 가드레일 유지** | 공개로 열어도 되는 API 목록(`PUBLIC_API_READ_PATHS`)을 넓히지 않았는가. cron·워커·편집자 라우트의 Bearer 검증을 우회하거나 "실패하면 통과"로 바꾸지 않았는가. | `src/lib/apiAccessGuard.ts`, `src/lib/auth/cronAuth.ts`, `npm run verify:ops-guards` |
| 4 | **라이선스·약관** | 새로 들인 데이터·이미지·폰트의 상업 이용 조건이 기록됐는가. 유료/무료 원천의 게이트 플래그를 임의로 켜지 않았는가. | `npm run verify:commercial`, `docs/commercial-licensing.md`, `src/lib/licensing/` |
| 5 | **사실 표시 — 실패를 "정상"으로 바꾸지 않는가** | 응답 실패·데이터 없음을 `ok`·빈 값·추정으로 채우지 않고 「없음」·「미확인」·`down`으로 남기는가. 없는 숫자·출처를 만들지 않았는가. | `src/lib/pipelineHealth.ts`의 상태 규칙, `npm run verify:data`, `npm run verify:product-spec` |
| 6 | **리다이렉트·봇 가드** | AI 크롤러 차단(`BOT_GUARD`), 공개 목록, 봇 가드 예외를 넓히지 않았는가. `ops=1`의 `botGuardMode`가 `enabled`로 남는가. | `src/lib/botBlockGuard.ts`, `src/lib/apiAccessGuard.ts` |
| 7 | **테스트 — 새 약속을 지키는 테스트가 있는가** | 동작을 바꾼 PR이면 회귀 테스트 1개 이상이 붙었는가. 기존 소스 단언 테스트를 의도와 다르게 지우거나 약화하지 않았는가. | PR의 `*.test.ts` 변경, CI `quality` 잡의 `npm test` |
| 8 | **CI 초록 4종** | PR 화면에서 `quality`·`e2e`·`security`·Workers Builds가 모두 초록인가. 빨간불·취소·건너뜀 상태로 머지하지 않는다. | `.github/workflows/ci.yml`, PR 체크 목록 |
| 9 | **되돌리기 쉬움 — 범위와 마이그레이션** | 한 PR이 서로 다른 목적을 섞지 않았는가. `drizzle/` 마이그레이션이나 `workers/cron-ingest/**`·`src/lib/**` 변경이 있으면 "머지 즉시 main에서 D1 마이그레이션 → 워커 배포"가 자동으로 돈다는 걸 알고 머지하는가. | `.github/workflows/deploy-ingest.yml`, `drizzle/`, 2-4절 |
| 10 | **설명·근거의 정직함** | PR 본문에 무엇을 바꿨고 무엇을 확인하지 못했는지 적혔는가. "확인됨"과 "추정"이 구분돼 있고, 줄 번호·파일 경로 근거가 실제 코드와 맞는가. | PR 본문, `docs/` 또는 코드의 줄 근거 |

### 머지 전 한 줄 판단

- 1~10을 다 채울 수 있으면 머지한다. 머지되면 dev → main(매시 2분) → Vercel 운영 배포(매시 7분)로 최대 1시간 안에 유저 화면에 뜬다.
- 머지 전에 화면을 먼저 보고 싶으면 Actions → `dev 미리보기 만들기`를 손으로 돌려 dev 미리보기 주소에서 확인한다. 이 빌드는 Vercel 로그인 계정만 열 수 있고 약 30 CPU분을 쓴다.
- 하나라도 "모름"이면 그 항목만 PR 작성자에게 묻는다. 답이 오기 전에 머지하지 않는다.

---

## 부록 — 자주 쓰는 확인 명령

```bash
# 1) 운영 사이트 생존 + 파이프라인 상태
curl -sS -o /dev/null -w "home %{http_code}\n" https://www.crosscheckglobe.com/
curl -sS https://www.crosscheckglobe.com/api/pipeline-health | python3 -m json.tool | head -40

# 2) 운영 자가진단 (시크릿은 환경변수로만 — 출력·기록 금지)
curl -sS -H "Authorization: Bearer $INGEST_CRON_SECRET" \
  "https://www.crosscheckglobe.com/api/pipeline-health?ops=1" | python3 -m json.tool

# 3) 지금 운영에 올라간 커밋 표시
git fetch --force origin refs/tags/deploy/vercel-production:refs/tags/deploy/vercel-production
git rev-parse deploy/vercel-production origin/main

# 4) 로컬에서 PR이 통과해야 할 검사 재현
npm run lint
npm test
npm run verify:security
npm run verify:ops-guards
npm run verify:commercial
npm run verify:data
```

워커 테일은 `npm run cf:ingest:tail`(Cloudflare 로그인 필요)로 본다. 자동 장애 알림은 없으므로, 위 절차의 확인 시각과 결과를 남기는 사람이 곧 알림이다.
