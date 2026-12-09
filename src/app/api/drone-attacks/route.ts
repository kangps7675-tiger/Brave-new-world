import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  MAPA_ATTACKS_URL,
  WAR_TRACKER_DRONE_URL,
  parseMapaAttacks,
  parseWarTrackerEvents,
  summarizeDroneNights,
  type WarTrackerResult,
} from "@/lib/droneAttacks";
import { loadDroneWar } from "@/lib/droneWarServer";
import type { DroneWarPayload } from "@/lib/droneWarStats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/drone-attacks
 *
 *  - mapa.ua: 우크라이나 야간 공격 1회당 발사·격추 대수(공식 발표가 있는 밤만 그 값).
 *  - war-tracker.com: 전 세계 드론 공격 사건. 2026-12-09 확인 결과 x402 결제(402)를
 *    요구하는 유료 엔드포인트라 숫자를 받을 수 없다. 받을 수 없으면 그 사실만 전한다.
 *  - war: 개전일(2022-02-24) 기준 년·월·일·시간 집계 — 발사(폭격)와 격추 두 모드.
 *    D1 자동기록이 있으면 그걸, 없으면 원본에서 바로 모아 만든다.
 */
const MAPA_TTL_MS = 30 * 60_000;
const WAR_TRACKER_TTL_MS = 60 * 60_000;
const UA = "conflict-view/0.2 (+https://conflict-view.vercel.app)";

type DronePayload = {
  mapa: {
    available: boolean;
    reason?: string;
    nights: ReturnType<typeof parseMapaAttacks>;
    summary: ReturnType<typeof summarizeDroneNights> | null;
    fetchedAt: string;
  };
  global: WarTrackerResult;
  war: DroneWarPayload;
  fetchedAt: string;
  attribution: string;
};

async function readMapa() {
  const cached = getCached<DronePayload["mapa"]>("drone:mapa");
  if (cached) return cached;
  try {
    const res = await fetch(MAPA_ATTACKS_URL, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const failed = {
        available: false,
        reason: `http_${res.status}`,
        nights: [],
        summary: null,
        fetchedAt: new Date().toISOString(),
      };
      return failed;
    }
    const nights = parseMapaAttacks(await res.json());
    const payload = {
      available: nights.length > 0,
      reason: nights.length > 0 ? undefined : "empty",
      nights,
      summary: nights.length > 0 ? summarizeDroneNights(nights) : null,
      fetchedAt: new Date().toISOString(),
    };
    if (payload.available) setCached("drone:mapa", payload, MAPA_TTL_MS);
    return payload;
  } catch {
    return {
      available: false,
      reason: "fetch_failed",
      nights: [],
      summary: null,
      fetchedAt: new Date().toISOString(),
    };
  }
}

async function readWarTracker(): Promise<WarTrackerResult> {
  const cached = getCached<WarTrackerResult>("drone:war-tracker");
  if (cached) return cached;
  try {
    const res = await fetch(WAR_TRACKER_DRONE_URL, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 402) {
      const result: WarTrackerResult = { kind: "payment", status: 402 };
      setCached("drone:war-tracker", result, WAR_TRACKER_TTL_MS);
      return result;
    }
    if (!res.ok) {
      return { kind: "unavailable", status: res.status, reason: `http_${res.status}` };
    }
    const parsed = parseWarTrackerEvents(await res.json().catch(() => null));
    if (parsed.kind === "ok" && parsed.days.length > 0) {
      setCached("drone:war-tracker", parsed, WAR_TRACKER_TTL_MS);
    }
    return parsed;
  } catch {
    return { kind: "unavailable", status: null, reason: "fetch_failed" };
  }
}

export async function GET() {
  try {
    const [mapa, global, war] = await Promise.all([readMapa(), readWarTracker(), loadDroneWar()]);
    const payload: DronePayload = {
      mapa,
      global,
      war,
      fetchedAt: new Date().toISOString(),
      attribution: "mapa.ua · war-tracker.com · 우크라이나 총참모부 · 공군 발표",
    };
    const headers = mapa.available ? publicCacheHeaders({ sMaxAge: 600, swr: 1200 }) : NO_STORE_HEADERS;
    return NextResponse.json(payload, { headers });
  } catch (error) {
    return NextResponse.json(
      {
        mapa: { available: false, reason: "error", nights: [], summary: null },
        global: { kind: "unavailable", status: null, reason: "error" },
        war: null,
        fetchedAt: new Date().toISOString(),
        attribution: "mapa.ua · war-tracker.com",
        message: publicErrorMessage(error, "드론 공격 집계 실패"),
      },
      { headers: NO_STORE_HEADERS },
    );
  }
}
