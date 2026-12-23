import type { PolymarketTopic } from "@/lib/polymarket/types";

/**
 * Kalshi 쪽 자료 모양.
 *
 * Polymarket과 나란히 놓고 보려고 필드 이름을 최대한 맞췄다. 다른 점은 셋이다.
 * - 확률 옆에 어떤 값으로 셈했는지(`priceBasis`)를 같이 남긴다. 호가 중간값과 마지막
 *   체결가는 다른 값이라, 화면에서 무엇을 읽은 숫자인지 흐려지면 안 된다.
 * - 24시간 변동은 받지 않는다. v2 응답에 없어서 지어내지 않고 null로 둔다.
 * - 마감 시각을 `closeTime`으로 따로 둔다. Kalshi는 「마감일」과 「정산 시점」이
 *   며칠 어긋나는 마켓이 있어 Polymarket의 `endDate`와 같은 칸에 섞지 않는다.
 */

/** 마켓에 붙은 보도 한 건 */
export type KalshiPressItem = {
  title: string;
  titleKo: string | null;
  source: string;
  url: string;
  /** ISO 8601 */
  at: string;
};

/** 마켓에 붙은 공식문서 한 건 */
export type KalshiDocItem = {
  title: string;
  titleKo: string | null;
  url: string;
  publishedAt: string;
  issuerId: string;
};

/**
 * 마켓 하나의 근거 — Polymarket과 같은 매칭 엔진을 쓴다.
 * 자료를 아예 못 읽었으면 null (0건과 구분한다).
 */
export type KalshiMarketEvidence = {
  news: number;
  official: number;
  total: number;
  press: KalshiPressItem[];
  docs: KalshiDocItem[];
  /** strict = 질문의 주체와 행위가 다 걸림, fallback = 같은 무대·주체까지 넓혀 셈 */
  match: "strict" | "fallback" | "none";
};

/** Kalshi 마켓 한 줄 (v2 `/events?with_nested_markets=true`의 markets[]) */
export type KalshiMarket = {
  ticker: string;
  eventTicker: string;
  seriesTicker: string | null;
  /** 사건 제목 — 「Will the Strait of Hormuz have zero transits again?」 */
  eventTitle: string;
  /** 마켓 제목. 사건 안의 한 칸이라 「Before Jan 1, 2027」 같은 조건이 붙는다 */
  question: string;
  /** 그 조건의 짧은 표기 (v2 `yes_sub_title`). 없으면 null */
  subtitle: string | null;
  topic: PolymarketTopic;
  category: string | null;
  /** 0~1 Yes 확률. bid/ask 중간값, 호가가 비면 마지막 체결가. 둘 다 없으면 null */
  probability: number | null;
  priceBasis: "mid" | "last" | null;
  yesBid: number | null;
  yesAsk: number | null;
  lastPrice: number | null;
  /** 24시간 거래대금(달러). 값이 없으면 null */
  volume24h: number | null;
  /** 미결제 약정(계약 수). 값이 없으면 null */
  openInterest: number | null;
  /** 마감 시각 ISO 8601 */
  closeTime: string | null;
  /** 마감까지 남은 날. 이미 지났으면 0 */
  daysToClose: number | null;
  /** Kalshi 사건 페이지 */
  url: string;
  /** 이 마켓에 붙은 속보·공식문서. 자료를 못 읽었으면 null */
  evidence?: KalshiMarketEvidence | null;
};

export type KalshiListPayload = {
  ok: boolean;
  fetchedAt: string;
  /** live = 방금 Kalshi에서 받음, cache = 10분 캐시, stale = 마지막으로 받아 둔 목록 */
  source: "live" | "cache" | "stale" | "error";
  markets: KalshiMarket[];
  counts: {
    /** 훑은 Kalshi 사건 수 */
    events: number;
    /** 그중 화면에 올릴 만한 마켓 수 */
    liveMarkets: number;
    /** 응답에 담은 수 */
    shown: number;
    /** Polymarket과 짝이 맞은 수 */
    matched: number;
    byTopic: Record<PolymarketTopic, number>;
  };
  notes: string[];
  error?: string;
};

/**
 * Polymarket ↔ Kalshi 같은 질문 짝.
 *
 * `spreadPp`는 %p(퍼센트 포인트)다. 0.215 − 0.065 = 0.15 → 15%p.
 * 비율끼리 빼면 0.15라 「15%」로 읽히기 쉬워서, 화면에도 서버에도 %p로만 적는다.
 */
export type KalshiSpreadMatch = {
  polymarketId: string;
  polymarketQuestion: string;
  polymarketEndDate: string | null;
  polymarketProbability: number;
  kalshiTicker: string;
  kalshiEventTicker: string;
  kalshiQuestion: string;
  kalshiSubtitle: string | null;
  kalshiCloseTime: string | null;
  kalshiProbability: number;
  /** (Polymarket − Kalshi) × 100, 소수 첫째 자리 */
  spreadPp: number;
  /** 이 짝을 계산한 두 스냅샷의 실제 수집 시각 (없으면 null) */
  polymarketAsOf?: string | null;
  kalshiAsOf?: string | null;
  url: string;
  /** 짝이 맞았다고 본 근거 — 화면 접힘/검증에 쓴다 */
  basis: {
    /** 질문 낱말 유사도 (0~1) */
    similarity: number;
    /** 두 마켓 마감 시각 차이(일) */
    deadlineGapDays: number;
  };
};

export type KalshiPayload = KalshiListPayload & {
  /** Polymarket 마켓 id → 짝 */
  matches: KalshiSpreadMatch[];
};

/** Kalshi 캔들이 알려 준 실제 체결 종가 한 점. 시각은 유닉스 초 */
export type KalshiHistoryPoint = {
  /** 캔들 종료 시각 (유닉스 초) */
  t: number;
  /** 그 캔들의 실제 체결 종가 (0~1 Yes 확률) */
  p: number;
};

export type KalshiHistoryInterval = "1d" | "1w" | "1m";

/**
 * Kalshi 공개 캔들 API(`/trade-api/v2/series/{series}/markets/{ticker}/candlesticks`)를
 * 읽어 만든 시계열 한 벌. 체결이 없어 종가가 없는 캔들은 점을 만들지 않는다.
 * 점이 2개 미만이면 `ok:false` — 스파크라인은 2점 이상일 때만 그린다.
 */
export type KalshiHistoryPayload = {
  ok: boolean;
  ticker: string;
  seriesTicker: string;
  interval: KalshiHistoryInterval;
  points: KalshiHistoryPoint[];
  pointCount: number;
  /** live = 방금 Kalshi에서 받음, cache = 10분 캐시, stale = 마지막으로 받아 둔 것 */
  source: "live" | "cache" | "stale" | "error";
  /** 실제로 상류에서 받아 둔 시각 — 요청 시각으로 덮지 않는다 */
  fetchedAt: string | null;
  notes: string[];
  error?: string;
};
