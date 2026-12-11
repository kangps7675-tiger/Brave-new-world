## 무엇을 바꿨나

`/leadership` 인물 칸이 발언·동향을 한 건씩만 세워 두어 비어 보였습니다. 이름으로 찾은 기사를 갈래마다 최신순 **6건**까지 모으고, 기사마다 **화면 언어 번역과 원문 링크**를 붙였습니다.

### 1. 한 건에서 여러 건으로
- `/api/leadership-latest`가 `statements[]`·`activities[]`를 최신순으로 내려줍니다(갈래마다 최대 6건). 예전 화면을 위해 첫 건은 `statement`·`activity`에도 그대로 둡니다.
- 인물 칸은 이름 검색 결과와 이미 받고 있는 속보·공식문서 기록(최근 30일)을 합쳐 제목이 같은 기사는 한 줄로 정리합니다. 속보 쪽에 요약이 있으면 그 요약을 남깁니다.

### 2. 검색·근거 넓히기
- 이름 하나만 던지던 검색을 말한 동사(says·told·warns·announces·reaffirms…), 행동 동사(meets·visits·signs·holds…), 연설·안보 의제(speech·remarks·news conference·sanctions·ceasefire…), 한국어 두 갈래(이름+직책, 이름+발언·회담·방문·성명)로 넓혔습니다.
- 갈래마다 3건이 안 되면 1년 범위로 한 번 더 찾습니다.
- 같은 사건을 여러 매체가 같은 제목으로 쓴 경우는 한 번만 셉니다.

### 3. 기사마다 화면 언어 번역
- `lang=ko`면 영어·중국어·러시아어·일본어 기사도 한국어로, `lang=en`이면 한국어·중국어 기사도 영어로 제목과 발췌를 옮겨 `translatedTitle`·`translatedSummary`에 담습니다.
- 레포의 기존 번역 경로(`translateProviders`: DeepL → Google Cloud → Anthropic → gtx)를 그대로 씁니다. 6시간 응답 캐시에 번역문도 함께 남습니다.
- 번역을 받지 못하면 빈칸을 만들지 않고 원문을 그대로 씁니다. 화면은 `/api/translate-text`(기존 `useLocalizedTextMap`)로 한 번 더 시도합니다.
- 번역 제목 아래에 원문 제목을 작게 남겨 인용 전 대조가 되게 했습니다.

### 4. 오탐 거르기
- `"Harry Enten Reveals How Donald Trump Just 'Made History'…"` — 이름 앞의 남의 발화 동사(`Reveals How`, `What did … say`, `Congratulates`, `Flames`)를 걸러 냅니다.
- `"트럼프와 회담"` — 이름 뒤 `와/과`가 붙은 회담은 그 사람이 주어가 아니므로 동향에서 뺍니다. `"미중회담 전 트럼프"` 같은 배경 기사도 뺍니다.
- `"Trump-Backed College Sports Bill…"` — 붙임표로 이어진 형용사(`-backed`)는 동사로 세지 않습니다.
- `"Fact Check: FAKE Video…"`, `"Opinion/Analysis…"` 같은 해설·팩트체크 표시가 붙은 제목은 그 사람 기록이 아닙니다.
- 회귀 테스트를 `attribution.test.ts`에 붙였습니다.

## 실제 응답 (2026-12-11, `lang=ko`)

| 인물 | 훑은 기사 | 발언 | 동향 |
|---|---|---|---|
| trump | 509 | 6 | 6 |
| rubio | 412 | 6 | 6 |
| wangyi | 425 | 6 | 6 |
| putin | 408 | 6 | 6 |

한국어 화면 예시(영문 기사 → 한국어):
- `Trump blames Fed for steep stock market sell-off, calls Fed interest rate policy 'insane'` → `트럼프, 증시 급락에 대해 연준 탓, 연준 금리 정책 '미친 것'`
- `Rubio rules out Iran uranium enrichment and reaffirms defense commitment to Saudi Arabia` → `루비오, 이란 우라늄 농축 배제하고 사우디에 대한 방어 공약 재확인`

영어 화면 예시(한국어 기사 → 영어):
- `중국산 전기차 추가 관세 움직임에…中왕이, 英외교장관과 통화` → `Additional tariffs on Chinese electric vehicles... China's Wang Yi speaks on the phone with British Foreign Minister`

## 검증
- `npm test` 4210건 통과
- `npm run lint` 경고·오류 없음
- `verify:maplibre` · `verify:ui-tokens` · `verify:product-spec` · `verify:workers-assets` · `verify:security` 전부 통과
- 새 테스트: 여러 건 정렬·상한, 제목 중복 합치기, 예전 응답 호환, 번역(ko·en) 성공/실패/이미 번역된 경우, 오탐 5종, 인물 칸 렌더(발언 3건·동향 2건·요약·원문 링크)

## 참고
- 머지는 하지 않았습니다.
- 로컬 타입체크는 이 환경 메모리(약 2GB)에서 전체 `tsc`가 OOM으로 끝나지 않아 CI에 맡겼습니다. 바뀐 파일 범위로는 통과했습니다.
