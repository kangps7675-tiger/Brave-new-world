/**
 * 해협 통과량 급감 지수 레이어 — IMF PortWatch 일일 초크포인트 통과량을 6시간 캐시로 중계한다.
 *
 * 상류는 키가 필요 없다(ArcGIS FeatureServer 공개 쿼리). 응답 정규화·창 평균·변화율·상태 판정은
 * `src/lib/straitTransit.ts` 가 맡는다. 상류가 실패하거나 알아볼 수 있는 행이 없으면
 * 가짜 수치를 만들지 않고 `ok: false` + 빈 배열로 돌려준다.
 */
import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  STRAIT_TRANSIT_ATTRIBUTION,
  STRAIT_TRANSIT_SOURCE,
  STRAIT_TRANSIT_SOURCE_URL,
  STRAIT_TRANSIT_THRESHOLDS,
  STRAIT_TRANSIT_BASELINE_DAYS,
  STRAIT_TRANSIT_WINDOW_DAYS,
  buildPortWatchChokepointUrl,
  buildStraitTransitSnapshot,
  parsePortWatchChokepointRows,
  type StraitTransitSnapshot,
} from "@/lib/straitTransit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 6시간 — PortWatch 일일 자료는 주 1회(화요일) 갱신이다. */
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_KEY = "layers:strait-transit";
const FETCH_TIMEOUT_MS = 15_000;
const LAYER_HEADERS = publicCacheHeaders(CDN_CACHE.portwatch);

async function loadSnapshot(): Promise<StraitTransitSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(buildPortWatchChokepointUrl(Date.now()), {
      headers: {
        Accept: "application/json",
        "User-Agent": "CrossCheckGlobe/1.0 Strait transit layer",
      },
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`upstream_http_${res.status}`);

  const json: unknown = await res.json();
  const upstreamError = (json as { error?: { message?: string } } | null)?.error;
  if (upstreamError) {
    throw new Error(`upstream_error_${upstreamError.message ?? "unknown"}`);
  }

  const rows = parsePortWatchChokepointRows(json);
  if (rows.length === 0) throw new Error("upstream_empty");

  return buildStraitTransitSnapshot(rows, { now: Date.now() });
}

function basePayload() {
  return {
    receivedAt: new Date().toISOString(),
    source: STRAIT_TRANSIT_SOURCE,
    sourceUrl: STRAIT_TRANSIT_SOURCE_URL,
    windowDays: STRAIT_TRANSIT_WINDOW_DAYS,
    baselineDays: STRAIT_TRANSIT_BASELINE_DAYS,
    thresholds: { ...STRAIT_TRANSIT_THRESHOLDS },
    attribution: STRAIT_TRANSIT_ATTRIBUTION,
  };
}

export async function GET() {
  try {
    const { data, cached } = await cachedFetchJson(CACHE_KEY, CACHE_TTL_MS, loadSnapshot);
    return NextResponse.json(
      {
        ok: true,
        ...basePayload(),
        cached,
        count: data.straits.length,
        latestDate: data.latestDate,
        latestAgeDays: data.latestAgeDays,
        straits: data.straits,
      },
      { headers: LAYER_HEADERS },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        ...basePayload(),
        cached: false,
        count: 0,
        latestDate: null,
        latestAgeDays: null,
        straits: [],
      },
      { headers: NO_STORE_HEADERS },
    );
  }
}
