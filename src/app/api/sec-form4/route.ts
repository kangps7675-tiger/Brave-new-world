import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadSecForm4, type SecForm4Payload } from "@/lib/secForm4";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/sec-form4?ticker=LMT
 *
 * 미국 상장 개별주의 최근 90일 SEC Form 4(내부자 지분 변동) 공시를 원문 XML에서 읽어
 * 장내 취득(코드 P)·장내 처분(코드 S) 건수와 금액, 그 밖의 코드 건수를 요약한다.
 *
 *  - 메모리 캐시 6시간 · CDN s-maxage 6시간 / stale-while-revalidate 12시간.
 *  - IP 레이트리밋(RATE_PRESETS.secForm4)을 먼저 건다.
 *  - 자원재·ETF·비상장 티커는 supported:false로 답하고 값을 채우지 않는다.
 *  - 원천 실패는 ok:false와 no-store다 — 실패를 캐시하지 않는다.
 */

const SEC_FORM4_CACHE_TTL_MS = 6 * 60 * 60_000;
const CACHE_KEY = "sec-form4:v1:";
const PUBLIC_HEADERS = publicCacheHeaders(CDN_CACHE.secForm4);

/** 같은 티커를 동시에 여럿이 부를 때 SEC로 한 번만 나가게 묶는다 */
const inflight = new Map<string, Promise<SecForm4Payload>>();

function loadOnce(ticker: string): Promise<SecForm4Payload> {
  const running = inflight.get(ticker);
  if (running) return running;
  const job = loadSecForm4(ticker).finally(() => {
    inflight.delete(ticker);
  });
  inflight.set(ticker, job);
  return job;
}

function errorPayload(ticker: string, message: string, fetchedAt: string): SecForm4Payload {
  return {
    ok: false,
    supported: false,
    ticker,
    cik: null,
    companyName: null,
    fetchedAt,
    summary: null,
    sources: [
      { id: "sec-submissions", ok: false, count: 0, error: message },
      { id: "sec-form4-xml", ok: false, count: 0 },
    ],
    error: message,
  };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.secForm4);
  if (limited) return limited;

  const rawTicker = new URL(request.url).searchParams.get("ticker") ?? "";
  const ticker = rawTicker.trim().toUpperCase();
  if (!ticker) {
    return NextResponse.json(errorPayload("", "ticker_required", new Date().toISOString()), {
      status: 400,
      headers: NO_STORE_HEADERS,
    });
  }

  const cacheKey = `${CACHE_KEY}${ticker}`;
  const hit = getCached<SecForm4Payload>(cacheKey);
  if (hit) {
    return NextResponse.json({ ...hit, cached: true }, { headers: PUBLIC_HEADERS });
  }

  try {
    const payload = await loadOnce(ticker);
    if (payload.ok) {
      setCached(cacheKey, payload, SEC_FORM4_CACHE_TTL_MS);
      return NextResponse.json({ ...payload, cached: false }, { headers: PUBLIC_HEADERS });
    }
    return NextResponse.json({ ...payload, cached: false }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "SEC EDGAR Form 4 자료를 불러오지 못했습니다");
    logApiRoute("/api/sec-form4", "error", "fetch_failed", { message });
    return NextResponse.json(errorPayload(ticker, message, new Date().toISOString()), {
      headers: NO_STORE_HEADERS,
    });
  }
}
