import type { SecFinancialsResponse } from "@/lib/secFinancials";

/**
 * `/api/sec-financials` 클라이언트 메모리 캐시.
 *
 * 같은 종목을 다시 눌러도 브라우저가 API를 또 부르지 않게 6시간(서버 CDN 캐시와 같은 기간)
 * 동안 응답을 들고 있는다. 동시에 두 곳(예: 재무제표 드로어와 하단 상세)이 같은 종목을
 * 부르면 진행 중인 요청 하나를 함께 기다린다. `ok:false` 실패 응답은 캐시하지 않는다.
 */

export const STOCK_FINANCIALS_CLIENT_TTL_MS = 6 * 60 * 60_000;

export type StockFinancialsFetch = (
  input: string,
  init?: { cache?: RequestCache },
) => Promise<Response>;

export type StockFinancialsClientErrorCode =
  | "rate_limited"
  | "not_found"
  | "http"
  | "network"
  | "invalid";

export class StockFinancialsClientError extends Error {
  readonly code: StockFinancialsClientErrorCode;
  readonly status: number | null;

  constructor(code: StockFinancialsClientErrorCode, message: string, status: number | null = null) {
    super(message);
    this.name = "StockFinancialsClientError";
    this.code = code;
    this.status = status;
  }
}

type CacheEntry = {
  data: SecFinancialsResponse;
  storedAt: number;
};

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<SecFinancialsResponse>>();
let nowFn: () => number = () => Date.now();

function cacheKey(symbol: string): string {
  return symbol.trim().toUpperCase();
}

export function __resetStockFinancialsClientCacheForTests(): void {
  cache.clear();
  inflight.clear();
  nowFn = () => Date.now();
}

export function __setStockFinancialsClientNowForTests(now: () => number): void {
  nowFn = now;
}

/** 캐시에 신선한 응답이 있으면 돌려준다(네트워크 호출 없음) */
export function peekStockFinancialsClientCache(symbol: string): SecFinancialsResponse | null {
  const key = cacheKey(symbol);
  const hit = cache.get(key);
  if (!hit) return null;
  if (nowFn() - hit.storedAt >= STOCK_FINANCIALS_CLIENT_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.data;
}

export async function loadStockFinancialsClient(
  symbol: string,
  options: { fetchImpl?: StockFinancialsFetch } = {},
): Promise<SecFinancialsResponse> {
  const key = cacheKey(symbol);
  if (!key) throw new StockFinancialsClientError("invalid", "ticker_required");

  const cached = peekStockFinancialsClientCache(key);
  if (cached) return cached;

  const running = inflight.get(key);
  if (running) return running;

  const fetchImpl: StockFinancialsFetch =
    options.fetchImpl ?? ((input, init) => fetch(input, init));
  const job = (async () => {
    let response: Response;
    try {
      response = await fetchImpl(`/api/sec-financials?ticker=${encodeURIComponent(key)}`, {
        cache: "no-store",
      });
    } catch {
      throw new StockFinancialsClientError("network", "network_error");
    }

    let payload: SecFinancialsResponse | null = null;
    try {
      payload = (await response.json()) as SecFinancialsResponse;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      if (response.status === 429) {
        throw new StockFinancialsClientError("rate_limited", "rate_limited", 429);
      }
      if (response.status === 404) {
        throw new StockFinancialsClientError("not_found", "not_found", 404);
      }
      throw new StockFinancialsClientError("http", `http_${response.status}`, response.status);
    }

    if (!payload || typeof payload !== "object" || typeof payload.ok !== "boolean") {
      throw new StockFinancialsClientError("invalid", "invalid_payload");
    }

    // 성공(ok:true)만 캐시 — supported:false도 「대상 아님」이라는 안정적인 답이라 캐시한다.
    if (payload.ok) cache.set(key, { data: payload, storedAt: nowFn() });
    return payload;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, job);
  return job;
}
