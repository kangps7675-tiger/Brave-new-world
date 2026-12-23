---
name: extreme-fact-insight
description: |
  Use when writing, prompting or reviewing any CrossCheckGlobe AI analysis, summary or
  insight: news insight, "why it matters", deep report, issue summary, official-document
  brief, dossier claim table, trader cross-check note, air-raid or lamp narrative, Korea
  ripple, user analysis, and the rule-based lead-signal follow-up and flash banner lines.
  Applies CIA-style Analysis of Competing Hypotheses (ACH) and claim grading from
  liberty91ltd/cti-skills (MIT) together with the observation / assertion / inference /
  unknown separation from KhademOHAli1/investigate-and-fact-check (MIT), adapted to
  CrossCheckGlobe's physical sensors, prediction markets and primary documents. Forces
  every sentence to rest on grounded observations, rejects unsupported certainty words
  and causal claims, requires at least three hypotheses including a mundane or
  coincidence hypothesis, and forbids single-source or press-originated linchpins.
---

# 극단적 팩트주의 ACH 인사이트

CrossCheckGlobe의 AI 인사이트는 관측된 사실만으로 시작하고, 확인하지 못한 것은 확인하지 못했다고 적는다.
이 스킬은 정보분석 실무에서 쓰는 경쟁가설분석(ACH, Analysis of Competing Hypotheses)과 증거 등급,
그리고 관측·주장·추론·미확인 4분류를 CrossCheckGlobe의 자료(물리 센서, 예측시장, 1차 원문, 보도)에 맞게 묶은 것이다.

프롬프트 규칙의 단일 소스는 `src/lib/llm/deskStyle.ts`의 `FACT_INSIGHT_KO`·`FACT_INSIGHT_EN`이고,
출력 가드는 `src/lib/aiGroundingGuard.ts`의 `sanitizeGroundedText`다. 이 문서는 그 규칙의 이유와
수동 점검 절차를 적는다. 규칙을 바꾸면 두 파일과 테스트를 같이 고친다.

## 언제 쓰는가

- 뉴스 인사이트, 「왜 중요?」, 심층 보고서(웹·메일·작성기), 장기 사안 요약, 공식 문서 브리핑, 쟁점 분해,
  한국 파장, 공습경보·등불 원고, 트레이더 교차 인사이트, 사용자 분석처럼 모델이 분석·요약·인사이트 글을 쓰는 모든 경로
- 규칙 기반 폴백 문장, 선행신호·후속 교차확인 1줄 인사이트, Flash 배너 근거 줄을 점검할 때
- 「이상 징후」, 「급등 원인」, 「누가 했나」처럼 해석이 필요한 질문에 답할 때
- 새 분석·요약·인사이트 프롬프트나 AI 글 생성 경로를 만들 때

## 적용 범위와 비용 원칙

- **추가 LLM 호출은 0건이다.** 새 API 호출, 두 번째 모델 호출, 다단계 파이프라인을 만들지 않는다.
  이미 부르고 있는 프롬프트의 공용 문체 블록(`deskStyle()`)에 규칙 네 줄을 더할 뿐이다.
- **적용 대상**: 기존의 모든 AI 분석·요약·인사이트 데스크 프롬프트. 심층보고서(`webBrief.ts`,
  `deepReportAiNarrative.ts`, `writer.ts`), 사안 요약(`issues/summary.ts`), 공식 문서·교차 신호 브리핑
  (`docBriefPrompt.ts`), 쟁점 분해(`dossierClaimsPrompt.ts`), 뉴스 인사이트(`newsInsightPrompt.ts`),
  「왜 중요?」(`whyMattersPrompt.ts`), 공습경보·등불 원고(`airRaidNarrative.ts`, `lampNarrative.ts`),
  한국 파장(`koreaRipple.ts`), 트레이더 교차 인사이트(`traderTerminalSummary.ts`), 사용자 분석(`userAnalyzePrompt.ts`).
- **적용하지 않는 곳**: 번역(`translateProviders.ts`, `briefLocale.ts`), RSS 수집·정규화 루프,
  알림·푸시 문구, 레이어 의도 분류(`askLayersIntent.ts`), 사건 명칭 정리(`llmDisambiguate.ts`)처럼
  분석 글을 새로 쓰지 않는 경로. 여기에 무거운 ACH 지시를 얹으면 토큰만 늘고 출력은 좋아지지 않는다.
- **출력 토큰 절감**: 프롬프트 규칙은 짧게 유지하고, 모델에는 "설명을 늘어놓지 말고 사실만 짧게 쓰라"고
  이른다. 군더더기 수식어와 상투어를 줄이는 것이 곧 출력 토큰을 줄인다.

## 자료의 출처와 등급

등급은 매체 이름이 아니라 **이 주장이 어떤 사슬로 도착했는가**에 붙인다. 같은 매체가 같은 주에
자체 관측과 상대 주장을 실어 보내면 두 주장의 등급은 다르다.

| 자료 | 관측으로 인정하는 범위 | 승격 금지 |
| --- | --- | --- |
| 물리 센서 | 그 위치·시각에 열점(FIRMS)이나 경보(NEPTUN, Tzeva Adom, UKMTO)가 찍혔다 | 그 자리에 배·비행기(AIS·ADS-B)가 있었다는 것만으로 사건 발생을 확인하지 않는다 |
| 예측시장 | Polymarket·Kalshi 확률, 24시간 %p 변화, 거래량, 큰손 체결 | 시장 가격은 집단 기대일 뿐 사건의 사실 여부를 확인하지 않는다. `causeKind: unknown`이면 촉발 요인은 미확인 |
| 1차 원문 | 국방부·재무부(OFAC)·BIS·유엔 안보리·IAEA 문서, 공식 발표에 적힌 문장 | 문서가 존재해도 그 안의 주장은 주장으로 취급한다 |
| 연구기관 | 보고서가 명시한 근거와 한계 안의 판단 | 기관 이름만으로 추론을 관측으로 올리지 않는다 |
| 보도 | 확인된 발췌문이 있는 보도, 독립 매체 2곳 이상이 같은 사실을 직접 뒷받침할 때 | 단일 출처, 통신사 받아쓰기, 제목만 있는 자료, `press_originated` 보도 |

가중치 (ACH 행렬에 넣을 때):

| 등급 | 무게 |
| --- | --- |
| 1차 관측, 공식 원문, 독립 매체 2곳 이상이 뒷받침 | 3 |
| 확인된 발췌문·기관 문서 한 곳 | 2 |
| 요약만 확인한 기사, 단일 출처 | 1 |
| 미확인, 출처 미상, 상대 당사자의 주장, 보도 받아쓰기, 철회된 내용 | 0 |

무게 0인 행은 행렬에 남겨 보여 주되 점수를 움직이지 않는다. `press_originated`, 단일 출처,
무게 0 항목은 사용자가 명시적으로 승격하지 않는 한 린치핀(결론을 가르는 결정적 근거)이 될 수 없다.

## 관측·주장·추론·미확인 4분류

문장마다 어느 칸에 속하는지 분명하게 쓴다.

| 칸 | 정의 | CrossCheckGlobe 예 | 쓰는 법 |
| --- | --- | --- | --- |
| 관측 (Observation) | 센서·거래소·원문에서 직접 읽은 값 | "FIRMS 열점이 12월 19일 03:40 UTC 시설 좌표에서 8km 안에 잡혔다", "Polymarket 확률 34.0%, 24시간 +12.4%p" | 값·시각·출처를 자료 그대로. "관측됐다", "기록됐다" |
| 주장 (Assertion) | 누군가가 한 말, 문서에 적힌 주장 | "러시아 국방부는 …라고 밝혔다", "소식통 두 명의 말을 로이터가 전했다" | 반드시 누가 말했는지 붙인다. "~라고 밝혔다", "~라는 보도" |
| 추론 (Inference) | 분석가가 관측과 주장을 읽어 낸 해석 | "두 신호가 같은 시간대에 겹쳐 연관 가능성이 있다", "정상 가동으로도 설명될 수 있다" | "~로 읽힌다", "~와 연관 가능성", "~일 수 있다". 관측이 없는 추론을 결론처럼 쓰지 않는다 |
| 미확인 (Unknown) | 자료에 없는 것, 확인하지 못한 것 | "피해 규모: 자료 없음", "촉발 요인 미확인" | "자료 없음", "미확인". 빈칸을 추정치나 0으로 채우지 않는다 |

지켜야 할 것:

- 관측과 주장을 섞은 문장을 쓰지 않는다. "A가 일어났다"와 "A라고 말했다"는 다른 문장이다.
- 한 보고서 안에서도 관측과 귀속 주장과 해석이 섞여 있으면 각각 다르게 취급한다.
- 열 개 매체가 같은 통신사 보도를 받아쓰면 근거 사슬은 하나다. 번역, 요약, 다른 모델의 출력도 새 근거가 아니다.
- 검색 요약·제목·미리보기만 본 자료는 발견 단서이지 근거가 아니다. 어디까지 봤는지 밝힌다.

## 경쟁가설분석 (ACH)

가설을 하나 세우고 거기에 맞는 증거를 모으는 방식(확증 편향)을 막는다.
**가설을 먼저 쓰고, 증거로 가설을 증명하지 않고 반박되는 증거로만 지운다.**

### 1단계. 가설을 먼저 만든다

증거를 읽거나 정리하기 전에 질문만 보고 가설을 적는다. 증거를 본 뒤 새 가설은 더할 수 있지만
기존 가설을 지우거나 말을 바꾸지 않는다. 나중에 더한 가설은 "증거 열람 후 추가"로 표시한다.

- 최소 3개. 두 개만 있으면 이분법적 사고다.
- 반증 가설이나 우연 가설을 반드시 하나 이상 넣는다. 예: 평시 가동, 계절·정비·통상 훈련, 센서 오류·노이즈, 데이터 누락, 미상 행위자.
- 서로 배타적으로 만든다.

예 (반도체 공장 인근 위성 열점):

1. H1: 실제 이탈·이상 징후가 있다.
2. H2: 반도체 공장이 평시 풀가동 중이라 열점이 평소보다 크게 보인 것이다.
3. H3: 화재·정비·인접 발전 설비 등 다른 통상 원인이다.
4. H4: 구름·센서 오류·자료 중복으로 생긴 가짜 열점이다.

### 2단계. 증거를 적재한다

가설과 관련된 증거마다 id(C01, C02 …), 한 문장 주장, 4분류, 등급, 무게를 적는다.
자료에 없는 사실은 넣지 않고, "있었어야 할 증거가 없다"는 행렬 아래 메모로만 둔다.

### 3단계. 일관성 행렬을 만든다

각 칸을 C(일치), I(반박), NA(해당 없음)로 표시한다.

| claim_id | 주장 | 4분류 | 무게 | H1 실제 이상 | H2 평시 가동 | H3 다른 통상 원인 | H4 노이즈 |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: |
| C01 | 12월 19일 03:40 UTC 시설 8km 안 열점 | 관측 | 3 | C | C | C | I |
| C02 | 같은 시각 가격·보도 변화 없음 | 관측 | 2 | I | C | C | C |
| **불일치 수** | | | | **1** | **0** | **0** | **1** |
| **가중 불일치 합** | | | | **2** | **0** | **0** | **3** |

- **비변별 근거 제거**: 모든 가설에 같은 표시(모두 C, 모두 I, 모두 NA)인 행은 어떤 가설이 참인지
  가르지 못한다. 점수를 매기기 전에 행렬 밖 "비변별 근거"로 옮긴다. 등급이 아무리 높아도
  가중치는 0이다.
- **반박만 센다**: C와 NA는 점수를 더하지 않는다. 가설마다 불일치 개수, 가중 불일치 합,
  가장 무거운 불일치 항목을 적는다.
- **단일 결정적 반박**: 무게 3짜리 I 항목 하나가 있으면 그 항목이 가설을 소거한다고 적고
  `claim_id`를 댄다. 누적 소거라고 쓰지 않는다.
- **누적 소거**: 무게 2 이하 I 항목 여러 개가 합쳐 소거하면 그 항목들을 나열한다.
- **분리 기준**: 두 가설의 가중 불일치 합 차이가 진단 행 가중 합의 10%를 넘지 않으면
  행렬이 둘을 가르지 못한다고 적는다. 억지로 하나를 고르지 않는다.

### 4단계. 민감도와 린치핀

진단 행을 하나씩 빼고 점수를 다시 계산한다. 그 행을 빼면 순위가 바뀌는 항목이 린치핀이다.

- `press_originated`, 단일 출처, 무게 0 항목은 린치핀으로 승격하지 않는다. 승격이 꼭 필요하면
  사용자에게 묻고 보고서에 `claim_id`로 적는다.
- 이런 항목을 빼면 결론이 바뀐다면 결론을 확정하지 말고 빈칸(gap)으로 남긴다.
- 린치핀이 단일 출처거나 미확인이면 무엇을 확인하면 보강되는지 적는다.

### 5단계. 결론

- 가장 그럴듯한 가설과 신뢰 수준(상·중·하)을 적는다. 미확인 자료가 결론을 떠받치면 신뢰 수준은 중 이하다.
- 기각한 가설마다 어느 증거가 반박했는지 적는다.
- 가설을 가른 핵심 증거와 린치핀을 적는다.
- 남은 미확인 목록과, 무엇을 확인하면 판단이 바뀌는지 적는다.

## 극단적 팩트주의 문체

### 금지 표현

- 단정: `확실히`, `명백히`, `틀림없이`, `분명히`, `clearly`, `obviously`, `proves`, `definitely`, `undoubtedly`
- 근거 없는 분위기·수식어: `긴장이 고조되고 있다`, `전면전 임박`, `사상 최악`, `치명적 타격`, `압도적`,
  `tensions are escalating`, `huge blow`, `dramatic`
- 출처 없는 평가: "중요하다", "주목된다", "시사하는 바가 크다"처럼 왜 중요한지 문장 없이 평가만 붙이는 말
- 확인되지 않은 인과: `~때문이다`, `~로 인해`(자료가 인과를 직접 말하지 않았을 때)

### 대신 쓰는 말

| 상황 | 쓰는 말 |
| --- | --- |
| 확인된 사실이 없다 | `자료 없음`, `미확인` |
| 단독 보도뿐이다 | `단독 보도`, `아직 확인되지 않았다` |
| 인과가 확정되지 않았다 | `연관 가능성`, `~와 같은 시각에 관측됐다`, `~일 수 있다` |
| 당사자가 말했다 | `~라고 밝혔다`, `~라는 보도가 있다` |
| 시장이 움직였다 | `확률이 34.0%에서 24시간 동안 12.4%p 올랐다` (값을 먼저, 해석은 뒤에) |
| 두 자료가 같은 때 움직였다 | `같은 시각에 관측됐다. 직접 인과는 확인되지 않았다` |

### 숫자와 시각

- 숫자·날짜·시각·단위는 자료에 있는 값만 쓴다. 더하기·빼기·평균·반올림까지는 허용하고, 비율을 새로 만들어 붙이지 않는다.
- 사건 시각, 발행 시각, 관측 시각, 검색 시각을 구분한다. 원래 시간대를 보존한다.
- 출처 링크와 인용은 자료에 있는 것만 쓴다. 없는 URL, 없는 출처 이름, 없는 인용을 만들지 않는다.

## 코드에 연결된 곳

- **프롬프트 공용 규칙**: `src/lib/llm/deskStyle.ts`의 `FACT_INSIGHT_KO`·`FACT_INSIGHT_EN`.
  `DESK_STYLE_KO`·`DESK_STYLE_EN`에 이어 붙어 `deskStyle(lang)`과 `withDeskStyle()`로
  모든 분석·요약·인사이트 데스크 프롬프트에 실린다.
- **출력 가드**: `src/lib/aiGroundingGuard.ts`의 `sanitizeGroundedText`.
  `확실히`·`명백히`는 `잠정적으로`로 바꾸고, `틀림없이`·`긴장이 고조되고 있다`는 문장째 빼며,
  `clearly`·`obviously`는 `apparently`로, `proves`·`definitely`·`undoubtedly`는 약한 표현으로 바꾼다.
  `tensions are escalating` 문장도 뺀다. 기존의 지어낸 URL·출처·수치 차단 규칙과 함께 동작한다.
- **규칙 기반 인사이트**: `retroactiveFollowup.ts`의 `buildRetroInsight`, `flashBannerInsight.ts`는
  LLM 없이 이미 가진 값만으로 「가능성」 어조 문장을 만든다. 이 스킬의 관측/추론 분리 기준을 그대로 따른다.
- **테스트**: `src/lib/llm/factInsightSkill.test.ts`(이 문서와 프롬프트 연결 검사),
  `src/lib/llm/deskStyle.test.ts`(공용 규칙이 모든 프롬프트에 실리는지), `src/lib/aiGroundingGuard.test.ts`(단정 표현 처리).

## 점검 체크리스트

1. 모든 숫자·날짜·출처·인용이 모델에 건넨 자료 안에 있는가.
2. 관측과 주장과 추론과 미확인이 문장마다 구분됐는가.
3. 가설이 3개 이상이고 반증·우연 가설이 들어 있는가.
4. 모든 가설에 맞는 비변별 근거를 결론의 근거로 쓰지 않았는가.
5. 단일 출처나 언론 발 보도를 린치핀으로 올리지 않았는가.
6. 금지 표현(`확실히`, `명백히`, `틀림없이`, `긴장이 고조되고 있다`, `clearly`, `obviously`, `proves`, `definitely`)이 없는가.
7. 자료가 비면 `자료 없음`·`미확인`, 인과가 확정되지 않았으면 `연관 가능성`으로 적었는가.
8. 새 LLM 호출이나 추가 파이프라인을 만들지 않았는가.

## 출처

- [liberty91ltd/cti-skills](https://github.com/liberty91ltd/cti-skills): `skills/ach/SKILL.md`, `skills/quality-of-information-check/SKILL.md` (MIT, Copyright (c) 2026 Liberty91 Ltd). 가설 선행, 반박 증거로 소거, 비변별 근거 제거, 가중 불일치, 린치핀 승격 제한, `press_originated` 배제의 뼈대를 가져왔다.
- [KhademOHAli1/investigate-and-fact-check](https://github.com/KhademOHAli1/investigate-and-fact-check): `skills/investigate-and-fact-check/SKILL.md` (MIT, author KhademOHAli1). 관측·주장·추론·미확인 분리, 근거 사슬 추적, 출처 없는 단정 금지를 가져왔다.
- 두 스킬 모두 CTI·저널리즘 용도로 쓰였으므로, CrossCheckGlobe의 자료(물리 센서, 예측시장, 1차 원문)에 맞춘 등급표와 예시, 문체 규칙, 코드 연결은 이 저장소에서 새로 썼다.
