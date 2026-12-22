"use client";

import { useEffect, useMemo, useState } from "react";
import type { AisVessel } from "@/data/geoTypes";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import type { PreConflictRadar } from "@/lib/preConflictConvergence";
import {
  buildStatementVsPhysics,
  type PortwatchTransitsPayload,
  type StatementDoc,
  type StatementVsPhysicsBoard,
} from "@/lib/statementVsPhysics";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  loadPreConflictExtraFeeds,
  loadPreConflictRadarFeeds,
} from "./usePreConflictConvergence";

/**
 * 「발표 vs 물리」 어긋남 대조 자료 묶음 — 상황실 창을 열 때만 돈다.
 *
 * 추가 유료 API 0원 · LLM 호출 0원. 이미 쓰는 무료 라우트만 읽는다.
 *  - `/api/official-docs?days=7&limit=400` — 발표 측(공식 문서, 전 발행처)
 *  - `/api/portwatch`                     — 해협 통항량 30일 평균 기준선
 *  - `/api/internet-outages?days=2`       — IODA 인터넷 차단
 *  - 화약고 훅 캐시를 그대로 쓰는 피드(에너지 열점·UKMTO·AIS) — 중복 요청 없음
 *
 * 응답을 못 받으면 null로 남기고, 판정 함수가 「대조 불가 · 데이터 미수신」으로 적는다.
 * 같은 세션에서 창을 닫았다 열어도 서버를 다시 부르지 않게 키마다 TTL을 둔다.
 */

const MIN_MS = 60_000;

/** 발표 측 공식 문서 — 최근 7일(판정은 48시간만 본다) 전 발행처, 한 응답 상한 400행 */
export const SVP_OFFICIAL_DOCS_URL = "/api/official-docs?days=7&limit=400";
export const SVP_PORTWATCH_URL = "/api/portwatch";
export const SVP_IODA_URL = "/api/internet-outages?days=2";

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
    cache.set(key, { at: Date.now(), value });
    return value;
  });
}

function statementDocsLoader(): Promise<StatementDoc[] | null> {
  return cachedJson<{ docs?: StatementDoc[]; dbUnavailable?: boolean }>(
    "svp:docs",
    SVP_OFFICIAL_DOCS_URL,
    10 * MIN_MS,
  ).then((payload) =>
    payload && payload.dbUnavailable !== true && Array.isArray(payload.docs) ? payload.docs : null,
  );
}

function portwatchLoader(): Promise<PortwatchTransitsPayload | null> {
  return cachedJson<PortwatchTransitsPayload>("svp:portwatch", SVP_PORTWATCH_URL, 10 * MIN_MS).then(
    (payload) => (payload && !payload.error && payload.transits ? payload : null),
  );
}

function internetOutagesLoader(): Promise<InternetOutageAlert[] | null> {
  return cachedJson<{ alerts?: InternetOutageAlert[] }>("svp:ioda", SVP_IODA_URL, 5 * MIN_MS).then(
    (payload) => (payload && Array.isArray(payload.alerts) ? payload.alerts : null),
  );
}

export type StatementVsPhysicsFeeds = {
  docs: StatementDoc[] | null;
  portwatch: PortwatchTransitsPayload | null;
  energy: readonly EnergyAnomaly[] | null;
  ukmto: readonly UkmtoIncidentPoint[] | null;
  outages: InternetOutageAlert[] | null;
  ais: Readonly<Record<string, readonly AisVessel[] | null>> | null;
  aisStale: Readonly<Record<string, boolean>> | null;
};

const EMPTY_FEEDS: StatementVsPhysicsFeeds = {
  docs: null,
  portwatch: null,
  energy: null,
  ukmto: null,
  outages: null,
  ais: null,
  aisStale: null,
};

export function useStatementVsPhysics(args: {
  enabled: boolean;
  radar: PreConflictRadar;
  now?: number;
}): { board: StatementVsPhysicsBoard; loading: boolean } {
  const { enabled, radar, now } = args;
  const [feeds, setFeeds] = useState<StatementVsPhysicsFeeds>(EMPTY_FEEDS);
  const [loading, setLoading] = useState(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all([
      statementDocsLoader(),
      portwatchLoader(),
      internetOutagesLoader(),
      loadPreConflictRadarFeeds(),
      loadPreConflictExtraFeeds(),
    ])
      .then(([docs, portwatch, outages, radarFeeds, extraFeeds]) => {
        if (!alive) return;
        setFeeds({
          docs,
          portwatch,
          energy: radarFeeds.energyAnomalies ?? null,
          ukmto: extraFeeds.ukmto ?? null,
          outages,
          ais: extraFeeds.ais ?? null,
          aisStale: extraFeeds.aisStale ?? null,
        });
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [enabled]);

  const board = useMemo(() => {
    const nowMs = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    return buildStatementVsPhysics({
      now: nowMs,
      radar,
      officialDocs: feeds.docs,
      portwatch: feeds.portwatch,
      energyAnomalies: feeds.energy,
      ukmto: feeds.ukmto,
      internetOutages: feeds.outages,
      ais: feeds.ais,
      aisStale: feeds.aisStale,
    });
  }, [now, radar, feeds]);

  return { board, loading };
}
