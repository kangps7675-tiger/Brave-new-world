import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  SPACE_WEATHER_SOURCE_URL,
  buildSpaceWeatherSnapshot,
  spaceWeatherUnavailable,
} from "@/lib/spaceWeather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * NOAA SWPC 행성 K 지수(3시간) — 키 없음, 퍼블릭 도메인.
 *
 * - 원천은 3시간마다 갱신되므로 인스턴스 메모리 15분 · 엣지 10분(유예 20분)이면 충분하다.
 * - 실패하면 수치를 지어내지 않고 `{ available: false, reason }` 만 돌려준다(no-store).
 */
const TTL_MS = 15 * 60 * 1000;
const CACHE_KEY = "space-weather:planetary-kp-3h";
const SWPC_CDN = publicCacheHeaders(CDN_CACHE.swpc);
const USER_AGENT =
  "CrossCheckGlobe/1.0 (+https://crosscheckglobe.com; NOAA SWPC planetary K-index)";
const FETCH_TIMEOUT_MS = 10_000;

async function fetchKpFeed(): Promise<unknown> {
  const res = await fetch(SPACE_WEATHER_SOURCE_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
  });
  if (!res.ok) throw new Error(`NOAA SWPC HTTP ${res.status}`);
  return res.json();
}

async function loadSnapshot() {
  const snapshot = buildSpaceWeatherSnapshot(await fetchKpFeed());
  if (!snapshot.available) throw new Error(snapshot.reason);
  return snapshot;
}

export async function GET() {
  try {
    const { data, cached } = await cachedFetchJson(CACHE_KEY, TTL_MS, loadSnapshot);
    return NextResponse.json({ ...data, cached }, { headers: SWPC_CDN });
  } catch (error) {
    return NextResponse.json(
      {
        ...spaceWeatherUnavailable(publicErrorMessage(error, "NOAA SWPC fetch failed")),
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
