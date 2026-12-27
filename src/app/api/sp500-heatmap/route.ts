import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { isApiStubMode } from "@/lib/apiStubMode";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  SP500_HEATMAP_CACHE_KEY,
  SP500_HEATMAP_CACHE_TTL_MS,
  fetchSp500Quotes,
  stubSp500Heatmap,
  type Sp500HeatmapPayload,
} from "@/lib/sp500Quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/sp500-heatmap
 *
 * 트레이더 월 「S&P 500 히트맵」 — 구성 종목 503개 전부의 현재가·전일 대비 등락률·시가총액.
 *  - 기존 시세 라우트와 같은 Yahoo Finance quote를 100종목씩 묶어 부른다(`sp500Quotes.ts`). 유료 API 0원.
 *  - 메모리 캐시 60초 · CDN s-maxage 60초 / stale-while-revalidate 120초. 같은 순간 요청은 한 번만 바깥으로 나간다.
 *  - IP 레이트리밋은 기존 시세 라우트와 같은 RATE_PRESETS.stock.
 *  - 하나도 못 받으면 ok:false + no-store(실패를 캐시하지 않는다).
 */

const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 60, swr: 120 });
let inflight: Promise<Sp500HeatmapPayload> | null = null;

async function build(): Promise<Sp500HeatmapPayload> {
  const result = await fetchSp500Quotes();
  return { ...result, fetchedAt: new Date().toISOString(), cached: false };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.stock);
  if (limited) return limited;

  if (isApiStubMode()) {
    return NextResponse.json(
      { ...stubSp500Heatmap(), fetchedAt: new Date().toISOString(), cached: false },
      { headers: NO_STORE_HEADERS },
    );
  }

  const hit = getCached<Sp500HeatmapPayload>(SP500_HEATMAP_CACHE_KEY);
  if (hit) return NextResponse.json({ ...hit, cached: true }, { headers: PUBLIC_HEADERS });

  try {
    const job =
      inflight ??
      build().finally(() => {
        inflight = null;
      });
    inflight = job;
    const payload = await job;
    if (!payload.ok) {
      logApiRoute("/api/sp500-heatmap", "error", "fetch_failed", { message: payload.error ?? "no quotes" });
      return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
    }
    setCached(SP500_HEATMAP_CACHE_KEY, payload, SP500_HEATMAP_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "S&P 500 시세를 불러오지 못했습니다");
    logApiRoute("/api/sp500-heatmap", "error", "fetch_failed", { message });
    return NextResponse.json(
      {
        ...stubSp500Heatmap(),
        stub: undefined,
        attribution: "Yahoo Finance",
        fetchedAt: new Date().toISOString(),
        cached: false,
        error: message,
      },
      { headers: NO_STORE_HEADERS },
    );
  }
}
