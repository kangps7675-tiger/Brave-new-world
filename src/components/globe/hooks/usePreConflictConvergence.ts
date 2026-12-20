"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  type AdsbSnapshot,
  type GpsJamSnapshot,
  type PreConflictRadar,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";
import { parseNavareaApiPayload, type NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { MilitaryAircraft } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import type { KalshiPayload } from "@/lib/kalshi/types";
import type { AirspaceAlert } from "@/lib/notam";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 화약고 동시 징후 레이더의 자료 묶음.
 *
 * 상황실 창을 열 때만, 지구본·도크가 이미 쓰는 무료 라우트를 한 번씩 다시 읽는다.
 * 새 유료 API는 없다. 응답을 못 받으면 null로 남기고, 판정 함수가 0이 아니라
 * 「확인 불가(unknown)」로 적는다.
 *
 * 같은 세션에서 창을 닫았다 열어도 서버를 다시 부르지 않게 키마다 TTL을 둔다.
 */

const SEC = 1000;
const MIN_MS = 60 * SEC;

type Feeds = Omit<PreConflictSnapshot, "now" | "news">;

const EMPTY_FEEDS: Feeds = {
  adsbMil: null,
  adsbEmergency: null,
  gpsJam: null,
  exercises: null,
  navarea: null,
  bgpRouting: null,
  energyAnomalies: null,
  polymarket: null,
  kalshi: null,
  notam: null,
};

type CacheEntry = { at: number; value: unknown };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "default" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function cachedJson<T>(key: string, url: string, ttlMs: number): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return Promise.resolve(hit.value as T | null);
  const running = inflight.get(key);
  if (running) return running as Promise<T | null>;
  const promise = getJson<T>(url).finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, promise);
  return promise.then((value) => {
    // 실패도 짧게 기억한다 — 창을 닫았다 열 때마다 같은 실패를 되풀이하지 않는다
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

function adsbLoader(): Promise<AdsbSnapshot | null> {
  return cachedJson<{ aircraft?: MilitaryAircraft[]; receivedAt?: string; fetchedAt?: string }>(
    "preconf:adsbmil",
    "/api/adsb-mil?scope=all&max=3000",
    2 * MIN_MS,
  ).then((payload) =>
    payload && Array.isArray(payload.aircraft)
      ? { aircraft: payload.aircraft, observedAt: payload.receivedAt ?? payload.fetchedAt ?? null }
      : null,
  );
}

function emergencyLoader(): Promise<AdsbSnapshot | null> {
  return cachedJson<{ aircraft?: MilitaryAircraft[]; fetchedAt?: string }>(
    "preconf:emergency",
    "/api/adsb-emergency",
    MIN_MS,
  ).then((payload) =>
    payload && Array.isArray(payload.aircraft)
      ? { aircraft: payload.aircraft, observedAt: payload.fetchedAt ?? null }
      : null,
  );
}

function gpsLoader(): Promise<GpsJamSnapshot | null> {
  return cachedJson<{ date?: string | null; cells?: GpsJamCell[]; error?: string }>(
    "preconf:gps",
    "/api/gps-jam",
    15 * MIN_MS,
  ).then((payload) => {
    if (!payload || payload.error || !Array.isArray(payload.cells)) return null;
    return { date: payload.date ?? null, cells: payload.cells };
  });
}

function exercisesLoader(): Promise<MilitaryExercise[] | null> {
  return cachedJson<{ exercises?: MilitaryExercise[] }>(
    "preconf:exercises",
    "/api/military-exercises",
    5 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.exercises) ? payload.exercises : null));
}

function navareaLoader(): Promise<NavareaFeaturePoint[] | null> {
  return cachedJson<Record<string, unknown>>("preconf:navarea", "/api/navarea", 10 * MIN_MS).then((payload) => {
    if (!payload || payload.type !== "FeatureCollection") return null;
    // 라우트 성공 응답에는 dataAsOf 키가 늘 있다. 실패 폴백은 features: []만 돌려준다
    if (!("dataAsOf" in payload)) return null;
    try {
      return parseNavareaApiPayload(payload);
    } catch {
      return null;
    }
  });
}

function bgpLoader(): Promise<BgpRoutingPayload | null> {
  return cachedJson<BgpRoutingPayload>("preconf:bgp", "/api/bgp-routing", 5 * MIN_MS).then((payload) =>
    payload && payload.ok === true && Array.isArray(payload.countries) ? payload : null,
  );
}

function energyLoader(): Promise<EnergyAnomaly[] | null> {
  return cachedJson<{ ok?: boolean; anomalies?: EnergyAnomaly[] }>(
    "preconf:energy",
    "/api/layers/energy-anomalies",
    5 * MIN_MS,
  ).then((payload) => (payload && payload.ok === true && Array.isArray(payload.anomalies) ? payload.anomalies : null));
}

function polymarketLoader(): Promise<PolymarketListPayload | null> {
  return cachedJson<PolymarketListPayload>(
    "preconf:poly",
    "/api/polymarket?topic=all&limit=20",
    5 * MIN_MS,
  ).then((payload) =>
    payload && payload.ok === true && Array.isArray(payload.markets) && payload.markets.length > 0 ? payload : null,
  );
}

function kalshiLoader(): Promise<KalshiPayload | null> {
  return cachedJson<KalshiPayload>("preconf:kalshi", "/api/kalshi?topic=all&limit=20", 5 * MIN_MS).then((payload) =>
    payload && Array.isArray(payload.markets) && payload.markets.length > 0 ? payload : null,
  );
}

function notamLoader(): Promise<AirspaceAlert[] | null> {
  return cachedJson<{ alerts?: AirspaceAlert[] }>("preconf:notam", "/api/notam", 5 * MIN_MS).then((payload) =>
    payload && Array.isArray(payload.alerts) ? payload.alerts : null,
  );
}

export function usePreConflictConvergence(args: {
  enabled: boolean;
  news?: readonly NewsStreamItem[] | null;
  now?: number;
}): { radar: PreConflictRadar; loading: boolean } {
  const { enabled, news, now } = args;
  const [feeds, setFeeds] = useState<Feeds>(EMPTY_FEEDS);
  // 창을 연 첫 순간에 「활성 없음」으로 읽히지 않게, 켜져 있으면 받는 중으로 시작한다
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setLoading(true);
    void Promise.all([
      adsbLoader(),
      emergencyLoader(),
      gpsLoader(),
      exercisesLoader(),
      navareaLoader(),
      bgpLoader(),
      energyLoader(),
      polymarketLoader(),
      kalshiLoader(),
      notamLoader(),
    ]).then(([adsbMil, adsbEmergency, gpsJam, exercises, navarea, bgpRouting, energyAnomalies, polymarket, kalshi, notam]) => {
      if (!alive) return;
      setFeeds({ adsbMil, adsbEmergency, gpsJam, exercises, navarea, bgpRouting, energyAnomalies, polymarket, kalshi, notam });
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  const radar = useMemo(() => {
    const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    const snapshot: PreConflictSnapshot = {
      ...emptyPreConflictSnapshot(nowMs),
      ...feeds,
      now: nowMs,
      news: news ?? null,
    };
    return buildPreConflictConvergence(snapshot);
  }, [feeds, news, now]);

  return { radar, loading };
}
