"use client";

import { useEffect, useMemo, useState } from "react";
import type { GpsJamCell } from "@/lib/gpsJam";
import {
  attachSeaState,
  disguisedBySegment,
  gpsJamBySegment,
  seaStateSamples,
  type DisguisedSignal,
  type GpsJamSignal,
} from "@/lib/routeSignals";
import type { RouteOption } from "@/lib/routeCheck";
import { formatPointQuery, type SeaStatePoint } from "@/lib/seaState";

type DisguisedVesselLite = {
  id: string;
  shipName: string;
  lat: number;
  lng: number;
  sanctionsMatch?: unknown;
};

export type RouteSignals = {
  /** 구간 id → 그 구간 근처 파고·바람 */
  sea: Record<string, SeaStatePoint | null>;
  /** 구간 id → GPS 교란 셀 수 */
  gps: Record<string, GpsJamSignal>;
  /** 구간 id → 위장·암흑 선단 */
  disguised: Record<string, DisguisedSignal>;
  gpsDate: string | null;
  seaFetchedAt: string | null;
  /** 파고 자료를 못 받았으면 true (화면은 "자료 없음") */
  seaUnavailable: boolean;
};

const EMPTY: RouteSignals = {
  sea: {},
  gps: {},
  disguised: {},
  gpsDate: null,
  seaFetchedAt: null,
  seaUnavailable: false,
};

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "default" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * 고른 항로의 구간별 현장 신호. 탭을 열었을 때(enabled) 한 번만 받아 온다.
 * - GPS 교란·위장 선박: 하루 1~6시간 단위 자료라 마운트 때 1회
 * - 해상 파고: 항로가 바뀔 때마다 구간 중간점 10곳까지 한 번에
 */
export function useRouteSignals(selected: RouteOption | null, enabled: boolean): RouteSignals {
  const [gpsCells, setGpsCells] = useState<GpsJamCell[] | null>(null);
  const [gpsDate, setGpsDate] = useState<string | null>(null);
  const [vessels, setVessels] = useState<DisguisedVesselLite[] | null>(null);
  const [seaPoints, setSeaPoints] = useState<SeaStatePoint[] | null>(null);
  const [seaFetchedAt, setSeaFetchedAt] = useState<string | null>(null);
  const [seaUnavailable, setSeaUnavailable] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (async () => {
      const [jam, dis] = await Promise.all([
        getJson<{ date?: string | null; cells?: GpsJamCell[] }>("/api/gps-jam"),
        getJson<{ vessels?: DisguisedVesselLite[] }>("/api/ais-disguised"),
      ]);
      if (!alive) return;
      if (jam?.cells) {
        setGpsCells(jam.cells);
        setGpsDate(jam.date ?? null);
      }
      if (dis?.vessels) setVessels(dis.vessels);
    })();
    return () => {
      alive = false;
    };
  }, [enabled]);

  const samples = useMemo(
    () => (selected ? seaStateSamples(selected.segments) : []),
    [selected],
  );
  const sampleKey = useMemo(() => (samples.length ? formatPointQuery(samples) : ""), [samples]);

  useEffect(() => {
    if (!enabled || !sampleKey) {
      setSeaPoints(null);
      setSeaUnavailable(false);
      return;
    }
    let alive = true;
    setSeaUnavailable(false);
    void (async () => {
      const body = await getJson<{ points?: SeaStatePoint[]; fetchedAt?: string }>(
        `/api/sea-state?points=${encodeURIComponent(sampleKey)}`,
      );
      if (!alive) return;
      if (body?.points?.length) {
        setSeaPoints(body.points);
        setSeaFetchedAt(body.fetchedAt ?? null);
        setSeaUnavailable(false);
      } else {
        setSeaPoints(null);
        setSeaUnavailable(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [enabled, sampleKey]);

  return useMemo(() => {
    if (!selected) return EMPTY;
    return {
      sea: seaPoints ? attachSeaState(selected.segments, seaPoints) : {},
      gps: gpsCells ? gpsJamBySegment(selected.segments, gpsCells) : {},
      disguised: vessels ? disguisedBySegment(selected.segments, vessels) : {},
      gpsDate,
      seaFetchedAt,
      seaUnavailable,
    };
  }, [selected, seaPoints, gpsCells, vessels, gpsDate, seaFetchedAt, seaUnavailable]);
}
