import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import { normalizeQuakes } from "@/lib/usgsQuakes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 중·러·이·북 감시 판 — USGS 0~5km 천층 지진 프록시.
 *
 * 전 세계에서 최근 7일 안에 규모 2.5 이상이면서 깊이 5km 이하인 지진만 받는다.
 * 화면은 이 목록과 감시 핵시설 반경을 대조해 "반경 안 천층 지진"을 표시한다.
 * 깊이가 얕다는 사실만으로 인공 지진이라고 판정하지 않는다.
 */

const FDSN_URL = "https://earthquake.usgs.gov/fdsnws/event/1/query";
const FETCH_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60_000;
const WINDOW_DAYS = 7;
const MIN_MAG = 2.5;
const MAX_DEPTH_KM = 5;
const LIMIT = 120;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; CRINK shallow-quake watch)";

type CacheEntry = { at: number; quakes: UsgsQuakeRow[] };
let cache: CacheEntry | null = null;

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.usgsQuakes);
  if (limited) return limited;

  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json(
      { quakes: cache.quakes, cached: true, windowDays: WINDOW_DAYS, maxDepthKm: MAX_DEPTH_KM, minMag: MIN_MAG },
      { headers: { "Cache-Control": "public, s-maxage=300" } },
    );
  }

  const startTime = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
  const url = new URL(FDSN_URL);
  url.searchParams.set("format", "geojson");
  url.searchParams.set("starttime", startTime);
  url.searchParams.set("minmagnitude", String(MIN_MAG));
  url.searchParams.set("maxdepth", String(MAX_DEPTH_KM));
  url.searchParams.set("orderby", "time");
  url.searchParams.set("limit", String(LIMIT));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.status === 204) {
      cache = { at: Date.now(), quakes: [] };
      return NextResponse.json(
        { quakes: [], cached: false, windowDays: WINDOW_DAYS, maxDepthKm: MAX_DEPTH_KM, minMag: MIN_MAG },
        { headers: { "Cache-Control": "public, s-maxage=300" } },
      );
    }
    if (!res.ok) throw new Error(`upstream_http_${res.status}`);
    const text = await res.text();
    const quakes = text.trim() ? normalizeQuakes(JSON.parse(text)) : [];
    cache = { at: Date.now(), quakes };
    return NextResponse.json(
      {
        quakes,
        cached: false,
        windowDays: WINDOW_DAYS,
        maxDepthKm: MAX_DEPTH_KM,
        minMag: MIN_MAG,
        attribution: "USGS Earthquake Hazards Program · FDSN Event Web Service",
      },
      { headers: { "Cache-Control": "public, s-maxage=300" } },
    );
  } catch (error) {
    logApiRoute("/api/crink-quakes", "error", "fetch_failed", {
      message: error instanceof Error ? error.name : "unknown",
    });
    return NextResponse.json({ error: "upstream_failed", quakes: [] }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
