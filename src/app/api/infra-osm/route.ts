import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  buildInfraOsmQuery,
  infraOsmCacheKey,
  INFRA_OSM_ATTRIBUTION,
  parseInfraOsmBbox,
  parseInfraOsmElements,
  type InfraOsmElement,
  type InfraOsmPayload,
} from "@/lib/groundOsmInfra";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

/**
 * GET /api/infra-osm?south=&west=&north=&east=
 *
 * 줌 11+ 확대 화면의 현재 bbox에서 실제 OSM 송전선(power=line)·지중선(cable)·변전소(substation)·
 * 배관(man_made=pipeline)을 Overpass에서 읽어 온다. 유료 API 없음.
 *  - 1시간 메모리 캐시 + CDN 1시간 캐시(수집 부하 방지), IP당 분당 20회 제한.
 *  - bbox가 넓으면(> 2.5°×3.0°) 거부 — 과도한 Overpass 호출 방지.
 *  - 실패하면 빈 목록과 502를 돌려주고 클라이언트는 조용히 폴백한다.
 */

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const FETCH_TIMEOUT_MS = 25_000;
const MEMORY_TTL_MS = 60 * 60 * 1000;
const MEMORY_MAX_ENTRIES = 200;

type CacheEntry = { at: number; payload: InfraOsmPayload };
const memoryCache = new Map<string, CacheEntry>();

const OSM_CDN = publicCacheHeaders(CDN_CACHE.infraOsm);

async function queryOverpass(query: string): Promise<InfraOsmElement[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(OVERPASS_URL, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
    const json = (await res.json()) as { elements?: InfraOsmElement[] };
    return Array.isArray(json.elements) ? json.elements : [];
  } finally {
    clearTimeout(timer);
  }
}

function remember(key: string, payload: InfraOsmPayload, now: number) {
  memoryCache.set(key, { at: now, payload });
  if (memoryCache.size <= MEMORY_MAX_ENTRIES) return;
  // 가장 오래된 것부터 버린다(Map은 삽입 순서 보존)
  for (const [k, v] of memoryCache) {
    if (memoryCache.size <= MEMORY_MAX_ENTRIES) break;
    if (now - v.at >= MEMORY_TTL_MS || memoryCache.size > MEMORY_MAX_ENTRIES) memoryCache.delete(k);
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.infraOsm);
  if (limited) return limited;

  try {
    const sp = new URL(request.url).searchParams;
    const parsed = parseInfraOsmBbox(
      Number(sp.get("south")),
      Number(sp.get("west")),
      Number(sp.get("north")),
      Number(sp.get("east")),
    );
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, lines: [], substations: [], attribution: INFRA_OSM_ATTRIBUTION },
        { status: 400, headers: OSM_CDN },
      );
    }

    const key = infraOsmCacheKey(parsed.bbox);
    const now = Date.now();
    const hit = memoryCache.get(key);
    if (hit && now - hit.at < MEMORY_TTL_MS) {
      return NextResponse.json(
        {
          ...hit.payload,
          count: hit.payload.lines.length,
          substationCount: hit.payload.substations.length,
          cached: true,
          attribution: INFRA_OSM_ATTRIBUTION,
        },
        { headers: OSM_CDN },
      );
    }

    const elements = await queryOverpass(buildInfraOsmQuery(parsed.bbox));
    const payload = parseInfraOsmElements(elements);
    remember(key, payload, now);

    return NextResponse.json(
      {
        ...payload,
        count: payload.lines.length,
        substationCount: payload.substations.length,
        cached: false,
        attribution: INFRA_OSM_ATTRIBUTION,
      },
      { headers: OSM_CDN },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: publicErrorMessage(error, "Overpass failed"),
        lines: [],
        substations: [],
        attribution: INFRA_OSM_ATTRIBUTION,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}

/** vitest 전용 */
export function __resetInfraOsmCacheForTests() {
  memoryCache.clear();
}
