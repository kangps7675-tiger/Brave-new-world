import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { currentProductTier } from "@/lib/licensing/layerPrefGate";
import {
  GFW_DEFAULT_LIMIT_PER_KIND,
  GFW_MAX_LIMIT_PER_KIND,
  buildGfwEventsMeta,
  fetchGfwDarkFleetEvents,
  normalizeGfwKinds,
  parseGfwKindsParam,
  resolveGfwDateRange,
  type GfwEventsUnavailable,
} from "@/lib/globalFishingWatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROUTE = "/api/dark-fleet";
const CDN = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

/**
 * GET /api/dark-fleet — Global Fishing Watch 다크 선단 이벤트(AIS 꺼짐 의심·해상 접촉·표류).
 *
 * - GFW_API_TOKEN 은 서버 환경변수에서만 읽는다(NEXT_PUBLIC 금지 · 응답에 싣지 않음).
 * - 토큰이 없으면 업스트림을 부르지 않고 `{ available: false, reason: "token_missing" }`.
 * - GFW 약관은 비상업(CC BY-NC 4.0)만 허용한다 — 유료 티어에서는 license_required 로 막는다.
 * - 응답의 attribution("Powered by Global Fishing Watch.")을 화면에 링크와 함께 표시해야 한다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.darkFleet);
  if (limited) return limited;

  const url = new URL(request.url);
  const kinds = normalizeGfwKinds(parseGfwKindsParam(url.searchParams.get("kinds")) ?? undefined);
  const limitRaw = Number(url.searchParams.get("limit"));
  const limitPerKind =
    Number.isFinite(limitRaw) && limitRaw >= 1
      ? Math.min(GFW_MAX_LIMIT_PER_KIND, Math.floor(limitRaw))
      : GFW_DEFAULT_LIMIT_PER_KIND;

  if (currentProductTier() === "paid") {
    const nowMs = Date.now();
    const unavailable: GfwEventsUnavailable = {
      ...buildGfwEventsMeta(nowMs, kinds, resolveGfwDateRange(nowMs), false),
      available: false,
      reason: "license_required",
      count: 0,
      events: [],
    };
    logApiRoute(ROUTE, "warn", "license_required");
    return NextResponse.json(unavailable, { headers: NO_STORE_HEADERS });
  }

  const token = process.env.GFW_API_TOKEN?.trim() || null;
  const result = await fetchGfwDarkFleetEvents({ token, kinds, limitPerKind });

  if (!result.available) {
    logApiRoute(ROUTE, result.reason === "token_missing" ? "info" : "warn", result.reason);
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  }
  return NextResponse.json(result, { headers: CDN });
}
