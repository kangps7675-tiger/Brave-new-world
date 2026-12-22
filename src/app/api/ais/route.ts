import { NextResponse } from "next/server";
import type { AisVessel } from "@/data/geoTypes";
import { apiStubResponse } from "@/lib/apiStub";
import { aisQuerySchema, parseSearchParams } from "@/lib/apiQuerySchemas";
import {
  matchesAisClassFilter,
  parseAisClassFilter,
  type AisClassFilter,
} from "@/lib/aisVesselClass";
import { distNmToBbox } from "@/lib/adsbWarmFetch";
import {
  readAisFromD1,
  readAisFromIngestWorker,
} from "@/lib/d1MaritimeAir";
import { clampAisFetchMax } from "@/lib/aisFetchLimits";
import { demoAisVessels } from "@/lib/maritimeAirDemo";
import { pickFairVesselsByCell } from "@/lib/aisGlobalSample";
import { summarizeChokepointShadow } from "@/lib/aisShadowCrossObservation";
import { CDN_CACHE, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AIS_CDN = publicCacheHeaders(CDN_CACHE.ais);

const D1_ATTRIBUTION = "MarineTraffic / Open Waters AIS (via Cloudflare D1 cron warm)";
const WORKER_ATTRIBUTION = "MarineTraffic / Open Waters AIS (via ingest worker)";

type AisBbox = { west: number; south: number; east: number; north: number };

type AisFeed = {
  vessels: AisVessel[];
  count: number;
  receivedAt: string;
  asOf: string | null;
  stale: boolean;
};

type AisShapeContext = {
  max: number;
  worldwide: boolean;
  bbox: AisBbox | null;
  classFilter: AisClassFilter;
};

/**
 * 피드를 클래스·bbox·상한에 맞춰 다듬고 /api/ais 응답 본문을 만든다.
 * - D1 응답의 bbox는 SQL에서 이미 걸러 왔고, 워커 응답은 여기서 거른다(이미 걸러진 것을 다시 거르는 건 무해).
 * - `count`는 필터를 마친 뒤 실제 선박 수다 — 0이면 호출부가 다른 소스로 넘어간다.
 */
function buildAisResponse(
  feed: AisFeed,
  meta: { source: "d1" | "ingest-worker"; attribution: string },
  ctx: AisShapeContext,
): { response: NextResponse; count: number } {
  const { max, worldwide, bbox, classFilter } = ctx;
  let vessels = feed.vessels.filter((v) =>
    matchesAisClassFilter(v.category, classFilter, v.disguised),
  );
  if (bbox) {
    vessels = vessels.filter((v) => {
      if (v.lat < bbox.south || v.lat > bbox.north) return false;
      if (bbox.west <= bbox.east) return v.lng >= bbox.west && v.lng <= bbox.east;
      return v.lng >= bbox.west || v.lng <= bbox.east;
    });
  }
  const shaped = worldwide ? pickFairVesselsByCell(vessels, max) : vessels.slice(0, max);
  // 핵심 해역 지상 AIS 음영 요약 — 상세(항공기·상선 전체) 요청일 때만, 가짜 선박 없이 실제 척수만 센다
  const chokepointShadow =
    classFilter === "all"
      ? summarizeChokepointShadow(vessels, { stale: feed.stale, bbox })
      : [];
  const response = NextResponse.json(
    {
      receivedAt: feed.receivedAt,
      asOf: feed.asOf,
      stale: feed.stale,
      count: shaped.length,
      vessels: shaped,
      chokepointShadow,
      source: meta.source,
      provider: "d1",
      scope: ctx.worldwide ? "world" : "viewport",
      attribution: meta.attribution,
    },
    { headers: AIS_CDN },
  );
  return { response, count: shaped.length };
}

/**
 * GET /api/ais?max=&class=&provider=auto
 * GET /api/ais?lat=&lng=&dist=&max=  — 근접 densify (bbox 필터)
 */
export async function GET(request: Request) {
  const stub = apiStubResponse("ais", request);
  if (stub) return stub;

  const { searchParams } = new URL(request.url);
  const parsed = parseSearchParams(searchParams, aisQuerySchema);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, issues: parsed.issues, vessels: [] },
      { status: 400 },
    );
  }

  const { max: requestedMax, class: classRaw, lat, lng, dist } = parsed.data;
  // 서버 안전 상한 — max=3000이 D1 조회 9000행·600행 경계에 정확히 닿아
  // 19시간 전 스테일 23척만 돌려주던 실서버 장애를 막는다(aisFetchLimits.ts 참조)
  const max = clampAisFetchMax(requestedMax);
  const classFilter = parseAisClassFilter(classRaw ?? null);
  const category =
    classFilter === "military" || classFilter === "commercial"
      ? classFilter
      : "all";

  const worldwide = lat == null || lng == null;
  const bbox =
    !worldwide && lat != null && lng != null
      ? distNmToBbox(lat, lng, dist ?? 250)
      : null;
  const shapeContext: AisShapeContext = { max, worldwide, bbox, classFilter };

  const fromD1 = await readAisFromD1({
    category,
    max,
    west: bbox?.west,
    south: bbox?.south,
    east: bbox?.east,
    north: bbox?.north,
  });
  const d1Stale = Boolean(fromD1 && fromD1.count > 0 && fromD1.stale);
  if (fromD1 && fromD1.count > 0 && !d1Stale) {
    return buildAisResponse(
      fromD1,
      { source: "d1", attribution: D1_ATTRIBUTION },
      shapeContext,
    ).response;
  }

  // D1이 스테일 폴백(48h)이면 그 응답을 바로 내보내지 않는다 — ingest 워커 /ais(최신 D1 스냅샷)로
  // 1회 폴백한다. 실서버 max=3000 장애 때 워커는 같은 시각 888척 신선 데이터를 돌려줬다.
  const fromWorker = await readAisFromIngestWorker({ category, max });
  if (fromWorker && fromWorker.count > 0) {
    const worker = buildAisResponse(
      fromWorker,
      { source: "ingest-worker", attribution: WORKER_ATTRIBUTION },
      shapeContext,
    );
    // 워커가 이 요청의 필터(클래스·bbox) 안에서 한 척도 못 찾았으면 실패로 보고 기존 응답으로 넘어간다
    if (worker.count > 0 || !d1Stale) return worker.response;
  }

  if (d1Stale && fromD1) {
    // 워커도 실패·빈 결과일 때만 기존 D1 스테일 응답을 내보낸다
    return buildAisResponse(
      fromD1,
      { source: "d1", attribution: D1_ATTRIBUTION },
      shapeContext,
    ).response;
  }

  const demo = demoAisVessels(
    classFilter === "disguised" ? "all" : classFilter === "military" || classFilter === "commercial" ? classFilter : "all",
  ).filter((v) => matchesAisClassFilter(v.category, classFilter, v.disguised));

  const demoShaped = worldwide ? pickFairVesselsByCell(demo, max) : demo.slice(0, max);
  return NextResponse.json(
    {
      receivedAt: new Date().toISOString(),
      asOf: null,
      stale: true,
      count: demoShaped.length,
      vessels: demoShaped,
      // demo 표본은 실측이 아니라 음영을 판정하지 않는다 — 빈 배열
      chokepointShadow: [],
      source: "demo",
      provider: "demo",
      demo: true,
      scope: worldwide ? "world" : "viewport",
      attribution: "Demo AIS seed (no D1 snapshot)",
    },
    { headers: AIS_CDN },
  );
}
