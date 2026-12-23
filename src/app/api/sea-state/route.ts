import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { isApiStubMode } from "@/lib/apiStubMode";
import {
  formatPointQuery,
  mergeSeaState,
  parseMarineCurrent,
  parsePointQuery,
  parseWindCurrent,
  type SeaStatePoint,
} from "@/lib/seaState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/sea-state?points=25.2,57.0;13.0,43.0
 *
 * 우회 항로 위 지점들의 지금 파고·너울·바람 (Open-Meteo Marine + Forecast, 무료·키 없음).
 * 외부 호출은 30분에 한 번만 한다. 실패하면 빈 목록 대신 오류를 내려 화면이 "자료 없음"으로 읽게 한다.
 */
const TTL_MS = 30 * 60_000;
const MAX_POINTS = 12;
const ATTRIBUTION = "Sea state: Open-Meteo Marine · ECMWF WAM / wind: Open-Meteo (ICON)";

const cache = new Map<string, { at: number; points: SeaStatePoint[] }>();

const MARINE_URL = "https://marine-api.open-meteo.com/v1/marine";
const WIND_URL = "https://api.open-meteo.com/v1/forecast";

function urls(points: ReadonlyArray<{ lat: number; lng: number }>) {
  const lat = points.map((p) => p.lat.toFixed(2)).join(",");
  const lng = points.map((p) => p.lng.toFixed(2)).join(",");
  return {
    marine: `${MARINE_URL}?latitude=${lat}&longitude=${lng}&current=wave_height,wave_period,swell_wave_height&cell_selection=sea&timezone=GMT`,
    wind: `${WIND_URL}?latitude=${lat}&longitude=${lng}&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m&wind_speed_unit=ms&timezone=GMT`,
  };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  return res.json();
}

export async function GET(request: Request) {
  const { points, invalid } = parsePointQuery(
    new URL(request.url).searchParams.get("points"),
    MAX_POINTS,
  );
  if (invalid) {
    return NextResponse.json({ error: "points 가 필요합니다 (예: 25.2,57.0;13.0,43.0)" }, { status: 400 });
  }
  if (isApiStubMode()) {
    return NextResponse.json({ fetchedAt: new Date().toISOString(), points: [], stub: true, attribution: ATTRIBUTION });
  }

  const key = formatPointQuery(points);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return NextResponse.json(
      { fetchedAt: new Date(hit.at).toISOString(), points: hit.points, cached: true, attribution: ATTRIBUTION },
      { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=600" } },
    );
  }

  const u = urls(points);
  try {
    const [marineRaw, windRaw] = await Promise.all([getJson(u.marine), getJson(u.wind)]);
    const merged = mergeSeaState(points, parseMarineCurrent(marineRaw), parseWindCurrent(windRaw));
    const usable = merged.some((p) => p.hsM !== null || p.windMs !== null);
    if (!usable) throw new Error("Open-Meteo returned no sea values for these points");
    cache.set(key, { at: Date.now(), points: merged });
    return NextResponse.json(
      { fetchedAt: new Date().toISOString(), points: merged, attribution: ATTRIBUTION },
      { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=600" } },
    );
  } catch (error) {
    if (hit) {
      return NextResponse.json(
        {
          fetchedAt: new Date(hit.at).toISOString(),
          points: hit.points,
          cached: true,
          stale: true,
          attribution: ATTRIBUTION,
        },
        { headers: { "Cache-Control": "public, s-maxage=60" } },
      );
    }
    return NextResponse.json(
      { error: publicErrorMessage(error, "Sea state fetch failed"), attribution: ATTRIBUTION },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
