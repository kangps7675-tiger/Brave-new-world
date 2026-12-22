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
export const FETCH_TIMEOUT_MS = 12_000;
/**
 * 콜드 캐시에서 상류(OpenSky)를 동기로 기다리는 최대 시간.
 * OpenSky가 12초를 꽉 채우면 예전에는 응답도 12.44초가 걸렸다 — 이 시간만 기다리고
 * 정적 features 로 먼저 응답한 뒤, 상류 갱신은 공유 약속이 계속 이어 간다(다음 요청은 캐시).
 */
export const COLD_WAIT_MS = 3_000;

type CacheEntry = {
  at: number;
  payload: ReefWatchPayload;
};

type ReefWatchOutcome = {
  payload: ReefWatchPayload;
  headers: Record<string, string>;
};

let cache: CacheEntry | null = null;
/** 진행 중 캐시 갱신 — 콜드 캐시에 동시에 들어온 요청들이 상류 호출을 나눠 쓴다 */
let refreshInFlight: Promise<ReefWatchOutcome> | null = null;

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

async function runReefWatchRefresh(
  features: ReturnType<typeof normalizeReefWatchFeatures>,
): Promise<ReefWatchOutcome> {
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
    return {
      payload,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        "X-ReefWatch-Cache": "cooldown",
      },
    };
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
    return {
      payload,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        "X-ReefWatch-Cache": "capped",
      },
    };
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
      return {
        payload,
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
          "X-ReefWatch-Cache": "rate-limited",
          "X-OpenSky-Auth": result.authenticated ? "oauth" : "anonymous",
          ...(result.rateLimitRemaining
            ? { "X-OpenSky-Rate-Limit-Remaining": result.rateLimitRemaining }
            : {}),
        },
      };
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
    return {
      payload,
      headers: {
        "Cache-Control": `public, s-maxage=${Math.floor(CACHE_TTL_MS / 1000)}, stale-while-revalidate=120`,
        "X-ReefWatch-Cache": "miss",
        "X-OpenSky-Auth": result.authenticated ? "oauth" : "anonymous",
        ...(result.rateLimitRemaining
          ? { "X-OpenSky-Rate-Limit-Remaining": result.rateLimitRemaining }
          : {}),
      },
    };
  } catch (error) {
    errors.push(`opensky: ${publicErrorMessage(error, "fetch failed")}`);
    logApiRoute("/api/reefwatch", "error", "opensky_fetch_failed", {
      message: errors[0],
    });
    if (cache) {
      return {
        payload: {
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
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
          "X-ReefWatch-Cache": "stale-error",
        },
      };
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
    return {
      payload,
      headers: {
        "Cache-Control": "no-store",
        "X-ReefWatch-Cache": "error",
      },
    };
  }
}

/** 진행 중 갱신을 하나의 약속으로 나눠 쓴다 */
function refreshOnce(
  features: ReturnType<typeof normalizeReefWatchFeatures>,
): Promise<ReefWatchOutcome> {
  if (refreshInFlight) return refreshInFlight;
  let task: Promise<ReefWatchOutcome>;
  task = runReefWatchRefresh(features).finally(() => {
    if (refreshInFlight === task) refreshInFlight = null;
  });
  refreshInFlight = task;
  return task;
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

  const features = normalizeReefWatchFeatures();
  const now = Date.now();

  if (cache && now - cache.at < CACHE_TTL_MS) {
    return NextResponse.json(cache.payload, {
      headers: {
        "Cache-Control": `public, s-maxage=${Math.floor(CACHE_TTL_MS / 1000)}, stale-while-revalidate=120`,
        "X-ReefWatch-Cache": "hit",
      },
    });
  }

  /**
   * 어느 정도 신선한 캐시(90초~30분)가 있으면 상류를 기다리지 않고 바로 보여 주고
   * 갱신은 뒤에서 공유 약속으로 이어 간다 — 응답이 항상 빠르다.
   */
  if (cache && now - cache.at < STALE_TTL_MS) {
    void refreshOnce(features).catch(() => undefined);
    return NextResponse.json(cache.payload, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        "X-ReefWatch-Cache": "stale",
      },
    });
  }

  // 콜드 캐시: 상류 갱신을 COLD_WAIT_MS 만 기다리고, 길면 정적 features 로 먼저 답한다
  const outcomePromise = refreshOnce(features);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), COLD_WAIT_MS);
  });
  const outcome = await Promise.race([outcomePromise, timeout]);
  if (timer != null) clearTimeout(timer);
  if (outcome) {
    return NextResponse.json(outcome.payload, { headers: outcome.headers });
  }
  // 갱신은 계속 진행 중 — 실패해도 다음 요청에서 다시 시도한다
  void outcomePromise.catch(() => undefined);
  const warming = buildReefWatchPayload({
    traffic: [],
    openskyStatus: {
      status: "empty",
      latestObservationAt: null,
      observationCount: 0,
      querySeconds: null,
      message: "OpenSky 응답을 기다리는 중입니다. 잠시 뒤 자동으로 갱신됩니다.",
    },
    features,
  });
  return NextResponse.json(warming, {
    headers: {
      "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
      "X-ReefWatch-Cache": "warming",
    },
  });
}
