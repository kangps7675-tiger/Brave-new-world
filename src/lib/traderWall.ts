/**
 * 「3 트레이더창」 풀스크린 트레이딩 월의 순수 계산 — React·네트워크 없음.
 *
 * 화면(2026-12-27 필성 지시)은 좌측 1줄 속보 · 중앙 4분할 차트월 + S&P 500 히트맵 ·
 * 우측 주요 뉴스·폴리마켓·관심종목 · 하단 원문 패널 · 상단 FLASH 배너와 LIVE 방송 스위치다.
 *
 * 지키는 것
 *  - 숫자는 기존 `/api/stock-tickers`·`/api/stock-tickers/history`가 준 값만 쓴다. 심볼이 없으면
 *    대체 심볼을 쓰되 그 사실을 행에 적고, 대체도 없으면 「데이터 없음」으로 비운다.
 *  - 히트맵 타일 크기는 `TraderHeatmap`이 실제 시가총액(Yahoo quote marketCap)에 비례한
 *    squarified treemap으로 배치한다(`traderTreemap.ts`). 시총을 못 가져온 종목은 면적 비례에서
 *    빼고 「시총 미확인」 별도 구역에 두며, 하나도 없으면 종목 수 기준 같은 크기로 그린다.
 *  - 색은 상승 초록 · 하락 빨강 고정(글로벌 트레이딩 월 관례). 값이 없으면 중립 회색 + 「—」.
 *  - 매수·매도·추천 문구를 만들지 않는다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { ChartTimeframeKey } from "@/lib/chartRanges";
import type { StockTickerItem } from "@/lib/stockTickers";
import { formatTickerPrice, tickerDisplayName } from "@/lib/stockTickers";
import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";
import type { EconomyNewsGenre } from "@/lib/news/economyGenres";
import type { MarketMacroCategory, MarketMacroEntry } from "@/lib/news/marketMacroNews";
import { marketMacroCategoryLabel } from "@/lib/news/marketMacroNews";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { shouldOpenBreakingFlash } from "@/lib/news/breakingFlash";
import { isMajorBreakingFlashHero } from "@/lib/news/majorBreakingFlash";
import { isTraderFinanceFlash } from "@/lib/traderFinanceFlash";
import {
  buildTraderMacroFlashHeroes,
  isTraderMacroUrgentFlash,
  traderFlashDedupeKey,
} from "@/lib/traderMacroFlash";
import { bannerSeverity } from "@/lib/bannerSeverity";
import { classifyHardCatalyst } from "@/lib/liveDesk/inboxEligibility";
import { newsItemMatchText } from "@/lib/news/matchText";
import { linkNewsToMarkets } from "@/lib/polymarket/newsLinks";
import { officialSiteFromUrl } from "@/lib/officialSites";
import { relativeTime } from "@/lib/polymarket/spikeTrigger";

/* ── 갱신 주기 (클라이언트 폴링) ─────────────────────────────── */

/** 클라이언트 자동 폴링 주기. 서버 캐시(/api/stock-tickers CDN 5분·메모리 12분, 1D 이력 3분)보다
 *  짧게 두어 캐시가 풀리는 대로 다시 받는다. 30초면 분당 2회로 기존 한도(stock 40/min)에 여유가 크다. */
export const TRADER_WALL_POLL_MS = 30_000;

/** 차트 이력 기간 — 장중 15분 봉 1일. */
export const TRADER_WALL_HISTORY_TIMEFRAME: ChartTimeframeKey = "1D";

/** 화면에 적는 갱신 주기 문구 */
export const TRADER_WALL_POLL_LABEL = { ko: "자동 30초", en: "auto 30s" } as const;

/* ── 차트월 구성 ──────────────────────────────────────────────── */

export type TraderWallGroupId = "core" | "global";

export type TraderWallGroupDef = {
  id: TraderWallGroupId;
  labelKo: string;
  labelEn: string;
};

export const TRADER_WALL_GROUPS: readonly TraderWallGroupDef[] = [
  { id: "core", labelKo: "핵심 12칸", labelEn: "Core 12" },
  { id: "global", labelKo: "글로벌 지수", labelEn: "Global indices" },
];

export type TraderWallChartRow = {
  id: string;
  labelKo: string;
  labelEn: string;
  /** 시세·이력 심볼. null이면 기존 API에 없는 심볼이라 데이터 없음으로 그린다 */
  symbol: string | null;
  /** 다른 심볼로 대체한 행에 붙이는 짧은 표시 (예: SOX → SMH) */
  substituteKo?: string;
  substituteEn?: string;
  /** 금리처럼 값 자체가 %인 지표 */
  unit?: "%";
  noteKo?: string;
  noteEn?: string;
};

export type TraderWallPanel = {
  id: string;
  titleKo: string;
  titleEn: string;
  rows: readonly TraderWallChartRow[];
};

export const TRADER_WALL_CORE_PANELS: readonly TraderWallPanel[] = [
  {
    id: "indices",
    titleKo: "지수 · 변동성",
    titleEn: "Indices · volatility",
    rows: [
      {
        id: "nasdaq100",
        labelKo: "나스닥100",
        labelEn: "Nasdaq 100",
        symbol: "NQ=F",
        substituteKo: "선물 NQ=F",
        substituteEn: "futures NQ=F",
        noteKo: "Yahoo 나스닥100 선물(NQ=F) 기준입니다",
        noteEn: "Yahoo Nasdaq 100 futures (NQ=F)",
      },
      {
        id: "sox",
        labelKo: "SOX",
        labelEn: "SOX",
        symbol: "^SOX",
        noteKo: "필라델피아 반도체지수(^SOX) · Yahoo 시세",
        noteEn: "PHLX Semiconductor Index (^SOX) · Yahoo quotes",
      },
      { id: "vix", labelKo: "VIX", labelEn: "VIX", symbol: "^VIX" },
    ],
  },
  {
    id: "macro",
    titleKo: "달러 · 금 · 원유",
    titleEn: "Dollar · Gold · Crude",
    rows: [
      { id: "dxy", labelKo: "달러(DXY)", labelEn: "Dollar (DXY)", symbol: "DX-Y.NYB" },
      { id: "gold", labelKo: "골드", labelEn: "Gold", symbol: "GC=F" },
      { id: "wti", labelKo: "WTI", labelEn: "WTI", symbol: "CL=F" },
      { id: "brent", labelKo: "브렌트", labelEn: "Brent", symbol: "BZ=F" },
    ],
  },
  {
    id: "rates",
    titleKo: "미 국채 금리",
    titleEn: "US Treasury yields",
    rows: [
      { id: "us10y", labelKo: "미 10년", labelEn: "US 10Y", symbol: "^TNX", unit: "%" },
      {
        id: "us2y",
        labelKo: "미 2년",
        labelEn: "US 2Y",
        symbol: "2YY=F",
        unit: "%",
        substituteKo: "선물 2YY",
        substituteEn: "futures 2YY",
        noteKo: "CBOT 2년 금리 선물(2YY=F) 기준입니다 — 현물 국채 금리와 몇 bp 다를 수 있습니다",
        noteEn: "CBOT 2-year yield futures (2YY=F) — may differ from the cash Treasury yield by a few bp",
      },
      { id: "us5y", labelKo: "미 5년", labelEn: "US 5Y", symbol: "^FVX", unit: "%" },
    ],
  },
  {
    id: "crypto",
    titleKo: "암호화폐",
    titleEn: "Crypto",
    rows: [
      { id: "btc", labelKo: "비트코인", labelEn: "Bitcoin", symbol: "BTC-USD" },
      { id: "eth", labelKo: "이더리움", labelEn: "Ethereum", symbol: "ETH-USD" },
    ],
  },
];

export const TRADER_WALL_GLOBAL_PANELS: readonly TraderWallPanel[] = [
  {
    id: "us",
    titleKo: "미국",
    titleEn: "United States",
    rows: [
      { id: "gspc", labelKo: "S&P 500", labelEn: "S&P 500", symbol: "^GSPC" },
      { id: "ixic", labelKo: "나스닥", labelEn: "Nasdaq", symbol: "^IXIC" },
      { id: "dji", labelKo: "다우", labelEn: "Dow", symbol: "^DJI" },
    ],
  },
  {
    id: "asia",
    titleKo: "아시아",
    titleEn: "Asia",
    rows: [
      { id: "ks11", labelKo: "코스피", labelEn: "KOSPI", symbol: "^KS11" },
      { id: "n225", labelKo: "닛케이 225", labelEn: "Nikkei 225", symbol: "^N225" },
      { id: "twii", labelKo: "대만 가권", labelEn: "Taiwan weighted", symbol: "^TWII" },
    ],
  },
  {
    id: "china-europe",
    titleKo: "중국 · 유럽",
    titleEn: "China · Europe",
    rows: [
      { id: "sse", labelKo: "상하이종합", labelEn: "Shanghai composite", symbol: "000001.SS" },
      { id: "stoxx50", labelKo: "유로스톡스50", labelEn: "Euro Stoxx 50", symbol: "^STOXX50E" },
      { id: "dax", labelKo: "DAX", labelEn: "DAX", symbol: "^GDAXI" },
      { id: "ftse", labelKo: "FTSE 100", labelEn: "FTSE 100", symbol: "^FTSE" },
    ],
  },
  {
    id: "us-futures",
    titleKo: "미국 선물",
    titleEn: "US futures",
    rows: [
      { id: "es", labelKo: "S&P 500 선물", labelEn: "S&P 500 futures", symbol: "ES=F" },
      { id: "nq", labelKo: "나스닥100 선물", labelEn: "Nasdaq 100 futures", symbol: "NQ=F" },
      { id: "ym", labelKo: "다우 선물", labelEn: "Dow futures", symbol: "YM=F" },
      { id: "rty", labelKo: "러셀 2000 선물", labelEn: "Russell 2000 futures", symbol: "RTY=F" },
    ],
  },
];

export function traderWallPanels(group: TraderWallGroupId): readonly TraderWallPanel[] {
  return group === "global" ? TRADER_WALL_GLOBAL_PANELS : TRADER_WALL_CORE_PANELS;
}

/** 그 묶음의 차트가 필요로 하는 심볼 목록(중복 제거, null 제외) */
export function traderWallHistorySymbols(group: TraderWallGroupId): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const panel of traderWallPanels(group)) {
    for (const row of panel.rows) {
      if (!row.symbol || seen.has(row.symbol)) continue;
      seen.add(row.symbol);
      out.push(row.symbol);
    }
  }
  return out;
}

/* ── 히어로 바로 아래 「선물 · 옵션 · 중국주식」 호가창 (2026-12-28 필성) ──────────────────
 *
 * 3키 트레이딩 월의 히어로 차트 월(`TraderWallCharts`)과 **같은 봉 타일**을 그대로 쓴다.
 * 그래서 행 모양도 `TraderWallChartRow` 그대로다. 심볼은 전부 기존 `/api/stock-tickers`의
 * 무료 시세 목록(STOCK_TICKER_SYMBOLS)과 `/api/stock-tickers/history?timeframe=1D`가 답하는 심볼만 쓴다.
 * 값이 없으면 타일이 「미확인」·「—」로 두고 숫자를 지어내지 않는다.
 * 개별 옵션 체인(행사가·만기·콜/풋 호가)은 무료 시세에 없어 담지 않았다 — 변동성·꼬리위험 지수만.
 */

export const TRADER_WALL_MARKET_PANELS: readonly TraderWallPanel[] = [
  {
    id: "futures",
    titleKo: "선물",
    titleEn: "Futures",
    rows: [
      { id: "fut-es", labelKo: "S&P 500 선물", labelEn: "S&P 500 futures", symbol: "ES=F" },
      { id: "fut-nq", labelKo: "나스닥100 선물", labelEn: "Nasdaq 100 futures", symbol: "NQ=F" },
      { id: "fut-ym", labelKo: "다우 선물", labelEn: "Dow futures", symbol: "YM=F" },
      { id: "fut-rty", labelKo: "러셀 2000 선물", labelEn: "Russell 2000 futures", symbol: "RTY=F" },
      { id: "fut-cl", labelKo: "WTI 원유", labelEn: "WTI crude", symbol: "CL=F" },
      { id: "fut-bz", labelKo: "브렌트유", labelEn: "Brent crude", symbol: "BZ=F" },
      { id: "fut-ng", labelKo: "천연가스", labelEn: "Natural gas", symbol: "NG=F" },
      { id: "fut-ho", labelKo: "난방유", labelEn: "Heating oil", symbol: "HO=F" },
      { id: "fut-rb", labelKo: "가솔린 RBOB", labelEn: "Gasoline RBOB", symbol: "RB=F" },
      { id: "fut-gc", labelKo: "금 선물", labelEn: "Gold futures", symbol: "GC=F" },
      { id: "fut-si", labelKo: "은 선물", labelEn: "Silver futures", symbol: "SI=F" },
      { id: "fut-hg", labelKo: "구리 선물", labelEn: "Copper futures", symbol: "HG=F" },
      { id: "fut-pl", labelKo: "백금 선물", labelEn: "Platinum futures", symbol: "PL=F" },
      { id: "fut-pa", labelKo: "팔라듐 선물", labelEn: "Palladium futures", symbol: "PA=F" },
      { id: "fut-zw", labelKo: "밀 선물", labelEn: "Wheat futures", symbol: "ZW=F" },
      { id: "fut-zc", labelKo: "옥수수 선물", labelEn: "Corn futures", symbol: "ZC=F" },
      { id: "fut-zs", labelKo: "대두 선물", labelEn: "Soybean futures", symbol: "ZS=F" },
      { id: "fut-zb", labelKo: "미 국채 30년 선물", labelEn: "US 30Y Treasury futures", symbol: "ZB=F" },
      { id: "fut-zn", labelKo: "미 국채 10년 선물", labelEn: "US 10Y Treasury futures", symbol: "ZN=F" },
    ],
  },
  {
    id: "options",
    titleKo: "옵션 · 변동성",
    titleEn: "Options · volatility",
    rows: [
      { id: "opt-vix", labelKo: "VIX", labelEn: "VIX", symbol: "^VIX" },
      { id: "opt-vxn", labelKo: "VXN 나스닥 변동성", labelEn: "VXN · Nasdaq volatility", symbol: "^VXN" },
      { id: "opt-ovx", labelKo: "OVX 원유 변동성", labelEn: "OVX · Crude volatility", symbol: "^OVX" },
      { id: "opt-gvz", labelKo: "GVZ 금 변동성", labelEn: "GVZ · Gold volatility", symbol: "^GVZ" },
      { id: "opt-skew", labelKo: "SKEW 꼬리위험", labelEn: "SKEW · tail risk", symbol: "^SKEW" },
      { id: "opt-vix3m", labelKo: "VIX3M 3개월", labelEn: "VIX3M · 3-month", symbol: "^VIX3M" },
    ],
  },
  {
    id: "china",
    titleKo: "중국주식",
    titleEn: "China stocks",
    rows: [
      { id: "cn-sse", labelKo: "상하이종합", labelEn: "Shanghai composite", symbol: "000001.SS" },
      { id: "cn-hsi", labelKo: "항셍지수", labelEn: "Hang Seng", symbol: "^HSI" },
      { id: "cn-fxi", labelKo: "중국 대형주 ETF", labelEn: "China large-cap ETF", symbol: "FXI" },
      { id: "cn-baba", labelKo: "알리바바", labelEn: "Alibaba", symbol: "BABA" },
      { id: "cn-tencent", labelKo: "텐센트", labelEn: "Tencent", symbol: "0700.HK" },
      { id: "cn-smic", labelKo: "SMIC", labelEn: "SMIC", symbol: "0981.HK" },
      { id: "cn-byd", labelKo: "비야디", labelEn: "BYD", symbol: "1211.HK" },
      { id: "cn-cnooc", labelKo: "CNOOC", labelEn: "CNOOC", symbol: "0883.HK" },
      { id: "cn-bidu", labelKo: "바이두", labelEn: "Baidu", symbol: "BIDU" },
    ],
  },
];

/** 히어로 아래 호가창 타일의 심볼 목록(중복 제거) — 15분 봉 이력 수집이 이 목록을 본다 */
export function traderMarketWallSymbols(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const panel of TRADER_WALL_MARKET_PANELS) {
    for (const row of panel.rows) {
      if (!row.symbol || seen.has(row.symbol)) continue;
      seen.add(row.symbol);
      out.push(row.symbol);
    }
  }
  return out;
}

/* ── 아래 호가창 15분 봉 이력 예산 ─────────────────────────────────────────
 * `/api/stock-tickers/history`는 IP당 60건/분 제한(`RATE_PRESETS.stockHistory`)이고,
 * 히어로 차트 월이 이미 30초마다 12~14건(분당 24~28건)을 쓴다.
 * 그래서 아래 호가창은 한 번에 34건을 몰아 받지 않고 틱마다 예산만큼만 나눠 받는다:
 *  - 첫 틱 14건 → 그 뒤 30초 틱마다 8건(분당 16건) → 히어로와 합쳐도 분당 40~44건 < 60건.
 *  - 서버 캐시(1D 이력 3분)가 신선한 동안은 다시 받지 않고, 실패한 심볼은 1분 뒤에 다시 본다.
 *  - 히어로 차트 월이 이미 받는 심볼(현재 묶음)은 호출부에서 빼고 넘긴다.
 */

export const TRADER_MARKET_HISTORY_TTL_MS = 3 * 60_000;
export const TRADER_MARKET_HISTORY_FAIL_TTL_MS = 60_000;
export const TRADER_MARKET_HISTORY_INITIAL_BATCH = 14;
export const TRADER_MARKET_HISTORY_PER_TICK = 8;

export type TraderMarketHistoryCacheRow = {
  /** 마지막으로 받아 본 시각(epoch ms) */
  at: number;
  status: "loading" | "ready" | "failed";
};

/** 다음 틱에 15분 봉을 받아야 할 심볼 — 없는 것 · 묵은 것 · 실패한 것을 오래된 순으로 최대 budget개 */
export function pickTraderMarketHistoryDue(
  cache: ReadonlyMap<string, TraderMarketHistoryCacheRow>,
  symbols: readonly string[],
  now: number,
  budget: number,
): string[] {
  if (budget <= 0) return [];
  const due: Array<{ symbol: string; at: number }> = [];
  for (const symbol of symbols) {
    const hit = cache.get(symbol);
    if (!hit) {
      due.push({ symbol, at: 0 });
      continue;
    }
    const ttl = hit.status === "failed" ? TRADER_MARKET_HISTORY_FAIL_TTL_MS : TRADER_MARKET_HISTORY_TTL_MS;
    if (now - hit.at >= ttl) due.push({ symbol, at: hit.at });
  }
  due.sort((a, b) => a.at - b.at);
  return due.slice(0, budget).map((row) => row.symbol);
}

/* ── 좌측 핵심 종목 미니 카드 ─────────────────────────────────── */

export const TRADER_WALL_MINI_TICKERS: readonly string[] = [
  "005930.KS",
  "000660.KS",
  "TSM",
  "NVDA",
  "LMT",
  "XOM",
  "BTC-USD",
  "^GSPC",
];

/* ── S&P 500 / 섹터 히트맵 ───────────────────────────────────── */

export type TraderWallHeatmapSector = {
  id: string;
  labelKo: string;
  labelEn: string;
  symbols: readonly string[];
};

/**
 * 기존 `STOCK_TICKER_SYMBOLS`에 실제로 있는 미국 상장 종목만 묶는다.
 * S&P 500 전 종목이 아니라 기존 시세 API가 주는 주요 미국 종목이다(화면 하단에 그대로 적는다).
 */
export const TRADER_WALL_HEATMAP_SECTORS: readonly TraderWallHeatmapSector[] = [
  {
    id: "big-tech",
    labelKo: "빅테크 · 소프트웨어",
    labelEn: "Big tech · software",
    symbols: ["AAPL", "MSFT", "GOOGL", "AMZN", "META", "BABA", "BIDU", "PLTR", "CRWD", "PANW"],
  },
  {
    id: "semis",
    labelKo: "반도체",
    labelEn: "Semiconductors",
    symbols: ["NVDA", "TSM", "ASML", "INTC", "AMAT", "LRCX", "KLAC"],
  },
  {
    id: "defense",
    labelKo: "방산 · 우주",
    labelEn: "Defense · space",
    symbols: ["LMT", "RTX", "NOC", "GD", "LHX", "AVAV", "KTOS", "RKLB", "BA", "HII"],
  },
  {
    id: "power",
    labelKo: "전력 · 인프라",
    labelEn: "Power · infrastructure",
    symbols: ["CEG", "VST", "SMR", "BWXT", "GEV", "ETN", "PWR", "VRT"],
  },
  {
    id: "energy",
    labelKo: "에너지",
    labelEn: "Energy",
    symbols: ["XOM", "CVX", "SHEL", "TTE", "SLB", "HAL", "LNG"],
  },
  {
    id: "shipping-airlines",
    labelKo: "해운 · 항공",
    labelEn: "Shipping · airlines",
    symbols: ["FRO", "ZIM", "STNG", "DAL", "UAL", "LUV"],
  },
  {
    id: "materials",
    labelKo: "소재 · 광물",
    labelEn: "Materials · mining",
    symbols: ["FCX", "ALB", "MP", "CCJ", "MOS", "NTR"],
  },
  {
    id: "finance",
    labelKo: "금융",
    labelEn: "Financials",
    symbols: ["JPM", "GS"],
  },
];

export const TRADER_WALL_HEATMAP_SYMBOLS: readonly string[] = TRADER_WALL_HEATMAP_SECTORS.flatMap(
  (sector) => sector.symbols,
);

export type HeatmapTone = "up" | "down" | "flat" | "none";

export type HeatmapColor = {
  bg: string;
  fg: string;
  /** 0~1 — |등락률| / 3% (3% 이상은 1) */
  intensity: number;
  tone: HeatmapTone;
};

/** 색 기준: 0% 중립, +3% 이상 최대 초록, -3% 이하 최대 빨강. (상승=초록 · 하락=빨강 고정) */
export const HEATMAP_FULL_SCALE_PCT = 3;
export const HEATMAP_NEUTRAL_BG = "#1c2634";
export const HEATMAP_NEUTRAL_FG = "#94a3b8";
export const HEATMAP_MISSING_BG = "#111722";
export const HEATMAP_MISSING_FG = "#64748b";

const UP_LOW: readonly [number, number, number] = [20, 60, 42];
const UP_HIGH: readonly [number, number, number] = [21, 128, 61];
const DOWN_LOW: readonly [number, number, number] = [68, 26, 26];
const DOWN_HIGH: readonly [number, number, number] = [185, 28, 28];

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): string {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `rgb(${r} ${g} ${bl})`;
}

/**
 * 등락률(%) → 히트맵 타일 색. 값이 없으면(null·NaN) 「데이터 없음」 회색.
 * 0에 아주 가까운 값(±0.005% 미만)은 보합으로 둔다.
 */
export function heatmapColorForChange(changePercent: number | null | undefined): HeatmapColor {
  if (changePercent == null || !Number.isFinite(changePercent)) {
    return { bg: HEATMAP_MISSING_BG, fg: HEATMAP_MISSING_FG, intensity: 0, tone: "none" };
  }
  if (Math.abs(changePercent) < 0.005) {
    return { bg: HEATMAP_NEUTRAL_BG, fg: "#cbd5e1", intensity: 0, tone: "flat" };
  }
  const intensity = Math.max(0, Math.min(1, Math.abs(changePercent) / HEATMAP_FULL_SCALE_PCT));
  if (changePercent > 0) {
    return { bg: mixRgb(UP_LOW, UP_HIGH, intensity), fg: "#f8fafc", intensity, tone: "up" };
  }
  return { bg: mixRgb(DOWN_LOW, DOWN_HIGH, intensity), fg: "#f8fafc", intensity, tone: "down" };
}

export type HeatmapTileModel = {
  symbol: string;
  name: string;
  changePercent: number | null;
  price: number | null;
  /** 실제 시가총액(달러). 응답에 없거나 양수가 아니면 null — 「시총 미확인」 */
  marketCap: number | null;
  /** 시세 기준일 YYYY-MM-DD (없으면 null) */
  asOf: string | null;
  /** 마지막 체결 시각 ISO 8601 (없으면 null) */
  quoteTime: string | null;
  tone: HeatmapTone;
  bg: string;
  fg: string;
  intensity: number;
  hasData: boolean;
};

export type HeatmapSectorModel = {
  id: string;
  labelKo: string;
  labelEn: string;
  tiles: HeatmapTileModel[];
  /** 같은 비중 평균 등락률(%). 값이 있는 종목만 평균한다. 없으면 null */
  avgChangePercent: number | null;
  okCount: number;
  total: number;
};

export type HeatmapModel = {
  /** 두 줄 트리맵 — 종목 수가 균형에 가깝게 나눈 섹터 묶음 */
  rows: HeatmapSectorModel[][];
  total: number;
  okCount: number;
};

function tickerBySymbol(
  tickers: ReadonlyMap<string, StockTickerItem> | readonly StockTickerItem[],
): Map<string, StockTickerItem> {
  if (Array.isArray(tickers)) {
    const map = new Map<string, StockTickerItem>();
    for (const row of tickers as readonly StockTickerItem[]) {
      if (row && typeof row.symbol === "string") map.set(row.symbol, row);
    }
    return map;
  }
  return tickers as Map<string, StockTickerItem>;
}

/** 섹터별 타일 — 고정 순서(값이 바뀌어도 타일 위치가 튀지 않는다). 값이 없는 종목은 「—」 회색. */
export function buildHeatmapModel(
  tickers: ReadonlyMap<string, StockTickerItem> | readonly StockTickerItem[],
  lang: LabelLanguage = "ko",
): HeatmapModel {
  const bySymbol = tickerBySymbol(tickers);
  let total = 0;
  let okCount = 0;
  const sectors: HeatmapSectorModel[] = TRADER_WALL_HEATMAP_SECTORS.map((sector) => {
    let sum = 0;
    let n = 0;
    const tiles: HeatmapTileModel[] = sector.symbols.map((symbol) => {
      const row = bySymbol.get(symbol);
      const pct =
        row && typeof row.changePercent === "number" && Number.isFinite(row.changePercent) && !row.stale
          ? row.changePercent
          : null;
      const price = row && typeof row.price === "number" && Number.isFinite(row.price) ? row.price : null;
      // 실제 시가총액만 쓴다 — 유한한 양수가 아니면 null(0·추정치로 면적을 만들지 않는다)
      const marketCap =
        row && typeof row.marketCap === "number" && Number.isFinite(row.marketCap) && row.marketCap > 0
          ? row.marketCap
          : null;
      const color = heatmapColorForChange(pct);
      total += 1;
      if (pct != null) {
        okCount += 1;
        sum += pct;
        n += 1;
      }
      return {
        symbol,
        name: row?.label?.trim() || tickerDisplayName(symbol, lang),
        changePercent: pct,
        price,
        marketCap,
        asOf: typeof row?.asOf === "string" && row.asOf ? row.asOf : null,
        quoteTime: typeof row?.quoteTime === "string" && row.quoteTime ? row.quoteTime : null,
        tone: color.tone,
        bg: color.bg,
        fg: color.fg,
        intensity: color.intensity,
        hasData: pct != null,
      };
    });
    return {
      id: sector.id,
      labelKo: sector.labelKo,
      labelEn: sector.labelEn,
      tiles,
      avgChangePercent: n > 0 ? sum / n : null,
      okCount: n,
      total: tiles.length,
    };
  });

  // 종목 수 합이 절반에 가장 가까워지는 자리에서 두 줄로 나눈다
  const totalTiles = sectors.reduce((acc, s) => acc + s.total, 0);
  let split = sectors.length;
  let acc = 0;
  for (let i = 0; i < sectors.length; i += 1) {
    const next = acc + sectors[i]!.total;
    if (i > 0 && Math.abs(next - totalTiles / 2) > Math.abs(acc - totalTiles / 2)) {
      split = i;
      break;
    }
    acc = next;
  }
  return {
    rows: [sectors.slice(0, split), sectors.slice(split)].filter((row) => row.length > 0),
    total,
    okCount,
  };
}

/* ── 값 표시 포맷 ─────────────────────────────────────────────── */

/** 등락률(%) → "+0.82%" · "-0.09%" · "0.00%" · "—" */
export function formatWallChangePct(changePercent: number | null | undefined, digits = 2): string {
  if (changePercent == null || !Number.isFinite(changePercent)) return "—";
  const v = Number(changePercent);
  const sign = v > 0 ? "+" : "";
  const fixed = (Math.abs(v) < 0.005 ? 0 : v).toFixed(digits);
  return `${sign}${fixed}%`;
}

/** 행의 현재가 — 금리(%)는 소수 셋째 자리까지, 그 밖엔 기존 formatTickerPrice */
export function formatWallPrice(
  price: number | null | undefined,
  unit?: "%",
): string {
  if (price == null || !Number.isFinite(price)) return "—";
  if (unit === "%") return `${price.toFixed(3)}%`;
  return formatTickerPrice(price);
}

export type WallQuoteTone = "up" | "down" | "flat" | "none";

export function wallQuoteTone(changePercent: number | null | undefined): WallQuoteTone {
  if (changePercent == null || !Number.isFinite(changePercent)) return "none";
  if (Math.abs(changePercent) < 0.005) return "flat";
  return changePercent > 0 ? "up" : "down";
}

/** 상단/하단에 적는 마지막 갱신 시각 HH:MM:SS (KST) */
export function formatWallUpdatedTime(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms)) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Seoul",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(ms));
    const pick = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "";
    return `${pick("hour")}:${pick("minute")}:${pick("second")}`;
  } catch {
    return null;
  }
}

const WEEKDAY_KO: Record<string, string> = {
  Sun: "일",
  Mon: "월",
  Tue: "화",
  Wed: "수",
  Thu: "목",
  Fri: "금",
  Sat: "토",
};

export type WallClockLines = {
  /** 예: "12월 27일 (일) 16:46:05 KST" */
  kstLine: string;
  /** 예: "12월 27일 02:46:05 ET" */
  etLine: string;
  kstTime: string;
  etTime: string;
};

function zonedParts(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    month: String(Number(pick("month") || 0)),
    day: String(Number(pick("day") || 0)),
    weekday: pick("weekday"),
    hour: pick("hour"),
    minute: pick("minute"),
    second: pick("second"),
  };
}

/** 기준 시각(KST/ET) — 거래일이 아니라 지금 시각이다(화면에 「기준 시각」으로 적는다) */
export function formatWallClock(ms: number): WallClockLines {
  const kst = zonedParts(ms, "Asia/Seoul");
  const et = zonedParts(ms, "America/New_York");
  const kstTime = `${kst.hour}:${kst.minute}:${kst.second}`;
  const etTime = `${et.hour}:${et.minute}:${et.second}`;
  return {
    kstLine: `${kst.month}월 ${kst.day}일 (${WEEKDAY_KO[kst.weekday] ?? kst.weekday}) ${kstTime} KST`,
    etLine: `${et.month}월 ${et.day}일 ${etTime} ET`,
    kstTime,
    etTime,
  };
}

/* ── 값이 바뀐 것만 찾기(재렌더 최소화) ──────────────────────── */

function sameNumberArray(a: readonly number[] | null | undefined, b: readonly number[] | null | undefined): boolean {
  const aa = Array.isArray(a) ? a : null;
  const bb = Array.isArray(b) ? b : null;
  if (aa === null || bb === null) return aa === bb;
  if (aa.length !== bb.length) return false;
  for (let i = 0; i < aa.length; i += 1) {
    const x = aa[i];
    const y = bb[i];
    if (x !== y && !(Number.isNaN(x) && Number.isNaN(y))) return false;
  }
  return true;
}

/** 시세 행이 화면상 같은 값인가 — 같으면 이전 객체를 그대로 재사용한다 */
export function sameTickerRow(a: StockTickerItem, b: StockTickerItem): boolean {
  return (
    a.symbol === b.symbol &&
    a.price === b.price &&
    a.changePercent === b.changePercent &&
    (a.marketCap ?? null) === (b.marketCap ?? null) &&
    (a.stale ?? false) === (b.stale ?? false) &&
    (a.asOf ?? null) === (b.asOf ?? null) &&
    (a.quoteTime ?? null) === (b.quoteTime ?? null) &&
    (a.marketState ?? null) === (b.marketState ?? null) &&
    (a.exchangeDataDelayedBy ?? null) === (b.exchangeDataDelayedBy ?? null) &&
    (a.quoteSource ?? null) === (b.quoteSource ?? null) &&
    sameNumberArray(a.sparkline, b.sparkline) &&
    sameNumberArray(a.sparklineAt, b.sparklineAt)
  );
}

/**
 * 새 응답을 이전 스냅샷과 합친다. 값이 같은 행은 이전 객체를 재사용하고,
 * 바뀐 행이 하나도 없으면 이전 Map 자체를 돌려준다(상태 변경 없음 → 리렌더 없음).
 */
export function mergeTickerSnapshot(
  prev: ReadonlyMap<string, StockTickerItem>,
  incoming: readonly StockTickerItem[],
): ReadonlyMap<string, StockTickerItem> {
  // 빈 응답(오류·스텁)은 이전 값을 지우지 않는다
  if (!Array.isArray(incoming) || incoming.length === 0) return prev;
  const out = new Map<string, StockTickerItem>();
  let changed = prev.size === 0;
  for (const row of incoming) {
    if (!row || typeof row.symbol !== "string" || !row.symbol) continue;
    const before = prev.get(row.symbol);
    if (before && sameTickerRow(before, row)) {
      out.set(row.symbol, before);
    } else {
      out.set(row.symbol, row);
      changed = true;
    }
  }
  if (out.size === 0) return prev;
  if (prev.size !== out.size) changed = true;
  return changed ? out : prev;
}

/** 가격·등락률이 실제로 바뀐 심볼만 — 히트맵 강조 깜빡임은 이 목록만 켠다 */
export function changedTickerSymbols(
  prev: ReadonlyMap<string, StockTickerItem>,
  next: ReadonlyMap<string, StockTickerItem>,
): string[] {
  const out: string[] = [];
  for (const [symbol, row] of next) {
    const before = prev.get(symbol);
    if (!before) {
      if (row.price != null || row.changePercent != null) out.push(symbol);
      continue;
    }
    if (
      before.price !== row.price ||
      before.changePercent !== row.changePercent ||
      (before.stale ?? false) !== (row.stale ?? false)
    ) {
      out.push(symbol);
    }
  }
  return out;
}

/** 이력 봉 — 종가(c)는 늘 있고, 시가·고가·저가는 서버가 실제 봉을 받았을 때만 있다(봉 차트용) */
export type WallHistoryPoint = { t: number; c: number; o?: number; h?: number; l?: number };

export type WallHistoryPayload = {
  ok: boolean;
  symbol: string;
  timeframe: string;
  granularity: string;
  points: WallHistoryPoint[];
  from: number | null;
  to: number | null;
  source?: string;
  error?: string;
};

/** 이력 응답이 이전과 같은가 — 같으면 이전 객체를 그대로 쓴다 */
export function sameHistoryPayload(a: WallHistoryPayload, b: WallHistoryPayload): boolean {
  if (a.ok !== b.ok || a.from !== b.from || a.to !== b.to || a.granularity !== b.granularity) return false;
  const ap = a.points ?? [];
  const bp = b.points ?? [];
  if (ap.length !== bp.length) return false;
  for (let i = 0; i < ap.length; i += 1) {
    const x = ap[i]!;
    const y = bp[i]!;
    if (x.t !== y.t || x.c !== y.c || x.o !== y.o || x.h !== y.h || x.l !== y.l) return false;
  }
  return true;
}

/* ── 차트 기하 ────────────────────────────────────────────────── */

export type WallChartGeometry = {
  width: number;
  height: number;
  /** SVG path — 선 */
  linePath: string;
  /** SVG path — 아래를 닫은 면 */
  areaPath: string;
  /** 첫 값 기준선 y */
  baselineY: number;
  first: number;
  last: number;
  min: number;
  max: number;
};

/** 종가 점 → 선+면 SVG path. 점이 2개 미만이면 null (선을 지어내지 않는다) */
export function buildWallChartGeometry(
  points: readonly WallHistoryPoint[],
  width: number,
  height: number,
  pad = 2,
): WallChartGeometry | null {
  const clean = (points ?? []).filter((p) => p && Number.isFinite(p.c) && Number.isFinite(p.t));
  if (clean.length < 2 || !(width > pad * 2) || !(height > pad * 2)) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const p of clean) {
    if (p.c < min) min = p.c;
    if (p.c > max) max = p.c;
  }
  // 값이 모두 같으면 가운데에 평평한 선 — 0으로 나누지 않는다
  const span = max - min;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const coords = clean.map((p, i) => {
    const x = pad + (i / (clean.length - 1)) * innerW;
    const y = span === 0 ? pad + innerH / 2 : pad + (1 - (p.c - min) / span) * innerH;
    return { x, y };
  });
  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
    .join(" ");
  const firstPt = coords[0]!;
  const lastPt = coords[coords.length - 1]!;
  const areaPath = `${linePath} L${lastPt.x.toFixed(2)} ${height} L${firstPt.x.toFixed(2)} ${height} Z`;
  return {
    width,
    height,
    linePath,
    areaPath,
    baselineY: firstPt.y,
    first: clean[0]!.c,
    last: clean[clean.length - 1]!.c,
    min,
    max,
  };
}

/**
 * 오늘 이력에 지금 시세를 덧붙인다 — 마지막 점의 종가를 현재가로 바꿔 차트 오른쪽 끝이
 * 폴링마다 움직이게 한다. 값이 없으면 이력을 그대로 둔다.
 */
export function withLivePrice(
  points: readonly WallHistoryPoint[],
  price: number | null | undefined,
): WallHistoryPoint[] {
  const base = (points ?? []).map((p) => ({ t: p.t, c: p.c }));
  if (base.length === 0) return base;
  if (price == null || !Number.isFinite(price) || price <= 0) return base;
  const last = base[base.length - 1]!;
  if (last.c === price) return base;
  base[base.length - 1] = { t: last.t, c: price };
  return base;
}

/** 일봉 스파크라인(점 배열) → 차트 점. 시각이 없으면 합성 t(0..n)로 둔다 */
export function sparklineToPoints(values: readonly number[] | null | undefined): WallHistoryPoint[] {
  if (!Array.isArray(values)) return [];
  const clean = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (clean.length < 2) return [];
  return clean.map((c, i) => ({ t: i, c }));
}

/* ── 뉴스 분류 · 주요 뉴스 ────────────────────────────────────── */

export type TraderWallNewsItem = {
  id: string;
  /** 화면에 보일 제목(언어 우선) */
  title: string;
  titleOriginal: string;
  source: string;
  publisher: string | null;
  link: string;
  pubDate: string;
  /** epoch ms, 파싱 실패면 null */
  at: number | null;
  summary: string | null;
  bodyKo: string | null;
  trustTier: number | null;
  /** 시장·거시 갈래(있을 때만) */
  macroCategory: MarketMacroCategory | null;
  macroCategoryLabel: string | null;
  econGenre: string | null;
  raw: NewsStreamItem;
};

const CRYPTO_NEWS_RE =
  /\b(?:bitcoin|btc|ethereum|ether|eth\b|crypto(?:currenc(?:y|ies))?|stablecoins?|altcoins?|digital assets?|coinbase|binance|solana|xrp|ripple|defi|nft|blockchain|microstrategy|strategy\b)\b|비트코인|이더리움|암호화폐|가상자산|가상화폐|스테이블코인|알트코인|디지털\s?자산|코인베이스|바이낸스|블록체인/i;

const ENERGY_NEWS_RE =
  /\b(?:crude|brent|wti|opec\+?|oil\s?(?:prices?|supply|output|cuts?|production|market|futures?|fields?|refiner\w*)|refiner(?:y|ies)|petroleum|natural gas|gas prices?|lng\b|henry hub|ttf\b|pipeline\w*|energy (?:supply|infrastructure|grid|sector|crisis|facility|facilities|prices?|demand)|power grid|nuclear (?:plant|reactor|power)|uranium)\b|원유|유가|브렌트|WTI|정유|석유|천연가스|가스\s?(?:가격|공급|관)|LNG|파이프라인|에너지\s?(?:공급|위기|인프라|시설)|전력망|원전/i;

export function toTraderWallNewsItem(
  item: NewsStreamItem,
  lang: LabelLanguage,
  macroCategory: MarketMacroCategory | null = null,
): TraderWallNewsItem {
  const at = Date.parse(item.pubDate);
  const original = typeof item.title === "string" ? item.title.trim() : "";
  const koTitle = typeof item.titleKo === "string" ? item.titleKo.trim() : "";
  const title = lang === "en" ? original || koTitle : koTitle || original;
  return {
    id: item.id,
    title,
    titleOriginal: original,
    source: (item.publisher || item.source || "").trim(),
    publisher: item.publisher?.trim() || null,
    link: (item.link || "").trim(),
    pubDate: item.pubDate || "",
    at: Number.isFinite(at) ? at : null,
    summary: item.summary?.trim() || null,
    bodyKo: item.bodyKo?.trim() || null,
    trustTier: typeof item.trustTier === "number" ? item.trustTier : null,
    macroCategory,
    macroCategoryLabel: macroCategory ? marketMacroCategoryLabel(macroCategory, lang) : null,
    econGenre: item.econGenre ?? null,
    raw: item,
  };
}

export type TraderWallNewsKind = "international" | "energy" | "crypto";

export type TraderWallNewsModel = {
  international: TraderWallNewsItem[];
  energy: TraderWallNewsItem[];
  crypto: TraderWallNewsItem[];
  top: TraderWallNewsItem[];
  /** 분류 전 받은 항목 수 */
  received: number;
};

export const TRADER_WALL_NEWS_LIMITS: Record<TraderWallNewsKind, number> = {
  international: 6,
  energy: 5,
  crypto: 5,
};

/** 뉴스 한 건의 분류 — 암호화폐 → 에너지 → 국제 순서로 먼저 걸리는 쪽 */
export function classifyTraderWallNewsKind(
  item: Pick<NewsStreamItem, "title" | "titleKo" | "summary" | "bodyKo" | "econGenre" | "category">,
  macroCategory: MarketMacroCategory | null = null,
): TraderWallNewsKind {
  const text = [item.title, item.titleKo, item.summary, item.bodyKo, item.category]
    .filter(Boolean)
    .join(" ");
  if (CRYPTO_NEWS_RE.test(text)) return "crypto";
  if (item.econGenre === "energy") return "energy";
  if (ENERGY_NEWS_RE.test(text)) return "energy";
  if (macroCategory === "commodities" && /에너지|원유|유가|가스|lng|oil|crude|gas|energy/i.test(text)) {
    return "energy";
  }
  return "international";
}

function recencyOf(item: TraderWallNewsItem): number {
  return item.at ?? 0;
}

/** 같은 점수일 때의 순서 — 최신순 → 매체 등급 → id (같은 입력이면 늘 같은 순서) */
function compareNewsFreshness(a: TraderWallNewsItem, b: TraderWallNewsItem): number {
  const d = recencyOf(b) - recencyOf(a);
  if (d !== 0) return d;
  const tier = (a.trustTier ?? 9) - (b.trustTier ?? 9);
  if (tier !== 0) return tier;
  return a.id.localeCompare(b.id);
}

/* ── 좌측 속보 중요도 순서 (규칙 기반 · 새 호출 0원) ─────────────
 *
 * 2026-12-27 필성 지시: 좌측 세로 속보를 중복만 뺀 최신순 전체가 아니라
 * 「중요한 것(중앙은행·전쟁·제재·교차확인·예측시장 연동)을 위로」 올린다.
 *
 *  - 새 AI·유료 API 호출 0원. 가중치는 이미 있는 분류기(`bannerSeverity`·`classifyHardCatalyst`)와
 *    기존 필드(`macroCategory`·`trustTier`·`alsoBy`·`breakingGrade`·`outletVetted`·`officialSites`)만 더한다.
 *  - 화면에 숫자로 적지 않는다 — 순서를 정하는 데만 쓰는 가중치다(가짜 점수 0건).
 *  - 오래된 고중요 기사가 새 고중요 기사를 영구히 덮지 않게 최신성 반감기(8시간)를 곱한다.
 *  - 점수가 같으면 최신순(`compareNewsFreshness`).
 * ───────────────────────────────────────────────────────────── */

/** 최신성 반감기(시간) — 이만큼 지나면 중요도 가중치가 절반이 된다 */
export const TRADER_WALL_NEWS_RECENCY_HALF_LIFE_HOURS = 8;

/** 중요도 가중치(정렬 전용 · 화면에 표시하지 않음) */
export const TRADER_WALL_NEWS_RANK_WEIGHTS = {
  /** 예측시장(Polymarket) 매칭 — 이 속보가 지금 추적 중인 마켓에 붙었다(`linkNewsToMarkets`) */
  polymarketLinked: 24,
  /** 심각도(`bannerSeverity` 0~4)별 가산 — 전투·공습·미사일(4) > 핵·봉쇄·거시 큰 속보(3) > 사이버·소요(2) > 정세(1) */
  severity: [0, 4, 10, 16, 24] as readonly number[],
  /** hard catalyst — 해운 중단·공급 불가항력·긴급 금리·대피/공역 폐쇄·동맹 발동(`classifyHardCatalyst`) */
  hardCatalyst: 18,
  /** 「시장·거시 뉴스」 목록에서 온 기사의 대표 갈래 */
  macroCategory: {
    central_bank: 18,
    trade_policy: 16,
    commodities: 12,
    strategic_industry: 10,
    sovereign_fund: 8,
  } as Record<MarketMacroCategory, number>,
  /** hero·breaking 등급(1~10) 한 칸당 (최대 10칸 = 20) */
  breakingGrade: 2,
  /** heroStatus "confirmed" */
  heroConfirmed: 6,
  /** 독립 매체 수(`verdict.independentCount`) — 2곳째부터 한 곳당, 상한 12 */
  independentSource: 4,
  independentSourceCap: 12,
  /** 1등급 매체 교차확인(`verdict.tier1Confirmed`) */
  tier1Confirmed: 4,
  /** 같은 사건을 접은 다른 매체(`alsoBy`) — 한 곳당, 상한 12 */
  alsoBy: 4,
  alsoByCap: 12,
  /** 매체 등급 — Tier 1 / Tier 2 (Tier 3은 0) */
  trustTier1: 8,
  trustTier2: 3,
  /** 편집 데스크가 검증한 매체(`outletVetted`) */
  outletVetted: 2,
  /** 정부·군·국제기구 공식 도메인(1차 기관 발표) */
  officialPrimary: 10,
  /** 경제 뉴스 장르 */
  econGenre: {
    macro: 5,
    energy: 4,
    shipping: 4,
    markets: 4,
    chips: 2,
    infra: 2,
    auto: 1,
    tech: 1,
  } as Record<EconomyNewsGenre, number>,
};

type TraderWallHeroMeta = Partial<Pick<HeroBreakingItem, "breakingGrade" | "heroStatus" | "verdict">>;

export type TraderWallNewsImportanceOptions = {
  /** 예측시장 매칭(`linkNewsToMarkets`)에 걸린 기사인가 */
  polymarketLinked?: boolean;
};

/**
 * 기사 한 건의 중요도(0 이상) — 시각 감쇠 없이 기존 분류기·기존 필드만 더한다.
 * 새 AI·유료 API·추정치 0. 같은 입력이면 늘 같은 값이다(순수 함수).
 */
export function traderWallNewsImportance(
  item: TraderWallNewsItem,
  options: TraderWallNewsImportanceOptions = {},
): number {
  const W = TRADER_WALL_NEWS_RANK_WEIGHTS;
  const raw = item.raw;
  const meta = raw as NewsStreamItem & TraderWallHeroMeta;
  const verdictInfo = meta.verdict ?? null;
  let score = 0;

  // ① 심각도 — 기존 `bannerSeverity`(0~4). 원문 제목이 있으면 그것으로, 없으면 번역 제목으로 본다
  const bodyText = [raw.summary, raw.bodyKo].filter(Boolean).join(" ");
  const severityTitle =
    typeof raw.title === "string" && raw.title.trim()
      ? raw.title
      : typeof raw.titleKo === "string"
        ? raw.titleKo
        : "";
  let severity = 0;
  if (severityTitle.trim()) {
    const s = bannerSeverity({
      title: severityTitle,
      text: bodyText,
      category: raw.category ?? null,
      verdict: verdictInfo?.verdict ?? null,
      tier1Confirmed: typeof verdictInfo?.tier1Confirmed === "boolean" ? verdictInfo.tier1Confirmed : null,
      independentCount:
        typeof verdictInfo?.independentCount === "number" ? verdictInfo.independentCount : null,
      trustTier: item.trustTier,
      outletVetted: typeof raw.outletVetted === "boolean" ? raw.outletVetted : null,
      source: raw.publisher || raw.source || null,
      url: raw.link || null,
    });
    severity = Math.max(0, Math.min(4, s));
  }
  score += W.severity[severity] ?? 0;

  // ② hard catalyst — 해운 중단·공급 불가항력·긴급 금리·대피/공역 폐쇄·동맹 발동
  if (
    classifyHardCatalyst({
      title: raw.title,
      titleKo: raw.titleKo,
      summary: raw.summary,
      bodyKo: raw.bodyKo,
      link: raw.link,
      source: raw.source,
      publisher: raw.publisher,
      category: raw.category,
      outletVetted: raw.outletVetted,
      trustTier: item.trustTier,
    }) !== null
  ) {
    score += W.hardCatalyst;
  }

  // ③ 시장·거시 갈래 · 예측시장 매칭
  if (item.macroCategory) score += W.macroCategory[item.macroCategory] ?? 0;
  if (options.polymarketLinked) score += W.polymarketLinked;

  // ④ hero·breaking 플래그 (지구본의 hero·flashHeroes가 그대로 풀에 들어올 때 실려 있다)
  const grade =
    typeof meta.breakingGrade === "number" && Number.isFinite(meta.breakingGrade)
      ? meta.breakingGrade
      : null;
  if (grade != null) score += Math.max(0, Math.min(10, grade)) * W.breakingGrade;
  if (meta.heroStatus === "confirmed") score += W.heroConfirmed;

  // ⑤ 복수 출처·검증·공식 1차 기관
  if (verdictInfo) {
    const independent = typeof verdictInfo.independentCount === "number" ? verdictInfo.independentCount : 0;
    if (independent >= 2) {
      score += Math.min(W.independentSourceCap, (independent - 1) * W.independentSource);
    }
    if (verdictInfo.tier1Confirmed === true) score += W.tier1Confirmed;
  }
  const alsoBy = Array.isArray(raw.alsoBy)
    ? raw.alsoBy.filter((name) => typeof name === "string" && name.trim().length > 0)
    : [];
  if (alsoBy.length > 0) score += Math.min(W.alsoByCap, alsoBy.length * W.alsoBy);
  if (item.trustTier === 1) score += W.trustTier1;
  else if (item.trustTier === 2) score += W.trustTier2;
  if (raw.outletVetted === true) score += W.outletVetted;
  if (raw.link && officialSiteFromUrl(raw.link)) score += W.officialPrimary;

  // ⑥ 경제 장르
  const genre = raw.econGenre;
  if (typeof genre === "string" && Object.prototype.hasOwnProperty.call(W.econGenre, genre)) {
    score += W.econGenre[genre as EconomyNewsGenre] ?? 0;
  }

  return score;
}

/**
 * 최신성 감쇠 — 지난 시간(시간 단위)만큼 `1 / (1 + age / 반감기)`.
 * 0시간 1 · 8시간 1/2 · 24시간 1/4 · 48시간 1/7. 시각이 없으면 0(맨 아래).
 */
export function traderWallNewsRecencyFactor(at: number | null, now: number): number {
  if (at == null || !Number.isFinite(at) || !Number.isFinite(now)) return 0;
  const ageHours = Math.max(0, (now - at) / 3_600_000);
  return 1 / (1 + ageHours / TRADER_WALL_NEWS_RECENCY_HALF_LIFE_HOURS);
}

export type TraderWallNewsRankOptions = {
  /** 예측시장 마켓 목록 — 있으면 `linkNewsToMarkets`로 속보↔마켓 매칭을 계산해 가산한다 */
  markets?: readonly PolymarketMarket[];
  /** 기준 시각(epoch ms) — 기본 Date.now() */
  now?: number;
};

/**
 * 좌측 1줄 속보(국제 뉴스 / 에너지 / 암호화폐)와 우측 「#주요 뉴스」 TOP 3.
 * 중복(id·링크)을 뺀 뒤 규칙 기반 중요도 점수(중요도 × 최신성 감쇠) 순으로 줄 세워
 * 각 칸의 상한만큼 담는다 — 같은 점수면 최신순. 새 AI·유료 API 호출은 없다.
 */
export function buildTraderWallNewsModel(
  newsPool: readonly NewsStreamItem[],
  marketMacroItems: readonly MarketMacroEntry[],
  lang: LabelLanguage = "ko",
  options: TraderWallNewsRankOptions = {},
): TraderWallNewsModel {
  const now =
    typeof options?.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
  const seenIds = new Set<string>();
  const seenLinks = new Set<string>();
  const all: TraderWallNewsItem[] = [];

  const push = (raw: NewsStreamItem | null | undefined, macroCategory: MarketMacroCategory | null): void => {
    if (!raw) return;
    const id = (raw.id || raw.link || "").trim();
    const link = (raw.link || "").trim();
    if (!id) return;
    if (seenIds.has(id) || (link && seenLinks.has(link))) return;
    const hasTitle =
      (typeof raw.title === "string" && raw.title.trim().length > 0) ||
      (typeof raw.titleKo === "string" && raw.titleKo.trim().length > 0);
    if (!hasTitle) return;
    seenIds.add(id);
    if (link) seenLinks.add(link);
    all.push(toTraderWallNewsItem(raw, lang, macroCategory));
  };

  for (const entry of Array.isArray(marketMacroItems) ? marketMacroItems : []) {
    if (entry) push(entry.item, entry.category);
  }
  for (const item of Array.isArray(newsPool) ? newsPool : []) push(item, null);

  // 예측시장 매칭 — 지금 추적 중인 마켓에 붙은 속보를 찾는다(이미 쓰는 linkNewsToMarkets 재사용)
  const linkedIds = new Set<string>();
  const markets = Array.isArray(options?.markets) ? options.markets : [];
  if (markets.length > 0 && all.length > 0) {
    const linkItems = all
      .filter((item): item is TraderWallNewsItem & { at: number } => item.at != null && Number.isFinite(item.at))
      .map((item) => ({ id: item.id, at: item.at, text: newsItemMatchText(item.raw) }));
    const links = linkNewsToMarkets(linkItems, markets, now, { limit: 80 });
    for (const id of links.keys()) linkedIds.add(id);
  }

  // 규칙 기반 중요도 순위 — 점수가 같으면 최신순
  const ranked = all
    .map((item) => ({
      item,
      score:
        traderWallNewsImportance(item, { polymarketLinked: linkedIds.has(item.id) }) *
        traderWallNewsRecencyFactor(item.at, now),
    }))
    .sort((a, b) => {
      const d = b.score - a.score;
      if (d !== 0) return d;
      return compareNewsFreshness(a.item, b.item);
    })
    .map((row) => row.item);

  const buckets: Record<TraderWallNewsKind, TraderWallNewsItem[]> = {
    international: [],
    energy: [],
    crypto: [],
  };
  for (const item of ranked) {
    const kind = classifyTraderWallNewsKind(item.raw, item.macroCategory);
    if (buckets[kind].length < TRADER_WALL_NEWS_LIMITS[kind]) buckets[kind].push(item);
  }

  return {
    international: buckets.international,
    energy: buckets.energy,
    crypto: buckets.crypto,
    top: ranked.slice(0, 3),
    received: all.length,
  };
}

/** 좌측 뉴스 불릿에 붙는 경과 시간 — 예: "12분 전" */
export function formatWallNewsAgo(at: number | null, now: number, lang: LabelLanguage): string {
  if (at == null || !Number.isFinite(at)) return "";
  return relativeTime(at, now, lang === "en");
}

/** 일자·시각 표시 — 예: "12/27 16:46 KST" */
export function formatWallNewsTime(iso: string | null | undefined): string | null {
  if (typeof iso !== "string" || !iso.trim()) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Seoul",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(ms));
    const pick = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "";
    return `${pick("month")}/${pick("day")} ${pick("hour")}:${pick("minute")} KST`;
  } catch {
    return null;
  }
}

/* ── 폴리마켓 TOP ─────────────────────────────────────────────── */

export type TraderWallTopBet = {
  id: string;
  question: string;
  probability: number;
  change24h: number | null;
  volume24h: number | null;
};

function finiteOrNull(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function clipText(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** 거래대금(24h) 큰 순서 — 값이 없으면 유동성, 그래도 같으면 id 순. 확률이 없는 마켓은 뺀다. */
export function pickTraderWallTopBets(
  markets: readonly PolymarketMarket[],
  limit = 3,
): TraderWallTopBet[] {
  if (!Array.isArray(markets) || limit <= 0) return [];
  const rows = markets.filter(
    (m) =>
      m &&
      typeof m.id === "string" &&
      typeof m.question === "string" &&
      m.question.trim().length > 0 &&
      typeof m.probability === "number" &&
      Number.isFinite(m.probability) &&
      m.probability >= 0 &&
      m.probability <= 1,
  );
  rows.sort((a, b) => {
    const va = finiteOrNull(a.volume24h) ?? -1;
    const vb = finiteOrNull(b.volume24h) ?? -1;
    if (vb !== va) return vb - va;
    const la = finiteOrNull(a.liquidity) ?? -1;
    const lb = finiteOrNull(b.liquidity) ?? -1;
    if (lb !== la) return lb - la;
    return a.id.localeCompare(b.id);
  });
  return rows.slice(0, limit).map((m) => ({
    id: m.id,
    question: clipText(m.question, 80),
    probability: m.probability,
    change24h: finiteOrNull(m.change24h),
    volume24h: finiteOrNull(m.volume24h),
  }));
}

/* ── FLASH 배너 (기존 판정 재사용) ───────────────────────────── */

/**
 * 큰 속보 후보 고르기 — 1·2키 문턱(`shouldOpenBreakingFlash` + `isMajorBreakingFlashHero`)은
 * 그대로 두고, 3 시장 화면(`options.financeOnly`)에서만 두 가지 공급 경로를 더한다:
 *
 *  1) 국방 피드 hero·flashHeroes: 기존 문턱을 넘은 후보 + 순수 거시·경제 속보(`isTraderMacroUrgentFlash` —
 *     `feedTopic: "economy"`·«Fed cuts interest rates»처럼 기존 문턱이 막던 글도 3키 전용 규칙으로 평가).
 *  2) 시장·거시 피드(`options.macroItems`·`options.macroFlashItems`): 중앙은행·CPI 서프라이즈·관세·
 *     서킷브레이커·실적 쇼크·원자재 충격만 45분 신선도와 함께 후보로 합류(`lib/traderMacroFlash`).
 *
 * 합친 후보는 `isTraderFinanceFlash`(규칙 기반, 새 호출 0원)로 한 번 더 거른다. 마켓 목록을 주면
 * 예측시장 직접 연결(`polymarketLinked`)도 통과로 본다. 닫은 id·중복(id/링크)은 빼고,
 * 등급이 높고 최신인 것 하나만 고른다. 남는 금융 속보가 없으면 null — 배너를 억지로 띄우지 않는다.
 * `financeOnly`가 아닐 때(기본)는 예전 동작 그대로다.
 */
export type TraderWallFlashHeroOptions = {
  /** 금융·거시·시장 Flash만 고른다 (3 시장 화면 필성 지시) */
  financeOnly?: boolean;
  /** 예측시장 직접 연결 판정에 쓸 마켓 목록 */
  markets?: readonly PolymarketMarket[];
  /** 기준 시각(epoch ms) — 기본 Date.now() */
  now?: number;
  /** 3 시장 전용 — 「시장·거시 뉴스」 목록에서 순수 거시·경제 속보를 배너 후보로 합류 */
  macroItems?: readonly MarketMacroEntry[];
  /** 3 시장 전용 — /api/market-macro-news가 같은 경제 피드 풀에서 추린 순수 거시 속보 후보 */
  macroFlashItems?: readonly NewsStreamItem[];
};

export function selectTraderWallFlashHero(
  heroes: readonly HeroBreakingItem[] | null | undefined,
  dismissedIds: ReadonlySet<string> = new Set(),
  options: TraderWallFlashHeroOptions = {},
): HeroBreakingItem | null {
  const list = Array.isArray(heroes) ? heroes : [];
  const pool: HeroBreakingItem[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const addPool = (hero: HeroBreakingItem | null | undefined): void => {
    if (!hero || !hero.id) return;
    if (dismissedIds.has(hero.id) || seenIds.has(hero.id)) return;
    const key = traderFlashDedupeKey(hero);
    if (key && seenKeys.has(key)) return;
    seenIds.add(hero.id);
    if (key) seenKeys.add(key);
    pool.push(hero);
  };

  for (const hero of list) {
    if (!hero || !hero.id) continue;
    if (dismissedIds.has(hero.id)) continue;
    const legacyEligible = shouldOpenBreakingFlash(hero, false) && isMajorBreakingFlashHero(hero);
    const macroEligible = options.financeOnly
      ? isTraderMacroUrgentFlash(hero, { now: options.now })
      : false;
    if (!legacyEligible && !macroEligible) continue;
    addPool(hero);
  }

  if (options.financeOnly) {
    for (const macroHero of buildTraderMacroFlashHeroes({
      macroItems: options.macroItems,
      macroFlashItems: options.macroFlashItems,
      now: options.now,
    })) {
      addPool(macroHero);
    }
  }

  if (pool.length === 0) return null;

  let candidates = pool;
  if (options.financeOnly) {
    const markets = Array.isArray(options.markets) ? options.markets : [];
    const linkedIds = new Set<string>();
    if (markets.length > 0) {
      const now =
        typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
      const linkItems = pool
        .map((hero) => ({ id: hero.id, at: Date.parse(hero.pubDate), text: newsItemMatchText(hero) }))
        .filter((row) => Number.isFinite(row.at));
      if (linkItems.length > 0) {
        const links = linkNewsToMarkets(linkItems, markets, now, { limit: 80 });
        for (const id of links.keys()) linkedIds.add(id);
      }
    }
    candidates = pool.filter((hero) => isTraderFinanceFlash(hero, { linkedIds }));
    if (candidates.length === 0) return null;
  }

  candidates.sort((a, b) => {
    const grade = (b.breakingGrade ?? 0) - (a.breakingGrade ?? 0);
    if (grade !== 0) return grade;
    return (a.ageMinutes ?? 999) - (b.ageMinutes ?? 999);
  });
  return candidates[0] ?? null;
}

/** FLASH 배너에 적는 한 줄 제목 — 화면 언어 우선 */
export function flashHeroHeadline(hero: HeroBreakingItem, lang: LabelLanguage): string {
  const ko = hero.titleKo?.trim();
  return lang === "en" ? hero.title.trim() : ko || hero.title.trim();
}

/** FLASH 배너 영향 자산 칩 매칭에 쓰는 글 — 제목·요약·본문을 합친다 */
export function flashHeroMatchText(hero: HeroBreakingItem): string {
  return [hero.title, hero.titleKo, hero.summary, hero.bodyKo].filter(Boolean).join(" ");
}

/* ── 세션 내 닫은 FLASH id ───────────────────────────────────── */

const FLASH_DISMISS_KEY = "ccg-trader-wall-flash-dismissed-v1";
const dismissedMemory = new Set<string>();

function readSessionDismissed(): string[] {
  try {
    if (typeof sessionStorage === "undefined") return [];
    const raw = sessionStorage.getItem(FLASH_DISMISS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function readDismissedTraderFlashIds(): Set<string> {
  const out = new Set<string>(dismissedMemory);
  for (const id of readSessionDismissed()) out.add(id);
  return out;
}

export function rememberDismissedTraderFlashId(id: string): void {
  if (!id) return;
  dismissedMemory.add(id);
  try {
    if (typeof sessionStorage === "undefined") return;
    const next = Array.from(new Set([...readSessionDismissed(), id])).slice(-50);
    sessionStorage.setItem(FLASH_DISMISS_KEY, JSON.stringify(next));
  } catch {
    /* 저장소를 못 쓰면 메모리 기억만 남는다 */
  }
}

/** 테스트 전용 — 메모리 기억을 비운다 */
export function __resetDismissedTraderFlashForTests(): void {
  dismissedMemory.clear();
}

/* ── 폴링 게이트 ─────────────────────────────────────────────── */

/**
 * 지금 폴링해도 되는가 — 3키 창이 열려 있고(active), 다른 창에 가려지지 않았고(hidden=false),
 * 탭이 보일 때(visibilityState === "visible")만 참이다.
 */
export function shouldPollTraderWall(
  active: boolean,
  hidden: boolean,
  visibilityState: string | null | undefined,
): boolean {
  if (!active || hidden) return false;
  // SSR·테스트에서 document가 없으면 보이는 것으로 본다
  if (visibilityState == null) return true;
  return visibilityState === "visible";
}
