/**
 * 「침묵 감지」 레이어 — 매일 잡히던 신호가 0건이거나 평시 기준선보다 크게 줄었는지 '관측 사실'만 모은다.
 *
 * 추가 유료 API 0원 · LLM 0원. 이미 있는 무료 자료만 다시 읽는다.
 *  - IMF PortWatch 해협 통항(6시간 캐시 공유, `layers:strait-transit`) → 최근 7일 vs 90일·1년 전 기준선
 *  - D1 `ais_zone_crossings`·`ais_vessels`·`adsb_aircraft` → 최근 24시간 vs 직전 7일, 수집기 마지막 적재 시각
 *  - RIPEstat BGP 프리픽스(5분 캐시 공유, `bgp-routing:v1`) → 현재 vs 24시간 전
 *
 * 상류가 403·503 등으로 실패하거나 자료가 비면 판정하지 않는다. 그 신호는 `feedState:"unavailable"`로
 * 내려가 화면에서 「수집 상태 확인 불가 · 침묵 판정 제외」로만 보인다 — 0건 침묵으로 지어내지 않는다.
 */
import { NextResponse } from "next/server";
import { cachedFetchJson, getCached, setCached } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadBgpRouting, type BgpRoutingPayload } from "@/lib/bgpRouting";
import {
  buildPortWatchChokepointUrl,
  buildStraitTransitSnapshot,
  parsePortWatchChokepointRows,
  type StraitTransitSnapshot,
} from "@/lib/straitTransit";
import { readSilenceDbRollup } from "@/lib/silenceDetectionStore";
import {
  adsbMilSignalFromRollup,
  aisGateSignalsFromRollup,
  bgpSignalsFromPayload,
  straitSignalsFromSnapshot,
} from "@/lib/silenceDetectionSources";
import type { SilenceDetectionPayload } from "@/lib/silenceDetection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_KEY = "layers:silence-detection";
const CACHE_TTL_MS = 2 * 60_000;
/** 해협 통항 라우트와 같은 키·같은 TTL — 메모리 캐시를 서로 재사용한다 */
const PORTWATCH_CACHE_KEY = "layers:strait-transit";
const PORTWATCH_CACHE_TTL_MS = 6 * 60 * 60_000;
/** BGP 라우트와 같은 키·같은 TTL */
const BGP_CACHE_KEY = "bgp-routing:v1";
const BGP_CACHE_TTL_MS = 5 * 60_000;
const PORTWATCH_TIMEOUT_MS = 12_000;
const BGP_TIMEOUT_MS = 8_000;
const LAYER_HEADERS = publicCacheHeaders({ sMaxAge: 120, swr: 240 });

async function loadPortWatchSnapshot(nowMs: number): Promise<StraitTransitSnapshot | null> {
  try {
    const { data } = await cachedFetchJson<StraitTransitSnapshot>(
      PORTWATCH_CACHE_KEY,
      PORTWATCH_CACHE_TTL_MS,
      async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), PORTWATCH_TIMEOUT_MS);
        try {
          const res = await fetch(buildPortWatchChokepointUrl(Date.now()), {
            headers: {
              Accept: "application/json",
              "User-Agent": "CrossCheckGlobe/1.0 silence detection layer",
            },
            signal: controller.signal,
            cache: "no-store",
          });
          if (!res.ok) throw new Error(`upstream_http_${res.status}`);
          const json: unknown = await res.json();
          const upstreamError = (json as { error?: { message?: string } } | null)?.error;
          if (upstreamError) throw new Error(`upstream_error_${upstreamError.message ?? "unknown"}`);
          const rows = parsePortWatchChokepointRows(json);
          if (rows.length === 0) throw new Error("upstream_empty");
          return buildStraitTransitSnapshot(rows, { now: nowMs });
        } finally {
          clearTimeout(timer);
        }
      },
    );
    return data;
  } catch {
    return null;
  }
}

async function loadBgpPayload(nowMs: number): Promise<BgpRoutingPayload | null> {
  const hit = getCached<BgpRoutingPayload>(BGP_CACHE_KEY);
  if (hit) return hit;
  try {
    const payload = await loadBgpRouting({ nowMs, timeoutMs: BGP_TIMEOUT_MS });
    if (payload.ok) setCached(BGP_CACHE_KEY, payload, BGP_CACHE_TTL_MS);
    return payload;
  } catch {
    return null;
  }
}

async function buildPayload(nowMs: number): Promise<SilenceDetectionPayload> {
  const [portwatch, bgpPayload, dbRollup] = await Promise.all([
    loadPortWatchSnapshot(nowMs),
    loadBgpPayload(nowMs),
    readSilenceDbRollup(nowMs),
  ]);
  const signals = [
    ...straitSignalsFromSnapshot(portwatch, nowMs),
    ...aisGateSignalsFromRollup(dbRollup, nowMs),
    adsbMilSignalFromRollup(dbRollup, nowMs),
    ...bgpSignalsFromPayload(bgpPayload, nowMs),
  ];
  return { ok: true, generatedAt: new Date(nowMs).toISOString(), signals };
}

export async function GET() {
  try {
    const nowMs = Date.now();
    const { data } = await cachedFetchJson<SilenceDetectionPayload>(CACHE_KEY, CACHE_TTL_MS, () =>
      buildPayload(nowMs),
    );
    return NextResponse.json(data, { headers: LAYER_HEADERS });
  } catch {
    const payload: SilenceDetectionPayload = {
      ok: false,
      generatedAt: new Date().toISOString(),
      signals: [],
      error: "unavailable",
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
