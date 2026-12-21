"use client";

import { useEffect, useState } from "react";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { AirspaceAlert } from "@/lib/notam";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { WarRiskQuote } from "@/lib/warRiskQuotes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { PowerGridPayload } from "@/lib/powerGrid";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { SecFilingItem } from "@/lib/secFilings";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { CentralBankItem } from "@/lib/centralBankFeed";
import type { EuGasStoragePayload } from "@/lib/euGasStorage";
import {
  USGS_RADIUS_KM,
  USGS_WINDOW_HOURS,
  inFaaScope,
  needsMarketCheck,
  needsQuakeCheck,
  warRiskRegionFor,
  type UsgsQuakeRow,
} from "@/lib/dossierCrossVerify";
import { dossierEventText } from "@/lib/dossierContext";
import { needsNonCoordSignalSources } from "@/lib/dossier/nonCoordEvidence";

/**
 * 사건 파일의 교차검증 센서 — 파일을 열 때 필요한 것만 한 번씩 읽는다.
 *
 *  - GPS 교란: 어느 사건이든. GPSJam 하루 한 장이라 6시간 기억한다.
 *  - 공역 통제: 미국 FAA 범위 안 사건만. 범위 밖이면 부르지 않고 "미확인"으로 둔다.
 *  - 항공기 비상신호(스쿼크 7700·7600·7500): 좌표가 있는 사건이면 어느 것이든. 전 세계 목록을 받아 반경으로 걸러 본다.
 *  - UKMTO·AIS: 해상 사건만.
 *  - USGS 천층 진동: 폭발·탄약고·지하시설·대규모 타격만.
 *  - 시장(전쟁위험 보험료·유가·해운지수): 해상·공급망·대규모 타격만.
 *  - 주변 맥락 4축(에너지 시설 이상·군사훈련 구역·전력/BGP·공시/정책): 지구본이 이미 불러 쓰는
 *    같은 주소를 다시 읽는다. 전부 무료 공개 자료이고 라우트가 서버·CDN 캐시를 두므로
 *    새 유료 호출은 늘지 않는다. 받지 못한 응답은 null로 남겨 화면이 미확인으로 적는다.
 *
 * 실패는 `null`로 남긴다. 화면은 "0건"과 "아직 모름"을 가른다.
 * 같은 세션에서 사건 파일을 여러 번 열어도 서버를 다시 부르지 않는다.
 */

const MIN_MS = 60_000;

type GpsSnapshot = { date: string | null; cells: GpsJamCell[] };

export type CrossSensorSnapshot = {
  gps: GpsSnapshot | null;
  notam: AirspaceAlert[] | null;
  emergency: MilitaryAircraft[] | null;
  ukmto: UkmtoIncidentPoint[] | null;
  ais: AisVessel[] | null;
  warRisk: WarRiskQuote[] | null;
  freight: FreightIndex[] | null;
  stocks: StockTickerItem[] | null;
  quakes: UsgsQuakeRow[] | null;
  energyAnomalies: EnergyAnomaly[] | null;
  exercises: MilitaryExercise[] | null;
  powerGrid: PowerGridPayload | null;
  bgpRouting: BgpRoutingPayload | null;
  secFilings: SecFilingItem[] | null;
  dscaFms: DscaFmsItem[] | null;
  centralBank: CentralBankItem[] | null;
  euGas: EuGasStoragePayload | null;
};

const EMPTY: CrossSensorSnapshot = {
  gps: null,
  notam: null,
  emergency: null,
  ukmto: null,
  ais: null,
  warRisk: null,
  freight: null,
  stocks: null,
  quakes: null,
  energyAnomalies: null,
  exercises: null,
  powerGrid: null,
  bgpRouting: null,
  secFilings: null,
  dscaFms: null,
  centralBank: null,
  euGas: null,
};

type Entry = { at: number; value: unknown };
const cache = new Map<string, Entry>();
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
    // 실패도 짧게 기억한다 — 파일을 닫았다 열 때마다 같은 실패를 다시 부르지 않는다
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

function gpsLoader(): Promise<GpsSnapshot | null> {
  return cachedJson<{ date?: string | null; cells?: GpsJamCell[] }>(
    "cross:gps",
    "/api/gps-jam",
    6 * 60 * MIN_MS,
  ).then((payload) => {
    if (!payload || !Array.isArray(payload.cells)) return null;
    return { date: payload.date ?? null, cells: payload.cells };
  });
}

function notamLoader(): Promise<AirspaceAlert[] | null> {
  return cachedJson<{ alerts?: AirspaceAlert[] }>("cross:notam", "/api/notam", 5 * MIN_MS).then((payload) =>
    payload && Array.isArray(payload.alerts) ? payload.alerts : null,
  );
}

function emergencyLoader(): Promise<MilitaryAircraft[] | null> {
  return cachedJson<{ ok?: boolean; aircraft?: MilitaryAircraft[] }>(
    "cross:emergency",
    "/api/adsb-emergency",
    MIN_MS,
  ).then((payload) =>
    // ok:false(상류 실패)나 빈 배열을 "비상 코드 없음"으로 확정하지 않는다 — null이면 미확인
    payload && payload.ok !== false && Array.isArray(payload.aircraft)
      ? payload.aircraft
      : null,
  );
}

function ukmtoLoader(): Promise<UkmtoIncidentPoint[] | null> {
  return cachedJson<{ incidents?: UkmtoIncidentPoint[] }>(
    "cross:ukmto",
    "/api/ukmto?limit=200",
    5 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.incidents) ? payload.incidents : null));
}

function aisLoader(lat: number, lng: number): Promise<AisVessel[] | null> {
  const key = `cross:ais:${lat.toFixed(2)}:${lng.toFixed(2)}`;
  const url = `/api/ais?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}&dist=200&max=400`;
  return cachedJson<{ vessels?: AisVessel[] }>(key, url, 2 * MIN_MS).then((payload) =>
    payload && Array.isArray(payload.vessels) ? payload.vessels : null,
  );
}

function warRiskLoader(region: string): Promise<WarRiskQuote[] | null> {
  const key = `cross:warrisk:${region}`;
  return cachedJson<{ quotes?: WarRiskQuote[] }>(
    key,
    `/api/war-risk?region=${encodeURIComponent(region)}&days=180`,
    15 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.quotes) ? payload.quotes : null));
}

function freightLoader(): Promise<FreightIndex[] | null> {
  return cachedJson<{ indices?: FreightIndex[] }>("cross:freight", "/api/freight-indices", 12 * MIN_MS).then(
    (payload) => (payload && Array.isArray(payload.indices) ? payload.indices : null),
  );
}

function stocksLoader(): Promise<StockTickerItem[] | null> {
  return cachedJson<{ tickers?: StockTickerItem[] }>("cross:stocks", "/api/stock-tickers", 12 * MIN_MS).then(
    (payload) => (payload && Array.isArray(payload.tickers) ? payload.tickers : null),
  );
}

function quakeLoader(lat: number, lng: number, at: number): Promise<UsgsQuakeRow[] | null> {
  const key = `cross:usgs:${lat.toFixed(2)}:${lng.toFixed(2)}:${Math.round(at / 3_600_000)}`;
  const url = `/api/usgs-quakes?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}&radiusKm=${USGS_RADIUS_KM}&hours=${USGS_WINDOW_HOURS}&at=${Math.round(at)}`;
  return cachedJson<{ quakes?: UsgsQuakeRow[] }>(key, url, 10 * MIN_MS).then((payload) =>
    payload && Array.isArray(payload.quakes) ? payload.quakes : null,
  );
}

/* ── 주변 맥락 4축 — 지구본이 이미 쓰는 같은 무료 라우트를 다시 읽는다 ── */

function energyAnomaliesLoader(): Promise<EnergyAnomaly[] | null> {
  return cachedJson<{ ok?: boolean; anomalies?: EnergyAnomaly[] }>(
    "cross:energy",
    "/api/layers/energy-anomalies",
    5 * MIN_MS,
  ).then((payload) => (payload && payload.ok === true && Array.isArray(payload.anomalies) ? payload.anomalies : null));
}

function exercisesLoader(): Promise<MilitaryExercise[] | null> {
  return cachedJson<{ exercises?: MilitaryExercise[] }>("cross:exercises", "/api/military-exercises", 3 * MIN_MS).then(
    (payload) => (payload && Array.isArray(payload.exercises) ? payload.exercises : null),
  );
}

function powerGridLoader(): Promise<PowerGridPayload | null> {
  return cachedJson<PowerGridPayload>("cross:powergrid", "/api/power-grid", 2 * MIN_MS).then((payload) =>
    payload && payload.ok === true && Array.isArray(payload.markets) ? payload : null,
  );
}

function bgpRoutingLoader(): Promise<BgpRoutingPayload | null> {
  return cachedJson<BgpRoutingPayload>("cross:bgp", "/api/bgp-routing", 5 * MIN_MS).then((payload) =>
    payload && payload.ok === true && Array.isArray(payload.countries) ? payload : null,
  );
}

function secFilingsLoader(): Promise<SecFilingItem[] | null> {
  return cachedJson<{ ok?: boolean; items?: SecFilingItem[] }>("cross:sec", "/api/sec-filings", 5 * MIN_MS).then(
    (payload) => (payload && payload.ok === true && Array.isArray(payload.items) ? payload.items : null),
  );
}

function dscaFmsLoader(): Promise<DscaFmsItem[] | null> {
  return cachedJson<{ ok?: boolean; items?: DscaFmsItem[] }>("cross:dsca", "/api/dsca-fms", 5 * MIN_MS).then(
    (payload) => (payload && payload.ok === true && Array.isArray(payload.items) ? payload.items : null),
  );
}

function centralBankLoader(): Promise<CentralBankItem[] | null> {
  return cachedJson<{ ok?: boolean; items?: CentralBankItem[] }>("cross:cb", "/api/central-banks", 5 * MIN_MS).then(
    (payload) => (payload && payload.ok === true && Array.isArray(payload.items) ? payload.items : null),
  );
}

function euGasLoader(): Promise<EuGasStoragePayload | null> {
  return cachedJson<EuGasStoragePayload>("cross:eugas", "/api/eu-gas-storage", 30 * MIN_MS).then((payload) =>
    payload && payload.ok === true && payload.available !== false ? payload : null,
  );
}

function hasPoint(item: Pick<StackItem, "lat" | "lng">): boolean {
  return Number.isFinite(item.lat) && Number.isFinite(item.lng);
}

export function useCrossSensors(args: {
  item: StackItem;
  enabled: boolean;
}): { sensors: CrossSensorSnapshot; loading: boolean } {
  const { item, enabled } = args;
  const [sensors, setSensors] = useState<CrossSensorSnapshot>(EMPTY);
  const [loading, setLoading] = useState(enabled);

  const text = dossierEventText(item);
  const market = needsMarketCheck(item, text);
  const quake = needsQuakeCheck(text);
  const maritime = Boolean(item.sea) || market;
  const usAirspace = hasPoint(item) && inFaaScope(item.lat, item.lng);
  const point = hasPoint(item);
  // 좌표 없는 제재·거시·사이버·에너지 사건도 이미 받아 둔 1차 신호(BGP·전력·공시·중앙은행)와
  // 맞춰 볼 수 있게, 사안이 걸릴 때만 같은 라우트를 읽는다. 좌표 기반 센서는 열지 않는다.
  const nonCoord = !point && needsNonCoordSignalSources(text);

  useEffect(() => {
    if (!enabled) {
      setSensors(EMPTY);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);

    const region = warRiskRegionFor(item);
    const gps = point ? gpsLoader() : Promise.resolve(null);
    const notam = usAirspace ? notamLoader() : Promise.resolve(null);
    const emergency = point ? emergencyLoader() : Promise.resolve(null);
    const ukmto = maritime ? ukmtoLoader() : Promise.resolve(null);
    const ais = maritime && point ? aisLoader(item.lat, item.lng) : Promise.resolve(null);
    const warRisk = region ? warRiskLoader(region) : Promise.resolve(null);
    const freight = maritime ? freightLoader() : Promise.resolve(null);
    const stocks = maritime ? stocksLoader() : Promise.resolve(null);
    const quakes = quake && point ? quakeLoader(item.lat, item.lng, item.at) : Promise.resolve(null);
    // 주변 맥락 4축 — 좌표가 있으면 거리·구역·나라로, 좌표 없는 사건은 글의 나라·사안으로 맞춘다.
    const energy = point ? energyAnomaliesLoader() : Promise.resolve(null);
    const exercises = point ? exercisesLoader() : Promise.resolve(null);
    const powerGrid = point || nonCoord ? powerGridLoader() : Promise.resolve(null);
    const bgp = point || nonCoord ? bgpRoutingLoader() : Promise.resolve(null);
    const sec = point || nonCoord ? secFilingsLoader() : Promise.resolve(null);
    const dsca = point || nonCoord ? dscaFmsLoader() : Promise.resolve(null);
    const centralBank = point || nonCoord ? centralBankLoader() : Promise.resolve(null);
    const euGas = point || nonCoord ? euGasLoader() : Promise.resolve(null);

    void Promise.all([
      gps,
      notam,
      emergency,
      ukmto,
      ais,
      warRisk,
      freight,
      stocks,
      quakes,
      energy,
      exercises,
      powerGrid,
      bgp,
      sec,
      dsca,
      centralBank,
      euGas,
    ]).then(([g, n, e, u, a, w, f, s, q, en, ex, pg, bg, sc, ds, cb, gas]) => {
        if (!alive) return;
        setSensors({
          gps: g,
          notam: n,
          emergency: e,
          ukmto: u,
          ais: a,
          warRisk: w,
          freight: f,
          stocks: s,
          quakes: q,
          energyAnomalies: en,
          exercises: ex,
          powerGrid: pg,
          bgpRouting: bg,
          secFilings: sc,
          dscaFms: ds,
          centralBank: cb,
          euGas: gas,
        });
        setLoading(false);
      });

    return () => {
      alive = false;
    };
    // 좌표가 바뀌면 다른 사건이다. 해역·공역·시장 여부는 그 좌표에서 다시 판단한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, item.id, item.lat, item.lng]);

  return { sensors, loading };
}
