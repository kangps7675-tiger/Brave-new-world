"use client";

import { useEffect, useState } from "react";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";
import type { PolymarketMarket, PolymarketListPayload } from "@/lib/polymarket/types";
import type { KalshiMarket, KalshiListPayload } from "@/lib/kalshi/types";

/**
 * 「7일 OSINT 카니우 보고서」가 여는 공개 자료 — 전부 기존 무료 라우트다(LLM 0회).
 *
 *  - `/api/news-stream`       최근 속보 풀
 *  - `/api/official-docs`     최근 7일 공식 문서
 *  - `/api/ukmto`             최근 해상 경보(해협만)
 *  - `/api/ais`               반경 내 현재 선박 스냅샷(해군 기지·해협만)
 *  - `/api/adsb-mil`          군용기 현재 스냅샷(공군 기지만)
 *  - `/api/polymarket`·`/api/kalshi`  지정학 예측시장 목록
 *
 * 받지 못한 응답은 null로 남긴다 — 화면은 "0건"과 "아직 모름(미확인)"을 가른다.
 * 같은 세션에서 여러 번 열어도 짧게 캐시해 서버를 다시 부르지 않는다.
 */

const MIN_MS = 60_000;

export type CrinkOsintDataSnapshot = {
  news: NewsStreamItem[] | null;
  docs: PolledDoc[] | null;
  ukmto: UkmtoIncidentPoint[] | null;
  ais: AisVessel[] | null;
  aircraft: MilitaryAircraft[] | null;
  polymarket: PolymarketMarket[] | null;
  kalshi: KalshiMarket[] | null;
};

export const EMPTY_CRINK_OSINT_DATA: CrinkOsintDataSnapshot = {
  news: null,
  docs: null,
  ukmto: null,
  ais: null,
  aircraft: null,
  polymarket: null,
  kalshi: null,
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
    // 실패도 짧게 기억한다 — 창을 닫았다 열 때마다 같은 실패를 되풀이하지 않는다
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

function mergeNews(payload: NewsStreamPayload | null): NewsStreamItem[] | null {
  if (!payload) return null;
  const rows: NewsStreamItem[] = [];
  const push = (item: NewsStreamItem | null | undefined) => {
    if (item && typeof item.id === "string") rows.push(item);
  };
  push(payload.hero);
  for (const h of payload.flashHeroes ?? []) push(h);
  for (const item of payload.verified ?? []) push(item);
  for (const item of payload.stateMedia ?? []) push(item);
  const seen = new Set<string>();
  const out = rows.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  // 보통은 비어 있지 않지만, pending 뼈대만 온 경우는 "받음(0건)"이다
  return out;
}

function newsLoader(lang: "ko" | "en"): Promise<NewsStreamItem[] | null> {
  return cachedJson<NewsStreamPayload>(
    `crink:news:${lang}`,
    `/api/news-stream?lang=${lang}`,
    2 * MIN_MS,
  ).then(mergeNews);
}

function docsLoader(): Promise<PolledDoc[] | null> {
  return cachedJson<{ docs?: PolledDoc[] }>(
    "crink:docs",
    "/api/official-docs?days=7&limit=150",
    5 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.docs) ? payload.docs : null));
}

function ukmtoLoader(): Promise<UkmtoIncidentPoint[] | null> {
  return cachedJson<{ incidents?: UkmtoIncidentPoint[] }>(
    "crink:ukmto",
    "/api/ukmto?limit=200",
    5 * MIN_MS,
  ).then((payload) => (payload && Array.isArray(payload.incidents) ? payload.incidents : null));
}

function aisLoader(lat: number, lng: number, radiusKm: number): Promise<AisVessel[] | null> {
  const distNm = Math.min(1500, Math.max(25, Math.ceil(radiusKm / 1.852)));
  const key = `crink:ais:${lat.toFixed(2)}:${lng.toFixed(2)}:${distNm}`;
  const url = `/api/ais?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}&dist=${distNm}&max=250`;
  return cachedJson<{ vessels?: AisVessel[] }>(key, url, 2 * MIN_MS).then((payload) =>
    payload && Array.isArray(payload.vessels) ? payload.vessels : null,
  );
}

function aircraftLoader(): Promise<MilitaryAircraft[] | null> {
  return cachedJson<{ aircraft?: MilitaryAircraft[] }>(
    "crink:adsb-mil",
    "/api/adsb-mil?max=1500",
    2 * MIN_MS,
  ).then((payload) =>
    payload && Array.isArray(payload.aircraft) ? payload.aircraft : null,
  );
}

function polymarketLoader(): Promise<PolymarketMarket[] | null> {
  return cachedJson<PolymarketListPayload>(
    "crink:polymarket",
    "/api/polymarket?topic=all&limit=20",
    5 * MIN_MS,
  ).then((payload) =>
    payload && payload.ok !== false && Array.isArray(payload.markets) ? payload.markets : null,
  );
}

function kalshiLoader(): Promise<KalshiMarket[] | null> {
  return cachedJson<KalshiListPayload>(
    "crink:kalshi",
    "/api/kalshi?topic=all&limit=20",
    5 * MIN_MS,
  ).then((payload) =>
    payload && payload.ok !== false && Array.isArray(payload.markets) ? payload.markets : null,
  );
}

export function useCrinkOsintData(args: {
  enabled: boolean;
  lang: "ko" | "en";
  lat: number;
  lng: number;
  watchAis: boolean;
  watchAir: boolean;
  ukmtoApplicable: boolean;
  radiusKm: number;
}): { data: CrinkOsintDataSnapshot; loading: boolean } {
  const { enabled, lang, lat, lng, watchAis, watchAir, ukmtoApplicable, radiusKm } = args;
  const [data, setData] = useState<CrinkOsintDataSnapshot>(EMPTY_CRINK_OSINT_DATA);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) {
      setData(EMPTY_CRINK_OSINT_DATA);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setData(EMPTY_CRINK_OSINT_DATA);

    const tasks: Array<Promise<void>> = [];
    const assign = <K extends keyof CrinkOsintDataSnapshot>(
      key: K,
      promise: Promise<CrinkOsintDataSnapshot[K]>,
    ) => {
      tasks.push(
        promise.then((value) => {
          if (!alive) return;
          setData((prev) => ({ ...prev, [key]: value }));
        }),
      );
    };

    assign("news", newsLoader(lang));
    assign("docs", docsLoader());
    assign("polymarket", polymarketLoader());
    assign("kalshi", kalshiLoader());
    if (ukmtoApplicable) assign("ukmto", ukmtoLoader());
    if (watchAis) assign("ais", aisLoader(lat, lng, radiusKm));
    if (watchAir) assign("aircraft", aircraftLoader());

    void Promise.all(tasks).then(() => {
      if (alive) setLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [enabled, lang, lat, lng, watchAis, watchAir, ukmtoApplicable, radiusKm]);

  return { data, loading };
}
