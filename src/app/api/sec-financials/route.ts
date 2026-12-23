import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  loadSecFinancials,
  normalizeSecTicker,
  type SecFinancialsResponse,
} from "@/lib/secFinancials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/sec-financials?ticker=LMT
 *
 * 미국 상장 개별주의 SEC EDGAR 공식 재무 요약(XBRL companyfacts)과 최근 공시 목록(submissions),
 * 연방관보 정책·규제 문서(Federal Register)를 돌려준다. 무료 공식 API만 쓴다 — 추가 유료 API 0원.
 *
 *  - 메모리 캐시 6시간 · CDN s-maxage 6시간 / stale-while-revalidate 12시간.
 *    SEC 공정사용 정책(초당 10건) 안에서 회사당 companyfacts·submissions·연방관보 세 건만 바깥으로 나간다.
 *  - IP 레이트리밋(RATE_PRESETS.secFinancials)을 먼저 건다.
 *  - 원자재·국채·환율·ETF·비상장 티커는 재무제표를 지어내지 않고 200 `supported:false`로 답한다.
 *  - SEC 응답 실패는 `ok:false`와 no-store다 — 실패를 캐시하지 않는다.
 */

const SEC_FINANCIALS_CACHE_TTL_MS = 6 * 60 * 60_000;
const CACHE_KEY = "sec-financials:v1:";
const PUBLIC_HEADERS = publicCacheHeaders(CDN_CACHE.secFinancials);

/** 같은 티커를 동시에 여럿이 부를 때 SEC로 한 번만 나가게 묶는다 */
const inflight = new Map<string, Promise<SecFinancialsResponse>>();

function loadOnce(ticker: string): Promise<SecFinancialsResponse> {
  const running = inflight.get(ticker);
  if (running) return running;
  const job = loadSecFinancials(ticker).finally(() => {
    inflight.delete(ticker);
  });
  inflight.set(ticker, job);
  return job;
}

function errorPayload(ticker: string, message: string, fetchedAt: string): SecFinancialsResponse {
  return {
    ok: false,
    supported: false,
    ticker,
    cik: null,
    companyName: null,
    currency: null,
    standard: null,
    summary: null,
    quarters: [],
    annuals: [],
    filings: [],
    primaryFiling: null,
    policyDocs: [],
    policyDocsStatus: "none",
    concepts: {},
    fetchedAt,
    cached: false,
    error: message,
  };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.secFinancials);
  if (limited) return limited;

  const rawTicker = new URL(request.url).searchParams.get("ticker") ?? "";
  const ticker = rawTicker.trim().toUpperCase();
  if (!ticker) {
    return NextResponse.json(errorPayload("", "ticker_required", new Date().toISOString()), {
      status: 400,
      headers: NO_STORE_HEADERS,
    });
  }

  const cacheKey = `${CACHE_KEY}${normalizeSecTicker(ticker) ?? ticker}`;
  const hit = getCached<SecFinancialsResponse>(cacheKey);
  if (hit) {
    return NextResponse.json({ ...hit, cached: true }, { headers: PUBLIC_HEADERS });
  }

  try {
    const payload = await loadOnce(ticker);
    if (payload.ok) {
      setCached(cacheKey, payload, SEC_FINANCIALS_CACHE_TTL_MS);
      return NextResponse.json({ ...payload, cached: false }, { headers: PUBLIC_HEADERS });
    }
    return NextResponse.json({ ...payload, cached: false }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "SEC EDGAR 재무 자료를 불러오지 못했습니다");
    logApiRoute("/api/sec-financials", "error", "fetch_failed", { message });
    return NextResponse.json(errorPayload(ticker, message, new Date().toISOString()), {
      headers: NO_STORE_HEADERS,
    });
  }
}
