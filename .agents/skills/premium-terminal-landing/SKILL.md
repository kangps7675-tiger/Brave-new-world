---
name: premium-terminal-landing
description: >
  Use when building or redesigning a CrossCheckGlobe landing page, hero, or
  scroll-driven product story (LanguageGateOverlay, landing sections, pricing
  or launch pages): premium mini-Bloomberg terminal texture, sticky hero
  curtain and video fade, scroll text fill, sticky card stack, lighting and
  restraint rules, GPU-only scroll motion and prefers-reduced-motion care.
---

# Premium Terminal Landing (CrossCheckGlobe)

CrossCheckGlobe의 랜딩은 블룸버그 터미널을 미니어처로 줄인 화면이다. 어두운 베이스 위에
1px 헤어라인과 앰버 한 점만 두고, 스크롤에 따라 지구본·문장·카드가 하나의 흐름으로
펼쳐진다. 이 스킬은 `anthropics/skills`의 `frontend-design`, `MengTo/Skills`의
`cinematic-scroll-storytelling`, `MiddleSugar7000/premium-saas-web-skill`의 원칙을
CrossCheckGlobe의 랜딩(`src/components/LanguageGateOverlay.tsx`)에 맞게 묶은 것이다.

- `frontend-design` (anthropics/skills, Apache-2.0) — 주제에서 나오는 고유한 시각 결정, 한 곳에만 힘을 쓰는 절제, 자기 비평.
- `cinematic-scroll-storytelling` (MengTo/Skills, MIT) — 스크롤 연동 진행도, sticky 카드 스택, 한 줄씩 켜지는 텍스트, 스크롤 하이재킹 금지.
- `premium-saas-web-skill` (MiddleSugar7000, MIT) — 조명(상단 sheen), 강조색 5% 이하 절제, 투명도 기반 텍스트 계층, 묵직한 모션.
- 이 저장소 적용본은 `LanguageGateOverlay`와 `src/app/globals.css`의 `.landing-terminal-*` 규칙이다.

## 언제 읽는가

- 랜딩 히어로, 스크롤 스토리, 카드 스택, 선언문 섹션을 새로 만들거나 고칠 때
- `LanguageGateOverlay`, `LandingContent`, `LandingCurtain`처럼 첫 방문자가 보는 화면을 손볼 때
- 랜딩·마케팅 페이지의 색, 타이포, 모션, 조명을 점검할 때

## 1. AI 양산형 슬롭 금지

아래는 "AI가 만든 랜딩"으로 바로 읽히는 기본값이다. 브리프가 직접 요구하지 않으면 쓰지 않는다.

- **모든 카드 fade-up 금지.** 섹션마다 같은 `opacity 0 → 1`, `translateY(24px)` 등장을 반복하지 않는다. 움직임은 장면 하나(스크롤 커튼·텍스트 필·카드 스택)에만 모은다. 나머지는 가만히 둔다.
- **보라 그라데이션 금지.** `purple`, `violet`, `indigo`, `fuchsia` 계열 그라데이션과 글로우를 쓰지 않는다. 무지개 테두리도 이 제품에는 쓰지 않는다.
- **다색 남발 금지.** 시안·에메랄드·로즈를 포인트 컬러로 같이 쓰지 않는다. `sky-`·`emerald-` 같은 두 번째 색이 소스에 보이면 대개 회귀다.
- **카드 키트 금지.** 같은 둥근 모서리, 같은 회색 그림자, 같은 3열 아이콘 카드를 모든 섹션에 깔지 않는다. 이 터미널은 `rounded`보다 각진 1px 헤어라인 패널을 쓴다.
- **의미 없는 장식 금지.** 뜻 없는 배지, 반짝임, 이모지 아이콘, lorem ipsum, 지어낸 수치·후기·사용자 수를 넣지 않는다. 확인되지 않은 것은 `미확인`·`자료 없음`으로 적는다.
- **문체**: `혁신적인`·`압도적인`·`완벽한` 같은 수식어, `not just X but Y`, `—` 기본 연결어 남발을 쓰지 않는다. 화면 문구는 한 문장에 한 가지 뜻만 담는다. 자세한 규칙은 `CLAUDE.md`의 AI 문체 방지 절을 따른다.

## 2. 조명 · 강조색 절제 · 텍스트 계층

### 조명 (표면은 칠하지 않고 비춘다)

- 패널 상단에 **1px 빛 반사(sheen)** 한 줄을 둔다. 왼쪽의 앰버에서 흰색을 거쳐 오른쪽 투명으로 빠진다.
  구현은 `.landing-terminal-panel::before`와 `.landing-terminal-sheen`을 쓴다.
- 패널 안쪽 위에서 아래로 희미한 흰 기울기(`rgba(255,255,255,0.035)` → 투명)를 깐다. 단색 사각형을 평면으로 두지 않는다.
- 보더는 **1px 헤어라인**과 `white/10` 안팎의 알파만 쓴다. 어두운 배경의 그림자(`box-shadow`)로 깊이를 내지 않는다.
- 면적이 넓은 글로우를 깔지 않는다. 글로우가 필요하면 막대나 1px 선에만 좁게 준다.

### 강조색은 앰버 한 점, 화면 면적의 5% 이하

- 베이스는 거의 검정이다: `#02040a`, 패널 `#03070f`·`#040a14`·`#050b15`.
- 포인트 컬러는 앰버(`amber-200`·`amber-300`) 하나뿐이다. BETA 칩, 단계 번호 `[01]`, `×N.N`, 상단 sheen, 주요 CTA의 테두리·바탕에만 쓴다.
- 앰버가 화면의 5%를 넘지 않게 한다. 큰 면을 통째로 앰버로 칠하지 않고, `bg-amber-300/10`, `border-amber-300/60`처럼 알파로 얇게 쓴다. 예외는 마지막 CTA의 단일 버튼 정도다.
- 경고·성공·정보를 색으로 구분하려고 초록·파랑·빨강을 추가하지 않는다. 필요하면 텍스트와 `미확인`·`확인` 같은 단어로 구분한다.

### 텍스트 계층은 한 색의 투명도로

- 여러 회색(`slate-200/300/400/500/600`)을 섞지 않고 흰색의 투명도 단계로 위계를 만든다.
  - 제목·핵심: `text-white`
  - 본문: `text-white/75` ~ `text-white/85`
  - 보조·영문 병기: `text-white/55`
  - 라벨·주석: `text-white/40`
  - 비활성·구분선 표기: `text-white/30` 이하
- 라벨에는 `font-mono`, 숫자에는 `tabular-nums`를 쓴다. 타이포는 `text-micro`·`text-meta`·`text-caption`·`text-body` 토큰만 쓴다. `text-[10px]` 같은 임의 px는 `verify:ui-tokens` 기준선을 올리므로 새로 만들지 않는다.
- 디스플레이 제목은 `tracking-[-0.02em]`~`[-0.03em]`으로 조인다. 영문과 한글을 함께 둘 때 영문은 한 단계 작게, 투명도도 낮춘다.

## 3. 스크롤 연동은 GPU 합성으로만, 60fps

스크롤 이벤트마다 React 상태(`useState`)를 바꾸지 않는다. 리렌더가 스크롤을 따라오면 프레임이 떨어진다.
**DOM ref에 CSS 변수를 쓰고 `requestAnimationFrame`으로 한 프레임에 한 번만 갱신한다.**

```tsx
// 스크롤 컨테이너(overflow-y-auto)와 무대(stage, relative)를 ref로 잡는다
const update = () => {
  raf = 0;
  // ① 커튼: 첫 85vh 동안 0 → 1
  const curtain = clamp01(container.scrollTop / (vh * 0.85));
  stage.style.setProperty("--landing-curtain", curtain.toFixed(4));
  // ② 텍스트 필: sticky 구간의 진행도
  const progress = clamp01(-top / (section.offsetHeight - vh));
  section.style.setProperty("--landing-fill", progress.toFixed(4));
};
const schedule = () => {
  if (raf) return;
  raf = window.requestAnimationFrame(update);
};
container.addEventListener("scroll", schedule, { passive: true });
```

- CSS에서 바뀌는 속성은 **`opacity`와 `transform`뿐**이다. `width`, `height`, `top`, `left`, `filter`, `box-shadow`를 스크롤 값으로 애니메이션하지 않는다.
- `will-change: opacity, transform`은 실제로 움직이는 요소에만 붙인다.
- 리스너는 `passive: true`, 정리(cleanup)에서 `cancelAnimationFrame`과 `removeEventListener`를 반드시 한다.
- 바운스·탄성·스프링 이징을 쓰지 않는다. 스크롤 연동은 `ease: none`처럼 스크롤바에 1:1로 붙인다.
- 스크롤 하이재킹(휠 이벤트를 가로채 속도를 바꾸는 것)을 하지 않는다. 네이티브 스크롤을 그대로 둔다.

### 이 저장소의 세 가지 패턴

1. **스크롤 커튼 + 영상 페이드아웃** — 히어로는 `sticky top-0 z-0 h-[100dvh]`로 뒤에 고정하고, 아래 본문은 `relative z-10`과 불투명 배경으로 위로 덮는다. `--landing-curtain`이 0→1로 가며 `.landing-terminal-hero-media`의 `opacity`·`scale`과 `.landing-terminal-hero-shade`의 `opacity`가 함께 바뀐다. 위로 스크롤하면 그대로 되돌아온다.
2. **스크롤 텍스트 필** — 바깥 섹션은 `h-[200vh]`로 길게 두고 안쪽은 `sticky top-0 h-[100dvh]`로 고정한다. 줄마다 `--landing-fill-i`(0,1,2…)를 주고, `--landing-fill` 0→1에 따라 `opacity`가 `clamp(0.25, …, 1)`로 어두운 회색에서 흰색으로 켜진다. 한 번에 여러 줄을 켜지 않고 위에서 아래로 한 구절씩 넘긴다.
3. **고정 카드 스택** — 카드마다 `position: sticky`, `top: calc(12vh + i * 14px)`, `z-index: i + 1`을 주고 세로 여백을 넉넉히 둔다. 다음 카드가 다가올수록 이전 카드의 `--stack-recede`가 0→1이 되어 `transform: scale(calc(1 - 0.06 * var(--stack-recede)))`(1 → 0.94)로 살짝 물러난다. `transform-origin`은 `center top`.

### prefers-reduced-motion

- 스크롤 연출 코드에서 `window.matchMedia("(prefers-reduced-motion: reduce)")`가 참이면 CSS 변수를 정적 값으로 되돌린다: 커튼 0(영상 그대로), 텍스트 필 1(문장 전부 켜짐), 카드 recede 0(확대 없음).
- CSS `@media (prefers-reduced-motion: reduce)`에서도 같은 정적 상태를 명시한다.
- 단, **랜딩 지구본 영상의 무음 자동재생은 모션 줄이기 설정과 무관하게 유지한다** (2026-12-20 지시). 정지 포스터로 바꿔치지 않는다.
- `verify:reduced-motion`이 전역 규칙과 `@keyframes`를 검사한다. 새 `@keyframes`를 추가하면 `animation: none` 함정에 빠지지 않게 확인한다.

## 4. 절대 깨지 말 것 (LanguageGateOverlay 계약)

- `useLandingVideoAutoplay`의 무음 자동재생: `muted=""` 속성, `defaultMuted`, `playsInline`, 미디어 이벤트·가시성·첫 입력마다 `play()` 재시도.
- `영상 소리` 토글(`data-landing-video-sound-toggle`, `data-video-sound-state`), 기본 음량 `LANDING_VIDEO_VOLUME = 0.4`.
- 랜딩 배경 음악(28.5초 첩보 스릴러·냉전 해군 작전실 톤 루프, Web Audio `LandingLoopAudio`): 페이지 로드 즉시 자동재생을 시도하고(재방문/MEI 허용 브라우저에서는 즉시 재생), 자동재생 정책으로 `AudioContext`가 `suspended`면 랜딩 화면 어디든 첫 사용자 제스처(`wheel`·`touchmove`·`pointerdown`·`click`·`keydown`·`touchend`)에서 같은 호출 스택 안에 잠금을 푼다. `running` 확인 뒤에만 리스너를 해제한다. 토글을 누른 명시적 음소거는 `vg-landing-sound-muted`로 기억해 다음 방문의 자동재생을 막는다. 모바일 무음 정책은 항상 우선한다.
- `useEffect(() => holdLandingSound(), [])` — 랜딩이 떠 있는 동안 본 지구본 소리를 잠근다.
- `BETA` 칩(`data-landing-beta-badge`), `BETA NOTICE`, `data-landing-beta-note`.
- 아래 제품 섹션(SEC 01~04)의 구체적인 모듈·원칙 문구와 `data-landing-section` 값(`lead-loop`, `modules`, `primary-record`, `enter-cta`).
- 768px 미만 모바일 컴팩트 게이트(`data-language-gate="compact"`, `LanguagePickButtons`).
- `?enter=1` 스킵(랜딩 정책은 `src/lib/landingCurtainPolicy.ts`에서 결정 — 컴포넌트가 건드리지 않는다).
- e2e 선택자: `getByRole("button", { name: /한국어로 들어가기|^한국어$/ })`, `#lang-gate-title`, `data-language-cta="ko"`·`"en"`·`"ko-bottom"`·`"en-bottom"`.
- `speaker` 같은 아이콘은 선 SVG로 그린다. 컴포넌트에 이모지를 넣지 않는다.

## 5. 검증

화면 작업을 마치면 최소한 아래를 돌리고 실제 출력으로 확인한다.

```
npx vitest run --maxWorkers=2 src/components/LanguageGateOverlay.test.ts
npm run lint
npm run verify:ui-tokens
npm run verify:product-spec
npm run verify:reduced-motion
npm run verify:security
npm run verify:syntax
npm run verify:maplibre
npm run verify:workers-assets
npx tsc --noEmit --pretty false
```

- `LanguageGateOverlay.test.ts`는 컴포넌트 계약과 스크롤 연출(커튼·텍스트 필·카드 스택·모션 줄이기)을 모두 검사한다. 마크업 구조를 바꾸면 테스트도 같은 계약으로 갱신한다.
- `verify:ui-tokens`의 기준선을 올려서 통과시키지 않는다. 새 위반을 만들지 않는다.
- PR은 CI 4종(`quality`, `e2e`, `security`, `Workers Builds`)이 `pass`이고 `MERGEABLE / CLEAN`인지 확인한 뒤 보고한다. 사용자가 머지를 요청하지 않으면 머지하지 않는다.
