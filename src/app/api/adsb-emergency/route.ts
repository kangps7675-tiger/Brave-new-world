import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { cachedFetchJson, deleteCached } from "@/lib/apiCache";
import {
  ADSB_EMERGENCY_ATTRIBUTION,
  EMERGENCY_SQUAWKS,
  normalizeSquawk,
} from "@/lib/adsbEmergency";
import {
  extractAircraftList,
  normalizeAdsbAircraft,
  readAdsbJsonBody,
  type AdsbRawAircraft,
  type TrackedAircraft,
} from "@/lib/adsbClient";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 무료 원천(adsb.lol)이지만 트래픽을 엣지·메모리 캐시로 흡수한다 — CDN s-maxage(45초)와 같은 길이 */
const TTL_MS = 45_000;
const CACHE_KEY = "adsb-emergency:sqk";
const ADSB_CDN = publicCacheHeaders(CDN_CACHE.adsb);
const USER_AGENT = "StraitDesk/1.0 (+https://straitdesk.app; ADS-B emergency squawk)";
const FETCH_TIMEOUT_MS = 12_000;

type SquawkFetch = { aircraft: TrackedAircraft[]; ok: boolean; error?: string };

async function fetchSquawk(sqk: string): Promise<SquawkFetch> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.adsb.lol/v2/sqk/${encodeURIComponent(sqk)}`, {
      signal: ctrl.signal,
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      cache: "no-store",
    });
    // 상류 실패를 빈 배열 []로 바꿔 "비상 코드 0대 정상"으로 캐시하지 않는다
    if (!res.ok) return { aircraft: [], ok: false, error: `HTTP ${res.status}` };
    const json = await readAdsbJsonBody(res);
    if (!json || typeof json !== "object") return { aircraft: [], ok: false, error: "invalid json" };
    const list = extractAircraftList(json as { ac?: AdsbRawAircraft[]; aircraft?: AdsbRawAircraft[] });
    const out: TrackedAircraft[] = [];
    for (const raw of list) {
      const ac = normalizeAdsbAircraft(raw);
      if (!ac) continue;
      // Force squawk label if feed omitted it
      if (!normalizeSquawk(ac.squawk)) {
        ac.squawk = sqk;
      }
      if (!ac.emergency || ac.emergency === "none") {
        ac.emergency = sqk === "7500" ? "hijack" : sqk === "7600" ? "radio" : "general";
      }
      out.push(ac);
    }
    return { aircraft: out, ok: true };
  } catch (error) {
    return { aircraft: [], ok: false, error: error instanceof Error ? error.message : "fetch failed" };
  } finally {
    clearTimeout(timer);
  }
}

async function loadEmergencyAircraft(): Promise<{
  aircraft: TrackedAircraft[];
  bySquawk: Record<string, number>;
  ok: boolean;
  failedSquawks: string[];
}> {
  const byHex = new Map<string, TrackedAircraft>();
  const bySquawk: Record<string, number> = { "7700": 0, "7600": 0, "7500": 0 };
  const batches = await Promise.all(EMERGENCY_SQUAWKS.map((sqk) => fetchSquawk(sqk)));
  const failedSquawks: string[] = [];
  EMERGENCY_SQUAWKS.forEach((sqk, i) => {
    const batch = batches[i];
    if (!batch || !batch.ok) {
      failedSquawks.push(`${sqk}: ${batch?.error ?? "failed"}`);
      return;
    }
    for (const ac of batch.aircraft) {
      bySquawk[sqk] = (bySquawk[sqk] ?? 0) + 1;
      if (!byHex.has(ac.hex)) byHex.set(ac.hex, ac);
    }
  });
  return {
    aircraft: Array.from(byHex.values()),
    bySquawk,
    ok: failedSquawks.length === 0,
    failedSquawks,
  };
}

export async function GET() {
  try {
    const { data, cached } = await cachedFetchJson(CACHE_KEY, TTL_MS, loadEmergencyAircraft);
    if (!data.ok) {
      // 실패 결과는 기억하지 않는다 — 다음 요청은 상류를 다시 부른다
      deleteCached(CACHE_KEY);
      // 일부라도 실패하면 정상 캐시로 덮지 않는다 — 소비자가 unknown(미확인)으로 판정한다
      return NextResponse.json(
        {
          ok: false,
          fetchedAt: new Date().toISOString(),
          cached,
          count: data.aircraft.length,
          bySquawk: data.bySquawk,
          aircraft: data.aircraft,
          failedSquawks: data.failedSquawks,
          attribution: ADSB_EMERGENCY_ATTRIBUTION,
          error: "adsb_emergency_partial_failure",
        },
        { headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      {
        ok: true,
        fetchedAt: new Date().toISOString(),
        cached,
        count: data.aircraft.length,
        bySquawk: data.bySquawk,
        aircraft: data.aircraft,
        failedSquawks: [],
        attribution: ADSB_EMERGENCY_ATTRIBUTION,
      },
      { headers: ADSB_CDN },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        fetchedAt: new Date().toISOString(),
        count: 0,
        bySquawk: { "7700": 0, "7600": 0, "7500": 0 },
        aircraft: [],
        attribution: ADSB_EMERGENCY_ATTRIBUTION,
        error: publicErrorMessage(error, "ADS-B emergency fetch failed"),
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
