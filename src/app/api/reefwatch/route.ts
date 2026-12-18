import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { isApiStubMode } from "@/lib/apiStubMode";
import { fetchOpenSky } from "@/lib/openSkyAuth";
import { reservePaidApiCall } from "@/lib/paidApiGuard";
import { coolingDown, describeCooldown, noteUpstreamFailure, noteUpstreamSuccess } from "@/lib/upstreamCooldown";
import {
  SCS_BBOX,
  buildReefWatchPayload,
  demoReefWatchPayload,
  normalizeReefWatchFeatures,
  parseOpenSkyStates,
  type ReefWatchPayload,
} from "@/lib/reefWatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** OpenSky 응답을 12초까지 기다린다 — 기본 제한이 그보다 짧으면 정상 응답도 함수째로 잘린다 */
export const maxDuration = 20;

const OPENSKY_URL = "https://opensky-network.org/api/states/all";
/** 쿨다운·실패 때 마지막으로 받은 항적을 얼마나 오래 보여 줄지(화면이 비지 않게) */
const STALE_TTL_MS = 30 * 60_000;
const OPENSKY_KEY = "opensky-network.org";
/** Soft cache — stay polite under OpenSky free-tier limits */
const CACHE_TTL_MS = 90_000;
const FETCH_TIMEOUT_MS = 12_000;

type CacheEntry = {
  at: number;
  payload: ReefWatchPayload;
};

let cache: CacheEntry | null = null;

async function fetchOpenSkyStates(): Promise<{
  states: unknown;
  time: number | undefined;
  status: number;
  querySeconds: number;
  authenticated: boolean;
  rateLimitRemaining: string | null;
}> {
  const params = new URLSearchParams({
    lamin: String(SCS_BBOX.lamin),
    lomin: String(SCS_BBOX.lomin),
    lamax: String(SCS_BBOX.lamax),
    lomax: String(SCS_BBOX.lomax),
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const t0 = Date.now();
  try {
    const { response, authenticated } = await fetchOpenSky(
      `${OPENSKY_URL}?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "StraitDesk/1.0 ReefWatch feature-centric SCS monitor",
        },
        signal: controller.signal,
        cache: "no-store",
      },
    );
    const querySeconds = (Date.now() - t0) / 1000;
    const rateLimitRemaining = response.headers.get("X-Rate-Limit-Remaining");
    if (response.status === 429 || response.status === 403) {
      noteUpstreamFailure(OPENSKY_KEY, { status: response.status });
      return {
        states: [],
        time: undefined,
        status: response.status,
        querySeconds,
        authenticated,
        rateLimitRemaining,
      };
    }
    if (!response.ok) {
      noteUpstreamFailure(OPENSKY_KEY, { status: response.status });
      throw new Error(`OpenSky HTTP ${response.status}`);
    }
    const body = (await response.json()) as { states?: unknown; time?: number };
    noteUpstreamSuccess(OPENSKY_KEY);
    return {
      states: body.states ?? [],
      time: typeof body.time === "number" ? body.time : undefined,
      status: response.status,
      querySeconds,
      authenticated,
      rateLimitRemaining,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.reefwatch);
  if (limited) return limited;

  if (isApiStubMode()) {
    const payload = demoReefWatchPayload();
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store",
        "X-ReefWatch-Mode": "stub",
      },
    });
  }

  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json(cache.payload, {
      headers: {
        "Cache-Control": `s-maxage=${Math.floor(CACHE_TTL_MS / 1000)}, stale-while-revalidate=120`,
        "X-ReefWatch-Cache": "hit",
      },
    });
  }

  const features = normalizeReefWatchFeatures();
  const errors: string[] = [];

  /**
   * OpenSky가 우리를 막았거나 요청 제한이 걸려 있으면 이번엔 부르지 않는다.
   * 마지막으로 받은 항적이 STALE_TTL_MS 안이면 그걸 보여 주고, 언제 것인지 밝힌다.
   */
  const resting = coolingDown(OPENSKY_KEY);
  if (resting) {
    const message = `OpenSky ${describeCooldown(resting)}`;
    errors.push(`opensky: ${message}`);
    const stale = cache && Date.now() - cache.at < STALE_TTL_MS ? cache.payload : null;
    const payload = buildReefWatchPayload({
      traffic: stale?.traffic ?? [],
      openskyStatus: {
        status: "rate_limited",
        latestObservationAt: stale?.sourceHealth.opensky.latestObservationAt ?? null,
        observationCount: stale?.traffic.length ?? 0,
        querySeconds: null,
        message,
      },
      errors,
      features,
    });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "s-maxage=30, stale-while-revalidate=60",
        "X-ReefWatch-Cache": "cooldown",
      },
    });
  }

  // OpenSky 크레딧 일일 상한 — 상한에 닿았으면 부르지 않고 마지막 항적을 보여 준다
  const guard = await reservePaidApiCall("opensky");
  if (!guard.allowed) {
    const stale = cache && Date.now() - cache.at < STALE_TTL_MS ? cache.payload : null;
    errors.push("opensky: daily cap reached");
    const payload = buildReefWatchPayload({
      traffic: stale?.traffic ?? [],
      openskyStatus: {
        status: "rate_limited",
        latestObservationAt: stale?.sourceHealth.opensky.latestObservationAt ?? null,
        observationCount: stale?.traffic.length ?? 0,
        querySeconds: null,
        message: "OpenSky daily cap reached",
      },
      errors,
      features,
    });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        "X-ReefWatch-Cache": "capped",
      },
    });
  }

  try {
    const result = await fetchOpenSkyStates();
    if (result.status === 429 || result.status === 403) {
      errors.push(`opensky: rate limited (${result.status})`);
      logApiRoute("/api/reefwatch", "warn", "opensky_rate_limited", {
        status: result.status,
      });
      const payload = buildReefWatchPayload({
        traffic: cache?.payload.traffic ?? [],
        openskyStatus: {
          status: "rate_limited",
          latestObservationAt:
            cache?.payload.sourceHealth.opensky.latestObservationAt ?? null,
          observationCount: cache?.payload.traffic.length ?? 0,
          querySeconds: result.querySeconds,
          message: `OpenSky HTTP ${result.status}`,
        },
        errors,
        features,
      });
      return NextResponse.json(payload, {
        headers: {
          "Cache-Control": "s-maxage=30, stale-while-revalidate=60",
          "X-ReefWatch-Cache": "rate-limited",
          "X-OpenSky-Auth": result.authenticated ? "oauth" : "anonymous",
          ...(result.rateLimitRemaining
            ? { "X-OpenSky-Rate-Limit-Remaining": result.rateLimitRemaining }
            : {}),
        },
      });
    }

    const traffic = parseOpenSkyStates(result.states, features, { time: result.time });
    const payload = buildReefWatchPayload({
      traffic,
      openskyStatus: {
        status: traffic.length > 0 ? "ready" : "empty",
        latestObservationAt: traffic[0]?.capturedAt ?? null,
        observationCount: traffic.length,
        querySeconds: result.querySeconds,
      },
      features,
    });
    cache = { at: Date.now(), payload };
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": `s-maxage=${Math.floor(CACHE_TTL_MS / 1000)}, stale-while-revalidate=120`,
        "X-ReefWatch-Cache": "miss",
        "X-OpenSky-Auth": result.authenticated ? "oauth" : "anonymous",
        ...(result.rateLimitRemaining
          ? { "X-OpenSky-Rate-Limit-Remaining": result.rateLimitRemaining }
          : {}),
      },
    });
  } catch (error) {
    errors.push(
      `opensky: ${publicErrorMessage(error, "fetch failed")}`,
    );
    logApiRoute("/api/reefwatch", "error", "opensky_fetch_failed", {
      message: errors[0],
    });
    if (cache) {
      return NextResponse.json(
        {
          ...cache.payload,
          sourceHealth: {
            ...cache.payload.sourceHealth,
            opensky: {
              ...cache.payload.sourceHealth.opensky,
              status: "error",
              message: errors[0],
            },
          },
          errors,
          fetchedAt: new Date().toISOString(),
        },
        {
          headers: {
            "Cache-Control": "s-maxage=30, stale-while-revalidate=60",
            "X-ReefWatch-Cache": "stale-error",
          },
        },
      );
    }
    const payload = buildReefWatchPayload({
      traffic: [],
      openskyStatus: {
        status: "error",
        latestObservationAt: null,
        observationCount: 0,
        querySeconds: null,
        message: errors[0],
      },
      errors,
      features,
    });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store",
        "X-ReefWatch-Cache": "error",
      },
    });
  }
}
