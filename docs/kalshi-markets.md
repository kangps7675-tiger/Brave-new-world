# Kalshi 연동 — Polymarket과 같은 질문의 두 시장 비교

> **상태:** 구현됨 (2026-12-16). API 키 없이 공개 엔드포인트만 쓴다.
> **코드:** `src/lib/kalshi/*` · `src/app/api/kalshi/route.ts` · `src/components/globe/kalshi/*` · `src/lib/markets/futuresLink.ts`
> **화면:** 상단 「예측 시장」 팝오버의 원천 칸 — 폴리마켓 / 칼시 / 괴리

## 무엇을 하는가

Kalshi의 지정학·거시 마켓을 Polymarket 옆에 놓고, 같은 질문을 두 시장이 다르게 값 매길 때 그 차이를 %p로 보여 준다.
마켓마다 속보·공식문서 근거를 따로 세고, 관계있는 선물(WTI·브렌트·VIX·금·달러지수)의 전일 대비 등락을 옆에 붙인다.
매매를 권하지 않는다. 주문·지갑·서명 경로는 없다.

## 어디서 받아 오나

| 쓰임 | 엔드포인트 | 비고 |
|------|-----------|------|
| 무엇을 볼지 | `GET /v1/search/series?query=&category=Politics&limit=50` | 갈래별로 거래가 많은 사건. 열린 사건이 8천 개가 넘고 v2 목록은 거래대금 순이 아니라서 이 길로 좁힌다 |
| 숫자 | `GET /trade-api/v2/events?tickers=…&with_nested_markets=true` | 화면에 적히는 호가·거래량·마감은 전부 이 응답에서만 나온다 |

- 요청 한도가 세게 걸려 있다(응답 헤더 `x-ratelimit-cost: 50`, 한도 600). 한 번 새로 받을 때 요청 6개 남짓만 쓰고, 10분 메모리 캐시를 둔다.
- 실패하면 마지막으로 받아 둔 사건을 `stale`로 내보낸다. 이 모듈이 죽어도 Polymarket 목록은 그대로 뜬다.

## 거르는 기준

- 갈래로 뺀다: 스포츠·연예·일기예보·보건·크립토·과학기술·AI·소셜.
- 사건 코드로 뺀다: `KXSTATELEG*`, `KXDPRESPRIMARY-*`, `KXPRESSTATE*`, `KXMAYOR*` 등 미국 주·카운티 선거(6천 건이 넘는다).
- 남은 것 중 지정학(나라·수장·해협·국제기구·경제안보 자리) 또는 거시(금리·물가·고용·관세·원자재)와 닿는 말이 실제로 있어야 올린다. 말이 하나도 없으면 올리지 않는다.

## 확률 읽는 법

1. 매수·매도 호가가 둘 다 있으면 중간값 (`priceBasis: "mid"`).
2. 호가가 비어 있으면 마지막 체결가 (`"last"`).
3. 둘 다 없으면 `null`. 0%로 채우지 않고 화면에는 「—」로 남는다.

24시간 변동은 v2가 주지 않아 적지 않는다. 대신 24시간 거래대금과 마감을 적는다.

## 짝 맞추기 (Polymarket ↔ Kalshi)

`src/lib/kalshi/match.ts`. 세 조건을 모두 통과할 때만 짝을 맺는다.

1. **마감이 같다** — 두 마켓의 마감 차이 12일 이내. 「12월 31일까지」와 「3월 1일 전」은 다른 질문이다.
2. **낱말이 겹친다** — 어순·복수·나라 형용사(iranian→iran)만 다듬은 뒤 Dice 유사도 0.6 이상. 사건 제목과 마켓 제목 중 높은 쪽을 쓴다(칼시 마켓 제목에 조건 설명이 길게 붙는 경우가 있다).
3. **주체·숫자·부정이 어긋나지 않는다** — 이란과 러시아, 73달러와 81달러는 붙이지 않는다.

Kalshi 마켓 하나에는 Polymarket 마켓 하나만 붙는다. 짝이 없으면 각자 목록에 남는다.
**틀린 짝은 없는 괴리를 만들어 내므로, 못 찾는 쪽을 기본으로 둔다.**

## 근거 (속보·공식문서)

Polymarket 보고서 창과 같은 엔진을 쓴다 — 같은 뉴스 묶음(`loadEvidenceContext`), 같은 매칭 함수(`matchMarketSignal`·`officialDocsFor`).
다른 것은 질문에서 핵심어를 뽑는 재료뿐이다. Polymarket은 사건 태그를 주지만 Kalshi는 주지 않아 질문·사건 제목·부제·갈래를 쓴다.

- 0건이면 0건이라고 적는다.
- 뉴스·문서 표를 아예 못 읽었으면 `evidence: null`이고 화면에는 「근거 못 받음」이다. 0건과 섞지 않는다.

## 선물 (WTI·브렌트·VIX·금·달러지수)

`src/lib/markets/futuresLink.ts`. 이미 돌고 있는 `/api/stock-tickers`(Yahoo·CME) 값을 그대로 쓴다.

- 유가·호르무즈·수에즈·이란·이스라엘 → 브렌트, WTI
- 확전·군사 행동·대만·제재 → VIX
- 연준·물가·관세·달러 → 달러지수, 금

한 줄에 두 개까지. 등락 값을 모르는 심볼은 붙이지 않는다.

## 테스트

    npx vitest run src/lib/kalshi src/lib/markets/futuresLink.test.ts src/components/globe/kalshi

- `filter.test.ts` — 갈래·사건 코드 거르기, 사안어 판정
- `parse.test.ts` — 호가 중간값·마지막 체결가·null, 대표 마켓 고르기, 목록 정렬
- `match.test.ts` — 유사도, 주체·숫자·부정 가드, %p 셈, 1:1 짝
- `evidence.test.ts` — 마켓별 근거(0건과 못 읽음 구분)
- `client.test.ts` — 사건 고르기, 실패해도 예외 없이 error
- `futuresLink.test.ts` — 사안→선물 매핑, 값 없는 심볼 제외
