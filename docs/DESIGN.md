# 설계 의도 · 로드맵 (DESIGN)

> **이 문서와 README의 차이**
>
> | | 담는 것 | 시제 |
> |---|---|---|
> | `README.md` | **현재 코드가 실제로 하는 일** | "이렇게 되어 있다" |
> | `DESIGN.md` (이 문서) | **하기로 한 것 · 아직 안 한 것 · 왜** | "이렇게 할 것이다" |
>
> 두 문서를 분리한 이유는 실제 사고가 있었기 때문이다. UX 감사에서
> README ↔ 코드 불일치가 **2건** 확인됐고, 둘 다 *"이렇게 하기로 했다"*가
> *"이렇게 되어 있다"*로 적혀 있었다:
>
> 1. **레이어 적용 모델** — README "체크 → 지도 반영"(leading-edge 120ms) ↔ soft patch / clamp
> 2. **ExplorationTabs** — README "지정학에서 숨김" ↔ 코드 양 모드 모두 마운트
>
> 이건 문서 관리 문제로 보이지만 실제로는 **UX 결정이 코드에 도달하지 못하고
> 중간에서 멈춘 것**이고, 그 상태가 문서에는 완료로 기록돼 있었다.
> 신규 합류자와 미래의 본인이 README를 믿고 잘못된 전제로 작업하게 된다.

---

## 규칙

1. **README에는 구현된 것만 쓴다.** "예정", "곧", "할 것"이 들어가면 이 문서로.
2. 결정을 내렸지만 아직 구현 전이면 아래 「미해결 결정」에 적는다.
3. 구현이 끝나면 이 문서에서 지우고 README로 옮긴다.
4. 문서를 고칠 때 코드도 같이 고칠 수 없으면, **문서에 현재 상태를 적는다.**

---

## 미해결 — 결정은 났지만 코드가 아직

### 첫 90초 재설계 (P0-2/3)
- **약속:** "90초 안에, 오늘의 긴장을 지도 위에서 한 번 보고 나온다"
- **확정:** 지정학 고정 진입 · 첫 신호는 GTI 숫자 고정
- **완료:** `lib/firstImpression.ts` 상태 머신 · `GtiHeroMoment` · `useCancelableFly` · `clampToFirstImpression`
- **미완:** `GlobeDashboard` 배선, 진입 게이트 3종(caution/welcome/domain) 제거
- 상세: `첫90초-설계명세.md`

### 레이어 적용 모델 단일화 (P1-4)
- **현재 코드:** draft → "적용하시겠습니까?" 확인 (`layerPanelDirty` + `LayerCategoryDraftHost`)
- **README 서술:** "체크 → 지도 반영" (첫 토글 즉시 · 연속만 120ms 배칭)
- **결정:** 즉시 반영 + 실행취소(Undo) 토스트로 통일하고 확인 다이얼로그 폐기
- **상태:** 미착수. **통일 전까지 README를 draft 모델 기준으로 유지할 것**

### ExplorationTabs 처리
- **README 서술:** 지정학에서 숨김
- **현재 코드:** 데스크톱 HoverNav 포털 · Compact 메뉴에 **양 모드 모두 마운트**
- **결정 필요:** 숨김을 끝낼 것인가, 문서를 코드에 맞출 것인가
- **상태:** 결정 대기

### 언어 게이트 제거
- **결정:** 진입에서 한/영을 묻지 않고 자동 감지 (완료: `detectDefaultLabelLanguage`)
- **미완:** `LanguageGateOverlay` · `EntryCautionOverlay`의 대형 한/영 버튼 제거
- **선행조건:** P1-5(i18n 마감) — 현재 `AnalysisPanel`·`BottomIntelStack`·`HoverNav`에 한국어 하드코딩이 남아 있다.
  영어권 홍보를 시작하기 전에는 반드시 선행할 것 (현재 홍보처가 국내라 blocking은 아님)

### 면책 고지 형태 변경
- **결정:** 전면 모달(`EntryCautionOverlay`) → 상시 하단 바
- **상태:** **법무 확인 대기.** 고지 기능은 유지하되 90초 점유를 0으로 만드는 것이 목적
- **구분:** A(데이터·저작권)·B(투자 권유 아님)·D(출처/Tier/가이드)는 약화하지 않는다. 법무에 물을 것은 **C(진입 고지)의 형태·시점·기록**뿐이다.
- **법무 확인 문항:** (1) 전면 클릭-스루가 필수인가, 상시 노출+출처 링크로도 충분한가 (2) 스킵 가능 고지는 고지로 인정되는가 (3) 소리 기본 OFF+언뮤트 넛지로 동의 흐름이 충분한가
- **엔지니어링 제약:** 변호사 답 전에 고지 문장 삭제·A/B 약화 금지. P0-2에서 주의창을 도메인으로 강등한 것은 **면책 폐기가 아님** — 고지가 어디로 옮겼는지(또는 임시로 DomainGate 링크로만 남았는지)를 이 문서에 유지한다.
- **현재 코드:** 첫 방문 기본 경로는 `domain` 게이트(주의/환영 풀스크린 스킵). 주의·환영은 DomainGate의 접힌 링크로 재열기 가능. LanguageGate는 자동 `markLangChoiceDone`으로 UI 미노출.

---

### 모바일 전략 (P2-3) — (b) 채택

**폰은 지구본을 마운트하지 않는다.** 성능상 옳은 결단이고 바꾸지 않는다.
깨진 건 제품이 아니라 **성장 루프**였다:

```
데스크톱 ShareView → ?scene=…
  → 폰이 연다 → 지구본 없음 → 장면을 못 봄 → 재공유 불가
```

> **폰에서의 약속은 「지도」가 아니라
> 「오늘의 긴장을 읽고, 공유된 장면을 이해할 수 있다」이다.**
> 지도 조작은 데스크톱·태블릿의 일.

| 단계 | 내용 | 상태 |
|---|---|---|
| A | `?scene=` → 폰 카드 랜딩 (지명·주제·GTI·CTA) | ✅ 완료 |
| B | OG/정적 프리뷰 이미지 (SNS 카드) | ⬜ |
| C | 필요할 때만 MapLibre 2D 최소 뷰. 3D·Deck 재도입은 금지에 가깝게 유지 | ⬜ 조건부 |

**성공 기준은 "폰에 지구본이 뜨는가"가 아니라 공유 링크 오픈 → 장면 이해 →
(가능하면) 재공유가 끊기지 않는가**다. `trackSceneOpen(surface)`로 잰다.

---

## 유지되는 원칙 (바꾸지 말 것)

- **모드 = 렌즈.** `ViewModeSwitcher` 하나로 레이어·nav·하단·fetch가 통째로 바뀐다. 이 축은 제품의 뼈대다.
- **GTI는 단일 기축 통화.** 랭킹·게이지·예측·사운드·브리핑은 전부 이 숫자의 파생상품.
- **자동 이동은 취소 가능해야 한다.** 자동 fly가 불안한 이유는 "움직여서"가 아니라 "멈출 수 없어서"다. 양피지 자동 펼침 금지는 계속 유지.
- **reduced-motion은 안전 항목.** 접근성 체크리스트가 아니라 건강 리스크로 다룬다.
- **온보딩은 예산제.** 세션당 2개. 새 넛지를 만들면 `onboardingBudget` 레지스트리에 등록할 것.
- **저장 키 버전을 올리지 않는다.** 레이어 추가는 `DEFAULT_LAYER_PREFS`에 기본값만 추가.
- **레이어 클램프는 항상 마지막 단계.** 클램프 뒤에 `ensure*Layers`/히어로 강제 ON을 두지 않는다. 첫 화면은 상한(`fullModeMaxLayers`)이 아니라 별도 예산(`firstScreenMaxLayers`)으로 자른다 — 상한은 "여기까지 허용", 첫 화면은 "여기서 시작"이라 같을 이유가 없다.

---

## 판정 용어 (2026-12)

같은 사건을 말하는 화면이 다른 단어를 쓰면 사용자는 판정이 두 개 있다고 읽는다.
그래서 **판정 이름은 한 곳에서만 고친다.**

| 축 | 무엇을 세나 | 이름 | 정의 |
|---|---|---|---|
| 속보 판정 (사건 카드) | 보도한 **독립 매체 수** | **확인 / 유력 / 자료 없음** | 2곳 이상(1등급 포함) / 1곳 / 독립 보도 없음 |
| 사건 파일 대조 칸 | 그 칸의 대조 결과 | 확인 / 유력 / 자료 없음 / 어긋남 | 맞음·원문 / 얇음 / 언급 없음 / 어긋남 |
| 사건 판정 (케이스 파일) | 세부 주장의 근거 | **확인 / 일부 확인 / 확인 못함 / 반박됨** | 강 근거 1개 또는 다른 종류 2개 / 그 미만 / 근거 없음 / 반박 |
| 증거 종류 (지도 레이어) | 어떤 종류의 앎인가 | 관측 / 보도 / 당사자 주장 / 미확인 / 추정 / 합성 | 다른 축이다 — 진실 점수가 아니다 |

- 원본: `src/lib/news/flashVerdict.ts` (`flashVerdictLabel`·`FLASH_VERDICT_INK`·`flashVerdictLegend`),
  `src/lib/crossCheck/slotCopy.ts` (`DOSSIER_STATUS_LABEL`), `src/lib/caseFile/verdict.ts` (`VERDICT_LABEL`).
- 색은 결로만 고른다: 확인 초록(`ok`) · 유력 호박(`warn`) · 자료 없음 회색(`muted`).
- 「확인됨」·「확인 못 함」·「부분 확인」은 쓰지 않는다. `src/lib/verdictVocabulary.test.ts`가 이 표를 지킨다.
- 매체 Tier(T1–3)·증거 종류·선박 식별(후보/못 좁힘)은 **다른 축**이므로 각자의 말을 유지한다.

---

## 해결된 사고 기록

### 부팅 시 레이어 30개 동시 ON (2026-08)

**증상:** 첫 진입 시 레이어가 한꺼번에 켜지며 저사양 기기(내장 GPU·8GB)에서 프론트엔드가 죽음. 한 번 고쳤다가 재발.

**원인:** `entryOverview.ts`의 `buildDomainOverviewPrefs`가 `clampPrefsToActiveCap`으로 자른 **직후** 히어로 레이어를 통째로 되살리고, 그 뒤에 `ensureConfrontationLayersOn`/`ensureResourceLayersOn`이 또 강제 ON — 클램프가 매번 무효화되어 결과가 항상 정확히 `fullModeMaxLayers`(30, = 상한 전부)였다. 레이어가 사라질 때마다 "마지막에 강제로 켜기"를 덧댄 흔적으로 보이고, 여섯 번 덧대다 보니 "전부 켜기"가 됐다.

**수정:**
1. `straitdesk.config.ts`에 `firstScreenMaxLayers: 10` 신설 — 상한(30)과 별개의 첫 화면 예산.
2. `layerExclusiveCap.ts`에 임의 상한용 `clampPrefsToLimit(prefs, limit)` 신설. 기존 `clampPrefsToActiveCap`은 이를 감싸는 wrapper로 리팩터.
3. `buildDomainOverviewPrefs`를 4단계로 재구성 — ① 히어로 후보 전부 ON → ② Ultra-Lite 강제 OFF → ③ 필수 보강(ensure*, 자르기 **전에**) → ④ `clampPrefsToLimit`로 **한 번만** 자르기.
4. 회귀 방지 테스트: `src/lib/entryOverview.test.ts` — conflict/economy × 일반/Ultra-Lite 4종 모두 예산 이내인지, `fullModeMaxLayers`만큼 켜지지 않는지 검증.

**검증:** `npm run verify:syntax` 통과, `vitest run src/lib/entryOverview.test.ts` 7/7 통과 (실제 켜지는 레이어 수 30 → 10 이하로 축소 확인).

---

## 검증 스크립트

코드가 문서를 배신하지 않게 하는 자동 검사:

| 명령 | 무엇을 지키는가 |
|---|---|
| `npm run verify:reduced-motion` | 새 애니메이션이 무방비로 추가되지 않게 |
| `npm run verify:ui-tokens` | 임의 `text-[Npx]` · `z-[N]` 재발 방지 (기준선 0/0) |
| `npm run verify:i18n` | 핵심 4구역 한국어 누수 0 유지 |
| `npm run verify:syntax` | 대량 치환 직후 문법 파손 즉시 검출 |
| `npm test` | 온보딩 예산 · 첫 90초 · FPS 프로브 · 오버레이 큐 |

### `verify:syntax`가 생긴 이유

코드모드로 import를 삽입하다 여러 줄 `import {` 블록 **안에** 새 import를 꽂아
파일이 깨졌다. 그런데 당시 검증은 `grep`으로 "import가 존재하는가"만 봤기 때문에
**초록불이었다.** `tsc`가 잡았지만 전체 타입 그래프를 도느라 느리다.

> **존재 확인은 정확성 확인이 아니다.**
> 대량 치환 뒤에는 파싱 검사를 먼저 돌릴 것 — 몇 초면 끝난다.
