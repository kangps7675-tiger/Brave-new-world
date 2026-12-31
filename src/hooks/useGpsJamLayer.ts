"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildGpsJamAreas, type GpsJamAreaFeature } from "@/lib/gpsJamAreas";
import type { GpsJamCell } from "@/lib/gpsJam";
import type {
  GpsJamMode,
  GpsJamRealtimeInfo,
  RealtimeCell,
  SurgeZone,
} from "@/lib/gpsJamRealtime";
import { stableStringify } from "@/lib/pollingDedupe";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 지도에 그리는 재밍 구역 피처 — 등급별로 셀을 합친 단일 구역(`buildGpsJamAreas`).
 * 2026-12-27: 셀별 폴리곤 → 합쳐진 구역. 확대해도 조각으로 쪼개지지 않는다.
 */
export type GpsJamPolygonFeature = GpsJamAreaFeature;

type ApiPayload = {
  date: string | null;
  daysAgo: number | null;
  cells: GpsJamCell[];
  mode?: GpsJamMode;
  realtimeCells?: RealtimeCell[];
  surgeZones?: SurgeZone[];
  realtime?: GpsJamRealtimeInfo | null;
  attribution?: string;
  error?: string;
};

/** 실시간 표본은 서버 30분 캐시, 응답 CDN 15분 — 클라이언트는 15분마다 다시 묻는다 */
const FETCH_MS = 15 * 60 * 1000;
/** 빈 목록은 한 참조를 같이 쓴다 — 폴링 때마다 새 배열로 지구본을 다시 그리지 않게 */
const NO_REALTIME_CELLS: RealtimeCell[] = [];
const NO_SURGE_ZONES: SurgeZone[] = [];
const NO_AREA_FEATURES: GpsJamPolygonFeature[] = [];

export function useGpsJamLayer(opts: { enabled: boolean }) {
  const { enabled } = opts;
  const [cells, setCells] = useState<GpsJamCell[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<GpsJamMode | null>(null);
  const [realtimeCells, setRealtimeCells] = useState<RealtimeCell[]>(NO_REALTIME_CELLS);
  const [surgeZones, setSurgeZones] = useState<SurgeZone[]>(NO_SURGE_ZONES);
  const [realtime, setRealtime] = useState<GpsJamRealtimeInfo | null>(null);
  /** 내용이 같은 응답이면 state를 덮지 않는다(지구본 다시 그리기 방지) */
  const lastKeyRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) return;
    setStatus((s) => (s === "ok" ? s : "loading"));
    try {
      const json = await fetchClientJson<ApiPayload>("/api/gps-jam", { ttlMs: 60_000 });
      if (!json || json.error) {
        throw new Error(json?.error || "gps-jam 요청 실패");
      }
      const nextCells = Array.isArray(json.cells) ? json.cells : [];
      const nextMode = json.mode ?? null;
      const nextRealtimeCells = Array.isArray(json.realtimeCells)
        ? json.realtimeCells
        : NO_REALTIME_CELLS;
      const nextSurgeZones = Array.isArray(json.surgeZones) ? json.surgeZones : NO_SURGE_ZONES;
      const nextRealtime = json.realtime ?? null;
      const nextDate = json.date;
      const key = stableStringify({
        date: nextDate,
        cells: nextCells,
        mode: nextMode,
        realtimeCells: nextRealtimeCells,
        surgeZones: nextSurgeZones,
        realtime: nextRealtime
          ? {
              status: nextRealtime.status,
              observedAt: nextRealtime.observedAt,
              aircraft: nextRealtime.aircraft,
              lowAircraft: nextRealtime.lowAircraft,
              cellCount: nextRealtime.cellCount,
              watchZoneCount: nextRealtime.watchZoneCount,
              rateLimited: nextRealtime.rateLimited,
              failedRequests: nextRealtime.failedRequests,
              error: nextRealtime.error ?? null,
            }
          : null,
      });
      if (key !== lastKeyRef.current) {
        lastKeyRef.current = key;
        setCells(nextCells);
        setDate(nextDate);
        setMode(nextMode);
        setRealtimeCells(nextRealtimeCells);
        setSurgeZones(nextSurgeZones);
        setRealtime(nextRealtime);
      }
      setError(null);
      setStatus("ok");
    } catch (err) {
      setError(err instanceof Error ? err.message : "GPSJam load failed");
      setStatus("error");
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setStatus("idle");
      return;
    }
    void load();
    return visibleInterval(() => void load(), FETCH_MS);
  }, [enabled, load]);

  /**
   * 등급별로 셀을 합친 구역 — 화면(뷰포트)과 무관하다.
   * 예전에는 view·radiusDeg 로 매 카메라 이동마다 다시 필터링해 setData → 조각이 튀었다.
   * 이제 데이터가 바뀔 때(15분 폴링·내용 변경)만 다시 만들고, 확대·이동 때는 그대로다.
   */
  const polygons = useMemo<GpsJamPolygonFeature[]>(() => {
    if (!enabled || cells.length === 0) return NO_AREA_FEATURES;
    return buildGpsJamAreas(cells);
  }, [enabled, cells]);

  /** 합쳐진 구역에 들어 있는 재밍 셀 수 (패널 「N셀」 표시용) */
  const cellCount = useMemo(
    () => polygons.reduce((sum, feature) => sum + feature.cellCount, 0),
    [polygons],
  );

  return {
    polygons,
    cellCount,
    cells,
    date,
    status,
    error,
    refresh: load,
    mode,
    realtimeCells,
    surgeZones,
    realtime,
  };
}
