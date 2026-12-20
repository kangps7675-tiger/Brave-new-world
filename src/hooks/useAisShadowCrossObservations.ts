"use client";

import { useEffect, useMemo, useState } from "react";
import type { AisVessel } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import { parseNavareaApiPayload } from "@/lib/navareaHatch";
import type { ChokeTransitStress } from "@/lib/portWatch";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  AIS_SHADOW_TARGETS,
  buildAisShadowCrossObservation,
  getAisShadowTarget,
  type AisShadowCrossObservation,
} from "@/lib/aisShadowCrossObservation";

/**
 * 핵심 해역 지상 AIS 음영 · 교차 관측 자료 묶음.
 *
 * 초크포인트 카드나 해협 카드를 열 때만, 이미 있는 무료 공개 라우트를 한 번씩 읽는다.
 *  - `/api/ais` (해역 상자별)   — 지상 AIS 척수·스테일 여부
 *  - `/api/ukmto`               — 최근 72시간 해상 경보
 *  - `/api/navarea`             — 항행경보
 *  - `/api/portwatch`           — IMF PortWatch 통과량 (6~12시간 캐시)
 *  - `/api/gps-jam`             — GPS 재밍 셀 (하루 1회 갱신)
 *  - `/api/news-stream`         — 선사 우회·중단 트리거 판별용 속보 풀
 *
 * 새 유료 호출은 없다. 응답을 못 받으면 null로 남기고, 판정 함수가 0이 아니라
 * 「미수신」으로 적는다. demo 표본은 실측이 아니므로 버린다.
 *
 * 같은 세션에서 카드를 닫았다 열어도 서버를 되풀이해 부르지 않게 키마다 TTL을 둔다.
 */

const SEC = 1000;
const MIN_MS = 60 * SEC;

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
    // 실패도 짧게 기억한다 — 카드를 닫았다 열 때마다 같은 실패를 되풀이하지 않는다
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

/** 테스트 전용 — 기억한 응답을 비운다 */
export function __resetAisShadowCacheForTests(): void {
  cache.clear();
  inflight.clear();
}

type AisApiPayload = {
  vessels?: AisVessel[];
  stale?: boolean;
  demo?: boolean;
  error?: string;
};

type AisSample = { vessels: AisVessel[] | null; stale: boolean };

function aisLoader(targetId: string, lat: number, lng: number): Promise<AisSample | null> {
  const url = `/api/ais?lat=${lat}&lng=${lng}&dist=250&max=200&class=all&provider=auto`;
  return cachedJson<AisApiPayload>(`aisShadow:ais:${targetId}`, url, 60 * SEC).then((payload) => {
    if (!payload || payload.demo === true || !Array.isArray(payload.vessels)) return null;
    return { vessels: payload.vessels, stale: payload.stale === true };
  });
}

function ukmtoLoader(): Promise<UkmtoIncidentPoint[] | null> {
  return cachedJson<{ incidents?: UkmtoIncidentPoint[] }>("aisShadow:ukmto", "/api/ukmto?limit=200", 5 * MIN_MS).then(
    (payload) => (payload && Array.isArray(payload.incidents) ? payload.incidents : null),
  );
}

function navareaLoader(): Promise<NavareaFeaturePoint[] | null> {
  return cachedJson<Record<string, unknown>>("aisShadow:navarea", "/api/navarea", 10 * MIN_MS).then((payload) => {
    if (!payload || payload.type !== "FeatureCollection") return null;
    // 성공 응답에는 dataAsOf 키가 늘 있다. 실패 폴백은 features: []만 돌려준다
    if (!("dataAsOf" in payload)) return null;
    try {
      return parseNavareaApiPayload(payload);
    } catch {
      return null;
    }
  });
}

function portwatchLoader(): Promise<Record<string, ChokeTransitStress> | null> {
  return cachedJson<{ transits?: Record<string, ChokeTransitStress> }>(
    "aisShadow:portwatch",
    "/api/portwatch",
    5 * MIN_MS,
  ).then((payload) => (payload && payload.transits && typeof payload.transits === "object" ? payload.transits : null));
}

function gpsLoader(): Promise<GpsJamCell[] | null> {
  return cachedJson<{ cells?: GpsJamCell[]; error?: string }>("aisShadow:gps", "/api/gps-jam", 15 * MIN_MS).then(
    (payload) => (payload && !payload.error && Array.isArray(payload.cells) ? payload.cells : null),
  );
}

function newsItemsFromStream(payload: unknown): NewsStreamItem[] | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const root = payload as Record<string, unknown>;
  const lists = [root.hero, root.flashHeroes, root.verified, root.stateMedia];
  if (!lists.some((l) => Array.isArray(l))) return null;
  const out: NewsStreamItem[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) {
      if (list && typeof list === "object") out.push(list as NewsStreamItem);
      continue;
    }
    for (const item of list) {
      if (item && typeof item === "object") out.push(item as NewsStreamItem);
    }
  }
  return out;
}

function newsLoader(): Promise<NewsStreamItem[] | null> {
  return cachedJson<Record<string, unknown>>("aisShadow:news", "/api/news-stream", 3 * MIN_MS).then((payload) =>
    newsItemsFromStream(payload),
  );
}

export type AisShadowCrossSnapshot = {
  loaded: boolean;
  byId: Record<string, AisShadowCrossObservation>;
};

const EMPTY: AisShadowCrossSnapshot = { loaded: false, byId: {} };

export function useAisShadowCrossObservations(
  targetIds: readonly string[],
  now?: number,
): AisShadowCrossSnapshot {
  const key = useMemo(
    () => Array.from(new Set(targetIds.filter((id) => getAisShadowTarget(id) !== null))).sort().join(","),
    [targetIds],
  );
  const [snapshot, setSnapshot] = useState<AisShadowCrossSnapshot>(EMPTY);

  useEffect(() => {
    if (!key) {
      setSnapshot((prev) => (prev.loaded || Object.keys(prev.byId).length > 0 ? EMPTY : prev));
      return undefined;
    }
    let alive = true;
    const ids = key.split(",");
    const targets = ids
      .map((id) => getAisShadowTarget(id))
      .filter((t): t is NonNullable<typeof t> => t !== null);

    void Promise.all([
      Promise.all(targets.map((t) => aisLoader(t.id, t.lat, t.lng))),
      ukmtoLoader(),
      navareaLoader(),
      portwatchLoader(),
      gpsLoader(),
      newsLoader(),
    ]).then(([aisSamples, ukmto, navarea, transits, gpsJam, news]) => {
      if (!alive) return;
      const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
      const byId: Record<string, AisShadowCrossObservation> = {};
      targets.forEach((target, i) => {
        const sample = aisSamples[i] ?? null;
        byId[target.id] = buildAisShadowCrossObservation({
          target,
          ais: sample ? { vessels: sample.vessels, stale: sample.stale } : null,
          ukmto,
          navarea,
          portwatch: transits ? transits[target.id] ?? null : null,
          gpsJam,
          news,
          now: nowMs,
        });
      });
      setSnapshot({ loaded: true, byId });
    });

    return () => {
      alive = false;
    };
  }, [key, now]);

  return snapshot;
}

/** 모든 핵심 해역 — 테스트·진단용 */
export const AIS_SHADOW_ALL_TARGET_IDS: readonly string[] = AIS_SHADOW_TARGETS.map((t) => t.id);
