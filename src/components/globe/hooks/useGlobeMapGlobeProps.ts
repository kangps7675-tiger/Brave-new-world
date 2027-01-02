"use client";

import type { MissileRangeFeatureCollection } from "@/lib/missileRange";
import { useRef, type MutableRefObject } from "react";
import type { FeatureCollection } from "geojson";
import type { PausedMapGlobeProps } from "@/components/globe/PausedMapGlobeView";
import type {
  ConflictZoneFeature,
  DisputeArea,
  DisputeOverview,
  MilitaryAircraft,
  TransportPath,
} from "@/data/geoTypes";
import type { AircraftSymbolModel } from "@/lib/milAircraftSymbols";
import type { MilStandoff } from "@/lib/milTrackTrails";
import type { GdeltPinSymbolModel } from "@/lib/gdeltPinSymbols";
import type { AisSymbolInput } from "@/lib/aisVesselSymbols";
import type { AisVessel } from "@/data/geoTypes";
import type {
  FirmsFireGlobePoint,
  GlobeDisplayPoint,
  GlobeLabel,
  HtmlOverlayMarker,
  PolygonLayerFeature,
  PulseRingPoint,
  ViewState,
} from "@/components/globe/types";
import type { GlobeTextureConfig } from "@/lib/mapStyles";
import type { BasemapMode } from "@/lib/basemapMode";
import type { BasemapTone } from "@/lib/basemapTone";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { AxisHubId } from "@/data/axisNetwork";
import type { AirRaidFocusBox } from "@/lib/airRaidFocus";
import type { NeptunPathElevationMode } from "@/lib/neptunFlightArc";
import type { GlobeLod } from "@/lib/globeLod";
import type { TensionHeatmapLayer } from "@/lib/tensionHeatmap";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { NewsStreamItem } from "@/lib/news/types";

import { pathLayerColors, infraColors } from "@/components/globe/constants";
import { warHeatmapColor, diplomaticHeatmapColor } from "@/lib/tensionHeatmap";
import { getZoomOutScale } from "@/lib/zoomScale";
import { EXTREME_ZOOM_ALTITUDE } from "@/lib/globeCamera";
import { staticPointColor, staticPointRadius } from "@/lib/staticGlobe";
import {
  aisCommercialPointColor,
  aisDisplayTypeLabel,
  aisMilitaryMapPointColor,
} from "@/lib/aisVesselClass";
import { aisVesselHeadingDeg } from "@/lib/aisVesselMarkers";
import { milAircraftMarkerRotationDeg } from "@/lib/milAircraftMarkers";
import { CARRIER_MARKER_ROOT_CLASS } from "@/lib/usCarrierMarkers";
import { applyCasualtyOverlayMetrics, getCasualtyOverlayScale } from "@/lib/warCasualtyOverlay";
import { applyNuclearOverlayScale, getNuclearOverlayScale } from "@/lib/nuclearStockpiles";
import { applyHtmlOverlayPointerEvents } from "@/components/globe/htmlOverlayPointerEvents";
import {
  getPlaceLabelColor,
  getPlaceLabelDotRadius,
  getPlaceLabelSize,
  getPlaceLabelTier,
} from "@/lib/placeLabelColors";
import { escapeHtml, getSafePlaceLabel, hostFromUrl, truncateOverview } from "@/components/globe/formatters";
import { hubById } from "@/data/hubNav";
import { AXIS_HUB_META } from "@/data/axisNetwork";
import {
  COUNTRY_BORDER_PATH_COLOR,
  COUNTRY_FILL_ALTITUDE,
  COUNTRY_TEXTURE_MODE_FILL,
  POLYGON_NO_STROKE,
} from "@/lib/countryColors";
import { mineralDepositFill, mineralDepositStroke } from "@/lib/resourceDepositStyle";
import { gpsJamDisclaimer, gpsJamLevelLabel } from "@/lib/gpsJam";
import type { GpsJamContext } from "@/lib/spaceWeather";
import {
  isUkraineViinaPolygonLayer,
  polygonFeatureGeometry,
  ukraineCombatZoneStroke,
  ukraineHatchStroke,
  ukraineThinOutlineStroke,
} from "@/components/globe/overlayPolygons";
import {
  getConflictZoneHatchColor,
  getConflictZoneOutlineColor,
  getDisputeHatchColor,
  getDisputeHatchStyle,
  getDisputeOutlineColor,
  isCombatHazard,
  parseConflictHatchGrade,
  TENSION_GRADE_STYLES,
} from "@/lib/disputeHatch";
import { briTradeStrokeWidth } from "@/lib/briTradePaths";
import { usDfcSupplyStrokeWidth } from "@/lib/usDfcSupplyPaths";
import { dimAxisLinkColor } from "@/lib/axisLinkSelection";
import { shallowPropsEqual } from "@/lib/shallowPropsEqual";

/**
 * 다구간(육로↔해상) 실측 회랑은 leg마다 path.id가 `edgeId--legN`/`arms-...--legN`으로
 * 갈라진다. meta.groupId(항상 원래 edge/쌍 id)가 있으면 그걸, 없으면 path.id를 그대로
 * 쓴다 — 선택된 회랑의 leg 전체가 같이 하이라이트/디밍되게 하려면 반드시 이 함수로 비교해야 한다.
 */
function axisLinkGroupId(path: TransportPath): string {
  const groupId = path.meta?.groupId;
  return typeof groupId === "string" && groupId ? groupId : path.id;
}
import { airRaidFocusBoxPolygon, isAirRaidFocusPath } from "@/lib/airRaidFocus";
import { HOVER, hatchStyleLabelLocalized, pathKindLabel, tensionLabel } from "@/lib/hoverLabels";
import { isFreshEvent, TIER_LABELS } from "@/data/eventTiers";
import { translateOrefRegion, translateOrefTitle, tzevaUi } from "@/lib/tzevaAdomI18n";
import {
  localizeNewfeedsCategory,
  localizeNewfeedsLocation,
  localizeNewfeedsSummary,
  localizeNewfeedsTitle,
  newfeedsUi,
} from "@/lib/newfeedsI18n";
import { NEWFEEDS_ATTRIBUTION_SHORT, severityColor, severityHint, severityLabel } from "@/lib/newfeeds";
import {
  theaterIntensityAngularRadius,
} from "@/lib/theaterIntensityRadius";
import { changedPropKeys, isMapProbeOn, recordParamChange } from "@/lib/mapRenderProbe";
import { shippingLaneColor, shippingLaneStroke } from "@/lib/shippingLaneStyle";
import {
  maritimeRouteColor,
  maritimeRouteStroke,
  maritimeRouteDashLength,
} from "@/lib/maritimeRouteStyle";
import {
  ARMS_EMBARGO_STROKE_WIDTH,
  CONFLICT_ZONE_ALTITUDE,
  FLOW_PATH_KINDS,
  INFRA_STROKE,
  INTEL_MISSILE_ARC,
  INTEL_NASA_FIRE,
  STATIC_KIND_LABELS,
  TZEVA_ADOM_MARKER,
  UKRAINE_COMBAT_ZONE_LINE,
  UKRAINE_CONTESTED_FILL,
  UKRAINE_CONTESTED_STROKE,
  UKRAINE_CONTROL_ALTITUDE,
  UKRAINE_RU_CLAIM_LINE,
  UKRAINE_RU_FILL,
  UKRAINE_RU_FRONT_LINE,
  UKRAINE_RU_OCCUPIED_LINE,
  UKRAINE_RU_STROKE,
  UKRAINE_UA_CLAIM_LINE,
  UKRAINE_UA_FILL,
  UKRAINE_UA_FRONT_LINE,
  UKRAINE_UA_GAIN_LINE,
  UKRAINE_UA_OCCUPIED_LINE,
  UKRAINE_UA_STROKE,
  US_BASE_ALTITUDE,
  US_BASE_FILL,
  US_BASE_STROKE,
} from "@/components/globe/constants";

export interface UseGlobeMapGlobePropsParams {
  showLeftPanel: boolean;
  /** 랜딩/부팅 막이 화면을 덮고 있는 동안 — 지도 prop 갱신(GeoJSON 재빌드)을 얼린다 */
  landingCovered?: boolean;
  globeTextures: GlobeTextureConfig;
  basemapMode: BasemapMode;
  ultraLite: boolean;
  /** WebGL 컨텍스트가 죽었을 때(그래픽 메모리 부족 등) — 가벼운 모드로 내리는 데 쓴다 */
  onWebglContextLost?: () => void;
  mapInteractiveLayerIds: readonly string[];
  showIslandChains: boolean;
  /** 열린 속보의 미사일 사거리(발사 글에서 기종이 읽힐 때만) */
  missileRangeFc: MissileRangeFeatureCollection | null;
  configureGlobe: () => void;
  handleGlobeMouseMove: (coords: { lat: number; lng: number } | null) => void;
  tensionHeatmaps: TensionHeatmapLayer[];
  isCameraMoving: boolean;
  globeDisplayPoints: GlobeDisplayPoint[];
  firmsDisplayPoints: FirmsFireGlobePoint[];
  liveuaStrikesMapData: unknown[];
  eventCallout: unknown;
  onDismissEventCallout: () => void;
  /** 속보 콜아웃을 눌렀을 때 — 그 사건의 양피지 사건 파일을 연다 */
  onOpenEventCallout: (id: string) => void;
  onLiveuaStrikeClick: (item: unknown) => void;
  /** 마커 호버 미리보기 — 그 사건의 작은 콜아웃(id). 벗어나면 null */
  onFlashNeonHover?: (id: string | null) => void;
  /** 타격 마커 호버 미리보기. 벗어나면 null */
  onLiveuaStrikeHover?: (item: unknown | null) => void;
  /** 콜아웃 위에 마우스가 올라가 있는지 — 호버 미리보기 자동 닫기 유예 */
  onEventCalloutHover?: (hovering: boolean) => void;
  flashNeonData: unknown[];
  onFlashNeonClick: (id: string) => void;
  viewState: ViewState;
  basemapTone: BasemapTone;
  firmsCombatFireIds: string[];
  labelLanguage: LabelLanguage;
  setHoveredPoint: (point: GlobeDisplayPoint | null) => void;
  handleGlobePointClick: (point: GlobeDisplayPoint) => void;
  conflictClusterRings: PulseRingPoint[];
  htmlOverlayMarkers: HtmlOverlayMarker[];
  createHtmlOverlayElement: (point: object) => HTMLElement;
  /** 급유기·VIP 집결 기체의 비행 궤적(보라색 선) + 콜사인·등록번호 라벨 — GeoJSON */
  tankerSurgeTrails?: FeatureCollection;
  /** 군용기·해군 함정 페이드아웃 항적 선분(피처마다 opacity) — GeoJSON (milTrackTrails.ts) */
  milTrackTrails?: FeatureCollection;
  /** 대치·근접 관측 지점 — 서로 다른 진영 식별 + 같은 시각 창 + 근접 거리만 (milTrackTrails.ts) */
  milStandoffs?: readonly MilStandoff[];
  /** 충격파 연결선 아크 — 선택된 사건 좌표가 있을 때만 채워진다(shockwaveLinks.ts). 비면 빈 FeatureCollection */
  shockwaveArcs?: FeatureCollection;
  /**
   * 항공기는 DOM Marker가 아니라 symbol 레이어로 그린다 (milAircraftSymbols.ts).
   * htmlOverlayMarkers에 넣지 말 것 — 최대 430개 DOM이 되살아난다.
   */
  aircraftSymbols: AircraftSymbolModel;
  handleMilAircraftSelect: (aircraft: MilitaryAircraft) => void;
  handleCivAircraftSelect: (aircraft: MilitaryAircraft) => void;
  setHoveredMilAircraft: (aircraft: MilitaryAircraft | null) => void;
  /**
   * GDELT 위치 핀(뉴스 태그·티어 핀)도 symbol 레이어 — htmlOverlayMarkers에 넣지 말 것.
   * 호버·클릭은 지도 픽킹이 찾은 핀을 그대로 이 핸들러로 넘긴다.
   */
  gdeltPinSymbols: GdeltPinSymbolModel;
  /** VIINA 최근 72시간 사건 점(렌더 전용) */
  viinaEventDotsData: FeatureCollection;
  handleGdeltPinClick: (item: unknown) => void;
  handleGdeltPinHover: (item: unknown | null) => void;
  /**
   * 선박(AIS)도 항공기와 같은 이유로 symbol 레이어 — htmlOverlayMarkers에 넣지 말 것.
   * mapBearingDeg(옆모습 E/W 판정)는 MapGlobeView가 직접 갖고 있으므로,
   * 여기서는 geojson을 미리 굽지 않고 원본 포인트만 그대로 내려보낸다.
   */
  aisDisplayPoints: AisSymbolInput[];
  /** 추적 중인 AIS MMSI — 심볼 선택 강조 */
  aisSymbolSelectedMmsi?: string | null;
  handleAisSymbolSelect: (vessel: AisVessel) => void;
  handleAisSymbolHover: (vessel: AisVessel | null) => void;
  /**
   * Safecast µSv/h — symbol/circle 레이어 (DOM Marker 아님).
   * HTML로 두면 카메라 회전마다 occlusion·transform으로 버벅인다.
   */
  safecastGaugesGeoJson: FeatureCollection;
  isViinaCloseZoom: boolean;
  showUkraineControl: boolean;
  layerAltitudeRef: MutableRefObject<number>;
  globeLabels: GlobeLabel[];
  showCityLabels: boolean;
  /** 실시간 구름(위성 적외) 체크박스 — 기본 OFF */
  showClouds: boolean;
  showCelestial: boolean;
  /** 밤 쪽 폭발 섬광 체크박스 — 기본 ON */
  showStrikeFlash: boolean;
  /**
   * 밤의 지구(야경·밤 음영) — 관측창에서는 기본 OFF(2026-12-27 필성 지시).
   * 없으면 예전처럼 켬.
   */
  showNightSide?: boolean;
  /** 군사 목적 전략 핵시설 — 검은 원·검은 별 마커 + 검은 3D 매스 */
  showStrategicNuclearSites?: boolean;
  /** 미·중·러 3대 핵잠 — 공식 공개 확인 기록만 72시간 노출 */
  showNuclearSubWatch?: boolean;
  /** CRINK 공개 핵심 기지 경량 3D — 줌 8+ 돌출, 저줌·라이트 모드에서는 평면 점 */
  showCrinkBases?: boolean;
  /** 비군사 전략 인프라 라임 별 */
  showStrategicInfra?: boolean;
  /** 주요국 전군 편제 (10개국 지휘부·전구·함대) */
  showMajorMilitaryOob?: boolean;
  /** 교차검증 보도 기반 발사·표적 권역 지도 — 기본 OFF, 레이어 패널에서 켠다 */
  showReportedStrikeMap?: boolean;
  /** 이미 받아 둔 뉴스 풀 — 위치·좌표 카드 안 「관련 속보」 매칭에만 쓴다 */
  newsPool?: readonly NewsStreamItem[];
  /** 편제 마커 클릭 — 사이트 id로 드로어를 연다 */
  onSelectOobSite?: (siteId: string) => void;
  polygonDataWithUkraine: PolygonLayerFeature[];
  hubHighlightIsos: Set<string> | null;
  activeHubId: AxisHubId | null;
  gpsJamDate: string | null;
  /** NOAA SWPC Kp · G 등급 — GPS 재밍 폴리곤 팝업의 오탐 판별 문구 */
  gpsJamSpaceWeather?: GpsJamContext | null;
  handlePolygonClick: (feature: PolygonLayerFeature) => void;
  isCompactUi: boolean;
  setHoveredPolygon: (feature: PolygonLayerFeature | null) => void;
  globePaths: TransportPath[];
  airRaidFocusPaths: TransportPath[];
  airRaidFocusBox: AirRaidFocusBox | null;
  ukraineMacroGeoJson: FeatureCollection;
  ukraineMicroGeoJson: FeatureCollection;
  axisHubCountriesGeoJson: FeatureCollection;
  axisSatelliteCountriesGeoJson: FeatureCollection;
  alliedBlocCountriesGeoJson: FeatureCollection;
  swingBlocCountriesGeoJson: FeatureCollection;
  neptunPathElevation: NeptunPathElevationMode;
  tonedPathColors: ReturnType<typeof pathLayerColors>;
  tonedInfraColors: ReturnType<typeof infraColors>;
  tonedArmsEmbargoStroke: string;
  showRailGlow: boolean;
  globeLod: GlobeLod;
  disputeOverviews: Map<string, DisputeOverview>;
  disputeFromPath: (path: TransportPath) => DisputeArea | undefined;
  conflictZoneFromPath: (path: TransportPath) => ConflictZoneFeature | undefined;
  handlePathClick: (path: TransportPath) => void;
  setHoveredPath: (path: TransportPath | null) => void;
  handleGlobeClick: (coords: { lat: number; lng: number }) => void;
  selectedAxisPathId?: string | null;
  /** 지상 시설 3D 연동 — 에너지 시설 이상(지진·열점). 없으면 null/undefined. */
  groundEnergyAnomalies?: EnergyAnomaly[] | null;
}

type GlobeMapPropsResult = Omit<PausedMapGlobeProps, "ref">;

type GlobeMapPropsCache = {
  params: UseGlobeMapGlobePropsParams;
  props: GlobeMapPropsResult;
};

/** 집결 궤적이 없을 때 그대로 돌려주는 빈 GeoJSON — 매번 새 객체를 만들지 않는다 */
const EMPTY_TANKER_SURGE_TRAILS: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};
/** 대치·근접 지점이 없을 때 그대로 돌려주는 빈 배열 — 매번 새 배열을 만들지 않는다 */
const EMPTY_MIL_STANDOFFS: readonly MilStandoff[] = [];
const EMPTY_NEWS_POOL: readonly NewsStreamItem[] = [];
/** 군용기·함정 꼬리선이 없을 때의 빈 GeoJSON */
const EMPTY_MIL_TRAILS: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};
/** 선택된 사건이 없을 때의 충격파 아크 — 같은 빈 GeoJSON을 돌려준다 */
const EMPTY_SHOCKWAVE_ARCS: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** params → MapGlobeView props 순수 빌더. 훅 규칙과 무관하게 테스트할 수 있게 분리했다. */
export function buildGlobeMapProps(
  params: UseGlobeMapGlobePropsParams,
): GlobeMapPropsResult {
  const {
    showLeftPanel,
    landingCovered = false,
    globeTextures,
    basemapMode,
    ultraLite,
    onWebglContextLost,
    mapInteractiveLayerIds,
    showIslandChains,
    missileRangeFc,
    configureGlobe,
    handleGlobeMouseMove,
    tensionHeatmaps,
    isCameraMoving,
    globeDisplayPoints,
    firmsDisplayPoints,
    liveuaStrikesMapData,
    eventCallout,
    onDismissEventCallout,
    onOpenEventCallout,
    onLiveuaStrikeClick,
    onFlashNeonHover,
    onLiveuaStrikeHover,
    onEventCalloutHover,
    flashNeonData,
    onFlashNeonClick,
    viewState,
    basemapTone,
    firmsCombatFireIds,
    labelLanguage,
    setHoveredPoint,
    handleGlobePointClick,
    conflictClusterRings,
    htmlOverlayMarkers,
    createHtmlOverlayElement,
    aircraftSymbols,
    tankerSurgeTrails = EMPTY_TANKER_SURGE_TRAILS,
    milTrackTrails = EMPTY_MIL_TRAILS,
    milStandoffs = EMPTY_MIL_STANDOFFS,
    shockwaveArcs = EMPTY_SHOCKWAVE_ARCS,
    handleMilAircraftSelect,
    handleCivAircraftSelect,
    setHoveredMilAircraft,
    gdeltPinSymbols,
    viinaEventDotsData,
    handleGdeltPinClick,
    handleGdeltPinHover,
    aisDisplayPoints,
    aisSymbolSelectedMmsi = null,
    handleAisSymbolSelect,
    handleAisSymbolHover,
    safecastGaugesGeoJson,
    isViinaCloseZoom,
    showUkraineControl,
    layerAltitudeRef,
    globeLabels,
    showCityLabels,
    showClouds,
    showCelestial,
    showStrikeFlash,
    showNightSide = true,
    showStrategicNuclearSites = false,
    showNuclearSubWatch = false,
    showCrinkBases = false,
    showStrategicInfra = false,
    showMajorMilitaryOob = false,
    showReportedStrikeMap = false,
    newsPool = EMPTY_NEWS_POOL,
    onSelectOobSite,
    polygonDataWithUkraine,
    hubHighlightIsos,
    activeHubId,
    gpsJamDate,
    gpsJamSpaceWeather = null,
    handlePolygonClick,
    isCompactUi,
    setHoveredPolygon,
    globePaths,
    airRaidFocusPaths,
    airRaidFocusBox,
    ukraineMacroGeoJson,
    ukraineMicroGeoJson,
    axisHubCountriesGeoJson,
    axisSatelliteCountriesGeoJson,
    alliedBlocCountriesGeoJson,
    swingBlocCountriesGeoJson,
    neptunPathElevation,
    tonedPathColors,
    tonedInfraColors,
    tonedArmsEmbargoStroke,
    showRailGlow,
    globeLod,
    disputeOverviews,
    disputeFromPath,
    conflictZoneFromPath,
    handlePathClick,
    setHoveredPath,
    handleGlobeClick,
    selectedAxisPathId = null,
    groundEnergyAnomalies = null,
  } = params;

  const baseProps: GlobeMapPropsResult = {
    interactionPaused: showLeftPanel || landingCovered,
    mapStyleUrl: globeTextures.mapStyleUrl,
    backgroundColor: globeTextures.backgroundColor,
    basemapMode,
    ultraLite,
    onWebglContextLost,
    showCityLabels,
    showClouds,
    showCelestial,
    // 관측창 — 야경은 layerPrefs.showNightSide 로 켜고 끈다(기본 OFF). 범례에서 개별 토글
    showNightSide,
    showStrikeFlash,
    showStrategicNuclearSites,
    showNuclearSubWatch,
    showCrinkBases,
    showStrategicInfra,
    showMajorMilitaryOob,
    showReportedStrikeMap,
    newsPool,
    onSelectOobSite,
    interactiveLayerIds: mapInteractiveLayerIds,
    showIslandChains: showIslandChains,
    missileRangeFc: missileRangeFc,
    onGlobeReady: configureGlobe,
    onGlobeMouseMove: handleGlobeMouseMove,
    heatmapsData: tensionHeatmaps,
    heatmapPoints: (layer: { points: { lat: number; lng: number; weight: number }[] }) =>
      layer.points,
    heatmapPointLat: (point: { lat: number }) => point.lat,
    heatmapPointLng: (point: { lng: number }) => point.lng,
    heatmapPointWeight: (point: { weight: number }) => point.weight,
    heatmapBandwidth: (layer: { bandwidth: number }) => layer.bandwidth,
    heatmapColorSaturation: (layer: { colorSaturation: number }) =>
      isCameraMoving
        ? Math.max(0.45, layer.colorSaturation * 0.7)
        : layer.colorSaturation,
    heatmapColorFn: (layer: { tier: "war" | "diplomatic" }) =>
      layer.tier === "war" ? warHeatmapColor : diplomaticHeatmapColor,
    heatmapBaseAltitude: () => 0.003,
    heatmapTopAltitude: () => (isCameraMoving ? 0.0048 : 0.006),
    heatmapsTransitionDuration: 0,
    pointsData: globeDisplayPoints,
    firmsFiresData: firmsDisplayPoints,
    liveuaStrikesData: liveuaStrikesMapData,
    // 지상 시설 3D — 실제 이상(지진·열점)이 감지된 시설만 경고색으로(평시엔 빈 목록)
    energyAnomalies: groundEnergyAnomalies ?? null,
    onLiveuaStrikeClick,
    onFlashNeonHover,
    onLiveuaStrikeHover,
    onEventCalloutHover,
    flashNeonData: flashNeonData,
    onFlashNeonClick,
    eventCallout,
    onDismissEventCallout,
    onOpenEventCallout,
    labelLanguage,
    firmsLat: (fire: FirmsFireGlobePoint) => fire.lat,
    firmsLng: (fire: FirmsFireGlobePoint) => fire.lng,
    firmsCause: (fire: FirmsFireGlobePoint) => fire.soundKind,
    firmsFrp: (fire: FirmsFireGlobePoint) => fire.frp,
    pointLat: (point: GlobeDisplayPoint) => point.lat,
    pointLng: (point: GlobeDisplayPoint) => point.lng,
    pointColor: (point: GlobeDisplayPoint) => {
      if (point.displayKind === "static") {
        if (point.kind === "critical-node") {
          const risk = String(point.meta?.risk ?? "");
          const role = String(point.meta?.focusRole ?? "");
          if (role === "primary") return "rgba(250, 204, 21, 0.98)";
          if (role === "cascade") return "rgba(52, 211, 153, 0.95)";
          if (risk === "critical") return "rgba(251, 113, 133, 0.95)";
          if (risk === "high") return "rgba(251, 191, 36, 0.92)";
          return "rgba(110, 231, 183, 0.88)";
        }
        return staticPointColor(point.kind, basemapTone);
      }
      if (point.displayKind === "mil") return "rgba(248, 113, 113, 0.92)";
      if (point.displayKind === "ais") {
        if (point.category === "military") {
          const hex = aisMilitaryMapPointColor();
          const r = parseInt(hex.slice(1, 3), 16);
          const g = parseInt(hex.slice(3, 5), 16);
          const b = parseInt(hex.slice(5, 7), 16);
          return `rgba(${r}, ${g}, ${b}, 0.92)`;
        }
        return aisCommercialPointColor(point.shipType);
      }
      if (point.displayKind === "firms-fire") {
        return INTEL_NASA_FIRE;
      }
      if (point.displayKind === "tzeva-adom") {
        return TZEVA_ADOM_MARKER;
      }
      if (point.displayKind === "newfeeds-attack" || point.displayKind === "ukraine-theater-intensity") {
        return severityColor(point.severity);
      }
      if (point.displayKind === "conflict-cluster") {
        if (point.tension === "high") return "rgba(239, 68, 68, 0.92)";
        if (point.tension === "medium") return "rgba(249, 115, 22, 0.9)";
        return "rgba(250, 204, 21, 0.88)";
      }

      return "rgba(148, 163, 184, 0.8)";
    },
    pointRadius: (point: GlobeDisplayPoint) => {
      const alt = viewState.altitude;
      if (point.displayKind === "static") return staticPointRadius(point.kind, alt);
      if (point.displayKind === "mil") return 0.22 * getZoomOutScale(alt);
      if (point.displayKind === "ais") {
        return (point.category === "military" ? 0.2 : 0.14) * getZoomOutScale(alt);
      }
      if (point.displayKind === "firms-fire") {
        const frp = point.frp ?? 0;
        const base = frp >= 50 ? 0.28 : frp >= 20 ? 0.22 : 0.17;
        return base * getZoomOutScale(alt);
      }
      if (point.displayKind === "tzeva-adom") {
        return (point.active ? 0.42 : 0.28) * getZoomOutScale(alt);
      }
      if (point.displayKind === "newfeeds-attack" || point.displayKind === "ukraine-theater-intensity") {
        return theaterIntensityAngularRadius(point.severity) * getZoomOutScale(alt);
      }
      if (point.displayKind === "conflict-cluster") {
        const base = point.tension === "high" ? 0.55 : point.tension === "medium" ? 0.42 : 0.32;
        return (
          Math.min(0.7, base + Math.log10(Math.max(10, point.eventCount)) * 0.08) *
          getZoomOutScale(alt)
        );
      }

      return 0.15 * getZoomOutScale(alt);
    },
    pointAltitude: () => 0.004,
    pointResolution:
      viewState.altitude < EXTREME_ZOOM_ALTITUDE ? 6 : isCameraMoving ? 8 : 14,
    pointsMerge: false,
    pointLabel: (point: GlobeDisplayPoint) => {
      if (point.displayKind === "static") {
        const metaLines = point.meta
          ? Object.entries(point.meta)
              .filter(([, value]) => value != null && value !== "")
              .slice(0, 3)
              .map(([key, value]) => `${escapeHtml(key)}: ${escapeHtml(String(value))}`)
              .join("<br/>")
          : "";
        return `
                  <div style="max-width: 280px">
                    <strong>${escapeHtml(STATIC_KIND_LABELS[point.kind])}</strong><br/>
                    ${escapeHtml(point.name)}
                    ${metaLines ? `<br/>${metaLines}` : ""}
                  </div>
                `;
      }
      if (point.displayKind === "mil") {
        return `
                  <div style="max-width: 280px">
                    <strong>군사 항공기 (ADS-B)</strong><br/>
                    ${escapeHtml(point.callsign || point.hex)}
                    ${point.type ? `<br/>기종 ${escapeHtml(point.type)}` : ""}
                    ${point.registration ? `<br/>등록 ${escapeHtml(point.registration)}` : ""}
                    ${point.altitude != null ? `<br/>고도 ${escapeHtml(String(point.altitude))} ft` : ""}
                    ${point.groundSpeed != null ? `<br/>속도 ${escapeHtml(String(point.groundSpeed))} kn` : ""}
                    ${point.track != null ? `<br/>침로 ${escapeHtml(String(Math.round(point.track)))}°` : ""}
                    ${point.squawk ? `<br/>스쿼크 ${escapeHtml(point.squawk)}` : ""}
                    ${point.emergency ? `<br/>비상 ${escapeHtml(point.emergency)}` : ""}
                  </div>
                `;
      }
      if (point.displayKind === "ais") {
        const kind =
          point.category === "military"
            ? "군용 함정"
            : point.category === "commercial"
              ? "민간 선박"
              : "선박";
        const typeLabel = aisDisplayTypeLabel(point, labelLanguage);
        return `
                  <div style="max-width: 280px">
                    <strong>${escapeHtml(kind)} (AIS)</strong><br/>
                    ${escapeHtml(point.shipName || `MMSI ${point.mmsi}`)}
                    ${typeLabel ? `<br/>유형 ${escapeHtml(typeLabel)}` : ""}
                    ${point.speedOverGround != null ? `<br/>속력 ${escapeHtml(String(point.speedOverGround))} kn` : ""}
                  </div>
                `;
      }
      if (point.displayKind === "firms-fire") {
        const isBomb = firmsCombatFireIds.includes(point.id);
        return `
                  <div style="max-width: 280px">
                    <strong>위성 열감지 (산불·공장 포함, 폭격 단정 불가)</strong><br/>
                    ${isBomb ? "활성 전투·전쟁뉴스 인근 열점<br/>" : ""}
                    ${point.acqDate ? `관측 ${escapeHtml(point.acqDate)}` : "관측 시각 미상"}
                    ${point.acqTime ? ` ${escapeHtml(point.acqTime)} UTC` : ""}
                    ${point.frp != null ? `<br/>FRP ${escapeHtml(String(point.frp))} MW` : ""}
                    ${point.confidence ? `<br/>신뢰도 ${escapeHtml(point.confidence)}` : ""}
                    ${point.satellite ? `<br/>${escapeHtml(point.satellite)}` : ""}
                  </div>
                `;
      }
      if (point.displayKind === "conflict-cluster") {
        return `
                  <div style="max-width: 280px">
                    <strong>AI 전쟁지역 (데모)</strong><br/>
                    ${escapeHtml(point.name)}<br/>
                    이벤트 ${point.eventCount.toLocaleString()} · 긴장도 ${escapeHtml(point.tension)}
                  </div>
                `;
      }
      if (point.displayKind === "tzeva-adom") {
        const regionKo = translateOrefRegion(point.region || "", labelLanguage);
        const titleKo = translateOrefTitle(point.title || point.region || "", labelLanguage);
        return `
                  <div style="max-width: 280px">
                    <strong>${escapeHtml(tzevaUi("brand", labelLanguage))}</strong><br/>
                    ${escapeHtml(titleKo)}
                    ${regionKo ? `<br/>${escapeHtml(regionKo)}` : ""}
                  </div>
                `;
      }
      if (point.displayKind === "newfeeds-attack") {
        const sevLabel = severityLabel(point.severity, labelLanguage);
        const sevHint = severityHint(point.severity, labelLanguage);
        const title = localizeNewfeedsTitle(point.title, labelLanguage);
        const summary = localizeNewfeedsSummary(point.summary, labelLanguage);
        const location = localizeNewfeedsLocation(point.location, labelLanguage);
        const category = localizeNewfeedsCategory(point.category, labelLanguage);
        return `
                  <div style="max-width: 300px">
                    <strong>${escapeHtml(newfeedsUi("popupBrand", labelLanguage))}</strong><br/>
                    <span style="opacity:.9">${escapeHtml(sevLabel)}</span>
                    <span style="opacity:.65"> — ${escapeHtml(sevHint)}</span><br/>
                    ${escapeHtml(title)}
                    ${summary ? `<br/><span style="opacity:.8">${escapeHtml(summary.slice(0, 160))}${summary.length > 160 ? "…" : ""}</span>` : ""}
                    ${location ? `<br/>${escapeHtml(location)}` : ""}
                    ${category ? `<br/>${escapeHtml(category)}` : ""}
                    <br/><span style="opacity:.75">${escapeHtml(point.sourceName)} · ${escapeHtml(NEWFEEDS_ATTRIBUTION_SHORT)}</span>
                  </div>
                `;
      }
      if (point.displayKind === "ukraine-theater-intensity") {
        const sevLabel = severityLabel(point.severity, labelLanguage);
        const title = point.title || (labelLanguage === "en" ? "Ukraine theater" : "우크라 전장");
        return `
                  <div style="max-width: 300px">
                    <strong>${escapeHtml(labelLanguage === "en" ? "Ukraine front intensity" : "우크라 전장 강도")}</strong><br/>
                    <span style="opacity:.9">${escapeHtml(sevLabel)}</span><br/>
                    ${escapeHtml(title)}
                  </div>
                `;
      }
      if (point.displayKind !== "event") return "";

      const tier = point.eventTier ?? "war";
      return `
                  <div style="max-width: 280px">
                    <strong>${escapeHtml(TIER_LABELS[tier])}</strong>
                    ${isFreshEvent(point) ? " · <span style='color:#facc15'>최신 속보</span>" : ""}<br/>
                    ${escapeHtml(point.category)}${point.eventDate ? ` · ${escapeHtml(point.eventDate)}` : ""}<br/>
                    ${point.actor1Country || point.actor2Country ? `행위자 ${escapeHtml(point.actor1Country || "?")} ↔ ${escapeHtml(point.actor2Country || "?")}<br/>` : ""}
                    ${escapeHtml(hostFromUrl(point.sourceUrl))}
                  </div>
                `;
    },
    onPointHover: (point: GlobeDisplayPoint | null) => {
      setHoveredPoint(point);
    },
    onPointClick: (point: GlobeDisplayPoint) => handleGlobePointClick(point),
    ringsData: conflictClusterRings,
    ringLat: (point: PulseRingPoint) => point.lat,
    ringLng: (point: PulseRingPoint) => point.lng,
    ringAltitude: () => 0.005,
    ringColor: (point: PulseRingPoint) => {
      if (point.pulseKind === "recon-horizon") {
        return point.color;
      }
      if (point.pulseKind === "choke-glow") {
        const base = point.color ?? "rgba(251, 146, 60, 1)";
        if (base.startsWith("#")) {
          // hex → rgba with glow alpha
          const hex = base.replace("#", "");
          const r = parseInt(hex.slice(0, 2), 16);
          const g = parseInt(hex.slice(2, 4), 16);
          const b = parseInt(hex.slice(4, 6), 16);
          return `rgba(${r}, ${g}, ${b}, ${0.22 + point.glow * 0.28})`;
        }
        return `rgba(251, 146, 60, ${0.22 + point.glow * 0.28})`;
      }
      if (point.pulseKind === "claim" || point.pulseKind === "friction") {
        return point.color;
      }
      if (point.pulseKind === "ship-movement") {
        return point.color;
      }
      if (point.pulseKind === "firms-bomb") {
        const frp = point.frp ?? 0;
        if (frp >= 50) return "rgba(255, 69, 0, 0.7)";
        if (frp >= 20) return "rgba(239, 68, 68, 0.62)";
        return "rgba(251, 146, 60, 0.55)";
      }
      if (point.tension === "high") return "rgba(239,68,68,0.55)";
      if (point.tension === "medium") return "rgba(249,115,22,0.5)";
      return "rgba(250,204,21,0.45)";
    },
    ringMaxRadius: (point: PulseRingPoint) => {
      const scale = getZoomOutScale(viewState.altitude);
      if (point.pulseKind === "recon-horizon") {
        return point.radiusScale;
      }
      if (point.pulseKind === "choke-glow") {
        return (2.4 + point.glow * 2.2) * scale;
      }
      if (point.pulseKind === "claim" || point.pulseKind === "friction") {
        return point.radiusScale * scale;
      }
      if (point.pulseKind === "ship-movement") {
        return point.radiusScale * scale;
      }
      if (point.pulseKind === "firms-bomb") {
        const frp = point.frp ?? 0;
        const base = frp >= 50 ? 2.4 : frp >= 20 ? 1.9 : 1.45;
        return base * scale;
      }
      const base =
        point.tension === "high" ? 1.8 : point.tension === "medium" ? 1.35 : 1.0;
      return base * scale;
    },
    ringPropagationSpeed: (point: PulseRingPoint) => {
      if (point.pulseKind === "recon-horizon") return 0.35;
      if (point.pulseKind === "choke-glow") return 0.55;
      if (point.pulseKind === "claim" || point.pulseKind === "friction") return 0.85;
      if (point.pulseKind === "ship-movement") return 0.55;
      return 2.2;
    },
    /* ── 항공기: symbol 레이어 (DOM Marker 아님) ────────────────────── */
    aircraftSymbolsData: aircraftSymbols.geojson,
    aircraftSymbolsItems: aircraftSymbols.items,
    aircraftSymbolsIsCivil: aircraftSymbols.isCivil,
    /* ── 급유기·VIP 집결 궤적 · 라벨 (집결 기체만) ────────────────── */
    tankerSurgeTrailsData: tankerSurgeTrails,
    /* ── 군용기·해군 함정 페이드아웃 항적 · 대치/근접 지점 ───────────── */
    milTrailsData: milTrackTrails,
    milStandoffsData: milStandoffs,
    /* ── 충격파 연결선 아크 — 선택된 사건이 있을 때만 ───────────────── */
    shockwaveArcsData: shockwaveArcs,
    onAircraftClick: (item: unknown, isCivil: boolean) => {
      const aircraft = item as MilitaryAircraft;
      if (isCivil) handleCivAircraftSelect(aircraft);
      else handleMilAircraftSelect(aircraft);
    },
    onAircraftHover: (item: unknown | null) => {
      setHoveredMilAircraft((item as MilitaryAircraft | null) ?? null);
    },
    /* ── GDELT 위치 핀: symbol 레이어 (DOM Marker 아님) ───────────────── */
    viinaEventDotsData: viinaEventDotsData,
    gdeltPinSymbolsData: gdeltPinSymbols.geojson,
    gdeltPinSymbolsItems: gdeltPinSymbols.items,
    onGdeltPinClick: handleGdeltPinClick,
    onGdeltPinHover: handleGdeltPinHover,
    /* ── 선박(AIS): symbol 레이어 (DOM Marker 아님) ─────────────────────
     * geojson은 MapGlobeView가 mapBearingDeg와 함께 buildAisSymbolModel로 굽는다 —
     * 여기서는 원본 포인트 배열만 전달한다.
     */
    aisSymbolVessels: aisDisplayPoints,
    aisSymbolSelectedMmsi,
    onAisSymbolClick: (item: unknown) => {
      handleAisSymbolSelect(item as AisVessel);
    },
    onAisSymbolHover: (item: unknown | null) => {
      handleAisSymbolHover((item as AisVessel | null) ?? null);
    },

    /* ── Safecast µSv/h: circle+symbol (DOM Marker 아님) ─────────────── */
    safecastGaugesGeoJson: safecastGaugesGeoJson,

    htmlElementsData: htmlOverlayMarkers,
    htmlLat: (point: HtmlOverlayMarker) =>
      point.displayKind === "recon-sat-html"
        ? (point.orbitLat ?? point.lat)
        : point.lat,
    htmlLng: (point: HtmlOverlayMarker) =>
      point.displayKind === "recon-sat-html"
        ? (point.orbitLng ?? point.lng)
        : point.lng,
    htmlAltitude: (point: HtmlOverlayMarker) =>
      point.displayKind === "casualty-skull"
        ? 0.0008
        : point.displayKind === "recon-sat-html"
          ? 0.012
          : 0.004,
    htmlElement: createHtmlOverlayElement,
    htmlRotation: (point: HtmlOverlayMarker) => {
      if (point.displayKind === "recon-sat-html") {
        return point.headingDeg ?? 0;
      }
      if (point.displayKind === "mil-html" || point.displayKind === "civ-html") {
        return milAircraftMarkerRotationDeg(point);
      }
      if (point.displayKind === "ais-html") {
        // 수상전투함(B안 전술 화살표형)·잠수함·위장선·항모 모두 탑다운 표지 하나이므로
        // 상선처럼 침로만큼 Marker를 돌린다
        return aisVesselHeadingDeg(point) ?? 0;
      }
      return 0;
    },
    htmlRotationAlignment: (point: HtmlOverlayMarker) => {
      if (point.displayKind === "recon-sat-html") {
        return "map";
      }
      if (point.displayKind === "mil-html" || point.displayKind === "civ-html") {
        return "map";
      }
      if (point.displayKind === "ais-html") {
        return "map";
      }
      return "viewport";
    },
    htmlElementVisibilityModifier: (el: HTMLElement, isVisible: boolean) => {
      el.style.opacity = isVisible ? "1" : "0";
      applyHtmlOverlayPointerEvents(el, isVisible);
      if (el.classList.contains(CARRIER_MARKER_ROOT_CLASS)) {
        // 겹침 오프셋은 마커 안쪽 랩이 이미 들고 있다 (usCarrierMarkers.ts) —
        // 여기서 더하면 두 번 밀린다.
        el.style.transform = isVisible
          ? "translate(-50%, -50%) scale(1)"
          : "translate(-50%, -50%) scale(0.86)";
        return;
      }
      if (el.classList.contains("casualty-skull-marker")) {
        const span = Number(el.dataset.territorySpan || 10);
        const scale = getCasualtyOverlayScale(
          layerAltitudeRef.current,
          Number.isFinite(span) ? span : 10,
        );
        applyCasualtyOverlayMetrics(el, scale, isVisible);
        el.style.pointerEvents = isVisible ? "auto" : "none";
        return;
      }
      if (el.classList.contains("nuclear-icbm-marker")) {
        const scale = getNuclearOverlayScale(layerAltitudeRef.current);
        applyNuclearOverlayScale(el, scale, isVisible);
        el.style.pointerEvents = isVisible ? "auto" : "none";
        return;
      }
      if (el.classList.contains("gdelt-news-alert-marker")) {
        el.style.transform = isVisible
          ? "translate(-50%, -100%) scale(1)"
          : "translate(-50%, -100%) scale(0.86)";
        return;
      }
      if (el.classList.contains("situation-callout") || el.classList.contains("ua-callout")) {
        el.style.transform = isVisible
          ? "translate(-50%, -100%) scale(1)"
          : "translate(-50%, -100%) scale(0.86)";
        return;
      }
      if (el.classList.contains("neon-ripple-incident-marker")) {
        el.style.transform = isVisible
          ? "translate(-50%, -50%) scale(1)"
          : "translate(-50%, -50%) scale(0.86)";
        return;
      }
      if (el.classList.contains("friction-episode-pin") || el.classList.contains("friction-stage-callout")) {
        el.style.transform = isVisible
          ? "translate(-50%, -100%) scale(1)"
          : "translate(-50%, -100%) scale(0.86)";
        return;
      }
      if (el.classList.contains("ship-movement-pin")) {
        el.style.transform = isVisible
          ? "translate(-50%, -50%) scale(1)"
          : "translate(-50%, -50%) scale(0.86)";
        return;
      }
      el.style.transform = isVisible
        ? "translate(-50%, -50%) scale(1)"
        : "translate(-50%, -50%) scale(0.86)";
    },
    htmlTransitionDuration: isViinaCloseZoom && showUkraineControl ? 0 : 280,
    labelsData: globeLabels,
    labelLat: (item: GlobeLabel) => item.lat,
    labelLng: (item: GlobeLabel) => item.lng,
    labelText: (item: GlobeLabel) => getSafePlaceLabel(item, labelLanguage),
    labelSize: (item: GlobeLabel) =>
      getPlaceLabelSize(
        getPlaceLabelTier(item.population, item.type, item.scalerank),
        viewState.altitude,
      ),
    labelIncludeDot: () => true,
    labelDotRadius: (item: GlobeLabel) =>
      getPlaceLabelDotRadius(
        getPlaceLabelTier(item.population, item.type, item.scalerank),
        viewState.altitude,
      ),
    labelColor: (item: GlobeLabel) => {
      const tier = getPlaceLabelTier(item.population, item.type, item.scalerank);
      return getPlaceLabelColor(tier, showCityLabels, basemapTone);
    },
    labelResolution: 2,
    labelsTransitionDuration: 0,
    labelAltitude: () => 0.006,
    polygonsData: polygonDataWithUkraine,
    polygonGeoJsonGeometry: (feature: PolygonLayerFeature) =>
      polygonFeatureGeometry(feature),
    polygonCapColor: (feature: PolygonLayerFeature) => {
      if (feature.polygonLayer === "country") {
        if (
          hubHighlightIsos &&
          feature.isoA3 &&
          hubHighlightIsos.has(feature.isoA3) &&
          activeHubId
        ) {
          const isHub = feature.isoA3 === hubById(activeHubId)?.iso;
          return isHub
            ? AXIS_HUB_META[activeHubId].color.replace(/,\s*[\d.]+\)$/, ", 0.28)")
            : AXIS_HUB_META[activeHubId].color.replace(/,\s*[\d.]+\)$/, ", 0.14)");
        }
        return COUNTRY_TEXTURE_MODE_FILL;
      }
      if (feature.polygonLayer === "military-base") return US_BASE_FILL;
      if (feature.polygonLayer === "resource-deposit") {
        return mineralDepositFill(feature.mineral);
      }
      if (feature.polygonLayer === "missile-silo-field") {
        return "rgba(180, 83, 9, 0.18)";
      }
      if (feature.polygonLayer === "missile-belt") {
        if (feature.tier === "tactical") return "rgba(248, 113, 113, 0.2)";
        if (feature.tier === "operational") return "rgba(234, 88, 12, 0.22)";
        if (feature.tier === "strategic") return "rgba(153, 27, 27, 0.26)";
        return "rgba(185, 28, 28, 0.24)";
      }
      if (feature.polygonLayer === "conflict-zone") {
        return COUNTRY_TEXTURE_MODE_FILL;
      }
      if (feature.polygonLayer === "ukraine-ru") return UKRAINE_RU_FILL;
      if (feature.polygonLayer === "ukraine-ua") return UKRAINE_UA_FILL;
      if (feature.polygonLayer === "ukraine-contested") return UKRAINE_CONTESTED_FILL;
      if (feature.polygonLayer === "gps-jam") {
        // 2026-12-27 — 합쳐진 구역을 확대해도 짙은 덩어리로 지형을 가리지 않게 낮은 불투명도
        const hex = feature.fill;
        const a = feature.level === "high" ? "0.3" : "0.2";
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${a})`;
      }
      return COUNTRY_TEXTURE_MODE_FILL;
    },
    polygonFillOpacity: (feature: PolygonLayerFeature) => {
      if (isUkraineViinaPolygonLayer(feature.polygonLayer)) return 1;
      if (feature.polygonLayer === "gps-jam") return 1;
      if (feature.polygonLayer === "resource-deposit") return 0.88;
      if (feature.polygonLayer === "missile-silo-field") return 0.55;
      if (feature.polygonLayer === "missile-belt") return 0.5;
      return 0.72;
    },
    // sideColor 미설정 — falsy(undefined)는 polished 파서에서 런타임 오류 유발
    polygonStrokeColor: (feature: PolygonLayerFeature) => {
      if (feature.polygonLayer === "country") {
        if (
          hubHighlightIsos &&
          feature.isoA3 &&
          hubHighlightIsos.has(feature.isoA3) &&
          activeHubId
        ) {
          return AXIS_HUB_META[activeHubId].color;
        }
        return POLYGON_NO_STROKE;
      }
      if (feature.polygonLayer === "military-base") return US_BASE_STROKE;
      if (feature.polygonLayer === "resource-deposit") {
        return mineralDepositStroke(feature.mineral);
      }
      if (feature.polygonLayer === "missile-silo-field") {
        return "rgba(180, 83, 9, 0.55)";
      }
      if (feature.polygonLayer === "missile-belt") {
        if (feature.tier === "operational") return "rgba(251, 146, 60, 0.8)";
        if (feature.tier === "strategic" || feature.tier === "silo-field") {
          return "rgba(220, 38, 38, 0.85)";
        }
        return "rgba(248, 113, 113, 0.75)";
      }
      if (feature.polygonLayer === "conflict-zone") return "rgba(248,113,113,0.7)";
      if (feature.polygonLayer === "ukraine-ru") return UKRAINE_RU_STROKE;
      if (feature.polygonLayer === "ukraine-ua") return UKRAINE_UA_STROKE;
      if (feature.polygonLayer === "ukraine-contested") return UKRAINE_CONTESTED_STROKE;
      if (feature.polygonLayer === "gps-jam") {
        const hex = feature.fill;
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r},${g},${b},0.7)`;
      }
      return POLYGON_NO_STROKE;
    },
    polygonAltitude: (feature: PolygonLayerFeature) => {
      if (feature.polygonLayer === "country") return COUNTRY_FILL_ALTITUDE;
      if (feature.polygonLayer === "military-base") return US_BASE_ALTITUDE;
      if (feature.polygonLayer === "resource-deposit") return 0.0035;
      if (feature.polygonLayer === "missile-silo-field") return 0.0025;
      if (feature.polygonLayer === "missile-belt") return 0.003;
      if (feature.polygonLayer === "conflict-zone") return CONFLICT_ZONE_ALTITUDE;
      if (feature.polygonLayer === "gps-jam") return 0.01;
      if (isUkraineViinaPolygonLayer(feature.polygonLayer)) {
        return UKRAINE_CONTROL_ALTITUDE;
      }
      return COUNTRY_FILL_ALTITUDE;
    },
    polygonsTransitionDuration: 0,
    polygonLabel: (feature: PolygonLayerFeature) => {
      if (isViinaCloseZoom && isUkraineViinaPolygonLayer(feature.polygonLayer)) {
        return "";
      }
      if (feature.polygonLayer === "country") {
        return `
                      <div style="max-width: 280px">
                        <strong>${escapeHtml(feature.name)}</strong><br/>
                        ${escapeHtml(feature.nameLong || feature.name)}
                        ${feature.isoA3 ? `<br/>${escapeHtml(feature.isoA3)}` : ""}
                        ${feature.continent ? ` · ${escapeHtml(feature.continent)}` : ""}
                      </div>
                    `;
      }

      if (feature.polygonLayer === "military-base") {
        const meta = [
          feature.component,
          feature.jointBase,
          feature.state,
          feature.country,
        ]
          .filter(Boolean)
          .map((value) => escapeHtml(String(value)))
          .join(" · ");
        return `
                      <div style="max-width: 300px">
                        <strong>미군기지</strong><br/>
                        ${escapeHtml(feature.name)}
                        ${meta ? `<br/>${meta}` : ""}
                      </div>
                    `;
      }

      if (feature.polygonLayer === "conflict-zone") {
        const aiLine =
          typeof feature.aiScore === "number"
            ? `<br/>AI 신뢰도 ${feature.aiScore}%`
            : "";
        return `
                      <div style="max-width: 300px">
                        <strong>AI 전쟁지역 (데모)</strong><br/>
                        ${escapeHtml(feature.name)}<br/>
                        이벤트 ${feature.eventCount.toLocaleString()} · 긴장도 ${escapeHtml(feature.tension)}${aiLine}
                      </div>
                    `;
      }

      if (feature.polygonLayer === "gps-jam") {
        const pct = Math.round(feature.ratio * 100);
        const en = labelLanguage === "en";
        const level = escapeHtml(gpsJamLevelLabel(feature.level, en ? "en" : "ko"));
        const disc = escapeHtml(gpsJamDisclaimer(en ? "en" : "ko"));
        // 합쳐진 구역 — 비율·표본은 구역에서 가장 심한 셀 값, 셀 수를 반드시 함께 밝힌다
        const cellsLine =
          feature.cellCount > 1
            ? ` · ${feature.cellCount}${en ? " cells" : "셀"}`
            : "";
        const swLine = gpsJamSpaceWeather
          ? `<br/><span style="opacity:0.85;font-size:10px">${escapeHtml(
              en ? gpsJamSpaceWeather.badgeEn : gpsJamSpaceWeather.badgeKo,
            )} · ${escapeHtml(
              en ? gpsJamSpaceWeather.warningEn : gpsJamSpaceWeather.warningKo,
            )}</span>`
          : "";
        return `
                      <div style="max-width: 320px">
                        <strong>${en ? "GPS interference" : "GPS 재밍 추정"} · ${en ? "max" : "최대"} ${pct}%${cellsLine}</strong><br/>
                        ${level}<br/>
                        ${en ? "Aircraft" : "관측 항공기"} ${feature.total.toLocaleString()}
                        ${gpsJamDate ? ` · ${escapeHtml(gpsJamDate)}` : ""}${swLine}
                        <br/><span style="opacity:0.65;font-size:10px">${disc}</span>
                      </div>
                    `;
      }

      return "";
    },
    onPolygonClick: (feature: PolygonLayerFeature) => handlePolygonClick(feature),
    onPolygonHover: isCompactUi
      ? undefined
      : (feature: PolygonLayerFeature | null) => {
          setHoveredPolygon(feature);
        },
    pathsData: globePaths,
    priorityPathsData: airRaidFocusPaths,
    focusFillGeoJson: airRaidFocusBox
      ? {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {
                fill: "rgba(185, 28, 28, 0.34)",
                fillOpacity: 0.34,
              },
              geometry: airRaidFocusBoxPolygon(airRaidFocusBox),
            },
          ],
        }
      : null,
    ukraineMacroGeoJson: ukraineMacroGeoJson,
    ukraineMicroGeoJson: ukraineMicroGeoJson,
    axisHubCountriesGeoJson: axisHubCountriesGeoJson,
    axisSatelliteCountriesGeoJson: axisSatelliteCountriesGeoJson,
    alliedBlocCountriesGeoJson: alliedBlocCountriesGeoJson,
    swingBlocCountriesGeoJson: swingBlocCountriesGeoJson,
    pathPoints: (path: TransportPath) => path.points,
    pathPointLat: (point: { lat: number; lng: number }) => point.lat,
    pathPointLng: (point: { lat: number; lng: number }) => point.lng,
    pathPointAlt: (point: { lat: number; lng: number; alt?: number }) =>
      point.alt ?? 0,
    pathResolution: (path: TransportPath) =>
      path.kind === "neptun-trail" ||
      path.kind === "neptun-projection" ||
      path.kind === "neptun-trail-archived"
        ? neptunPathElevation === "elevated"
          ? 2.2
          : neptunPathElevation === "low"
            ? 1.8
            : 1.4
        : 2,
    pathsTransitionDuration: 0,
    pathColor: (path: TransportPath) => {
      if (path.kind === "axis-link" && selectedAxisPathId) {
        // 다구간(육로↔해상) 회랑은 leg마다 path.id가 갈라지므로 meta.groupId로 비교해야
        // 회랑 하나를 고르면 그 leg 전체가 같이 하이라이트/디밍된다.
        return dimAxisLinkColor(
          path.accentColor,
          axisLinkGroupId(path) === selectedAxisPathId,
        );
      }
      if (path.accentColor) return path.accentColor;
      if (path.kind === "coastline") return globeTextures.coastlineColor;
      if (path.kind === "country-border") {
        return globeTextures.vectorBase ? globeTextures.borderColor : COUNTRY_BORDER_PATH_COLOR;
      }
      if (path.kind === "oil-pipeline") return tonedPathColors["oil-pipeline"];
      if (path.kind === "gas-pipeline") return tonedPathColors["gas-pipeline"];
      if (path.kind === "subsea-pipeline") return tonedPathColors["subsea-pipeline"];
      // 항로 — 반투명 시안 실선 · 병목(초크)만 같은 선이 붉게 틴트
      if (path.kind === "shipping-lane") {
        return shippingLaneColor(path, basemapTone === "light" ? "light" : "dark");
      }
      if (path.kind === "maritime-route") {
        return maritimeRouteColor(path, basemapTone === "light" ? "light" : "dark");
      }
      if (FLOW_PATH_KINDS.has(path.kind)) return INTEL_MISSILE_ARC;
      if (path.kind === "dispute-boundary") return "rgba(251, 191, 36, 0.92)";
      if (path.kind === "lsib-boundary") {
        // RANK 1(공식 국경)=슬레이트 실선 · RANK 2/3(분쟁·특수선)=붉은 점선
        return (path.scalerank ?? 1) >= 2
          ? "rgba(244, 63, 94, 0.88)"
          : "rgba(148, 163, 184, 0.6)";
      }
      if (path.kind === "dispute-zone") {
        const dispute = disputeFromPath(path);
        if (dispute) return getDisputeOutlineColor(dispute);
        const zone = conflictZoneFromPath(path);
        if (zone) return getConflictZoneOutlineColor(zone);
        return "rgba(251, 146, 60, 0.92)";
      }
      if (path.kind === "dispute-hatch") {
        const dispute = disputeFromPath(path);
        return dispute ? getDisputeHatchColor(dispute) : "rgba(251, 146, 60, 0.55)";
      }
      if (path.kind === "conflict-hatch") {
        const grade = parseConflictHatchGrade(path.id);
        if (grade) return TENSION_GRADE_STYLES[grade].hatch;
        const zone = conflictZoneFromPath(path);
        if (zone) return getConflictZoneHatchColor(zone);
        return TENSION_GRADE_STYLES.medium.hatch;
      }
      if (path.kind === "submarine-cable") return tonedPathColors["submarine-cable"];
      if (path.kind === "ship-movement-trail") {
        return path.accentColor || "rgba(34, 211, 238, 0.7)";
      }
      if (path.kind === "gev-track-trail") {
        return path.accentColor || "rgba(0, 212, 255, 0.85)";
      }
      if (path.kind === "arms-embargo") return tonedArmsEmbargoStroke;
      if (path.kind === "msr") return "rgba(250, 204, 21, 0.9)";
      if (
        path.kind === "ukraine-ru-occupied" ||
        path.kind === "ukraine-ru-occupied-hatch"
      ) {
        return UKRAINE_RU_OCCUPIED_LINE;
      }
      if (
        path.kind === "ukraine-ua-occupied" ||
        path.kind === "ukraine-ua-occupied-hatch"
      ) {
        return UKRAINE_UA_OCCUPIED_LINE;
      }
      if (
        path.kind === "ukraine-ru-claim" ||
        path.kind === "ukraine-ru-claim-hatch"
      ) {
        return UKRAINE_RU_CLAIM_LINE;
      }
      if (
        path.kind === "ukraine-ua-claim" ||
        path.kind === "ukraine-ua-claim-hatch"
      ) {
        return UKRAINE_UA_CLAIM_LINE;
      }
      if (path.kind === "ukraine-ua-front" || path.kind === "ukraine-ua-gain") {
        return path.kind === "ukraine-ua-gain" ? UKRAINE_UA_GAIN_LINE : UKRAINE_UA_FRONT_LINE;
      }
      if (
        path.kind === "ukraine-ru-front" ||
        path.kind === "ukraine-contested-front"
      ) {
        return UKRAINE_RU_FRONT_LINE;
      }
      if (path.kind === "ukraine-combat-zone") return UKRAINE_COMBAT_ZONE_LINE;
      if (path.kind === "ua-advance" || path.kind === "ua-axis") {
        return UKRAINE_UA_FRONT_LINE;
      }
      if (path.kind === "ru-advance" || path.kind === "ru-axis") {
        return UKRAINE_RU_FRONT_LINE;
      }
      return showRailGlow ? tonedInfraColors.rail.glow : tonedInfraColors.rail.dim;
    },
    pathStroke: (path: TransportPath) => {
      // 미사일·발사체 낙하 위험구역 — 점선 경계는 굵게, 빗금은 가늘게, 점 표식 십자는 굵게
      if (typeof path.meta?.launchHazardId === "string") {
        if (path.meta?.launchHazardBoundary) return 1.6;
        if (path.meta?.launchHazardPoint) return 1.5;
        return 0.6;
      }
      if (isAirRaidFocusPath(path)) {
        if (path.kind === "dispute-zone") return 4.2;
        if (path.kind === "conflict-hatch") return 1.15;
      }
      if (path.kind === "neptun-trail") return 1.55;
      if (path.kind === "neptun-trail-archived") return 1.2;
      if (path.kind === "recon-orbit") return 1.35;
      if (path.kind === "neptun-projection") return 1.05;
      if (path.kind === "axis-link") {
        if (selectedAxisPathId) {
          return axisLinkGroupId(path) === selectedAxisPathId ? 2.35 : 0.85;
        }
        return 1.35;
      }
      if (path.kind === "bri-trade") return briTradeStrokeWidth(path);
      if (path.kind === "us-dfc-supply") return usDfcSupplyStrokeWidth(path);
      if (path.kind === "strategic-corridor") {
        const rank = path.scalerank ?? 2;
        if (rank <= 1) return 2.8;
        if (rank <= 2) return 2.1;
        if (rank <= 3) return 1.55;
        return 1.15;
      }
      if (path.kind === "coastline") return 0.38;
      if (path.kind === "country-border") {
        return globeTextures.vectorBase
          ? globeTextures.borderStrokeWidth
          : 1.05;
      }
      if (path.kind === "dispute-boundary") return 0.52;
      if (path.kind === "lsib-boundary") return (path.scalerank ?? 1) >= 2 ? 0.85 : 0.55;
      if (path.kind === "dispute-zone") return 1.35;
      if (path.kind === "dispute-hatch") return 0.55;
      if (path.kind === "conflict-hatch") return 0.62;
      if (path.kind === "shipping-lane") return shippingLaneStroke(path);
      if (path.kind === "maritime-route") return maritimeRouteStroke(path);
      if (path.kind === "ship-movement-trail") return 1.15;
      if (path.kind === "gev-track-trail") return 2.1;
      if (path.kind === "submarine-cable") {
        // 해저 케이블: cable widthMode (줌아웃↑ · 줌인 최소 ~0.55)
        return 0.55;
      }
      if (
        path.kind === "oil-pipeline" ||
        path.kind === "gas-pipeline" ||
        path.kind === "subsea-pipeline" ||
        path.kind === "crink-infra"
      ) {
        // 실제 px 굵기는 widthMode "pipeline" (0.1~0.6). strokeAngular는 미사용.
        return 0.2;
      }
      if (path.kind === "arms-embargo") return ARMS_EMBARGO_STROKE_WIDTH;
      if (path.kind === "msr") return 0.55;
      if (
        path.kind === "ukraine-ru-occupied" ||
        path.kind === "ukraine-ua-occupied" ||
        path.kind === "ukraine-ru-claim" ||
        path.kind === "ukraine-ua-claim"
      ) {
        return ukraineThinOutlineStroke(globeLod.tier);
      }
      if (
        path.kind === "ukraine-ru-occupied-hatch" ||
        path.kind === "ukraine-ua-occupied-hatch" ||
        path.kind === "ukraine-ru-claim-hatch" ||
        path.kind === "ukraine-ua-claim-hatch"
      ) {
        return ukraineHatchStroke(globeLod.tier);
      }
      if (path.kind === "ukraine-ua-gain") {
        return ukraineThinOutlineStroke(globeLod.tier);
      }
      if (
        path.kind === "ukraine-ru-front" ||
        path.kind === "ukraine-contested-front" ||
        path.kind === "ukraine-ua-front"
      ) {
        return ukraineThinOutlineStroke(globeLod.tier);
      }
      if (path.kind === "ukraine-combat-zone") {
        return ukraineCombatZoneStroke(globeLod.tier);
      }
      if (path.kind === "ua-advance" || path.kind === "ua-axis") {
        return Math.max(0.85, ukraineThinOutlineStroke(globeLod.tier));
      }
      if (path.kind === "ru-advance" || path.kind === "ru-axis") {
        return Math.max(0.85, ukraineThinOutlineStroke(globeLod.tier));
      }
      return showRailGlow ? INFRA_STROKE.rail.glow : INFRA_STROKE.rail.dim;
    },
    pathDashLength: (path: TransportPath) => {
      // 미사일·발사체 낙하 위험구역 — 경계선만 점선(대시), 빗금·점 표식은 실선
      if (typeof path.meta?.launchHazardId === "string") {
        return path.meta?.launchHazardBoundary ? 0.46 : 0;
      }
      if (path.kind === "neptun-projection") return 0.28;
      if (path.kind === "neptun-trail-archived") return 0.22;
      if (path.kind === "ship-movement-trail") {
        return path.meta?.dashed ? 0.28 : 0;
      }
      if (path.kind === "ua-advance" || path.kind === "ru-advance") return 0.42;
      if (path.kind === "ukraine-ru-claim" || path.kind === "ukraine-ua-claim") {
        return 0.22;
      }
      if (path.kind === "lsib-boundary") {
        return (path.scalerank ?? 1) >= 2 ? 0.3 : 0;
      }
      // DFC·BRI는 MapLibre에서 점선 data-driven이 얇게/안 보이는 경우가 있어 실선 유지
      if (path.kind === "bri-trade" || path.kind === "us-dfc-supply") return 0;
      // 상업 항로 — 실선 리본. 미사일 호·전략 회랑 해상 환승 점선과 분리
      if (path.kind === "shipping-lane") return 0;
      if (path.kind === "maritime-route") return maritimeRouteDashLength();
      // 전략 회랑·축 관계의 해상 leg — 페리/환승 점선 (상업 항로 리본 아님)
      if (
        path.meta?.legMode === "sea" &&
        (path.kind === "strategic-corridor" || path.kind === "axis-link")
      ) {
        return 0.32;
      }
      return FLOW_PATH_KINDS.has(path.kind) ? 0.35 : 0;
    },
    pathDashGap: (path: TransportPath) => {
      if (typeof path.meta?.launchHazardId === "string") {
        return path.meta?.launchHazardBoundary ? 0.22 : 0;
      }
      if (path.kind === "neptun-projection") return 0.16;
      if (path.kind === "neptun-trail-archived") return 0.14;
      if (path.kind === "ship-movement-trail") {
        return path.meta?.dashed ? 0.16 : 0;
      }
      if (path.kind === "ua-advance" || path.kind === "ru-advance") return 0.18;
      if (path.kind === "ukraine-ru-claim" || path.kind === "ukraine-ua-claim") {
        return 0.14;
      }
      if (path.kind === "lsib-boundary") {
        return (path.scalerank ?? 1) >= 2 ? 0.16 : 0;
      }
      if (
        path.meta?.legMode === "sea" &&
        (path.kind === "strategic-corridor" || path.kind === "axis-link")
      ) {
        return 0.14;
      }
      return FLOW_PATH_KINDS.has(path.kind) ? 0.12 : 0;
    },
    pathDashAnimateTime: (path: TransportPath) => {
      if (
        path.kind === "neptun-projection" ||
        path.kind === "neptun-trail" ||
        path.kind === "neptun-trail-archived"
      ) {
        return 0;
      }
      return FLOW_PATH_KINDS.has(path.kind) ? 3500 : 0;
    },
    pathLabel: (path: TransportPath) => {
      const lang = labelLanguage;
      const dispute =
        path.kind === "dispute-zone" || path.kind === "dispute-hatch"
          ? disputeFromPath(path)
          : undefined;
      if (dispute) {
        const overview = disputeOverviews.get(dispute.id);
        const hatch = hatchStyleLabelLocalized(getDisputeHatchStyle(dispute), lang, Boolean(dispute && isCombatHazard(dispute)));
        const combatLine = isCombatHazard(dispute)
          ? `${escapeHtml(
              lang === "en"
                ? "Active combat · elevated risk"
                : "실전투·폭격 · 피해가중",
            )}<br/>`
          : "";
        const overviewLine = overview?.overviewKo
          ? `<br/><span style="opacity:0.85">${escapeHtml(truncateOverview(overview.overviewKo, 180))}</span>`
          : dispute.note
            ? `<br/>${escapeHtml(dispute.note)}`
            : "";
        return `
                  <div style="max-width: 300px">
                    <strong>${escapeHtml(dispute.name)}</strong><br/>
                    ${escapeHtml(HOVER.disputeBorder(hatch, lang))}<br/>
                    ${combatLine}
                    ${escapeHtml(HOVER.tensionPrefix(tensionLabel(dispute.tension, lang), lang))}
                    ${overviewLine}
                    <br/><span style="opacity:0.6;font-size:10px">${escapeHtml(HOVER.hintDetail(lang))}</span>
                  </div>
                `;
      }
      if (path.kind === "lsib-boundary") {
        const status = path.meta?.status ? String(path.meta.status) : "";
        const rank = path.scalerank ?? 1;
        const rankLine =
          rank >= 2
            ? escapeHtml(lang === "en" ? "Disputed / special line" : "분쟁·특수선")
            : escapeHtml(lang === "en" ? "Official boundary" : "공식 국경선");
        return `
                    <div style="max-width: 280px">
                      <strong>${escapeHtml(path.name || pathKindLabel(path.kind, lang))}</strong><br/>
                      ${rankLine}${status ? `<br/><span style="opacity:0.8">${escapeHtml(status)}</span>` : ""}
                      <br/><span style="opacity:0.55;font-size:10px">LSIB v11.4 · US Dept. of State</span>
                    </div>
                  `;
      }
      const kindLabel = pathKindLabel(path.kind, lang, {
        legMode:
          typeof path.meta?.legMode === "string" ? path.meta.legMode : undefined,
        mode: typeof path.meta?.mode === "string" ? path.meta.mode : undefined,
      });
      const lengthLabel =
        path.lengthKm && Number.isFinite(path.lengthKm)
          ? `<br/>${escapeHtml(HOVER.pathLength(path.lengthKm.toLocaleString(), lang))}`
          : "";
      return `
                  <div style="max-width: 280px">
                    <strong>${escapeHtml(path.name || kindLabel)}</strong><br/>
                    ${escapeHtml(kindLabel)}
                    ${lengthLabel}
                  </div>
                `;
    },
    onPathHover: isCompactUi
      ? undefined
      : (path: TransportPath | null) => {
          setHoveredPath(path);
        },
    onPathClick: (path: TransportPath) => handlePathClick(path),
    onGlobeClick: (coords: { lat: number; lng: number }) => handleGlobeClick(coords),
  };

  // 인텔(다크)·지형(위성 지형) 두 베이스맵 모두 열점·속보 핀·항모·뉴스 마커·경로를 그대로 올린다.
  // 바탕만 basemapMode로 갈리고, 오버레이를 숨기지 않는다.
  return baseProps;
}

/** ultraLite를 빼고 나머지 입력이 같은지 본다 — 켜고 끌 때 접근자·콜백 전체를 새로 만들지 않기 위한 판정 */
function sameParamsExceptUltraLite(
  prev: UseGlobeMapGlobePropsParams,
  next: UseGlobeMapGlobePropsParams,
): boolean {
  const left = prev as unknown as Record<string, unknown>;
  const right = next as unknown as Record<string, unknown>;
  const leftKeys = Object.keys(left);
  if (leftKeys.length !== Object.keys(right).length) return false;
  for (const key of leftKeys) {
    if (key === "ultraLite") continue;
    if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
    if (!Object.is(left[key], right[key])) return false;
  }
  return true;
}

/**
 * params가 얕게 같으면 지난 결과를 그대로 돌려준다.
 *
 * GlobeDashboard는 이 훅에 매 렌더 새 객체(함수 100여 개 포함)를 넘긴다. 그대로 두면
 * 모든 렌더마다 mapGlobeProps 전체가 새 참조가 되어 PausedMapGlobeView의 얕은 비교가
 * 절대 맞지 않는다 — 즉 지도와 무관한 UI 상태 변화(사이드바·호버·알림)마다 4,750줄짜리
 * MapGlobeView가 통째로 다시 그려진다. 값이 같으면 여기서 끊는다.
 *
 * ultraLite만 달라진 경우에는 나머지 접근자·콜백 참조를 그대로 두고 그 값만 바꾼다.
 */
export function selectGlobeMapProps(
  cache: GlobeMapPropsCache | null,
  params: UseGlobeMapGlobePropsParams,
): GlobeMapPropsCache {
  if (cache && shallowPropsEqual(cache.params, params)) return cache;
  if (
    cache &&
    cache.params.ultraLite !== params.ultraLite &&
    sameParamsExceptUltraLite(cache.params, params)
  ) {
    if (isMapProbeOn()) recordParamChange(["ultraLite"]);
    return { params, props: { ...cache.props, ultraLite: params.ultraLite } };
  }
  if (cache && isMapProbeOn()) recordParamChange(changedPropKeys(cache.params, params));
  return { params, props: buildGlobeMapProps(params) };
}

/** GlobeDashboard의 PausedMapGlobeView 접근자(pointColor·pathColor·polygon* 등) 전부를 이곳으로 이동.
 *  동작 변경 없이 로직만 이동 — 반환값은 GlobeMapCanvas에 그대로 스프레드된다. */
export function useGlobeMapGlobeProps(
  params: UseGlobeMapGlobePropsParams,
): GlobeMapPropsResult {
  const cacheRef = useRef<GlobeMapPropsCache | null>(null);
  // 빌더는 params만 보는 순수 함수라 렌더 중 캐시 갱신이 안전하다(StrictMode 이중 렌더 포함).
  cacheRef.current = selectGlobeMapProps(cacheRef.current, params);
  return cacheRef.current.props;
}
