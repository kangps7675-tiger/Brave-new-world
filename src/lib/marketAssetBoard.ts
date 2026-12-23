/**
 * 좌측 예측시장 창 안의 「선물 · 옵션 · 환율」 보드 — 자산 묶음과 등락 표시 규칙.
 *
 * 여기 있는 심볼은 전부 `STOCK_TICKER_SYMBOLS` · `TICKER_DISPLAY_NAMES`에 등록되어 있고,
 * 2026-12-18 기준 Yahoo Finance 실시간 시세와 일봉 응답으로 값이 오는 것을 확인했다.
 * 가격이 없는 자산은 숫자를 지어내지 않고 행에서 빼되, 몇 개가 빠졌는지는 함께 센다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { quoteAsOfLabel } from "@/lib/quoteFreshness";
import { companyThemeSymbols } from "@/lib/themeCompanyAssets";

export type MarketAssetGroupId =
  | "futures"
  | "options"
  | "fx"
  | "defense"
  | "geopolitics"
  | "china"
  | "strategic"
  | "semis"
  | "macro";
export type MarketAssetFilter = "all" | MarketAssetGroupId;

export type MarketAssetGroup = {
  id: MarketAssetGroupId;
  labelKo: string;
  labelEn: string;
  symbols: readonly string[];
  /**
   * 회사 뉴스(`companyNewsCore`) 허용 목록의 기준 — 지정하면 `symbols` 대신 이 목록만 회사 뉴스 대상이 된다.
   * 시세 보드에 새 티커를 더해도 기존 핵심 23개사 뉴스 수집 범위는 그대로 두려고 따로 적는다(2026-12-24).
   */
  coreNewsSymbols?: readonly string[];
};

export const MARKET_ASSET_GROUPS: readonly MarketAssetGroup[] = [
  {
    id: "futures",
    labelKo: "선물",
    labelEn: "Futures",
    symbols: [
      // 에너지
      "CL=F",
      "BZ=F",
      "NG=F",
      "HO=F",
      "RB=F",
      // 금속
      "GC=F",
      "SI=F",
      "HG=F",
      "PL=F",
      "PA=F",
      // 곡물
      "ZW=F",
      "ZC=F",
      "ZS=F",
      // 지수
      "ES=F",
      "NQ=F",
      "YM=F",
      "RTY=F",
      // 국채
      "ZB=F",
      "ZN=F",
    ],
  },
  {
    id: "options",
    labelKo: "옵션",
    labelEn: "Options",
    // 변동성 지수와 꼬리위험 지수 — 옵션 가격에 붙는 기대변동성·비대칭도
    symbols: ["^VIX", "^VXN", "^OVX", "^GVZ", "^SKEW", "^VIX3M"],
  },
  {
    id: "fx",
    labelKo: "환율",
    labelEn: "FX",
    symbols: [
      "DX-Y.NYB",
      "KRW=X",
      "JPY=X",
      "CNY=X",
      "EURUSD=X",
      "GBPUSD=X",
      "CHF=X",
      "AUDUSD=X",
      "TWD=X",
      "ILS=X",
      "TRY=X",
      "INR=X",
      "SAR=X",
      "MXN=X",
    ],
  },
  {
    // 하단 뉴스 시트 「방산」 탭에 있던 방산 종목을 시장 보드 안으로 옮겼다(2026-12-19).
    // 목록은 테마 정본(`themeCompanyAssets`의 defense)에 한국항공우주를 더한 것이다.
    // 2026-12-24 누락된 주요 방산주(보잉·엘빗·미쓰비시중공업·탈레스·사브·레오나르도·LIG넥스원·현대로템)를 더했다.
    // coreNewsSymbols는 회사 뉴스(companyNewsCore)의 기존 핵심 23개사 범위 — 새 티커는 뉴스 수집에 넣지 않는다.
    id: "defense",
    labelKo: "방산·주식",
    labelEn: "Defense stocks",
    symbols: [
      ...companyThemeSymbols("defense"),
      "047810.KS",
      "LHX",
      "RHM.DE",
      "BA.L",
      "BA",
      "ESLT",
      "7011.T",
      "HO.PA",
      "SAAB-B.ST",
      "LDO.MI",
      "079550.KS",
      "064350.KS",
    ],
    coreNewsSymbols: [...companyThemeSymbols("defense"), "047810.KS", "LHX", "RHM.DE", "BA.L"],
  },
  {
    // 지정학 사안과 함께 보는 산업군 참고 티커 — 드론·사이버·우라늄·희토류·비료·운임·에너지 서비스.
    // 시세 팩트 대조용이며 매매 권유가 아니다.
    id: "geopolitics",
    labelKo: "지정학·공급망",
    labelEn: "Geopolitics & supply",
    symbols: [
      "AVAV",
      "KTOS",
      "PLTR",
      "RKLB",
      "CRWD",
      "PANW",
      "CCJ",
      "URA",
      "MP",
      "REMX",
      "MOS",
      "NTR",
      "BDRY",
      "MAERSK-B.CO",
      "HLAG.DE",
      "FCX",
      "ALB",
      "LNG",
      "SLB",
      "HAL",
      "IRDM",
      "CIEN",
    ],
  },
  {
    // 중국 대표 전략 기업 — 수출통제·남중국해·미중 관세·CRINK 사안과 함께 보는 참고 티커.
    // 시세 팩트 대조용이며 매매 권유가 아니다.
    id: "china",
    labelKo: "중국·전략기업",
    labelEn: "China · Strategic",
    symbols: ["BABA", "BIDU", "0700.HK", "0981.HK", "1211.HK", "0883.HK", "FXI"],
  },
  {
    // 원전·SMR, 조선·해양방산, 전력망·변압·데이터센터 인프라 — 산업군 참고 티커. 매매 권유가 아니다.
    id: "strategic",
    labelKo: "원전·조선·전력망",
    labelEn: "Nuclear · Shipbuilding · Grid",
    symbols: [
      "CEG",
      "VST",
      "SMR",
      "BWXT",
      "HII",
      "329180.KS",
      "042660.KS",
      "GEV",
      "ETN",
      "PWR",
      "VRT",
    ],
  },
  {
    // AI 메모리·반도체 장비 — 한국 메모리 2사와 미국·일본 장비·파운드리 참고 티커. 매매 권유가 아니다.
    // coreNewsSymbols는 회사 뉴스(companyNewsCore)의 기존 반도체 범위 — 장비 3사는 뉴스 수집에 넣지 않는다.
    id: "semis",
    labelKo: "AI 메모리·반도체",
    labelEn: "AI memory · Semis",
    symbols: ["005930.KS", "000660.KS", "LRCX", "AMAT", "KLAC", "8035.T", "TSM", "SMH", "NVDA", "ASML"],
    coreNewsSymbols: ["005930.KS", "000660.KS", "LRCX", "TSM", "SMH", "NVDA", "ASML"],
  },
  {
    // 중앙은행·금리·인플레·신용·지역은행 유동성과 함께 보는 채권·금융 참고 티커.
    id: "macro",
    labelKo: "채권·신용·금융",
    labelEn: "Rates · Credit · Banks",
    symbols: ["TLT", "TIP", "HYG", "LQD", "EMB", "KRE", "GS"],
  },
];

export const MARKET_ASSET_FILTERS: readonly {
  id: MarketAssetFilter;
  labelKo: string;
  labelEn: string;
}[] = [
  { id: "all", labelKo: "전체", labelEn: "All" },
  ...MARKET_ASSET_GROUPS.map((group) => ({
    id: group.id,
    labelKo: group.labelKo,
    labelEn: group.labelEn,
  })),
];

export function marketAssetFilterLabel(filter: MarketAssetFilter, lang: LabelLanguage): string {
  const entry = MARKET_ASSET_FILTERS.find((item) => item.id === filter);
  if (!entry) return filter;
  return lang === "en" ? entry.labelEn : entry.labelKo;
}

/** 필터에 걸리는 심볼 목록 — 그룹 순서(선물 → 옵션 → 환율 → 방산·주식)대로 */
export function marketAssetSymbols(filter: MarketAssetFilter): string[] {
  const groups =
    filter === "all" ? MARKET_ASSET_GROUPS : MARKET_ASSET_GROUPS.filter((group) => group.id === filter);
  return groups.flatMap((group) => [...group.symbols]);
}

/**
 * 회사 뉴스(`companyNewsCore`) 허용 목록에 넣을 심볼 — 그룹에 `coreNewsSymbols`가 있으면 그것만.
 * 시세 보드는 새 티커로 넓히면서 회사 뉴스의 핵심 23개사 범위는 그대로 둔다.
 */
export function marketAssetCoreNewsSymbols(filter: MarketAssetFilter): string[] {
  const groups =
    filter === "all" ? MARKET_ASSET_GROUPS : MARKET_ASSET_GROUPS.filter((group) => group.id === filter);
  return groups.flatMap((group) => [...(group.coreNewsSymbols ?? group.symbols)]);
}

/** 탭에 붙는 심볼 수 — 자료가 아직 없어도 목록 크기는 안다 */
export function marketAssetFilterCount(filter: MarketAssetFilter): number {
  return marketAssetSymbols(filter).length;
}

export type MarketAssetTone = "up" | "down" | "flat";
export type MarketAssetDirection = MarketAssetTone | "none";

export type MarketAssetChange = {
  direction: MarketAssetDirection;
  arrow: "▲" | "▼" | "";
  /** 소수 둘째 자리, 부호 포함: `+1.24%` · `-0.85%` · `0.00%`. 값이 없으면 `—` */
  text: string;
};

/**
 * 전일 대비 등락률 표기 — 한국 주식 관례(상승 빨강·하락 파랑)의 화살표와 부호 있는 퍼센트.
 * 값이 없으면 방향 none, `—`를 돌려준다(0%와 구분한다).
 */
export function formatMarketAssetChange(changePercent: number | null | undefined): MarketAssetChange {
  if (changePercent == null || !Number.isFinite(changePercent)) {
    return { direction: "none", arrow: "", text: "—" };
  }
  const rounded = Math.round(changePercent * 100) / 100;
  if (Math.abs(rounded) < 0.005) return { direction: "flat", arrow: "", text: "0.00%" };
  const abs = Math.abs(rounded).toFixed(2);
  if (rounded > 0) return { direction: "up", arrow: "▲", text: `+${abs}%` };
  return { direction: "down", arrow: "▼", text: `-${abs}%` };
}

/**
 * 행 하나의 등락 표기. 서버가 묵은 값이라고 표시한 행(`stale`)은 등락률 대신 기준일을 적는다 —
 * 며칠 전 값을 「전일 대비」처럼 보이게 하지 않는다(`quoteFreshness.ts`).
 */
export function formatMarketAssetChangeFor(
  row: Pick<StockTickerItem, "changePercent" | "stale" | "asOf">,
  lang: LabelLanguage,
): MarketAssetChange {
  if (row.stale) {
    const label = quoteAsOfLabel(row.asOf, lang === "en");
    if (label) return { direction: "none", arrow: "", text: label };
  }
  return formatMarketAssetChange(row.changePercent);
}

export function marketAssetTone(direction: MarketAssetDirection): MarketAssetTone {
  return direction === "up" || direction === "down" ? direction : "flat";
}

export type MarketAssetRow = StockTickerItem & {
  group: MarketAssetGroupId;
  groupLabelKo: string;
  groupLabelEn: string;
};

export type MarketAssetGroupRows = {
  id: MarketAssetGroupId;
  labelKo: string;
  labelEn: string;
  /** 실제 가격이 있는 행만 */
  rows: MarketAssetRow[];
  /** 가격을 못 읽은 심볼 수 (가격 null 또는 응답에 없음) */
  missing: number;
  total: number;
};

/**
 * 필터에 해당하는 그룹별 행 목록.
 * 가격(`price`)이 null이거나 유한한 숫자가 아니면 행을 만들지 않고 missing으로 센다.
 */
export function buildMarketAssetGroups(
  tickers: readonly StockTickerItem[],
  filter: MarketAssetFilter,
): MarketAssetGroupRows[] {
  const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol, ticker]));
  const groups =
    filter === "all" ? MARKET_ASSET_GROUPS : MARKET_ASSET_GROUPS.filter((group) => group.id === filter);
  return groups.map((group) => {
    const rows: MarketAssetRow[] = [];
    let missing = 0;
    for (const symbol of group.symbols) {
      const ticker = bySymbol.get(symbol);
      if (!ticker || ticker.price == null || !Number.isFinite(ticker.price)) {
        missing += 1;
        continue;
      }
      rows.push({
        ...ticker,
        group: group.id,
        groupLabelKo: group.labelKo,
        groupLabelEn: group.labelEn,
      });
    }
    return {
      id: group.id,
      labelKo: group.labelKo,
      labelEn: group.labelEn,
      rows,
      missing,
      total: group.symbols.length,
    };
  });
}

/** 등락률 절댓값이 큰 순서 — 등락률을 모르는 자산은 뒤로 */
function moveScore(row: Pick<MarketAssetRow, "changePercent">): number {
  const pct = row.changePercent;
  return pct != null && Number.isFinite(pct) ? Math.abs(pct) : -1;
}

/** 선물·옵션·환율 행을 많이 움직인 순으로 고른다(순수 함수 — 시장 화면·첫 화면 스트립이 함께 쓴다) */
export function topMovingAssets<T extends Pick<MarketAssetRow, "changePercent">>(
  rows: readonly T[],
  limit: number,
): T[] {
  return rows
    .slice()
    .sort((a, b) => moveScore(b) - moveScore(a))
    .slice(0, Math.max(0, limit));
}
