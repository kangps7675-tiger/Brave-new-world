import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  DEFAULT_POWER_THRESHOLDS,
  loadPowerGrid,
  type PowerGridPayload,
  type PowerGridThresholds,
} from "@/lib/powerGrid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/power-grid
 *
 * 영국 Elexon BMRS 시장지수(£/MWh)와 독일 SMARD Day-ahead 도매가(€/MWh)를 함께 준다.
 * 2분 메모리 캐시 + CDN 2분(stale-while-revalidate 5분). 한 시장이 실패해도 나머지는 싣고,
 * 둘 다 실패하면 `ok:false`와 빈 markets다 — 없는 가격은 만들지 않는다. 그때는 CDN에 붙이지 않는다.
 *
 * 경보 기준은 쿼리로 조정할 수 있다: `?ukSpike=150&deSpike=150&changePct=20`
 */

const CACHE_TTL_MS = 120_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 120, swr: 300 });
const MAX_SPIKE = 5_000;
const MAX_CHANGE_PCT = 500;

type PowerGridRouteResponse = PowerGridPayload & { cached: boolean };

function clampNumber(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function thresholdsFromUrl(url: string): PowerGridThresholds {
  const { searchParams } = new URL(url);
  return {
    ukSpikeGbp: clampNumber(searchParams.get("ukSpike"), DEFAULT_POWER_THRESHOLDS.ukSpikeGbp, 1, MAX_SPIKE),
    deSpikeEur: clampNumber(searchParams.get("deSpike"), DEFAULT_POWER_THRESHOLDS.deSpikeEur, 1, MAX_SPIKE),
    change24hPct: clampNumber(searchParams.get("changePct"), DEFAULT_POWER_THRESHOLDS.change24hPct, 1, MAX_CHANGE_PCT),
  };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.powerGrid);
  if (limited) return limited;

  const thresholds = thresholdsFromUrl(request.url);
  const cacheKey = `power-grid:v1:${thresholds.ukSpikeGbp}:${thresholds.deSpikeEur}:${thresholds.change24hPct}`;

  try {
    const hit = getCached<PowerGridPayload>(cacheKey);
    if (hit) {
      const payload: PowerGridRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const payload = await loadPowerGrid({ thresholds });
    if (payload.ok) setCached(cacheKey, payload, CACHE_TTL_MS);
    else logApiRoute("/api/power-grid", "error", "upstream_failed", { message: payload.error ?? "unknown" });

    const response: PowerGridRouteResponse = { ...payload, cached: false };
    return NextResponse.json(response, { headers: payload.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "전력 도매가를 불러오지 못했습니다");
    logApiRoute("/api/power-grid", "error", "build_failed", { message });
    const payload: PowerGridRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      thresholds,
      markets: [],
      failures: [],
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
