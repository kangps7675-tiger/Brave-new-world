/**
 * 국가 단위 인터넷 차단 경보 레이어 — IODA(Georgia Tech) 공개 API를 5분 캐시로 중계한다.
 *
 * 상류는 키가 필요 없다. 응답은 시계열 표본이라 잡음 정리·좌표·점수 계산은
 * `src/lib/internetOutages.ts`의 `normalizeIodaOutageLayer`가 맡는다.
 * 상류가 실패하면 가짜 경보를 만들지 않고 `ok: false` + 빈 배열로 돌려준다.
 */
import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  IODA_LAYER_SOURCE,
  IODA_LAYER_WINDOW_MS,
  buildIodaAlertsUrl,
  normalizeIodaOutageLayer,
  type InternetOutage,
} from "@/lib/internetOutages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 5분 — 상류 표본이 10분 간격이라 더 자주 받아도 값이 같다. */
const CACHE_TTL_MS = 5 * 60_000;
const FETCH_TIMEOUT_MS = 10_000;
const ALERT_LIMIT = 1000;
const CACHE_KEY = "layers:internet-outages";
const LAYER_CACHE_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type Snapshot = { outages: InternetOutage[] };

async function loadOutages(): Promise<Snapshot> {
  const until = Math.floor(Date.now() / 1000);
  const from = until - Math.floor(IODA_LAYER_WINDOW_MS / 1000);
  const url = buildIodaAlertsUrl(from, until, ALERT_LIMIT);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "CrossCheckGlobe/1.0 IODA outage layer",
      },
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`upstream_http_${res.status}`);

  const json: unknown = await res.json();
  return { outages: normalizeIodaOutageLayer(json, { now: Date.now() }) };
}

export async function GET() {
  try {
    const { data } = await cachedFetchJson(CACHE_KEY, CACHE_TTL_MS, loadOutages);
    return NextResponse.json(
      {
        ok: true,
        receivedAt: new Date().toISOString(),
        source: IODA_LAYER_SOURCE,
        count: data.outages.length,
        outages: data.outages,
      },
      { headers: LAYER_CACHE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        receivedAt: new Date().toISOString(),
        source: IODA_LAYER_SOURCE,
        count: 0,
        outages: [] as InternetOutage[],
      },
      { headers: NO_STORE_HEADERS },
    );
  }
}
