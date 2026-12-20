"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCrinkInfraLayers } from "@/components/globe/hooks/useCrinkInfraLayers";
import type { TransportPath } from "@/data/geoTypes";
import { isEastAsiaAdizVisibleAtAltitude, eastAsiaAdizToPaths } from "@/lib/eastAsiaAdiz";
import type { GtaIntervention } from "@/lib/gta";
import { gtaInterventionsToTransport } from "@/lib/gtaTradePaths";

import type { AxisArmsPayload } from "@/lib/axisArmsPaths";
import type { BasemapMode } from "@/lib/basemapMode";
import type { FeatureCollection, GeoJsonProperties, Geometry } from "geojson";
import type { GlobeLod } from "@/lib/globeLod";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";

import type { CameraViewState } from "@/hooks/useCameraViewport";

export type UseStrategicPathLayersOptions = {
  isEconomyViewer: boolean;
  eastAsiaAdizFc: FeatureCollection<Geometry, GeoJsonProperties> | null;
  ultraLite: boolean;
  basemapMode: BasemapMode;
  layerPrefs: LayerPrefs;
  showGtaInterventions: boolean;
  showEastAsiaAdiz: boolean;
  showAxisNetwork: boolean;
  showBriTradeConnectivity: boolean;
  showStrategicCorridors: boolean;
  showAlliedLogisticsCorridors: boolean;
  showSanctionsEvasionCorridors: boolean;
  showUsDfcSupplyChain: boolean;
  labelLanguage: LabelLanguage;
  activeHubId: "IRN" | "CHN" | "RUS" | "PRK" | null;
  hubFocusMode: "network" | "ally" | "claim" | "arms" | "regime" | "westpac-pulse" | "disputes" | null;
  axisArmsPayload: AxisArmsPayload | null;
  layerViewState: CameraViewState;
  mapZoom: number;
  globeLod: GlobeLod;
};

/**
 * 지구본 경로 위에서 제거한 전략 회랑 계열의 빈 목록.
 * 매 렌더 새 배열을 만들지 않고 모듈 상수로 고정한다.
 */
const NO_CORRIDOR_PATHS: TransportPath[] = [];

/**
 * ADIZ·축 네트워크·BRI/GTA 교역·전략 회랑·CRINK 인프라 경로 memo 묶음.
 * GlobeDashboard에서 추출 (분리 Phase D).
 *
 * 2026-12-21: 지구본을 가로지르는 점선 회랑(전략 회랑·CRINK 축 관계망·BRI·DFC 호)은
 * 선형 렌더링을 걷어 냈다. 데이터는 지우지 않았고 오른쪽 「회랑」 탭의 텍스트 목록
 * (`CorridorTextPanel`)에서만 본다. 교전 전선·미사일 궤적·도련선·CRINK 인프라 배선은
 * 그대로 둔다.
 */
export function useStrategicPathLayers(opts: UseStrategicPathLayersOptions) {
  const {
    eastAsiaAdizFc,
    ultraLite,
    basemapMode,
    layerPrefs,
    showGtaInterventions,
    showEastAsiaAdiz,
    labelLanguage,
    layerViewState,
    mapZoom,
    globeLod,
  } = opts;

  const eastAsiaAdizPaths = useMemo<TransportPath[]>(() => {
    if (!showEastAsiaAdiz) return [];
    if (!isEastAsiaAdizVisibleAtAltitude(layerViewState.altitude)) return [];
    return eastAsiaAdizToPaths(eastAsiaAdizFc);
  }, [eastAsiaAdizFc, layerViewState.altitude, showEastAsiaAdiz]);

  const [gtaInterventions, setGtaInterventions] = useState<GtaIntervention[]>([]);
  const [gtaCentroids, setGtaCentroids] = useState<Record<string, { lat: number; lng: number }>>(
    {},
  );
  const gtaFetchedRef = useRef(false);
  const gtaCentroidsFetchedRef = useRef(false);

  // GTA(느린 데이터, 하루 1회 갱신) — 레이어 켰을 때 한 번만 불러온다.
  useEffect(() => {
    if (!showGtaInterventions || gtaFetchedRef.current) return;
    gtaFetchedRef.current = true;
    const ac = new AbortController();
    void fetch("/api/layers/gta-interventions?inForce=1", {
      cache: "no-store",
      signal: ac.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const payload = (await res.json()) as { interventions?: GtaIntervention[] };
        if (ac.signal.aborted) return;
        setGtaInterventions(Array.isArray(payload.interventions) ? payload.interventions : []);
      })
      .catch(() => undefined);
    return () => ac.abort();
  }, [showGtaInterventions]);

  // 호를 그리려면 관할국 ISO3 → 중심점이 필요하다 (GTA 레코드엔 좌표가 없음).
  useEffect(() => {
    if (!showGtaInterventions || gtaCentroidsFetchedRef.current) return;
    gtaCentroidsFetchedRef.current = true;
    const ac = new AbortController();
    void fetch("/api/layers/country-centroids", { cache: "no-store", signal: ac.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const payload = (await res.json()) as {
          centroids?: { iso3: string; lat: number; lng: number }[];
        };
        if (ac.signal.aborted) return;
        const map: Record<string, { lat: number; lng: number }> = {};
        for (const c of payload.centroids ?? []) map[c.iso3] = { lat: c.lat, lng: c.lng };
        setGtaCentroids(map);
      })
      .catch(() => undefined);
    return () => ac.abort();
  }, [showGtaInterventions]);

  const gtaCentroidLookup = useCallback(
    (iso3: string) => gtaCentroids[iso3],
    [gtaCentroids],
  );

  const gtaTradePaths = useMemo<TransportPath[]>(() => {
    if (
      !showGtaInterventions ||
      gtaInterventions.length === 0 ||
      Object.keys(gtaCentroids).length === 0
    )
      return [];
    return gtaInterventionsToTransport(gtaInterventions, gtaCentroidLookup, labelLanguage);
  }, [showGtaInterventions, gtaInterventions, gtaCentroids, gtaCentroidLookup, labelLanguage]);

  const {
    paths: crinkInfraPaths,
    pathCountByCategory: crinkInfraPathCountByCategory,
    status: crinkInfraStatus,
    visibilityHint: crinkInfraVisibilityHint,
  } = useCrinkInfraLayers({
    layerPrefs,
    basemapMode,
    ultraLite,
    mapZoom,
    view: layerViewState,
    radiusDeg: globeLod.radiusDeg > 0 ? globeLod.radiusDeg : 8,
    lang: labelLanguage === "en" ? "en" : "ko",
  });

  return {
    eastAsiaAdizPaths,
    /** 지도 선 제거 — 텍스트 목록(CorridorTextPanel)에서 열람 */
    axisNetworkPaths: NO_CORRIDOR_PATHS,
    briTradePaths: NO_CORRIDOR_PATHS,
    gtaInterventions,
    gtaTradePaths,
    strategicCorridorPaths: NO_CORRIDOR_PATHS,
    alliedLogisticsCorridorPaths: NO_CORRIDOR_PATHS,
    sanctionsEvasionCorridorPaths: NO_CORRIDOR_PATHS,
    usDfcSupplyPaths: NO_CORRIDOR_PATHS,
    crinkInfraPaths,
    crinkInfraPathCountByCategory,
    crinkInfraStatus,
    crinkInfraVisibilityHint,
  };
}
