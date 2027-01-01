import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { isApiStubMode } from "@/lib/apiStubMode";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { parseHeatmapUniverse, heatmapUniverseSymbols, type HeatmapUniverse } from "@/lib/nasdaq100";
import {
  SP500_HEATMAP_CACHE_TTL_MS,
  fetchSp500Quotes,
  heatmapCacheKey,
  stubSp500Heatmap,
  type Sp500HeatmapPayload,
} from "@/lib/sp500Quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/sp500-heatmap            — 트레이더 월 「S&P 500 히트맵」(기본): 구성 종목 503개 전부
 * GET /api/sp500-heatmap?universe=nasdaq100 — 「나스닥 100 히트맵」: 구성 종목 101개(100개 회사)
 *
 *  - 기존 시세 라우트와 같은 Yahoo Finance quote를 100종목씩 묶어 부른다(`sp500Quotes.ts`). 유료 API 0원.
 *  - 나스닥 100은 101종목이라 2묶음뿐이고, S&P 500 기본 진입 때는 이 유니버스를 부르지 않는다(추가 호출 0회).
 *  - 메모리 캐시 60초 · CDN s-maxage 60초 / stale-while-revalidate 120초. 유니버스별 캐시를 따로 둔다.
 *    같은 순간 같은 유니버스 요청은 한 번만 바깥으로 나간다(유니버스별 inflight).
 *  - IP 레이트리밋은 기존 시세 라우트와 같은 RATE_PRESETS.stock.
 *  - 하나도 못 받으면 ok:false + no-store(실패를 캐시하지 않는다).
 */

const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 60, swr: 120 });
const inflight = new Map<HeatmapUniverse, Promise<Sp500HeatmapPayload>>();

async function build(universe: HeatmapUniverse): Promise<Sp500HeatmapPayload> {
  const result = await fetchSp500Quotes(undefined, heatmapUniverseSymbols(universe));
  return { ...result, fetchedAt: new Date().toISOString(), cached: false };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.stock);
  if (limited) return limited;

  const universe = parseHeatmapUniverse(new URL(request.url).searchParams.get("universe"));
  const cacheKey = heatmapCacheKey(universe);

  if (isApiStubMode()) {
    return NextResponse.json(
      { ...stubSp500Heatmap(universe), fetchedAt: new Date().toISOString(), cached: false },
      { headers: NO_STORE_HEADERS },
    );
  }

  const hit = getCached<Sp500HeatmapPayload>(cacheKey);
  if (hit) return NextResponse.json({ ...hit, cached: true }, { headers: PUBLIC_HEADERS });

  try {
    let job = inflight.get(universe);
    if (!job) {
      job = build(universe).finally(() => {
        inflight.delete(universe);
      });
      inflight.set(universe, job);
    }
    const payload = await job;
    if (!payload.ok) {
      logApiRoute("/api/sp500-heatmap", "error", "fetch_failed", {
        message: payload.error ?? "no quotes",
        universe,
      });
      return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
    }
    setCached(cacheKey, payload, SP500_HEATMAP_CACHE_TTL_MS);
    return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "히트맵 시세를 불러오지 못했습니다");
    logApiRoute("/api/sp500-heatmap", "error", "fetch_failed", { message, universe });
    return NextResponse.json(
      {
        ...stubSp500Heatmap(universe),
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
