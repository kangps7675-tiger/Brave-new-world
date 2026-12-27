"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cellToBoundary, cellToLatLng } from "h3-js";
import type { GeoJsonGeometry } from "@/data/geoTypes";
import {
  gpsJamColor,
  type GpsJamCell,
  type GpsJamLevel,
} from "@/lib/gpsJam";
import type {
  GpsJamMode,
  GpsJamRealtimeInfo,
  RealtimeCell,
  SurgeZone,
} from "@/lib/gpsJamRealtime";
import { stableStringify } from "@/lib/pollingDedupe";
import { isCenterInView, type ViewPoint } from "@/lib/viewportCull";
import { fetchClientJson } from "@/lib/clientJsonCache";

export type GpsJamPolygonFeature = {
  polygonLayer: "gps-jam";
  id: string;
  hex: string;
  ratio: number;
  level: GpsJamLevel;
  total: number;
  center: { lat: number; lng: number };
  geometry: GeoJsonGeometry;
  fill: string;
  name: string;
};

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
/** 뷰포트 내 렌더 상한 (high 우선) */
const CELL_CAP = 480;
/** 빈 목록은 한 참조를 같이 쓴다 — 폴링 때마다 새 배열로 지구본을 다시 그리지 않게 */
const NO_REALTIME_CELLS: RealtimeCell[] = [];
const NO_SURGE_ZONES: SurgeZone[] = [];

function hexToPolygon(hex: string): { geometry: GeoJsonGeometry; center: { lat: number; lng: number } } | null {
  try {
    const boundary = cellToBoundary(hex); // [lat, lng][]
    if (!boundary?.length) return null;
    const ring = boundary.map(([lat, lng]) => [lng, lat] as [number, number]);
    // 폐합
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
      ring.push([first[0], first[1]]);
    }
    const [lat, lng] = cellToLatLng(hex);
    return {
      geometry: { type: "Polygon", coordinates: [ring] },
      center: { lat, lng },
    };
  } catch {
    return null;
  }
}

function levelRank(level: GpsJamLevel): number {
  if (level === "high") return 2;
  if (level === "medium") return 1;
  return 0;
}

export function useGpsJamLayer(opts: {
  enabled: boolean;
  view: ViewPoint;
  radiusDeg: number;
}) {
  const { enabled, view, radiusDeg } = opts;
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
    const id = window.setInterval(() => void load(), FETCH_MS);
    return () => window.clearInterval(id);
  }, [enabled, load]);

  const polygons = useMemo<GpsJamPolygonFeature[]>(() => {
    if (!enabled || cells.length === 0) return [];
    const scored: GpsJamPolygonFeature[] = [];
    for (const cell of cells) {
      // high/medium만 (parseGpsJamCsv가 low를 이미 제외하지만 방어)
      if (cell.level === "low") continue;
      const built = hexToPolygon(cell.hex);
      if (!built) continue;
      if (!isCenterInView(built.center, view, radiusDeg)) continue;
      scored.push({
        polygonLayer: "gps-jam",
        id: `gpsjam-${cell.hex}`,
        hex: cell.hex,
        ratio: cell.ratio,
        level: cell.level,
        total: cell.total,
        center: built.center,
        geometry: built.geometry,
        fill: gpsJamColor(cell.level),
        name: `GPS ${Math.round(cell.ratio * 100)}%`,
      });
    }
    scored.sort((a, b) => levelRank(b.level) - levelRank(a.level) || b.ratio - a.ratio);
    return scored.slice(0, CELL_CAP);
  }, [enabled, cells, view, radiusDeg]);

  return {
    polygons,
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
