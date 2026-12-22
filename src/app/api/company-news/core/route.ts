import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import type { CoreCompanyNewsPayload } from "@/lib/companyNewsCore";
import { fetchCoreCompanyNews } from "@/lib/companyNewsCoreFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/company-news/core
 *
 * 하단 「속보 피드」 확장 창 [기업] 탭 — 핵심 섹터(방산·반도체·에너지·해운) 상장사 기사 묶음.
 *  - 기존 `/api/company-news` 와 같은 무료 RSS 파이프라인(loadCompanyNews)만 회사별로 부른다. 유료 API 0원.
 *  - 바깥 요청은 CORE_NEWS_CONCURRENCY(3)곳으로 묶고, 30분 메모리 캐시 · CDN 15분 / 유예 30분.
 *  - IP 레이트리밋은 기존 기업 뉴스와 같은 RATE_PRESETS.companyNews.
 *  - 전부 실패하면 ok:false + no-store (실패를 캐시하지 않는다). 일부 실패는 ok:true + 실패 수 공개.
 */

export const CORE_NEWS_CACHE_TTL_MS = 30 * 60_000;
const CACHE_KEY = "company-news-core:v1:all";
const PUBLIC_HEADERS = publicCacheHeaders(CDN_CACHE.companyNews);
let inflight: Promise<CoreCompanyNewsPayload> | null = null;

async function buildPayload(): Promise<CoreCompanyNewsPayload> {
  const result = await fetchCoreCompanyNews();
  return {
    ok: result.ok,
    fetchedAt: new Date().toISOString(),
    cached: false,
    items: result.items,
    sectors: result.sectors,
    sources: result.sources,
  };
}

function failedPayload(fetchedAt: string, error: string): CoreCompanyNewsPayload {
  return {
    ok: false,
    fetchedAt,
    cached: false,
    items: [],
    sectors: [],
    sources: [],
    error,
  };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.companyNews);
  if (limited) return limited;

  const hit = getCached<CoreCompanyNewsPayload>(CACHE_KEY);
  if (hit) {
    return NextResponse.json({ ...hit, cached: true }, { headers: PUBLIC_HEADERS });
  }

  try {
    const job =
      inflight ??
      buildPayload().finally(() => {
        inflight = null;
      });
    inflight = job;
    const payload = await job;
    if (!payload.ok) {
      logApiRoute("/api/company-news/core", "error", "fetch_failed", {
        message: "core_company_news_fetch_failed",
      });
      return NextResponse.json(
        { ...payload, error: "핵심 기업 뉴스를 불러오지 못했습니다" },
        { headers: NO_STORE_HEADERS },
      );
    }
    setCached(CACHE_KEY, payload, CORE_NEWS_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "핵심 기업 뉴스를 불러오지 못했습니다");
    logApiRoute("/api/company-news/core", "error", "fetch_failed", { message });
    return NextResponse.json(failedPayload(new Date().toISOString(), message), {
      headers: NO_STORE_HEADERS,
    });
  }
}
