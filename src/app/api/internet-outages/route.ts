import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import {
  IODA_ATTRIBUTION,
  IODA_API_BASE,
  IODA_SITE,
  buildIodaAlertsUrl,
  normalizeIodaAlerts,
  type InternetOutageAlert,
} from "@/lib/internetOutages";
import { coolingDown, describeCooldown, noteUpstreamFailure, noteUpstreamSuccess, upstreamKey } from "@/lib/upstreamCooldown";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 상류는 10분 간격 표본을 주므로 2분 캐시면 충분하고, IODA 쪽 부담도 줄어든다. */
const CACHE_TTL_MS = 120_000;
/** 상류가 죽어도 마지막 성공 응답을 최대 1시간까지 보여 준다(화면이 비지 않게). */
const STALE_TTL_MS = 60 * 60_000;
const FETCH_TIMEOUT_MS = 10_000;
const DEFAULT_WINDOW_DAYS = 7;
const MAX_WINDOW_DAYS = 7;
const ALERT_LIMIT = 1000;

type CacheEntry = { at: number; alerts: InternetOutageAlert[] };

/** 창(days)별로 따로 담는다 — 1일 창 응답을 7일 창 요청에 돌려주면 창 표시가 거짓이 된다. */
const cache = new Map<number, CacheEntry>();

function windowDays(request: Request): number {
  const raw = new URL(request.url).searchParams.get("days");
  const days = raw == null ? NaN : Number(raw);
  if (!Number.isFinite(days)) return DEFAULT_WINDOW_DAYS;
  return Math.min(MAX_WINDOW_DAYS, Math.max(1, Math.floor(days)));
}

function payload(
  alerts: InternetOutageAlert[],
  extra: {
    days: number;
    cached?: boolean;
    stale?: boolean;
    degraded?: boolean;
    error?: string;
    fetchedAt?: string;
  },
) {
  return {
    alerts,
    count: alerts.length,
    windowDays: extra.days,
    fetchedAt: extra.fetchedAt ?? new Date().toISOString(),
    attribution: IODA_ATTRIBUTION,
    sourceUrl: `${IODA_SITE}/`,
    cached: extra.cached ?? false,
    stale: extra.stale ?? false,
    degraded: extra.degraded ?? false,
    ...(extra.error ? { error: extra.error } : {}),
  };
}

const PUBLIC_CACHE = { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" };
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.internetOutages);
  if (limited) return limited;

  const days = windowDays(request);
  const now = Date.now();
  const hit = cache.get(days);

  if (hit && now - hit.at < CACHE_TTL_MS) {
    return NextResponse.json(
      payload(hit.alerts, { days, cached: true, fetchedAt: new Date(hit.at).toISOString() }),
      { headers: PUBLIC_CACHE },
    );
  }

  const until = Math.floor(now / 1000);
  const from = until - days * 86_400;
  const url = buildIodaAlertsUrl(from, until, ALERT_LIMIT);

  // 403·429면 잠시 부르지 않는다 — 마지막 성공 응답(1시간 안)을 그대로 보여 주고 이유를 적는다
  const resting = coolingDown(upstreamKey(IODA_API_BASE));
  if (resting) {
    const code = describeCooldown(resting);
    if (hit && now - hit.at < STALE_TTL_MS) {
      return NextResponse.json(
        payload(hit.alerts, {
          days,
          cached: true,
          stale: true,
          degraded: true,
          error: code,
          fetchedAt: new Date(hit.at).toISOString(),
        }),
        { headers: PUBLIC_CACHE },
      );
    }
    return NextResponse.json(payload([], { days, degraded: true, error: code }), { headers: NO_STORE });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "StraitDesk/1.0 IODA internet-outage bridge",
        },
        signal: controller.signal,
        cache: "no-store",
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      noteUpstreamFailure(upstreamKey(url), { status: res.status });
      throw Object.assign(new Error(`upstream_http_${res.status}`), {
        publicCode: `upstream_http_${res.status}`,
      });
    }

    const json: unknown = await res.json();
    const alerts = normalizeIodaAlerts(json);
    noteUpstreamSuccess(upstreamKey(url));

    cache.set(days, { at: now, alerts });

    return NextResponse.json(payload(alerts, { days }), { headers: PUBLIC_CACHE });
  } catch (error) {
    const code =
      error && typeof error === "object" && "publicCode" in error
        ? String((error as { publicCode: unknown }).publicCode)
        : publicErrorMessage(error, "fetch_failed");
    logApiRoute("/api/internet-outages", "error", "fetch_failed", { message: code });

    // 같은 창의 마지막 성공 응답이 1시간 안이면 그걸 그대로 보여 주고 degraded 로 표시한다.
    if (hit && now - hit.at < STALE_TTL_MS) {
      return NextResponse.json(
        payload(hit.alerts, {
          days,
          cached: true,
          stale: true,
          degraded: true,
          error: code,
          fetchedAt: new Date(hit.at).toISOString(),
        }),
        { headers: PUBLIC_CACHE },
      );
    }

    return NextResponse.json(payload([], { days, degraded: true, error: code }), {
      headers: NO_STORE,
    });
  }
}
