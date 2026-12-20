import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  buildInfraOsmQuery,
  getInfraOsmMemoryCache,
  infraOsmCacheKey,
  INFRA_OSM_ATTRIBUTION,
  INFRA_OSM_MEMORY_TTL_MS,
  INFRA_OSM_OVERPASS_MIRRORS,
  INFRA_OSM_USER_AGENT,
  parseInfraOsmBbox,
  parseInfraOsmElements,
  setInfraOsmMemoryCache,
  type InfraOsmElement,
} from "@/lib/groundOsmInfra";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

/**
 * GET /api/infra-osm?south=&west=&north=&east=
 *
 * 줌 9+ 확대 화면(또는 선택한 전략시설 반경) bbox에서 실제 OSM 4축 배선—
 * 전력(power=line·minor_line·cable·substation), 배관(man_made=pipeline),
 * 통신·데이터(communication/telecom=line·telecom_exchange·data_center),
 * 철도 인입선(railway=rail, service=spur|siding|industrial·화물선)—을 Overpass에서 읽어 온다.
 * 유료 API 없음.
 *  - Overpass 공개 미러 폴백(overpass-api.de → kumi.systems → private.coffee).
 *  - 1시간 메모리 캐시 + CDN 1시간 캐시(수집 부하 방지), IP당 분당 20회 제한.
 *  - bbox가 넓으면(> 2.5°×3.0°) 거부 — 과도한 Overpass 호출 방지.
 *  - 실패하면 빈 목록과 502를 돌려주고 클라이언트는 조용히 폴백한다.
 */

/** 여러 미러를 합쳐 40초 안에 끝낸다(maxDuration 45초). 한 곳당 최대 25초. */
const TOTAL_BUDGET_MS = 40_000;
const PER_MIRROR_TIMEOUT_MS = 25_000;

const OSM_CDN = publicCacheHeaders(CDN_CACHE.infraOsm);

async function queryOneMirror(
  endpoint: string,
  query: string,
  timeoutMs: number,
): Promise<InfraOsmElement[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent": INFRA_OSM_USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
    // 미러가 200 + HTML 오류 페이지를 주는 경우가 있어 JSON 파싱 실패도 다음 미러로 넘긴다
    const json = (await res.json()) as { elements?: InfraOsmElement[] };
    if (!Array.isArray(json?.elements)) throw new Error("Overpass non-JSON response");
    return json.elements;
  } finally {
    clearTimeout(timer);
  }
}

/** 공개 미러를 순서대로 시도하고, 처음 성공한 곳의 요소와 주소를 돌려준다. */
async function queryOverpass(query: string): Promise<{ elements: InfraOsmElement[]; mirror: string }> {
  const startedAt = Date.now();
  let lastError: unknown = null;
  for (const endpoint of INFRA_OSM_OVERPASS_MIRRORS) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 1_500) break;
    try {
      const elements = await queryOneMirror(
        endpoint,
        query,
        Math.min(PER_MIRROR_TIMEOUT_MS, remaining),
      );
      return { elements, mirror: endpoint };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Overpass failed");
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
        {
          error: parsed.error,
          lines: [],
          substations: [],
          telecomSites: [],
          attribution: INFRA_OSM_ATTRIBUTION,
        },
        { status: 400, headers: OSM_CDN },
      );
    }

    const key = infraOsmCacheKey(parsed.bbox);
    const now = Date.now();
    const hit = getInfraOsmMemoryCache(key, now, INFRA_OSM_MEMORY_TTL_MS);
    if (hit) {
      return NextResponse.json(
        {
          ...hit,
          count: hit.lines.length,
          substationCount: hit.substations.length,
          telecomSiteCount: hit.telecomSites.length,
          cached: true,
          attribution: INFRA_OSM_ATTRIBUTION,
        },
        { headers: OSM_CDN },
      );
    }

    const { elements, mirror } = await queryOverpass(buildInfraOsmQuery(parsed.bbox));
    const payload = parseInfraOsmElements(elements);
    setInfraOsmMemoryCache(key, payload, now);

    return NextResponse.json(
      {
        ...payload,
        count: payload.lines.length,
        substationCount: payload.substations.length,
        telecomSiteCount: payload.telecomSites.length,
        cached: false,
        mirror,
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
        telecomSites: [],
        attribution: INFRA_OSM_ATTRIBUTION,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
