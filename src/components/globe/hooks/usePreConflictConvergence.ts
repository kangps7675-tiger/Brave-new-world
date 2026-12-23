"use client";

import { useEffect, useMemo, useState } from "react";
import {
  PRECONFLICT_FLASHPOINTS,
  buildPreConflictConvergence,
  emptyPreConflictSnapshot,
  type AdsbSnapshot,
  type GpsJamSnapshot,
  type PreConflictRadar,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";
import {
  buildMilitaryPrepositioning,
  emptyPrepositioningSnapshot,
  flashpointHasCoast,
  type MilitaryPrepositioningBoard,
  type PrepositioningSnapshot,
} from "@/lib/militaryPrepositioning";
import { parseNavareaApiPayload, type NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import type { KalshiPayload } from "@/lib/kalshi/types";
import type { AirspaceAlert } from "@/lib/notam";
import type { NewsStreamItem } from "@/lib/news/types";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";

/**
 * 화약고 동시 징후 레이더와 군사행동·침공 사전 준비 조건 대조의 자료 묶음.
 *
 * 상황실 창을 열 때만, 지구본·도크가 이미 쓰는 무료 라우트를 한 번씩 다시 읽는다.
 * 새 유료 API는 없다. 응답을 못 받으면 null로 남기고, 판정 함수가 0이 아니라
 * 「확인 불가(unknown)」·「미관측」으로 적는다.
 *
 * 앞의 10개(레이더)는 먼저 끝나는 대로 화면에 반영하고, 사전 준비용 5종
 * (DSCA FMS·시세·UKMTO·미 연방관보/공식문서·AIS 군함)은 따로 받아 합류시킨다.
 *
 * 같은 세션에서 창을 닫았다 열어도 서버를 다시 부르지 않게 키마다 TTL을 둔다.
 */

const SEC = 1000;
const MIN_MS = 60 * SEC;

export type Feeds = Omit<PreConflictSnapshot, "now" | "news">;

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

export type ExtraFeeds = Pick<PrepositioningSnapshot, "dscaFms" | "stocks" | "ukmto" | "usDocs" | "ais" | "aisStale">;

const EMPTY_EXTRA: ExtraFeeds = {
  dscaFms: null,
  stocks: null,
  ukmto: null,
  usDocs: null,
  ais: null,
  aisStale: null,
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

/* ── 사전 준비 조건용 추가 자료(전부 무료 라우트) ─────────── */

function dscaLoader(): Promise<DscaFmsItem[] | null> {
  return cachedJson<{ ok?: boolean; items?: DscaFmsItem[] }>("preconf:dsca", "/api/dsca-fms", 5 * MIN_MS).then(
    (payload) => (payload && payload.ok === true && Array.isArray(payload.items) ? payload.items : null),
  );
}

function stocksLoader(): Promise<StockTickerItem[] | null> {
  return cachedJson<{ tickers?: StockTickerItem[] }>("preconf:stocks", "/api/stock-tickers", 5 * MIN_MS).then(
    (payload) =>
      payload && Array.isArray(payload.tickers) && payload.tickers.length > 0 ? payload.tickers : null,
  );
}

function ukmtoLoader(): Promise<UkmtoIncidentPoint[] | null> {
  return cachedJson<{ incidents?: UkmtoIncidentPoint[] }>(
    "preconf:ukmto",
    "/api/ukmto?limit=200",
    5 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.incidents) ? payload.incidents : null));
}

function usDocsLoader(): Promise<PolledDoc[] | null> {
  return cachedJson<{ docs?: PolledDoc[]; dbUnavailable?: boolean }>(
    "preconf:usdocs",
    "/api/official-docs?issuer=us&days=7&limit=100",
    10 * MIN_MS,
  ).then((payload) =>
    payload && payload.dbUnavailable !== true && Array.isArray(payload.docs) ? payload.docs : null,
  );
}

/**
 * 해안이 있는 화약고만 AIS를 묻는다(class=all, 반경 400해리).
 * 군함만 세던 예전과 달리 전체 선박 표본을 받아 「지상 AIS 음영(0~1척)」 판정과
 * 군함 척수 판정을 같은 응답으로 한다. 응답의 stale도 함께 들고 온다.
 * 라우트가 demo 표본(실측 D1 스냅숏 없음)을 돌려주면 실측이 아니므로 null로 버린다.
 */
function aisLoader(): Promise<{
  vessels: Record<string, AisVessel[] | null>;
  stale: Record<string, boolean>;
}> {
  const targets = PRECONFLICT_FLASHPOINTS.filter((fp) => flashpointHasCoast(fp.id));
  return Promise.all(
    targets.map((fp) =>
      cachedJson<{ vessels?: AisVessel[]; demo?: boolean; stale?: boolean }>(
        `preconf:ais:${fp.id}`,
        `/api/ais?lat=${fp.lat}&lng=${fp.lng}&dist=400&max=200&class=all`,
        3 * MIN_MS,
      ).then((payload) =>
        payload && payload.demo !== true && Array.isArray(payload.vessels)
          ? { vessels: payload.vessels, stale: payload.stale === true }
          : null,
      ),
    ),
  ).then((lists) => {
    const vessels: Record<string, AisVessel[] | null> = {};
    const stale: Record<string, boolean> = {};
    targets.forEach((fp, i) => {
      const hit = lists[i] ?? null;
      vessels[fp.id] = hit ? hit.vessels : null;
      stale[fp.id] = hit ? hit.stale : false;
    });
    return { vessels, stale };
  });
}

function internetOutagesLoader(): Promise<InternetOutageAlert[] | null> {
  return cachedJson<{ alerts?: InternetOutageAlert[] }>(
    "preconf:ioda",
    "/api/internet-outages?days=2",
    5 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.alerts) ? payload.alerts : null));
}

/**
 * 레이더 6축에 필요한 기본 피드 10종 — 캐시를 공유하므로 상황실 훅과 감시자가 같은 응답을 쓴다.
 */
export async function loadPreConflictRadarFeeds(): Promise<Feeds> {
  const [adsbMil, adsbEmergency, gpsJam, exercises, navarea, bgpRouting, energyAnomalies, polymarket, kalshi, notam] =
    await Promise.all([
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
    ]);
  return { adsbMil, adsbEmergency, gpsJam, exercises, navarea, bgpRouting, energyAnomalies, polymarket, kalshi, notam };
}

/** 사전 준비 5대 조건용 추가 피드 5종(DSCA FMS·시세·UKMTO·미 공식문서·AIS) */
export async function loadPreConflictExtraFeeds(): Promise<ExtraFeeds> {
  const [dscaFms, stocks, ukmto, usDocs, ais] = await Promise.all([
    dscaLoader(),
    stocksLoader(),
    ukmtoLoader(),
    usDocsLoader(),
    aisLoader(),
  ]);
  return { dscaFms, stocks, ukmto, usDocs, ais: ais.vessels, aisStale: ais.stale };
}

/**
 * 전선 수렴 Flash 감시자가 쓰는 묶음 — 레이더 6축 피드에 UKMTO·시세·IODA 인터넷 장애를 더한다.
 * 무료 라우트만 쓰고, AIS 13개 요청·DSCA·미 공식문서는 부르지 않는다.
 */
export async function loadTheaterConvergenceFeeds(): Promise<{
  feeds: Feeds;
  ukmto: UkmtoIncidentPoint[] | null;
  stocks: StockTickerItem[] | null;
  internetOutages: InternetOutageAlert[] | null;
}> {
  const [feeds, ukmto, stocks, internetOutages] = await Promise.all([
    loadPreConflictRadarFeeds(),
    ukmtoLoader(),
    stocksLoader(),
    internetOutagesLoader(),
  ]);
  return { feeds, ukmto, stocks, internetOutages };
}

export function usePreConflictConvergence(args: {
  enabled: boolean;
  news?: readonly NewsStreamItem[] | null;
  now?: number;
  /**
   * true면 레이더(동시 징후 6축)에 필요한 기본 피드만 읽는다.
   * 화약고 핀 스트립처럼 사전 준비 5대 조건(AIS 군함 포함)까지는 필요 없을 때 쓴다 —
   * 무료 라우트라도 첫 화면에서 20여 요청을 던지지 않게 한다.
   */
  radarOnly?: boolean;
}): { radar: PreConflictRadar; prepositioning: MilitaryPrepositioningBoard; loading: boolean } {
  const { enabled, news, now, radarOnly = false } = args;
  const [feeds, setFeeds] = useState<Feeds>(EMPTY_FEEDS);
  const [extra, setExtra] = useState<ExtraFeeds>(EMPTY_EXTRA);
  // 창을 연 첫 순간에 「활성 없음」으로 읽히지 않게, 켜져 있으면 받는 중으로 시작한다
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setLoading(true);
    let pending = radarOnly ? 1 : 2;
    const settle = () => {
      pending -= 1;
      if (alive && pending === 0) setLoading(false);
    };

    void loadPreConflictRadarFeeds().then((next) => {
      if (!alive) return;
      setFeeds(next);
      settle();
    });

    if (!radarOnly) {
      void loadPreConflictExtraFeeds().then((next) => {
        if (!alive) return;
        setExtra(next);
        settle();
      });
    }

    return () => {
      alive = false;
    };
  }, [enabled, radarOnly]);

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

  const prepositioning = useMemo(() => {
    const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    const snapshot: PrepositioningSnapshot = {
      ...emptyPrepositioningSnapshot(nowMs),
      ...feeds,
      ...extra,
      now: nowMs,
      news: news ?? null,
    };
    return buildMilitaryPrepositioning(snapshot);
  }, [feeds, extra, news, now]);

  return { radar, prepositioning, loading };
}
