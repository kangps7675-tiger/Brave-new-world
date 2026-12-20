import { NextResponse } from "next/server";
import { apiStubResponse } from "@/lib/apiStub";
import { aisQuerySchema, parseSearchParams } from "@/lib/apiQuerySchemas";
import {
  matchesAisClassFilter,
  parseAisClassFilter,
} from "@/lib/aisVesselClass";
import { distNmToBbox } from "@/lib/adsbWarmFetch";
import {
  readAisFromD1,
  readAisFromIngestWorker,
} from "@/lib/d1MaritimeAir";
import { demoAisVessels } from "@/lib/maritimeAirDemo";
import { pickFairVesselsByCell } from "@/lib/aisGlobalSample";
import { summarizeChokepointShadow } from "@/lib/aisShadowCrossObservation";
import { CDN_CACHE, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AIS_CDN = publicCacheHeaders(CDN_CACHE.ais);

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

  const { max, class: classRaw, lat, lng, dist } = parsed.data;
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

  const fromD1 = await readAisFromD1({
    category,
    max,
    west: bbox?.west,
    south: bbox?.south,
    east: bbox?.east,
    north: bbox?.north,
  });
  if (fromD1 && fromD1.count > 0) {
    const vessels = fromD1.vessels.filter((v) =>
      matchesAisClassFilter(v.category, classFilter, v.disguised),
    );
    const shaped = worldwide ? pickFairVesselsByCell(vessels, max) : vessels.slice(0, max);
    // 핵심 해역 지상 AIS 음영 요약 — 상세(항공기·상선 전체) 요청일 때만, 가짜 선박 없이 실제 척수만 센다
    const chokepointShadow =
      classFilter === "all" ? summarizeChokepointShadow(vessels, { stale: fromD1.stale, bbox: bbox ?? null }) : [];
    return NextResponse.json(
      {
        receivedAt: fromD1.receivedAt,
        asOf: fromD1.asOf,
        stale: fromD1.stale,
        count: shaped.length,
        vessels: shaped,
        chokepointShadow,
        source: "d1",
        provider: "d1",
        scope: worldwide ? "world" : "viewport",
        attribution: "MarineTraffic / Open Waters AIS (via Cloudflare D1 cron warm)",
      },
      { headers: AIS_CDN },
    );
  }

  const fromWorker = await readAisFromIngestWorker({ category, max });
  if (fromWorker && fromWorker.count > 0) {
    let vessels = fromWorker.vessels.filter((v) =>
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
    const chokepointShadow =
      classFilter === "all" ? summarizeChokepointShadow(vessels, { stale: fromWorker.stale, bbox: bbox ?? null }) : [];
    return NextResponse.json(
      {
        receivedAt: fromWorker.receivedAt,
        asOf: fromWorker.asOf,
        stale: fromWorker.stale,
        count: shaped.length,
        vessels: shaped,
        chokepointShadow,
        source: "ingest-worker",
        provider: "d1",
        scope: worldwide ? "world" : "viewport",
        attribution: "MarineTraffic / Open Waters AIS (via ingest worker)",
      },
      { headers: AIS_CDN },
    );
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
