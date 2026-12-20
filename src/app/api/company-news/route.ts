import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadCompanyNews, type CompanyNewsResult } from "@/lib/companyNews";
import { normalizeSecTicker } from "@/lib/secFinancials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/company-news?ticker=LMT&name=Lockheed%20Martin%20Corp
 *
 * 자산 카드 모달 하단 「기업 뉴스」 — 무료 공개 RSS(Google News, 모자라면 Bing News)만 쓴다.
 *  - 메모리 캐시 30분 · CDN s-maxage 15분 / stale-while-revalidate 30분.
 *  - IP 레이트리밋(RATE_PRESETS.companyNews).
 *  - 주식 형식이 아닌 기호는 바깥 요청 없이 빈 목록으로 답한다.
 *  - 두 RSS 모두 실패하면 ok:false + no-store — 실패를 캐시하지 않는다.
 */

const COMPANY_NEWS_CACHE_TTL_MS = 30 * 60_000;
const CACHE_KEY = "company-news:v1:";
const PUBLIC_HEADERS = publicCacheHeaders(CDN_CACHE.companyNews);
const inflight = new Map<string, Promise<CompanyNewsResult>>();

function cleanNameParam(raw: string | null): string {
  return (raw ?? "")
    .replace(/[<>{}[\]\\\r\n\t]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function loadOnce(ticker: string, name: string): Promise<CompanyNewsResult> {
  const key = `${ticker}:${name}`;
  const running = inflight.get(key);
  if (running) return running;
  const job = loadCompanyNews(ticker, name).finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, job);
  return job;
}

function emptyPayload(ticker: string, companyName: string, fetchedAt: string, error?: string) {
  return {
    ok: !error,
    ticker,
    companyName: companyName || null,
    items: [] as CompanyNewsResult["items"],
    provider: null as CompanyNewsResult["provider"],
    sources: [] as CompanyNewsResult["sources"],
    fetchedAt,
    cached: false,
    ...(error ? { error } : {}),
  };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.companyNews);
  if (limited) return limited;

  const url = new URL(request.url);
  const rawTicker = (url.searchParams.get("ticker") ?? "").trim().toUpperCase();
  const normalized = normalizeSecTicker(rawTicker);
  if (!rawTicker || !normalized) {
    return NextResponse.json(emptyPayload(rawTicker, "", new Date().toISOString()), { headers: NO_STORE_HEADERS });
  }
  const name = cleanNameParam(url.searchParams.get("name"));
  const cacheKey = `${CACHE_KEY}${normalized}:${name.toLowerCase()}`;
  const hit = getCached<Record<string, unknown>>(cacheKey);
  if (hit) {
    return NextResponse.json({ ...hit, cached: true }, { headers: PUBLIC_HEADERS });
  }

  try {
    const result = await loadOnce(normalized, name);
    const payload = {
      ok: true,
      ticker: normalized,
      companyName: name || null,
      items: result.items,
      provider: result.provider,
      sources: result.sources,
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
    setCached(cacheKey, payload, COMPANY_NEWS_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "기업 뉴스를 불러오지 못했습니다");
    logApiRoute("/api/company-news", "error", "fetch_failed", { message });
    return NextResponse.json(emptyPayload(normalized, name, new Date().toISOString(), message), {
      headers: NO_STORE_HEADERS,
    });
  }
}
