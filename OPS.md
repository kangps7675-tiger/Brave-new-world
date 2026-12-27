# 운영 한 장 (OPS) — CrossCheckGlobe

비개발자 창업자가 혼자 배포·비용·잠금·약관을 점검할 때 보는 한 장이다.
설정이 바뀌면 이 문서도 같이 고친다.

## 1. 돈 새는 곳

- **Vercel Build CPU** — 청구서에서 제일 큰 항목이었다(2026-12-22 청구 $76.95 중 Build CPU Minutes $56.69).
  `vercel.json` 에서 Git 자동 배포를 전부 껐다(`"**"`·`"main"`·`"dev"` 모두 `false`).
  운영 배포는 `.github/workflows/vercel-hourly-deploy.yml` 이 매시 7분에 앱 코드가 바뀌었을 때만 배포 훅으로 한 번 부른다
  (2026-12-25, 머지마다 빌드하던 것을 1시간 묶음으로). 급하면 Actions 에서 이 워크플로를 손으로 돌린다.
  시크릿 `VERCEL_PRODUCTION_DEPLOY_HOOK` 이 없으면 운영 배포가 멈춘다.
- **dev → main 올리기** — GitHub 기본 브랜치는 `dev`(개발자 확인용)다. 새 PR은 `dev`에 합친다.
  «dev를 main으로»(`.github/workflows/promote-dev-to-main.yml`)가 매시 2분에 자동으로 dev를 main(유저 화면)에 합치고,
  바뀐 게 있으면 Vercel 운영 배포를 바로 부른다(2026-12-26, 필성 결정). dev에 머지된 것은 1시간 안에 유저 화면에 뜬다.
  충돌이 나면 아무것도 바꾸지 않고 실패로 멈춘다(Actions 실패 메일). 급하면 Actions 에서 손으로 눌러도 된다.
- **dev 미리보기** — dev 는 합칠 때마다 빌드하지 않는다. 화면을 보고 싶을 때 Actions 의 «dev 미리보기 만들기»를 누르면
  2~4분 뒤 `https://brave-new-world-git-dev-kangps7675-6068s-projects.vercel.app` 에 뜬다(Vercel 로그인 필요, 한 번에 약 10센트).
  시크릿 `VERCEL_DEV_DEPLOY_HOOK`(dev 브랜치 배포 훅)이 필요하다.
- **기본 브랜치가 dev 라서** — 손으로 누르는 버튼과 정시 워크플로는 `dev` 에 있는 파일이 쓰인다. 워크플로를 바꾸는 PR도 `dev` 로 올린다.
  정시 운영 배포는 파일 안에서 `main` 을 직접 체크아웃하므로 기준은 그대로 `main` 이다.
- **빌드 건너뛰기** — `ignoreCommand: node scripts/vercel-ignore-build.mjs`.
  문서(`*.md`, `docs/`, `OPS.md` 포함)·`.github/`·`.agents/`·테스트(`*.test.*`, `e2e/`)만 바뀐 프리뷰는
  빌드를 건너뛴다. 앱 코드(`src/`, `public/`, `package.json`, `vercel.json` 등)가 하나라도 섞이면 빌드한다.
  프로덕션(`main`)은 마지막 성공 배포 뒤로 문서·테스트만 바뀌었을 때만 건너뛴다.
- **번역 상한** — `TRANSLATE_DAILY_CHAR_BUDGET`(기본 하루 200,000자). D1 `translate_daily_usage` 에서 UTC 일자로 센다.
- **Claude(LLM) 상한** — `LLM_DAILY_CAP`(기본 하루 100회). D1 `llm_daily_usage`. 넘으면 규칙 폴백으로 돈다.
- **유료 API 하루 상한** — `PAID_API_DAILY_CAP_ADSB` 25 · `_MARINETRAFFIC` 2,000 · `_DATALASTIC` 1,000 · `_OPENSKY` 600.
  지금 얼마나 썼는지는 `/api/pipeline-health` 의 `paidApi` 칸에서 본다.
- **RapidAPI(ADS-B Exchange) 유지 여부** — 유료 상한 25회/일(월 775회) + 워커 보강 월 약 6,300회 = 월 1만 회 플랜 안.
  RapidAPI 대시보드 사용량이 월 1만 회에 가까워지면 상한을 낮추거나 해지한다.
  무료 adsb.lol·OpenSky·D1 스냅샷이 폴백으로 남아 있다.

## 2. 잠긴 곳 (보안·배선)

- **GitHub 저장소 Private 전환 (수동)** — 지금 저장소는 Public 이다.
  GitHub → 저장소 → Settings → General → Danger Zone → Change repository visibility → Private.
  전환 뒤 Pickle 이 저장소를 못 찾으면 https://github.com/apps/pickle/installations/new 에서 해당 저장소를 골라 권한을 준다.
- **`INGEST_CRON_SECRET`** — Vercel 환경변수(서버 전용). 워커·크론이 `Authorization: Bearer` 로 부른다.
  값이 비면 프로덕션은 전부 거부한다(안전한 쪽으로 실패). `POST /api/naval-positions/update` 동작 확인됨.
- **`CASE_EDITOR_SECRET`** — 사건 파일 편집 API 용. 예전에 `/api/admin/pro-funnel-stats`·`/api/cases?limit=1` 이
  401 을 냈다(Vercel 환경변수 값이 호출하는 쪽과 달랐음). Vercel 에서 값을 다시 저장하고 **재배포**해야 반영된다.
  자가진단 `secrets.caseEditorConfigured` 로 설정 유무를 본다 — `true` 여도 값이 호출하는 쪽과 같은지는 확인해야 한다.
- **`BOT_GUARD` 복구 확인** — AI 크롤러·스크래퍼 차단 스위치. Vercel 환경변수에 `BOT_GUARD=off` 가 남아 있으면
  차단이 풀린 상태다. 점검이 끝났으면 변수를 **지우고 재배포**한다. 값이 없거나 `off` 가 아니면 막힌다.
  자가진단 `security.botGuardMode` 가 `enabled` 인지 확인.
- **원격 D1 마이그레이션 `0069`** — `drizzle/0069_naval_position_overrides.sql`(`naval_position_overrides` 표 + 인덱스).
  저장소에는 있지만 원격 D1 반영은 미확인. 적용은 `npm run db:migrate:remote`(wrangler `conflict-view-db`).
  적용 뒤 자가진단 `d1Schema.navalPositionOverridesTable` 이 `true` 인지 본다. `false` = 표 없음, `null` = 확인 못 함(`error` 에 까닭).

## 3. 약관 걸린 곳

- **GFW (Global Fishing Watch)** — `CC BY-NC 4.0`, 비상업 전용. 유료 티어(`COMMERCIAL_TIER_ENABLED=true`)에서는
  `/api/dark-fleet` 이 `reason: "license_required"` 로 막는다. 화면에 `Powered by Global Fishing Watch.` 와
  https://globalfishingwatch.org 링크를 둔다. 유료 서비스에 쓰려면 apis@globalfishingwatch.org 와 별도 계약. 토큰은 서버 `GFW_API_TOKEN` 에만.
- **GTA (Global Trade Alert)** — 데이터는 CC BY 4.0 이지만 서비스 약관이 "free for non-commercial users".
  상업 허가 회신 대기 중(data@globaltradealert.org). 유료화를 켜기 전에 이 레이어부터 재검토한다 —
  유료 티어에서 GTA 런타임 차단은 아직 없다. 자가진단에서 `licensing.gtaActive` 와 `licensing.commercialTierEnabled` 가
  둘 다 `true` 면 위험한 상태다.
- **주식·예측시장** — 매수·매도 의견을 쓰지 않는다(유사투자자문 소지). 확률·추세·근거만 보여준다.
  Polymarket·Kalshi 는 공개 API 값을 출처와 함께 표시만 한다. 원본 데이터 재배포(다운로드·대량 수집)를 열지 않는다.
  주문·지갑·서명 경로는 없다.

## 4. 자가진단 방법 (비밀번호 노출 없이)

- **공개 상태 (인증 없음)** — `https://www.crosscheckglobe.com/api/pipeline-health`
  1차 출처 다섯 곳 상태, 유료 API 상한(`paidApi`), 데이터 신선도(`freshness`). 운영 설정은 나오지 않는다.
- **운영 자가진단** — Vercel 의 `INGEST_CRON_SECRET` 또는 `CASE_EDITOR_SECRET` 을 Bearer 로 보낸다.

  ```
  curl -s -H "Authorization: Bearer $INGEST_CRON_SECRET" \
    "https://www.crosscheckglobe.com/api/pipeline-health?ops=1"
  ```

  - `opsChecks.secrets`: `ingestCronConfigured` · `caseEditorConfigured` · `gfwTokenConfigured` · `samGovKeyConfigured` — 있다/없다만.
  - `opsChecks.d1Schema`: `navalPositionOverridesTable` true/false/null + `error`.
  - `opsChecks.security.botGuardMode`: `enabled` / `disabled`.
  - `opsChecks.licensing`: `commercialTierEnabled` · `gfwActive` · `gtaActive`.
  - 응답은 CDN 에 캐시되지 않는다(`private, no-store`). 인증 없이 `?ops=1` 을 부르면 401 이고 아무 정보도 나오지 않는다.
  - 시크릿 값은 화면·PR·스크린샷에 붙이지 않는다.

**PR 머지 전 3줄 체크**

1. `npm run verify:ops-guards` 통과 (CI quality 잡에서도 돈다).
2. Vercel 환경변수: `BOT_GUARD` 없음(또는 `on`), `INGEST_CRON_SECRET`·`CASE_EDITOR_SECRET` 이 최신값.
3. 머지·배포 뒤 `?ops=1` 자가진단에서 `botGuardMode: "enabled"`, `secrets`·`d1Schema` 가 기대와 같고,
   공개 `/api/pipeline-health` 가 `allOk: true` 인지 확인.
