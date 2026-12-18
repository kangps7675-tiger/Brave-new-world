import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  BGP_ATTRIBUTION,
  BGP_COMMERCIAL_NOTE,
  BGP_THRESHOLDS,
  RIPESTAT_SITE,
  loadBgpRouting,
  type BgpRoutingPayload,
} from "@/lib/bgpRouting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/bgp-routing
 *
 * RIPEstat `country-resource-stats`(시간별)로 우크라이나·이란·대만·이스라엘·러시아·팔레스타인의
 * 최근 48시간 공지 프리픽스(v4·v6)와 ASN 수를 읽는다. 상류가 실패한 국가는 빼고 failures에 남기며,
 * 여섯 곳 모두 실패하면 `ok:false`와 빈 countries다 — 없는 값을 지어내지 않는다.
 *
 * 5분 메모리 캐시 + CDN 5분(stale-while-revalidate 10분). RIPEstat은 IP당 동시 8요청 제한이라
 * 캐시가 1차 방어다.
 */

const CACHE_KEY = "bgp-routing:v1";
const CACHE_TTL_MS = 5 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type BgpRoutingRouteResponse = BgpRoutingPayload & { cached: boolean };

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.bgpRouting);
  if (limited) return limited;

  try {
    const hit = getCached<BgpRoutingPayload>(CACHE_KEY);
    if (hit) {
      const payload: BgpRoutingRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const payload = await loadBgpRouting();
    if (payload.ok) setCached(CACHE_KEY, payload, CACHE_TTL_MS);
    else logApiRoute("/api/bgp-routing", "error", "upstream_failed", { message: payload.error ?? "unknown" });

    const response: BgpRoutingRouteResponse = { ...payload, cached: false };
    return NextResponse.json(response, { headers: payload.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "BGP 라우팅 자료를 불러오지 못했습니다");
    logApiRoute("/api/bgp-routing", "error", "build_failed", { message });
    const payload: BgpRoutingRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      countries: [],
      failures: [],
      alertCount: 0,
      thresholds: BGP_THRESHOLDS,
      sourceUrl: RIPESTAT_SITE,
      attribution: BGP_ATTRIBUTION,
      commercialNote: BGP_COMMERCIAL_NOTE,
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
