import { describe, expect, it } from "vitest";
import {
  selectGlobeMapProps,
  type UseGlobeMapGlobePropsParams,
} from "@/components/globe/hooks/useGlobeMapGlobeProps";

const noop = () => {};

/**
 * GlobeDashboard가 매 렌더 넘기는 것과 같은 모양 — 객체·함수는 **같은 참조**를 재사용하고
 * params 객체만 새로 만든다. 지도와 무관한 UI 상태가 바뀔 때의 상황이다.
 */
const BASE_PARAMS: UseGlobeMapGlobePropsParams = {
    showLeftPanel: false,
    globeTextures: { mapStyleUrl: "https://example.test/style.json", backgroundColor: "#000" },
    basemapMode: "terrain",
    ultraLite: false,
    mapInteractiveLayerIds: ["map-points"],
    showIslandChains: false,
    missileRangeFc: null,
    configureGlobe: noop,
    handleGlobeMouseMove: noop,
    tensionHeatmaps: [],
    isCameraMoving: false,
    globeDisplayPoints: [],
    firmsDisplayPoints: [],
    liveuaStrikesMapData: [],
    eventCallout: null,
    onDismissEventCallout: noop,
    onOpenEventCallout: noop,
    onLiveuaStrikeClick: noop,
    onLiveuaStrikeHover: noop,
    onFlashNeonHover: noop,
    onEventCalloutHover: noop,
    flashNeonData: [],
    onFlashNeonClick: noop,
    viewState: { altitude: 2.5 },
    basemapTone: "dark",
    firmsCombatFireIds: [],
    labelLanguage: "ko",
    setHoveredPoint: noop,
    handleGlobePointClick: noop,
    conflictClusterRings: [],
    htmlOverlayMarkers: [],
    createHtmlOverlayElement: () => ({}) as HTMLElement,
    aircraftSymbols: { items: [] },
    handleMilAircraftSelect: noop,
    handleCivAircraftSelect: noop,
    setHoveredMilAircraft: noop,
    aisDisplayPoints: [],
    aisSymbolSelectedMmsi: null,
    handleAisSymbolSelect: noop,
    handleAisSymbolHover: noop,
    safecastGaugesGeoJson: { type: "FeatureCollection", features: [] },
    isViinaCloseZoom: false,
    showUkraineControl: false,
    layerAltitudeRef: { current: 0.01 },
    globeLabels: [],
    showCityLabels: true,
    polygonDataWithUkraine: [],
    hubHighlightIsos: null,
    activeHubId: null,
    gpsJamDate: null,
    handlePolygonClick: noop,
    isCompactUi: false,
    setHoveredPolygon: noop,
    globePaths: [],
    airRaidFocusPaths: [],
    airRaidFocusBox: null,
    ukraineMacroGeoJson: { type: "FeatureCollection", features: [] },
    ukraineMicroGeoJson: { type: "FeatureCollection", features: [] },
    axisHubCountriesGeoJson: { type: "FeatureCollection", features: [] },
    axisSatelliteCountriesGeoJson: { type: "FeatureCollection", features: [] },
    alliedBlocCountriesGeoJson: { type: "FeatureCollection", features: [] },
    geoEconBlocCountriesGeoJson: { type: "FeatureCollection", features: [] },
    neptunPathElevation: "arc",
    tonedPathColors: {} as UseGlobeMapGlobePropsParams["tonedPathColors"],
    tonedInfraColors: {} as UseGlobeMapGlobePropsParams["tonedInfraColors"],
    tonedArmsEmbargoStroke: "#fff",
    showRailGlow: false,
    globeLod: "near",
    disputeOverviews: new Map(),
    disputeFromPath: () => undefined,
    conflictZoneFromPath: () => undefined,
    handlePathClick: noop,
    setHoveredPath: noop,
    handleGlobeClick: noop,
    selectedAxisPathId: null,
  } as unknown as UseGlobeMapGlobePropsParams;

/** 얕은 복사 — 값(객체·함수)은 같은 참조를 그대로 쓴다 */
function baseParams(): UseGlobeMapGlobePropsParams {
  return { ...BASE_PARAMS };
}

describe("useGlobeMapGlobeProps 메모 — params가 같으면 같은 props 객체", () => {
  it("값이 같은 새 params 객체로 다시 불러도 결과 참조가 유지된다", () => {
    const first = selectGlobeMapProps(null, baseParams());
    const second = selectGlobeMapProps(first, baseParams());
    expect(second).toBe(first);
    expect(second.props).toBe(first.props);
  });

  it("지도에 닿는 값이 바뀌면 새로 만든다", () => {
    const params = baseParams();
    const first = selectGlobeMapProps(null, params);
    const changed = { ...params, showCityLabels: false } as UseGlobeMapGlobePropsParams;
    const second = selectGlobeMapProps(first, changed);
    expect(second).not.toBe(first);
    expect(second.props.showCityLabels).toBe(false);
  });

  it("상위에서 매 렌더 새 배열/함수를 만들면 캐시가 풀린다 — 호출부를 안정화해야 하는 이유", () => {
    const params = baseParams();
    const first = selectGlobeMapProps(null, params);
    const changed = { ...params, globeDisplayPoints: [] } as UseGlobeMapGlobePropsParams;
    expect(selectGlobeMapProps(first, changed)).not.toBe(first);
  });

  it("얼림 플래그는 showLeftPanel → interactionPaused로 그대로 전달된다", () => {
    const params = { ...baseParams(), showLeftPanel: true } as UseGlobeMapGlobePropsParams;
    expect(selectGlobeMapProps(null, params).props.interactionPaused).toBe(true);
  });

  it("역사 모드에서는 도시 라벨·열지도·점 데이터를 비운다(기존 규칙 유지)", () => {
    const params = { ...baseParams(), historyTerritoryActive: true } as UseGlobeMapGlobePropsParams;
    const props = selectGlobeMapProps(null, params).props;
    expect(props.showCityLabels).toBe(false);
    expect(props.heatmapsData).toEqual([]);
    expect(props.pointsData).toEqual([]);
  });
});
