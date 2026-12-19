import { afterEach, describe, expect, it, vi } from "vitest";
import { mapProbeReport, resetMapProbe } from "@/lib/mapRenderProbe";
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

  it("ultraLite만 바뀌면 접근자·콜백을 통째로 다시 만들지 않고 그 값만 바꾼다", () => {
    const first = selectGlobeMapProps(null, baseParams());
    const nextParams = { ...baseParams(), ultraLite: true } as UseGlobeMapGlobePropsParams;
    const second = selectGlobeMapProps(first, nextParams);
    expect(second).not.toBe(first);
    expect(second.props).not.toBe(first.props);
    expect(second.props.ultraLite).toBe(true);
    const left = first.props as Record<string, unknown>;
    const right = second.props as Record<string, unknown>;
    for (const key of Object.keys(left)) {
      if (key === "ultraLite") continue;
      expect(right[key], key).toBe(left[key]);
    }
  });

  it("ultraLite 말고 다른 값도 바뀌면 입력 전체로 다시 만든다", () => {
    const first = selectGlobeMapProps(null, baseParams());
    const nextParams = {
      ...baseParams(),
      ultraLite: true,
      showCityLabels: false,
    } as UseGlobeMapGlobePropsParams;
    const second = selectGlobeMapProps(first, nextParams);
    expect(second.props.ultraLite).toBe(true);
    expect(second.props.showCityLabels).toBe(false);
    expect(second.props.onPointHover).not.toBe(first.props.onPointHover);
  });
});

describe("지구본 보기 모드 — 지형 모드는 인텔 오버레이를 내리고 육칩은 남긴다", () => {
  const sample = { id: "sample" };
  const paths = [
    { id: "p1", kind: "shipping-lane" },
    { id: "p2", kind: "coastline" },
  ];
  const polygons = [
    { id: "c1", polygonLayer: "country" },
    { id: "g1", polygonLayer: "gps-jam" },
  ];
  const params = {
    ...baseParams(),
    globeViewMode: "terrain",
    globeDisplayPoints: [sample],
    firmsDisplayPoints: [sample],
    liveuaStrikesMapData: [sample],
    flashNeonData: [sample],
    eventCallout: sample,
    conflictClusterRings: [sample],
    tensionHeatmaps: [sample],
    htmlOverlayMarkers: [sample],
    globePaths: paths,
    airRaidFocusPaths: paths,
    airRaidFocusBox: sample,
    safecastGaugesGeoJson: { type: "FeatureCollection", features: [sample] },
    missileRangeFc: sample,
    showIslandChains: true,
    polygonDataWithUkraine: polygons,
    globeLabels: [sample],
    aircraftSymbols: {
      items: [sample],
      geojson: { type: "FeatureCollection", features: [sample] },
    },
    aisDisplayPoints: [sample],
    ukraineMacroGeoJson: { type: "FeatureCollection", features: [sample] },
    ukraineMicroGeoJson: { type: "FeatureCollection", features: [sample] },
    axisHubCountriesGeoJson: { type: "FeatureCollection", features: [sample] },
    axisSatelliteCountriesGeoJson: { type: "FeatureCollection", features: [sample] },
    alliedBlocCountriesGeoJson: { type: "FeatureCollection", features: [sample] },
    showClouds: true,
  } as unknown as UseGlobeMapGlobePropsParams;

  it("인텔 모드는 지금처럼 모든 오버레이를 그대로 넘긴다", () => {
    const intel = selectGlobeMapProps(null, {
      ...params,
      globeViewMode: "intel",
    }).props as Record<string, unknown>;
    expect(intel.pointsData).toEqual([sample]);
    expect(intel.firmsFiresData).toEqual([sample]);
    expect(intel.flashNeonData).toEqual([sample]);
    expect(intel.pathsData).toBe(paths);
    expect(intel.polygonsData).toBe(polygons);
    expect(intel.showIslandChains).toBe(true);
  });

  it("지형 모드는 속보 핀·열점·함대·뉴스 마커·경로·재밍 면을 한꺼번에 내린다", () => {
    const terrain = selectGlobeMapProps(null, params).props as Record<string, unknown>;
    for (const key of [
      "pointsData",
      "firmsFiresData",
      "liveuaStrikesData",
      "flashNeonData",
      "ringsData",
      "heatmapsData",
      "htmlElementsData",
      "priorityPathsData",
      "pathsData",
    ]) {
      expect(terrain[key], key).toEqual([]);
    }
    expect(terrain.eventCallout).toBeNull();
    expect(terrain.focusFillGeoJson).toBeNull();
    expect(terrain.missileRangeFc).toBeNull();
    expect(terrain.showIslandChains).toBe(false);
    expect(terrain.showStrikeFlash).toBe(false);
    expect(
      (terrain.safecastGaugesGeoJson as { features: unknown[] }).features,
    ).toEqual([]);
    expect(terrain.polygonsData).toEqual([{ id: "c1", polygonLayer: "country" }]);
  });

  it("지형 모드에서도 육칩·야경·구름·도시 라벨은 그대로 듣는다", () => {
    const terrain = selectGlobeMapProps(null, params).props as Record<string, unknown>;
    expect(terrain.aisSymbolVessels).toEqual([sample]);
    expect(terrain.aircraftSymbolsData).toBe(
      (params.aircraftSymbols as { geojson: unknown }).geojson,
    );
    expect(terrain.ukraineMacroGeoJson).toBe(params.ukraineMacroGeoJson);
    expect(terrain.ukraineMicroGeoJson).toBe(params.ukraineMicroGeoJson);
    expect(terrain.axisHubCountriesGeoJson).toBe(params.axisHubCountriesGeoJson);
    expect(terrain.axisSatelliteCountriesGeoJson).toBe(params.axisSatelliteCountriesGeoJson);
    expect(terrain.alliedBlocCountriesGeoJson).toBe(params.alliedBlocCountriesGeoJson);
    expect(terrain.labelsData).toEqual([sample]);
    expect(terrain.showNightSide).toBe(true);
    expect(terrain.showClouds).toBe(true);
  });
});

describe("useGlobeMapGlobeProps 진단 — 속성을 새로 만들게 한 입력을 센다", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetMapProbe();
  });

  it("켜면 바뀐 입력의 이름을 센다", () => {
    vi.stubGlobal("window", { __CV_MAP_PROBE__: true });
    resetMapProbe();
    const params = baseParams();
    const first = selectGlobeMapProps(null, params);
    const second = selectGlobeMapProps(first, {
      ...params,
      showCityLabels: false,
      globeDisplayPoints: [],
    } as UseGlobeMapGlobePropsParams);
    selectGlobeMapProps(second, { ...second.params, globeDisplayPoints: [] });
    expect(mapProbeReport().params).toEqual([
      { param: "globeDisplayPoints", count: 2 },
      { param: "showCityLabels", count: 1 },
    ]);
  });

  it("처음 만들 때와 입력이 같을 때는 세지 않는다", () => {
    vi.stubGlobal("window", { __CV_MAP_PROBE__: true });
    resetMapProbe();
    const first = selectGlobeMapProps(null, baseParams());
    selectGlobeMapProps(first, baseParams());
    expect(mapProbeReport().params).toEqual([]);
  });

  it("꺼져 있으면 아무것도 세지 않는다", () => {
    vi.stubGlobal("window", {});
    resetMapProbe();
    const params = baseParams();
    const first = selectGlobeMapProps(null, params);
    selectGlobeMapProps(first, { ...params, showCityLabels: false } as UseGlobeMapGlobePropsParams);
    expect(mapProbeReport().params).toEqual([]);
  });
});
