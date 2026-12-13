import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import { enforceIpRateLimit } from "@/lib/apiRateLimit";
import { NO_STORE_HEADERS, publicCacheHeaders, CDN_CACHE } from "@/lib/httpCacheHeaders";
import {
  directoryResults,
  mergeGeocodeResults,
  nominatimHitToResult,
  sortGeocodeHits,
  type NominatimHit,
  type PortSearchResult,
} from "@/lib/portSearch";
import { ensurePortDirectory } from "@/lib/portDirectory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/port-search?q=부산&limit=8
 *
 * 손수 고른 164개 항구 + NGA WPI 3,800개 항구에서 먼저 찾고, 결과가 적으면 Nominatim
 * 지오코딩으로 보완한다. 외부 호출은 서버에서만 하고 3.5초 타임아웃·7일 캐시·IP
 * 레이트리밋을 건다. 실패해도 찾은 항구는 그대로 돌려준다(항로 확인이 멈추지 않게).
 */

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const FETCH_TIMEOUT_MS = 3500;
const GEOCODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const USER_AGENT = "StraitDesk/1.0 (+https://straitdesk.app; port search)";
const MAX_Q = 80;

async function geocode(query: string): Promise<PortSearchResult[]> {
  const url = new URL(NOMINATIM_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("accept-language", "ko,en");
  url.searchParams.set("addressdetails", "1");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      signal: ctrl.signal,
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    });
    if (!res.ok) return [];
    const hits = (await res.json()) as NominatimHit[];
    if (!Array.isArray(hits)) return [];
    return sortGeocodeHits(hits)
      .map((h, i) => nominatimHitToResult(h, i))
      .filter((x): x is PortSearchResult => x !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, { key: "port-search", limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, MAX_Q);
  const limit = Math.min(12, Math.max(1, Math.floor(Number(url.searchParams.get("limit"))) || 8));
  await ensurePortDirectory();
  if (!q) {
    return NextResponse.json(
      { query: q, results: directoryResults("", limit), geocoded: false },
      { headers: NO_STORE_HEADERS },
    );
  }

  const builtin = directoryResults(q, limit);
  // 전 세계 항구 목록에서 충분히 찾았으면 외부 호출을 하지 않는다
  if (builtin.length >= limit) {
    return NextResponse.json(
      { query: q, results: builtin, geocoded: false },
      { headers: NO_STORE_HEADERS },
    );
  }

  let geocoded: PortSearchResult[] = [];
  try {
    const { data } = await cachedFetchJson(`port-search-v1:${q.toLowerCase()}`, GEOCODE_TTL_MS, () => geocode(q));
    geocoded = data;
  } catch {
    geocoded = [];
  }

  return NextResponse.json(
    {
      query: q,
      results: mergeGeocodeResults(builtin, geocoded, limit),
      geocoded: geocoded.length > 0,
      attribution: "Geocoding © OpenStreetMap contributors",
    },
    { headers: publicCacheHeaders(CDN_CACHE.portwatch) },
  );
}
