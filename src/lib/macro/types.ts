/**
 * 매크로 신호 — 화면과 API가 같이 쓰는 모양.
 *
 * 세 갈래다. 연준 금리 경로(폴리마켓 확률), 미국 장단기 금리차(FRED CSV), 사안별 원자재 반응
 * (기존 `/api/stock-tickers` 시세). 셋 다 받은 값만 싣고, 못 받으면 빈 상태로 남긴다.
 */

/** 한 회의에서 시장이 매긴 결과 하나 */
export type RatePathOutcome = {
  /** 시장이 쓴 결과 이름 그대로 ("25 bps increase", "No change") */
  label: string;
  /** 기준금리 변화(bp). "50+ bps"는 50으로 둔다 */
  bps: number;
  /** 정규화한 확률 0~1 — 한 회의 결과 확률 합을 1로 맞춘 값 */
  probability: number;
  /** 원본 Yes 가격 0~1 (정규화 전) */
  rawProbability: number;
  /** 그 결과의 질문 전문 — 툴팁에 그대로 쓴다 */
  question: string;
};

/** 다가오는 FOMC 한 번 */
export type RatePathWindow = {
  /** 결정일 YYYY-MM-DD (미 동부 날짜). 못 읽었으면 slug */
  id: string;
  slug: string;
  title: string;
  url: string;
  /** 결정일 YYYY-MM-DD — 시장 마감 시각을 동부 시간으로 옮긴 값 */
  decisionDate: string | null;
  /** 시장이 알려 준 마감 ISO 8601 */
  resolvesAt: string | null;
  /** bp 오름차순 */
  outcomes: RatePathOutcome[];
  /** 정규화 전 확률 합 — 1에서 얼마나 벗어났는지 드러낸다 */
  rawProbabilitySum: number;
  /** 확률 가중 기대 변화(bp). 예: +19.7 */
  expectedBps: number;
  /** 정규화 확률 누적이 50%를 넘는 첫 결과의 bp */
  medianBps: number;
  volume24h: number | null;
};

export type RatePathSource = "gamma" | "cache" | "stale" | "empty";

export type RatePathFeed = {
  ok: boolean;
  source: RatePathSource;
  notes: string[];
  /** 결정일 가까운 순 */
  windows: RatePathWindow[];
  /** 오늘 기준 정책금리 상단(FRED DFEDTARU) — 못 받으면 null */
  anchor: { rate: number; date: string } | null;
};

/** FRED T10Y2Y(10년물 - 2년물) 최신 관측과 상태 */
export type YieldSpreadSignal = {
  ok: true;
  seriesId: string;
  /** 최신 관측 %p (0.17 = +0.17%p) */
  valuePercent: number;
  /** 최신 관측 bp (17) */
  valueBps: number;
  date: string;
  previousPercent: number | null;
  previousDate: string | null;
  changeBps: number | null;
  /** 0 미만이면 역전, 0 이상이면 정상 */
  status: "inverted" | "normal";
  /** 전체 이력에서 마지막으로 0 아래였던 날. 이력에 없으면 null */
  lastInversionDate: string | null;
  /** 오래된 → 최신 관측 (스파크라인용) */
  history: Array<{ date: string; value: number }>;
  /** 마지막 정상 응답을 다시 쓴 경우 true */
  stale: boolean;
};

export type YieldSpreadFailure = {
  ok: false;
  reason: string;
  stale: boolean;
};

/** 사안 하나에 붙는 원자재 시세 칩 */
export type CommodityChip = {  theme: CommodityThemeId;
  symbol: string;
  /** 화면 이름 (브렌트유 · Wheat) */
  label: { ko: string; en: string };
  price: number | null;
  /** 전일 대비 % */
  changePercent: number;
  /** 관측일 YYYY-MM-DD (FRED 등 일간 소스일 때) */
  asOf: string | null;
};

export type CommodityThemeId = "middle-east" | "russia-ukraine" | "china-trade" | "europe-energy";

/** `/api/stock-tickers`가 받아 둔 시세 한 줄에서 원자재에 필요한 칸만 */
export type CommodityQuote = {
  symbol: string;
  price: number | null;
  changePercent: number | null;
  asOf: string | null;
};

export type CommodityFeed = {
  ok: boolean;
  /** 사안별로 묶은 칩. 시세가 없는 사안은 아예 빠진다 */
  groups: Array<{
    theme: CommodityThemeId;
    label: { ko: string; en: string };
    chips: CommodityChip[];
  }>;
  notes: string[];
};

export type MacroSignalsPayload = {
  ok: boolean;
  fetchedAt: string;
  ratePath: RatePathFeed;
  spread: YieldSpreadSignal | YieldSpreadFailure;
  /** 원자재는 시세만 싣고, 사안별 묶기는 화면이 지금 목록에 맞춰 한다 */
  commodities: { ok: boolean; quotes: CommodityQuote[]; notes: string[] };
};
