# LLM API 비용 줄이기

Claude API 요금은 어디로 새는지, 이 저장소가 무엇을 해 두었는지 정리한 문서다.
기능과 글은 그대로 두고 같은 결과를 더 싸게 받는 것이 목표다.

## 1. 모델을 두 등급으로 나눈다

긴 서사가 필요한 곳과 짧게 줄이는 곳을 같은 모델로 부르고 있었다.

| 등급 | 기본값 | 환경 변수 | 쓰는 곳 |
| --- | --- | --- | --- |
| 긴 서사 | `claude-sonnet-4-6` | `ANTHROPIC_MODEL` | 웹 심층 보고서(`/api/deep-report/brief`), 편집 digest, 심층 보고서 초안 |
| 경량 | `claude-haiku-4-5-20251001` | `ANTHROPIC_LIGHT_MODEL` | 오늘의 등불 원고, 공식문서 브리핑, 쟁점 분해, 사안 짧은 요약, 「왜 중요?」 서버 해설, 뉴스 인사이트(서버 키), 공습경보 속보, 사건 위치 분류, 층 해석, 공식문서 제목 번역 백업 |

- 가격은 Sonnet 4.6 이 입력 100만 토큰당 $3, 출력 $15, Haiku 4.5 가 입력 $1, 출력 $5 다.
  같은 호출을 경량 모델로 옮기면 3분의 1이 된다.
- 문학적 호흡이 필요한 글(7단 줄글 심층 보고서)은 Sonnet 을 그대로 둔다. 글의 값이 거기 있다.
- 유저가 자기 키(BYOK)로 보내는 요청은 모델을 낮추지 않는다. 그 키로 무엇을 받을지는 유저가 고른다.
- 더 싼 5세대 Haiku(`claude-haiku-5-5`, 입력 $0.10/출력 $0.50)가 있다. 글 품질을 확인한 뒤
  `ANTHROPIC_LIGHT_MODEL=claude-haiku-5-5` 한 줄로 바꾸면 된다. 지금 기본값은 이 저장소에서
  이미 쓰고 있는 모델로 두었다.

## 2. 번역은 값을 치르지 않는 공급자로만 한다

번역은 문장 하나에 한 번씩 불리는 경로다. 뉴스 스트림·텔레그램·속보·UI·조직도·공식문서 열람이 모두
`translateWithProviders`(`src/lib/translateProviders.ts`)를 거친다. 2026-12-13, DeepL·Google Cloud 키가 없는
배포에서 Anthropic 키가 공급자 목록 앞에 있던 탓에 이 모든 문장이 단건 Sonnet 호출로 나가 한 시간여 만에
$22가 사라졌다. 그래서 정책을 이렇게 바꿨다.

- 기본값에는 Anthropic을 넣지 않는다(`deepl` → `google-cloud` → `gtx`). gtx가 막히면 원문을 유지한다.
- `allowAnthropic: true`를 준 곳도 순서는 `deepl` → `google-cloud` → `gtx` → `anthropic`이다.
  gtx까지 실패했을 때만 마지막 백업으로 부른다.
- 그 백업 모델도 경량(`ANTHROPIC_LIGHT_MODEL`, 기본 Haiku)이다. `ANTHROPIC_MODEL`은 번역에 쓰지 않는다.
- 지금 허락한 곳은 하나뿐이다 — 워커의 공식문서 수집(`workers/cron-ingest/src/officialDocsIngest.ts`).
  Cloudflare에서 gtx가 막히는 자리이고, 한 번 실행에 20건으로 묶여 있다.

## 3. Prompt Caching: 반복되는 시스템 지침은 0.1배로 읽는다

`callClaudeMessages({ cacheSystem: true })` 를 주면 시스템 지침을 `cache_control: { type: "ephemeral" }`
블록으로 보낸다. 같은 지침으로 5분 안에 다시 부르면 입력 토큰을 0.1배 가격으로 읽는다.

- 웹 심층 보고서가 이 옵션을 쓴다. 시스템 지침(한국어 약 1,700자)이 매 요청 똑같고,
  같은 요청을 두 번 쓰는 재시도 경로가 있어 두 번째 호출부터 값을 한다.
- 짧은 지침에는 달지 않는다. 모델마다 캐시가 걸리는 최소 길이가 있어(Sonnet 4.6 은 1,024토큰,
  Haiku 4.5 는 4,096토큰) 그보다 짧으면 표시만 붙고 캐시는 되지 않는다.
  `src/lib/llm/promptCache.ts` 가 모델별 최소 길이와 어림 토큰으로 이 판단을 한다.
- 캐시 쓰기는 1.25배, 읽기는 0.1배다. 한 번 쓰고 여러 번 읽을 때만 이득이므로,
  "매번 달라지는 내용"에는 붙이지 않는다.

## 4. D1 결과 캐시: 인스턴스가 달라도 같은 글을 두 번 사 오지 않는다

웹에서 사용자가 클릭해 만드는 글은 라우트마다 프로세스 메모리 캐시를 두고 있었다.
워커 인스턴스는 여럿이라 같은 사건·문서를 다시 열어도 다른 인스턴스가 같은 글을 또 사 왔다.
`llm_result_cache` 표(마이그레이션 `drizzle/0053_llm_result_cache.sql`)에 결과를 남겨 이 중복을 막는다.

| 경로 | 키 | TTL |
| --- | --- | --- |
| `/api/deep-report/brief` | 사안 제목·언어·근거 주소 목록 해시 | 24시간 |
| `/api/official-docs/brief` | 언어·문서 id·2시간 칸 | 2시간 |
| `/api/dossier-claims` | 언어·사건 id | 6시간 |
| 오늘의 등불 원고(`lampNarrative`) | 모드·언어·기간 키·원고 해시 | 26시간 |

- 모델이 만든 글만 저장한다. 규칙 폴백은 저장하지 않는다. 키를 나중에 넣었을 때
  폴백이 몇 시간씩 남아 화면이 계속 규칙 글로 보이는 일을 막는다.
- D1 바인딩이나 HTTP 자격 증명이 없는 곳(Vercel·로컬)에서는 조용히 꺼진다.
  캐시가 없다고 요청이 깨지지 않는다(`src/lib/llm/llmResultCache.ts`).
- 강제로 켜고 끄려면 `LLM_RESULT_CACHE_D1=on|off`.
- 지난 행은 저장할 때 2% 확률로 함께 지운다. 표가 계속 커지지 않는다.

## 5. 비용을 재는 법

Anthropic 콘솔의 Usage 화면에서 일별 입력·출력 토큰과 캐시 읽기 토큰을 본다.
`callClaudeMessages` 결과에 `inputTokens`·`outputTokens`·`cacheReadTokens`·`cacheCreationTokens` 가 담겨 오므로
라우트 로그에 남겨도 된다.

줄어드는 양을 어림하면 이렇다.

- 경량 경로로 옮긴 호출: 호출당 약 3분의 1
- 웹 심층 보고서 재시도·재열람: 입력 토큰의 0.1배(캐시 적중 시), 모델 호출 자체가 사라지는 경우도 있다
- 같은 사건을 여러 인스턴스가 다시 열 때: 호출 1회분이 통째로 사라진다

## 6. 더 줄이려면

- `ANTHROPIC_MODEL` 을 `claude-sonnet-5-5` 로 올리면 입력 $2·출력 $10 로 3분의 1이 더 준다.
  다만 글의 결이 달라질 수 있어 따로 확인하고 바꾸는 것이 맞다.
- `/api/claude/news-insight`, `/api/claude/why-matters` 는 아직 메모리 캐시만 둔다.
  인스턴스 사이 중복이 문제가 되면 같은 D1 캐시에 얹으면 된다.
