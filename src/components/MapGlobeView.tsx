"use client";

import type { MissileRangeFeatureCollection } from "@/lib/missileRange";
import type { FlashNeonPoint } from "@/lib/flashNeon";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { TransportPath } from "@/data/geoTypes";
import {
  GROUND_FACILITIES,
  haversineKm,
  type GroundFacility,
} from "@/data/groundFacilities";
import {
  buildGroundFacilityFeatureCollection,
  GROUND_FACILITY_MIN_ZOOM,
} from "@/lib/groundFacilities3d";
import {
  buildGroundFacilitySignals,
  groundFacilityAlertLevelMap,
  groundFacilitySignalFor,
} from "@/lib/groundFacilitySignals";
import {
  buildAttachedWiringFeatureCollection,
  buildHighlightWiringFeatureCollection,
  isWiringPath,
  matchFacilityWiringPaths,
  osmInfraLineToTransportPath,
} from "@/lib/groundWiring";
import {
  GROUND_OSM_INFRA_MIN_ZOOM,
  useGroundInfraData,
} from "@/components/globe/hooks/useGroundInfraData";
import {
  GROUND_FACILITY_LAYER_ID,
  GROUND_STRATEGIC_NUCLEAR_LAYER_ID,
  GroundInfraLayers,
} from "@/components/globe/GroundInfraLayers";
import { GroundFacilityCard } from "@/components/globe/GroundFacilityCard";
import { NuclearSubLayer } from "@/components/globe/NuclearSubLayer";
import { ReportExplicitCoordPins } from "@/components/globe/ReportExplicitCoordPins";
import {
  ReportedStrikeDenseInsetCard,
  ReportedStrikeHeaderCard,
  ReportedStrikeKeySitesCard,
  ReportedStrikeLegendCard,
  ReportedStrikeMapLayers,
  ReportedStrikeSummaryPanel,
} from "@/components/globe/ReportedStrikeMap";
import type { ReportedStrikeRegion } from "@/lib/reportedStrikeMap";
import {
  buildReportedStrikeWindowModel,
  buildStrikeMapPresentation,
  type DenseAreaInset,
  type KeySiteRow,
  type StrikeWindowMode,
} from "@/lib/strikeMapPresentation";
import {
  applyStrikeDarkRelief,
  invalidateDarkReliefState,
  restoreStrikeDarkRelief,
} from "@/lib/darkReliefOverlay";
import { NuclearSubStatusChip } from "@/components/globe/NuclearSubStatusChip";
import {
  CRINK_BASE_DOT_LAYER_ID,
  CRINK_BASE_EXTRUSION_LAYER_ID,
  CRINK_BASE_HIT_LAYER_ID,
  CRINK_BASE_OUTLINE_LAYER_ID,
  CrinkBasesLayers,
} from "@/components/globe/CrinkBasesLayers";
import { StrategicInfraLayer } from "@/components/globe/StrategicInfraLayer";
import { isGlobalOverviewZoom } from "@/lib/globeGlobalChrome";
import { MajorOobLayer } from "@/components/globe/MajorOobLayer";
import { MilTrackLayer } from "@/components/globe/MilTrackLayer";
import type { MilStandoff } from "@/lib/milTrackTrails";
import { openCrinkOsintReport } from "@/lib/crinkOsintReportStore";
import {
  createStrategicNuclearMarkerElement,
  isDuplicateOfStrategicNuclearSite,
  strategicNuclearGroundFacilities,
} from "@/lib/strategicNuclearSites";
import {
  STRATEGIC_NUCLEAR_SITES,
  type StrategicNuclearSite,
} from "@/data/strategicNuclearSites";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { zc } from "@/lib/uiStack";
import { createPingTracker, PING_BATCH_MAX, ringFrame, type PingPoint } from "@/lib/newItemPing";
import { getFlashAlertState, subscribeFlashAlert } from "@/lib/flashAlert";
import { shockwaveFrames, SHOCKWAVE_LIFE_MS } from "@/lib/shockwave";
import { createGlobePulseScheduler, type GlobePulseScheduler } from "@/lib/globePulseScheduler";
import { commandOpPulseFrames } from "@/lib/commandOpPulse";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { isSameOperationPoint, militaryOpMarkersOf } from "@/lib/officialDocs/commandOps";
import { partyStatementMarkersOf, partyStatementPulseFrames } from "@/lib/officialDocs/partyStatements";
import { subscribeGlobeFlight } from "@/lib/globeFlightRequest";
import {
  TARGET_PULSE_COLOR,
  targetPulseFeatures,
  targetPulseFrame,
} from "@/lib/flyTargetPulse";
import {
  forwardRef,
  type ComponentType,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  carrierRangeFeatureCollection,
  type CarrierRangeOverlay,
} from "@/lib/carrierOsint";
import {
  getCarrierRangeOverlay,
  subscribeCarrierRangeOverlay,
} from "@/lib/carrierRangeStore";
import { shouldRunHoverPick } from "@/lib/globeHoverThrottle";
import {
  TANKER_SURGE_TRAIL_COLOR,
  TANKER_SURGE_TRAIL_GLOW_COLOR,
  TANKER_SURGE_TRAIL_GLOW_LAYER_ID,
  TANKER_SURGE_TRAIL_LABEL_LAYER_ID,
  TANKER_SURGE_TRAIL_LINE_LAYER_ID,
  TANKER_SURGE_TRAIL_POINT_LAYER_ID,
  TANKER_SURGE_TRAIL_SOURCE_ID,
} from "@/lib/tankerSurgeTrails";
import {
  SHOCKWAVE_ARC_GLOW_LAYER_ID,
  SHOCKWAVE_ARC_LAYER_ID,
  SHOCKWAVE_ARC_SOURCE_ID,
} from "@/lib/shockwaveLinks";
import { isHoverablePolygonFeature } from "@/lib/globeHoverTargets";
import { clearPaintCacheForLayer, setPaintPropertyIfChanged } from "@/lib/paintCache";
import { blocFillOpacity, blocOutlineOpacity } from "@/lib/globeOverlayFade";
import {
  FRONTLINE_ADVANCE_DASH,
  FRONTLINE_ADVANCE_FILTER,
  FRONTLINE_ADVANCE_OPACITY,
  FRONTLINE_ADVANCE_WIDTH,
  FRONTLINE_COMBAT_LINE_FILTER,
  FRONTLINE_COMBAT_POINT_FILTER,
  FRONTLINE_COMBAT_STROKE_WIDTH,
  FRONTLINE_DEFENSE_FILTER,
  FRONTLINE_DEFENSE_GLOW_OPACITY,
  FRONTLINE_DEFENSE_GLOW_WIDTH,
  FRONTLINE_DEFENSE_OPACITY,
  FRONTLINE_DEFENSE_WIDTH,
  FRONTLINE_STROKE_EXPR,
  frontlineBoundaryLayers,
} from "@/lib/frontlineLayers";
import { isMapOverlayClick } from "@/lib/mapOverlayClick";
import dynamic from "next/dynamic";
import StarField from "@/components/globe/StarField";
import AtmosphereGlow from "@/components/globe/AtmosphereGlow";
import { deviceFitsExtras } from "@/lib/cloudAutoPolicy";
import {
  applyOceanGlint,
  OCEAN_GLINT_LAYER_ID,
  removeOceanGlint,
  type OceanGlintMap,
} from "@/lib/oceanGlint";
import CelestialOverlay from "@/components/globe/CelestialOverlay";
import Map, {
  Layer,
  Marker,
  Source,
  type LineLayerSpecification,
  type MapRef,
} from "react-map-gl/maplibre";
import { addProtocol, setWorkerUrl, type ExpressionSpecification } from "maplibre-gl";
import { WebglContextLostOverlay } from "@/components/WebglContextLostOverlay";
import { MapInitFailedOverlay } from "@/components/MapInitFailedOverlay";
import { isFatalWebglMapError } from "@/lib/isFatalWebglMapError";
import "maplibre-gl/dist/maplibre-gl.css";

/**
 * MapLibre v6 — 번들러(webpack 등)에서는 워커 URL이 `import.meta.url` 기준으로
 * 자동 감지되지 않는다(모듈 그래프 안에서 신뢰 불가). 이걸 안 해주면 워커
 * 객체 자체는 생성되지만(워커 생성 자체는 에러 없이 성공) 그 안의 스크립트가
 * 비어있어 dispatcher가 보내는 모든 메시지(loadTile 포함)에 응답이 없다 —
 * console 에러도, 'error' 이벤트도 없이 조용히 멈춘다. 그 결과 style.json·
 * TileJSON·sprite는 정상 로드되는데 벡터 타일 .pbf 요청은 단 한 건도 나가지
 * 않고 베이스맵이 완전히 빈 채(alpha=0)로 남는다.
 *
 * 공식 가이드가 제안하는 `new URL("maplibre-gl/dist/maplibre-gl-worker.mjs",
 * import.meta.url)` 패턴은 실사용 환경에서도 안 통했다 — Next.js의 webpack
 * 클라이언트 번들은 네이티브 ESM이 아니라 webpack 런타임 위에서 도는 번들이라
 * `import.meta.url`이 실제 파일 위치를 가리키지 않기 때문. 대신 워커 파일을
 * `scripts/copy-maplibre-worker.mjs`(predev/prebuild에서 자동 실행)로
 * public/에 worker+shared를 그대로 복사해두고, 아래처럼 평범한 정적 URL로
 * 가리킨다. v6 worker는 `./maplibre-gl-shared.mjs`를 상대 import하므로
 * shared가 빠지면 워커가 404로 죽고 .pbf가 0건이 된다.
 * @see https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/
 */
if (typeof window !== "undefined") {
  setWorkerUrl(`/maplibre-gl/${process.env.NEXT_PUBLIC_MAPLIBRE_VERSION}/maplibre-gl-worker.mjs`);
}
import type { FeatureCollection, LineString, Point } from "geojson";
import { globeViewToMapLibre, mapLibreZoomToAltitude, MAPLIBRE_LITE_MAX_ZOOM } from "@/lib/mapLibreBasemap";
import { nightBuildingColor } from "@/lib/nightBuildings";
import { entryOrbitCamera } from "@/lib/entryOverview";
import { createMapGlobeMethods, type MapGlobeMethods } from "@/lib/mapGlobeRef";
import { bindableImperativeRef } from "@/lib/imperativeRef";
import { useGlobeKeyboardNav } from "@/components/globe/hooks/useGlobeKeyboardNav";
import { useDeferredNightLights } from "@/components/globe/hooks/useDeferredNightLights";
import { pathMapLabel, pointMapLabel } from "@/lib/globeMapLabels";
import {
  asFn,
  buildFirmsFiresGeoJson,
  buildHeatmapGeoJson,
  buildLabelsGeoJson,
  buildPathsGeoJson,
  buildPointsGeoJson,
  buildPolygonsGeoJson,
  buildRingsGeoJson,
  CIRCLE_RADIUS_BY_ZOOM,
  CRINK_PIPELINE_GLOW_BLUR_BY_ZOOM,
  CRINK_PIPELINE_GLOW_OPACITY_BY_ZOOM,
  CRINK_PIPELINE_GLOW_WIDTH_BY_ZOOM,
  CRINK_PIPELINE_WIDTH_BY_ZOOM,
  CRINK_POINTS_GLOW_OPACITY_BY_ZOOM,
  CRINK_POINTS_GLOW_RADIUS_BY_ZOOM,
  CRINK_POINTS_RADIUS_BY_ZOOM,
  CRINK_POWER_GLOW_BLUR_BY_ZOOM,
  CRINK_POWER_GLOW_OPACITY_BY_ZOOM,
  CRINK_POWER_GLOW_WIDTH_BY_ZOOM,
  CRINK_POWER_WIDTH_BY_ZOOM,
  FIRMS_ICON_SIZE_BY_ZOOM,
  GLOW_HALO_OPACITY_BY_ZOOM,
  GLOW_HALO_RADIUS_BY_ZOOM,
  INFRA_GLOW_BLUR_BY_ZOOM,
  INFRA_GLOW_COLOR_EXPR,
  INFRA_GLOW_OPACITY_BY_ZOOM,
  INFRA_GLOW_WIDTH_BY_ZOOM,
  LABEL_DOT_RADIUS_BY_ZOOM,
  LABEL_TEXT_SIZE_BY_ZOOM,
  MARITIME_CORE_BLUR_BY_ZOOM,
  MARITIME_GLOW_BLUR_BY_ZOOM,
  MARITIME_GLOW_LINE_WIDTH_BY_ZOOM,
  MARITIME_GLOW_OPACITY_BY_ZOOM,
  PATH_LINE_WIDTH_BY_ZOOM,
  RING_FILL_OPACITY_BY_ZOOM,
  RING_RADIUS_BY_ZOOM,
  RING_STROKE_OPACITY_BY_ZOOM,
  RING_STROKE_WIDTH_BY_ZOOM,
  SEA_ALERT_RING_OPACITY_BY_ZOOM,
  SEA_ALERT_RING_RADIUS_BY_ZOOM,
} from "@/lib/mapGlobeLayers";
import { firmsFireIconId, ensureFirmsFireImages, FIRMS_FIRE_ICON_IDS } from "@/lib/firmsFireIcons";
import { ensureStrikeFlameImage, STRIKE_FLAME_ICON_ID } from "@/lib/strikeFlameIcon";
import { FLAME_OPACITY_BY_VERDICT } from "@/lib/strikeFlameVerdict";
import { EventCalloutCard } from "@/components/globe/EventCalloutCard";
import type { EventCallout } from "@/lib/eventCallout";
import type { StrikeFlame } from "@/lib/strikeFlames";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  CONTEXT_LOSS_PROBE_DELAYS_MS,
  CONTEXT_RESTORE_WAIT_MS,
  GPU_BLOCKED_RECHECK_MS,
  decideAfterContextLoss,
  mapTileCacheCap,
  markWebglContextLost,
  shouldAutoReloadAfterContextLoss,
  shouldRecheckBlockedGpu,
} from "@/lib/webglRecovery";
import { resolveWebglSupport } from "@/lib/webglSupport";
import { reloadPreservingGlobeSession } from "@/lib/sessionAutoReload";
import { StrikeFlashOverlay } from "@/components/globe/StrikeFlashOverlay";
import { ViinaReplayController } from "@/components/globe/ViinaReplayController";
import { GlobeFxLayer } from "@/components/globe/GlobeFxLayer";
import { CountryBadgeLayer } from "@/components/globe/CountryBadgeLayer";
import { VerdictUpgradeRings } from "@/components/globe/VerdictUpgradeRings";
import {
  blocFeatureFromMapProps,
  isBlocCountryFillLayerId,
} from "@/lib/blocCountryHover";
import {
  gemFacilityIconId,
  isGemFacilityKind,
  ensureGemFacilityImages,
} from "@/lib/gemFacilityIcons";
import {
  US_MILITARY_BASE_FLAG_ICON_ID,
  ensureUsMilitaryBaseImages,
} from "@/lib/usMilitaryBaseIcons";
import { militaryBaseForceId } from "@/lib/militaryBaseForces";
import {
  SAFECAST_CIRCLE_LAYER_ID,
  SAFECAST_LABEL_LAYER_ID,
  SAFECAST_SOURCE_ID,
} from "@/lib/safecastRadiationMarker";
import {
  AIRCRAFT_SYMBOL_LAYER_ID,
  AIRCRAFT_SYMBOL_SOURCE_ID,
  ensureAircraftSymbolImages,
} from "@/lib/milAircraftSymbols";
import {
  AIS_ASPECT_SYMBOL_LAYER_ID,
  AIS_ASPECT_SYMBOL_SOURCE_ID,
  AIS_HEADING_SYMBOL_LAYER_ID,
  AIS_HEADING_SYMBOL_SOURCE_ID,
  aisSymbolBearingFor,
  buildAisSymbolModel,
  EMPTY_AIS_SYMBOL_MODEL,
  ensureAisSymbolImages,
  type AisSymbolInput,
} from "@/lib/aisVesselSymbols";
import { useDeadReckonedPositions } from "@/hooks/useDeadReckonedPositions";
import { CameraDirectorLayer } from "@/components/globe/CameraDirectorLayer";
import { TacticalCueLayer } from "@/components/globe/TacticalCueLayer";
import { htmlMarkerBearingDependency, htmlMarkerNeedsBearing } from "@/lib/htmlMarkerBearing";
import { useStableArray } from "@/lib/useStableArray";
import { applyCarrierMarkerZoomScale } from "@/lib/carrierMarkerScale";
import {
  GDELT_PIN_LAYER_ID,
  GDELT_PIN_SOURCE_ID,
  ensureGdeltPinSymbolImages,
  gdeltPinIconSizeExpression,
} from "@/lib/gdeltPinSymbols";
import {
  VIINA_DOT_CALLOUT_FILTER,
  VIINA_DOT_CALLOUT_LAYER_ID,
  VIINA_DOT_CALLOUT_LAYOUT,
  VIINA_DOT_CALLOUT_MIN_ZOOM,
  VIINA_DOT_CALLOUT_PAINT,
  VIINA_DOT_LAYER_ID,
  VIINA_DOT_LAYOUT,
  VIINA_DOT_PAINT,
  VIINA_DOT_SOURCE_ID,
} from "@/lib/viinaEventDots";
import {
  islandChainsBasesGeoJson,
  islandChainsChinaGeoJson,
  islandChainsChinaHighlightGeoJson,
  islandChainsRadarGeoJson,
  islandChainsTaiwanPulseGeoJson,
  islandChainsUsHighlightGeoJson,
} from "@/data/islandChains";
import {
  applyBasemapFog,
  applyBasemapGlobeProjection,
  applyBasemapHillshade,
  applyBasemapOceanColors,
  applyBasemapPlaceLabelScale,
  applyBasemapRoadVisibility,
  applyBasemapSatelliteImagery,
  applyBasemapSky,
  skyForView,
  applyBasemapSpaceBackground,
  applyBasemapTerrain,
  AWS_TERRARIUM_ATTRIBUTION,
  AWS_TERRARIUM_TILES,
  BASEMAP_LAYER_IDS,
  BASEMAP_SOURCE_IDS,
  DEFAULT_BASEMAP_MODE,
  INTEL_VECTOR_STYLE_URL,
  isMercatorProjection,
  OPENFREEMAP_ATTRIBUTION,
  OPENFREEMAP_PLANET_URL,
  applyBasemapIconAliases,
  basemapStyleMatchesMode,
  parseBasemapMode,
  readMapZoom,
  shouldEnableBasemapTerrain,
  transformBasemapStyle,
  type BasemapMapLike,
  type BasemapMode,
} from "@/lib/basemapMode";
import { applyBasemapPlaceLabelLanguage } from "@/lib/basemapPlaceLabels";
import { GLOBE_OVERVIEW_ATTR, globeOverviewAttrValue } from "@/lib/globeOverviewDensity";
import {
  CITY_FOOTPRINT_LAYER_ID,
  CITY_FOOTPRINT_SOURCE_ID,
  cityFootprintLayer,
} from "@/lib/cityFootprintLayer";
import { osmBuildingsArmedNext, osmBuildingsEligible } from "@/lib/osmBuildings3d";
import {
  findReusableOpenFreeMapBuildingSourceId,
  VECTOR_BUILDINGS_SOURCE_LAYER,
  vectorBuildingBaseExpression,
  vectorBuildingHeightExpression,
  vectorBuildingVerticalGradient,
  vectorBuildingsMinZoomForMode,
} from "@/lib/osmVectorBuildings";
import {
  applyCloudCover,
  cloudFrameMs,
  registerCloudTileProtocol,
  type CloudLayerMap,
} from "@/lib/cloudCoverLayer";
import { applyCloudShell } from "@/lib/cloudShell";
import {
  applyNightSide,
  CITY_GLOW_COLOR,
  CITY_GLOW_LITE_LAYER_MAXZOOM,
  CITY_GLOW_SPECS,
  NIGHT_LAMP_PALETTES,
  NIGHT_LAMP_SPRITE_IDS,
  NIGHT_SHADE_LAYER_ID,
  nightLampSprite,
  cityGlowOpacity,
  registerNightTileProtocols,
  type NightLayerMap,
  type NightShadeTone,
} from "@/lib/nightSideLayer";
import {
  NIGHT_HEAT_LITE_FILTER,
  NIGHT_HEAT_LITE_WEIGHT,
  NIGHT_HEAT_MAX_ZOOM,
  NIGHT_LIGHTS_GLOBAL_SPECS,
  NIGHT_LIGHTS_SOURCE_IDS,
  NIGHT_LIGHTS_SOURCE_URLS,
  nightLightsGlobalOpacity,
  nightLightsHeatWeight,
  nightLightsOpacityProp,
  placeCityGlowAboveNightLights,
  placeNightLightsAboveBlocs,
  placeNightLightsAboveBuildings,
} from "@/lib/nightLightsGlobal";
import { nightShadeWeight, solarSinElevation, subsolarPoint } from "@/lib/solarTerminator";
import { nightLightsMatteScale } from "@/lib/matteNight";
import { sunAzimuthDeg } from "@/lib/celestial";
import { getRuntimeConfig } from "@/lib/runtimeConfig.client";
import { BLOC_GEOJSON_TOLERANCE } from "@/lib/blocGeojsonTolerance";

/** 새 속보 고리 — 필요할 때 만들어 쓰는 소스·레이어 */
const PING_SOURCE = "new-item-ping-source";
const PING_LAYER = "new-item-ping";
/** 새 위성 열점 고리 — FIRMS 불꽃과 같은 호박색 */
const PING_HEAT_COLOR = "rgba(255, 154, 60, 0.95)";
/** 새 속보 이중 고리 — 필요할 때 만들어 쓰는 소스·레이어 */
const SHOCKWAVE_SOURCE = "flash-shockwave-source";
const SHOCKWAVE_LAYER = "flash-shockwave";
/** 교전국·당사자 성명이 가리킨 해역·기지·교전지역의 정적 마커와 시뻘건 파동(#dc2626 / #ef4444) */
const PARTY_STMT_POINT_SOURCE = "party-stmt-point-source";
const PARTY_STMT_POINT_GLOW_LAYER = "party-stmt-point-glow";
const PARTY_STMT_POINT_LAYER = "party-stmt-point";
const PARTY_STMT_PULSE_SOURCE = "party-stmt-pulse-source";
const PARTY_STMT_PULSE_LAYER = "party-stmt-pulse";
/** 군 발표문이 가리킨 작전·교전지역 마커와 적색 파동 */
const OFFICIAL_OP_POINT_SOURCE = "official-op-point-source";
const OFFICIAL_OP_POINT_GLOW_LAYER = "official-op-point-glow";
const OFFICIAL_OP_POINT_LAYER = "official-op-point";
const OFFICIAL_OP_PULSE_SOURCE = "official-op-pulse-source";
const OFFICIAL_OP_PULSE_LAYER = "official-op-pulse";
/** 착지 지점 타겟 펄스 — 「먼저 날아간 뒤 창이 열리는」 시퀀스가 부른다 */
const TARGET_PULSE_SOURCE = "fly-target-pulse-source";
const TARGET_PULSE_LAYER = "fly-target-pulse";
/** 야경 레이어는 초경량에서도 붙여 두고 보이기만 바꾼다 — 토글 때 레이어·소스를 다시 만들지 않는다 */
const ALL_NIGHT_LIGHTS_SOURCE_KEYS = [...new Set(NIGHT_LIGHTS_GLOBAL_SPECS.map((s) => s.source))];
const EMPTY_NIGHT_LIGHTS_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const OsmBuildingsOverlay = dynamic(
  () =>
    import("@/components/globe/OsmBuildingsOverlay").then(
      (mod) => mod.OsmBuildingsOverlay,
    ),
  { ssr: false },
);

/** symbol icon-size: ["zoom"]은 최상위 interpolate 입력으로만 쓸 수 있다 — 피처 scale 배수는 각 stop 출력 안에서 곱한다 */
/** 사건에 걸린 배 — 1(확인·유력)은 빨강 링+글로우, 2(후보)는 호박색 링 */
const INCIDENT_RING_PAINT = {
  "circle-radius": ["interpolate", ["linear"], ["zoom"], 1.5, 9, 5, 14, 8, 20],
  "circle-color": ["case", ["==", ["get", "incident"], 1], "rgba(239,68,68,0.22)", "rgba(245,158,11,0.16)"],
  "circle-stroke-color": ["case", ["==", ["get", "incident"], 1], "rgba(248,113,113,0.98)", "rgba(251,191,36,0.9)"],
  "circle-stroke-width": ["case", ["==", ["get", "incident"], 1], 2.2, 1.4],
  "circle-pitch-alignment": "map",
} as unknown as import("maplibre-gl").CircleLayerSpecification["paint"];

const SYMBOL_SCALE: ExpressionSpecification = ["coalesce", ["get", "scale"], 1];

/**
 * 지도 중심에서 본 지금 태양의 방위각(도, 북 기준 시계 방향).
 * 중심을 읽지 못하면 undefined — 그러면 산맥 음영은 북서쪽 기본 빛을 쓴다.
 */
function sunAzimuthForMap(map: BasemapMapLike): number | undefined {
  try {
    const center = map.getCenter?.();
    if (!center) return undefined;
    if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return undefined;
    return sunAzimuthDeg(center.lat, center.lng, subsolarPoint(Date.now()));
  } catch {
    return undefined;
  }
}

/** 지도 중심에서 본 지금 태양 고도의 sin. 중심을 읽지 못하면 undefined(기본 대기를 쓴다) */
function sunSinForMap(map: BasemapMapLike): number | undefined {
  try {
    const center = map.getCenter?.();
    if (!center) return undefined;
    if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return undefined;
    return solarSinElevation(center.lat, center.lng, subsolarPoint(Date.now()));
  } catch {
    return undefined;
  }
}

/**
 * 대기·바다·지형 음영 — 스타일 로드·모드 전환·컨텍스트 복구마다 한 번에 다시 씌운다.
 * v6에는 setFog가 없으므로 setSky를 먼저 시도하고, 없는 빌드에서만 fog로 폴백한다.
 * 산맥 음영의 빛 방향은 지금 지도 중심에 드는 해의 방위각을 따른다.
 */
/**
 * MapLibre 6 의 missing-image resolver — 도면이 처음 그 아이콘을 찾는 순간
 * 돌려준 Promise 를 기다렸다가 addImage 한 뒤 다시 확인하므로, 비동기 SVG 아이콘을
 * 늦게 올려도 `Image "…" could not be loaded` 경고가 나지 않는다.
 */
type MissingStyleIconMap = {
  hasImage: (id: string) => boolean;
  addImage: (
    id: string,
    image: HTMLImageElement | ImageBitmap | ImageData,
    options?: { pixelRatio?: number },
  ) => void;
  setMissingStyleImageResolver?: (fn: (id: string) => Promise<void> | void) => void;
};

function installMissingStyleIconResolver(map: MissingStyleIconMap): void {
  if (!map.setMissingStyleImageResolver) return;
  try {
    map.setMissingStyleImageResolver((id) => {
      if (id === STRIKE_FLAME_ICON_ID) return ensureStrikeFlameImage(map).catch(() => undefined);
      if (
        id === FIRMS_FIRE_ICON_IDS.combat ||
        id === FIRMS_FIRE_ICON_IDS.exercise ||
        id === FIRMS_FIRE_ICON_IDS.none
      ) {
        return ensureFirmsFireImages(map).catch(() => undefined);
      }
      return undefined;
    });
  } catch {
    /* 구버전 MapLibre — ensure* 를 style.load·effect 에서 그대로 부른다 */
  }
}

/** 90도를 넘기면 지평선 위, 곧 누워서 하늘을 올려다본다(MapLibre 기본 상한은 60도) */
const MAX_LOOK_UP_PITCH = 120;

function applyBasemapAtmosphere(
  map: BasemapMapLike,
  mode: BasemapMode,
  ultraLite = false,
): void {
  if (!applyBasemapSky(map, mode, sunSinForMap(map), readMapZoom(map))) applyBasemapFog(map, mode);
  applyBasemapSpaceBackground(map, mode);
  applyBasemapOceanColors(map, mode);
  applyBasemapHillshade(map, mode, {
    sunAzimuthDeg: sunAzimuthForMap(map),
    ultraLite,
  });
  // 바탕지도 벡터 도로망은 낮·밤 관계없이 기본 숨김(밤 길 불빛은 night-* 레이어가 그린다)
  applyBasemapRoadVisibility(map);
}

/**
 * 실시간 구름 레이어 — 켜져 있으면 지금 프레임으로 소스·레이어를 맞춘다.
 * setStyle(베이스맵 전환)·컨텍스트 복구 뒤에는 레이어가 사라지므로 그때도 다시 부른다.
 */
/** 구름 껍데기(고도 구름)를 올려도 되는 기기인지 — 약한 기기·초경량은 평면 구름만 쓴다 */
let cloudShellAllowed = false;

function syncCloudCover(map: BasemapMapLike, on: boolean): void {
  // 밤 음영과 같은 이유로 소스를 넣기 전에 프로토콜을 등록한다(전역 한 번).
  if (on) registerCloudTileProtocol({ addProtocol });
  const frameMs = cloudFrameMs(Date.now());
  applyCloudCover(map as unknown as CloudLayerMap, { on, frameMs });
  // 평면 구름을 먼저 두고 껍데기는 같은 자리에 겹쳐 올린다. 껍데기 텍스처가 실제로 올라간 뒤에야 평면 구름이 멀리서 물러난다.
  applyCloudShell(map as unknown as Parameters<typeof applyCloudShell>[0], {
    on: on && cloudShellAllowed,
    frameMs,
  });
}

/**
 * 밤 경계 — 켜져 있으면 지금 태양 위치로 음영을 맞춘다. 도시 불빛은 벡터 레이어라 아래 JSX가 올린다.
 * setStyle(베이스맵 전환)·컨텍스트 복구 뒤에는 레이어가 사라지므로 그때도 다시 부른다.
 */
/**
 * 베이스맵 모드 → 낮/밤 음영 톤 — 인텔은 위성색 없이 다크 슬레이트 낮 + 더 깊은 밤.
 * 야경 불빛(NIGHT_LIGHTS_GLOBAL_SPECS·CITY_GLOW_SPECS·nightBuildingColor)은 두 모드가 같은 값을 써서
 * 밝기가 바탕 모드에 따라 달라지지 않는다(2026-12-19 23:05 "인텔모드도 야경 지형모드 급" 점검).
 */
function nightToneForMode(mode: BasemapMode): NightShadeTone {
  return mode === "terrain" ? "terrain" : "intel";
}

function syncNightSide(
  map: BasemapMapLike,
  on: boolean,
  tone: NightShadeTone = "terrain",
  smooth = false,
): void {
  // 스타일 로드·컨텍스트 복구 콜백은 `mapLoaded` 효과보다 먼저 불릴 수 있다. 타일 주소를 소스에
  // 넣기 전에 프로토콜을 등록하지 않으면 지도가 `nightshade://`를 읽지 못해 요청이 줄줄이 실패한다.
  // 등록은 전역 한 번이라 여러 번 불러도 된다.
  if (on) registerNightTileProtocols({ addProtocol });
  applyNightSide(map as unknown as NightLayerMap, { on, sun: subsolarPoint(Date.now()), tone, smooth });
}

/** 길·건물·면 불빛 레이어는 종류별 속성이 달라 느슨한 타입으로 넘긴다 */
const LooseLayer = Layer as unknown as ComponentType<Record<string, unknown>>;

/**
 * 3D DEM 지형 — 저줌(지구본 전체)·초경량에서는 setTerrain(null)로 메쉬 굽기를 건너뛰고
 * 확대 구간(TERRAIN_MIN_ZOOM 6.5 이상, 비초경량)에서만 켠다. 지금 상태와 같으면
 * applyBasemapTerrain이 no-op 처리하므로 줌 프레임마다 불려도 setTerrain은 경계를 넘을 때만 불린다.
 */
function applyTerrainForMap(
  map: BasemapMapLike,
  mode: BasemapMode,
  ultraLite: boolean,
): void {
  applyBasemapTerrain(map, mode, {
    ultraLite,
    zoom: readMapZoom(map),
  });
}

type HtmlMarkerRenderContext = {
  htmlLat: (point: unknown) => number;
  htmlLng: (point: unknown) => number;
  htmlRotation: (point: unknown) => number;
  htmlRotationAlignment: (point: unknown) => "map" | "viewport" | "auto";
  htmlElement: (point: unknown) => HTMLElement;
  basemapMode: BasemapMode;
  uiLang: "ko" | "en";
};

/**
 * HTML 마커 한 개의 <Marker> JSX. 방위(bearingDeg)는 방위가 필요한 마커
 * (ais-html·수상전함 옆모습)에만 의미가 있고, 나머지 마커는 0을 받아도 그림이 같다.
 */
function renderHtmlMarkerNode(
  item: unknown,
  index: number,
  bearingDeg: number,
  ctx: HtmlMarkerRenderContext,
): React.ReactElement {
  const {
    htmlLat,
    htmlLng,
    htmlRotation,
    htmlRotationAlignment,
    htmlElement,
    basemapMode,
    uiLang,
  } = ctx;

                const displayKind = String(
                  (item as { displayKind?: string }).displayKind ?? "",
                );
                // markerId만 키로 씀 — bare `id` 폴백은 종류 간 키 충돌로
                // 사망자·콜아웃·뉴스 네온이 한 Marker에 묶이는 원인이 됨
                const markerId = String(
                  (item as { markerId?: string }).markerId ??
                    `${displayKind || "html"}-${index}`,
                );
                const enriched =
                  displayKind === "ais-html"
                    ? { ...(item as object), mapBearingDeg: bearingDeg }
                    : item;
                const rotation = htmlRotation(enriched);
                const alignment = htmlRotationAlignment(enriched);
                const rotKey =
                  alignment === "map" ? Math.round((((rotation % 360) + 360) % 360) / 5) * 5 : 0;
                // 모든 AIS 표지(수상전투함 B안 포함)가 탑다운 + 침로 회전이라 옆모습 E/W
                // 분기는 없다 — map-aligned는 5° 양자화 회전값, 나머지는 "0"
                const headingKey = alignment === "map" ? String(rotKey) : "0";
                // 전부 viewport — map pitch면 사망자만 기울며 같은 좌표의 콜아웃·네온과 한 덩어리처럼 보임
                const pitchAlignment = "viewport" as const;
                // MapLibre는 react-globe htmlAltitude를 무시 → 픽셀 오프셋으로 종류 분리
                // (음수=왼쪽/위). 전장에서 사망자·콜아웃·네온이 겹쳐 묶이지 않게 함.
                const markerOffset =
                  displayKind === "casualty-skull"
                    ? ([0, 30] as [number, number])
                    : displayKind === "situation-callout"
                      ? ([-8, -16] as [number, number])
                      : displayKind === "news-stream-neon" ||
                          displayKind === "ukraine-gdelt-neon" ||
                          displayKind === "telegram-neon"
                        ? ([18, 8] as [number, number])
                        : undefined;
                return (
                <Marker
                  /**
                   * key는 **markerId만**. 이전에는 `-r${rotKey}-b${bearingKey}-h${headingKey}`가
                   * 붙어 있어서, 지도를 5° 회전할 때마다 해당 마커가 통째로
                   * 언마운트→재마운트됐다 (DOM 파괴 + htmlElement() 재호출 +
                   * innerHTML 재파싱). 회전 드래그가 끊기던 주원인.
                   *
                   * 회전/침로 변화는 아래 ref 콜백의 data-markerSig가 이미
                   * 정확히 감지해 필요한 경우에만 DOM을 다시 만든다 —
                   * key가 그 방어를 무력화하고 있었다.
                   */
                  key={`html-marker-${markerId}`}
                  longitude={htmlLng(item)}
                  latitude={htmlLat(item)}
                  anchor="center"
                  offset={markerOffset}
                  rotation={rotation}
                  rotationAlignment={alignment}
                  pitchAlignment={pitchAlignment}
                  /**
                   * 기본 0.2면 구체 뒤편(유럽 기지 등)이 한반도 쪽에서 비쳐 보임.
                   *
                   * ⚠️ 비용 주의: 이 값이 있으면 MapLibre가 마커마다 오클루전
                   * 판정을 돌리고, terrain이 켜져 있으면 표고 조회까지 탄다.
                   * 화면 마커가 수백 개이므로 프레임당 비용이 곱해진다.
                   * → Ultra-Lite에서 terrain을 끄는 이유 (basemapMode.ts).
                   * 근본 해결은 아이콘성 마커를 symbol 레이어로 옮기는 것.
                   */
                  opacityWhenCovered={0}
                >
                  <div
                    ref={(node) => {
                      if (!node) return;
                      // markerId·본문까지 시그에 포함 — 종류별 공통 sig로 DOM이 재사용되며
                      // 사망자/콜아웃/네온이 한 노드에 섞이던 문제 방지
                      const typed = enriched as {
                        markerId?: string;
                        displayKind?: string;
                        killed?: number;
                        wounded?: number;
                        warheads?: number;
                        killedLabel?: string;
                        title?: string;
                        body?: string;
                        accent?: string;
                        link?: string;
                        militaryKind?: string | null;
                        headingDeg?: number;
                        lat?: number;
                        orbitLat?: number;
                      };
                      const reconHalo =
                        (typed.displayKind ?? displayKind) === "recon-sat-html" &&
                        typed.orbitLat != null &&
                        typed.lat != null &&
                        Math.abs(typed.orbitLat - typed.lat) > 0.12;
                      const sig = [
                        typed.markerId ?? markerId,
                        typed.displayKind ?? displayKind,
                        typed.killed ?? "",
                        typed.wounded ?? "",
                        typed.warheads ?? "",
                        typed.killedLabel ?? "",
                        typed.title ?? "",
                        typed.body ?? "",
                        typed.accent ?? "",
                        typed.link ?? "",
                        /**
                         * 이전에는 bearingDeg·courseOverGround·trueHeading 원값을 넣었다.
                         * 이 값들은 카메라를 5° 돌릴 때마다 바뀌므로, 실제 그림이 그대로인데도
                         * 회전 내내 DOM을 다시 만들었다.
                         *
                         * headingKey는 **실제로 렌더되는 방향**만 담는다 —
                         * 옆모습 실루엣은 "e"/"w" 둘 뿐이고, map-aligned는 5° 양자화,
                         * 나머지는 "0". 즉 그림이 실제로 뒤집힐 때만 재생성된다.
                         */
                        headingKey,
                        typed.militaryKind ?? "",
                        reconHalo ? "halo" : "ground",
                        typed.headingDeg != null
                          ? String(Math.round((((typed.headingDeg % 360) + 360) % 360) / 15) * 15)
                          : "",
                        // 톤이 바뀌면 팔레트가 달라지므로 DOM을 다시 만들어야 함
                        basemapMode,
                        // 마커 문구는 만들 때의 언어로 굳는다. 언어가 바뀌면 DOM을 다시 만든다.
                        uiLang,
                      ].join("|");
                      if (node.dataset.markerSig === sig && node.childElementCount > 0) return;
                      node.replaceChildren();
                      const el = htmlElement(enriched);
                      node.appendChild(el);
                      node.dataset.markerSig = sig;
                    }}
                  />
                </Marker>
                );
}

/**
 * GlobeLayerProps(Record)와 intersection하면 index signature가 콜백을 unknown으로 넓힙니다.
 * 명시 필드 + [key: string]: unknown 으로 레이어 props는 허용하고 콜백 시그니처를 유지합니다.
 */
export interface MapGlobeViewProps {
  mapStyleUrl: string;
  backgroundColor?: string;
  onGlobeReady?: () => void;
  /** 빈 바다·지도 위 커서 좌표 (해역명 툴팁 등) */
  onGlobeMouseMove?: (coords: { lat: number; lng: number } | null) => void;
  /** MapLibre 로드 직후 — 상위(GlobeMapCanvas)에서 map 인스턴스가 필요할 때용 (현재 미사용) */
  onMapReadyForHybrid?: (map: import("maplibre-gl").Map) => void;
  /** WebGL context lost — 상위에서 별도 처리하고 싶을 때용 (현재 미사용) */
  onWebglContextLost?: () => void;
  /** MapLibre feature picking 대상 — VIINA 근접 줌에서 폴리곤 제외 등 */
  interactiveLayerIds?: readonly string[];
  /** 중국 도련선 · 미군 방어선 · 대만 펄스 */
  showIslandChains?: boolean;
  /** 열린 속보의 미사일 사거리 도형(칠한 면 + 점선 경계) */
  missileRangeFc?: MissileRangeFeatureCollection | null;
  /** 인텔(다크 벡터, 위성 지형 없음) / 지형(위성 지형 Blue Marble·Esri + DEM) — mapStyleUrl 교체로 전환 */
  basemapMode?: BasemapMode;
  /** 도시명 레이어 체크박스 — OFF면 베이스맵 city/capital 라벨도 숨김 */
  showCityLabels?: boolean;
  /** 실시간 구름(위성 적외) — 레이어 패널 체크박스, 기본 OFF */
  showClouds?: boolean;
  /** 지구본 둘레의 해와 달(장식). 기본 켜짐 */
  showCelestial?: boolean;
  showStrikeFlash?: boolean;
  /** 군사 목적 전략 핵시설 — 검은 원·검은 별 마커 + 검은 3D 매스 + 배선 연동 */
  showStrategicNuclearSites?: boolean;
  /** 미·중·러 3대 핵잠 — 공식 공개 확인 기록만 72시간 노출(가짜 위치 0건) */
  showNuclearSubWatch?: boolean;
  /** CRINK 공개 핵심 기지 경량 3D — 줌 8+ 돌출, 저줌·라이트 모드에서는 평면 점 */
  showCrinkBases?: boolean;
  showStrategicInfra?: boolean;
  /** 주요국 전군 편제 (10개국 지휘부·전구·함대) — 클릭 시 드로어 */
  showMajorMilitaryOob?: boolean;
  /** 발사·표적 지도 — 실제 타격 보도에서 뽑은 표적 권역·점선 호 (레이어 패널, 기본 OFF) */
  showReportedStrikeMap?: boolean;
  /** 이미 받아 둔 뉴스 풀 — 위치·좌표 카드 안 「관련 속보」 매칭 */
  newsPool?: readonly NewsStreamItem[];
  onSelectOobSite?: (siteId: string) => void;
  /**
   * 밤의 지구 — 실시간 낮/밤 경계 음영과 VIIRS 야경 도시 불빛 (레이어 패널, 기본 ON).
   * 초경량 모드에서는 음영만 그린다.
   */
  showNightSide?: boolean;
  /** Ultra-Lite: 3D 건물·야간불빛 OFF, 지형 exaggeration 하향 */
  ultraLite?: boolean;
  /** 화면 언어 — 지도 위 콜아웃 같은 DOM 텍스트 */
  labelLanguage?: "ko" | "en";
  /** 속보 콜아웃을 누르면 그 사건의 양피지 사건 파일을 연다 */
  onOpenEventCallout?: (id: string) => void;
  /** 콜아웃 위에 마우스가 올라가 있는지 — 호버 미리보기가 콜아웃을 누르러 가는 동안 닫히지 않게 */
  onEventCalloutHover?: (hovering: boolean) => void;
  /** 속보 마커 호버 — 그 사건의 작은 콜아웃 미리보기(id). 마커를 벗어나면 null */
  onFlashNeonHover?: (id: string | null) => void;
  /** 타격 마커 호버 — 미리보기. 마커를 벗어나면 null */
  onLiveuaStrikeHover?: (item: LiveuaStrikeMapItem | null) => void;
  /** GDELT 위치 핀 — symbol 레이어 데이터와 핸들러 */
  gdeltPinSymbolsData?: GeoJSON.FeatureCollection;
  /** VIINA 최근 72시간 사건 점 — circle 레이어 (viinaEventDots.ts) */
  viinaEventDotsData?: GeoJSON.FeatureCollection;
  /** 급유기·VIP 집결 기체의 비행 궤적(보라색 선)과 콜사인·등록번호 라벨 — GeoJSON (tankerSurgeTrails.ts) */
  tankerSurgeTrailsData?: GeoJSON.FeatureCollection;
  /** 군용기·해군 함정 페이드아웃 항적 선분(피처마다 opacity) — GeoJSON (milTrackTrails.ts) */
  milTrailsData?: GeoJSON.FeatureCollection;
  /** 대치·근접 관측 지점 — 서로 다른 진영 식별 + 같은 시각 창 + 근접 거리만 (milTrackTrails.ts) */
  milStandoffsData?: readonly MilStandoff[];
  /** 충격파 연결선 아크 — 선택된 사건 좌표 → 해협·물류 거점 대권 호 GeoJSON (shockwaveLinks.ts) */
  shockwaveArcsData?: GeoJSON.FeatureCollection;
  gdeltPinSymbolsItems?: unknown[];
  onGdeltPinClick?: (item: unknown) => void;
  onGdeltPinHover?: (item: unknown | null) => void;
  [key: string]: unknown;
}

/**
 * CRINK(중·러·이란·북한)·동맹·지경학·축 국가 면 — 줌 4(대륙)부터 옅어져 줌 6(지역)에서 채움이 사라진다.
 * 우크라 통제면 micro 레이어가 줌 5.75부터 올라오므로 그 자리를 넘겨주는 경계다.
 * 경계선은 줌 7 이후 아주 옅게만 남는다.
 * 규칙 자체는 `@/lib/globeOverlayFade`에 있다(테스트 대상).
 */

/**
 * 점령·통제 영토 채움 — 전역(줌 4까지)에서는 면으로 보이고 줌 6에서 0.
 * 국가 면(blocFillOpacity)과 같은 구간이다 — 줌인한 화면은 육지·도시·전선
 * 마커가 주인공이고, 붉은 면이 지도를 덮으면 안 된다.
 * (zoom은 최상위 interpolate의 입력으로만 쓸 수 있어 면별 불투명도는 출력 쪽 식에 넣는다)
 */
const TERRITORY_FILL_OPACITY = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4,
  ["coalesce", ["get", "fillOpacity"], 0.32],
  6,
  0,
] as unknown as number;

/**
 * 전선·통제 경계 레이어 스펙 — 모듈 로드 때 한 번만 만들어 레이어 프롭스 참조를 고정한다
 * (매 렌더 새 객체를 넘기면 베이스맵이 초당 몇 번씩 다시 칠해진다).
 */
const MACRO_FRONTLINE_LAYERS = frontlineBoundaryLayers("macro");
const MICRO_FRONTLINE_LAYERS = frontlineBoundaryLayers("micro");

/** 군사기지 점 크기용 각반경 — 최소 반지름(2px)에서 시작해 줌인 때만 조금 커진다 */
const SMALL_DOT_ANGULAR_RADIUS = 0.0003;
/** 공항·항구는 그보다도 작게 — 최소 반지름 1.2px, 줌인 때도 천천히 커진다 (mapGlobeLayers의 TINY_DOT_ANGULAR_RADIUS_MAX 미만이어야 한다) */
const PORT_AIRPORT_ANGULAR_RADIUS = 0.00012;
/**
 * 사건 마커의 눌림 반경(px). 보이는 점은 3~5px라 정확히 맞히기 어렵다.
 * 상자(±22px)로 후보를 넓게 잡고, 실제 거리 24px 안의 가장 가까운 점을 연다(손가락 끝 ~44px).
 */
const FLASH_HIT_BOX_PX = 22;
const FLASH_HIT_MAX_PX = 24;
/** 항구·시설 같은 일반 지점은 그보다 조금 좁게 — 지도가 점으로 가득한 곳에서 오탭을 줄인다 */
const POINT_HIT_BOX_PX = 12;
const POINT_HIT_MAX_PX = 14;

const SMALL_DOT_KINDS: ReadonlySet<string> = new Set(["military-base", "airport", "port"]);
const TINY_DOT_KINDS: ReadonlySet<string> = new Set(["airport", "port"]);

/**
 * 인프라 정적 점 — 2026-12-27 시안: 불투명한 왕동그라미(스티커) 대신
 * 작은 코어 + 반투명 방사형 글로우 점으로 그린다.
 * (기존 angular 0.24~0.28 은 전역 줌 3에서 반지름 20px — 40px 동그란 노란 공이었다)
 */
const GLOW_DOT_KINDS: ReadonlySet<string> = new Set([
  "oil-refinery",
  "lng-terminal",
  "dam",
  "internet-exchange",
  "ai-data-center",
  "cable-landing",
  "nuclear-site",
  "resource",
]);
function isGlowDotKind(kind: string): boolean {
  return GLOW_DOT_KINDS.has(kind) || kind.startsWith("gem-");
}
const GLOW_DOT_ANGULAR_RADIUS = 0.012;

type LiveuaStrikeMapItem = StrikeFlame;
const NO_NEWS_POOL: readonly NewsStreamItem[] = [];

/** 방위 의존 HTML 마커가 없을 때 쓰는 고정 빈 배열 — 메모 deps가 매번 새로 생기지 않게 한다 */
const EMPTY_HTML_MARKER_INDICES: number[] = [];
/** props.aisSymbolVessels가 없을 때 쓰는 고정 빈 배열 */
const EMPTY_AIS_VESSELS: AisSymbolInput[] = [];
/** props.gdeltPinSymbolsItems가 없을 때 쓰는 고정 빈 배열 */
const EMPTY_GDELT_PIN_ITEMS: unknown[] = [];
/** 지상 시설 3D — 이상 신호가 없을 때 쓰는 고정 빈 배열(props 메모 비교 유지) */
const EMPTY_GROUND_ANOMALIES: EnergyAnomaly[] = [];
/** 대치·근접 관측 지점이 없을 때 돌려주는 빈 배열 — 참조를 고정 */
const EMPTY_MIL_STANDOFFS: readonly MilStandoff[] = [];
/** 지상 시설 3D — 배선 GeoJSON이 비었을 때 쓰는 고정 빈 컬렉션 */
const EMPTY_GROUND_LINE_FC: FeatureCollection<LineString> = {
  type: "FeatureCollection",
  features: [],
};
const EMPTY_GROUND_POINT_FC: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
};
/**
 * 2026-12-27 필성 지시 「레이어 킬 때 재랜더링 오류 최소화」 —
 * 레이어를 끄면 조건부 <Source>가 언마운트되며 removeLayer×N + removeSource가 돌고,
 * 다시 켜면 addSource + addLayer를 처음부터 다시 했다(소스 타일 캐시도 버려지고 깜빡였다).
 * 이제 핵심 소스 5개(map-polygons·map-paths·map-points·map-rings·firms-fires)는
 * 항상 마운트 상태로 두고, 비었을 때는 이 상수만 setData한다 — 토글은 setData 한 번으로 끝난다.
 */
const EMPTY_POLYGON_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_PATH_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_POINT_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_RING_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_FIRMS_FC: FeatureCollection = { type: "FeatureCollection", features: [] };


const INTERACTIVE_LAYERS = [
  "map-points",
  "map-us-base-dots",
  "map-us-base-flags",
  "map-gem-facilities",
  AIRCRAFT_SYMBOL_LAYER_ID,
  AIS_HEADING_SYMBOL_LAYER_ID,
  AIS_ASPECT_SYMBOL_LAYER_ID,
  GDELT_PIN_LAYER_ID,
  "map-paths-solid",
  "map-paths-dashed",
  "map-paths-maritime",
  "map-paths-crink-pipeline-solid",
  "map-paths-crink-power-line-solid",
  // 선 호버 보강(2027-01-01) — 아래 번짐(glow) 층도 같은 선으로 집어 준다. 굵은 번짐 위에 올리면 호버가 쉽다
  "map-paths-infra-glow",
  "map-paths-maritime-glow",
  "map-paths-crink-pipeline-glow",
  "map-paths-crink-power-line-glow",
  "map-priority-paths",
  "map-polygons-fill",
  "map-rings",
  "map-rings-sea",
  "firms-flame",
  "liveua-strikes",
  "flash-neon",
  "ukraine-macro-fill",
  "ukraine-micro-fill",
  "ukraine-micro-defense",
  "ukraine-micro-combat-circle",
  "island-chains-bases",
  "allied-bloc-countries-fill",
  "axis-satellite-countries-fill",
  "axis-hub-countries-fill",
  "swing-bloc-countries-fill",
  SAFECAST_CIRCLE_LAYER_ID,
  SAFECAST_LABEL_LAYER_ID,
] as const;

/** GlobeDashboard가 넘기는 별칭 `map-paths` → 실제 MapLibre path 레이어들 */
function expandInteractiveLayerIds(ids: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  for (const id of ids) {
    if (id === "map-paths") {
      push("map-paths-solid");
      push("map-paths-dashed");
      push("map-paths-maritime");
      push("map-paths-crink-pipeline-solid");
      push("map-paths-crink-power-line-solid");
      push("map-paths-infra-glow");
      push("map-paths-maritime-glow");
      push("map-paths-crink-pipeline-glow");
      push("map-paths-crink-power-line-glow");
      continue;
    }
    push(id);
  }
  return out;
}

function isMapPathsLayer(layerId: string): boolean {
  return (
    layerId === "map-paths-solid" ||
    layerId === "map-paths-dashed" ||
    layerId === "map-paths-maritime" ||
    layerId === "map-paths-crink-pipeline-solid" ||
    layerId === "map-paths-crink-power-line-solid"
  );
}

/**
 * 같은 `map-paths-source` 데이터로 그리는 번짐(glow) 층 — 호버·클릭은 코어 선과 같은 피처다.
 * `isMapPathsLayer`와 따로 둔 이유: 레이어 filter가 다를 뿐 해석은 같은 `deferredPathsData[index]`다.
 */
function isMapPathsGlowLayer(layerId: string): boolean {
  return (
    layerId === "map-paths-infra-glow" ||
    layerId === "map-paths-maritime-glow" ||
    layerId === "map-paths-crink-pipeline-glow" ||
    layerId === "map-paths-crink-power-line-glow"
  );
}

/** 호버·클릭이 경로 피처로 해석하는 레이어인가 — 코어·번짐·우선 경로 */
function isPathHoverLayer(layerId: string): boolean {
  return isMapPathsLayer(layerId) || isMapPathsGlowLayer(layerId) || layerId === "map-priority-paths";
}

export const MapGlobeView = forwardRef<MapGlobeMethods, MapGlobeViewProps>(function MapGlobeView(
  props,
  ref,
) {
  const {
    mapStyleUrl: mapStyleUrlProp,
    backgroundColor = "#02040a",
    showIslandChains = false,
    missileRangeFc = null,
  } = props;
  /** index signature로 unknown이 되므로 명시 파싱 */
  const mapStyleUrl =
    typeof mapStyleUrlProp === "string" && mapStyleUrlProp.length > 0
      ? mapStyleUrlProp
      : INTEL_VECTOR_STYLE_URL;
  const basemapMode = parseBasemapMode(props.basemapMode ?? DEFAULT_BASEMAP_MODE);
  const ultraLite = Boolean(props.ultraLite);
  /** 함선 작전반경 / 사거리 오버레이 — 단일 활성, 기본 꺼짐. 64각 polygon 하나라 저사양에서도 가볍다. */
  const carrierRangeActive = useSyncExternalStore<CarrierRangeOverlay | null>(
    subscribeCarrierRangeOverlay,
    getCarrierRangeOverlay,
    () => null,
  );
  const carrierRangeFc = useMemo(
    () => (carrierRangeActive ? carrierRangeFeatureCollection(carrierRangeActive) : null),
    [carrierRangeActive],
  );
  const showCityLabels = Boolean(props.showCityLabels);
  const showClouds = Boolean(props.showClouds);
  const showStrategicNuclearSites = props.showStrategicNuclearSites === true;
  const showNuclearSubWatch = props.showNuclearSubWatch === true;
  const showCrinkBases = props.showCrinkBases === true;
  const showStrategicInfra = props.showStrategicInfra === true;
  const showMajorMilitaryOob = props.showMajorMilitaryOob === true;
  const showReportedStrikeMap = props.showReportedStrikeMap === true && !props.ultraLite;
  /** index signature 때문에 unknown으로 넓어지는 props — 명시 캐스팅 */
  const newsPoolForCards = (props.newsPool as readonly NewsStreamItem[] | undefined) ?? NO_NEWS_POOL;
  const showCelestial = props.showCelestial !== false;
  const showStrikeFlash = props.showStrikeFlash !== false && !props.ultraLite;
  const onGlobeReady = props.onGlobeReady as (() => void) | undefined;
  const onGlobeMouseMove = props.onGlobeMouseMove as
    | ((coords: { lat: number; lng: number } | null) => void)
    | undefined;
  const onMapReadyForHybrid = props.onMapReadyForHybrid as
    | ((map: import("maplibre-gl").Map) => void)
    | undefined;
  const onWebglContextLost = props.onWebglContextLost as (() => void) | undefined;

  const mapRef = useRef<MapRef>(null);
  /** <Map>을 감싸는 컨테이너 — webglcontextcreationerror를 캡처 단계에서 잡기 위한 앵커 */
  const mapContainerRef = useRef<HTMLDivElement>(null);
  /** WebGL 컨텍스트 유실 상태 (P0-2) */
  const [contextLost, setContextLost] = useState(false);
  /** 발사·표적 지도 — 요약 패널에서 고른 권역 id */
  const [selectedReportedStrikeId, setSelectedReportedStrikeId] = useState<string | null>(null);
  const [reportedStrikeWindow, setReportedStrikeWindow] = useState<StrikeWindowMode>("recent");
  const strikeFlightCleanupRef = useRef<(() => void) | null>(null);
  /** 컨텍스트를 잃은 뒤 새 WebGL2도 안 열린다 — Chrome이 그래픽을 막았을 수 있다(2026-12-30) */
  const [gpuBlocked, setGpuBlocked] = useState(false);
  const contextLostRef = useRef(false);
  const autoReloadTimerRef = useRef<number | null>(null);
  /**
   * 속보 점 위에 마우스가 있으면 손 모양 커서로 "눌린다"는 걸 알려 준다.
   * 예전엔 useState였다. mousemove마다 setState → 4,750줄 컴포넌트 전체가 다시 그려졌다.
   * 커서는 React가 그리는 게 아니라 캔버스 style이라, 바뀔 때만 직접 만진다.
   */
  const overFlashDotRef = useRef(false);
  /**
   * 지도가 "한 번도" 뜨지 못한 경우 (2026-08-31, 리포트 2번).
   * `contextLost`(뜬 적은 있는데 GPU 리셋)와 달리 자동 복구를 기대할 수
   * 없다 — webglcontextcreationerror / 로드 전 **진짜 WebGL** onError /
   * 타임아웃 셋 중 하나라도 걸리면 true. (스프라이트·버텍스 한도 등 비-GPU
   * 오류는 onError에서 무시 — isFatalWebglMapError)
   */
  const [mapInitFailed, setMapInitFailed] = useState(false);
  const changeListenersRef = useRef(new Set<() => void>());
  const readyRef = useRef(false);
  const onGlobeReadyRef = useRef<(() => void) | undefined>(onGlobeReady);
  const onGlobeMouseMoveRef = useRef<
    ((coords: { lat: number; lng: number } | null) => void) | undefined
  >(onGlobeMouseMove);
  const onMapReadyForHybridRef = useRef(onMapReadyForHybrid);
  const onWebglContextLostRef = useRef(onWebglContextLost);
  const basemapModeRef = useRef<BasemapMode>(basemapMode);
  const ultraLiteRef = useRef(ultraLite);
  const showCityLabelsRef = useRef(showCityLabels);
  const showCloudsRef = useRef(showClouds);
  const [mapZoom, setMapZoom] = useState(2);
  const [mapLoaded, setMapLoaded] = useState(false);
  // 서버 렌더와 맞추려고 처음엔 true로 두고, 마운트 뒤에 기기 사양으로 정한다
  const [extrasFit, setExtrasFit] = useState(true);
  // 저사양(초경량 또는 약한 기기) — 3D 건물 줌·그라디언트와 줌 상한이 같은 기준을 쓴다
  const liteMode = ultraLite || !extrasFit;
  /**
   * 3D 건물용 OpenFreeMap planet 벡터 소스 재사용 상태.
   * undefined = 아직 스타일을 읽지 못함(레이어 마운트 보류) · null = 재사용 소스 없음(폴백 <Source> 마운트) · string = 그 소스 id 재사용.
   */
  const [reusableBuildingSourceId, setReusableBuildingSourceId] = useState<string | null | undefined>(
    undefined,
  );
  // 약한 기기·초경량 모드의 줌 상한(`mapGlobeRef`가 읽는다)
  const liteCapRef = useRef(ultraLite);
  liteCapRef.current = liteMode;

  /**
   * 가만히 있는 지도의 색 맥동(속보 네온·FIRMS 불꽃·공습 불꽃·도련선·미사일 점선)은
   * 한 번 칠할 때마다 지도 전체가 다시 그려져 저사양 GPU에는 상시 부담이다.
   * 그래서 쓰지 않는다 — 레이어 paint 값은 정적으로 둔다.
   */
  useEffect(() => {
    setExtrasFit(deviceFitsExtras());
  }, []);
  const mapLoadedRef = useRef(false);
  mapLoadedRef.current = mapLoaded;
  /**
   * WebGL 픽셀 비율 상한. 3x 폰·4K 모니터에서 캔버스 픽셀 수가 9배까지 늘어나
   * 드래그·줌 프레임을 그대로 먹는다. 2x만 화면에 보이고, 초경량 모드는 1.5x로 더 줄인다.
   */
  const pixelRatio = useMemo(() => {
    const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    return Math.min(dpr, ultraLite ? 1.5 : 2);
  }, [ultraLite]);
  const pixelRatioRef = useRef(pixelRatio);
  pixelRatioRef.current = pixelRatio;
  /** WASD / 화살표 이동, +/- 확대·축소 — 캔버스 포커스 없이도 동작 */
  useGlobeKeyboardNav(mapRef, mapLoaded);
  /** 수상전투함 8방위 실루엣용 — 5° 양자화 */
  const [mapBearingDeg, setMapBearingDeg] = useState(0);
  /** 도련선/방어선 — 호버 기지 레이더 */
  const [hoveredIslandBaseId, setHoveredIslandBaseId] = useState<string | null>(null);
  /** 지상 전략 시설 3D — 선택된 시설 id(클릭 시 배선 하이라이트·근거 카드) */
  const [selectedGroundFacilityId, setSelectedGroundFacilityId] = useState<string | null>(null);
  /** 선택한 전략시설 좌표 — 줌 5.5~8.9에서도 이 시설 반경의 4축 배선망을 즉시 조회한다 */
  const [groundFocus, setGroundFocus] = useState<{ lat: number; lng: number } | null>(null);
  /**
   * 전략 핵시설 마커 클릭 — 같은 시설의 3D 매스·배선을 선택 상태로 올리고,
   * OSM 실제 건물이 보이는 줌(11.5~14)까지 날아간다. 선택되면 useGroundInfraData가
   * 그 좌표 반경의 4축 배선망을 즉시 조회해 하이라이트한다.
   */
  const handleSelectStrategicNuclearSite = useCallback((site: StrategicNuclearSite) => {
    setSelectedGroundFacilityId(`snuc:${site.id}`);
    const map = mapRef.current?.getMap();
    if (!map) return;
    const targetZoom = Math.max(11.5, Math.min(14, map.getZoom()));
    map.flyTo({ center: [site.lng, site.lat], zoom: targetZoom, duration: 900, essential: true });
  }, []);
  /** 지상 시설 3D 자료(파이프라인·OSM 인프라·열점)를 받을 화면 중심 — moveend 때만 갱신 */
  const [groundCenter, setGroundCenter] = useState<{ lat: number; lng: number } | null>(null);
  /** onMove는 프레임마다 오므로 zoom→GeoJSON 재빌드는 idle 시에만 */
  const mapZoomRef = useRef(2);
  const mapBearingRef = useRef(0);
  const lastZoomPublishAtRef = useRef(0);
  const pendingZoomPublishRef = useRef<number | null>(null);
  const moveIdleTimerRef = useRef<number | null>(null);
  const movingRef = useRef(false);
  /** 마지막 mousemove 좌표 — 드래그가 끝난 뒤 한 번 더 발행해 좌표 표시가 묻히지 않게 한다 */
  const lastPointerRef = useRef<{ lat: number; lng: number } | null>(null);
  /** 호버 피킹 rAF 예약 핸들 (0이면 예약 없음) */
  const hoverPickRafRef = useRef(0);
  /** 호버 피킹을 실제로 돌린 마지막 시각 */
  const lastHoverPickAtRef = useRef(0);
  /** 아직 처리하지 않은 마지막 mousemove 이벤트 */
  const pendingHoverRef = useRef<{
    lngLat: { lat: number; lng: number };
    point?: { x: number; y: number };
  } | null>(null);

  useEffect(() => {
    onGlobeReadyRef.current = onGlobeReady;
  }, [onGlobeReady]);

  useEffect(() => {
    onGlobeMouseMoveRef.current = onGlobeMouseMove;
  }, [onGlobeMouseMove]);

  useEffect(() => {
    onMapReadyForHybridRef.current = onMapReadyForHybrid;
  }, [onMapReadyForHybrid]);

  useEffect(() => {
    onWebglContextLostRef.current = onWebglContextLost;
  }, [onWebglContextLost]);

  useEffect(() => {
    basemapModeRef.current = basemapMode;
  }, [basemapMode]);

  /**
   * 픽셀 비율 상한은 지도가 처음 뜰 때 한 번만 맞춘다.
   * 도중에 바꾸면 setPixelRatio가 캔버스 메모리를 다시 잡고 화면을 통째로 지워
   * Ultra-Lite를 껐을 때 지도가 다시 그려지는 것처럼 보인다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map || typeof map.setPixelRatio !== "function") return;
    try {
      map.setPixelRatio(pixelRatioRef.current);
    } catch {
      /* 스타일 전환 중 */
    }
  }, [mapLoaded]);

  useEffect(() => {
    ultraLiteRef.current = ultraLite;
  }, [ultraLite]);

  useEffect(() => {
    showCityLabelsRef.current = showCityLabels;
  }, [showCityLabels]);

  useEffect(() => {
    showCloudsRef.current = showClouds;
  }, [showClouds]);

  /**
   * 구름 체크박스 — 레이어 패널을 열어 둔 채(interactionPaused) 눌러도 그 자리에서 보여야 한다.
   * 프로토콜 등록은 전역 한 번이고, 꺼면 레이어·소스를 같이 지운다(타일 요청도 멈춘다).
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    cloudShellAllowed = !ultraLite && extrasFit;
    if (showClouds) registerCloudTileProtocol({ addProtocol });
    syncCloudCover(map as unknown as BasemapMapLike, showClouds);
    // 항공기·속보 핀 같은 React 레이어가 늦게 붙으면 그 위로 올라간다 — 한 번 더 자리를 맞춘다
    const settle = window.setTimeout(() => {
      const settledMap = mapRef.current?.getMap();
      if (settledMap) syncCloudCover(settledMap as unknown as BasemapMapLike, showClouds);
    }, 900);
    return () => window.clearTimeout(settle);
  }, [mapLoaded, showClouds, ultraLite, extrasFit]);

  /**
   * 구름은 1시간 간격 합성이다 — 앱을 오래 열어 두면 프레임이 낫는다.
   * 같은 프레임이면 applyCloudCover가 아무 일도 하지 않으므로 가끔만 확인한다.
   */
  useEffect(() => {
    if (!mapLoaded || !showClouds) return;
    const id = window.setInterval(() => {
      const map = mapRef.current?.getMap();
      if (!map) return;
      syncCloudCover(map as unknown as BasemapMapLike, true);
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [mapLoaded, showClouds]);

  /** 밤 경계·야경 — setStyle·컨텍스트 복구 콜백이 마지막 값을 보도록 ref로도 보관 */
  const showNightSideRef = useRef(Boolean(props.showNightSide));
  const showNightSide = Boolean(props.showNightSide);
  useEffect(() => {
    showNightSideRef.current = showNightSide;
  }, [showNightSide]);
  /**
   * 전 세계 야경 GeoJSON 5개(약 17.4MB)은 지도 로드 뒤 유휴 시간에 한 파일씩 붙인다.
   * 첫 페인트·지구본 초기화 중 메인 스레드 JSON 파싱이 몰리지 않게 하고, 붙는 순서는
   * 처음 보이는 줌이 낮은 소스부터다(`NIGHT_LIGHTS_DEFERRED_ORDER`).
   */
  const mountedNightLights = useDeferredNightLights(
    mapLoaded && showNightSide,
    ALL_NIGHT_LIGHTS_SOURCE_KEYS,
  );

  /**
   * 밤 경계·야경 체크박스 — 패널을 열어 둔 채 눌러도 그 자리에서 보여야 한다.
   * 프로토콜 등록은 전역 한 번, 끄면 레이어·소스를 같이 지워 타일 요청도 멈춘다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (showNightSide) registerNightTileProtocols({ addProtocol });
    syncNightSide(
      map as unknown as BasemapMapLike,
      showNightSide,
      nightToneForMode(basemapModeRef.current),
    );
    // React 레이어가 늦게 붙으면 국경선 앞자리가 밀린다 — 한 번 더 자리를 맞춘다
    const settle = window.setTimeout(() => {
      const settledMap = mapRef.current?.getMap();
      if (settledMap) {
        syncNightSide(
          settledMap as unknown as BasemapMapLike,
          showNightSide,
          nightToneForMode(basemapModeRef.current),
        );
      }
    }, 900);
    return () => window.clearTimeout(settle);
  }, [mapLoaded, showNightSide]);

  /**
   * 바다 반사광 — 실시간 WebGL 커스텀 레이어(`ocean-glint`). 프레임마다 화면 픽셀의 시선
   * 광선을 지구와 교차시켜 태양 반사각을 계산하므로, 지구본을 돌리거나 줌하는 동안에도
   * 반사광이 물 위에 붙어 따라온다(바다·호수·하천). 스타일이 새로 로드되면 다시 올리고,
   * 태양이 조금씩 움직이므로 2분마다 한 프레임 다시 그린다. 약한 기기·초경량 모드·밤
   * 경계를 끈 경우에는 올리지 않는다.
   */
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!mapLoaded || !map) return;
    const glintMap = map as unknown as OceanGlintMap;
    if (!showNightSide || ultraLite || !extrasFit) {
      removeOceanGlint(glintMap);
      return;
    }
    const apply = () => {
      applyOceanGlint(glintMap, { on: true, beforeId: NIGHT_SHADE_LAYER_ID });
    };
    const onStyle = () => {
      if (!map.getLayer(OCEAN_GLINT_LAYER_ID)) apply();
    };
    apply();
    // 다른 레이어·스타일이 늦게 붙으면 자리를 다시 맞춘다
    const settle = window.setTimeout(apply, 900);
    map.on("styledata", onStyle);
    const id = window.setInterval(() => {
      try {
        map.triggerRepaint();
      } catch {
        /* 정리 중이면 무시 */
      }
    }, 2 * 60 * 1000);
    return () => {
      window.clearTimeout(settle);
      window.clearInterval(id);
      map.off("styledata", onStyle);
    };
  }, [mapLoaded, showNightSide, ultraLite, extrasFit]);

  /**
   * 불빛 점 이미지 — 길·건물 위에 점을 찍는 symbol 레이어가 쓴다. 계산한 픽셀을 지도에 한 번 올리고,
   * 바탕지도를 바꿔 스타일이 새로 로드되면 `styleimagemissing`으로 다시 올린다.
   */
  useEffect(() => {
    if (!mapLoaded || !showNightSide) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const ensure = () => {
      try {
        for (const id of NIGHT_LAMP_SPRITE_IDS) {
          if (!map.hasImage(id)) map.addImage(id, nightLampSprite(NIGHT_LAMP_PALETTES[id]), { pixelRatio: 2 });
        }
      } catch {
        /* 스타일 교체 중이면 다음 기회에 */
      }
    };
    ensure();
    const onMissing = (event: { id?: string }) => {
      if (event.id && (NIGHT_LAMP_SPRITE_IDS as string[]).includes(event.id)) ensure();
    };
    map.on("styleimagemissing", onMissing as never);
    return () => {
      map.off("styleimagemissing", onMissing as never);
    };
  }, [mapLoaded, showNightSide]);

  /**
   * 시가지 면 불빛 세기 — 줌 7 넘게 확대하면 화면이 몇 도 안이라 지도 중심의 태양 고도를
   * 화면 전체에 쓴다. 이동이 끝날 때와 1분마다 다시 맞춘다.
   * Ultra-Lite에서는 숨긴 레이어를 건드리지 않고, 끄는 순간 보이게 된 레이어의 세기를 바로 맞춘다.
   */
  useEffect(() => {
    if (!mapLoaded || !showNightSide) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    /** 이전에 넣은 paint 값 — 같은 값이면 setPaintProperty를 건너뛴다 */
    const paintCache = new globalThis.Map<string, string>();
    const applyPaint = (layerId: string, prop: string, value: unknown) => {
      if (!map.getLayer(layerId)) {
        clearPaintCacheForLayer(paintCache, layerId);
        return;
      }
      setPaintPropertyIfChanged(
        map as unknown as { setPaintProperty: (id: string, name: string, v: unknown) => unknown },
        paintCache,
        layerId,
        prop,
        value,
      );
    };
    const update = () => {
      try {
        const c = map.getCenter();
        const sun = subsolarPoint(Date.now());
        /** 2027-01-01 — 매트 옵시디언(인텔) 바탕에서는 야간 도시 불빛을 35%로 누른다. ISS 지형은 1배 */
        const nightScale = nightLightsMatteScale(basemapModeRef.current);
        const weight = nightShadeWeight(solarSinElevation(c.lat, c.lng, sun));
        for (const spec of CITY_GLOW_SPECS) {
          if (liteMode && !spec.lite) continue;
          applyPaint(
            spec.id,
            spec.type === "line" ? "line-opacity" : spec.type === "symbol" ? "icon-opacity" : "fill-opacity",
            cityGlowOpacity(spec, weight, nightScale),
          );
        }
        placeNightLightsAboveBlocs(map);
        placeCityGlowAboveNightLights(map);
        // 3D 건물(인텔 줌 13·지형 줌 14부터)이 불빛을 덮지 않게 건물 바로 위로 올린다
        placeNightLightsAboveBuildings(map, BASEMAP_LAYER_IDS.buildings);
        if (!ultraLite) {
          applyPaint(
            BASEMAP_LAYER_IDS.buildings,
            "fill-extrusion-color",
            nightBuildingColor(basemapModeRef.current, weight),
          );
        }
        for (const spec of NIGHT_LIGHTS_GLOBAL_SPECS) {
          if (liteMode && !spec.lite) continue;
          applyPaint(
            spec.id,
            nightLightsOpacityProp(spec),
            nightLightsGlobalOpacity(spec, sun, nightScale),
          );
          // 약한 기기는 히트맵 옅은 점 61%를 빼고 남은 가중치를 1.45배로 올려 같은 밀도를 낸다(점 39%만 그린다).
          if (spec.kind === "heatmap") {
            applyPaint(spec.id, "heatmap-weight", nightLightsHeatWeight(spec, sun, liteMode, nightScale));
          }
        }
      } catch {
        /* 스타일 교체 중이면 다음 갱신 때 맞춘다 */
      }
    };
    /** setStyle 뒤에는 레이어가 새로 만들어지므로 캐시를 버리고 다시 맞춘다 */
    const onStyleLoad = () => {
      paintCache.clear();
      update();
    };
    update();
    const first = window.setTimeout(update, 1500);
    map.on("moveend", update);
    map.on("style.load", onStyleLoad);
    const id = window.setInterval(update, 60 * 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
      map.off("moveend", update);
      map.off("style.load", onStyleLoad);
    };
  }, [mapLoaded, showNightSide, liteMode, ultraLite, basemapMode, mountedNightLights]);

  /**
   * 3D 건물용 OpenFreeMap planet 벡터 소스 감지.
   * 인텔 Dark·지형 Liberty 스타일 모두 이미 `openmaptiles`(planet, building source-layer)를 갖고 있어
   * 별도 `<Source id="openfreemap-buildings">`를 중복 마운트하지 않고 그 소스를 재사용한다.
   * 스타일에 없을 때만 폴백 소스를 단다. 베이스맵 전환(setStyle)마다 다시 확인한다.
   */
  useEffect(() => {
    if (!mapLoaded) {
      setReusableBuildingSourceId(undefined);
      return;
    }
    const map = mapRef.current?.getMap();
    if (!map) return;
    const detect = () => {
      try {
        const style = map.getStyle() as { sources?: unknown; layers?: unknown } | undefined;
        if (!style) return;
        const next = findReusableOpenFreeMapBuildingSourceId(style, BASEMAP_SOURCE_IDS.buildings);
        setReusableBuildingSourceId((prev) => (prev === next ? prev : next));
      } catch {
        /* 스타일 교체 중 — style.load에서 다시 확인한다 */
      }
    };
    detect();
    map.on("style.load", detect);
    return () => {
      map.off("style.load", detect);
    };
  }, [mapLoaded, basemapMode, mapStyleUrl]);

  /**
   * 태양은 1분에 0.25° 움직인다. 1분마다 확인하고, 주소에 박은 0.5° 단위가 바뀔 때만
   * 타일을 갈아 끼운다. 카메라와 무관한 타이머라 드래그·줌 중 재렌더가 없다.
   */
  useEffect(() => {
    if (!mapLoaded || !showNightSide) return;
    // 일반 기기(모션 줄이기 아님)에서는 0.125°(약 30초) 단위로 낮밤 경계를 부드럽게 움직인다.
    // 약한 기기·모션 줄이기에서는 예전처럼 0.5°(2분) 단위로만 갈아 끼우고, 숨은 탭에서는 갱신하지 않는다.
    const smoothAllowed =
      !liteMode &&
      !ultraLite &&
      typeof window.matchMedia === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      if (document.hidden) return;
      const map = mapRef.current?.getMap();
      if (!map) return;
      syncNightSide(
        map as unknown as BasemapMapLike,
        true,
        nightToneForMode(basemapModeRef.current),
        smoothAllowed,
      );
    };
    if (smoothAllowed) tick();
    const id = window.setInterval(tick, smoothAllowed ? 20 * 1000 : 60 * 1000);
    return () => window.clearInterval(id);
  }, [mapLoaded, showNightSide, liteMode, ultraLite]);

  /**
   * style.json을 미리 fetch해 Map 마운트를 막으면 OpenFreeMap 응답·OneDrive I/O
   * 동안 검은 화면만 보인다. URL로 즉시 올리고 handleLoad/setStyle 훅·styledata
   * 가드에서 globe projection을 씌운다 (mercator 첫 프레임은 수 ms 수준).
   */
  /** onLoad에만 의존하지 않음 — style URL 로드 레이스에서도 투영·진단 훅 보장 */
  useEffect(() => {
    if (!mapStyleUrl) return;
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      const map = mapRef.current?.getMap();
      if (!map) {
        if (tries > 100) window.clearInterval(id);
        return;
      }
      const m = map as unknown as BasemapMapLike;
      try {
        const w = window as Window & {
          __STRAITDESK_MAP_PROJECTION?: () => unknown;
          __STRAITDESK_FORCE_GLOBE?: () => void;
        };
        w.__STRAITDESK_MAP_PROJECTION = () => map.getProjection?.();
        w.__STRAITDESK_FORCE_GLOBE = () => {
          applyBasemapGlobeProjection(m);
        };
      } catch {
        /* ignore */
      }
      applyBasemapGlobeProjection(m);
      if (map.isStyleLoaded() || tries > 80) {
        applyBasemapAtmosphere(m, basemapModeRef.current, ultraLiteRef.current);
        window.clearInterval(id);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [mapStyleUrl]);

  const ionToken = getRuntimeConfig().cesiumIonToken;
  const osmEligible = osmBuildingsEligible({
    basemapMode,
    ultraLite,
    ionToken,
  });
  const [osmBuildingsArmed, setOsmBuildingsArmed] = useState(false);
  useEffect(() => {
    setOsmBuildingsArmed((prev) => osmBuildingsArmedNext(prev, mapZoom, osmEligible));
  }, [mapZoom, osmEligible]);
  useEffect(() => {
    if (!osmEligible) return;
    void import("@/components/globe/OsmBuildingsOverlay");
  }, [osmEligible]);
  const showOsmBuildings = osmBuildingsArmed;
  /**
   * 3D 건물 — 지정학(인텔 다크)·지형 모두 켠다. Ion 3D Tiles가 켜지면 상자 extrusion은 겹치지 않게 끈다.
   * 고성능은 줌 12부터(인텔·지형 공통), 저사양(liteMode)은 줌 14부터 수직 그라데이션 없이 올린다.
   */
  const liteNightLights = liteMode;
  const liteCityGlow = liteMode;
  const showVectorBuildings = !showOsmBuildings;
  // 2026-12-20 지시 — 줌 12부터 실제 OSM 건물 외곽선(인텔·지형 공통). Ultra-Lite는 layout visibility로 끈다.
  const vectorBuildingsMinZoom = vectorBuildingsMinZoomForMode(basemapMode, liteMode);
  /** 3D 건물 레이어 props — 스타일 소스 재사용·폴백 두 경로가 같은 레이어를 쓴다 */
  const vectorBuildingLayerProps: Record<string, unknown> = {
    id: BASEMAP_LAYER_IDS.buildings,
    type: "fill-extrusion",
    layout: { visibility: ultraLite ? "none" : "visible" },
    "source-layer": VECTOR_BUILDINGS_SOURCE_LAYER,
    minzoom: vectorBuildingsMinZoom,
    filter: ["!=", ["get", "hide_3d"], true],
    paint: {
      "fill-extrusion-color": basemapMode === "terrain" ? "#c4b8a8" : "#6f7d95",
      "fill-extrusion-opacity": basemapMode === "terrain" ? 0.72 : 0.88,
      "fill-extrusion-vertical-gradient": vectorBuildingVerticalGradient(liteMode),
      "fill-extrusion-height": vectorBuildingHeightExpression(vectorBuildingsMinZoom),
      "fill-extrusion-base": vectorBuildingBaseExpression(),
    },
  };
  const terrainWanted = shouldEnableBasemapTerrain({
    mode: basemapMode,
    zoom: mapZoom,
    ultraLite,
  });

  /** 밝은 베이스맵에서는 후광·테두리를 흰색으로 뒤집어 대비를 유지 */
  const isLightBasemap = basemapMode === "terrain";
  const labelHaloColor = isLightBasemap ? "rgba(255,255,255,0.95)" : "rgba(2,4,10,0.75)";
  const labelHaloWidth = isLightBasemap ? 2 : 1;
  const pointStrokeColor = isLightBasemap
    ? "rgba(255,255,255,0.9)"
    : "rgba(2,4,10,0.55)";
  const pointStrokeWidth = isLightBasemap ? 1 : 0.5;

  /**
   * 도시 야경 불빛 레이어(길·시가지·건물·가로등) — 확대하면 위성 야경이 깨지므로
   * 길·건물·시가지 면(벡터)을 따뜻한 불빛으로 칠한다. 세기는 effect가 밤의 정도로 맞춘다.
   * `sourceId`를 주면 그 소스를 직접 쓰고(베이스맵 openmaptiles 재사용), 없으면
   * `<Source id={CITY_FOOTPRINT_SOURCE_ID}>` 안에서 상속받는다.
   */
  const renderCityGlowLayers = (sourceId?: string) =>
    showNightSide
      ? CITY_GLOW_SPECS.map((spec) => {
          const visibility = liteCityGlow && !spec.lite ? "none" : "visible";
          const layerProps: Record<string, unknown> =
            spec.type === "symbol"
              ? {
                  layout: {
                    visibility,
                    "icon-image": spec.symbol?.image,
                    "icon-size": spec.symbol?.size,
                    "symbol-placement": spec.symbol?.placement ?? "point",
                    ...(spec.symbol?.spacing ? { "symbol-spacing": spec.symbol.spacing } : {}),
                    "icon-allow-overlap": true,
                    "icon-ignore-placement": true,
                    "icon-rotation-alignment": "map",
                    "icon-pitch-alignment": "map",
                  },
                  paint: { "icon-opacity": cityGlowOpacity(spec, 0) },
                }
              : spec.type === "line"
                ? {
                    layout: { visibility, "line-cap": "round", "line-join": "round" },
                    paint: {
                      "line-color": spec.color ?? CITY_GLOW_COLOR,
                      "line-opacity": cityGlowOpacity(spec, 0),
                      "line-width": spec.width,
                      "line-blur": spec.blur,
                    },
                  }
                : {
                    layout: { visibility },
                    paint: {
                      "fill-color": spec.color ?? CITY_GLOW_COLOR,
                      "fill-opacity": cityGlowOpacity(spec, 0),
                      "fill-antialias": true,
                    },
                  };
          return (
            <LooseLayer
              key={spec.id}
              {...({
                id: spec.id,
                type: spec.type,
                ...(sourceId ? { source: sourceId } : {}),
                "source-layer": spec.sourceLayer,
                minzoom: spec.minzoom,
                ...(liteCityGlow ? { maxzoom: CITY_GLOW_LITE_LAYER_MAXZOOM } : {}),
                ...(spec.filter ? { filter: spec.filter } : {}),
                ...layerProps,
              } as Record<string, unknown>)}
            />
          );
        })
      : null;

  /**
   * 지도 위 펄스 5종(새 항목 고리·속보 충격파·공식 작전·당사자 성명·착지 타겟)이 함께 쓰는
   * 단일 스케줄러. 그릴 것이 있을 때만 100ms 틱을 잡고, 다 끝나면 타이머를 아예 지운다.
   */
  const pulseSchedulerRef = useRef<GlobePulseScheduler | null>(null);
  const wakePulses = useCallback(() => {
    pulseSchedulerRef.current?.wake();
  }, []);
  useEffect(() => {
    if (!mapLoaded) return;
    const scheduler = createGlobePulseScheduler();
    pulseSchedulerRef.current = scheduler;
    const onVisibility = () => {
      if (!document.hidden) scheduler.wake();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      scheduler.dispose();
      if (pulseSchedulerRef.current === scheduler) pulseSchedulerRef.current = null;
    };
  }, [mapLoaded]);

  /**
   * 착지 타겟 펄스 — 「먼저 날아간 뒤 창이 열리는」 시퀀스(hooks/useFlyThenOpen)가
   * 명령형 핸들(pulseTargetAt)로 부른다. 고리 반지름은 화면 픽셀이라 줌과 무관하게 같은 크기다.
   */
  const targetPulseRef = useRef<{ lat: number; lng: number; start: number } | null>(null);
  const pulseTargetAt = useCallback((lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (prefersReducedMotion()) return;
    targetPulseRef.current = { lat, lng, start: performance.now() };
    pulseSchedulerRef.current?.wake();
  }, []);

  const methods = useMemo(
    () =>
      createMapGlobeMethods(mapRef, changeListenersRef, {
        pulseTargetAt,
        getMaxZoomCap: () => (liteCapRef.current ? MAPLIBRE_LITE_MAX_ZOOM : undefined),
      }),
    [pulseTargetAt],
  );

  useImperativeHandle(bindableImperativeRef(ref), () => methods, [methods]);

  useEffect(() => {
    return () => {
      methods.dispose();
    };
  }, [methods]);

  const pointsData = useMemo(() => (props.pointsData as unknown[]) ?? [], [props.pointsData]);
  const pathsData = useMemo(() => (props.pathsData as unknown[]) ?? [], [props.pathsData]);
  /** 공습 포커스 등 — 지연 없이 즉시 그려야 하는 경로 (정면에서도 보이게) */
  const priorityPathsData = useMemo(
    () => (props.priorityPathsData as unknown[]) ?? [],
    [props.priorityPathsData],
  );
  const focusFillGeoJson = props.focusFillGeoJson as FeatureCollection | null | undefined;
  const emptySafecastGeoJson = useMemo<FeatureCollection>(
    () => ({ type: "FeatureCollection", features: [] }),
    [],
  );
  const safecastGaugesGeoJson = useMemo(() => {
    const raw = props.safecastGaugesGeoJson as FeatureCollection | null | undefined;
    return raw && Array.isArray(raw.features) ? raw : emptySafecastGeoJson;
  }, [emptySafecastGeoJson, props.safecastGaugesGeoJson]);
  const [deferredPathsData, setDeferredPathsData] = useState(pathsData);
  const pathsContentKey = useMemo(() => {
    if (pathsData.length === 0) return "0";
    const head = pathsData[0] as { id?: string; kind?: string } | undefined;
    const mid = pathsData[Math.floor(pathsData.length / 2)] as
      | { id?: string; kind?: string }
      | undefined;
    const tail = pathsData[pathsData.length - 1] as { id?: string; kind?: string } | undefined;
    let bri = 0;
    let dfc = 0;
    for (const raw of pathsData) {
      const kind = (raw as { kind?: string } | undefined)?.kind;
      if (kind === "bri-trade") bri += 1;
      else if (kind === "us-dfc-supply") dfc += 1;
    }
    return `${pathsData.length}:b${bri}:d${dfc}:${head?.id ?? ""}:${mid?.id ?? ""}:${tail?.id ?? ""}`;
  }, [pathsData]);

  useEffect(() => {
    if (pathsData.length < 64) {
      setDeferredPathsData(pathsData);
      return;
    }
    let cancelled = false;
    const raf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      // startTransition 없이 적용 — 카메라 이동 중에도 빗금이 한 프레임에 반영되게
      if (!cancelled) setDeferredPathsData(pathsData);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [pathsContentKey, pathsData]);

  const polygonsData = useMemo(
    () => (props.polygonsData as { geometry: unknown }[]) ?? [],
    [props.polygonsData],
  );
  const ringsData = useMemo(() => (props.ringsData as unknown[]) ?? [], [props.ringsData]);
  const firmsFiresData = useMemo(
    () => (props.firmsFiresData as unknown[]) ?? [],
    [props.firmsFiresData],
  );
  const labelsData = useMemo(() => (props.labelsData as unknown[]) ?? [], [props.labelsData]);
  const htmlElementsData = useMemo(
    () => (props.htmlElementsData as unknown[]) ?? [],
    [props.htmlElementsData],
  );
  const heatmapsData = useMemo(
    () =>
      (props.heatmapsData as {
        points: { lat: number; lng: number; weight: number }[];
        tier: string;
        bandwidth?: number;
        colorSaturation?: number;
      }[]) ?? [],
    [props.heatmapsData],
  );

  const emptyUkraineFc = useMemo<GeoJSON.FeatureCollection>(
    () => ({ type: "FeatureCollection", features: [] }),
    [],
  );
  const ukraineMacroGeoJson = useMemo(() => {
    const raw = props.ukraineMacroGeoJson as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.ukraineMacroGeoJson]);
  const ukraineMicroGeoJson = useMemo(() => {
    const raw = props.ukraineMicroGeoJson as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.ukraineMicroGeoJson]);
  const axisHubCountriesGeoJson = useMemo(() => {
    const raw = props.axisHubCountriesGeoJson as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.axisHubCountriesGeoJson]);
  const axisSatelliteCountriesGeoJson = useMemo(() => {
    const raw = props.axisSatelliteCountriesGeoJson as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.axisSatelliteCountriesGeoJson]);
  const alliedBlocCountriesGeoJson = useMemo(() => {
    const raw = props.alliedBlocCountriesGeoJson as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.alliedBlocCountriesGeoJson]);
  const swingBlocCountriesGeoJson = useMemo(() => {
    const raw = props.swingBlocCountriesGeoJson as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.swingBlocCountriesGeoJson]);

  /**
   * 진영 면이 붙거나 사라지면 야경 불빛 자리를 다시 맞춘다.
   * 불빛은 마지막 진영 면 위·경로와 마커 아래에 있어야 한다.
   */
  const blocLayerPresence = [
    axisSatelliteCountriesGeoJson.features.length > 0,
    axisHubCountriesGeoJson.features.length > 0,
    alliedBlocCountriesGeoJson.features.length > 0,
    swingBlocCountriesGeoJson.features.length > 0,
  ].join("|");
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map || !showNightSideRef.current) return;
    syncNightSide(map as unknown as BasemapMapLike, true, nightToneForMode(basemapModeRef.current));
  }, [mapLoaded, blocLayerPresence]);

  const interactiveLayerIds = useMemo(() => {
    const fromProps = props.interactiveLayerIds;
    const base =
      Array.isArray(fromProps) && fromProps.length > 0
        ? expandInteractiveLayerIds(fromProps)
        : [...INTERACTIVE_LAYERS];
    if (showIslandChains && !base.includes("island-chains-bases")) {
      base.push("island-chains-bases");
    }
    // 속보 점·불꽃의 눌림 영역(보이지 않는 큰 원). 점 자체는 3~5px라 손가락·마우스로 맞추기 어렵다.
    if (!base.includes("flash-neon-hit")) base.push("flash-neon-hit");
    if (!base.includes("liveua-strikes-hit")) base.push("liveua-strikes-hit");
    // symbol 레이어는 상위(GlobeDashboard) 목록에 안 들어 있다 — 여기서 항상 더한다.
    // (목록이 비지 않으면 expandInteractiveLayerIds(fromProps) 결과만 쓰이므로 빠지면 픽킹이 안 된다)
    for (const symbolLayerId of [
      AIRCRAFT_SYMBOL_LAYER_ID,
      AIS_HEADING_SYMBOL_LAYER_ID,
      AIS_ASPECT_SYMBOL_LAYER_ID,
      GDELT_PIN_LAYER_ID,
    ]) {
      if (!base.includes(symbolLayerId)) base.push(symbolLayerId);
    }
    // 지상 전력 시설 3D 블록 — 클릭 픽킹 대상(getLayer 가드로 저줌에선 비용 0)
    if (!base.includes(GROUND_FACILITY_LAYER_ID)) base.push(GROUND_FACILITY_LAYER_ID);
    // 전략 핵시설 전용 3D 매스(5.5+) — 클릭 픽킹 대상
    if (!base.includes(GROUND_STRATEGIC_NUCLEAR_LAYER_ID)) {
      base.push(GROUND_STRATEGIC_NUCLEAR_LAYER_ID);
    }
    // CRINK 공개 핵심 기지 — 돌출 블록·점·투명 hit 원 모두 클릭 대상(getLayer 가드로 꺼진 레이어는 비용 0)
    for (const crinkLayerId of [
      CRINK_BASE_EXTRUSION_LAYER_ID,
      CRINK_BASE_OUTLINE_LAYER_ID,
      CRINK_BASE_DOT_LAYER_ID,
      CRINK_BASE_HIT_LAYER_ID,
    ]) {
      if (!base.includes(crinkLayerId)) base.push(crinkLayerId);
    }
    return base;
  }, [props.interactiveLayerIds, showIslandChains]);

  const pointLat = asFn<unknown, number>(props.pointLat, () => 0);
  const pointLng = asFn<unknown, number>(props.pointLng, () => 0);
  const pointColor = asFn<unknown, string>(props.pointColor, () => "rgba(148,163,184,0.8)");
  const pointRadius = asFn<unknown, number>(props.pointRadius, () => 0.15);

  const firmsLat = asFn<unknown, number>(props.firmsLat ?? props.pointLat, () => 0);
  const firmsLng = asFn<unknown, number>(props.firmsLng ?? props.pointLng, () => 0);
  const firmsCause = asFn<unknown, string>(props.firmsCause, () => "none");
  const firmsFrp = asFn<unknown, number | null | undefined>(props.firmsFrp, () => null);

  const pathPoints = asFn<unknown, { lat: number; lng: number; alt?: number }[]>(
    props.pathPoints,
    () => [],
  );
  const pathColor = asFn<unknown, string>(props.pathColor, () => "rgba(148,163,184,0.6)");
  const pathStroke = asFn<unknown, number>(props.pathStroke, () => 0.5);
  const pathDashLength = asFn<unknown, number>(props.pathDashLength, () => 0);
  const pathDashGap = asFn<unknown, number>(props.pathDashGap, () => 0);

  const polygonGeoJsonGeometry = asFn<unknown, GeoJSON.Geometry>(
    props.polygonGeoJsonGeometry,
    () => ({ type: "Polygon", coordinates: [] }),
  );
  const polygonCapColor = asFn<unknown, string>(props.polygonCapColor, () => "rgba(0,0,0,0)");
  const polygonStrokeColor = asFn<unknown, string>(props.polygonStrokeColor, () => "rgba(0,0,0,0)");
  const polygonFillOpacity = asFn<unknown, number>(props.polygonFillOpacity, () => 0.72);

  const ringLat = asFn<unknown, number>(props.ringLat, () => 0);
  const ringLng = asFn<unknown, number>(props.ringLng, () => 0);
  const ringColor = asFn<unknown, string>(props.ringColor, () => "rgba(250,204,21,0.45)");
  const ringMaxRadius = asFn<unknown, number>(props.ringMaxRadius, () => 1);

  const labelLat = asFn<unknown, number>(props.labelLat, () => 0);
  const labelLng = asFn<unknown, number>(props.labelLng, () => 0);
  const labelText = asFn<unknown, string>(props.labelText, () => "");
  const labelSize = asFn<unknown, number>(props.labelSize, () => 0.5);
  const labelColor = asFn<unknown, string>(props.labelColor, () => "rgba(226,232,240,0.9)");
  const labelDotRadius = asFn<unknown, number>(props.labelDotRadius, () => 0.08);

  const htmlLat = asFn<unknown, number>(props.htmlLat, () => 0);
  const htmlLng = asFn<unknown, number>(props.htmlLng, () => 0);
  const htmlElement = props.htmlElement as ((item: unknown) => HTMLElement) | undefined;
  const htmlRotation = asFn<unknown, number>(props.htmlRotation, () => 0);
  const htmlRotationAlignment = asFn<unknown, "map" | "viewport" | "auto">(
    props.htmlRotationAlignment,
    () => "viewport",
  );

  /**
   * 위치·회전 접근자는 매 렌더 새 참조(인라인 화살표)라 deps에 넣으면
   * htmlMarkerNodes 메모가 절대 적중하지 않는다. 전부 item만 보는 순수
   * 함수이므로 ref로 최신값을 읽어도 결과가 같다 — accessorsRef와 같은 패턴.
   */
  const htmlAccessorsRef = useRef({
    htmlLat,
    htmlLng,
    htmlRotation,
    htmlRotationAlignment,
  });
  htmlAccessorsRef.current = {
    htmlLat,
    htmlLng,
    htmlRotation,
    htmlRotationAlignment,
  };

  const onPointClick = props.onPointClick as ((item: unknown) => void) | undefined;
  const onPointHover = props.onPointHover as ((item: unknown | null) => void) | undefined;
  const onPathClick = props.onPathClick as ((item: unknown) => void) | undefined;
  const onPathHover = props.onPathHover as ((item: unknown | null) => void) | undefined;
  const onPolygonClick = props.onPolygonClick as ((item: unknown) => void) | undefined;
  const onPolygonHover = props.onPolygonHover as ((item: unknown | null) => void) | undefined;
  const onGlobeClick = props.onGlobeClick as
    | ((coords: { lat: number; lng: number }) => void)
    | undefined;

  /** inline accessor props는 매 렌더 새 참조 → GeoJSON deps에서 제외하고 ref로만 읽음 */
  const accessorsRef = useRef({
    pointLat,
    pointLng,
    pointColor,
    pointRadius,
    firmsLat,
    firmsLng,
    firmsCause,
    firmsFrp,
    pathPoints,
    pathColor,
    pathStroke,
    pathDashLength,
    pathDashGap,
    polygonGeoJsonGeometry,
    polygonCapColor,
    polygonStrokeColor,
    polygonFillOpacity,
    ringLat,
    ringLng,
    ringColor,
    ringMaxRadius,
    labelLat,
    labelLng,
    labelText,
    labelSize,
    labelColor,
    labelDotRadius,
  });
  accessorsRef.current = {
    pointLat,
    pointLng,
    pointColor,
    pointRadius,
    firmsLat,
    firmsLng,
    firmsCause,
    firmsFrp,
    pathPoints,
    pathColor,
    pathStroke,
    pathDashLength,
    pathDashGap,
    polygonGeoJsonGeometry,
    polygonCapColor,
    polygonStrokeColor,
    polygonFillOpacity,
    ringLat,
    ringLng,
    ringColor,
    ringMaxRadius,
    labelLat,
    labelLng,
    labelText,
    labelSize,
    labelColor,
    labelDotRadius,
  };

  const pointsGeoJson = useMemo(() => {
    if (pointsData.length === 0) return EMPTY_POINT_FC;
    // basemapMode: 톤별 pointColor가 accessors에만 있고 data ref는 안 바뀌므로 강제 재빌드
    void basemapMode;
    const a = accessorsRef.current;
    return buildPointsGeoJson(pointsData, {
      lat: a.pointLat,
      lng: a.pointLng,
      color: a.pointColor,
      // 군사기지·공항·항구는 전역에서도 작은 점 — 각반경을 줄여 최소 반지름(2px)에 머물게 한다
      // 인프라 정적 점(정유·LNG·IXP·데이터센터·댐·발전소)은 작은 글로우 코어
      radius: (item) => {
        if (!item || typeof item !== "object") return a.pointRadius(item);
        const kind = String((item as { kind?: string }).kind ?? "");
        if (TINY_DOT_KINDS.has(kind)) return PORT_AIRPORT_ANGULAR_RADIUS;
        if (SMALL_DOT_KINDS.has(kind)) return SMALL_DOT_ANGULAR_RADIUS;
        if (isGlowDotKind(kind)) return GLOW_DOT_ANGULAR_RADIUS;
        return a.pointRadius(item);
      },
      glow: (item) =>
        Boolean(
          item &&
            typeof item === "object" &&
            isGlowDotKind(String((item as { kind?: string }).kind ?? "")),
        ),
      kind: (item) =>
        item && typeof item === "object" && "kind" in item
          ? String((item as { kind?: string }).kind ?? "")
          : undefined,
      // 지구본 위 짧은 이름표 — 시설 점(LNG·정유·데이터센터·IXP·해협 등)의 이름. 그 외 kind는 빈 값
      label: (item) => {
        if (!item || typeof item !== "object") return undefined;
        const rec = item as { kind?: string; name?: string };
        return pointMapLabel(rec.kind, rec.name)?.label;
      },
      labelRank: (item) => {
        if (!item || typeof item !== "object") return undefined;
        const rec = item as { kind?: string; name?: string };
        return pointMapLabel(rec.kind, rec.name)?.rank;
      },
      icon: (item) => {
        const kind =
          item && typeof item === "object" && "kind" in item
            ? String((item as { kind?: string }).kind ?? "")
            : "";
        if (isGemFacilityKind(kind)) return gemFacilityIconId(kind);
        if (kind === "military-base" && militaryBaseForceId(item as { meta?: Record<string, string | number | null> | null }) === "us") {
          return US_MILITARY_BASE_FLAG_ICON_ID;
        }
        return undefined;
      },
    });
  }, [pointsData, basemapMode]);

  const pathsGeoJson = useMemo(() => {
    if (deferredPathsData.length === 0) return EMPTY_PATH_FC;
    void basemapMode;
    const a = accessorsRef.current;
    return buildPathsGeoJson(deferredPathsData, {
      points: a.pathPoints,
      color: a.pathColor,
      stroke: a.pathStroke,
      // 상업 해상 항로(shipping-lane · maritime-route)만 실선 리본(maritime-flow).
      // 전략 회랑·축 관계의 해상 leg는 corridor-sea / 점선으로 분리 — 항로와 육상협력 혼동 금지.
      dashLength: (item) => {
        const kind =
          item && typeof item === "object" && "kind" in item
            ? String((item as { kind?: string }).kind ?? "")
            : undefined;
        if (kind === "maritime-route" || kind === "shipping-lane") return 0;
        return a.pathDashLength(item);
      },
      pathStyle: (item) => {
        const kind =
          item && typeof item === "object" && "kind" in item
            ? String((item as { kind?: string }).kind ?? "")
            : undefined;
        if (kind === "maritime-route" || kind === "shipping-lane") {
          return "maritime-flow";
        }
        return "";
      },
      dashGap: a.pathDashGap,
      kind: (item) =>
        item && typeof item === "object" && "kind" in item
          ? String((item as { kind?: string }).kind ?? "")
          : undefined,
      // 지구본 위 짧은 이름표 — 해저케이블·파이프라인·항로·전략 회랑의 이름(겹치면 라벨 레이어가 고른다)
      label: (item) => {
        if (!item || typeof item !== "object") return undefined;
        const rec = item as { kind?: string; name?: string };
        return pathMapLabel(rec.kind, rec.name)?.label;
      },
      labelRank: (item) => {
        if (!item || typeof item !== "object") return undefined;
        const rec = item as { kind?: string; name?: string };
        return pathMapLabel(rec.kind, rec.name)?.rank;
      },
      // CRINK 인프라 세부 카테고리(power/pipeline/rail 등) — map-paths-crink-pipeline-* 필터용
      crinkCategory: (item) => {
        const meta =
          item && typeof item === "object" && "meta" in item
            ? (item as { meta?: { crinkCategory?: string } }).meta
            : undefined;
        return typeof meta?.crinkCategory === "string" ? meta.crinkCategory : undefined;
      },
    });
  }, [deferredPathsData, basemapMode]);

  /**
   * CRINK 인프라 중 Point 지오메트리(변전소·발전소 등 — extract.py가 way를
   * centroid Point로 뭉갠 것들)는 buildPathsGeoJson이 `pts.length < 2`라서
   * 통째로 드롭한다(LineString 전용 소스라서). 그대로면 showCrinkInfraPower를
   * 켜도 화면에 아무것도 안 뜬다 — 별도 Point 소스로 건져서 원(circle) 레이어로
   * 그린다. deferredPathsData를 직접 훑되 LineString(≥2점)은 이미 pathsGeoJson이
   * 담당하므로 여기서는 단일점 crink-infra만 골라낸다.
   */
  const crinkPointsGeoJson = useMemo(() => {
    const features: Array<{
      type: "Feature";
      geometry: { type: "Point"; coordinates: [number, number] };
      properties: { crinkCategory: string; color: string; name: string };
    }> = [];
    for (const raw of deferredPathsData) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as {
        kind?: string;
        points?: { lat: number; lng: number }[];
        accentColor?: string;
        name?: string;
        meta?: { crinkCategory?: string };
      };
      if (item.kind !== "crink-infra") continue;
      const pts = item.points;
      if (!pts || pts.length !== 1) continue;
      const category = item.meta?.crinkCategory ?? "";
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [pts[0].lng, pts[0].lat] },
        properties: {
          crinkCategory: category,
          color: item.accentColor ?? "rgba(255, 180, 60, 0.75)",
          name: item.name ?? "",
        },
      });
    }
    return { type: "FeatureCollection" as const, features };
  }, [deferredPathsData]);

  const priorityPathsGeoJson = useMemo(() => {
    void basemapMode;
    if (priorityPathsData.length === 0) {
      return { type: "FeatureCollection" as const, features: [] };
    }
    const a = accessorsRef.current;
    return buildPathsGeoJson(priorityPathsData, {
      points: a.pathPoints,
      color: a.pathColor,
      stroke: a.pathStroke,
      dashLength: a.pathDashLength,
      dashGap: a.pathDashGap,
      kind: (item) =>
        item && typeof item === "object" && "kind" in item
          ? String((item as { kind?: string }).kind ?? "")
          : undefined,
    });
  }, [priorityPathsData, basemapMode]);

  const polygonsGeoJson = useMemo(() => {
    if (polygonsData.length === 0) return EMPTY_POLYGON_FC;
    const a = accessorsRef.current;
    return buildPolygonsGeoJson(polygonsData, {
      geometry: a.polygonGeoJsonGeometry,
      fillColor: a.polygonCapColor,
      strokeColor: a.polygonStrokeColor,
      fillOpacity: a.polygonFillOpacity,
    });
  }, [polygonsData]);

  const ringsGeoJson = useMemo(() => {
    if (ringsData.length === 0) return EMPTY_RING_FC;
    const a = accessorsRef.current;
    return buildRingsGeoJson(ringsData, {
      lat: a.ringLat,
      lng: a.ringLng,
      color: a.ringColor,
      maxRadius: a.ringMaxRadius,
      kind: (item) => (item as { pulseKind?: string }).pulseKind,
    });
  }, [ringsData]);

  const liveuaStrikesData = useMemo(
    () => (props.liveuaStrikesData as LiveuaStrikeMapItem[] | undefined) ?? [],
    [props.liveuaStrikesData],
  );
  /**
   * 발사·표적 지도 모델 — 레이어가 켜졌을 때만 규칙 빌더를 돌린다(0건이면 빈 모델).
   * 「최근 48h」는 가장 최신 사건 기준 48시간만, 「누적」은 불러온 데이터 전체를 쓴다(새 조회 0건).
   */
  const reportedStrikeWindowModel = useMemo(
    () =>
      showReportedStrikeMap
        ? buildReportedStrikeWindowModel(liveuaStrikesData, reportedStrikeWindow)
        : null,
    [showReportedStrikeMap, liveuaStrikesData, reportedStrikeWindow],
  );
  const reportedStrikeModel = reportedStrikeWindowModel?.model ?? null;
  const reportedStrikePresentation = useMemo(
    () =>
      showReportedStrikeMap && reportedStrikeModel
        ? buildStrikeMapPresentation(reportedStrikeModel, {
            window: reportedStrikeWindow,
            recentDropped: reportedStrikeWindowModel?.dropped ?? 0,
          })
        : null,
    [showReportedStrikeMap, reportedStrikeModel, reportedStrikeWindow, reportedStrikeWindowModel],
  );
  /** 카드·마커에서 지점을 고르면 그 자리로 비행 — 유저 입력이 오면 즉시 멈춘다 */
  const flyToReportedStrikePoint = useCallback(
    (lat: number, lng: number, opts?: { zoom?: number; id?: string | null }) => {
      if (opts && "id" in opts) setSelectedReportedStrikeId(opts.id ?? null);
      const map = mapRef.current?.getMap();
      if (!map) return;
      strikeFlightCleanupRef.current?.();
      const reduced = prefersReducedMotion();
      const targetZoom =
        typeof opts?.zoom === "number" && Number.isFinite(opts.zoom)
          ? opts.zoom
          : Math.max(map.getZoom(), 4);
      try {
        map.flyTo({
          center: [lng, lat],
          zoom: targetZoom,
          duration: reduced ? 0 : 1100,
          essential: true,
        });
      } catch {
        return;
      }
      if (reduced) return;
      let cleanup = () => {};
      const onUser = (ev: Event) => {
        const t = ev.target as Element | null;
        if (
          (ev.type === "pointerdown" || ev.type === "touchstart" || ev.type === "keydown") &&
          t &&
          typeof t.closest === "function" &&
          t.closest(
            "[data-reported-strike-panel], [data-reported-strike-marker], [data-reported-strike-header], [data-strike-inset-card], [data-strike-keysites-card]",
          )
        ) {
          return;
        }
        cleanup();
        try {
          map.stop();
        } catch {
          /* 스타일 교체 중이면 무시 */
        }
      };
      cleanup = () => {
        window.removeEventListener("pointerdown", onUser, true);
        window.removeEventListener("wheel", onUser, true);
        window.removeEventListener("touchstart", onUser, true);
        window.removeEventListener("keydown", onUser, true);
        if (strikeFlightCleanupRef.current === cleanup) strikeFlightCleanupRef.current = null;
      };
      strikeFlightCleanupRef.current = cleanup;
      window.addEventListener("pointerdown", onUser, true);
      window.addEventListener("wheel", onUser, { capture: true, passive: true });
      window.addEventListener("touchstart", onUser, { capture: true, passive: true });
      window.addEventListener("keydown", onUser, true);
      window.setTimeout(cleanup, 1400);
    },
    [],
  );
  /** 요약 패널·마커에서 권역을 고르면 그 자리로 비행 */
  const flyToReportedStrikeRegion = useCallback(
    (region: ReportedStrikeRegion) =>
      flyToReportedStrikePoint(region.lat, region.lng, { id: region.id }),
    [flyToReportedStrikePoint],
  );
  /** 밀집 권역 인셋을 누르면 그 묶음 한가운데로 두 단계 가깝게 확대 */
  const focusReportedStrikeInset = useCallback(
    (inset: DenseAreaInset) => {
      const current = mapRef.current?.getMap()?.getZoom?.() ?? 3;
      flyToReportedStrikePoint(inset.center.lat, inset.center.lng, {
        id: inset.seedId,
        zoom: Math.min(9, Math.max(5, Math.round(current + 2))),
      });
    },
    [flyToReportedStrikePoint],
  );
  /** 주요 표적 3줄 중 한 곳을 누르면 그 자리로 비행 */
  const focusReportedStrikeSite = useCallback(
    (row: KeySiteRow) => flyToReportedStrikePoint(row.lat, row.lng, { id: row.id }),
    [flyToReportedStrikePoint],
  );
  useEffect(() => {
    if (!showReportedStrikeMap) {
      strikeFlightCleanupRef.current?.();
      setSelectedReportedStrikeId(null);
    }
  }, [showReportedStrikeMap]);
  useEffect(() => {
    setSelectedReportedStrikeId(null);
  }, [reportedStrikeWindow]);
  useEffect(() => () => strikeFlightCleanupRef.current?.(), []);
  /**
   * 다크 릴리프 — 발사·표적 지도가 켜져 있는 동안만 바탕에 은은한 기복·뚜렷한 국경·조용한 라벨을 얹는다.
   * 끄면 건드렸던 페인트를 그대로 되돌린다. 스타일 교체 뒤에는 레이어가 사라지므로 style.load마다 다시 입힌다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const m = map as unknown as BasemapMapLike;
    const apply = () => {
      applyStrikeDarkRelief(m, showReportedStrikeMap, { ultraLite });
    };
    apply();
    const onStyleLoad = () => {
      invalidateDarkReliefState(m);
      apply();
    };
    map.on("style.load", onStyleLoad);
    // 대기·바다 색 효과(지연 적용)가 덮어쓴 뒤 한 번 더 맞춘다
    const reassert = window.setTimeout(apply, 650);
    return () => {
      window.clearTimeout(reassert);
      map.off("style.load", onStyleLoad);
    };
  }, [mapLoaded, showReportedStrikeMap, basemapMode, mapStyleUrl, ultraLite]);
  useEffect(
    () => () => {
      const map = mapRef.current?.getMap();
      if (map) restoreStrikeDarkRelief(map as unknown as BasemapMapLike);
    },
    [],
  );
  const liveuaStrikesGeoJson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: liveuaStrikesData.map((s, index) => ({
        type: "Feature" as const,
        properties: {
          index,
          kind: s.kind,
          // 항구·정유소·터미널 피격 — 하얀 고리 + 시설 이름 (strikeFacility.ts)
          facility: s.facility ? 1 : 0,
          facilityLabel: s.facilityLabel ?? "",
          // 확인 상태가 옅을수록 흐리게 그린다 (strikeFlameVerdict.ts)
          flameOpacity: FLAME_OPACITY_BY_VERDICT[s.verdict ?? "nodata"],
        },
        geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
      })),
    }),
    [liveuaStrikesData],
  );
  const flashNeonData = useMemo(
    () => (props.flashNeonData as FlashNeonPoint[] | undefined) ?? [],
    [props.flashNeonData],
  );
  const flashNeonGeoJson = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: flashNeonData.map((p, index) => ({
        type: "Feature" as const,
        // feature-state(호버 고리)가 이 id로 점을 찾는다
        id: index,
        properties: { index, color: p.color, fresh: p.fresh, selected: p.selected },
        geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
      })),
    }),
    [flashNeonData],
  );
  const onFlashNeonClick = props.onFlashNeonClick as ((id: string) => void) | undefined;
  const onLiveuaStrikeClick = props.onLiveuaStrikeClick as ((item: LiveuaStrikeMapItem) => void) | undefined;
  const onFlashNeonHover = props.onFlashNeonHover as ((id: string | null) => void) | undefined;
  const onLiveuaStrikeHover = props.onLiveuaStrikeHover as
    | ((item: LiveuaStrikeMapItem | null) => void)
    | undefined;
  const onEventCalloutHover = props.onEventCalloutHover as ((hovering: boolean) => void) | undefined;
  const eventCallout = (props.eventCallout as EventCallout | null | undefined) ?? null;
  const onDismissEventCallout = props.onDismissEventCallout as (() => void) | undefined;
  const onOpenEventCallout = props.onOpenEventCallout as ((id: string) => void) | undefined;
  const uiLang: "ko" | "en" = props.labelLanguage === "en" ? "en" : "ko";
  /** 스타일 콜백(handleLoad·style.load)이 옛 언어를 들지 않도록 최신값을 ref로 읽는다 */
  const uiLangRef = useRef<"ko" | "en">(uiLang);
  uiLangRef.current = uiLang;
  /** 전역 저줌이면 지도 컨테이너가 `data-globe-overview="1"`을 단다 — 콜아웃·별 접기 CSS가 물린다 */
  const overviewAttr = globeOverviewAttrValue(mapZoom);
  /** 화면 언어가 바뀌면 바탕지도 지명 라벨도 그 언어 하나로 다시 칠한다(2026-12-26) */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    applyBasemapPlaceLabelLanguage(map as unknown as BasemapMapLike, uiLang, {
      night: basemapModeRef.current === "intel",
    });
  }, [mapLoaded, uiLang]);

  /* ── 지상 전략 시설 3D · 배선 · OSM 온디맨드 인프라 ──────────────────────────
     줌 5.5+ 일반 모드에서만 무장한다. 저사양(ultraLite)에서는 자료 요청도 하지 않는다. */
  const groundArmed = mapZoom >= GROUND_FACILITY_MIN_ZOOM;
  // 선택한 시설이 있으면 줌 5.5~8.9에서도 그 시설 반경의 배선망을 바로 표시한다
  const groundOsmArmed =
    mapZoom >= GROUND_OSM_INFRA_MIN_ZOOM ||
    (selectedGroundFacilityId != null && mapZoom >= GROUND_FACILITY_MIN_ZOOM);
  const groundInfra = useGroundInfraData({
    enabled: mapLoaded && groundArmed,
    ultraLite,
    zoom: mapZoom,
    center: groundCenter,
    focus: groundFocus,
  });
  const groundAnomalyList = useMemo<EnergyAnomaly[]>(() => {
    const raw = props.energyAnomalies as EnergyAnomaly[] | null | undefined;
    return Array.isArray(raw) ? raw : EMPTY_GROUND_ANOMALIES;
  }, [props.energyAnomalies]);

  /** 군사 목적 전략 핵시설 — 토글 ON일 때만 3D 목록에 더한다 */
  const strategicNuclearFacilities = useMemo<GroundFacility[]>(
    () => (showStrategicNuclearSites ? [...strategicNuclearGroundFacilities()] : []),
    [showStrategicNuclearSites],
  );

  /**
   * 정적 시설 + 뷰포트 비미국 군사기지(정적 목록과 3km 안 중복은 버림) + 전략 핵시설.
   * 전략 핵시설 토글이 ON이면 같은 자리(2.5km 안)의 기존 시설은 걸러 3D 블록이 겹치지 않게 한다.
   */
  const groundFacilitiesAll = useMemo<GroundFacility[]>(() => {
    const base = showStrategicNuclearSites
      ? GROUND_FACILITIES.filter((f) => !isDuplicateOfStrategicNuclearSite(f))
      : GROUND_FACILITIES;
    const dynamic = groundInfra.militaryFacilities;
    const extra = dynamic.filter(
      (d) =>
        !GROUND_FACILITIES.some((s) => haversineKm(s.lat, s.lng, d.lat, d.lng) <= 3) &&
        !(showStrategicNuclearSites && isDuplicateOfStrategicNuclearSite(d)),
    );
    return [...base, ...extra, ...strategicNuclearFacilities];
  }, [groundInfra.militaryFacilities, showStrategicNuclearSites, strategicNuclearFacilities]);

  /** 실제 이상·타격·열점 신호 → 시설별 경고(없으면 맵에 아예 없다) */
  const groundSignals = useMemo(
    () =>
      buildGroundFacilitySignals(groundFacilitiesAll, {
        anomalies: groundAnomalyList,
        strikes: liveuaStrikesData,
        fires: groundInfra.firmsFires,
      }),
    [groundFacilitiesAll, groundAnomalyList, liveuaStrikesData, groundInfra.firmsFires],
  );
  const groundAlertById = useMemo(
    () => groundFacilityAlertLevelMap(groundSignals),
    [groundSignals],
  );
  const groundFacilityFc = useMemo(
    () => buildGroundFacilityFeatureCollection(groundFacilitiesAll, groundAlertById),
    [groundFacilitiesAll, groundAlertById],
  );

  /** 배선 후보 = 지금 로드된 파이프라인·전력망(지연 경로 + GEM 뷰포트 + OSM 온디맨드) */
  const groundWiringPaths = useMemo<TransportPath[]>(() => {
    const seen = new Set<string>();
    const out: TransportPath[] = [];
    for (const raw of deferredPathsData) {
      const p = raw as TransportPath;
      if (!p || typeof p !== "object" || typeof p.id !== "string") continue;
      if (!isWiringPath(p) || seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
    for (const p of groundInfra.pipelinePaths) {
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
    for (const p of groundInfra.submarineCablePaths) {
      if (!p || seen.has(p.id)) continue;
      if (!isWiringPath(p)) continue;
      seen.add(p.id);
      out.push(p);
    }
    for (const line of groundInfra.osmLines) {
      const p = osmInfraLineToTransportPath(line);
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
    }
    return out;
  }, [deferredPathsData, groundInfra.pipelinePaths, groundInfra.submarineCablePaths, groundInfra.osmLines]);

  const groundAmbientWiringFc = useMemo<FeatureCollection<LineString>>(
    () =>
      groundArmed && !ultraLite && groundWiringPaths.length > 0
        ? buildAttachedWiringFeatureCollection(
            groundFacilitiesAll,
            groundWiringPaths,
            groundAlertById,
          )
        : EMPTY_GROUND_LINE_FC,
    [groundArmed, ultraLite, groundFacilitiesAll, groundWiringPaths, groundAlertById],
  );

  const selectedGroundFacility = useMemo<GroundFacility | null>(
    () =>
      selectedGroundFacilityId
        ? groundFacilitiesAll.find((f) => f.id === selectedGroundFacilityId) ?? null
        : null,
    [selectedGroundFacilityId, groundFacilitiesAll],
  );
  /** 동적 군사기지가 뷰 밖으로 나갔으면 선택을 풀어 준다 */
  useEffect(() => {
    if (selectedGroundFacilityId && !selectedGroundFacility) {
      setSelectedGroundFacilityId(null);
    }
  }, [selectedGroundFacilityId, selectedGroundFacility]);
  /** 선택이 바뀌면 그 시설 좌표를 조회 초점으로 올린다(다음 렌더에 훅이 시설 반경을 조회) */
  useEffect(() => {
    if (!selectedGroundFacility) {
      setGroundFocus((prev) => (prev ? null : prev));
      return;
    }
    const lat = selectedGroundFacility.lat;
    const lng = selectedGroundFacility.lng;
    setGroundFocus((prev) => (prev && prev.lat === lat && prev.lng === lng ? prev : { lat, lng }));
  }, [selectedGroundFacility]);
  const selectedGroundSignal = selectedGroundFacility
    ? groundFacilitySignalFor(groundSignals, selectedGroundFacility.id)
    : null;
  const selectedGroundAlert = selectedGroundFacility
    ? groundAlertById.get(selectedGroundFacility.id) ?? null
    : null;
  const selectedGroundWiring = useMemo(
    () =>
      selectedGroundFacility
        ? matchFacilityWiringPaths(selectedGroundFacility, groundWiringPaths)
        : [],
    [selectedGroundFacility, groundWiringPaths],
  );
  const selectedGroundWiringMatches = useMemo(
    () => selectedGroundWiring.map((x) => x.match),
    [selectedGroundWiring],
  );
  const groundHighlightWiringFc = useMemo<FeatureCollection<LineString>>(
    () =>
      selectedGroundFacility && selectedGroundWiring.length > 0
        ? buildHighlightWiringFeatureCollection(selectedGroundWiring, selectedGroundAlert)
        : EMPTY_GROUND_LINE_FC,
    [selectedGroundFacility, selectedGroundWiring, selectedGroundAlert],
  );

  const groundOsmLinesFc = useMemo<FeatureCollection<LineString>>(() => {
    if (groundInfra.osmLines.length === 0) return EMPTY_GROUND_LINE_FC;
    return {
      type: "FeatureCollection",
      features: groundInfra.osmLines.map((l) => ({
        type: "Feature" as const,
        properties: {
          id: l.id,
          kind: l.kind,
          axis: l.axis,
          name: l.name ?? "",
          voltage: l.voltage ?? 0,
          substance: l.substance ?? "",
        },
        geometry: {
          type: "LineString" as const,
          coordinates: l.points.map((p) => [p.lng, p.lat] as [number, number]),
        },
      })),
    };
  }, [groundInfra.osmLines]);
  const groundOsmSubstationsFc = useMemo<FeatureCollection<Point>>(() => {
    if (groundInfra.osmSubstations.length === 0) return EMPTY_GROUND_POINT_FC;
    return {
      type: "FeatureCollection",
      features: groundInfra.osmSubstations.map((s) => ({
        type: "Feature" as const,
        properties: { id: s.id, name: s.name ?? "", voltage: s.voltage ?? 0 },
        geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
      })),
    };
  }, [groundInfra.osmSubstations]);
  const groundOsmTelecomSitesFc = useMemo<FeatureCollection<Point>>(() => {
    if (groundInfra.osmTelecomSites.length === 0) return EMPTY_GROUND_POINT_FC;
    return {
      type: "FeatureCollection",
      features: groundInfra.osmTelecomSites.map((s) => ({
        type: "Feature" as const,
        properties: { id: s.id, kind: s.kind, name: s.name ?? "" },
        geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
      })),
    };
  }, [groundInfra.osmTelecomSites]);

  const firmsGeoJson = useMemo(() => {
    if (firmsFiresData.length === 0) return EMPTY_FIRMS_FC;
    const a = accessorsRef.current;
    return buildFirmsFiresGeoJson(firmsFiresData, {
      lat: a.firmsLat,
      lng: a.firmsLng,
      cause: a.firmsCause,
      frp: a.firmsFrp,
      iconId: (item) => firmsFireIconId(a.firmsCause(item)),
    });
  }, [firmsFiresData]);

  const labelsGeoJson = useMemo(() => {
    // basemapMode: 지형(밝은) 전환 시 글자색을 어두운 팔레트로 다시 bake
    void basemapMode;
    const a = accessorsRef.current;
    return buildLabelsGeoJson(labelsData, {
      lat: a.labelLat,
      lng: a.labelLng,
      text: a.labelText,
      size: a.labelSize,
      color: a.labelColor,
      dotRadius: a.labelDotRadius,
    });
  }, [labelsData, basemapMode]);

  const heatmapCollections = useMemo(() => buildHeatmapGeoJson(heatmapsData), [heatmapsData]);

  /**
   * 항공기 symbol 레이어 데이터. 상위(useGlobeMapGlobeProps)에서 이미
   * FeatureCollection으로 만들어 넘겨준다 — 여기서 다시 빌드하지 않는다.
   */
  const aircraftSymbolsGeoJson = useMemo(() => {
    const raw = props.aircraftSymbolsData as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.aircraftSymbolsData]);

  /** properties.index → 원본 항공기 (클릭/호버 복원용) */
  const aircraftSymbolsItems = useMemo(
    () => (props.aircraftSymbolsItems as unknown[]) ?? [],
    [props.aircraftSymbolsItems],
  );
  const aircraftSymbolsIsCivil = useMemo(
    () => (props.aircraftSymbolsIsCivil as boolean[]) ?? [],
    [props.aircraftSymbolsIsCivil],
  );
  const onAircraftClick = props.onAircraftClick as
    | ((item: unknown, isCivil: boolean) => void)
    | undefined;
  const onAircraftHover = props.onAircraftHover as
    | ((item: unknown | null) => void)
    | undefined;

  /**
   * GDELT 위치 핀 symbol 레이어 — 전에는 HTML `<Marker>`였다. 상위에서 미리 구운
   * FeatureCollection을 그대로 쓴다. 비면 상수를 돌려줘 메모 입력 참조를 고정한다.
   */
  const gdeltPinSymbolsGeoJson = useMemo(() => {
    const raw = props.gdeltPinSymbolsData as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.gdeltPinSymbolsData]);
  const viinaEventDotsGeoJson = useMemo(() => {
    const raw = props.viinaEventDotsData as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.viinaEventDotsData]);
  /**
   * 급유기·VIP 집결 기체의 궤적·라벨. 상위에서 이미 구운 FeatureCollection을 그대로 쓴다.
   * 집결이 없으면 빈 FeatureCollection이라 소스·레이어를 그리지 않는다.
   */
  const tankerSurgeTrailsGeoJson = useMemo(() => {
    const raw = props.tankerSurgeTrailsData as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.tankerSurgeTrailsData]);
  /**
   * 군용기·해군 함정 페이드아웃 꼬리선과 대치·근접 관측 지점 — 상위에서 이미 구운 값을 그대로 그린다.
   * 비면 빈 FeatureCollection/빈 배열이라 레이어가 올라가지 않는다.
   */
  const milTrailsGeoJson = useMemo(() => {
    const raw = props.milTrailsData as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.milTrailsData]);
  const milStandoffs = useMemo<readonly MilStandoff[]>(() => {
    const raw = props.milStandoffsData as readonly MilStandoff[] | undefined;
    return Array.isArray(raw) ? raw : EMPTY_MIL_STANDOFFS;
  }, [props.milStandoffsData]);
  /**
   * 충격파 연결선 아크 — 선택된 사건이 있을 때만 상위에서 굽는다.
   * 비면(선택 해제) 빈 FeatureCollection이라 소스·레이어를 그리지 않는다.
   */
  const shockwaveArcsGeoJson = useMemo(() => {
    const raw = props.shockwaveArcsData as GeoJSON.FeatureCollection | undefined;
    return raw?.type === "FeatureCollection" ? raw : emptyUkraineFc;
  }, [emptyUkraineFc, props.shockwaveArcsData]);
  const gdeltPinSymbolsItems = useMemo(
    () => (props.gdeltPinSymbolsItems as unknown[]) ?? EMPTY_GDELT_PIN_ITEMS,
    [props.gdeltPinSymbolsItems],
  );
  const onGdeltPinClick = props.onGdeltPinClick as ((item: unknown) => void) | undefined;
  const onGdeltPinHover = props.onGdeltPinHover as ((item: unknown | null) => void) | undefined;

  /**
   * 선박(AIS) symbol 레이어 — 항공기와 같은 symbol 레이어다. 모든 AIS 표지가
   * 카메라 방위가 아니라 배의 침로만큼 `icon-rotate`로 돌므로(수상전투함은 B안
   * 전술 화살표형) 방위 의존 값(aisSymbolBearing)은 0으로 고정된다.
   */
  // 상위가 같은 선박 목록을 새 배열로 다시 넘겨도 symbol 모델을 다시 굽지 않게 여기서 참조를 고정한다
  const aisSymbolVessels = useStableArray(
    (props.aisSymbolVessels as AisSymbolInput[] | undefined) ?? EMPTY_AIS_VESSELS,
  );
  const aisSymbolSelectedMmsi =
    typeof props.aisSymbolSelectedMmsi === "string" ? props.aisSymbolSelectedMmsi : null;
  /**
   * AIS 레이어가 꺼져 있어도(showAis OFF → 표시 선박 0척) 방위 의존 값은 0이다 —
   * 빈 상태는 모듈 상수 EMPTY_AIS_SYMBOL_MODEL을 그대로 돌려준다.
   */
  const aisSymbolBearing = aisSymbolBearingFor(aisSymbolVessels, mapBearingDeg);
  const aisSymbolModel = useMemo(
    () =>
      aisSymbolVessels.length === 0
        ? EMPTY_AIS_SYMBOL_MODEL
        : buildAisSymbolModel(aisSymbolVessels, aisSymbolBearing, {
            selectedMmsi: aisSymbolSelectedMmsi,
          }),
    [aisSymbolVessels, aisSymbolBearing, aisSymbolSelectedMmsi],
  );

  /**
   * 팔란티어 2·3단계 — 선박(AIS)·항공기(ADS-B) Dead-Reckoning 1초 위치 보간 + 꼬리선·속도 벡터.
   * 실제 수신 좌표·속도·침로·시각만으로 외삽하며(최대 10분·속도 클램프), ultraLite ·
   * prefers-reduced-motion · 숨은 탭에서는 스스로 멈춘다(useDeadReckonedPositions).
   */
  const drLayers = useMemo(
    () => [
      {
        sourceId: AIS_HEADING_SYMBOL_SOURCE_ID,
        data: aisSymbolModel.headingGeojson,
        tracks: aisSymbolModel.items,
        kind: "vessel" as const,
      },
      {
        sourceId: AIS_ASPECT_SYMBOL_SOURCE_ID,
        data: aisSymbolModel.aspectGeojson,
        tracks: aisSymbolModel.items,
        kind: "vessel" as const,
      },
      {
        sourceId: AIRCRAFT_SYMBOL_SOURCE_ID,
        data: aircraftSymbolsGeoJson,
        tracks: aircraftSymbolsItems,
        kind: "aircraft" as const,
      },
    ],
    [aisSymbolModel, aircraftSymbolsGeoJson, aircraftSymbolsItems],
  );
  useDeadReckonedPositions({ mapRef, mapLoaded, layers: drLayers });
  /**
   * 진단용 — 브라우저 콘솔에서 `__aisDebug()` 로 선박이 어느 단계에서 비는지 본다.
   * (받은 선박 수 → 지도에 올린 점 수 → 아이콘 등록 → 실제 그려진 점 수). 호출할 때만 계산한다.
   */
  const aisDebugRef = useRef<() => unknown>(() => null);
  aisDebugRef.current = () => {
    const map = mapRef.current?.getMap();
    const out: Record<string, unknown> = {
      vesselsIn: aisSymbolVessels.length,
      headingFeatures: aisSymbolModel.headingGeojson.features.length,
      aspectFeatures: aisSymbolModel.aspectGeojson.features.length,
      mapLoaded,
    };
    if (!map) return { ...out, map: "none" };
    try {
      const style = map.getStyle();
      const layers = style?.layers?.filter((l: { id: string }) => /ais/i.test(l.id)).map((l: { id: string }) => l.id) ?? [];
      const icons = [
        ...new Set(
          [...aisSymbolModel.headingGeojson.features, ...aisSymbolModel.aspectGeojson.features].map(
            (f) => String((f.properties as { icon?: string } | null)?.icon),
          ),
        ),
      ];
      out.zoom = Number(map.getZoom().toFixed(2));
      out.styleLoaded = map.isStyleLoaded();
      out.layers = layers;
      out.iconsUsed = icons.length;
      out.iconsMissing = icons.filter((id) => !map.hasImage(id));
      out.rendered = layers.length ? map.queryRenderedFeatures({ layers }).length : 0;
      out.layerVisibility = layers.map((id: string) => map.getLayoutProperty(id, "visibility") ?? "visible");
    } catch (error) {
      out.error = String(error);
    }
    return out;
  };
  useEffect(() => {
    if (typeof window === "undefined") return;
    (window as unknown as { __aisDebug?: () => unknown }).__aisDebug = () => aisDebugRef.current();
    return () => {
      delete (window as unknown as { __aisDebug?: () => unknown }).__aisDebug;
    };
  }, []);
  const onAisSymbolClick = props.onAisSymbolClick as ((item: unknown) => void) | undefined;
  const onAisSymbolHover = props.onAisSymbolHover as
    | ((item: unknown | null) => void)
    | undefined;

  /**
   * pointOfView(jumpTo) → onMove → notifyChange 동기 재진입을 막는다.
   * 재진입 시 고도 클램프가 change 리스너를 중첩 호출해 React #185를 냈다.
   */
  const notifyDepthRef = useRef(0);
  const notifyChange = useCallback(() => {
    if (notifyDepthRef.current > 0) return;
    notifyDepthRef.current = 1;
    try {
      changeListenersRef.current.forEach((listener) => listener());
    } finally {
      notifyDepthRef.current = 0;
    }
  }, []);

  const publishZoom = useCallback((zoom: number, force = false) => {
    mapZoomRef.current = zoom;
    const now = performance.now();
    const ZOOM_PUBLISH_MS = 150;
    if (!force && now - lastZoomPublishAtRef.current < ZOOM_PUBLISH_MS) {
      if (pendingZoomPublishRef.current == null) {
        pendingZoomPublishRef.current = window.setTimeout(() => {
          pendingZoomPublishRef.current = null;
          lastZoomPublishAtRef.current = performance.now();
          setMapZoom(mapZoomRef.current);
        }, ZOOM_PUBLISH_MS);
      }
      return;
    }
    if (pendingZoomPublishRef.current != null) {
      window.clearTimeout(pendingZoomPublishRef.current);
      pendingZoomPublishRef.current = null;
    }
    lastZoomPublishAtRef.current = now;
    setMapZoom(zoom);
  }, []);

  /**
   * 지도 이동 중 <html>에 `map-moving`을 걸어 무한 pulse 애니메이션을 잠시
   * 멈추고 패널 배경을 불투명하게 올린다 (globals.css 하단 P-perf 블록).
   * 토글은 드래그당 2회(시작/종료)뿐이라 스타일 재계산 비용은 무시할 만하다.
   */
  const movingClassRef = useRef(false);
  const setMovingClass = useCallback((moving: boolean) => {
    if (typeof document === "undefined") return;
    if (movingClassRef.current === moving) return;
    movingClassRef.current = moving;
    document.documentElement.classList.toggle("map-moving", moving);
  }, []);

  const handleMove = useCallback(
    (event: { viewState: { zoom: number; bearing?: number } }) => {
      setMovingClass(true);
      mapZoomRef.current = event.viewState.zoom;
      const rawBearing = event.viewState.bearing ?? mapRef.current?.getMap()?.getBearing() ?? 0;
      const quantized =
        Math.round((((rawBearing % 360) + 360) % 360) / 5) * 5;
      if (quantized !== mapBearingRef.current) {
        mapBearingRef.current = quantized;
        setMapBearingDeg(quantized);
      }
      movingRef.current = true;
      if (moveIdleTimerRef.current != null) {
        window.clearTimeout(moveIdleTimerRef.current);
      }
      // Sizes track via MapLibre zoom expressions (no GeoJSON rebuild on zoom).
      // publishZoom on idle keeps mapZoomRef / listeners in sync; notify runs every frame (no setState).
      moveIdleTimerRef.current = window.setTimeout(() => {
        movingRef.current = false;
        setMovingClass(false);
        publishZoom(mapZoomRef.current, true);
      }, 420);
      notifyChange();
    },
    [notifyChange, publishZoom, setMovingClass],
  );

  useEffect(() => {
    return () => {
      if (pendingZoomPublishRef.current != null) {
        window.clearTimeout(pendingZoomPublishRef.current);
      }
      if (moveIdleTimerRef.current != null) {
        window.clearTimeout(moveIdleTimerRef.current);
      }
      // 언마운트 시 클래스가 <html>에 남으면 다른 화면에서 패널 배경이 불투명하게 남는다
      if (typeof document !== "undefined") {
        document.documentElement.classList.remove("map-moving");
      }
    };
  }, []);

  const emitGlobeReady = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    onGlobeReadyRef.current?.();
    notifyChange();
  }, [notifyChange]);

  /**
   * P0-2: WebGL 컨텍스트 유실 복구.
   *
   * 모바일에서 탭 전환·메모리 압박이 오면 브라우저가 GPU 컨텍스트를 회수한다.
   * 지금까지는 아무 처리가 없어 지도가 **검은 화면으로 영구 고착**됐다 —
   * 사용자에게 남은 선택지는 새로고침뿐이었고, 그마저도 안내가 없었다.
   *
   * `preventDefault()`가 핵심이다. 이걸 호출하지 않으면 브라우저는
   * `webglcontextrestored`를 아예 발화시키지 않아 자동 복구 자체가 불가능해진다.
   */
  const handleContextRetry = useCallback(() => {
    // 쓰던 지구본 중이면 다시 열어도 랜딩으로 튕기지 않는다(2026-12-20).
    reloadPreservingGlobeSession();
  }, []);

  /**
   * 새 속보 고리 — 새로 들어온 최근 속보의 자리에 고리가 한 번 퍼진다(규칙은 lib/newItemPing).
   * 알림일 뿐 판정이 아니다. 숨김 탭·모션 줄이기에선 울리지 않고, 쌓인 대기는 버린다.
   * 새 위성 열점(FIRMS)도 같은 규칙으로 울리되, 고리가 짧고 작다.
   */
  const pingTrackerRef = useRef(createPingTracker());
  const heatPingTrackerRef = useRef(createPingTracker({ maxNewPerBatch: PING_BATCH_MAX }));
  /**
   * 열점 좌표는 접근자로 읽는다. 접근자는 부모 렌더마다 새 함수일 수 있어 effect 의존성에
   * 넣으면 매 렌더 다시 돌므로, 최신 값만 ref에 담아 두고 목록이 바뀔 때만 센다.
   */
  const firmsAccessorsRef = useRef({ lat: firmsLat, lng: firmsLng, have: false });
  firmsAccessorsRef.current = {
    lat: firmsLat,
    lng: firmsLng,
    have: Boolean(props.firmsLat && props.firmsLng),
  };
  useEffect(() => {
    pingTrackerRef.current.ingest(flashNeonData);
    wakePulses();
  }, [flashNeonData, wakePulses]);
  /**
   * 열점은 화면을 옮길 때 통째로 새로 받는다. 그때는 도착이 아니므로 울리지 않는다
   * (`maxNewPerBatch`가 그 선을 긋는다). 지도에 처음 깔릴 때도 기준선이라 조용하다.
   */
  useEffect(() => {
    const accessors = firmsAccessorsRef.current;
    // 접근자를 못 받았으면 좌표를 지어내지 않는다(기본값 0,0) — 울리지 않는 편이 맞다
    if (!accessors.have) return;
    const points: PingPoint[] = [];
    for (const fire of firmsFiresData) {
      const row = fire as { id?: string };
      if (typeof row.id !== "string") continue;
      const lat = accessors.lat(fire);
      const lng = accessors.lng(fire);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      points.push({ id: `heat-${row.id}`, lat, lng, color: PING_HEAT_COLOR, fresh: 1, kind: "heat" });
    }
    heatPingTrackerRef.current.ingest(points);
    wakePulses();
  }, [firmsFiresData, wakePulses]);
  useEffect(() => {
    if (!mapLoaded || prefersReducedMotion()) return;
    const scheduler = pulseSchedulerRef.current;
    if (!scheduler) return;
    const tracker = pingTrackerRef.current;
    const heatTracker = heatPingTrackerRef.current;
    let active: { point: PingPoint; start: number }[] = [];
    let drawn = false;
    const empty = { type: "FeatureCollection" as const, features: [] as GeoJSON.Feature[] };
    const hasPending = () => tracker.pending() > 0 || heatTracker.pending() > 0;
    const tick = (now: number): boolean => {
      if (document.hidden) {
        tracker.clear();
        heatTracker.clear();
        active = [];
        return false;
      }
      const map = mapRef.current?.getMap();
      if (!map) return hasPending() || active.length > 0;
      const due = tracker.take(now);
      if (due) active.push({ point: due, start: now });
      const heatDue = heatTracker.take(now);
      if (heatDue) active.push({ point: heatDue, start: now });
      active = active.filter((a) => ringFrame(now - a.start, a.point.kind) !== null);
      if (active.length === 0 && !drawn) return hasPending();
      try {
        if (!map.getSource(PING_SOURCE)) map.addSource(PING_SOURCE, { type: "geojson", data: empty });
        if (!map.getLayer(PING_LAYER)) {
          map.addLayer({
            id: PING_LAYER,
            type: "circle",
            source: PING_SOURCE,
            paint: {
              "circle-radius": ["get", "r"],
              "circle-color": "rgba(0,0,0,0)",
              "circle-stroke-width": 2,
              "circle-stroke-color": ["get", "color"],
              "circle-stroke-opacity": ["get", "o"],
              "circle-pitch-alignment": "viewport",
            },
          });
        }
        const features = active.flatMap((a) => {
          const frame = ringFrame(now - a.start, a.point.kind);
          if (!frame) return [];
          return [
            {
              type: "Feature" as const,
              properties: { r: frame.radius, o: frame.opacity, color: a.point.color },
              geometry: { type: "Point" as const, coordinates: [a.point.lng, a.point.lat] },
            },
          ];
        });
        // 이미 빈 FeatureCollection을 보냈다면 빈 값을 또 보내지 않는다
        if (features.length > 0 || drawn) {
          (map.getSource(PING_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(features.length > 0 ? { type: "FeatureCollection", features } : empty);
          drawn = features.length > 0;
        }
      } catch {
        /* 스타일이 바뀌는 중 — 다음 틱에 다시 */
      }
      return active.length > 0 || hasPending();
    };
    return scheduler.add(tick);
  }, [mapLoaded]);

  /**
   * 새 속보 이중 고리 — 새 속보가 닿은 자리에서 안쪽 고리가 빠르게, 바깥 고리가 반 박자 늦게 퍼진다
   * (프레임 계산은 lib/shockwave). 지도에 이미 찍힌 점 곁의 작은 고리(newItemPing)와 달리,
   * 지도를 다른 곳에 두고 보고 있어도 눈에 걸린다.
   *
   * 부르는 쪽은 lib/flashAlert의 배너다 — 도착 감시(arrivalWatch)가 "이미 있던 것"을 거른 뒤에만
   * 배너를 세우므로, 첫 화면·화면을 옮긴 뒤 통째로 새로 받은 목록에서는 울리지 않는다.
   */
  const shockwavesRef = useRef<{ lat: number; lng: number; start: number }[]>([]);
  const lastShockwaveIdRef = useRef<string | null>(null);
  useEffect(
    () =>
      subscribeFlashAlert(() => {
        const banner = getFlashAlertState().banner;
        if (!banner || banner.kind !== "breaking") return;
        if (banner.id === lastShockwaveIdRef.current) return;
        if (banner.lat == null || banner.lng == null) return;
        lastShockwaveIdRef.current = banner.id;
        const waves = shockwavesRef.current;
        // start -1 = 아직 지도에 못 그렸다. 첫 프레임에서 기준 시각을 잡는다
        waves.push({ lat: banner.lat, lng: banner.lng, start: -1 });
        if (waves.length > 3) waves.shift();
        wakePulses();
      }),
    [wakePulses],
  );
  useEffect(() => {
    // 모션 줄이기면 고리를 아예 그리지 않는다 — 지도가 어지러워지는 연출이다
    if (!mapLoaded || prefersReducedMotion()) return;
    const scheduler = pulseSchedulerRef.current;
    if (!scheduler) return;
    let drawn = false;
    const empty = { type: "FeatureCollection" as const, features: [] as GeoJSON.Feature[] };
    const tick = (now: number): boolean => {
      if (document.hidden) return false;
      const waves = shockwavesRef.current;
      if (waves.length === 0 && !drawn) return false;
      const map = mapRef.current?.getMap();
      if (!map) return waves.length > 0 || drawn;
      const features: GeoJSON.Feature[] = [];
      for (const wave of waves) {
        if (wave.start < 0) wave.start = now;
        for (const ring of shockwaveFrames(now - wave.start)) {
          features.push({
            type: "Feature",
            properties: { r: ring.r, o: ring.o, w: ring.w, color: ring.color },
            geometry: { type: "Point", coordinates: [wave.lng, wave.lat] },
          });
        }
      }
      shockwavesRef.current = waves.filter(
        (wave) => wave.start >= 0 && now - wave.start < SHOCKWAVE_LIFE_MS,
      );
      try {
        if (!map.getSource(SHOCKWAVE_SOURCE)) {
          map.addSource(SHOCKWAVE_SOURCE, { type: "geojson", data: empty });
        }
        if (!map.getLayer(SHOCKWAVE_LAYER)) {
          map.addLayer({
            id: SHOCKWAVE_LAYER,
            type: "circle",
            source: SHOCKWAVE_SOURCE,
            paint: {
              "circle-radius": ["get", "r"],
              "circle-color": "rgba(0,0,0,0)",
              "circle-stroke-width": ["get", "w"],
              "circle-stroke-color": ["get", "color"],
              "circle-stroke-opacity": ["get", "o"],
              "circle-pitch-alignment": "viewport",
            },
          });
        }
        // 이미 빈 FeatureCollection을 보냈다면 빈 값을 또 보내지 않는다
        if (features.length > 0 || drawn) {
          (map.getSource(SHOCKWAVE_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(
            features.length > 0 ? { type: "FeatureCollection", features } : empty,
          );
          drawn = features.length > 0;
        }
      } catch {
        /* 스타일이 바뀌는 중 — 다음 틱에 다시 */
      }
      return shockwavesRef.current.length > 0;
    };
    return scheduler.add(tick);
  }, [mapLoaded]);

  /**
   * 군 작전·교전지역 마커 — 군 공식 문서(`/api/official-docs`)의 제목·요약에 명시된 지명을
   * 검증된 지명 사전 좌표로 옮긴 자리다(좌표를 지어내지 않는다). 마커를 누르면 그 자리로 flyTo.
   * 저사양(ultraLite)·모션 줄이기에서도 정적 마커는 남긴다.
   */
  const officialDocsForOps = usePolledOfficialDocs();
  const commandOps = useMemo(() => militaryOpMarkersOf(officialDocsForOps), [officialDocsForOps]);
  const commandOpsRef = useRef(commandOps);
  commandOpsRef.current = commandOps;
  const seenCommandOpDocsRef = useRef<Set<string>>(new Set());
  const commandOpWavesRef = useRef<{ lat: number; lng: number; start: number }[]>([]);

  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    type Geo = { type: "FeatureCollection"; features: GeoJSON.Feature[] };
    const empty: Geo = { type: "FeatureCollection", features: [] };
    const features: GeoJSON.Feature[] = commandOps.map((op) => ({
      type: "Feature",
      properties: { docId: op.docId, lat: op.lat, lng: op.lng, title: op.title, placeId: op.placeId },
      geometry: { type: "Point", coordinates: [op.lng, op.lat] },
    }));
    try {
      if (!map.getSource(OFFICIAL_OP_POINT_SOURCE)) map.addSource(OFFICIAL_OP_POINT_SOURCE, { type: "geojson", data: empty });
      if (!map.getLayer(OFFICIAL_OP_POINT_GLOW_LAYER)) {
        map.addLayer({
          id: OFFICIAL_OP_POINT_GLOW_LAYER,
          type: "circle",
          source: OFFICIAL_OP_POINT_SOURCE,
          paint: {
            "circle-radius": 11,
            "circle-color": "#dc2626",
            "circle-opacity": 0.28,
            "circle-pitch-alignment": "viewport",
          },
        });
      }
      if (!map.getLayer(OFFICIAL_OP_POINT_LAYER)) {
        map.addLayer({
          id: OFFICIAL_OP_POINT_LAYER,
          type: "circle",
          source: OFFICIAL_OP_POINT_SOURCE,
          paint: {
            "circle-radius": 5.5,
            "circle-color": "#dc2626",
            "circle-stroke-width": 1.6,
            "circle-stroke-color": "#fef2f2",
            "circle-opacity": 0.95,
            "circle-pitch-alignment": "viewport",
          },
        });
      }
      (map.getSource(OFFICIAL_OP_POINT_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(
        features.length > 0 ? { type: "FeatureCollection", features } : empty,
      );
    } catch {
      /* 스타일이 바뀌는 중 — 다음 효과에서 다시 */
    }
    const onClick = (ev: import("maplibre-gl").MapLayerMouseEvent) => {
      const feature = ev.features?.[0];
      const geom = feature?.geometry;
      if (!geom || geom.type !== "Point") return;
      const [lng, lat] = geom.coordinates as [number, number];
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      map.flyTo({
        center: [lng, lat],
        zoom: Math.max(map.getZoom(), 3.4),
        duration: prefersReducedMotion() ? 0 : 1200,
        essential: true,
      });
      if (!ultraLiteRef.current && !prefersReducedMotion()) {
        commandOpWavesRef.current.push({ lat, lng, start: -1 });
        if (commandOpWavesRef.current.length > 4) commandOpWavesRef.current.shift();
        wakePulses();
      }
    };
    const onEnter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("click", OFFICIAL_OP_POINT_LAYER, onClick as never);
    map.on("mouseenter", OFFICIAL_OP_POINT_LAYER, onEnter as never);
    map.on("mouseleave", OFFICIAL_OP_POINT_LAYER, onLeave as never);
    return () => {
      try {
        map.off("click", OFFICIAL_OP_POINT_LAYER, onClick as never);
        map.off("mouseenter", OFFICIAL_OP_POINT_LAYER, onEnter as never);
        map.off("mouseleave", OFFICIAL_OP_POINT_LAYER, onLeave as never);
      } catch {
        /* 지도가 이미 치워졌을 때 */
      }
    };
  }, [mapLoaded, commandOps, wakePulses]);

  /** 새로 들어온 최근(48시간) 군 문서와, 문서의 "지구본에서 보기"(flyTo 요청)마다 적색 파동을 울린다 */
  useEffect(() => {
    const seen = seenCommandOpDocsRef.current;
    const freshCutoff = Date.now() - 48 * 3_600_000;
    for (const op of commandOps) {
      if (seen.has(op.docId)) continue;
      seen.add(op.docId);
      const at = Date.parse(op.publishedAt ?? "");
      if (!Number.isFinite(at) || at >= freshCutoff) {
        commandOpWavesRef.current.push({ lat: op.lat, lng: op.lng, start: -1 });
        if (commandOpWavesRef.current.length > 4) commandOpWavesRef.current.shift();
        wakePulses();
      }
    }
  }, [commandOps, wakePulses]);
  useEffect(
    () =>
      subscribeGlobeFlight((target) => {
        const hit = commandOpsRef.current.find((op) => isSameOperationPoint(op, target));
        // A4 군사 하드 급보의 「작전지역 이동 + 시뻘건 파동」은 마커로 묶이지 않은 좌표라도 바로 울린다
        if (!hit && !target.pulse) return;
        const at = hit ?? target;
        commandOpWavesRef.current.push({ lat: at.lat, lng: at.lng, start: -1 });
        if (commandOpWavesRef.current.length > 4) commandOpWavesRef.current.shift();
        wakePulses();
      }),
    [wakePulses],
  );
  useEffect(() => {
    // 저사양·모션 줄이기에서는 파동을 그리지 않는다 — 정적 마커만 남는다
    if (!mapLoaded || ultraLite || prefersReducedMotion()) return;
    const scheduler = pulseSchedulerRef.current;
    if (!scheduler) return;
    let drawn = false;
    const empty = { type: "FeatureCollection" as const, features: [] as GeoJSON.Feature[] };
    const tick = (now: number): boolean => {
      if (document.hidden) return false;
      const waves = commandOpWavesRef.current;
      if (waves.length === 0 && !drawn) return false;
      const map = mapRef.current?.getMap();
      if (!map) return waves.length > 0 || drawn;
      const features: GeoJSON.Feature[] = [];
      for (const wave of waves) {
        if (wave.start < 0) wave.start = now;
        for (const ring of commandOpPulseFrames(now - wave.start)) {
          features.push({
            type: "Feature",
            properties: { r: ring.r, o: ring.o, w: ring.w, color: ring.color },
            geometry: { type: "Point", coordinates: [wave.lng, wave.lat] },
          });
        }
      }
      commandOpWavesRef.current = waves.filter((wave) => wave.start >= 0 && now - wave.start < SHOCKWAVE_LIFE_MS);
      try {
        if (!map.getSource(OFFICIAL_OP_PULSE_SOURCE)) {
          map.addSource(OFFICIAL_OP_PULSE_SOURCE, { type: "geojson", data: empty });
        }
        if (!map.getLayer(OFFICIAL_OP_PULSE_LAYER)) {
          map.addLayer({
            id: OFFICIAL_OP_PULSE_LAYER,
            type: "circle",
            source: OFFICIAL_OP_PULSE_SOURCE,
            paint: {
              "circle-radius": ["get", "r"],
              "circle-color": "rgba(0,0,0,0)",
              "circle-stroke-width": ["get", "w"],
              "circle-stroke-color": ["get", "color"],
              "circle-stroke-opacity": ["get", "o"],
              "circle-pitch-alignment": "viewport",
            },
          });
        }
        // 이미 빈 FeatureCollection을 보냈다면 빈 값을 또 보내지 않는다
        if (features.length > 0 || drawn) {
          (map.getSource(OFFICIAL_OP_PULSE_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(
            features.length > 0 ? { type: "FeatureCollection", features } : empty,
          );
          drawn = features.length > 0;
        }
      } catch {
        /* 스타일이 바뀌는 중 — 다음 틱에 다시 */
      }
      return commandOpWavesRef.current.length > 0;
    };
    return scheduler.add(tick);
  }, [mapLoaded, ultraLite, commandOps.length]);

  /**
   * 교전국·당사자 성명 마커 — 러시아·중국·이란/IRGC·후티·북한·이스라엘/헤즈볼라/하마스·우크라이나·쿠바·베네수엘라 측
   * 성명(`/api/official-docs`)의 제목·요약에 **명시된** 해역·기지·도시 이름만 검증된 지명 사전 좌표로 옮긴 자리다
   * (추측 좌표를 만들지 않는다 — 사전에 없거나 나라 이름뿐이면 찍지 않는다).
   * 저사양(ultraLite)·모션 줄이기에서도 정적 마커는 남긴다.
   */
  const officialDocsForParty = usePolledOfficialDocs();
  const partyMarkers = useMemo(() => partyStatementMarkersOf(officialDocsForParty), [officialDocsForParty]);
  const partyMarkersRef = useRef(partyMarkers);
  partyMarkersRef.current = partyMarkers;
  const seenPartyDocsRef = useRef<Set<string>>(new Set());
  const partyWavesRef = useRef<{ lat: number; lng: number; start: number }[]>([]);

  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    type Geo = { type: "FeatureCollection"; features: GeoJSON.Feature[] };
    const empty: Geo = { type: "FeatureCollection", features: [] };
    const features: GeoJSON.Feature[] = partyMarkers.map((m) => ({
      type: "Feature",
      properties: { docId: m.docId, lat: m.lat, lng: m.lng, title: m.title, placeId: m.placeId, side: m.side },
      geometry: { type: "Point", coordinates: [m.lng, m.lat] },
    }));
    try {
      if (!map.getSource(PARTY_STMT_POINT_SOURCE)) map.addSource(PARTY_STMT_POINT_SOURCE, { type: "geojson", data: empty });
      if (!map.getLayer(PARTY_STMT_POINT_GLOW_LAYER)) {
        map.addLayer({
          id: PARTY_STMT_POINT_GLOW_LAYER,
          type: "circle",
          source: PARTY_STMT_POINT_SOURCE,
          paint: {
            "circle-radius": 11,
            "circle-color": "#ef4444",
            "circle-opacity": 0.28,
            "circle-pitch-alignment": "viewport",
          },
        });
      }
      if (!map.getLayer(PARTY_STMT_POINT_LAYER)) {
        map.addLayer({
          id: PARTY_STMT_POINT_LAYER,
          type: "circle",
          source: PARTY_STMT_POINT_SOURCE,
          paint: {
            "circle-radius": 5.5,
            "circle-color": "#dc2626",
            "circle-stroke-width": 1.6,
            "circle-stroke-color": "#fef2f2",
            "circle-opacity": 0.95,
            "circle-pitch-alignment": "viewport",
          },
        });
      }
      (map.getSource(PARTY_STMT_POINT_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(
        features.length > 0 ? { type: "FeatureCollection", features } : empty,
      );
    } catch {
      /* 스타일이 바뀌는 중 — 다음 효과에서 다시 */
    }
    const onClick = (ev: import("maplibre-gl").MapLayerMouseEvent) => {
      const feature = ev.features?.[0];
      const geom = feature?.geometry;
      if (!geom || geom.type !== "Point") return;
      const [lng, lat] = geom.coordinates as [number, number];
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      map.flyTo({
        center: [lng, lat],
        zoom: Math.max(map.getZoom(), 3.4),
        duration: prefersReducedMotion() ? 0 : 1200,
        essential: true,
      });
      if (!ultraLiteRef.current && !prefersReducedMotion()) {
        partyWavesRef.current.push({ lat, lng, start: -1 });
        if (partyWavesRef.current.length > 4) partyWavesRef.current.shift();
        wakePulses();
      }
    };
    const onEnter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("click", PARTY_STMT_POINT_LAYER, onClick as never);
    map.on("mouseenter", PARTY_STMT_POINT_LAYER, onEnter as never);
    map.on("mouseleave", PARTY_STMT_POINT_LAYER, onLeave as never);
    return () => {
      try {
        map.off("click", PARTY_STMT_POINT_LAYER, onClick as never);
        map.off("mouseenter", PARTY_STMT_POINT_LAYER, onEnter as never);
        map.off("mouseleave", PARTY_STMT_POINT_LAYER, onLeave as never);
      } catch {
        /* 지도가 이미 치워졌을 때 */
      }
    };
  }, [mapLoaded, partyMarkers, wakePulses]);

  /** 새로 들어온 최근(48시간) 당사자 성명 자리에서 시뻘건 파동을 울린다 */
  useEffect(() => {
    const seen = seenPartyDocsRef.current;
    const freshCutoff = Date.now() - 48 * 3_600_000;
    for (const m of partyMarkers) {
      if (seen.has(m.docId)) continue;
      seen.add(m.docId);
      const at = Date.parse(m.publishedAt ?? "");
      if (!Number.isFinite(at) || at >= freshCutoff) {
        partyWavesRef.current.push({ lat: m.lat, lng: m.lng, start: -1 });
        if (partyWavesRef.current.length > 4) partyWavesRef.current.shift();
        wakePulses();
      }
    }
  }, [partyMarkers, wakePulses]);

  useEffect(() => {
    // 저사양(ultraLite)·모션 줄이기에서는 파동을 그리지 않는다 — 정적 마커만 남는다
    if (!mapLoaded || ultraLite || prefersReducedMotion()) return;
    const scheduler = pulseSchedulerRef.current;
    if (!scheduler) return;
    let drawn = false;
    const empty = { type: "FeatureCollection" as const, features: [] as GeoJSON.Feature[] };
    const tick = (now: number): boolean => {
      if (document.hidden) return false;
      const waves = partyWavesRef.current;
      if (waves.length === 0 && !drawn) return false;
      const map = mapRef.current?.getMap();
      if (!map) return waves.length > 0 || drawn;
      const features: GeoJSON.Feature[] = [];
      for (const wave of waves) {
        if (wave.start < 0) wave.start = now;
        for (const ring of partyStatementPulseFrames(now - wave.start)) {
          features.push({
            type: "Feature",
            properties: { r: ring.r, o: ring.o, w: ring.w, color: ring.color },
            geometry: { type: "Point", coordinates: [wave.lng, wave.lat] },
          });
        }
      }
      partyWavesRef.current = waves.filter((wave) => wave.start >= 0 && now - wave.start < SHOCKWAVE_LIFE_MS);
      try {
        if (!map.getSource(PARTY_STMT_PULSE_SOURCE)) {
          map.addSource(PARTY_STMT_PULSE_SOURCE, { type: "geojson", data: empty });
        }
        if (!map.getLayer(PARTY_STMT_PULSE_LAYER)) {
          map.addLayer({
            id: PARTY_STMT_PULSE_LAYER,
            type: "circle",
            source: PARTY_STMT_PULSE_SOURCE,
            paint: {
              "circle-radius": ["get", "r"],
              "circle-color": "rgba(0,0,0,0)",
              "circle-stroke-width": ["get", "w"],
              "circle-stroke-color": ["get", "color"],
              "circle-stroke-opacity": ["get", "o"],
              "circle-pitch-alignment": "viewport",
            },
          });
        }
        // 이미 빈 FeatureCollection을 보냈다면 빈 값을 또 보내지 않는다
        if (features.length > 0 || drawn) {
          (map.getSource(PARTY_STMT_PULSE_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(
            features.length > 0 ? { type: "FeatureCollection", features } : empty,
          );
          drawn = features.length > 0;
        }
      } catch {
        /* 스타일이 바뀌는 중 — 다음 틱에 다시 */
      }
      return partyWavesRef.current.length > 0;
    };
    return scheduler.add(tick);
  }, [mapLoaded, ultraLite, partyMarkers]);

  /**
   * 착지 타겟 펄스 그리기 — 프레임 계산은 lib/flyTargetPulse(순수), 여기서는 소스에 쓴다.
   * 2.4초가 지나면 소스를 비워 흔적을 남기지 않는다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const scheduler = pulseSchedulerRef.current;
    if (!scheduler) return;
    const empty: FeatureCollection = { type: "FeatureCollection", features: [] };
    let drawn = false;
    const tick = (now: number): boolean => {
      const req = targetPulseRef.current;
      // 울릴 것도, 지울 것도 없으면 지도는 건드리지 않는다
      if (!req && !drawn) return false;
      if (document.hidden) return false;
      const map = mapRef.current?.getMap();
      if (!map) return Boolean(req) || drawn;
      const age = req ? now - req.start : Number.POSITIVE_INFINITY;
      const frame = targetPulseFrame(age);
      try {
        if (!map.getSource(TARGET_PULSE_SOURCE)) {
          map.addSource(TARGET_PULSE_SOURCE, { type: "geojson", data: empty });
        }
        if (!map.getLayer(TARGET_PULSE_LAYER)) {
          map.addLayer({
            id: TARGET_PULSE_LAYER,
            type: "circle",
            source: TARGET_PULSE_SOURCE,
            paint: {
              "circle-radius": ["get", "r"],
              "circle-color": [
                "case",
                ["==", ["get", "kind"], "core"],
                TARGET_PULSE_COLOR,
                "rgba(0,0,0,0)",
              ],
              "circle-opacity": ["get", "o"],
              "circle-stroke-width": ["get", "w"],
              "circle-stroke-color": TARGET_PULSE_COLOR,
              "circle-stroke-opacity": ["get", "o"],
              "circle-pitch-alignment": "viewport",
            },
          });
        }
        if (!frame || !req) {
          if (req) targetPulseRef.current = null;
          if (drawn) {
            (map.getSource(TARGET_PULSE_SOURCE) as import("maplibre-gl").GeoJSONSource).setData(
              empty,
            );
            drawn = false;
          }
          return false;
        }
        (
          map.getSource(TARGET_PULSE_SOURCE) as import("maplibre-gl").GeoJSONSource
        ).setData(targetPulseFeatures(req.lng, req.lat, frame));
        drawn = true;
      } catch {
        /* 스타일이 바뀌는 중 — 다음 틱에 다시 */
        return Boolean(targetPulseRef.current) || drawn;
      }
      return true;
    };
    return scheduler.add(tick);
  }, [mapLoaded]);

  useEffect(() => {
    if (!mapLoaded) return;
    const canvas = mapRef.current?.getMap()?.getCanvas();
    if (!canvas) return;

    let disposed = false;
    const stillLost = () => !disposed && contextLostRef.current;

    /**
     * 되살아나지 않았을 때 — 새로 열기 전에 WebGL2를 새로 만들어 본다(2026-12-30).
     * GPU가 멈춘 직후 Chrome이 이 사이트의 3D를 막으면 새로고침해도 불가 창만 남는다.
     * 그럴 땐 새로고침하지 않고 이 화면에서 주기적으로 다시 재 보다가, 열리면 그때 새로 연다.
     */
    const checkAfterLoss = async (blockedSince: number | null) => {
      const support = await resolveWebglSupport({
        fresh: true,
        delaysMs: CONTEXT_LOSS_PROBE_DELAYS_MS,
        isCancelled: () => !stillLost(),
      });
      if (!stillLost()) return;
      const canCreateWebgl2 = support === "webgl2";
      if (blockedSince != null) {
        if (canCreateWebgl2) {
          reloadPreservingGlobeSession();
          return;
        }
        if (shouldRecheckBlockedGpu(blockedSince)) scheduleRecheck(blockedSince);
        return;
      }
      const next = decideAfterContextLoss({
        canCreateWebgl2,
        autoReloadAllowed: () => shouldAutoReloadAfterContextLoss(),
      });
      if (next === "reload") {
        reloadPreservingGlobeSession();
      } else if (next === "gpu-blocked") {
        setGpuBlocked(true);
        scheduleRecheck(Date.now());
      }
    };
    const scheduleRecheck = (blockedSince: number) => {
      if (autoReloadTimerRef.current != null) return;
      autoReloadTimerRef.current = window.setTimeout(() => {
        autoReloadTimerRef.current = null;
        void checkAfterLoss(blockedSince);
      }, GPU_BLOCKED_RECHECK_MS);
    };

    const onLost = (e: Event) => {
      e.preventDefault(); // 이게 없으면 restored가 오지 않는다
      contextLostRef.current = true;
      markWebglContextLost();
      setContextLost(true);
      onWebglContextLostRef.current?.();
      // 브라우저가 곧 되살려 주면(restored) 그대로 두고, 안 되살아나면 새로 열지 정한다.
      // 가벼운 모드 설정은 이미 저장됐으므로 새로 열면 가벼운 지도로 뜬다.
      if (autoReloadTimerRef.current == null) {
        autoReloadTimerRef.current = window.setTimeout(() => {
          autoReloadTimerRef.current = null;
          void checkAfterLoss(null);
        }, CONTEXT_RESTORE_WAIT_MS);
      }
    };
    const onRestored = () => {
      if (autoReloadTimerRef.current != null) {
        window.clearTimeout(autoReloadTimerRef.current);
        autoReloadTimerRef.current = null;
      }
      contextLostRef.current = false;
      setGpuBlocked(false);
      setContextLost(false);
      // 스타일·소스는 maplibre가 자체 복구하지만 globe 투영·fog는 다시 씌워야 한다
      const map = mapRef.current?.getMap();
      if (!map) return;
      const m = map as unknown as BasemapMapLike;
      applyBasemapGlobeProjection(m);
      applyBasemapAtmosphere(m, basemapModeRef.current, ultraLiteRef.current);
      applyTerrainForMap(m, basemapModeRef.current, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
      applyBasemapPlaceLabelScale(m, basemapModeRef.current, {
        showCityLabels: showCityLabelsRef.current,
      });
      applyBasemapPlaceLabelLanguage(m, uiLangRef.current, {
        night: basemapModeRef.current === "intel",
      });
      syncCloudCover(m, showCloudsRef.current);
      syncNightSide(m, showNightSideRef.current, nightToneForMode(basemapModeRef.current));
      map.triggerRepaint();
    };

    canvas.addEventListener("webglcontextlost", onLost, false);
    canvas.addEventListener("webglcontextrestored", onRestored, false);
    return () => {
      disposed = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (autoReloadTimerRef.current != null) {
        window.clearTimeout(autoReloadTimerRef.current);
        autoReloadTimerRef.current = null;
      }
    };
  }, [mapLoaded]);

  /**
   * 지도 초기화 실패 감지 (2026-08-31, 리포트 2번 — P0-1의 남은 구멍).
   *
   * `webglSupport.ts`의 부트 probe는 "생성 가능한지"만 확인하고 즉시
   * 컨텍스트를 반납한다. 실제 <Map>이 나중에 진짜 컨텍스트를 만들 때
   * 실패해도(예: 로딩 셰이더가 반납 안 한 컨텍스트와 충돌, GPU 드라이버
   * 컨텍스트 상한 등) 지금까지는 아무도 못 잡았다 — <Map>에 onError가
   * 연결돼 있지 않고, webglcontextcreationerror 리스너도 없었다.
   *
   * 이 이벤트는 캔버스가 아직 만들어지기 *전부터* 컨테이너에 캡처 단계로
   * 걸어둬야 확실히 잡힌다 — 캔버스가 생기고 나서 리스너를 달면 이미
   * 늦는다. 타임아웃은 이벤트 자체가 안 뜨는 조용한 실패까지 잡는 안전망.
   */
  useEffect(() => {
    if (mapLoaded) return;
    const container = mapContainerRef.current;
    if (!container) return;

    const onCreationError = () => {
      setMapInitFailed(true);
    };
    container.addEventListener("webglcontextcreationerror", onCreationError, true);

    const timeoutId = window.setTimeout(() => {
      if (mapLoadedRef.current) return;
      // Map 객체가 있으면 WebGL 컨텍스트는 이미 만들어진 것이다.
      // 스타일이 느린 것까지 실패로 치면 로딩이 97%에 멈추고, 재시도가 전체 로딩을 다시 시작한다.
      if (mapRef.current?.getMap()) return;
      setMapInitFailed(true);
    }, 15_000);

    return () => {
      container.removeEventListener("webglcontextcreationerror", onCreationError, true);
      window.clearTimeout(timeoutId);
    };
  }, [mapLoaded]);

  /**
   * 로드 전 onError 중 **GPU/WebGL 초기화 실패**만 실패로 친다.
   * 이미지 누락·Max vertices·타일 오류 등은 지도가 떠도(또는 곧 떠도) 날 수
   * 있어 mapInitFailed로 올리지 않는다. 로드 후 오류는 MapLibre가 처리.
   */
  const handleMapError = useCallback(
    (e: unknown) => {
      if (mapLoaded) return;
      if (isFatalWebglMapError(e)) setMapInitFailed(true);
    },
    [mapLoaded],
  );

  /**
   * style.json 이 막 들어온 순간 — 아이콘 누락 해결기를 가장 먼저 걸고
   * 불꽃 아이콘을 미리 올려 둔다. 이후 styledata 가 반복돼도 한 번만 한다.
   */
  const styleIconsReadyRef = useRef(false);
  const handleMapStyleData = useCallback(() => {
    if (styleIconsReadyRef.current) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    styleIconsReadyRef.current = true;
    applyBasemapIconAliases(map as unknown as BasemapMapLike);
    installMissingStyleIconResolver(map as unknown as MissingStyleIconMap);
    void ensureFirmsFireImages(map).catch(() => undefined);
    void ensureStrikeFlameImage(map).catch(() => undefined);
  }, []);

  const handleLoad = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;

    const m = map as unknown as BasemapMapLike;

    // 진단 훅을 최우선 등록 (아래 setStyle 래핑이 실패해도 e2e/콘솔이 살도록)
    try {
      const w = window as Window & {
        __STRAITDESK_MAP_PROJECTION?: () => unknown;
        __STRAITDESK_FORCE_GLOBE?: () => void;
      };
      w.__STRAITDESK_MAP_PROJECTION = () => map.getProjection?.();
      w.__STRAITDESK_FORCE_GLOBE = () => {
        applyBasemapGlobeProjection(m);
      };
    } catch {
      /* SSR / opaque */
    }

    applyBasemapGlobeProjection(m);

    /**
     * react-map-gl Map 타입에 transformStyle가 없어 JSX로 못 넘긴다.
     * 이후 setStyle 호출마다 적응형 globe 투영을 주입한다.
     * (이미 로드된 style을 다시 setStyle 하지 않음 — onLoad 레이스 방지)
     */
    const hooked = map as typeof map & { __globeStyleHook?: boolean };
    if (!hooked.__globeStyleHook) {
      hooked.__globeStyleHook = true;
      try {
        const originalSetStyle = map.setStyle.bind(map);
        map.setStyle = ((style, options) => {
          const userTransform = options?.transformStyle;
          return originalSetStyle(style, {
            ...options,
            transformStyle: (prev, next) => {
              const mid = userTransform ? userTransform(prev, next) : next;
              // globe 투영 주입 + 없는 sprite 아이콘 이름(circle-11 → circle_11) 보정
              return transformBasemapStyle(prev, mid as unknown as Record<string, unknown>) as typeof next;
            },
          });
        }) as typeof map.setStyle;
      } catch {
        /* setStyle wrap unsupported */
      }
    }

    // 스타일 로드 전에 이미 지도가 아이콘을 찾아도 경고 없이 그 자리에서 올린다
    applyBasemapIconAliases(m);
    installMissingStyleIconResolver(map as unknown as MissingStyleIconMap);
    void ensureFirmsFireImages(map).catch(() => undefined);
    void ensureStrikeFlameImage(map).catch(() => undefined);

    methods.applyControls();
    publishZoom(map.getZoom(), true);
    setMapLoaded(true);
    setMapInitFailed(false);
    onMapReadyForHybridRef.current?.(map);

    void ensureGemFacilityImages(map).catch(() => {
      /* 아이콘 로드 실패 시 circle 폴백 없음 — 재시도는 스타일 리로드 시 */
    });
    void ensureUsMilitaryBaseImages(map).catch(() => {
      /* 실패 시 저줌 파란 점만 유지 */
    });
    void ensureAircraftSymbolImages(map).catch(() => {
      /* 실패 시 해당 아이콘만 안 그려진다 — 재시도는 스타일 리로드 시 */
    });
    void ensureAisSymbolImages(map).catch(() => {
      /* 실패 시 해당 아이콘만 안 그려진다 — 재시도는 스타일 리로드 시 */
    });
    void ensureGdeltPinSymbolImages(map).catch(() => {
      /* 실패 시 해당 아이콘만 안 그려진다 — 재시도는 스타일 리로드 시 */
    });

    const applyVisuals = () => {
      applyBasemapGlobeProjection(m);
      applyBasemapAtmosphere(m, basemapModeRef.current, ultraLiteRef.current);
      applyTerrainForMap(m, basemapModeRef.current, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
      applyBasemapPlaceLabelScale(m, basemapModeRef.current, {
        showCityLabels: showCityLabelsRef.current,
      });
      applyBasemapPlaceLabelLanguage(m, uiLangRef.current, {
        night: basemapModeRef.current === "intel",
      });
      syncCloudCover(m, showCloudsRef.current);
      syncNightSide(m, showNightSideRef.current, nightToneForMode(basemapModeRef.current));
    };

    const finishReady = () => {
      applyVisuals();
      // 숨김/0크기 컨테이너에서 뜬 뒤 보이는 셸로 올 때 타일 공백 방지
      try {
        map.resize();
        map.triggerRepaint();
      } catch {
        /* ignore */
      }
      emitGlobeReady();
    };

    if (map.isStyleLoaded()) {
      finishReady();
      return;
    }

    // idle이 영구히 안 오면 부트 스플래시가 고착될 수 있어 상한 후 강제 ready
    const idleFallback = window.setTimeout(() => {
      finishReady();
    }, 12_000);
    map.once("idle", () => {
      window.clearTimeout(idleFallback);
      finishReady();
    });
  }, [emitGlobeReady, methods, publishZoom]);

  /**
   * 베이스맵 모드 전환 후 globe 투영·fog·지형·위성 사진.
   * 스타일 URL 교체 시 대부분의 style.json에 projection이 없어 Mercator로 떨어지므로
   * 매번 globe를 다시 씌운다. Ultra-Lite 토글은 여기서 다시 돌지 않는다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;

    const apply = () => {
      if (movingRef.current) return;
      const m = map as unknown as BasemapMapLike;
      // 모드가 바뀌면 react-map-gl이 먼저 setStyle로 새 스타일 URL을 걸지만 JSON은 아직 오는 중이다 —
      // 그 사이 지도에는 옛 모드의 스타일이 살아 있다. 여기에 새 모드 색(지형의 밝은 해양)을 칠하면
      // 옛 어두운 지구본의 바다가 하얗게 번쩍이므로, 새 스타일이 실제로 올라온 뒤 style.load 핸들러에 맡긴다.
      if (!basemapStyleMatchesMode(m, basemapMode)) return;
      applyBasemapGlobeProjection(m);
      applyBasemapAtmosphere(m, basemapMode, ultraLiteRef.current);
      applyTerrainForMap(m, basemapMode, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapMode, { ultraLite: ultraLiteRef.current });
      applyBasemapPlaceLabelScale(m, basemapMode, { showCityLabels });
      applyBasemapPlaceLabelLanguage(m, uiLangRef.current, { night: basemapMode === "intel" });
      syncCloudCover(m, showCloudsRef.current);
      syncNightSide(m, showNightSideRef.current, nightToneForMode(basemapMode));
    };

    if (movingRef.current) {
      // 실시간 레이어(GDELT·선박 추적 등)가 끊임없이 갱신되는 화면에서는
      // MapLibre의 네이티브 "idle" 이벤트가 사실상 영영 안 올 수 있다 — idle만
      // 믿고 기다리면 베이스맵 전환 시 위성 사진·terrain 과장이 영구히 안 씌워짐.
      // handleLoad와 동일하게 idle과 타임아웃 중 먼저 오는 쪽으로 반드시 적용한다.
      let settled = false;
      const onIdle = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(fallback);
        map.off("idle", onIdle);
        apply();
      };
      const fallback = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        map.off("idle", onIdle);
        apply();
      }, 1500);
      map.on("idle", onIdle);
      return () => {
        settled = true;
        window.clearTimeout(fallback);
        map.off("idle", onIdle);
      };
    }

    apply();
    return undefined;
  }, [basemapMode, mapLoaded, mapStyleUrl, showCityLabels]);

  /**
   * Ultra-Lite 켜기·끄기 — 스타일·레이어 트리를 다시 만들지 않고
   * 산맥 음영 과장, 지형 과장, 저줌 위성 바탕만 제자리에서 맞춘다.
   * 각 함수는 같은 설정이면 setPaint·setTerrain을 건너뛰므로 겹쳐 불러도 한 번만 반영된다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;

    const apply = () => {
      if (movingRef.current) return;
      const m = map as unknown as BasemapMapLike;
      if (!basemapStyleMatchesMode(m, basemapModeRef.current)) return;
      applyBasemapHillshade(m, basemapModeRef.current, {
        sunAzimuthDeg: sunAzimuthForMap(m),
        ultraLite,
      });
      applyTerrainForMap(m, basemapModeRef.current, ultraLite);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, { ultraLite });
    };

    if (movingRef.current) {
      let settled = false;
      const onIdle = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(fallback);
        map.off("idle", onIdle);
        apply();
      };
      const fallback = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        map.off("idle", onIdle);
        apply();
      }, 1500);
      map.on("idle", onIdle);
      return () => {
        settled = true;
        window.clearTimeout(fallback);
        map.off("idle", onIdle);
      };
    }

    apply();
    return undefined;
  }, [mapLoaded, ultraLite]);

  /** terrain DEM 소스가 React로 붙은 뒤 setTerrain 재적용 */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    let settled = false;
    const tryTerrain = () => {
      if (movingRef.current) return;
      if (settled) return;
      const m = map as unknown as BasemapMapLike;
      // 새 스타일 JSON이 아직 안 왔으면(옛 모드 스타일) style.load 핸들러가 적용한다
      if (!basemapStyleMatchesMode(m, basemapModeRef.current)) return;
      settled = true;
      window.clearTimeout(t);
      map.off("idle", tryTerrain);
      applyBasemapGlobeProjection(m);
      applyTerrainForMap(m, basemapModeRef.current, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
    };
    // 80ms 지연 후 1차 시도, 그래도 movingRef가 걸려 있으면 idle을 기다리되
    // — 실시간 레이어 때문에 idle이 영영 안 올 수 있어 1.5s 타임아웃으로도 강제 재시도.
    const t = window.setTimeout(tryTerrain, 80);
    const forceRetry = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      map.off("idle", tryTerrain);
      const m = map as unknown as BasemapMapLike;
      if (!basemapStyleMatchesMode(m, basemapModeRef.current)) return;
      applyBasemapGlobeProjection(m);
      applyTerrainForMap(m, basemapModeRef.current, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
    }, 1500);
    map.once("idle", tryTerrain);
    return () => {
      settled = true;
      window.clearTimeout(t);
      window.clearTimeout(forceRetry);
      map.off("idle", tryTerrain);
    };
  }, [mapLoaded, basemapMode, mapStyleUrl, terrainWanted]);

  /**
   * 저줌(지구본 전체)↔확대 경계를 넘을 때 3D DEM을 켜고 끈다.
   * 줌 이벤트는 이동 중 매 프레임 오지만, applyBasemapTerrain의 현재 상태 비교 가드
   * (getTerrain 또는 lastTerrainKey)가 이미 켜져/꺼져 있으면 no-op이므로 경계를 넘는 순간 한 번만 바뀐다.
   * 상태(state)로 기다리지 않고 바로 반영해, 줌을 멈추기 전에도 확대 구간에서 산맥 기복이 살아난다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const m = map as unknown as BasemapMapLike;
    const apply = () => applyTerrainForMap(m, basemapModeRef.current, ultraLiteRef.current);
    map.on("zoom", apply);
    return () => {
      map.off("zoom", apply);
    };
  }, [mapLoaded, mapStyleUrl]);

  /**
   * 항모·키로프급 마커의 저줌 스케일 — 전역뷰(zoom ≤ 2.5) 0.5×, zoom 4.0 0.78×,
   * zoom ≥ 5.5 1.0×. 좌표는 그대로 두고 `.carrier-marker-root`가 물려받는 CSS 변수만
   * 갱신한다(React 상태·재렌더 없음). zoom 이벤트는 이동 중 매 프레임 온다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const container = map.getContainer();
    const apply = () => {
      applyCarrierMarkerZoomScale(container, map.getZoom());
    };
    apply();
    map.on("zoom", apply);
    return () => {
      map.off("zoom", apply);
    };
  }, [mapLoaded, mapStyleUrl]);

  /** 스타일 로드 후 fog·globe 재적용 (URL 교체 시) */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const sync = () => {
      if (movingRef.current) return;
      const m = map as unknown as BasemapMapLike;
      if (!basemapStyleMatchesMode(m, basemapModeRef.current)) return;
      applyBasemapGlobeProjection(m);
      applyBasemapAtmosphere(m, basemapModeRef.current, ultraLiteRef.current);
      // 대기권(해양색)이 water fill을 다시 건드린 뒤에도 위성 페이드가 유지되게
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
      applyBasemapPlaceLabelScale(m, basemapModeRef.current, {
        showCityLabels: showCityLabelsRef.current,
      });
    };
    sync();
    map.once("idle", sync);
    return () => {
      map.off("idle", sync);
    };
  }, [mapLoaded, mapStyleUrl, basemapMode]);

  /**
   * 산맥 음영은 DEM 소스가 붙은 뒤에야 얹힌다 — JSX Source(DEM)는 스타일 로드 다음에 생기므로
   * 첫 적용은 비어 있을 수 있다. idle에서 한 번 더 확인해 붙인다.
   * 빛 방향은 지도 중심에 드는 해의 방위각을 따른다. 지도를 멈췄을 때(moveend)와
   * 10분마다만 다시 맞춰 드래그·줌 중에는 손대지 않는다.
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const m = map as unknown as BasemapMapLike;
    const apply = () => {
      if (!basemapStyleMatchesMode(m, basemapModeRef.current)) return;
      applyBasemapHillshade(m, basemapModeRef.current, {
        sunAzimuthDeg: sunAzimuthForMap(m),
        ultraLite: ultraLiteRef.current,
      });
    };
    apply();
    map.once("idle", apply);
    map.on("moveend", apply);
    const id = window.setInterval(apply, 10 * 60 * 1000);
    return () => {
      map.off("idle", apply);
      map.off("moveend", apply);
      window.clearInterval(id);
    };
  }, [mapLoaded, mapStyleUrl, basemapMode]);

  /**
   * 대기 후광과 하늘색은 지도 중심에 드는 해와 줌을 따른다(`skyForView`). 줌인할수록 우주 검정에서 낮
   * 파랑으로 넘어가므로 줌 이벤트는 120ms에 한 번만 보고, 지도를 멈췄을 때(moveend)와 5분마다도 다시 맞춘다.
   * 색(1/24 단계로 끊은 줌 포함)이 달라졌을 때만 setSky를 부른다. 드래그만 할 때는 줌이 같아 손대지 않는다.
   */
  useEffect(() => {
    if (!mapLoaded || basemapMode === "terrain") return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const m = map as unknown as BasemapMapLike;
    let lastKey = "";
    let zoomTimer = 0;
    const apply = () => {
      const sin = sunSinForMap(m);
      if (sin == null) return;
      const zoom = readMapZoom(m);
      const key = JSON.stringify(skyForView(basemapModeRef.current, sin, zoom));
      if (key === lastKey) return;
      if (applyBasemapSky(m, basemapModeRef.current, sin, zoom)) lastKey = key;
    };
    const onZoom = () => {
      if (zoomTimer) return;
      zoomTimer = window.setTimeout(() => {
        zoomTimer = 0;
        apply();
      }, 120);
    };
    apply();
    map.on("moveend", apply);
    map.on("zoom", onZoom);
    const id = window.setInterval(apply, 5 * 60 * 1000);
    return () => {
      map.off("moveend", apply);
      map.off("zoom", onZoom);
      if (zoomTimer) window.clearTimeout(zoomTimer);
      window.clearInterval(id);
    };
  }, [mapLoaded, mapStyleUrl, basemapMode]);

  /**
   * OpenFreeMap style.json에는 projection이 없어 로드·교체 순간 Mercator로 떨어진다.
   * styledata 때마다 mercator면 지구본을 다시 씌운다 (납작한 세계지도 회귀 방지).
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const m = map as unknown as BasemapMapLike;
    const ensureGlobe = () => {
      if (movingRef.current) return;
      if (!isMercatorProjection(m)) return;
      applyBasemapGlobeProjection(m);
      if (!basemapStyleMatchesMode(m, basemapModeRef.current)) return;
      applyBasemapAtmosphere(m, basemapModeRef.current, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
    };
    ensureGlobe();
    map.on("styledata", ensureGlobe);
    const poll = window.setInterval(ensureGlobe, 1500);
    const stopPoll = window.setTimeout(() => window.clearInterval(poll), 20_000);
    return () => {
      map.off("styledata", ensureGlobe);
      window.clearInterval(poll);
      window.clearTimeout(stopPoll);
    };
  }, [mapLoaded, mapStyleUrl]);

  const resolveFeature = useCallback(
    (layerId: string, index: number) => {
      if (
        layerId === "map-points" ||
        layerId === "map-gem-facilities" ||
        layerId === "map-us-base-dots" ||
        layerId === "map-us-base-flags"
      ) {
        return pointsData[index] ?? null;
      }
      if (layerId === "firms-flame") {
        return firmsFiresData[index] ?? null;
      }
      if (layerId === "liveua-strikes" || layerId === "liveua-strikes-hit") {
        return liveuaStrikesData[index] ?? null;
      }
      if (layerId === "flash-neon" || layerId === "flash-neon-hit") {
        return flashNeonData[index] ?? null;
      }
      if (isMapPathsLayer(layerId) || isMapPathsGlowLayer(layerId)) return deferredPathsData[index] ?? null;
      if (layerId === "map-priority-paths") return priorityPathsData[index] ?? null;
      if (layerId === "map-polygons-fill") return polygonsData[index] ?? null;
      if (layerId === "map-rings" || layerId === "map-rings-sea") return ringsData[index] ?? null;
      if (layerId === AIRCRAFT_SYMBOL_LAYER_ID) {
        return aircraftSymbolsItems[index] ?? null;
      }
      if (layerId === GDELT_PIN_LAYER_ID) {
        return gdeltPinSymbolsItems[index] ?? null;
      }
      if (layerId === AIS_HEADING_SYMBOL_LAYER_ID || layerId === AIS_ASPECT_SYMBOL_LAYER_ID) {
        return aisSymbolModel.items[index] ?? null;
      }
      return null;
    },
    [
      aircraftSymbolsItems,
      aisSymbolModel,
      deferredPathsData,
      firmsFiresData,
      flashNeonData,
      gdeltPinSymbolsItems,
      liveuaStrikesData,
      pointsData,
      polygonsData,
      priorityPathsData,
      ringsData,
    ],
  );

  /**
   * 화면 픽셀에서 가장 가까운 마커를 찾는다 — 정히 누르지 못한 탭을 살린다.
   * 상자(±boxPx)는 후보를 넓게 잡고, 실제 거리(maxPx)로 다시 거른다(상자 모서리는 대각으로 멀다).
   */
  const nearestMarker = useCallback(
    (
      point: { x: number; y: number },
      layers: string[],
      boxPx: number,
      maxPx: number,
      pointOf: (layer: string, index: number) => { lat: number; lng: number } | null,
    ): { layer: string; index: number } | null => {
      const map = mapRef.current?.getMap();
      if (!map) return null;
      let best: { layer: string; index: number; d: number } | null = null;
      for (const layer of layers) {
        if (!map.getLayer(layer)) continue;
        const rows = map.queryRenderedFeatures(
          [
            [point.x - boxPx, point.y - boxPx],
            [point.x + boxPx, point.y + boxPx],
          ],
          { layers: [layer] },
        );
        for (const f of rows) {
          const index = Number(f.properties?.index);
          if (!Number.isFinite(index)) continue;
          const geo = pointOf(layer, index);
          if (!geo) continue;
          const px = map.project([geo.lng, geo.lat]);
          const d = Math.hypot(px.x - point.x, px.y - point.y);
          if (d > maxPx) continue;
          if (!best || d < best.d) best = { layer, index, d };
        }
      }
      return best ? { layer: best.layer, index: best.index } : null;
    },
    [],
  );

  /**
   * 커서를 캔버스에 직접 쓴다. 값이 실제로 바뀔 때만 만지고, React state는 건드리지 않는다.
   * 빈 문자열이면 maplibre CSS가 맡는다(grab / 누르는 중 grabbing).
   */
  const applyCursor = useCallback((overClickable: boolean) => {
    if (overFlashDotRef.current === overClickable) return;
    overFlashDotRef.current = overClickable;
    const canvas = mapRef.current?.getMap()?.getCanvas();
    if (!canvas) return;
    canvas.style.cursor = overClickable ? "pointer" : "";
  }, []);

  /**
   * 화면 픽셀에서 그 자리에 깔린 피처를 읽는다 — react-map-gl의 `interactiveLayerIds`
   * 자동 픽킹을 꺼고 여기서만 부른다. 라이브러리는 mousemove마다 queryRenderedFeatures를
   * 돌리는데(초당 60~120회), 그게 드래그 중 버벅임의 큰 부분이었다.
   */
  const pickFeatures = useCallback(
    (point?: { x: number; y: number }) => {
      if (!point) return [];
      const map = mapRef.current?.getMap();
      if (!map) return [];
      try {
        return map.queryRenderedFeatures([point.x, point.y] as [number, number], {
          layers: interactiveLayerIds.filter((id) => Boolean(map.getLayer(id))),
        });
      } catch {
        // 스타일이 바뀌는 중이면 픽킹을 못 한다 — 다음 이동에서 다시 시도한다
        return [];
      }
    },
    [interactiveLayerIds],
  );

  const publishPointer = useCallback((coords: { lat: number; lng: number } | null) => {
    onGlobeMouseMoveRef.current?.(coords);
  }, []);

  const handleMapClick = useCallback(
    (event: {
      lngLat: { lat: number; lng: number };
      point?: { x: number; y: number };
      originalEvent?: { target?: unknown };
      features?: {
        layer?: { id?: string };
        properties?: { index?: number; id?: unknown; facilityId?: unknown; baseId?: unknown };
      }[];
    }) => {
      /**
       * 마커·콜아웃·컨트롤을 누른 클릭은 지도 클릭이 아니다.
       * maplibre가 click 리스너를 캔버스 컨테이너에 달고 있어서, 콜아웃의 「닫기」를 누르면
       * 그 아래 국가 면이 잡히고 카메라가 그 나라로 확대되곤 했다. 닫기는 닫기만 해야 한다.
       */
      if (isMapOverlayClick(event)) return;

      // 라이브러리 자동 픽킹을 꺼두었으므로, 클릭에서도 여기서 픽킹한다(클릭은 드물어 비용이 문제되지 않는다).
      const features = event.features ?? pickFeatures(event.point);

      /**
       * 지도 위 사건 점은 보이는 점이 3~5px라, 그 픽셀을 정확히 눌러야만 잡히면 사실상 누를 수 없다.
       * 그래서 (1) 정확히 맞은 점을 먼저 열고, (2) 못 맞혔으면 화면에서 ±22px 안의 점을 찾아 연다.
       * 속보 점은 배경의 기지·항공기·선박 점보다 우선한다 — 가까운 배경 점이 탭을 먹으면
       * "눌렀는데 지도만 확대되고 아무것도 안 열리는" 증상이 그대로 남는다.
       */
      const flashExact = features.find((f) => f.layer?.id === "flash-neon" || f.layer?.id === "flash-neon-hit");
      if (flashExact && onFlashNeonClick) {
        const dot = flashNeonData[Number(flashExact.properties?.index)];
        if (dot) {
          onFlashNeonClick(dot.id);
          return;
        }
      }
      if (event.point && onFlashNeonClick) {
        const near = nearestMarker(event.point, ["flash-neon-hit", "flash-neon"], FLASH_HIT_BOX_PX, FLASH_HIT_MAX_PX, (_l, i) => flashNeonData[i] ?? null);
        if (near) {
          onFlashNeonClick(flashNeonData[near.index]!.id);
          return;
        }
      }

      // 불꽃(타격)도 같은 규칙 — 정확히 맞았거나 ±22px 안이면 연다.
      const strikeExact = features.find((f) => f.layer?.id === "liveua-strikes" || f.layer?.id === "liveua-strikes-hit");
      if (strikeExact) {
        const item = liveuaStrikesData[Number(strikeExact.properties?.index)];
        if (item) {
          onLiveuaStrikeClick?.(item);
          return;
        }
      }
      if (event.point) {
        const near = nearestMarker(event.point, ["liveua-strikes-hit"], FLASH_HIT_BOX_PX, FLASH_HIT_MAX_PX + 4, (_l, i) => liveuaStrikesData[i] ?? null);
        if (near) {
          onLiveuaStrikeClick?.(liveuaStrikesData[near.index]!);
          return;
        }
      }

      // CRINK 공개 핵심 기지 — 3D 블록이나 저줌 점을 누르면 「7일 OSINT 보고서」 모달을 연다.
      const crinkBaseHit = features.find((f) => {
        const id = f.layer?.id;
        return (
          id === CRINK_BASE_EXTRUSION_LAYER_ID ||
          id === CRINK_BASE_OUTLINE_LAYER_ID ||
          id === CRINK_BASE_DOT_LAYER_ID ||
          id === CRINK_BASE_HIT_LAYER_ID
        );
      });
      if (crinkBaseHit) {
        const baseId = String(crinkBaseHit.properties?.baseId ?? "");
        if (baseId && openCrinkOsintReport({ kind: "base", id: baseId })) return;
      }

      // 지상 전력 시설 3D 블록 — 클릭하면 그 시설을 선택한다(배선 하이라이트 + 근거 카드).
      // 같은 자리에 점 마커가 정확히 잡혔으면 그쪽(기존 카드)을 먼저 연다.
      const groundFacilityHit = features.find(
        (f) =>
          f.layer?.id === GROUND_FACILITY_LAYER_ID ||
          f.layer?.id === GROUND_STRATEGIC_NUCLEAR_LAYER_ID,
      );
      if (groundFacilityHit) {
        const markerExact = features.some((f) => {
          const id = f.layer?.id;
          return (
            id === "map-points" ||
            id === "map-gem-facilities" ||
            id === "firms-flame" ||
            id === "island-chains-bases"
          );
        });
        const fid = String(groundFacilityHit.properties?.facilityId ?? "");
        if (fid && !markerExact) {
          setSelectedGroundFacilityId((prev) => (prev === fid ? null : fid));
          return;
        }
      }

      // 선·고리·면은 넓게 깔려 있어 점 근처를 눌러도 같이 잡힌다. 그런 것들은 "정확히 맞았다"로 치지 않는다.
      const preciseHit = features.some((f) => {
        const id = f.layer?.id;
        if (id == null) return false;
        if (id === "map-polygons-fill" || id.endsWith("-countries-fill") || id.endsWith("-fill")) return false;
        if (id.startsWith("map-paths") || id.startsWith("map-rings")) return false;
        if (id.startsWith("flash-neon") || id.startsWith("liveua-strikes")) return false;
        return true;
      });
      // 사건 지점(항구·시설·불꽃)도 12px 안이면 연다. 다른 점이 정확히 맞았으면 그쪽이 우선이다.
      if (!preciseHit && event.point && onPointClick) {
        const near = nearestMarker(event.point, ["map-points", "firms-flame"], POINT_HIT_BOX_PX, POINT_HIT_MAX_PX, (layer, i) => {
          const row = (layer === "map-points" ? pointsData[i] : firmsFiresData[i]) as
            | { lat?: unknown; lng?: unknown }
            | undefined;
          return row && Number.isFinite(row.lat) && Number.isFinite(row.lng)
            ? { lat: row.lat as number, lng: row.lng as number }
            : null;
        });
        if (near) {
          const item = resolveFeature(near.layer, near.index);
          if (item) {
            onPointClick(item);
            return;
          }
        }
      }

      /**
       * 모바일엔 호버가 없다 — 기지를 탭하면 같은 방식으로 선이 드러나고,
       * 빈 곳을 탭하면 닫힌다. (데스크톱 호버 동작은 그대로 유지)
       */
      const baseFeature = features.find((f) => f.layer?.id === "island-chains-bases");
      const tappedBaseId = baseFeature?.properties?.id;
      if (typeof tappedBaseId === "string" && tappedBaseId.length > 0) {
        // 토글이 아니라 항상 선택 — 터치에서는 tap 직전 합성 mousemove가 이미
        // 같은 값을 넣어두는 경우가 있어, 토글로 두면 즉시 꺼져 버린다.
        setHoveredIslandBaseId(tappedBaseId);
        return;
      }
      if (hoveredIslandBaseId) setHoveredIslandBaseId(null);

      for (const feature of features) {
        const layerId = feature.layer?.id;
        // 진영 국토 면(서방/반서방 · 스윙·BRICS+)은 index가 없다 — properties(iso·bloc)로 직접 판정한다
        if (layerId && isBlocCountryFillLayerId(layerId)) {
          const blocItem = blocFeatureFromMapProps(layerId, feature.properties);
          if (blocItem) {
            onPolygonClick?.(blocItem);
            return;
          }
          continue;
        }
        const index = feature.properties?.index;
        if (layerId == null || index == null) continue;
        const item = resolveFeature(layerId, Number(index));
        if (!item) continue;
        if (layerId === "liveua-strikes" || layerId === "liveua-strikes-hit") {
          onLiveuaStrikeClick?.(item as LiveuaStrikeMapItem);
          return;
        }
        if (layerId === "flash-neon" || layerId === "flash-neon-hit") {
          onFlashNeonClick?.((item as FlashNeonPoint).id);
          return;
        }
        if (
          layerId === "map-points" ||
          layerId === "map-gem-facilities" ||
          layerId === "map-us-base-dots" ||
          layerId === "map-us-base-flags" ||
          layerId === "firms-flame"
        ) {
          onPointClick?.(item);
          return;
        }
        if (layerId === AIRCRAFT_SYMBOL_LAYER_ID) {
          onAircraftClick?.(item, aircraftSymbolsIsCivil[Number(index)] ?? false);
          return;
        }
        if (layerId === GDELT_PIN_LAYER_ID) {
          onGdeltPinClick?.(item);
          return;
        }
        if (layerId === AIS_HEADING_SYMBOL_LAYER_ID || layerId === AIS_ASPECT_SYMBOL_LAYER_ID) {
          onAisSymbolClick?.(item);
          return;
        }
        if (isPathHoverLayer(layerId)) {
          onPathClick?.(item);
          return;
        }
        if (layerId === "map-polygons-fill") {
          onPolygonClick?.(item);
          return;
        }
      }
      // 빈 곳을 클릭하면 선택한 지상 시설 카드를 닫는다
      setSelectedGroundFacilityId((prev) => (prev ? null : prev));
      onGlobeClick?.({ lat: event.lngLat.lat, lng: event.lngLat.lng });
    },
    [
      firmsFiresData,
      flashNeonData,
      hoveredIslandBaseId,
      liveuaStrikesData,
      nearestMarker,
      onAisSymbolClick,
      onFlashNeonClick,
      onGdeltPinClick,
      onGlobeClick,
      onLiveuaStrikeClick,
      onPathClick,
      onPointClick,
      onPolygonClick,
      pickFeatures,
      pointsData,
      resolveFeature,
    ],
  );

  /** 호버 고리 — 지금 마우스가 올라가 있는 속보 점 하나만 켠다(feature-state) */
  const hoveredFlashIdx = useRef<number | null>(null);
  /** 호버 미리보기 중복 호출 방지 — 같은 마커에 머무는 동안에는 한 번만 알린다 */
  const hoveredNeonIdRef = useRef<string | null>(null);
  const hoveredStrikeIdRef = useRef<string | null>(null);
  const setFlashHover = useCallback((next: number | null) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (hoveredFlashIdx.current === next) return;
    try {
      if (!map.getSource("flash-neon-source")) {
        hoveredFlashIdx.current = null;
        return;
      }
      if (hoveredFlashIdx.current != null) {
        map.setFeatureState({ source: "flash-neon-source", id: hoveredFlashIdx.current }, { hover: false });
      }
      if (next != null) {
        map.setFeatureState({ source: "flash-neon-source", id: next }, { hover: true });
      }
    } catch {
      /* 스타일이 바뀌는 중이면 다음 이동에서 다시 시도한다 */
    }
    hoveredFlashIdx.current = next;
  }, []);

  /**
   * 호버 처리 본체 — rAF 스로틀을 통과한 이동만 여기로 온다.
   * features는 호출부에서 직접 픽킹해 넘긴다(라이브러리 자동 픽킹을 꺼두었으므로).
   */
  const applyHoverAt = useCallback(
    (event: {
      lngLat: { lat: number; lng: number };
      features?: {
        layer?: { id?: string };
        properties?: Record<string, unknown> & { index?: number; id?: string };
      }[];
    }) => {
      const features = event.features ?? [];
      const flashFeature = features.find((f) => f.layer?.id === "flash-neon-hit" || f.layer?.id === "flash-neon");
      const flashIndex = flashFeature ? Number(flashFeature.properties?.index) : Number.NaN;
      setFlashHover(Number.isFinite(flashIndex) ? flashIndex : null);
      // 누를 수 있는 점 위에서는 커서를 손가락으로 — 누르기 전에 알려 준다
      const strikeFeature = features.find(
        (f) => f.layer?.id === "liveua-strikes-hit" || f.layer?.id === "liveua-strikes",
      );
      applyCursor(
        features.some(
          (f) =>
            f.layer?.id === "flash-neon-hit" ||
            f.layer?.id === "flash-neon" ||
            f.layer?.id === "liveua-strikes-hit" ||
            f.layer?.id === "liveua-strikes",
        ),
      );
      // 호버 미리보기 — 마커 위에 올리면 그 사건의 작은 콜아웃을 띄우고, 벗어나면 null로 닫는다.
      // 타격 마커가 위에 있으면 그것이 우선(점이 겹칠 때 작은 쪽을 먼저 보여 준다).
      const strikeHover = strikeFeature
        ? (liveuaStrikesData[Number(strikeFeature.properties?.index)] ?? null)
        : null;
      const neonHover = strikeHover
        ? null
        : flashFeature
          ? (flashNeonData[Number(flashFeature.properties?.index)]?.id ?? null)
          : null;
      if (hoveredNeonIdRef.current !== neonHover) {
        hoveredNeonIdRef.current = neonHover;
        onFlashNeonHover?.(neonHover);
      }
      const strikeHoverId = strikeHover?.id ?? null;
      if (hoveredStrikeIdRef.current !== strikeHoverId) {
        hoveredStrikeIdRef.current = strikeHoverId;
        onLiveuaStrikeHover?.(strikeHover);
      }
      let baseHit: string | null = null;
      for (const feature of features) {
        if (feature.layer?.id === "island-chains-bases") {
          const id = feature.properties?.id;
          if (typeof id === "string" && id.length > 0) {
            baseHit = id;
            break;
          }
        }
      }
      setHoveredIslandBaseId(baseHit);

      // 1순위: 점·항공기·AIS·경로 (면보다 위)
      for (const feature of features) {
        const layerId = feature.layer?.id;
        if (layerId == null) continue;
        if (
          isBlocCountryFillLayerId(layerId) ||
          layerId === "map-polygons-fill"
        ) {
          continue;
        }
        const index = feature.properties?.index;
        if (index == null) continue;
        const item = resolveFeature(layerId, Number(index));
        if (!item) continue;
        if (
          layerId === "map-points" ||
          layerId === "map-gem-facilities" ||
          layerId === "map-us-base-dots" ||
          layerId === "map-us-base-flags" ||
          layerId === "firms-flame"
        ) {
          onPointHover?.(item);
          return;
        }
        if (layerId === AIRCRAFT_SYMBOL_LAYER_ID) {
          onAircraftHover?.(item);
          return;
        }
        if (layerId === GDELT_PIN_LAYER_ID) {
          onGdeltPinHover?.(item);
          return;
        }
        if (layerId === AIS_HEADING_SYMBOL_LAYER_ID || layerId === AIS_ASPECT_SYMBOL_LAYER_ID) {
          onAisSymbolHover?.(item);
          return;
        }
        if (isPathHoverLayer(layerId)) {
          onPathHover?.(item);
          return;
        }
      }

      // 2순위: 오버레이 폴리곤 → 진영/지경학/축 국가 면
      for (const feature of features) {
        const layerId = feature.layer?.id;
        if (layerId == null) continue;
        if (layerId === "map-polygons-fill") {
          const index = feature.properties?.index;
          if (index == null) continue;
          const item = resolveFeature(layerId, Number(index));
          if (!item) continue;
          // 국가 영토는 호버 카드 대상에서 뺀다 — 카드가 지도를 가린다(2026-12-19 필성 지시).
          // 다음 피처에 진영·기지·재밍 같은 오버레이 폴리곤이 있으면 그 카드는 그대로 띄운다.
          if (!isHoverablePolygonFeature(item)) continue;
          onPolygonHover?.(item);
          onPointHover?.(null);
          onPathHover?.(null);
          onAircraftHover?.(null);
          onAisSymbolHover?.(null);
          onGdeltPinHover?.(null);
          return;
        }
        if (isBlocCountryFillLayerId(layerId)) {
          const blocItem = blocFeatureFromMapProps(layerId, feature.properties);
          if (!blocItem) continue;
          onPolygonHover?.(blocItem);
          onPointHover?.(null);
          onPathHover?.(null);
          onAircraftHover?.(null);
          onAisSymbolHover?.(null);
          onGdeltPinHover?.(null);
          return;
        }
      }

      onPointHover?.(null);
      onPathHover?.(null);
      onPolygonHover?.(null);
      onAircraftHover?.(null);
      onAisSymbolHover?.(null);
      onGdeltPinHover?.(null);
    },
    [
      applyCursor,
      flashNeonData,
      liveuaStrikesData,
      onAircraftHover,
      onAisSymbolHover,
      onFlashNeonHover,
      onGdeltPinHover,
      onLiveuaStrikeHover,
      onPathHover,
      onPointHover,
      onPolygonHover,
      resolveFeature,
      setFlashHover,
    ],
  );

  /**
   * 아직 처리하지 않은 마지막 이동 하나를 꺼내 처리한다 — rAF에 한 번만 예약된다.
   * 스로틀에 걸리면 이벤트를 버리지 않고 다음 프레임에 다시 본다(커서가 멈춘 자리와
   * 마지막으로 처리한 자리가 달라지지 않게). 드래그·줌 중일 때만 버린다.
   */
  const runPendingHoverPick = useCallback(
    function runPendingHoverPickInner() {
      hoverPickRafRef.current = 0;
      const event = pendingHoverRef.current;
      if (!event) return;
      const moving = movingRef.current;
      const hidden = typeof document !== "undefined" && document.hidden;
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (moving || hidden) {
        // 화면이 움직이는 동안 픽킹은 의미가 없다 — 좌표는 lastPointerRef에 남아 있다가
        // moveend에서 한 번 발행된다.
        pendingHoverRef.current = null;
        return;
      }
      if (!shouldRunHoverPick({ now, lastAt: lastHoverPickAtRef.current, moving, hidden })) {
        hoverPickRafRef.current = window.requestAnimationFrame(runPendingHoverPickInner);
        return;
      }
      pendingHoverRef.current = null;
      lastHoverPickAtRef.current = now;
      const { lat, lng } = event.lngLat;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        publishPointer({ lat, lng });
      }
      applyHoverAt({ lngLat: event.lngLat, features: pickFeatures(event.point) });
    },
    [applyHoverAt, pickFeatures, publishPointer],
  );

  /**
   * mousemove는 60~120Hz로 온다. 여기서는 마지막 이벤트만 적어두고 rAF를 한 번만 예약한다.
   * 무거운 것(픽킹·상위 좌표 state)은 runPendingHoverPick이 스로틀을 통과했을 때만 돈다.
   */
  const handleMapMouseMove = useCallback(
    (event: {
      lngLat: { lat: number; lng: number };
      point?: { x: number; y: number };
    }) => {
      pendingHoverRef.current = { lngLat: event.lngLat, point: event.point };
      const { lat, lng } = event.lngLat;
      if (Number.isFinite(lat) && Number.isFinite(lng)) lastPointerRef.current = { lat, lng };
      if (hoverPickRafRef.current !== 0) return;
      hoverPickRafRef.current = window.requestAnimationFrame(runPendingHoverPick);
    },
    [runPendingHoverPick],
  );

  useEffect(() => () => {
    if (hoverPickRafRef.current !== 0) window.cancelAnimationFrame(hoverPickRafRef.current);
    hoverPickRafRef.current = 0;
  }, []);

  const handleMapMouseLeave = useCallback(() => {
    lastPointerRef.current = null;
    pendingHoverRef.current = null;
    onGlobeMouseMoveRef.current?.(null);
    setFlashHover(null);
    applyCursor(false);
    setHoveredIslandBaseId(null);
    // 호버 미리보기 콜아웃도 함께 닫는다
    if (hoveredNeonIdRef.current != null) {
      hoveredNeonIdRef.current = null;
      onFlashNeonHover?.(null);
    }
    if (hoveredStrikeIdRef.current != null) {
      hoveredStrikeIdRef.current = null;
      onLiveuaStrikeHover?.(null);
    }
    onPointHover?.(null);
    onPathHover?.(null);
    onPolygonHover?.(null);
    onAircraftHover?.(null);
    onAisSymbolHover?.(null);
    onGdeltPinHover?.(null);
  }, [
    onAircraftHover,
    onAisSymbolHover,
    onFlashNeonHover,
    onGdeltPinHover,
    onLiveuaStrikeHover,
    onPathHover,
    onPointHover,
    onPolygonHover,
    setFlashHover,
    applyCursor,
  ]);

  useEffect(() => {
    if (!mapLoaded || firmsFiresData.length === 0) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    void ensureFirmsFireImages(map).catch(() => undefined);
  }, [firmsFiresData.length, mapLoaded]);

  useEffect(() => {
    if (!mapLoaded || liveuaStrikesData.length === 0) return;
    const map = mapRef.current?.getMap();
    if (map) void ensureStrikeFlameImage(map).catch(() => undefined);
  }, [liveuaStrikesData.length, mapLoaded]);

  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    void ensureGemFacilityImages(map).catch(() => undefined);
    void ensureUsMilitaryBaseImages(map).catch(() => undefined);
    void ensureFirmsFireImages(map).catch(() => undefined);
    void ensureStrikeFlameImage(map).catch(() => undefined);
    void ensureAircraftSymbolImages(map).catch(() => undefined);
    void ensureAisSymbolImages(map).catch(() => undefined);
    void ensureGdeltPinSymbolImages(map).catch(() => undefined);
  }, [mapLoaded, mapStyleUrl]);

  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const onStyle = () => {
      // OpenFreeMap Liberty 등 projection 미포함 스타일은 Mercator로 리셋됨 → 지구본 재적용
      const m = map as unknown as BasemapMapLike;
      applyBasemapIconAliases(m);
      applyBasemapGlobeProjection(m);
      applyBasemapAtmosphere(m, basemapModeRef.current, ultraLiteRef.current);
      applyTerrainForMap(m, basemapModeRef.current, ultraLiteRef.current);
      applyBasemapSatelliteImagery(m, basemapModeRef.current, {
        ultraLite: ultraLiteRef.current,
      });
      applyBasemapPlaceLabelScale(m, basemapModeRef.current, {
        showCityLabels: showCityLabelsRef.current,
      });
      applyBasemapPlaceLabelLanguage(m, uiLangRef.current, {
        night: basemapModeRef.current === "intel",
      });
      // 베이스맵(스타일 URL) 교체 뒤에도 구름·야경 음영이 새 스타일에 다시 붙게 한다
      syncCloudCover(m, showCloudsRef.current);
      syncNightSide(m, showNightSideRef.current, nightToneForMode(basemapModeRef.current));
      methods.applyControls();
      void ensureGemFacilityImages(map).catch(() => undefined);
      void ensureUsMilitaryBaseImages(map).catch(() => undefined);
      void ensureFirmsFireImages(map).catch(() => undefined);
      void ensureStrikeFlameImage(map).catch(() => undefined);
      void ensureAircraftSymbolImages(map).catch(() => undefined);
      void ensureAisSymbolImages(map).catch(() => undefined);
      void ensureGdeltPinSymbolImages(map).catch(() => undefined);
    };
    map.on("style.load", onStyle);
    return () => {
      map.off("style.load", onStyle);
    };
  }, [mapLoaded, mapStyleUrl, methods]);

  /** 드래그·줌이 끝나면 마지막 포인터 좌표를 한 번 발행한다 —
   *  움직이는 동안에는 좌표 state를 건드리지 않으므로(스로틀) 마지막 위치 표시가 묻힐 수 있다. */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const syncGroundCenter = () => {
      try {
        const c = map.getCenter();
        if (!c) return;
        setGroundCenter((prev) =>
          prev && Math.abs(prev.lat - c.lat) < 0.02 && Math.abs(prev.lng - c.lng) < 0.02
            ? prev
            : { lat: c.lat, lng: c.lng },
        );
      } catch {
        /* 스타일 교체 중 */
      }
    };
    const onMoveEnd = () => {
      notifyChange();
      if (lastPointerRef.current) publishPointer(lastPointerRef.current);
      syncGroundCenter();
    };
    syncGroundCenter();
    map.on("moveend", onMoveEnd);
    return () => {
      map.off("moveend", onMoveEnd);
    };
  }, [mapLoaded, notifyChange, publishPointer]);

  /**
   * 중국 도련선은 체크박스가 켜지면 전체를 은은하게 상시 표시하고(발견성·안정감),
   * 기지를 호버(모바일은 탭)하면 그 기지가 걸친 구간만 위에 겹쳐 강조한다.
   * 미군 기지망(거미줄)은 반대로 상시 표시하지 않고, 기지를 호버·탭했을 때만
   * 그 기지에 연결된 간선(허브·스포크)만 그린다 — 태평양 전역에 항상 깔린 선이 아니다.
   * 호버 전용으로 두면 선이 있는지조차 모르는 유저가 생겨서 기지 점(circle)은 항상 보이게 둔다.
   */
  const activeIslandBaseId = showIslandChains ? hoveredIslandBaseId : null;
  const chinaChainsFc = useMemo(() => islandChainsChinaGeoJson(), []);
  const chinaHighlightFc = useMemo(
    () => islandChainsChinaHighlightGeoJson(activeIslandBaseId),
    [activeIslandBaseId],
  );
  const usHighlightFc = useMemo(
    () => islandChainsUsHighlightGeoJson(activeIslandBaseId),
    [activeIslandBaseId],
  );
  const basesFc = useMemo(() => islandChainsBasesGeoJson(), []);
  const taiwanPulseFc = useMemo(() => islandChainsTaiwanPulseGeoJson(), []);
  const radarFc = useMemo(
    () => islandChainsRadarGeoJson(activeIslandBaseId),
    [activeIslandBaseId],
  );

  useEffect(() => {
    if (!showIslandChains) setHoveredIslandBaseId(null);
  }, [showIslandChains]);

  /**
   * Alt + 좌클릭 드래그 → pitch / bearing 조절.
   * flyTo로 사선으로 눕힌 카메라를 유저가 바로잡을 수 있게 함.
   * (기본은 우클릭·Ctrl 드래그가 MapLibre rotate — Alt는 별도 단축키)
   */
  useEffect(() => {
    if (!mapLoaded) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const canvas = map.getCanvas();
    if (!canvas) return;

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let panWasEnabled = true;
    let rotateWasEnabled = true;

    const finish = () => {
      if (!dragging) return;
      dragging = false;
      if (panWasEnabled) map.dragPan.enable();
      if (rotateWasEnabled) map.dragRotate.enable();
      canvas.style.cursor = "";
    };

    const onDown = (event: MouseEvent) => {
      if (!event.altKey || event.button !== 0) return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      panWasEnabled = map.dragPan.isEnabled();
      rotateWasEnabled = map.dragRotate.isEnabled();
      map.dragPan.disable();
      map.dragRotate.disable();
      canvas.style.cursor = "move";
      event.preventDefault();
      event.stopPropagation();
    };

    const onMove = (event: MouseEvent) => {
      if (!dragging) return;
      if (!event.altKey) {
        finish();
        return;
      }
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (dx === 0 && dy === 0) return;
      // 좌우 → 베어링(회전), 위아래 → 피치(눕히기/세우기)
      const nextBearing = map.getBearing() - dx * 0.45;
      const nextPitch = Math.max(0, Math.min(MAX_LOOK_UP_PITCH, map.getPitch() - dy * 0.35));
      map.jumpTo({ bearing: nextBearing, pitch: nextPitch });
      event.preventDefault();
    };

    const onUp = () => finish();

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Alt") finish();
    };

    canvas.addEventListener("mousedown", onDown, true);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      finish();
      canvas.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [mapLoaded]);

  /**
   * HTML 마커 목록 — **메모이제이션 필수**.
   *
   * 이 map은 화면 마커 수만큼 <Marker> JSX를 만든다. GlobeDashboard는
   * 상태가 64개라 티커·폴링 등 지도와 무관한 이유로도 자주 리렌더되는데,
   * 그때마다 이 목록 전체가 재생성되고 React가 전부 diff했다.
   *
   * deps 설계:
   *  - htmlElementsData : deconflict가 참조를 유지하므로(htmlOverlayDeconflict.ts)
   *                       내용이 안 바뀌면 같은 배열 = 스킵된다. 두 최적화가 맞물린다.
   *  - htmlElement      : GlobeDashboard의 useCallback. 언어·고도가 바뀌면 새로 생성되므로
   *                       마커 DOM을 다시 만들어야 하는 시점과 정확히 일치한다.
   *  - mapBearingDeg    : 옆모습 실루엣(e/w)이 실제로 뒤집히는 기준
   *  - basemapMode      : 톤에 따라 팔레트가 달라짐
   *
   * 위치 접근자(htmlLat/Lng/Rotation/RotationAlignment)는 item만 보는 순수 함수라
   * ref로 최신값을 읽어도 안전하다 — deps에 넣으면 매 렌더 새 참조라 메모가 죽는다.
   */
  /** 방위에 따라 그림이 바뀌는 마커의 인덱스 — 보통 비어 있다(항공기·선박은 symbol 레이어로 이동) */
  const bearingMarkerIndices = useMemo(() => {
    if (!htmlElement) return EMPTY_HTML_MARKER_INDICES;
    const out: number[] = [];
    for (let i = 0; i < htmlElementsData.length; i += 1) {
      if (htmlMarkerNeedsBearing(htmlElementsData[i])) out.push(i);
    }
    return out.length > 0 ? out : EMPTY_HTML_MARKER_INDICES;
  }, [htmlElementsData, htmlElement]);
  const bearingMarkerIndexSet = useMemo(() => new Set(bearingMarkerIndices), [bearingMarkerIndices]);
  /** 방위가 필요한 마커가 없으면 0으로 고정 — 지도 회전마다 전체 메모가 다시 돌지 않는다 */
  const htmlMarkerBearing = htmlMarkerBearingDependency(htmlElementsData, mapBearingDeg);

  /**
   * HTML 마커 목록 — **메모이제이션 필수**.
   *
   * 이 map은 화면 마커 수만큼 <Marker> JSX를 만든다. GlobeDashboard는
   * 상태가 64개라 티커·폴링 등 지도와 무관한 이유로도 자주 리렌더되는데,
   * 그때마다 이 목록 전체가 재생성되고 React가 전부 diff했다.
   *
   * deps 설계:
   *  - htmlElementsData : deconflict가 참조를 유지하므로(htmlOverlayDeconflict.ts)
   *                       내용이 안 바뀌면 같은 배열 = 스킵된다. 두 최적화가 맞물린다.
   *  - htmlElement      : GlobeDashboard의 useCallback. 언어·고도가 바뀌면 새로 생성되므로
   *                       마커 DOM을 다시 만들어야 하는 시점과 정확히 일치한다.
   *  - basemapMode      : 톤에 따라 팔레트가 달라짐
   *  - bearingMarkerIndexSet : 방위가 필요한 마커가 바뀔 때만 바뀐다
   *
   * mapBearingDeg는 여기 묶지 않는다 — 방위가 필요한 마커는 아래 bearingHtmlMarkerNodes만
   * 다시 만들고, 나머지 마커(대부분)는 5° 회전마다 재생성하지 않는다.
   * 위치 접근자(htmlLat/Lng/Rotation/RotationAlignment)는 item만 보는 순수 함수라
   * ref로 최신값을 읽어도 안전하다 — deps에 넣으면 매 렌더 새 참조라 메모가 죽는다.
   */
  const htmlMarkerNodes = useMemo(() => {
    if (!htmlElement) return null;
    const ctx: HtmlMarkerRenderContext = {
      ...htmlAccessorsRef.current,
      htmlElement,
      basemapMode,
      uiLang,
    };
    return htmlElementsData.map((item, index) =>
      bearingMarkerIndexSet.has(index) ? null : renderHtmlMarkerNode(item, index, 0, ctx),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [htmlElementsData, htmlElement, basemapMode, uiLang, bearingMarkerIndexSet]);

  /** 방위에 따라 그림이 바뀌는 마커만 5° 회전마다 다시 만든다 — 보통 비어 있어 아무 일도 안 한다 */
  const bearingHtmlMarkerNodes = useMemo(() => {
    if (!htmlElement || bearingMarkerIndices.length === 0) return null;
    const ctx: HtmlMarkerRenderContext = {
      ...htmlAccessorsRef.current,
      htmlElement,
      basemapMode,
      uiLang,
    };
    return bearingMarkerIndices.map((index) =>
      renderHtmlMarkerNode(htmlElementsData[index], index, mapBearingDeg, ctx),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bearingMarkerIndices, htmlElement, basemapMode, uiLang, htmlMarkerBearing]);

  /** 지구 전체가 보이는 줌에서는 빨간별(전략태세)처럼 숨기고, 확대해야 보인다 */
  const globalOverviewZoom = isGlobalOverviewZoom(mapZoom);

  /** 전략 핵시설 — 검은 원 + 검은 별 마커 (토글 ON이면 라이트·일반 모드 모두) */
  const strategicNuclearMarkerNodes = useMemo(() => {
    if (!showStrategicNuclearSites || globalOverviewZoom) return null;
    return STRATEGIC_NUCLEAR_SITES.map((site) => {
      const facilityId = `snuc:${site.id}`;
      const selected = selectedGroundFacilityId === facilityId;
      const sig = `${site.id}|${uiLang}|${selected ? "1" : "0"}`;
      return (
        <Marker
          key={`strategic-nuclear-${site.id}`}
          longitude={site.lng}
          latitude={site.lat}
          anchor="center"
          opacityWhenCovered={0}
        >
          <div
            ref={(node) => {
              if (!node) return;
              if (node.dataset.markerSig === sig && node.childElementCount > 0) return;
              node.replaceChildren();
              node.appendChild(
                createStrategicNuclearMarkerElement(site, uiLang, {
                  selected,
                  onClick: handleSelectStrategicNuclearSite,
                }),
              );
              node.dataset.markerSig = sig;
            }}
          />
        </Marker>
      );
    });
  }, [
    showStrategicNuclearSites,
    globalOverviewZoom,
    uiLang,
    selectedGroundFacilityId,
    handleSelectStrategicNuclearSite,
  ]);

  /** entryOrbitCamera 와 동일 — 맵 마운트·configureGlobe 사이 카메라 점프 방지 */
  const initialCamera = globeViewToMapLibre(entryOrbitCamera());

  return (
    <div
      ref={mapContainerRef}
      className="relative h-full w-full"
      style={{ backgroundColor: backgroundColor as string }}
      {...{ [GLOBE_OVERVIEW_ATTR]: overviewAttr }}
    >
      {mapInitFailed ? (
        <MapInitFailedOverlay onRetry={handleContextRetry} />
      ) : contextLost ? (
        <WebglContextLostOverlay onRetry={handleContextRetry} gpuBlocked={gpuBlocked} />
      ) : null}
      {basemapMode !== "terrain" && extrasFit ? (
        <StarField mapRef={mapRef} mapLoaded={mapLoaded} active={!ultraLite} />
      ) : null}
      <Map
        ref={mapRef}
        maxPitch={MAX_LOOK_UP_PITCH}
        mapStyle={mapStyleUrl}
        /**
         * 초기 style.json 이 커밋되기 전에 한 번 지난다 — 지구본 투영 주입과
         * OpenFreeMap Dark 의 없는 sprite 이름(circle-11 → circle_11) 보정을 여기서 건다.
         * setStyle 로 바꿀 때는 handleLoad 의 setStyle 래퍼가 같은 변환을 건다.
         */
        transformStyle={(prev, next) =>
          transformBasemapStyle(prev, next as unknown as Record<string, unknown>) as typeof next
        }
        /** style.json 이 막 들어온 순간 — 아이콘 누락 해결기를 가장 먼저 건다 */
        onStyleData={handleMapStyleData}
        initialViewState={{
          longitude: initialCamera.longitude,
          latitude: initialCamera.latitude,
          zoom: initialCamera.zoom,
          pitch: initialCamera.pitch,
          bearing: initialCamera.bearing,
        }}
        style={{ width: "100%", height: "100%" }}
        attributionControl={false}
        renderWorldCopies={false}
        maxTileCacheSize={mapTileCacheCap(ultraLite)}
        /**
         * ⚠️ `preserveDrawingBuffer`를 여기에 다시 넣지 말 것.
         * 매 프레임 백버퍼 보존을 강제해 브라우저의 스왑 최적화를 통째로 끈다
         * (내장 GPU 기준 프레임 예산 20~40% 손실). 공유 캡처 한 번을 위해
         * 100% 시간 동안 비용을 내는 구조였다.
         * 캡처는 methods.captureFrame() — 필요한 순간에만 triggerRepaint 후
         * render 콜백 안에서 읽는다. (mapGlobeRef.ts)
         *
         * globe projection은 style 객체에 미리 주입하고, handleLoad에서 setProjection으로 고정한다.
         */
        /**
         * `interactiveLayerIds`는 여기 넘기지 않는다. 넘기면 react-map-gl이 mousemove마다
         * queryRenderedFeatures를 돌린다 — 드래그·줌 중에도 매 픽셀. 픽킹은 우리가
         * handleMapMouseMove/applyHoverAt에서 50ms 스로틀로 하고, 클릭은 handleMapClick에서 한다.
         * 커서도 마찬가지로 applyCursor가 캔버스에 직접 쓴다.
         */
        pixelRatio={pixelRatio}
        onLoad={handleLoad}
        onError={handleMapError}
        onMove={handleMove}
        onClick={handleMapClick}
        onMouseMove={handleMapMouseMove}
        /** 지도 밖으로 나갈 때 — 예전에는 라이브러리의 합성 mouseleave가 이 역할을 했다 */
        onMouseOut={handleMapMouseLeave}
      >
        {/* DEM — 상시 소스, exaggeration만 모드별로 조절 */}
        <Source
          id={BASEMAP_SOURCE_IDS.terrain}
          type="raster-dem"
          tiles={[AWS_TERRARIUM_TILES]}
          tileSize={256}
          maxzoom={15}
          attribution={AWS_TERRARIUM_ATTRIBUTION}
          {...({ encoding: "terrarium" } as Record<string, unknown>)}
        />

        {/* 전 세계 야경 — Natural Earth 도시 점·면적·고속도로를 벡터로 칠한다. 위성 타일이 아니라 확대해도 깨지지 않는다.
            약한 기기는 도시 점·면적·큰 고속도로만 받는다. 세기는 아래 effect가 밤의 정도로 맞춘다.
            소스·레이어는 늘 붙여 두고 Ultra-Lite에서는 보이기와 받는 파일만 바꾼다 */}
        {showNightSide
          ? ALL_NIGHT_LIGHTS_SOURCE_KEYS.map((key) =>
              !mountedNightLights.includes(key) ? null : (
              <Source
                key={NIGHT_LIGHTS_SOURCE_IDS[key]}
                id={NIGHT_LIGHTS_SOURCE_IDS[key]}
                type="geojson"
                data={
                  (liteNightLights && (key === "roadsMinor" || key === "glow")) || (!liteNightLights && key === "heat")
                    ? EMPTY_NIGHT_LIGHTS_FC
                    : NIGHT_LIGHTS_SOURCE_URLS[key]
                }
              >
                {NIGHT_LIGHTS_GLOBAL_SPECS.filter((spec) => spec.source === key).map(
                  (spec) => (
                    <LooseLayer
                      key={spec.id}
                      {...({
                        id: spec.id,
                        type: spec.kind,
                        layout: {
                          ...(spec.kind === "line"
                            ? { "line-cap": "round", "line-join": "round" }
                            : {}),
                          visibility: (liteNightLights ? !spec.lite : spec.liteOnly) ? "none" : "visible",
                        },
                        // 히트맵은 지구 전역 저배율에서만 그린다 — 고배율에서는 레이어를 숨겨 블러 패스를 아낀다
                        ...(spec.kind === "heatmap" ? { maxzoom: NIGHT_HEAT_MAX_ZOOM } : {}),
                        ...(spec.filter || (liteNightLights && spec.kind === "heatmap")
                          ? { filter: liteNightLights && spec.kind === "heatmap" ? NIGHT_HEAT_LITE_FILTER : spec.filter }
                          : {}),
                        paint: {
                          ...spec.paint,
                          ...(spec.kind === "heatmap" && liteNightLights ? { "heatmap-weight": NIGHT_HEAT_LITE_WEIGHT } : {}),
                          [nightLightsOpacityProp(spec)]: nightLightsGlobalOpacity(spec, null),
                        },
                      } as Record<string, unknown>)}
                    />
                  ),
                )}
              </Source>
              ),
            )
          : null}

        {/* 도시의 지리적 경계 — 바탕지도 타일의 시가지 면을 흐리게. 줌 6.5부터 나타난다.
            스타일에 있는 OpenFreeMap planet 벡터 소스(openmaptiles)를 그대로 재사용한다 —
            같은 타일을 별도 소스(basemap-city-footprint)로 한 번 더 받으면 줌 6.5 이상 팬·줌마다
            벡터 타일을 두 벌 요청·파싱하게 되어 지형 모드 렌더링이 느려진다. 스타일에 그 소스가
            없을 때만 폴백 소스를 단다. */}
        {reusableBuildingSourceId === undefined ? null : reusableBuildingSourceId !== null ? (
          <>
            <LooseLayer
              {...(cityFootprintLayer(basemapMode === "terrain" ? "terrain" : "intel") as Record<string, unknown>)}
              source={reusableBuildingSourceId}
              layout={{ visibility: ultraLite ? "none" : "visible" }}
            />
            {renderCityGlowLayers(reusableBuildingSourceId)}
          </>
        ) : (
          <Source
            id={CITY_FOOTPRINT_SOURCE_ID}
            type="vector"
            url={OPENFREEMAP_PLANET_URL}
            attribution={OPENFREEMAP_ATTRIBUTION}
          >
            <Layer
              id={CITY_FOOTPRINT_LAYER_ID}
              type="fill"
              layout={{ visibility: ultraLite ? "none" : "visible" }}
              {...(cityFootprintLayer(basemapMode === "terrain" ? "terrain" : "intel") as Record<string, unknown>)}
            />
            {renderCityGlowLayers()}
          </Source>
        )}

        {showOsmBuildings && ionToken ? (
          <OsmBuildingsOverlay accessToken={ionToken} />
        ) : null}

        {/* 지형 모드 · 고줌 3D 건물 — 스타일에 planet 벡터 소스가 있으면 재사용하고, 없을 때만 OpenFreeMap 폴백 소스를 단다 */}
        {showVectorBuildings && reusableBuildingSourceId !== undefined ? (
          reusableBuildingSourceId !== null ? (
            <LooseLayer {...vectorBuildingLayerProps} source={reusableBuildingSourceId} />
          ) : (
            <Source
              id={BASEMAP_SOURCE_IDS.buildings}
              type="vector"
              url={OPENFREEMAP_PLANET_URL}
              attribution={OPENFREEMAP_ATTRIBUTION}
            >
              <LooseLayer {...vectorBuildingLayerProps} />
            </Source>
          )
        ) : null}

        {/* 항상 마운트 — 토글 OFF는 EMPTY_POLYGON_FC로 setData만 (removeSource/addSource 없음) */}
        <Source id="map-polygons" type="geojson" data={polygonsGeoJson}>
            <Layer
              id="map-polygons-fill"
              type="fill"
              paint={{
                "fill-color": ["get", "fill"],
                "fill-opacity": ["get", "fillOpacity"],
              }}
            />
            <Layer
              id="map-polygons-line"
              type="line"
              paint={{
                "line-color": ["get", "stroke"],
                "line-width": 1.1,
                "line-opacity": 0.85,
              }}
            />
        </Source>

        {axisSatelliteCountriesGeoJson.features.length > 0 ? (
          <Source
            id="axis-satellite-countries-source"
            type="geojson"
            data={axisSatelliteCountriesGeoJson}
            tolerance={BLOC_GEOJSON_TOLERANCE}
            buffer={64}
          >
            <Layer
              id="axis-satellite-countries-fill"
              type="fill"
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "#dc2626"],
                "fill-opacity": blocFillOpacity(0.06),
                "fill-antialias": true,
              }}
            />
            <Layer
              id="axis-satellite-countries-outline"
              type="line"
              layout={{
                "line-join": "round",
                "line-cap": "round",
              }}
              paint={{
                "line-color": ["coalesce", ["get", "stroke"], "rgba(248,113,113,0.55)"],
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  2,
                  0.45,
                  6,
                  0.85,
                  10,
                  1.2,
                ],
                "line-opacity": blocOutlineOpacity(0.75),
              }}
            />
          </Source>
        ) : null}

        {axisHubCountriesGeoJson.features.length > 0 ? (
          <Source
            id="axis-hub-countries-source"
            type="geojson"
            data={axisHubCountriesGeoJson}
            tolerance={BLOC_GEOJSON_TOLERANCE}
            buffer={64}
          >
            <Layer
              id="axis-hub-countries-fill"
              type="fill"
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "#dc2626"],
                "fill-opacity": blocFillOpacity(0.08),
                "fill-antialias": true,
              }}
            />
            <Layer
              id="axis-hub-countries-outline"
              type="line"
              layout={{
                "line-join": "round",
                "line-cap": "round",
              }}
              paint={{
                "line-color": ["coalesce", ["get", "stroke"], "rgba(248,113,113,0.9)"],
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  2,
                  0.6,
                  6,
                  1.1,
                  10,
                  1.6,
                ],
                "line-opacity": blocOutlineOpacity(0.92),
              }}
            />
          </Source>
        ) : null}

        {alliedBlocCountriesGeoJson.features.length > 0 ? (
          <Source
            id="allied-bloc-countries-source"
            type="geojson"
            data={alliedBlocCountriesGeoJson}
            tolerance={BLOC_GEOJSON_TOLERANCE}
            buffer={64}
          >
            <Layer
              id="allied-bloc-countries-fill"
              type="fill"
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "#3b82f6"],
                "fill-opacity": blocFillOpacity(0.07),
                "fill-antialias": true,
              }}
            />
            <Layer
              id="allied-bloc-countries-outline"
              type="line"
              layout={{
                "line-join": "round",
                "line-cap": "round",
              }}
              paint={{
                "line-color": ["coalesce", ["get", "stroke"], "rgba(96,165,250,0.9)"],
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  2,
                  0.5,
                  6,
                  0.9,
                  10,
                  1.3,
                ],
                "line-opacity": blocOutlineOpacity(0.85),
              }}
            />
          </Source>
        ) : null}

        {/* 진영 모드 ② 스윙 및 브릭스 — 앰버·골드 국토 면(서방/반서방 색과 분리) */}
        {swingBlocCountriesGeoJson.features.length > 0 ? (
          <Source
            id="swing-bloc-countries-source"
            type="geojson"
            data={swingBlocCountriesGeoJson}
            tolerance={BLOC_GEOJSON_TOLERANCE}
            buffer={64}
          >
            <Layer
              id="swing-bloc-countries-fill"
              type="fill"
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "#f59e0b"],
                "fill-opacity": blocFillOpacity(0.2),
                "fill-antialias": true,
              }}
            />
            <Layer
              id="swing-bloc-countries-outline"
              type="line"
              layout={{
                "line-join": "round",
                "line-cap": "round",
              }}
              paint={{
                "line-color": ["coalesce", ["get", "stroke"], "rgba(245,158,11,0.92)"],
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  2,
                  0.6,
                  6,
                  1.0,
                  10,
                  1.4,
                ],
                "line-opacity": blocOutlineOpacity(0.9),
              }}
            />
          </Source>
        ) : null}

        {/* 항상 마운트 — 케이블·항로·배관·훈련구역 토글은 pathsGeoJson setData 한 번으로 끝난다 */}
        <Source
          id="map-paths-source"
          type="geojson"
          data={pathsGeoJson}
          lineMetrics
        >
            {/*
              4 인프라 이중 발광선 (2027-01-01) — 아래층 glow: 굵고 반투명·블러
              (케이블·회랑 크림슨 / 파이프라인 웜 화이트). 위층은 아래 map-paths-solid 코어가 그린다.
              케이블·파이프·회랑 선을 켜는 것은 인프라(4) 모드뿐 — 다른 모드 프리셋이 이 레이어를 내린다.
            */}
            <Layer
              id="map-paths-infra-glow"
              type="line"
              filter={[
                "all",
                ["<=", ["get", "dashLength"], 0],
                ["in", ["get", "widthMode"], ["literal", ["cable", "pipeline", "corridor"]]],
                ["!=", ["get", "pathStyle"], "maritime-flow"],
                ["!=", ["get", "pathStyle"], "corridor-sea"],
                ["!=", ["get", "crinkCategory"], "pipeline"],
              ]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": INFRA_GLOW_COLOR_EXPR,
                "line-width": INFRA_GLOW_WIDTH_BY_ZOOM,
                "line-opacity": INFRA_GLOW_OPACITY_BY_ZOOM,
                "line-blur": INFRA_GLOW_BLUR_BY_ZOOM,
              }}
            />
            {/* 실선 — data-driven dasharray 없이 (DFC/BRI 등).
                CRINK pipeline은 아래 glow+core 전용 레이어가 그리므로 여기서 제외
                (안 빼면 실선+글로우가 겹쳐 저줌에서 과하게 밝아짐).
                상업 항로(maritime-flow)·전략 해상 구간(corridor-sea)은 전용 레이어. */}
            <Layer
              id="map-paths-solid"
              type="line"
              filter={[
                "all",
                ["<=", ["get", "dashLength"], 0],
                ["!=", ["get", "crinkCategory"], "pipeline"],
                ["!=", ["get", "pathStyle"], "maritime-flow"],
                ["!=", ["get", "pathStyle"], "corridor-sea"],
              ]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": PATH_LINE_WIDTH_BY_ZOOM,
                // OSINT 3계열 위계(2026-12-27) — 케이블·배관은 가늘고 옅게 뒤로, 나머지 선은 앞에
                "line-opacity": [
                  "match",
                  ["get", "widthMode"],
                  "cable",
                  0.36,
                  "pipeline",
                  0.42,
                  "corridor",
                  0.5,
                  "flow",
                  0.78,
                  0.92,
                ],
                "line-blur": 0,
              }}
            />
            {/* 점선 — 추정·미확인·장애 우회·축 해상 환승 등. 상업 항로·전략 해상 전용 레이어 제외 */}
            <Layer
              id="map-paths-dashed"
              type="line"
              filter={[
                "all",
                [">", ["get", "dashLength"], 0],
                ["!=", ["get", "kind"], "maritime-route"],
                ["!=", ["get", "pathStyle"], "maritime-flow"],
                ["!=", ["get", "pathStyle"], "corridor-sea"],
              ]}
              layout={{
                "line-cap": "butt",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": PATH_LINE_WIDTH_BY_ZOOM,
                "line-opacity": [
                  "match",
                  ["get", "widthMode"],
                  "cable",
                  0.34,
                  "pipeline",
                  0.4,
                  "corridor",
                  0.46,
                  "flow",
                  0.74,
                  0.9,
                ],
                "line-dasharray": [2, 1.2],
              }}
            />
            {/* 상업 해상 항로(shipping-lane · PortWatch maritime-route) — 부드러운 실선 리본.
                2026-12-27 「해상항로 레이어는 끊어지게 말고 부드럽게」:
                #1326 이후 0.4px 코어 + 저투명도가 겹쳐 서브픽셀 점선처럼 끊겨 보였던 것을
                - 코어: widthMode "maritime"(0.85~1.4px, ≤1.4px 상한 유지) · opacity 0.9 · 작은 blur
                - 후광: 1.9~2.8px · 은은한 opacity · blur로 코어 가장자리를 감싼다
                - 둘 다 line-cap/line-join round, dasharray 없음(점선 레이어가 아니다) */}
            <Layer
              id="map-paths-maritime-glow"
              type="line"
              filter={["==", ["get", "pathStyle"], "maritime-flow"]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": MARITIME_GLOW_LINE_WIDTH_BY_ZOOM,
                "line-opacity": MARITIME_GLOW_OPACITY_BY_ZOOM,
                "line-blur": MARITIME_GLOW_BLUR_BY_ZOOM,
              }}
            />
            <Layer
              id="map-paths-maritime"
              type="line"
              filter={["==", ["get", "pathStyle"], "maritime-flow"]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                // widthMode "maritime" — 0.85~1.4px(상한 유지). 지도식은 buildPathsGeoJson 참조
                "line-width": PATH_LINE_WIDTH_BY_ZOOM,
                // 색 alpha(≈0.46)와 곱해져 실효 0.41 — 겹쳐도 밀도로 읽히는 얇은 실선
                "line-opacity": 0.9,
                "line-blur": MARITIME_CORE_BLUR_BY_ZOOM,
              }}
            />
            {/*
              CRINK 가스·석유 파이프라인(showCrinkInfraPipeline) — OpenGridWorks류
              "화려한 그리드" 참고 후 채택한 blur-halo + sharp-core 2겹 구성.
              maritime-glow와 동일 패턴: 넓고 흐린 halo를 먼저, 얇고 또렷한 core를
              나중에 그린다. 저줌에서는 halo가 거의 안 보이게(opacity ~0.12) 해서
              눈아픔(가산혼합 남용) 우려를 피하고, 줌인할수록만 또렷해지는 LOD.
              토글은 별도로 안 만들고 기존 레이어패널의 showCrinkInfraPipeline
              체크박스가 그대로 on/off 겸 LOD 진입 조건(crinkInfraVisibility 무장줌)
              역할을 한다 — 데이터가 없으면 필터를 통과하는 feature 자체가 없어 비용 0.
            */}
            <Layer
              id="map-paths-crink-pipeline-glow"
              type="line"
              filter={[
                "all",
                ["==", ["get", "kind"], "crink-infra"],
                ["==", ["get", "crinkCategory"], "pipeline"],
              ]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": CRINK_PIPELINE_GLOW_WIDTH_BY_ZOOM,
                "line-opacity": CRINK_PIPELINE_GLOW_OPACITY_BY_ZOOM,
                "line-blur": CRINK_PIPELINE_GLOW_BLUR_BY_ZOOM,
              }}
            />
            <Layer
              id="map-paths-crink-pipeline-solid"
              type="line"
              filter={[
                "all",
                ["==", ["get", "kind"], "crink-infra"],
                ["==", ["get", "crinkCategory"], "pipeline"],
              ]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": CRINK_PIPELINE_WIDTH_BY_ZOOM,
                "line-opacity": 0.88,
                "line-blur": 0,
              }}
            />
            {/*
              고압 송전선(power-line) glow — pipeline과 동일 halo+core 2단 패턴이지만
              "전기" 느낌을 주려고 core를 더 가늘고 밝은 백색-시안으로, halo는 더 넓고
              은은하게 잡았다(줌아웃 시 그리드 전체가 옅은 빛망처럼 보이도록). 데이터가
              없으면(showCrinkInfraPowerLine 기본 OFF, 실추출 전) 필터 통과 feature가
              없어 비용 0 — pipeline 레이어와 동일한 이유로 별도 토글 UI 불필요.
            */}
            <Layer
              id="map-paths-crink-power-line-glow"
              type="line"
              filter={[
                "all",
                ["==", ["get", "kind"], "crink-infra"],
                ["==", ["get", "crinkCategory"], "power-line"],
              ]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": CRINK_POWER_GLOW_WIDTH_BY_ZOOM,
                "line-opacity": CRINK_POWER_GLOW_OPACITY_BY_ZOOM,
                "line-blur": CRINK_POWER_GLOW_BLUR_BY_ZOOM,
              }}
            />
            <Layer
              id="map-paths-crink-power-line-solid"
              type="line"
              filter={[
                "all",
                ["==", ["get", "kind"], "crink-infra"],
                ["==", ["get", "crinkCategory"], "power-line"],
              ]}
              layout={{
                "line-cap": "round",
                "line-join": "round",
              }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": CRINK_POWER_WIDTH_BY_ZOOM,
                "line-opacity": 0.92,
                "line-blur": 0,
              }}
            />
            {/*
              선 위 짧은 이름표 (2027-01-01) — 해저케이블·파이프라인·항로·전략 회랑의 이름.
              symbol-placement: line 으로 선을 따라가고, allow-overlap: false 로 겹치는 이름표는 버린다.
              symbol-sort-key(labelRank) 우선순위 — 회랑 → 케이블 → 파이프 → 항로 순.
            */}
            <Layer
              id="map-paths-labels"
              type="symbol"
              filter={["has", "label"]}
              layout={{
                "symbol-placement": "line",
                "symbol-spacing": 360,
                "text-field": [
                  "step",
                  ["zoom"],
                  ["case", ["<=", ["get", "labelRank"], 16], ["get", "label"], ""],
                  3.2,
                  ["case", ["<=", ["get", "labelRank"], 28], ["get", "label"], ""],
                  5.6,
                  ["get", "label"],
                ],
                "text-size": ["interpolate", ["linear"], ["zoom"], 2, 9, 6, 10, 10, 11],
                "text-offset": [0, -0.5],
                "text-anchor": "bottom",
                "text-rotation-alignment": "map",
                "text-pitch-alignment": "viewport",
                "text-keep-upright": true,
                "text-max-angle": 30,
                "text-optional": true,
                "text-allow-overlap": false,
                "text-ignore-placement": false,
                "text-padding": 2,
                "symbol-sort-key": ["get", "labelRank"],
                "text-font": ["Noto Sans Regular"],
                "text-max-width": 10,
              }}
              paint={{
                "text-color": "rgba(226, 232, 240, 0.78)",
                "text-halo-color": "rgba(2, 6, 14, 0.85)",
                "text-halo-width": 1.1,
                "text-opacity": 0.9,
              }}
            />
        </Source>

        {crinkPointsGeoJson.features.length > 0 ? (
          <Source id="map-crink-points-source" type="geojson" data={crinkPointsGeoJson}>
            {/* halo — circle-blur 가산 느낌 근사. 저줌에서 옅고, 줌인할수록 또렷 */}
            <Layer
              id="map-crink-points-glow"
              type="circle"
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": CRINK_POINTS_GLOW_RADIUS_BY_ZOOM,
                "circle-blur": 1.1,
                "circle-opacity": CRINK_POINTS_GLOW_OPACITY_BY_ZOOM,
              }}
            />
            <Layer
              id="map-crink-points-solid"
              type="circle"
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": CRINK_POINTS_RADIUS_BY_ZOOM,
                "circle-opacity": 0.92,
                "circle-stroke-width": 0.6,
                "circle-stroke-color": "rgba(8, 12, 24, 0.65)",
              }}
            />
          </Source>
        ) : null}

        {focusFillGeoJson && focusFillGeoJson.features.length > 0 ? (
          <Source id="air-raid-focus-fill-source" type="geojson" data={focusFillGeoJson}>
            <Layer
              id="air-raid-focus-fill"
              type="fill"
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "rgba(185, 28, 28, 0.28)"],
                "fill-opacity": ["coalesce", ["get", "fillOpacity"], 0.32],
              }}
            />
          </Source>
        ) : null}

        {priorityPathsGeoJson.features.length > 0 ? (
          <Source id="map-priority-paths-source" type="geojson" data={priorityPathsGeoJson}>
            <Layer
              id="map-priority-paths"
              type="line"
              paint={{
                "line-color": ["get", "color"],
                "line-width": PATH_LINE_WIDTH_BY_ZOOM,
                "line-opacity": 1,
              }}
            />
          </Source>
        ) : null}

        {/* 항상 마운트 — 인프라 점 토글은 pointsGeoJson setData 한 번으로 끝난다 */}
        <Source id="map-points-source" type="geojson" data={pointsGeoJson}>
            {/* 2027-01-01 「은은하게」 지시 — 인프라 점 글로우는 작고 또렷한 pinpoint 빛(반지름 2~5.2px · blur 0.55) */}
            <Layer
              id="map-points-glow"
              type="circle"
              filter={["==", ["get", "glow"], 1]}
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": GLOW_HALO_RADIUS_BY_ZOOM as never,
                "circle-blur": 0.55,
                "circle-opacity": GLOW_HALO_OPACITY_BY_ZOOM as never,
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="map-points"
              type="circle"
              filter={["!", ["has", "icon"]]}
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": CIRCLE_RADIUS_BY_ZOOM,
                "circle-opacity": 0.92,
                "circle-stroke-width": pointStrokeWidth,
                "circle-stroke-color": pointStrokeColor,
              }}
            />
            {/* 미군기지 — 전 줌에서 작은 성조기 (다른 군사기지는 map-points의 작은 점) */}
            <Layer
              id="map-us-base-flags"
              type="symbol"
              filter={["==", ["get", "icon"], US_MILITARY_BASE_FLAG_ICON_ID]}
              layout={{
                "icon-image": US_MILITARY_BASE_FLAG_ICON_ID,
                "icon-size": ["interpolate", ["linear"], ["zoom"], 1.5, 0.42, 4, 0.5, 7, 0.65, 10, 0.95],
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-anchor": "center",
              }}
              paint={{
                "icon-opacity": 0.95,
              }}
            />
            <Layer
              id="map-gem-facilities"
              type="symbol"
              filter={[
                "all",
                ["has", "icon"],
                ["!=", ["get", "icon"], US_MILITARY_BASE_FLAG_ICON_ID],
              ]}
              layout={{
                "icon-image": ["get", "icon"],
                // 인프라 아이콘은 지구 전체에서도 또렷하게, 가까이 갈수록 커진다
                "icon-size": ["interpolate", ["linear"], ["zoom"], 1.5, 0.18, 4, 0.24, 7, 0.34, 10, 0.5],
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-anchor": "center",
              }}
              paint={{
                "icon-opacity": 0.95,
              }}
            />
            {/*
              지구본 위 짧은 이름표 (2027-01-01 「범례말고 지구본에서 바로 뭔지 보일 수 있게」)
              — 시설 점(LNG·정유·데이터센터·IXP·해협 등)의 이름만, 겹치면 안 그린다.
              text-allow-overlap: false + symbol-sort-key(labelRank) 로 충돌 없는 것만 남긴다.
              낮은 줌에서는 우선순위 높은 이름표만(text-field step 로 빈 문자열), 호버 카드는 그대로 주인공.
            */}
            <Layer
              id="map-points-labels"
              type="symbol"
              filter={["has", "label"]}
              layout={{
                "text-field": [
                  "step",
                  ["zoom"],
                  ["case", ["<=", ["get", "labelRank"], 8], ["get", "label"], ""],
                  3.4,
                  ["case", ["<=", ["get", "labelRank"], 16], ["get", "label"], ""],
                  5.2,
                  ["case", ["<=", ["get", "labelRank"], 24], ["get", "label"], ""],
                  7.5,
                  ["get", "label"],
                ],
                "text-size": ["interpolate", ["linear"], ["zoom"], 1.5, 9, 5, 10, 9, 11],
                "text-offset": [0, 0.95],
                "text-anchor": "top",
                "text-optional": true,
                "text-allow-overlap": false,
                "text-ignore-placement": false,
                "text-padding": 2,
                "symbol-sort-key": ["get", "labelRank"],
                "text-font": ["Noto Sans Regular"],
                "text-max-width": 10,
              }}
              paint={{
                "text-color": "rgba(226, 232, 240, 0.78)",
                "text-halo-color": "rgba(2, 6, 14, 0.85)",
                "text-halo-width": 1.15,
                "text-opacity": 0.92,
              }}
            />
        </Source>

        {/*
         * VIINA 최근 72시간 사건 점 — 가장 새 날은 빨강, 하루 전 주황, 이틀 전 옅은 노랑.
         * 렌더 전용(viinaPolicy). 클릭·호버는 받지 않는다.
         */}
        {viinaEventDotsGeoJson.features.length > 0 ? (
          <Source id={VIINA_DOT_SOURCE_ID} type="geojson" data={viinaEventDotsGeoJson}>
            <Layer
              id={VIINA_DOT_LAYER_ID}
              type="circle"
              layout={VIINA_DOT_LAYOUT as never}
              paint={VIINA_DOT_PAINT as never}
            />
            <Layer
              id={VIINA_DOT_CALLOUT_LAYER_ID}
              type="symbol"
              minzoom={VIINA_DOT_CALLOUT_MIN_ZOOM}
              filter={VIINA_DOT_CALLOUT_FILTER as never}
              layout={VIINA_DOT_CALLOUT_LAYOUT as never}
              paint={VIINA_DOT_CALLOUT_PAINT as never}
            />
          </Source>
        ) : null}

        {/*
         * GDELT 위치 핀 — DOM Marker가 아니라 symbol 레이어 (gdeltPinSymbols.ts).
         * 최대 164개(태그 100 + 핀 64)가 마커마다 SVG·transform을 돌던 것을 GPU 배치 하나로 대체한다.
         * 호버·클릭은 지도 픽킹(queryRenderedFeatures)이 이 레이어의 피처를 찾아 기존 핸들러로 넘긴다.
         */}
        {gdeltPinSymbolsGeoJson.features.length > 0 ? (
          <Source id={GDELT_PIN_SOURCE_ID} type="geojson" data={gdeltPinSymbolsGeoJson}>
            <Layer
              id={GDELT_PIN_LAYER_ID}
              type="symbol"
              layout={{
                "icon-image": ["get", "icon"],
                "icon-size": gdeltPinIconSizeExpression() as never,
                "icon-anchor": "bottom",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-pitch-alignment": "viewport",
                "icon-rotation-alignment": "viewport",
              }}
              paint={{
                "icon-opacity": 0.96,
              }}
            />
          </Source>
        ) : null}

        {/*
         * 항공기 — DOM Marker가 아니라 symbol 레이어.
         * 군용기 150 + 민항기 280 = 최대 430개가 프레임마다 project+transform을
         * 돌던 것을 GPU 배치 렌더 하나로 대체한다. (milAircraftSymbols.ts)
         */}
        {aircraftSymbolsGeoJson.features.length > 0 ? (
          <Source
            id={AIRCRAFT_SYMBOL_SOURCE_ID}
            type="geojson"
            data={aircraftSymbolsGeoJson}
          >
            <Layer
              id={AIRCRAFT_SYMBOL_LAYER_ID}
              type="symbol"
              layout={{
                "icon-image": ["get", "icon"],
                // 항공기 3,000대가 한 화면에 깔려도 뭉개지지 않게 줌아웃일수록 작게 +
                // 선택 시 scale 배수. 지구 전체(줌 ~1.5)에서 0.36배 → 줌 8 이상에서 기본 크기.
                "icon-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  1.5,
                  ["*", SYMBOL_SCALE, 0.36],
                  3,
                  ["*", SYMBOL_SCALE, 0.46],
                  5,
                  ["*", SYMBOL_SCALE, 0.66],
                  8,
                  ["*", SYMBOL_SCALE, 1],
                ],
                "icon-rotate": ["get", "rotate"],
                "icon-rotation-alignment": "map",
                "icon-pitch-alignment": "viewport",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-anchor": "center",
                // 근접 줌에서만 짧은 태그 — 전역 뷰는 실루엣만.
                // 전략 정찰·핵지휘기(RC-135S·WC-135R·E-6B)는 전역 줌에서도 태그를 붙여 별도 식별한다.
                // 정부 지휘기·전용기(E-4B 등, govCommand=1)는 전역 줌에서도 기종 배지(E-4B)를,
                // 근접 줌에서는 「E-4B · 콜사인」으로 붙인다.
                "text-field": [
                  "step",
                  ["zoom"],
                  [
                    "case",
                    ["==", ["get", "govCommand"], 1],
                    ["coalesce", ["get", "govLabel"], ""],
                    ["==", ["get", "strategicRecon"], 1],
                    ["coalesce", ["get", "tag"], ""],
                    "",
                  ],
                  5.2,
                  [
                    "case",
                    ["==", ["get", "govCommand"], 1],
                    [
                      "concat",
                      ["coalesce", ["get", "govLabel"], ""],
                      " · ",
                      ["coalesce", ["get", "tag"], ""],
                    ],
                    ["coalesce", ["get", "tag"], ""],
                  ],
                ],
                "text-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  5.2,
                  9,
                  8,
                  11,
                ],
                "text-offset": [0, 1.25],
                "text-anchor": "top",
                "text-optional": true,
                "text-allow-overlap": false,
                "text-ignore-placement": false,
                "text-font": ["Noto Sans Regular"],
                "text-max-width": 8,
              }}
              paint={{
                "icon-opacity": ["get", "opacity"],
                "text-color": [
                  "case",
                  ["==", ["get", "selected"], 1],
                  "rgba(250, 232, 200, 0.95)",
                  ["==", ["get", "govCommand"], 1],
                  "rgba(253, 224, 71, 0.98)",
                  ["==", ["get", "strategicRecon"], 1],
                  "rgba(251, 146, 60, 0.95)",
                  "rgba(226, 232, 240, 0.82)",
                ],
                "text-halo-color": "rgba(2, 6, 14, 0.78)",
                "text-halo-width": 1.15,
                "text-opacity": [
                  "case",
                  ["==", ["get", "tag"], ""],
                  0,
                  0.92,
                ],
              }}
            />
          </Source>
        ) : null}

        {/*
         * 충격파 연결선 아크 — 선택된 사건 좌표에서 가장 가까운 해협·물류 거점으로 이어지는 대권 호.
         * GeoJSON은 상위가 「선택된 사건이 있을 때만」 굽는다(shockwaveLinks.ts) —
         * 선택이 풀리면 features가 비어 소스·레이어를 아예 그리지 않는다.
         * 색은 피처 속성(color): 관측됨 호박색 · 직접 영향 미확인 하늘색.
         */}
        {shockwaveArcsGeoJson.features.length > 0 ? (
          <Source id={SHOCKWAVE_ARC_SOURCE_ID} type="geojson" data={shockwaveArcsGeoJson}>
            <Layer
              id={SHOCKWAVE_ARC_GLOW_LAYER_ID}
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": 8,
                "line-blur": 6,
                "line-opacity": 0.3,
              }}
            />
            <Layer
              id={SHOCKWAVE_ARC_LAYER_ID}
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  1.5,
                  1.4,
                  4,
                  2,
                  8,
                  3,
                ],
                "line-opacity": 0.92,
                "line-dasharray": [2, 1.4],
              }}
            />
          </Source>
        ) : null}

        {/*
         * 급유기·VIP 집결 기체 전용 — 보라색 비행 궤적 + 콜사인·등록번호 라벨.
         * 집결 경보에 포함된 기체만 들어온다(일반 군용기에는 그리지 않는다).
         * 선 기능은 관측 점이 2개 이상일 때만 상위에서 만들어진다 — 1점이면 점·라벨만.
         */}
        {tankerSurgeTrailsGeoJson.features.length > 0 ? (
          <Source
            id={TANKER_SURGE_TRAIL_SOURCE_ID}
            type="geojson"
            data={tankerSurgeTrailsGeoJson}
          >
            <Layer
              id={TANKER_SURGE_TRAIL_GLOW_LAYER_ID}
              type="line"
              filter={["==", ["get", "kind"], "trail"]}
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": TANKER_SURGE_TRAIL_GLOW_COLOR,
                "line-width": 9,
                "line-blur": 7,
                "line-opacity": 0.3,
              }}
            />
            <Layer
              id={TANKER_SURGE_TRAIL_LINE_LAYER_ID}
              type="line"
              filter={["==", ["get", "kind"], "trail"]}
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": TANKER_SURGE_TRAIL_COLOR,
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  1.5,
                  1.4,
                  5,
                  2.4,
                  8,
                  3,
                ],
                "line-opacity": 0.95,
              }}
            />
            <Layer
              id={TANKER_SURGE_TRAIL_POINT_LAYER_ID}
              type="circle"
              filter={["==", ["get", "kind"], "aircraft"]}
              paint={{
                "circle-radius": 3.2,
                "circle-color": "rgba(192, 132, 252, 0.22)",
                "circle-stroke-color": TANKER_SURGE_TRAIL_GLOW_COLOR,
                "circle-stroke-width": 1.2,
              }}
            />
            <Layer
              id={TANKER_SURGE_TRAIL_LABEL_LAYER_ID}
              type="symbol"
              filter={["==", ["get", "kind"], "aircraft"]}
              layout={{
                "text-field": ["get", "label"],
                "text-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  1.5,
                  9,
                  6,
                  11,
                  9,
                  12,
                ],
                "text-offset": [0, 1.5],
                "text-anchor": "top",
                "text-optional": true,
                "text-allow-overlap": false,
                "text-ignore-placement": false,
                "text-font": ["Noto Sans Regular"],
                "text-max-width": 9,
              }}
              paint={{
                "text-color": "#f3e8ff",
                "text-halo-color": "rgba(20, 8, 40, 0.9)",
                "text-halo-width": 1.2,
              }}
            />
          </Source>
        ) : null}

        {/*
         * 군용기·해군 함정 페이드아웃 항적(≤1.2px 얇은 선 · 오래된 점은 opacity 로 옅어지고 24h 창 밖은 사라짐)
         * + 서로 다른 진영이 같은 시각 창·근접 거리에서 관측된 곳의 스틸블루/앰버 링(호버 팝업).
         * 데이터는 상위에서 D1 이력(adsb_track_history · ais_position_history)만으로 굽는다 — 유료 API 0원.
         */}
        <MilTrackLayer
          active={!ultraLite}
          trails={milTrailsGeoJson}
          standoffs={milStandoffs}
          lang={uiLang}
        />

        {/*
         * 팔란티어 3단계 — 카메라 자동 디렉팅(등급별 flyTo·피치·이징, 입력 시 즉시 취소)과
         * 등급별 사운드 큐(Web Audio 합성 3종, 음소거·30초 유예 존중). 둘 다 상태·리렌더 0회.
         */}
        <CameraDirectorLayer enabled lite={liteMode} />
        <TacticalCueLayer enabled />

        {/*
         * 선박(AIS) — DOM Marker가 아니라 symbol 레이어. (aisVesselSymbols.ts)
         * 두 레이어로 나눈다:
         *   - heading: 일반 상선·수상전투함(B안 전술 화살표형)·항모·잠수함·위장선 —
         *     icon-rotate로 실제 회전(항공기와 동일)
         *   - aspect : 위장선 느낌표 배지 전용 — 회전 고정 0, viewport 정렬
         *     (수상전투함이 heading 레이어로 빠지면서 옆모습 E/W 교체 레이어가 아니게 됐다)
         */}
        {aisSymbolModel.headingGeojson.features.length > 0 ? (
          <Source
            id={AIS_HEADING_SYMBOL_SOURCE_ID}
            type="geojson"
            data={aisSymbolModel.headingGeojson}
          >
            <Layer
              id="ais-heading-incident-ring"
              type="circle"
              filter={[">", ["get", "incident"], 0]}
              paint={INCIDENT_RING_PAINT}
            />
            <Layer
              id={AIS_HEADING_SYMBOL_LAYER_ID}
              type="symbol"
              layout={{
                "icon-image": ["get", "icon"],
                "icon-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  // 전역뷰(줌 ~1.5)에서 1,500척이 뭉개지지 않게 작게, 줌 7에서 기본 크기
                  1.5,
                  ["*", SYMBOL_SCALE, 0.45],
                  3,
                  ["*", SYMBOL_SCALE, 0.6],
                  5,
                  ["*", SYMBOL_SCALE, 0.8],
                  7,
                  ["*", SYMBOL_SCALE, 1],
                ],
                "icon-rotate": ["get", "rotate"],
                "icon-rotation-alignment": "map",
                // 조감 실루엣이 카메라 쪽으로 서면 바다 위에 떠 보인다 — 지표면에 눕힌다
                "icon-pitch-alignment": "map",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-anchor": "center",
                "text-field": [
                  "step",
                  ["zoom"],
                  "",
                  5.2,
                  ["coalesce", ["get", "tag"], ""],
                ],
                "text-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  5.2,
                  9,
                  8,
                  11,
                ],
                "text-offset": [0, 1.2],
                "text-anchor": "top",
                "text-optional": true,
                "text-allow-overlap": false,
                "text-ignore-placement": false,
                "text-font": ["Noto Sans Regular"],
                "text-max-width": 9,
              }}
              paint={{
                "icon-opacity": ["get", "opacity"],
                "text-color": [
                  "case",
                  ["==", ["get", "selected"], 1],
                  "rgba(200, 245, 230, 0.95)",
                  "rgba(203, 213, 225, 0.85)",
                ],
                "text-halo-color": "rgba(2, 6, 14, 0.78)",
                "text-halo-width": 1.1,
                "text-opacity": [
                  "case",
                  ["==", ["get", "tag"], ""],
                  0,
                  0.9,
                ],
              }}
            />
          </Source>
        ) : null}

        {aisSymbolModel.aspectGeojson.features.length > 0 ? (
          <Source
            id={AIS_ASPECT_SYMBOL_SOURCE_ID}
            type="geojson"
            data={aisSymbolModel.aspectGeojson}
          >
            <Layer
              id="ais-aspect-incident-ring"
              type="circle"
              filter={[">", ["get", "incident"], 0]}
              paint={INCIDENT_RING_PAINT}
            />
            <Layer
              id={AIS_ASPECT_SYMBOL_LAYER_ID}
              type="symbol"
              layout={{
                "icon-image": ["get", "icon"],
                "icon-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  // 전역뷰(줌 ~1.5)에서 1,500척이 뭉개지지 않게 작게, 줌 7에서 기본 크기
                  1.5,
                  ["*", SYMBOL_SCALE, 0.45],
                  3,
                  ["*", SYMBOL_SCALE, 0.6],
                  5,
                  ["*", SYMBOL_SCALE, 0.8],
                  7,
                  ["*", SYMBOL_SCALE, 1],
                ],
                // aspect 레이어는 이제 위장선 느낌표 배지 전용 — 회전하지 않도록 viewport 정렬·rotate 0
                "icon-rotate": ["get", "rotate"],
                "icon-rotation-alignment": "viewport",
                "icon-pitch-alignment": "viewport",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                // 위장선 느낌표 배지 — 기존 레이어 앵커 그대로(바꾸면 배지 위치가 움직인다)
                "icon-anchor": "bottom",
                "text-field": [
                  "step",
                  ["zoom"],
                  "",
                  5.2,
                  ["coalesce", ["get", "tag"], ""],
                ],
                "text-size": 10,
                "text-offset": [0, 1.15],
                "text-anchor": "top",
                "text-optional": true,
                "text-allow-overlap": false,
                "text-ignore-placement": false,
                "text-font": ["Noto Sans Regular"],
                "text-max-width": 9,
              }}
              paint={{
                "icon-opacity": ["get", "opacity"],
                "text-color": [
                  "case",
                  ["==", ["get", "selected"], 1],
                  "rgba(250, 232, 200, 0.95)",
                  "rgba(203, 213, 225, 0.85)",
                ],
                "text-halo-color": "rgba(2, 6, 14, 0.78)",
                "text-halo-width": 1.1,
                "text-opacity": [
                  "case",
                  ["==", ["get", "tag"], ""],
                  0,
                  0.9,
                ],
              }}
            />
          </Source>
        ) : null}

        {/* 2026-12-27 필성 지시 — 뉴스 점은 지형(지형 베이스맵) 쪽에만 띄운다(「뉴스는 지형쪽에 뜨는걸로」).
            관측창은 야경 없이 신호·인프라 3계열만 남긴다. */}
        {basemapMode === "terrain" && flashNeonGeoJson.features.length > 0 ? (
          <Source id="flash-neon-source" type="geojson" data={flashNeonGeoJson}>
            {/* 속보 지점 네온 — 범주 색 후광 + 밝은 점. 최근 6시간(fresh)은 크고 밝게 깜빡이고, 오래된 건 작고 흐리게 남는다. */}
            {/* 눌림 영역 — 투명하지만 눌림 판정은 받는다. 반지름 20px(지름 40px, 손가락 끝보다 크게).
                시각 점은 3~5px라 정확히 맞히기 어려워서, 보이는 점보다 넉넉한 판정 영역을 둔다. */}
            <Layer
              id="flash-neon-hit"
              type="circle"
              paint={{
                "circle-color": "#000000",
                "circle-radius": 20,
                "circle-opacity": 0,
                "circle-pitch-alignment": "viewport",
              }}
            />
            {/* 호버 고리 — 누를 수 있다는 것을 클릭 전에 보여 준다 (feature-state) */}
            <Layer
              id="flash-neon-hover"
              type="circle"
              paint={{
                "circle-color": "rgba(0,0,0,0)",
                "circle-radius": 19,
                "circle-stroke-color": "rgba(255,255,255,0.92)",
                "circle-stroke-width": ["case", ["boolean", ["feature-state", "hover"], false], 2.2, 0],
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="flash-neon-glow"
              type="circle"
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": ["case", ["==", ["get", "fresh"], 1], 15, 9],
                "circle-blur": 1,
                "circle-opacity": ["case", ["==", ["get", "fresh"], 1], 0.55, 0.16],
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="flash-neon-selected"
              type="circle"
              filter={["==", ["get", "selected"], 1]}
              paint={{
                "circle-color": "rgba(0,0,0,0)",
                "circle-radius": 12,
                "circle-stroke-color": "rgba(255,255,255,0.95)",
                "circle-stroke-width": 1.8,
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="flash-neon"
              type="circle"
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": [
                  "case",
                  ["==", ["get", "fresh"], 1],
                  basemapMode === "terrain" ? 6.2 : 5,
                  basemapMode === "terrain" ? 5 : 4,
                ],
                "circle-stroke-color": "rgba(255,255,255,0.85)",
                "circle-stroke-width": ["case", ["==", ["get", "fresh"], 1], 1.2, 0.6],
                "circle-opacity": [
                  "case",
                  ["==", ["get", "fresh"], 1],
                  1,
                  basemapMode === "terrain" ? 0.88 : 0.75,
                ],
                "circle-pitch-alignment": "viewport",
              }}
            />
          </Source>
        ) : null}

        {liveuaStrikesGeoJson.features.length > 0 ? (
          <Source id="liveua-strikes-source" type="geojson" data={liveuaStrikesGeoJson}>
            {/* 불꽃만 — 작지만 밝게. 넓은 주황 후광 → 노란 후광 → 하얗게 달아오른 심(아이콘) 순으로 겹쳐 실제로 타는 점처럼 보이게 (깜빡임은 아래 이펙트).
                후광 위치는 불꽃 중심(아이콘 높이 × STRIKE_FLAME_CENTER_RATIO)에 맞춘다. */}
            <Layer
              id="liveua-strikes-bloom"
              type="circle"
              paint={{
                "circle-color": "#ff5a0a",
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 1.5, 11, 4, 13, 7, 16, 10, 21],
                "circle-blur": 1,
                "circle-opacity": 0.4,
                "circle-translate": ["interpolate", ["linear"], ["zoom"], 1.5, ["literal", [0, -6]], 10, ["literal", [0, -10]]],
                "circle-translate-anchor": "viewport",
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="liveua-strikes-glow"
              type="circle"
              paint={{
                "circle-color": "#ffd25a",
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 1.5, 5, 4, 6, 7, 7.5, 10, 10],
                "circle-blur": 0.8,
                "circle-opacity": 0.75,
                "circle-translate": ["interpolate", ["linear"], ["zoom"], 1.5, ["literal", [0, -6]], 10, ["literal", [0, -10]]],
                "circle-translate-anchor": "viewport",
                "circle-pitch-alignment": "viewport",
              }}
            />
            {/* 시설 피격 표시 — 불꽃 아래 하얀 고리. 일반 공습과 한눈에 구분된다 */}
            {/* 불꽃의 눌림 영역 — 불꽃 아이콘은 좌표 위쪽에 떠 있어(translate -6~-10px) 판정 원도 같이 올린다 */}
            <Layer
              id="liveua-strikes-hit"
              type="circle"
              paint={{
                "circle-color": "#000000",
                "circle-radius": 20,
                "circle-opacity": 0,
                "circle-translate": ["interpolate", ["linear"], ["zoom"], 1.5, ["literal", [0, -6]], 10, ["literal", [0, -10]]],
                "circle-translate-anchor": "viewport",
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="liveua-strikes-facility-ring"
              type="circle"
              filter={["==", ["get", "facility"], 1]}
              paint={{
                "circle-color": "rgba(0,0,0,0)",
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 1.5, 7, 4, 9, 7, 11, 10, 14],
                "circle-stroke-color": "rgba(248, 250, 252, 0.92)",
                "circle-stroke-width": 1.6,
                "circle-pitch-alignment": "viewport",
              }}
            />
            <Layer
              id="liveua-strikes-facility-label"
              type="symbol"
              filter={["==", ["get", "facility"], 1]}
              minzoom={3.2}
              layout={{
                "text-field": ["get", "facilityLabel"],
                "text-font": ["Noto Sans Regular"],
                "text-size": 11,
                "text-anchor": "top",
                "text-offset": [0, 0.9],
                "text-max-width": 12,
                "text-allow-overlap": false,
                "text-optional": true,
              }}
              paint={{
                "text-color": "rgba(248, 250, 252, 0.92)",
                "text-halo-color": "rgba(2, 6, 14, 0.85)",
                "text-halo-width": 1.2,
              }}
            />
            <Layer
              id="liveua-strikes"
              type="symbol"
              layout={{
                "icon-image": STRIKE_FLAME_ICON_ID,
                "icon-size": ["interpolate", ["linear"], ["zoom"], 1.5, 0.55, 4, 0.62, 7, 0.72, 10, 0.86],
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-anchor": "bottom",
                "icon-pitch-alignment": "viewport",
                "icon-rotation-alignment": "viewport",
              }}
              paint={{
                "icon-opacity": ["get", "flameOpacity"],
              }}
            />
          </Source>
        ) : null}
        {eventCallout && Number.isFinite(eventCallout.lat) && Number.isFinite(eventCallout.lng) ? (
          <Marker
            longitude={eventCallout.lng}
            latitude={eventCallout.lat}
            anchor="bottom"
            offset={[0, 6]}
            style={{ zIndex: 20 }}
          >
            <EventCalloutCard
              callout={eventCallout}
              en={uiLang === "en"}
              onClose={() => onDismissEventCallout?.()}
              onOpen={onOpenEventCallout ? () => onOpenEventCallout(eventCallout.id) : undefined}
              onHoverChange={onEventCalloutHover}
            />
          </Marker>
        ) : null}

        {/* 항상 마운트 — FIRMS 토글은 firmsGeoJson setData 한 번으로 끝난다 */}
        <Source id="firms-fires-source" type="geojson" data={firmsGeoJson}>
            <Layer
              id="firms-flame"
              type="symbol"
              layout={{
                "icon-image": ["get", "icon"],
                "icon-size": FIRMS_ICON_SIZE_BY_ZOOM,
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-anchor": "center",
                "icon-pitch-alignment": "viewport",
                "icon-rotation-alignment": "viewport",
              }}
              paint={{
                "icon-opacity": ["get", "iconOpacity"],
              }}
            />
        </Source>

        {/* 항상 마운트 — 열점·클러스터 링 토글은 ringsGeoJson setData 한 번으로 끝난다 */}
        <Source id="map-rings-source" type="geojson" data={ringsGeoJson}>
            <Layer
              id="map-rings-sea"
              type="circle"
              filter={["==", ["get", "sea"], 1]}
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": SEA_ALERT_RING_RADIUS_BY_ZOOM,
                "circle-opacity": SEA_ALERT_RING_OPACITY_BY_ZOOM,
                "circle-stroke-width": 1,
                "circle-stroke-color": ["get", "color"],
                "circle-stroke-opacity": 0.8,
              }}
            />
            <Layer
              id="map-rings"
              type="circle"
              filter={["!=", ["get", "sea"], 1]}
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": RING_RADIUS_BY_ZOOM,
                // 전역 저줌에서는 채움을 크게 낮추고 얇은 반투명 테두리 위주로 (2026-12-26)
                // 고줌에서도 12px 상한 링 + 0.7~1px 테두리 (2026-12-27)
                "circle-opacity": RING_FILL_OPACITY_BY_ZOOM,
                "circle-stroke-width": RING_STROKE_WIDTH_BY_ZOOM,
                "circle-stroke-color": ["get", "color"],
                "circle-stroke-opacity": RING_STROKE_OPACITY_BY_ZOOM,
              }}
            />
        </Source>

        {missileRangeFc ? (
          <Source id="missile-range-source" type="geojson" data={missileRangeFc as unknown as GeoJSON.FeatureCollection}>
            <Layer
              id="missile-range-fill"
              type="fill"
              filter={["==", ["get", "part"], "fill"]}
              paint={{ "fill-color": "#ef4444", "fill-opacity": 0.2 }}
            />
            <Layer
              id="missile-range-line"
              type="line"
              filter={["==", ["get", "part"], "line"]}
              paint={{ "line-color": "#ef4444", "line-width": 2, "line-opacity": 0.9, "line-dasharray": [0, 4, 3] }}
            />
            <Layer
              id="missile-flown-line"
              type="line"
              filter={["==", ["get", "part"], "flown"]}
              paint={{ "line-color": "#fbbf24", "line-width": 2.4, "line-opacity": 0.95 }}
            />
          </Source>
        ) : null}

        {carrierRangeFc ? (
          <Source
            id="carrier-range-source"
            type="geojson"
            data={carrierRangeFc as unknown as GeoJSON.FeatureCollection}
          >
            <Layer
              id="carrier-range-fill"
              type="fill"
              filter={["==", ["get", "part"], "fill"]}
              paint={{
                "fill-color": ["get", "color"],
                "fill-opacity": 0.1,
              }}
            />
            <Layer
              id="carrier-range-line"
              type="line"
              filter={["==", ["get", "part"], "line"]}
              paint={{
                "line-color": ["get", "color"],
                "line-width": 1.8,
                "line-opacity": 0.85,
              }}
            />
          </Source>
        ) : null}

        {showIslandChains ? (
          <>
            {/* 상시 표시 — 체크박스만 켜도 전체 선이 은은하게 보인다 */}
            <Source id="island-chains-china-source" type="geojson" data={chinaChainsFc}>
              <Layer
                id="island-chains-china"
                type="line"
                paint={{
                  "line-color": ["coalesce", ["get", "color"], "#ef4444"],
                  "line-width": 1.8,
                  "line-opacity": 0.42,
                  "line-dasharray": [0, 4, 3],
                }}
              />
            </Source>
            {/* 미군 기지망은 상시 표시 없음 — 기지를 호버·탭했을 때만 아래 highlight 블록에서 그린다 */}

            {/* 호버·탭 강조 — 해당 기지가 걸친 선만 위에 겹쳐 촤악 살아난다 */}
            {chinaHighlightFc.features.length > 0 ? (
              <Source
                id="island-chains-china-highlight-source"
                type="geojson"
                data={chinaHighlightFc}
              >
                <Layer
                  id="island-chains-china-highlight"
                  type="line"
                  paint={{
                    "line-color": ["coalesce", ["get", "color"], "#ef4444"],
                    "line-width": 3.2,
                    "line-opacity": 0.95,
                    "line-dasharray": [0, 4, 3],
                    "line-opacity-transition": { duration: 280, delay: 0 },
                    "line-width-transition": { duration: 280, delay: 0 },
                  }}
                />
              </Source>
            ) : null}
            {usHighlightFc.features.length > 0 ? (
              /* 거미줄 — hub(사령부 간) 간선은 굵고 밝게, spoke(전방기지) 간선은 가늘게 */
              <Source
                id="island-chains-us-highlight-source"
                type="geojson"
                data={usHighlightFc}
              >
                <Layer
                  id="island-chains-us-highlight-glow"
                  type="line"
                  paint={{
                    "line-color": ["coalesce", ["get", "color"], "#3b82f6"],
                    "line-width": ["case", ["==", ["get", "tier"], "hub"], 10, 6],
                    "line-opacity": ["case", ["==", ["get", "tier"], "hub"], 0.32, 0.22],
                    "line-blur": 1.3,
                    "line-opacity-transition": { duration: 280, delay: 0 },
                  }}
                />
                <Layer
                  id="island-chains-us-highlight"
                  type="line"
                  paint={{
                    "line-color": ["coalesce", ["get", "color"], "#3b82f6"],
                    "line-width": ["case", ["==", ["get", "tier"], "hub"], 4.5, 2.6],
                    "line-opacity": 1,
                    "line-dasharray": ["case", ["==", ["get", "tier"], "hub"], ["literal", [1, 0]], ["literal", [2, 1.4]]],
                    "line-opacity-transition": { duration: 280, delay: 0 },
                  }}
                />
              </Source>
            ) : null}
            <Source id="island-chains-taiwan-source" type="geojson" data={taiwanPulseFc}>
              <Layer
                id="island-chains-taiwan-pulse"
                type="circle"
                paint={{
                  "circle-color": "rgba(239, 68, 68, 0.15)",
                  "circle-radius": 18,
                  "circle-opacity": 0.28,
                  "circle-stroke-width": 2,
                  "circle-stroke-color": "#ef4444",
                  "circle-stroke-opacity": 0.65,
                  "circle-pitch-alignment": "map",
                }}
              />
            </Source>
            {radarFc.features.length > 0 ? (
              <Source id="island-chains-radar-source" type="geojson" data={radarFc}>
                <Layer
                  id="island-chains-radar-fill"
                  type="fill"
                  paint={{
                    "fill-color": "rgba(59, 130, 246, 0.14)",
                    "fill-opacity": 0.85,
                  }}
                />
                <Layer
                  id="island-chains-radar-outline"
                  type="line"
                  paint={{
                    "line-color": "rgba(147, 197, 253, 0.85)",
                    "line-width": 1.4,
                    "line-opacity": 0.9,
                    "line-dasharray": [1.2, 1.2],
                  }}
                />
              </Source>
            ) : null}
            <Source id="island-chains-bases-source" type="geojson" data={basesFc}>
              <Layer
                id="island-chains-bases"
                type="circle"
                paint={{
                  "circle-color": "#93c5fd",
                  "circle-radius": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    2,
                    3.2,
                    5,
                    5.5,
                    8,
                    7,
                  ],
                  "circle-opacity": 0.95,
                  "circle-stroke-width": 1.4,
                  "circle-stroke-color": "#1e3a8a",
                }}
              />
            </Source>
          </>
        ) : null}

        {/* LiveUA 다전장 전선 LOD: soft macro/micro overlap (UA·IR·YE·LB·IL-PS) */}
        {ukraineMacroGeoJson.features.length > 0 ? (
          <Source id="ukraine-macro-source" type="geojson" data={ukraineMacroGeoJson}>
            <Layer
              id="ukraine-macro-fill"
              type="fill"
              maxzoom={6.25}
              filter={[
                "all",
                ["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]],
                [
                  "any",
                  [
                    "in",
                    ["get", "role"],
                    ["literal", ["ru-occupied", "ua-occupied", "ru-claimed", "ua-claimed"]],
                  ],
                  ["==", ["get", "source"], "liveuamap"],
                ],
              ]}
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "#a52714"],
                "fill-opacity": TERRITORY_FILL_OPACITY,
              }}
            />
            {/* 확정 통제는 실선, 쟁탈·주장은 번짐+점선 — `@/lib/frontlineLayers` */}
            {MACRO_FRONTLINE_LAYERS.map((spec) => (
              <Layer
                key={spec.id}
                id={spec.id}
                type="line"
                minzoom={spec.minzoom}
                maxzoom={spec.maxzoom}
                filter={spec.filter as ExpressionSpecification}
                paint={spec.paint as LineLayerSpecification["paint"]}
              />
            ))}
          </Source>
        ) : null}

        {ukraineMicroGeoJson.features.length > 0 ? (
          <Source id="ukraine-micro-source" type="geojson" data={ukraineMicroGeoJson}>
            <Layer
              id="ukraine-micro-fill"
              type="fill"
              minzoom={5.75}
              filter={[
                "all",
                ["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]],
                [
                  "any",
                  [
                    "in",
                    ["get", "role"],
                    ["literal", ["ru-occupied", "ua-occupied", "ru-claimed", "ua-claimed"]],
                  ],
                  ["==", ["get", "source"], "liveuamap"],
                ],
              ]}
              paint={{
                "fill-color": ["coalesce", ["get", "fill"], "#a52714"],
                "fill-opacity": TERRITORY_FILL_OPACITY,
              }}
            />
            {/* 확정 통제는 실선, 쟁탈·주장은 번짐+점선 — macro와 같은 규칙 */}
            {MICRO_FRONTLINE_LAYERS.map((spec) => (
              <Layer
                key={spec.id}
                id={spec.id}
                type="line"
                minzoom={spec.minzoom}
                maxzoom={spec.maxzoom}
                filter={spec.filter as ExpressionSpecification}
                paint={spec.paint as LineLayerSpecification["paint"]}
              />
            ))}
            {/* 활전선 — 가장 굵고 밝은 실선. 넓게 깐 번짐이 먼저 눈에 들어온다 */}
            <Layer
              id="ukraine-micro-defense-glow"
              type="line"
              minzoom={5.75}
              filter={FRONTLINE_DEFENSE_FILTER as ExpressionSpecification}
              paint={{
                "line-color": FRONTLINE_STROKE_EXPR as unknown as string,
                "line-width": FRONTLINE_DEFENSE_GLOW_WIDTH,
                "line-opacity": FRONTLINE_DEFENSE_GLOW_OPACITY,
                "line-blur": 0.8,
              }}
            />
            <Layer
              id="ukraine-micro-defense"
              type="line"
              minzoom={5.75}
              filter={FRONTLINE_DEFENSE_FILTER as ExpressionSpecification}
              paint={{
                "line-color": FRONTLINE_STROKE_EXPR as unknown as string,
                "line-width": FRONTLINE_DEFENSE_WIDTH,
                "line-opacity": FRONTLINE_DEFENSE_OPACITY,
              }}
            />
            {/* 진격축 — 점선. 활전선과 방향이 다르다는 것만 보이면 된다 */}
            <Layer
              id="ukraine-micro-advance"
              type="line"
              minzoom={5.75}
              filter={FRONTLINE_ADVANCE_FILTER as ExpressionSpecification}
              paint={{
                "line-color": ["coalesce", ["get", "stroke"], "#38bdf8"],
                "line-width": FRONTLINE_ADVANCE_WIDTH,
                "line-opacity": FRONTLINE_ADVANCE_OPACITY,
                "line-dasharray": FRONTLINE_ADVANCE_DASH,
              }}
            />
            {/* 전투 지역 — 원(면)은 은은하게, 테두리는 굵게 */}
            <Layer
              id="ukraine-micro-combat-circle"
              type="circle"
              minzoom={5.75}
              filter={FRONTLINE_COMBAT_POINT_FILTER as ExpressionSpecification}
              paint={{
                "circle-radius": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  6,
                  10,
                  10,
                  22,
                  13,
                  36,
                ],
                "circle-color": ["coalesce", ["get", "fill"], "#22c55e"],
                "circle-opacity": 0.28,
                "circle-stroke-width": FRONTLINE_COMBAT_STROKE_WIDTH,
                "circle-stroke-color": ["coalesce", ["get", "stroke"], "#86efac"],
              }}
            />
            <Layer
              id="ukraine-micro-combat-ring-line"
              type="line"
              minzoom={5.75}
              filter={FRONTLINE_COMBAT_LINE_FILTER as ExpressionSpecification}
              paint={{
                "line-color": ["coalesce", ["get", "stroke"], "#4ade80"],
                "line-width": FRONTLINE_COMBAT_STROKE_WIDTH,
                "line-opacity": 0.9,
              }}
            />
          </Source>
        ) : null}

        {labelsGeoJson.features.length > 0 ? (
          <Source id="map-labels-source" type="geojson" data={labelsGeoJson}>
            <Layer
              id="map-labels-dot"
              type="circle"
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": LABEL_DOT_RADIUS_BY_ZOOM,
                "circle-opacity": 0.9,
              }}
            />
            <Layer
              id="map-labels-text"
              type="symbol"
              layout={{
                "text-field": ["get", "label"],
                "text-size": LABEL_TEXT_SIZE_BY_ZOOM,
                "text-offset": [0, 0.8],
                "text-anchor": "top",
                "text-font": ["Noto Sans Regular"],
              }}
              paint={{
                "text-color": ["get", "color"],
                "text-halo-color": labelHaloColor,
                "text-halo-width": labelHaloWidth,
              }}
            />
          </Source>
        ) : null}

        {/* Safecast µSv/h — WebGL circle+symbol (HTML Marker 제거: 회전 시 버벅임 방지) */}
        {safecastGaugesGeoJson.features.length > 0 ? (
          <Source id={SAFECAST_SOURCE_ID} type="geojson" data={safecastGaugesGeoJson}>
            <Layer
              id={SAFECAST_CIRCLE_LAYER_ID}
              type="circle"
              paint={{
                "circle-color": ["get", "color"],
                "circle-radius": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  1.5,
                  3,
                  4,
                  5,
                  7,
                  7,
                  10,
                  9,
                ],
                "circle-opacity": 0.9,
                "circle-stroke-width": 1.25,
                "circle-stroke-color": "rgba(8,12,18,0.85)",
              }}
            />
            <Layer
              id={SAFECAST_LABEL_LAYER_ID}
              type="symbol"
              minzoom={2.8}
              layout={{
                "text-field": ["get", "usvLabel"],
                "text-size": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  3,
                  10,
                  6,
                  12,
                  10,
                  13,
                ],
                "text-offset": [0, 1.05],
                "text-anchor": "top",
                "text-font": ["Noto Sans Regular"],
                "text-allow-overlap": true,
                "text-ignore-placement": true,
              }}
              paint={{
                "text-color": ["get", "color"],
                "text-halo-color": "rgba(4,8,14,0.92)",
                "text-halo-width": 1.4,
              }}
            />
          </Source>
        ) : null}

        {heatmapCollections.map((collection, index) =>
          collection.features.length > 0 ? (
            <Source
              key={`heatmap-${index}`}
              id={`map-heatmap-${index}`}
              type="geojson"
              data={collection}
            >
              <Layer
                id={`map-heatmap-layer-${index}`}
                type="heatmap"
                paint={{
                  "heatmap-weight": ["get", "weight"],
                  "heatmap-intensity": 0.65,
                  "heatmap-radius": 18,
                  "heatmap-opacity": 0.55,
                }}
              />
            </Source>
          ) : null,
        )}

        {/* CRINK 공개 핵심 기지 경량 3D — 줌 8+ 돌출, 그 아래·라이트 모드에서는 점 */}
        <CrinkBasesLayers active={showCrinkBases} lite={ultraLite} />
        <StrategicInfraLayer active={showStrategicInfra} lang={uiLang} />
        <MajorOobLayer active={showMajorMilitaryOob} lang={uiLang} onSelectSite={props.onSelectOobSite as ((siteId: string) => void) | undefined} />

        {/* 지상 전력 시설 3D · 배선 · OSM 온디맨드 인프라 — 줌 5.5+ 일반 모드 */}
        <GroundInfraLayers
          facilityFc={groundFacilityFc}
          ambientWiringFc={groundAmbientWiringFc}
          highlightWiringFc={groundHighlightWiringFc}
          osmLinesFc={groundOsmLinesFc}
          osmSubstationsFc={groundOsmSubstationsFc}
          osmTelecomSitesFc={groundOsmTelecomSitesFc}
          selectedFacilityId={selectedGroundFacilityId}
          armed={groundArmed}
          osmArmed={groundOsmArmed}
          ultraLite={ultraLite}
        />
        {htmlMarkerNodes}
        {bearingHtmlMarkerNodes}
        {strategicNuclearMarkerNodes}
        {showNuclearSubWatch && !ultraLite ? <NuclearSubLayer show lang={uiLang} ultraLite={ultraLite} /> : null}
        <ReportExplicitCoordPins lang={uiLang} newsPool={newsPoolForCards} />
        <ReportedStrikeMapLayers
          active={showReportedStrikeMap}
          model={reportedStrikeModel}
          lang={uiLang}
          selectedId={selectedReportedStrikeId}
          onSelectRegion={flyToReportedStrikeRegion}
          windowMode={reportedStrikeWindow}
          presentation={reportedStrikePresentation}
        />
        {showCelestial ? <CelestialOverlay /> : null}
        <StrikeFlashOverlay strikes={liveuaStrikesData} enabled={showStrikeFlash} />
        <VerdictUpgradeRings enabled={!ultraLite} />
        <ViinaReplayController enabled />
        <GlobeFxLayer enabled lite={liteMode} frontline={ukraineMicroGeoJson} />
        <CountryBadgeLayer enabled />
      </Map>
      {basemapMode !== "terrain" ? (
        <AtmosphereGlow mapRef={mapRef} mapLoaded={mapLoaded} active={!ultraLite} lite={!extrasFit} />
      ) : null}
      {showReportedStrikeMap && reportedStrikePresentation ? (
        <>
          {/* 왼쪽 아래 — 기간·토글, 범례, 권역 목록. 지상 시설 카드가 열리면 오른쪽으로 비켜 선다 */}
          <div
            data-strike-left-column
            className={`pointer-events-none absolute bottom-4 left-3 flex flex-col items-start gap-2 sm:left-4 ${
              selectedGroundFacility && !ultraLite ? "md:left-[24.5rem]" : ""
            } ${zc("mapControl")}`}
          >
            <ReportedStrikeHeaderCard
              active={showReportedStrikeMap}
              presentation={reportedStrikePresentation}
              lang={uiLang}
              windowMode={reportedStrikeWindow}
              onWindowChange={setReportedStrikeWindow}
            />
            <ReportedStrikeLegendCard
              active={showReportedStrikeMap}
              presentation={reportedStrikePresentation}
              lang={uiLang}
            />
            <ReportedStrikeSummaryPanel
              active={showReportedStrikeMap}
              model={reportedStrikeModel}
              lang={uiLang}
              selectedId={selectedReportedStrikeId}
              onSelectRegion={flyToReportedStrikeRegion}
              inline
            />
          </div>
          {/* 오른쪽 위 — 우측 레일을 비켜 선 밀집 권역 인셋 + 주요 표적 3줄 */}
          <div
            data-strike-right-column
            className={`pointer-events-none absolute right-3 flex flex-col items-end gap-2 sm:right-14 ${zc("mapControl")}`}
            style={{ top: "calc(var(--hover-nav-visible-height, 4.5rem) + 0.5rem)" }}
          >
            <ReportedStrikeDenseInsetCard
              active={showReportedStrikeMap}
              inset={reportedStrikePresentation.denseInset}
              lang={uiLang}
              onFocus={focusReportedStrikeInset}
            />
            <ReportedStrikeKeySitesCard
              active={showReportedStrikeMap}
              rows={reportedStrikePresentation.keySites}
              lang={uiLang}
              onSelectSite={focusReportedStrikeSite}
            />
          </div>
        </>
      ) : null}
      <NuclearSubStatusChip show={showNuclearSubWatch} lang={uiLang} />
      {selectedGroundFacility && !ultraLite ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-28 flex justify-center px-3 md:inset-x-auto md:bottom-4 md:left-3 md:justify-start md:px-0">
          <GroundFacilityCard
            facility={selectedGroundFacility}
            signal={selectedGroundSignal}
            wiring={selectedGroundWiringMatches}
            lang={uiLang}
            osmFetchedAt={groundInfra.osmFetchedAt}
            osmTelecomSites={groundInfra.osmTelecomSites}
            onClose={() => setSelectedGroundFacilityId(null)}
          />
        </div>
      ) : null}
    </div>
  );
});

export { mapLibreZoomToAltitude };
