/**
 * 실제 라이브 응답에서 그대로 옮긴 표본 (2026-12-13 23:2x KST 캡처).
 *
 * 왜 파일로 두나: 단위 테스트가 «상상한 모양»이 아니라 Polymarket이 실제로 준 값을
 * 돌리게 하려는 것. 필드 이름·단위(주식 vs 달러·초 vs 밀리초)를 여기서 확인한다.
 */

/** gamma `/markets/7393476` — 이란 전 공역 폐쇄 (2026-12-15 마감) */
export const GAMMA_IRAN_AIRSPACE = {
  id: "7393476",
  question: "Iran full airspace closure by December 15, 2026?",
  conditionId: "0x59b9450bf0f4c029c4992f4ade12f5b2484264ba9ec9cd2407c63b04ced05106",
  slug: "iran-full-airspace-closure-by-december-15-2026",
  closed: false,
  active: true,
  outcomes: '["Yes", "No"]',
  outcomePrices: '["0.296", "0.704"]',
  clobTokenIds:
    '["60334728322755728651948753466407142412171531973247759248865420413821215288990", "60730745928797065185120835367538680192781544605174726191127542798507314723678"]',
  oneDayPriceChange: -0.1495,
  lastTradePrice: 0.3,
  volume24hr: 356542.852215,
  liquidityNum: 37493.17607,
  endDate: "2026-12-16T04:59:00Z",
} as const;

/** 같은 사건(event) 응답의 이 마켓 행 — outcomePrices가 캡처 시점에 이미 달랐다 */
export const GAMMA_EVENT_IRAN_AIRSPACE_ROW = {
  id: "7393476",
  question: "Iran full airspace closure by December 15, 2026?",
  conditionId: "0x59b9450bf0f4c029c4992f4ade12f5b2484264ba9ec9cd2407c63b04ced05106",
  outcomePrices: '["0.296", "0.704"]',
  oneDayPriceChange: -0.1495,
  lastTradePrice: 0.3,
  volume24hr: 356542.852215,
  closed: false,
  active: true,
  endDate: "2026-12-16T04:59:00Z",
} as const;

/** data-api `/v2/trades?condition=0x59b9…&filter_type=CASH&filter_amount=5000` */
export const TRADE_WHALE_NO_BUY = {
  proxy_wallet: "0x60a92c8620846d81f5ea17b0564e0d4b7c545a71",
  side: "BUY",
  token_id: "60730745928797065185120835367538680192781544605174726191127542798507314723678",
  condition_id: "0x59b9450bf0f4c029c4992f4ade12f5b2484264ba9ec9cd2407c63b04ced05106",
  size: 10913.51088,
  price: 0.8979695077,
  timestamp: 1796086190,
  title: "Iran full airspace closure by December 15, 2026?",
  slug: "iran-full-airspace-closure-by-december-15-2026",
  event_slug: "iran-full-airspace-closure-byptptpt-20260625195253028",
  outcome: "No",
  outcome_index: 1,
  name: "paddaa",
  pseudonym: "Fearful-Congress",
  transaction_hash: "0x5c841199bd5ea7a18d2ffa18e10a89e5d0eff31b276d449926556e363b71ce3e",
} as const;

/** data-api `/v2/trades` — 평범한 소액 체결 (같은 마켓) */
export const TRADE_SMALL_NO_BUY = {
  proxy_wallet: "0x610a655f41367b853e7832ad85b6c738449b0ef7",
  side: "BUY",
  token_id: "60730745928797065185120835367538680192781544605174726191127542798507314723678",
  condition_id: "0x59b9450bf0f4c029c4992f4ade12f5b2484264ba9ec9cd2407c63b04ced05106",
  size: 5.007053,
  price: 0.7089998848,
  timestamp: 1797171640,
  outcome: "No",
  outcome_index: 1,
  name: "",
  pseudonym: "",
} as const;

/** data-api `/v2/activity?user=0x610a…` — 같은 체결의 activity 행. `usdc_size`가 size×price와 같다 */
export const ACTIVITY_SAME_TRADE = {
  type: "TRADE",
  timestamp: 1797171640,
  side: "BUY",
  outcome: "No",
  size: 5.007053,
  usdc_size: 3.55,
  price: 0.7089998848,
  condition_id: "0x59b9450bf0f4c029c4992f4ade12f5b2484264ba9ec9cd2407c63b04ced05106",
  title: "Iran full airspace closure by December 15, 2026?",
} as const;

/** 공식문서 표본 — 같은 마켓에 실제로 붙어 있던 세 건 (2026-12-13, irna) */
export const OFFICIAL_DOCS_IRAN = [
  {
    title: "IRGC downs 59th US MQ-9 drone over southern Iran",
    titleKo: "IRGC, 이란 남부 상공에서 59번째 미국 MQ-9 드론 격추",
    summary: "",
    summaryKo: "",
    url: "https://en.irna.ir/news/86348210/IRGC-downs-59th-US-MQ-9-drone-over-southern-Iran",
    publishedAt: "2026-12-13",
    issuerId: "ir",
  },
  {
    title: "New book on US-Israeli war crimes against Iran released in France",
    titleKo: "이란에 대한 미국-이스라엘의 전쟁범죄를 다룬 새 책이 프랑스에서 출간됐다.",
    summary: "",
    summaryKo: "",
    url: "https://en.irna.ir/news/86348331/New-book-on-US-Israeli-war-crimes-against-Iran-released-in-France",
    publishedAt: "2026-12-13",
    issuerId: "ir",
  },
  {
    title: "On UNICEF anniversary, Iran says Minab massacre must never be forgotten",
    titleKo: "유니세프 기념일을 맞아 이란은 미나브 학살을 절대 잊어서는 안 된다고 말했습니다.",
    summary: "",
    summaryKo: "",
    url: "https://en.irna.ir/news/86347330/On-UNICEF-anniversary-Iran-says-Minab-massacre-must-never-be",
    publishedAt: "2026-12-13",
    issuerId: "ir",
  },
] as const;

/** 같은 시각 live 뉴스 스트림 표본 (2026-12-12 캡처, middle-east) */
export const NEWS_IRAN_RELATED = [
  {
    title: "Trump weighs additional strikes as Iran war passes 9-month mark",
    titleKo: "트럼프, 이란 전쟁 9개월 지나자 추가 공격 고려",
    theater: "middle-east",
    source: "NewsNation",
    pubDate: "Sat, 12 Dec 2026 03:16:13 GMT",
  },
  {
    title: "Iran says Strait of Hormuz closure remains on the table",
    titleKo: "이란, 호르무즈 해협 폐쇄 카드 여전히 유효하다고 밝혀",
    theater: "middle-east",
    source: "Reuters",
    pubDate: "Sat, 12 Dec 2026 02:40:00 GMT",
  },
  {
    title: "Al Hilal held as Cristiano Ronaldo's Al Nassr handed chance to close gap in Saudi Pro League title race",
    titleKo: "크리스티아누 호날두의 알 나스르가 사우디 프로리그 타이틀 경쟁에서 격차를 좁힐 수 있는 기회를 제공한 알 힐랄",
    theater: "middle-east",
    source: "The National",
    pubDate: "Sat, 12 Dec 2026 03:56:40 GMT",
  },
] as const;
