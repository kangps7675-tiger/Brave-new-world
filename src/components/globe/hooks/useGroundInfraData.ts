"use client";

/**
 * 지상 전략 시설 3D 레이어가 쓰는 배경 자료를 화면이 멈춘 뒤에만 조용히 가져온다.
 *
 *  1) 비미국 군사기지 목록 — `military-bases.json` 1회 (미군기지는 제외)
 *  2) GEM 송유관·가스관·해저관 — 줌 5.5+ 뷰포트당 1회(3 레이어), 디바운스 + 메모리 캐시
 *  3) OSM Overpass 인프라(송전선·변전소·배관) — 줌 11+ bbox, 디바운스 + 메모리 캐시 + 조용한 폴백
 *  4) VIIRS 열점(FIRMS) — 줌 6.5+ 현재 화면 bbox, 군사기지 반경 화재 대조용
 *
 * 모두 무료 공개 자료이며, 실패하면 빈 목록으로 조용히 돌아간다(지도는 그대로 동작).
 * `ultraLite`(저사양)에서는 아무것도 부르지 않는다.
 */

import { useEffect, useState } from "react";
import type { FirmsFire, TransportPath } from "@/data/geoTypes";
import type { GroundFacility } from "@/data/groundFacilities";
import type { GlobeLodTier } from "@/lib/globeLod";
import {
  estimateViewBbox,
  infraOsmCacheKey,
  type InfraOsmLine,
  type InfraOsmSubstation,
} from "@/lib/groundOsmInfra";
import { loadNonUsMilitaryBaseFacilities } from "@/lib/groundMilitaryBases";

export const GROUND_WIRING_MIN_ZOOM = 5.5;
export const GROUND_OSM_INFRA_MIN_ZOOM = 11;
export const GROUND_FIRMS_MIN_ZOOM = 6.5;

export function tierForGroundZoom(zoom: number): GlobeLodTier {
  if (zoom < 3) return "global";
  if (zoom < 5) return "continent";
  if (zoom < 8) return "regional";
  if (zoom < 11) return "near";
  return "village";
}

/** viewport-paths API에 넘기는 radius(도). 전역에서도 0 대신 넉넉한 값을 준다. */
export function groundWiringRadiusForZoom(zoom: number): number {
  if (zoom < 3) return 60;
  if (zoom < 5) return 40;
  if (zoom < 8) return 18;
  if (zoom < 11) return 8;
  return 2.2;
}

const MAX_CACHE = 48;

function putCache<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= MAX_CACHE && !cache.has(key)) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, value);
}

const pipelineCache = new Map<string, TransportPath[]>();
const osmCache = new Map<
  string,
  { lines: InfraOsmLine[]; substations: InfraOsmSubstation[]; fetchedAt: number }
>();
const firesCache = new Map<string, FirmsFire[]>();

/** 테스트 전용 */
export function __resetGroundInfraCachesForTests() {
  pipelineCache.clear();
  osmCache.clear();
  firesCache.clear();
}

export type GroundInfraData = {
  pipelinePaths: TransportPath[];
  osmLines: InfraOsmLine[];
  osmSubstations: InfraOsmSubstation[];
  /** OSM Overpass 결과를 받은 시각(ms epoch). 카드의 기준 시각 표기에 쓴다. */
  osmFetchedAt: number | null;
  firmsFires: FirmsFire[];
  militaryFacilities: GroundFacility[];
};

async function fetchPipelineLayer(
  layer: "oil-pipelines" | "gas-pipelines" | "subsea-pipelines",
  params: URLSearchParams,
): Promise<TransportPath[]> {
  const qs = new URLSearchParams(params);
  qs.set("layer", layer);
  try {
    const res = await fetch(`/api/layers/viewport-paths?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) return [];
    const json = (await res.json()) as { paths?: TransportPath[] };
    return Array.isArray(json.paths) ? json.paths : [];
  } catch {
    return [];
  }
}

export function useGroundInfraData(opts: {
  /** 3D 시설 레이어가 무장됐는지(일반 모드) */
  enabled: boolean;
  ultraLite: boolean;
  zoom: number;
  center: { lat: number; lng: number } | null;
}): GroundInfraData {
  const { enabled, ultraLite, zoom, center } = opts;
  const active = enabled && !ultraLite;
  const zoomKey = Math.round(zoom * 4) / 4;
  const latKey = center ? Math.round(center.lat * 10) / 10 : NaN;
  const lngKey = center ? Math.round(center.lng * 10) / 10 : NaN;

  const [pipelinePaths, setPipelinePaths] = useState<TransportPath[]>([]);
  const [osmLines, setOsmLines] = useState<InfraOsmLine[]>([]);
  const [osmSubstations, setOsmSubstations] = useState<InfraOsmSubstation[]>([]);
  const [osmFetchedAt, setOsmFetchedAt] = useState<number | null>(null);
  const [firmsFires, setFirmsFires] = useState<FirmsFire[]>([]);
  const [militaryFacilities, setMilitaryFacilities] = useState<GroundFacility[]>([]);

  /* ── 1) 비미국 군사기지 목록 — 1회 ── */
  useEffect(() => {
    if (!active || militaryFacilities.length > 0) return;
    let cancelled = false;
    void loadNonUsMilitaryBaseFacilities().then((list) => {
      if (!cancelled && list.length > 0) setMilitaryFacilities(list);
    });
    return () => {
      cancelled = true;
    };
  }, [active, militaryFacilities.length]);

  /* ── 2) GEM 파이프라인(배선 1차 자료) ── */
  useEffect(() => {
    if (!active || !Number.isFinite(latKey) || !Number.isFinite(lngKey) || zoomKey < GROUND_WIRING_MIN_ZOOM) {
      setPipelinePaths((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const tier = tierForGroundZoom(zoomKey);
    const radius = groundWiringRadiusForZoom(zoomKey);
    const key = `${tier}:${radius}:${latKey}:${lngKey}`;
    const hit = pipelineCache.get(key);
    if (hit) {
      setPipelinePaths(hit);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        const base = new URLSearchParams({
          lat: String(latKey),
          lng: String(lngKey),
          radius: String(radius),
          tier,
          viewerMode: "conflict",
          max: "180",
        });
        const [oil, gas, subsea] = await Promise.all([
          fetchPipelineLayer("oil-pipelines", base),
          fetchPipelineLayer("gas-pipelines", base),
          fetchPipelineLayer("subsea-pipelines", base),
        ]);
        if (cancelled || controller.signal.aborted) return;
        const seen = new Set<string>();
        const merged: TransportPath[] = [];
        for (const p of [...oil, ...gas, ...subsea]) {
          if (!p || seen.has(p.id)) continue;
          seen.add(p.id);
          merged.push(p);
        }
        if (merged.length > 0) putCache(pipelineCache, key, merged);
        setPipelinePaths(merged);
      })();
    }, 650);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [active, zoomKey, latKey, lngKey]);

  /* ── 3) OSM Overpass 인프라 — 줌 11+ ── */
  useEffect(() => {
    if (
      !active ||
      !Number.isFinite(latKey) ||
      !Number.isFinite(lngKey) ||
      zoomKey < GROUND_OSM_INFRA_MIN_ZOOM
    ) {
      setOsmLines((prev) => (prev.length === 0 ? prev : []));
      setOsmSubstations((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const bbox = estimateViewBbox(latKey, lngKey, zoomKey);
    if (!bbox) return;
    const key = infraOsmCacheKey(bbox);
    const hit = osmCache.get(key);
    if (hit) {
      setOsmLines(hit.lines);
      setOsmSubstations(hit.substations);
      setOsmFetchedAt(hit.fetchedAt);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const qs = new URLSearchParams({
            south: String(bbox.south),
            west: String(bbox.west),
            north: String(bbox.north),
            east: String(bbox.east),
          });
          const res = await fetch(`/api/infra-osm?${qs.toString()}`, {
            cache: "default",
            signal: controller.signal,
          });
          if (!res.ok) throw new Error(`infra-osm ${res.status}`);
          const json = (await res.json()) as {
            lines?: InfraOsmLine[];
            substations?: InfraOsmSubstation[];
          };
          if (cancelled || controller.signal.aborted) return;
          const lines = Array.isArray(json.lines) ? json.lines : [];
          const substations = Array.isArray(json.substations) ? json.substations : [];
          const fetchedAt = Date.now();
          putCache(osmCache, key, { lines, substations, fetchedAt });
          setOsmLines(lines);
          setOsmSubstations(substations);
          setOsmFetchedAt(fetchedAt);
        } catch {
          if (!cancelled) {
            // 조용한 폴백 — 이전 결과는 그대로 둔다
          }
        }
      })();
    }, 900);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [active, zoomKey, latKey, lngKey]);

  /* ── 4) VIIRS 열점(FIRMS) — 군사기지 반경 화재 대조용 ── */
  useEffect(() => {
    if (!active || !Number.isFinite(latKey) || !Number.isFinite(lngKey) || zoomKey < GROUND_FIRMS_MIN_ZOOM) {
      setFirmsFires((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const bbox = estimateViewBbox(latKey, lngKey, zoomKey);
    if (!bbox) return;
    const key = `${Math.round(bbox.south * 4)},${Math.round(bbox.west * 4)},${Math.round(bbox.north * 4)},${Math.round(bbox.east * 4)}`;
    const hit = firesCache.get(key);
    if (hit) {
      setFirmsFires(hit);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const qs = new URLSearchParams({
            west: String(bbox.west),
            south: String(bbox.south),
            east: String(bbox.east),
            north: String(bbox.north),
            days: "1",
            max: "300",
          });
          const res = await fetch(`/api/firms-fires?${qs.toString()}`, {
            cache: "default",
            signal: controller.signal,
          });
          if (!res.ok) throw new Error(`firms-fires ${res.status}`);
          const json = (await res.json()) as { fires?: FirmsFire[] };
          if (cancelled || controller.signal.aborted) return;
          const fires = Array.isArray(json.fires) ? json.fires : [];
          putCache(firesCache, key, fires);
          setFirmsFires(fires);
        } catch {
          /* 조용한 폴백 */
        }
      })();
    }, 1200);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [active, zoomKey, latKey, lngKey]);

  return { pipelinePaths, osmLines, osmSubstations, osmFetchedAt, firmsFires, militaryFacilities };
}
