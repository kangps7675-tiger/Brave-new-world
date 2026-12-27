import { NextResponse } from "next/server";
import { apiStubResponse } from "@/lib/apiStub";
import { fetchAdsbMilitary } from "@/lib/adsbWarmFetch";
import { BELLINGCAT_ADSB_ATTRIBUTION, getAdsbApiKey } from "@/lib/adsbClient";
import { readAdsbFromD1, readAdsbFromIngestWorker } from "@/lib/d1MaritimeAir";
import { demoMilAircraft } from "@/lib/maritimeAirDemo";
import { adsbMilQuerySchema, parseSearchParams } from "@/lib/apiQuerySchemas";
import {
  CDN_CACHE,
  NO_STORE_HEADERS,
  publicCacheHeaders,
} from "@/lib/httpCacheHeaders";
import type { MilitaryAircraft } from "@/data/geoTypes";
import {
  countMilitaryRoles,
  coreOperationalCount,
  filterCoreOperationalAircraft,
  withMilitaryRoles,
} from "@/lib/milAircraftRole";
import { dropNonMilitaryAircraft } from "@/lib/milAircraftSanity";
import { detectTankerVipSurges, type TankerVipSurge } from "@/lib/tankerVipSurge";
import { attachAdsbTrackHistory } from "@/lib/tankerSurgeTrailHistory";
import {
  strategicReconContacts,
  tagStrategicReconAircraft,
  type StrategicReconContact,
} from "@/lib/globalMissileWatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ADSB_CDN = publicCacheHeaders(CDN_CACHE.adsb);

/**
 * 기체 배열에 작전 묶음(role)을 붙이고 scope에 맞게 추린다.
 * roleCounts는 거르기 전 전체 기준이라 "전체 302대 중 핵심 78대"를 그대로 보여 줄 수 있다.
 */
function shapeAircraft(
  aircraft: MilitaryAircraft[],
  opts: { max: number; scope: "all" | "core" },
): {
  aircraft: MilitaryAircraft[];
  count: number;
  roleCounts: ReturnType<typeof countMilitaryRoles>;
  coreCount: number;
  totalCount: number;
  tankerVipSurges: TankerVipSurge[];
  /** 지금 전 세계 ADS-B에 잡힌 전략 정찰·핵지휘기(RC-135S·WC-135R·E-6B) — 위치 스냅샷 */
  strategicReconAircraft: StrategicReconContact[];
} {
  // 35차 점검: 군용 근거 없는 여객기·경비행기, 지상 송신기, 가짜 식별번호는 군용기 목록에서 뺀다
  const tagged = tagStrategicReconAircraft(withMilitaryRoles(dropNonMilitaryAircraft(aircraft).kept));
  const selected = opts.scope === "core" ? filterCoreOperationalAircraft(tagged) : tagged;
  const limited = selected.slice(0, opts.max);
  return {
    aircraft: limited,
    count: limited.length,
    roleCounts: countMilitaryRoles(tagged),
    coreCount: coreOperationalCount(tagged),
    totalCount: tagged.length,
    // 화면에 자른 목록이 아니라 받아 온 전체에서 센다 — 권역 밖 기체 때문에 집결이 잘리지 않게
    tankerVipSurges: detectTankerVipSurges(tagged),
    strategicReconAircraft: strategicReconContacts(tagged),
  };
}

/**
 * 집결 신호는 화면 응답 상한과 별개로 넉넉한 목록에서 센다.
 * 군용기 전체가 보통 수백 대라 800이면 전 세계를 덮는다.
 */
const SURGE_SCAN_MIN = 800;

/** 지정학 — 군용기만 (D1 클라우드 로그 우선 → 라이브 → 데모) */
export async function GET(request: Request) {
  const apiKey = getAdsbApiKey();
  if (!apiKey) {
    const stub = apiStubResponse("adsb-mil", request);
    if (stub) return stub;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseSearchParams(searchParams, adsbMilQuerySchema);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, issues: parsed.issues, aircraft: [] },
      { status: 400 },
    );
  }
  const max = parsed.data.max;
  const scope = parsed.data.scope;
  const preferLive = Boolean(parsed.data.live);
  const scanMax = Math.max(max, SURGE_SCAN_MIN);

  if (!preferLive) {
    const fromD1 = await readAdsbFromD1({ mode: "mil", max: scanMax });
    if (fromD1 && fromD1.count > 0) {
      const shaped = shapeAircraft(fromD1.aircraft, { max, scope });
      // 집결 기체의 과거 위치는 D1 이력(adsb_track_history)에서 붙인다 — 없으면 그대로
      const tankerVipSurges = shaped.tankerVipSurges.length > 0
        ? await attachAdsbTrackHistory(shaped.tankerVipSurges)
        : shaped.tankerVipSurges;
      return NextResponse.json(
        {
          receivedAt: fromD1.receivedAt,
          asOf: fromD1.asOf,
          stale: fromD1.stale,
          count: shaped.count,
          aircraft: shaped.aircraft,
          roleCounts: shaped.roleCounts,
          coreCount: shaped.coreCount,
          totalCount: shaped.totalCount,
          tankerVipSurges,
          strategicReconAircraft: shaped.strategicReconAircraft,
          scope,
          attribution: `ADS-B (via Cloudflare D1 cron warm) · ${BELLINGCAT_ADSB_ATTRIBUTION}`,
          source: "d1",
          provider: "d1",
          mode: "military",
          cached: true,
        },
        { headers: ADSB_CDN },
      );
    }
    const fromWorker = await readAdsbFromIngestWorker({ mode: "mil", max: scanMax });
    if (fromWorker && fromWorker.count > 0) {
      const shaped = shapeAircraft(fromWorker.aircraft, { max, scope });
      const tankerVipSurges = shaped.tankerVipSurges.length > 0
        ? await attachAdsbTrackHistory(shaped.tankerVipSurges)
        : shaped.tankerVipSurges;
      return NextResponse.json(
        {
          receivedAt: fromWorker.receivedAt,
          asOf: fromWorker.asOf,
          stale: fromWorker.stale,
          count: shaped.count,
          aircraft: shaped.aircraft,
          roleCounts: shaped.roleCounts,
          coreCount: shaped.coreCount,
          totalCount: shaped.totalCount,
          tankerVipSurges,
          strategicReconAircraft: shaped.strategicReconAircraft,
          scope,
          attribution: `ADS-B mil (via Cloudflare cron worker) · ${BELLINGCAT_ADSB_ATTRIBUTION}`,
          source: "ingest-worker",
          provider: "ingest-worker",
          mode: "military",
          cached: true,
        },
        { headers: ADSB_CDN },
      );
    }
  }

  const mil = await fetchAdsbMilitary(scanMax);
  if (mil.aircraft.length > 0) {
    const liveAttr =
      mil.provider === "adsbx"
        ? "ADSBexchange"
        : mil.provider === "adsb.lol"
          ? "adsb.lol (ODbL)"
          : String(mil.provider ?? "ADS-B");
    const shaped = shapeAircraft(mil.aircraft, { max, scope });

    const liveReceivedAt = new Date().toISOString();
    const tankerVipSurges = shaped.tankerVipSurges.length > 0
      ? await attachAdsbTrackHistory(shaped.tankerVipSurges)
      : shaped.tankerVipSurges;
    return NextResponse.json(
      {
        receivedAt: liveReceivedAt,
        asOf: liveReceivedAt,
        stale: false,
        count: shaped.count,
        aircraft: shaped.aircraft,
        roleCounts: shaped.roleCounts,
        coreCount: shaped.coreCount,
        totalCount: shaped.totalCount,
        tankerVipSurges,
        strategicReconAircraft: shaped.strategicReconAircraft,
        scope,
        attribution: `${liveAttr} · ${BELLINGCAT_ADSB_ATTRIBUTION}`,
        provider: mil.provider,
        source: "live",
        mode: "military",
        ...(mil.capped ? { capped: true } : {}),
      },
      { headers: ADSB_CDN },
    );
  }

  if (mil.capped) {
    // 유료 상한 도달 — 무료 폴백도 비었으면 마지막 성공 스냅샷(D1)이라도 보여 준다
    const snapshot = await readAdsbFromD1({ mode: "mil", max: scanMax });
    if (snapshot && snapshot.count > 0) {
      const shaped = shapeAircraft(snapshot.aircraft, { max, scope });
      const tankerVipSurges = shaped.tankerVipSurges.length > 0
        ? await attachAdsbTrackHistory(shaped.tankerVipSurges)
        : shaped.tankerVipSurges;
      return NextResponse.json(
        {
          receivedAt: snapshot.receivedAt,
          asOf: snapshot.asOf,
          stale: snapshot.stale,
          count: shaped.count,
          aircraft: shaped.aircraft,
          roleCounts: shaped.roleCounts,
          coreCount: shaped.coreCount,
          totalCount: shaped.totalCount,
          tankerVipSurges,
          strategicReconAircraft: shaped.strategicReconAircraft,
          scope,
          attribution: `ADS-B (via Cloudflare D1 cron warm) · ${BELLINGCAT_ADSB_ATTRIBUTION}`,
          source: "d1",
          provider: "d1",
          mode: "military",
          cached: true,
          capped: true,
        },
        { headers: ADSB_CDN },
      );
    }
    const shaped = shapeAircraft([], { max, scope });
    return NextResponse.json(
      {
        ok: false,
        capped: true,
        receivedAt: new Date().toISOString(),
        count: 0,
        aircraft: [],
        roleCounts: shaped.roleCounts,
        coreCount: 0,
        totalCount: 0,
        tankerVipSurges: [],
        strategicReconAircraft: shaped.strategicReconAircraft,
        scope,
        attribution: `ADS-B mil (daily paid API cap reached) · ${BELLINGCAT_ADSB_ATTRIBUTION}`,
        source: "capped",
        provider: "capped",
        mode: "military",
        note: "paid daily cap reached — upstream call skipped",
      },
      { headers: ADSB_CDN },
    );
  }

  const demo = demoMilAircraft().slice(0, max);
  const shaped = shapeAircraft(demo, { max, scope });
  return NextResponse.json(
    {
      receivedAt: new Date().toISOString(),
      asOf: null,
      stale: true,
      count: shaped.count,
      aircraft: shaped.aircraft,
      roleCounts: shaped.roleCounts,
      coreCount: shaped.coreCount,
      totalCount: shaped.totalCount,
      // 데모 시드로는 집결 경보를 만들지 않는다
      tankerVipSurges: [],
      strategicReconAircraft: shaped.strategicReconAircraft,
      scope,
      attribution: `ADS-B mil demo · ${BELLINGCAT_ADSB_ATTRIBUTION}`,
      source: "demo",
      provider: "demo",
      mode: "military",
      demo: true,
      note: mil.error || "live empty — showing demo seeds",
    },
    { headers: NO_STORE_HEADERS },
  );
}
