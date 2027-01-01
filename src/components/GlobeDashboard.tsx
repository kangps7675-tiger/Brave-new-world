"use client";

import { coerceBootViewerMode } from "@/lib/viewerModePolicy";
import { openExternalUrl } from "@/lib/externalLinkGuard";
import { LAB_UI } from "@/lib/labFlag";
import {
  buildNewsKeywordCatalog,
  createNewsSearchIndex,
  createPlaceSearchIndex,
  searchChromeHits,
  suggestNewsKeywords,
  type ChromeSearchHit,
} from "@/lib/chromeSearch";
import dynamic from "@/lib/clientDynamic";
import {
  Suspense,
  memo,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { NewsPerspectivesPanel } from "@/components/NewsPerspectivesPanel";
import {
  NewsInsightPanel,
} from "@/components/NewsInsightPanel";

import type { SceneLinkState } from "@/lib/sceneLink";
import { type AirRaidFocusTarget } from "@/components/TzevaAdomPanel";
import { NeptunThreatDetailPanel } from "@/components/NeptunThreatDetailPanel";
import { type LayerCategory } from "@/components/LayerCategoryPanel";
/**
 * 폰 UI 전용 화면(948줄) — 데스크톱 사용자는 절대 렌더하지 않는데도
 * 정적 import라 대시보드 청크에 항상 실려 있었다. 렌더 지점이 이미
 * `isPhoneUi ? … : null` 이라 지연 로드가 그대로 맞물린다.
 */
const MobileHomeView = dynamic(
  () => import("@/components/MobileHomeView").then((m) => m.MobileHomeView),
  { ssr: false },
);
/** P3-1: 분석 패널 on-demand — 초기 청크에서 제외 */
const AnalysisPanel = dynamic(
  () => import("@/components/globe/AnalysisPanel").then((m) => m.AnalysisPanel),
  { ssr: false },
);
/** P3-1 Intel 청크 — 시트 열릴 때 / idle 전에 로드 */
const IntelNewsSheet = dynamic(
  () =>
    import("@/components/BottomIntelStack").then((m) => m.IntelNewsSheet),
  { ssr: false },
);
/** 모드 3 「트레이더 상황판」 — 열릴 때만 내려받는 청크(안 열면 첫 번들에 안 실린다) */
const TraderSituationBoard = dynamic(
  () => import("@/components/globe/TraderSituationBoard").then((m) => m.TraderSituationBoard),
  { ssr: false },
);
/** 「2 예측」 모드 — 매트 지도 + 다크 글라스 예측시장 패널. 열릴 때만 내려받는다 */
const PredictionDesk = dynamic(
  () => import("@/components/globe/PredictionDesk").then((m) => m.PredictionDesk),
  { ssr: false },
);
import { MapAttributionBar } from "@/components/MapAttributionBar";
import { HudHideToggle } from "@/components/globe/HudHideToggle";
import {
  shouldToggleHudHideOnKeyDown,
  syncHudHiddenAttribute,
  toggleHudHidden,
} from "@/lib/hudHide";

import { useCompactUi } from "@/hooks/useCompactUi";
import { usePhoneUi } from "@/hooks/usePhoneUi";
import { useMobileFlashBlocked } from "@/hooks/useMobileFlashBlocked";
import { useDeferredMount } from "@/hooks/useDeferredMount";
import { useDeviceProfile } from "@/hooks/deviceProfile";
import {
  buildCompactPrefs,
  compactPresetsForMode,
  defaultCompactChipId,
  type CompactChipId,
} from "@/lib/compactViewPreset";
import {
  trackLayerToggle,
} from "@/lib/analyticsEvents";
import { DashboardOverlayHost } from "@/components/globe/DashboardOverlayHost";
import { useSceneDeeplink } from "@/components/globe/hooks/useSceneDeeplink";
import { useEventDeeplink } from "@/components/globe/hooks/useEventDeeplink";
import { useAmbientSoundSelectors } from "@/components/globe/hooks/useAmbientSoundSelectors";
import { useMaritimeAlertBriefs } from "@/components/globe/hooks/useMaritimeAlertBriefs";
import { useLayerPanelCategories } from "@/components/globe/hooks/useLayerPanelCategories";

import { useAirRaidAutoLayer } from "@/components/globe/hooks/useAirRaidAutoLayer";

import { useEscalationSignals } from "@/components/globe/hooks/useEscalationSignals";
import {
  type ExerciseBriefingContent,
} from "@/components/ExerciseBriefingParchment";
import { useChokepointStressParchment } from "@/components/globe/hooks/useChokepointStressParchment";
import {
  type ChokepointStressBriefing,
} from "@/lib/chokepointStressBriefing";


import {
  type MilitaryExercise,
} from "@/lib/militaryExercises";

import { EventMarketReactionCard } from "@/components/EventMarketReactionCard";
import { useNeptunGlobeLayer } from "@/components/globe/hooks/useNeptunGlobeLayer";
import { useLiveOverlayMarkers } from "@/components/globe/hooks/useLiveOverlayMarkers";
import { useReconSatelliteLayer } from "@/components/globe/hooks/useReconSatelliteLayer";
import { useSituationHtmlMarkers } from "@/components/globe/hooks/useSituationHtmlMarkers";
import { HoverCardLayer } from "@/components/globe/HoverCardLayer";
import { setHoverGlobeCoords, setHoverPointer } from "@/lib/hoverPointerStore";
import { emptyArray, nextFreshExpiry, reuseEmpty, sameContent } from "@/lib/pollingDedupe";
import { visibleInterval } from "@/lib/visibleInterval";
import { useGevLiveTrack } from "@/hooks/useGevLiveTrack";
import { GevTrackHud } from "@/components/globe/GevTrackHud";

import { useGpsJamLayer } from "@/hooks/useGpsJamLayer";
import { useSpaceWeatherContext } from "@/hooks/useSpaceWeather";
import { buildDailyTourScenes } from "@/lib/dailyTour";
import { emitBreakingDispatchSound, emitParchmentCloseSound } from "@/components/SoundEffectsBridge";
import { entryOrbitCamera } from "@/lib/entryOverview";
import { GLOBE_RESET_VIEW, shouldOfferGlobeReset } from "@/lib/globeResetView";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import {
  emitLayerClickSounds,
} from "@/lib/infraClickSounds";
import { resolveHubBrief } from "@/data/hubBriefs";
import { resolveCriticalNodeBrief } from "@/data/resolveCriticalNodeBrief";
import type { EconInsightBrief } from "@/data/econInsightBriefs";
import type { ChromeCoachStep } from "@/components/ChromeOnboardingCoach";
import {
  shouldOfferFrictionCoach,
  type FrictionCoachStep,
} from "@/components/FrictionOnboardingCoach";

import { type AirRaidBriefingContent } from "@/components/AirRaidBriefingParchment";

import {
  type UxGuideBriefContent,
} from "@/lib/uxGuideBrief";

import { isLandingCurtainActive, useLandingCurtainActive } from "@/lib/landingCurtainState";
import { useStableCallback } from "@/lib/useStableCallback";
import { LANDING_LANG_EVENT, readLandingLanguageChoice } from "@/lib/landingLanguage";
import { IncidentStack } from "@/components/globe/IncidentStack";
import { EventDock } from "@/components/globe/EventDock";
import type { RightDockEntry } from "@/components/globe/RightDock";
import { PolymarketNavChip, type MarketWindowCategory } from "@/components/globe/PolymarketNavChip";
import type { MacroDeskSection } from "@/components/globe/macro/MacroDeskTerminal";
import { SeaRegionPanel } from "@/components/globe/SeaRegionPanel";
import { useRouteStripOpen } from "@/lib/routeStripStore";
import { FeedDrawer } from "@/components/globe/FeedDrawer";
import { type FeedTabId } from "@/lib/feedDrawer/tabs";
import { TrackingToggles } from "@/components/globe/TrackingToggles";
import { ExternalLayerChips } from "@/components/globe/ExternalLayerChips";
import { ModeSelectorDropdown } from "@/components/globe/ModeSelectorDropdown";
import { globeModeBasemap, globeModePatch, missingSignalLayers, recommendModeForSignal, type GlobeModeId } from "@/lib/globeModes";
import { isModeSurfaceVisible } from "@/lib/modeVisibility";
import { rememberGlobeMode, resolveInitialGlobeMode } from "@/lib/globeModePref";
import { pushGlobeModeNotice } from "@/lib/globeModeNotice";
import { LiveTelemetryStrip } from "@/components/globe/LiveTelemetryStrip";
import { TraderWatchlistStrip } from "@/components/globe/TraderWatchlistStrip";
import { PipelineHealthStrip } from "@/components/globe/PipelineHealthStrip";
import { VerdictUpgradeStamp } from "@/components/globe/VerdictUpgradeStamp";
import { PreEventTimeScrubber } from "@/components/globe/PreEventTimeScrubber";
import type { OsintLegendCounts } from "@/components/globe/OsintGroupedLegend";
import { ObserveLegend } from "@/components/globe/ObserveLegend";
import { TacticalLegend } from "@/components/globe/TacticalLegend";
import { isCombatHazard } from "@/lib/disputeHatch";
import { GlobePinOverlay } from "@/components/globe/GlobePinOverlay";
import { globeTactileShortcutFromEvent } from "@/lib/globeTactileKeys";
import { requestReplayPlayToggle } from "@/lib/replayPlaybackControl";
import { MapZoomControl } from "@/components/MapZoomControl";
import { NewsSpotSidebar } from "@/components/globe/NewsSpotSidebar";
import { applyOsintViewPatch, applyTerrainViewPatch, osintViewRole } from "@/lib/osintVisualHierarchy";
import { deviceFitsExtras } from "@/lib/cloudAutoPolicy";
import { newsSpotCluster, newsStreamPerspectiveItems, toNewsSpotItem } from "@/lib/newsSpotCluster";
import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import { conflictClusterSourceItems } from "@/lib/warEventDetail";
import { buildFirmsEventCrossChecks } from "@/lib/firmsEventCrossCheck";
import { ConvergenceSpotlightOverlay } from "@/components/globe/ConvergenceSpotlightOverlay";
import { FlashAlertOverlay } from "@/components/globe/FlashAlertOverlay";
import { BreakingMarketPinWindow } from "@/components/globe/BreakingMarketPinWindow";
import { CommodityPolymarketChart } from "@/components/globe/CommodityPolymarketChart";
import { AssetFlashWatcher } from "@/components/globe/AssetFlashWatcher";
import { MarketSessionFlashWatcher } from "@/components/globe/MarketSessionFlashWatcher";
import { PhysicalAnomalyFlashWatcher } from "@/components/globe/PhysicalAnomalyFlashWatcher";
import { TheaterConvergenceFlashWatcher } from "@/components/globe/TheaterConvergenceFlashWatcher";
import {
  TravelAdvisoryBeacon,
  TravelAdvisoryNoticeListLive,
} from "@/components/globe/TravelAdvisoryBeacon";
import { GridBgpFlashWatcher } from "@/components/globe/GridBgpFlashWatcher";
import { getAssetCardRequest, subscribeAssetCard } from "@/lib/assetCardFocus";
import {
  getPhysicalFlashInbox,
  subscribePhysicalFlashInbox,
  type PhysicalFlashInboxItem,
} from "@/lib/physicalFlashMemory";
import { useRetroactiveFollowupWatcher } from "@/components/globe/hooks/useRetroactiveFollowup";
import { ConditionalAlertsWatcher } from "@/components/globe/ConditionalAlertsWatcher";
import { MacroBannerWatcher } from "@/components/globe/polymarket/MacroBannerWatcher";
import { MacroReportHost } from "@/components/globe/polymarket/MacroReportHost";
import { ThinkTankReaderModal } from "@/components/globe/ThinkTankReaderModal";
import { AnnualReportNoteModal } from "@/components/globe/AnnualReportNoteModal";
import { CrinkOsintReportModal } from "@/components/globe/CrinkOsintReportModal";
import { CarrierOsintModal } from "@/components/globe/CarrierOsintModal";
import { CarrierRangeChip } from "@/components/globe/CarrierRangeChip";
import { ThinkTankFeedPanel } from "@/components/globe/ThinkTankFeedPanel";
import { FilingA4Host } from "@/components/globe/FilingA4Host";
import { OfficialRecordA4DeepLink } from "@/components/globe/OfficialRecordA4DeepLink";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { UkmtoOfficialA4Modal } from "@/components/globe/UkmtoOfficialA4Modal";
import { subscribeFilingsDock, getFilingsDockRequest } from "@/lib/filingDockStore";
import { getConditionalRulesPanelRequest, subscribeConditionalRulesPanel } from "@/lib/conditionalRulesFocus";
import { armAlertAudioWake } from "@/lib/soundWake";
import { noteArrivalSnapshot } from "@/lib/arrivalWatch";
import {
  clearFlashEdge,
  dismissFlashBanner,
  setFlashAlertBootHold,
  type FlashAlert,
} from "@/lib/flashAlert";
import { newsStreamItemForAlert } from "@/lib/news/flashAlertDossier";
import { LiveuaFlashToast } from "@/components/globe/LiveuaFlashToast";
import { useBreakingCallout } from "@/hooks/useBreakingCallout";
import { StackItemParchment } from "@/components/globe/StackItemParchment";
import { noteCaseFile } from "@/lib/betaFunnel";
import { GlobeResetPill } from "@/components/globe/GlobeResetPill";
import { isLabPanelItem } from "@/lib/layerLab";
import { LiveFlashDesk, deskCategory } from "@/components/globe/LiveFlashDesk";
import { MajorOobDrawer } from "@/components/globe/MajorOobDrawer";
import { majorOobNodeById, majorOobNodesAtSite, majorOobSiteById } from "@/data/majorMilitaryOob";
import { resolveFlagshipLinksForSite, resolveOobFlyTarget } from "@/lib/majorOobFlagshipLinks";
import { matchOobActivity } from "@/lib/majorOobActivity";
import { observationsNear } from "@/lib/exerciseConvergenceWatch";
import { useExerciseConvergenceObservations } from "@/components/globe/hooks/useExerciseConvergenceObservations";
import {
  findUkmtoIncidentForDeskItemId,
  sortUkmtoForDesk,
  UKMTO_FLASH_MAX_AGE_MS,
} from "@/lib/liveDesk/ukmtoDesk";
import { breakingFeedEntriesFromStackItems } from "@/lib/news/breakingFeed";
import { FirstSignalHero } from "@/components/globe/FirstSignalHero";
import { initialDeskInboxOpen, isDirectEntrySearch, showGlobeFirstSignalHero, showMobileFirstSignalHero } from "@/lib/firstScreenLayout";
import { buildLiveSignalPriority, type FirstSignalHeroModel, type FirstSignalLivePriority, type HeroSignalFocus } from "@/lib/firstSignalHero";
import { selectTraderTriggers, traderTriggerKindLabel } from "@/lib/traderGeopoliticalTriggers";
import type { MobileMapSignalFocus } from "@/components/mobile/MobileMapTab";
import { MarketMoversCard } from "@/components/globe/MarketMoversCard";
import { useCrinkQuakes } from "@/components/globe/hooks/useCrinkQuakes";
import type { CrinkRangeRequest } from "@/components/globe/CrinkWatchWindow";
import { missileSpecById } from "@/lib/crinkWatch";
import { GpsJamDeltaCard } from "@/components/globe/GpsJamDeltaCard";
import type { MoverNews } from "@/lib/marketMovers";
import { usePolymarketNewsLinks, useBannerMarkets } from "@/components/globe/polymarket/usePolymarketNewsLinks";
import { useKalshiFeed } from "@/components/globe/kalshi/useKalshiFeed";
import { bannerMarketFor } from "@/lib/flashBanner";
import { prepareMarket, type PreparedMarket } from "@/lib/polymarket/newsLinks";
import { DEEP_REPORT_OPEN_EVENT } from "@/lib/deepReportOpen";
import { GLOBE_LAYER_OPEN_EVENT, globeLayerPatch, type GlobeLayerOpenDetail } from "@/lib/globeLayerOpen";
import { TraderTerminalDeepLink } from "@/components/globe/TraderTerminalDeepLink";

/** 심층 보고 사이드바는 처음 열 때만 청크를 받는다 — 지구본 첫 화면 무게를 늘리지 않는다 */
const DeepReportSidebar = dynamic(
  () => import("@/components/globe/DeepReportSidebar").then((m) => m.DeepReportSidebar),
  { ssr: false },
);
/** 메일 신청 창 — 누를 때만 받는다. 첫 화면 청크에 랜딩 폼을 싣지 않는다 */
const BriefingSignupDialog = dynamic(
  () => import("@/components/globe/BriefingSignupDialog").then((m) => m.BriefingSignupDialog),
  { ssr: false },
);
/** 베타 4단 퍼널 — 한 줄 이메일 리드 배너 + 얼리버드·Pro 비교 창. 처음 열 때 청크를 받는다 */
const BetaFunnelHost = dynamic(
  () => import("@/components/beta/BetaFunnelHost").then((m) => m.BetaFunnelHost),
  { ssr: false },
);
/**
 * 조직도·인물동향 — 페이지로 나가지 않고 지구본 위에 창으로 연다(누를 때만 청크를 받는다).
 * 지구본을 내리지 않으므로 돌아올 때 로딩이 다시 걸리지 않는다(2026-12-19).
 */
const LeadershipOverlay = dynamic(
  () => import("@/components/leadership/LeadershipOverlay").then((m) => m.LeadershipOverlay),
  { ssr: false },
);
/**
 * 중·러·이·북 감시 창 — 왼쪽 독 한 칸·메뉴·폰 더보기에서 연다(누를 때만 청크를 받는다).
 * 기본부터 꽉 찬 전체 창으로 열고 Esc로 닫는다(2026-12-20).
 */
const CrinkWatchWindow = dynamic(
  () => import("@/components/globe/CrinkWatchWindow").then((m) => m.CrinkWatchWindow),
  { ssr: false },
);
import { DeskInboxToggle } from "@/components/globe/DeskInboxToggle";
import { FlashArrivalWatcher } from "@/components/globe/FlashArrivalWatcher";
import { emitFlashArrivalEvent, nextFlashArrivalState } from "@/lib/liveDesk/flashArrivalFlight";
import { deskFeedKind } from "@/lib/liveDesk/deskKind";
import { CountryImpactPanel } from "@/components/globe/CountryImpactPanel";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { getFlashPhysicalLookup } from "@/lib/news/flashPhysicalStore";
import { flightFiguresOf, missileRangeForText, missileRangeGeoJson } from "@/lib/missileRange";
import { useJmodLaunches } from "@/hooks/useJmodLaunches";
import { jmodReportForFlash } from "@/lib/jmodLaunch";
import { useAutoMissileRanges } from "@/hooks/useAutoMissileRanges";
import { buildFlashNeonPoints } from "@/lib/flashNeon";
import { EventScenarioBoard } from "@/components/globe/EventScenarioBoard";
import { BranchDesk } from "@/components/globe/BranchDesk";
import { MajorScheduleDesk } from "@/components/globe/MajorScheduleDesk";
import { SituationPill } from "@/components/intel/SituationPill";
import { TankerVipSurgeBadge } from "@/components/globe/TankerVipSurgeBadge";
import type { TankerVipSurge } from "@/lib/tankerVipSurge";
import { buildTankerSurgeTrailGeoJson } from "@/lib/tankerSurgeTrails";
import { useMilTrackTrails } from "@/components/globe/hooks/useMilTrackTrails";
import {
  MIL_TRAIL_WINDOW_MS,
  buildEffectiveMilTracks,
  buildMilTrailsGeoJson,
  detectMilStandoffs,
  type MilStandoff,
} from "@/lib/milTrackTrails";
import {
  buildShockwaveLinks,
  extractShockwaveKeywords,
  shockwaveArcsGeoJson,
} from "@/lib/shockwaveLinks";
import { MyIndexPanel } from "@/components/index/MyIndexPanel";
import type { IndexEntry } from "@/lib/userIndexStore";
import type { SearchDoc } from "@/lib/unifiedSearch";
import { MobileEventFeed } from "@/components/globe/MobileEventFeed";
import { IncidentMiniMap } from "@/components/globe/IncidentMiniMap";
import { useMobileFeedViewport } from "@/hooks/useMobileFeedViewport";
import type { MobileFeedPane } from "@/lib/mobileFeed/feedModel";
import type { MobileAppTab } from "@/lib/mobileApp/tabs";
import type { NewsRef } from "@/lib/news/vesselNews";
import { WarRiskStrip } from "@/components/globe/WarRiskStrip";
import { ConflictTrendPanel } from "@/components/globe/ConflictTrendPanel";
import { CorridorTextPanel } from "@/components/globe/CorridorTextPanel";
import { InternetOutagePanel } from "@/components/globe/InternetOutagePanel";
import {
  dockLayerFlags,
  isFrontViewId,
  isMaritimeViewId,
  type FrontViewId,
  type MaritimeViewId,
} from "@/lib/rightDockLayout";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { SegmentedDockPanel } from "@/components/globe/SegmentedDockPanel";
import { LandActivityPanel } from "@/components/globe/LandActivityPanel";
import { useLandActivityLayer } from "@/components/globe/hooks/useLandActivityLayer";
import type { LandContinentId, LandCountryGroupId } from "@/lib/land/landMilitaryActivity";
import { NavalActivityPanel } from "@/components/globe/NavalActivityPanel";
import { useNavalActivityLayer } from "@/components/globe/hooks/useNavalActivityLayer";
import type { NavalCountryCode, NavalOceanId } from "@/lib/maritime/navalActivity";
import {
  flamesFromLiveua,
  flamesFromNews,
  flamesFromNewfeeds,
  flamesFromUkmto,
  mergeStrikeFlames,
  type StrikeFlame,
} from "@/lib/strikeFlames";
import { strikeFacilityLabel } from "@/lib/strikeFacility";
import { hasUkmtoAttackNear, strikeFlameVerdict } from "@/lib/strikeFlameVerdict";
import { parseTime } from "@/lib/provenance";
import { ngaSecurityStackItems } from "@/lib/incidentStack/ngaSecurity";
import { parseNavareaApiPayload } from "@/lib/navareaHatch";
import { buildMilitaryWarningZones } from "@/lib/militaryZonePolygons";
import {
  buildLaunchHazardZones,
  type LaunchHazardPrecursor,
} from "@/lib/launchHazardZones";
import { calloutFromStackItem, type EventCallout } from "@/lib/eventCallout";
import { findStackItemForEventId } from "@/lib/eventDeeplink";
import { isMostlyEnglish, translateTextToKorean } from "@/lib/koreanTranslate";
import { ObserveScopeMask } from "@/components/globe/ObserveScopeMask";
import { IntelSourceDrill } from "@/components/globe/IntelSourceDrill";

import { type TheaterSitrepRegionId } from "@/lib/theaterReport/types";
import {
  candidatesFromNewsLike,
  type DeskFocus,
  type DisplayGrade,
  type GateResult,
  type PirModalityStatus,
} from "@/lib/intelContract";
import { LIVEUAMAP_CONTROL_REGION_IDS } from "@/lib/liveuamap/types";
import { fetchLiveuamapRegionOccupied } from "@/lib/liveuamap/frontlineClientCache";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { filterObservePlaceLabels } from "@/lib/cesiumObservePlaceLod";
import { type PipelineRevealSnap } from "@/lib/flashPipelineReveal";
import {
} from "@/lib/news/intelStackMode";

import {
  rememberConflictNav,
  rememberEconomyNav,
  upsertWatchPin,
} from "@/lib/watchFocus";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload, NewsTheater } from "@/lib/news/types";
import {
  recordInterestTheme,
} from "@/lib/interest/recordInterest";
import { useLocalCalendarDayKey } from "@/hooks/useLocalCalendarDayKey";
import { useLampContentSlotKey } from "@/hooks/useLampContentSlotKey";
import { type AppUpdate } from "@/lib/appUpdates";
import { LocaleProvider } from "@/contexts/LocaleContext";
import { t } from "@/lib/uiStrings";

import { GeoeconomicsChrome } from "@/components/globe/GeoeconomicsChrome";

import type { NavSelection } from "@/data/navRegions";

import {
  type EconomyHubChoice,
} from "@/lib/autoFlyTarget";
import {
  conceptLayersForEconomyNavId,
  UKRAINE_LIVE_COMPANIONS,
} from "@/lib/conceptLayers";

import { resolveNewsCoords } from "@/lib/news/newsStreamMapTags";
import {
  filterEventsByNavSelection,
  pickMenuCoreAlerts,
  type MenuCoreAlert,
} from "@/lib/regionFilter";
import { getGlobeLod, globeLodFromTier } from "@/lib/globeLod";
import { getTransportLod } from "@/lib/transportLod";
import { expandPlaces } from "@/lib/compactData";

import { fetchAppDataStream, fetchAppDataPlaces, type AppDataLoadProgress } from "@/lib/fetchAppDataStream";
import { useViewportPaths } from "@/hooks/useViewportPaths";
import { computeDashboardBootProgress } from "@/lib/bootLoadingProgress";
import { runWhenIdle } from "@/lib/deferIdle";
import { isClientApiStubMode } from "@/lib/apiStubMode";

import {
  TELEGRAM_CHANNEL_COUNT,
  type TelegramAlert,
} from "@/lib/telegramAlerts";
import type { TzevaAdomAlert } from "@/lib/tzevaAdom";
import {
  type NewfeedsAttackPoint,
} from "@/lib/newfeeds";
import {
  type UkmtoIncidentPoint,
} from "@/lib/ukmtoHatch";
import {
  type NavareaFeaturePoint,
} from "@/lib/navareaHatch";

import { type NeptunLiveThreat } from "@/lib/neptun";
import { SoundEffectsBridge } from "@/components/SoundEffectsBridge";
import {
  type AirRaidFocusBox,
  type AirRaidSirenKind,
} from "@/lib/airRaidFocus";
import { useDataSync } from "@/hooks/useDataSync";
import { useGlobeStaticLayers } from "@/hooks/useGlobeStaticLayers";
import { useMaritimeRoutePaths } from "@/hooks/useMaritimeRoutePaths";
import { useLayerPrefsController } from "@/hooks/useLayerPrefsController";
import {
  DEFAULT_PACKAGE_SELECTION,
  loadViewConfig,
  viewerModeFromPackages,
  type ViewPackageId,
  type ViewPackageUi,
  type ViewTheaterChoice,
  type ViewerMode,
} from "@/lib/viewPackages";
import {
  getViewerChrome,
  stripEconomyGeopoliticsPatch,
} from "@/lib/viewerChrome";

import {
  DEFAULT_BASEMAP_MODE,
  type BasemapMode,
} from "@/lib/basemapMode";

import {
  anyDisputeOverlay,
  DEFAULT_LAYER_PREFS,
  loadLayerPrefs,
  type LabelLanguage,
  type LayerPrefs,
} from "@/lib/layerPrefs";
import { LAYER_ITEM_PREF_KEYS } from "@/lib/layerItemPrefKeys";
import { markUserLayerToggle } from "@/lib/autoAlertBaseline";
import {
  applyUltraLiteToLayerPrefs,
  estimateWeakDeviceHint,
  hasStoredPerfPrefs,
  layerPrefsEqual,
  layerPrefsForUltraLiteToggle,
  loadPerfPrefs,
  savePerfPrefs,
} from "@/lib/ultraLiteMode";

import {
  type BattlefieldZone,
} from "@/lib/battlefieldPresets";
import {
  markHotTheaterSessionApplied,
} from "@/lib/hotTheaterLayers";

import {
  ReturnToGlobeChip,
  SceneMissionPicker,
} from "@/components/SceneMissionPicker";

import {
  hubBriefingLayers,
  type LiveBriefingSession,
} from "@/lib/eventBriefingSession";
import {
  applyConflictDeepDiveLayers,
  FRICTION_DEEP_DIVE_PATCH,
  type DeepDiveSession,
} from "@/lib/deepDive/session";
import { DEEP_DIVE_LAYER_TARGET } from "@/lib/deepDive/layerBudget";
import { resolveGeopoliticsRings } from "@/lib/deepDive/geopoliticsRings";
import type { DeepDiveRing } from "@/lib/deepDive/rings";
import { DeepDiveRingPanel } from "@/components/DeepDiveRingPanel";

import { hubById, selectionForArms, selectionForHubNetwork, type HubClaim } from "@/data/hubNav";
import {
  preferredAxisHub,
  type SelectedAxisLink,
} from "@/lib/axisLinkSelection";
import {
  type SelectedCorridor,
} from "@/lib/corridorSelection";
import { trackEvent } from "@/lib/trackClient";
import { isSipriArmsLensActive } from "@/lib/licensing/sipriPolicy";
import { useSipriHubArms } from "@/hooks/useSipriHubArms";
import {
  altitudeFromEpisodeZoom,
  episodeLat,
  episodeLng,
  frictionEpisodeById,
  hubColorForLens,
  type FrictionEpisode,
} from "@/data/frictionEpisodes";
import { useLazyJsonObject } from "@/hooks/useLazyJson";
import type { FeatureCollection } from "geojson";
import { getGlobeTextures } from "@/lib/mapStyles";
import { setActiveBasemapTone, type BasemapTone } from "@/lib/basemapTone";

import {
  shouldClosePanelOnDataError,
  shouldCloseLocalForGdelt,
} from "@/lib/localOverlayPolicy";

import { useCameraViewport } from "@/hooks/useCameraViewport";
import {
  COUNTRY_POLYGON_MAX_BY_TIER,
  VIEWPORT_RADIUS_BY_TIER,
} from "@/lib/viewportCull";
import {
  pickDisputeAlerts,
  type DisputeAlert,
} from "@/lib/disputeAlerts";
import { resolveDisputeCenter } from "@/lib/disputeCenter";

import { selectViinaPolygons } from "@/lib/viinaLod";
import {
  prefetchUkraineControl,
  readUkraineControlCache,
} from "@/lib/viinaPrefetch";
import { prefetchNeptun } from "@/lib/neptunPrefetch";
import { buildViinaFrontEvents, type ViinaFrontEvent } from "@/lib/viinaFrontEvents";

import { emptyOccupiedGeoJson } from "@/lib/deepstate/toOccupiedGeoJson";

import {
  isInUkraineTheater,
} from "@/lib/ukraineSettlementLabels";

import type { ConflictTheater } from "@/lib/conflictEvents/types";
import { CONFLICT_THEATER_PREF_KEY } from "@/lib/conflictEvents/theaterMeta";

import {
  MEDIAZONA_CASUALTY_SEED,
  type MediazonaCasualtySnapshot,
} from "@/lib/mediazonaCasualties";

import type {
  AisVessel,
  AppData,
  ConflictEvent,
  CountryFeature,
  FirmsFire,
  MilitaryAircraft,
  TransportPath,
  UkraineControlData,
  UkraineControlZone,
  UkraineSettlement,
  UsCarrier,
} from "@/data/geoTypes";
import { FOREIGN_CARRIERS_SEED, type ForeignCarrier } from "@/data/foreignCarriers";
import {
  scoreEvents,
  type ScoredEvent,
} from "@/data/eventTiers";
import {
  frictionDeepDoc,
} from "@/data/frictionEpisodeDeep";

import {
  GeopoliticsHubChrome,
  GeopoliticsMapChrome,
  GeopoliticsParchmentChrome,
  GeopoliticsSidebarChrome,
} from "@/components/globe/GeopoliticsChrome";
import {
  NewsStreamProvider,
  IntelCompactBar,
  originalTargetFromStackItem,
  type BottomIntelStackHandle,
  type IntelSheetTab,
} from "@/components/BottomIntelStack";
import {
  isUkraineNavId,
  navIdForNewsTheater,
  navSelectionFromId,
  theaterFocusFromNav,
  type TheaterSidebarTab,
} from "@/lib/theaterFocus";
import { navIdForAxisHubNews } from "@/lib/selectionNewsCoords";
import {
  flyTargetForTheater,
  newsTheaterFromCoords,
  THEATER_FLY_TO,
  type IntelTheaterFilter,
  type MapFlyTarget,
} from "@/lib/news/theaterMap";
import type { PublicShipObservation } from "@/lib/shipMovements/types";

import {
  type ShipTrailMode,
} from "@/lib/shipMovements/shipMovementBrief";
import {
  type CrossStraitSignalPayload,
} from "@/lib/crossStraitSignal";
import type { ReefWatchPayload } from "@/lib/reefWatch";

import { stressForChokepoint } from "@/lib/chokepointStressForUi";

import {
  LOGISTICS_RISK_POINTS,
} from "@/data/logisticsRiskPoints";
import { usePortWatchObservations } from "@/hooks/usePortWatchObservations";
import { useLogisticsStressSiren } from "@/components/globe/hooks/useLogisticsStressSiren";
import { useLogisticsAssetTickers } from "@/components/globe/hooks/useLogisticsAssetTickers";
import { assetVolatilityHintForPoint } from "@/lib/assetVolatilityHint";
import { useAdsbEmergencyAlert } from "@/components/globe/hooks/useAdsbEmergencyAlert";
import { useNatoPerimeterDroneAlert } from "@/components/globe/hooks/useNatoPerimeterDroneAlert";
import { useUltraLiteAutoOffer } from "@/hooks/useUltraLiteAutoOffer";
import { useScreenState } from "@/components/globe/hooks/useScreenState";
import { useFirstImpressionController } from "@/hooks/useFirstImpressionController";
import { useLiveGeoFeedPolling } from "@/components/globe/hooks/useLiveGeoFeedPolling";
import {
  useFocusedSpaceNavigation,
  INCIDENT_ENTRY_ALT,
} from "@/components/globe/hooks/useFocusedSpaceNavigation";
import type {
  EntryGate,
  GlobeDashboardProps,
  GlobeDisplayPoint,
  GlobeLabel,
  GlobeSize,
  NewsStreamNeonMarker,
  NewsInsightCalloutMarker,
  PolygonLayerFeature,
  PulseRingPoint,
  Selection,
  FirmsCrossCheckHtmlMarker,
} from "@/components/globe/types";
import { warEventHeading } from "@/lib/warEventMarker";
import {
  armsEmbargoStroke,
  infraColors,
  pathLayerColors,
  HISTORY_IMMERSION_MAX_ALTITUDE,
  emptyData,
} from "@/components/globe/constants";
import {
  markWelcomeGateDone,
  markLangChoiceDone,
  markSourcesGateDone,
  readLangChoiceDone,
  readPurposeJobDone,
} from "@/components/globe/formatters";
import {
  getStableLodTier,
} from "@/components/globe/htmlOverlayPointerEvents";
import { GlobeMapCanvas } from "@/components/globe/GlobeMapCanvas";
import { useGlobeMapGlobeProps } from "@/components/globe/hooks/useGlobeMapGlobeProps";
import { DashboardTopChrome } from "@/components/globe/DashboardTopChrome";
import { TraderLiveTvHost } from "@/components/globe/traderWall/TraderLiveTvHost";
import { useTraderLiveTv } from "@/components/globe/traderWall/useTraderLiveTv";
import { useMarketBell } from "@/components/globe/traderWall/useMarketBell";
import { MarketBellToast } from "@/components/globe/traderWall/MarketBellSwitch";
import { useEntrySoundGraceTrigger } from "@/hooks/useEntrySoundGrace";
import { CaseEvidenceAttachBar } from "@/components/globe/CaseEvidenceAttachBar";
import { FirmsFireDetailPanel } from "@/components/globe/FirmsFireDetailPanel";
import { zc } from "@/lib/uiStack";
import { MacroBriefingPanel } from "@/components/MacroBriefingPanel";
import type {
  MacroBriefingPayload,
  MacroDomain,
  MacroStep,
} from "@/lib/macroBriefing";
import { useGlobeCamera } from "@/components/globe/hooks/useGlobeCamera";
import { useTheaterNavigation } from "@/components/globe/hooks/useTheaterNavigation";
import { LayerPanelHost, type LayerPanelTab } from "@/components/globe/LayerPanelHost";
import {
  buildScenarioPrefs,
  findScenarioPreset,
  scenarioPresetsForMode,
  type ScenarioPresetId,
} from "@/lib/scenarioPresets";
import {
  buildOverlayHostAlertProps,
  buildOverlayHostBreakingEscalationProps,
  buildOverlayHostExerciseProps,
  buildOverlayHostPerimeterProps,
  buildOverlayHostObserveFeedProps,
  buildOverlayHostChromeActionsProps,
} from "@/components/globe/overlayHostPropGroups";
import { useHistoryImmersionActions } from "@/components/globe/hooks/useHistoryImmersionActions";
import { useAlertDisplayModel } from "@/components/globe/hooks/useAlertDisplayModel";
import { buildWarCountryFeatures, warCountryIsos } from "@/lib/warCountries";
import { runBreakingFlashGoToLocation, runBreakingFlashGoToPoint } from "@/lib/news/breakingFlashNavigate";
import { useGlobeOverlayModel } from "@/components/globe/hooks/useGlobeOverlayModel";
import { buildGdeltPinSymbolModel } from "@/lib/gdeltPinSymbols";
import { useViinaEventDots } from "@/lib/useViinaEventDots";
import { setViinaReplayAvailability } from "@/lib/viinaReplayStore";
import { ViinaReplayHud } from "@/components/globe/ViinaReplayHud";
import { useLiveVesselAirPolling, type VesselAirFeedMeta } from "@/components/globe/hooks/useLiveVesselAirPolling";
import { useLiveOsintPolling } from "@/components/globe/hooks/useLiveOsintPolling";
import { useDailyLampPipeline } from "@/components/globe/hooks/useDailyLampPipeline";
import { useLiveuaObserveFeed } from "@/components/globe/hooks/useLiveuaObserveFeed";
import { useMyCaseStackItems } from "@/components/globe/hooks/useMyCaseStackItems";
import {
  hasStackLocation,
  hasSourceLocation,
  INCIDENT_STACK_MAX,
  mergeStackItems,
  splitShipAndFront,
  stackItemFromFlashHero,
  stackItemFromLiveua,
  stackItemFromNewsItem,
  stackItemFromUkmto,
  type StackItem,
} from "@/lib/incidentStack/build";
import { flashMatchText } from "@/lib/news/matchText";
import { shouldKeepRssFlashInInbox } from "@/lib/news/marketMacroNews";
import { useMarketMacroFeed } from "@/lib/news/marketMacroStore";
import { preloadFlashLocationWorld } from "@/lib/news/flashLocation";
import { useBreakingFlashController } from "@/components/globe/hooks/useBreakingFlashController";
import { useOfficialA4AutoPopup } from "@/components/globe/hooks/useOfficialA4AutoPopup";
import { useMapInteractionHandlers } from "@/components/globe/hooks/useMapInteractionHandlers";
import { useEpisodePostureOverlays } from "@/components/globe/hooks/useEpisodePostureOverlays";
import { useIncidentMarkers } from "@/components/globe/hooks/useIncidentMarkers";
import { useFirmsTheaterDisplayModel } from "@/components/globe/hooks/useFirmsTheaterDisplayModel";
import { useNewsInsightActions } from "@/components/globe/hooks/useNewsInsightActions";
import { useSessionOfferEffects } from "@/components/globe/hooks/useSessionOfferEffects";
import { useModeSceneHandlers } from "@/components/globe/hooks/useModeSceneHandlers";
import { useAlertAndAutoOfferEffects } from "@/components/globe/hooks/useAlertAndAutoOfferEffects";
import { useFirstVisitTourAutoOffer } from "@/components/globe/hooks/useFirstVisitTourAutoOffer";
import { clearFirstVisitTourDone } from "@/lib/firstVisitTour";
import { useDismissClickGuard } from "@/components/globe/hooks/useDismissClickGuard";
import { useFlyThenOpen } from "@/hooks/useFlyThenOpen";
import {
  DOSSIER_SIDE,
  NO_CAMERA_PADDING,
  beginDossierSide,
  dossierSidePadding,
  dossierSideWidthPx,
  markDossierSideLanded,
  setDossierSideReleaser,
  shouldOpenDossierSide,
} from "@/lib/dossierSideMotion";
import { useGlobeFlightRequest } from "@/components/globe/hooks/useGlobeFlightRequest";
import { useLayerPanelActions } from "@/components/globe/hooks/useLayerPanelActions";
import { useStableGlobeLayers } from "@/components/globe/hooks/useStableGlobeLayers";
import { useStrategicPathLayers } from "@/components/globe/hooks/useStrategicPathLayers";
import { useDisputeZoneLayers } from "@/components/globe/hooks/useDisputeZoneLayers";
import { useBlocPolygonLayers } from "@/components/globe/hooks/useBlocPolygonLayers";
import {
  RIGHT_RAIL_BOTTOM,
  RIGHT_RAIL_INSET,
  inboxStackBox,
  rightRailTop,
} from "@/lib/rightRailLayout";
import {
  showDeskInbox,
  showDeskInboxToggle,
  stackInboxOverDock,
  type DeskInboxChromeState,
} from "@/lib/deskInboxVisibility";
import {
  resolveDossierBack,
  type BottomFeedDossierOrigin,
} from "@/lib/bottomFeedDossierReturn";
import { EnergyAnomalyPanel } from "@/components/globe/EnergyAnomalyPanel";
import { MapCardDetailParchment } from "@/components/globe/MapCardDetailParchment";
import {
  buildBgpRoutingDetail,
  buildEnergyAnomalyDetail,
  buildInternetOutageDetail,
  buildMajorQuakeDetail,
  buildNavalActivityDetail,
  type MapCardDetail,
} from "@/lib/mapCardDetail";
import { buildSwingBlocDetail } from "@/lib/swingBlocCard";
import { parseFactionMode, type FactionMode } from "@/lib/factionModes";
import type { SwingBlocCountry } from "@/data/swingBlocs";
import { SecDscaLivePanel } from "@/components/globe/SecDscaLivePanel";
import { useSecDscaLive } from "@/components/globe/hooks/useSecDscaLive";
import { noteFilingSnapshot } from "@/lib/filingWatch";
import { useEnergyAnomalies } from "@/components/globe/hooks/useEnergyAnomalies";
import { energyAnomalyToHtmlMarkers } from "@/lib/energyAnomalyMarker";
import type { EnergyAnomalyHtmlMarker } from "@/lib/energyAnomalyMarker";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { NavalActivityHtmlMarker } from "@/lib/maritime/navalActivityMarkers";

export type { GlobeDashboardProps } from "@/components/globe/types";

/** 좌하단 일일 랭킹·WTI·예측 패널 접기 선호 (텔레그램 패널 가림 방지) */
const DAILY_RANK_PANEL_KEY = "cv-daily-rank-panel-open";

/**
 * 마커에서 마우스가 벗어난 뒤 호버 미리보기 콜아웃을 닫기까지의 유예(ms).
 * 0이면 옆 마커로 옮겨 갈 때 콜아웃이 깜빡이고, 너무 길면 마우스를 내려도 남아 있다.
 * 콜아웃은 마커 위에 붙어 있어 마커→콜아웃 사이를 지나는 동안 마우스가 잠깐 빈 지도를
 * 지난다. 그 몇백 ms에 닫히면 콜아웃 안의 버튼을 누를 수 없다. 손이 닿을 만큼(1.2초) 두되,
 * 콜아웃 위에 머무는 동안에는 타이머를 멈춘다.
 */
const HOVER_CALLOUT_CLOSE_MS = 1200;

/** 꺼진 레이어에 넘기는 빈 목록. 매번 `[]`를 새로 만들면 지도 속성이 매 렌더 바뀐다. */
const EMPTY_LIST: never[] = [];
/** 지상 시설 3D 이상 연동 — 감지된 이상이 없을 때의 고정 빈 목록 */
const EMPTY_GROUND_ENERGY_ANOMALIES: EnergyAnomaly[] = [];
/** 군용기·함정 페이드아웃 항적/대치 링이 없을 때의 고정 빈 값 — 매 렌더 새 객체를 만들지 않는다 */
const EMPTY_MIL_TRAILS_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_MIL_STANDOFFS: MilStandoff[] = [];
const EMPTY_MIL_TRACK_OVERLAY: { trails: FeatureCollection; standoffs: MilStandoff[] } = {
  trails: EMPTY_MIL_TRAILS_FC,
  standoffs: EMPTY_MIL_STANDOFFS,
};

/** 물리 신호 수신함 스냅샷의 서버 렌더 기본값 — 매번 새 `[]`를 만들면 구독이 무한히 돈다 */
const EMPTY_PHYSICAL_FLASH_INBOX: PhysicalFlashInboxItem[] = [];
function getEmptyPhysicalFlashInbox(): PhysicalFlashInboxItem[] {
  return EMPTY_PHYSICAL_FLASH_INBOX;
}

/** 물리 신호 수신함 기록 → 속보 데스크 한 줄(기존 flash 칸과 같은 모양) */
function physicalInboxToStackItem(item: PhysicalFlashInboxItem): StackItem {
  return {
    id: item.id,
    source: "newfeeds",
    at: item.at,
    title: item.title,
    place: item.lat != null && item.lng != null ? `${item.lat.toFixed(2)}, ${item.lng.toFixed(2)}` : "",
    lat: item.lat ?? Number.NaN,
    lng: item.lng ?? Number.NaN,
    sea: null,
    detail: item.factKo,
    detailEn: item.factEn,
    sourceLabel: `PHYSICAL · ${item.sensorEn}`,
    url: item.sourceUrl ?? undefined,
    baseline: item.baseline ?? null,
  };
}

function GlobeDashboardView({
  viinaMeta = null,
  initialViewConfig = null,
  onBootProgress,
  onBootReady,
  introCurtainActive = false,
  bootOverlayUp = false,
}: GlobeDashboardProps) {
  const globeRef = useRef<MapGlobeMethods>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const intelStackRef = useRef<BottomIntelStackHandle>(null);
  const routeStripOpen = useRouteStripOpen();
  /** P3-1: BottomIntel 청크 — idle 또는 시트 오픈 시에만 마운트 */
  const [intelChunkReady, setIntelChunkReady] = useState(false);
  const lastGlobeClickAt = useRef(0);
  const skipNextGlobeClickRef = useRef(false);
  const introPlayedRef = useRef(false);
  const packageTheaterFocusPlayedRef = useRef(false);
  const packageEconFocusPlayedRef = useRef(false);
  const [size, setSize] = useState<GlobeSize>(() => {
    if (typeof window === "undefined") return { width: 1280, height: 720 };
    return {
      width: Math.max(320, window.innerWidth),
      height: Math.max(420, window.innerHeight),
    };
  });
  const [query, setQuery] = useState("");
  const [data, setData] = useState<AppData>(emptyData);
  const [showLeftPanel, setShowLeftPanel] = useState(false);
  /** 좌 서랍 역할 — 레이어 / 설정 / 데이터 (탭바 없이 메뉴로 고름) */
  const [leftPanelTab, setLeftPanelTab] = useState<LayerPanelTab>("layers");
  /** 퀵 드롭다운 UI는 Nullschool 크롬으로 이전 — 게이트 플래그만 유지(항상 닫힘) */
  const [layerDropdownOpen] = useState(false);
  const [layerPanelDirty, setLayerPanelDirty] = useState(false);
  const deferLayerMapApplyRef = useRef(false);
  const panelDraftPatchRef = useRef<Partial<LayerPrefs>>({});
  const categorySnapshotRef = useRef<LayerCategory[] | null>(null);
  const layerPanelSessionRef = useRef(0);
  const prevShowLeftPanelRef = useRef(false);
  /** 패널 열 때 커밋 스냅샷 — 취소 시 복원 */
  const panelOpenSnapshotRef = useRef<LayerPrefs | null>(null);
  const [intelSheetOpen, setIntelSheetOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const arm = () => {
      if (!cancelled) setIntelChunkReady(true);
    };
    const w = typeof globalThis !== "undefined" ? globalThis : null;
    if (w && "requestIdleCallback" in w) {
      const id = (
        w as typeof globalThis & {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
          cancelIdleCallback: (id: number) => void;
        }
      ).requestIdleCallback(arm, { timeout: 5_000 });
      return () => {
        cancelled = true;
        (
          w as typeof globalThis & { cancelIdleCallback: (id: number) => void }
        ).cancelIdleCallback(id);
      };
    }
    const t = setTimeout(arm, 2_800);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    if (intelSheetOpen) setIntelChunkReady(true);
  }, [intelSheetOpen]);
  const [layerPanelReady, setLayerPanelReady] = useState(false);
  const [frozenPanelCategories, setFrozenPanelCategories] = useState<LayerCategory[] | null>(null);

  useEffect(() => {
    if (showLeftPanel && !prevShowLeftPanelRef.current) {
      layerPanelSessionRef.current += 1;
      setLayerPanelDirty(false);
      panelDraftPatchRef.current = {};
      panelOpenSnapshotRef.current = { ...layerPrefsLiveRef.current };
    }
    prevShowLeftPanelRef.current = showLeftPanel;
    // 패널 체크는 soft-apply로 지도에 바로 반영(배치). defer 하면 송유/가스/케이블이
    // 「설정」 전까지 영원히 안 보이는 것처럼 난다.
    deferLayerMapApplyRef.current = false;
    if (!showLeftPanel) {
      setLayerPanelDirty(false);
    }
  }, [showLeftPanel]);

  useEffect(() => {
    if (!showLeftPanel && !layerDropdownOpen) {
      setLayerPanelReady(false);
      return;
    }
    const id = requestAnimationFrame(() => setLayerPanelReady(true));
    return () => cancelAnimationFrame(id);
  }, [showLeftPanel, layerDropdownOpen]);

  const [intelTheaterFilter, setIntelTheaterFilter] = useState<IntelTheaterFilter>(() => {
    const theater = initialViewConfig?.theater;
    if (theater && theater !== "auto") return theater;
    return "all";
  });
  const [viewUi, setViewUi] = useState<ViewPackageUi>(() => ({
    ...(initialViewConfig?.ui ?? {
      showTicker: true,
      defaultIntelTab: "news" as const,
      openLayerPanel: false,
    }),
    // 뉴스 시트는 지구본을 가리므로 첫 진입 시 항상 닫아 둔다.
    autoOpenIntelSheet: false,
  }));
  const [viewTheater, setViewTheater] = useState<ViewTheaterChoice>(
    () => initialViewConfig?.theater ?? "auto",
  );
  const [viewEconomyHub, setViewEconomyHub] = useState<EconomyHubChoice>(
    () => initialViewConfig?.economyHub ?? "auto",
  );
  const [viewPackages, setViewPackages] = useState<ViewPackageId[]>(() => {
    const saved = initialViewConfig?.packages.filter((id) => id !== "custom");
    return saved && saved.length > 0 ? saved : DEFAULT_PACKAGE_SELECTION;
  });
  /** packages만으로는 지정학/지경학 구분이 안 되어 명시 상태 유지 */
  const [viewerMode, setViewerMode] = useState<ViewerMode>(() => {
    const saved = loadViewConfig()?.viewerMode;
    if (
      saved === "conflict" ||
      saved === "economy" ||
      saved === "live"
    ) {
      if (saved === "live") return coerceBootViewerMode("conflict");
      return coerceBootViewerMode(saved);
    }
    const pkgs = initialViewConfig?.packages.filter((id) => id !== "custom");
    return coerceBootViewerMode(
      viewerModeFromPackages(
        pkgs && pkgs.length > 0 ? pkgs : DEFAULT_PACKAGE_SELECTION,
      ),
    );
  });
  const viewerChromePreset = getViewerChrome(viewerMode);
  const isEconomyViewer = viewerMode === "economy";
  const isLiveViewer = viewerMode === "live";
  const isConflictViewer = viewerMode === "conflict";
  /** 해운 위험 첫 화면 — 지정학(conflict) 모드 + 해운 패키지. 지정학 개관 마커(핵탄두·전략태세)를 숨기고 길목 콜아웃을 띄운다 */
  const isMaritimeView = isConflictViewer && viewPackages.includes("maritime");
  /** 랜딩 막이 덮고 있는 동안은 속보 팝업을 띄우지 않는다 */
  const landingCurtainActive = useLandingCurtainActive();
  /** peacesciencer 배경 — 지정학/지경학만 (역사·관측·항적 제외) */
  const peaceScienceFlashDomain =
    isEconomyViewer ? ("economy" as const) : isConflictViewer ? ("conflict" as const) : null;
  const isCompactUi = useCompactUi();
  // 폰: 지구본을 mount하지 않고 텍스트/알림 뷰만. 태블릿/데스크톱만 3D 지구본.
  const isPhoneUi = usePhoneUi();
  /**
   * 모바일(폰 · Compact 모바일 뷰포트 <=768px · 터치 · 모바일 UA · 네이티브 앱)에서는
   * Flash 경보 팝업·배너·토스트를 아예 띄우지 않는다(2026-12-21 「1067에 flash 경보 빼주고」).
   * 데스크톱 넓은 화면 동작은 그대로다.
   */
  const mobileFlashBlocked = useMobileFlashBlocked();
  /** 조직도·인물동향 창 — 지구본 위에 띄운다(페이지를 옮기지 않아 지구본이 살아 있다) */
  const [leadershipOpen, setLeadershipOpen] = useState(false);
  /** 중·러·이·북 감시에서 인물을 눌러 조직도를 열 때 그 인물 카드를 바로 펼친다 */
  const [leadershipFocusId, setLeadershipFocusId] = useState<string | null>(null);
  const openLeadership = useCallback(() => {
    setLeadershipFocusId(null);
    setLeadershipOpen(true);
  }, []);
  const openLeadershipPerson = useCallback((id: string) => {
    setLeadershipFocusId(id);
    setLeadershipOpen(true);
  }, []);
  const closeLeadership = useCallback(() => {
    setLeadershipOpen(false);
    setLeadershipFocusId(null);
  }, []);
  /** 중·러·이·북 감시 창 — 왼쪽 독·메뉴·폰 더보기에서 같은 전체 창을 연다 */
  const [crinkWatchOpen, setCrinkWatchOpen] = useState(false);
  const openCrinkWatch = useCallback(() => setCrinkWatchOpen(true), []);
  const closeCrinkWatch = useCallback(() => setCrinkWatchOpen(false), []);
  /** 감시 창의 「지구본에 사거리 띄우기」가 올린 발사 거점·탄종 */
  const [crinkRangeRequest, setCrinkRangeRequest] = useState<CrinkRangeRequest | null>(null);
  const crinkQuakes = useCrinkQuakes(crinkWatchOpen);
  /** 상황실 회색지대·동맹 조약 스트립의 관련 Kalshi 마켓 링크 — 창을 열 때만 받는다(10분 서버 캐시) */
  const crinkKalshi = useKalshiFeed({ active: crinkWatchOpen });
  /** HUD 숨기기 — 지구본만 남기고 화면 UI를 감춘다 (H 키 또는 왼쪽 아래 눈 단추) */
  const [hudHidden, setHudHidden] = useState(false);
  /** 768px 미만 — 첫 화면을 지구본 대신 사건 카드 피드로 (폰은 MobileHomeView의 첫 탭) */
  const isMobileFeedViewport = useMobileFeedViewport();
  const [mobileFeedPane, setMobileFeedPane] = useState<MobileFeedPane>("feed");
  /** 폰 앱 하단 네 칸 탭 — 사건 · 지도 · 내 나라 · 더보기 */
  // 2026-12-21: 모바일 첫 탭은 「알림」(증시·거시 알림창)
  const [mobileAppTab, setMobileAppTab] = useState<MobileAppTab>("alerts");
  /** 사건 파일의 「지도에서 보기」가 가리킬 사건 */
  const [mobileFeedFocusId, setMobileFeedFocusId] = useState<string | null>(null);
  /** 첫 화면 「핵심 선행 신호」 히어로의 「지도에서 보기」가 정한 지도 자리 — 지도 탭이 이 좌표를 본다 */
  const [mobileSignalFocus, setMobileSignalFocus] = useState<MobileMapSignalFocus | null>(null);
  const deviceProfile = useDeviceProfile();
  const isTabletUi = deviceProfile === "tablet";
  const isDesktopWideUi = deviceProfile === "desktop-wide";

  const [compactChipId, setCompactChipId] = useState<CompactChipId>("frontline");
  const desktopSnapshotRef = useRef<{ layers: LayerPrefs; ultraLite: boolean } | null>(null);
  const compactWasActiveRef = useRef(false);
  const layerPrefsLiveRef = useRef<LayerPrefs>(DEFAULT_LAYER_PREFS);
  const [showModePicker, setShowModePicker] = useState(false);
  const [modePickerLockMode, setModePickerLockMode] = useState(false);
  const [modePickerInitialMode, setModePickerInitialMode] = useState<ViewerMode | null>(null);
  const [entryGate, setEntryGate] = useState<EntryGate>(null);
  /** 언어 확정 여부 — false면 등불·LampPreparing 보류 */
  const [langChoiceDone, setLangChoiceDone] = useState(false);
  const [langChoiceChecked, setLangChoiceChecked] = useState(false);
  const [purposeJobDone, setPurposeJobDone] = useState(false);
  const [purposeJobChecked, setPurposeJobChecked] = useState(false);
  const [purposeJobForced, setPurposeJobForced] = useState(false);

  // HUD 숨김 상태를 body 속성에 반영한다 — 숨김 중에는 지구본과 복귀 단추만 보인다
  useEffect(() => {
    syncHudHiddenAttribute(hudHidden);
    return () => syncHudHiddenAttribute(false);
  }, [hudHidden]);

  // H 키로 HUD 숨김을 뒤집는다 — 입력창·contentEditable 안에서는 듣지 않는다
  useEffect(() => {
    if (isPhoneUi) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldToggleHudHideOnKeyDown(event, event.target, document.activeElement)) return;
      setHudHidden(toggleHudHidden);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPhoneUi]);

  /** 오늘의 투어 — 분쟁 상위 장면 순차 재생 */
  const [tourActive, setTourActive] = useState(false);
  const domainThenDetailTimerRef = useRef<number | null>(null);

  /** 모바일에서는 환영 양피지를 건너뛰고 출처 고지로 — 언어 확정 후에만 */
  useEffect(() => {
    if (entryGate === "welcome" && isCompactUi) {
      if (!readLangChoiceDone()) {
        setEntryGate(null);
        return;
      }
      setEntryGate("sources");
    }
  }, [entryGate, isCompactUi]);

  useEffect(() => {
    setLangChoiceDone(readLangChoiceDone());
    setLangChoiceChecked(true);
    setPurposeJobDone(readPurposeJobDone());
    setPurposeJobChecked(true);
  }, []);

  const [chromeCoachStep, setChromeCoachStep] = useState<ChromeCoachStep | null>(null);
  const [showFirstVisitTour, setShowFirstVisitTour] = useState(false);
  const [frictionCoachStep, setFrictionCoachStep] = useState<FrictionCoachStep | null>(null);
  const frictionCoachAwaitHistoryRef = useRef(false);
  const frictionCoachListAckRef = useRef(false);
  const [showAirRaidCoach, setShowAirRaidCoach] = useState(false);
  /** 거시 요약본 창 — RSS×GDELT 롤업 */
  const [macroBriefingOpen, setMacroBriefingOpen] = useState(false);
  const [macroBriefingFolded, setMacroBriefingFolded] = useState(false);
  const [macroBriefingDomain, setMacroBriefingDomain] = useState<MacroDomain>("geo");
  const [macroBriefingPayload, setMacroBriefingPayload] =
    useState<MacroBriefingPayload | null>(null);
  const [macroBriefingLoading, setMacroBriefingLoading] = useState(false);
  const [macroBriefingError, setMacroBriefingError] = useState<string | null>(null);
  /** 뉴스 네온 — 매체 2개 이상이면 관점 조합 패널 */
  const [newsPerspectives, setNewsPerspectives] = useState<NewsStreamNeonMarker | null>(null);
  /** 뉴스 인사이트 「지도에서 보기」 콜아웃 — 패널 열린 동안만 */
  const [newsInsightCallout, setNewsInsightCallout] =
    useState<NewsInsightCalloutMarker | null>(null);
  const [economyAttackReaction, setEconomyAttackReaction] = useState<{
    ageMinutes: number;
    title: string;
  } | null>(null);
  const [watchFocusLine, setWatchFocusLine] = useState<string | null>(null);
  const livePrefsBeforeHistoryRef = useRef<Partial<Record<string, boolean>> | null>(null);
  const [showSceneMissionPicker, setShowSceneMissionPicker] = useState(false);
  const [sceneMissionActive, setSceneMissionActive] = useState(false);
  const quietOverviewAppliedRef = useRef(false);
  const pendingQuietOverviewRef = useRef(false);
  const [airRaidBriefing, setAirRaidBriefing] = useState<AirRaidBriefingContent | null>(null);
  /** 레이어 패널 첫 오픈 — UX 안내 양피지 (브라우저당 1회) */
  const [uxGuideBrief, setUxGuideBrief] = useState<UxGuideBriefContent | null>(null);
  /** 가까운 경사 시야로 들어간 창. 휠 줌아웃은 막고, 나가기로만 빠진다. */
  const [incidentSpace, setIncidentSpace] = useState<{
    title: string;
    kicker: string;
    ceilingAltitude: number;
    returnTo: { lat: number; lng: number; altitude: number };
  } | null>(null);
  const incidentSpaceRef = useRef(incidentSpace);
  incidentSpaceRef.current = incidentSpace;
  const focusAltitudeCeilingRef = useRef<number | null>(null);
  const historyReturnRef = useRef<{ lat: number; lng: number; altitude: number } | null>(null);
  const historyRoomTargetRef = useRef<number | null>(null);
  const outsideViewRef = useRef<{ lat: number; lng: number; altitude: number } | null>(null);
  const [historyEntryAlt, setHistoryEntryAlt] = useState<number | null>(null);
  const onCloseLookRef = useRef<
    | ((info: {
        lat: number;
        lng: number;
        altitude: number;
        pitch: number;
        bearing: number;
        durationMs: number;
        title?: string;
        kicker?: string;
      }) => void)
    | null
  >(null);
  /**
   * 지정학 심층 — 허브/마찰/영토 브리프 중.
   * 레이어 교체(목표 3) · 속보 타전 잠금.
   */
  const [deepDiveSession, setDeepDiveSession] = useState<DeepDiveSession | null>(null);
  const deepDiveSessionRef = useRef<DeepDiveSession | null>(null);
  deepDiveSessionRef.current = deepDiveSession;
  /** 등불 파이프라인(useDailyLampPipeline)이 일찍 필요로 하는 양피지 점유 상태 */
  const [hubBriefOpen, setHubBriefOpen] = useState(false);
  const [econInsightOpen, setEconInsightOpen] = useState(false);
  const [frictionEpisodeBrief, setFrictionEpisodeBrief] = useState<FrictionEpisode | null>(null);
  /** 로컬 자정에 바뀜 — 매일 등불·인가 재점화 트리거 */
  const calendarDayKey = useLocalCalendarDayKey();
  /** 6시간 슬롯 — 등불 사진·뉴스 재점화 */
  const lampContentSlot = useLampContentSlotKey();
  const battlefieldSoftZoneRef = useRef<BattlefieldZone | null>(null);
  const battlefieldManualUntilRef = useRef(0);
  /**
   * 유저가 레이어 체크를 직접 바꾸면 true.
   * 전장 soft-apply(진입/이탈 시 allShowOff 프리셋)가 수동 선택을 덮어쓰지 못하게 한다.
   * 탐색 탭·도메인 전환처럼 프리셋을 의도한 진입에서는 풀린다.
   */
  const userLayerPinRef = useRef(false);
  const pinUserLayers = useCallback(() => {
    userLayerPinRef.current = true;
  }, []);
  const unpinUserLayers = useCallback(() => {
    userLayerPinRef.current = false;
  }, []);

  useEffect(() => {
    if (viewerMode === "economy") setMacroBriefingDomain("econ");
    else if (viewerMode === "conflict" || viewerMode === "live") {
      setMacroBriefingDomain("geo");
    }
  }, [viewerMode]);

  const [showFeatureGuide, setShowFeatureGuide] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [askLayersOpen, setAskLayersOpen] = useState(false);
  const [showSourcesPanel, setShowSourcesPanel] = useState(false);
  const [showDataSourceParchment, setShowDataSourceParchment] = useState(false);
  const [showTrustPanel, setShowTrustPanel] = useState(false);
  /** 모바일 전용 — 지구본을 가리지 않는 속보+반응 바텀시트 (지구본과 동시에 볼 수 있음) */
  const [showMobileAlertFeed, setShowMobileAlertFeed] = useState(false);
  const [whatsNewUpdate, setWhatsNewUpdate] = useState<AppUpdate | null>(null);
  /**
   * 일일 랭킹·WTI·UP/DOWN 패널 접기 — 좌하단에서 텔레그램 OSINT 패널을 가리는 문제 때문에
   * 유저가 직접 여닫을 수 있어야 한다. SSR 불일치를 피하려고 초기값은 항상 true,
   * 저장된 선호는 마운트 후 useEffect에서 반영.
   */
  const [showDailyRankPanel, setShowDailyRankPanel] = useState(true);
  const [showLocalAlertPanel, setShowLocalAlertPanel] = useState(false);
  const [showGdeltAlertPanel, setShowGdeltAlertPanel] = useState(false);
  const [showDisputeLegendPanel, setShowDisputeLegendPanel] = useState(false);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<GlobeDisplayPoint | null>(null);
  const [hoveredNeptunThreat, setHoveredNeptunThreat] = useState<NeptunLiveThreat | null>(null);
  const [hoveredPolygon, setHoveredPolygon] = useState<PolygonLayerFeature | null>(null);
  const [hoveredPath, setHoveredPath] = useState<TransportPath | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [appDataLoadProgress, setAppDataLoadProgress] = useState<AppDataLoadProgress | null>(
    null,
  );
  const [globeReady, setGlobeReady] = useState(false);
  const [showIntroHint, setShowIntroHint] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  /**
   * 첫 화면이 그려진 뒤에 켜는 무거운 감시자·보조 자료 — 첫 페인트에 요청이 몰리지 않게 한다
   * (2026-12-19 "초기 로딩이 체감상 여전히 크다" — 첫 3초에 50개 넘는 API가 겹쳤다).
   *
   * 2026-12-26 실서버 점검: 80% 구간(자료는 끝나고 지구본 첫 렌더를 기다리는 중)과 입장 직후에
   * 이 감시자들이 한꺼번에 켜지며 API 서른너덧 개와 그 응답이 지구본 렌더 프레임 위에 얹혔다.
   * 지구본이 준비(globeReady)되기 전에는 타이머를 걸지 않고, 준비된 뒤 1.8초 + 한가할 때 켠다.
   * 폰은 지구본을 마운트하지 않아 globeReady가 영영 false이므로 전과 같이 마운트 1.8초 뒤에 켠다.
   */
  const heavyMountGate = isPhoneUi || globeReady;
  const deferredHeavyReady = useDeferredMount({ delayMs: heavyMountGate ? 1_800 : 60_000, timeoutMs: 5_000 });
  /**
   * 2026-12-21 P0 감사: 모바일에선 데스크톱 전용 패널 피드(power-grid·eu-gas-storage·bgp-routing·
   * naval-activity·internet-outages·military-exercises 등)를 부팅 때 부르지 않는다.
   * 지구본·도크·감시자들은 폰에서 마운트되지 않는데, 이 값이 false일 때 물러난다.
   */
  const desktopHeavyReady = deferredHeavyReady && !isPhoneUi;
  /**
   * 부팅 로딩이 끝나기 전에는 Flash 속보(배너·테두리·소리)를 띄우지 않는다
   * (2026-12-19 사용자 지시 "로딩중에 flash 속보 뜨지 않아야 함").
   * 로딩 중에는 목록이 여러 번 바뀌어 묵은 소식·오탐이 섞이므로, 지구본과 첫 데이터가
   * 준비된 뒤에 새로 들어오는 변화만 Flash로 띄운다. 폰은 지구본을 안 띄우므로
   * globeReady를 기다리지 않는다.
   */
  const flashBootHold =
    mobileFlashBlocked ||
    bootOverlayUp ||
    landingCurtainActive ||
    isLoading ||
    (!isPhoneUi && !globeReady && !loadError);
  useEffect(() => {
    setFlashAlertBootHold(flashBootHold);
    if (flashBootHold) {
      dismissFlashBanner();
      clearFlashEdge();
    }
    return () => setFlashAlertBootHold(false);
  }, [flashBootHold]);
  const showLanguageGate =
    langChoiceChecked &&
    !langChoiceDone &&
    !isLoading &&
    !loadError &&
    globeReady &&
    entryGate === null &&
    !showModePicker &&
    !landingCurtainActive;
  /**
   * 랜딩(360° 히어로 · 모바일 소개 막)이나 부팅 로딩 막이 화면을 덮고 있는 동안 true.
   * 이 구간에는 대시보드 백그라운드 폴링·지도 prop 갱신·CSS 애니메이션을 멈추고, 루트를
   * visibility: hidden 으로 숨겨 랜딩 뒤 이중 렌더링을 없앤다. 언어를 고르면 바로 풀린다.
   * 대시보드 안에서 언어 게이트(showLanguageGate)가 떠야 하는 순간에는 덮지 않은 것으로 본다.
   */
  const landingCovered = (introCurtainActive || landingCurtainActive) && !showLanguageGate;
  /**
   * 3키 LIVE 방송 자동 시작 보류 — 앱 초기 로딩이 끝나기 전에는 자동으로 소리를 켜지 않는다.
   * 2026-12-27 지시 「로딩중엔 방송 안들리게 해주고」: 부트 로딩 오버레이·첫 데이터(isLoading)·
   * 랜딩 막·지구본 준비 전에는 유튜브 방송 iframe 을 자동 시작/마운트하지 않는다.
   * 2026-12-27 최신 지시 「기본 방송 꺼짐」: 자동 시작 자체가 꺼져 있어 로딩과 무관하게 사용자가
   * 「방송」 단추를 누르기 전에는 소리가 나지 않는다. 수동 클릭은 이 게이트와 무관하게 즉시 재생된다.
   */
  const traderLiveTvBootHold =
    bootOverlayUp || landingCovered || isLoading || (!isPhoneUi && !globeReady && !loadError);
  const showPurposeJobGate =
    purposeJobChecked &&
    langChoiceChecked &&
    langChoiceDone &&
    (!purposeJobDone || purposeJobForced) &&
    !showLanguageGate &&
    !isLoading &&
    !loadError &&
    globeReady &&
    entryGate === null &&
    !showModePicker &&
    !landingCurtainActive;
  /** 모드 선택기·첫 진입 「무엇을 볼까요?」 중 하나라도 열려 있으면 자동 알림·오퍼·브리핑은 뜨지 않는다 */
  const autoAlertGateOpen = showModePicker || showPurposeJobGate;
  /**
   * 첫 진입 30초 사운드 유예(2026-12-29) — 랜딩 막·부팅 로딩·입장 게이트·모드 선택을 모두 지나
   * 실제 대시보드가 활성화된(`!hidden && !suspended`) 순간부터 30초를 센다(lib/entrySoundGrace).
   * 유예 동안 Flash·장 벨은 시각만 뜨고 소리는 나지 않으며, 유예 중 도착한 건은 몰아 울리지 않는다.
   */
  const entrySoundActive =
    !landingCovered &&
    !flashBootHold &&
    entryGate === null &&
    !showModePicker &&
    !showSceneMissionPicker &&
    !showPurposeJobGate &&
    !showLanguageGate;
  useEntrySoundGraceTrigger(entrySoundActive);
  const [gdeltEvents, setGdeltEvents] = useState<ConflictEvent[]>([]);
  const [gdeltLoading, setGdeltLoading] = useState(false);
  const [gdeltError, setGdeltError] = useState<string | null>(null);
  const [gdeltFetchedAt, setGdeltFetchedAt] = useState<string | null>(null);
  const [telegramAlerts, setTelegramAlerts] = useState<TelegramAlert[]>([]);
  const [newsStreamPayload, setNewsStreamPayload] = useState<NewsStreamPayload | null>(null);
  /** 웹 「매일 아침 메일로 받기」 — 한 번 누르면 바로 신청 창 */
  const [briefingSignupOpen, setBriefingSignupOpen] = useState(false);
  /** 세슘 전황 책 보고서 — 국소 프로토타입 */
  const [theaterSitrepRegion] = useState<TheaterSitrepRegionId | null>(null);
  /** IntelContract Source drill — 관측/지정학/지경학 공통 */
  const [intelDrillGate, setIntelDrillGate] = useState<GateResult | null>(null);
  const [intelDrillPirStatuses, setIntelDrillPirStatuses] = useState<
    PirModalityStatus[]
  >([]);
  /** 워치보드 → 세슘 스포트라이트 */
  const [, setDeskFocus] = useState<DeskFocus | null>(null);
  /** hold→active 승격 하이라이트 */
  const [, setPromotingItemId] = useState<string | null>(null);
  const watchGradePrevRef = useRef<Map<string, DisplayGrade>>(new Map());
  const openIntelDrill = useCallback(
    (gate: GateResult, pirStatuses: PirModalityStatus[] = []) => {
      setIntelDrillGate(gate);
      setIntelDrillPirStatuses(pirStatuses);
    },
    [],
  );
  const closeIntelDrill = useCallback(() => {
    setIntelDrillGate(null);
    setIntelDrillPirStatuses([]);
  }, []);
  /** 속보→배관 잠깐 표시 — 원래 OFF였던 키만 타이머 후 복원 */
  const pipelineRevealSnapRef = useRef<PipelineRevealSnap | null>(null);
  const pipelineRevealTimerRef = useRef<number | null>(null);
  const [telegramLive, setTelegramLive] = useState(false);
  const [telegramNeedsAuth, setTelegramNeedsAuth] = useState(false);
  const [telegramSessionExists, setTelegramSessionExists] = useState(false);
  const [telegramEmbedMode, setTelegramEmbedMode] = useState(true);
  const [telegramStatus, setTelegramStatus] = useState<
    "idle" | "loading" | "ok" | "error" | "stub" | "waiting"
  >("idle");
  const [tzevaAdomActive, setTzevaAdomActive] = useState<TzevaAdomAlert[]>([]);
  const [tzevaAdomHistory, setTzevaAdomHistory] = useState<TzevaAdomAlert[]>([]);
  const [tzevaAdomLive, setTzevaAdomLive] = useState(false);
  const [tzevaAdomGeoRestricted, setTzevaAdomGeoRestricted] = useState(false);
  const [tzevaAdomError, setTzevaAdomError] = useState<string | null>(null);
  const [tzevaAdomStatus, setTzevaAdomStatus] = useState<
    "idle" | "loading" | "ok" | "error" | "stub" | "geo-blocked"
  >("idle");
  const [newfeedsAttacks, setNewfeedsAttacks] = useState<NewfeedsAttackPoint[]>([]);
  const [newfeedsThreatLabel, setNewfeedsThreatLabel] = useState<string | null>(null);
  const [newfeedsLive, setNewfeedsLive] = useState(false);
  const [newfeedsError, setNewfeedsError] = useState<string | null>(null);
  const [newfeedsStatus, setNewfeedsStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  /** UKMTO(Royal Navy) 상선 피습·나포·의심활동 — 비공식 엔드포인트, cron이 D1에 적재한 걸 읽기만 함 */
  const [ukmtoIncidents, setUkmtoIncidents] = useState<UkmtoIncidentPoint[]>([]);
  const [ukmtoStatus, setUkmtoStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  /** NAVAREA in-force — 보라 폴리곤, cron D1 스냅샷 */
  const [navareaFeatures, setNavareaFeatures] = useState<NavareaFeaturePoint[]>([]);
  const [navareaStatus, setNavareaStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  /** 미사일·발사체 낙하/탄착 위험구역 — /api/navarea · /api/notam 의 launchHazards */
  const [launchHazards, setLaunchHazards] = useState<LaunchHazardPrecursor[]>([]);
  const [launchHazardsStatus, setLaunchHazardsStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  /** 군사 훈련 경보 — 공시·OSINT 다층 */
  const [militaryExercises, setMilitaryExercises] = useState<MilitaryExercise[]>([]);
  const [militaryExercisesStatus, setMilitaryExercisesStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  /** Cross-Strait Signal 공개 API — 훈련·ADIZ 집계·긴장 기사·보도된 함정 위치 */
  const [crossStraitSignal, setCrossStraitSignal] =
    useState<CrossStraitSignalPayload | null>(null);
  const [crossStraitSignalStatus, setCrossStraitSignalStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  /** ReefWatch — SCS feature registry + OpenSky near-feature traffic */
  const [reefWatch, setReefWatch] = useState<ReefWatchPayload | null>(null);
  const [reefWatchStatus, setReefWatchStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  const [exerciseBriefing, setExerciseBriefing] = useState<ExerciseBriefingContent | null>(null);
  const [chokepointStressBriefing, setChokepointStressBriefing] =
    useState<ChokepointStressBriefing | null>(null);
  /** 공습사이렌 포커스 — 사각 틀 없이 해당 지역 빗금만 */
  const [airRaidFocusPaths, setAirRaidFocusPaths] = useState<TransportPath[]>([]);
  const [airRaidFocusBox, setAirRaidFocusBox] = useState<AirRaidFocusBox | null>(null);
  const airRaidFocusClearRef = useRef<number | null>(null);

  const parseEastAsiaAdiz = useCallback(
    (raw: unknown) => raw as FeatureCollection,
    [],
  );
  const { data: eastAsiaAdizFc } = useLazyJsonObject<FeatureCollection>(
    "east-asia-adiz.geojson",
    // 실험실 항목이라 화면에서 늘 꺼져 있고 데이터 파일도 저장소에 없다 — 받으면 404만 난다
    !isLabPanelItem("east-asia-adiz") && isConflictViewer && globeReady,
    parseEastAsiaAdiz,
    { deferUntilIdle: true },
  );

  useEffect(() => {
    if (!isEconomyViewer) return;
    setAirRaidFocusPaths([]);
    setAirRaidFocusBox(null);
    if (airRaidFocusClearRef.current != null) {
      window.clearTimeout(airRaidFocusClearRef.current);
      airRaidFocusClearRef.current = null;
    }
  }, [isEconomyViewer]);

  const [liveUpdatedAt, setLiveUpdatedAt] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [syncBusy, setSyncBusy] = useState(false);
  const [ukraineControl, setUkraineControl] = useState<UkraineControlZone[]>([]);
  const [ukraineControlOverview, setUkraineControlOverview] = useState<UkraineControlZone[]>([]);
  const [ukraineControlDate, setUkraineControlDate] = useState<string | null>(
    () => viinaMeta?.controlDate ?? null,
  );
  const [ukraineRuCellCount, setUkraineRuCellCount] = useState(
    () => viinaMeta?.ruCellCount ?? 0,
  );
  const [ukraineSettlements, setUkraineSettlements] = useState<UkraineSettlement[]>([]);
  const [ukraineControlStatus, setUkraineControlStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >(() => (viinaMeta?.available ? "idle" : "error"));
  /**
   * LiveUA 다전장 통제면 (UA·IR·YE·LB·IL-PS) — MapLibre macro/micro + Cesium 공유.
   * 60s 폴링으로만 채움. DeepState 금지.
   */
  const [ukraineOccupiedGeoJson, setUkraineOccupiedGeoJson] = useState<FeatureCollection>(
    () => emptyOccupiedGeoJson(),
  );
  const [ukraineOccupiedStatus, setUkraineOccupiedStatus] = useState<
    "idle" | "loading" | "ok" | "error"
  >("idle");
  /** Cesium DataSource용 — ukraineOccupiedGeoJson과 동일 소스 */
  const [liveuaControlGeoJson, setLiveuaControlGeoJson] =
    useState<FeatureCollection | null>(null);
  const liveuaTerritoryByRegionRef = useRef<
    Partial<Record<
      "ukraine" | "iran" | "yemen" | "lebanon" | "israel-palestine",
      FeatureCollection["features"]
    >>
  >({});
  const [mediazonaCasualties] = useState<MediazonaCasualtySnapshot>(MEDIAZONA_CASUALTY_SEED);
  const ukraineSettlementsLoadedRef = useRef(false);
  const ukraineSettlementsSourceRef = useRef<UkraineSettlement[]>([]);
  const ukraineFetchStartedRef = useRef(false);
  const ukraineZoomPendingRef = useRef(false);
  const autoRegionZoomSeededRef = useRef(false);
  const prevUkraineLayerOnRef = useRef(false);
  const prevNeptunLayerOnRef = useRef(false);
  const neptunZoomPendingRef = useRef(false);
  /** 도메인 선택~세부 확정 전: 우크라/NEPTUN/인트로 자동 줌 억제 */
  const suppressAutoRegionZoomRef = useRef(false);
  const [aisVessels, setAisVessels] = useState<AisVessel[]>([]);
  /** AIS·ADS-B 응답의 실제 기준 시각·스테일 여부 — 레이어 패널에 지연 경고를 띄운다 */
  const [vesselAirFeed, setVesselAirFeed] = useState<
    Partial<Record<"ais" | "mil" | "civ", VesselAirFeedMeta>>
  >({});
  const handleVesselAirFeed = useCallback((key: "ais" | "mil" | "civ", meta: VesselAirFeedMeta) => {
    setVesselAirFeed((prev) => {
      const before = prev[key];
      if (
        before &&
        before.receivedAt === meta.receivedAt &&
        before.asOf === meta.asOf &&
        before.stale === meta.stale &&
        before.demo === meta.demo
      ) {
        return prev;
      }
      return { ...prev, [key]: meta };
    });
  }, []);
  const [disguisedVessels, setDisguisedVessels] = useState<AisVessel[]>([]);
  const [disguisedLoading, setDisguisedLoading] = useState(false);
  const [disguisedError, setDisguisedError] = useState<string | null>(null);
  /** Global Fishing Watch 다크 선단 이벤트 — 위장선 레이어에만 섞는다(토큰 없으면 빈 배열) */
  const [gfwDarkFleetVessels, setGfwDarkFleetVessels] = useState<AisVessel[]>([]);
  const [gfwDarkFleetAvailable, setGfwDarkFleetAvailable] = useState(false);
  const [aisLoading, setAisLoading] = useState(false);
  const [aisError, setAisError] = useState<string | null>(null);
  const [milAircraft, setMilAircraft] = useState<MilitaryAircraft[]>([]);
  const [tankerVipSurges, setTankerVipSurges] = useState<TankerVipSurge[]>([]);
  const [civAircraft, setCivAircraft] = useState<MilitaryAircraft[]>([]);
  const [milLoading, setMilLoading] = useState(false);
  const [civLoading, setCivLoading] = useState(false);
  const [milError, setMilError] = useState<string | null>(null);
  const [civError, setCivError] = useState<string | null>(null);
  const [usCarriers, setUsCarriers] = useState<UsCarrier[]>([]);
  const [usCarriersLoading, setUsCarriersLoading] = useState(false);
  /** 외국 항모·키로프급 — `/api/us-carriers`의 D1 오버라이드 병합 목록. 초기값은 정적 시드 */
  const [foreignCarriers, setForeignCarriers] = useState<ForeignCarrier[]>(() => FOREIGN_CARRIERS_SEED);
  const [hoveredCarrier, setHoveredCarrier] = useState<UsCarrier | null>(null);
  /** 전군 편제 드로어 — 마커 **클릭**으로만 연다 (호버로는 열지 않는다) */
  const [oobSelection, setOobSelection] = useState<{ siteId: string; nodeId: string } | null>(null);
  const [hoveredMilAircraft, setHoveredMilAircraft] = useState<MilitaryAircraft | null>(null);
  const [shipMovesMap, setShipMovesMap] = useState<PublicShipObservation[]>([]);
  const [shipMovesTimeline, setShipMovesTimeline] = useState<PublicShipObservation[]>([]);
  const [, setShipMovesLoading] = useState(false);
  const [, setShipMovesDisclaimer] = useState<string | null>(null);
  const [, setShipMovesSelectedId] = useState<string | null>(null);
  const [shipMovesTrailMode] = useState<ShipTrailMode>("fleet");
  const [shipMovesFocusGroupKey, setShipMovesFocusGroupKey] = useState<string | null>(null);
  const [shipMovesBriefTrack, setShipMovesBriefTrack] = useState<PublicShipObservation[] | null>(
    null,
  );
  const [shipMovesBriefFocusId, setShipMovesBriefFocusId] = useState<string | null>(null);
  const mapSectionRef = useRef<HTMLElement>(null);
  // 마우스 위치·위경도는 상태가 아니다. 초당 60~120번 바뀌어 대시보드가 통째로 다시 돌기 때문에
  // `hoverPointerStore`에 두고 `HoverCardLayer`만 읽는다.
  const [cyberEvents, setCyberEvents] = useState<ConflictEvent[]>([]);
  const [electionEvents, setElectionEvents] = useState<ConflictEvent[]>([]);
  const [firmsFires, setFirmsFires] = useState<FirmsFire[]>([]);
  const [, setFirmsLoading] = useState(false);
  const [firmsError, setFirmsError] = useState<string | null>(null);
  const firmsBboxRef = useRef("");
  const firmsFetchBusyRef = useRef(false);
  const ultraLiteRef = useRef(false);
  const [ultraLite, setUltraLite] = useState(false);
  const [basemapMode, setBasemapMode] = useState<BasemapMode>(DEFAULT_BASEMAP_MODE);
  /** 레이어·지도 호버 데이터 패널 — PerfPrefs, 기본 ON */
  const [showLayerHoverInfo, setShowLayerHoverInfo] = useState(true);
  const {
    layerPrefs,
    draftPrefs,
    togglePref: togglePrefRaw,
    toggleCategoryPrefs: toggleCategoryPrefsRaw,
    applyLayerPrefs,
    patchLayerPrefsSoft,
    patchDraftOnly,
    discardDraftPrefs,
    peekDraftPrefs,
    batchPending,
    applyGeneration,
    immediateUntilRef,
  } = useLayerPrefsController(deferLayerMapApplyRef, { ultraLiteRef });

  /** 닫기(✕)·백드롭 클릭을 포인터가 눌리는 순간 기록 — 닫은 클릭이 지도 더블클릭(0.12 줌인)으로 새지 않게 */
  useDismissClickGuard();

  /**
   * 오늘의 등불 / 주간 회고 / WTI / 일별 랭크 스크럽 — useDailyLampPipeline.
   * (layerPrefs.labelLanguage 이후, getSceneForShare·useSceneDeeplink 이전에 호출)
   */
  const {
    dailyLampSettled,
    weeklyRecap,
    weeklyRecapCollapsed,
    setWeeklyRecapCollapsed,
    weeklyRecapSettled,
    periodicBriefing,
    wtiSnapshot,
    wtiFetchedAt,
    setViewAsOf,
    rankAvailableDates,
    weeklyExpanded,
    issueUiPausedForLamp,
    todayUtc,
    effectiveAsOf,
    isHistoricalView,
    prepareLampForModeSwitch,
    resetForCalendarDay,
  } = useDailyLampPipeline({
    calendarDayKey,
    lampContentSlot,
    viewerMode,
    labelLanguage: layerPrefs.labelLanguage,
    // 랜딩 막 아래에서 지구본이 먼저 떠도, 등불은 막이 다 걷힌 뒤에 점화한다
    globeReady: globeReady && !introCurtainActive,
    isLoading,
    loadError,
    entryGate,
    showModePicker,
    langChoiceChecked,
    langChoiceDone,
    purposeJobChecked,
    purposeJobDone,
    purposeJobForced,
    chromeCoachStep,
    showAirRaidCoach,
    hubBriefOpen,
    frictionEpisodeBrief,
    econInsightOpen,
    watchFocusLine,
  });

  useEffect(() => {
    if (periodicBriefing || weeklyExpanded) {
      setMacroBriefingOpen(false);
    }
  }, [periodicBriefing, weeklyExpanded]);

  /**
   * RSS 신속속보 ↔ LiveUA 양피지 상호 배타.
   * BreakingFlash 컨트롤러는 newsStreamPayload/intelDisconfirmCorpus 이후에 호출되므로
   * LiveUA 훅에는 ref 경유 안정 콜백을 넘기고, 컨트롤러 호출 직후 ref를 채운다.
   */
  const clearBreakingFlashRef = useRef<() => void>(() => {});
  const clearBreakingFlash = useCallback(() => {
    clearBreakingFlashRef.current();
  }, []);

  const {
    liveuaEvents,
    liveuaReadIds,
    markLiveuaRead,
    markAllLiveuaRead,
    liveuaParchmentIndex,
    setFocusedLiveuaId,
    resetLiveuaUi,
  } = useLiveuaObserveFeed({
    pollFeed: !landingCovered,
    koreanFallback: layerPrefs.labelLanguage !== "en",
  });

  /** 슬롯 A 사건 스택 — 펼친 사건은 동시에 하나 */
  const [stackSelectedId, setStackSelectedId] = useState<string | null>(null);

  /**
   * 5대양 각국 군사 해양활동 — 도크 '5대양' 칸.
   * 칸을 열거나 지구본 레이어를 켜기 전에는 부르지 않는다(첫 화면 요청을 늘리지 않게).
   * 받은 항목을 바다·국가로 거르는 일은 화면에서 바로 한다.
   */
  const [navalOcean, setNavalOcean] = useState<NavalOceanId | "all">("all");
  const [navalCountry, setNavalCountry] = useState<NavalCountryCode | "all">("all");
  const [navalLayerOn, setNavalLayerOn] = useState(false);
  const [navalPanelOpen, setNavalPanelOpen] = useState(false);
  /** 도크 '해양' 탭 안 알약 — 선박/보험료/해역/5대양 */
  const [maritimeView, setMaritimeView] = useState<MaritimeViewId>("ships");
  const navalActivity = useNavalActivityLayer({
    enabled: navalPanelOpen || navalLayerOn,
    lang: layerPrefs.labelLanguage === "en" ? "en" : "ko",
    ocean: navalOcean,
    country: navalCountry,
  });

  /**
   * 육상 군사활동 — 도크 '육상 활동' 칸.
   * 5대양과 같은 방식: 칸을 열거나 지구본 레이어를 켜기 전에는 부르지 않는다.
   * 받은 항목을 대륙·국가로 거르는 일은 화면에서 바로 한다.
   */
  const [landContinent, setLandContinent] = useState<LandContinentId | "all">("all");
  const [landGroup, setLandGroup] = useState<LandCountryGroupId | "all">("all");
  const [landLayerOn, setLandLayerOn] = useState(false);
  const [landPanelOpen, setLandPanelOpen] = useState(false);
  /** 도크 '전선·육상' 탭 안 알약 — 전선/육상 */
  const [frontView, setFrontView] = useState<FrontViewId>("front");
  /** 양피지에서 「추이 보기」를 누르면 도크 「예측」 칸을 열고 그 마켓을 고른다 */
  const [dockOpenRequest, setDockOpenRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [predictFocusId, setPredictFocusId] = useState<string | null>(null);
  /**
   * 왼쪽 독 맨 아래 「예측시장」 칸이 여닫는 시장 보드 — 오늘 움직인 사안·호가창·선물옵션환율·방산주식·
   * M2·유동성·매크로 데스크를 한 판에 모은다(2026-12-19). 닫혀 있으면 왼쪽 화면을 비워 둔다.
   */
  const [marketBoardOpen, setMarketBoardOpen] = useState(false);
  /** 예측시장 전체 창(PolymarketPanel: 20건 목록·칼시 괴리·거시 신호) — 시장 보드의 「전체 창」이 연다(그 창의 「폴리마켓·칼시」 칸) */
  const [polymarketPanelOpen, setPolymarketPanelOpen] = useState(false);
  /**
   * 「모드 선택」 — trader(1, 트레이더 상황판) · observe(2) · tactical(3).
   * trader 면 풀스크린 보드가 지구본을 덮는다. 첫 화면은 무조건 trader이고(?mode= 링크만 예외), 고를 때마다 저장한다.
   */
  // 첫 화면은 무조건 1번 시장(트레이딩 창) — 주소 ?mode= 링크만 예외(2026-12-30 필성 지시)
  const [globeMode, setGlobeMode] = useState<GlobeModeId>(() =>
    typeof window === "undefined" ? "trader" : resolveInitialGlobeMode(window.location.search).mode,
  );
  /**
   * 하단 「인텔 | 지형」 토글 — 관측창(인텔 다크) ↔ 지형.
   * 보기 역할 분리(2026-12-27 필성 지시): 관측창은 야경 OFF + 인프라 3계열, 지형은 전쟁 속보 중심
   * (인프라 선·점은 내린다). 관측 모드가 아닐 때 인텔로 돌아와도 인프라를 새로 켜지 않는다.
   */
  const handleBasemapModeChange = useCallback(
    (mode: BasemapMode) => {
      setBasemapMode(mode);
      savePerfPrefs({ basemapMode: mode });
      const current = peekDraftPrefs();
      if (mode === "terrain") {
        applyLayerPrefs(applyTerrainViewPatch(current, !ultraLite && deviceFitsExtras()));
      } else if (globeMode === "observe") {
        applyLayerPrefs(
          applyOsintViewPatch(
            current,
            osintViewRole({ compact: isCompactUi, weak: ultraLite, terrain: false }),
          ),
        );
      } else {
        // 관측 모드가 아니면 야경만 기본 OFF로 맞춘다
        applyLayerPrefs({ ...current, showNightSide: false });
      }
    },
    [applyLayerPrefs, globeMode, isCompactUi, peekDraftPrefs, ultraLite],
  );
  const traderBoardOpen = globeMode === "trader";
  /** 「2 예측」 모드 — 매트 지도 + 예측시장 패널이 지구본을 덮는다 */
  const predictionBoardOpen = globeMode === "prediction";
  /**
   * 3키 LIVE 방송 — 1·2·3 모드가 바뀌어도 iframe이 언마운트·리로드되지 않게 상태와 영구 호스트를 여기서 들고 있다.
   * 2026-12-27 최신 지시 「기본 방송 꺼짐」 — 3키 진입 자동 시작은 하지 않는다(사용자가 「방송」을 직접 눌러야 켜짐).
   * 한 번 켜 두면 모드 1·2·3 전환·스크롤에도 같은 DOM 그대로 계속 재생. 공식 생중계 일정·중앙은행 공식 LIVE에서만 자동 확대.
   */
  const traderLiveTv = useTraderLiveTv({
    mode: globeMode,
    compact: isCompactUi,
    hidden: landingCovered,
    loading: traderLiveTvBootHold,
  });
  /**
   * 장 시작·마감 벨 — PC 데스크톱 전용(모바일 자동재생·UI 차단).
   * 10초마다 정각 ±60초 창을 살피고, 방송이 재생 중(`traderLiveTv.state.on`)이면 소리 없이 토스트만
   * 띄운다. 벨이 울리는 도중에 방송이 켜지면 `useMarketBell`이 그 자리에서 `stopMarketBell()`로 끊는다.
   */
  const marketBell = useMarketBell({
    compact: isCompactUi,
    hidden: landingCovered,
    liveTvActive: traderLiveTv.state.on,
  });
  /**
   * 관측창(관측 모드 + 인텔 다크 지도) — 2026-12-27 최종 시안.
   * 우측에 뉴스 속보창 대신 11개 토글 범례(ObserveLegend)가 서고, 우측 레일·속보창·뉴스 사이드바는 숨긴다.
   * 지형·전술창에서는 반대로 뉴스 속보창이 서고 토글 범례는 숨긴다(역할 분리).
   */
  const isObserveIntelView = !isPhoneUi && globeMode === "observe" && basemapMode !== "terrain";
  /** 시장 큰 창에 어느 칸을 열지 — 보드의 매크로 줄 「전체 창」이 칸·구분을 지정해 연다 */
  const [marketWindowRequest, setMarketWindowRequest] = useState<{
    category: MarketWindowCategory;
    macroSection?: MacroDeskSection;
    nonce: number;
  } | null>(null);
  // Escape키 — 시장 보드를 닫는다. 예측시장 전체 창이 떠 있으면 그 창이 먼저 닫히도록 건드리지 않는다.
  useEffect(() => {
    if (!marketBoardOpen || polymarketPanelOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMarketBoardOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [marketBoardOpen, polymarketPanelOpen]);
  /** 내 색인함 창 — 왼쪽 독의 색인함 단추로 연다 */
  const [myIndexOpen, setMyIndexOpen] = useState(false);
  const [landSelectedId, setLandSelectedId] = useState<string | null>(null);
  const landActivity = useLandActivityLayer({
    enabled: landPanelOpen || landLayerOn,
    lang: layerPrefs.labelLanguage === "en" ? "en" : "ko",
    continent: landContinent,
    group: landGroup,
  });
  const myCaseStackItems = useMyCaseStackItems();

  /**
   * NGA 항행경보 중 "보안 사건"(피습) — UKMTO와 달리 선박명이 적혀 있다.
   * 항행경보 레이어(지도)와 별개로, 선박 사건 스택용으로 10분마다 읽는다.
   */
  const [ngaSecurityRaw, setNgaSecurityRaw] = useState<ReturnType<typeof parseNavareaApiPayload>>(() => emptyArray());
  useEffect(() => {
    // 랜딩 막이 지구본을 덮는 동안은 받지 않는다 — 입장 직후 한 번 받고, 그 뒤 10분마다 이어 간다
    if (landingCovered) return undefined;
    let alive = true;
    const pull = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      // 항행경보 레이어(useLiveGeoFeedPolling)와 같은 주소 — 공유 캐시로 요청을 한 번만 보낸다
      void fetchClientJson<Record<string, unknown>>("/api/navarea", { ttlMs: 15_000 }).then((payload) => {
        if (!alive || !payload) return;
        const next = reuseEmpty(parseNavareaApiPayload(payload));
        setNgaSecurityRaw((prev) => (sameContent(prev, next) ? prev : next));
      });
    };
    void pull();
    const stop = visibleInterval(pull, 10 * 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, [landingCovered]);
  /**
   * 우측: 선박 사건(UKMTO·내 케이스·해역 안 선박 속보)은 사건 스택으로,
   * 그 밖의 liveuamap 전선 소식은 서랍("전선 속보")으로 가른다.
   */
  const { incidentStackItems, frontNewsItems } = useMemo(() => {
    const now = Date.now();
    const liveCutoff = now - 48 * 60 * 60 * 1000;
    const ukmtoCutoff = now - 30 * 24 * 60 * 60 * 1000;
    const liveItems = liveuaEvents
      .map((ev) => stackItemFromLiveua(ev, layerPrefs.labelLanguage !== "en"))
      .filter((x): x is StackItem => x !== null && x.at >= liveCutoff);
    const { ship, front } = splitShipAndFront(liveItems);
    const ukmtoItems = ukmtoIncidents
      .map((u) => stackItemFromUkmto(u, layerPrefs.labelLanguage !== "en"))
      .filter((x): x is StackItem => x !== null && x.at >= ukmtoCutoff);
    // 같은 선박·72시간 안에 UKMTO 건이 있으면 NGA 건은 겹침으로 보고 뺀다 (UKMTO는 선박명 비공개라 대개 해역·시각으로 겹침을 본다)
    const ngaItems = ngaSecurityStackItems(ngaSecurityRaw, layerPrefs.labelLanguage !== "en", now).filter(
      (n) =>
        !ukmtoItems.some(
          (u) =>
            Math.abs(u.at - n.at) < 72 * 3_600_000 &&
            Math.hypot((u.lat - n.lat) * 60, (u.lng - n.lng) * 60 * Math.cos((n.lat * Math.PI) / 180)) < 40,
        ),
    );
    return {
      incidentStackItems: mergeStackItems([ship, ukmtoItems, ngaItems, myCaseStackItems], INCIDENT_STACK_MAX),
      frontNewsItems: mergeStackItems([front], INCIDENT_STACK_MAX),
    };
  }, [liveuaEvents, ukmtoIncidents, ngaSecurityRaw, myCaseStackItems, layerPrefs.labelLanguage]);
  const stackUnread = useMemo(
    () => incidentStackItems.filter((i) => i.source === "liveua" && !liveuaReadIds.has(i.id)).length,
    [incidentStackItems, liveuaReadIds],
  );
  /** 실시간 속보창: 선박 사건 + 전선·정세 소식을 최신순으로 한 줄에 */
  /** RSS 신속속보(거시)도 같은 속보창에서 한 건씩 연다 — 좌표가 없으면 지도 핀만 빠진다 */
  const flashRssItems = useMemo(
    () =>
      [...(newsStreamPayload?.hero ? [newsStreamPayload.hero] : []), ...(newsStreamPayload?.flashHeroes ?? [])]
        // 속보수신함 「속보 뉴스」 갈래 — 경제·시장 피드 기사는 급보만 남기고 일상 시황·전망은 거른다
        .filter((h) => shouldKeepRssFlashInInbox(h))
        .map((h) => stackItemFromFlashHero(h, layerPrefs.labelLanguage !== "en"))
        .filter((x): x is StackItem => x !== null),
    [newsStreamPayload?.hero, newsStreamPayload?.flashHeroes, layerPrefs.labelLanguage],
  );
  /**
   * 시장·거시 뉴스 — 하단 뉴스탭과 같은 저장소를 본다. 이 가운데 급보(urgent)만 속보수신함에 합친다.
   * 무료 RSS(geo-trader·frontline-live) 판별이고, 같은 id는 mergeStackItems가 먼저 들어온 쪽을 남긴다.
   */
  const marketMacroFeed = useMarketMacroFeed(layerPrefs.labelLanguage === "en" ? "en" : "ko");
  const marketMacroDeskItems = useMemo<StackItem[]>(() => {
    const ko = layerPrefs.labelLanguage !== "en";
    const out: StackItem[] = [];
    for (const entry of marketMacroFeed.urgent) {
      const point = resolveNewsCoords(entry.item);
      const built = stackItemFromNewsItem(entry.item, ko, point ?? undefined);
      if (built) out.push(built);
    }
    return out;
  }, [marketMacroFeed.urgent, layerPrefs.labelLanguage]);
  /**
   * 물리 신호 Flash가 실제로 뜨면 «속보수신함 연동» — 수신함 목록에도 한 줄로 합친다.
   * 같은 소식 풀(flash)로 두어 카드를 누르면 다른 속보처럼 사건 파일로 열린다.
   */
  const physicalFlashInbox = useSyncExternalStore(
    subscribePhysicalFlashInbox,
    getPhysicalFlashInbox,
    getEmptyPhysicalFlashInbox,
  );
  const physicalDeskItems = useMemo<StackItem[]>(
    () => physicalFlashInbox.map(physicalInboxToStackItem),
    [physicalFlashInbox],
  );
  const liveDeskItems = useMemo(
    () =>
      mergeStackItems(
        [incidentStackItems, frontNewsItems, flashRssItems, physicalDeskItems, marketMacroDeskItems],
        INCIDENT_STACK_MAX * 2,
      ),
    [incidentStackItems, frontNewsItems, flashRssItems, physicalDeskItems, marketMacroDeskItems],
  );
  /** 인류 전쟁사 패턴 창 — 지금 들어온 속보 제목을 합쳐 과거 사례 TOP 3를 고른다 */
  const warHistoryContext = useMemo(
    () =>
      liveDeskItems
        .slice(0, 12)
        .map((item) => [item.title, item.titleEn, item.detail].filter(Boolean).join(" "))
        .join(" ")
        .slice(0, 4000),
    [liveDeskItems],
  );
  /**
   * `?event={id}`로 연 사건이 최신 100건 상한 밖일 때 그 한 건.
   * 공유 링크는 몇 시간 전 사건일 수 있는데, 속보창 목록은 최신순으로 잘려 있어서
   * 그대로 두면 양피지 사건 파일이 열릴 자리가 없다. 열 때만 목록에 끼워 넣고 닫으면 뺀다.
   */
  const [pinnedDeskItem, setPinnedDeskItem] = useState<StackItem | null>(null);
  const deskItems = useMemo(
    () =>
      pinnedDeskItem && !liveDeskItems.some((i) => i.id === pinnedDeskItem.id)
        ? [pinnedDeskItem, ...liveDeskItems]
        : liveDeskItems,
    [liveDeskItems, pinnedDeskItem],
  );
  const deskItemCount = deskItems.length;
  /**
   * 새 속보 도착 비행 (2026-12-26) — 첫 스냅샷은 기준선으로만 기억하고, 그 뒤 새 id가 들어오면
   * 상단 중앙에서 우측 「속보」 창 머리말(닫혀 있으면 「속보」 여는 단추)으로 칩을 날린다.
   * 초기 로드·같은 목록의 재렌더에서는 뜨지 않는다.
   */
  const deskArrivalSeenRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const state = nextFlashArrivalState(
      deskArrivalSeenRef.current,
      deskItems.map((it) => it.id),
    );
    deskArrivalSeenRef.current = state.seen;
    if (state.initial || state.fresh.length === 0) return;
    // 「새 속보」 칩은 속보 갈래(RSS·NewFeeds)가 새로 올라올 때만 날린다. 시그널(전선·UKMTO 등)은
    // 자주 들어와서 칩이 계속 날면 속보와 구분이 안 된다 — 시그널은 탭의 점으로만 알린다(2026-12-28).
    const freshFlash = deskItems.filter(
      (it) => state.fresh.includes(it.id) && deskFeedKind(it, false) === "flash",
    );
    if (freshFlash.length === 0) return;
    emitFlashArrivalEvent({ count: freshFlash.length, title: freshFlash[0]?.title ?? null });
  }, [deskItems]);
  /**
   * 우측에서 하단 「속보 피드」로 내려가는 기사 목록 — 예전 속보수신함(일반·속보 기사)에
   * 있던 전선·선박·물리·시장 급보를 하단 바의 안읽음 배지와 펼친 목록이 함께 본다.
   */
  const breakingFeedExtra = useMemo(
    () => breakingFeedEntriesFromStackItems(deskItems, { lang: layerPrefs.labelLanguage === "en" ? "en" : "ko" }),
    [deskItems, layerPrefs.labelLanguage],
  );
  /**
   * 첫 속보가 아직 없는 상태. 아예 받기 전(null)이거나, 서버가 「모으는 중」(pending)으로
   * 먼저 내려보낸 빈 사본일 때. 이때는 「소식 없음」 대신 뼈대를 세운다.
   */
  const deskFeedLoading =
    deskItemCount === 0 && (newsStreamPayload === null || newsStreamPayload.pending === true);
  const deskNewsPool = useMemo(() => {
    const seen = new Set<string>();
    const out: NewsStreamItem[] = [];
    const push = (n: NewsStreamItem | null | undefined) => {
      if (!n) return;
      const key = n.id || n.link;
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(n);
    };
    push(newsStreamPayload?.hero);
    for (const h of newsStreamPayload?.flashHeroes ?? []) push(h);
    for (const n of newsStreamPayload?.verified ?? []) push(n);
    for (const n of newsStreamPayload?.stateMedia ?? []) push(n);
    // 편집 데스크가 목록에서 접은 같은 사건 기사 — 교차확인 매체 수에는 넣는다
    for (const n of newsStreamPayload?.folded ?? []) push(n);
    // 시장·거시 뉴스도 같은 풀에 — 속보 판정 교차확인·관련 사진에 쓴다
    for (const entry of marketMacroFeed.items) push(entry.item);
    return out;
  }, [newsStreamPayload, marketMacroFeed.items]);

  /**
   * 3키 트레이더 월의 FLASH 배너 후보 — 지구본이 이미 받은 hero·flashHeroes를 그대로 넘긴다.
   * 노출 판정은 보드 안에서 기존 문턱(shouldOpenBreakingFlash + isMajorBreakingFlashHero)으로 한다.
   */
  const traderBreakingHeroes = useMemo<HeroBreakingItem[]>(
    () =>
      [newsStreamPayload?.hero, ...(newsStreamPayload?.flashHeroes ?? [])].filter(
        (h): h is HeroBreakingItem => Boolean(h),
      ),
    [newsStreamPayload?.hero, newsStreamPayload?.flashHeroes],
  );

  /**
   * 웹 심층 보고 사이드바 — 상단 「심층」 문(`openDeepReport()`)이 연다.
   * 지면은 「실시간 논문」과 「연례보고서」 둘. 사안 심층 대상(anchor)은 2026-12-27 걷어냈다.
   */
  const [deepReportOpen, setDeepReportOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setDeepReportOpen(true);
    window.addEventListener(DEEP_REPORT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(DEEP_REPORT_OPEN_EVENT, onOpen);
  }, []);
  /** 선박·군용기 패널의 "관련 기사" 후보 — RSS + liveuamap 속보 */
  const vesselNewsPool = useMemo<NewsRef[]>(
    () => [
      ...deskNewsPool.map((n) => ({
        id: n.id,
        title: n.title,
        link: n.link,
        source: n.publisher || n.source,
        at: Date.parse(n.pubDate),
      })),
      ...liveuaEvents.map((e) => ({
        id: e.id,
        title: e.title,
        link: e.sourceUrl,
        source: "Liveuamap",
        at: Date.parse(e.publishedAt),
      })),
    ].filter((n) => Number.isFinite(n.at)),
    [deskNewsPool, liveuaEvents],
  );
  const liveDeskShipIds = useMemo(() => new Set(incidentStackItems.map((i) => i.id)), [incidentStackItems]);
  /**
   * 수신함 재열기 버튼의 「새 속보」 수 — 최근 30분에 들어온 사건.
   * 1분마다 무조건 깨우지 않고, 30분 창을 넘기는 가장 이른 시각에만 다시 센다.
   * (초기값 0은 서버 렌더와 맞추기 위한 것이고 마운트 뒤 effect에서 바로 센다.)
   */
  const DESK_FRESH_WINDOW_MS = 30 * 60_000;
  const [deskFreshCount, setDeskFreshCount] = useState(0);
  useEffect(() => {
    let timer: number | null = null;
    const recount = () => {
      const now = Date.now();
      const count = deskItems.filter((item) => now - item.at <= DESK_FRESH_WINDOW_MS).length;
      setDeskFreshCount((prev) => (prev === count ? prev : count));
      const nextExpiry = nextFreshExpiry(deskItems, now, DESK_FRESH_WINDOW_MS);
      if (nextExpiry != null) {
        timer = window.setTimeout(recount, Math.max(1000, nextExpiry - now + 50));
      }
    };
    recount();
    return () => {
      if (timer != null) window.clearTimeout(timer);
    };
  }, [deskItems]);
  /** 체크박스·카테고리 토글 = 유저 의도 → 전장 soft-apply가 덮지 않게 고정 */
  const togglePref = useCallback(
    ((key, value) => {
      pinUserLayers();
      // 자동 경보 훅이 이 변화를 '새 경보'로 오인하지 않게 조작 시각을 남긴다
      markUserLayerToggle();
      return togglePrefRaw(key, value);
    }) as typeof togglePrefRaw,
    [pinUserLayers, togglePrefRaw],
  );
  const toggleCategoryPrefs = useCallback(
    ((updates) => {
      pinUserLayers();
      markUserLayerToggle();
      return toggleCategoryPrefsRaw(updates);
    }) as typeof toggleCategoryPrefsRaw,
    [pinUserLayers, toggleCategoryPrefsRaw],
  );
  /**
   * 「모드 선택」 프리셋(관측 · 전술 · 트레이더 상황판) — 프리셋이 정한 레이어 값만 칩을 누를 때와
   * 같은 길(`togglePref`)로 하나씩 맞춘다. 레이어 상한 자동 강등·유저 의도 고정(pin)이 똑같이 돈다.
   * 이미 그 값인 키는 건드리지 않는다. 고른 모드는 localStorage에 저장하고 주소의 ?mode= 도 맞춘다.
   */
  const applyGlobeModePreset = useCallback(
    (modeId: GlobeModeId) => {
      const patch = globeModePatch(modeId) as unknown as Record<string, boolean>;
      const current = peekDraftPrefs() as unknown as Record<string, unknown>;
      const setPref = togglePref as unknown as (key: keyof LayerPrefs, value: boolean) => void;
      for (const [key, value] of Object.entries(patch)) {
        if (current[key] === value) continue;
        setPref(key as keyof LayerPrefs, value);
      }
      // 관측창은 인텔 다크 지도가 기본 — 지형에서 관측으로 오면 바탕 지도를 인텔로 되돌린다
      const wantBasemap = globeModeBasemap(modeId);
      if (wantBasemap && basemapMode !== wantBasemap) {
        setBasemapMode(wantBasemap);
        savePerfPrefs({ basemapMode: wantBasemap });
      }
      // 마지막 선택 모드 기억 + 주소 ?mode= 동기화(관측이면 지운다)
      setGlobeMode(modeId);
      rememberGlobeMode(modeId);
    },
    [basemapMode, peekDraftPrefs, togglePref],
  );
  /**
   * 「핵심 선행 신호」의 「지구본에서 보기」에 붙인 최소 연동 — GPS 재밍 · 해협 · 훈련 · 전선처럼
   * 신호에 맞는 레이어가 꺼져 있으면 함께 켜고 1줄 토스트로 알린다(`recommendModeForSignal`).
   * 이미 켜져 있거나 켤 레이어가 없는 신호(예측시장 · 거시)는 아무 것도 하지 않는다 — flyTo 동작 그대로.
   */
  const applySignalModeHint = useCallback(
    (input: { kind?: string | null; text?: string | null }) => {
      const rec = recommendModeForSignal(input);
      if (!rec || rec.enable.length === 0) return;
      const missing = missingSignalLayers(peekDraftPrefs(), rec);
      if (missing.length === 0) return;
      const setPref = togglePref as unknown as (key: keyof LayerPrefs, value: boolean) => void;
      for (const key of missing) setPref(key, true);
      pushGlobeModeNotice({ ko: `신호 맞춤 · ${rec.ko}`, en: `Signal match · ${rec.en}` });
    },
    [peekDraftPrefs, togglePref],
  );

  useEffect(() => {
    const perf = loadPerfPrefs();
    /**
     * 생애 첫 방문(저장된 성능 설정 없음)만 기기 신호로 초기값을 가늠한다.
     * 저장된 선호가 있으면(재방문) 그 값이 항상 우선 — 사용자가 되돌리기를
     * 눌렀다면 그 결정을 존중한다. 어느 쪽이든 ~4.2초 뒤 probeFps 실측이
     * 오면 useUltraLiteAutoOffer가 필요시 즉시 교정한다.
     */
    const initialUltraLite = hasStoredPerfPrefs() ? perf.ultraLite : estimateWeakDeviceHint();
    ultraLiteRef.current = initialUltraLite;
    setUltraLite(initialUltraLite);
    setBasemapMode(perf.basemapMode);
    setShowLayerHoverInfo(perf.showLayerHoverInfo);
    if (initialUltraLite) {
      applyLayerPrefs(applyUltraLiteToLayerPrefs(loadLayerPrefs()));
    }
  }, [applyLayerPrefs]);

  /**
   * 첫 화면 — 첫 방문이든 재방문이든 무조건 1번 시장(트레이딩 창)으로 연다(2026-12-30 필성 지시).
   * 주소 `?mode=trader|observe|tactical` 링크로 들어온 경우만 그 모드로 연다. 저장된 마지막 모드와
   * 기기 판정은 보지 않는다. 그 모드의 레이어 프리셋을 한 번 맞추고(저장 + 주소 ?mode= 지움) 연다.
   */
  const initialGlobeModeResolvedRef = useRef(false);
  useEffect(() => {
    if (initialGlobeModeResolvedRef.current) return;
    initialGlobeModeResolvedRef.current = true;
    const resolved = resolveInitialGlobeMode(window.location.search);
    applyGlobeModePreset(resolved.mode);
  }, [applyGlobeModePreset]);

  /**
   * 베이스맵 모드는 하단 「인텔 | 지형」 토글이 정하고 PerfPrefs에 저장된다.
   * viewerMode(지정학·역사·지경학·항적)를 바꿔도 사용자가 고른 모드를 되돌리지 않는다.
   */

  /** 지형(밝은 벡터) 베이스맵이면 라벨·마커 팔레트를 저명도로 뒤집는다 */
  const basemapTone: BasemapTone = basemapMode === "terrain" ? "light" : "dark";

  // 명령형 마커 팩토리는 prop을 못 받으므로 전역 톤 + html[data-basemap-tone]으로 전달
  useEffect(() => {
    setActiveBasemapTone(basemapTone);
  }, [basemapTone]);

  const tonedPathColors = useMemo(() => pathLayerColors(basemapTone), [basemapTone]);
  const tonedInfraColors = useMemo(() => infraColors(basemapTone), [basemapTone]);
  const tonedArmsEmbargoStroke = useMemo(
    () => armsEmbargoStroke(basemapTone),
    [basemapTone],
  );

  /** 장면 딥링크(?scene=1) — 게이트 생략 후 모드·레이어·카메라 적용 */
  const { hasPendingScene } = useSceneDeeplink({
    globeReady,
    isLoading,
    loadError,
    ultraLiteRef,
    layerPrefsLiveRef,
    globeRef,
    applyLayerPrefs,
    selectDomain: (mode, ultraLiteOn) => handleDomainSelect(mode, ultraLiteOn),
    onSceneApplied: (scene: SceneLinkState) => {
      if (scene.asOf) setViewAsOf(scene.asOf);
    },
  });

  /** 장면 링크 버튼 공용 — 현재 카메라·모드·레이어·asOf 스냅샷 */
  const getSceneForShare = useCallback(() => {
    const pov = globeRef.current?.pointOfView();
    if (!pov) return null;
    return {
      mode: viewerMode,
      lat: pov.lat,
      lng: pov.lng,
      altitude: pov.altitude ?? 1.2,
      prefs: layerPrefsLiveRef.current,
      asOf: isHistoricalView ? effectiveAsOf : null,
    };
  }, [viewerMode, isHistoricalView, effectiveAsOf]);

  /** 일일 패널 접기 상태 복원 — 마운트 후 1회 (SSR 하이드레이션 불일치 방지) */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DAILY_RANK_PANEL_KEY);
      // 해운 위험으로 시작하면 「오늘의 GTS」(지정학 긴장 순위)는 접어 둔다 — 왼쪽 절반을 가려 바다 판단을 방해한다.
      // 직접 열어 둔 적이 있으면("1") 그 선택을 따른다. 왼쪽 「오늘의 GTS」 버튼으로 언제든 다시 연다.
      if (saved === "0" || (saved == null && (viewPackages.includes("maritime") || viewPackages.includes("breaking")))) {
        setShowDailyRankPanel(false);
      }
    } catch {
      /* localStorage 차단 환경 — 기본값(열림) 유지 */
    }
    // 마운트 1회 — 첫 화면의 패키지 기준
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleDailyRankPanel = useCallback((next: boolean) => {
    setShowDailyRankPanel(next);
    try {
      localStorage.setItem(DAILY_RANK_PANEL_KEY, next ? "1" : "0");
    } catch {
      /* 저장 실패는 무시 — 이번 세션에만 적용 */
    }
  }, []);

  // 일자 전환 — 등불·주간 게이트 전체 재시작
  useEffect(() => {
    resetForCalendarDay();
    setNewsPerspectives(null);
    setEconomyAttackReaction(null);
    setShowAirRaidCoach(false);
  }, [calendarDayKey, resetForCalendarDay]);

  const handleUltraLiteToggle = useCallback(
    (on: boolean) => {
      if (isCompactUi) return;
      ultraLiteRef.current = on;
      setUltraLite(on);
      savePerfPrefs({ ultraLite: on });
      const base = showLeftPanel ? draftPrefs : layerPrefs;
      const next = layerPrefsForUltraLiteToggle(base, on);
      /**
       * 끌 때는 강제 OFF를 풀지 않고 일반 상한으로만 자르므로 대부분 값이 그대로다.
       * 그대로일 때 applyLayerPrefs를 부르면 applyGeneration까지 올라가 대시보드와 지도가 한 번 더 그려진다.
       */
      if (layerPrefsEqual(next, layerPrefs) && layerPrefsEqual(next, draftPrefs)) return;
      applyLayerPrefs(next);
    },
    [applyLayerPrefs, draftPrefs, isCompactUi, layerPrefs, showLeftPanel],
  );

  /**
   * WebGL 컨텍스트가 죽으면(그래픽 메모리 부족: 내장 GPU에서 레이어가 쌓일 때) 가벼운 모드로 내린다.
   * 저장까지 하므로 다음 접속도 가볍게 열린다. 사용자가 일부러 끈 경우에도 같은 일이 또 일어나면
   * 다시 내려간다 — 죽은 컨텍스트를 같은 무게로 되살리면 다시 죽는다.
   */
  const handleWebglContextLost = useCallback(() => {
    if (ultraLiteRef.current) return;
    handleUltraLiteToggle(true);
  }, [handleUltraLiteToggle]);

  const handleShowLayerHoverInfoToggle = useCallback((on: boolean) => {
    setShowLayerHoverInfo(on);
    savePerfPrefs({ showLayerHoverInfo: on });
  }, []);

  layerPrefsLiveRef.current = layerPrefs;

  /** Compact 진입/해제 — 데스크톱 prefs 스냅샷 분리 */
  useEffect(() => {
    if (isCompactUi) {
      if (!compactWasActiveRef.current) {
        desktopSnapshotRef.current = {
          layers: { ...loadLayerPrefs() },
          ultraLite: loadPerfPrefs().ultraLite,
        };
        compactWasActiveRef.current = true;
        savePerfPrefs({ ultraLite: true });
        ultraLiteRef.current = true;
        setUltraLite(true);
        setShowLeftPanel(false);
        setHoveredPoint(null);
        setHoveredPolygon(null);
        setHoveredPath(null);
        setHoverPointer(null);
        const chip = defaultCompactChipId(viewerMode);
        setCompactChipId(chip);
        const compactPrefs = buildCompactPrefs(viewerMode, chip, layerPrefsLiveRef.current);
        applyLayerPrefs(compactPrefs);
        // 초기 loadLayerPrefs / Ultra-Lite effect와 경합 시 Compact가 이기도록 재적용
        const t = window.setTimeout(() => {
          if (!compactWasActiveRef.current) return;
          ultraLiteRef.current = true;
          applyLayerPrefs(compactPrefs);
        }, 0);
        return () => window.clearTimeout(t);
      }
      return;
    }
    if (!compactWasActiveRef.current) return;
    compactWasActiveRef.current = false;
    const snap = desktopSnapshotRef.current;
    desktopSnapshotRef.current = null;
    if (!snap) return;
    ultraLiteRef.current = snap.ultraLite;
    setUltraLite(snap.ultraLite);
    savePerfPrefs({ ultraLite: snap.ultraLite });
    applyLayerPrefs(snap.layers);
  }, [applyLayerPrefs, isCompactUi, viewerMode]);

  /** Compact 중 모드 전환 시 칩·프리셋 재적용 */
  useEffect(() => {
    if (!isCompactUi || !compactWasActiveRef.current) return;
    const presets = compactPresetsForMode(viewerMode);
    const chip = presets.some((p) => p.id === compactChipId)
      ? compactChipId
      : defaultCompactChipId(viewerMode);
    if (chip !== compactChipId) setCompactChipId(chip);
    ultraLiteRef.current = true;
    setUltraLite(true);
    applyLayerPrefs(buildCompactPrefs(viewerMode, chip, layerPrefsLiveRef.current));
    // chipId intentionally omitted — Compact 중 모드 전환 시에만 재적용
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyLayerPrefs, isCompactUi, viewerMode]);

  const handlePanelDraftPatch = useCallback(
    (patch: Partial<LayerPrefs>) => {
      pinUserLayers();
      panelDraftPatchRef.current = { ...panelDraftPatchRef.current, ...patch };
      let toggledLayer = false;
      for (const [key, value] of Object.entries(patch)) {
        if (typeof value === "boolean") {
          trackLayerToggle(key, value);
          toggledLayer = true;
        }
      }
      // 패널 체크도 '내가 레이어를 바꿨다' — 자동 경보가 이 변화를 신규 경보로 읽지 않게 한다
      if (toggledLayer) markUserLayerToggle();
      // 지도에는 soft 배치로 즉시 반영. 상단 「설정」은 강제 flush·저장 확인용.
      patchLayerPrefsSoft(patch);
      setLayerPanelDirty(true);
    },
    [patchLayerPrefsSoft, pinUserLayers],
  );

  const handlePanelLangDraft = useCallback(
    (lang: LabelLanguage) => {
      panelDraftPatchRef.current = {
        ...panelDraftPatchRef.current,
        labelLanguage: lang,
      };
      patchDraftOnly({ labelLanguage: lang });
      setLayerPanelDirty(true);
    },
    [patchDraftOnly],
  );

  const syncFrozenCategoriesFromPrefs = useCallback((prefs: LayerPrefs) => {
    const base = categorySnapshotRef.current ?? frozenPanelCategories;
    if (!base) return;
    const updated = base.map((category) => ({
      ...category,
      items: category.items.map((item) => {
        const walk = (node: (typeof item)): typeof item => {
          const key = LAYER_ITEM_PREF_KEYS[node.id];
          const nextOptions = node.options?.map(walk);
          const leafChecked =
            key && typeof prefs[key] === "boolean" ? (prefs[key] as boolean) : node.checked;
          if (nextOptions?.length) {
            const anyOn = nextOptions.some((opt) => opt.checked);
            return { ...node, checked: anyOn, options: nextOptions };
          }
          return key ? { ...node, checked: leafChecked } : node;
        };
        return walk(item);
      }),
    }));
    categorySnapshotRef.current = updated;
    setFrozenPanelCategories(updated);
  }, [frozenPanelCategories]);

  const confirmLayerPanelDraft = useCallback(() => {
    deferLayerMapApplyRef.current = false;
    const latest = peekDraftPrefs();
    applyLayerPrefs(latest);
    panelDraftPatchRef.current = {};
    panelOpenSnapshotRef.current = { ...latest };
    syncFrozenCategoriesFromPrefs(latest);
    setLayerPanelDirty(false);
  }, [applyLayerPrefs, peekDraftPrefs, syncFrozenCategoriesFromPrefs]);

  const cancelLayerPanelDraft = useCallback(() => {
    const snap = panelOpenSnapshotRef.current;
    if (snap) {
      deferLayerMapApplyRef.current = false;
      applyLayerPrefs(snap);
      syncFrozenCategoriesFromPrefs(snap);
    } else {
      discardDraftPrefs();
    }
    panelDraftPatchRef.current = {};
    setLayerPanelDirty(false);
    layerPanelSessionRef.current += 1;
    // frozen 카테고리 체크 UI를 커밋 상태로 다시 맞춤
    categorySnapshotRef.current = null;
    setFrozenPanelCategories(null);
  }, [applyLayerPrefs, discardDraftPrefs, syncFrozenCategoriesFromPrefs]);

  const {
    showWarZones,
    showDiplomaticTension,
    showCityLabels,
    showClouds,
    showCelestial,
    showRailGlow,
    showAis,
    showAisMilitary,
    showAisCommercial,
    showDisguisedVessels,
    showShippingLanes,
    showLsibBoundary,
    showStrikeFlash,
    showSubmarineCables,
    showSubmarineTunnels,
    showOilPipelines,
    showGasPipelines,
    showLngTerminals,
    showOilRefineries,
    showDams,
    showSubseaPipelines,
    showGemCoalPlants,
    showGemCoalMines,
    showGemCoalTerminals,
    showGemNuclear,
    showGemSolar,
    showGemWind,
    showGemHydro,
    showGemGeothermal,
    showGemBioenergy,
    showGemOilGasPlants,
    showGemOilGasExtraction,
    showGemIronOre,
    showGemCement,
    showGemSteel,
    showGemChemicals,
    showLogisticsRisk,
    showLogisticsStress,
    showGscpiGauge,
    showCriticalNodes,
    showMilitaryBases,
    showAlliedBlocs: showAlliedBlocsPref,
    showCstoBloc,
    showRokMilitaryBases,
    showJapanMilitaryBases,
    showTaiwanMilitaryBases,
    showPhilippinesMilitaryBases,
    showAustraliaMilitaryBases,
    showEasternNatoMilitaryBases,
    showMissileSilos,
    showStrategicMissileBases,
    showMissileTestSites,
    showMissileSiloFields,
    showResources,
    showNuclearSites,
    showNuclearStockpiles,
    showStrategicNuclearSites,
    showNuclearSubWatch,
    showCrinkBases,
    showStrategicInfra,
    showMajorMilitaryOob,
    showInternetExchanges,
    showRefugeeCamps,
    showUcdpEvents: _showUcdpEventsPref,
    showMilitaryActivity,
    showMilitaryAirCoreOnly,
    showAirTraffic,
    showUsCarriers,
    showSpaceLaunches,
    showReconSatellites,
    showGpsInterference,
    showIntelHotspots,
    showAiDataCenters,
    showEconomicCenters,
    showSanctionsEntities,
    showArmsEmbargo,
    showConflictZones,
    showCyberIncidents,
    showElectionEvents,
    showFirmsFires,
    showUkraineControl: showUkraineControlPref,
    showGdeltWar,
    showGdeltDiplomatic,
    showGdeltAlliance,
    showGdeltProtests,
    showGdeltOceanCompetition,
    showTelegramOsint,
    showTzevaAdom,
    showNewfeedsIranAttacks,
    showUkmtoIncidents,
    showEscalationSignals,
    showNavareaWarnings,
    showMilitaryWarningZones,
    showLaunchHazards,
    showMilitaryExercises,
    showChinaTaiwanIncidents,
    showChinaJapanIncidents,
    showChinaPhilippinesIncidents,
    showUsChinaIncidents,
    showWeeklyShipMoves,
    showReefWatch,
    showNorthKoreaMissileTests,
    showUkraineStrikesOnRussia,
    showConflictEvents,
    showConflictTheaterUkraine,
    showConflictTheaterIran,
    showConflictTheaterYemen,
    showConflictTheaterLebanon,
    showConflictTheaterSyria,
    showConflictTheaterTaiwan,
    showConflictTheaterKorea,
    showConflictTheaterKuril,
    showConflictTheaterBaltic,
    showConflictTheaterBlackSea,
    showConflictTheaterJapan,
    showConflictTheaterCaucasus,
    showConflictTheaterCentralAsia,
    showEuropeDroneIncidents,
    showNeptun,
    showNeptunPreviousTrails,
    showGtaInterventions,
    showEastAsiaAdiz,
    showIslandChains,
    showAxisNetwork,
    showBriTradeConnectivity,
    showStrategicCorridors,
    showAlliedLogisticsCorridors,
    showSanctionsEvasionCorridors,
    showSesChip,
    showUsDfcSupplyChain,
    labelLanguage,
  } = layerPrefs;

  /**
   * 진영색 스위치 — 진영 음영(블록·CRINK 허브/위성국 면)만 끈다.
   * 개별 설정값은 그대로라 다시 켜면 돌아온다.
   *
   * 전선(showUkraineControl)은 진영색과 따로 산다(2026-12-19 사용자 지시).
   * 예전에는 진영색을 끄면 전선·점령 경계까지 같이 사라졌고, 그 상태에서 하단
   * 「전선」 체크박스를 눌러도 켜지지 않았다("진영색 끄면 다 꺼진다").
   * 영토 채우기와 전선 선·경계는 다른 것이므로 스위치를 나눈다.
   */
  const showFactionColors = layerPrefs.showFactionColors !== false;
  /** 진영 모드 — ① 서방/반서방(대항 구도) / ② 스윙 및 브릭스(실리·줄타기 한 묶음). 두 모드는 배타적이다 */
  const factionMode: FactionMode = parseFactionMode(layerPrefs.factionMode);
  const showAlliedBlocs = showAlliedBlocsPref && showFactionColors && factionMode === "west";
  const showSwingBlocs = showFactionColors && factionMode === "swing";
  const showUkraineControl = showUkraineControlPref;
  // 전선(VIINA)을 켜면 최근 72시간 사건 점도 같이 찍는다. 같은 VIINA 스위치를 쓴다.
  const {
    geojson: viinaEventDotsData,
    latestDay: viinaLatestDay,
    windowDays: viinaWindowDays,
  } = useViinaEventDots(showUkraineControl && globeReady);
  const viinaHasDots = viinaEventDotsData.features.length > 0;
  useEffect(() => {
    setViinaReplayAvailability(viinaHasDots, viinaLatestDay, viinaWindowDays);
  }, [viinaHasDots, viinaLatestDay, viinaWindowDays]);

  /** 올리기 직전 반증 탐색용 — RSS·LiveUA 텍스트. 없으면 게이트가 queried:false */
  const intelDisconfirmCorpus = useMemo(
    () => [
      ...candidatesFromNewsLike([
        ...(newsStreamPayload?.hero ? [newsStreamPayload.hero] : []),
        ...(newsStreamPayload?.flashHeroes ?? []),
        ...(newsStreamPayload?.verified ?? []),
        ...(newsStreamPayload?.stateMedia ?? []),
      ]),
      ...candidatesFromNewsLike(
        liveuaEvents.map((e) => ({
          id: e.id,
          title: e.title,
          titleKo: e.titleKo,
          summary: e.body,
          publishedAt: e.publishedAt,
        })),
      ),
    ],
    [
      liveuaEvents,
      newsStreamPayload?.flashHeroes,
      newsStreamPayload?.hero,
      newsStreamPayload?.stateMedia,
      newsStreamPayload?.verified,
    ],
  );

  const {
    breakingFlash,
    breakingFlashGate,
    dismissBreakingFlash,
    clearBreakingFlash: clearBreakingFlashFromHook,
  } = useBreakingFlashController({
    mobileBlocked: mobileFlashBlocked,
    entryGate,
    showModePicker,
    showPurposeJobGate,
    langChoiceDone,
    deepDiveSession,
    isEconomyViewer,
    theaterSitrepRegion,
    liveuaParchmentIndex,
    dailyLampSettled,
    weeklyRecapSettled,
    periodicBriefing,
    airRaidBriefing,
    exerciseBriefing,
    weeklyExpanded,
    newsStreamPayload,
    intelDisconfirmCorpus,
    peaceScienceFlashDomain,
    labelLanguage,
  });
  clearBreakingFlashRef.current = clearBreakingFlashFromHook;

  /**
   * 공식 원문·군사 하드 급보 A4 자동 팝업 — 데스크톱 지구본 화면 전용(모바일 0%).
   * 다른 양피지·게이트·심층 보고가 떠 있으면 미루고, 한 번에 한 건씩만 연다.
   */
  const officialA4AutoPopup = useOfficialA4AutoPopup({
    suspended:
      landingCurtainActive ||
      entryGate !== null ||
      showModePicker ||
      showPurposeJobGate ||
      !langChoiceDone ||
      !dailyLampSettled ||
      !weeklyRecapSettled ||
      issueUiPausedForLamp ||
      intelSheetOpen ||
      Boolean(deepDiveSession) ||
      Boolean(theaterSitrepRegion) ||
      Boolean(periodicBriefing) ||
      Boolean(airRaidBriefing) ||
      Boolean(exerciseBriefing) ||
      Boolean(breakingFlash) ||
      Boolean(chokepointStressBriefing) ||
      Boolean(uxGuideBrief) ||
      Boolean(hubBriefOpen) ||
      weeklyExpanded,
    mobileBlocked: mobileFlashBlocked,
    isPhoneUi,
    onboardingActive: showPurposeJobGate,
  });
  const officialA4PopupRecord = officialA4AutoPopup.record;

  /**
   * 걸프·사우디·이라크 등 이란 외 지역의 공습 소식 — NewFeeds 전체 공격 분류를 10분마다 읽는다.
   * (이란 관련만 보는 "중동 공격 소식" 레이어와 별개로, 불꽃 표시용으로 필터 없이 받는다.)
   */
  const [nfStrikeRaw, setNfStrikeRaw] = useState<NewfeedsAttackPoint[]>(() => emptyArray());
  useEffect(() => {
    let alive = true;
    const pull = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetch("/api/newfeeds-attacks?iran=0", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ attacks?: NewfeedsAttackPoint[] }>) : null))
        .then((p) => {
          if (!alive || !p || !Array.isArray(p.attacks)) return;
          const next = reuseEmpty(p.attacks);
          setNfStrikeRaw((prev) => (sameContent(prev, next) ? prev : next));
        })
        .catch(() => undefined);
    };
    void pull();
    // 최신성: NewFeeds 스냅샷은 서버 크론(5분)이 갱신하므로 화면은 3분마다 읽는다
    const stop = visibleInterval(pull, 3 * 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  /** MapLibre 공습 불꽃 — 지구 전역의 드론·미사일·유도폭탄 타격(우크라·러시아·흑해·걸프·중동…)을 한 지도에 */
  const liveuaStrikesMapData = useMemo(
    () =>
      showUkraineControl
        ? mergeStrikeFlames([
            // 우선순위: liveuamap → NewFeeds → RSS (같은 사건은 앞쪽만)
            flamesFromLiveua(liveuaEvents, labelLanguage === "ko"),
            flamesFromNewfeeds(nfStrikeRaw),
            flamesFromUkmto(ukmtoIncidents),
            flamesFromNews(
              [
                ...(newsStreamPayload?.hero ? [newsStreamPayload.hero] : []),
                ...(newsStreamPayload?.flashHeroes ?? []),
                ...(newsStreamPayload?.verified ?? []),
                ...(newsStreamPayload?.stateMedia ?? []),
              ],
              labelLanguage === "ko",
            ),
          ]).map((f) => {
            // 같은 사건을 다룬 독립 매체 수로 확인 상태를 단다 — 속보 데스크와 같은 판정
            const withVerdict = { ...f, verdict: strikeFlameVerdict(f, deskNewsPool, ukmtoIncidents) };
            // 항구·정유소·터미널을 맞힌 불꽃 — 지도 라벨·양피지에 시설명을 붙인다 (랜딩 「불꽃」 약속)
            return f.facility
              ? { ...withVerdict, facilityLabel: strikeFacilityLabel(f.facility, labelLanguage === "en" ? "en" : "ko") }
              : withVerdict;
          })
        : [],
    [deskNewsPool, labelLanguage, liveuaEvents, newsStreamPayload, nfStrikeRaw, showUkraineControl, ukmtoIncidents],
  );

  useEffect(() => {
    if (!macroBriefingOpen) return;
    if (periodicBriefing || weeklyExpanded) return;
    let cancelled = false;
    setMacroBriefingLoading(true);
    setMacroBriefingError(null);
    const lang = labelLanguage === "en" ? "en" : "ko";
    void fetch(`/api/macro-briefing?domain=${macroBriefingDomain}&lang=${lang}`)
      .then(async (res) => {
        const json = (await res.json()) as MacroBriefingPayload;
        if (cancelled) return;
        if (json.error && (!json.topics || json.topics.length === 0)) {
          setMacroBriefingError(json.error);
        } else {
          setMacroBriefingError(null);
        }
        setMacroBriefingPayload(json);
      })
      .catch(() => {
        if (!cancelled) {
          setMacroBriefingError(
            labelLanguage === "en"
              ? "Failed to load macro briefing"
              : "거시 요약본을 불러오지 못했습니다",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setMacroBriefingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    macroBriefingOpen,
    macroBriefingDomain,
    labelLanguage,
    periodicBriefing,
    weeklyExpanded,
  ]);

  const handleMacroStepActivate = useCallback(
    (step: MacroStep) => {
      const cam = step.camera;
      if (cam) {
        globeRef.current?.pointOfView(
          { lat: cam.lat, lng: cam.lng, altitude: cam.altitude },
          1100,
        );
      }
      const hints = cam?.layerHints ?? [];
      if (hints.includes("conflictEvents")) {
        togglePref("showConflictEvents", true);
      }
      if (hints.includes("gdelt")) {
        togglePref("showGdeltWar", true);
        togglePref("showGdeltDiplomatic", true);
      }
    },
    [togglePref],
  );

  /** 오늘의 투어 장면 — 분쟁 상위 5곳 (시작 시점 데이터로 고정) */
  const tourScenes = useMemo(
    () => buildDailyTourScenes(data.disputes ?? [], labelLanguage),
    [data.disputes, labelLanguage],
  );

  const refreshUkraineControl = useCallback(async () => {
    if (ukraineFetchStartedRef.current) return;
    ukraineFetchStartedRef.current = true;
    setUkraineControlStatus("loading");

    const applyPayload = (payload: UkraineControlData) => {
      setUkraineControl(payload.features ?? []);
      setUkraineControlOverview(payload.overviewFeatures ?? []);
      setUkraineControlDate(payload.controlDate ?? null);
      setUkraineRuCellCount(payload.ruCellCount ?? 0);
      ukraineSettlementsSourceRef.current = payload.settlements ?? [];
      setUkraineControlStatus("ok");
    };

    try {
      const cached = readUkraineControlCache();
      if (cached?.features?.length) {
        applyPayload(cached);
        return;
      }

      const payload = await prefetchUkraineControl();
      if (payload?.features?.length) {
        applyPayload(payload);
        return;
      }

      throw new Error("viina-render empty");
    } catch {
      ukraineFetchStartedRef.current = false;
      setUkraineControlStatus("error");
    }
  }, []);

  const setShowUkraineControl = (v: boolean) => {
    if (!v) {
      setUkraineFrontLegendEngaged(false);
      if (
        !historyStoryLockedRef.current &&
        (regionNavSelection?.id === "ukraine" ||
          regionNavSelection?.id.startsWith("ukraine-"))
      ) {
      setRegionNavSelection(null);
      }
      togglePref("showUkraineControl", v);
      return;
    }
    if (historyStoryLockedRef.current) return;
    // 전선 폴리곤만 — 전장 내비·VIINA Intel 탭과 분리 (NEPTUN 토글과 동일 패턴)
    setUkraineFrontLegendEngaged(true);
    ukraineZoomPendingRef.current = true;
    immediateUntilRef.current = Date.now() + 1800;
    togglePref("showUkraineControl", true);
  };
  const showAnyDisputeOverlay = anyDisputeOverlay({ showWarZones, showDiplomaticTension });

  const setShowWarZones = (v: boolean) => {
    if (v) setShowDisputeLegendPanel(true);
    else if (!showDiplomaticTension) {
      setShowDisputeLegendPanel(false);
      setShowLocalAlertPanel(false);
    }
    togglePref("showWarZones", v);
  };
  const setShowDiplomaticTension = (v: boolean) => {
    if (v) setShowDisputeLegendPanel(true);
    else if (!showWarZones) {
      setShowDisputeLegendPanel(false);
      setShowLocalAlertPanel(false);
    }
    togglePref("showDiplomaticTension", v);
  };
  const setShowCityLabels = useCallback((v: boolean) => togglePref("showCityLabels", v), [togglePref]);
  /** 구름 — 배경 분위기 레이어, 다른 토글을 건드리지 않는다 */
  const setShowClouds = (v: boolean) => togglePref("showClouds", v);
  const setShowCelestial = (v: boolean) => togglePref("showCelestial", v);
  const setShowRailGlow = (v: boolean) => togglePref("showRailGlow", v);
  /** AIS/ADS-B — 모드 점프 없이 prefs만 */
  const setShowAis = (v: boolean) => {
    togglePref("showAis", v);
  };
  const setShowDisguisedVessels = (v: boolean) => {
    togglePref("showDisguisedVessels", v);
  };
  const setShowShippingLanes = (v: boolean) => togglePref("showShippingLanes", v);
  const setShowLsibBoundary = (v: boolean) => togglePref("showLsibBoundary", v);
  /** 밤 경계·야경 — 배경 조명 레이어, 다른 토글을 건드리지 않는다 */
  const setShowStrikeFlash = (v: boolean) => togglePref("showStrikeFlash", v);
  const setShowSubmarineCables = (v: boolean) => togglePref("showSubmarineCables", v);
  const setShowSubmarineTunnels = (v: boolean) => togglePref("showSubmarineTunnels", v);
  const setShowOilPipelines = (v: boolean) => togglePref("showOilPipelines", v);
  const setShowGasPipelines = (v: boolean) => togglePref("showGasPipelines", v);
  const setShowLngTerminals = (v: boolean) => togglePref("showLngTerminals", v);
  const setShowSubseaPipelines = (v: boolean) => togglePref("showSubseaPipelines", v);
  const setShowLogisticsRisk = (v: boolean) => togglePref("showLogisticsRisk", v);
  const setShowLogisticsStress = (v: boolean) => togglePref("showLogisticsStress", v);
  const setShowGscpiGauge = (v: boolean) => togglePref("showGscpiGauge", v);
  const setShowCriticalNodes = (v: boolean) => togglePref("showCriticalNodes", v);
  const setShowMilitaryBases = (v: boolean) => togglePref("showMilitaryBases", v);
  const setShowAlliedBlocs = (v: boolean) => togglePref("showAlliedBlocs", v);
  const setShowFactionColors = (v: boolean) => togglePref("showFactionColors", v);
  const setFactionMode = useCallback((mode: FactionMode) => togglePref("factionMode", mode), [togglePref]);
  const setShowCstoBloc = (v: boolean) => togglePref("showCstoBloc", v);
  const setShowRokMilitaryBases = (v: boolean) => togglePref("showRokMilitaryBases", v);
  const setShowJapanMilitaryBases = (v: boolean) => togglePref("showJapanMilitaryBases", v);
  const setShowTaiwanMilitaryBases = (v: boolean) => togglePref("showTaiwanMilitaryBases", v);
  const setShowPhilippinesMilitaryBases = (v: boolean) =>
    togglePref("showPhilippinesMilitaryBases", v);
  const setShowAustraliaMilitaryBases = (v: boolean) =>
    togglePref("showAustraliaMilitaryBases", v);
  const setShowEasternNatoMilitaryBases = (v: boolean) =>
    togglePref("showEasternNatoMilitaryBases", v);
  const setShowMissileSilos = (v: boolean) => togglePref("showMissileSilos", v);
  const setShowStrategicMissileBases = (v: boolean) =>
    togglePref("showStrategicMissileBases", v);
  const setShowMissileTestSites = (v: boolean) => togglePref("showMissileTestSites", v);
  const setShowMissileSiloFields = (v: boolean) => togglePref("showMissileSiloFields", v);
  const setShowResources = (v: boolean) => togglePref("showResources", v);
  const setShowNuclearSites = (v: boolean) => togglePref("showNuclearSites", v);
  const setShowNuclearStockpiles = (v: boolean) => togglePref("showNuclearStockpiles", v);
  const setShowStrategicNuclearSites = (v: boolean) =>
    togglePref("showStrategicNuclearSites", v);
  const setShowNuclearSubWatch = (v: boolean) => togglePref("showNuclearSubWatch", v);
  const setShowCrinkBases = (v: boolean) => togglePref("showCrinkBases", v);
  const setShowStrategicInfra = (v: boolean) => togglePref("showStrategicInfra", v);
  const setShowMajorMilitaryOob = (v: boolean) => {
    togglePref("showMajorMilitaryOob", v);
    if (!v) setOobSelection(null);
  };
  const setShowInternetExchanges = (v: boolean) => togglePref("showInternetExchanges", v);
  const setShowRefugeeCamps = (v: boolean) => togglePref("showRefugeeCamps", v);
  /** UCDP 레이어 제거 — 토글·로드 모두 무시 */
  const showUcdpEvents = false;
  void _showUcdpEventsPref;
  const setShowUcdpEvents: (value: boolean) => void = () =>
    togglePref("showUcdpEvents", false);
  const setShowMilitaryActivity = (v: boolean) => {
    togglePref("showMilitaryActivity", v);
  };
  const setShowMilitaryAirCoreOnly = (v: boolean) => {
    togglePref("showMilitaryAirCoreOnly", v);
  };
  const setShowAirTraffic = (v: boolean) => {
    togglePref("showAirTraffic", v);
  };
  const setShowUsCarriers = useCallback((v: boolean) => togglePref("showUsCarriers", v), [togglePref]);
  const setShowWeeklyShipMoves = (v: boolean) => togglePref("showWeeklyShipMoves", v);
  const setShowReefWatch = (v: boolean) => togglePref("showReefWatch", v);
  const setShowSpaceLaunches = (v: boolean) => togglePref("showSpaceLaunches", v);
  const setShowReconSatellites = (v: boolean) => togglePref("showReconSatellites", v);
  const setShowGpsInterference = useCallback((v: boolean) => togglePref("showGpsInterference", v), [togglePref]);
  const setShowIntelHotspots = (v: boolean) => togglePref("showIntelHotspots", v);
  const setShowAiDataCenters = (v: boolean) => togglePref("showAiDataCenters", v);
  const setShowEconomicCenters = (v: boolean) => togglePref("showEconomicCenters", v);
  const setShowSanctionsEntities = (v: boolean) => togglePref("showSanctionsEntities", v);
  const setShowArmsEmbargo = (v: boolean) => togglePref("showArmsEmbargo", v);
  const setShowConflictZones = (v: boolean) => togglePref("showConflictZones", v);
  const setShowCyberIncidents = (v: boolean) => togglePref("showCyberIncidents", v);
  const setShowElectionEvents = (v: boolean) => togglePref("showElectionEvents", v);
  const setShowFirmsFires = (v: boolean) => togglePref("showFirmsFires", v);
  const setShowGdeltWar = (v: boolean) => togglePref("showGdeltWar", v);
  const setShowGdeltDiplomatic = (v: boolean) => togglePref("showGdeltDiplomatic", v);
  const setShowGdeltAlliance = (v: boolean) => togglePref("showGdeltAlliance", v);
  const setShowGdeltProtests = (v: boolean) => togglePref("showGdeltProtests", v);
  const setShowGdeltOceanCompetition = (v: boolean) =>
    togglePref("showGdeltOceanCompetition", v);
  const setShowTelegramOsint = (v: boolean) => togglePref("showTelegramOsint", v);
  const closeTelegramOsintLayer = useCallback(() => {
    togglePref("showTelegramOsint", false);
  }, [togglePref]);
  const setShowTzevaAdom = (v: boolean) => togglePref("showTzevaAdom", v);
  const setShowNewfeedsIranAttacks = (v: boolean) => togglePref("showNewfeedsIranAttacks", v);
  const setShowUkmtoIncidents = (v: boolean) => togglePref("showUkmtoIncidents", v);
  const setShowEscalationSignals = (v: boolean) => togglePref("showEscalationSignals", v);
  const setShowNavareaWarnings = (v: boolean) => togglePref("showNavareaWarnings", v);
  const setShowMilitaryWarningZones = (v: boolean) => togglePref("showMilitaryWarningZones", v);
  const setShowLaunchHazards = (v: boolean) => togglePref("showLaunchHazards", v);
  const setShowMilitaryExercises = (v: boolean) => togglePref("showMilitaryExercises", v);
  const setShowChinaTaiwanIncidents = (v: boolean) => togglePref("showChinaTaiwanIncidents", v);
  const setShowChinaJapanIncidents = (v: boolean) => togglePref("showChinaJapanIncidents", v);
  const setShowChinaPhilippinesIncidents = (v: boolean) =>
    togglePref("showChinaPhilippinesIncidents", v);
  const setShowUsChinaIncidents = (v: boolean) => togglePref("showUsChinaIncidents", v);
  const setShowNorthKoreaMissileTests = (v: boolean) =>
    togglePref("showNorthKoreaMissileTests", v);
  const setShowUkraineStrikesOnRussia = (v: boolean) => {
    if (v) {
      if (historyStoryLockedRef.current) return;
      toggleCategoryPrefs(UKRAINE_LIVE_COMPANIONS);
      return;
    }
    togglePref("showUkraineStrikesOnRussia", false);
  };
  const setShowConflictEvents = (v: boolean) => togglePref("showConflictEvents", v);
  const setConflictTheater = (theater: ConflictTheater, v: boolean) => {
    togglePref(CONFLICT_THEATER_PREF_KEY[theater], v);
  };
  const setShowEuropeDroneIncidents = (v: boolean) =>
    togglePref("showEuropeDroneIncidents", v);

  const setShowNeptun = (v: boolean) => {
    if (v) {
      if (historyStoryLockedRef.current) return;
      neptunZoomPendingRef.current = true;
      immediateUntilRef.current = Date.now() + 1500;
      setRegionNavSelection(null);
      setSelected(null);
      // 공습·드론 궤적 + 타격 화염 (전선 제외)
      toggleCategoryPrefs(UKRAINE_LIVE_COMPANIONS);
      return;
    }
    toggleCategoryPrefs({
      showNeptun: false,
      showNeptunPreviousTrails: false,
    });
  };
  const setShowEastAsiaAdiz = (v: boolean) => togglePref("showEastAsiaAdiz", v);
  const setShowIslandChains = (v: boolean) => togglePref("showIslandChains", v);
  const setShowAxisNetwork = (v: boolean) => togglePref("showAxisNetwork", v);
  const setShowBriTradeConnectivity = useCallback((v: boolean) => togglePref("showBriTradeConnectivity", v), [togglePref]);
  const setShowGtaInterventions = (v: boolean) => togglePref("showGtaInterventions", v);
  const setShowStrategicCorridors = (v: boolean) => togglePref("showStrategicCorridors", v);
  const setShowAlliedLogisticsCorridors = (v: boolean) =>
    togglePref("showAlliedLogisticsCorridors", v);
  const setShowSanctionsEvasionCorridors = (v: boolean) =>
    togglePref("showSanctionsEvasionCorridors", v);
  const setShowSesChip = (v: boolean) => togglePref("showSesChip", v);
  const setShowUsDfcSupplyChain = useCallback((v: boolean) => togglePref("showUsDfcSupplyChain", v), [togglePref]);

  const showGdeltLayers =
    viewerChromePreset.fetchGdelt &&
    (showGdeltWar ||
      showGdeltDiplomatic ||
      showGdeltAlliance ||
      showGdeltProtests ||
      showGdeltOceanCompetition);
  /** 대치·미사일 네온은 속보 GDELT가 있어야 점등 — 해당 레이어만 켜도 피드 유지 */
  const fetchGdeltForNeonIncidents =
    showChinaTaiwanIncidents ||
    showChinaJapanIncidents ||
    showChinaPhilippinesIncidents ||
    showUsChinaIncidents ||
    showNorthKoreaMissileTests;
  const shouldFetchGdeltFeed =
    viewerChromePreset.fetchGdelt && (showGdeltLayers || fetchGdeltForNeonIncidents);
  const setLabelLanguage = useCallback((v: LabelLanguage) => togglePref("labelLanguage", v), [togglePref]);
  const confirmLabelLanguage = useCallback(
    (lang: LabelLanguage) => {
      togglePref("labelLanguage", lang);
      markLangChoiceDone();
      markWelcomeGateDone();
      markSourcesGateDone();
      setLangChoiceDone(true);
      setEntryGate(null);
      pendingQuietOverviewRef.current = true;
      quietOverviewAppliedRef.current = false;
    },
    [togglePref],
  );

  useEffect(() => {
    const apply = (lang: LabelLanguage) => {
      if (layerPrefsLiveRef.current.labelLanguage !== lang) {
        confirmLabelLanguage(lang);
        return;
      }
      setLangChoiceDone(true);
      if (!readPurposeJobDone()) {
        pendingQuietOverviewRef.current = true;
        quietOverviewAppliedRef.current = false;
      }
    };
    const onLandingLang = (event: Event) => {
      const lang = (event as CustomEvent<LabelLanguage>).detail;
      if (lang === "ko" || lang === "en") apply(lang);
    };
    window.addEventListener(LANDING_LANG_EVENT, onLandingLang);
    const pending = readLandingLanguageChoice();
    if (pending) apply(pending);
    return () => window.removeEventListener(LANDING_LANG_EVENT, onLandingLang);
  }, [confirmLabelLanguage]);

  const [regionNavSelection, setRegionNavSelection] = useState<NavSelection | null>(null);
  const [selectedAxisLink, setSelectedAxisLink] = useState<SelectedAxisLink | null>(null);
  const [selectedCorridor, setSelectedCorridor] = useState<SelectedCorridor | null>(null);
  const [armsHighlightPair, setArmsHighlightPair] = useState<{ a: string; b: string } | null>(
    null,
  );
  const [livingTaiwanOpen, setLivingTaiwanOpen] = useState(false);
  const hubBriefTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ukraineFrontLegendEngaged, setUkraineFrontLegendEngaged] = useState(false);
  /** 경제 모드에선 지정학 범례(우크라 전선·분쟁 빗금) 상태를 항상 끈다 — 스위치 잔상 방지 */
  useEffect(() => {
    if (!isEconomyViewer) return;
    setUkraineFrontLegendEngaged(false);
    setShowDisputeLegendPanel(false);
  }, [isEconomyViewer]);
  const [econNavSelection, setEconNavSelection] = useState<NavSelection | null>(null);
  const [econInsightBrief, setEconInsightBrief] = useState<EconInsightBrief | null>(null);
  const [econInsightCompact, setEconInsightCompact] = useState(false);
  const [econNewsPanelReveal, setEconNewsPanelReveal] = useState(false);
  const econInsightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [theaterSidebarTab, setTheaterSidebarTab] = useState<TheaterSidebarTab>("insight");
  const [regimeSelectedEpisodeId, setRegimeSelectedEpisodeId] = useState<string | null>(null);
  const [frictionActiveStageId, setFrictionActiveStageId] = useState<string | null>(null);
  const frictionEpisodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyImmersionRef = useRef(false);
  /** 분쟁사(regime) 창 안 — 나가기 버튼 전엔 regionNav/모드/줌아웃 탈출 금지 */
  const historyStoryLockedRef = useRef(false);
  /** 양피지 이후 실시간 중계 — 레이어 스냅샷 복원용 */
  const [liveBriefingSession, setLiveBriefingSession] = useState<LiveBriefingSession | null>(null);

  const activeHubId = regionNavSelection?.hubId ?? null;
  const hubFocusMode = regionNavSelection?.focusMode ?? null;
  /** 역사 창 — 목록과 에피소드 모두 나가기 전까지 잠금 */
  const historyImmersionActive = hubFocusMode === "regime";
  const showShipMovesLayer = false;
  /** 목록·에피소드 공통 — 나가기 전까지 잠금 */
  const historyStoryLocked = historyImmersionActive;
  /** 에피소드 스토리 중 — 카메라 회전 제한 */
  const historyEpisodeActive = Boolean(
    historyImmersionActive && (regimeSelectedEpisodeId || frictionEpisodeBrief),
  );
  historyImmersionRef.current = historyImmersionActive;
  historyStoryLockedRef.current = historyStoryLocked;

  const archiveCeiling =
    historyImmersionActive && historyEntryAlt != null
      ? Math.min(HISTORY_IMMERSION_MAX_ALTITUDE, historyEntryAlt + 0.12)
      : null;
  const focusCeilingAltitude = incidentSpace?.ceilingAltitude ?? archiveCeiling;
  focusAltitudeCeilingRef.current = focusCeilingAltitude;

  const {
    layerCenterRef,
    layerAltitudeRef,
    layerLodTierRef,
    isCameraMovingRef,
    viewState,
    filterCenter,
    setFilterCenter,
    layerAltitude,
    setLayerAltitude,
    isCameraMoving,
    configureGlobe,
    flyTo,
    interruptFlySnap,
    computeRegionFitAltitude,
    flyToBounds,
  } = useGlobeCamera({
    globeRef,
    size,
    globeReady,
    setGlobeReady,
    historyImmersionRef,
    focusAltitudeCeilingRef,
    focusCeilingAltitude,
    onCloseLookRef,
    historyImmersionActive,
    historyEpisodeActive,
  });

  /**
   * 「먼저 날아간 뒤 → 창이 촥」 — 카드를 누르면 지도가 그 좌표로 짧게 날아가 착지하고,
   * 착지한 자리에 타겟 펄스를 두른 뒤 창을 연다.
   * 좌표가 없거나 지구본이 없는 화면(폰의 목록 탭 등), 모션 줄이기 설정에서는 기존처럼 즉시 연다.
   * 폰은 지도가 화면 뒤에 숨어 있어 연기를 볼 자리가 없으니 바로 연다.
   */
  const { flyThenOpen } = useFlyThenOpen({
    globeRef,
    globeReady: globeReady && !isPhoneUi,
    flyTo,
  });

  /**
   * 옆으로 연 사건 파일이 닫히면 지도 여백을 거둔다 — 사건 자리가 화면 가운데로 부드럽게 돌아온다.
   * 창(LiveFlashDesk)이 사라질 때 저장소가 이 손을 부른다. 지도를 아는 쪽이 여기라 여기서 건다.
   */
  useEffect(() => {
    setDossierSideReleaser(() => {
      const map = globeRef.current?.getMapLibreMap?.();
      if (!map) return;
      map.easeTo({
        padding: NO_CAMERA_PADDING,
        duration: prefersReducedMotion() ? 0 : DOSSIER_SIDE.releaseMs,
      });
    });
    return () => setDossierSideReleaser(null);
  }, [globeRef]);

  /**
   * 지도 카드(에너지 시설 이상 · 5대양 해양활동 · 인터넷 차단 · BGP 경보)의 상세 창.
   * 카드를 누르면 창을 바로 띄우지 않는다 — 지도가 그 좌표로 먼저 날아가 착지하고
   * 타겟 펄스를 두른 뒤 창이 열린다(flyThenOpen). 좌표가 없는 항목은 바로 열린다.
   */
  const [mapCardDetail, setMapCardDetail] = useState<MapCardDetail | null>(null);
  const openMapCardDetail = useCallback(
    (detail: MapCardDetail) => {
      flyThenOpen({
        coords: { lat: detail.lat, lng: detail.lng },
        altitude: 0.6,
        open: () => setMapCardDetail(detail),
      });
    },
    [flyThenOpen],
  );

  /**
   * 소개 막에서 고른 자리로 카메라를 옮긴다 — 「카드/길목을 눌렀는데 왜 안 날아가냐」 (2026-12-15).
   * 막은 이 컴포넌트의 형제라 flyTo를 못 부르므로, 막이 좌표만 우편함에 남기고 여기서 받아 쓴다.
   * 부팅 중에 눌렀으면 준비되는 순간 날아간다(요청을 버리지 않는다).
   */
  useGlobeFlightRequest({
    globeReady: globeReady && !isPhoneUi,
    fly: (lat, lng, altitude) => flyTo(lat, lng, altitude, prefersReducedMotion() ? 0 : 1400),
  });

  /**
   * 창을 닫은 뒤 「전체 지구본 보기」 — 카메라는 그 자리에 두고 돌아갈 길만 남긴다.
   * 방금 본 지역의 마커·지형을 이어서 보려는 사람에게 지구 전체로 튕기는 건 읽던 자리를 빼앗는 일이다.
   * 그래서 닫을 때는 아무것도 옮기지 않고, 줌인 상태에서 닫았을 때만 작은 단추를 띄운다.
   * 지구 전체로 물러나거나 사건 파일을 다시 열면 단추는 사라진다.
   */
  const [globeResetOffer, setGlobeResetOffer] = useState(false);
  const homeOrbit = useMemo(() => entryOrbitCamera(size), [size]);

  useEffect(() => {
    // 지구 전체까지 물러나면 권유는 끝 — 다시 들어와도 단추가 저절로 살아나지 않게 지운다
    if (!shouldOfferGlobeReset(viewState.altitude, homeOrbit.altitude)) setGlobeResetOffer(false);
  }, [homeOrbit.altitude, viewState.altitude]);

  /** 사건 파일을 닫을 때 — 접는 소리 + (줌인 상태였으면) 전체 지구본 단추 */
  const offerGlobeResetAfterClose = useCallback(() => {
    emitParchmentCloseSound();
    if (!isPhoneUi && shouldOfferGlobeReset(viewState.altitude, homeOrbit.altitude)) {
      setGlobeResetOffer(true);
    }
  }, [homeOrbit.altitude, isPhoneUi, viewState.altitude]);

  /** 전체 지구본으로 부드럽게 복귀 — 모션 줄이기 설정에서는 즉시 */
  const resetGlobeView = useCallback(() => {
    setGlobeResetOffer(false);
    flyTo(homeOrbit.lat, homeOrbit.lng, homeOrbit.altitude, prefersReducedMotion() ? 0 : GLOBE_RESET_VIEW.flyMs, {
      pitch: homeOrbit.pitch,
      bearing: 0,
    });
  }, [flyTo, homeOrbit]);

  /**
   * 터미널 손맛 단축키 — `R` 전 세계 기본 뷰 복귀 · `Space` 사건의 전야 72시간 재생/일시정지.
   * 입력 중·수식키 조합·키 반복·열린 모달이 있으면 듣지 않는다(`globeTactileKeys.ts`).
   * Space는 스크러버에 "뒤집어 달라"만 보낸다(재생 상태는 스크러버가 가진다).
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const shortcut = globeTactileShortcutFromEvent(event, event.target, document.activeElement);
      if (!shortcut) return;
      if (isLandingCurtainActive()) return;
      // 열린 모달(포커스 트랩이 있는 dialog)이 있으면 Space·R을 가로채지 않는다
      if (document.querySelector('[role="dialog"][aria-modal]')) return;
      event.preventDefault();
      if (shortcut === "reset-view") {
        resetGlobeView();
      } else {
        requestReplayPlayToggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resetGlobeView]);

  /**
   * 주제 프리셋 칩 — 그 주제에 맞는 레이어만 한 번에 켜고 카메라를 옮긴다.
   * 체크박스 draft 를 거치지 않고 커밋 경로(confirmLayerPanelDraft)와 같은 상태 정리를 한다.
   */
  const handleApplyScenarioPreset = useCallback(
    (id: ScenarioPresetId) => {
      const preset = findScenarioPreset(id);
      if (!preset) return;
      const next = buildScenarioPrefs(preset, layerPrefsLiveRef.current, ultraLiteRef.current);
      deferLayerMapApplyRef.current = false;
      applyLayerPrefs(next);
      panelDraftPatchRef.current = {};
      panelOpenSnapshotRef.current = { ...next };
      syncFrozenCategoriesFromPrefs(next);
      setLayerPanelDirty(false);
      flyTo(preset.camera.lat, preset.camera.lng, preset.camera.altitude, 1200);
    },
    [applyLayerPrefs, flyTo, syncFrozenCategoriesFromPrefs],
  );

  const {
    leaveIncidentSpace,
    unifiedFlyTo,
    revealIncidentEnergyPipelines,
    switchToObserveAndFly,
  } = useFocusedSpaceNavigation({
    viewState,
    labelLanguage,
    flyTo,
    incidentSpaceRef,
    setIncidentSpace,
    focusAltitudeCeilingRef,
    onCloseLookRef,
    historyStoryLockedRef,
    historyRoomTargetRef,
    layerPrefsLiveRef,
    pipelineRevealSnapRef,
    pipelineRevealTimerRef,
    patchLayerPrefsSoft,
    setFocusedLiveuaId,
    setSelected,
    watchGradePrevRef,
    setDeskFocus,
    setPromotingItemId,
  });

  // 상황실 전쟁 징후 항목 → 지구본 레이어(훈련구역·항모·정찰기·AIS·NAVAREA) 바로 연결
  useEffect(() => {
    const onOpenLayers = (event: Event) => {
      const detail = (event as CustomEvent<GlobeLayerOpenDetail>).detail;
      if (!detail || !detail.keys?.length) return;
      patchLayerPrefsSoft(globeLayerPatch(detail.keys));
      if (detail.flyTo) unifiedFlyTo(detail.flyTo.lat, detail.flyTo.lng, detail.flyTo.altitude ?? 0.6);
    };
    window.addEventListener(GLOBE_LAYER_OPEN_EVENT, onOpenLayers);
    return () => window.removeEventListener(GLOBE_LAYER_OPEN_EVENT, onOpenLayers);
  }, [patchLayerPrefsSoft, unifiedFlyTo]);

  /** 호버 미리보기 콜아웃의 수명 — 콜아웃이 바뀌거나 닫힐 때 같이 초기화한다 */
  const hoverPreviewIdRef = useRef<string | null>(null);
  const hoverPreviewTimerRef = useRef<number | null>(null);
  /** 마우스(또는 키보드 초점)가 지금 콜아웃 안에 있는지 — 있는 동안에는 절대 닫지 않는다 */
  const hoverCalloutHeldRef = useRef(false);

  /** 양피지를 닫은 뒤 사건 좌표에 남는 콜아웃 */
  const [eventCallout, setEventCallout] = useState<EventCallout | null>(null);
  const openEventCallout = useCallback(
    (c: EventCallout) => {
      // 새 콜아웃은 이전 카드의 호버 상태를 물려받지 않는다
      hoverCalloutHeldRef.current = false;
      // 지도 콜아웃에도 사건 파일과 같은 확인 상태 배지를 단다(독립 매체 수 판정).
      const row = liveDeskItems.find((x) => x.id === c.id);
      // 수신함이 받아 둔 물리 근거 표를 같이 넘겨, 콜아웃 배지가 수신함 카드와 같게 한다
      const decorated = row
        ? { ...c, status: flashVerdictFor(row, deskNewsPool, undefined, getFlashPhysicalLookup()).info.verdict }
        : c;
      setEventCallout(decorated);
      if (labelLanguage === "en") return;
      // 영어 원문이면 한글로 번역해 같은 콜아웃에 덮어쓴다 (그 사이 다른 콜아웃으로 바뀌었으면 버린다)
      const patch = (key: "title" | "body") => {
        const text = c[key];
        if (!text || !isMostlyEnglish(text)) return;
        void translateTextToKorean(text).then((ko) => {
          if (!ko || ko === text) return;
          setEventCallout((prev) => (prev && prev.id === c.id ? { ...prev, [key]: ko } : prev));
        });
      };
      patch("title");
      patch("body");
    },
    [deskNewsPool, labelLanguage, liveDeskItems],
  );
  const dismissEventCallout = useCallback(() => {
    hoverCalloutHeldRef.current = false;
    hoverPreviewIdRef.current = null;
    setEventCallout(null);
  }, []);

  /**
   * 마커 호버 미리보기 콜아웃 — 마커를 벗어나면 잠시 뒤 스스로 닫힌다.
   * 그 사이 콜아웃 위로 마우스가 옮겨 가면(콜아웃을 누르러 가는 길) 닫기를 미룬다.
   */
  const cancelHoverPreviewClose = useCallback(() => {
    if (hoverPreviewTimerRef.current != null) {
      window.clearTimeout(hoverPreviewTimerRef.current);
      hoverPreviewTimerRef.current = null;
    }
  }, []);
  const scheduleHoverPreviewClose = useCallback(() => {
    // 마커에서 손을 떼고 콜아웃 위로 옮겨 간 경우 — 유예를 걸지 않는다.
    // 콜아웃을 벗어났을 때(onEventCalloutHover(false)) 새로 건다.
    if (hoverCalloutHeldRef.current) return;
    if (hoverPreviewIdRef.current == null) return;
    cancelHoverPreviewClose();
    hoverPreviewTimerRef.current = window.setTimeout(() => {
      hoverPreviewTimerRef.current = null;
      // 타이머가 도는 사이 콜아웃 안으로 들어왔으면 그대로 둔다
      if (hoverCalloutHeldRef.current) return;
      const id = hoverPreviewIdRef.current;
      hoverPreviewIdRef.current = null;
      if (id == null) return;
      // 그사이 다른 콜아웃(새 속보·다른 마커)으로 바뀌었으면 건드리지 않는다
      setEventCallout((prev) => (prev && prev.id === id ? null : prev));
    }, HOVER_CALLOUT_CLOSE_MS);
  }, [cancelHoverPreviewClose]);
  useEffect(() => () => cancelHoverPreviewClose(), [cancelHoverPreviewClose]);

  /** 새 속보(중요도 기준 이상)가 들어오면 그 위치에 콜아웃을 자동으로 띄운다. 작은 화면은 아래 토스트 */
  const breaking = useBreakingCallout({
    liveua: liveuaEvents,
    ships: incidentStackItems,
    news: deskItems,
    lang: labelLanguage,
    currentCalloutId: eventCallout?.id ?? null,
    openCallout: openEventCallout,
    closeCallout: dismissEventCallout,
    // 모바일에서는 새 속보 토스트도 띄우지 않는다(Flash 경보 차단과 같은 경계)
    phone: isPhoneUi || mobileFlashBlocked,
  });

  /** 선박 사건 스택 → 큰 양피지 */
  const [stackParchmentId, setStackParchmentId] = useState<string | null>(null);
  /**
   * 속보 수신함(목록)만 열어 둔 상태. 사건 파일에서 「목록으로」를 누르면 사건 선택은 풀고
   * 수신함은 남긴다 — 지구본 옆에 목록이 그대로 보이게.
   *
   * 넓은 데스크톱은 처음부터 열어 둔다(2026-12-07 결정) — 랜딩 막이 걷히면 지구본 옆에 지금 오는
   * 속보가 바로 보인다. 다만 2026-12-20부터 좁은 화면(폰·컴팩트·태블릿·폭 768px 미만)과
   * `?enter=1` 바로 진입은 닫힌 채로 시작한다 — 수신함이 지구본과 핵심 시그널 히어로를 덮지 않게.
   * 오른쪽 「속보」 토글과 왼쪽 「속보」 독 칸으로 언제든 한 번에 연다(판단은 lib/firstScreenLayout).
   */
  const [deskInboxOpen, setDeskInboxOpen] = useState(() =>
    initialDeskInboxOpen({
      isPhoneUi,
      isCompactUi,
      isTabletUi,
      isMobileFeedViewport,
      directEntry: typeof window !== "undefined" && isDirectEntrySearch(window.location.search),
      // 관측창(관측 모드 + 인텔 다크) 우측은 토글 범례 자리 — 뉴스 속보창은 지형·전술창에서
      observeView:
        typeof window !== "undefined" &&
        resolveInitialGlobeMode(window.location.search).mode === "observe" &&
        loadPerfPrefs().basemapMode !== "terrain",
    }),
  );
  /**
   * 전술창 우측 범례(「전쟁의 양상」) 펼침 — 우측 기둥 안(인라인)과 수신함이 열렸을 때의
   * 고정 호스트 사이를 오가도 펼쳐 둔 상태를 유지한다(2026-12-27 겹침 핫픽스).
   */
  const [tacticalLegendOpen, setTacticalLegendOpen] = useState(false);
  /** 헤더 ×로 직접 닫았는가 — 새 속보가 들어와도 사용자가 닫은 창을 다시 세우지 않는다 */
  const deskInboxDismissedRef = useRef(false);
  /**
   * 하단 「속보 피드」 창(IntelNewsSheet)에서 사건 파일을 열었을 때의 출처 — 「← 목록」이
   * 오른쪽 수신함·지구본이 아니라 그 하단 속보 리스트로 되돌아가는 데 쓴다(2026-12-23 제보).
   * 다른 진입점에서 사건 파일을 열면 null로 지운다.
   */
  const bottomFeedDossierOriginRef = useRef<BottomFeedDossierOrigin | null>(null);
  /** 하단 속보창에서 사건 파일을 열기 직전의 화면 상태를 한 묶음으로 남긴다 */
  const bottomFeedDossierOriginFor = useCallback(
    (itemId: string): BottomFeedDossierOrigin => ({
      itemId,
      deskInboxOpenBefore: deskInboxOpen,
      deskInboxDismissedBefore: deskInboxDismissedRef.current,
      theaterFilterBefore: intelTheaterFilter,
      mobileTabBefore: mobileAppTab,
    }),
    [deskInboxOpen, intelTheaterFilter, mobileAppTab],
  );

  /** 촛불(공습 불꽃)을 누르면 사건 설명이 큰 양피지로 */
  const [strikeParchmentId, setStrikeParchmentId] = useState<string | null>(null);
  const strikeStackItems = useMemo<StackItem[]>(
    () =>
      liveuaStrikesMapData.map((f: StrikeFlame) => {
        const at = Date.parse(f.publishedAt);
        // Liveuamap·텔레그램 불꽃은 같은 피드에서 왔다 — 양피지는 이벤트 원문을 그대로 싣는다
        const fromFeed = f.origin === "liveuamap" || f.origin === "telegram";
        const ev = fromFeed ? liveuaEvents.find((e) => e.id === f.id) : undefined;
        const stackSource: StackItem["source"] =
          f.origin === "newfeeds" ? "newfeeds" : f.origin === "rss" ? "rss" : f.origin === "ukmto" ? "ukmto" : "liveua";
        return {
          id: f.id,
          source: stackSource,
          at,
          title: f.title,
          place: f.facilityLabel ?? "",
          lat: f.lat,
          lng: f.lng,
          sea: null,
          liveua: ev,
          detail: f.body,
          url: f.url,
          sourceLabel: f.source,
          flameVerdict: f.verdict,
          flameUkmtoBacked: f.origin === "ukmto" || hasUkmtoAttackNear(f, ukmtoIncidents),
          times: { publishedAt: at, firstSeenAt: parseTime(ev?.seenAt) },
        } satisfies StackItem;
      }),
    [liveuaEvents, liveuaStrikesMapData, ukmtoIncidents],
  );

  /** 지정학 지도의 전선 속보 서랍 → 큰 양피지 (신속속보처럼 하나씩 크게) */
  const [frontParchmentIndex, setFrontParchmentIndex] = useState<number | null>(null);
  const deskOpenId =
    stackParchmentId ??
    (frontParchmentIndex != null
      ? (frontNewsItems.filter((x) => x.liveua)[frontParchmentIndex]?.id ?? null)
      : null);

  /**
   * 속보 수신함을 언제 세우고 어디에 앉히는가 — 판단은 lib/deskInboxVisibility에 모아 두었다.
   *  - 부팅 로딩 화면이 걷히기 전에는 세우지 않는다. 수신함은 panel(600)로 로딩 화면(700) 아래에
   *    서지만, 예전에 alert(900)때는 로딩 화면을 덮어 /leadership·/korea에서 돌아올 때 검은 화면 위에 속보가 먼저 떴다.
   *    근거는 "로딩 화면이 덮고 있는가"(bootOverlayUp) 하나다 — globeReady·isLoading은 엔진이 늦게
   *    뜨는 환경에서 영영 안 풀려 수신함이 아예 안 나왔다(2026-12-14).
   *  - 데스크톱에서 수신함만 열렸을 때는 오른쪽 한 줄 위쪽, 도크는 그 아래.
   */
  const deskChromeState: DeskInboxChromeState = {
    isPhoneUi,
    bootOverlayUp,
    landingCurtainActive,
    deskInboxOpen,
    deskOpenId,
  };
  const deskInboxShown = showDeskInbox(deskChromeState);
  const deskInboxToggleShown = showDeskInboxToggle(deskChromeState);
  const deskInboxStacked = stackInboxOverDock(deskChromeState);

  /**
   * 모드 전환(1/2/3)에 따른 우측 패널 교체 — 카메라 이동 없이 패널만 바뀌는다.
   * 관측창으로 오면 뉴스 속보창을 닫고(사용자가 ×로 닫은 것과 구분 — dismissed 를 세우지 않는다),
   * 지형·전술창으로 가면 사용자가 닫지 않은 한 속보창을 다시 연다.
   */
  useEffect(() => {
    if (isPhoneUi) return;
    if (isObserveIntelView || globeMode === "prediction") {
      setDeskInboxOpen(false);
    } else if (!deskInboxDismissedRef.current) {
      setDeskInboxOpen(true);
    }
  }, [isObserveIntelView, isPhoneUi, globeMode]);

  /**
   * 훈련 연장 · 다중 축 수렴 관측 — 이미 받아 둔 훈련·항행경고·군용기·군함·속보를
   * 지리 클러스터로 묶어 자동 감지한다. 지구본 레이어가 켜져 있거나 시그널 수신함이 열렸을 때만 돈다.
   */
  const oobConvergenceObservations = useExerciseConvergenceObservations({
    enabled: deskInboxShown || showMajorMilitaryOob,
    exercises: militaryExercises,
    navarea: navareaFeatures,
    aircraft: milAircraft,
    vessels: aisVessels,
    items: liveDeskItems,
  });

  /** 선택한 편제 사이트의 드로어 자료 — 연결 함정·최근 동향·권역 관측 */
  const oobDrawerData = useMemo(() => {
    if (!oobSelection) return null;
    const site = majorOobSiteById(oobSelection.siteId);
    const node = majorOobNodeById(oobSelection.nodeId);
    if (!site || !node) return null;
    const nodeIds = majorOobNodesAtSite(site.siteId).map((n) => n.id);
    const flagshipLinks = resolveFlagshipLinksForSite(nodeIds, { usCarriers, foreignCarriers });
    const activity = matchOobActivity(nodeIds, liveDeskItems, 6);
    const observations = observationsNear(oobConvergenceObservations, node.lat, node.lng, 600);
    return { site, node, flagshipLinks, activity, observations };
  }, [oobSelection, usCarriers, foreignCarriers, liveDeskItems, oobConvergenceObservations]);

  /** 편제 지휘부로 flyTo — 연결된 추적 함정이 있으면 그 공개 위치, 없으면 본부 좌표 */
  const flyToOobCommand = useCallback(
    (nodeId: string, assetId?: string) => {
      const node = majorOobNodeById(nodeId);
      if (!node) return;
      const target = resolveOobFlyTarget({
        nodeId,
        hq: { lat: node.lat, lng: node.lng, hqKo: node.hqKo, hqEn: node.hqEn },
        assets: { usCarriers, foreignCarriers },
        assetId,
      });
      unifiedFlyTo(target.lat, target.lng, 0.55, prefersReducedMotion() ? 0 : 900);
    },
    [usCarriers, foreignCarriers, unifiedFlyTo],
  );

  /** 마커 클릭 — 대표 지휘부를 고르고 드로어를 연 뒤 flyTo 한다 */
  const handleOobSiteSelect = useCallback(
    (siteId: string) => {
      const site = majorOobSiteById(siteId);
      if (!site) return;
      const nodes = majorOobNodesAtSite(siteId);
      const primary = nodes.find((n) => n.branch === site.branch) ?? nodes[0];
      if (!primary) return;
      setOobSelection({ siteId, nodeId: primary.id });
      flyToOobCommand(primary.id);
    },
    [flyToOobCommand],
  );

  /** 드로어 안에서 다른 지휘부(계층·하위·형제)를 누를 때 — 선택을 바꾸고 그쪽으로 날아간다 */
  const handleOobNodeSelect = useCallback(
    (nodeId: string) => {
      const node = majorOobNodeById(nodeId);
      if (!node) return;
      setOobSelection({ siteId: node.siteId, nodeId });
      flyToOobCommand(node.id);
    },
    [flyToOobCommand],
  );

  // 수신함이 열리면 아래 가운데 크롬(수신 띠·레이어 칩)이 패널 밑으로 들어가지 않게 CSS가 위치를 옮긴다
  useEffect(() => {
    if (!deskInboxShown || isPhoneUi) return;
    const root = document.documentElement;
    root.dataset.deskInbox = "open";
    return () => {
      delete root.dataset.deskInbox;
    };
  }, [deskInboxShown, isPhoneUi]);

  /**
   * 수신함 속보 ↔ 예측 마켓 연결. 수신함이 떠 있을 때만 목록을 받는다.
   * 붙은 속보는 수신함 맨 위로 올라가고, 카드에 「Polymarket 42%」 딱지가 붙는다.
   */
  const deskMarketLinks = usePolymarketNewsLinks(deskItems, {
    enabled: deskInboxShown || crinkWatchOpen || !landingCovered,
  });

  /** 딱지 아래 줄 — 그 마켓 보고서를 연다(사건 파일의 「추이 보기」와 같은 길) */
  const openDeskMarket = useCallback((marketId: string) => {
    setPredictFocusId(marketId);
    setDockOpenRequest({ id: "predict", nonce: Date.now() });
  }, []);

  /**
   * 위쪽 배너가 붙일 마켓 목록 — 수신함이 닫혀 있어도 받아 둔다.
   * 목록을 한 번만 풀어 두고(prepareMarket), 배너가 설 때 그 속보 한 건만 훑는다.
   * 받기 전이거나 목록이 비면 시장 줄 없이 선다 — 짝을 지어내지 않는다.
   */
  const bannerMarkets = useBannerMarkets({ enabled: !landingCovered });
  const bannerPrepared = useMemo<PreparedMarket[]>(
    () => bannerMarkets.map((market) => prepareMarket(market)),
    [bannerMarkets],
  );

  /**
   * 「전체 지구본 보기」 단추를 띄울지 — 닫을 때 줌인 상태였다는 표시에 지금 상태를 겹쳐 본다.
   * 사건 파일을 다시 열거나, 지구 전체로 물러나거나, 폰 화면이면 내려간다.
   */
  const anyCaseWindowOpen =
    deskOpenId != null || strikeParchmentId != null || liveuaParchmentIndex != null;

  /** 「오늘 시장이 움직인 사안」 카드가 원인 후보로 훑는 속보 — 매칭 글은 원문 영어를 함께 담는다 */
  const moverNews = useMemo<MoverNews[]>(
    () =>
      liveDeskItems.map((item) => ({
        id: item.id,
        title: item.title,
        at: item.at,
        source: item.sourceLabel ?? null,
        text: flashMatchText(item),
      })),
    [liveDeskItems],
  );

  /** 첫 3초 핵심 선행 신호 히어로 — 지구본 위에 올릴 자리인가(폰·카드 피드는 각자 자리에서 그린다) */
  const globeFirstSignalHeroVisible = showGlobeFirstSignalHero({
    entryGate,
    showModePicker: showModePicker || showSceneMissionPicker || showPurposeJobGate,
    intelSheetOpen,
    showLeftPanel,
    landingCurtainActive,
    isPhoneUi,
    isMobileFeedViewport,
  });
  /** 히어로의 「지구본에서 보기」/「지도에서 보기」 — 신호 주체의 좌표로 이동한다 */
  const handleGoToFirstSignal = useCallback(
    (model: FirstSignalHeroModel) => {
      const focus = model.focus;
      if (!focus) return;
      if (isPhoneUi) {
        setMobileSignalFocus({
          lat: focus.lat,
          lng: focus.lng,
          title: model.label,
          subtitle: [model.source, model.ageLabel].filter(Boolean).join(" · "),
        });
        setMobileAppTab("map");
        return;
      }
      applySignalModeHint({ kind: model.signal.kind, text: `${model.label} ${model.detail}` });
      unifiedFlyTo(focus.lat, focus.lng, 0.9);
    },
    [isPhoneUi, unifiedFlyTo, applySignalModeHint],
  );
  /**
   * 히어로 «실시간 시그널» — 2일 전 UN 보도자료보다 오늘 물리 이상치·예측시장 급등락·
   * 트레이더 트리거를 먼저 띄운다(2026-12-21 실서버 지적).
   */
  const heroLivePriority = useMemo<FirstSignalLivePriority | null>(() => {
    const now = Date.now();
    const triggers = selectTraderTriggers(deskNewsPool, { now, limit: 3 });
    const top = triggers[0];
    return buildLiveSignalPriority({
      items: liveDeskItems,
      links: deskMarketLinks.links,
      triggerCount: triggers.length,
      triggerLabel: top ? traderTriggerKindLabel(top.kind, labelLanguage === "en" ? "en" : "ko") : null,
      now,
      lang: labelLanguage === "en" ? "en" : "ko",
    });
  }, [liveDeskItems, deskMarketLinks.links, deskNewsPool, labelLanguage]);
  const handleGoToLiveSignal = useCallback(
    (focus: HeroSignalFocus) => {
      if (isPhoneUi) {
        setMobileSignalFocus({
          lat: focus.lat,
          lng: focus.lng,
          title: labelLanguage === "en" ? "Live signal" : "실시간 시그널",
          subtitle: labelLanguage === "en" ? "physical anomaly" : "물리 이상치",
        });
        setMobileAppTab("map");
        return;
      }
      if (heroLivePriority) {
        applySignalModeHint({
          kind: heroLivePriority.kind,
          text: `${heroLivePriority.label} ${heroLivePriority.detail}`,
        });
      }
      unifiedFlyTo(focus.lat, focus.lng, 0.9);
    },
    [isPhoneUi, unifiedFlyTo, labelLanguage, heroLivePriority, applySignalModeHint],
  );

  // 창을 다시 열면 권유는 끝 — 닫기 전에 떠 있던 단추가 뒤에서 살아나지 않게 지운다
  useEffect(() => {
    if (anyCaseWindowOpen) setGlobeResetOffer(false);
  }, [anyCaseWindowOpen]);

  const showGlobeReset =
    globeResetOffer &&
    !isPhoneUi &&
    !anyCaseWindowOpen &&
    shouldOfferGlobeReset(viewState.altitude, homeOrbit.altitude);

  /**
   * 새 선박 피격(UKMTO·NGA·해역 안 선박 속보)이 올라오면 신속속보처럼 큰 양피지로 바로 띄운다.
   * 접속 직후 25초 동안 들어온 건은 "원래 있던 것"으로 보고 띄우지 않으며, 6시간 넘은 건도 띄우지 않는다.
   * 다른 양피지·신속속보가 열려 있으면 그 사이에는 띄우지 않고(다음 갱신 때 다시 본다) 이미 본 것으로 치지 않는다.
   */
  const shipSeenRef = useRef<Set<string>>(new Set());
  const shipMountedAtRef = useRef(Date.now());
  useEffect(() => {
    const seen = shipSeenRef.current;
    const warm = Date.now() - shipMountedAtRef.current < 25_000;
    const fresh = incidentStackItems.filter((i) => !seen.has(i.id));
    if (fresh.length === 0) return;
    if (warm) {
      for (const i of fresh) seen.add(i.id);
      return;
    }
    const busy =
      Boolean(breakingFlash) ||
      frontParchmentIndex != null ||
      stackParchmentId != null ||
      strikeParchmentId != null ||
      liveuaParchmentIndex != null;
    const newest = fresh
      .filter((i) => i.source !== "case" && Date.now() - i.at < 6 * 3_600_000)
      .sort((a, b) => b.at - a.at)[0];
    if (!newest) {
      for (const i of fresh) seen.add(i.id);
      return;
    }
    if (busy) return;
    for (const i of fresh) seen.add(i.id);
    // 새 피격은 화면을 빼앗지 않는다 — 오른쪽 수신함에 카드로 쌓이게 하고, 누르면 브리핑이 열린다.
    // (사용자가 ×로 직접 닫았으면 다시 열지 않는다)
    if (!deskInboxDismissedRef.current) setDeskInboxOpen(true);
  }, [
    breakingFlash,
    frontParchmentIndex,
    incidentStackItems,
    liveuaParchmentIndex,
    stackParchmentId,
    strikeParchmentId,
  ]);

  /** 위성(세슘)을 나와 일반 지도로 — 렌더마다 최신 클로저로 갱신(핸들러 정의가 아래에 있다) */
  const exitToMapRef = useRef<() => void>(() => {});

  if (hubFocusMode !== "regime") {
    outsideViewRef.current = {
      lat: viewState.lat,
      lng: viewState.lng,
      altitude: viewState.altitude,
    };
  }

  useEffect(() => {
    const active = hubFocusMode === "regime";
    if (!active) {
      historyReturnRef.current = null;
      historyRoomTargetRef.current = null;
      setHistoryEntryAlt(null);
      return;
    }
    if (historyReturnRef.current) return;
    const outside = outsideViewRef.current ?? {
      lat: viewState.lat,
      lng: viewState.lng,
      altitude: viewState.altitude,
    };
    const altitude = outside.altitude;
    historyReturnRef.current =
      altitude >= 1.8
        ? {
            lat: outside.lat,
            lng: outside.lng,
            altitude: Math.min(7.2, altitude),
          }
        : {
            lat: outside.lat,
            lng: outside.lng,
            altitude: Math.min(7.2, Math.max(2.6, altitude + 1.4)),
          };
    setHistoryEntryAlt(altitude);
  }, [hubFocusMode, viewState.altitude, viewState.lat, viewState.lng]);

  useEffect(() => {
    if (hubFocusMode !== "regime") return;
    const target = historyRoomTargetRef.current;
    if (target == null) return;
    if (viewState.altitude > target + 0.18) return;
    historyRoomTargetRef.current = null;
    setHistoryEntryAlt(target);
  }, [hubFocusMode, viewState.altitude]);

  // 사건 창(고도 천장으로 줌아웃을 막는 몰입 시점)은 위성 전용이었다 — 지금은 열려 있으면 바로 닫는다.
  useEffect(() => {
    if (!incidentSpace) return;
    incidentSpaceRef.current = null;
    focusAltitudeCeilingRef.current = null;
    setIncidentSpace(null);
    setFocusedLiveuaId(null);
  }, [incidentSpace, focusAltitudeCeilingRef, setFocusedLiveuaId]);

  useEffect(() => {
    if (!incidentSpace) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      exitToMapRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [incidentSpace]);

  const getSceneForShareResolved = getSceneForShare;

  const captureFrameResolved = useCallback(
    async () => (await globeRef.current?.captureFrame()) ?? null,
    [],
  );

  const { syncInfo, syncGeneration, forceSync } = useDataSync({
    mode: "default",
    enabled: !isClientApiStubMode() && !landingCovered,
    cameraMovingRef: isCameraMovingRef,
  });

  const hubBriefDoc = useMemo(() => {
    if (!regionNavSelection || !hubBriefOpen) return null;
    return resolveHubBrief(regionNavSelection, labelLanguage);
  }, [regionNavSelection, hubBriefOpen, labelLanguage]);

  const clearHubBriefTimer = useCallback(() => {
    if (hubBriefTimerRef.current != null) {
      clearTimeout(hubBriefTimerRef.current);
      hubBriefTimerRef.current = null;
    }
  }, []);

  const clearFrictionEpisodeTimer = useCallback(() => {
    if (frictionEpisodeTimerRef.current != null) {
      clearTimeout(frictionEpisodeTimerRef.current);
      frictionEpisodeTimerRef.current = null;
    }
  }, []);

  const clearRegionNavSelection = useCallback(() => {
    if (historyStoryLockedRef.current) return;
    setRegionNavSelection(null);
  }, []);

  const endLiveBriefing = useCallback(() => {
    setLiveBriefingSession((prev) => {
      if (prev) applyLayerPrefs(prev.snapshot);
      return null;
    });
  }, [applyLayerPrefs]);

  const exitConflictDeepDive = useCallback(
    (opts?: { restore?: boolean }) => {
      const restore = opts?.restore !== false;
      const prev = deepDiveSessionRef.current;
      deepDiveSessionRef.current = null;
      if (prev && restore) applyLayerPrefs(prev.snapshot);
      setDeepDiveSession(null);
    },
    [applyLayerPrefs],
  );

  const {
    enterConflictDeepDive,
    beginLiveBriefing,
    exitHistoryImmersion,
    handleFrictionCoachStepChange,
  } = useHistoryImmersionActions({
    isEconomyViewer,
    viewState,
    size,
    flyTo,
    applyLayerPrefs,
    clearBreakingFlash,
    exitConflictDeepDive,
    clearFrictionEpisodeTimer,
    clearHubBriefTimer,
    layerPrefsLiveRef,
    deepDiveSessionRef,
    historyReturnRef,
    historyRoomTargetRef,
    historyImmersionRef,
    historyStoryLockedRef,
    focusAltitudeCeilingRef,
    frictionCoachAwaitHistoryRef,
    frictionCoachListAckRef,
    globeRef,
    setDeepDiveSession,
    setLiveBriefingSession,
    setHistoryEntryAlt,
    setFrictionEpisodeBrief,
    setRegimeSelectedEpisodeId,
    setFrictionActiveStageId,
    setHubBriefOpen,
    setRegionNavSelection,
    setFrictionCoachStep,
  });

  /** 분쟁외교사 목록 첫 진입 — 크롬 코치가 없을 때만 */
  useEffect(() => {
    if (isEconomyViewer) return;
    if (hubFocusMode !== "regime") {
      setFrictionCoachStep((prev) => (prev ? null : prev));
      frictionCoachAwaitHistoryRef.current = false;
      frictionCoachListAckRef.current = false;
      return;
    }
    if (chromeCoachStep || showAirRaidCoach) return;
    if (!shouldOfferFrictionCoach()) return;
    if (frictionCoachListAckRef.current) return;
    if (frictionCoachStep) return;
    if (regimeSelectedEpisodeId || hubBriefOpen || frictionEpisodeBrief) return;
    const timer = window.setTimeout(() => setFrictionCoachStep("list"), 450);
    return () => window.clearTimeout(timer);
  }, [
    chromeCoachStep,
    frictionCoachStep,
    frictionEpisodeBrief,
    hubBriefOpen,
    hubFocusMode,
    isEconomyViewer,
    regimeSelectedEpisodeId,
    showAirRaidCoach,
  ]);

  /** 목록 코치 중 에피소드 선택 → 역사 스텝 대기 */
  useEffect(() => {
    if (!regimeSelectedEpisodeId) return;
    if (frictionCoachStep === "list") {
      frictionCoachListAckRef.current = true;
      if (shouldOfferFrictionCoach()) frictionCoachAwaitHistoryRef.current = true;
      setFrictionCoachStep(null);
    }
  }, [frictionCoachStep, regimeSelectedEpisodeId]);

  /** 역사 크롬 표시 + 양피지 닫힌 뒤 → 조작법 스텝 */
  useEffect(() => {
    if (isEconomyViewer) return;
    if (!historyImmersionActive || !regimeSelectedEpisodeId) return;
    if (hubBriefOpen || frictionEpisodeBrief) return;
    if (chromeCoachStep || showAirRaidCoach) return;
    if (!shouldOfferFrictionCoach()) return;
    if (!frictionCoachAwaitHistoryRef.current) return;
    if (frictionCoachStep === "history") return;
    const timer = window.setTimeout(() => setFrictionCoachStep("history"), 500);
    return () => window.clearTimeout(timer);
  }, [
    chromeCoachStep,
    frictionCoachStep,
    frictionEpisodeBrief,
    historyImmersionActive,
    hubBriefOpen,
    isEconomyViewer,
    regimeSelectedEpisodeId,
    showAirRaidCoach,
  ]);

  const closeHubBrief = useCallback(() => {
    const sel = regionNavSelection;
    const diveSnap = deepDiveSessionRef.current?.snapshot;
    setHubBriefOpen(false);
    exitConflictDeepDive({ restore: false });
    if (diveSnap) applyLayerPrefs(diveSnap);
    if (!sel) return;
    // 분쟁사는 역사 창 유지 — 실시간 중계 데스크로 전환하지 않음
    if (sel.focusMode === "regime" || sel.focusMode === "westpac-pulse") return;
    const place = sel.label || sel.id;
    beginLiveBriefing("hub", hubBriefingLayers(sel.id), place);
  }, [
    applyLayerPrefs,
    beginLiveBriefing,
    exitConflictDeepDive,
    regionNavSelection,
  ]);

  useEffect(() => {
    return () => {
      if (hubBriefTimerRef.current != null) {
        clearTimeout(hubBriefTimerRef.current);
      }
      if (frictionEpisodeTimerRef.current != null) {
        clearTimeout(frictionEpisodeTimerRef.current);
      }
    };
  }, []);

  const scheduleHubBrief = useCallback(
    (selection: NavSelection) => {
      clearHubBriefTimer();
      setHubBriefOpen(false);
      if (!selection.hubId || !selection.focusMode) return;
      const brief = resolveHubBrief(selection, labelLanguage);
      if (!brief) return;
      hubBriefTimerRef.current = setTimeout(() => {
        hubBriefTimerRef.current = null;
        setHubBriefOpen(true);
        if (brief.playBreakingDispatch) {
          emitBreakingDispatchSound();
        }
      }, 780);
    },
    [clearHubBriefTimer, labelLanguage],
  );

  /**
   * 지정학 심층 키 — 허브/마찰/영토 브리프가 열려 있는 동안만.
   * 레이어 목표 3교체 · 속보 타전 잠금.
   */
  const geopoliticsDeepDiveKey = (() => {
    if (isEconomyViewer) return null;
    if (hubBriefOpen && regionNavSelection) {
      return `hub:${regionNavSelection.id}`;
    }
    if (frictionEpisodeBrief) return `friction:${frictionEpisodeBrief.id}`;
    return null;
  })();

  useEffect(() => {
    if (!geopoliticsDeepDiveKey) {
      if (deepDiveSessionRef.current) {
        exitConflictDeepDive();
      }
      return;
    }
    if (deepDiveSessionRef.current?.key === geopoliticsDeepDiveKey) return;
    if (geopoliticsDeepDiveKey.startsWith("hub:") && regionNavSelection) {
      enterConflictDeepDive(
        "hub",
        geopoliticsDeepDiveKey,
        hubBriefingLayers(regionNavSelection.id),
        regionNavSelection.label || regionNavSelection.id,
      );
      return;
    }
    if (geopoliticsDeepDiveKey.startsWith("friction:") && frictionEpisodeBrief) {
      enterConflictDeepDive(
        "friction",
        geopoliticsDeepDiveKey,
        FRICTION_DEEP_DIVE_PATCH,
        frictionEpisodeBrief.title,
      );
      return;
    }
  }, [
    enterConflictDeepDive,
    exitConflictDeepDive,
    frictionEpisodeBrief,
    geopoliticsDeepDiveKey,
    labelLanguage,
    regionNavSelection,
  ]);

  const deepDiveRings = useMemo(() => {
    if (!geopoliticsDeepDiveKey || !deepDiveSession) return [];
    const stages =
      frictionEpisodeBrief != null
        ? frictionDeepDoc(frictionEpisodeBrief.id)?.stages ?? null
        : null;
    return resolveGeopoliticsRings({
      deepDiveKey: geopoliticsDeepDiveKey,
      navId: regionNavSelection?.id ?? null,
      frictionStages: stages,
    });
  }, [
    deepDiveSession,
    frictionEpisodeBrief,
    geopoliticsDeepDiveKey,
    regionNavSelection?.id,
  ]);

  const selectDeepDiveRing = useCallback(
    (ring: DeepDiveRing) => {
      const session = deepDiveSessionRef.current;
      if (!session) return;
      const { prefs, sceneKeys } = applyConflictDeepDiveLayers(
        session.snapshot,
        ring.layers,
        DEEP_DIVE_LAYER_TARGET,
      );
      applyLayerPrefs(prefs);
      const next: DeepDiveSession = {
        ...session,
        sceneKeys,
        activeRingId: ring.id,
      };
      deepDiveSessionRef.current = next;
      setDeepDiveSession(next);
      if (ring.camera) {
        flyTo(ring.camera.lat, ring.camera.lng, ring.camera.altitude);
      }
    },
    [applyLayerPrefs, flyTo],
  );

  const dismissAxisLink = useCallback(() => {
    trackEvent("axis_link_dismiss");
    setSelectedAxisLink(null);
    setArmsHighlightPair(null);
  }, []);

  const dismissCorridor = useCallback(() => {
    trackEvent("strategic_corridor_dismiss");
    setSelectedCorridor(null);
  }, []);

  const axisLinkOpenHub = useCallback(() => {
    const link = selectedAxisLink;
    if (!link) return;
    const hubId = preferredAxisHub(link.from, link.to, link.hubs, activeHubId);
    const hub = hubId ? hubById(hubId) : null;
    if (!hub) return;
    trackEvent("axis_link_cta_hub", { hub: hub.hubId, pathId: link.pathId });
    upsertWatchPin({
      mode: "conflict",
      navId: hub.id,
      labelKo: hub.label,
      labelEn: hub.label,
    });
    const sel = selectionForHubNetwork(hub);
    setSelectedAxisLink(null);
    setRegionNavSelection(sel);
    setShowAxisNetwork(true);
    flyTo(hub.lat, hub.lng, hub.altitude);
    scheduleHubBrief(sel);
  }, [activeHubId, flyTo, scheduleHubBrief, selectedAxisLink]);

  const axisLinkOpenArms = useCallback(() => {
    const link = selectedAxisLink;
    if (!link) return;
    if (!isSipriArmsLensActive()) {
      axisLinkOpenHub();
      return;
    }
    const hubId = preferredAxisHub(link.from, link.to, link.hubs, activeHubId);
    const hub = hubId ? hubById(hubId) : null;
    if (!hub) return;
    trackEvent("axis_link_cta_arms", { hub: hub.hubId, pathId: link.pathId });
    setArmsHighlightPair({ a: link.from, b: link.to });
    const sel = selectionForArms(hub);
    setSelectedAxisLink(null);
    setRegionNavSelection(sel);
    setShowAxisNetwork(true);
    flyTo(hub.lat, hub.lng, hub.altitude);
    scheduleHubBrief(sel);
  }, [activeHubId, axisLinkOpenHub, flyTo, scheduleHubBrief, selectedAxisLink]);

  const axisLinkOpenNewsRef = useRef<() => void>(() => {});
  const axisLinkOpenNews = useCallback(() => {
    axisLinkOpenNewsRef.current();
  }, []);

  const axisLinkHighlightArms = useCallback(() => {
    const link = selectedAxisLink;
    if (!link) return;
    if (!isSipriArmsLensActive()) {
      axisLinkOpenHub();
      return;
    }
    const hubId = preferredAxisHub(link.from, link.to, link.hubs, activeHubId);
    const hub = hubId ? hubById(hubId) : null;
    if (!hub) return;
    trackEvent("axis_link_cta_deals", { hub: hub.hubId, pathId: link.pathId });
    clearHubBriefTimer();
    setHubBriefOpen(false);
    setArmsHighlightPair({ a: link.from, b: link.to });
    setSelectedAxisLink(null);
    setRegionNavSelection(selectionForArms(hub));
    setShowAxisNetwork(true);
    flyTo(hub.lat, hub.lng, hub.altitude);
  }, [activeHubId, axisLinkOpenHub, clearHubBriefTimer, flyTo, selectedAxisLink]);

  const clearEconInsightTimer = useCallback(() => {
    if (econInsightTimerRef.current != null) {
      clearTimeout(econInsightTimerRef.current);
      econInsightTimerRef.current = null;
    }
  }, []);

  const closeEconInsight = useCallback(() => {
    const brief = econInsightBrief;
    setEconInsightOpen(false);
    setEconInsightBrief(null);
    setEconInsightCompact(false);
    if (brief?.navId) {
      beginLiveBriefing(
        "economy",
        conceptLayersForEconomyNavId(brief.navId),
        brief.titleKo || brief.navId,
      );
    }
  }, [beginLiveBriefing, econInsightBrief]);

  useEffect(() => {
    return () => {
      if (econInsightTimerRef.current != null) {
        clearTimeout(econInsightTimerRef.current);
      }
    };
  }, []);

  const scheduleEconInsight = useCallback(
    (opts: { navId?: string | null; criticalNodeId?: string | null; compact?: boolean }) => {
      clearEconInsightTimer();
      setEconInsightOpen(false);
      setEconNewsPanelReveal(false);
      const brief = resolveCriticalNodeBrief(opts);
      if (!brief) return;
      econInsightTimerRef.current = setTimeout(() => {
        econInsightTimerRef.current = null;
        setEconInsightBrief(brief);
        setEconInsightCompact(Boolean(opts.compact));
        setEconInsightOpen(true);
      }, 780);
    },
    [clearEconInsightTimer],
  );

  const openCriticalNodeInsight = useCallback(
    (criticalNodeId: string, compact: boolean) => {
      clearEconInsightTimer();
      const brief = resolveCriticalNodeBrief({ criticalNodeId });
      if (!brief) return;
      setEconInsightBrief(brief);
      setEconInsightCompact(compact);
      setEconInsightOpen(true);
      setEconNewsPanelReveal(false);
    },
    [clearEconInsightTimer],
  );

  const { data: axisArmsPayload } = useSipriHubArms(
    activeHubId,
    Boolean(isSipriArmsLensActive() && activeHubId && hubFocusMode === "arms"),
  );
  const parseAxisHubCountries = useCallback(
    (raw: unknown) => raw as FeatureCollection,
    [],
  );
  /** NE 10m 고정밀 CRINK 4국 — 첫 프레임 양보 후 (idle, 상한 3s) */
  const { data: axisHubCountriesSource } = useLazyJsonObject<FeatureCollection>(
    "axis-hub-countries.json",
    isConflictViewer && globeReady,
    parseAxisHubCountries,
    { deferUntilIdle: true, idleTimeoutMs: 3_000 },
  );
  const parseAxisSatelliteCountries = useCallback(
    (raw: unknown) => raw as FeatureCollection,
    [],
  );
  /** CRINK 위성국(NE 110m) — 허브 fill 직후 (idle, 상한 3.5s) */
  const { data: axisSatelliteCountriesSource } = useLazyJsonObject<FeatureCollection>(
    "axis-satellite-countries.json",
    isConflictViewer && globeReady,
    parseAxisSatelliteCountries,
    { deferUntilIdle: true, idleTimeoutMs: 3_500 },
  );
  const parseAlliedBlocCountries = useCallback(
    (raw: unknown) => raw as FeatureCollection,
    [],
  );
  /** CRINK·NATO 등 진영 음영 — CRINK보다 늦게 (idle, 상한 5.5s) */
  const { data: alliedBlocCountriesSource } = useLazyJsonObject<FeatureCollection>(
    "allied-bloc-countries.json",
    isConflictViewer && showAlliedBlocs && globeReady,
    parseAlliedBlocCountries,
    { deferUntilIdle: true, idleTimeoutMs: 5_500 },
  );
  const parseSwingBlocCountries = useCallback(
    (raw: unknown) => raw as FeatureCollection,
    [],
  );
  /** 스윙 · BRICS+ 핵심국 국토(앰버·골드) — 진영 모드를 ②로 바꿀 때만 지연 로드 */
  const { data: swingBlocCountriesSource } = useLazyJsonObject<FeatureCollection>(
    "swing-bloc-countries.json",
    isConflictViewer && showSwingBlocs && globeReady,
    parseSwingBlocCountries,
    { deferUntilIdle: true, idleTimeoutMs: 4_000 },
  );
  const { layerViewState, mapZoom } = useCameraViewport(filterCenter, layerAltitude);

  const selectedReconMarkerId =
    selected?.kind === "recon-sat" ? selected.item.markerId : null;
  const {
    satellites: reconSatelliteMarkers,
    tleCount: reconTleCount,
    status: reconSatStatus,
    error: reconSatError,
  } = useReconSatelliteLayer({
    // 전역 시야 전용 게이트를 풀었다 — 줌인 상태에서도 filterCenter 컬링으로만 줄인다
    enabled: showReconSatellites && isConflictViewer,
    filterCenter,
    cameraAltitude: layerAltitude,
    keepMarkerId: selectedReconMarkerId,
  });

  useEffect(() => {
    const mapEl = containerRef.current;
    if (!mapEl) return;

    let lastOpenAt = 0;

    const openNewsFromMiddleClick = (event: MouseEvent) => {
      if (event.button !== 1) return;
      if (showLeftPanel || selected || regionNavSelection) return;
      const now = Date.now();
      if (now - lastOpenAt < 250) return;
      lastOpenAt = now;
      event.preventDefault();
      event.stopPropagation();
      setIntelTheaterFilter(
        isEconomyViewer
          ? "all"
          : newsTheaterFromCoords(layerCenterRef.current.lat, layerCenterRef.current.lng),
      );
      setIntelSheetOpen(true);
    };

    mapEl.addEventListener("mousedown", openNewsFromMiddleClick, true);
    return () => {
      mapEl.removeEventListener("mousedown", openNewsFromMiddleClick, true);
    };
  }, [showLeftPanel, selected, regionNavSelection, isEconomyViewer]);

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      try {
        let firstPaint = false;
        const { data: raw } = await fetchAppDataStream({
          onProgress: (progress) => {
            if (!mounted) return;
            setAppDataLoadProgress(progress);
          },
          onPartial: (patch) => {
            if (!mounted) return;
            setData((prev) => ({
              ...prev,
              ...patch,
              countries: patch.countries ?? prev.countries ?? [],
              disputes: patch.disputes ?? prev.disputes ?? [],
              places: [],
              events: [],
              roads: patch.roads ?? prev.roads ?? [],
              railroads: [],
            }));
            if (!firstPaint && patch.countries && patch.countries.length > 0) {
              firstPaint = true;
              setIsLoading(false);
              setLoadError(null);
            }
          },
        });

        const nextData: AppData = {
          ...raw,
          countries: raw.countries ?? [],
          disputes: raw.disputes ?? [],
          roads: raw.roads ?? [],
          railroads: [],
          events: [],
          places: [],
        };

        if (!mounted) return;
        setData(nextData);
        setLoadError(null);
        setIsLoading(false);
        setAppDataLoadProgress(null);

        const cancelPlaces = runWhenIdle(() => {
          if (!mounted) return;
          void fetchAppDataPlaces()
            .then((placesRaw) => {
              if (!mounted) return;
              setData((prev) => ({
                ...prev,
                places: expandPlaces(placesRaw),
              }));
            })
            .catch(() => {
              /* search degraded — globe still usable */
            });
        });
        return cancelPlaces;
      } catch (error) {
        if (!mounted) return;
        setLoadError(error instanceof Error ? error.message : "데이터 로드 실패");
        setIsLoading(false);
        setAppDataLoadProgress(null);
      }
    }

    // fetch hang 시 isLoading이 풀리지 않아 부트가 고착될 수 있음
    const loadWatchdog = window.setTimeout(() => {
      if (!mounted) return;
      setIsLoading((prev) => {
        if (!prev) return prev;
        setLoadError((err) => err ?? "데이터 로드가 지연되어 부분 화면으로 진입합니다.");
        return false;
      });
    }, 35_000);

    let cancelPlaces: (() => void) | undefined;
    void loadData().then((cancel) => {
      cancelPlaces = cancel;
    });
    return () => {
      mounted = false;
      window.clearTimeout(loadWatchdog);
      cancelPlaces?.();
    };
  }, [syncGeneration]);

  const bootReadyRef = useRef(false);
  useEffect(() => {
    // 폰은 지구본을 mount하지 않으므로 globeReady가 영영 false — 부팅을 막지 않도록 준비된 것으로 간주.
    const globeMountReady = globeReady || isPhoneUi;
    const progress = computeDashboardBootProgress({
      globeReady: globeMountReady,
      isLoading,
      appDataLoadProgress,
    });
    onBootProgress?.(progress);

    if (
      !bootReadyRef.current &&
      progress >= 100 &&
      globeMountReady &&
      !isLoading
    ) {
      bootReadyRef.current = true;
      onBootReady?.();
    }
  }, [
    appDataLoadProgress,
    globeReady,
    isPhoneUi,
    isLoading,
    onBootProgress,
    onBootReady,
  ]);

  useEffect(() => {
    const syncStamp =
      (typeof syncInfo?.status?.lastSuccessAt === "string" && syncInfo.status.lastSuccessAt) ||
      null;
    if (!isLoading && !loadError) {
      setLiveStatus(syncInfo?.running ? "loading" : "ok");
      setLiveUpdatedAt(syncStamp || data.generatedAt || null);
    } else if (loadError) {
      setLiveStatus("error");
    }
  }, [data.generatedAt, isLoading, loadError, syncInfo]);

  useEffect(() => {
    if (!showUkraineControl || !viinaMeta?.available || !globeReady) return;
    if (ukraineControl.length > 0 || ukraineControlStatus === "loading") return;
      void refreshUkraineControl();
  }, [
    globeReady,
    refreshUkraineControl,
    showUkraineControl,
    ukraineControl.length,
    ukraineControlStatus,
    viinaMeta?.available,
  ]);

  /**
   * LiveUA 다전장 통제면 — MapLibre·Cesium 공통.
   * UA/IR/YE/LB/IL-PS를 60s 틱으로 폴링. `source !== liveuamap` IGNORE.
   */
  useEffect(() => {
    // 랜딩 막 아래에서는 통제면 5개 지역을 미리 받지 않는다 — 입장 뒤 첫 요청과 60초 폴링만 나간다
    if (!globeReady || !showUkraineControl || landingCovered) return;
    let cancelled = false;
    const regions = LIVEUAMAP_CONTROL_REGION_IDS;
    setUkraineOccupiedStatus((prev) => (prev === "ok" ? prev : "loading"));

    const pullTerritory = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      await Promise.all(
        regions.map(async (region) => {
          // 교차확인 원문 패널(loadFrontMap)과 같은 지역 요청을 나눠 쓴다 — 지역별 2회 중복 방지
          const body = await fetchLiveuamapRegionOccupied(region);
          if (body?.source === "liveuamap" && body.occupied?.features?.length) {
            liveuaTerritoryByRegionRef.current[region] = body.occupied.features as FeatureCollection["features"];
          }
        }),
      );
      if (cancelled) return;
      const features = regions.flatMap(
        (r) => liveuaTerritoryByRegionRef.current[r] ?? [],
      );
      const fc: FeatureCollection | null = features.length
        ? { type: "FeatureCollection", features }
        : null;
      // 60초마다 같은 통제면이 와도 GeoJSON 참조를 바꾸지 않는다
      setLiveuaControlGeoJson((prev) => (sameContent(prev, fc) ? prev : fc));
      if (fc) {
        setUkraineOccupiedGeoJson((prev) => (sameContent(prev, fc) ? prev : fc));
        setUkraineOccupiedStatus((prev) => (prev === "ok" ? prev : "ok"));
      } else {
        setUkraineOccupiedStatus((prev) => (prev === "error" ? prev : "error"));
      }
    };

    void pullTerritory();
    const stop = visibleInterval(() => {
      void pullTerritory();
    }, 60_000);
    return () => {
      cancelled = true;
      stop();
    };
  }, [globeReady, landingCovered, showUkraineControl]);

  useEffect(() => {
    if (!globeReady || (!showNeptun && !showNeptunPreviousTrails)) return;
    // 부팅 직후 유휴 프리페치가 이미 받았으면 새로 받지 않는다(알림 해제 누락 방지를 위해 10초까지만 재사용)
    void prefetchNeptun({ maxAgeMs: 10_000 });
  }, [globeReady, showNeptun, showNeptunPreviousTrails]);

  useEffect(() => {
    if (suppressAutoRegionZoomRef.current) return;
    // 지정학 히어로는 전선/NEPTUN 레이어가 기본 ON — 가용성만으로 우크라 줌하면
    // 전역 궤도 초입을 깨뜨린다. 유저가 OFF→ON으로 켠 경우에만 자동 줌.
    const ukraineTurnedOn = showUkraineControl && !prevUkraineLayerOnRef.current;
    const neptunTurnedOn = showNeptun && !prevNeptunLayerOnRef.current;
    if (!autoRegionZoomSeededRef.current) {
      autoRegionZoomSeededRef.current = true;
      prevUkraineLayerOnRef.current = showUkraineControl;
      prevNeptunLayerOnRef.current = showNeptun;
      return;
    }
    prevUkraineLayerOnRef.current = showUkraineControl;
    prevNeptunLayerOnRef.current = showNeptun;
    if (!ukraineTurnedOn && !neptunTurnedOn) return;
    if (ukraineTurnedOn && (viinaMeta?.available || ukraineOccupiedStatus === "ok")) {
      ukraineZoomPendingRef.current = true;
    }
    if (neptunTurnedOn) {
      neptunZoomPendingRef.current = true;
    }
    immediateUntilRef.current = Date.now() + 1800;
  }, [showNeptun, showUkraineControl, ukraineOccupiedStatus, viinaMeta?.available, immediateUntilRef]);

  useEffect(() => {
    if (!showUkraineControl) {
      setUkraineSettlements([]);
      ukraineSettlementsLoadedRef.current = false;
      return;
    }
    const tier = getStableLodTier(layerLodTierRef.current, layerAltitude);
    if (
      (tier === "near" || tier === "village") &&
      ukraineSettlementsSourceRef.current.length > 0
    ) {
      setUkraineSettlements(ukraineSettlementsSourceRef.current);
      ukraineSettlementsLoadedRef.current = true;
    } else {
      setUkraineSettlements([]);
      ukraineSettlementsLoadedRef.current = false;
    }
  }, [layerAltitude, showUkraineControl]);

  const globeLod = useMemo(() => {
    const nextTier = getStableLodTier(layerLodTierRef.current, layerAltitude);
    layerLodTierRef.current = nextTier;
    return globeLodFromTier(nextTier, labelLanguage === "en" ? "en" : "ko");
  }, [layerAltitude, labelLanguage]);

  /**
   * 지도 위 상황 콜아웃 — 줌아웃 기본 화면에서는 이름표만 두고,
   * 지도를 지역 단위로 당기면 설명까지 펼친다(globals.css).
   * 마커 DOM을 다시 만들지 않도록 documentElement에 표시만 바꿔 둔다.
   */
  useEffect(() => {
    const detail = globeLod.tier !== "global" && globeLod.tier !== "continent";
    document.documentElement.dataset.calloutDetail = detail ? "on" : "off";
  }, [globeLod.tier]);

  const {
    polygons: gpsJamPolygons,
    cellCount: gpsJamCellCount,
    date: gpsJamDate,
    status: gpsJamStatus,
    mode: gpsJamMode,
    surgeZones: gpsJamSurgeZones,
    realtime: gpsJamRealtime,
  } = useGpsJamLayer({ enabled: showGpsInterference });
  /** NOAA SWPC Kp · G 등급 — GPS 재밍을 지자기 폭풍 오탐과 구분하는 문구 */
  const gpsJamSpaceWeather = useSpaceWeatherContext(showGpsInterference);

  /** GPS 재밍 급증 권역 카드 — 누르면 그 권역으로 날아간다 */
  const onGpsJamSurgeFly = useCallback(
    (lat: number, lng: number) => unifiedFlyTo(lat, lng, 0.45, 900),
    [unifiedFlyTo],
  );

  const viinaDisplay = useMemo(
    () =>
      selectViinaPolygons(
        ukraineControl,
        ukraineControlOverview,
        layerViewState,
        layerAltitude,
        globeLod.tier,
      ),
    [ukraineControl, ukraineControlOverview, layerViewState, layerAltitude, globeLod.tier],
  );

  /** Intel VIINA 탭 — 전선 레이어 ON과 분리. 우크라 전장 내비 또는 frontline-live 패키지에서만 */
  const showViinaIntel = useMemo(() => {
    if (isEconomyViewer || !viinaMeta?.available) return false;
    if (viewUi.defaultIntelTab === "viina") return true;
    return isUkraineNavId(regionNavSelection?.id ?? "");
  }, [
    isEconomyViewer,
    regionNavSelection?.id,
    viinaMeta?.available,
    viewUi.defaultIntelTab,
  ]);

  const viinaFrontEvents = useMemo(() => {
    if (!showViinaIntel || !showUkraineControl) return [];
    return buildViinaFrontEvents([...viinaDisplay.contestedZones, ...viinaDisplay.ruZones]).slice(
      0,
      200,
    );
  }, [
    showViinaIntel,
    showUkraineControl,
    viinaDisplay.contestedZones,
    viinaDisplay.ruZones,
  ]);

  /** NEPTUN — useNeptunGlobeLayer (스트림·뷰포트·궤적·마커) */
  const {
    neptunFetchEnabled,
    neptunThreats,
    neptunArchivedThreats,
    neptunAlerts,
    neptunLive,
    neptunStatus,
    neptunError,
    neptunServerTime,
    neptunAlertCount,
    neptunRenderMode,
    visibleNeptunThreats,
    visibleNeptunArchived,
    neptunPathElevation,
    stableNeptunLivePaths,
    stableNeptunArchivedPaths,
    neptunHtmlMarkers,
    neptunImpactHtmlMarkers,
    neptunImpactInView,
  } = useNeptunGlobeLayer({
    showNeptun,
    showNeptunPreviousTrails,
    showUkraineControl,
    /** 드론·미사일·폭탄은 Cesium 공중 엔티티만 — MapLibre 경로/HTML 배지 OFF */
    maplibreNeptunVisuals: false,
    layerViewState,
    globeTier: globeLod.tier,
    isCameraMoving,
    immediateUntilRef,
  });

  /** AIS · OpenSky/ADS-B · NEPTUN 클릭 → Cesium 줌인·팔로우 */
  const {
    tracking: gevTracking,
    followCamera: gevFollowCamera,
    hud: gevHud,
    trackPath: gevTrackPath,
    contacts: gevContacts,
    stopTracking: stopGevTracking,
    toggleFollow: toggleGevFollow,
  } = useGevLiveTrack({
    selected,
    setSelected,
    aisVessels,
    milAircraft,
    civAircraft,
    neptunThreats: visibleNeptunThreats,
    flyTo: unifiedFlyTo,
    isCameraMovingRef,
    labelLanguage,
  });

  /** 전선 레이어 ON 또는 우크라이나 극동부를 확대해 볼 때 하단 UI 전환 */
  /**
   * 좌하단 텔레그램 OSINT 미니 패널 — 우측 속보/선택과 독립.
   * (다른 크롬을 위로 밀지 않음 · ✕로만 닫기)
   */
  const telegramMiniPanelVisible = false;

  const isUkraineTheaterFocus = useMemo(() => {
    if (showUkraineControl) return true;
    if (!isInUkraineTheater(filterCenter.lat, filterCenter.lng)) return false;
    return layerAltitude <= 1.1;
  }, [filterCenter.lat, filterCenter.lng, layerAltitude, showUkraineControl]);

  /** VIINA 근접 줌 — 폴리곤 raycast·라벨 부하 완화 구간 */
  const isViinaCloseZoom =
    globeLod.tier === "near" || globeLod.tier === "village";

  /** VIINA 근접 줌 — 폴리곤 fill 레이캐스트 제외 (수천 정점 hover 피킹 방지) */
  const mapInteractiveLayerIds = useMemo(() => {
    const blocFills: string[] = [];
    if (isConflictViewer) {
      if (showFactionColors && factionMode === "west") {
        blocFills.push("axis-satellite-countries-fill");
        blocFills.push("axis-hub-countries-fill");
      }
      if (showAlliedBlocs) blocFills.push("allied-bloc-countries-fill");
      if (showSwingBlocs) blocFills.push("swing-bloc-countries-fill");
    }
    const core =
      isViinaCloseZoom && showUkraineControl
        ? (["map-points", "map-gem-facilities", "map-paths", "map-rings", "firms-flame", "liveua-strikes", "flash-neon"] as const)
        : ([
            "map-points",
            "map-gem-facilities",
            "map-paths",
            "map-polygons-fill",
            "map-rings",
            "firms-flame",
            "liveua-strikes",
            "flash-neon",
          ] as const);
    return [...core, ...blocFills];
  }, [
    factionMode,
    isConflictViewer,
    isViinaCloseZoom,
    showAlliedBlocs,
    showFactionColors,
    showSwingBlocs,
    showUkraineControl,
  ]);

  const transportLod = useMemo(
    () => getTransportLod(layerAltitude),
    [layerAltitude],
  );

  const globeTextures = useMemo(() => getGlobeTextures(basemapMode), [basemapMode]);
  const isVectorBaseMap = globeTextures.vectorBase;

  const {
    paths: railPaths,
    loading: transportLoading,
    error: transportError,
  } = useViewportPaths({
    layer: "railroads",
    enabled: showRailGlow && transportLod.maxRailroads > 0,
    lat: layerViewState.lat,
    lng: layerViewState.lng,
    // global tier의 radiusDeg=0은 전역 조회용이지만, 가까운 노선 우선 정렬을 위해 최소 반경 부여
    radiusDeg:
      transportLod.radiusDeg > 0
        ? transportLod.radiusDeg
        : globeLod.tier === "global"
          ? 55
          : 28,
    tier: globeLod.tier,
    max: transportLod.maxRailroads,
    maxScalerank: transportLod.railMaxScalerank,
    arterialMaxRank: transportLod.arterialMaxRank,
  });

  const [viewportCountries, setViewportCountries] = useState<CountryFeature[]>([]);

  useEffect(() => {
    if (isVectorBaseMap) {
      setViewportCountries([]);
      return;
    }
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        lat: String(Math.round(layerViewState.lat * 10) / 10),
        lng: String(Math.round(layerViewState.lng * 10) / 10),
        radius: String(VIEWPORT_RADIUS_BY_TIER[globeLod.tier]),
        tier: globeLod.tier,
        max: String(COUNTRY_POLYGON_MAX_BY_TIER[globeLod.tier]),
      });
      void fetch(`/api/layers/viewport-countries?${params}`, {
        cache: "no-store",
        signal: ac.signal,
      })
        .then(async (res) => {
          if (!res.ok) return;
          const payload = (await res.json()) as { countries?: CountryFeature[] };
          if (ac.signal.aborted) return;
          setViewportCountries(Array.isArray(payload.countries) ? payload.countries : []);
        })
        .catch(() => undefined);
    }, 400);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [globeLod.tier, isVectorBaseMap, layerViewState.lat, layerViewState.lng]);

  // global(radiusDeg=0): 뷰포트 컷 없이 scalerank·거리 순으로 전 세계 균등 배분
  const pathRadiusDeg = globeLod.radiusDeg;

  // 매 렌더 새 객체로 넘기면 보이는 고정 지점 계산이 매번 다시 돌고, 그 뒤로 이어지는 지도 속성이 전부 새로 만들어진다.
  const gemShow = useMemo(
    () => ({
      showGemCoalPlants,
      showGemCoalMines,
      showGemCoalTerminals,
      showGemNuclear,
      showGemSolar,
      showGemWind,
      showGemHydro,
      showGemGeothermal,
      showGemBioenergy,
      showGemOilGasPlants,
      showGemOilGasExtraction,
      showGemIronOre,
      showGemCement,
      showGemSteel,
      showGemChemicals,
    }),
    [
      showGemCoalPlants,
      showGemCoalMines,
      showGemCoalTerminals,
      showGemNuclear,
      showGemSolar,
      showGemWind,
      showGemHydro,
      showGemGeothermal,
      showGemBioenergy,
      showGemOilGasPlants,
      showGemOilGasExtraction,
      showGemIronOre,
      showGemCement,
      showGemSteel,
      showGemChemicals,
    ],
  );

  const staticLayers = useGlobeStaticLayers({
    viewState: layerViewState,
    globeTier: globeLod.tier,
    radiusDeg: pathRadiusDeg,
    viewerMode,
    showDisputeBoundaries: showAnyDisputeOverlay && globeReady,
    showLsibBoundary: showLsibBoundary && globeReady,
    showShippingLanes,
    showSubmarineCables,
    showSubmarineTunnels,
    showOilPipelines,
    showGasPipelines,
    showLngTerminals,
    showOilRefineries,
    showDams,
    showSubseaPipelines,
    gemShow,
    showLogisticsRisk,
    showCriticalNodes,
    showMilitaryBases,
    showRokMilitaryBases,
    showJapanMilitaryBases,
    showTaiwanMilitaryBases,
    showPhilippinesMilitaryBases,
    showAustraliaMilitaryBases,
    showEasternNatoMilitaryBases,
    showMissileSilos,
    showStrategicMissileBases,
    showMissileTestSites,
    showMissileSiloFields,
    showResources,
    showCableLandings: showSubmarineCables,
    showNuclearSites,
    showInternetExchanges,
    showRefugeeCamps,
    showUcdpEvents,
    showAiDataCenters,
    showEconomicCenters,
    showSanctionsEntities,
    showSpaceLaunches,
    showIntelHotspots,
    showConflictZones: showConflictZones && globeReady,
    showArmsEmbargo,
    reloadToken: syncGeneration,
  });

  const {
    visibleDisputeBoundaries,
    visibleLsibBoundary,
    visibleShipping,
    visibleCables,
    visibleOilPipelines,
    visibleGasPipelines,
    visibleSubseaPipelines,
    visibleStaticPoints,
    visibleMilitaryBaseAreas,
    visibleMissileSiloFields,
    visibleResourceDeposits,
    visibleConflictZones,
    visibleArmsEmbargoZones,
    disputeOverviews,
    counts: staticCounts,
  } = staticLayers;

  /** IMF PortWatch graph sample routes (A* through chokepoints) — overlays Benden lanes */
  const maritimeRoutePaths = useMaritimeRoutePaths(showShippingLanes);

  /**
   * 국가 면·분쟁 구역(해칭)·오버레이 폴리곤·무기금수 프레임 memo 묶음.
   * useDisputeZoneLayers 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useDisputeZoneLayers.ts
   */
  const {
    countryPolygonData,
    overlayPolygonData,
    disputeZonePaths,
    disputeFromPath,
    conflictZoneFromPath,
    disputeZoneOutlineCount,
    armsEmbargoFramePaths,
    conflictClusterPoints,
  } = useDisputeZoneLayers({
    data,
    isEconomyViewer,
    isConflictViewer,
    globeReady,
    showWarZones,
    showDiplomaticTension,
    showMilitaryBases,
    showMissileSiloFields,
    showResources,
    showGpsInterference,
    showArmsEmbargo,
    showConflictZones,
    showAnyDisputeOverlay,
    filterCenter,
    layerViewState,
    globeLod,
    gpsJamPolygons,
    isVectorBaseMap,
    viewportCountries,
    visibleMilitaryBaseAreas,
    visibleMissileSiloFields,
    visibleResourceDeposits,
    visibleConflictZones,
    visibleArmsEmbargoZones,
  });

  /**
   * 안정화 오버레이 폴리곤·우크라이나 전선·축/동맹/지경학 블록 GeoJSON memo 묶음.
   * useBlocPolygonLayers 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useBlocPolygonLayers.ts
   */
  const parseWarExtraCountries = useCallback((raw: unknown) => raw as FeatureCollection, []);
  /** 이스라엘 등 CRINK·위성국 파일에 없는 전쟁 당사국 국경 */
  const { data: warExtraCountriesSource } = useLazyJsonObject<FeatureCollection>(
    "war-extra-countries.json",
    isConflictViewer && globeReady,
    parseWarExtraCountries,
    { deferUntilIdle: true, idleTimeoutMs: 4_000 },
  );

  /** 전쟁 중인 나라(이란 등) — liveuamap 최근 사건이 이어지면 국경 폴리곤을 통제면과 같은 색으로 칠한다 */
  const warCountryFeatures = useMemo(() => {
    if (!isConflictViewer) return [];
    return buildWarCountryFeatures(warCountryIsos(liveuaEvents), [
      axisHubCountriesSource,
      axisSatelliteCountriesSource,
      warExtraCountriesSource,
    ]);
  }, [
    isConflictViewer,
    liveuaEvents,
    axisHubCountriesSource,
    axisSatelliteCountriesSource,
    warExtraCountriesSource,
  ]);

  const {
    polygonData,
    ukraineMacroGeoJson,
    ukraineMicroGeoJson,
    polygonDataWithUkraine,
    axisHubCountriesGeoJson,
    axisSatelliteCountriesGeoJson,
    alliedBlocCountriesGeoJson,
    swingBlocCountriesGeoJson,
  } = useBlocPolygonLayers({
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
  });

  /**
   * ADIZ·축 네트워크·BRI/GTA 교역·전략 회랑·CRINK 인프라 경로 memo 묶음.
   * useStrategicPathLayers 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useStrategicPathLayers.ts
   */
  const {
    eastAsiaAdizPaths,
    axisNetworkPaths,
    briTradePaths,
    gtaInterventions,
    gtaTradePaths,
    strategicCorridorPaths,
    alliedLogisticsCorridorPaths,
    sanctionsEvasionCorridorPaths,
    usDfcSupplyPaths,
    crinkInfraPaths,
    crinkInfraPathCountByCategory,
    crinkInfraStatus,
    crinkInfraVisibilityHint,
  } = useStrategicPathLayers({
    isEconomyViewer,
    eastAsiaAdizFc,
    ultraLite,
    basemapMode,
    layerPrefs,
    showGtaInterventions,
    showEastAsiaAdiz,
    showAxisNetwork,
    showBriTradeConnectivity,
    showStrategicCorridors,
    showAlliedLogisticsCorridors,
    showSanctionsEvasionCorridors,
    showUsDfcSupplyChain,
    labelLanguage,
    activeHubId,
    hubFocusMode,
    axisArmsPayload,
    layerViewState,
    mapZoom,
    globeLod,
  });

  const hubHighlightIsos = useMemo(() => {
    if (!activeHubId) return null;
    const hub = hubById(activeHubId);
    if (!hub) return null;
    const set = new Set<string>([hub.iso]);
    if (hubFocusMode === "ally" && regionNavSelection?.allyCode) {
      set.add(regionNavSelection.allyCode);
    } else {
      for (const a of hub.allies) set.add(a.code);
    }
    return set;
  }, [activeHubId, hubFocusMode, regionNavSelection?.allyCode]);

  const claimRingPoints = useMemo<PulseRingPoint[]>(() => {
    if (!activeHubId || hubFocusMode !== "claim") return [];
    const hub = hubById(activeHubId);
    if (!hub) return [];
    const claims: HubClaim[] = regionNavSelection?.claimId
      ? hub.claims.filter((c) => c.id === regionNavSelection.claimId)
      : hub.claims;
    return claims.map((c) => ({
      pulseKind: "claim" as const,
      id: c.id,
      lat: c.lat,
      lng: c.lng,
      radiusScale: c.radiusScale,
      color: hub.color,
      markerId: `claim-ring-${c.id}`,
      label: c.label,
    }));
  }, [activeHubId, hubFocusMode, regionNavSelection?.claimId]);

  const frictionRingPoints = useMemo<PulseRingPoint[]>(() => {
    if (hubFocusMode !== "regime") return [];
    const ep =
      frictionEpisodeBrief ??
      (regimeSelectedEpisodeId ? frictionEpisodeById(regimeSelectedEpisodeId) : null);
    if (!ep) return [];
    return [
      {
        pulseKind: "friction" as const,
        id: ep.id,
        lat: episodeLat(ep),
        lng: episodeLng(ep),
        radiusScale: ep.radiusScale,
        color: hubColorForLens(ep.lens),
        markerId: `friction-ring-${ep.id}`,
        label: ep.title,
      },
    ];
  }, [frictionEpisodeBrief, hubFocusMode, regimeSelectedEpisodeId]);

  /** 미사일·발사체 낙하 위험구역 — launchHazards(두 API 합본) + 실제 NAVAREA 지오메트리.
   * 에피소드 오버레이·레이어 패널·호버·클릭이 모두 같은 목록을 본다. */
  const launchHazardZones = useMemo(
    () => buildLaunchHazardZones(launchHazards, navareaFeatures),
    [launchHazards, navareaFeatures],
  );

  /**
   * 마찰·영유권 에피소드 / 함정이동 / 훈련 / 전략태세 오버레이 memo —
   * useEpisodePostureOverlays 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useEpisodePostureOverlays.ts
   */
  const {
    activeFrictionEpisode,
    frictionWarZonePaths,
    frictionPinMarkers,
    frictionStageMarkers,
    combinedShipMovesMap,
    combinedMilitaryExercises,
    shipMoveHtmlMarkers,
    shipMovePulseRings,
    shipMoveTrailPaths,
    ukmtoHatchPaths,
    navareaHatchPaths,
    militaryZonePaths,
    launchHazardPaths,
    exerciseHatchPaths,
    plaIncursionHeatPaths,
    displayMilitaryExercises,
    exerciseHtmlMarkers,
    financialHubMarkers,
    strategicPostureMarkers,
    strategicOverviewCalloutMarkers,
    strategicSupportPaths,
    reefWatchFeatureMarkers,
    reefWatchTrafficMarkers,
  } = useEpisodePostureOverlays({
    mapZoom,
    labelLanguage,
    isEconomyViewer,
    isMaritimeView,
    isConflictViewer,
    hubFocusMode,
    frictionEpisodeBrief,
    regimeSelectedEpisodeId,
    frictionActiveStageId,
    shipMovesMap,
    shipMovesTimeline,
    shipMovesTrailMode,
    shipMovesFocusGroupKey,
    showShipMovesLayer,
    crossStraitSignal,
    militaryExercises,
    ukmtoIncidents,
    navareaFeatures,
    launchHazardZones,
    milAircraft,
    aisVessels,
    reefWatch,
    showUkmtoIncidents,
    showNavareaWarnings,
    showMilitaryWarningZones,
    showLaunchHazards,
    showMilitaryExercises,
    showEastAsiaAdiz,
    showMilitaryActivity,
    showAis,
    showReefWatch,
  });

  const scoredEvents = useMemo(() => scoreEvents(gdeltEvents), [gdeltEvents]);

  const scoredCyberEvents = useMemo(() => scoreEvents(cyberEvents), [cyberEvents]);
  const scoredElectionEvents = useMemo(() => scoreEvents(electionEvents), [electionEvents]);

  const localDisputeAlerts = useMemo(
    () => pickDisputeAlerts(data.disputes ?? [], { limit: 12 }),
    [data.disputes],
  );

  const regionFilteredEvents = useMemo(
    () => filterEventsByNavSelection(scoredEvents, regionNavSelection),
    [scoredEvents, regionNavSelection],
  );

  const theaterFocusConfig = useMemo(
    () => (regionNavSelection ? theaterFocusFromNav(regionNavSelection) : null),
    [regionNavSelection],
  );

  const gdeltMenuCoreAlerts = useMemo(
    () => pickMenuCoreAlerts(scoredEvents, { limit: 12 }),
    [scoredEvents],
  );

  useEffect(() => {
    if (shouldCloseLocalForGdelt(showGdeltLayers)) {
      setShowLocalAlertPanel(false);
      setShowGdeltAlertPanel(showGdeltLayers);
    }
  }, [showGdeltLayers]);

  useEffect(() => {
    const { local, gdelt } = shouldClosePanelOnDataError({
      loadError,
      gdeltError,
      showGdeltLayers,
    });
    if (local) setShowLocalAlertPanel(false);
    if (gdelt) setShowGdeltAlertPanel(false);
  }, [loadError, gdeltError, showGdeltLayers]);

  useEffect(() => {
    if (!showAnyDisputeOverlay || showGdeltLayers || loadError || isLoading) return;
    if (localDisputeAlerts.length > 0) setShowLocalAlertPanel(true);
  }, [showAnyDisputeOverlay, showGdeltLayers, loadError, isLoading, localDisputeAlerts.length]);

  const { byChokeId: portWatchByChokeId } = usePortWatchObservations();
  const assetTickerSnapshot = useLogisticsAssetTickers(showLogisticsRisk && showLogisticsStress);

  const {
    bottomAlertPanel,
    gdeltTierPins,
    staticGlobePoints,
    chokeGlowColorById,
  } = useAlertDisplayModel({
    scoredEvents,
    gdeltMenuCoreAlerts,
    localDisputeAlerts,
    showGdeltLayers,
    showAnyDisputeOverlay,
    gdeltError,
    gdeltLoading,
    loadError,
    isLoading,
    showLocalAlertPanel,
    showGdeltAlertPanel,
    showGdeltAlliance,
    showGdeltProtests,
    layerViewState,
    ultraLite,
    econNavSelection,
    visibleStaticPoints,
    showLogisticsRisk,
    showLogisticsStress,
    ukmtoIncidents,
    portWatchByChokeId,
    assetTickerSnapshot,
  });

  const disguisedOverlayVessels = useMemo(
    () =>
      gfwDarkFleetVessels.length > 0
        ? [...disguisedVessels, ...gfwDarkFleetVessels]
        : disguisedVessels,
    [disguisedVessels, gfwDarkFleetVessels],
  );

  const {
    airportPortHtmlMarkers,
    chokeGlowRings,
    deployedCarrierCount,
    usCarrierLabelOffsets,
    usCarrierHtmlMarkers,
    // 항공기·선박은 symbol 레이어로 그리므로 *HtmlMarkers(사본) 대신 원본 포인트를 쓴다
    milDisplayPoints,
    civDisplayPoints,
    aisDisplayPoints,
  } = useLiveOverlayMarkers({
    staticGlobePoints,
    showLogisticsRisk,
    chokeGlowColorById,
    usCarriers,
    foreignCarriers,
    aisVessels,
    // 위장선 레이어에는 AIS_Tracker 시드 뒤에 GFW 다크 선단 이벤트(토큰 있을 때만)를 섞는다.
    // 기존 AIS 2,500척 상한 경로(aisVessels)는 그대로다.
    disguisedVessels: disguisedOverlayVessels,
    isEconomyViewer,
    isLiveViewer,
    showUsCarriers,
    showGpsInterference,
    showMilitaryActivity,
    showAirTraffic,
    showAis,
    showAisMilitary,
    showAisCommercial,
    showDisguisedVessels,
    milAircraft,
    civAircraft,
    globeLodTier: globeLod.tier,
    layerViewState,
    // Ultra-Lite는 레이어 강제 OFF만 하고 마커 상한엔 관여하지 않았다 → 연동
    ultraLite,
  });

  const aircraftTrackHex =
    selected?.kind === "mil" ? selected.item.hex : null;
  const aisTrackMmsi = selected?.kind === "ais" ? selected.item.mmsi : null;

  const {
    aircraftSymbols,
    visibleFirmsFires,
    firmsCombatFireIds,
    firmsDisplayPoints,
    firmsCombatInView,
    gdeltTensionTags,
    ukraineGdeltNeonMarkers,
    globeDisplayPoints,
    reconOrbitPaths,
    conflictClusterRings,
    rawTensionHeatmaps,
    newsStreamNeonMarkers,
    newsInsightCalloutMarkers,
  } = useFirmsTheaterDisplayModel({
    milDisplayPoints,
    civDisplayPoints,
    selectedHex: aircraftTrackHex,
    firmsFires,
    showFirmsFires,
    showWarZones,
    showConflictZones,
    disputes: data.disputes ?? [],
    visibleConflictZones,
    showUkraineControl,
    showTzevaAdom,
    tzevaAdomActive,
    showNewfeedsIranAttacks,
    newfeedsAttacks,
    globeLodTier: globeLod.tier,
    layerViewState,
    scoredEvents,
    showGdeltWar,
    showGdeltDiplomatic,
    showGdeltProtests,
    showGdeltOceanCompetition,
    ultraLite,
    staticGlobePoints,
    conflictClusterPoints,
    claimRingPoints,
    frictionRingPoints,
    shipMovePulseRings,
    chokeGlowRings,
    selected,
    isCompactUi,
    isEconomyViewer,
    newsStreamPayload,
    newsInsightCallout,
    layerAltitude,
  });

  /**
   * 사건 마커 (중국 theater · 북한 미사일 · 러시아 타격 · 유럽 드론 · conflict events) —
   * useIncidentMarkers 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useIncidentMarkers.ts
   */
  const {
    chinaTheaterIncidentMarkers,
    koreaMissileIncidentMarkers,
    russiaStrikeIncidentMarkers,
    europeDroneIncidentMarkers,
    conflictEventMarkers,
  } = useIncidentMarkers({
    scoredEvents,
    crossStraitSignal,
    newsStreamPayload,
    newfeedsAttacks,
    intelDisconfirmCorpus,
    layerViewState,
    globeLodTier: globeLod.tier,
    layerPrefs,
    lang: layerPrefs.labelLanguage === "en" ? "en" : "ko",
    showChinaTaiwanIncidents,
    showChinaJapanIncidents,
    showChinaPhilippinesIncidents,
    showUsChinaIncidents,
    showNorthKoreaMissileTests,
    showUkraineStrikesOnRussia,
    showEuropeDroneIncidents,
    showConflictEvents,
    showConflictTheaterIran,
    showConflictTheaterKorea,
    showConflictTheaterYemen,
    showConflictTheaterLebanon,
    showConflictTheaterSyria,
    showConflictTheaterTaiwan,
    showConflictTheaterUkraine,
    showConflictTheaterKuril,
    showConflictTheaterBaltic,
    showConflictTheaterBlackSea,
    showConflictTheaterJapan,
    showConflictTheaterCaucasus,
    showConflictTheaterCentralAsia,
  });

  /** 앰비언트 사운드 셀렉터 — useAmbientSoundSelectors 훅으로 추출 (분리 2단계) */
  const episodeAmbientCenter = useMemo(
    () =>
      activeFrictionEpisode
        ? { lat: episodeLat(activeFrictionEpisode), lng: episodeLng(activeFrictionEpisode) }
        : null,
    [activeFrictionEpisode],
  );
  const { conflictAmbient: soundConflictAmbient, economyAmbient: soundEconomyAmbient } =
    useAmbientSoundSelectors({
      isEconomyViewer,
      globeTier: globeLod.tier,
      layerViewState,
      filterCenter,
      episodeCenter: episodeAmbientCenter,
      disputes: data.disputes ?? [],
      showAnyDisputeOverlay,
      showWarZones,
      showDiplomaticTension,
      showOilPipelines,
      showGasPipelines,
      showAiDataCenters,
      showInternetExchanges,
      showShippingLanes,
      showLngTerminals,
      showEconomicCenters,
    });

  const handleHtmlMarkerHover = useCallback((point: GlobeDisplayPoint | null) => {
    if (isCompactUi) {
      setHoveredPoint(null);
      return;
    }
    setHoveredPoint(point);
  }, [isCompactUi]);

  const handleGlobeMouseMove = useCallback((coords: { lat: number; lng: number } | null) => {
    if (isCompactUi) {
      setHoverGlobeCoords(null);
      return;
    }
    setHoverGlobeCoords(coords);
  }, [isCompactUi]);

  const handleMapPointerMove = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (isCompactUi) return;
    const section = mapSectionRef.current;
    if (!section) return;
    const rect = section.getBoundingClientRect();
    setHoverPointer({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  }, [isCompactUi]);

  const handleMapPointerLeave = useCallback(() => {
    setHoverPointer(null);
    setHoverGlobeCoords(null);
    setHoveredNeptunThreat(null);
  }, []);

  const {
    gdeltTagHtmlMarkers,
    telegramNeonMarkers,
    situationCalloutMarkers,
    casualtySkullMarkers,
    visibleCasualtySkullMarkers,
    nuclearStockpileMarkers,
    safecastGaugesGeoJson,
    ukraineSettlementHtmlMarkers,
  } = useSituationHtmlMarkers({
    isEconomyViewer,
    isMaritimeView,
    isCompactUi,
    labelLanguage,
    gdeltTensionTags,
    showTelegramOsint,
    telegramAlerts,
    globeLodTier: globeLod.tier,
    filterCenter,
    showUkraineControl,
    showWarZones,
    showDiplomaticTension,
    showTzevaAdom,
    showNewfeedsIranAttacks,
    mediazonaCasualties,
    showUcdpEvents,
    staticGlobePoints,
    hoveredPolygon,
    hoveredPath,
    showNuclearSites,
    showNuclearStockpiles,
    mapZoom,
    ukraineSettlements,
    viinaDisplay,
    layerViewState,
  });

  /** MapLibre HTML · Cesium 공용 — 국가→메가→도시→마을 줌 LOD */
  const labelPlaces = useMemo(() => {
    if (!showCityLabels) return [];
    const filtered = filterObservePlaceLabels(
      data.places ?? [],
      layerViewState,
      layerViewState.altitude,
    );
    if (showUkraineControl) {
      return filtered.filter((place) => !isInUkraineTheater(place.lat, place.lng));
    }
    return filtered;
  }, [data.places, layerViewState, showCityLabels, showUkraineControl]);

  const rawGlobeLabels = useMemo<GlobeLabel[]>(
    () =>
      labelPlaces.map((place) => ({
        ...place,
        labelKind: "place" as const,
      })),
    [labelPlaces],
  );

  /** 에너지 시설 지진·열점 이상 — 지도 마커와 상황판 패널이 같은 응답을 쓴다. 평시에는 빈 목록이다.
   * 첫 화면 뒤로 미룬다(첫 페인트 때 /api/layers/energy-anomalies 요청을 겹치지 않게). */
  const energyAnomalies = useEnergyAnomalies(desktopHeavyReady);
  /**
   * 긴급공시·무기수출 — 우측 도크 「긴급공시·무기수출」 칸과 시안 Flash 감시자가 같은 응답을 쓴다.
   * 도크 칸을 열지 않아도 새 긴급공시·무기수출 공고가 들어오면 시안 배너로 알리려고 여기서 받는다.
   * 두 응답은 첫 화면이 그려진 뒤로 미룬다.
   */
  const filingLive = useSecDscaLive(desktopHeavyReady && !mobileFlashBlocked);
  useEffect(() => {
    if (mobileFlashBlocked) return;
    noteFilingSnapshot({
      sec: filingLive.sec.kind === "ok" ? filingLive.sec.payload.items : null,
      dsca: filingLive.dsca.kind === "ok" ? filingLive.dsca.payload.items : null,
    });
  }, [filingLive.sec, filingLive.dsca, mobileFlashBlocked]);
  /** 시안 Flash 배너에 원문·A4 레코드가 없으면 「긴급공시·무기수출」 도크 칸을 연다 */
  useEffect(() => {
    return subscribeFilingsDock(() => {
      const req = getFilingsDockRequest();
      if (req) {
        // 2026-12-26: 도크가 하단 서랍 안으로 옮겨져 요청 시 서랍도 함께 연다
        setDockOpenRequest({ id: req.id, nonce: req.nonce });
        setIntelSheetOpen(true);
      }
    });
  }, []);
  /** 교차 조건 경보 배너를 누르면 시장 보드를 열어 그 안의 조건 칸을 보여 준다 */
  useEffect(() => {
    return subscribeConditionalRulesPanel(() => {
      if (getConditionalRulesPanelRequest()) setMarketBoardOpen(true);
    });
  }, []);
  /** 개별 자산 Flash·물리 신호 배너를 누르면 시장 보드를 열어 자산 상세 카드·시차 레이더로 이어진다 */
  useEffect(() => {
    return subscribeAssetCard(() => {
      if (getAssetCardRequest()) setMarketBoardOpen(true);
    });
  }, []);
  const energyAnomalyMarkers = useMemo(
    () =>
      energyAnomalyToHtmlMarkers(
        energyAnomalies.state.kind === "ok" ? energyAnomalies.state.anomalies : null,
      ),
    [energyAnomalies.state],
  );
  /** 지상 시설 3D 연동 — 같은 이상 응답을 지도 안 3D 시설 경고색·카드에 내려보낸다.
   *  매 렌더 새 배열을 만들면 useGlobeMapGlobeProps 메모가 깨지므로 상태별로 고정한다. */
  const groundEnergyAnomalies = useMemo<EnergyAnomaly[]>(
    () =>
      energyAnomalies.state.kind === "ok"
        ? energyAnomalies.state.anomalies
        : EMPTY_GROUND_ENERGY_ANOMALIES,
    [energyAnomalies.state],
  );

  /**
   * 교차확인 — FIRMS 위성 열감지와 실제 보도 사건이 25km·24h 안에 겹치는 지점만.
   * 겹침이 없으면 빈 배지 — 가짜 교차확인 0건. 링은 0.75px 반투명 아이보리/금색 하나만.
   */
  const firmsCrossCheckMarkers = useMemo<FirmsCrossCheckHtmlMarker[]>(() => {
    if (!showFirmsFires || !showConflictEvents) return [];
    const fires = visibleFirmsFires.map((f) => ({
      id: f.id,
      lat: f.lat,
      lng: f.lng,
      acqDate: f.acqDate,
      acqTime: f.acqTime,
      frp: f.frp,
    }));
    const events = conflictEventMarkers.map((m) => {
      const heading = warEventHeading(m.category);
      return {
        id: m.clusterId,
        lat: m.lat,
        lng: m.lng,
        atIso: m.lastConfirmedAt || m.firstSeenAt || null,
        category: m.category,
        headingKo: heading.ko,
        headingEn: heading.en,
        title: labelLanguage === "en" ? m.titleEn : m.titleKo,
        sourceName: m.sources[0]?.name ?? null,
        sourceUrl: m.sources.find((s) => s.url)?.url ?? null,
      };
    });
    return buildFirmsEventCrossChecks(fires, events).map((x) => ({
      markerId: x.id,
      displayKind: "firms-crosscheck" as const,
      lat: x.lat,
      lng: x.lng,
      fireId: x.fireId,
      eventId: x.eventId,
      headingKo: x.headingKo,
      headingEn: x.headingEn,
      title: x.title,
      sourceName: x.sourceName,
      sourceUrl: x.sourceUrl,
      distanceKm: x.distanceKm,
      hoursApart: x.hoursApart,
      acqDate: x.acqDate,
      acqTime: x.acqTime,
      eventAt: x.eventAt,
    }));
  }, [showFirmsFires, showConflictEvents, visibleFirmsFires, conflictEventMarkers, labelLanguage]);

  /** 분리 3단계 — points/paths/html 조립 memos → useGlobeOverlayModel */
  const { globePoints, rawGlobePaths, htmlOverlayMarkers } = useGlobeOverlayModel({
    gdeltTierPins,
    scoredCyberEvents,
    scoredElectionEvents,
    showCyberIncidents,
    showElectionEvents,
    visibleDisputeBoundaries,
    visibleLsibBoundary,
    disputeZonePaths,
    frictionWarZonePaths,
    eastAsiaAdizPaths,
    plaIncursionHeatPaths,
    axisNetworkPaths,
    briTradePaths,
    gtaTradePaths,
    strategicCorridorPaths,
    alliedLogisticsCorridorPaths,
    sanctionsEvasionCorridorPaths,
    usDfcSupplyPaths,
    crinkInfraPaths,
    visibleShipping,
    maritimeRoutePaths,
    visibleCables,
    visibleOilPipelines,
    visibleGasPipelines,
    visibleSubseaPipelines,
    railPaths,
    armsEmbargoFramePaths,
    ukmtoHatchPaths,
    navareaHatchPaths,
    militaryZonePaths,
    launchHazardPaths,
    exerciseHatchPaths,
    shipMoveTrailPaths,
    gevTrackPath,
    strategicSupportPaths,
    airportPortHtmlMarkers,
    situationCalloutMarkers,
    visibleCasualtySkullMarkers,
    nuclearStockpileMarkers,
    ukraineSettlementHtmlMarkers,
    usCarrierHtmlMarkers,
    gdeltTagHtmlMarkers,
    newsStreamNeonMarkers,
    newsInsightCalloutMarkers,
    telegramNeonMarkers,
    neptunHtmlMarkers,
    neptunImpactHtmlMarkers,
    frictionPinMarkers,
    frictionStageMarkers,
    exerciseHtmlMarkers,
    financialHubMarkers,
    reefWatchFeatureMarkers,
    reefWatchTrafficMarkers,
    shipMoveHtmlMarkers,
    navalActivityMarkers: navalLayerOn ? navalActivity.markers : EMPTY_LIST,
    landActivityMarkers: landLayerOn ? landActivity.markers : EMPTY_LIST,
    chinaTheaterIncidentMarkers,
    koreaMissileIncidentMarkers,
    russiaStrikeIncidentMarkers,
    europeDroneIncidentMarkers,
    conflictEventMarkers,
    firmsCrossCheckMarkers,
    reconSatelliteMarkers,
    strategicPostureMarkers,
    strategicOverviewCalloutMarkers,
    energyAnomalyMarkers,
  });

  /**
   * GDELT 위치 핀(뉴스 태그·티어 핀) — HTML `<Marker>`에서 MapLibre symbol 레이어로 옮긴 묶음.
   * useGlobeOverlayModel의 htmlOverlayMarkers에서는 뺐고, 여기서 geojson으로 구워 지도에 넘긴다.
   */
  const gdeltPinSymbols = useMemo(
    () => buildGdeltPinSymbolModel([...globePoints, ...gdeltTagHtmlMarkers]),
    [globePoints, gdeltTagHtmlMarkers],
  );

  /**
   * 마커 재스케일·히트맵/라벨/경로 안정화(카메라 이동 중 동결) 묶음.
   * useStableGlobeLayers 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useStableGlobeLayers.ts
   */
  const {
    tensionHeatmaps,
    globeLabels,
    globePaths,
  } = useStableGlobeLayers({
    applyGeneration,
    immediateUntilRef,
    showGtaInterventions,
    showBriTradeConnectivity,
    showStrategicCorridors,
    showAlliedLogisticsCorridors,
    showSanctionsEvasionCorridors,
    showUsDfcSupplyChain,
    layerAltitude,
    isCameraMoving,
    stableNeptunLivePaths,
    stableNeptunArchivedPaths,
    isVectorBaseMap,
    reconOrbitPaths,
    rawTensionHeatmaps,
    casualtySkullMarkers,
    nuclearStockpileMarkers,
    rawGlobeLabels,
    rawGlobePaths,
  });

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({
        width: Math.max(320, Math.floor(width)),
        height: Math.max(420, Math.floor(height)),
      });
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /** 분리 2단계 — AIS/ADS-B/항모 폴링 → useLiveVesselAirPolling */
  const {
    refreshAis,
    refreshMilAircraft,
    refreshCivAircraft,
    refreshUsCarriers,
  } = useLiveVesselAirPolling({
    isCameraMovingRef,
    layerAltitudeRef,
    layerCenterRef,
    isEconomyViewer,
    isConflictViewer,
    isLiveViewer,
    showAis,
    showDisguisedVessels,
    showMilitaryActivity,
    showMilitaryAirCoreOnly,
    showAirTraffic,
    showUsCarriers,
    setAisVessels,
    setAisLoading,
    setAisError,
    setDisguisedVessels,
    setDisguisedLoading,
    setDisguisedError,
    setGfwDarkFleetVessels,
    setGfwDarkFleetAvailable,
    setMilAircraft,
    setMilLoading,
    setMilError,
    setTankerVipSurges,
    setCivAircraft,
    setCivLoading,
    setCivError,
    setUsCarriers,
    setUsCarriersLoading,
    setForeignCarriers,
    onFeedStatus: handleVesselAirFeed,
  });

  /**
   * 군용기·해군 함정 페이드아웃 항적 + 대치·근접 관측 지점.
   * 이미 쌓인 D1 위치 이력(adsb_track_history · ais_position_history)만 읽는다 — 새 유료 API 0원.
   * 레이어가 켜져 있을 때만 5분마다 폴링하고, 초경량(ultraLite)·지경학에서는 끈다.
   */
  const milTrailsActive =
    !isEconomyViewer && !ultraLite && (showMilitaryActivity || (showAis && showAisMilitary));
  const { data: milTrailHistory } = useMilTrackTrails(milTrailsActive);
  /** 꼬리선 감쇠는 시간이 지나면 저절로 옅어진다 — 1분마다 다시 굽는다 */
  const [milTrailNowMs, setMilTrailNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!milTrailsActive) return;
    setMilTrailNowMs(Date.now());
    const id = window.setInterval(() => setMilTrailNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [milTrailsActive]);

  const milTrackOverlay = useMemo<{ trails: FeatureCollection; standoffs: MilStandoff[] }>(() => {
    if (!milTrailsActive || !milTrailHistory) return EMPTY_MIL_TRACK_OVERLAY;
    const nowMs = Math.max(milTrailNowMs, Date.now());
    const milLive = !vesselAirFeed.mil?.stale && !vesselAirFeed.mil?.demo;
    const aisLive = !vesselAirFeed.ais?.stale && !vesselAirFeed.ais?.demo;
    const shipTrailsOn = showAis && showAisMilitary;
    const liveAt = showMilitaryActivity
      ? vesselAirFeed.mil?.asOf ?? vesselAirFeed.mil?.receivedAt ?? vesselAirFeed.ais?.asOf ?? null
      : vesselAirFeed.ais?.asOf ?? vesselAirFeed.ais?.receivedAt ?? null;
    const tracks = buildEffectiveMilTracks({
      aircraft: showMilitaryActivity ? milTrailHistory.aircraft : [],
      ships: shipTrailsOn ? milTrailHistory.ships : [],
      liveAircraft: showMilitaryActivity && milLive ? milAircraft : [],
      liveShips: shipTrailsOn && aisLive ? aisVessels : [],
      liveAt,
      nowMs,
      windowMs: MIL_TRAIL_WINDOW_MS,
    });
    const allTracks = [...tracks.aircraft, ...tracks.ships];
    const trails = buildMilTrailsGeoJson(allTracks, nowMs, MIL_TRAIL_WINDOW_MS);
    const standoffs = detectMilStandoffs(allTracks);
    if (trails.features.length === 0 && standoffs.length === 0) return EMPTY_MIL_TRACK_OVERLAY;
    return { trails, standoffs };
  }, [
    aisVessels,
    milAircraft,
    milTrailHistory,
    milTrailNowMs,
    milTrailsActive,
    showAis,
    showAisMilitary,
    showMilitaryActivity,
    vesselAirFeed.ais?.asOf,
    vesselAirFeed.ais?.demo,
    vesselAirFeed.ais?.receivedAt,
    vesselAirFeed.ais?.stale,
    vesselAirFeed.mil?.asOf,
    vesselAirFeed.mil?.demo,
    vesselAirFeed.mil?.receivedAt,
    vesselAirFeed.mil?.stale,
  ]);


  // 지경학: 군용·전선 레이어가 soft patch 등으로 켜져도 즉시 OFF
  useEffect(() => {
    if (!isEconomyViewer) return;
    if (
      showMilitaryActivity ||
      showMilitaryBases ||
      showRokMilitaryBases ||
      showJapanMilitaryBases ||
      showTaiwanMilitaryBases ||
      showPhilippinesMilitaryBases ||
      showAustraliaMilitaryBases ||
      showEasternNatoMilitaryBases ||
      showUsCarriers ||
      showDisguisedVessels ||
      showWeeklyShipMoves ||
      showReconSatellites ||
      showWarZones ||
      showDiplomaticTension ||
      showGdeltWar ||
      showUkraineControl ||
      showNeptun ||
      showTzevaAdom ||
      showConflictZones ||
      showTelegramOsint
    ) {
      patchLayerPrefsSoft(stripEconomyGeopoliticsPatch({}));
      if (selected?.kind === "recon-sat") setSelected(null);
    }
  }, [
    isEconomyViewer,
    patchLayerPrefsSoft,
    selected,
    showConflictZones,
    showDiplomaticTension,
    showDisguisedVessels,
    showGdeltWar,
    showMilitaryActivity,
    showMilitaryBases,
    showNeptun,
    showRokMilitaryBases,
    showJapanMilitaryBases,
    showTaiwanMilitaryBases,
    showPhilippinesMilitaryBases,
    showAustraliaMilitaryBases,
    showEasternNatoMilitaryBases,
    showReconSatellites,
    showTelegramOsint,
    showTzevaAdom,
    showUkraineControl,
    showUsCarriers,
    showWarZones,
    showWeeklyShipMoves,
  ]);

  /** 분리 2단계 — 텔레그램·Tzeva·NewFeeds 폴링 → useLiveOsintPolling */
  useLiveOsintPolling({
    isCameraMovingRef,
    isEconomyViewer,
    globeReady,
    showTelegramOsint,
    intelSheetOpen,
    viewerChromePreset,
    telegramEmbedMode,
    setTelegramAlerts,
    setTelegramLive,
    setTelegramStatus,
    setTelegramEmbedMode,
    setTelegramNeedsAuth,
    setTelegramSessionExists,
    setTzevaAdomActive,
    setTzevaAdomHistory,
    setTzevaAdomLive,
    setTzevaAdomGeoRestricted,
    setTzevaAdomError,
    setTzevaAdomStatus,
    setNewfeedsAttacks,
    setNewfeedsThreatLabel,
    setNewfeedsLive,
    setNewfeedsError,
    setNewfeedsStatus,
  });

  /**
   * 사이버·선거·GDELT · FIRMS 화재 · UKMTO·NAVAREA·군사훈련 라이브 폴링
   * (+ 선박이동·양안 신호·리프워치 페치) — useLiveGeoFeedPolling 훅으로 추출 (분리 4단계).
   */
  const {
    refreshGdeltEvents,
  } = useLiveGeoFeedPolling({
    /** 폰에서는 지구본·레이어 폴링을 돌리지 않는다(2026-12-21 P0 감사) */
    enabled: !isPhoneUi,
    isCameraMovingRef,
    isEconomyViewer,
    globeReady,
    isCameraMoving,
    layerAltitude,
    layerViewState,
    globeLod,
    applyGeneration,
    immediateUntilRef,
    labelLanguage,
    viewerChromePreset,
    shouldFetchGdeltFeed,
    showCyberIncidents,
    showElectionEvents,
    showFirmsFires,
    showUkmtoIncidents,
    showNavareaWarnings,
    showMilitaryWarningZones,
    showLaunchHazards,
    showShipMovesLayer,
    showMilitaryExercises,
    showEastAsiaAdiz,
    showChinaTaiwanIncidents,
    showReefWatch,
    firmsBboxRef,
    firmsFetchBusyRef,
    setCyberEvents,
    setElectionEvents,
    setGdeltEvents,
    setGdeltLoading,
    setGdeltError,
    setGdeltFetchedAt,
    setFirmsFires,
    setFirmsLoading,
    setFirmsError,
    setUkmtoIncidents,
    setUkmtoStatus,
    setNavareaFeatures,
    setNavareaStatus,
    setLaunchHazards,
    setLaunchHazardsStatus,
    setMilitaryExercises,
    setMilitaryExercisesStatus,
    setShipMovesMap,
    setShipMovesTimeline,
    setShipMovesLoading,
    setShipMovesDisclaimer,
    setCrossStraitSignal,
    setCrossStraitSignalStatus,
    setReefWatch,
    setReefWatchStatus,
  });

  const layerPanelGdeltCounts = useMemo(
    () => ({
      war: gdeltTensionTags.filter((e) => e.eventTier === "war").length,
      diplomatic: gdeltTensionTags.filter((e) => e.eventTier === "diplomatic").length,
      alliance: gdeltTierPins.filter((e) => e.eventTier === "alliance").length,
      protest: gdeltTensionTags.filter((e) => e.eventTier === "protest").length,
    }),
    [gdeltTensionTags, gdeltTierPins],
  );

  const escalationNewsItems = useMemo(
    () => [
      ...(newsStreamPayload?.hero ? [newsStreamPayload.hero] : []),
      ...(newsStreamPayload?.verified ?? []),
      ...(newsStreamPayload?.stateMedia ?? []),
    ],
    [newsStreamPayload?.hero, newsStreamPayload?.verified, newsStreamPayload?.stateMedia],
  );

  /** 상단 검색용 — hero·flash·verified·stateMedia (id 중복 제거) */
  const newsSearchPool = useMemo(() => {
    const seen = new Set<string>();
    const out: NewsStreamItem[] = [];
    for (const item of [
      ...(newsStreamPayload?.hero ? [newsStreamPayload.hero] : []),
      ...(newsStreamPayload?.flashHeroes ?? []),
      ...(newsStreamPayload?.verified ?? []),
      ...(newsStreamPayload?.stateMedia ?? []),
    ]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  }, [
    newsStreamPayload?.flashHeroes,
    newsStreamPayload?.hero,
    newsStreamPayload?.stateMedia,
    newsStreamPayload?.verified,
  ]);

  const placeSearchIndex = useMemo(
    () => createPlaceSearchIndex(data.places ?? []),
    [data.places],
  );

  const newsSearchIndex = useMemo(
    () => createNewsSearchIndex(newsSearchPool),
    [newsSearchPool],
  );

  const newsKeywordCatalog = useMemo(
    () => buildNewsKeywordCatalog(newsSearchPool),
    [newsSearchPool],
  );

  const searchResults = useMemo(
    () =>
      searchChromeHits({
        query,
        placeIndex: placeSearchIndex,
        newsIndex: newsSearchIndex,
        limit: 12,
      }),
    [newsSearchIndex, placeSearchIndex, query],
  );

  const searchKeywordSuggestions = useMemo(
    () => suggestNewsKeywords(query, newsKeywordCatalog, 8),
    [newsKeywordCatalog, query],
  );

  const escalationHotTheaters = useMemo(() => {
    const theaters = newsStreamPayload?.stats?.theaters;
    if (!theaters) return undefined;
    return Object.entries(theaters)
      .filter(([, n]) => (n ?? 0) > 0)
      .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
      .slice(0, 4)
      .map(([id]) => id as NewsTheater);
  }, [newsStreamPayload?.stats?.theaters]);

  const {
    offer: escalationOffer,
    visible: escalationVisible,
    dismiss: dismissEscalationOffer,
  } = useEscalationSignals({
    items: escalationNewsItems,
    enabled: showEscalationSignals,
    hotTheaters: escalationHotTheaters,
  });

  /** 군사훈련 통제구역 — 레이어 패널 건수·호버·클릭이 같은 목록을 본다 */
  const militaryWarningZones = useMemo(
    () => buildMilitaryWarningZones(navareaFeatures),
    [navareaFeatures],
  );

  const layerCategories = useLayerPanelCategories({
    showLeftPanel: showLeftPanel || layerDropdownOpen,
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
    conflictEventMarkerCount: conflictEventMarkers.length,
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
    escalationVisibleCount: escalationVisible.length,
    escalationSuppressedCount: escalationOffer?.suppressed ?? 0,
    setShowEscalationSignals,
    showNavareaWarnings,
    navareaStatus,
    navareaFeatures,
    setShowNavareaWarnings,
    showMilitaryWarningZones,
    militaryWarningZoneCount: militaryWarningZones.length,
    setShowMilitaryWarningZones,
    showLaunchHazards,
    launchHazardsStatus,
    launchHazardCount: launchHazardZones.length,
    setShowLaunchHazards,
    showMilitaryExercises,
    militaryExercisesStatus:
      militaryExercisesStatus === "error" || crossStraitSignalStatus === "error"
        ? "error"
        : militaryExercisesStatus === "loading" || crossStraitSignalStatus === "loading"
          ? "loading"
          : "ok",
    militaryExercises: combinedMilitaryExercises,
    setShowMilitaryExercises,
    showTzevaAdom,
    tzevaAdomActive,
    tzevaAdomLive,
    tzevaAdomStatus,
    tzevaAdomHistory,
    setShowTzevaAdom,
    showAxisNetwork,
    axisNetworkPaths,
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
    showUcdpEvents,
    setShowUcdpEvents,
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
    setShowResources,
    setShowNuclearSites,
    showNuclearStockpiles,
    setShowNuclearStockpiles,
    showStrategicNuclearSites,
    setShowStrategicNuclearSites,
    showNuclearSubWatch,
    setShowNuclearSubWatch,
    showCrinkBases,
    setShowCrinkBases,
    setShowStrategicInfra,
    setShowMajorMilitaryOob,
    isEconomyViewer,
    isLiveViewer,
    showUsDfcSupplyChain,
    usDfcSupplyPaths,
    setShowUsDfcSupplyChain,
    showBriTradeConnectivity,
    briTradePaths,
    setShowBriTradeConnectivity,
    showGtaInterventions,
    gtaTradePaths,
    gtaInterventionCount: gtaInterventions.length,
    setShowGtaInterventions,
    showStrategicCorridors,
    strategicCorridorPaths,
    setShowStrategicCorridors,
    showAlliedLogisticsCorridors,
    alliedLogisticsCorridorPaths,
    setShowAlliedLogisticsCorridors,
    showSanctionsEvasionCorridors,
    sanctionsEvasionCorridorPaths,
    setShowSanctionsEvasionCorridors,
    showSesChip,
    setShowSesChip,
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
    aisFeedMeta: vesselAirFeed.ais ?? null,
    setShowAis,
    showWeeklyShipMoves,
    weeklyShipMoveCount: combinedShipMovesMap.length,
    setShowWeeklyShipMoves,
    showReefWatch,
    reefWatchFeatureCount: reefWatch?.overview.featureCount ?? 0,
    reefWatchTrafficCount: reefWatch?.overview.trafficCount ?? 0,
    reefWatchStatus,
    setShowReefWatch,
    showDisguisedVessels,
    disguisedLoading,
    disguisedVessels,
    disguisedError,
    gfwDarkFleetCount: gfwDarkFleetVessels.length,
    gfwDarkFleetAvailable,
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
    showCstoBloc,
    factionMode,
    setFactionMode,
    setShowAlliedBlocs,
    setShowFactionColors,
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
    milFeedMeta: vesselAirFeed.mil ?? null,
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
    reconSatCount: reconSatelliteMarkers.length || reconTleCount,
    reconSatStatus,
    reconSatError,
    showGpsInterference,
    setShowGpsInterference,
    gpsJamCellCount,
    gpsJamDate,
    gpsJamStatus,
    showAirTraffic,
    civAircraft,
    civFeedMeta: vesselAirFeed.civ ?? null,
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
  });

  /**
   * 레이어 패널·좌측 드로어·마찰/영유권 에피소드 시작 콜백 묶음.
   * useLayerPanelActions 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useLayerPanelActions.ts
   */
  const {
    dismissLayerPanel,
    toggleLeftPanel,
    openLeftDrawer,
    closeLeftPanel,
    ensureLeftPanelOpen,
    handleResetCheckboxSettings,
    selectFrictionStage,
  } = useLayerPanelActions({
    showLeftPanel,
    setShowLeftPanel,
    leftPanelTab,
    setLeftPanelTab,
    layerPanelDirty,
    setLayerPanelDirty,
    deferLayerMapApplyRef,
    panelDraftPatchRef,
    categorySnapshotRef,
    layerPanelSessionRef,
    setIntelSheetOpen,
    layerPanelReady,
    frozenPanelCategories,
    setFrozenPanelCategories,
    setFrictionEpisodeBrief,
    setSelected,
    ultraLiteRef,
    layerPrefs,
    applyLayerPrefs,
    peekDraftPrefs,
    labelLanguage,
    setRegionNavSelection,
    setEconNavSelection,
    setRegimeSelectedEpisodeId,
    setFrictionActiveStageId,
    historyImmersionRef,
    flyTo,
    clearFrictionEpisodeTimer,
    layerCategories,
  });

  /** 공습 포커스 정리 — 빗금·박스·지연 타이머 */
  const clearAirRaidFocus = useCallback(() => {
    if (airRaidFocusClearRef.current != null) {
      window.clearTimeout(airRaidFocusClearRef.current);
      airRaidFocusClearRef.current = null;
    }
    setAirRaidFocusPaths([]);
    setAirRaidFocusBox(null);
  }, []);

  /**
   * 공습경보 자동 ON·배너 — useAirRaidAutoLayer 훅 (분리 3단계).
   * handleAirRaidFocus는 아래쪽에서 정의되므로 ref로 우회 호출.
   */
  const handleAirRaidFocusRef = useRef<
    (
      target: AirRaidFocusTarget,
      kind: AirRaidSirenKind,
      options?: { deferSirenUntilArrive?: boolean; skipSiren?: boolean },
    ) => void
  >(() => {});
  const {
    airRaidOffer,
    dismissAirRaidOffer,
    clearAirRaidOffer,
    releaseAirRaidAutoBusy,
  } = useAirRaidAutoLayer({
    paused:
      isEconomyViewer || entryGate !== null || autoAlertGateOpen || issueUiPausedForLamp,
    labelLanguage,
    tzevaAdomActive,
    newfeedsAttacks,
    airRaidBriefing,
    setAirRaidBriefing,
    briefingBlocked:
      Boolean(periodicBriefing) || Boolean(exerciseBriefing) || Boolean(breakingFlash),
    handleAirRaidFocus: (target, kind, options) =>
      handleAirRaidFocusRef.current(target, kind, options),
    patchLayerPrefsSoft,
    layerPrefsLiveRef,
    clearAirRaidFocus,
  });

  /**
   * 공습·훈련·시스템 경보 자동 제안 이펙트 묶음.
   * useAlertAndAutoOfferEffects 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useAlertAndAutoOfferEffects.ts
   */
  const {
    exerciseOffer,
    dismissExerciseOffer,
  } = useAlertAndAutoOfferEffects({
    showLeftPanel,
    viewerMode,
    isEconomyViewer,
    layerPrefsLiveRef,
    showModePicker: autoAlertGateOpen,
    entryGate,
    langChoiceDone,
    langChoiceChecked,
    chromeCoachStep,
    showFirstVisitTour,
    showAirRaidCoach,
    airRaidBriefing,
    setAirRaidBriefing,
    uxGuideBrief,
    setUxGuideBrief,
    deepDiveSession,
    showFeatureGuide,
    showControlsGuide,
    setShowControlsGuide,
    isLoading,
    globeReady,
    loadError,
    theaterSitrepRegion,
    exerciseBriefing,
    setExerciseBriefing,
    patchLayerPrefsSoft,
    dailyLampSettled,
    weeklyRecapSettled,
    periodicBriefing,
    weeklyExpanded,
    issueUiPausedForLamp,
    showNeptun,
    labelLanguage,
    breakingFlash,
    neptunStatus,
    isUkraineTheaterFocus,
    displayMilitaryExercises,
    airRaidOffer,
  });

  /** 초크포인트 호버 → 물류 스트레스 관측 카드 (UKMTO A + PortWatch B + 연동자산 시세 대리지표 C) */
  const hoveredChokepointStress = useMemo(() => {
    if (!hoveredPoint || hoveredPoint.displayKind !== "static") return null;
    if (hoveredPoint.kind !== "chokepoint") return null;
    const nameEn = hoveredPoint.meta?.nameEn;
    const title =
      labelLanguage === "en" && typeof nameEn === "string" && nameEn.trim()
        ? nameEn
        : hoveredPoint.name;
    const stress = stressForChokepoint(
      hoveredPoint,
      ukmtoIncidents,
      portWatchByChokeId[hoveredPoint.id] ?? null,
      assetVolatilityHintForPoint(hoveredPoint.meta?.relatedTickers as string | undefined, assetTickerSnapshot),
    );
    return { title, stress };
  }, [hoveredPoint, labelLanguage, ukmtoIncidents, portWatchByChokeId, assetTickerSnapshot]);

  useLogisticsStressSiren({
    paused: entryGate !== null || autoAlertGateOpen || issueUiPausedForLamp,
    ukmtoIncidents,
    aisByChokeId: portWatchByChokeId,
    flyTo,
  });

  const assetByChokeId = useMemo(() => {
    const out: Record<string, ReturnType<typeof assetVolatilityHintForPoint>> = {};
    for (const p of LOGISTICS_RISK_POINTS) {
      out[p.id] = assetVolatilityHintForPoint(
        p.meta?.relatedTickers as string | undefined,
        assetTickerSnapshot,
      );
    }
    return out;
  }, [assetTickerSnapshot]);

  useChokepointStressParchment({
    paused: entryGate !== null || autoAlertGateOpen || issueUiPausedForLamp,
    lang: labelLanguage,
    ukmtoIncidents,
    aisByChokeId: portWatchByChokeId,
    assetByChokeId,
    blockedByOtherBriefing:
      Boolean(airRaidBriefing) ||
      Boolean(periodicBriefing) ||
      Boolean(breakingFlash) ||
      Boolean(exerciseBriefing) ||
      Boolean(chokepointStressBriefing),
    onOffer: setChokepointStressBriefing,
  });

  const { adsbEmergencyOffer, dismissAdsbEmergencyOffer } = useAdsbEmergencyAlert({
    paused:
      isEconomyViewer ||
      entryGate !== null ||
      autoAlertGateOpen ||
      issueUiPausedForLamp ||
      Boolean(airRaidBriefing) ||
      Boolean(airRaidOffer) ||
      Boolean(periodicBriefing),
    flyTo,
  });


  /** NATO 동부 접경 UAV — 등불 pause 우회 · 지정학+Neptun만 */
  const { natoPerimeterAlert, dismissNatoPerimeterAlert } = useNatoPerimeterDroneAlert({
    enabled: isConflictViewer && showNeptun,
    threats: neptunThreats,
    flyTo,
    hardPaused: entryGate !== null || autoAlertGateOpen,
  });

  /**
   * FPS 프로브 → Ultra-Lite 1회 제안.
   * enabled는 반드시 globeReady — 부트 스파이크를 저사양으로 오독하지 않는다.
   * Compact/Phone은 이미 가벼운 경로이므로 측정하지 않는다.
   * 첫 90초(firstImpression) 동안은 재지 않는다.
   */
  const [mapElForImpression, setMapElForImpression] = useState<HTMLElement | null>(
    null,
  );
  useEffect(() => {
    if (!globeReady) {
      setMapElForImpression(null);
      return;
    }
    setMapElForImpression(containerRef.current);
  }, [globeReady, size.width, size.height]);

  const applyFirstImpressionPatch = useCallback(
    (patch: Parameters<typeof patchLayerPrefsSoft>[0]) => {
      patchLayerPrefsSoft(patch);
    },
    [patchLayerPrefsSoft],
  );

  /**
   * 화면 상태 파생 (P2-1 8단계) — 게이트 조합을 이름 붙은 판정으로.
   *
   * 아래 두 훅은 같은 조건을 각각 6·7항으로 다시 조합하고 있었다.
   * 하나만 바뀌어도 두 곳을 같이 고쳐야 하고, 빠뜨리면 조용히 어긋난다.
   * 판정을 한 곳에 모아 `screen.canRunFirstImpression` / `canMeasurePerf`로 읽는다.
   */
  const screen = useScreenState({
    entryGate,
    showModePicker: autoAlertGateOpen,
    showLeftPanel,
    intelSheetOpen,
    globeReady,
    isLoading,
    loadError,
    isPhoneUi,
    isCompactUi,
  });

  const firstImpression = useFirstImpressionController({
    enabled: screen.canRunFirstImpression,
    isPhone: isPhoneUi,
    hasGti: Boolean(wtiSnapshot),
    hasMarketLink: false,
    /** 장면 모드가 fly를 소유 — 첫인상 자동 핫존 fly 끔 */
    hotTheaterFocus: null,
    flyTo,
    mapElement: mapElForImpression,
    onApplyHotTheaterPatch: applyFirstImpressionPatch,
    onHotTheaterAutoConsumed: () => undefined,
  });

  /** 첫 방문 투어 — 데스크톱 지구본에서 첫 인상 연출이 끝나면 브라우저당 한 번 권한다 */
  useFirstVisitTourAutoOffer(
    {
      desktopGlobe: !isPhoneUi && !isCompactUi && !traderBoardOpen,
      onboardingReady: firstImpression.onboardingReady,
      globeReady,
      isLoading,
      loadError,
      entryClear: entryGate === null && langChoiceDone && !autoAlertGateOpen,
      otherOverlayOpen:
        Boolean(breakingFlash) || showFeatureGuide || showControlsGuide || chromeCoachStep !== null,
      tourOpen: showFirstVisitTour,
    },
    setShowFirstVisitTour,
  );

  /** 느린 기기면 Ultra-Lite를 조용히 켠다. 알림 배너는 없다. */
  useUltraLiteAutoOffer(
    /** 측정 가능 상태 + 첫 90초가 끝났을 때만 */
    screen.canMeasurePerf && firstImpression.onboardingReady,
    handleUltraLiteToggle,
  );

  /** 해상 경보 브리프 — useMaritimeAlertBriefs 훅 (분리 3단계) */
  const {
    ukmtoBriefing,
    ukmtoA4Incident,
    navareaBriefing,
    maritimeOffer,
    openUkmtoBrief,
    openUkmtoAlertA4,
    openNavareaBrief,
    openMilitaryZoneBrief,
    openLaunchHazardBrief,
    acceptMaritimeOffer,
    dismissMaritimeOffer,
    closeUkmtoBriefing,
    closeUkmtoA4,
    closeNavareaBriefing,
  } = useMaritimeAlertBriefs({
    paused:
      isEconomyViewer ||
      entryGate !== null ||
      autoAlertGateOpen ||
      issueUiPausedForLamp ||
      Boolean(airRaidBriefing) ||
      Boolean(airRaidOffer) ||
      Boolean(exerciseBriefing) ||
      Boolean(exerciseOffer) ||
      Boolean(periodicBriefing) ||
      Boolean(breakingFlash) ||
      Boolean(chokepointStressBriefing) ||
      Boolean(theaterSitrepRegion),
    labelLanguage,
    showNavareaWarnings,
    showMilitaryWarningZones,
    showLaunchHazards,
    showUkmtoIncidents,
    ukmtoLoaded: ukmtoStatus === "ok",
    navareaFeatures,
    ukmtoIncidents,
    aisVessels,
    flyTo,
    flyThenOpen,
    liteMode: ultraLite,
    patchLayerPrefsSoft,
    layerPrefsLiveRef,
    skipNextGlobeClickRef,
  });

  /** 전황 책 열리면 진행 중 타전·경보 UI 정리 */
  useEffect(() => {
    if (!theaterSitrepRegion) return;
    clearBreakingFlash();
    resetLiveuaUi();
    closeUkmtoBriefing();
    closeNavareaBriefing();
    setChokepointStressBriefing(null);
  }, [
    theaterSitrepRegion,
    clearBreakingFlash,
    resetLiveuaUi,
    closeUkmtoBriefing,
    closeNavareaBriefing,
  ]);

  function openIntelSheet(options?: {
    theater?: IntelTheaterFilter;
    tab?: IntelSheetTab;
    economyTab?: "news" | "video" | "markets" | "majors" | "shipping-choke" | "aviation";
    lat?: number;
    lng?: number;
    altitude?: number;
  }) {
    dismissLayerPanel(true);
    setSelected(null);
    if (!historyImmersionRef.current) setRegionNavSelection(null);
    setIntelTheaterFilter(options?.theater ?? "all");
    setIntelSheetOpen(true);
    intelStackRef.current?.openNewsPanel(
      options?.theater ?? "all",
      options?.tab ?? "trading",
      options?.economyTab,
    );
    if (options?.lat != null && options?.lng != null) {
      flyTo(options.lat, options.lng, options.altitude ?? 0.92);
    }
  }

  const handleViinaEventFlyTo = useCallback(
    (event: ViinaFrontEvent) => {
      setIntelSheetOpen(false);
      flyTo(event.lat, event.lng, 0.68);
    },
    [flyTo],
  );

  const openIntelFromCoords = useCallback((lat: number, lng: number, altitude = 0.92) => {
    setSelected(null);
    clearRegionNavSelection();
    // 지경학 RSS는 대부분 theater=global — 좌표 전장 필터를 걸면 목록이 비게 됨
    const theater = isEconomyViewer ? "all" : newsTheaterFromCoords(lat, lng);
    setIntelTheaterFilter(theater);
    setIntelSheetOpen(true);
    intelStackRef.current?.openNewsPanel(theater, "news");
    flyTo(lat, lng, altitude);
  }, [clearRegionNavSelection, flyTo, isEconomyViewer]);

  /** GDELT 핀 클릭 — 핀 배지와 같은 동작: 그 좌표에서 인텔/근거를 연다 */
  const handleGdeltPinClick = useCallback(
    (item: unknown) => {
      const pin = item as { lat?: unknown; lng?: unknown } | null;
      const lat = Number(pin?.lat);
      const lng = Number(pin?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      openIntelFromCoords(lat, lng, 0.92);
    },
    [openIntelFromCoords],
  );
  /** GDELT 핀 호버 — 핀 배지와 같은 호버 미리보기 */
  const handleGdeltPinHover = useCallback(
    (item: unknown | null) => {
      handleHtmlMarkerHover((item as GlobeDisplayPoint | null) ?? null);
    },
    [handleHtmlMarkerHover],
  );

  /** 카메라가 멈춘 뒤 하단 주요 뉴스 필터를 현위치 전장으로 맞춤 */
  useEffect(() => {
    if (isEconomyViewer || isCameraMoving || intelSheetOpen || regionNavSelection) return;
    const theater = newsTheaterFromCoords(filterCenter.lat, filterCenter.lng);
    setIntelTheaterFilter((prev) => (prev === theater ? prev : theater));
  }, [
    filterCenter.lat,
    filterCenter.lng,
    intelSheetOpen,
    isCameraMoving,
    isEconomyViewer,
    regionNavSelection,
  ]);

  /** 하단 뉴스 시트(IntelNewsSheet)에 그대로 내려가는 핸들러 — 렌더마다 새 함수면 memo 경계가 풀린다 */
  const handleIntelFlyTo = useStableCallback((target: MapFlyTarget) => {
    if (target.kind === "coords") {
      flyTo(target.lat, target.lng, target.altitude ?? 0.92);
      return;
    }
    const center = THEATER_FLY_TO[target.theater];
    flyTo(center.lat, center.lng, center.altitude);
  });

  const handleTelegramFlyToPlace = useCallback(
    (place: { lat: number; lng: number; label: string }) => {
      if (isEconomyViewer) return;
      flyTo(place.lat, place.lng, 0.88);
    },
    [flyTo, isEconomyViewer],
  );

  const {
    enterTheaterFocus,
    enterEconomyRegionFocus,
    flyToTheaterDetail,
  } = useTheaterNavigation({
    flyTo,
    flyToBounds,
    computeRegionFitAltitude,
    globeReady,
    isLoading,
    loadError,
    entryGate,
    showModePicker: autoAlertGateOpen,
    viewUi,
    initialViewConfig,
    closeLeftPanel,
    applyLayerPrefs,
    patchLayerPrefsSoft,
    toggleCategoryPrefs,
    layerPrefsLiveRef,
    setSelected,
    setIntelSheetOpen,
    setShowDisputeLegendPanel,
    setShowLocalAlertPanel,
    setEconNavSelection,
    setEconNewsPanelReveal,
    setLiveBriefingSession,
    setRegionNavSelection,
    setRegimeSelectedEpisodeId,
    setFrictionEpisodeBrief,
    setTheaterSidebarTab,
    setIntelTheaterFilter,
    setShipMovesSelectedId,
    scheduleHubBrief,
    scheduleEconInsight,
    closeEconInsight,
    clearEconInsightTimer,
    clearFrictionEpisodeTimer,
    rememberConflictNav,
    rememberEconomyNav,
    clearRegionNavSelection,
    ukraineControl,
    showUkraineControl,
    refreshUkraineControl,
    viinaMeta,
    setUkraineFrontLegendEngaged,
    isUkraineTheaterFocus,
    showNeptun,
    theaterFocusConfig,
    labelLanguage,
    historyStoryLockedRef,
    layerCenterRef,
    layerAltitudeRef,
    layerLodTierRef,
    setFilterCenter,
    setLayerAltitude,
    getGlobeLod,
    ukraineZoomPendingRef,
    neptunZoomPendingRef,
    packageTheaterFocusPlayedRef,
    packageEconFocusPlayedRef,
    introPlayedRef,
    immediateUntilRef,
    suppressAutoRegionZoomRef,
  });

  /** 현위치 태그 → 우측 TheaterIntel (속보) 패널 */
  const openCurrentLocationNews = useCallback(() => {
    if (isEconomyViewer) {
      openIntelSheet({ theater: "all" });
      return;
    }
    const theater = newsTheaterFromCoords(filterCenter.lat, filterCenter.lng);
    setIntelTheaterFilter(theater);
    const navId = navIdForNewsTheater(theater);
    const sel = navId ? navSelectionFromId(navId) : null;
    if (sel) {
      enterTheaterFocus(sel, "news");
      return;
    }
    openIntelSheet({ theater });
  }, [enterTheaterFocus, filterCenter.lat, filterCenter.lng, isEconomyViewer]);

  /** 지리 분석 패널 → 좌표 기반 관련 뉴스 (우측 TheaterIntel) */
  const openRelatedNewsAt = useCallback(
    (coords: { lat: number; lng: number }) => {
      const theater = newsTheaterFromCoords(coords.lat, coords.lng);
      setIntelTheaterFilter(theater);
      const navId = navIdForNewsTheater(theater);
      const sel = navId ? navSelectionFromId(navId) : null;
      if (sel) {
        enterTheaterFocus(sel, "news");
        return;
      }
      openIntelSheet({ theater, tab: "news" });
    },
    [enterTheaterFocus],
  );

  axisLinkOpenNewsRef.current = () => {
    const link = selectedAxisLink;
    trackEvent("axis_link_cta_news", {
      pathId: link?.pathId,
      from: link?.from,
      to: link?.to,
    });
    setShowGdeltAlliance(true);
    setShowGdeltDiplomatic(true);
    const hubId = link
      ? preferredAxisHub(link.from, link.to, link.hubs, activeHubId)
      : null;
    setSelectedAxisLink(null);
    if (hubId) {
      const navId = navIdForAxisHubNews(hubId);
      const sel = navSelectionFromId(navId);
      if (sel) {
        enterTheaterFocus(sel, "news");
        return;
      }
      const hub = hubById(hubId);
      if (hub) {
        openRelatedNewsAt({ lat: hub.lat, lng: hub.lng });
        return;
      }
    }
    openIntelSheet({ theater: "all", tab: "news" });
  };

  useEffect(() => {
    if (!initialViewConfig?.ui.openLayerPanel || isCompactUi) return;
    const timer = window.setTimeout(() => {
      setLeftPanelTab("layers");
      setShowLeftPanel(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialViewConfig?.ui.openLayerPanel, isCompactUi]);

  /**
   * 뷰 모드·장면 미션·도메인 선택 핸들러 묶음.
   * useModeSceneHandlers 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useModeSceneHandlers.ts
   */
  const {
    handleModeApply,
    handleCustomLayerApply,
    handleViewerModeChange,
    confirmPurposeJob,
    openModePickerManual,
    openSceneMissionPicker,
    returnToEntryOrbit,
    applySceneMission,
    handleDomainSelect,
    handleModePickerCancel,
    maybeOfferAirRaidCoach,
  } = useModeSceneHandlers({
    initialViewConfig,
    introPlayedRef,
    packageTheaterFocusPlayedRef,
    packageEconFocusPlayedRef,
    size,
    setShowLeftPanel,
    setLeftPanelTab,
    setIntelSheetOpen,
    setIntelTheaterFilter,
    viewUi,
    setViewUi,
    viewTheater,
    setViewTheater,
    viewEconomyHub,
    setViewEconomyHub,
    setViewPackages,
    viewerMode,
    setViewerMode,
    isEconomyViewer,
    isCompactUi,
    layerPrefsLiveRef,
    showModePicker: autoAlertGateOpen,
    setShowModePicker,
    setModePickerLockMode,
    setModePickerInitialMode,
    entryGate,
    setEntryGate,
    langChoiceDone,
    purposeJobDone,
    setPurposeJobDone,
    setPurposeJobForced,
    domainThenDetailTimerRef,
    chromeCoachStep,
    showFirstVisitTour,
    showAirRaidCoach,
    setShowAirRaidCoach,
    setShowSceneMissionPicker,
    setSceneMissionActive,
    quietOverviewAppliedRef,
    pendingQuietOverviewRef,
    setHubBriefOpen,
    setFrictionEpisodeBrief,
    battlefieldSoftZoneRef,
    battlefieldManualUntilRef,
    unpinUserLayers,
    setAskLayersOpen,
    setShowDisputeLegendPanel,
    setSelected,
    isLoading,
    globeReady,
    setShowIntroHint,
    loadError,
    setGdeltEvents,
    setGdeltError,
    setGdeltFetchedAt,
    setTelegramAlerts,
    setDeskFocus,
    setTelegramLive,
    setTelegramStatus,
    ukraineZoomPendingRef,
    neptunZoomPendingRef,
    suppressAutoRegionZoomRef,
    ultraLiteRef,
    setUltraLite,
    applyLayerPrefs,
    patchLayerPrefsSoft,
    issueUiPausedForLamp,
    prepareLampForModeSwitch,
    hasPendingScene,
    showUkraineControl,
    setRegionNavSelection,
    setUkraineFrontLegendEngaged,
    setEconNavSelection,
    setEconNewsPanelReveal,
    setRegimeSelectedEpisodeId,
    historyStoryLockedRef,
    layerCenterRef,
    layerAltitudeRef,
    layerLodTierRef,
    setFilterCenter,
    setLayerAltitude,
    flyTo,
    clearHubBriefTimer,
    clearFrictionEpisodeTimer,
    clearRegionNavSelection,
    clearEconInsightTimer,
    closeEconInsight,
    dismissLayerPanel,
    firstImpression,
  });

  exitToMapRef.current = leaveIncidentSpace;

  /**
   * 세션 시작 자동 제안·핫시어터·텐션 스파이크 이펙트 묶음.
   * useSessionOfferEffects 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useSessionOfferEffects.ts
   */
  const {
    tensionSpike,
    dismissTensionSpike,
    onTensionSpikeJump,
  } = useSessionOfferEffects({
    intelSheetOpen,
    viewTheater,
    viewEconomyHub,
    viewerMode,
    isEconomyViewer,
    isConflictViewer,
    layerPrefsLiveRef,
    showModePicker: autoAlertGateOpen,
    entryGate,
    setShowAirRaidCoach,
    setNewsPerspectives,
    setWatchFocusLine,
    livePrefsBeforeHistoryRef,
    airRaidBriefing,
    hubBriefOpen,
    econInsightOpen,
    frictionEpisodeBrief,
    calendarDayKey,
    isLoading,
    globeReady,
    exerciseBriefing,
    patchLayerPrefsSoft,
    weeklyRecap,
    periodicBriefing,
    weeklyExpanded,
    issueUiPausedForLamp,
    isHistoricalView,
    labelLanguage,
    regionNavSelection,
    econNavSelection,
    layerLodTierRef,
    viewState,
    flyTo,
    flyToBounds,
    layerViewState,
    polygonData,
    rawTensionHeatmaps,
    rawGlobePaths,
    globeLabels,
    clearAirRaidOffer,
  });

  /**
   * 레이어 질문 적용·뉴스 인사이트 지도 적용·네비게이션 핸들러 묶음.
   * useNewsInsightActions 훅으로 추출 (분리 Phase D).
   * src/components/globe/hooks/useNewsInsightActions.ts
   */
  const {
    handleAskLayersApply,
    handleOpenNewsInsight,
    handleNewsInsightApplyMap,
    handleNavNavigate,
  } = useNewsInsightActions({
    showLeftPanel,
    layerDropdownOpen,
    layerPanelDirty,
    setIntelSheetOpen,
    isEconomyViewer,
    layerPrefsLiveRef,
    showModePicker: autoAlertGateOpen,
    entryGate,
    setNewsPerspectives,
    setNewsInsightCallout,
    battlefieldSoftZoneRef,
    battlefieldManualUntilRef,
    userLayerPinRef,
    pinUserLayers,
    selected,
    setSelected,
    ultraLiteRef,
    applyLayerPrefs,
    patchLayerPrefsSoft,
    setEconNavSelection,
    setEconNewsPanelReveal,
    historyStoryLockedRef,
    filterCenter,
    flyTo,
    interruptFlySnap,
    layerViewState,
    dismissLayerPanel,
    enterTheaterFocus,
    enterEconomyRegionFocus,
  });

  /**
   * 뉴스 인사이트 창 닫기 — 하단 뉴스창에서 열었으면 그 목록을 다시 편다(같은 탭·스크롤 그대로).
   * 「← 목록」·「닫기」·바깥 누르기가 모두 이 길로 온다(2026-12-25 필성 지시: 하단부에서 누른 창은
   * 무조건 목록으로 돌아갈 수 있어야 한다).
   */
  function closeNewsInsightPanel() {
    const backToList = selected?.kind === "news-insight" && selected.item.fromBottomFeed === true;
    setNewsInsightCallout(null);
    stopGevTracking();
    setSelected(null);
    if (backToList) setIntelSheetOpen(true);
  }

  function handleRegionEventSelect(event: ScoredEvent) {
    flyTo(event.lat, event.lng, 0.72);
    openSelection({ kind: "event", item: event });
  }

  const handleNeptunThreatSelect = useCallback(
    (threat: NeptunLiveThreat) => {
      dismissLayerPanel(true);
      clearRegionNavSelection();
      setIntelSheetOpen(false);
      if (isConflictViewer) {
        setUkraineFrontLegendEngaged(true);
        if (!showUkraineControl) togglePref("showUkraineControl", true);
        if (!showNeptun) togglePref("showNeptun", true);
      }
      if (threat.type === "ballistic" || threat.type === "mig31k") {
        emitLayerClickSounds(
          [{ eventId: "ballistic-travel", volumeScale: 0.9, durationMs: 5200 }],
          { altitude: layerAltitude },
        );
      } else if (threat.type === "uav" || threat.type === "recon") {
        emitLayerClickSounds(
          [{ eventId: "neptun-uav-flyby", volumeScale: 0.85, durationMs: 4000 }],
          { altitude: layerAltitude },
        );
      }
      requestAnimationFrame(() => {
    flyTo(threat.predictedLat, threat.predictedLon, 0.58);
        setSelected({ kind: "neptun-threat", item: threat });
      });
    },
    [clearRegionNavSelection, dismissLayerPanel, flyTo, isEconomyViewer, layerAltitude, showNeptun, showUkraineControl, togglePref],
  );

  function handleAlertSelect(alert: DisputeAlert) {
    clearRegionNavSelection();
    setIntelSheetOpen(false);
    if (isConflictViewer) setShowDisputeLegendPanel(true);
    flyTo(alert.center.lat, alert.center.lng, 0.88);
    openSelection({ kind: "dispute", item: alert });
  }

  /** 하단 뉴스 시트의 GDELT 탭 — 고정 참조로 넘겨 시트 memo가 풀리지 않게 */
  const handleGdeltAlertSelect = useStableCallback((alert: MenuCoreAlert) => {
    clearRegionNavSelection();
    setIntelSheetOpen(false);
    flyTo(alert.lat, alert.lng, 0.88);
    openSelection({ kind: "event", item: alert });
  });

  /**
   * 지도 위 마커(에너지 시설 이상 칩 · 5대양 핀)를 누르면 — 지도가 그 좌표로 날아가 착지한 뒤
   * 상세 창이 열린다. 목록 카드(패널)와 같은 창·같은 순서를 쓴다.
   */
  const openEnergyAnomalyDetail = useCallback(
    (marker: EnergyAnomalyHtmlMarker) => {
      const state = energyAnomalies.state;
      const anomaly =
        state.kind === "ok" ? state.anomalies.find((a) => a.id === marker.anomalyId) : undefined;
      if (anomaly) {
        openMapCardDetail(buildEnergyAnomalyDetail(anomaly, labelLanguage));
        return;
      }
      // 목록이 갱신돼 빠진 마커 — 마커가 들고 있는 값으로 창을 연다(없는 값을 지어내지 않는다)
      openMapCardDetail(
        buildEnergyAnomalyDetail(
          {
            id: marker.anomalyId,
            kind: marker.kind,
            facilityId: marker.facilityId,
            facilityName: marker.facilityName,
            facilityNameKo: marker.facilityNameKo,
            facilityType: marker.facilityType,
            countryCode: marker.countryCode,
            severity: marker.severity,
            magnitudeOrFrp: marker.magnitudeOrFrp,
            distanceKm: marker.distanceKm,
            lat: marker.lat,
            lng: marker.lng,
            eventLat: marker.lat,
            eventLng: marker.lng,
            occurredAt: marker.occurredAt,
            sourceUrl: marker.sourceUrl,
          },
          labelLanguage,
        ),
      );
    },
    [energyAnomalies.state, labelLanguage, openMapCardDetail],
  );

  const openNavalActivityDetail = useCallback(
    (marker: NavalActivityHtmlMarker) => {
      const item = navalActivity.items.find((x) => x.id === marker.id);
      if (item) {
        openMapCardDetail(buildNavalActivityDetail(item, labelLanguage));
        return;
      }
      unifiedFlyTo(marker.lat, marker.lng, 1.0);
    },
    [labelLanguage, navalActivity.items, openMapCardDetail, unifiedFlyTo],
  );

  /**
   * 스윙 · BRICS+ 핵심국 국토(앰버·골드)를 누르면 — 지도가 그 나라 거점으로 날아가 착지한 뒤
   * 양피지 상세 카드(정체성·제재·방산·지렛대·심볼·확인된 출처 링크)가 열린다.
   */
  const openSwingBlocDetail = useCallback(
    (country: SwingBlocCountry) => {
      openMapCardDetail(buildSwingBlocDetail(country, labelLanguage));
    },
    [labelLanguage, openMapCardDetail],
  );

  /**
   * 전장 사건 마커의 원형 숫자 배지(겹친 출처 수 N) → 우측 사이트바에 그 N개 보도·신호 목록.
   * 2026-12-27 필성 지시 「숫자 올라가있는 것들 누를 수 있게 · 누르면 우측에 그 숫자만큼의 보도·신호를」.
   * flyTo 없음 — 카메라는 그대로 둔다.
   */
  const [warClusterSpot, setWarClusterSpot] = useState<ConflictEventHtmlMarker | null>(null);
  const openConflictClusterSources = useCallback((marker: ConflictEventHtmlMarker) => {
    setWarClusterSpot(marker);
  }, []);
  /** 속보 점(news-stream-neon)의 원형 숫자 배지 → 관점 N개 목록(우측 사이드바, flyTo 없음) */
  const [streamPerspSpot, setStreamPerspSpot] = useState<NewsStreamNeonMarker | null>(null);
  const openStreamPerspectives = useCallback((marker: NewsStreamNeonMarker) => {
    setStreamPerspSpot(marker);
  }, []);

  /**
   * 지도·글로브 클릭/호버 핸들러 (openSelection · 공습 포커스 · 선택/호버 · point/path/polygon/globe 클릭) —
   * useMapInteractionHandlers 훅으로 추출 (분리 Phase C).
   * src/components/globe/hooks/useMapInteractionHandlers.ts
   */
  const {
    openSelection,
    handleAirRaidFocus,
    handleGevContactSelect,
    handleMilAircraftSelect,
    handleCivAircraftSelect,
    handleAisSymbolSelect,
    handleAisSymbolHover,
    createHtmlOverlayElement,
    handleGlobePointClick,
    handlePathClick,
    handlePolygonClick,
    handleGlobeClick,
  } = useMapInteractionHandlers({
    layerAltitudeRef,
    layerAltitude,
    labelLanguage,
    isEconomyViewer,
    isConflictViewer,
    showLogisticsStress,
    chokeGlowColorById,
    usCarrierLabelOffsets,
    displayMilitaryExercises,
    combinedShipMovesMap,
    activeFrictionEpisode,
    skipNextGlobeClickRef,
    layerPrefsLiveRef,
    historyImmersionRef,
    airRaidFocusClearRef,
    lastGlobeClickAt,
    aisVessels,
    milAircraft,
    civAircraft,
    ukmtoIncidents,
    navareaFeatures,
    launchHazardZones,
    handleHtmlMarkerHover,
    openIntelFromCoords,
    flyTo,
    handleNeptunThreatSelect,
    selectFrictionStage,
    clearRegionNavSelection,
    closeEconInsight,
    dismissLayerPanel,
    openCriticalNodeInsight,
    openUkmtoBrief,
    openNavareaBrief,
    openMilitaryZoneBrief,
    openLaunchHazardBrief,
    disputeFromPath,
    setAirRaidFocusBox,
    setAirRaidFocusPaths,
    setHubBriefOpen,
    setFrictionEpisodeBrief,
    setLivingTaiwanOpen,
    setHoveredPoint,
    setHoveredCarrier,
    setHoveredMilAircraft,
    setHoveredNeptunThreat,
    setHoveredPolygon,
    setHoveredPath,
    setSelected,
    setSelectedAxisLink,
    setSelectedCorridor,
    setArmsHighlightPair,
    setEconNavSelection,
    setEconNewsPanelReveal,
    setIntelSheetOpen,
    setNewsPerspectives,
    setEconomyAttackReaction,
    setExerciseBriefing,
    setShipMovesSelectedId,
    setShipMovesFocusGroupKey,
    setLandActivitySelectedId: setLandSelectedId,
    flyThenOpen,
    openEnergyAnomalyDetail,
    openNavalActivityDetail,
    openSwingBlocDetail,
    openConflictClusterSources,
    openStreamPerspectives,
  });

  /**
   * 이스라엘·이란 신규 공습 자동 ON·배너 — useAirRaidAutoLayer 훅으로 추출 (분리 3단계).
   * src/components/globe/hooks/useAirRaidAutoLayer.ts
   */
  handleAirRaidFocusRef.current = handleAirRaidFocus;

  /**
   * 슬롯 C — 우측 서랍장. 데스크톱(폰 아님)·일반 지도에서만.
   * 켜져 있으면 같은 피드의 옛 자리(우하단 GDELT·지역 경보, 상단 "알림" 안 공습경보)는 숨긴다.
   * @see src/lib/feedDrawer/tabs.ts
   */
  const feedDrawerActive = !isPhoneUi;
  const feedSignatures = useMemo<Partial<Record<FeedTabId, string | null>>>(
    () => ({ front: frontNewsItems[0]?.id ?? null }),
    [frontNewsItems],
  );
  const feedCounts = useMemo<Partial<Record<FeedTabId, number>>>(
    () => ({ front: frontNewsItems.length }),
    [frontNewsItems.length],
  );


  function handleSearchSelect(hit: ChromeSearchHit) {
    if (hit.kind === "news") {
      const article = hit.article;
      // 앱 안 인사이트 — 원문은 패널의 「원문 보기」로만
      handleOpenNewsInsight(article);
      const pinned = resolveNewsCoords(article);
      const theaterFly = THEATER_FLY_TO[article.theater];
      const lat = pinned?.lat ?? theaterFly?.lat;
      const lng = pinned?.lng ?? theaterFly?.lng;
      const altitude = pinned ? 0.95 : (theaterFly?.altitude ?? 1.4);
      if (lat != null && lng != null) {
        interruptFlySnap();
        flyTo(lat, lng, altitude);
        setNewsInsightCallout({
          markerId: `news-insight-callout-search-${article.id}`,
          displayKind: "news-insight-callout",
          id: article.id,
          lat,
          lng,
          title: article.title,
          link: article.link,
          article,
        });
      }
      return;
    }

    const place = hit.place;
    setQuery(place.name);
    flyTo(place.lat, place.lng, place.type === "city" ? 0.88 : 1.1);

    if (place.type === "dispute") {
      const dispute = (data.disputes ?? []).find((area) => `search-${area.id}` === place.id);
      if (dispute) {
        const center = resolveDisputeCenter(dispute);
        openIntelFromCoords(center.lat, center.lng, 0.88);
      }
    }

    if (place.type === "country") {
      const country = data.countries.find((item) => `country-${item.id}` === place.id);
      if (country) openSelection({ kind: "country", item: country });
    }
  }

  /** 사건 파일을 실제로 띄우는 상태 변경 — 비행이 끝난 뒤 이걸 부른다 */
  const revealDeskItem = useCallback((id: string) => {
    setStackParchmentId(id);
    setFrontParchmentIndex(null);
    deskInboxDismissedRef.current = false;
    setDeskInboxOpen(true);
    setStackSelectedId(id);
    markLiveuaRead(id);
  }, [markLiveuaRead]);

  /**
   * 속보 한 건을 양피지로 연다 — 지도 네온·속보 목록·불꽃이 모두 이 한 길을 쓴다.
   * 좌표가 있으면 지도가 먼저 날아가 착지한 뒤 사건 파일이 열린다(창이 지도를 가리기 전에 도착).
   */
  const selectDeskItem = useCallback((id: string) => {
    // 시그널 데스크 UKMTO 항목(ukmto:<id>) — 원본 사건이 있으면 해역으로 비행·줌인 뒤 UKMTO 공식 공문 A4 를 연다.
    // 매칭되는 UKMTO 원본이 없으면 아래 기존 양피지 사건 파일(ParchmentDossier) 경로로 내려간다.
    const ukmtoHit = findUkmtoIncidentForDeskItemId(id, ukmtoIncidents);
    if (ukmtoHit) {
      bottomFeedDossierOriginRef.current = null;
      openUkmtoAlertA4(ukmtoHit);
      return;
    }
    const picked = deskItems.find((x) => x.id === id);
    // 출처가 보낸 좌표는 0.5, 제목 지명에서 붙인 RSS 좌표는 0.9로 넓게 본다 —
    // 잘못 읽었더라도 엉뚱한 골목이 아니라 그 일대가 보이게 한다.
    const altitude = picked && hasSourceLocation(picked) ? 0.5 : 0.9;
    // 이미 사건 파일이 떠 있으면(앞/뒤로 넘기기) 내용은 바로 바꾸고 지도만 뒤에서 따라간다 —
    // 창이 화면을 덮고 있어 연기를 보여 줄 자리가 없다.
    if (stackParchmentId != null) {
      // 열려 있던 사건 파일의 출처(하단 속보창)는 앞/뒤로 넘겨도 그대로 잇는다
      revealDeskItem(id);
      if (picked && hasStackLocation(picked)) unifiedFlyTo(picked.lat, picked.lng, altitude);
      return;
    }
    // 다른 진입점이 새 사건 파일을 열면 하단 속보창 출처는 지운다 —
    // 하단 속보창(onOpenFeedStackItem)은 방금 열 id와 같은 출처를 미리 남겨 두고 이 길로 들어온다.
    if (bottomFeedDossierOriginRef.current?.itemId !== id) bottomFeedDossierOriginRef.current = null;
    flyThenOpen({
      coords: picked ? { lat: picked.lat, lng: picked.lng } : null,
      altitude,
      open: () => revealDeskItem(id),
    });
  }, [deskItems, flyThenOpen, openUkmtoAlertA4, revealDeskItem, stackParchmentId, ukmtoIncidents, unifiedFlyTo]);

  /**
   * 내 색인함의 항목 하나를 눌렀을 때.
   *  - 사건·속보에서 그은 것이면 그 사건 파일을 연다(가장 정확한 원문)
   *  - 좌표가 있으면 지구본을 그 자리로 옮긴다
   *  - 공식 문서·외부 출처면 원문 페이지를 새 탭으로 연다
   * 셋 중 여럿에 해당하면 사건 파일 → 좌표 → 원문 순으로 하고, 창은 먼저 닫는다.
   */
  const openIndexEntry = useCallback(
    (entry: IndexEntry) => {
      setMyIndexOpen(false);
      const isCase = entry.docKind === "event" || entry.docKind === "flash";
      if (isCase && deskItems.some((row) => row.id === entry.docId)) {
        selectDeskItem(entry.docId);
        return;
      }
      if (entry.coord) {
        unifiedFlyTo(entry.coord.lat, entry.coord.lng, 0.55);
      }
      if (entry.sourceUrl) {
        openExternalUrl(entry.sourceUrl);
      }
    },
    [deskItems, selectDeskItem, unifiedFlyTo],
  );

  /** 통합 검색에서 공식 자료를 골랐을 때 — 발행 기관 원문을 새 탭으로 연다(우리가 저장본을 갖고 있어도 원문이 먼저다) */
  const openSearchDoc = useCallback((doc: SearchDoc) => {
    if (!doc.url) return;
    openExternalUrl(doc.url);
  }, []);

  /**
   * 모바일 사건 카드 피드 — 카드를 누르면 지구본 위 점을 거치지 않고 그 사건의 양피지 사건 파일이 바로 열린다.
   * (지구본이 열리지 않는 폰에서도 같은 길을 쓴다)
   */
  const openMobileFeedItem = (id: string) => {
    setMobileFeedFocusId(id);
    selectDeskItem(id);
  };

  /** 사건 파일의 「지도에서 보기」 — 폰은 지도 탭, 좁은 창은 지구본 칸으로 넘긴다 */
  const goToLocationFromDossier = (item: StackItem) => {
    unifiedFlyTo(item.lat, item.lng, 0.5);
    // 폰 여부를 폭과 따로 본다 — 넓은 폰(가로 모드)은 폭이 768px를 넘어도 폰 화면이다
    // 넓은 화면은 사건 파일이 그대로 떠 있다. 하단 뉴스창에서 연 사건 파일이면 「← 목록」이
    // 계속 그 목록으로 돌아가야 하므로 출처를 지우지 않는다(2026-12-25 필성 지시).
    if (!isPhoneUi && !isMobileFeedViewport) return;
    bottomFeedDossierOriginRef.current = null;
    setMobileFeedFocusId(item.id);
    setMobileFeedPane("map");
    // 폰: 사건 파일을 접어 두지 않고 닫은 뒤 지도 칸으로 간다. 지도 칸 아래 카드가 같은 사건을 연다.
    if (isPhoneUi) {
      setMobileAppTab("map");
      setStackParchmentId(null);
      setFrontParchmentIndex(null);
      setDeskInboxOpen(false);
      return;
    }
    // 좁은 창에서는 지구본이 드러나야 하므로 사건 파일을 접는다.
    setStackParchmentId(null);
    setFrontParchmentIndex(null);
    setDeskInboxOpen(true);
  };
  /**
   * 지도 위 속보 점을 누르면 그 자리에 겹친 속보 묶음을 사이드바 목록으로 연다(2026-12-27 필성 지시).
   * 한 건만 있으면 바로 사건 파일을 열고, **어느 경우에도 카메라를 옮기지 않는다**
   * (「눌렀다고 애먼데 확대되지 않게 해주고」 — 예전 flyThenOpen 의 비행·줌을 걷어냈다).
   */
  const [newsSpot, setNewsSpot] = useState<{ anchorId: string; placeLabel: string } | null>(null);

  /**
   * 지도 마커·콜아웃 클릭 — 그 사건의 양피지 사건 파일로 바로 간다.
   * 카메라는 그대로 둔다(2026-12-27: 클릭 시 자동 비행·확대 제거 — 「눌렀다고 애먼데 확대되지 않게」).
   */
  const openDossierById = useCallback((id: string) => {
    bottomFeedDossierOriginRef.current = null;
    cancelHoverPreviewClose();
    hoverPreviewIdRef.current = null;
    dismissEventCallout();
    markLiveuaRead(id);
    if (liveDeskItems.some((x) => x.id === id)) revealDeskItem(id);
    else if (strikeStackItems.some((x) => x.id === id)) setStrikeParchmentId(id);
  }, [
    cancelHoverPreviewClose,
    dismissEventCallout,
    liveDeskItems,
    markLiveuaRead,
    revealDeskItem,
    strikeStackItems,
  ]);

  /** 속보 점(flash-neon) 클릭 — 같은 자리 속보가 여럿이면 사이드바 목록, 하나면 바로 사건 파일 */
  const handleNewsSpotClick = useCallback(
    (id: string) => {
      const anchor = liveDeskItems.find((x) => x.id === id);
      if (!anchor) {
        openDossierById(id);
        return;
      }
      const cluster = newsSpotCluster(anchor, liveDeskItems, Date.now());
      if (cluster.length <= 1) {
        setNewsSpot(null);
        openDossierById(id);
        return;
      }
      setNewsSpot({ anchorId: id, placeLabel: anchor.place ?? "" });
    },
    [liveDeskItems, openDossierById],
  );
  const newsSpotItems = useMemo(() => {
    if (!newsSpot) return [];
    const anchor = liveDeskItems.find((x) => x.id === newsSpot.anchorId);
    if (!anchor) return [];
    return newsSpotCluster(anchor, liveDeskItems, Date.now()).map((it) =>
      toNewsSpotItem(it, labelLanguage === "en"),
    );
  }, [labelLanguage, liveDeskItems, newsSpot]);

  /** 전장 사건 숫자 배지 사이드바 목록 — 배지 숫자(marker.sources.length)와 길이가 정확히 같다 */
  const warClusterSpotItems = useMemo(
    () => (warClusterSpot ? conflictClusterSourceItems(warClusterSpot, labelLanguage === "en") : []),
    [labelLanguage, warClusterSpot],
  );
  /** 속보 점 숫자 배지 사이드바 목록 — perspectives.length 와 길이가 정확히 같다 */
  const streamPerspSpotItems = useMemo(
    () =>
      streamPerspSpot
        ? newsStreamPerspectiveItems(streamPerspSpot, labelLanguage === "en")
        : [],
    [labelLanguage, streamPerspSpot],
  );

  /** 지도 마커 클릭 — 콜아웃 단계를 건너뛰고 그 사건의 양피지 사건 파일을 바로 연다. */
  const openDossierFromMarker = openDossierById;

  /**
   * 마커 호버 미리보기 — 마우스를 올리면 그 자리에 작은 콜아웃만 띄운다(카메라는 움직이지 않는다).
   * 벗어나면 잠시 뒤 스스로 닫히고, 콜아웃 위로 마우스가 올라가면 닫기를 미룬다(콜아웃을 누르러 갈 수 있게).
   * 이미 양피지 사건 파일이 열려 있으면 방해하지 않는다.
   */
  const previewOnHover = useCallback(
    (id: string | null) => {
      if (id == null) {
        scheduleHoverPreviewClose();
        return;
      }
      cancelHoverPreviewClose();
      if (stackParchmentId != null || strikeParchmentId != null || frontParchmentIndex != null) return;
      if (hoverPreviewIdRef.current === id) return;
      const picked = liveDeskItems.find((x) => x.id === id) ?? strikeStackItems.find((x) => x.id === id);
      if (!picked || !hasStackLocation(picked)) return;
      hoverPreviewIdRef.current = id;
      openEventCallout(calloutFromStackItem(picked, labelLanguage));
    },
    [
      cancelHoverPreviewClose,
      frontParchmentIndex,
      labelLanguage,
      liveDeskItems,
      openEventCallout,
      scheduleHoverPreviewClose,
      stackParchmentId,
      strikeParchmentId,
      strikeStackItems,
    ],
  );

  // 베타 퍼널 2단 — 사건 파일이 열리고 닫히는 것을 알린다(닫힌 뒤에 가운데 이메일 창이 뜬다)
  useEffect(() => {
    if (stackParchmentId == null) {
      noteCaseFile(false);
      return;
    }
    const opened = deskItems.find((x) => x.id === stackParchmentId);
    noteCaseFile(
      true,
      opened ? { title: labelLanguage === "en" ? (opened.titleEn ?? opened.title) : opened.title, verdict: opened.flashVerdict ?? null } : null,
    );
  }, [stackParchmentId, deskItems, labelLanguage]);

  /** 콜아웃을 눌렀을 때 그 사건의 양피지 사건 파일을 연다 */
  const openDossierFromCallout = openDossierById;

  /**
   * 하단 뉴스 창에서 기사를 골랐을 때 — 외부 원문으로 나가지 않고 그 사건의 양피지 사건 파일을 연다.
   * 이미 속보 목록에 있는 기사는 그 ID로 바로 열고, 없는 RSS 기사는 제목·요약·출처·시각·원문 URL로
   * 즉석 사건을 만들어 목록에 끼워 넣는다(원문은 사건 파일 안의 원문 링크로 연다).
   *
   * `options.point`는 제목에서 읽은 좌표 대신 쓸 자리다(위쪽 속보 배너는 배너가 맞춘 좌표를 넘긴다).
   * `options.fly === false`면 부르는 쪽이 지도는 이미 옮겼으므로 다시 날지 않고 사건 파일만 바로 연다.
   */
  const openNewsDossier = useCallback(
    (
      article: NewsStreamItem,
      options: {
        point?: { lat: number; lng: number } | null;
        fly?: boolean;
        /** 하단 「속보 피드」 창에서 열었는가 — 「← 목록」이 그 속보 리스트로 돌아간다 */
        fromBottomFeed?: boolean;
      } = {},
    ) => {
      const ko = labelLanguage !== "en";
      const point = options.point !== undefined ? options.point : resolveNewsCoords(article);
      const built = stackItemFromNewsItem(article, ko, point ?? undefined);
      if (!built) {
        // 시간·제목이 없어 사건 파일을 만들 수 없는 기사 — 눌렀는데 아무 일도 없으면 안 된다. 원문이라도 새 탭으로 연다
        bottomFeedDossierOriginRef.current = null;
        openExternalUrl(article.link);
        return;
      }
      dismissLayerPanel(true);
      setIntelSheetOpen(false);
      setSelected(null);
      setFrontParchmentIndex(null);
      dismissEventCallout();
      cancelHoverPreviewClose();
      hoverPreviewIdRef.current = null;
      const existing = liveDeskItems.find((x) => x.id === built.id);
      const targetId = existing?.id ?? built.id;
      // 사건 파일을 닫을 때 돌아갈 자리 — 하단 속보창에서 열었으면 그 속보 리스트로 돌아간다
      bottomFeedDossierOriginRef.current = options.fromBottomFeed
        ? bottomFeedDossierOriginFor(targetId)
        : null;
      if (!existing) setPinnedDeskItem(built);
      const after = () => {
        if (isMobileFeedViewport) openMobileFeedItem(targetId);
        else revealDeskItem(targetId);
      };
      if (options.fly === false) {
        after();
        return;
      }
      const coords = hasStackLocation(built) ? { lat: built.lat, lng: built.lng } : null;
      /**
       * 하단 속보창에서 좌표 있는 기사를 열면 「옆으로 열기」 — 왼쪽에서 지도가 날아가는 동안
       * 오른쪽에서 사건 파일 창이 같이 밀려 들어온다(lib/dossierSideMotion, 2026-12-25 필성 요청).
       * 좌표가 없거나 폰·좁은 창·모션 줄이기면 아래 예전 길(착지 뒤 열기 또는 바로 열기)을 탄다.
       */
      const viewportWidth = typeof window === "undefined" ? 0 : window.innerWidth;
      if (
        options.fromBottomFeed &&
        globeReady &&
        shouldOpenDossierSide({
          viewportWidth,
          isPhoneUi,
          isMobileFeedViewport,
          reducedMotion: prefersReducedMotion(),
          hasCoords: coords != null,
        })
      ) {
        const widthPx = dossierSideWidthPx(viewportWidth);
        const token = beginDossierSide(widthPx);
        flyThenOpen({
          coords,
          altitude: 0.5,
          openWithFlight: true,
          padding: dossierSidePadding(widthPx),
          open: after,
          onLanded: () => markDossierSideLanded(token),
        });
        return;
      }
      // 좌표를 아는 기사는 지도가 먼저 착지한 뒤 사건 파일이 열린다(모르면 지금처럼 바로)
      flyThenOpen({
        coords,
        altitude: 0.5,
        open: after,
      });
    },
    [
      bottomFeedDossierOriginFor,
      cancelHoverPreviewClose,
      dismissEventCallout,
      dismissLayerPanel,
      flyThenOpen,
      globeReady,
      isMobileFeedViewport,
      isPhoneUi,
      labelLanguage,
      liveDeskItems,
      openMobileFeedItem,
      revealDeskItem,
    ],
  );

  /**
   * UKMTO 고문 A4 「사건 파일(교차검증) 보기」 — A4 를 닫고 그 UKMTO 사건의 양피지 사건 파일
   * (ParchmentDossier)을 바로 연다. 지도는 이미 그 해역에 착지해 있으므로 다시 날지 않는다.
   * 속보 목록에 아직 없거나 상한 밖이면 같은 모양의 사건 항목을 만들어 끼워 넣는다.
   */
  const openUkmtoDossier = useCallback(
    (incident: UkmtoIncidentPoint) => {
      closeUkmtoA4();
      bottomFeedDossierOriginRef.current = null;
      const built = stackItemFromUkmto(incident, labelLanguage !== "en");
      if (!built) {
        // 사건 시각이 없는 등 사건 파일을 만들 수 없는 건 — 기존 UKMTO 양피지 브리프로 넘어간다
        openUkmtoBrief(incident);
        return;
      }
      dismissLayerPanel(true);
      setIntelSheetOpen(false);
      setSelected(null);
      setFrontParchmentIndex(null);
      dismissEventCallout();
      cancelHoverPreviewClose();
      hoverPreviewIdRef.current = null;
      const existing = liveDeskItems.find((x) => x.id === built.id);
      const targetId = existing?.id ?? built.id;
      if (!existing) setPinnedDeskItem(built);
      if (isMobileFeedViewport) openMobileFeedItem(targetId);
      else revealDeskItem(targetId);
    },
    [
      cancelHoverPreviewClose,
      closeUkmtoA4,
      dismissEventCallout,
      dismissLayerPanel,
      isMobileFeedViewport,
      labelLanguage,
      liveDeskItems,
      openMobileFeedItem,
      openUkmtoBrief,
      revealDeskItem,
    ],
  );

  /**
   * 위쪽 속보 배너를 눌렀을 때 — 배너가 가리킨 속보의 양피지 사건 파일을 연다.
   * 다른 카드와 같은 순서다: 지도가 그 좌표로 먼저 날아가 착지하고 타겟 펄스를 두른 뒤 사건 파일이
   * 열린다(flyThenOpen). 배너의 onFlyTo도 같은 자리로 날리지만, 여기서 시작하는 비행이 이어받는다.
   * 같은 속보를 뉴스 목록에서 id·원문 주소·제목으로 찾고, 없으면 배너가 들고 있는 값으로 즉석에서 만든다.
   * 좌표는 배너가 내용에서 다시 맞춘 값이므로 제목에서 추정한 좌표 대신 그 값을 사건 파일 핀에 쓴다.
   */
  const openAlertDossier = useCallback(
    (alert: FlashAlert) => {
      const item = newsStreamItemForAlert(alert, deskNewsPool);
      const lat = alert.lat;
      const lng = alert.lng;
      openNewsDossier(
        item,
        lat != null && lng != null ? { point: { lat, lng } } : {},
      );
    },
    [deskNewsPool, openNewsDossier],
  );

  /**
   * `?event={id}` — `/e/[id]`의 「지구본에서 이 사건 보기 →」가 데려오는 사건.
   * 속보 목록에 있으면 그대로, 상한(최신 100건) 밖이면 원본 속보에서 같은 모양으로 만들어 끼워 넣는다.
   */
  const resolveDeskItemForEvent = (eventId: string): StackItem | null => {
    const inDesk = findStackItemForEventId(eventId, deskItems);
    if (inDesk) return inDesk;
    const ev = liveuaEvents.find((e) => e.id === eventId);
    if (ev) return stackItemFromLiveua(ev, layerPrefs.labelLanguage !== "en");
    return findStackItemForEventId(eventId, myCaseStackItems);
  };
  /**
   * 공유 링크의 사건을 연다 — 폰·좁은 화면은 사건 카드를 누른 것과 같은 길(openMobileFeedItem),
   * 그 밖은 속보 목록에서 누른 것과 같은 길(selectDeskItem). 지도 이동·읽음 표시는 두 길이 이미 한다.
   */
  const openDeskItemFromEventLink = useStableCallback((item: StackItem) => {
    bottomFeedDossierOriginRef.current = null;
    const inList = liveDeskItems.some((i) => i.id === item.id);
    if (!inList) setPinnedDeskItem(item);
    flyThenOpen({
      coords: hasStackLocation(item) ? { lat: item.lat, lng: item.lng } : null,
      altitude: 0.5,
      open: () => {
        if (isMobileFeedViewport) openMobileFeedItem(item.id);
        else revealDeskItem(item.id);
      },
    });
  });
  useEventDeeplink({
    ready: globeReady || isPhoneUi,
    loading: isLoading,
    failed: Boolean(loadError),
    resolve: resolveDeskItemForEvent,
    open: openDeskItemFromEventLink,
  });

  const renderFeedTab = useCallback((id: FeedTabId) => {
    const en = labelLanguage === "en";
    if (id !== "front") return null;
    if (frontNewsItems.length === 0) {
      return (
        <p className="px-2.5 py-2 text-micro text-teal-100/50">
          {en ? "No front news." : "전선 소식이 없습니다."}
        </p>
      );
    }
    return (
      <ul className="divide-y divide-teal-500/10">
        {frontNewsItems.slice(0, 30).map((it) => {
          const isRead = liveuaReadIds.has(it.id);
          return (
            <li key={it.id}>
              <button
                type="button"
                className={`w-full px-2.5 py-1.5 text-left text-micro hover:bg-teal-500/10 ${
                  isRead ? "opacity-55 hover:opacity-90" : ""
                }`}
                // 지도 네온·수신함과 같은 길(id로 연다). 순서 번호로 열면 피드를 새로 받을 때
                // 번호가 가리키는 속보가 바뀌어 열린 사건 파일이 갑자기 다른 속보로 바뀐다.
                // 수신함 상한(100건) 밖으로 밀린 전선 속보도 열리도록 목록 밖이면 고정해서 연다.
                onClick={() => openDeskItemFromEventLink(it)}
              >
                <span className="flex flex-wrap items-center gap-x-1.5 text-teal-200/70">
                  {!isRead ? (
                    <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-orange-500" />
                  ) : null}
                  <span className="tabular-nums">
                    {new Date(it.at).toISOString().slice(5, 16).replace("T", " ")}
                  </span>
                  <span>{it.place}</span>
                  {/* 어느 채널·집계에서 왔는지 — Liveuamap이 아닌 속보만 표시한다 */}
                  {it.sourceLabel ? (
                    <span className="text-teal-200/50">{it.sourceLabel}</span>
                  ) : null}
                </span>
                <span className="line-clamp-2 text-meta text-cyan-50/90">{it.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }, [labelLanguage, frontNewsItems, liveuaReadIds, openDeskItemFromEventLink]);

  /** 지도 위 속보 지점(네온). 열려 있는 사건·고른 클러스터는 흰 고리로 표시 */
  const flashNeonData = useMemo(
    () =>
      buildFlashNeonPoints(
        liveDeskItems,
        (id) => deskCategory(liveDeskItems.find((x) => x.id === id)!, liveDeskShipIds.has(id)),
        Date.now(),
        newsSpot?.anchorId ?? deskOpenId,
      ),
    [deskOpenId, liveDeskItems, liveDeskShipIds, newsSpot],
  );

  /**
   * 지구본 아래 실시간 수신 띠가 읽는 수량 — 화면이 이미 들고 있는 실제 목록의 길이다.
   * 여기서 더하거나 빼지 않는다(항공기는 민항기 + 군용기 표시분 그대로).
   */
  const liveTelemetryCounts = useMemo(
    () => ({
      adsb: milAircraft.length + civAircraft.length,
      ais: aisVessels.length,
      firms: firmsFires.length,
      news: deskNewsPool.length,
    }),
    [aisVessels.length, civAircraft.length, deskNewsPool.length, firmsFires.length, milAircraft.length],
  );

  /**
   * OSINT 우측 그룹 범례에 그대로 넘기는 실시간 건수 — 화면이 이미 들고 있는 목록 길이·필터 카운트만 쓴다.
   * 지어낸 숫자 0, 꺼졌거나 안 불러온 레이어는 범례가 「—」로 둔다.
   */
  const osintCounts = useMemo<OsintLegendCounts>(() => {
    const byKind: Record<string, number> = {};
    for (const p of visibleStaticPoints) {
      const k = `kind:${p.kind}`;
      byKind[k] = (byKind[k] ?? 0) + 1;
    }
    let crinkPaths = 0;
    for (const n of Object.values(crinkInfraPathCountByCategory)) crinkPaths += n ?? 0;
    return {
      ...byKind,
      firms: visibleFirmsFires.length,
      conflictEvents: conflictEventMarkers.length,
      ukmto: ukmtoIncidents.length,
      navarea: navareaFeatures.length,
      militaryWarningZones: militaryWarningZones.length,
      launchHazards: launchHazardZones.length,
      militaryExercises: combinedMilitaryExercises.length,
      tzevaAdom: tzevaAdomActive.length,
      neptun: visibleNeptunThreats.length,
      russiaStrikes: russiaStrikeIncidentMarkers.length,
      // 예멘–사우디·홍해 — 이 전장(theater)으로 분류된 전장 이벤트 수 / 홍해·아덴만 상자(10–30°N, 32–52°E)의 UKMTO 경보 수
      yemenEvents: conflictEventMarkers.filter((m) => m.theater === "yemen").length,
      yemenUkmto: ukmtoIncidents.filter(
        (u) => typeof u.lat === "number" && typeof u.lng === "number" && u.lat >= 10 && u.lat <= 30 && u.lng >= 32 && u.lng <= 52,
      ).length,
      nkMissile: koreaMissileIncidentMarkers.length,
      newfeeds: newfeedsAttacks.length,
      europeDrone: europeDroneIncidentMarkers.length,
      // 전술창 범례 — 실제 불러온 피처 수만: 전쟁·교전 구역(전투 등급 분쟁) / 교전 구역(API) 
      warZones: (data.disputes ?? []).filter((d) => isCombatHazard(d)).length,
      conflictZones: visibleConflictZones.length,
      firmsCrossCheck: firmsCrossCheckMarkers.length,
      escalation: escalationVisible.length,
      telegram: telegramAlerts.length,
      gdeltWar: layerPanelGdeltCounts.war,
      gdeltDiplomatic: layerPanelGdeltCounts.diplomatic,
      gdeltProtest: layerPanelGdeltCounts.protest,
      cyber: cyberEvents.length,
      election: electionEvents.length,
      chinaTaiwan: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-taiwan").length,
      chinaJapan: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-japan").length,
      chinaPhilippines: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "china-philippines").length,
      usChina: chinaTheaterIncidentMarkers.filter((m) => m.dyad === "us-china").length,
      reefWatch: reefWatch?.overview.featureCount ?? 0,
      weeklyShipMoves: combinedShipMovesMap.length,
      disguisedVessels: disguisedVessels.length,
      milAircraft: milAircraft.length,
      civAircraft: civAircraft.length,
      usCarriers: usCarriers.length,
      militaryBases: visibleMilitaryBaseAreas.length,
      milMissileSiloFields: visibleMissileSiloFields.length,
      reconSat: reconSatelliteMarkers.length || reconTleCount,
      gpsJam: gpsJamCellCount,
      ais: aisVessels.length,
      shipping: visibleShipping.length,
      cables: visibleCables.length,
      oilPipelines: visibleOilPipelines.length,
      gasPipelines: visibleGasPipelines.length,
      subseaPipelines: visibleSubseaPipelines.length,
      logisticsRisk: visibleStaticPoints.filter((p) => p.kind === "chokepoint" || p.kind === "logistics-hub").length,
      crinkInfraPaths: crinkPaths,
    };
  }, [
    aisVessels.length,
    chinaTheaterIncidentMarkers,
    civAircraft.length,
    combinedMilitaryExercises.length,
    conflictEventMarkers,
    crinkInfraPathCountByCategory,
    cyberEvents.length,
    disguisedVessels.length,
    electionEvents.length,
    escalationVisible.length,
    europeDroneIncidentMarkers.length,
    visibleConflictZones.length,
    data.disputes,
    firmsCrossCheckMarkers.length,
    gpsJamCellCount,
    koreaMissileIncidentMarkers.length,
    launchHazardZones.length,
    layerPanelGdeltCounts,
    militaryWarningZones.length,
    milAircraft.length,
    navareaFeatures.length,
    newfeedsAttacks.length,
    reconSatelliteMarkers.length,
    reconTleCount,
    combinedShipMovesMap.length,
    reefWatch,
    russiaStrikeIncidentMarkers.length,
    telegramAlerts.length,
    tzevaAdomActive.length,
    ukmtoIncidents,
    usCarriers.length,
    visibleCables.length,
    visibleFirmsFires.length,
    visibleGasPipelines.length,
    visibleMilitaryBaseAreas.length,
    visibleMissileSiloFields.length,
    visibleNeptunThreats.length,
    visibleOilPipelines.length,
    visibleShipping.length,
    visibleStaticPoints,
    visibleSubseaPipelines.length,
  ]);

  // 속보·급변·Flash 알림음은 첫 터치 뒤에야 난다 — 브라우저가 모든 AudioContext를 잠가 둔다.
  // 두 소리 문맥(arrivalSound·spikeSound)을 한 자리에서 첫 제스처마다 깨워 둔다.
  useEffect(() => armAlertAudioWake(), []);
  // 속보 배너가 날아갈 좌표를 내용에서 다시 맞출 때 쓸 세계 도시 사전을 미리 받아 둔다
  useEffect(() => {
    void preloadFlashLocationWorld();
  }, []);

  /**
   * 위쪽 배너·급변 카드가 쓰는 최근 속보 30건 — 표시 제목과 매칭 글을 함께 든다.
   * 배너는 이 목록에서 「예측 마켓과 걸린 글」을 먼저 고르고(arrivalWatch), 급변 카드는
   * 같은 목록에서 「지금 튄 마켓과 걸린 글」을 찾는다(flashBanner.bestBannerCause).
   * 매번 다시 만들면 폴링마다 flashMatchText를 수십 번 부르게 되어 한 번만 만든다.
   */
  const bannerArrivals = useMemo(
    () =>
      deskItems
        // UKMTO는 최신 사건만 Flash 후보로 — 묵은 사건이 늦게 올라와도 배너가 서지 않는다
        .filter((it) => it.source !== "ukmto" || Date.now() - it.at <= UKMTO_FLASH_MAX_AGE_MS)
        .slice(0, 30)
        .map((it) => {
        const pub = it.times?.publishedAt;
        return {
          id: it.id,
          title: layerPrefs.labelLanguage === "en" ? it.titleEn || it.title : it.title,
          at: it.at,
          lat: Number.isFinite(it.lat) ? it.lat : null,
          lng: Number.isFinite(it.lng) ? it.lng : null,
          source: it.sourceLabel ?? null,
          category: deskCategory(it, liveDeskShipIds.has(it.id)),
          text: flashMatchText(it),
          // 출처가 직접 보낸 좌표만 믿는다 — RSS 좌표는 제목·본문에서 추정한 값이라 속보 내용으로 다시 맞춘다
          coordsFromSource: hasSourceLocation(it),
          // 배너를 누르면 이 속보의 양피지 사건 파일을 연다 — 같은 글을 찾을 단서와 발행 시각을 함께 싣는다
          url: it.url ?? null,
          publishedAt: new Date(Number.isFinite(pub) ? (pub as number) : it.at).toISOString(),
          // 검증 근거 — 교차확인 Flash는 이 값이 검증된 속보에만 선다
          verdict: it.flashVerdict ?? null,
          tier1Confirmed: it.flashTier1Confirmed ?? null,
          independentCount: it.flashIndependentCount ?? null,
          trustTier: it.trustTier ?? null,
          outletVetted: it.outletVetted ?? null,
        };
      }),
    [deskItems, layerPrefs.labelLanguage, liveDeskShipIds],
  );

  /**
   * 원인 미상 선행신호(예측시장 급변·에너지 시설 이상·위성 열점·UKMTO·7700) 뒤에
   * 같은 사안·위치의 후속 속보가 뒤늦게 뜨면 두 기록을 나란히 묶어 한 번만 다시 알린다.
   * 첫 목록은 기준선이라 아무것도 울리지 않는다(규칙은 lib/retroactiveFollowup).
   */
  useRetroactiveFollowupWatcher({
    enabled: !landingCurtainActive && !mobileFlashBlocked,
    news: bannerArrivals,
    energy: energyAnomalies.state,
    firmsFires,
    ukmtoIncidents,
    adsbEmergency: adsbEmergencyOffer,
  });

  /**
   * "방금 무엇이 왔나" — 속보 목록과 수량을 한 번 훑어 새로 온 것만 남긴다.
   * 첫 화면은 기준선일 뿐이라 아무 소리도 한 줄도 뜨지 않는다(규칙은 lib/arrivalWatch).
   */
  useEffect(() => {
    // 모바일에서는 Flash 경보·도착음을 아예 세우지 않는다
    if (mobileFlashBlocked) return;
    noteArrivalSnapshot({
      news: bannerArrivals,
      db: liveTelemetryCounts,
      /** 이 속보와 걸린 예측 마켓 — 매칭 글은 원문(영어)을 함께 넣어야 걸린다(`flashMatchText`) */
      marketFor: (item) => bannerMarketFor(item.text || item.title, bannerPrepared),
    });
  }, [bannerArrivals, bannerPrepared, liveTelemetryCounts, mobileFlashBlocked]);

  /** 열린 속보가 미사일 발사 글이고 기종이 읽히면 그 속보 위치 기준 사거리 원을 지구본에 그린다 */
  const autoMissileRanges = useAutoMissileRanges(deskOpenId != null);
  const jmodReports = useJmodLaunches(deskOpenId != null);
  const missileRangeFc = useMemo(() => {
    // 중·러·이·북 감시 창에서 띄운 발사 거점 사거리 원이 있으면 그것을 먼저 그린다
    if (crinkRangeRequest) {
      const spec = missileSpecById(crinkRangeRequest.specId);
      if (spec) return missileRangeGeoJson(crinkRangeRequest.lat, crinkRangeRequest.lng, spec);
    }
    if (deskOpenId == null) return null;
    const item = liveDeskItems.find((x) => x.id === deskOpenId);
    if (!item || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return null;
    const text = flashMatchText(item);
    const hit = missileRangeForText(text, autoMissileRanges);
    if (!hit) return null;
    const own = flightFiguresOf(text);
    const jmod = jmodReportForFlash(text, item.at, jmodReports);
    return missileRangeGeoJson(item.lat, item.lng, hit.spec, { distanceKm: own.distanceKm ?? jmod?.distanceKm, apogeeKm: own.apogeeKm ?? jmod?.apogeeKm });
  }, [crinkRangeRequest, deskOpenId, liveDeskItems, autoMissileRanges, jmodReports]);

  /** 감시 창의 「지구본에 사거리 띄우기」 — 발사 거점으로 날아가고 사거리 원을 그린 뒤 창을 접는다 */
  const handleCrinkShowRange = useCallback(
    (req: CrinkRangeRequest) => {
      setCrinkRangeRequest(req);
      unifiedFlyTo(req.lat, req.lng, 0.55);
      setCrinkWatchOpen(false);
    },
    [unifiedFlyTo],
  );

  const handleEventCalloutHover = useCallback((hovering: boolean) => {
    hoverCalloutHeldRef.current = hovering;
    if (hovering) cancelHoverPreviewClose();
    else scheduleHoverPreviewClose();
  }, [cancelHoverPreviewClose, scheduleHoverPreviewClose]);

  /** 지도 불꽃 클릭 — 그 사건의 양피지 사건 파일로 바로 */
  const handleLiveuaStrikeClick = useCallback((item: unknown) => {
    openDossierFromMarker((item as StrikeFlame).id);
  }, [openDossierFromMarker]);

  const handleLiveuaStrikeHover = useCallback((item: unknown | null) => {
    previewOnHover(item ? (item as StrikeFlame).id : null);
  }, [previewOnHover]);

  /**
   * 급유기·VIP 집결 기체의 궤적·라벨 GeoJSON. 집결 목록이 바뀔 때만 다시 굽는다
   * (집결이 없으면 빈 FeatureCollection).
   */
  const tankerSurgeTrailsGeoJson = useMemo(
    () => buildTankerSurgeTrailGeoJson(tankerVipSurges),
    [tankerVipSurges],
  );

  /**
   * 충격파 연결선 아크 — 선택된 사건(사건 파일·노트 보고서)의 좌표가 있을 때만
   * 사건 좌표에서 가장 가까운 해협·물류 거점으로 대권 호를 굽는다.
   * 선택이 풀리면(deskOpenId == null) 빈 FeatureCollection이라 지도 레이어도 정리된다.
   * 추가 유료 API 0 — 저장소의 해협·물류 거점 좌표만 계산한다(shockwaveLinks.ts).
   */
  const shockwaveArcsGeoJsonFc = useMemo<FeatureCollection>(() => {
    if (deskOpenId == null) return { type: "FeatureCollection", features: [] };
    const item = liveDeskItems.find((x) => x.id === deskOpenId);
    if (!item || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) {
      return { type: "FeatureCollection", features: [] };
    }
    const keywords = extractShockwaveKeywords(
      [item.title, item.titleEn ?? "", item.place ?? "", item.detail ?? "", item.detailEn ?? ""].join(" "),
      { sea: item.sea, topic: item.feedTopic },
    );
    const links = buildShockwaveLinks({ lat: item.lat, lng: item.lng }, { keywords });
    if (!links || links.links.length === 0) return { type: "FeatureCollection", features: [] };
    return shockwaveArcsGeoJson({ lat: item.lat, lng: item.lng }, links.links);
  }, [deskOpenId, liveDeskItems]);

  const mapGlobeProps = useGlobeMapGlobeProps({
    showLeftPanel,
    landingCovered,
    globeTextures,
    basemapMode,
    ultraLite,
    tankerSurgeTrails: tankerSurgeTrailsGeoJson,
    milTrackTrails: milTrackOverlay.trails,
    milStandoffs: milTrackOverlay.standoffs,
    shockwaveArcs: shockwaveArcsGeoJsonFc,
    onWebglContextLost: handleWebglContextLost,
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
    onDismissEventCallout: dismissEventCallout,
    onOpenEventCallout: openDossierFromCallout,
    // 콜아웃 위로 마우스가 올라가면 닫기를 미룬다 — 호버 미리보기를 눌러 사건 파일로 갈 수 있게
    onEventCalloutHover: handleEventCalloutHover,
    // 클릭은 콜아웃 단계를 건너뛰고 곧바로 양피지 사건 파일을 연다. 사건 파일에 없는 불꽃만 기존 큰 양피지로.
    onLiveuaStrikeClick: handleLiveuaStrikeClick,
    onLiveuaStrikeHover: handleLiveuaStrikeHover,
    flashNeonData,
    onFlashNeonClick: handleNewsSpotClick,
    onFlashNeonHover: previewOnHover,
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
    handleMilAircraftSelect,
    handleCivAircraftSelect,
    setHoveredMilAircraft,
    gdeltPinSymbols,
    viinaEventDotsData,
    handleGdeltPinClick,
    handleGdeltPinHover,
    aisDisplayPoints,
    aisSymbolSelectedMmsi: aisTrackMmsi,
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
    // 「2 예측」 화면은 매트 지도(SVG)가 화면을 덮는다 — 그 뒤 지구본에서 17MB 야간 불빛을 새로 받지 않게 끈다
    showNightSide: layerPrefs.showNightSide && !predictionBoardOpen,
    polygonDataWithUkraine,
    hubHighlightIsos,
    activeHubId,
    gpsJamDate,
    gpsJamSpaceWeather,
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
    selectedAxisPathId: selectedAxisLink?.pathId ?? null,
    groundEnergyAnomalies,
    showStrikeFlash,
    showStrategicNuclearSites,
    showNuclearSubWatch,
    showCrinkBases,
    showStrategicInfra,
    showMajorMilitaryOob,
    onSelectOobSite: handleOobSiteSelect,
  });

  /**
   * 모바일 사건 카드 피드 노드 — 폰 첫 화면(MobileHomeView 첫 탭)과 768px 미만 지구본 위가 같은 것을 쓴다.
   * 폰은 3D 지구본을 마운트하지 않는 설계(DESIGN.md 「모바일 전략」)이므로 지도 칸은 2D 위치 지도다.
   *
   * 폰 여부는 폭과 따로 본다(2026-12-10). 폰을 가로로 들거나 넓은 폰(768px 이상)은
   * `isPhoneUi`는 참인데 `isMobileFeedViewport`는 거짓이다. 그때도 노드를 만든다.
   */
  const mobileFeedLoading = newsStreamPayload === null;
  /**
   * 폰 사건 탭 맨 위 — 「핵심 선행 신호 히어로」. 지구본 히어로와 같은 컴포넌트를 종이 결로 그린다.
   * 「지도에서 보기」를 누르면 지도 탭으로 넘어가 그 신호 좌표를 보여 준다.
   */
  const mobileFirstSignalHeroNode = showMobileFirstSignalHero({ isPhoneUi, tab: mobileAppTab }) ? (
    <FirstSignalHero
      lang={labelLanguage}
      news={moverNews}
      variant="mobile"
      enabled={!landingCurtainActive && entryGate === null}
      livePriority={heroLivePriority}
      onGoToSignal={handleGoToFirstSignal}
      onGoToLive={handleGoToLiveSignal}
    />
  ) : null;
  const mobileFeedFocus =
    liveDeskItems.find((i) => i.id === mobileFeedFocusId) ??
    liveDeskItems.find((i) => Number.isFinite(i.lat) && Number.isFinite(i.lng)) ??
    liveDeskItems[0] ??
    null;
  const mobileEventFeedNode = isPhoneUi || isMobileFeedViewport ? (
    <MobileEventFeed
      lang={labelLanguage}
      items={liveDeskItems}
      newsPool={deskNewsPool}
      fires={firmsFires}
      countries={viewportCountries}
      pane={isPhoneUi ? "feed" : mobileFeedPane}
      onPaneChange={(next) => {
        if (isPhoneUi) {
          // 폰은 지도가 따로 탭에 있으므로 앱 탭을 옮긴다
          setMobileAppTab(next === "map" ? "map" : "events");
          return;
        }
        setMobileFeedPane(next);
      }}
      surface={isPhoneUi ? "map" : "globe"}
      showPaneToggle={!isPhoneUi}
      featureFirst={isPhoneUi}
      mapNode={
        !isPhoneUi && mobileFeedFocus ? (
          <IncidentMiniMap
            item={mobileFeedFocus}
            others={liveDeskItems}
            lang={labelLanguage === "en" ? "en" : "ko"}
            kindLabel={labelLanguage === "en" ? "Event" : "사건"}
            heightClass="h-full"
            interactive
          />
        ) : null
      }
      onOpen={openMobileFeedItem}
      loading={mobileFeedLoading}
      embedded={isPhoneUi}
      className={isPhoneUi ? "" : undefined}
    />
  ) : null;

  /**
   * 무거운 자식(DashboardTopChrome · LiveFlashDesk · DynamicIntelStack)은 React.memo 로 감싸 두었다.
   * GlobeDashboard 는 라이브 폴링·타이머로 자주 다시 그려지므로, 넘기는 핸들러와 JSX 슬롯 참조가
   * 매 렌더 새로 만들어지면 memo 가 무의미해진다. 이벤트 핸들러는 useStableCallback(최신 클로저를
   * 부르는 고정 참조)으로, 슬롯은 의존 값이 바뀔 때만 새로 만든다.
   */
  const onFlyToCoordsStable = useStableCallback((lat: number, lng: number, altitude?: number) =>
    unifiedFlyTo(lat, lng, altitude),
  );
  const onOpenSourcesStable = useStableCallback(() => setShowSourcesPanel(true));
  const openBriefingSignup = useStableCallback(() => setBriefingSignupOpen(true));
  const onOpenPurposeJobStable = useStableCallback(() => setPurposeJobForced(true));
  const onOpenSettingsStable = useStableCallback(() => openLeftDrawer("settings"));
  const onOpenDataStable = useStableCallback(() => openLeftDrawer("data"));
  const onOpenControlsGuideStable = useStableCallback(() => setShowControlsGuide(true));
  const onToggleMarketBoardStable = useStableCallback(() => setMarketBoardOpen((open) => !open));
  /**
   * 독 「예측시장」 칸 — 2026-12-22 지시 "예측시장은 바로 큰창이 열리도록".
   * 작은 보드를 먼저 펼치지 않고 예측시장 큰 창(호가창 · 폴리마켓·칼시 · 매크로 데스크)을
   * 「폴리마켓·칼시」 칸으로 바로 연다. 작은 보드(오늘 시장이 움직인 사안)는 큰 창 머리의
   * 「보조 창」 단추가 여닫는다(onToggleMarketBoardStable).
   */
  const onOpenPredictionMarketStable = useStableCallback(() => {
    setMarketWindowRequest({ category: "prediction", nonce: Date.now() });
    setPolymarketPanelOpen(true);
  });
  /**
   * 트레이더 상황판의 「지구본에서 위치 보기 →」 — 관측/전술 프리셋을 다시 맞추고(보드 닫힘·저장·주소 동기화)
   * 카드가 지정한 레이어(예: 해협 → 물류 거점)를 켠 뒤 그 좌표로 날아간다.
   */
  const onTraderBoardViewOnGlobeStable = useStableCallback(
    (target: { lat: number; lng: number; mode: "observe" | "tactical"; layers?: ReadonlyArray<keyof LayerPrefs>; altitude?: number }) => {
      applyGlobeModePreset(target.mode);
      const current = peekDraftPrefs() as unknown as Record<string, unknown>;
      const setPref = togglePref as unknown as (key: keyof LayerPrefs, value: boolean) => void;
      for (const key of target.layers ?? []) {
        if (current[key as string] !== true) setPref(key, true);
      }
      unifiedFlyTo(target.lat, target.lng, target.altitude ?? 0.9);
    },
  );
  /** 트레이더 상황판 — 예측시장 한 줄을 누르면 예측시장 큰 창으로 그 마켓 보고서를 연다 */
  const onTraderBoardOpenMarketStable = useStableCallback((marketId: string) => {
    setPredictFocusId(marketId);
    setMarketWindowRequest({ category: "prediction", nonce: Date.now() });
    setPolymarketPanelOpen(true);
  });
  /** 트레이더 상황판 카드의 「전체 창 ↗」 — 기존 시장 큰 창의 해당 칸(호가창·예측시장·매크로 데스크)을 연다 */
  const onTraderBoardOpenMarketWindowStable = useStableCallback(
    (category: MarketWindowCategory, macroSection?: MacroDeskSection) => {
      setMarketWindowRequest({ category, macroSection, nonce: Date.now() });
      setPolymarketPanelOpen(true);
    },
  );
  /** 트레이더 상황판의 헤드라인·트리거 제목 — 지구본은 뒤에 두고 사건 파일만 바로 연다 */
  const onTraderBoardOpenSignalStable = useStableCallback((item: NewsStreamItem) => {
    openNewsDossier(item, { fly: false });
  });
  /** 트레이더 상황판 「지구본으로 돌아가기」 — 관측 모드로 돌아간다 */
  const onTraderBoardCloseStable = useStableCallback(() => applyGlobeModePreset("observe"));
  /** 「2 예측」 「지구본으로 돌아가기」 — 관측(4 인프라) 모드로 돌아간다 */
  const onPredictionDeskCloseStable = useStableCallback(() => applyGlobeModePreset("observe"));
  const onOpenSearchMarketStable = useStableCallback((market: PolymarketMarket) =>
    setPredictFocusId(market.id),
  );
  const onToggleMyIndexStable = useStableCallback(() => setMyIndexOpen((open) => !open));
  const onToggleLiveDeskStable = useStableCallback(() => {
    // 독 맨 위 「속보」 칸 — 수신함을 열고 닫는다. 닫을 때는 헤더 ×와 같은 길로 닫아
    // 새 속보가 들어와도 다시 세우지 않는다(deskInboxDismissedRef).
    bottomFeedDossierOriginRef.current = null;
    setStackParchmentId(null);
    setFrontParchmentIndex(null);
    setPinnedDeskItem(null);
    if (deskInboxShown) {
      deskInboxDismissedRef.current = true;
      setDeskInboxOpen(false);
    } else {
      deskInboxDismissedRef.current = false;
      setDeskInboxOpen(true);
    }
  });
  /** ⌘K 커맨드 팔레트 — 시그널 데스크는 토글이 아니라 «열기»만 한다(이미 열려 있어도 그대로) */
  const onOpenSignalDeskStable = useStableCallback(() => {
    bottomFeedDossierOriginRef.current = null;
    setStackParchmentId(null);
    setFrontParchmentIndex(null);
    setPinnedDeskItem(null);
    deskInboxDismissedRef.current = false;
    setDeskInboxOpen(true);
  });
  /** ⌘K 커맨드 팔레트 — 지형 ↔ 인텔 지도 전환 */
  const onToggleBasemapStable = useStableCallback(() => {
    handleBasemapModeChange(basemapMode === "terrain" ? "intel" : "terrain");
  });
  /** ⌘K 커맨드 팔레트 — 한국어 ↔ English 전환 */
  const onToggleLanguageStable = useStableCallback(() => {
    setLabelLanguage(labelLanguage === "en" ? "ko" : "en");
  });
  /** ⌘K 커맨드 팔레트 — 하단 속보 피드 확장 창 [기업] 탭(핵심 23개사) */
  const onOpenCorporateNewsStable = useStableCallback(() => {
    openIntelSheet({ tab: "corporate" });
  });
  /** ⌘K 커맨드 팔레트 — 최신 유효 UKMTO 피격 공문 A4 (최신순, 없으면 버튼 자체가 안 뜬다) */
  const latestUkmtoIncident = useMemo(() => sortUkmtoForDesk(ukmtoIncidents)[0] ?? null, [ukmtoIncidents]);
  const onOpenLatestUkmtoA4Stable = useStableCallback(() => {
    if (latestUkmtoIncident) openUkmtoAlertA4(latestUkmtoIncident);
  });
  const onToggleMacroBriefingStable = useStableCallback(() => {
    if (macroBriefingOpen) {
      setMacroBriefingOpen(false);
      setMacroBriefingFolded(false);
      return;
    }
    setMacroBriefingFolded(false);
    setMacroBriefingOpen(true);
  });
  const onNavNavigateStable = useStableCallback(handleNavNavigate);
  const onSearchSelectStable = useStableCallback(handleSearchSelect);
  const onViewerModeChangeStable = useStableCallback(handleViewerModeChange);
  const onSceneStartStable = useStableCallback(openSceneMissionPicker);

  const polymarketChipNode = useMemo(
    () => (
      <PolymarketNavChip
        lang={labelLanguage}
        compact={isCompactUi}
        variant={isCompactUi ? "chip" : "headless"}
        open={polymarketPanelOpen}
        onOpenChange={setPolymarketPanelOpen}
        onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.9)}
        focusMarketId={predictFocusId}
        onFocusConsumed={() => setPredictFocusId(null)}
        autoOpen={!landingCurtainActive}
        causeNews={bannerArrivals}
        ultraLite={ultraLite}
        companionOpen={marketBoardOpen}
        onToggleCompanion={isCompactUi ? undefined : onToggleMarketBoardStable}
        categoryRequest={marketWindowRequest}
        onCategoryRequestConsumed={() => setMarketWindowRequest(null)}
        flyThenOpen={flyThenOpen}
        flyTo={flyTo}
      />
    ),
    [
      labelLanguage,
      isCompactUi,
      polymarketPanelOpen,
      unifiedFlyTo,
      predictFocusId,
      landingCurtainActive,
      bannerArrivals,
      marketWindowRequest,
      ultraLite,
      marketBoardOpen,
      onToggleMarketBoardStable,
      flyThenOpen,
      flyTo,
    ],
  );
  const belowNavNode = useMemo(
    () => (
      <>
        <TraderWatchlistStrip lang={labelLanguage} variant="desktop" news={liveDeskItems} />
        {/* 여행경보 급상향 — 자동 팝업 없이 조용히 목록으로만(누르면 A4 문서 창) */}
        <TravelAdvisoryNoticeListLive lang={labelLanguage} />
      </>
    ),
    [labelLanguage, liveDeskItems],
  );
  const situationPillNode = useMemo(
    () => (
      <>
        <TankerVipSurgeBadge
          lang={labelLanguage}
          surges={tankerVipSurges}
          compact={isCompactUi}
          onFlyTo={(lat, lng) => unifiedFlyTo(lat, lng, 0.75)}
        />
        <SituationPill
          lang={labelLanguage === "en" ? "en" : "ko"}
          items={liveDeskItems}
          newsPool={deskNewsPool}
          updatedAt={liveUpdatedAt || data.generatedAt || null}
          onOpenCase={selectDeskItem}
          onFlyTo={(lat, lng) => unifiedFlyTo(lat, lng, 0.75)}
        />
      </>
    ),
    [
      labelLanguage,
      tankerVipSurges,
      isCompactUi,
      unifiedFlyTo,
      liveDeskItems,
      deskNewsPool,
      liveUpdatedAt,
      data.generatedAt,
      selectDeskItem,
    ],
  );
  const menuExtrasNode = useMemo(
    () =>
      viewerMode === "conflict" ? (
        <MajorScheduleDesk lang={labelLanguage} variant="note" items={deskNewsPool} embedded />
      ) : undefined,
    [viewerMode, labelLanguage, deskNewsPool],
  );
  const myIndexPanelNode = useMemo(
    () => (
      <MyIndexPanel
        en={labelLanguage === "en"}
        onClose={() => setMyIndexOpen(false)}
        onOpen={openIndexEntry}
      />
    ),
    [labelLanguage, openIndexEntry],
  );

  /** 속보 수신함(LiveFlashDesk) — 안정 참조로 넘겨 수신함이 부모 재렌더마다 다시 그려지지 않게 */
  const deskStackBox = useMemo(
    () => (deskInboxStacked ? inboxStackBox(isCompactUi) : undefined),
    [deskInboxStacked, isCompactUi],
  );
  const deskFlyToCoordsStable = useStableCallback((lat: number, lng: number) =>
    unifiedFlyTo(lat, lng, 0.5),
  );
  const deskBackToInboxStable = useStableCallback(() => {
    // 창을 닫아도 카메라는 그 자리에 둔다 — 돌아갈 사람을 위해 종이 접는 소리만
    offerGlobeResetAfterClose();
    const origin = bottomFeedDossierOriginRef.current;
    bottomFeedDossierOriginRef.current = null;
    setStackParchmentId(null);
    setFrontParchmentIndex(null);
    // 하단 속보창에서 연 사건 파일이면: 그 속보 리스트를 다시 펴고(같은 탭·스크롤 그대로)
    // 열기 전의 전장 필터·수신함 상태로 되돌린다. 다른 진입점이면: 데스크톱은 수신함,
    // 폰은 하단 탭의 사건 칸으로 돌아간다(resolveDossierBack).
    const action = resolveDossierBack({ isPhoneUi, origin });
    if (action.theaterFilter !== null) setIntelTheaterFilter(action.theaterFilter);
    if (action.deskInboxDismissed !== null) deskInboxDismissedRef.current = action.deskInboxDismissed;
    if (action.reopenBottomFeed) setIntelSheetOpen(true);
    setDeskInboxOpen(action.deskInboxOpen);
    if (action.mobileAppTab !== null) setMobileAppTab(action.mobileAppTab);
  });
  const deskCloseStable = useStableCallback(() => {
    bottomFeedDossierOriginRef.current = null;
    setStackParchmentId(null);
    setFrontParchmentIndex(null);
    setPinnedDeskItem(null);
    deskInboxDismissedRef.current = true;
    setDeskInboxOpen(false);
  });
  const dossierGoToLocationStable = useStableCallback(goToLocationFromDossier);

  /** 하단 Intel 바(DynamicIntelStack) — 지도 중심·고도가 그대로면 backdropProbe 참조도 그대로 */
  const intelBackdropProbe = useMemo(
    () => ({ center: filterCenter, altitude: layerAltitude, globeRef }),
    [filterCenter, layerAltitude],
  );
  /**
   * 하단 뉴스 시트(IntelNewsSheet)에 넘기는 콜백 — memo(forwardRef)로 감싼 시트가
   * 부모 재렌더마다 다시 그려지지 않도록 모두 고정 참조로 만든다.
   */
  const intelSheetCloseStable = useStableCallback(() => setIntelSheetOpen(false));
  const intelSheetOpenStable = useStableCallback(() => setIntelSheetOpen(true));
  const intelSheetOpenTrustStable = useStableCallback(() => setShowTrustPanel(true));
  const intelSheetOpenNewsInsightStable = useStableCallback((item: NewsStreamItem) =>
    handleOpenNewsInsight(item, { fromBottomFeed: true }),
  );
  const intelSheetOpenNewsDossierStable = useStableCallback((item: NewsStreamItem) =>
    openNewsDossier(item, { fromBottomFeed: true }),
  );
  // 하단 속보창에서 연 사건 파일 — 「← 목록」이 이 속보 리스트로 돌아간다. 열기 전의 화면 상태를 남긴다
  const intelSheetOpenFeedStackItemStable = useStableCallback((item: StackItem) => {
    bottomFeedDossierOriginRef.current = bottomFeedDossierOriginFor(item.id);
    // 사건 파일은 화면을 덮는 창이다 — 시트를 먼저 접어 창이 시트 뒤에 갈지 않게 한다
    setIntelSheetOpen(false);
    selectDeskItem(item.id);
  });
  // 하단 시그널 알약에서 시그널 행을 누르면 하단 창을 접고 우측 속보의 노트 보고서로
  const intelSheetSelectStackItemStable = useStableCallback((id: string) => {
    bottomFeedDossierOriginRef.current = bottomFeedDossierOriginFor(id);
    setIntelSheetOpen(false);
    selectDeskItem(id);
  });
  /** 상단 크롬 「투어」 — 메뉴 닫힘 클릭이 투어 1단계를 바로 먹지 않게 한 틱 늦춘다 */
  const onStartFirstVisitTourStable = useStableCallback(() => {
    window.setTimeout(() => {
      clearFirstVisitTourDone();
      setShowFirstVisitTour(true);
    }, 320);
  });
  /** 속보 수신함 「하단에서 원문 보기」 — 노트 보고서를 닫고 하단 서랍 「원문」 탭을 연다 */
  const deskOpenOriginalStable = useStableCallback((it: StackItem) => {
    setIntelSheetOpen(true);
    intelStackRef.current?.openNewsPanel("all", "original", undefined, originalTargetFromStackItem(it));
  });
  const intelOpenSheetStable = useStableCallback((theater: IntelTheaterFilter | undefined) =>
    openIntelSheet({ theater: theater ?? "all" }),
  );
  const intelFlyToTheaterStable = useStableCallback((theater: NewsTheater) => {
    const target = flyTargetForTheater(theater);
    if (target) handleIntelFlyTo(target);
  });
  /** 하단 헤드라인 `[지도 ▸]` — 사용자가 그 단추를 누른 순간에만 그 사건 좌표로 이동한다 */
  const intelFlyToCoordsStable = useStableCallback((lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    handleIntelFlyTo({ kind: "coords", lat, lng, altitude: 0.62 });
  });
  const intelEnableLayerStable = useStableCallback((layerKey: string) => {
    if (
      isEconomyViewer &&
      (layerKey === "showMilitaryActivity" ||
        layerKey === "showUsCarriers" ||
        layerKey === "showMilitaryBases" ||
        layerKey === "showRokMilitaryBases" ||
        layerKey === "showJapanMilitaryBases" ||
        layerKey === "showTaiwanMilitaryBases" ||
        layerKey === "showPhilippinesMilitaryBases" ||
        layerKey === "showAustraliaMilitaryBases" ||
        layerKey === "showEasternNatoMilitaryBases" ||
        layerKey === "showDisguisedVessels")
    ) {
      return;
    }
    const key = layerKey as keyof typeof layerPrefs;
    if (typeof layerPrefs[key] !== "boolean") return;
    applyLayerPrefs({ ...layerPrefs, [key]: true });
    const themeByLayer: Record<string, string> = {
      showAis: "ais",
      showDisguisedVessels: "disguised-vessels",
      showUsCarriers: "carriers",
      showFirmsFires: "firms",
      showMilitaryActivity: "military",
      showAirTraffic: "airTraffic",
    };
    const themeId = themeByLayer[layerKey] ?? layerKey;
    recordInterestTheme(themeId, layerKey, 1.1);
  });

  /**
   * 우측에서 하단 서랍 «트레이딩·시그널·자료·보고서» 안의 알약으로 옮긴 8개 도크의 칸.
   * (2026-12-26 지시: "우측에 있는걸 하단부에 옮기고, 속보창만 우측에 남겨라")
   * 지구본이 이미 들고 있는 자료·열기 콜백을 그대로 넘긴다 — 새 요청 없음.
   */
  const rightDockEntries = useMemo<RightDockEntry[]>(() => [
              {
                id: "front",
                label: labelLanguage === "en" ? "Front" : "전선·육상",
                title:
                  labelLanguage === "en"
                    ? `Front-line feed · ground military activity · ${feedCounts.front ?? 0}`
                    : `전선 속보 · 육상 군사활동 · ${feedCounts.front ?? 0}건`,
                count: feedCounts.front ?? 0,
                content: (
                  <SegmentedDockPanel
                    lang={labelLanguage}
                    active={frontView}
                    onActiveChange={(id) => {
                      if (!isFrontViewId(id)) return;
                      setFrontView(id);
                      const flags = dockLayerFlags("front", id, maritimeView);
                      setNavalPanelOpen(flags.navalPanelOpen);
                      setLandPanelOpen(flags.landPanelOpen);
                    }}
                    views={[
                      {
                        id: "front",
                        label: labelLanguage === "en" ? "Front line" : "전선",
                        count: feedCounts.front ?? 0,
                        content: (
                                <FeedDrawer
                                  embedded
                                  lang={labelLanguage}
                                  signatures={feedSignatures}
                                  counts={feedCounts}
                                  renderTab={renderFeedTab}
                                />
                        ),
                      },
                      {
                        id: "ground",
                        label: labelLanguage === "en" ? "Ground" : "육상",
                        content: (
                          <LandActivityPanel
                            lang={labelLanguage}
                            compact={isPhoneUi}
                            flush
                            items={landActivity.items}
                            allItems={landActivity.allItems}
                            total={landActivity.totals?.items ?? landActivity.allItems.length}
                            totals={landActivity.totals}
                            sources={landActivity.sources}
                            honesty={landActivity.honesty}
                            status={landActivity.status}
                            failedAt={landActivity.failedAt}
                            continent={landContinent}
                            group={landGroup}
                            onContinentChange={setLandContinent}
                            onGroupChange={setLandGroup}
                            layerOn={landLayerOn}
                            onToggleLayer={setLandLayerOn}
                            selectedId={landSelectedId}
                            onSelect={setLandSelectedId}
                            markerSummary={landActivity.markerSummary}
                            onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.6)}
                            onRetry={() => void landActivity.refresh()}
                          />
                        ),
                      },
                    ]}
                  />
                ),
              },
              {
                id: "quake",
                label: labelLanguage === "en" ? "Energy·Quakes" : "에너지·지진",
                title:
                  labelLanguage === "en"
                    ? "Energy facility earthquakes & thermal hotspots · US Geological Survey (USGS) · NASA Satellite Thermal"
                    : "에너지 시설 지진·열점 이상 · 미 지질조사국(USGS) · 미 항공우주국(NASA) 위성 열점",
                count:
                  energyAnomalies.state.kind === "ok"
                    ? energyAnomalies.state.anomalies.length
                    : 0,
                content: (
                  <EnergyAnomalyPanel
                    lang={labelLanguage}
                    compact={isPhoneUi}
                    state={energyAnomalies.state}
                    onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.9)}
                    onOpenAnomaly={(anomaly) =>
                      openMapCardDetail(buildEnergyAnomalyDetail(anomaly, labelLanguage))
                    }
                    onOpenMajorQuake={(quake) =>
                      openMapCardDetail(buildMajorQuakeDetail(quake, labelLanguage))
                    }
                  />
                ),
              },
              {
                id: "maritime",
                label: labelLanguage === "en" ? "Maritime" : "해양",
                title:
                  labelLanguage === "en"
                    ? "Vessel incidents · war-risk premium · sea state · five oceans"
                    : "선박 사건 · 전쟁위험 보험료 · 해역 · 5대양",
                content: (
                  <SegmentedDockPanel
                    lang={labelLanguage}
                    active={maritimeView}
                    onActiveChange={(id) => {
                      if (!isMaritimeViewId(id)) return;
                      setMaritimeView(id);
                      const flags = dockLayerFlags("maritime", frontView, id);
                      setNavalPanelOpen(flags.navalPanelOpen);
                      setLandPanelOpen(flags.landPanelOpen);
                    }}
                    views={[
                      {
                        id: "ships",
                        label: labelLanguage === "en" ? "Ships" : "선박",
                        count: stackUnread > 0 ? stackUnread : incidentStackItems.length,
                        content: (
                          <IncidentStack
                            embedded
                            lang={labelLanguage}
                            items={incidentStackItems}
                            readIds={liveuaReadIds}
                            unreadCount={stackUnread}
                            selectedId={stackSelectedId}
                            onSelect={(id) => {
                              const picked =
                                id != null
                                  ? incidentStackItems.find((x) => x.id === id)
                                  : undefined;
                              if (!picked) {
                                setStackSelectedId(id);
                                return;
                              }
                              if (picked.source === "liveua") markLiveuaRead(picked.id);
                              // 한 건을 누르면 큰 양피지로 — 좌표가 있으면 지도가 먼저 날아가 착지한 뒤
                              // 펼침과 양피지가 함께 열린다(UKMTO·NGA·내 케이스 포함)
                              flyThenOpen({
                                coords: { lat: picked.lat, lng: picked.lng },
                                altitude: 0.5,
                                open: () => {
                                  setStackSelectedId(picked.id);
                                  setStackParchmentId(picked.id);
                                },
                              });
                            }}
                            onFocusVessel={(vessel) => handleAisSymbolSelect(vessel)}
                            onMarkAllRead={markAllLiveuaRead}
                            onOpenDossier={(id) => selectDeskItem(id)}
                            onGoToLocation={(it) => {
                              unifiedFlyTo(it.lat, it.lng, 0.5);
                            }}
                          />
                        ),
                      },
                      {
                        id: "insurance",
                        label: labelLanguage === "en" ? "Insurance" : "보험료",
                        content: (
        <WarRiskStrip lang={labelLanguage} compact={isPhoneUi} flush />
                        ),
                      },
                      ...(isPhoneUi
                        ? []
                        : [
                            {
                              id: "sea",
                              label: labelLanguage === "en" ? "Sea state" : "해역",
                              content: (
                                  <SeaRegionPanel
                                    embedded
                                    lang={labelLanguage}
                                    vessels={aisVessels}
                                    onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 1.2)}
                                  />
                              ),
                            },
                          ]),
                      {
                        id: "oceans",
                        label: labelLanguage === "en" ? "Oceans" : "5대양",
                        count: navalActivity.counts?.total ?? 0,
                        content: (
                          <NavalActivityPanel
                            lang={labelLanguage}
                            compact={isPhoneUi}
                            items={navalActivity.items}
                            counts={navalActivity.counts}
                            warningScan={navalActivity.warningScan}
                            sources={navalActivity.sources}
                            dataAsOf={navalActivity.dataAsOf}
                            status={navalActivity.status}
                            ocean={navalOcean}
                            country={navalCountry}
                            onOceanChange={setNavalOcean}
                            onCountryChange={setNavalCountry}
                            layerOn={navalLayerOn}
                            onToggleLayer={setNavalLayerOn}
                            onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 1.1)}
                            onOpenItem={(item) =>
                              openMapCardDetail(buildNavalActivityDetail(item, labelLanguage))
                            }
                            onRetry={() => void navalActivity.refresh()}
                          />
                        ),
                      },
                    ]}
                  />
                ),
              },
              {
                id: "trend",
                label: labelLanguage === "en" ? "Trends" : "동향",
                title:
                  labelLanguage === "en"
                    ? "Conflict trends · coverage, monthly casualties, drones"
                    : "충돌 추세 · 보도 빈도, 월간 사상자, 드론",
                content: (
        <ConflictTrendPanel lang={labelLanguage} compact={isPhoneUi} flush />
                ),
              },
              {
                id: "corridors",
                label: labelLanguage === "en" ? "Corridors" : "회랑",
                title:
                  labelLanguage === "en"
                    ? "Strategic corridors · CRINK axis links · BRI · DFC (text list)"
                    : "전략 회랑 · CRINK 축 관계망 · BRI · DFC (텍스트 목록)",
                content: (
                  <CorridorTextPanel lang={labelLanguage} compact={isPhoneUi} flush />
                ),
              },
              {
                id: "outage",
                label: labelLanguage === "en" ? "Blackout" : "차단",
                title:
                  labelLanguage === "en"
                    ? "Country-wide internet blackout alerts · Georgia Tech IODA"
                    : "국가 단위 인터넷 차단 경보 · 조지아텍 인터넷 차단 감시(IODA)",
                content: (
                  <InternetOutagePanel
                    lang={labelLanguage}
                    compact={isPhoneUi}
                    onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.9)}
                    onOpenOutage={(outage) =>
                      openMapCardDetail(buildInternetOutageDetail(outage, labelLanguage))
                    }
                    onOpenCountry={(country) =>
                      openMapCardDetail(buildBgpRoutingDetail(country, labelLanguage))
                    }
                  />
                ),
              },
              {
                id: "thinktank",
                label: labelLanguage === "en" ? "Think" : "싱크탱크",
                title:
                  labelLanguage === "en"
                    ? "Think tank analysis · CSIS, ISW, RUSI, Beyond Parallel and more"
                    : "싱크탱크 분석 · CSIS·ISW·RUSI·비욘드 패러렐 등 연구기관 보고서",
                content: <ThinkTankFeedPanel lang={labelLanguage} compact={isPhoneUi} />,
              },
              {
                id: "filings",
                label: labelLanguage === "en" ? "Filings·Arms" : "긴급공시·무기수출",
                title:
                  labelLanguage === "en"
                    ? "US corporate filings (SEC EDGAR) · US arms sales notices (DSCA)"
                    : "미 상장사 긴급공시(SEC EDGAR) · 미 해외 무기수출 공고(DSCA)",
                content: (
                  <SecDscaLivePanel
                    lang={labelLanguage}
                    sec={filingLive.sec}
                    dsca={filingLive.dsca}
                  />
                ),
              },
  ], [
    labelLanguage,
    feedCounts,
    feedSignatures,
    frontView,
    maritimeView,
    isPhoneUi,
    landActivity,
    landContinent,
    landGroup,
    landLayerOn,
    landSelectedId,
    navalActivity,
    navalOcean,
    navalCountry,
    navalLayerOn,
    energyAnomalies,
    aisVessels,
    handleAisSymbolSelect,
    incidentStackItems,
    liveuaReadIds,
    stackSelectedId,
    stackUnread,
    selectDeskItem,
    unifiedFlyTo,
    flyThenOpen,
    openMapCardDetail,
    markLiveuaRead,
    markAllLiveuaRead,
    renderFeedTab,
    filingLive.sec,
    filingLive.dsca,
    setFrontView,
    setMaritimeView,
    setNavalPanelOpen,
    setLandPanelOpen,
    setStackParchmentId,
    setStackSelectedId,
    setLandContinent,
    setLandGroup,
    setLandLayerOn,
    setLandSelectedId,
    setNavalOcean,
    setNavalCountry,
    setNavalLayerOn,
  ]);
  const handleRightDockActiveChange = useCallback((id: string | null) => {
    const flags = dockLayerFlags(id, frontView, maritimeView);
    setNavalPanelOpen(flags.navalPanelOpen);
    setLandPanelOpen(flags.landPanelOpen);
  }, [frontView, maritimeView]);

  /* ── 크롬·호스트 memo 경계 (2026-12-31 잔존 리렌더 감사 §6-3) ─────────────
   * DashboardOverlayHost · GeopoliticsChrome 4종 · GeoeconomicsChrome · LayerPanelHost · HoverCardLayer 는
   * 모두 memo로 감쌌다. memo 자식에 렌더마다 새로 만들어지는 화살표·객체·JSX 노드를 넘기면
   * 참조가 달라져 memo가 그대로 풀리므로, 넘기는 콜백·객체·노드를 여기서 고정 참조로 만든다.
   * 클릭·호버 같은 이벤트에서만 불리는 콜백은 useStableCallback으로 최신 클로저를 부른다.
   */
  const onArmsCloseStable = useStableCallback(() => {
    clearHubBriefTimer();
    setHubBriefOpen(false);
    clearRegionNavSelection();
  });
  const onRegimeSelectEpisodeStable = useStableCallback((episode: FrictionEpisode) => {
    clearFrictionEpisodeTimer();
    setRegimeSelectedEpisodeId(episode.id);
    setFrictionEpisodeBrief(null);
    flyTo(
      episodeLat(episode),
      episodeLng(episode),
      altitudeFromEpisodeZoom(episode.zoom),
      1100,
      { pitch: episode.pitch, bearing: episode.bearing },
    );
    const deep = frictionDeepDoc(episode.id);
    setFrictionActiveStageId(deep?.stages[0]?.id ?? null);
    frictionEpisodeTimerRef.current = setTimeout(() => {
      frictionEpisodeTimerRef.current = null;
      setFrictionEpisodeBrief(episode);
    }, 750);
  });
  const onOpenFrictionBriefStable = useStableCallback(() =>
    setFrictionEpisodeBrief(activeFrictionEpisode),
  );
  const onBackToFrictionListStable = useStableCallback(() => {
    setFrictionEpisodeBrief(null);
    setRegimeSelectedEpisodeId(null);
    setFrictionActiveStageId(null);
  });
  const onLivingTaiwanCloseStable = useStableCallback(() => setLivingTaiwanOpen(false));
  const onLivingTaiwanFlyToMapStable = useStableCallback(
    (lat: number, lng: number, altitude: number) => {
      if (!showWarZones) togglePref("showWarZones", true);
      if (!showChinaTaiwanIncidents) togglePref("showChinaTaiwanIncidents", true);
      flyTo(lat, lng, altitude);
    },
  );
  const onCloseDisputeLegendStable = useStableCallback(() => setShowDisputeLegendPanel(false));
  const onReopenDisputeLegendStable = useStableCallback(() => setShowDisputeLegendPanel(true));
  const onCloseGdeltPanelStable = useStableCallback(() => setShowGdeltAlertPanel(false));
  const onCloseLocalPanelStable = useStableCallback(() => setShowLocalAlertPanel(false));
  const handleAlertSelectStable = useStableCallback(handleAlertSelect);
  const handleRegionEventSelectStable = useStableCallback(handleRegionEventSelect);
  const flyToTheaterDetailStable = useStableCallback(flyToTheaterDetail);
  const onSidebarFlyToCoordsStable = useStableCallback(
    (lat: number, lng: number, altitude?: number) => flyTo(lat, lng, altitude ?? 0.72),
  );
  const onCloseEconNavSelectionStable = useStableCallback(() => {
    setEconNavSelection(null);
    setEconNewsPanelReveal(false);
  });
  const onEconRegionOpenIntelStable = useStableCallback(() => {
    setEconNavSelection(null);
    setEconNewsPanelReveal(false);
    openIntelSheet({ theater: "all", tab: "news" });
  });
  const onEconRegionFlyToMapStable = useStableCallback((target: MapFlyTarget) => {
    setEconNavSelection(null);
    setEconNewsPanelReveal(false);
    handleIntelFlyTo(target);
  });
  const openIntelSheetStable = useStableCallback(openIntelSheet);
  const onCloseFrictionBriefStable = useStableCallback(() => setFrictionEpisodeBrief(null));
  const onCloseShipMovementBriefStable = useStableCallback(() => {
    setShipMovesBriefTrack(null);
    setShipMovesBriefFocusId(null);
  });
  const onCarrierHoverEndStable = useStableCallback(() => setHoveredCarrier(null));
  const onOpenLayerModePickerStable = useStableCallback(() => {
    closeLeftPanel();
    openModePickerManual();
  });
  const onRefreshAisStable = useStableCallback(() => startTransition(() => void refreshAis()));
  const onForceSyncStable = useStableCallback(() => {
    startTransition(() => {
      setSyncBusy(true);
      void forceSync().finally(() => setSyncBusy(false));
    });
  });
  const layerScenarioPresets = useMemo(
    () =>
      scenarioPresetsForMode(viewerMode).filter(
        (preset) =>
          viewerMode !== "conflict" || ["taiwan", "hormuz", "ukraine", "korea"].includes(preset.id),
      ),
    [viewerMode],
  );
  const onDismissTensionSpikeStable = useStableCallback(() => {
    dismissTensionSpike();
    markHotTheaterSessionApplied();
  });
  const onDismissUxGuideBriefStable = useStableCallback(() => setUxGuideBrief(null));
  const onBreakingFlashDrillStable = useMemo(() => {
    const gate = breakingFlashGate;
    return gate ? () => openIntelDrill(gate) : undefined;
  }, [breakingFlashGate, openIntelDrill]);
  const onBreakingFlashGoToLocationStable = useStableCallback(() =>
    runBreakingFlashGoToLocation({
      breakingFlash,
      labelLanguage,
      incidentEntryAltitude: INCIDENT_ENTRY_ALT,
      revealIncidentEnergyPipelines,
      dismissBreakingFlash,
      switchToObserveAndFly,
    }),
  );
  const onBreakingFlashGoToPointStable = useStableCallback((lat: number, lng: number) =>
    runBreakingFlashGoToPoint(
      {
        breakingFlash,
        labelLanguage,
        incidentEntryAltitude: INCIDENT_ENTRY_ALT,
        revealIncidentEnergyPipelines,
        dismissBreakingFlash,
        switchToObserveAndFly,
      },
      lat,
      lng,
    ),
  );
  const onExerciseFlyToStable = useStableCallback(() => {
    if (!exerciseBriefing) return;
    flyTo(exerciseBriefing.lat, exerciseBriefing.lng, 0.85, 900);
  });
  const onChokepointStressFlyToStable = useStableCallback(() => {
    if (!chokepointStressBriefing) return;
    flyTo(chokepointStressBriefing.lat, chokepointStressBriefing.lng, 0.72, 900);
  });
  const timeScrubberOnChangeStable = useStableCallback((date: string) =>
    setViewAsOf(date === todayUtc ? null : date),
  );
  const timeScrubberOnGoTodayStable = useStableCallback(() => setViewAsOf(null));
  const timeScrubberNode = useMemo(
    () => ({
      asOf: effectiveAsOf,
      today: todayUtc,
      availableDates: rankAvailableDates,
      onChange: timeScrubberOnChangeStable,
      onGoToday: timeScrubberOnGoTodayStable,
    }),
    [
      effectiveAsOf,
      todayUtc,
      rankAvailableDates,
      timeScrubberOnChangeStable,
      timeScrubberOnGoTodayStable,
    ],
  );
  const telemetryFlyToStable = useStableCallback((lat: number, lng: number) =>
    flyTo(lat, lng, 0.62, 900),
  );
  const onOpenFlashMarketStable = useStableCallback((marketId: string) =>
    setPredictFocusId(marketId),
  );
  const liveTelemetryNode = useMemo(
    () => (
      <>
        {/* 새 소식이 들어오면 화면 테두리가 먼저 반응한다 — 지도 위에 겹치는 고정 층이라 이 자리에서 띄운다 */}
        {!mobileFlashBlocked ? (
          <FlashAlertOverlay
            lang={labelLanguage}
            suspended={flashBootHold}
            onFlyTo={telemetryFlyToStable}
            onOpenBreakingDossier={openAlertDossier}
            onOpenMarket={onOpenFlashMarketStable}
          />
        ) : null}
        <LiveTelemetryStrip
          lang={labelLanguage}
          compact={isCompactUi}
          counts={liveTelemetryCounts}
          onFlyTo={telemetryFlyToStable}
        />
        {deferredHeavyReady ? <PipelineHealthStrip lang={labelLanguage} /> : null}
      </>
    ),
    [
      mobileFlashBlocked,
      labelLanguage,
      flashBootHold,
      telemetryFlyToStable,
      openAlertDossier,
      onOpenFlashMarketStable,
      isCompactUi,
      liveTelemetryCounts,
      deferredHeavyReady,
    ],
  );
  const onHideHudStable = useStableCallback(() => setHudHidden(toggleHudHidden));
  const externalLayerChipsNode = useMemo(
    () => (
      <ExternalLayerChips
        lang={labelLanguage}
        prefs={draftPrefs}
        onToggle={togglePref}
        mode={isLiveViewer ? "live" : isEconomyViewer ? "economy" : "conflict"}
        onHideHud={onHideHudStable}
        compact={isCompactUi}
        basemapMode={basemapMode}
        onBasemapModeChange={handleBasemapModeChange}
        factionMode={parseFactionMode(draftPrefs.factionMode)}
        onFactionModeChange={setFactionMode}
      />
    ),
    [
      labelLanguage,
      draftPrefs,
      togglePref,
      isLiveViewer,
      isEconomyViewer,
      onHideHudStable,
      isCompactUi,
      basemapMode,
      handleBasemapModeChange,
      setFactionMode,
    ],
  );
  const onDismissPurposeJobStable = useStableCallback(() => setPurposeJobForced(false));
  const onLangChoiceConfirmedStable = useStableCallback(() => setLangChoiceDone(true));
  /** useModeSceneHandlers는 일반 함수 선언을 돌려주므로 이벤트 콜백으로만 고정 참조를 만든다 */
  const handleModeApplyStable = useStableCallback(handleModeApply);
  const handleCustomLayerApplyStable = useStableCallback(handleCustomLayerApply);
  const confirmPurposeJobStable = useStableCallback(confirmPurposeJob);
  const handleDomainSelectStable = useStableCallback(handleDomainSelect);
  const handleModePickerCancelStable = useStableCallback(handleModePickerCancel);

  return (
    <LocaleProvider lang={labelLanguage}>
    <main
      className="relative flex h-screen w-screen flex-col overflow-clip space-ambient text-slate-100"
      data-ui-lang={labelLanguage}
      data-viewer={viewerMode}
      data-landing-covered={landingCovered ? "true" : undefined}
      aria-hidden={landingCovered ? true : undefined}
      style={landingCovered ? { visibility: "hidden" } : undefined}
    >

      <SoundEffectsBridge
        viewerMode={viewerMode}
        neptunImpactInView={neptunImpactInView}
        firmsCombatInView={firmsCombatInView}
        conflictAmbient={soundConflictAmbient}
        economyAmbient={soundEconomyAmbient}
        reefWatchTrafficVisible={
          showReefWatch && reefWatchTrafficMarkers.length > 0
        }
        cameraAltitude={layerAltitude}
        globeLodTier={globeLod.tier}
        wtiScore={wtiSnapshot?.score ?? null}
      />

      {!isPhoneUi ? (
      <DashboardTopChrome
        intelSheetOpen={intelSheetOpen}
        onOpenLeadership={openLeadership}
        crinkWatchOpen={crinkWatchOpen}
        onOpenCrinkWatch={openCrinkWatch}
        entryGate={entryGate}
        showModePicker={showModePicker || showSceneMissionPicker || showPurposeJobGate}
        viewerMode={viewerMode}
        labelLanguage={labelLanguage}
        handleNavNavigate={onNavNavigateStable}
        liveUpdatedAt={liveUpdatedAt}
        dataGeneratedAt={data.generatedAt}
        liveStatus={liveStatus}
        query={query}
        setQuery={setQuery}
        searchResults={searchResults}
        searchKeywordSuggestions={searchKeywordSuggestions}
        handleSearchSelect={onSearchSelectStable}
        isCompactUi={isCompactUi}
        isTabletUi={isTabletUi}
        setAskLayersOpen={setAskLayersOpen}
        handleViewerModeChange={onViewerModeChangeStable}
        globeRef={globeRef}
        onFlyToCoords={onFlyToCoordsStable}
        getSceneForShare={getSceneForShareResolved}
        captureFrameOverride={captureFrameResolved}
        setChromeCoachStep={setChromeCoachStep}
        onStartFirstVisitTour={onStartFirstVisitTourStable}
        setShowFeatureGuide={setShowFeatureGuide}
        onSceneStart={onSceneStartStable}
        onOpenSources={onOpenSourcesStable}
        onOpenBriefingSignup={openBriefingSignup}
        onOpenPurposeJob={onOpenPurposeJobStable}
        onOpenSettings={onOpenSettingsStable}
        onOpenData={onOpenDataStable}
        onOpenControlsGuide={onOpenControlsGuideStable}
        polymarketChip={polymarketChipNode}
        marketBoardOpen={marketBoardOpen}
        predictionMarketOpen={polymarketPanelOpen}
        onOpenPredictionMarket={onOpenPredictionMarketStable}
        belowNav={belowNavNode}
        warHistoryContext={warHistoryContext}
        situationPill={situationPillNode}
        menuExtras={menuExtrasNode}
        onOpenSearchDoc={openSearchDoc}
        onOpenSearchMarket={onOpenSearchMarketStable}
        myIndexOpen={myIndexOpen}
        onToggleMyIndex={onToggleMyIndexStable}
        myIndexPanel={myIndexPanelNode}
        liveDeskOpen={deskInboxShown}
        onToggleLiveDesk={onToggleLiveDeskStable}
        wtiScore={wtiSnapshot?.score ?? null}
        wtiDelta={wtiSnapshot?.deltaScore ?? null}
        wtiAsOf={wtiFetchedAt}
        wtiIsEstimate={
          wtiSnapshot?.method === "theater-blend" ||
          wtiSnapshot?.method === "estimate"
            ? true
            : false
        }
        showSesChip={showSesChip}
        showGscpi={showGscpiGauge}
        macroBriefingOpen={macroBriefingOpen}
        onToggleMacroBriefing={onToggleMacroBriefingStable}
        ultraLite={ultraLite}
        onUltraLiteToggle={handleUltraLiteToggle}
        onOpenUkmtoAlertA4={latestUkmtoIncident ? onOpenLatestUkmtoA4Stable : undefined}
        onToggleBasemap={onToggleBasemapStable}
        onToggleLanguage={onToggleLanguageStable}
        onOpenCorporateNews={onOpenCorporateNewsStable}
        onOpenSignalDesk={onOpenSignalDeskStable}
      />
      ) : null}

      {LAB_UI &&
      !intelSheetOpen &&
      entryGate === null &&
      !showModePicker &&
      !periodicBriefing &&
      !weeklyExpanded &&
      (macroBriefingOpen || macroBriefingFolded) ? (
        <MacroBriefingPanel
          open={macroBriefingOpen}
          folded={macroBriefingFolded && !macroBriefingOpen}
          domain={macroBriefingDomain}
          lang={labelLanguage}
          payload={macroBriefingPayload}
          loading={macroBriefingLoading}
          error={macroBriefingError}
          onClose={() => {
            setMacroBriefingOpen(false);
            setMacroBriefingFolded(false);
          }}
          onFold={() => {
            setMacroBriefingOpen(false);
            setMacroBriefingFolded(true);
          }}
          onUnfold={() => {
            setMacroBriefingFolded(false);
            setMacroBriefingOpen(true);
          }}
          onDomainChange={setMacroBriefingDomain}
          onStepActivate={handleMacroStepActivate}
        />
      ) : null}

      {showSceneMissionPicker ? (
        <SceneMissionPicker
          lang={labelLanguage}
          onSelect={applySceneMission}
          onDismiss={() => setShowSceneMissionPicker(false)}
        />
      ) : null}

      {sceneMissionActive &&
      entryGate === null &&
      !showModePicker &&
      !showSceneMissionPicker &&
      !intelSheetOpen ? (
        <ReturnToGlobeChip lang={labelLanguage} onClick={returnToEntryOrbit} />
      ) : null}

      {deepDiveSession && deepDiveRings.length > 0 ? (
        <DeepDiveRingPanel
          rings={deepDiveRings}
          activeRingId={deepDiveSession.activeRingId}
          onSelect={selectDeepDiveRing}
          lang={labelLanguage}
        />
      ) : null}

      <GeopoliticsHubChrome
        activeHubId={activeHubId}
        hubFocusMode={hubFocusMode}
        axisArmsPayload={axisArmsPayload}
        hubBriefOpen={hubBriefOpen}
        labelLanguage={labelLanguage}
        onArmsClose={onArmsCloseStable}
        regimeSelectedEpisodeId={regimeSelectedEpisodeId}
        onRegimeSelectEpisode={onRegimeSelectEpisodeStable}
        onExitHistoryImmersion={exitHistoryImmersion}
        historyImmersionActive={historyImmersionActive}
        activeFrictionEpisode={activeFrictionEpisode}
        frictionActiveStageId={frictionActiveStageId}
        onSelectFrictionStage={selectFrictionStage}
        onOpenFrictionBrief={onOpenFrictionBriefStable}
        onBackToFrictionList={onBackToFrictionListStable}
        isEconomyViewer={isEconomyViewer}
        livingTaiwanOpen={livingTaiwanOpen}
        onLivingTaiwanClose={onLivingTaiwanCloseStable}
        onLivingTaiwanFlyToMap={onLivingTaiwanFlyToMapStable}
        selectedAxisLink={selectedAxisLink}
        onAxisLinkDismiss={dismissAxisLink}
        onAxisLinkHubBrief={axisLinkOpenHub}
        onAxisLinkArms={axisLinkOpenArms}
        onAxisLinkNews={axisLinkOpenNews}
        onAxisLinkHighlightArms={axisLinkHighlightArms}
        selectedCorridor={selectedCorridor}
        onCorridorDismiss={dismissCorridor}
        armsHighlightPair={armsHighlightPair}
      />

      <NewsStreamProvider
        visible={
          !landingCovered &&
          !showLeftPanel &&
          (isEconomyViewer
            ? intelSheetOpen ||
              econNavSelection != null ||
              (!selected && !isUkraineTheaterFocus)
            : true)
        }
        theaterFilter={intelTheaterFilter}
        onTheaterFilterChange={setIntelTheaterFilter}
        viewPackages={viewPackages}
        labelLanguage={labelLanguage}
        onPayloadChange={setNewsStreamPayload}
        extraFeedEntries={breakingFeedExtra}
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          {isPhoneUi ? (
            <MobileHomeView
              labelLanguage={labelLanguage}
              onLabelLanguageChange={setLabelLanguage}
              tab={mobileAppTab}
              onTabChange={setMobileAppTab}
              eventFeed={mobileEventFeedNode}
              firstSignalHero={mobileFirstSignalHeroNode}
              signalFocus={mobileSignalFocus}
              mapItems={liveDeskItems}
              focusCaseId={mobileFeedFocusId}
              onOpenCase={openMobileFeedItem}
              newsPool={deskNewsPool}
              loading={mobileFeedLoading}
              onOpenCrinkWatch={openCrinkWatch}
              ultraLite={ultraLite}
              warFlows={
                viewerMode === "conflict" ? (
                  <>
                    <MajorScheduleDesk lang={labelLanguage} />
                    <BranchDesk lang={labelLanguage} items={deskNewsPool} />
                    <EventScenarioBoard lang={labelLanguage} items={deskNewsPool} />
                  </>
                ) : null
              }
            />
          ) : null}
      {/* 새 속보 도착 비행 감시자 — 늘 마운트, 속보 창 열림/닫힘 모두 도착 지점을 찾는다 */}
      <FlashArrivalWatcher lang={labelLanguage} />
      <section
        ref={mapSectionRef}
        id="map-globe-section"
        data-globe-view-mode={basemapMode}
        data-basemap-mode={basemapMode}
        className="relative min-h-0 flex-1 w-full"
        onMouseMove={handleMapPointerMove}
        onMouseLeave={handleMapPointerLeave}
      >
        <GlobeMapCanvas
          containerRef={containerRef}
          globeRef={globeRef}
          isPhoneUi={isPhoneUi}
          isCompactUi={isCompactUi}
          loadError={loadError}
          containerBackgroundColor={globeTextures.backgroundColor}
          {...mapGlobeProps}
        />

        {/* 우측 소형 +/- 확대·축소 — 2026-12-27 최종 시안. 관측창에서는 토글 범례 바로 아래(inline)에,
            전술창에서는 우측 한 기둥([data-right-rail]) 맨 위에 인라인으로 선다(겹침 0 · 2026-12-27 핫픽스) */}
        {!isPhoneUi && !isObserveIntelView && globeMode !== "tactical" ? <MapZoomControl globeRef={globeRef} isCompactUi={isCompactUi} /> : null}

        {/* 작전반경 / 사거리 오버레이 범례 칩 — 분쟁 모드에서만. 지도 위에 반경 원이 떠 있는 동안 함께 보인다 */}
        {isModeSurfaceVisible("carrier-range-chip", globeMode) ? <CarrierRangeChip lang={labelLanguage} /> : null}

        {/*
          첫 3초 핵심 선행 신호 히어로 — 지구본 위 가운데, 상단 검색 줄 바로 아래.
          왼쪽 독과 오른쪽 기둥(도크·수신함) 사이의 빈 자리에만 앉도록 좌우 여백을 비워 둔다.
          위쪽은 HoverNav가 재는 실제 크롬 높이(--hover-nav-visible-height) 아래로 둔다 — 컴팩트에서도 겹치지 않는다.
          왼쪽 여백 7.5rem — 왼쪽 맨 위 「모드 선택 ▸」 단독 버튼(약 6.5rem 폭)이 따로 서는 자리를 비워 둔다
          (2026-12-26. 4.5rem이면 좁은 데스크톱 폭에서 배너와 버튼이 겹쳤다).
        */}
        {globeFirstSignalHeroVisible && isModeSurfaceVisible("first-signal-hero", globeMode) ? (
          <div
            data-first-signal-host="globe"
            className={`pointer-events-none absolute flex justify-center px-2 ${zc("mapControl")}`}
            style={{
              top: "calc(var(--hover-nav-visible-height, 4.5rem) + 0.45rem)",
              left: isCompactUi ? "0.75rem" : "7.5rem",
              right: "calc(min(26rem, 92vw) + 1rem)",
            }}
          >
            <FirstSignalHero
              lang={labelLanguage}
              news={moverNews}
              variant="globe"
              enabled={!landingCurtainActive && entryGate === null}
              livePriority={heroLivePriority}
              onGoToSignal={handleGoToFirstSignal}
              onGoToLive={handleGoToLiveSignal}
            />
          </div>
        ) : null}

        {/*
          좌측 맨 위 단독 「모드 선택 ▸」 — 왼쪽 세로 독(LeftIconDock)과 떨어져 따로 서고,
          누르면 오른쪽으로 팝오버(목적별 모드 3개 · 바탕 지도 · 72시간 재생)가 펼쳐진다.
          대부분의 동작(프리셋 적용 · 토스트 · 단축키)은 `ModeSelectorDropdown`과 `globeModes.ts` 안에 있다.
          사건 카드 피드(좁은 화면)는 이 노드 뒤에 그려져 같은 층을 덮으므로 피드 화면에서는 보이지 않는다.
        */}
        {!isPhoneUi ? (
          <ModeSelectorDropdown
            lang={labelLanguage}
            prefs={draftPrefs}
            onSelectMode={applyGlobeModePreset}
            basemapMode={basemapMode}
            onBasemapModeChange={handleBasemapModeChange}
            compact={isCompactUi}
            selectedMode={traderBoardOpen ? "trader" : predictionBoardOpen ? "prediction" : null}
          />
        ) : null}



        {!isPhoneUi && incidentSpace ? (
          <>
            {/* LiveUA 위치: GEV식 망원 원형 시야 / 그 외: 기존 인셋 비네팅 */}
            {incidentSpace.kicker.includes("Liveuamap") ||
            incidentSpace.kicker.includes("LiveUA") ? (
              <ObserveScopeMask active />
            ) : (
              <div
                className={`pointer-events-none absolute inset-0 ${zc("mapChrome")} shadow-[inset_0_0_90px_rgba(0,0,0,0.62)] ring-1 ring-inset ring-white/20`}
                aria-hidden
              />
            )}
            <div
              className={`pointer-events-auto absolute left-1/2 top-3 ${zc("immersive")} flex max-w-[min(28rem,92vw)] -translate-x-1/2 items-center gap-3 rounded-full border border-white/20 bg-[#0b0d12] py-1.5 pl-4 pr-1.5 shadow-2xl font-sans`}
            >
              <div className="min-w-0">
                <p className="text-micro uppercase tracking-[0.18em] text-amber-200/80">
                  {incidentSpace.kicker}
                </p>
                <p className="truncate text-meta text-white/90">{incidentSpace.title}</p>
                <p className="text-micro text-white/45">
                  {t("breakingFlashSpaceHint", labelLanguage)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => exitToMapRef.current()}
                className="tap-target shrink-0 rounded-full border border-white/25 bg-white/10 px-3 py-2 text-meta font-semibold text-white hover:bg-white/20"
              >
                {t("breakingFlashSpaceExit", labelLanguage)}
              </button>
            </div>
          </>
        ) : null}

        {!isPhoneUi && !incidentSpace && (hubFocusMode === "regime") ? (
          <>
            <div
              className={`pointer-events-none absolute inset-0 ${zc("mapChrome")} shadow-[inset_0_0_90px_rgba(0,0,0,0.62)] ring-1 ring-inset ring-violet-300/75`}
              aria-hidden
            />
            <div
              className={`pointer-events-auto absolute left-1/2 top-3 ${zc("immersive")} flex max-w-[min(28rem,92vw)] -translate-x-1/2 items-center gap-3 rounded-full border bg-[#0b0d12] py-1.5 pl-4 pr-1.5 shadow-2xl border-violet-300/45`}
            >
              <div className="min-w-0">
                <p
                  className="text-micro uppercase tracking-[0.18em] text-violet-200/85"
                >
                  {t("historyWindowKicker", labelLanguage)}
                </p>
                <p className="truncate text-meta text-white/90">
                  {activeFrictionEpisode?.title ?? t("historyWindowTitle", labelLanguage)}
                </p>
                <p className="text-micro text-white/45">
                  {t("breakingFlashSpaceHint", labelLanguage)}
                </p>
              </div>
              <button
                type="button"
                onClick={exitHistoryImmersion}
                className="tap-target shrink-0 rounded-full border border-violet-200/40 bg-violet-400/15 px-3 py-2 text-meta font-semibold text-white hover:bg-violet-400/25"
              >
                {t("breakingFlashSpaceExit", labelLanguage)}
              </button>
            </div>
          </>
        ) : null}

        {/* 지구본·Cesium 공통 출처 크레딧 */}
        {!isPhoneUi ? (
          <MapAttributionBar
            lang={labelLanguage}
            layerPrefs={layerPrefs}
            basemapMode={basemapMode}
            gfwDarkFleet={showDisguisedVessels && gfwDarkFleetAvailable}
            onOpenSources={() => setShowSourcesPanel(true)}
          />
        ) : null}

        {/*
          우측 지도 컨트롤 — 수신함이 열려도 닫혀도 이 기둥은 제자리다(위·오른쪽 끝 모두).
          수신함은 같은 자리에 더 높은 층으로 겹쳐 서서 이 기둥을 덮고, 닫으면 밑에 있던 기둥이
          그대로 보인다. 덮여 있는 동안에는 눌리지 않게 막는다. 예전에는 수신함 폭만큼 왼쪽으로
          밀거나(PR #675), 수신함 아래로 내렸다(PR #681). 둘 다 2026-12-13에 걷었다.
          위쪽은 상단 바(검색·시계) 아래에서 시작한다 — 예전엔 --mode-index-chip-bottom이 0일 때
          0.75rem에서 시작해 우상단 시계 위로 토글이 올라탔다(2026-12-08).
        */}
        {!isObserveIntelView ? (
        <div
          data-right-rail
          data-floating-obstacle="right-rail"
          className={`pointer-events-none fixed transition-[right,top] duration-200 motion-reduce:transition-none ${isPhoneUi ? "inset-x-3 flex flex-col justify-end gap-2" : "flex flex-col gap-2"} ${zc("mapControl")} ${!isPhoneUi && (deskOpenId != null || deskInboxStacked) ? "[&_*]:!pointer-events-none" : ""}`}
          aria-hidden={!isPhoneUi && (deskOpenId != null || deskInboxStacked) ? true : undefined}
          data-right-rail-covered={deskInboxStacked ? "1" : undefined}
          style={
            isPhoneUi
              ? {
                  bottom: "calc(env(safe-area-inset-bottom) + 0.75rem)",
                  maxHeight: "calc(100dvh - 5rem)",
                }
              : {
                  top: rightRailTop(isCompactUi),
                  bottom: RIGHT_RAIL_BOTTOM,
                  right: RIGHT_RAIL_INSET,
                }
          }
        >
          {/*
            전술창(2키) 우측 한 기둥의 맨 위 — 전술 범례(「전쟁의 양상」) → 확대/축소.
            2026-12-27 핫픽스: 예전엔 TacticalLegend가 `fixed top: rightRailTop; right: .75rem`으로
            이 기둥의 시그널 데스크 버튼과 정확히 같은 자리에 겹쳐 그려졌다. 이제 기둥 안에 인라인으로
            쌓아 겹침 0px — 수신함이 기둥을 덮으면(deskInboxShown) 아래 고정 호스트가 왼쪽으로 비켜 선다.
            관측창(ObserveLegend)·트레이더창 배치는 건드리지 않는다.
          */}
          {!isPhoneUi && globeMode === "tactical" && !deskInboxShown && !landingCovered ? (
            <div data-tactical-rail-slot className="contents">
              <TacticalLegend
                key="tactical-legend-rail"
                en={labelLanguage === "en"}
                compact={isCompactUi}
                prefs={draftPrefs}
                counts={osintCounts}
                onToggle={togglePref}
                embedded
                open={tacticalLegendOpen}
                onToggleOpen={() => setTacticalLegendOpen((v) => !v)}
              />
              <div className="pointer-events-auto flex shrink-0 justify-end pr-0.5" data-tactical-zoom-slot>
                <MapZoomControl globeRef={globeRef} isCompactUi={isCompactUi} inline />
              </div>
            </div>
          ) : null}
          {/* 수신함을 ×로 닫아도 여기 남는다 — 닫힌 동안 쌓인 새 속보 수를 같이 보여 준다.
              수신함이 기둥을 덮고 있는 동안에도 자리는 그대로 잡아 둔다(보이지 않게). 그래야 닫을 때
              단추가 새로 끼어들며 도크를 아래로 미는 일이 없다. */}
          {deskInboxToggleShown || deskInboxStacked ? (
            <div className={deskInboxStacked ? "invisible" : "contents"}>
            <DeskInboxToggle
              lang={labelLanguage}
              total={deskItems.length}
              fresh={deskFreshCount}
              onOpen={() => {
                bottomFeedDossierOriginRef.current = null;
                deskInboxDismissedRef.current = false;
                setStackParchmentId(null);
                setFrontParchmentIndex(null);
                setDeskInboxOpen(true);
              }}
            />
            </div>
          ) : null}
          {/*
            위치 추적 — 시계 아래에서 시작한다(도크 시작선). 예전엔 상단 바 위로 올라타
            로컬 시각 숫자를 가림(2026-12-08).

            선박·항공기 두 줄은 2026-12-15에 지구본 아래 「레이어 칩」으로 나갔다.
            여기서는 속보 알림 하나만 남긴다 — 같은 스위치가 두 곳에 서면
            한쪽은 GPS 재밍까지 묶고 다른 쪽은 아니어서 값이 어긋나 보인다.
          */}
          <TrackingToggles
            lang={labelLanguage}
            breakingOn={breaking.enabled}
            onBreakingChange={breaking.setEnabled}
          />
          {/* 사건이 뜨면 한 장만 크게 — 도크와 같은 기둥에 두되 높이를 다투지 않게 위에 둔다 */}
          <div className="min-h-0 overflow-y-auto">
            <EventDock
              compact={isPhoneUi}
              lang={labelLanguage}
              shipItems={incidentStackItems}
              liveuaEvents={liveuaEvents}
              newsPool={deskNewsPool}
              onGoToLocation={(lat, lng) => unifiedFlyTo(lat, lng, 0.5)}
              onFocusVessel={(vessel) => handleAisSymbolSelect(vessel)}
              onOpenDossier={(id) => selectDeskItem(id)}
            />
          </div>
          {/*
            우측 도크 — 선박 사건·전쟁위험 보험료·해역 판단·전선 속보를 한 상자에 묶는다.
            예전엔 네 위젯이 저마다 fixed로 떠서 서로 글자를 가렸다(2026-12-08).
            이름표는 늘 보이고, 펼쳐지는 칸은 한 번에 하나.
          */}
        </div>
        ) : null}

        {/*
          새 속보 토스트 — 화면 기준 fixed라 변형(translate)이 걸린 도크 컬럼 안에 두면
          컬럼 폭 기준으로 작아진다. 도크 밖으로 뺐다.
        */}
        {!isObserveIntelView && !mobileFlashBlocked ? (
          <LiveuaFlashToast lang={labelLanguage} event={breaking.toast} onDismiss={breaking.dismissToast} />
        ) : null}






        {/* 내 나라에 닿는 것 — 오른쪽 컨트롤 묶음 밖에 둔다. 묶음은 상단 바·수신함에 가려 클릭이 막힌다 */}
        {/* 「내 나라 영향」 한 줄 국가 칩 — 기본은 접힌 칩만 두고, 누를 때만 나라 카드를 연다.
            왼쪽 시장 기둥 안에 쌓아 두어 왼쪽 도크·시장 카드를 가리지 않는다(2026-12-19). */}

        {strikeParchmentId != null
          ? (() => {
              const idx = strikeStackItems.findIndex((x) => x.id === strikeParchmentId);
              if (idx < 0) return null;
              return (
                <StackItemParchment
                  lang={labelLanguage}
                  items={strikeStackItems}
                  index={idx}
                  onIndexChange={(next) => {
                    const nextItem = strikeStackItems[next];
                    if (nextItem) setStrikeParchmentId(nextItem.id);
                  }}
                  onDismiss={() => {
                    const cur = strikeStackItems[idx];
                    if (cur) openEventCallout(calloutFromStackItem(cur, labelLanguage));
                    offerGlobeResetAfterClose();
                    setStrikeParchmentId(null);
                  }}
                  onGoToLocation={(it) => {
                    openEventCallout(calloutFromStackItem(it, labelLanguage));
                    setStrikeParchmentId(null);
                    unifiedFlyTo(it.lat, it.lng, 0.5);
                  }}
                  onOpenPolymarket={(market: PolymarketMarket) => {
                    setPredictFocusId(market.id);
                    setDockOpenRequest({ id: "predict", nonce: Date.now() });
                    setStrikeParchmentId(null);
                  }}
                />
              );
            })()
          : null}

        {mapCardDetail ? (
          <MapCardDetailParchment
            detail={mapCardDetail}
            lang={labelLanguage}
            onDismiss={() => setMapCardDetail(null)}
          />
        ) : null}

        {deskInboxShown && !isObserveIntelView ? (
          <LiveFlashDesk
            collapseOnAction={isPhoneUi}
            stackAboveDock={deskInboxStacked}
            onFlyToCoords={deskFlyToCoordsStable}
            stackBox={deskStackBox}
            newsPool={deskNewsPool}
            loading={deskFeedLoading}
            onOpenBriefingSignup={openBriefingSignup}
            lang={labelLanguage}
            items={deskItems}
            shipIds={liveDeskShipIds}
            selectedId={deskOpenId}
            marketLinks={deskMarketLinks.links}
            onOpenMarket={openDeskMarket}
            onSelect={selectDeskItem}
            // 사건 파일의 「목록으로」 — 사건 선택만 풀고 수신함은 남긴다
            onBackToInbox={deskBackToInboxStable}
            onClose={deskCloseStable}
            vessels={aisVessels}
            fires={firmsFires}
            navarea={navareaFeatures}
            countries={viewportCountries}
            aircraft={milAircraft}
            posts={telegramAlerts}
            front={liveuaControlGeoJson}
            onGoToLocation={dossierGoToLocationStable}
            onOpenOriginal={deskOpenOriginalStable}
          />
        ) : null}

        {/* 전군 편제 드로어 — 편제 마커 클릭으로만 열린다(호버 아님). 데스크톱은 오른쪽 슬라이드, 모바일은 바텀 시트 */}
        {oobDrawerData ? (
          <MajorOobDrawer
            lang={labelLanguage === "en" ? "en" : "ko"}
            siteId={oobDrawerData.site.siteId}
            nodeId={oobDrawerData.node.id}
            flagshipLinks={oobDrawerData.flagshipLinks}
            activity={oobDrawerData.activity}
            observations={oobDrawerData.observations}
            onSelectNode={handleOobNodeSelect}
            onFlyToHq={() => flyToOobCommand(oobDrawerData.node.id)}
            onFlyToFlagship={(assetId) => flyToOobCommand(oobDrawerData.node.id, assetId)}
            onClose={() => setOobSelection(null)}
          />
        ) : null}

        {/* 웹 뉴스레터 신청 창 — 상단 바·속보 데스크·사건 파일의 같은 문이 여기를 연다.
            창 자체가 toast(z 1000)라 수신함(panel 600)을 포함한 화면 위의 모든 창을 덮는다. 순서도 수신함 뒤에 두어 겹쳐도 안전하게. */}
        {briefingSignupOpen ? (
          <BriefingSignupDialog
            open
            en={labelLanguage === "en"}
            onClose={() => setBriefingSignupOpen(false)}
          />
        ) : null}

        {/* 베타 4단 퍼널 — 사건 파일을 보고 난 뒤 가운데 이메일 창, 잠금 줄·상단 PRO 배지는 얼리버드 창 */}
        <BetaFunnelHost lang={labelLanguage} />

        {/* 창을 닫았을 때 줌인 상태였으면 — 지구 전체로 돌아가는 작은 단추 */}
        {showGlobeReset ? (
          <GlobeResetPill en={labelLanguage === "en"} onReset={resetGlobeView} />
        ) : null}

        {/* 웹 전용 심층 보고 — 오른쪽 양피지 지면. 폰은 모바일 심층 보고 화면을 쓴다 */}
        {!isPhoneUi && deepReportOpen ? (
          <DeepReportSidebar
            en={labelLanguage === "en"}
            onClose={() => setDeepReportOpen(false)}
          />
        ) : null}




        {intelDrillGate ? (
          <div
            className={`pointer-events-none fixed bottom-4 right-3 ${zc("alert")}`}
            style={{
              paddingBottom: "env(safe-area-inset-bottom)",
            }}
          >
            <IntelSourceDrill
              lang={labelLanguage}
              gate={intelDrillGate}
              pirStatuses={intelDrillPirStatuses}
              onClose={closeIntelDrill}
            />
          </div>
        ) : null}

        <GeopoliticsMapChrome
        isEconomyViewer={isEconomyViewer}
        regionNavSelection={regionNavSelection}
        selected={selected}
        intelSheetOpen={intelSheetOpen}
        showLeftPanel={showLeftPanel}
        theaterFocusConfig={theaterFocusConfig}
        onTheaterDetailClick={flyToTheaterDetailStable}
        ukraineFrontLegendEngaged={ukraineFrontLegendEngaged}
        showUkraineControl={showUkraineControl}
        ukraineControlDate={ukraineControlDate}
        viinaLodMode={viinaDisplay.lod.mode}
        showAnyDisputeOverlay={showAnyDisputeOverlay}
        showDisputeLegendPanel={showDisputeLegendPanel}
        isUkraineTheaterFocus={isUkraineTheaterFocus}
        onCloseDisputeLegend={onCloseDisputeLegendStable}
        onReopenDisputeLegend={onReopenDisputeLegendStable}
        telegramMiniPanelVisible={telegramMiniPanelVisible}
        telegramAlerts={telegramAlerts}
        telegramLive={telegramLive}
        telegramStatus={telegramStatus}
        telegramNeedsAuth={telegramNeedsAuth}
        telegramSessionExists={telegramSessionExists}
        telegramEmbedMode={telegramEmbedMode}
        isCompactUi={isCompactUi}
        onCloseTelegram={closeTelegramOsintLayer}
        onTelegramFlyToPlace={isEconomyViewer ? undefined : handleTelegramFlyToPlace}
        bottomAlertPanel={feedDrawerActive ? "none" : bottomAlertPanel}
        gdeltMenuCoreAlerts={gdeltMenuCoreAlerts}
        gdeltLoading={gdeltLoading}
        gdeltError={gdeltError}
        onGdeltAlertSelect={handleGdeltAlertSelect}
        onCloseGdeltPanel={onCloseGdeltPanelStable}
        localDisputeAlerts={localDisputeAlerts}
        isLoading={isLoading}
        loadError={loadError}
        onLocalAlertSelect={handleAlertSelectStable}
        onCloseLocalPanel={onCloseLocalPanelStable}
        labelLanguage={labelLanguage}
        showGdeltWar={showGdeltWar}
        showGdeltDiplomatic={showGdeltDiplomatic}
        showGdeltProtests={showGdeltProtests}
        showUsCarriers={showUsCarriers}
        deployedCarrierCount={usCarriers.filter((c) => c.status === "deployed").length}
      />
        <HoverCardLayer
          blocked={showLeftPanel || Boolean(selected) || isCompactUi}
          onCarrierHoverEnd={onCarrierHoverEndStable}
          showLayerHoverInfo={showLayerHoverInfo}
          hoveredChokepointStress={hoveredChokepointStress}
          showLogisticsStress={showLogisticsStress}
          regionNavSelectionActive={Boolean(regionNavSelection)}
          hoveredCarrier={hoveredCarrier}
          hoveredMilAircraft={hoveredMilAircraft}
          civAircraft={civAircraft}
          hoveredNeptunThreat={hoveredNeptunThreat}
          hoveredPoint={hoveredPoint}
          hoveredPolygon={hoveredPolygon}
          hoveredPath={hoveredPath}
          labelLanguage={labelLanguage}
          gpsJamDate={gpsJamDate}
          gpsJamSpaceWeather={gpsJamSpaceWeather}
          ukmtoIncidents={ukmtoIncidents}
          navareaFeatures={navareaFeatures}
          launchHazards={launchHazardZones}
          displayMilitaryExercises={displayMilitaryExercises}
          disputeFromPath={disputeFromPath}
          disputeOverviews={disputeOverviews}
        />
        {(() => {
          /** 우크라 전선 포커스: 전체 스택 대신 뉴스 FAB만 — 데스크톱도 인텔 진입 유지 */
          const fabOnly = Boolean(isUkraineTheaterFocus);
          const stackVisible = !intelSheetOpen && !showLeftPanel && !selected;
          return (
            <div
              className={stackVisible ? "contents" : "pointer-events-none invisible"}
              aria-hidden={!stackVisible}
            >
              <IntelCompactBar
                viewerMode={viewerMode}
                fabOnly={fabOnly}
                currentLocationTheater={
                  isEconomyViewer
                    ? null
                    : newsTheaterFromCoords(filterCenter.lat, filterCenter.lng)
                }
                backdropProbe={intelBackdropProbe}
                onOpenCurrentLocationNews={openCurrentLocationNews}
                onOpenSheet={intelOpenSheetStable}
                onFlyToTheater={intelFlyToTheaterStable}
                onEnableLayer={intelEnableLayerStable}
                onFlyToCoords={intelFlyToCoordsStable}
              />
            </div>
          );
        })()}

        {/* 768px 미만 — 지구본 위에 사건 카드 피드를 덮는다(지구본은 아래에 그대로 살아 있고,
            같은 층의 지도 장식보다 나중에 그려져 위에 온다). 「지구본」 알약을 누르면 이 장이 걷힌다.
            폰은 3D 지구본을 마운트하지 않으므로 MobileHomeView 첫 탭이 이 피드다. */}
        {isMobileFeedViewport && !isPhoneUi ? (
          <div className={`absolute inset-0 ${zc("mapControl")}`} data-mobile-feed-host>
            {mobileEventFeedNode}
          </div>
        ) : null}

        {!isPhoneUi ? (
          <HudHideToggle
            hidden={hudHidden}
            lang={labelLanguage}
            onToggle={() => setHudHidden(toggleHudHidden)}
          />
        ) : null}
      </section>
        </div>

        {intelChunkReady || intelSheetOpen ? (
        <IntelNewsSheet
          ref={intelStackRef}
          open={
            intelSheetOpen &&
            !showLeftPanel &&
            // 하단 뉴스창에서 연 인사이트 창은 목록 위에 겹쳐 뜬다 — 뒤의 목록은 열어 둔다
            (!selected || (selected.kind === "news-insight" && selected.item.fromBottomFeed === true))
          }
          suppressed={routeStripOpen}
          onClose={intelSheetCloseStable}
          onOpen={intelSheetOpenStable}
          onFlyToMap={handleIntelFlyTo}
          onOpenNewsInsight={intelSheetOpenNewsInsightStable}
          onOpenNewsDossier={intelSheetOpenNewsDossierStable}
          onOpenFeedStackItem={intelSheetOpenFeedStackItemStable}
          showTelegram={isConflictViewer}
          telegramAlerts={telegramAlerts}
          telegramLive={telegramLive}
          telegramStatus={telegramStatus}
          telegramNeedsAuth={telegramNeedsAuth}
          telegramSessionExists={telegramSessionExists}
          telegramEmbedMode={telegramEmbedMode}
          telegramChannelCount={TELEGRAM_CHANNEL_COUNT}
          onCloseTelegramLayer={closeTelegramOsintLayer}
          onTelegramFlyToPlace={isEconomyViewer ? undefined : handleTelegramFlyToPlace}
          showViina={showViinaIntel}
          viinaEvents={viinaFrontEvents}
          viinaControlDate={ukraineControlDate}
          viinaRuCellCount={ukraineRuCellCount}
          viinaLoading={ukraineControlStatus === "loading"}
          onViinaFlyTo={handleViinaEventFlyTo}
          showGdelt={isConflictViewer && isCompactUi}
          gdeltAlerts={gdeltMenuCoreAlerts}
          gdeltLiveStatus={gdeltLoading ? "loading" : gdeltError ? "error" : "ok"}
          gdeltErrorMessage={gdeltError}
          onGdeltSelect={handleGdeltAlertSelect}
          initialIntelTab={viewUi.defaultIntelTab === "news" ? "trading" : viewUi.defaultIntelTab}
          autoOpenOnMount={false}
          onOpenTrust={intelSheetOpenTrustStable}
          backdropProbe={intelBackdropProbe}
          // ── 하단 서랍 「시그널」·「자료·보고서」·「트레이딩」 알약이 쓰는 지구본 보유 자료 (새 요청 없음) ──
          items={deskItems}
          shipIds={liveDeskShipIds}
          newsPool={deskNewsPool}
          marketLinks={deskMarketLinks.links}
          ukmtoIncidents={ukmtoIncidents}
          ukmtoStatus={ukmtoStatus}
          onOpenUkmtoAlertA4={openUkmtoAlertA4}
          onOpenUkmtoBrief={openUkmtoBrief}
          convergenceObservations={oobConvergenceObservations}
          onSelectStackItem={intelSheetSelectStackItemStable}
          onFlyToCoords={deskFlyToCoordsStable}
          dockEntries={rightDockEntries}
          dockOpenRequest={dockOpenRequest}
          onDockActiveChange={handleRightDockActiveChange}
        />
        ) : null}

      <DashboardOverlayHost
        labelLanguage={labelLanguage}
        isCompactUi={isCompactUi}
        isTabletUi={isTabletUi}
        isPhoneUi={isPhoneUi}
        isEconomyViewer={isEconomyViewer}
        viewerMode={viewerMode}
        intelSheetOpen={intelSheetOpen}
        showLeftPanel={showLeftPanel}
        showIntroHint={showIntroHint}
        showUkraineControl={showUkraineControl}
        chromeCoachStep={chromeCoachStep}
        showModePicker={showModePicker}
        entryGate={entryGate}
        showUsCarriers={showUsCarriers}
        usCarriers={usCarriers}
        deployedCarrierCount={deployedCarrierCount}
        showGpsInterference={showGpsInterference}
        gpsJamStatus={gpsJamStatus}
        gpsJamCellCount={gpsJamCellCount}
        gpsJamDate={gpsJamDate}
        gpsJamSpaceWeather={gpsJamSpaceWeather}
        showUsDfcSupplyChain={showUsDfcSupplyChain}
        showBriTradeConnectivity={showBriTradeConnectivity}
        usDfcSupplyPaths={usDfcSupplyPaths}
        briTradePaths={briTradePaths}
        issueUiPausedForLamp={issueUiPausedForLamp}
        feedDrawerActive={feedDrawerActive}
        {...buildOverlayHostObserveFeedProps({
          showNeptun,
          neptunAlertCount,
          showTzevaAdom,
          showNewfeedsIranAttacks,
          neptunAlerts,
          neptunLive,
          neptunStatus,
          neptunError,
          tzevaAdomActive,
          tzevaAdomHistory,
          tzevaAdomLive,
          tzevaAdomStatus,
          tzevaAdomGeoRestricted,
          tzevaAdomError,
          newfeedsAttacks,
          newfeedsThreatLabel,
          newfeedsLive,
          newfeedsStatus,
          newfeedsError,
        })}
        tourScenes={tourScenes}
        showFeatureGuide={showFeatureGuide}
        showControlsGuide={showControlsGuide}
        askLayersOpen={askLayersOpen}
        showTrustPanel={showTrustPanel}
        showSourcesPanel={showSourcesPanel}
        showDataSourceParchment={showDataSourceParchment}
        onSetShowDataSourceParchment={setShowDataSourceParchment}
        showMobileAlertFeed={showMobileAlertFeed}
        liveBriefingSession={liveBriefingSession}
        whatsNewUpdate={whatsNewUpdate}
        periodicBriefing={periodicBriefing}
        weeklyExpanded={weeklyExpanded}
        tourActive={tourActive}
        modePickerInitialMode={modePickerInitialMode}
        viewTheater={viewTheater}
        viewEconomyHub={viewEconomyHub}
        modePickerLockMode={modePickerLockMode}
        showFirstVisitTour={showFirstVisitTour}
        observeMinimal={isObserveIntelView}
        hubBriefOpen={hubBriefOpen}
        frictionEpisodeBrief={frictionEpisodeBrief}
        frictionCoachStep={frictionCoachStep}
        watchFocusLine={watchFocusLine}
        calendarDayKey={calendarDayKey}
        weeklyRecap={weeklyRecap}
        weeklyRecapCollapsed={weeklyRecapCollapsed}
        showLanguageGate={showLanguageGate}
        showPurposeJobGate={showPurposeJobGate}
        purposeJobAllowDismiss={purposeJobForced}
        showDailyRankPanel={showDailyRankPanel}
        {...buildOverlayHostAlertProps({
          airRaid: {
            offer: airRaidOffer,
            briefing: airRaidBriefing,
            showCoach: showAirRaidCoach,
            onDismissOffer: dismissAirRaidOffer,
            onSetBriefing: setAirRaidBriefing,
            onReleaseBusy: releaseAirRaidAutoBusy,
            onFocus: handleAirRaidFocus,
            onMaybeOfferCoach: maybeOfferAirRaidCoach,
          },
          maritime: {
            offer: maritimeOffer,
            ukmtoBriefing,
            navareaBriefing,
            onAccept: acceptMaritimeOffer,
            onDismiss: dismissMaritimeOffer,
            onCloseUkmto: closeUkmtoBriefing,
            onCloseNavarea: closeNavareaBriefing,
          },
          tension: {
            spike: tensionSpike,
            onDismiss: onDismissTensionSpikeStable,
            onJump: onTensionSpikeJump,
          },
        })}
        uxGuideBrief={uxGuideBrief}
        onDismissUxGuideBrief={onDismissUxGuideBriefStable}
        {...buildOverlayHostBreakingEscalationProps({
          breakingFlash,
          onDismissBreakingFlash: dismissBreakingFlash,
          breakingFlashGrade: breakingFlashGate?.grade,
          onBreakingFlashDrill: onBreakingFlashDrillStable,
          onBreakingFlashGoToLocation: onBreakingFlashGoToLocationStable,
          onBreakingFlashGoToPoint: onBreakingFlashGoToPointStable,
          escalationOffer: null,
          onDismissEscalationOffer: dismissEscalationOffer,
        })}
        {...buildOverlayHostPerimeterProps({
          adsbOffer: adsbEmergencyOffer,
          onDismissAdsb: dismissAdsbEmergencyOffer,
          natoAlert: natoPerimeterAlert,
          onDismissNato: dismissNatoPerimeterAlert,
        })}
        {...buildOverlayHostExerciseProps({
          offer: exerciseOffer,
          briefing: exerciseBriefing,
          chokepointBriefing: null,
          onDismissOffer: dismissExerciseOffer,
          onSetBriefing: setExerciseBriefing,
          onSetChokepointBriefing: setChokepointStressBriefing,
          onExerciseFlyTo: onExerciseFlyToStable,
          onChokepointFlyTo: onChokepointStressFlyToStable,
        })}
        gtiHeroSnapshot={wtiSnapshot}
        gtiHeroVisible={firstImpression.gtiHeroVisible}
        timeScrubber={timeScrubberNode}
        soundUnmuteReady={firstImpression.onboardingReady}
        globeRef={globeRef}
        intelStackRef={intelStackRef}
        layerPrefs={layerPrefs}
        liveTelemetry={liveTelemetryNode}
        externalLayerChips={externalLayerChipsNode}
        {...buildOverlayHostChromeActionsProps({
          onCloseLeftPanel: closeLeftPanel,
          onToggleLeftPanel: toggleLeftPanel,
          onOpenLeftPanel: ensureLeftPanelOpen,
          onSetShowUsCarriers: setShowUsCarriers,
          onSetShowGpsInterference: setShowGpsInterference,
          onSetShowUsDfcSupplyChain: setShowUsDfcSupplyChain,
          onSetShowBriTradeConnectivity: setShowBriTradeConnectivity,
          onSetShowTrustPanel: setShowTrustPanel,
          onSetShowSourcesPanel: setShowSourcesPanel,
          onSetShowFeatureGuide: setShowFeatureGuide,
          onSetShowControlsGuide: setShowControlsGuide,
          onSetAskLayersOpen: setAskLayersOpen,
          onSetShowMobileAlertFeed: setShowMobileAlertFeed,
          onAskLayersApply: handleAskLayersApply,
          onSetShowFirstVisitTour: setShowFirstVisitTour,
          onSetTourActive: setTourActive,
          getSceneForShare: getSceneForShareResolved,
          onSetShowCityLabels: setShowCityLabels,
          onEndLiveBriefing: endLiveBriefing,
          flyTo,
          onSetWhatsNewUpdate: setWhatsNewUpdate,
          onLabelLanguageChange: setLabelLanguage,
          onConfirmLabelLanguage: confirmLabelLanguage,
          onConfirmPurposeJob: confirmPurposeJobStable,
          onDismissPurposeJob: onDismissPurposeJobStable,
          onLangChoiceConfirmed: onLangChoiceConfirmedStable,
          onSetEntryGate: setEntryGate,
          onDomainSelect: handleDomainSelectStable,
          onModeApply: handleModeApplyStable,
          onCustomLayerApply: handleCustomLayerApplyStable,
          onModePickerCancel: handleModePickerCancelStable,
          onSetChromeCoachStep: setChromeCoachStep,
          onSetIntelSheetOpen: setIntelSheetOpen,
          onFrictionCoachStepChange: handleFrictionCoachStepChange,
          onSetShowAirRaidCoach: setShowAirRaidCoach,
          onSetWeeklyRecapCollapsed: setWeeklyRecapCollapsed,
          onToggleDailyRankPanel: toggleDailyRankPanel,
          onBeginLiveBriefing: beginLiveBriefing,
        })}
      />

      {showLeftPanel ? (
        <LayerPanelHost
          isCompactUi={isCompactUi}
          isTabletUi={isTabletUi}
          isDesktopWideUi={isDesktopWideUi}
          labelLanguage={labelLanguage}
          activeTab={leftPanelTab}
          showTabBar={false}
          layerPanelDirty={layerPanelDirty}
          onConfirmDraft={confirmLayerPanelDraft}
          onCancelDraft={cancelLayerPanelDraft}
          navHeaderLabel={viewerChromePreset.navHeaderLabel}
          layerPanelTitle={
            leftPanelTab === "settings"
              ? t("layerTabSettings", labelLanguage)
              : leftPanelTab === "data"
                ? t("layerTabData", labelLanguage)
                : viewerChromePreset.layerPanelTitle === "레이어 · 전선"
                  ? t("layerTabMain", labelLanguage)
                  : viewerChromePreset.layerPanelTitle
          }
          onClose={closeLeftPanel}
          onLangDraftChange={handlePanelLangDraft}
          ultraLite={ultraLite}
          onUltraLiteToggle={handleUltraLiteToggle}
          showLayerHoverInfo={showLayerHoverInfo}
          onShowLayerHoverInfoToggle={handleShowLayerHoverInfoToggle}
          draftPrefs={draftPrefs}
          onOpenModePicker={onOpenLayerModePickerStable}
          onResetCheckboxSettings={handleResetCheckboxSettings}
          scenarioPresets={layerScenarioPresets}
          onApplyScenarioPreset={handleApplyScenarioPreset}
          frozenPanelCategories={frozenPanelCategories}
          layerPanelSessionKey={layerPanelSessionRef.current}
          batchPending={batchPending}
          isEconomyViewer={isEconomyViewer}
          showUkraineControl={showUkraineControl}
          onPanelDraftPatch={handlePanelDraftPatch}
          showNeptun={showNeptun}
          neptunThreats={neptunThreats}
          neptunAlerts={neptunAlerts}
          neptunLive={neptunLive}
          neptunStatus={neptunStatus}
          neptunServerTime={neptunServerTime}
          neptunError={neptunError}
          neptunFetchEnabled={neptunFetchEnabled}
          neptunRenderMode={neptunRenderMode}
          onNeptunThreatSelect={handleNeptunThreatSelect}
          transportLoading={transportLoading}
          transportError={transportError}
          globeLodLabel={globeLod.label}
          viinaLodMode={viinaDisplay.lod.mode}
          globePointsCount={globePoints.length}
          aisLoading={aisLoading}
          showAis={showAis}
          onRefreshAis={onRefreshAisStable}
          aisError={aisError}
          syncBusy={syncBusy}
          syncRunning={syncInfo?.running === true}
          onForceSync={onForceSyncStable}
          gdeltEventsCount={gdeltEvents.length}
          disputesCount={(data.disputes ?? []).length}
          railPathsCount={railPaths.length}
          aisVesselsCount={aisVessels.length}
          milAircraftCount={milAircraft.length}
          civAircraftCount={civAircraft.length}
          aisFeedMeta={vesselAirFeed.ais ?? null}
          milFeedMeta={vesselAirFeed.mil ?? null}
          civFeedMeta={vesselAirFeed.civ ?? null}
          visibleFirmsFiresCount={visibleFirmsFires.length}
          countriesCount={data.countries.length}
          labelPlacesCount={labelPlaces.length}
          generatedAt={data.generatedAt}
          loadError={loadError}
        />
      ) : null}

      <GeopoliticsSidebarChrome
        regionNavSelection={regionNavSelection}
        isEconomyViewer={isEconomyViewer}
        selected={selected}
        showLeftPanel={showLeftPanel}
        labelLanguage={labelLanguage}
        theaterFocusConfig={theaterFocusConfig}
        regionFilteredEvents={regionFilteredEvents}
        telegramAlerts={telegramAlerts}
        telegramLive={telegramLive}
        telegramStatus={telegramStatus}
        telegramNeedsAuth={telegramNeedsAuth}
        telegramSessionExists={telegramSessionExists}
        telegramEmbedMode={telegramEmbedMode}
        theaterSidebarTab={theaterSidebarTab}
        onClearRegionNav={clearRegionNavSelection}
        onFlyToCoords={onSidebarFlyToCoordsStable}
        onSelectGdeltEvent={handleRegionEventSelectStable}
      />

      {gevTracking && gevHud ? (
        <GevTrackHud
          hud={gevHud}
          contacts={gevContacts}
          followCamera={gevFollowCamera}
          onToggleFollow={toggleGevFollow}
          onStop={() => {
            stopGevTracking();
            setSelected(null);
          }}
          onSelectContact={handleGevContactSelect}
          lang={labelLanguage === "en" ? "en" : "ko"}
        />
      ) : null}


      {selected && !showLeftPanel && (
        <>
          <button
            type="button"
            aria-label={t("ariaCloseInfoPanel", labelLanguage)}
            className="absolute inset-0 z-[500] bg-black/20 lg:bg-black/10"
            onClick={() => {
              if (selected.kind === "news-insight") {
                closeNewsInsightPanel();
                return;
              }
              stopGevTracking();
              setSelected(null);
            }}
          />
          <aside
            className={`intel-panel intel-sidebar-right flex flex-col overflow-hidden p-4 ${
              // 하단 뉴스창 위에 겹쳐 뜨는 인사이트 창은 그 시트(z 600)보다 한 층 위
              selected.kind === "news-insight" && selected.item.fromBottomFeed ? "z-[700]" : "z-[600]"
            }`}
            data-tone-lock={selected.kind === "news-insight" ? "dark" : undefined}
          >
            {selected.kind === "neptun-threat" ? (
              <div className="intel-scroll-y min-h-0 flex-1">
                <NeptunThreatDetailPanel
                  threat={selected.item}
                  lang={labelLanguage}
                  onClose={() => {
                    stopGevTracking();
                    setSelected(null);
                  }}
                />
                <CaseEvidenceAttachBar
                  lang={labelLanguage}
                  captureFrame={captureFrameResolved}
                  target={{
                    source: "air-raid",
                    lat: selected.item.lat,
                    lng: selected.item.lon,
                    at: selected.item.confirmedAt ?? selected.item.updatedAt ?? null,
                    pickThreatId: selected.item.id,
                    label:
                      labelLanguage === "en"
                        ? `NEPTUN ${selected.item.type}`
                        : `NEPTUN ${selected.item.type}`,
                  }}
                />
              </div>
            ) : selected.kind === "firms-fire" ? (
              <div className="intel-scroll-y min-h-0 flex-1">
                <FirmsFireDetailPanel
                  fire={selected.item}
                  lang={labelLanguage}
                  onClose={() => {
                    stopGevTracking();
                    setSelected(null);
                  }}
                  footer={
                    <CaseEvidenceAttachBar
                      lang={labelLanguage}
                      captureFrame={captureFrameResolved}
                      target={{
                        source: "firms",
                        lat: selected.item.lat,
                        lng: selected.item.lng,
                        pickId: selected.item.id,
                        fromDate: selected.item.acqDate,
                        toDate: selected.item.acqDate,
                        label: `미 항공우주국(NASA) 위성 열점 ${selected.item.id}`,
                      }}
                    />
                  }
                />
              </div>
            ) : selected.kind === "news-insight" ? (
              <div className="intel-scroll-y min-h-0 flex-1">
                <NewsInsightPanel
                  item={selected.item}
                  mode={isEconomyViewer ? "economy" : "conflict"}
                  lang={labelLanguage}
                  onClose={closeNewsInsightPanel}
                  onBackToList={selected.item.fromBottomFeed ? closeNewsInsightPanel : undefined}
                  onApplyMap={handleNewsInsightApplyMap}
                />
              </div>
            ) : (
              <>
                {regionNavSelection && (
                  <button
                    type="button"
                    onClick={() => {
                      stopGevTracking();
                      setSelected(null);
                    }}
                    className="mb-3 shrink-0 text-xs text-amber-200/80 transition hover:text-amber-100"
                  >
                    ← {regionNavSelection.label} 뉴스 목록
                  </button>
                )}
                <div className="intel-scroll-y min-h-0 flex-1">
                  <AnalysisPanel
                    selection={selected}
                    onClose={() => {
                      stopGevTracking();
                      setSelected(null);
                    }}
                    onOpenRelatedNews={openRelatedNewsAt}
                    ukraineControlDate={ukraineControlDate}
                    ukraineRuCellCount={ukraineRuCellCount}
                    disputeOverview={
                      selected.kind === "dispute"
                        ? disputeOverviews.get(selected.item.id) ?? null
                        : null
                    }
                    ukmtoIncidents={ukmtoIncidents}
                    aisByChokeId={portWatchByChokeId}
                    newsPool={vesselNewsPool}
                  />
                  {selected.kind === "ais" &&
                  Number.isFinite(selected.item.lat) &&
                  Number.isFinite(selected.item.lng) ? (
                    <CaseEvidenceAttachBar
                      lang={labelLanguage}
                      captureFrame={captureFrameResolved}
                      target={{
                        source: "ais",
                        lat: selected.item.lat,
                        lng: selected.item.lng,
                        pickId: selected.item.id,
                        pickMmsi: selected.item.mmsi,
                        label:
                          selected.item.shipName ||
                          selected.item.mmsi ||
                          selected.item.id,
                      }}
                    />
                  ) : null}
                </div>
              </>
            )}
          </aside>
        </>
      )}
      <GeoeconomicsChrome
        labelLanguage={labelLanguage}
        isEconomyViewer={isEconomyViewer}
        hasAnalysisSelection={selected != null || showLeftPanel}
        econNavSelection={econNavSelection}
        econInsightOpen={econInsightOpen}
        econInsightBrief={econInsightBrief}
        econInsightCompact={econInsightCompact}
        econNewsPanelReveal={econNewsPanelReveal}
        onCloseEconNavSelection={onCloseEconNavSelectionStable}
        onEconRegionOpenIntel={onEconRegionOpenIntelStable}
        onEconRegionFlyToMap={onEconRegionFlyToMapStable}
        onOpenNewsInsight={handleOpenNewsInsight}
        onCloseEconInsight={closeEconInsight}
        onSetEconNewsPanelReveal={setEconNewsPanelReveal}
        onOpenIntelSheet={openIntelSheetStable}
      />

      <GeopoliticsParchmentChrome
        labelLanguage={labelLanguage}
        hubBriefDoc={hubBriefDoc}
        onCloseHubBrief={closeHubBrief}
        frictionEpisodeBrief={frictionEpisodeBrief}
        onCloseFrictionBrief={onCloseFrictionBriefStable}
        shipMovementBriefTrack={shipMovesBriefTrack}
        shipMovementBriefFocusId={shipMovesBriefFocusId}
        onCloseShipMovementBrief={onCloseShipMovementBriefStable}
        activeHubId={activeHubId}
      />

      {LAB_UI && newsPerspectives ? (
        <NewsPerspectivesPanel
          headline={newsPerspectives.title}
          placeLabel={newsPerspectives.placeLabel}
          kind={newsPerspectives.kind}
          perspectives={newsPerspectives.perspectives ?? []}
          theater={newsPerspectives.theater}
          ageMinutes={newsPerspectives.ageMinutes ?? 60}
          viewerMode={viewerMode}
          lang={labelLanguage}
          onClose={() => setNewsPerspectives(null)}
        />
      ) : null}

      {economyAttackReaction && isEconomyViewer ? (
        <aside
          className="pointer-events-auto absolute left-3 top-[5.75rem] z-[600] w-[min(94vw,360px)] overflow-hidden rounded-2xl border border-amber-400/25 bg-[#0b1020] shadow-2xl sm:left-4"
          role="dialog"
          aria-label={labelLanguage === "en" ? "Event market reaction" : "사건 시장 반응"}
        >
          <div className="flex items-start justify-between gap-2 border-b border-white/10 px-3 py-2">
            <div className="min-w-0">
              <p className="text-micro font-semibold uppercase tracking-wider text-amber-200/80">
                {labelLanguage === "en" ? "Event ↔ Markets" : "사건 ↔ 시장"}
              </p>
              <p className="mt-0.5 truncate text-caption text-slate-200">
                {economyAttackReaction.title}
              </p>
            </div>
            <button
              type="button"
              className="shrink-0 rounded-lg border border-slate-500/30 px-2 py-1 text-meta text-slate-300"
              onClick={() => setEconomyAttackReaction(null)}
            >
              {labelLanguage === "en" ? "Close" : "닫기"}
            </button>
          </div>
          <EventMarketReactionCard
            theater="middle-east"
            ageMinutes={economyAttackReaction.ageMinutes}
            prominent
            viewerMode="economy"
          />
        </aside>
      ) : null}

      </NewsStreamProvider>

      {/* 매크로 일정 위쪽 배너 감시자와 양피지 리포트 창 — 수신함 탭·마켓 패널 밖에서도 같은 창을 연다.
          첫 화면이 그려진 뒤에 켠다 — 마운트 즉시 요청을 쏘는 감시자들이 첫 페인트에 몰리지 않게. */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("macro-banner", globeMode) ? (
        <MacroBannerWatcher lang={labelLanguage} enabled={!landingCovered} />
      ) : null}
      <MacroReportHost lang={labelLanguage} newsPool={deskNewsPool} />
      {/* 싱크탱크 분석 양피지 리더 — 속보 데스크·사건 파일·우측 도크가 모두 이 창을 연다 */}
      <ThinkTankReaderModal lang={labelLanguage} />
      {/* 연례 보고서 노트 — 저절로 뜨지 않는다. 시그널 데스크 「보고서함」의 선반에서 사용자가 눌러 연다 */}
      <AnnualReportNoteModal
        lang={labelLanguage}
        onFlyTo={(lat, lng) => unifiedFlyTo(lat, lng, 1.1, prefersReducedMotion() ? 0 : 900)}
      />
      {/* CRINK 기지·해협 「7일 OSINT 카니우 보고서」 — 3D 블록·해협 마커가 같은 창을 연다 */}
      <CrinkOsintReportModal lang={labelLanguage} />
      {/* 함선 심층 OSINT 카니우 보고서 — 마커·호버 카드·AnalysisPanel의 CTA가 여는 양피지 시트 */}
      <CarrierOsintModal lang={labelLanguage} />
      {/* 긴급공시·무기수출(8-K·DSCA) 양피지 A4 원문 창 — 패널 줄·시안 배너가 같이 연다 */}
      <FilingA4Host lang={labelLanguage} />
      {/* 공식 1차 원문·군사 하드 급보 A4 자동 팝업 — 데스크톱 지구본 화면 전용, 모바일에서는 절대 그리지 않는다 */}
      {officialA4PopupRecord && !mobileFlashBlocked && !isPhoneUi ? (
        <OfficialRecordA4Modal
          en={labelLanguage === "en"}
          records={[officialA4PopupRecord]}
          onClose={officialA4AutoPopup.dismiss}
        />
      ) : null}
      {/* UKMTO 피격 알림 「예」 — 비행·줌인 뒤 열리는 UKMTO 공식 공문 A4.
          「사건 파일(교차검증) 보기」는 A4 를 닫고 그 사건의 양피지 ParchmentDossier 를 연다 */}
      {ukmtoA4Incident ? (
        <UkmtoOfficialA4Modal
          incident={ukmtoA4Incident}
          lang={labelLanguage}
          onClose={closeUkmtoA4}
          onOpenDossier={() => openUkmtoDossier(ukmtoA4Incident)}
        />
      ) : null}
      {/* 메일의 「A4로 열기」 링크(/?enter=1&record=<id>) — 그 문서의 A4 전보 창을 바로 연다 */}
      <OfficialRecordA4DeepLink lang={labelLanguage} />
      {/* 메일의 「1줄 근거 대조·심층 보고서」 링크(/?enter=1&market=·&deep=1) — 그 마켓/심층 보고 화면을 바로 연다 */}
      <TraderTerminalDeepLink onOpenMarket={openDeskMarket} />
      {/* 속보 배너 자산 칩이 여는 시세 창 — 속보 시점에 세로선 핀을 꽂는다 */}
      <BreakingMarketPinWindow lang={labelLanguage} />
      {/* 개별 자산 급등락 감시자 — 무료 시세(/api/stock-tickers)만 본다(추가 유료 API 0원). 시장 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("asset-flash", globeMode) ? (
        <AssetFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 글로벌 주요 증시 장 시작·장 마감 — 데스크톱은 황금 Flash, 모바일은 푸시·앱 안 기록. 시장 모드에서만 */}
      {deferredHeavyReady && isModeSurfaceVisible("market-session-flash", globeMode) ? <MarketSessionFlashWatcher enabled={!landingCovered} /> : null}
      {/* 속보 배지가 올라간 순간의 도장 연출 — 지구본 링은 지도 안(VerdictUpgradeRings)에서 같이 터진다 */}
      {desktopHeavyReady && !mobileFlashBlocked ? (
        <VerdictUpgradeStamp en={labelLanguage === "en"} enabled={!landingCovered} />
      ) : null}
      {/* VIINA 72시간 재생 표시줄 — 재생 중일 때만 그린다 */}
      {!landingCovered ? <ViinaReplayHud en={labelLanguage === "en"} /> : null}
      {/* 「사건의 전야」 72시간 타임스크러버 — 실제 관측 타임스탬프가 있는 사건만 시간순으로 되감는다. 지도 모드(분쟁·인프라)에서만 */}
      {!landingCovered && isModeSurfaceVisible("pre-event-scrubber", globeMode) ? (
        <PreEventTimeScrubber
          en={labelLanguage === "en"}
          arrivals={bannerArrivals}
          ukmtoIncidents={ukmtoIncidents}
          onFlyTo={(lat, lng) => flyTo(lat, lng, 0.62, 900)}
        />
      ) : null}
      {/*
        우측 패널 — 2026-12-27 역할 분리(「121 전체 범례는 관측창 우측 토글 영역에만」 · 「전술창에 뜨지 않게」).
        · 관측창(인텔): 11개 요약 토글 + 121개 전체 범례 + 확대/축소 — 한 flex 기둥(ObserveLegend)으로 쌓는다.
        · 전술창·지형: 뉴스 속보창(LiveFlashDesk) · 겹친 속보 다건 사이드바(NewsSpotSidebar) 전담. 121 범례 없음.
      */}
      {!landingCovered && !isPhoneUi && isObserveIntelView ? (
        <ObserveLegend
          key="observe-legend"
          en={labelLanguage === "en"}
          compact={isCompactUi}
          prefs={draftPrefs}
          counts={osintCounts}
          defaultOpen={false}
          onToggle={togglePref}
          globeRef={globeRef}
        />
      ) : null}
      {/* 전술창(2키) 우측 토글 범례 — 「전쟁의 양상」(타격·교전 / 전선·구역 / 위성 열감지). 관측창·트레이더에는 서지 않는다.
          속보 수신함이 열려(deskInboxShown) 우측 기둥을 덮을 때만 고정 호스트로 수신함 왼쪽에 비켜 선다.
          수신함이 닫혀 있으면 [data-right-rail] 기둥 안에 인라인으로 쌓인다(겹침 0 · 2026-12-27 핫픽스). */}
      {!landingCovered && !isPhoneUi && globeMode === "tactical" && deskInboxShown ? (
        <TacticalLegend
          key="tactical-legend"
          en={labelLanguage === "en"}
          compact={isCompactUi}
          prefs={draftPrefs}
          counts={osintCounts}
          onToggle={togglePref}
          deskOpen
          open={tacticalLegendOpen}
          onToggleOpen={() => setTacticalLegendOpen((v) => !v)}
        />
      ) : null}
      {/* 지구본 위 속보 점 클릭 — 같은 자리 속보가 여러 개면 사이드바 목록(카메라는 그대로, ESC·✕ 닫기).
          뉴스 점은 지형/전술창 몫 — 관측창에서는 뜨지 않는다. */}
      {!landingCovered && !isPhoneUi && isModeSurfaceVisible("news-spot-sidebar", globeMode) && newsSpotItems.length > 0 && warClusterSpot == null ? (
        <NewsSpotSidebar
          en={labelLanguage === "en"}
          items={newsSpotItems}
          placeLabel={newsSpot?.placeLabel}
          selectedId={deskOpenId}
          onSelect={openDossierById}
          onClose={() => setNewsSpot(null)}
        />
      ) : null}
      {/* 전장 사건 마커의 원형 숫자 배지 → 그 N개 보도·신호 목록 (flyTo 없음 · ESC/✕ 닫기) */}
      {!landingCovered && !isPhoneUi && isModeSurfaceVisible("news-spot-sidebar", globeMode) && warClusterSpot != null && warClusterSpotItems.length > 0 ? (
        <NewsSpotSidebar
          en={labelLanguage === "en"}
          items={warClusterSpotItems}
          title={labelLanguage === "en" ? "SOURCE LIST" : "보도·신호 목록"}
          placeLabel={warClusterSpotItems[0]?.heading ?? undefined}
          onSelect={(id) => {
            const item = warClusterSpotItems.find((x) => x.id === id);
            if (item?.url) openExternalUrl(item.url);
          }}
          onClose={() => setWarClusterSpot(null)}
        />
      ) : null}
      {/* 속보 점 숫자 배지 → 관점 N개 목록 (flyTo 없음 · ESC/✕ 닫기) */}
      {!landingCovered && !isPhoneUi && isModeSurfaceVisible("news-spot-sidebar", globeMode) && warClusterSpot == null && streamPerspSpot != null && streamPerspSpotItems.length > 0 ? (
        <NewsSpotSidebar
          en={labelLanguage === "en"}
          items={streamPerspSpotItems}
          title={labelLanguage === "en" ? "REPORTS" : "보도 목록"}
          onSelect={(id) => {
            const item = streamPerspSpotItems.find((x) => x.id === id);
            if (item?.url) openExternalUrl(item.url);
          }}
          onClose={() => setStreamPerspSpot(null)}
        />
      ) : null}
      {/* 3축 이상 수렴 경보 순간의 「집중 조명」 — 분쟁 모드에서만. 지구본 40% 디밍 + 대상 좌표 전술 링. 모바일·터치 무음 강제 */}
      {!landingCovered && isModeSurfaceVisible("convergence-spotlight", globeMode) ? (
        <ConvergenceSpotlightOverlay
          en={labelLanguage === "en"}
          globeRef={globeRef}
          onFocus={(lat, lng) => flyTo(lat, lng, 0.62, 900)}
        />
      ) : null}
      {/* 고정 핀(Pin) — 인프라·신호 점을 누르면 카메라 고정, 그 자리에 링+작은 카드. ESC·✕로 해제 */}
      {!landingCovered ? <GlobePinOverlay en={labelLanguage === "en"} globeRef={globeRef} /> : null}
      {/* 물리 신호 속보 감시자 — GPS 재밍 급증·위성 열점·천층 지진·항공기 비상 스쿽. 인프라 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("physical-anomaly-flash", globeMode) ? (
        <PhysicalAnomalyFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 전선 수렴 Flash — 화약고 3개 이상 독립 축 동시 활성 (3축 elevated · 4축+ critical · 6시간 쿨다운). 분쟁 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("theater-convergence-flash", globeMode) ? (
        <TheaterConvergenceFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 여행경보 긴급 배너(철수·대피·Level 4, 1건·localStorage 기억)와 A4 문서 창 호스트 */}
      {!landingCovered && isModeSurfaceVisible("travel-advisory-beacon", globeMode) ? <TravelAdvisoryBeacon lang={labelLanguage} enabled /> : null}
      {/* 유럽 전력 도매가 급등·BGP 프리픽스 급락 번쩍 감시자 — 첫 스냅샷은 기준선으로만 쓴다. 인프라 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("grid-bgp-flash", globeMode) ? (
        <GridBgpFlashWatcher enabled={!landingCovered} news={bannerArrivals} />
      ) : null}
      {/* 교차 조건 경보 — 트레이더가 세운 규칙을 폴링마다 판정한다. 마켓 목록은 지구본이 받은 것을 넘긴다. 시장 모드에서만 */}
      {desktopHeavyReady && !mobileFlashBlocked && isModeSurfaceVisible("conditional-alerts", globeMode) ? (
        <ConditionalAlertsWatcher enabled={!landingCovered} markets={bannerMarkets} />
      ) : null}
      {/* 원자재 × 폴리마켓 겹침 차트 창 — 데스크톱·모바일 모두 호스트를 둔다.
          포커스(openCommodityOverlay)가 서기 전에는 null이고 API도 부르지 않는다.
          모바일 증시 탭의 「원자재 × 폴리마켓 상관 차트」 칩이 이 창을 연다. */}
      {deferredHeavyReady ? <CommodityPolymarketChart lang={labelLanguage} /> : null}
      {/*
        왼쪽 독 「예측시장」 칸이 여닫는 시장 보드 — 독 바로 오른쪽(4.5rem: 왼쪽 아이콘 도크 6px + 58px을 가리지 않는 자리)에서
        화면 높이 가운데에 선다. 「오늘 시장이 움직인 사안」·호가창·「선물 · 옵션 · 환율 · 방산주식」·M2·유동성·매크로 데스크를
        한 판에 모았다. 닫혀 있으면 왼쪽 화면에 아무것도 띄우지 않는다(2026-12-19).
      */}
      {landingCurtainActive || isPhoneUi || anyCaseWindowOpen || !marketBoardOpen ? null : (
        <MarketMoversCard
          markets={bannerMarkets}
          news={moverNews}
          lang={labelLanguage}
          onOpenMarket={openDeskMarket}
          onClose={() => setMarketBoardOpen(false)}
          onOpenPolymarket={() => setPolymarketPanelOpen(true)}
          onOpenMacroDesk={(section) => {
            setMarketWindowRequest({ category: "macro", macroSection: section, nonce: Date.now() });
            setPolymarketPanelOpen(true);
          }}
          elevated={polymarketPanelOpen}
        />
      )}
      {/* 왼쪽 사이드 중앙 아래 — 「내 나라 영향」 국가 칩과 GPS 재밍 급증 권역 카드를 왼쪽 아이콘 도크 오른쪽(4.5rem) 기둥에 쌓는다.
          예전에는 left-3(12px)이라 시장 카드가 도크 아이콘 위에 덮였다(2026-12-19 HUD 겹침).
          시장 보드도 같은 4.5rem 자리에 화면 높이 가운데로 서서, 둘이 같이 뜨면 보드 아래쪽이 이 카드들에 덮였다.
          보드를 열어 둔 동안에는 이 기둥을 그리지 않고, 보드를 닫으면 그대로 돌아온다(2026-12-19, 필성 지시). */}
      {landingCurtainActive || isPhoneUi || anyCaseWindowOpen || marketBoardOpen || !isModeSurfaceVisible("country-impact-panel", globeMode) ? null : (
        <div
          data-left-markets-dock
          className={`cv-desktop-only pointer-events-none fixed bottom-[calc(var(--bottom-intel-stack-clearance,3.25rem)+3.5rem)] left-[4.5rem] ${zc("mapControl")} flex max-h-[calc(100dvh-var(--bottom-intel-stack-clearance,3.25rem)-3.5rem-5.5rem)] flex-col items-start gap-2`}
        >
          <CountryImpactPanel
            lang={labelLanguage}
            stacked
            onFocus={(lat, lng, altitude) => unifiedFlyTo(lat, lng, altitude)}
          />
          {/* GPS 재밍 레이어가 켜졌을 때만: 어제 대비 급증한 권역 카드 — 인프라 모드에서만 */}
          {!isEconomyViewer && showGpsInterference && isModeSurfaceVisible("gps-jam-card", globeMode) ? (
            <GpsJamDeltaCard
              lang={labelLanguage}
              status={gpsJamStatus}
              mode={gpsJamMode}
              date={gpsJamDate}
              spaceWeather={gpsJamSpaceWeather}
              surgeZones={gpsJamSurgeZones}
              realtime={gpsJamRealtime}
              onFlyTo={onGpsJamSurgeFly}
              stacked
            />
          ) : null}
        </div>
      )}
      {/*
        모드 3 「트레이더 월」 — 지구본을 불투명한 3단 블랙 트레이딩 월로 덮는다(mode 3, ?mode=trader).
        2026-12-27부터 첫 화면은 4분할 차트월·글로벌 지수·S&P 500 히트맵·속보·FLASH·방송 스위치다.
        옛 11카드 심층 보드는 월 머리의 「심층 보드」를 누를 때만 마운트한다.
        보드가 열려 있는 동안 시장 큰 창이 그 위에 열리면 보드를 잠시 숨긴다(covered).
        지구본이 이미 들고 있는 자료만 넘긴다 — 새 유료 API·AI·번역 호출 0건.
      */}
      {traderBoardOpen ? (
        <Suspense fallback={null}>
          <TraderSituationBoard
            lang={labelLanguage}
            hidden={polymarketPanelOpen}
            active={!polymarketPanelOpen}
            onClose={onTraderBoardCloseStable}
            onSelectMode={applyGlobeModePreset}
            onViewOnGlobe={onTraderBoardViewOnGlobeStable}
            ukmtoIncidents={ukmtoIncidents}
            portWatchByChokeId={portWatchByChokeId}
            energyState={energyAnomalies.state}
            aisVessels={aisVessels}
            secFeed={filingLive.sec}
            dscaFeed={filingLive.dsca}
            newsPool={deskNewsPool}
            stateMediaFeed={newsStreamPayload?.stateMedia ?? EMPTY_LIST}
            marketMacroItems={marketMacroFeed.items}
            markets={bannerMarkets}
            breakingHeroes={traderBreakingHeroes}
            macroFlashItems={marketMacroFeed.flashCandidates}
            moverNews={moverNews}
            onOpenMarket={onTraderBoardOpenMarketStable}
            onOpenSignal={onTraderBoardOpenSignalStable}
            onOpenMarketWindow={onTraderBoardOpenMarketWindowStable}
            compact={isCompactUi}
            liveTv={traderLiveTv.state}
            onLiveTvToggle={traderLiveTv.toggle}
            onLiveTvSelect={traderLiveTv.select}
            liveOfficialChannels={traderLiveTv.liveOfficialChannels}
            liveTvExpanded={traderLiveTv.expanded}
            marketBellEnabled={marketBell.enabled}
            onMarketBellToggle={marketBell.toggle}
          />
        </Suspense>
      ) : null}
      {/* 「2 예측」 모드 — 매트 흑백 지도 + 관련 국가 강조 + 우측 다크 글라스 예측시장 패널.
          지구본이 이미 받아 둔 폴리마켓 공개 목록(`bannerMarkets`)만 넘긴다 — 새 유료 API·AI 호출 0건. */}
      {predictionBoardOpen ? (
        <Suspense fallback={null}>
          <PredictionDesk
            lang={labelLanguage}
            markets={bannerMarkets}
            onClose={onPredictionDeskCloseStable}
            onSelectMode={applyGlobeModePreset}
            compact={isCompactUi}
          />
        </Suspense>
      ) : null}
      {/*
        3키 LIVE 방송 미니 플레이어 — 모드 1·2·3 어디서도 같은 DOM 그대로 재생(끊김·리로드 0).
        모바일은 아예 안 그리고, 확대는 공식 생중계 일정·중앙은행 공식 LIVE에서만 자동으로 켜진다.
        하단 우측 고정 — 모드 3에서 확대돼도 월이 아래를 비워 히어로·S&P 히트맵을 덮지 않는다.
      */}
      <TraderLiveTvHost
        lang={labelLanguage}
        mode={globeMode}
        compact={isCompactUi}
        blocked={traderLiveTv.blocked}
        hidden={predictionBoardOpen}
        state={traderLiveTv.state}
        expanded={traderLiveTv.expanded}
        onToggleExpanded={traderLiveTv.toggleExpanded}
        onToggle={traderLiveTv.toggle}
        onOff={traderLiveTv.off}
      />
      {/* 장 시작·마감 벨 토스트 — 정각에 잠깐 뜨는 짧은 배지(방송 재생 중에는 소리 없이 배지만) */}
      <MarketBellToast lang={labelLanguage} events={marketBell.toastEvents} onDismiss={marketBell.dismissToast} />
      {/* 중·러·이·북 감시 — 왼쪽 독 한 칸·메뉴·폰 더보기에서 여는 꽉 찬 상황판. Esc로 닫는다 */}
      {crinkWatchOpen ? (
        <Suspense fallback={null}>
          <CrinkWatchWindow
            open
            onClose={closeCrinkWatch}
            lang={labelLanguage}
            news={deskNewsPool}
            quakes={crinkQuakes.quakes}
            polymarketMarkets={deskMarketLinks.markets}
            kalshiMarkets={crinkKalshi.markets}
            onFlyTo={(lat, lng, altitude) => {
              setCrinkWatchOpen(false);
              if (isPhoneUi) {
                // 2026-12-21 P0 수정: 폰에서는 지구본 대신 지도 탭의 그 좌표로 실제 전환한다
                setMobileSignalFocus({
                  lat,
                  lng,
                  title: labelLanguage === "en" ? "Situation room location" : "상황실에서 본 위치",
                  subtitle: labelLanguage === "en" ? "From Situation Room" : "상황실",
                });
                setMobileAppTab("map");
                return;
              }
              unifiedFlyTo(lat, lng, altitude ?? 0.6);
            }}
            onShowRange={handleCrinkShowRange}
            onOpenLeadershipPerson={(id) => {
              setCrinkWatchOpen(false);
              openLeadershipPerson(id);
            }}
            onOpenMarkets={() => {
              setCrinkWatchOpen(false);
              if (isPhoneUi) {
                // 2026-12-21 P0 수정: 폰에서는 증시 탭으로 실제 전환한다
                setMobileAppTab("markets");
                return;
              }
              setMarketWindowRequest({ category: "prediction", nonce: Date.now() });
              setPolymarketPanelOpen(true);
            }}
          />
        </Suspense>
      ) : null}
      {/* 조직도·인물동향 — 지구본을 내리지 않고 그 위에 포털로 띄운다. 닫으면 즉시 지구본 */}
      {leadershipOpen ? (
        <Suspense fallback={null}>
          <LeadershipOverlay onClose={closeLeadership} initialLeaderId={leadershipFocusId} />
        </Suspense>
      ) : null}
    </main>
    </LocaleProvider>
  );
}

/**
 * 로딩 막의 진행률은 0.2초마다 바뀐다. 대시보드를 그대로 두면
 * 지구본이 뜨는 동안 그 틱마다 지도·속보 트리 전체가 다시 그려진다.
 */
export const GlobeDashboard = memo(GlobeDashboardView);

