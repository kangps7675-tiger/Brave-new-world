import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * USGS 지진 피드 프록시 — 사건 좌표 주변의 천층 진동을 읽는다.
 *
 * 왜 서버를 거치나: 브라우저에서 USGS를 직접 부르면 사건 파일을 열 때마다 외부로 나가고,
 * 응답 형식이 바뀌면 화면이 깨진다. 여기서 필요한 값만 골라 10분 기억한다.
 *
 * 원칙
 *  - USGS가 준 값만 쓴다. 규모·깊이·시각·좌표·기사 주소(url)·유형(type)을 그대로 옮긴다.
 *  - 응답이 비면 빈 배열이다. "지진 없음"과 "못 받음"은 부르는 쪽이 상태 코드로 가른다.
 *  - 폭발은 규모 2.0 아래면 USGS에 안 잡힐 수 있고, 지역 관측망에 따라 누락된다. 화면이 그렇게 적는다.
 */

const FDSN_URL = "https://earthquake.usgs.gov/fdsnws/event/1/query";
const FETCH_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 60;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; USGS FDSN shallow-quake check)";

export type UsgsQuake = UsgsQuakeRow;

type CacheEntry = { at: number; quakes: UsgsQuake[] };
const cache = new Map<string, CacheEntry>();

function finite(value: string | null): number | null {
  if (value == null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** FDSN GeoJSON → 화면이 쓰는 값만. 값이 없으면 null로 둔다. */
export function normalizeQuakes(raw: unknown): UsgsQuake[] {
  const features = (raw as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: UsgsQuake[] = [];
  for (const feature of features) {
    if (!feature || typeof feature !== "object") continue;
    const f = feature as { id?: unknown; properties?: unknown; geometry?: unknown };
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const geometry = (f.geometry ?? {}) as { coordinates?: unknown };
    const coordinates = Array.isArray(geometry.coordinates) ? geometry.coordinates : [];
    const lng = num(coordinates[0]);
    const lat = num(coordinates[1]);
    const depthKm = num(coordinates[2]);
    const time = num(props.time);
    const id = str(f.id);
    if (!id || lat == null || lng == null || time == null) continue;
    out.push({
      id,
      mag: num(props.mag),
      depthKm,
      at: time,
      lat,
      lng,
      place: str(props.place) ?? "",
      url: str(props.url),
      type: str(props.type),
      title: str(props.title),
    });
  }
  return out;
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.usgsQuakes);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const lat = finite(searchParams.get("lat"));
  const lng = finite(searchParams.get("lng"));
  const radiusRaw = finite(searchParams.get("radiusKm"));
  const at = finite(searchParams.get("at"));
  const hoursRaw = finite(searchParams.get("hours"));

  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "lat_lng_required", quakes: [] }, { status: 400 });
  }
  const radiusKm = Math.min(500, Math.max(1, radiusRaw ?? 100));
  const hours = Math.min(72, Math.max(1, hoursRaw ?? 24));
  const centerAt = at != null && at > 0 ? at : Date.now();
  const startTime = new Date(centerAt - hours * 3_600_000).toISOString();
  const endTime = new Date(centerAt + hours * 3_600_000).toISOString();

  const key = [lat.toFixed(2), lng.toFixed(2), radiusKm, Math.round(centerAt / 3_600_000), hours].join(":");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json({ quakes: hit.quakes, cached: true }, { headers: { "Cache-Control": "public, s-maxage=300" } });
  }

  const url = new URL(FDSN_URL);
  url.searchParams.set("format", "geojson");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lng));
  url.searchParams.set("maxradiuskm", String(radiusKm));
  url.searchParams.set("starttime", startTime);
  url.searchParams.set("endtime", endTime);
  url.searchParams.set("minmagnitude", "1.5");
  url.searchParams.set("orderby", "time");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    // FDSN은 결과가 없으면 204(본문 없음)를 준다. 그것도 "확인했고 없음"이다.
    if (res.status === 204) {
      cache.set(key, { at: Date.now(), quakes: [] });
      return NextResponse.json({ quakes: [], cached: false }, { headers: { "Cache-Control": "public, s-maxage=300" } });
    }
    if (!res.ok) throw new Error(`upstream_http_${res.status}`);
    const text = await res.text();
    if (!text.trim()) {
      cache.set(key, { at: Date.now(), quakes: [] });
      return NextResponse.json({ quakes: [], cached: false }, { headers: { "Cache-Control": "public, s-maxage=300" } });
    }
    const quakes = normalizeQuakes(JSON.parse(text));
    if (cache.size >= CACHE_MAX) {
      const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) cache.delete(oldest[0]);
    }
    cache.set(key, { at: Date.now(), quakes });
    return NextResponse.json(
      {
        quakes,
        radiusKm,
        hours,
        startTime,
        endTime,
        attribution: "USGS Earthquake Hazards Program · FDSN Event Web Service",
      },
      { headers: { "Cache-Control": "public, s-maxage=300" } },
    );
  } catch (error) {
    logApiRoute("/api/usgs-quakes", "error", "fetch_failed", {
      message: error instanceof Error ? error.name : "unknown",
    });
    return NextResponse.json({ error: "upstream_failed", quakes: [] }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
