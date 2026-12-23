"use client";

import { useEffect, useMemo, useState } from "react";
import { overlayPolygonsEqual } from "@/components/globe/overlayPolygons";
import type { PolygonLayerFeature } from "@/components/globe/types";
import { paintAlliedBlocCountriesGeoJson } from "@/lib/alliedBlocCountryPolygons";
import { paintSwingBlocCountriesGeoJson } from "@/lib/swingBlocCountryPolygons";
import type { FactionMode } from "@/lib/factionModes";
import { paintAxisHubCountriesGeoJson, paintAxisSatelliteCountriesGeoJson } from "@/lib/axisHubCountryPolygons";
import { emptyUkraineFrontGeoJson, buildUkraineMacroGeoJson, buildUkraineMacroSeedGeoJson, buildUkraineMicroGeoJson, buildUkraineMicroSeedGeoJson } from "@/lib/ukraineFrontGeojson";

import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from "geojson";
import type { MutableRefObject } from "react";
import type { ViinaPolygonLayers } from "@/lib/viinaLod";

function withWarCountries(
  base: FeatureCollection<Geometry, GeoJsonProperties>,
  war: Feature<Geometry, GeoJsonProperties>[] | undefined,
  enabled: boolean,
  tier: "macro" | "micro",
): FeatureCollection<Geometry, GeoJsonProperties> {
  if (!enabled || !war || war.length === 0) return base;
  const extra = war.map((f) => ({
    ...f,
    id: typeof f.id === "string" ? f.id.replace("-macro", `-${tier}`) : f.id,
    properties: { ...(f.properties ?? {}), tier },
  }));
  return { ...base, features: [...base.features, ...extra] };
}

export type UseBlocPolygonLayersOptions = {
  isEconomyViewer: boolean;
  isConflictViewer: boolean;
  ukraineOccupiedGeoJson: FeatureCollection<Geometry, GeoJsonProperties>;
  /** 전쟁 중인 나라 국경 폴리곤(liveuamap 기반) — 통제면 유무와 상관없이 덧붙인다 */
  warCountryFeatures?: Feature<Geometry, GeoJsonProperties>[];
  applyGeneration: number;
  immediateUntilRef: MutableRefObject<number>;
  showAlliedBlocs: boolean;
  showCstoBloc: boolean;
  showUkraineControl: boolean;
  /** 진영색 마스터 스위치 — 꺼지면 축 허브·위성국 음영도 비운다 */
  showFactionColors: boolean;
  /** 진영 모드 — `west` 서방/반서방(대항 구도) 과 `swing` 스윙·BRICS+(실리 한 묶음) 은 서로 배타적 */
  factionMode: FactionMode;
  /** 스윙·BRICS+ 모드에서만 국토 면을 칠한다 */
  showSwingBlocs: boolean;
  swingBlocCountriesSource: FeatureCollection<Geometry, GeoJsonProperties> | null;
  activeHubId: "IRN" | "CHN" | "RUS" | "PRK" | null;
  isCameraMoving: boolean;
  axisHubCountriesSource: FeatureCollection<Geometry, GeoJsonProperties> | null;
  axisSatelliteCountriesSource: FeatureCollection<Geometry, GeoJsonProperties> | null;
  alliedBlocCountriesSource: FeatureCollection<Geometry, GeoJsonProperties> | null;
  viinaDisplay: ViinaPolygonLayers;
  countryPolygonData: PolygonLayerFeature[];
  overlayPolygonData: PolygonLayerFeature[];
};

/**
 * 안정화 오버레이 폴리곤·우크라이나 전선·축/동맹/지경학 블록 GeoJSON memo 묶음.
 * GlobeDashboard에서 추출 (분리 Phase D).
 */
export function useBlocPolygonLayers(opts: UseBlocPolygonLayersOptions) {
  const {
    isEconomyViewer,
    isConflictViewer,
    ukraineOccupiedGeoJson,
    warCountryFeatures,
    applyGeneration,
    immediateUntilRef,
    showAlliedBlocs,
    showCstoBloc,
    showUkraineControl,
    showFactionColors,
    factionMode,
    showSwingBlocs,
    swingBlocCountriesSource,
    activeHubId,
    isCameraMoving,
    axisHubCountriesSource,
    axisSatelliteCountriesSource,
    alliedBlocCountriesSource,
    viinaDisplay,
    countryPolygonData,
    overlayPolygonData,
  } = opts;

  // 카메라 이동 중에는 오버레이(점령지 등)만 동결해 전체 색 깜빡임 완화
  const [stableOverlayPolygons, setStableOverlayPolygons] = useState(overlayPolygonData);
  useEffect(() => {
    const bypass = Date.now() < immediateUntilRef.current || showUkraineControl;
    if (isCameraMoving && !bypass) return;
    setStableOverlayPolygons((prev) =>
      overlayPolygonsEqual(prev, overlayPolygonData) ? prev : overlayPolygonData,
    );
  }, [applyGeneration, immediateUntilRef, isCameraMoving, overlayPolygonData, showUkraineControl]);

  const polygonData = useMemo<PolygonLayerFeature[]>(
    () => [...countryPolygonData, ...stableOverlayPolygons],
    [countryPolygonData, stableOverlayPolygons],
  );

  const ukraineMacroBase = useMemo(() => {
    if (isEconomyViewer || !showUkraineControl) {
      return emptyUkraineFrontGeoJson();
    }
    // LiveUAMap 다전장(UA·중동) 통제면. 없으면 우크라 VIINA macro만.
    if (ukraineOccupiedGeoJson.features.length > 0) {
      return ukraineOccupiedGeoJson;
    }
    if (viinaDisplay.lod.mode === "hidden") {
      return emptyUkraineFrontGeoJson();
    }
    if (viinaDisplay.ruZones.length > 0 || viinaDisplay.contestedZones.length > 0) {
      return buildUkraineMacroGeoJson(
        viinaDisplay.ruZones,
        viinaDisplay.uaZones,
        viinaDisplay.contestedZones,
      );
    }
    return buildUkraineMacroSeedGeoJson();
  }, [
    isEconomyViewer,
    showUkraineControl,
    ukraineOccupiedGeoJson,
    viinaDisplay.contestedZones,
    viinaDisplay.lod.mode,
    viinaDisplay.ruZones,
    viinaDisplay.uaZones,
  ]);

  const ukraineMicroBase = useMemo(() => {
    if (isEconomyViewer || !showUkraineControl) {
      return emptyUkraineFrontGeoJson();
    }
    // LiveUA 다전장 통제면을 micro 줌에서도 동일 fill
    if (ukraineOccupiedGeoJson.features.length > 0) {
      return {
        type: "FeatureCollection" as const,
        features: ukraineOccupiedGeoJson.features.map((f, i) => ({
          ...f,
          id: typeof f.id === "string" ? f.id.replace("-macro-", "-micro-") : `liveua-micro-${i}`,
          properties: {
            ...(f.properties ?? {}),
            tier: "micro" as const,
            fillOpacity:
              typeof (f.properties as { fillOpacity?: number } | null)?.fillOpacity === "number"
                ? Math.min(
                    0.48,
                    ((f.properties as { fillOpacity?: number }).fillOpacity ?? 0.32) + 0.06,
                  )
                : 0.4,
          },
        })),
      };
    }
    if (viinaDisplay.lod.mode === "hidden") {
      return emptyUkraineFrontGeoJson();
    }
    if (viinaDisplay.ruZones.length > 0 || viinaDisplay.contestedZones.length > 0) {
      return buildUkraineMicroGeoJson(viinaDisplay.ruZones, viinaDisplay.contestedZones);
    }
    return buildUkraineMicroSeedGeoJson();
  }, [
    isEconomyViewer,
    showUkraineControl,
    ukraineOccupiedGeoJson,
    viinaDisplay.contestedZones,
    viinaDisplay.lod.mode,
    viinaDisplay.ruZones,
  ]);

  const ukraineMacroGeoJson = useMemo(
    () => withWarCountries(ukraineMacroBase, warCountryFeatures, !isEconomyViewer && showUkraineControl, "macro"),
    [isEconomyViewer, showUkraineControl, ukraineMacroBase, warCountryFeatures],
  );
  const ukraineMicroGeoJson = useMemo(
    () => withWarCountries(ukraineMicroBase, warCountryFeatures, !isEconomyViewer && showUkraineControl, "micro"),
    [isEconomyViewer, showUkraineControl, ukraineMicroBase, warCountryFeatures],
  );

  const polygonDataWithUkraine = polygonData;

  const axisHubCountriesGeoJson = useMemo(() => {
    // 지정학 전용 — NE 10m 고정밀 소스만 사용 (저정밀 countries.json 폴백 금지)
    // 역사·지경학·스윙 모드에서는 CRINK 빨간 국토 fill 숨김 (캐시 잔존 방지)
    if (!isConflictViewer || !showFactionColors || factionMode !== "west") {
      return paintAxisHubCountriesGeoJson(null);
    }
    return paintAxisHubCountriesGeoJson(axisHubCountriesSource, {
      activeIso: activeHubId ?? null,
    });
  }, [activeHubId, axisHubCountriesSource, isConflictViewer, showFactionColors, factionMode]);

  const axisSatelliteCountriesGeoJson = useMemo(() => {
    if (!isConflictViewer || !showFactionColors || factionMode !== "west") {
      return paintAxisSatelliteCountriesGeoJson(null);
    }
    return paintAxisSatelliteCountriesGeoJson(axisSatelliteCountriesSource);
  }, [axisSatelliteCountriesSource, isConflictViewer, showFactionColors, factionMode]);

  const alliedBlocCountriesGeoJson = useMemo(() => {
    if (isEconomyViewer || !showAlliedBlocs || factionMode !== "west") {
      return paintAlliedBlocCountriesGeoJson(null);
    }
    return paintAlliedBlocCountriesGeoJson(alliedBlocCountriesSource, {
      includeCsto: showCstoBloc,
    });
  }, [alliedBlocCountriesSource, isEconomyViewer, showAlliedBlocs, showCstoBloc, factionMode]);

  /** 스윙 · BRICS+ 핵심국 국토 — 앰버/골드. 서방/반서방 모드에서는 비운다 */
  const swingBlocCountriesGeoJson = useMemo(() => {
    if (isEconomyViewer || !showSwingBlocs || !showFactionColors || factionMode !== "swing") {
      return paintSwingBlocCountriesGeoJson(null);
    }
    return paintSwingBlocCountriesGeoJson(swingBlocCountriesSource);
  }, [factionMode, isEconomyViewer, showFactionColors, showSwingBlocs, swingBlocCountriesSource]);

  return {
    polygonData,
    ukraineMacroGeoJson,
    ukraineMicroGeoJson,
    polygonDataWithUkraine,
    axisHubCountriesGeoJson,
    axisSatelliteCountriesGeoJson,
    alliedBlocCountriesGeoJson,
    swingBlocCountriesGeoJson,
  };
}
