import { NextResponse } from "next/server";
import { apiStubResponse } from "@/lib/apiStub";
import {
  adsbAuthHeaders,
  adsbLolTrafficUrl,
  civilianTrafficUrl,
  extractAircraftList,
  getAdsbApiKey,
  normalizeAdsbAircraft,
  readAdsbJsonBody,
  type TrackedAircraft,
} from "@/lib/adsbClient";
import { distNmToBbox, fetchAdsbCivilianHubs } from "@/lib/adsbWarmFetch";
import { readAdsbFromD1, readAdsbFromIngestWorker } from "@/lib/d1MaritimeAir";
import { pickFairByCell } from "@/lib/aisGlobalSample";
import { demoCivAircraft } from "@/lib/maritimeAirDemo";
import { adsbTrafficQuerySchema, parseSearchParams } from "@/lib/apiQuerySchemas";
import {
  CDN_CACHE,
  NO_STORE_HEADERS,
  publicCacheHeaders,
} from "@/lib/httpCacheHeaders";
import { fetchOpenSky, openSkyCredentialsFromEnv } from "@/lib/openSkyAuth";
import { fetchOpenSkyWorldwideCivil } from "@/lib/openSkyWorld";
import { reservePaidApiCall } from "@/lib/paidApiGuard";
import { coolingDown, noteUpstreamFailure, noteUpstreamSuccess } from "@/lib/upstreamCooldown";
import {
  hasOpenSkyCredentials,
  openSkyBboxAround,
  openSkyStatesUrl,
  parseOpenSkyTraffic,
  type OpenSkyBbox,
} from "@/lib/openSkyTraffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * OpenSky 전세계 스냅숏은 25초까지 기다린다. 플랫폼 기본 제한이 그보다 짧으면
 * 정상 응답을 받고도 함수가 잘려 "요청 중단"만 남는다 — 여유를 명시해 둔다.
 */
export const maxDuration = 30;

const ADSB_CDN = publicCacheHeaders(CDN_CACHE.adsb);
const OPENSKY_CACHE_MS = 60_000;
const OPENSKY_MIN_UPSTREAM_INTERVAL_MS = 30_000;
/** Global query = 4 credits. Standard tier 4000/day → ~90s keeps headroom. */
const OPENSKY_WORLD_CACHE_MS = 90_000;
const OPENSKY_WORLD_MIN_INTERVAL_MS = 90_000;
const OPENSKY_TIMEOUT_MS = 10_000;
/** 전세계 응답은 수 MB 라 18초로는 늘 타임아웃이었다(운영 로그 `timeout`) */
const OPENSKY_WORLD_TIMEOUT_MS = 25_000;
/** OpenSky는 한 사이트다 — 403·429가 오면 바운딩박스든 전세계든 함께 쉰다 */
const OPENSKY_KEY = "opensky-network.org";

/** 막힌 OpenSky를 계속 두드리지 않는다 — 들어가는 순간 한 줄만 남긴다 */
function noteOpenSkyFailure(
  status: number | null,
  scope: "bbox" | "world",
  kind: "network" | "status" = "status",
): void {
  const { entered, entry } = noteUpstreamFailure(OPENSKY_KEY, { status, kind: kind === "network" ? "network" : undefined });
  if (entered && entry) {
    console.warn(
      `[adsb-traffic] OpenSky ${status ?? "연결 실패"} — ${Math.round((entry.until - Date.now()) / 60_000)}분 동안 ${scope} 호출을 건너뛴다`,
    );
  }
}

/** 연결 끊김(DNS·TCP·TLS)인가 — 쿨다운을 걸 판단에 쓴다 */
function isNetworkError(note: string | null): boolean {
  return note === "network" || note === "timeout";
}

type OpenSkyCache = {
  key: string;
  at: number;
  aircraft: TrackedAircraft[];
  bbox: OpenSkyBbox | null;
  rateLimitRemaining: string | null;
  scope: "bbox" | "world";
};

type WorldCivCache = {
  at: number;
  aircraft: TrackedAircraft[];
  provider: string;
  /** 유료 adsbx 후보를 상한 때문에 건너뛰었는가 */
  capped?: boolean;
};

let openSkyCache: OpenSkyCache | null = null;
let lastOpenSkyFetchAt = 0;
let lastOpenSkyWorldFetchAt = 0;
/** 전세계 OpenSky 조회가 비었던 이유 — 응답에 실어 운영에서 원인을 볼 수 있게 한다 (성공하면 null) */
let lastOpenSkyWorldNote: string | null = null;
let worldCivCache: WorldCivCache | null = null;
let pendingWorldCiv: Promise<WorldCivCache | null> | null = null;
let pendingOpenSky: {
  key: string;
  promise: Promise<OpenSkyCache | null>;
} | null = null;

function bboxKey(bbox: OpenSkyBbox): string {
  return [bbox.lamin, bbox.lomin, bbox.lamax, bbox.lomax].join(":");
}

async function fetchOpenSkyTraffic(
  lat: number,
  lng: number,
  max: number,
): Promise<OpenSkyCache | null> {
  if (!hasOpenSkyCredentials()) return null;
  const bbox = openSkyBboxAround(lat, lng);
  const key = bboxKey(bbox);
  const now = Date.now();
  if (coolingDown(OPENSKY_KEY, now)) return null;
  if (openSkyCache?.key === key && now - openSkyCache.at < OPENSKY_CACHE_MS) {
    return openSkyCache;
  }
  if (pendingOpenSky?.key === key) return pendingOpenSky.promise;
  if (pendingOpenSky) return null;
  // One server process may serve many users. Bound total OpenSky credit burn.
  if (now - lastOpenSkyFetchAt < OPENSKY_MIN_UPSTREAM_INTERVAL_MS) return null;

  // 일일 상한(유료·크레딧 원천) — 상한에 닿았으면 OpenSky 를 부르지 않는다
  const guard = await reservePaidApiCall("opensky");
  if (!guard.allowed) return null;

  lastOpenSkyFetchAt = now;
  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OPENSKY_TIMEOUT_MS);
    try {
      const { response } = await fetchOpenSky(openSkyStatesUrl(bbox), {
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "StraitDesk/1.0 OpenSky globe traffic",
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        noteOpenSkyFailure(response.status, "bbox");
        return null;
      }
      const payload = (await response.json()) as { states?: unknown; time?: number };
      const aircraft = parseOpenSkyTraffic(payload.states, { time: payload.time, max });
      if (aircraft.length === 0) return null;
      noteUpstreamSuccess(OPENSKY_KEY);
      const entry: OpenSkyCache = {
        key,
        at: Date.now(),
        aircraft,
        bbox,
        rateLimitRemaining: response.headers.get("X-Rate-Limit-Remaining"),
        scope: "bbox",
      };
      openSkyCache = entry;
      return entry;
    } catch {
      noteOpenSkyFailure(null, "bbox", "network");
      return null;
    } finally {
      clearTimeout(timer);
      pendingOpenSky = null;
    }
  })();
  pendingOpenSky = { key, promise };
  return promise;
}

async function fetchOpenSkyWorldwide(max: number): Promise<OpenSkyCache | null> {
  const key = "world";
  const now = Date.now();
  if (coolingDown(OPENSKY_KEY, now)) {
    // 쉬는 동안에도 이유는 그대로 보여 준다(연결 끊김이면 "network")
    lastOpenSkyWorldNote = lastOpenSkyWorldNote ?? "cooldown";
    return null;
  }
  if (
    openSkyCache?.key === key &&
    openSkyCache.scope === "world" &&
    now - openSkyCache.at < OPENSKY_WORLD_CACHE_MS
  ) {
    return {
      ...openSkyCache,
      aircraft: pickFairByCell(openSkyCache.aircraft, max),
    };
  }
  if (pendingOpenSky?.key === key) return pendingOpenSky.promise;
  if (pendingOpenSky) {
    lastOpenSkyWorldNote = "busy";
    return null;
  }
  if (now - lastOpenSkyWorldFetchAt < OPENSKY_WORLD_MIN_INTERVAL_MS) {
    if (openSkyCache?.scope === "world") {
      return {
        ...openSkyCache,
        aircraft: pickFairByCell(openSkyCache.aircraft, max),
      };
    }
    lastOpenSkyWorldNote = lastOpenSkyWorldNote ?? "throttled";
    return null;
  }

  // 일일 상한 — 상한에 닿았으면 OpenSky 전세계 스냅숏을 부르지 않는다
  const worldGuard = await reservePaidApiCall("opensky");
  if (!worldGuard.allowed) {
    lastOpenSkyWorldNote = "capped";
    return null;
  }

  lastOpenSkyWorldFetchAt = now;
  const promise = (async () => {
    try {
      const result = await fetchOpenSkyWorldwideCivil({
        credentials: openSkyCredentialsFromEnv(),
        max,
        timeoutMs: OPENSKY_WORLD_TIMEOUT_MS,
        // 전역뷰에서 대양·남반구가 비지 않게 셀을 촘촘히
        cellDeg: 5,
        perCell: 36,
      });
      if (result.error || result.aircraft.length === 0) {
        lastOpenSkyWorldNote = `${result.error ?? "empty"}${result.detail ? ` [${result.detail}]` : ""}`;
        if (result.detail) console.warn(`[adsb-traffic] OpenSky world ${result.error} — ${result.detail}`);
        if (result.status === 401 || result.status === 403 || result.status === 429) {
          noteOpenSkyFailure(result.status, "world");
        } else if (isNetworkError(result.error)) {
          // 연결이 죽은 회선에서는 다음 요청도 똑같이 25초를 버린다 — 잠시 쉬고 D1 로 답한다
          noteOpenSkyFailure(null, "world", "network");
        }
        return null;
      }
      const entry: OpenSkyCache = {
        key,
        at: Date.now(),
        aircraft: result.aircraft,
        bbox: null,
        rateLimitRemaining: result.rateLimitRemaining,
        scope: "world",
      };
      openSkyCache = entry;
      lastOpenSkyWorldNote = null;
      noteUpstreamSuccess(OPENSKY_KEY);
      return entry;
    } finally {
      pendingOpenSky = null;
    }
  })();
  pendingOpenSky = { key, promise };
  return promise;
}

const WORLD_CIV_CACHE_MS = 45_000;

async function fetchWorldwideCiv(max: number): Promise<WorldCivCache | null> {
  const now = Date.now();
  if (worldCivCache && now - worldCivCache.at < WORLD_CIV_CACHE_MS) {
    return {
      ...worldCivCache,
      aircraft: pickFairByCell(worldCivCache.aircraft, max),
    };
  }
  if (pendingWorldCiv) return pendingWorldCiv;
  pendingWorldCiv = (async () => {
    // 마지막 폴백이다 — 허브를 다 부르면 adsb.lol 하루 500회 한도를 금방 넘는다.
    // 실행마다 돌려 가며 몇 곳만 받고, 넓은 그림은 D1(OpenSky·허브 회전)이 맡는다.
    // 15거점 중 6곳이라 이 호출 한 번으로도 전 대륙이 걸린다(순차 1.1초 간격, 약 7초).
    const civ = await fetchAdsbCivilianHubs({
      maxPerHub: 40,
      maxTotal: max,
      maxHubs: 6,
      tickIndex: Math.floor(Date.now() / 60_000),
    });
    if (civ.aircraft.length === 0) return null;
    const entry = {
      at: Date.now(),
      aircraft: pickFairByCell(civ.aircraft, max),
      provider: civ.provider,
      ...(civ.capped ? { capped: true } : {}),
    };
    worldCivCache = entry;
    return entry;
  })().finally(() => {
    pendingWorldCiv = null;
  });
  return pendingWorldCiv;
}

/**
 * 민간 항적. lat/lng 가 없으면 전 세계 스냅샷.
 * GET /api/adsb-traffic?max=
 * GET /api/adsb-traffic?lat=&lng=&dist=&max=
 */
export async function GET(request: Request) {
  const apiKey = getAdsbApiKey();
  if (!apiKey) {
    const stub = apiStubResponse("adsb-traffic", request);
    if (stub) return stub;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseSearchParams(searchParams, adsbTrafficQuerySchema);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, issues: parsed.issues, aircraft: [] },
      { status: 400 },
    );
  }
  const { lat, lng, dist, max, live } = parsed.data;
  const preferLive = Boolean(live);
  const worldwide = lat == null || lng == null;

  if (worldwide) {
    // OpenSky OAuth: 전 세계 states/all (4 credits). ADSBX 키 없이도 글로브에 민항이 뜬다.
    const openSkyWorld = await fetchOpenSkyWorldwide(max);
    if (openSkyWorld && openSkyWorld.aircraft.length > 0) {
      const aircraft = pickFairByCell(openSkyWorld.aircraft, max);
      return NextResponse.json(
        {
          receivedAt: new Date(openSkyWorld.at).toISOString(),
          asOf: new Date(openSkyWorld.at).toISOString(),
          stale: false,
          count: aircraft.length,
          aircraft,
          attribution: "The OpenSky Network (worldwide)",
          source: "https://opensky-network.org/",
          provider: "opensky",
          mode: "civilian",
          scope: "world",
          cached: Date.now() - openSkyWorld.at > 1_000,
          rateLimitRemaining: openSkyWorld.rateLimitRemaining,
        },
        { headers: ADSB_CDN },
      );
    }

    if (!preferLive) {
      const fromD1 = await readAdsbFromD1({ mode: "civ", max });
      if (fromD1 && fromD1.count > 0) {
        const aircraft = pickFairByCell(fromD1.aircraft, max);
        return NextResponse.json(
          {
            receivedAt: fromD1.receivedAt,
            asOf: fromD1.asOf,
            stale: fromD1.stale,
            count: aircraft.length,
            aircraft,
            attribution: "ADS-B civilian worldwide (via Cloudflare D1 cron warm)",
            source: "d1",
            provider: "d1",
            mode: "civilian",
            scope: "world",
            openskyNote: lastOpenSkyWorldNote,
            excluded: "military (dbFlags & 1)",
            cached: true,
          },
          { headers: ADSB_CDN },
        );
      }
      const fromWorker = await readAdsbFromIngestWorker({ mode: "civ", max });
      if (fromWorker && fromWorker.count > 0) {
        const aircraft = pickFairByCell(fromWorker.aircraft, max);
        return NextResponse.json(
          {
            receivedAt: fromWorker.receivedAt,
            asOf: fromWorker.asOf,
            stale: fromWorker.stale,
            count: aircraft.length,
            aircraft,
            attribution: "ADS-B civ worldwide (via Cloudflare cron worker)",
            source: "ingest-worker",
            provider: "ingest-worker",
            mode: "civilian",
            scope: "world",
            openskyNote: lastOpenSkyWorldNote,
            excluded: "military (dbFlags & 1)",
            cached: true,
          },
          { headers: ADSB_CDN },
        );
      }
    }

    const liveWorld = await fetchWorldwideCiv(max);
    if (liveWorld && liveWorld.aircraft.length > 0) {
      const aircraft = pickFairByCell(liveWorld.aircraft, max);
      return NextResponse.json(
        {
          receivedAt: new Date(liveWorld.at).toISOString(),
          asOf: new Date(liveWorld.at).toISOString(),
          stale: false,
          count: aircraft.length,
          aircraft,
          attribution:
            liveWorld.provider === "adsbx-all"
              ? "ADSBexchange worldwide"
              : "adsb.lol worldwide hubs (ODbL)",
          source: "live",
          provider: liveWorld.provider,
          mode: "civilian",
          scope: "world",
          openskyNote: lastOpenSkyWorldNote,
          excluded: "military (dbFlags & 1)",
          cached: Date.now() - liveWorld.at > 1_000,
          ...(liveWorld.capped ? { capped: true } : {}),
        },
        { headers: ADSB_CDN },
      );
    }
    const demo = pickFairByCell(demoCivAircraft(), max);
    const worldCapped = lastOpenSkyWorldNote === "capped";
    return NextResponse.json(
      {
        receivedAt: new Date().toISOString(),
        asOf: null,
        stale: true,
        count: demo.length,
        aircraft: demo,
        attribution: "ADS-B civ demo",
        source: "demo",
        provider: "demo",
        mode: "civilian",
        scope: "world",
        demo: true,
        ...(worldCapped ? { capped: true, ok: false } : {}),
        note: "worldwide live empty — showing demo seeds",
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  const bbox = distNmToBbox(lat, lng, dist);

  const openSky = await fetchOpenSkyTraffic(lat, lng, max);
  if (openSky) {
    return NextResponse.json(
      {
        receivedAt: new Date(openSky.at).toISOString(),
        asOf: new Date(openSky.at).toISOString(),
        stale: false,
        count: openSky.aircraft.length,
        aircraft: openSky.aircraft,
        attribution: "The OpenSky Network",
        source: "https://opensky-network.org/",
        provider: "opensky",
        mode: "civilian",
        bbox: openSky.bbox,
        cached: Date.now() - openSky.at > 1_000,
        rateLimitRemaining: openSky.rateLimitRemaining,
      },
      { headers: ADSB_CDN },
    );
  }

  if (!preferLive) {
    const fromD1 = await readAdsbFromD1({
      mode: "civ",
      max,
      ...bbox,
    });
    if (fromD1 && fromD1.count > 0) {
      return NextResponse.json(
        {
          receivedAt: fromD1.receivedAt,
          asOf: fromD1.asOf,
          stale: fromD1.stale,
          count: fromD1.count,
          aircraft: fromD1.aircraft,
          attribution: "ADS-B civilian hubs (via Cloudflare D1 cron warm)",
          source: "d1",
          provider: "d1",
          mode: "civilian",
          excluded: "military (dbFlags & 1)",
          cached: true,
          bbox,
        },
        { headers: ADSB_CDN },
      );
    }
    const fromWorker = await readAdsbFromIngestWorker({
      mode: "civ",
      max,
      ...bbox,
    });
    if (fromWorker && fromWorker.count > 0) {
      return NextResponse.json(
        {
          receivedAt: fromWorker.receivedAt,
          asOf: fromWorker.asOf,
          stale: fromWorker.stale,
          count: fromWorker.count,
          aircraft: fromWorker.aircraft,
          attribution: "ADS-B civ (via Cloudflare cron worker)",
          source: "ingest-worker",
          provider: "ingest-worker",
          mode: "civilian",
          excluded: "military (dbFlags & 1)",
          cached: true,
          bbox,
        },
        { headers: ADSB_CDN },
      );
    }
  }

  const primary = civilianTrafficUrl(lat, lng, dist);
  // 키 호출(adsbx)이 실패하거나 비어 있으면 ODbL 소스(adsb.lol)로 한 번 더 — 곧바로 데모로 가지 않는다
  const candidates: Array<{ url: string; source: "adsbx" | "adsb.lol" }> =
    primary.source === "adsbx" ? [primary, adsbLolTrafficUrl(lat, lng, dist)] : [primary];

  let capped = false;
  for (const { url, source } of candidates) {
    if (source === "adsbx") {
      // 유료 상한에 닿았으면 upstream 을 부르지 않고 무료 ODbL 후보로 내려간다
      const guard = await reservePaidApiCall("adsb");
      if (!guard.allowed) {
        capped = true;
        continue;
      }
    }
    try {
      const response = await fetch(url, {
        cache: "no-store",
        headers: adsbAuthHeaders(source === "adsbx" ? apiKey : null),
      });
      if (!response.ok) continue;
      const payload = (await readAdsbJsonBody(response)) as {
        ac?: unknown[];
        aircraft?: unknown[];
      };
      const aircraft: TrackedAircraft[] = [];
      for (const raw of extractAircraftList(payload as never)) {
        const item = normalizeAdsbAircraft(raw, { excludeMilitary: true });
        if (!item) continue;
        aircraft.push(item);
        if (aircraft.length >= max) break;
      }
      if (aircraft.length > 0) {
        return NextResponse.json(
          {
            receivedAt: new Date().toISOString(),
            asOf: new Date().toISOString(),
            stale: false,
            count: aircraft.length,
            aircraft,
            // 실제 응답한 소스를 그대로 표기한다 — 폴백이 바뀌면 표기도 바뀌어야 한다
            attribution:
              source === "adsbx" ? "ADSBexchange" : "adsb.lol (ODbL)",
            source: url,
            provider: source,
            mode: "civilian",
            excluded: "military (dbFlags & 1)",
            ...(capped ? { capped: true } : {}),
          },
          { headers: ADSB_CDN },
        );
      }
    } catch {
      // 다음 후보로
    }
  }

  if (capped) {
    // 유료 상한 도달 — 마지막 성공 스냅샷(D1)이라도 보여 준다. live 요청이면 위에서 D1 을 건너뛰었다
    if (preferLive) {
      const snapshot = await readAdsbFromD1({ mode: "civ", max, ...bbox });
      if (snapshot && snapshot.count > 0) {
        return NextResponse.json(
          {
            receivedAt: snapshot.receivedAt,
            asOf: snapshot.asOf,
            stale: snapshot.stale,
            count: snapshot.count,
            aircraft: snapshot.aircraft,
            attribution: "ADS-B civilian hubs (via Cloudflare D1 cron warm)",
            source: "d1",
            provider: "d1",
            mode: "civilian",
            excluded: "military (dbFlags & 1)",
            cached: true,
            capped: true,
            bbox,
          },
          { headers: ADSB_CDN },
        );
      }
    }
    return NextResponse.json(
      {
        ok: false,
        capped: true,
        receivedAt: new Date().toISOString(),
        count: 0,
        aircraft: [],
        attribution: "ADS-B (daily paid API cap reached)",
        source: "capped",
        provider: "capped",
        mode: "civilian",
        bbox,
        note: "paid daily cap reached — upstream call skipped",
      },
      { headers: ADSB_CDN },
    );
  }

  const demo = demoCivAircraft().slice(0, max);
  return NextResponse.json(
    {
      receivedAt: new Date().toISOString(),
      asOf: null,
      stale: true,
      count: demo.length,
      aircraft: demo,
      attribution: "ADS-B civ demo",
      source: "demo",
      provider: "demo",
      mode: "civilian",
      demo: true,
      bbox,
      note: "live empty — showing demo seeds",
    },
    { headers: NO_STORE_HEADERS },
  );
}
