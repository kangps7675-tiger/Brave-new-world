"use client";

import { useEffect, useState } from "react";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { PolymarketInflection, PolymarketListPayload } from "@/lib/polymarket/types";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import { pickMarketForText } from "@/components/globe/polymarket/PolymarketCaseMatch";

/**
 * 사건 7일 전 리플레이가 쓰는 바깥 신호 — 이미 있는 무료 라우트만 다시 읽는다.
 *
 *  - `/api/ukmto?limit=200`            해상 피격·경고(해역 좌표로 거른다)
 *  - `/api/internet-outages?days=7`     IODA 인터넷 장애(사건 나라 ISO2로 거른다)
 *  - `/api/layers/energy-anomalies`     USGS 지진·NASA FIRMS 열점(사건 좌표로 거른다)
 *  - `/api/polymarket` → `/api/polymarket/history?interval=1w&pins=0`
 *                                       이 사건과 맞는 마켓의 확률 시계열에서 찾은 급변 시각
 *
 * 새 유료 API·LLM 호출은 없다. 라우트가 이미 서버·CDN 캐시를 두고, 이 훅도 세션 동안
 * 같은 주소를 다시 부르지 않는다(5분). 응답을 못 받으면 `null`로 남기고 화면은
 * 「기록 없음 (미수신 포함)」으로 비워 둔다 — 0건과 못 받았음을 섞지 않는다.
 */

export type ReplayPolymarketFeed = {
  question: string;
  url: string;
  inflections: PolymarketInflection[];
};

export type EventReplayFeeds = {
  ukmto: UkmtoIncidentPoint[] | null;
  outages: InternetOutageAlert[] | null;
  energy: EnergyAnomaly[] | null;
  polymarket: ReplayPolymarketFeed | null;
};

const EMPTY_FEEDS: EventReplayFeeds = {
  ukmto: null,
  outages: null,
  energy: null,
  polymarket: null,
};

const TTL_MS = 5 * 60_000;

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

function cachedJson<T>(key: string, url: string): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.value as T | null);
  const running = inflight.get(key);
  if (running) return running as Promise<T | null>;
  const promise = getJson<T>(url).finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise.then((value) => {
    // 실패도 짧게 기억한다 — 사건 파일을 닫았다 열 때마다 같은 실패를 되풀이하지 않는다
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

async function loadPolymarket(query: string): Promise<ReplayPolymarketFeed | null> {
  if (query.trim().length < 8) return null;
  const list = await cachedJson<PolymarketListPayload>("replay:polymarket-list", "/api/polymarket?limit=20");
  const markets = Array.isArray(list?.markets) ? list!.markets : [];
  if (markets.length === 0) return null;
  const market = pickMarketForText(query, markets);
  if (!market || !market.tokenId) return null;
  const history = await cachedJson<{ inflections?: PolymarketInflection[] }>(
    `replay:polymarket-history:${market.tokenId}`,
    `/api/polymarket/history?tokenId=${encodeURIComponent(market.tokenId)}&interval=1w&pins=0`,
  );
  const inflections = Array.isArray(history?.inflections) ? history!.inflections! : [];
  return { question: market.question, url: market.url, inflections };
}

async function loadFeeds(query: string): Promise<EventReplayFeeds> {
  const [ukmto, outages, energy, polymarket] = await Promise.all([
    cachedJson<{ incidents?: UkmtoIncidentPoint[] }>("replay:ukmto", "/api/ukmto?limit=200"),
    cachedJson<{ alerts?: InternetOutageAlert[] }>("replay:ioda", "/api/internet-outages?days=7"),
    cachedJson<{ ok?: boolean; anomalies?: EnergyAnomaly[] }>("replay:energy", "/api/layers/energy-anomalies"),
    loadPolymarket(query),
  ]);
  return {
    ukmto: Array.isArray(ukmto?.incidents) ? ukmto!.incidents! : null,
    outages: Array.isArray(outages?.alerts) ? outages!.alerts! : null,
    energy: energy?.ok === true && Array.isArray(energy.anomalies) ? energy.anomalies : null,
    polymarket,
  };
}

export function useEventReplayFeeds(args: { enabled: boolean; text: string }): EventReplayFeeds {
  const [feeds, setFeeds] = useState<EventReplayFeeds>(EMPTY_FEEDS);
  // 긴 본문 전체를 키로 쓰지 않는다 — 매칭에 필요한 앞부분만 안정적으로 본다
  const query = (args.text ?? "").trim().slice(0, 800);

  useEffect(() => {
    if (!args.enabled) return undefined;
    let alive = true;
    void loadFeeds(query).then((next) => {
      if (alive) setFeeds(next);
    });
    return () => {
      alive = false;
    };
  }, [args.enabled, query]);

  return feeds;
}
