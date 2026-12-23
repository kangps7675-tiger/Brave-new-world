"use client";

/**
 * 지상 전략 시설 3D 레이어가 쓰는 배경 자료를 화면이 멈춘 뒤에만 조용히 가져온다.
 *
 *  1) 비미국 군사기지 목록 — `military-bases.json` 1회 (미군기지는 제외)
 *  2) GEM 송유관·가스관·해저관 — 줌 5.5+ 뷰포트당 1회(3 레이어), 디바운스 + 메모리 캐시
 *  3) OSM Overpass 4축 인프라(전력·배관·통신·철도 인입선) — 줌 9+ 뷰포트 bbox,
 *     또는 전략시설을 선택하면(줌 6.5~8.9 포함) 그 시설 중심 ±0.18°를 즉시 우선 조회.
 *     디바운스 + 메모리 캐시 + 조용한 폴백. 해저케이블 육양지·해저케이블 경로는
 *     같은 상자에서 함께 읽어 통신·데이터 축에 붙인다.
 *  4) VIIRS 열점(FIRMS) — 줌 6.5+ 현재 화면 bbox, 군사기지 반경 화재 대조용
 *
 * 모두 무료 공개 자료이며, 실패하면 빈 목록으로 조용히 돌아간다(지도는 그대로 동작).
 * `ultraLite`(저사양)에서는 아무것도 부르지 않는다.
 */

import { useEffect, useMemo, useState } from "react";
import type { FirmsFire, TransportPath } from "@/data/geoTypes";
import type { GroundFacility } from "@/data/groundFacilities";
import type { GlobeLodTier } from "@/lib/globeLod";
import {
  clampInfraOsmBbox,
  estimateViewBbox,
  focusInfraOsmBbox,
  infraOsmCacheKey,
  type InfraOsmLine,
  type InfraOsmSubstation,
  type InfraOsmTelecomSite,
} from "@/lib/groundOsmInfra";
import { loadNonUsMilitaryBaseFacilities } from "@/lib/groundMilitaryBases";

export const GROUND_WIRING_MIN_ZOOM = 5.5;
/** OSM 4축 배선망(전력·배관·통신·철도)을 화면 bbox로 부르는 최소 줌 — 11에서 9로 낮췄다. */
export const GROUND_OSM_INFRA_MIN_ZOOM = 9;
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
  {
    lines: InfraOsmLine[];
    substations: InfraOsmSubstation[];
    telecomSites: InfraOsmTelecomSite[];
    fetchedAt: number;
  }
>();
const telecomExtrasCache = new Map<
  string,
  { cableLandings: InfraOsmTelecomSite[]; submarinePaths: TransportPath[] }
>();
const firesCache = new Map<string, FirmsFire[]>();

/** 테스트 전용 */
export function __resetGroundInfraCachesForTests() {
  pipelineCache.clear();
  osmCache.clear();
  telecomExtrasCache.clear();
  firesCache.clear();
}

export type GroundInfraData = {
  pipelinePaths: TransportPath[];
  osmLines: InfraOsmLine[];
  osmSubstations: InfraOsmSubstation[];
  /** OSM 통신 거점(교환국·데이터센터) + 기존 해저케이블 육양지(cable-landings) */
  osmTelecomSites: InfraOsmTelecomSite[];
  /** 같은 상자의 해저케이블 경로 — 통신·데이터 축 배선으로 붙인다 */
  submarineCablePaths: TransportPath[];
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

/** viewport-points의 cable-landings 행을 통신 거점 모양으로 바꾼다. */
function cableLandingRowsToSites(raw: unknown): InfraOsmTelecomSite[] {
  if (!Array.isArray(raw)) return [];
  const out: InfraOsmTelecomSite[] = [];
  for (const row of raw as Array<Record<string, unknown>>) {
    if (!row || typeof row !== "object") continue;
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const id = typeof row.id === "string" && row.id ? row.id : `cable-landing:${lat},${lng}`;
    out.push({
      id: id.startsWith("cable-landing") ? id : `cable-landing:${id}`,
      kind: "cable-landing",
      name: typeof row.name === "string" && row.name ? row.name : null,
      lat: Math.round(lat * 1e5) / 1e5,
      lng: Math.round(lng * 1e5) / 1e5,
    });
  }
  return out.slice(0, 120);
}

export function useGroundInfraData(opts: {
  /** 3D 시설 레이어가 무장됐는지(일반 모드) */
  enabled: boolean;
  ultraLite: boolean;
  zoom: number;
  center: { lat: number; lng: number } | null;
  /** 선택한 전략시설 좌표 — 있으면 줌과 무관하게 그 시설 반경을 우선 조회한다 */
  focus?: { lat: number; lng: number } | null;
}): GroundInfraData {
  const { enabled, ultraLite, zoom, center, focus = null } = opts;
  const active = enabled && !ultraLite;
  const zoomKey = Math.round(zoom * 4) / 4;
  const latKey = center ? Math.round(center.lat * 10) / 10 : NaN;
  const lngKey = center ? Math.round(center.lng * 10) / 10 : NaN;
  const focusLatKey =
    focus && Number.isFinite(focus.lat) ? Math.round(focus.lat * 1000) / 1000 : NaN;
  const focusLngKey =
    focus && Number.isFinite(focus.lng) ? Math.round(focus.lng * 1000) / 1000 : NaN;
  const hasFocus = Number.isFinite(focusLatKey) && Number.isFinite(focusLngKey);
  const viewOsmReady = Number.isFinite(latKey) && Number.isFinite(lngKey) && zoomKey >= GROUND_OSM_INFRA_MIN_ZOOM;
  const osmActive = active && (hasFocus || viewOsmReady);

  const [pipelinePaths, setPipelinePaths] = useState<TransportPath[]>([]);
  const [osmLines, setOsmLines] = useState<InfraOsmLine[]>([]);
  const [osmSubstations, setOsmSubstations] = useState<InfraOsmSubstation[]>([]);
  const [overpassTelecomSites, setOverpassTelecomSites] = useState<InfraOsmTelecomSite[]>([]);
  const [cableLandingSites, setCableLandingSites] = useState<InfraOsmTelecomSite[]>([]);
  const [submarineCablePaths, setSubmarineCablePaths] = useState<TransportPath[]>([]);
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

  /* ── 3) OSM Overpass 4축 인프라 — 줌 9+ 뷰포트 또는 선택 시설 반경 ── */
  useEffect(() => {
    if (!osmActive) {
      setOsmLines((prev) => (prev.length === 0 ? prev : []));
      setOsmSubstations((prev) => (prev.length === 0 ? prev : []));
      setOverpassTelecomSites((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const rawBbox = hasFocus
      ? focusInfraOsmBbox(focusLatKey, focusLngKey)
      : estimateViewBbox(latKey, lngKey, zoomKey);
    const bbox = rawBbox ? clampInfraOsmBbox(rawBbox) : null;
    if (!bbox) return;
    const key = infraOsmCacheKey(bbox);
    const hit = osmCache.get(key);
    if (hit) {
      setOsmLines(hit.lines);
      setOsmSubstations(hit.substations);
      setOverpassTelecomSites(hit.telecomSites);
      setOsmFetchedAt(hit.fetchedAt);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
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
              telecomSites?: InfraOsmTelecomSite[];
            };
            if (cancelled || controller.signal.aborted) return;
            const lines = Array.isArray(json.lines) ? json.lines : [];
            const substations = Array.isArray(json.substations) ? json.substations : [];
            const telecomSites = Array.isArray(json.telecomSites) ? json.telecomSites : [];
            const fetchedAt = Date.now();
            putCache(osmCache, key, { lines, substations, telecomSites, fetchedAt });
            setOsmLines(lines);
            setOsmSubstations(substations);
            setOverpassTelecomSites(telecomSites);
            setOsmFetchedAt(fetchedAt);
          } catch {
            if (!cancelled) {
              // 조용한 폴백 — 이전 결과는 그대로 둔다
            }
          }
        })();
      },
      // 시설을 선택하면 기다리지 않고 바로 부른다
      hasFocus ? 180 : 900,
    );
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [osmActive, hasFocus, zoomKey, latKey, lngKey, focusLatKey, focusLngKey]);

  /* ── 3b) 해저케이블 육양지(cable-landings)·해저케이블 경로 — 통신·데이터 축 연동 ── */
  useEffect(() => {
    if (!osmActive) {
      setCableLandingSites((prev) => (prev.length === 0 ? prev : []));
      setSubmarineCablePaths((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const cLat = hasFocus ? focusLatKey : latKey;
    const cLng = hasFocus ? focusLngKey : lngKey;
    if (!Number.isFinite(cLat) || !Number.isFinite(cLng)) return;
    const tier = tierForGroundZoom(zoomKey);
    const radius = hasFocus ? 1.2 : zoomKey < 10 ? 4 : zoomKey < 12 ? 2.2 : 1.2;
    const key = `${tier}:${radius}:${Math.round(cLat * 10) / 10}:${Math.round(cLng * 10) / 10}`;
    const hit = telecomExtrasCache.get(key);
    if (hit) {
      setCableLandingSites(hit.cableLandings);
      setSubmarineCablePaths(hit.submarinePaths);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        void (async () => {
          const base = new URLSearchParams({
            lat: String(cLat),
            lng: String(cLng),
            radius: String(radius),
            tier,
          });
          const pointParams = new URLSearchParams(base);
          pointParams.set("layer", "cable-landings");
          pointParams.set("max", "200");
          const pathParams = new URLSearchParams(base);
          pathParams.set("layer", "submarine-cables");
          pathParams.set("viewerMode", "conflict");
          pathParams.set("max", "120");
          const [landingsRes, cablesRes] = await Promise.all([
            fetch(`/api/layers/viewport-points?${pointParams.toString()}`, {
              cache: "default",
              signal: controller.signal,
            }).catch(() => null),
            fetch(`/api/layers/viewport-paths?${pathParams.toString()}`, {
              cache: "default",
              signal: controller.signal,
            }).catch(() => null),
          ]);
          if (cancelled || controller.signal.aborted) return;
          let cableLandings: InfraOsmTelecomSite[] = [];
          if (landingsRes && landingsRes.ok) {
            try {
              const json = (await landingsRes.json()) as { points?: unknown };
              cableLandings = cableLandingRowsToSites(json.points);
            } catch {
              cableLandings = [];
            }
          }
          let submarinePaths: TransportPath[] = [];
          if (cablesRes && cablesRes.ok) {
            try {
              const json = (await cablesRes.json()) as { paths?: TransportPath[] };
              submarinePaths = Array.isArray(json.paths) ? json.paths : [];
            } catch {
              submarinePaths = [];
            }
          }
          putCache(telecomExtrasCache, key, { cableLandings, submarinePaths });
          setCableLandingSites(cableLandings);
          setSubmarineCablePaths(submarinePaths);
        })();
      },
      hasFocus ? 220 : 1000,
    );
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [osmActive, hasFocus, zoomKey, latKey, lngKey, focusLatKey, focusLngKey]);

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

  const osmTelecomSites = useMemo<InfraOsmTelecomSite[]>(() => {
    if (cableLandingSites.length === 0) return overpassTelecomSites;
    if (overpassTelecomSites.length === 0) return cableLandingSites;
    const seen = new Set<string>();
    const out: InfraOsmTelecomSite[] = [];
    for (const s of [...overpassTelecomSites, ...cableLandingSites]) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      out.push(s);
    }
    return out;
  }, [overpassTelecomSites, cableLandingSites]);

  return {
    pipelinePaths,
    osmLines,
    osmSubstations,
    osmTelecomSites,
    submarineCablePaths,
    osmFetchedAt,
    firmsFires,
    militaryFacilities,
  };
}
