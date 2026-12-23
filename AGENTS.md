# AGENTS.md

이 저장소에서 일하는 AI 에이전트(Claude Code, Codex, Cursor)가 먼저 읽는 작업 지시서.
도구마다 진입점은 달라도 규칙은 하나다.

## 먼저 읽을 것

- `CLAUDE.md` — 제품 방향, 레이어·패널 추가 기준, 서비스명, 세슘 제거 이력, **AI 문체 방지 규칙**.
- `.cursor/rules/brand-and-git.mdc` — 브랜드, `dev`/`main` 브랜치 운영.
- `.cursor/rules/korean-prose.mdc` — 한국어 줄글의 어순·조사·종결 규칙. 단일 소스는 `src/lib/koreanProseRules.ts`.
- `.cursor/skills/humanizer/SKILL.md` — 유저가 읽는 글을 쓰거나 고칠 때 적용하는 humanizer 절차.
- `.agents/skills/README.md` — `.agents/skills`에 둔 핵심 스킬 목록과 출처·라이선스.
- `.agents/skills/verification-before-completion/SKILL.md` — 완료·사실 보고 전에 실제 도구 출력·테스트 결과·파일 원문으로 확인하는 절차(할루시네이션 방지).
- `.agents/skills/extreme-fact-insight/SKILL.md` — 관측·주장·추론·미확인 4분류, 경쟁가설분석(ACH), 단정·수식어 금지 문체(극단적 팩트주의 인사이트).
- `.agents/skills/premium-terminal-landing/SKILL.md` — 랜딩 히어로·스크롤 스토리용 프리미엄 터미널 디자인(조명·앰버 절제·GPU 스크롤 연동·모션 줄이기 대응).

## 에이전트 스킬 (2026-12-19)

`.agents/skills/`에 공개 스킬 팩 5종에서 CrossCheckGlobe의 웹·성능·보안·마케팅에 쓰는 핵심 스킬만 골라 넣었다. 원본 파일은 이 저장소 문구 규칙으로 고치지 않았다. 전체 목록·출처·라이선스는 `.agents/skills/README.md`에 있다. 맡은 작업에 맞는 스킬이 있으면 그 폴더의 `SKILL.md`를 먼저 읽는다. Codex는 저장소의 `.agents/skills`를 바로 읽는다.

- **vercel-labs/agent-skills** (6개, `.agents/skills/<이름>/`): `composition-patterns`, `deploy-to-vercel`, `react-best-practices`, `vercel-optimize`, `web-design-guidelines`, `writing-guidelines`
- **anthropics/skills** (5개, `.agents/skills/<이름>/`): `claude-api`, `frontend-design`, `mcp-builder`, `skill-creator`, `webapp-testing`
- **coreyhaines31/marketingskills** (15개, `.agents/skills/<이름>/`): `ab-testing`, `ai-seo`, `analytics`, `copy-editing`, `copywriting`, `cro`, `emails`, `launch`, `onboarding`, `paywalls`, `pricing`, `schema`, `seo-audit`, `signup`, `social`
- **trailofbits/skills** (플러그인 6개, 스킬 7개, `.agents/skills/trailofbits/<플러그인>/skills/<스킬>/SKILL.md`): `audit-context-building`, `differential-review`, `insecure-defaults`(SKILL.md 없음, commands만), `sharp-edges`, `static-analysis`(`codeql`, `sarif-parsing`, `semgrep`), `supply-chain-risk-auditor`
- **저장소 자체** (3개): `verification-before-completion` — 작업이 끝났다고 말하기 전, 사실을 보고하기 전에 실제 도구 출력으로 확인한다. `extreme-fact-insight` — 관측·주장·추론·미확인 분리, 경쟁가설분석(ACH), 단정·수식어 금지 문체(`.agents/skills/extreme-fact-insight/SKILL.md`). `premium-terminal-landing` — 랜딩 히어로·스크롤 스토리의 프리미엄 터미널 디자인, GPU 스크롤 연동, `prefers-reduced-motion` 대응(`.agents/skills/premium-terminal-landing/SKILL.md`).

trailofbits는 플러그인 폴더 구조를 그대로 둔다. 스킬이 플러그인 루트의 `scripts/`, `workflows/`, `agents/`, `references/`를 상대 경로로 읽기 때문이다. 원본 레포에 LICENSE가 없는 vercel-labs 팩을 빼면 스킬마다 라이선스 파일이 들어 있다.

## 프로젝트

CrossCheckGlobe는 지정학 속보를 지구본에 찍고 소식마다 출처와 확인 상태를 붙이는 Next.js 앱이다.
`main`은 유저 화면, `dev`는 개발자 화면이다. 사용자에게 보이는 서비스명은 `src/lib/brand.ts`(`BRAND_NAME`)만 거쳐 쓴다.

## AI 문체 방지 (상시)

UI 카피, 안내 문구, 브리핑·양피지·심층 보고서, 문서, 커밋 메시지, PR 본문을 쓸 때마다 적용한다. 글을 다 쓴 뒤 아래 목록으로 다시 읽고, 걸린 문장은 고친 뒤에 커밋한다.

쓰지 말 것:

- 번역투 `~를 통해`, `~에 있어서`, `~하는 것이 중요합니다`, 필요 없는 피동(`되어집니다`).
- `첫째/둘째/셋째` 나열, 항목마다 같은 길이로 끊는 문장, `—`를 기본 연결어로 쓰기(한 문장에 두 번 넘게 금지. 라벨을 가르는 `표시 — 새 탭에서 열기` 꼴은 저장소 기존 방식이라 유지).
- 과장·홍보성 수식어: `혁신적인`·`압도적인`·`완벽한`·`차세대`·`강력한`, 영어 `delve`·`seamless`·`unlock`·`elevate`·`pivotal`·`landscape`·`testament`·`robust`·`leverage`.
- `not just X but Y`, `It's not X, it's Y`, 앞 문단을 되풀이하는 마지막 한 문장.
- UI 슬롭: 보라색 그라데이션, 이모지 도배, 뜻 없는 배지와 광채.

지킬 것:

- 숫자·날짜·출처·판정(`확인`·`유력`·`자료 없음`)·한계 문구는 표현을 다듬어도 값과 뜻을 바꾸지 않는다.
- 화면 문구는 한 문장에 한 가지만. 어려운 말은 처음 한 번 괄호로 풀어 쓴다.
- 한국어 조사·종결이 humanizer 규칙과 부딪히면 `koreanProseRules.ts`가 우선이다.

프롬프트 문체 규칙은 `src/lib/llm/deskStyle.ts`의 `deskStyle()`이 단일 소스다. 보고서·브리핑 프롬프트에는 이 블록을 붙이고, `src/lib/llm/deskStyle.test.ts`로 상시 검사한다.

## 극단적 팩트주의 ACH 인사이트 (상시, 2026-12-20)

AI 분석·요약·인사이트 글을 쓰거나 그 프롬프트를 고칠 때는 `.agents/skills/extreme-fact-insight/SKILL.md`를 먼저 읽는다.

- 관측·주장·추론·미확인을 문장마다 구분하고, 확인된 사실이 없으면 `자료 없음`·`미확인`, 인과가 확정되지 않았으면 `연관 가능성`으로 쓴다.
- 가설은 최소 3개(평시 가동·우연 같은 반증 가설 포함)를 두고 반박 증거로만 지운다. 모든 가설에 맞는 근거는 쓰지 않고, 단일 출처·`press_originated` 보도를 린치핀으로 승격하지 않는다.
- `확실히`·`명백히`·`틀림없이`·`긴장이 고조되고 있다`·`clearly`·`obviously`·`proves`·`definitely` 같은 단정과 수식어를 쓰지 않는다.
- 추가 LLM 호출은 0건이다. 기존의 모든 AI 분석·요약·인사이트 데스크 프롬프트에 `deskStyle()`을 통해 짧은 규칙 네 줄(`FACT_INSIGHT_KO`·`FACT_INSIGHT_EN`)이 실린다. 번역·RSS 수집·알림·의도 분류 프롬프트에는 붙이지 않는다.

## 프리미엄 터미널 랜딩 (상시, 2026-12-20)

CrossCheckGlobe 랜딩·히어로·스크롤 스토리 화면을 새로 만들거나 고칠 때(`LanguageGateOverlay`, `LandingContent`, `LandingCurtain` 등)는 `.agents/skills/premium-terminal-landing/SKILL.md`를 먼저 읽는다.

- AI 양산형 슬롭(모든 카드 fade-up, 보라 그라데이션, 다색 남발)을 쓰지 않는다. 다크 베이스 + 앰버 한 점(화면 면적 5% 이하), 상단 1px sheen, 1px 헤어라인, 투명도 기반 텍스트 계층으로 터미널 질감을 낸다.
- 스크롤 연동은 `useState` 리렌더 없이 DOM ref의 CSS 변수와 `requestAnimationFrame`으로 갱신하고, 바뀌는 속성은 `transform`·`opacity`만 쓴다. `prefers-reduced-motion: reduce`에서는 정적 상태로 돌린다(지구본 영상의 무음 자동재생은 유지).
- `LanguageGateOverlay`의 기존 계약(`useLandingVideoAutoplay`·영상 소리 토글·`holdLandingSound()`·BETA 칩·SEC 01~04 문구·모바일 컴팩트 게이트·`?enter=1` 스킵·e2e 선택자)을 깨지 않는다.
- 기준 구현은 `src/components/LanguageGateOverlay.tsx`와 `src/app/globals.css`의 `.landing-terminal-*` 규칙, 계약 테스트는 `src/components/LanguageGateOverlay.test.ts`다.

## 검증

커밋 전에 최소한 이만큼은 돌린다.

    npm run lint
    npm test
    npx tsc --noEmit --pretty false
    npm run verify:maplibre
    npm run verify:ui-tokens
    npm run verify:product-spec
    npm run verify:workers-assets
    npm run verify:security

E2E는 `npm run test:e2e:chromium`. CI(`.github/workflows/ci.yml`)가 같은 명령을 돌리므로 로컬에서 먼저 확인한다.
화면 문구를 바꿨으면 `src/lib/firstScreen.test.ts`처럼 랜딩 약속과 화면 문구를 맞추는 테스트도 같이 본다.

**보고하기 전** `.agents/skills/verification-before-completion/SKILL.md`를 따른다. 실제로 돌린 명령과 출력에 있는 결과만 적고, 확인하지 못한 것은 "미확인"으로 적는다.

## 깃

- 브랜치 운영은 `.cursor/rules/brand-and-git.mdc`를 따른다. `dev`는 개발자 화면, `main`은 유저 화면이고, `main`은 사용자가 요청할 때만 움직인다.
- 커밋 메시지와 PR 본문에도 위 문체 규칙을 적용한다. 무엇을 왜 바꿨는지 두세 줄로 쓴다.
- 남의 PR이 잡고 있는 파일은 건드리지 않는다. 겹치면 먼저 확인한다.
