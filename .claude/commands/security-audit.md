---
description: CrossCheckGlobe 보안 전수 점검 — 인증 게이트·시크릿·읽기/쓰기 API 가드·헤더·XSS·SQL·봇 차단을 코드와 게이트로 확인
allowed-tools: Bash, Read, Grep, Glob
---

CrossCheckGlobe 저장소(Next.js 14 App Router + Cloudflare Workers/D1 + Vercel)의 보안 점검을 수행한다.
인자: `$ARGUMENTS` — 비어 있으면 보고만 하고, `fix` 가 있으면 발견한 항목 중 확실한 것만 고친 뒤 게이트를 다시 돌린다.

먼저 저장소 규칙(`CLAUDE.md`)과 `.agents/skills/verification-before-completion/SKILL.md`를 따른다.
확인한 사실과 추정을 나눠 적고, 실행하지 않은 검사를 통과했다고 쓰지 않는다.

## 1. 기준 게이트 실행 (결과를 그대로 기록)

```bash
npm run verify:security
npm run verify:syntax
npm run lint
node scripts/ci-npm-audit-gate.js
```

가능하면 `npx tsc --noEmit --pretty false`도 돌린다. 실패한 줄은 파일:줄과 함께 보고한다.
(로컬 저메모리로 tsc 가 멈추면 중단 사실을 적고, 변경 파일만이라도 별도 tsconfig 로 확인한다.)

## 2. 방어 코드 지도 먼저 읽기

- `src/middleware.ts` — 스캐너 프로브 → LLM 봇 UA → VIINA → `/api` 쓰기(본문 상한·cross-site) → `/api` 읽기 가드 → `vg_session` 쿠키 발급
- `src/lib/securityShield.ts` — 스캐너 경로·경로 탐색(`..`)·1 MiB 본문 상한과 예외
- `src/lib/botBlockGuard.ts` — LLM/스크래퍼 UA 차단·검색/소셜/내부 서비스 허용 목록
- `src/lib/apiAccessGuard.ts` — `/api/*` 읽기 공개 허용 목록, 같은 출처 Referer, 서버 시크릿 헤더, 내부 워커 UA
- `src/lib/apiOriginGuard.ts`, `src/lib/auth/cronAuth.ts`, `src/lib/auth/sessionToken.ts`, `src/lib/auth/sessionGuard.ts`
- `src/app/robots.ts`, `src/app/sitemap.ts`
- `next.config.mjs` — CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP/CORP, X-Robots-Tag, `poweredByHeader`, `productionBrowserSourceMaps`
- `workers/cron-ingest/src/index.ts` — 워커 인증 게이트와 D1 쿼리
- `.env.example`·`.env.local.example`·`.env.production` — 추적되는 파일에 비밀 값이 없는지

## 3. 점검 항목

### A. 인증·인가 fail-open

- `src/app/api/**/route.ts` 의 쓰기(POST/PUT/PATCH/DELETE) 라우트마다 인증 게이트가 있는지 확인한다: `guardAiRoute`, `authorizeCronRequest`, `authorizeCaseEditor`, `requireSession`, `x-admin-token` 검증 등.
- `verify:security` 4개 규칙( fail-open `if (!secret) return true`, 쿼리 시크릿 `?secret=`, 하드코딩 키, 부수효과 GET )에 걸리지 않는지 본다.
- `sessionGuard.ts` 가 테스트 우회(`NODE_ENV === "test"`)를 프로덕션까지 열지 않는지, 서명 시크릿이 없을 때 fail-closed 인지 확인한다.
- 관리자·편집자 경로(`/api/admin/*`, `/api/cases/*/public`, `/api/ship-movements/admin`)가 시크릿 미설정 시 막히는지 본다.

### B. 시크릿·키 노출

- `NEXT_PUBLIC_` 환경변수에 비밀·키·토큰 이름이 섞였는지: `grep -rn "NEXT_PUBLIC_.*(SECRET|KEY|TOKEN|PASSWORD)" src next.config.mjs .env*`.
- `"use client"` 파일이나 `src/lib/*Client*.ts` 에서 `process.env` 서버 시크릿을 읽는지: 클라이언트 번들에 박히면 안 된다. `FRED_API_KEY`·`ANTHROPIC_API_KEY`·`INGEST_CRON_SECRET`·`CASE_EDITOR_SECRET`·번역 키가 대상이다.
- 하드코딩된 키·토큰·PEM(`sk-ant-`, `AKIA`, `ghp_`, `-----BEGIN`)이 없는지, `git ls-files` 로 `.env`·`.dev.vars` 가 추적되지 않는지 확인한다.

### C. `/api/*` 읽기·쓰기 가드

- `apiAccessGuard.ts` 의 공개 허용 목록이 최소인지 확인한다. 접두사가 넓어 데이터 JSON 이 통째로 열리는 경로(`/api/` 같은 값)가 없어야 한다. 현재 의도된 예외: `/api/health`, `/api/pipeline-health`, `/api/cron/*`, `/api/worker/*`, `/api/og/*`, `/api/official-docs/image/*`, `/api/official-docs/file/*`, `/api/ukraine-event-maps/*`, `/api/conditional-alerts/unsubscribe`.
- 새 공개 읽기 라우트를 추가했다면 `src/lib/apiAccessGuard.ts` 와 `next.config.mjs` 의 CORP 예외를 같이 손봤는지 본다.
- `apiOriginGuard.ts` 가 cross-site 쓰기와 Origin 허용 목록을 막고, `/api/*` 에 `Access-Control-Allow-Origin: *` 를 붙이지 않는지 확인한다. `Access-Control-Allow-Origin: *` 가 `/tiles/osm/:path*` 같은 공개 정적 자원에만 있는지 `grep -n "Access-Control-Allow-Origin" next.config.mjs`.
- 무료·유료 외부 API 를 쓰는 읽기 라우트에 `enforceIpRateLimit`/`RATE_PRESETS` 가 붙었는지 표본 확인한다.

### D. 헤더·소스 노출

- `next.config.mjs` 에 `poweredByHeader: false`, `productionBrowserSourceMaps: false` 가 있는지, 전역 헤더에 CSP·HSTS·XFO·nosniff·Referrer-Policy·Permissions-Policy·COOP·CORP·`X-Robots-Tag: noai, noimageai` 가 있는지 확인한다.
- CSP 가 Report-Only 인지 Enforce 인지(`CSP_ENFORCE`)와 `'unsafe-eval'` 이 프로덕션에 없는지 본다.
- `/api/:path*` 의 `X-Robots-Tag` 와 `/api/og`·메일 이미지·타일의 `Cross-Origin-Resource-Policy: cross-origin` 예외가 의도대로 뒤 규칙에서 덮어쓰는지 확인한다.
- 빌드 산출물에 소스맵이 없는지 `find .next -name "*.map" | head` 로 확인한다(빌드 후).

### E. 스캐너·DoS·크롤러

- `securityShield.ts` 의 스캐너 패턴과 경로 탐색 판정이 `/wp-login.php`·`/.env`·`/.git/config`·`%2e%2e%2f` 를 403 으로 막고, 정상 경로(`/chokepoints/*`, `/e/*`)는 건드리지 않는지 미들웨어 테스트로 돌린다.
- `API_WRITE_BODY_MAX_BYTES`(1 MiB)와 `LARGE_BODY_EXEMPT_PATTERNS`(사건 증거 이미지 업로드)가 의도와 같은지, 새 업로드 라우트가 생겼는데 예외가 빠져 413 이 나지 않는지 본다.
- `robots.ts` 의 AI 크롤러 `Disallow: /` 와 `botBlockGuard.ts` 의 차단/허용 목록이 어긋나지 않는지, `Twitterbot`·`facebookexternalhit`·`Threads`·`Googlebot`·`vercel-cron`·`Cloudflare-Workers` 가 차단되지 않는지 확인한다.
- `src/app/robots.test.ts`·`src/lib/botBlockGuard.test.ts`·`src/middleware.test.ts` 를 돌린다: `npx vitest run src/middleware.test.ts src/lib/botBlockGuard.test.ts src/app/robots.test.ts src/lib/clientInspectGuard.test.ts --maxWorkers=2`.

### F. XSS·렌더링

- `dangerouslySetInnerHTML` 사용처를 전부 읽는다. SVG 조립 문자열은 `svgSafe.ts`(`safeColor`, `safeNumber`, `escapeXml`), JSON-LD 는 `safeJsonLd`, 그 밖에는 이스케이프된 값만 들어가는지 확인한다.
- 사용자 입력이 `href`·`src`·`iframe src`·`window.open`·`postMessage` 로 그대로 가는 곳이 없는지(`javascript:`·`data:` URL) 본다.
- `eval`·`new Function`·`innerHTML` 사용이 없는지 확인한다.

### G. SQL·D1·외부 요청

- drizzle/D1 쿼리에 문자열 보간으로 SQL 을 만들지 않는다. `sql.raw`, 템플릿 문자열 조립, `.prepare("... " + x)` 를 찾고, 값은 `sql\`${...}\`` 바인딩이나 `.bind()` 로만 넘기는지 확인한다.
- 사용자 입력 URL 을 `fetch` 하는 프록시 라우트가 호스트 허용 목록을 쓰는지 확인한다(예: `push/subscribe`, `retroactive-followups` 의 푸시 엔드포인트 허용 목록).
- 서버 응답의 에러 메시지·스택·환경변수 이름이 클라이언트에 그대로 나가지 않는지 확인한다.

### H. 워커·크론

- `workers/cron-ingest/src/index.ts` 의 라우트마다 `INGEST_CRON_SECRET` Bearer 검증이 있고, 시크릿 미설정 시 fail-closed 인지 본다.
- CORS 를 워커에서 넓게 열고 있지 않은지, D1 바인딩 쿼리가 파라미터 바인딩인지 확인한다.

## 4. 보고 형식

심각도 순으로 표로 정리한다.

| 심각도 | 위치 | 근거(파일:줄) | 확인 내용 | 조치 |
| --- | --- | --- | --- | --- |

- 심각도는 Critical / High / Medium / Low / Info 로 적는다.
- 직접 확인한 사실과 추정을 구분하고, 돌린 명령과 결과를 짧게 붙인다.
- 문제가 없다고 본 항목도 "확인함" 목록으로 남긴다.
- `fix` 인자가 있으면 확인된 고위험 항목만 최소 수정하고 위 게이트와 관련 테스트를 다시 돌린 결과를 붙인다.
