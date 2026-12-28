import {
  SEC_FINANCIAL_ETF_TICKERS,
  SEC_FINANCIAL_FOREIGN_ONLY_TICKERS,
  SEC_FINANCIAL_NON_EQUITY_TICKERS,
  isSecFinancialsEligibleTicker,
} from "@/lib/secFinancials";

/**
 * 「3 시장」 개별 자산 클릭이 SEC EDGAR 재무제표를 열어야 하는지 판별하는 순수 함수.
 *
 *  - `sec`             미국 상장 개별주 — `/api/sec-financials`로 XBRL 재무제표를 연다.
 *  - `foreign-equity`  비미국 거래소 상장 개별주(예: 005930.KS·0700.HK) — 빈 창 대신
 *                      「SEC EDGAR(미국 상장사) 대상 외 종목」 안내 카드를 연다.
 *  - `excluded`        거시·지수·선물·옵션·변동성·금리·환율·원자재·코인·ETF — 재무제표 패널을 열지 않는다.
 *
 * 심볼만 보고 판별하되, 이미 저장소가 가진 `isSecFinancialsEligibleTicker`와
 * ETF·비상장·비주식 목록을 그대로 재사용한다(추가 API 호출 없음).
 */

export type TraderFinancialMarket = "KR" | "HK" | "OTHER";

export type TraderFinancialsTarget =
  | { kind: "sec"; ticker: string }
  | { kind: "foreign-equity"; ticker: string; market: TraderFinancialMarket }
  | {
      kind: "excluded";
      ticker: string;
      reason: "macro" | "etf" | "index" | "non-equity" | "invalid";
    };

/** 거시 지표이면서 숫자+거래소 접미사 꼴인 심볼 — 외국 주식으로 잘못 분류하지 않는다 */
const KNOWN_NON_EQUITY_INDEX_SYMBOLS: ReadonlySet<string> = new Set([
  "000001.SS", // 상하이종합
  "000300.SS", // CSI 300
  "000016.SS", // 상하이50
  "399001.SZ", // 선전성분
  "399006.SZ", // 창업판
]);

/** 비미국 거래소 상장 개별주 접미사 — 한국·홍콩·대만·일본·중국·유럽 주요 거래소 */
const FOREIGN_EQUITY_SUFFIX_RE =
  /^[A-Z0-9]{1,10}\.(KS|KQ|HK|TW|T|SS|SZ|L|DE|PA|AS|MI|MC|ST|TO|V|AX|SI|NS|BO)$/;

function foreignMarketOf(ticker: string): TraderFinancialMarket {
  const suffix = ticker.split(".").pop() ?? "";
  if (suffix === "KS" || suffix === "KQ") return "KR";
  if (suffix === "HK") return "HK";
  return "OTHER";
}

export function resolveTraderFinancialsTarget(raw: string): TraderFinancialsTarget {
  const ticker = raw.trim().toUpperCase();
  if (!ticker) return { kind: "excluded", ticker, reason: "invalid" };

  if (SEC_FINANCIAL_ETF_TICKERS.has(ticker)) return { kind: "excluded", ticker, reason: "etf" };
  if (SEC_FINANCIAL_NON_EQUITY_TICKERS.has(ticker)) {
    return { kind: "excluded", ticker, reason: "non-equity" };
  }

  // 지수(^)·선물(=F)·환율(=X)·암호화폐(-USD)·NYB 지수
  if (
    ticker.startsWith("^") ||
    ticker.endsWith("=F") ||
    ticker.endsWith("=X") ||
    ticker.endsWith("-USD") ||
    ticker.endsWith(".NYB")
  ) {
    return { kind: "excluded", ticker, reason: ticker.startsWith("^") ? "index" : "macro" };
  }

  if (KNOWN_NON_EQUITY_INDEX_SYMBOLS.has(ticker)) {
    return { kind: "excluded", ticker, reason: "index" };
  }

  if (SEC_FINANCIAL_FOREIGN_ONLY_TICKERS.has(ticker)) {
    return { kind: "foreign-equity", ticker, market: foreignMarketOf(ticker) };
  }
  if (FOREIGN_EQUITY_SUFFIX_RE.test(ticker)) {
    return { kind: "foreign-equity", ticker, market: foreignMarketOf(ticker) };
  }

  if (isSecFinancialsEligibleTicker(ticker)) return { kind: "sec", ticker };

  return { kind: "excluded", ticker, reason: "invalid" };
}

/** 클릭했을 때 재무제표/미지원 안내 패널을 열 대상인가(개별 주식만 true) */
export function isTraderFinancialsOpenable(symbol: string): boolean {
  return resolveTraderFinancialsTarget(symbol).kind !== "excluded";
}
