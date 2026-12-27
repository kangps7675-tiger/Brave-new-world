/**
 * `/api/stock-tickers`와 상태 점검(`dataFreshness.ts`)이 같은 서버 기억을 쓰도록 키를 한곳에 둔다.
 * 시세 목록이나 응답 모양을 바꾸면 버전을 올린다.
 */
export const STOCK_TICKERS_CACHE_KEY = "stock-tickers-v15-marketcap-fresh-asof";
/** 전일대비 등락 기준 — 서버 메모리 캐시 (Yahoo IP 차단 완화) */
export const STOCK_TICKERS_CACHE_TTL_MS = 12 * 60 * 1000;
