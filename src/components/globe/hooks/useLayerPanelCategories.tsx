"use client";

import { isLabPanelItem } from "@/lib/layerLab";
import { startTransition, useMemo, type MutableRefObject } from "react";
import { UkraineFrontLegendContent } from "@/components/UkraineFrontLegend";
import { type LayerCategory, type LayerToggleItem } from "@/components/LayerCategoryPanel";
import { EMPTY_LAYER_CATEGORIES } from "@/components/globe/constants";
import { formatDateTime } from "@/components/globe/formatters";
import { GEM_RESOURCE_GROUPS, GEM_RESOURCE_LAYERS, gemLayerById } from "@/lib/gemResourceCatalog";
import {
  localizeLayerCategories,
  type LayerPanelLang,
} from "@/lib/layerPanel/layerPanelLabels";
import { LAYER_PANEL_MODE_ONLY } from "@/lib/layerPanel/modeVisibility";
import { CRINK_INFRA_LAYERS, isAnyCrinkInfraEnabled } from "@/lib/crinkInfraCatalog";
import type { CrinkInfraCategory } from "@/lib/crinkInfraLayers";
import { type LabelLanguage, type LayerPrefs } from "@/lib/layerPrefs";
import { FACTION_MODE_META, factionModeOptions, type FactionMode } from "@/lib/factionModes";
import { militaryBaseForceId, type MilitaryBaseForceId } from "@/lib/militaryBaseForces";
import { describeFeedMeta } from "@/lib/feedFreshness";
import type { VesselAirFeedMeta } from "@/components/globe/hooks/useLiveVesselAirPolling";
import { localizeNewfeedsThreatLabel } from "@/lib/newfeedsI18n";
import { isClientNeptunEnabled } from "@/lib/runtimeConfig.client";
import { TELEGRAM_CHANNEL_COUNT } from "@/lib/telegramAlerts";
import { STRATEGIC_NUCLEAR_SITES } from "@/data/strategicNuclearSites";
import { CRINK_BASES } from "@/data/crinkBases";
import { STRATEGIC_INFRA_SITES } from "@/data/strategicInfraSites";
import { MAJOR_OOB_COUNTRY_COUNTS, MAJOR_OOB_NODES, MAJOR_OOB_SITES } from "@/data/majorMilitaryOob";
import { SANCTIONS_ENTITY_SUMMARY } from "@/data/sourceCatalog";
import {
  conflictEventsReplaceLegacy,
  LEGACY_CONFLICT_LAYER_IDS,
} from "@/lib/conflictEvents/flags";
import { CONFLICT_THEATER_LABEL } from "@/lib/conflictEvents/categoryKeywords";
import {
  CONFLICT_THEATER_META,
  CONFLICT_THEATER_ORDER,
  CONFLICT_THEATER_PANEL_ID,
  CONFLICT_THEATER_PREF_KEY,
} from "@/lib/conflictEvents/theaterMeta";
import type { ConflictTheater } from "@/lib/conflictEvents/types";
import type GeoJSON from "geojson";

export type UseLayerPanelCategoriesArgs = {
  showLeftPanel: boolean;
  layerPanelReady: boolean;
  categorySnapshotRef: MutableRefObject<LayerCategory[] | null>;
  labelLanguage: LabelLanguage | LayerPanelLang;
  globeLod: { label: string };
  labelPlaces: unknown[];
  showCityLabels: boolean;
  layerPrefs: LayerPrefs;
  setShowCityLabels: (v: boolean) => void;
  /** 실시간 구름 체크박스 */
  showClouds: boolean;
  showCelestial: boolean;
  setShowClouds: (v: boolean) => void;
  setShowCelestial: (v: boolean) => void;
  showRailGlow: boolean;
  railPaths: unknown[];
  setShowRailGlow: (v: boolean) => void;
  toggleCategoryPrefs: (patch: Partial<LayerPrefs>) => void;
  ukraineControlStatus: string;
  showUkraineControl: boolean;
  ukraineMacroGeoJson: GeoJSON.FeatureCollection;
  ukraineMicroGeoJson: GeoJSON.FeatureCollection;
  viinaMeta: { available?: boolean; featureCount?: number } | null | undefined;
  setShowUkraineControl: (v: boolean) => void;
  showNeptun: boolean;
  neptunFetchEnabled: boolean;
  neptunRenderMode: string;
  visibleNeptunThreats: unknown[];
  neptunAlertCount: number;
  neptunLive: boolean;
  neptunStatus: string;
  setShowNeptun: (v: boolean) => void;
  showChinaTaiwanIncidents: boolean;
  showChinaJapanIncidents: boolean;
  showChinaPhilippinesIncidents: boolean;
  showUsChinaIncidents: boolean;
  showNorthKoreaMissileTests: boolean;
  showUkraineStrikesOnRussia: boolean;
  showEuropeDroneIncidents: boolean;
  setShowChinaTaiwanIncidents: (v: boolean) => void;
  setShowChinaJapanIncidents: (v: boolean) => void;
  setShowChinaPhilippinesIncidents: (v: boolean) => void;
  setShowUsChinaIncidents: (v: boolean) => void;
  setShowNorthKoreaMissileTests: (v: boolean) => void;
  setShowUkraineStrikesOnRussia: (v: boolean) => void;
  setShowEuropeDroneIncidents: (v: boolean) => void;
  showConflictEvents: boolean;
  setShowConflictEvents: (v: boolean) => void;
  conflictEventMarkerCount: number;
  setConflictTheater: (theater: ConflictTheater, enabled: boolean) => void;
  chinaTheaterIncidentMarkers: Array<{ dyad: string }>;
  koreaMissileIncidentMarkers: unknown[];
  russiaStrikeIncidentMarkers: unknown[];
  europeDroneIncidentMarkers: unknown[];
  showWarZones: boolean;
  disputeZoneOutlineCount: number;
  setShowWarZones: (v: boolean) => void;
  showDiplomaticTension: boolean;
  setShowDiplomaticTension: (v: boolean) => void;
  showEastAsiaAdiz: boolean;
  setShowEastAsiaAdiz: (v: boolean) => void;
  showIslandChains: boolean;
  setShowIslandChains: (v: boolean) => void;
  showNewfeedsIranAttacks: boolean;
  newfeedsStatus: string;
  newfeedsThreatLabel: string | null;
  newfeedsAttacks: unknown[];
  setShowNewfeedsIranAttacks: (v: boolean) => void;
  showUkmtoIncidents: boolean;
  ukmtoStatus: string;
  ukmtoIncidents: unknown[];
  setShowUkmtoIncidents: (v: boolean) => void;
  /** 확전 신호 — 임계선을 넘은 사건 보도 (escalationSignals) */
  showEscalationSignals: boolean;
  escalationVisibleCount: number;
  escalationSuppressedCount: number;
  setShowEscalationSignals: (v: boolean) => void;
  showNavareaWarnings: boolean;
  navareaStatus: string;
  navareaFeatures: unknown[];
  setShowNavareaWarnings: (v: boolean) => void;
  /** 군사훈련·실사격 통제구역 — NAVAREA에서 군사성 경보만 면으로 되살린 레이어 */
  showMilitaryWarningZones: boolean;
  militaryWarningZoneCount: number;
  setShowMilitaryWarningZones: (v: boolean) => void;
  /** 미사일·발사체 낙하/탄착 위험구역 — 공식 항행경고·NOTAM 의 launchHazards */
  showLaunchHazards: boolean;
  launchHazardsStatus: string;
  launchHazardCount: number;
  setShowLaunchHazards: (v: boolean) => void;
  showMilitaryExercises: boolean;
  militaryExercisesStatus: string;
  militaryExercises: unknown[];
  setShowMilitaryExercises: (v: boolean) => void;
  showTzevaAdom: boolean;
  tzevaAdomActive: unknown[];
  tzevaAdomLive: boolean;
  tzevaAdomStatus: string;
  tzevaAdomHistory: unknown[];
  setShowTzevaAdom: (v: boolean) => void;
  showAxisNetwork: boolean;
  axisNetworkPaths: unknown[];
  setShowAxisNetwork: (v: boolean) => void;
  crinkInfraPathCountByCategory: Partial<Record<CrinkInfraCategory, number>>;
  crinkInfraStatus: "idle" | "loading" | "ready" | "missing";
  crinkInfraVisibilityHint: string | null;
  showConflictZones: boolean;
  visibleConflictZones: unknown[];
  setShowConflictZones: (v: boolean) => void;
  showArmsEmbargo: boolean;
  armsEmbargoFramePaths: unknown[];
  setShowArmsEmbargo: (v: boolean) => void;
  showUcdpEvents: boolean;
  setShowUcdpEvents: (v: boolean) => void;
  showGdeltWar: boolean;
  gdeltLoading: boolean;
  ukraineGdeltNeonMarkers: unknown[];
  layerPanelGdeltCounts: { war: number; diplomatic: number; alliance: number; protest: number };
  setShowGdeltWar: (v: boolean) => void;
  showGdeltDiplomatic: boolean;
  setShowGdeltDiplomatic: (v: boolean) => void;
  showGdeltOceanCompetition: boolean;
  setShowGdeltOceanCompetition: (v: boolean) => void;
  showGdeltProtests: boolean;
  setShowGdeltProtests: (v: boolean) => void;
  showTelegramOsint: boolean;
  telegramStatus: string;
  telegramLive: boolean;
  telegramAlerts: unknown[];
  telegramEmbedMode: boolean;
  setShowTelegramOsint: (v: boolean) => void;
  viinaDisplay: { lod: { mode: string } };
  ukraineControlDate: string | null;
  showGdeltLayers: boolean;
  refreshGdeltEvents: () => void | Promise<void>;
  gdeltError: string | null;
  gdeltFetchedAt: string | null;
  setShowDisputeLegendPanel: (v: boolean) => void;
  showOilPipelines: boolean;
  showGasPipelines: boolean;
  showLngTerminals: boolean;
  showSubseaPipelines: boolean;
  visibleOilPipelines: unknown[];
  visibleGasPipelines: unknown[];
  visibleSubseaPipelines: unknown[];
  visibleStaticPoints: Array<{
    kind: string;
    meta?: Record<string, string | number | null> | null;
  }>;
  staticCounts: {
    oilPipelines?: number;
    gasPipelines?: number;
    subseaPipelines?: number;
    lngTerminals?: number;
    shipping?: number;
    cables?: number;
    logisticsRisk?: number;
    criticalNodes?: number;
    militaryBases?: number;
    missileSilos?: number;
    strategicMissileBases?: number;
    missileTestSites?: number;
    missileSiloFields?: number;
    resources?: number;
    resourceDeposits?: number;
    gemResources?: Record<string, number>;
  };
  setShowOilPipelines: (v: boolean) => void;
  setShowGasPipelines: (v: boolean) => void;
  setShowLngTerminals: (v: boolean) => void;
  setShowSubseaPipelines: (v: boolean) => void;
  togglePref: (key: keyof LayerPrefs, v: boolean) => void;
  showResources: boolean;
  showNuclearSites: boolean;
  /** 핵탄두 보유량(OWID 국가별 탄두 수) — 배경 참조 레이어 */
  showNuclearStockpiles: boolean;
  setShowResources: (v: boolean) => void;
  setShowNuclearSites: (v: boolean) => void;
  setShowNuclearStockpiles: (v: boolean) => void;
  isEconomyViewer: boolean;
  /** 항적 모드 — ADS-B·AIS·GPSJam 홈 */
  isLiveViewer?: boolean;
  showUsDfcSupplyChain: boolean;
  usDfcSupplyPaths: unknown[];
  setShowUsDfcSupplyChain: (v: boolean) => void;
  showBriTradeConnectivity: boolean;
  briTradePaths: unknown[];
  setShowBriTradeConnectivity: (v: boolean) => void;
  showGtaInterventions: boolean;
  gtaTradePaths: unknown[];
  gtaInterventionCount: number;
  setShowGtaInterventions: (v: boolean) => void;
  showStrategicCorridors: boolean;
  strategicCorridorPaths: unknown[];
  showAlliedLogisticsCorridors: boolean;
  alliedLogisticsCorridorPaths: unknown[];
  setShowAlliedLogisticsCorridors: (v: boolean) => void;
  showSanctionsEvasionCorridors: boolean;
  sanctionsEvasionCorridorPaths: unknown[];
  setShowSanctionsEvasionCorridors: (v: boolean) => void;
  showSesChip: boolean;
  setShowSesChip: (v: boolean) => void;
  setShowStrategicCorridors: (v: boolean) => void;
  showShippingLanes: boolean;
  visibleShipping: unknown[];
  setShowShippingLanes: (v: boolean) => void;
  showLsibBoundary: boolean;
  visibleLsibBoundary: unknown[];
  setShowLsibBoundary: (v: boolean) => void;
  showSubmarineCables: boolean;
  visibleCables: unknown[];
  setShowSubmarineCables: (v: boolean) => void;
  showSubmarineTunnels: boolean;
  setShowSubmarineTunnels: (v: boolean) => void;
  showInternetExchanges: boolean;
  setShowInternetExchanges: (v: boolean) => void;
  showLogisticsRisk: boolean;
  setShowLogisticsRisk: (v: boolean) => void;
  showLogisticsStress: boolean;
  setShowLogisticsStress: (v: boolean) => void;
  showGscpiGauge: boolean;
  setShowGscpiGauge: (v: boolean) => void;
  showCriticalNodes: boolean;
  setShowCriticalNodes: (v: boolean) => void;
  showAis: boolean;
  aisVessels: unknown[];
  /** AIS 응답의 실제 기준 시각·스테일 여부 (없으면 표시 생략) */
  aisFeedMeta?: VesselAirFeedMeta | null;
  setShowAis: (v: boolean) => void;
  /** AIS 군함 세부 필터 — 관측 모드에서만 효과 있음 */
  /** AIS 상선·민간 세부 필터 — 관측 모드에서만 효과 있음 */
  showWeeklyShipMoves: boolean;
  weeklyShipMoveCount: number;
  setShowWeeklyShipMoves: (v: boolean) => void;
  showReefWatch: boolean;
  reefWatchFeatureCount: number;
  reefWatchTrafficCount: number;
  reefWatchStatus?: "idle" | "loading" | "ok" | "error";
  setShowReefWatch: (v: boolean) => void;
  showDisguisedVessels: boolean;
  disguisedLoading: boolean;
  disguisedVessels: unknown[];
  disguisedError: string | null;
  /** GFW 다크 선단 이벤트(토큰 켜짐일 때만) — 0 이면 표시하지 않는다 */
  gfwDarkFleetCount?: number;
  gfwDarkFleetAvailable?: boolean;
  setShowDisguisedVessels: (v: boolean) => void;
  showMilitaryBases: boolean;
  showRokMilitaryBases: boolean;
  showJapanMilitaryBases: boolean;
  showTaiwanMilitaryBases: boolean;
  showPhilippinesMilitaryBases: boolean;
  showAustraliaMilitaryBases: boolean;
  showEasternNatoMilitaryBases: boolean;
  visibleMilitaryBaseAreas: unknown[];
  setShowMilitaryBases: (v: boolean) => void;
  setShowAlliedBlocs: (v: boolean) => void;
  setShowFactionColors: (v: boolean) => void;
  /** 진영 모드 — ① west 서방/반서방(대항 구도) / ② swing 스윙·BRICS+(실리 한 묶음) */
  factionMode: FactionMode;
  setFactionMode: (mode: FactionMode) => void;
  showCstoBloc: boolean;
  setShowCstoBloc: (v: boolean) => void;
  setShowRokMilitaryBases: (v: boolean) => void;
  setShowJapanMilitaryBases: (v: boolean) => void;
  setShowTaiwanMilitaryBases: (v: boolean) => void;
  setShowPhilippinesMilitaryBases: (v: boolean) => void;
  setShowAustraliaMilitaryBases: (v: boolean) => void;
  setShowEasternNatoMilitaryBases: (v: boolean) => void;
  showMissileSilos: boolean;
  setShowMissileSilos: (v: boolean) => void;
  showStrategicMissileBases: boolean;
  setShowStrategicMissileBases: (v: boolean) => void;
  showMissileTestSites: boolean;
  setShowMissileTestSites: (v: boolean) => void;
  showMissileSiloFields: boolean;
  setShowMissileSiloFields: (v: boolean) => void;
  showStrategicNuclearSites: boolean;
  setShowStrategicNuclearSites: (v: boolean) => void;
  showNuclearSubWatch: boolean;
  setShowNuclearSubWatch: (v: boolean) => void;
  showCrinkBases: boolean;
  setShowCrinkBases: (v: boolean) => void;
  setShowStrategicInfra: (v: boolean) => void;
  setShowMajorMilitaryOob: (v: boolean) => void;
  showReportedStrikeMap: boolean;
  setShowReportedStrikeMap: (v: boolean) => void;
  visibleMissileSiloFields: unknown[];
  showMilitaryActivity: boolean;
  milAircraft: unknown[];
  milFeedMeta?: VesselAirFeedMeta | null;
  setShowMilitaryActivity: (v: boolean) => void;
  showMilitaryAirCoreOnly: boolean;
  setShowMilitaryAirCoreOnly: (v: boolean) => void;
  showIntelHotspots: boolean;
  setShowIntelHotspots: (v: boolean) => void;
  showRefugeeCamps: boolean;
  setShowRefugeeCamps: (v: boolean) => void;
  refreshMilAircraft: () => void | Promise<void>;
  milLoading: boolean;
  milError: string | null;
  showFirmsFires: boolean;
  visibleFirmsFires: unknown[];
  firmsCombatFireIds: unknown[];
  firmsError: string | null;
  setShowFirmsFires: (v: boolean) => void;
  showCyberIncidents: boolean;
  cyberEvents: unknown[];
  setShowCyberIncidents: (v: boolean) => void;
  showElectionEvents: boolean;
  electionEvents: unknown[];
  setShowElectionEvents: (v: boolean) => void;
  showSpaceLaunches: boolean;
  setShowSpaceLaunches: (v: boolean) => void;
  showReconSatellites: boolean;
  setShowReconSatellites: (v: boolean) => void;
  reconSatCount: number;
  reconSatStatus?: "idle" | "loading" | "ok" | "error";
  reconSatError?: string | null;
  showGpsInterference: boolean;
  setShowGpsInterference: (v: boolean) => void;
  gpsJamCellCount: number;
  gpsJamDate: string | null;
  gpsJamStatus: "idle" | "loading" | "ok" | "error";
  showAirTraffic: boolean;
  civAircraft: unknown[];
  civFeedMeta?: VesselAirFeedMeta | null;
  setShowAirTraffic: (v: boolean) => void;
  showEconomicCenters: boolean;
  setShowEconomicCenters: (v: boolean) => void;
  showAiDataCenters: boolean;
  setShowAiDataCenters: (v: boolean) => void;
  showSanctionsEntities: boolean;
  setShowSanctionsEntities: (v: boolean) => void;
  refreshCivAircraft: () => void | Promise<void>;
  civLoading: boolean;
  civError: string | null;
  viewerChromePreset: { layerCategoryIds: readonly string[]; fetchGdelt?: boolean };
  refreshUsCarriers: (() => void | Promise<void>) | null;
  showUsCarriers: boolean;
  usCarriers: unknown[];
  usCarriersLoading: boolean;
  showNeptunPreviousTrails: boolean;
  ukraineRuCellCount: number;
  newfeedsLive: boolean;
  neptunThreats: unknown[];
  neptunArchivedThreats: unknown[];
  visibleNeptunArchived: unknown[];
  /** 밤 경계·야경 체크박스 */
  /** 밤 쪽 폭발 섬광 체크박스 */
  showStrikeFlash: boolean;
  setShowStrikeFlash: (v: boolean) => void;
};

export function useLayerPanelCategories({
  showLeftPanel,
  layerPanelReady,
  categorySnapshotRef,
  labelLanguage,
  globeLod,
  labelPlaces,
  showCityLabels,
  layerPrefs,
  setShowCityLabels,
  showClouds,
  setShowClouds,
  showCelestial,
  setShowCelestial,
  showRailGlow,
  railPaths,
  setShowRailGlow,
  toggleCategoryPrefs,
  ukraineControlStatus,
  showUkraineControl,
  ukraineMacroGeoJson,
  ukraineMicroGeoJson,
  viinaMeta,
  setShowUkraineControl,
  showNeptun,
  neptunFetchEnabled,
  neptunRenderMode,
  visibleNeptunThreats,
  neptunAlertCount,
  neptunLive,
  neptunStatus,
  setShowNeptun,
  showChinaTaiwanIncidents,
  showChinaJapanIncidents,
  showChinaPhilippinesIncidents,
  showUsChinaIncidents,
  showNorthKoreaMissileTests,
  showUkraineStrikesOnRussia,
  showEuropeDroneIncidents,
  setShowChinaTaiwanIncidents,
  setShowChinaJapanIncidents,
  setShowChinaPhilippinesIncidents,
  setShowUsChinaIncidents,
  setShowNorthKoreaMissileTests,
  setShowUkraineStrikesOnRussia,
  setShowEuropeDroneIncidents,
  showConflictEvents,
  setShowConflictEvents,
  conflictEventMarkerCount,
  setConflictTheater,
  chinaTheaterIncidentMarkers,
  koreaMissileIncidentMarkers,
  russiaStrikeIncidentMarkers,
  europeDroneIncidentMarkers,
  showWarZones,
  disputeZoneOutlineCount,
  setShowWarZones,
  showDiplomaticTension,
  setShowDiplomaticTension,
  showEastAsiaAdiz,
  setShowEastAsiaAdiz,
  showIslandChains,
  setShowIslandChains,
  showNewfeedsIranAttacks,
  newfeedsStatus,
  newfeedsThreatLabel,
  newfeedsAttacks,
  setShowNewfeedsIranAttacks,
  showUkmtoIncidents,
  ukmtoStatus,
  ukmtoIncidents,
  setShowUkmtoIncidents,
  showEscalationSignals,
  escalationVisibleCount,
  escalationSuppressedCount,
  setShowEscalationSignals,
  showNavareaWarnings,
  navareaStatus,
  navareaFeatures,
  setShowNavareaWarnings,
  showMilitaryWarningZones,
  militaryWarningZoneCount,
  setShowMilitaryWarningZones,
  showLaunchHazards,
  launchHazardsStatus,
  launchHazardCount,
  setShowLaunchHazards,
  showMilitaryExercises,
  militaryExercisesStatus,
  militaryExercises,
  setShowMilitaryExercises,
  showTzevaAdom,
  tzevaAdomActive,
  tzevaAdomLive,
  tzevaAdomStatus,
  tzevaAdomHistory,
  setShowTzevaAdom,
  showAxisNetwork,
  setShowAxisNetwork,
  crinkInfraPathCountByCategory,
  crinkInfraStatus,
  crinkInfraVisibilityHint,
  showConflictZones,
  visibleConflictZones,
  setShowConflictZones,
  showArmsEmbargo,
  armsEmbargoFramePaths,
  setShowArmsEmbargo,
  showUcdpEvents: _showUcdpEvents,
  setShowUcdpEvents: _setShowUcdpEvents,
  showGdeltWar,
  gdeltLoading,
  ukraineGdeltNeonMarkers,
  layerPanelGdeltCounts,
  setShowGdeltWar,
  showGdeltDiplomatic,
  setShowGdeltDiplomatic,
  showGdeltOceanCompetition,
  setShowGdeltOceanCompetition,
  showGdeltProtests,
  setShowGdeltProtests,
  showTelegramOsint,
  telegramStatus,
  telegramLive,
  telegramAlerts,
  telegramEmbedMode,
  setShowTelegramOsint,
  viinaDisplay,
  ukraineControlDate,
  showGdeltLayers,
  refreshGdeltEvents,
  gdeltError,
  gdeltFetchedAt,
  setShowDisputeLegendPanel,
  showOilPipelines,
  showGasPipelines,
  showLngTerminals,
  showSubseaPipelines,
  visibleOilPipelines,
  visibleGasPipelines,
  visibleSubseaPipelines,
  visibleStaticPoints,
  staticCounts,
  setShowOilPipelines,
  setShowGasPipelines,
  setShowLngTerminals,
  setShowSubseaPipelines,
  togglePref,
  showResources,
  showNuclearSites,
  showNuclearStockpiles,
  showStrategicNuclearSites,
  setShowStrategicNuclearSites,
  showNuclearSubWatch,
  setShowNuclearSubWatch,
  showCrinkBases,
  setShowStrategicInfra,
  setShowMajorMilitaryOob,
  showReportedStrikeMap,
  setShowReportedStrikeMap,
  setShowCrinkBases,
  setShowResources,
  setShowNuclearSites,
  setShowNuclearStockpiles,
  isEconomyViewer,
  isLiveViewer = false,
  showUsDfcSupplyChain,
  setShowUsDfcSupplyChain,
  showBriTradeConnectivity,
  setShowBriTradeConnectivity,
  showGtaInterventions,
  gtaTradePaths,
  gtaInterventionCount,
  setShowGtaInterventions,
  showStrategicCorridors,
  showAlliedLogisticsCorridors,
  setShowAlliedLogisticsCorridors,
  showSanctionsEvasionCorridors,
  setShowSanctionsEvasionCorridors,
  showSesChip,
  setShowSesChip,
  setShowStrategicCorridors,
  showShippingLanes,
  visibleShipping,
  setShowShippingLanes,
  showLsibBoundary,
  visibleLsibBoundary,
  setShowLsibBoundary,
  showSubmarineCables,
  visibleCables,
  setShowSubmarineCables,
  showSubmarineTunnels,
  setShowSubmarineTunnels,
  showInternetExchanges,
  setShowInternetExchanges,
  showLogisticsRisk,
  setShowLogisticsRisk,
  showLogisticsStress,
  setShowLogisticsStress,
  showGscpiGauge,
  setShowGscpiGauge,
  showCriticalNodes,
  setShowCriticalNodes,
  showAis,
  aisVessels,
  aisFeedMeta = null,
  setShowAis,
  showWeeklyShipMoves,
  weeklyShipMoveCount,
  setShowWeeklyShipMoves,
  showReefWatch,
  reefWatchFeatureCount,
  reefWatchTrafficCount,
  reefWatchStatus = "idle",
  setShowReefWatch,
  showDisguisedVessels,
  disguisedLoading,
  disguisedVessels,
  disguisedError,
  gfwDarkFleetCount = 0,
  gfwDarkFleetAvailable = false,
  setShowDisguisedVessels,
  showMilitaryBases,
  showRokMilitaryBases,
  showJapanMilitaryBases,
  showTaiwanMilitaryBases,
  showPhilippinesMilitaryBases,
  showAustraliaMilitaryBases,
  showEasternNatoMilitaryBases,
  visibleMilitaryBaseAreas,
  setShowMilitaryBases,
  setShowAlliedBlocs,
  setShowFactionColors,
  factionMode,
  setFactionMode,
  setShowCstoBloc,
  setShowRokMilitaryBases,
  setShowJapanMilitaryBases,
  setShowTaiwanMilitaryBases,
  setShowPhilippinesMilitaryBases,
  setShowAustraliaMilitaryBases,
  setShowEasternNatoMilitaryBases,
  showMissileSilos,
  setShowMissileSilos,
  showStrategicMissileBases,
  setShowStrategicMissileBases,
  showMissileTestSites,
  setShowMissileTestSites,
  showMissileSiloFields,
  setShowMissileSiloFields,
  visibleMissileSiloFields,
  showMilitaryActivity,
  milAircraft,
  milFeedMeta = null,
  setShowMilitaryActivity,
  showMilitaryAirCoreOnly,
  setShowMilitaryAirCoreOnly,
  showIntelHotspots,
  setShowIntelHotspots,
  showRefugeeCamps,
  setShowRefugeeCamps,
  refreshMilAircraft,
  milLoading,
  milError,
  showFirmsFires,
  visibleFirmsFires,
  firmsCombatFireIds,
  firmsError,
  setShowFirmsFires,
  showCyberIncidents,
  cyberEvents,
  setShowCyberIncidents,
  showElectionEvents,
  electionEvents,
  setShowElectionEvents,
  showSpaceLaunches,
  setShowSpaceLaunches,
  showReconSatellites,
  setShowReconSatellites,
  reconSatCount,
  reconSatStatus = "idle",
  reconSatError = null,
  showGpsInterference,
  setShowGpsInterference,
  gpsJamCellCount,
  gpsJamDate,
  gpsJamStatus,
  showAirTraffic,
  civAircraft,
  civFeedMeta = null,
  setShowAirTraffic,
  showEconomicCenters,
  setShowEconomicCenters,
  showAiDataCenters,
  setShowAiDataCenters,
  showSanctionsEntities,
  setShowSanctionsEntities,
  refreshCivAircraft,
  civLoading,
  civError,
  viewerChromePreset,
  refreshUsCarriers,
  showUsCarriers,
  usCarriers,
  usCarriersLoading,
  showNeptunPreviousTrails,
  ukraineRuCellCount,
  newfeedsLive,
  neptunThreats,
  neptunArchivedThreats,
  visibleNeptunArchived,
  showStrikeFlash,
  setShowStrikeFlash,
}: UseLayerPanelCategoriesArgs): LayerCategory[] {
  const layerPanelActive = showLeftPanel;
  /** 패널 닫힘 시 deps 고정 — GDELT·카메라 등과 layerCategories 재계산 분리 */
  const lpg = <T,>(active: T, idle: T): T => (layerPanelActive ? active : idle);
  void _showUcdpEvents;
  void _setShowUcdpEvents;

  return useMemo(() => {
    if (!showLeftPanel || !layerPanelReady) {
      return EMPTY_LAYER_CATEGORIES;
    }
    // ☰ 패널 드래프트 스냅샷 — 드롭다운(즉시 반영)에서는 스냅샷을 쓰지 않음
    if (categorySnapshotRef.current !== null) {
      return categorySnapshotRef.current;
    }
    const off = (count?: number) =>
      count && count > 0 ? `${count.toLocaleString()}곳 · 꺼짐` : "꺼짐";
    const zoom = globeLod.label;
    const milPts = visibleStaticPoints.filter((p) => p.kind === "military-base");
    const milForceCount = (force: MilitaryBaseForceId) =>
      milPts.filter((p) => militaryBaseForceId(p) === force).length;
    const anyMilitaryBaseLayer =
      showMilitaryBases ||
      showRokMilitaryBases ||
      showJapanMilitaryBases ||
      showTaiwanMilitaryBases ||
      showPhilippinesMilitaryBases ||
      showAustraliaMilitaryBases ||
      showEasternNatoMilitaryBases;

    const allCategories: LayerCategory[] = [
      {
        id: "map",
        title: "지도 · 지명",
        hint: "도시명 · 철도 · 구름 (국경선·해안선과 밤 경계·야경은 항상 표시)",
        items: [
          {
            id: "strike-flash",
            label: labelLanguage === "en" ? "Night strike flash" : "밤 쪽 폭발 섬광",
            detail: showStrikeFlash
              ? labelLanguage === "en"
                ? "Confirmed strikes on the night side · fades in 2 s"
                : "밤 쪽 확인된 공습 · 2초 안에 사그라듦"
              : "꺼짐",
            checked: layerPrefs.showStrikeFlash,
            onChange: setShowStrikeFlash,
          },
          {
            id: "city-labels",
            label: "도시명",
            detail: showCityLabels
              ? `${labelPlaces.length.toLocaleString()}개 · 주요 도시 · WebGL · ${zoom}`
              : "꺼짐",
            checked: layerPrefs.showCityLabels,
            onChange: setShowCityLabels,
          },
          {
            id: "rail",
            label: "철도",
            detail: showRailGlow
              ? `노선 ${railPaths.length.toLocaleString()}개`
              : "꺼짐",
            checked: layerPrefs.showRailGlow,
            onChange: setShowRailGlow,
          },
          {
            id: "clouds",
            label: labelLanguage === "en" ? "Live clouds" : "실시간 구름",
            detail: showClouds
              ? labelLanguage === "en"
                ? "Satellite IR · 3–4 h old · fades out zoomed in"
                : "위성 적외 · 3~4시간 전 합성 · 확대하면 사라짐"
              : "꺼짐",
            checked: layerPrefs.showClouds,
            onChange: setShowClouds,
          },
          {
            id: "celestial",
            label: labelLanguage === "en" ? "Sun and moon" : "해와 달",
            detail: showCelestial
              ? labelLanguage === "en"
                ? "Real position now · beside the globe edge"
                : "지금 실제 위치 · 지구본 가장자리 곁"
              : "꺼짐",
            checked: layerPrefs.showCelestial,
            onChange: setShowCelestial,
          },
        ],
        onToggleAll: (enabled) =>
          toggleCategoryPrefs({
            showCityLabels: enabled,
            showRailGlow: enabled,
            showClouds: enabled,
            showCelestial: enabled,
            showStrikeFlash: enabled,
          }),
      },
      {
        id: "conflict",
        title: "분쟁 · 영토",
        hint: "전선 · 공중위협 · 대치 지점 · 긴장 구역 · 중동 · 뉴스",
        items: [
          {
            id: "ukraine",
            label:
              labelLanguage === "en"
                ? "Who holds the ground (UA · ME)"
                : "누가 어디를 잡았나 · 공습 (우크라·중동)",
            detail:
              ukraineControlStatus === "loading"
                ? labelLanguage === "en"
                  ? "Loading…"
                  : "불러오는 중…"
                : showUkraineControl &&
                    (ukraineMacroGeoJson.features.length > 0 ||
                      ukraineMicroGeoJson.features.length > 0)
                  ? labelLanguage === "en"
                    ? `Front zones ${ukraineMacroGeoJson.features.length} · detail ${ukraineMicroGeoJson.features.length}`
                    : `전선 구역 ${ukraineMacroGeoJson.features.length} · 상세 ${ukraineMicroGeoJson.features.length}`
                  : showUkraineControl
                    ? viinaMeta?.available
                      ? ukraineControlStatus === "ok"
                        ? labelLanguage === "en"
                          ? "On · LiveUA control"
                          : "켜짐 · LiveUA 통제면"
                        : labelLanguage === "en"
                          ? "Could not load"
                          : "불러오지 못함"
                      : labelLanguage === "en"
                        ? "No polygons to show yet"
                        : "아직 표시할 면이 없음"
                    : labelLanguage === "en"
                      ? "Off · hides front & control outlines"
                      : "꺼짐 · 전선·점령 경계를 숨김",
            checked: layerPrefs.showUkraineControl,
            onChange: setShowUkraineControl,
            accent: "red",
          },
          {
            id: "neptun",
            label: "우크라이나 공중 위협 (실시간)",
            detail: showNeptun
              ? !isClientNeptunEnabled()
                ? "서버 설정 꺼짐 (NEPTUN_ENABLED)"
                : !neptunFetchEnabled
                ? "우크라이나 근처로 이동 시 로드"
                : neptunRenderMode === "hidden"
                  ? `${globeLod.label} · 우크라이나 근처로 이동`
                  : neptunRenderMode === "flat"
                    ? `드론·미사일 ${visibleNeptunThreats.length.toLocaleString()}건 · 개요`
                    : neptunRenderMode === "low"
                      ? `실시간 ${visibleNeptunThreats.length.toLocaleString()}건 · 예상 항로 포함`
                      : neptunAlertCount > 0
                    ? `공습 경보 ${neptunAlertCount.toLocaleString()} · 추적 ${visibleNeptunThreats.length.toLocaleString()}건`
                    : neptunLive
                      ? `실시간 ${visibleNeptunThreats.length.toLocaleString()}건 · ${globeLod.label}`
                      : neptunStatus === "stub"
                        ? "데모 궤적"
                        : neptunStatus === "error"
                          ? "연결 오류"
                          : "연결 중"
              : "드론·순항·탄도 위치와 궤적 · 탄착 표시",
            checked: layerPrefs.showNeptun,
            onChange: setShowNeptun,
            accent: "orange",
          },
          {
            id: "east-asia-neon",
            label: "동아시아 대치·발사",
            detail:
              [
                showChinaTaiwanIncidents && "대만",
                showChinaJapanIncidents && "일본",
                showChinaPhilippinesIncidents && "필리핀",
                showUsChinaIncidents && "미·중",
                showNorthKoreaMissileTests && "북한",
              ]
                .filter(Boolean)
                .join(" · ") || "꺼짐 · 대치·발사 위치 (탄착은 미표시)",
            checked:
              showChinaTaiwanIncidents ||
              showChinaJapanIncidents ||
              showChinaPhilippinesIncidents ||
              showUsChinaIncidents ||
              showNorthKoreaMissileTests,
            onChange: (enabled) => {
              setShowChinaTaiwanIncidents(enabled);
              setShowChinaJapanIncidents(enabled);
              setShowChinaPhilippinesIncidents(enabled);
              setShowUsChinaIncidents(enabled);
              setShowNorthKoreaMissileTests(enabled);
            },
            accent: "red",
            presentation: "dropdown",
            options: [
              {
                id: "china-taiwan-incidents",
                label: "중국–대만 대치",
                detail: showChinaTaiwanIncidents
                  ? `지점 ${chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-taiwan").length}곳`
                  : "꺼짐 · 대만해협·남중국해",
                checked: layerPrefs.showChinaTaiwanIncidents,
                onChange: setShowChinaTaiwanIncidents,
                accent: "red",
              },
              {
                id: "china-japan-incidents",
                label: "중국–일본 대치",
                detail: showChinaJapanIncidents
                  ? `지점 ${chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-japan").length}곳`
                  : "꺼짐 · 동중국해·센카쿠",
                checked: layerPrefs.showChinaJapanIncidents,
                onChange: setShowChinaJapanIncidents,
                accent: "red",
              },
              {
                id: "china-philippines-incidents",
                label: "중국–필리핀 해상 충돌",
                detail: showChinaPhilippinesIncidents
                  ? `지점 ${chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-philippines").length}곳`
                  : "꺼짐 · 남중국해",
                checked: layerPrefs.showChinaPhilippinesIncidents,
                onChange: setShowChinaPhilippinesIncidents,
                accent: "red",
              },
              {
                id: "us-china-incidents",
                label: "미국–중국 군사 마찰",
                detail: showUsChinaIncidents
                  ? `지점 ${chinaTheaterIncidentMarkers.filter((m) => m.dyad === "us-china").length}곳`
                  : "꺼짐 · 서태평양",
                checked: layerPrefs.showUsChinaIncidents,
                onChange: setShowUsChinaIncidents,
                accent: "red",
              },
              {
                id: "nk-missile-tests",
                label: "북한 미사일·무기 시험",
                detail: showNorthKoreaMissileTests
                  ? `발사·시험지 ${koreaMissileIncidentMarkers.length}곳`
                  : "꺼짐 · 발사·실험 위치만",
                checked: layerPrefs.showNorthKoreaMissileTests,
                onChange: setShowNorthKoreaMissileTests,
                accent: "orange",
              },
              {
                id: "ukraine-strikes-russia",
                label: "우크라→러시아 타격 보도",
                detail: showUkraineStrikesOnRussia
                  ? `피격 지점 ${russiaStrikeIncidentMarkers.length}곳 · 보도·미확인`
                  : "꺼짐 · 자주 피격지·시설 (GDELT)",
                checked: layerPrefs.showUkraineStrikesOnRussia,
                onChange: setShowUkraineStrikesOnRussia,
                accent: "red",
              },
              {
                id: "europe-drone-incidents",
                label: "유럽 드론·영공 침범",
                detail: showEuropeDroneIncidents
                  ? `사건 지점 ${europeDroneIncidentMarkers.length}곳 · 확인·미확인 혼재`
                  : "꺼짐 · 나토 공항·기지·국경 상공",
                checked: layerPrefs.showEuropeDroneIncidents,
                onChange: setShowEuropeDroneIncidents,
                accent: "orange",
              },
            ],
          },
          {
            id: "war-zones",
            label: "전쟁·교전 구역",
            detail: showWarZones
              ? `구역 ${disputeZoneOutlineCount.toLocaleString()}곳 · 빨간 빗금`
              : "꺼짐 · 실전투·폭격급 긴장",
            checked: layerPrefs.showWarZones,
            onChange: setShowWarZones,
            accent: "red",
          },
          {
            id: "lsib-boundary",
            label: "국제 국경선",
            detail: showLsibBoundary
              ? `${visibleLsibBoundary.length.toLocaleString()}개 · 실선(공식)·점선(분쟁)`
              : "꺼짐 · 공식 국경 + 분쟁·특수선",
            checked: layerPrefs.showLsibBoundary,
            onChange: setShowLsibBoundary,
            accent: "red",
          },
          {
            id: "diplomatic-tension",
            label: "외교 긴장 구역",
            detail: showDiplomaticTension
              ? `구역 ${disputeZoneOutlineCount.toLocaleString()}곳 · 주황 빗금`
              : "꺼짐 · 외교·영토 긴장",
            checked: layerPrefs.showDiplomaticTension,
            onChange: setShowDiplomaticTension,
            accent: "orange",
          },
          {
            id: "east-asia-adiz",
            label: "방공식별구역",
            detail: showEastAsiaAdiz
              ? "한·일·대만·북한·중국 ADIZ"
              : "꺼짐 · 동아시아 방공 식별망",
            checked: layerPrefs.showEastAsiaAdiz,
            onChange: setShowEastAsiaAdiz,
            accent: "blue",
          },
          {
            id: "island-chains",
            label: "도련선·미군 방어선",
            detail: showIslandChains
              ? "중국 도련(적) · 미 전방/심도(청) · 대만 펄스"
              : "꺼짐 · 인도·태평양 전략선",
            checked: layerPrefs.showIslandChains,
            onChange: setShowIslandChains,
            accent: "red",
          },
          {
            id: "conflict-events",
            label: "전장 이벤트",
            detail: showConflictEvents
              ? `사건 ${conflictEventMarkerCount}건 · 교차 보도 묶음`
              : "꺼짐 · 전 전장 공격·교전 보도",
            checked: layerPrefs.showConflictEvents,
            onChange: (enabled) => {
              setShowConflictEvents(enabled);
              if (enabled) {
                for (const theater of CONFLICT_THEATER_ORDER) {
                  setConflictTheater(theater, CONFLICT_THEATER_META[theater].defaultOn);
                }
              }
            },
            accent: "red",
            presentation: "dropdown",
            options: CONFLICT_THEATER_ORDER.map((theater) => {
              const prefKey = CONFLICT_THEATER_PREF_KEY[theater];
              const on = Boolean(layerPrefs[prefKey]);
              const accent =
                theater === "iran" ||
                theater === "ukraine" ||
                theater === "taiwan" ||
                theater === "kuril"
                  ? ("red" as const)
                  : ("orange" as const);
              return {
                id: CONFLICT_THEATER_PANEL_ID[theater],
                label: CONFLICT_THEATER_LABEL[theater].ko,
                detail: on ? "표시" : "숨김",
                checked: on,
                onChange: (v: boolean) => setConflictTheater(theater, v),
                accent,
              };
            }),
          },
          {
            id: "newfeeds-iran",
            label: "이란·중동 공격 소식",
            detail: showNewfeedsIranAttacks
              ? newfeedsStatus === "loading"
                ? "불러오는 중…"
                : newfeedsStatus === "error"
                  ? "피드 오류"
                  : (() => {
                      const threat = localizeNewfeedsThreatLabel(
                        newfeedsThreatLabel,
                        labelLanguage,
                      );
                      return threat
                        ? `${threat} · ${newfeedsAttacks.length}건`
                        : `공격 지점 ${newfeedsAttacks.length}건`;
                    })()
              : labelLanguage === "en"
                ? "Off · Iranian state/official media · red dots"
                : "꺼짐 · 이란 국영·공식 매체 · 빨간 점",
            checked: layerPrefs.showNewfeedsIranAttacks,
            onChange: setShowNewfeedsIranAttacks,
            accent: "orange",
          },
          {
            id: "ukmto-incidents",
            label: "상선 피습·나포 경보",
            detail: showUkmtoIncidents
              ? ukmtoStatus === "loading"
                ? "불러오는 중…"
                : ukmtoStatus === "error"
                  ? "피드 오류"
                  : `경보 ${ukmtoIncidents.length.toLocaleString()}건 · 검은 원 빗금`
              : "꺼짐 · 홍해·호르무즈 등 · 비공식 소스",
            checked: layerPrefs.showUkmtoIncidents,
            onChange: setShowUkmtoIncidents,
            accent: "orange",
          },
          {
            id: "escalation-signals",
            label: "주목할 보도",
            // 신호가 없으면 "조용함"이라고 명시한다 — 고장·미로딩과 구분되어야 한다
            detail: showEscalationSignals
              ? escalationVisibleCount > 0
                ? `알림 ${escalationVisibleCount}건` +
                  (escalationSuppressedCount > 0
                    ? ` · ${escalationSuppressedCount}건 더 있음`
                    : "")
                : "지금은 조용합니다 · 넘을 만한 선이 보도에 없습니다"
              : "꺼짐 · 이웃 침범, 새 무기, 핵 경보 시설 등",
            checked: layerPrefs.showEscalationSignals,
            onChange: setShowEscalationSignals,
            accent: "orange",
          },
          {
            id: "navarea-warnings",
            label: "해상 항행경보",
            detail: showNavareaWarnings
              ? navareaStatus === "loading"
                ? "불러오는 중…"
                : navareaStatus === "error"
                  ? "피드 오류"
                  : `유효 ${navareaFeatures.length.toLocaleString()}건 · 훈련·낙하지·케이블`
              : "꺼짐 · 일본 근해·대만 주변 · 보라 구역",
            checked: layerPrefs.showNavareaWarnings,
            onChange: setShowNavareaWarnings,
            accent: "violet",
          },
          {
            id: "military-warning-zones",
            label: "군사훈련 통제구역",
            detail: showMilitaryWarningZones
              ? navareaStatus === "loading"
                ? "불러오는 중…"
                : navareaStatus === "error"
                  ? "피드 오류"
                  : `구역 ${militaryWarningZoneCount.toLocaleString()}곳 · 실사격·위험작전 · 앰버 빗금`
              : "꺼짐 · 항행경보 중 훈련·사격만 골라 면으로",
            checked: layerPrefs.showMilitaryWarningZones,
            onChange: setShowMilitaryWarningZones,
            accent: "amber",
          },
          {
            id: "launch-impact-zones",
            label: "미사일·발사체 탄착군",
            detail: showLaunchHazards
              ? launchHazardsStatus === "loading"
                ? "불러오는 중…"
                : launchHazardsStatus === "error"
                  ? "피드 오류"
                  : launchHazardCount > 0
                    ? `낙하 위험구역 ${launchHazardCount.toLocaleString()}곳 · 빨간 점선 · 앰버 빗금`
                    : "지금은 없음 · 공식 항행경고·NOTAM 대기"
              : "꺼짐 · 탄도미사일·발사체 낙하 경고만 · 빨간 점선",
            checked: layerPrefs.showLaunchHazards,
            onChange: setShowLaunchHazards,
            accent: "red",
          },
          {
            id: "military-exercises",
            label: "군사 훈련 구역",
            detail: showMilitaryExercises
              ? militaryExercisesStatus === "loading"
                ? "불러오는 중…"
                : militaryExercisesStatus === "error"
                  ? "피드 오류"
                  : `활성 ${militaryExercises.length.toLocaleString()}건 · 해상·육상 구역 · 공시·OSINT`
              : "꺼짐 · 공시·OSINT · 항적은 보너스",
            checked: layerPrefs.showMilitaryExercises,
            onChange: setShowMilitaryExercises,
            accent: "cyan",
          },
          {
            id: "tzeva-adom",
            label: "이스라엘 로켓·공습 경보",
            detail: showTzevaAdom
              ? tzevaAdomActive.length > 0
                ? `지금 경보 ${tzevaAdomActive.length.toLocaleString()}건`
                : tzevaAdomLive
                  ? `감시 중 · 이력 ${tzevaAdomHistory.length.toLocaleString()}건`
                  : tzevaAdomStatus === "geo-blocked"
                    ? "지역 제한"
                    : tzevaAdomHistory.length > 0
                      ? `이력 ${tzevaAdomHistory.length.toLocaleString()}건`
                      : "대기 중"
              : "꺼짐 · 이스라엘 민방위(Oref)",
            checked: layerPrefs.showTzevaAdom,
            onChange: setShowTzevaAdom,
            accent: "red",
          },
          {
            id: "axis-network",
            label: "CRINK 축 관계망",
            detail: "지도 선 제거 · 오른쪽 「회랑」 탭에서 텍스트로 봅니다",
            checked: false,
            onChange: setShowAxisNetwork,
            disabled: true,
            accent: "emerald",
          },
          {
            id: "crink-osm-infra",
            label: "CRINK 인프라",
            detail: (() => {
              if (!isAnyCrinkInfraEnabled(layerPrefs)) {
                return "꺼짐 · 인텔 지도 · 근접 확대 시 활주로·항만";
              }
              if (crinkInfraVisibilityHint) return crinkInfraVisibilityHint;
              if (crinkInfraStatus === "loading") return "불러오는 중…";
              if (crinkInfraStatus === "missing") {
                return "데이터 없음 · npm run crink:infra:extract";
              }
              const on = CRINK_INFRA_LAYERS.filter((l) => Boolean(layerPrefs[l.prefKey])).length;
              const total = CRINK_INFRA_LAYERS.reduce(
                (sum, l) => sum + (crinkInfraPathCountByCategory[l.id] ?? 0),
                0,
              );
              return `${on}종 켜짐 · OSM ${total.toLocaleString()}개 · 근접`;
            })(),
            checked: isAnyCrinkInfraEnabled(layerPrefs),
            onChange: (enabled) => {
              toggleCategoryPrefs(
                Object.fromEntries(
                  CRINK_INFRA_LAYERS.map((l) => [l.prefKey, enabled]),
                ) as Partial<LayerPrefs>,
              );
            },
            accent: "amber",
            presentation: "dropdown",
            options: CRINK_INFRA_LAYERS.map((layer) => ({
              id: `crink-${layer.id}`,
              label: labelLanguage === "en" ? layer.labelEn : layer.labelKo,
              detail:
                layerPrefs[layer.prefKey] && crinkInfraStatus === "ready"
                  ? `${(crinkInfraPathCountByCategory[layer.id] ?? 0).toLocaleString()}개 · OSM`
                  : layerPrefs[layer.prefKey] && crinkInfraStatus === "loading"
                    ? "불러오는 중…"
                    : layerPrefs[layer.prefKey]
                      ? "데이터 없음"
                      : "꺼짐",
              checked: Boolean(layerPrefs[layer.prefKey]),
              onChange: (enabled: boolean) => {
                toggleCategoryPrefs({ [layer.prefKey]: enabled } as Partial<LayerPrefs>);
              },
              accent: layer.accent,
            })),
          },
          {
            id: "conflict-zones",
            label: "추정 분쟁 지역 (데모)",
            detail: showConflictZones
              ? `${visibleConflictZones.length.toLocaleString()}곳 · ${zoom}`
              : "꺼짐 · 참고용 휴리스틱",
            checked: layerPrefs.showConflictZones,
            onChange: setShowConflictZones,
            accent: "red",
          },
          {
            id: "arms-embargo",
            label: "무기 금수 국가",
            detail: showArmsEmbargo
              ? `구역 ${armsEmbargoFramePaths.length.toLocaleString()}곳`
              : "꺼짐 · 유엔 등 금수",
            checked: layerPrefs.showArmsEmbargo,
            onChange: setShowArmsEmbargo,
            accent: "fuchsia",
          },
          {
            id: "gdelt-war",
            label: "뉴스 · 전투·충돌",
            detail: showGdeltWar
              ? gdeltLoading
                ? "불러오는 중…"
                : ukraineGdeltNeonMarkers.length > 0
                  ? `${layerPanelGdeltCounts.war.toLocaleString()}건 · 우크라 ${ukraineGdeltNeonMarkers.length}`
                  : `${layerPanelGdeltCounts.war.toLocaleString()}건`
              : "꺼짐",
            checked: layerPrefs.showGdeltWar,
            onChange: setShowGdeltWar,
            accent: "cyan",
            presentation: "tag",
          },
          {
            id: "gdelt-diplomatic",
            label: "뉴스 · 외교 긴장",
            detail: showGdeltDiplomatic
              ? gdeltLoading
                ? "불러오는 중…"
                : `${layerPanelGdeltCounts.diplomatic.toLocaleString()}건`
              : "꺼짐",
            checked: layerPrefs.showGdeltDiplomatic,
            onChange: setShowGdeltDiplomatic,
            accent: "orange",
            presentation: "tag",
          },
          {
            id: "gdelt-ocean",
            label: "뉴스 · 대양 경쟁",
            detail: showGdeltOceanCompetition
              ? gdeltLoading
                ? "불러오는 중…"
                : "태평양 · 대서양 · 북극"
              : "꺼짐 · 대양 지정학",
            checked: layerPrefs.showGdeltOceanCompetition,
            onChange: setShowGdeltOceanCompetition,
            accent: "blue",
            presentation: "tag",
          },
          {
            id: "gdelt-protest",
            label: "뉴스 · 시위",
            detail: showGdeltProtests
              ? `${layerPanelGdeltCounts.protest.toLocaleString()}건`
              : "꺼짐",
            checked: layerPrefs.showGdeltProtests,
            onChange: setShowGdeltProtests,
            accent: "blue",
            presentation: "tag",
          },
          {
            id: "telegram-osint",
            label: "텔레그램 전장 소식",
            detail: showTelegramOsint
              ? telegramStatus === "loading"
                ? `불러오는 중 · ${TELEGRAM_CHANNEL_COUNT}채널`
                : telegramLive
                  ? `소식 ${telegramAlerts.length.toLocaleString()}건`
                  : telegramStatus === "waiting"
                    ? telegramEmbedMode
                      ? "연결 대기"
                      : "수집기 필요"
                    : telegramAlerts.length > 0
                      ? `${telegramAlerts.length.toLocaleString()}건`
                      : telegramEmbedMode
                        ? `공개 ${TELEGRAM_CHANNEL_COUNT}채널`
                        : "대기 중"
              : "꺼짐 · 공개 채널",
            checked: layerPrefs.showTelegramOsint,
            onChange: setShowTelegramOsint,
            accent: "blue",
          },
        ],
        footer: (
          <>
            {showUkraineControl && !isEconomyViewer ? (
              <div className="mb-2 rounded-[2px] border border-cv-danger/40 bg-cv-danger/10 px-2.5 py-2.5">
                <UkraineFrontLegendContent
                  compact
                  controlDate={ukraineControlDate}
                  lodLabel={
                    viinaDisplay.lod.mode === "hidden"
                      ? "줌인 필요"
                      : viinaDisplay.lod.mode === "overview"
                        ? "개요"
                        : "상세"
                  }
                />
              </div>
            ) : null}
            {showGdeltLayers ? (
              <>
                <button
                  type="button"
                  onClick={() => startTransition(() => void refreshGdeltEvents())}
                  disabled={gdeltLoading}
                  className="w-full rounded-[2px] border border-cv-warn/50 bg-cv-warn/10 px-3 py-2 text-xs text-cv-warn transition hover:border-cv-warn hover:bg-cv-warn/20 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
                >
                  {gdeltLoading ? "뉴스 불러오는 중…" : "뉴스 새로고침"}
                </button>
                {gdeltError ? <p className="mt-2 text-xs leading-5 text-red-200">{gdeltError}</p> : null}
                {gdeltFetchedAt ? (
                  <p className="mt-2 text-meta leading-5 text-slate-500">
                    뉴스 갱신: {formatDateTime(gdeltFetchedAt)}
                  </p>
                ) : null}
              </>
            ) : null}
          </>
        ),
        onToggleAll: (enabled) => {
          setShowDisputeLegendPanel(enabled);
          toggleCategoryPrefs({
            showUkraineControl: enabled,
            showNeptun: enabled,
            showWarZones: enabled,
            showDiplomaticTension: enabled,
            showEastAsiaAdiz: enabled,
            showIslandChains: enabled,
            showChinaTaiwanIncidents: enabled,
            showChinaJapanIncidents: enabled,
            showChinaPhilippinesIncidents: enabled,
            showUsChinaIncidents: enabled,
            showNorthKoreaMissileTests: enabled,
            showNewfeedsIranAttacks: enabled,
            showTzevaAdom: enabled,
            showUkmtoIncidents: enabled,
            showEscalationSignals: enabled,
            showNavareaWarnings: enabled,
            showMilitaryWarningZones: enabled,
            showLaunchHazards: enabled,
            showMilitaryExercises: enabled,
            showAxisNetwork: enabled,
            showConflictZones: enabled,
            showArmsEmbargo: enabled,
            showGdeltWar: enabled,
            showGdeltDiplomatic: enabled,
            showGdeltProtests: enabled,
            showNeptunPreviousTrails: false,
          });
        },
      },
      {
        id: "energy",
        title: "에너지·자원",
        hint: "원유·가스 수송 · 발전·채굴 · 광물",
        items: [
          {
            id: "energy-pipelines",
            label: "원유·가스 수송망",
            detail:
              [
                showOilPipelines && "송유관",
                showGasPipelines && "가스관",
                showLngTerminals && "LNG",
                showSubseaPipelines && "해저관",
              ]
                .filter(Boolean)
                .join(" · ") || "꺼짐 · 파이프라인·터미널",
            checked:
              showOilPipelines ||
              showGasPipelines ||
              showLngTerminals ||
              showSubseaPipelines,
            onChange: (enabled) => {
              setShowOilPipelines(enabled);
              setShowGasPipelines(enabled);
              setShowLngTerminals(enabled);
              setShowSubseaPipelines(enabled);
            },
            accent: "orange",
            presentation: "dropdown",
            options: [
              {
                id: "oil-pipelines",
                label: "송유관",
                detail: showOilPipelines
                  ? `${visibleOilPipelines.length.toLocaleString()}개`
                  : off(staticCounts.oilPipelines),
                checked: layerPrefs.showOilPipelines,
                onChange: setShowOilPipelines,
                accent: "orange",
              },
              {
                id: "gas-pipelines",
                label: "가스관",
                detail: showGasPipelines
                  ? `${visibleGasPipelines.length.toLocaleString()}개`
                  : off(staticCounts.gasPipelines),
                checked: layerPrefs.showGasPipelines,
                onChange: setShowGasPipelines,
                accent: "green",
              },
              {
                id: "lng-terminals",
                label: "액화가스(LNG) 터미널",
                detail: showLngTerminals
                  ? `${visibleStaticPoints.filter((p) => p.kind === "lng-terminal").length.toLocaleString()}곳`
                  : off(staticCounts.lngTerminals),
                checked: layerPrefs.showLngTerminals,
                onChange: setShowLngTerminals,
                accent: "orange",
              },
              {
                id: "subsea-pipelines",
                label: "해저 파이프라인",
                detail: showSubseaPipelines
                  ? `${visibleSubseaPipelines.length.toLocaleString()}개 · EMODnet`
                  : off(staticCounts.subseaPipelines),
                checked: layerPrefs.showSubseaPipelines,
                onChange: setShowSubseaPipelines,
                accent: "cyan",
              },
            ],
          },
          {
            id: "gem-resources",
            label: "발전·채굴·산업 시설",
            detail: (() => {
              const on = GEM_RESOURCE_LAYERS.filter((l) => Boolean(layerPrefs[l.prefKey])).length;
              return on > 0
                ? `${on}/${GEM_RESOURCE_LAYERS.length} 켜짐 · GEM`
                : "꺼짐 · 석탄·재생·석유가스·산업 (GEM)";
            })(),
            checked: GEM_RESOURCE_LAYERS.some((l) => Boolean(layerPrefs[l.prefKey])),
            onChange: (enabled) => {
              for (const layer of GEM_RESOURCE_LAYERS) {
                togglePref(layer.prefKey, enabled);
              }
            },
            accent: "amber",
            presentation: "dropdown",
            options: GEM_RESOURCE_GROUPS.map((group) => {
              const layers = group.layerIds
                .map((id) => gemLayerById(id))
                .filter((l): l is NonNullable<typeof l> => Boolean(l));
              const onCount = layers.filter((l) => Boolean(layerPrefs[l.prefKey])).length;
              const gemLang = labelLanguage === "en" ? "en" : "ko";
              const gemNames = layers
                .map((l) => (gemLang === "en" ? l.labelEn : l.labelKo))
                .join(" · ");
              return {
                id: group.id,
                label: gemLang === "en" ? group.labelEn : group.labelKo,
                detail:
                  onCount > 0
                    ? `${onCount}/${layers.length} 켜짐`
                    : `꺼짐 · ${gemNames}`,
                checked: onCount > 0,
                onChange: (enabled: boolean) => {
                  for (const layer of layers) togglePref(layer.prefKey, enabled);
                },
                accent: "orange" as const,
                presentation: "dropdown" as const,
                options: layers.map((layer) => {
                  const checked = Boolean(layerPrefs[layer.prefKey]);
                  const total = staticCounts.gemResources?.[layer.id] ?? 0;
                  const visible = visibleStaticPoints.filter((p) => p.kind === layer.kind).length;
                  return {
                    id: layer.id,
                    label: gemLang === "en" ? layer.labelEn : layer.labelKo,
                    detail: checked ? `${visible.toLocaleString()}곳` : off(total),
                    checked,
                    onChange: (v: boolean) => togglePref(layer.prefKey, v),
                    accent: "orange" as const,
                  };
                }),
              };
            }),
          },
          {
            id: "energy-other",
            label: "광물 매장지·원자력 시설",
            detail:
              [showResources && "광물", showNuclearSites && "원자력"]
                .filter(Boolean)
                .join(" · ") || "꺼짐 · 매장지·원전·연구시설",
            checked: showResources || showNuclearSites,
            onChange: (enabled) => {
              setShowResources(enabled);
              setShowNuclearSites(enabled);
            },
            accent: "orange",
            presentation: "dropdown",
            options: [
              {
                id: "resources",
                label: "광물·자원 매장지",
                detail: showResources
                  ? `매장면 ${staticCounts.resourceDeposits ?? 0} · 점 ${staticCounts.resources ?? 0}`
                  : off(staticCounts.resources),
                checked: layerPrefs.showResources,
                onChange: setShowResources,
                accent: "orange",
              },
              {
                id: "nuclear",
                label: "원자력 시설",
                detail: showNuclearSites ? "발전소·연구시설" : "꺼짐",
                checked: layerPrefs.showNuclearSites,
                onChange: setShowNuclearSites,
                accent: "orange",
              },
            ],
          },
          {
            id: "newfeeds-iran",
            label: "이란·중동 공격 소식",
            detail: showNewfeedsIranAttacks
              ? newfeedsStatus === "loading"
                ? "불러오는 중…"
                : newfeedsStatus === "error"
                  ? "피드 오류"
                  : (() => {
                      const threat = localizeNewfeedsThreatLabel(
                        newfeedsThreatLabel,
                        labelLanguage,
                      );
                      return threat
                        ? `${threat} · ${newfeedsAttacks.length}건`
                        : `공격 지점 ${newfeedsAttacks.length}건 · 유가 민감`;
                    })()
              : labelLanguage === "en"
                ? "Off · oil-sensitive · Iranian state/official · red dots"
                : "꺼짐 · 유가 민감 · 이란 국영·공식 · 빨간 점",
            checked: layerPrefs.showNewfeedsIranAttacks,
            onChange: setShowNewfeedsIranAttacks,
            accent: "orange",
          },
          {
            id: "ukmto-incidents",
            label: "상선 피습·나포 경보",
            detail: showUkmtoIncidents
              ? ukmtoStatus === "loading"
                ? "불러오는 중…"
                : ukmtoStatus === "error"
                  ? "피드 오류"
                  : `경보 ${ukmtoIncidents.length.toLocaleString()}건 · 물류 스트레스 신호`
              : "꺼짐 · 홍해·호르무즈 등 · 비공식 소스",
            checked: layerPrefs.showUkmtoIncidents,
            onChange: setShowUkmtoIncidents,
            accent: "orange",
          },
          {
            id: "navarea-warnings",
            label: "해상 항행경보",
            detail: showNavareaWarnings
              ? navareaStatus === "loading"
                ? "불러오는 중…"
                : navareaStatus === "error"
                  ? "피드 오류"
                  : `유효 ${navareaFeatures.length.toLocaleString()}건 · 물류·해상 제약`
              : "꺼짐 · 항행 폐쇄·훈련 구역",
            checked: layerPrefs.showNavareaWarnings,
            onChange: setShowNavareaWarnings,
            accent: "violet",
          },
          {
            id: "military-warning-zones",
            label: "군사훈련 통제구역",
            detail: showMilitaryWarningZones
              ? navareaStatus === "loading"
                ? "불러오는 중…"
                : navareaStatus === "error"
                  ? "피드 오류"
                  : `구역 ${militaryWarningZoneCount.toLocaleString()}곳 · 해상 제약 · 앰버 빗금`
              : "꺼짐 · 항행경보 중 훈련·사격 구역만",
            checked: layerPrefs.showMilitaryWarningZones,
            onChange: setShowMilitaryWarningZones,
            accent: "amber",
          },
          {
            id: "launch-impact-zones",
            label: "미사일·발사체 탄착군",
            detail: showLaunchHazards
              ? launchHazardsStatus === "loading"
                ? "불러오는 중…"
                : launchHazardsStatus === "error"
                  ? "피드 오류"
                  : launchHazardCount > 0
                    ? `낙하 위험구역 ${launchHazardCount.toLocaleString()}곳 · 해상 제약 · 빨간 점선`
                    : "지금은 없음 · 공식 항행경고·NOTAM 대기"
              : "꺼짐 · 낙하·재진입 위험구역만",
            checked: layerPrefs.showLaunchHazards,
            onChange: setShowLaunchHazards,
            accent: "red",
          },
          {
            id: "military-exercises",
            label: "군사 훈련 구역",
            detail: showMilitaryExercises
              ? militaryExercisesStatus === "loading"
                ? "불러오는 중…"
                : militaryExercisesStatus === "error"
                  ? "피드 오류"
                  : `활성 ${militaryExercises.length.toLocaleString()}건 · 해상·육상 훈련 구역`
              : "꺼짐 · 공시 기반 훈련 구역",
            checked: layerPrefs.showMilitaryExercises,
            onChange: setShowMilitaryExercises,
            accent: "cyan",
          },
        ],
        onToggleAll: (enabled) =>
          toggleCategoryPrefs({
            showOilPipelines: enabled,
            showGasPipelines: enabled,
            showLngTerminals: enabled,
            showSubseaPipelines: enabled,
            showGemCoalPlants: enabled,
            showGemCoalMines: enabled,
            showGemCoalTerminals: enabled,
            showGemNuclear: enabled,
            showGemSolar: enabled,
            showGemWind: enabled,
            showGemHydro: enabled,
            showGemGeothermal: enabled,
            showGemBioenergy: enabled,
            showGemOilGasPlants: enabled,
            showGemOilGasExtraction: enabled,
            showGemIronOre: enabled,
            showGemCement: enabled,
            showGemSteel: enabled,
            showGemChemicals: enabled,
            showResources: enabled,
            showNuclearSites: enabled,
            showNewfeedsIranAttacks: enabled,
            showUkmtoIncidents: enabled,
            showEscalationSignals: enabled,
            showNavareaWarnings: enabled,
            showMilitaryWarningZones: enabled,
            showLaunchHazards: enabled,
            showMilitaryExercises: enabled,
          }),
      },
      {
        id: "transport",
        title: "운송 · 통신",
        hint: isEconomyViewer
          ? "초크 · 항로 · 코리도 (시장 리스크)"
          : "민항기 · 선박 · 항로 · 해저 케이블",
        items: [
          {
            id: "air-traffic",
            label: labelLanguage === "en" ? "Civil aircraft" : "민항기",
            detail: showAirTraffic
              ? [
                  labelLanguage === "en"
                    ? `${civAircraft.length.toLocaleString()} shown`
                    : `${civAircraft.length.toLocaleString()}대 표시`,
                  describeFeedMeta(civFeedMeta, labelLanguage === "en" ? "en" : "ko", {
                    label: labelLanguage === "en" ? "pos." : "위치",
                  }),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : labelLanguage === "en"
                ? "Off · Aircraft tracking (OpenSky / ADS-B) global (with key)"
                : "꺼짐 · 항공기 실시간 항적(OpenSky / ADS-B) 전세계(키 있으면)",
            checked: layerPrefs.showAirTraffic,
            onChange: setShowAirTraffic,
            accent: "blue",
          },
          {
            id: "ais",
            label: labelLanguage === "en" ? "Vessels (AIS)" : "선박 (AIS)",
            detail: showAis
              ? [
                  labelLanguage === "en"
                    ? `${aisVessels.length.toLocaleString()} shown`
                    : `${aisVessels.length.toLocaleString()}척 표시`,
                  describeFeedMeta(aisFeedMeta, labelLanguage === "en" ? "en" : "ko", {
                    label: labelLanguage === "en" ? "pos." : "위치",
                  }),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : labelLanguage === "en"
                ? "Off"
                : "꺼짐",
            checked: layerPrefs.showAis,
            onChange: setShowAis,
            accent: "blue",
          },
          {
            id: "shipping",
            label: "해상 항로",
            detail: showShippingLanes
              ? `${visibleShipping.length.toLocaleString()}개 · ${zoom}`
              : off(staticCounts.shipping),
            checked: layerPrefs.showShippingLanes,
            onChange: setShowShippingLanes,
            accent: "blue",
          },
          ...(isEconomyViewer
            ? ([
                {
                  id: "us-dfc-supply",
                  label: "미국 개발금융 투자국",
                  detail: "지도 선 제거 · 「회랑」 탭 DFC 목록에서 텍스트로 봅니다",
                  checked: false,
                  onChange: setShowUsDfcSupplyChain,
                  disabled: true,
                  accent: "blue",
                },
                {
                  id: "bri-trade",
                  label: "일대일로 무역 연결",
                  detail: "지도 선 제거 · 「회랑」 탭 BRI 목록에서 텍스트로 봅니다",
                  checked: false,
                  onChange: setShowBriTradeConnectivity,
                  disabled: true,
                  accent: "amber",
                },
                {
                  id: "gta-interventions",
                  label: "GTA 무역조치",
                  detail: showGtaInterventions
                    ? `호 ${gtaTradePaths.length.toLocaleString()} · 조치 ${gtaInterventionCount.toLocaleString()}건 · Global Trade Alert`
                    : "꺼짐 · 관세·보조금·수출제한 (시행국→대상국)",
                  checked: layerPrefs.showGtaInterventions,
                  onChange: setShowGtaInterventions,
                  accent: "red",
                },
                {
                  id: "strategic-corridors",
                  label: "전략 물류·육상 회랑",
                  detail: "지도 점선 제거 · 「회랑」 탭에서 INSTC·미들 코리도·TSR 텍스트",
                  checked: false,
                  onChange: setShowStrategicCorridors,
                  disabled: true,
                  accent: "amber",
                },
              ] satisfies LayerToggleItem[])
            : ([
                {
                  id: "strategic-corridors",
                  label: "전략 물류·육상 회랑",
                  detail: "지도 점선 제거 · 「회랑」 탭에서 INSTC·미들 코리도·TSR 텍스트",
                  checked: false,
                  onChange: setShowStrategicCorridors,
                  disabled: true,
                  accent: "amber",
                },
                {
                  id: "allied-logistics-corridors",
                  label: "동맹 물류 회랑",
                  detail: "지도 점선 제거 · 「회랑」 탭 군수·보급 회랑 텍스트",
                  checked: false,
                  onChange: setShowAlliedLogisticsCorridors,
                  disabled: true,
                  accent: "blue",
                },
                {
                  id: "sanctions-evasion-corridors",
                  label: "제재 회피 회랑",
                  detail: "지도 점선 제거 · 「회랑」 탭 제재 회피 회랑 텍스트",
                  checked: false,
                  onChange: setShowSanctionsEvasionCorridors,
                  disabled: true,
                  accent: "amber",
                },
                {
                  id: "ses-gauge",
                  label: "제재 회피 강도",
                  detail: showSesChip ? "우상단 제재 회피 강도 0~100" : "꺼짐",
                  checked: layerPrefs.showSesChip,
                  onChange: setShowSesChip,
                  accent: "amber" as const,
                  modes: ["conflict"] as Array<"conflict" | "economy">,
                },
              ] satisfies LayerToggleItem[])),
          {
            id: "cables",
            label: "해저 케이블",
            detail: showSubmarineCables
              ? `${visibleCables.length.toLocaleString()}개 · ${zoom}`
              : off(staticCounts.cables),
            checked: layerPrefs.showSubmarineCables,
            onChange: setShowSubmarineCables,
            accent: "blue",
          },
          {
            id: "tunnels",
            label: "해저터널",
            detail: showSubmarineTunnels
              ? `${visibleStaticPoints.filter((p) => p.kind === "submarine-tunnel").length.toLocaleString()}곳`
              : "꺼짐",
            checked: layerPrefs.showSubmarineTunnels,
            onChange: setShowSubmarineTunnels,
            accent: "blue",
          },
          {
            id: "ixp",
            label: "인터넷 교환점",
            detail: showInternetExchanges ? "인터넷 거점" : "꺼짐",
            checked: layerPrefs.showInternetExchanges,
            onChange: setShowInternetExchanges,
            accent: "blue",
          },
          {
            id: "logistics-risk",
            label: "해상 요충지·협로",
            detail: showLogisticsRisk
              ? `${visibleStaticPoints.filter((p) => p.kind === "chokepoint" || p.kind === "logistics-hub").length.toLocaleString()}곳 · 해협·운하 등`
              : off(staticCounts.logisticsRisk),
            checked: layerPrefs.showLogisticsRisk,
            onChange: setShowLogisticsRisk,
            accent: "orange",
          },
          {
            id: "logistics-stress",
            label: "혼잡·위험 해협 표시",
            detail: showLogisticsStress
              ? "위험하거나 막힌 곳을 붉게 (UKMTO·IMF 항만 물동량 기준)"
              : "꺼짐 · 모두 주황색",
            checked: layerPrefs.showLogisticsStress,
            onChange: setShowLogisticsStress,
            accent: "red",
          },
          ...(isEconomyViewer
            ? [
                {
                  id: "gscpi-gauge" as const,
                  label: "공급망 압력",
                  detail: showGscpiGauge ? "상단 고정 · 압력 1~5" : "꺼짐",
                  checked: layerPrefs.showGscpiGauge,
                  onChange: setShowGscpiGauge,
                  accent: "emerald" as const,
                  modes: ["economy"] as Array<"conflict" | "economy">,
                },
              ]
            : []),
          {
            id: "critical-nodes",
            label: "핵심 인프라 노드",
            detail: showCriticalNodes
              ? `${visibleStaticPoints.filter((p) => p.kind === "critical-node").length.toLocaleString()}곳 · 전략 인프라`
              : off(staticCounts.criticalNodes ?? 31),
            checked: layerPrefs.showCriticalNodes,
            onChange: setShowCriticalNodes,
            accent: "orange",
          },
          ...(isEconomyViewer || isLiveViewer
            ? []
            : [
                {
                  id: "weekly-ship-moves" as const,
                  label:
                    labelLanguage === "en"
                      ? "Weekly ship movements"
                      : "주간 함선 동향",
                  detail: showWeeklyShipMoves
                    ? labelLanguage === "en"
                      ? `Map fixes ${weeklyShipMoveCount.toLocaleString()}`
                      : `지도 확정 ${weeklyShipMoveCount.toLocaleString()}건`
                    : labelLanguage === "en"
                      ? "Off"
                      : "꺼짐",
                  checked: layerPrefs.showWeeklyShipMoves,
                  onChange: setShowWeeklyShipMoves,
                  accent: "cyan" as const,
                },
                {
                  id: "reef-watch" as const,
                  label:
                    labelLanguage === "en"
                      ? "South China Sea reefs & islands"
                      : "남중국해 인공섬·암초",
                  detail: showReefWatch
                    ? reefWatchStatus === "error"
                      ? labelLanguage === "en"
                        ? "Fetch error · cached features may be empty"
                        : "조회 실패 · 재시도 중"
                      : labelLanguage === "en"
                        ? `${reefWatchFeatureCount} features · ${reefWatchTrafficCount} aircraft`
                        : `관측지 ${reefWatchFeatureCount}곳 · 항적 ${reefWatchTrafficCount}`
                    : labelLanguage === "en"
                      ? "Off · Aircraft tracking (OpenSky) near reefs"
                      : "꺼짐 · 암초 근접 항공기 실시간 항적(OpenSky)",
                  checked: layerPrefs.showReefWatch,
                  onChange: setShowReefWatch,
                  accent: "cyan" as const,
                },
              ]),
          ...(isEconomyViewer
            ? []
            : [
                {
                  id: "disguised-vessels" as const,
                  label:
                    labelLanguage === "en"
                      ? "Spoofed & shadow fleet"
                      : "위장·그림자 함대",
                  detail: showDisguisedVessels
                    ? disguisedLoading
                      ? labelLanguage === "en"
                        ? "Loading…"
                        : "불러오는 중…"
                      : [
                          labelLanguage === "en"
                            ? `Seed ${disguisedVessels.length.toLocaleString()} · illicit / dark fleet`
                            : `시드 ${disguisedVessels.length.toLocaleString()}척 · 불법 컨테이너/다크플리트`,
                          gfwDarkFleetAvailable
                            ? labelLanguage === "en"
                              ? `GFW events ${gfwDarkFleetCount.toLocaleString()}`
                              : `GFW 이벤트 ${gfwDarkFleetCount.toLocaleString()}건`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                    : labelLanguage === "en"
                      ? "Off"
                      : "꺼짐",
                  checked: layerPrefs.showDisguisedVessels,
                  onChange: setShowDisguisedVessels,
                  accent: "fuchsia" as const,
                },
              ]),
        ],
        footer: (
          <>
            <button
              type="button"
              onClick={() => startTransition(() => void refreshCivAircraft())}
              disabled={civLoading || !showAirTraffic}
              className="w-full rounded-[2px] border border-cv-info/50 bg-cv-info/10 px-3 py-2 text-xs text-cv-info transition hover:border-cv-info hover:bg-cv-info/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            >
              {civLoading
                ? labelLanguage === "en"
                  ? "Loading civil tracks…"
                  : "민간 항적 불러오는 중…"
                : labelLanguage === "en"
                  ? "Refresh civil tracks"
                  : "민간 항적 새로고침"}
            </button>
            {civError ? <p className="mt-2 text-xs leading-5 text-red-200">{civError}</p> : null}
          </>
        ),
        onToggleAll: (enabled) =>
          toggleCategoryPrefs({
            showShippingLanes: enabled,
            showAirTraffic: enabled,
            ...(isEconomyViewer
              ? {
                  showBriTradeConnectivity: enabled,
                  showUsDfcSupplyChain: enabled,
                  showGtaInterventions: enabled,
                }
              : {}),
            showSubmarineCables: enabled,
            showSubmarineTunnels: enabled,
            showInternetExchanges: enabled,
            showLogisticsRisk: enabled,
            showCriticalNodes: enabled,
            showAis: enabled,
            showAisMilitary: enabled,
            showAisCommercial: enabled,
            ...(isEconomyViewer
              ? {}
              : {
                  showDisguisedVessels: enabled,
                  showWeeklyShipMoves: enabled,
                  showReefWatch: enabled,
                }),
          }),
      },
      {
        id: "military",
        title: "군사 · 안보",
        hint: "기지, 항공, 정찰위성, 난민",
        items: [
          {
            id: "military-air",
            label: labelLanguage === "en" ? "Military aircraft" : "군용기",
            detail: showMilitaryActivity
              ? [
                  `표시 ${milAircraft.length.toLocaleString()}대`,
                  describeFeedMeta(milFeedMeta, labelLanguage === "en" ? "en" : "ko", {
                    label: labelLanguage === "en" ? "pos." : "위치",
                  }),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "꺼짐",
            checked: layerPrefs.showMilitaryActivity,
            onChange: setShowMilitaryActivity,
            accent: "red",
            modes: ["conflict", "live"] as Array<"conflict" | "economy" | "live">,
          },
          {
            /** 세부 필터 — 헬기·경량기를 빼고 정찰·급유·수송·전투만 */
            id: "military-air-core",
            label: "핵심 작전 기체만",
            detail: !showMilitaryActivity
              ? "군용기를 켜면 적용"
              : showMilitaryAirCoreOnly
                ? `정찰·급유·수송·전투 ${milAircraft.length.toLocaleString()}대`
                : "꺼짐 · 헬기·경량기까지 전부",
            checked: layerPrefs.showMilitaryAirCoreOnly,
            onChange: setShowMilitaryAirCoreOnly,
            accent: "red",
            modes: ["conflict", "live"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "military-bases",
            label: "군사기지",
            detail: anyMilitaryBaseLayer
              ? [
                  showMilitaryBases && `미군 ${milForceCount("us")}`,
                  showRokMilitaryBases && `한국 ${milForceCount("rok")}`,
                  showJapanMilitaryBases && `일본 ${milForceCount("japan")}`,
                  showTaiwanMilitaryBases && `대만 ${milForceCount("taiwan")}`,
                  showPhilippinesMilitaryBases && `필리핀 ${milForceCount("philippines")}`,
                  showAustraliaMilitaryBases && `호주 ${milForceCount("australia")}`,
                  showEasternNatoMilitaryBases && `동유럽 ${milForceCount("eastern-nato")}`,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : off(staticCounts.militaryBases),
            checked: anyMilitaryBaseLayer,
            onChange: (enabled) => {
              if (enabled) {
                setShowMilitaryBases(true);
                return;
              }
              setShowMilitaryBases(false);
              setShowRokMilitaryBases(false);
              setShowJapanMilitaryBases(false);
              setShowTaiwanMilitaryBases(false);
              setShowPhilippinesMilitaryBases(false);
              setShowAustraliaMilitaryBases(false);
              setShowEasternNatoMilitaryBases(false);
            },
            accent: "blue",
            presentation: "dropdown",
            options: [
              {
                id: "military-bases-us",
                label: "미군",
                detail: showMilitaryBases
                  ? `구역 ${visibleMilitaryBaseAreas.length.toLocaleString()} · 시설 ${milForceCount("us")}`
                  : off(staticCounts.militaryBases),
                checked: layerPrefs.showMilitaryBases,
                onChange: setShowMilitaryBases,
                accent: "blue",
              },
              {
                id: "military-bases-rok",
                label: "한국",
                detail: showRokMilitaryBases
                  ? `시설 ${milForceCount("rok")}`
                  : "꺼짐 · 전선 OSM",
                checked: layerPrefs.showRokMilitaryBases,
                onChange: setShowRokMilitaryBases,
                accent: "blue",
              },
              {
                id: "military-bases-japan",
                label: "일본",
                detail: showJapanMilitaryBases
                  ? `시설 ${milForceCount("japan")}`
                  : "꺼짐 · 전선 OSM",
                checked: layerPrefs.showJapanMilitaryBases,
                onChange: setShowJapanMilitaryBases,
                accent: "blue",
              },
              {
                id: "military-bases-taiwan",
                label: "대만",
                detail: showTaiwanMilitaryBases
                  ? `시설 ${milForceCount("taiwan")}`
                  : "꺼짐 · OSM·시드",
                checked: layerPrefs.showTaiwanMilitaryBases,
                onChange: setShowTaiwanMilitaryBases,
                accent: "blue",
              },
              {
                id: "military-bases-philippines",
                label: "필리핀",
                detail: showPhilippinesMilitaryBases
                  ? `시설 ${milForceCount("philippines")}`
                  : "꺼짐 · 1선 기지",
                checked: layerPrefs.showPhilippinesMilitaryBases,
                onChange: setShowPhilippinesMilitaryBases,
                accent: "blue",
              },
              {
                id: "military-bases-australia",
                label: "호주",
                detail: showAustraliaMilitaryBases
                  ? `시설 ${milForceCount("australia")}`
                  : "꺼짐 · ADF OSM·시드",
                checked: layerPrefs.showAustraliaMilitaryBases,
                onChange: setShowAustraliaMilitaryBases,
                accent: "blue",
              },
              {
                id: "military-bases-eastern-nato",
                label: "동유럽 NATO 기지",
                detail: showEasternNatoMilitaryBases
                  ? `시설 ${milForceCount("eastern-nato")}`
                  : "꺼짐 · 폴란드·발트·핀란드",
                checked: layerPrefs.showEasternNatoMilitaryBases,
                onChange: setShowEasternNatoMilitaryBases,
                accent: "blue",
              },
            ],
          },
          {
            id: "strategic-missile",
            label: "미사일 기지·시험장",
            detail:
              [
                showMissileSilos && "사일로",
                showStrategicMissileBases && "RVSN",
                showMissileTestSites && "시험장",
                showMissileSiloFields && "조사격자",
              ]
                .filter(Boolean)
                .join(" · ") || "꺼짐 · 중국·러시아·남아시아",
            checked:
              showMissileSilos ||
              showStrategicMissileBases ||
              showMissileTestSites ||
              showMissileSiloFields,
            onChange: (enabled) => {
              setShowMissileSilos(enabled);
              setShowStrategicMissileBases(enabled);
              setShowMissileTestSites(enabled);
              setShowMissileSiloFields(enabled);
            },
            accent: "red",
            presentation: "dropdown",
            options: [
              {
                id: "missile-silos",
                label: "중국 미사일 사일로",
                detail: showMissileSilos
                  ? `사일로 ${visibleStaticPoints.filter((p) => p.kind === "missile-silo").length.toLocaleString()} · 위먼·하미·항긴기`
                  : off(staticCounts.missileSilos),
                checked: layerPrefs.showMissileSilos,
                onChange: setShowMissileSilos,
                accent: "red",
              },
              {
                id: "strategic-missile-bases",
                label: "러시아 전략미사일 부대",
                detail: showStrategicMissileBases
                  ? `주둔지 ${visibleStaticPoints.filter((p) => p.kind === "strategic-missile-base").length}`
                  : off(staticCounts.strategicMissileBases),
                checked: layerPrefs.showStrategicMissileBases,
                onChange: setShowStrategicMissileBases,
                accent: "red",
              },
              {
                id: "missile-test-sites",
                label: "인도·파키스탄 미사일 시험장",
                detail: showMissileTestSites
                  ? `시험장 ${visibleStaticPoints.filter((p) => p.kind === "missile-test-site").length}`
                  : off(staticCounts.missileTestSites),
                checked: layerPrefs.showMissileTestSites,
                onChange: setShowMissileTestSites,
                accent: "red",
              },
              {
                id: "missile-silo-fields",
                label: "중국 사일로 후보 조사지",
                detail: showMissileSiloFields
                  ? `격자 ${visibleMissileSiloFields.length.toLocaleString()} · 확인 사일로 아님`
                  : off(staticCounts.missileSiloFields),
                checked: layerPrefs.showMissileSiloFields,
                onChange: setShowMissileSiloFields,
                accent: "orange",
              },
            ],
          },
          {
            id: "strategic-nuclear-sites",
            label: "전략 핵시설 (군사)",
            detail: showStrategicNuclearSites
              ? `시설 ${STRATEGIC_NUCLEAR_SITES.length}곳 · 10개국 · 검은 원·검은 별`
              : "꺼짐 · 농축·재처리·탄두·SSBN·ICBM·실험장",
            checked: layerPrefs.showStrategicNuclearSites,
            onChange: setShowStrategicNuclearSites,
            accent: "red",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "nuclear-sub-watch",
            label: "3대 핵잠 (공개 확인 72h)",
            detail: showNuclearSubWatch
              ? "미·중·러 SSBN·SSGN·SSN · 공식 기항·통과만 72h 노출 · 실시간 위치 아님"
              : "꺼짐 · 공식 공개 확인만 72시간 노출 (가짜 위치 없음)",
            checked: layerPrefs.showNuclearSubWatch,
            onChange: setShowNuclearSubWatch,
            accent: "red",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "strategic-infra",
            label: "전략 인프라 (비군사)",
            detail: layerPrefs.showStrategicInfra
              ? `에너지 터미널·항만 ${STRATEGIC_INFRA_SITES.length}곳 · 라임 별 · 출처·확인일 표시`
              : "꺼짐 · 호르무즈·홍해·흑해·발트해에 닿은 터미널과 항만",
            checked: layerPrefs.showStrategicInfra,
            onChange: setShowStrategicInfra,
            accent: "lime",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "crink-bases",
            label: "CRINK 공개 핵심 기지 3D",
            detail: showCrinkBases
              ? `기지 ${CRINK_BASES.length}곳 · 줌 6+ 3D · 클릭하면 7일 OSINT 보고서`
              : "꺼짐 · 중·러·이·북 공개 좌표 기지 · 줌 6+ 3D",
            checked: layerPrefs.showCrinkBases,
            onChange: setShowCrinkBases,
            accent: "red",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            /** 국가별 탄두 수 — 사건이 아니라 배경 지표라 기본 OFF (#502) */
            id: "nuclear-stockpiles",
            label: "핵탄두 보유량",
            detail: showNuclearStockpiles
              ? "핵보유국 아이콘 · OWID 탄두 수"
              : "꺼짐 · 국가별 탄두 수 (지도 백과)",
            checked: layerPrefs.showNuclearStockpiles,
            onChange: setShowNuclearStockpiles,
            accent: "red",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "intel",
            label: "정보·감시 거점",
            detail: showIntelHotspots ? "정찰·감시 거점" : "꺼짐",
            checked: layerPrefs.showIntelHotspots,
            onChange: setShowIntelHotspots,
            accent: "orange",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          ...(!isEconomyViewer && !isLiveViewer
            ? [
                {
                  id: "recon-satellites",
                  label: "정찰위성",
                  detail: showReconSatellites
                    ? reconSatStatus === "loading"
                      ? "TLE 불러오는 중…"
                      : reconSatStatus === "error"
                        ? `TLE 로드 실패${reconSatError ? ` · ${reconSatError}` : ""}`
                        : reconSatCount > 0
                          ? `${reconSatCount.toLocaleString()}기 · SGP4 실시간`
                          : "CelesTrak 응답 없음 · 잠시 후 재시도"
                    : "꺼짐 · 공개 TLE 기반 위치",
                  checked: layerPrefs.showReconSatellites,
                  onChange: setShowReconSatellites,
                  accent: "violet" as const,
                  modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
                },
              ]
            : []),
          ...(isLiveViewer
            ? [
                {
                  id: "gps-interference",
                  label: "GPS 재밍",
                  detail: showGpsInterference
                    ? gpsJamStatus === "loading"
                      ? "불러오는 중…"
                      : gpsJamStatus === "error"
                        ? "로드 실패 · 전전일 폴백 확인"
                        : `${gpsJamCellCount.toLocaleString()}셀 · ${gpsJamDate ?? "—"} · ADS-B GNSS 이상`
                    : "꺼짐 · 항공기 GNSS 이상 셀 (재머 위치 아님)",
                  checked: layerPrefs.showGpsInterference,
                  onChange: setShowGpsInterference,
                  accent: "red" as const,
                  modes: ["live"] as Array<"conflict" | "economy" | "live">,
                },
              ]
            : []),
          {
            id: "faction-colors",
            label: "진영색",
            detail: layerPrefs.showFactionColors
              ? "진영 모드 2분리(① 서방/반서방 ↔ ② 스윙·BRICS+) 영토 음영 (전선은 따로)"
              : "꺼짐 · 진영 음영을 숨김 (전선은 따로 켜짐)",
            checked: layerPrefs.showFactionColors,
            onChange: setShowFactionColors,
            accent: "blue",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "allied-blocs",
            label: "① 서방 / 반서방 — 대항 구도 (NATO·AUKUS·QUAD·CRINK)",
            detail:
              factionMode !== "west"
                ? "꺼짐 — 지금은 ② 스윙 및 브릭스 모드 (누르면 서방/반서방으로 전환)"
                : layerPrefs.showAlliedBlocs
                  ? "NATO·AUKUS·QUAD·동맹 vs CRINK 반서방 정면 충돌·억제 음영 (한국·일본·필리핀·태국·카타르·바레인 포함)"
                  : "꺼짐 · NATO·AUKUS·QUAD·CRINK 국가 음영",
            checked: layerPrefs.showAlliedBlocs && factionMode === "west",
            onChange: (checked) => {
              if (checked) {
                if (factionMode !== "west") setFactionMode("west");
                setShowAlliedBlocs(true);
              } else {
                setShowAlliedBlocs(false);
              }
            },
            accent: "blue",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "csto-bloc",
            label: "CSTO (러시아 주도 · CRINK 연계)",
            detail: layerPrefs.showCstoBloc
              ? "아르메니아는 소속 논쟁 중이라 옅게 표시"
              : "꺼짐 — 소속 범위 논쟁 있어 기본 꺼짐",
            checked: layerPrefs.showCstoBloc,
            onChange: setShowCstoBloc,
            accent: "orange",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "swing-blocs",
            label: "② 스윙 및 브릭스 — 실리 한 묶음 (인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트)",
            detail:
              factionMode === "swing"
                ? "앰버·골드 국토 — 제재 우회·결제 통화·해협·원자재·양다리 방산 캐스팅보트 (호버·클릭 카드)"
                : "꺼짐 — 누르면 서방/반서방 대신 스윙·BRICS+ 모드로 전환",
            checked: factionMode === "swing" && layerPrefs.showFactionColors,
            onChange: (checked) => {
              if (checked) {
                setFactionMode("swing");
                if (!layerPrefs.showFactionColors) setShowFactionColors(true);
              } else if (factionMode === "swing") {
                setFactionMode("west");
              }
            },
            accent: "amber",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "refugee",
            label: "난민 캠프",
            detail: showRefugeeCamps ? "난민 수용 시설" : "꺼짐",
            checked: layerPrefs.showRefugeeCamps,
            onChange: setShowRefugeeCamps,
            accent: "orange",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
        ],
        footer: (
          <>
            <div data-faction-mode-panel className="mb-2 space-y-1">
              <div
                role="group"
                aria-label={labelLanguage === "en" ? "Faction mode" : "진영 모드"}
                className="grid grid-cols-2 gap-1"
              >
                {factionModeOptions().map((option) => {
                  const active = factionMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-faction-mode-panel-button={option.id}
                      aria-pressed={active}
                      onClick={() => {
                        if (active) return;
                        setFactionMode(option.id);
                        if (!layerPrefs.showFactionColors) setShowFactionColors(true);
                      }}
                      className={`rounded-[2px] border px-2 py-1 text-left font-mono text-micro leading-snug transition ${
                        active
                          ? option.id === "swing"
                            ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                            : "border-cv-amber/60 bg-cv-amber/15 text-cv-amberText"
                          : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:text-cv-termText"
                      }`}
                    >
                      {active ? "● " : "○ "}
                      {labelLanguage === "en" ? option.en : option.ko}
                    </button>
                  );
                })}
              </div>
              <p data-faction-mode-panel-legend className="text-xs leading-snug text-cv-text3">
                {labelLanguage === "en"
                  ? FACTION_MODE_META[factionMode].legendEn
                  : FACTION_MODE_META[factionMode].legendKo}
              </p>
            </div>
            <button
              type="button"
              onClick={() => startTransition(() => void refreshMilAircraft())}
              disabled={milLoading || !showMilitaryActivity}
              className="w-full rounded-[2px] border border-cv-danger/50 bg-cv-danger/10 px-3 py-2 text-xs text-cv-danger transition hover:border-cv-danger hover:bg-cv-danger/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            >
              {milLoading ? "군사 항공기 불러오는 중…" : "군사 항공기 새로고침"}
            </button>
            {milError ? <p className="mt-2 text-xs leading-5 text-red-200">{milError}</p> : null}
          </>
        ),
        onToggleAll: (enabled) =>
          toggleCategoryPrefs({
            showMilitaryBases: enabled,
            showAlliedBlocs: enabled,
            showRokMilitaryBases: enabled ? showRokMilitaryBases : false,
            showJapanMilitaryBases: enabled ? showJapanMilitaryBases : false,
            showTaiwanMilitaryBases: enabled ? showTaiwanMilitaryBases : false,
            showPhilippinesMilitaryBases: enabled ? showPhilippinesMilitaryBases : false,
            showAustraliaMilitaryBases: enabled ? showAustraliaMilitaryBases : false,
            showEasternNatoMilitaryBases: enabled ? showEasternNatoMilitaryBases : false,
            showMissileSilos: enabled,
            showStrategicMissileBases: enabled,
            showMissileTestSites: enabled,
            showMissileSiloFields: enabled,
            showStrategicNuclearSites: enabled,
            showCrinkBases: enabled,
            showMilitaryActivity: enabled,
            showIntelHotspots: enabled,
            ...(isEconomyViewer
              ? {}
              : {
                  showReconSatellites: enabled,
                  showGpsInterference: enabled,
                }),
            showRefugeeCamps: enabled,
          }),
      },
      /*
        군사동향 — 주요국 10개국 전군 편제 (공개 지휘부·전구·함대).
        기존 「군사 · 안보」 카테고리는 그대로 두고, 이 블록만 더한다.
        시그널 탭의 「군사동향」 필터·드로어와 같은 말을 쓴다.
      */
      {
        id: "military-trend",
        title: "군사동향",
        hint: "주요국 전군 편제 · 지휘부 · 전구 · 함대",
        items: [
          {
            id: "major-military-oob",
            label: "주요국 전군 편제 (지휘·전구·함대)",
            detail: layerPrefs.showMajorMilitaryOob
              ? `${MAJOR_OOB_NODES.length}개 지휘부 · ${MAJOR_OOB_SITES.length}개 본부 · 10개국 · 한반도 ${MAJOR_OOB_COUNTRY_COUNTS.kp}곳은 공개 추정`
              : "꺼짐 · 클릭하면 드로어·연결 함정 위치로 이동",
            checked: layerPrefs.showMajorMilitaryOob,
            onChange: setShowMajorMilitaryOob,
            accent: "amber",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
          {
            id: "reported-strike-map",
            label: "발사·표적 지도 (실시간 보도 기반)",
            detail: showReportedStrikeMap
              ? "표적 권역 · 글에 발사 원점이 적힌 사건만 점선 호"
              : "꺼짐 · 미사일·드론·공습·요격 보도 위치를 한눈에",
            checked: layerPrefs.showReportedStrikeMap,
            onChange: setShowReportedStrikeMap,
            accent: "amber",
            modes: ["conflict"] as Array<"conflict" | "economy" | "live">,
          },
        ],
        onToggleAll: (enabled) => toggleCategoryPrefs({ showMajorMilitaryOob: enabled, showReportedStrikeMap: enabled }),
      },
      {
        id: "live",
        title: "실시간 · 사건",
        hint: "화재, 사이버, 선거, 우주",
        items: [
          {
            id: "firms",
            label: "위성 화재 감지",
            detail: showFirmsFires
              ? `전장 열감지 ${visibleFirmsFires.length.toLocaleString()} · 폭격추정 ${firmsCombatFireIds.length.toLocaleString()}`
              : firmsError || "꺼짐 · 전장 권역만",
            checked: layerPrefs.showFirmsFires,
            onChange: setShowFirmsFires,
            accent: "orange",
          },
          {
            id: "cyber",
            label: "사이버 공격",
            detail: showCyberIncidents
              ? `${cyberEvents.length.toLocaleString()}건`
              : "꺼짐",
            checked: layerPrefs.showCyberIncidents,
            onChange: setShowCyberIncidents,
            accent: "fuchsia",
          },
          {
            id: "election",
            label: "선거 사건",
            detail: showElectionEvents
              ? `${electionEvents.length.toLocaleString()}건`
              : "꺼짐",
            checked: layerPrefs.showElectionEvents,
            onChange: setShowElectionEvents,
            accent: "blue",
          },
          {
            id: "space",
            label: "우주 발사",
            detail: showSpaceLaunches ? "로켓·위성 발사 기록" : "꺼짐",
            checked: layerPrefs.showSpaceLaunches,
            onChange: setShowSpaceLaunches,
            accent: "blue",
          },
        ],
        onToggleAll: (enabled) =>
          toggleCategoryPrefs({
            showFirmsFires: enabled,
            showCyberIncidents: enabled,
            showElectionEvents: enabled,
            showSpaceLaunches: enabled,
          }),
      },
      {
        id: "economy",
        title: "경제 · 제재",
        hint: isEconomyViewer
          ? "허브 · 제재 · AI DC (수동) · 티커 연결"
          : "허브, 데이터센터, 제재",
        items: [
          {
            id: "economic",
            label: "경제 중심지",
            detail: showEconomicCenters ? "금융·무역 허브" : "꺼짐",
            checked: layerPrefs.showEconomicCenters,
            onChange: setShowEconomicCenters,
            accent: "emerald",
          },
          {
            id: "ai-dc",
            label: "AI 데이터센터",
            detail: showAiDataCenters ? "데이터센터 시설" : "꺼짐",
            checked: layerPrefs.showAiDataCenters,
            onChange: setShowAiDataCenters,
            accent: "blue",
          },
          {
            id: "sanctions",
            label: "제재 대상",
            detail: showSanctionsEntities
              ? labelLanguage === "en"
                ? `OFAC·UN ${SANCTIONS_ENTITY_SUMMARY.total.toLocaleString()} · ${SANCTIONS_ENTITY_SUMMARY.withCoords} with coords`
                : `OFAC·UN ${SANCTIONS_ENTITY_SUMMARY.total.toLocaleString()}건 · 좌표 ${SANCTIONS_ENTITY_SUMMARY.withCoords}`
              : labelLanguage === "en"
                ? "Off"
                : "꺼짐",
            checked: layerPrefs.showSanctionsEntities,
            onChange: setShowSanctionsEntities,
            accent: "fuchsia",
          },
        ],
        onToggleAll: (enabled) =>
          toggleCategoryPrefs({
            showEconomicCenters: enabled,
            showAiDataCenters: enabled,
            showSanctionsEntities: enabled,
          }),
      },
    ];
    const allowed = new Set(viewerChromePreset.layerCategoryIds);
    const mode: "conflict" | "economy" | "live" = isLiveViewer
      ? "live"
      : isEconomyViewer
        ? "economy"
        : "conflict";
    const hideLegacy = conflictEventsReplaceLegacy();
    const hideLegacyIds = new Set<string>(LEGACY_CONFLICT_LAYER_IDS);
    const filterItems = (items: LayerToggleItem[]): LayerToggleItem[] =>
      items
        .map((item) => {
          if (hideLegacy && hideLegacyIds.has(item.id)) return null;
          if (isLabPanelItem(item.id)) return null;
          const modes = item.modes ?? LAYER_PANEL_MODE_ONLY[item.id];
          if (modes && !modes.includes(mode)) return null;
          if (item.options?.length) {
            return { ...item, options: filterItems(item.options) };
          }
          return item;
        })
        .filter((x): x is LayerToggleItem => x != null);
    const filtered = allCategories
      .filter((cat) => allowed.has(cat.id as (typeof viewerChromePreset.layerCategoryIds)[number]))
      .map((cat) => ({ ...cat, items: filterItems(cat.items) }))
      .filter((cat) => cat.items.length > 0);
    return localizeLayerCategories(filtered, labelLanguage === "en" ? "en" : "ko");
    /* eslint-disable react-hooks/exhaustive-deps -- lpg() freezes deps when panel closed; setShow* use togglePref */
  }, [
    layerPanelActive,
    layerPanelReady,
    // 모드가 바뀌면 군사·안보 항목(정찰위성·GPS 재밍) 구성이 달라짐 — 반드시 재계산
    isEconomyViewer,
    isLiveViewer,
    lpg(layerPanelGdeltCounts.alliance, 0),
    lpg(layerPanelGdeltCounts.diplomatic, 0),
    lpg(layerPanelGdeltCounts.protest, 0),
    lpg(layerPanelGdeltCounts.war, 0),
    lpg(ukraineGdeltNeonMarkers.length, 0),
    lpg(aisVessels.length, 0),
    lpg(showWeeklyShipMoves, false),
    lpg(weeklyShipMoveCount, 0),
    lpg(showReefWatch, false),
    lpg(reefWatchFeatureCount, 0),
    lpg(reefWatchTrafficCount, 0),
    lpg(reefWatchStatus, "idle"),
    lpg(disguisedVessels.length, 0),
    lpg(disguisedLoading, false),
    lpg(disguisedError, null),
    lpg(gfwDarkFleetCount, 0),
    lpg(gfwDarkFleetAvailable, false),
    lpg(armsEmbargoFramePaths.length, 0),
    lpg(cyberEvents.length, 0),
    lpg(disputeZoneOutlineCount, 0),
    lpg(electionEvents.length, 0),
    lpg(firmsError, null),
    lpg(gdeltError, null),
    lpg(gdeltFetchedAt, null),
    lpg(gdeltLoading, false),
    lpg(refreshGdeltEvents, null),
    lpg(showGdeltDiplomatic, false),
    lpg(showGdeltOceanCompetition, false),
    lpg(showGdeltLayers, false),
    lpg(showGdeltProtests, false),
    lpg(showGdeltWar, false),
    lpg(showUkmtoIncidents, false),
    lpg(ukmtoStatus, "idle"),
    lpg(ukmtoIncidents.length, 0),
    lpg(showEscalationSignals, false),
    lpg(escalationVisibleCount, 0),
    lpg(escalationSuppressedCount, 0),
    lpg(showNavareaWarnings, false),
    lpg(navareaStatus, "idle"),
    lpg(navareaFeatures.length, 0),
    lpg(showMilitaryWarningZones, false),
    lpg(militaryWarningZoneCount, 0),
    lpg(showLaunchHazards, false),
    lpg(launchHazardsStatus, "idle"),
    lpg(launchHazardCount, 0),
    lpg(showMilitaryExercises, false),
    lpg(militaryExercisesStatus, "idle"),
    lpg(militaryExercises.length, 0),
    lpg(labelPlaces.length, 0),
    lpg(globeLod.label, ""),
    lpg(milAircraft.length, 0),
    lpg(milError, null),
    lpg(milLoading, false),
    lpg(civAircraft.length, 0),
    lpg(civError, null),
    lpg(civLoading, false),
    lpg(showAirTraffic, false),
    lpg(railPaths.length, 0),
    lpg(refreshMilAircraft, null),
    lpg(refreshUsCarriers, null),
    lpg(showUsCarriers, false),
    lpg(usCarriers.length, 0),
    lpg(usCarriersLoading, false),
    lpg(showAis, false),
    lpg(showDisguisedVessels, false),
    lpg(showAiDataCenters, false),
    lpg(showArmsEmbargo, false),
    lpg(showCityLabels, false),
    lpg(showConflictZones, false),
    lpg(showCyberIncidents, false),
    lpg(showDiplomaticTension, false),
    lpg(showEastAsiaAdiz, false),
    lpg(showIslandChains, false),
    lpg(showChinaTaiwanIncidents, false),
    lpg(showChinaJapanIncidents, false),
    lpg(showChinaPhilippinesIncidents, false),
    lpg(showUsChinaIncidents, false),
    lpg(showNorthKoreaMissileTests, false),
    lpg(showUkraineStrikesOnRussia, false),
    lpg(showEuropeDroneIncidents, false),
    lpg(showConflictEvents, false),
    lpg(conflictEventMarkerCount, 0),
    ...CONFLICT_THEATER_ORDER.map((theater) =>
      lpg(Boolean(layerPrefs[CONFLICT_THEATER_PREF_KEY[theater]]), true),
    ),
    lpg(chinaTheaterIncidentMarkers.length, 0),
    lpg(koreaMissileIncidentMarkers.length, 0),
    lpg(russiaStrikeIncidentMarkers.length, 0),
    lpg(europeDroneIncidentMarkers.length, 0),
    lpg(showAxisNetwork, false),
    lpg(isAnyCrinkInfraEnabled(layerPrefs), false),
    lpg(crinkInfraStatus, "idle"),
    lpg(crinkInfraVisibilityHint, null),
    lpg(showBriTradeConnectivity, false),
    lpg(showGtaInterventions, false),
    lpg(showStrategicCorridors, false),
    lpg(showAlliedLogisticsCorridors, false),
    lpg(showSanctionsEvasionCorridors, false),
    lpg(showSesChip, false),
    lpg(showUsDfcSupplyChain, false),
    lpg(showWarZones, false),
    lpg(showEconomicCenters, false),
    lpg(showElectionEvents, false),
    lpg(showFirmsFires, false),
    lpg(showGasPipelines, false),
    lpg(showSubseaPipelines, false),
    lpg(showIntelHotspots, false),
    lpg(showInternetExchanges, false),
    lpg(showLngTerminals, false),
    lpg(showMilitaryActivity, false),
    lpg(showMilitaryBases, false),
    lpg(showRokMilitaryBases, false),
    lpg(showJapanMilitaryBases, false),
    lpg(showTaiwanMilitaryBases, false),
    lpg(showPhilippinesMilitaryBases, false),
    lpg(showAustraliaMilitaryBases, false),
    lpg(showEasternNatoMilitaryBases, false),
    lpg(showMissileSilos, false),
    lpg(showStrategicMissileBases, false),
    lpg(showMissileTestSites, false),
    lpg(showMissileSiloFields, false),
    lpg(showStrategicNuclearSites, false),
    lpg(showNuclearSubWatch, false),
    lpg(showCrinkBases, false),
    lpg(visibleMissileSiloFields, []),
    lpg(showNuclearSites, false),
    lpg(showOilPipelines, false),
    lpg(showLogisticsRisk, false),
    lpg(showLogisticsStress, false),
    lpg(showGscpiGauge, false),
    lpg(showCriticalNodes, false),
    lpg(showRailGlow, false),
    lpg(showRefugeeCamps, false),
    lpg(showResources, false),
    lpg(showSanctionsEntities, false),
    lpg(showShippingLanes, false),
    lpg(showLsibBoundary, false),
    lpg(visibleLsibBoundary.length, 0),
    lpg(showSpaceLaunches, false),
    lpg(showReconSatellites, false),
    lpg(reconSatCount, 0),
    lpg(reconSatStatus, "idle"),
    lpg(reconSatError, null),
    lpg(showGpsInterference, false),
    lpg(gpsJamStatus, "idle"),
    lpg(gpsJamCellCount, 0),
    lpg(gpsJamDate, null),
    lpg(showSubmarineCables, false),
    lpg(showSubmarineTunnels, false),
    lpg(showTelegramOsint, false),
    lpg(showTzevaAdom, false),
    lpg(showNewfeedsIranAttacks, false),
    lpg(showNeptun, false),
    lpg(showNeptunPreviousTrails, false),
    lpg(showUkraineControl, false),
    lpg(ukraineControlDate, null),
    lpg(ukraineControlStatus, "idle"),
    lpg(ukraineRuCellCount, 0),
    lpg(viinaDisplay.lod.mode, "hidden"),
    lpg(ukraineMacroGeoJson.features.length, 0),
    lpg(viinaMeta?.featureCount, 0),
    lpg(telegramAlerts.length, 0),
    lpg(telegramLive, false),
    lpg(telegramStatus, "idle"),
    lpg(tzevaAdomActive.length, 0),
    lpg(tzevaAdomHistory.length, 0),
    lpg(tzevaAdomLive, false),
    lpg(tzevaAdomStatus, "idle"),
    lpg(newfeedsAttacks.length, 0),
    lpg(newfeedsLive, false),
    lpg(newfeedsStatus, "idle"),
    lpg(newfeedsThreatLabel, null),
    lpg(neptunThreats.length, 0),
    lpg(neptunArchivedThreats.length, 0),
    lpg(neptunAlertCount, 0),
    lpg(neptunFetchEnabled, false),
    lpg(neptunLive, false),
    lpg(neptunRenderMode, "hidden"),
    lpg(neptunStatus, "idle"),
    lpg(visibleNeptunArchived.length, 0),
    lpg(visibleNeptunThreats.length, 0),
    lpg(staticCounts, null),
    lpg(toggleCategoryPrefs, null),
    lpg(visibleCables.length, 0),
    lpg(visibleConflictZones.length, 0),
    lpg(visibleFirmsFires.length, 0),
    lpg(visibleGasPipelines.length, 0),
    lpg(visibleMilitaryBaseAreas.length, 0),
    lpg(visibleOilPipelines.length, 0),
    lpg(visibleShipping.length, 0),
    lpg(visibleStaticPoints.length, 0),
    lpg(viewerChromePreset, null),
    lpg(telegramEmbedMode, false),
    lpg(viinaMeta?.available, false),
    labelLanguage,
  ]);
  /* eslint-enable react-hooks/exhaustive-deps */
}
