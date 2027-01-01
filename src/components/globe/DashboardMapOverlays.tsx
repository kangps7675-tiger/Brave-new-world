"use client";

import type { Selection } from "@/components/globe/types";
import type { AisVessel } from "@/data/geoTypes";
import type { BasemapMode } from "@/lib/basemapMode";
import type { BottomFeedDossierOrigin } from "@/lib/bottomFeedDossierReturn";
import type { CountryFeature } from "@/data/geoTypes";
import type { DisputeAlert } from "@/lib/disputeAlerts";
import type { EventCallout } from "@/lib/eventCallout";
import type { FeatureCollection } from "geojson";
import type { FirmsFire } from "@/data/geoTypes";
import type { FrictionEpisode } from "@/data/frictionEpisodes";
import type { GateResult } from "@/lib/intelContract";
import type { GlobeDisplayPoint } from "@/components/globe/types";
import type { GlobeModeId } from "@/lib/globeModes";
import type { IntelTheaterFilter } from "@/lib/news/theaterMap";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { LayerPrefs } from "@/lib/layerPrefs";
import type { MapCardDetail } from "@/lib/mapCardDetail";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import type { MenuCoreAlert } from "@/lib/regionFilter";
import type { MilitaryAircraft } from "@/data/geoTypes";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavSelection } from "@/data/navRegions";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { NeptunLiveThreat } from "@/lib/neptun";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsTheater } from "@/lib/news/types";
import type { PirModalityStatus } from "@/lib/intelContract";
import type { PolygonLayerFeature } from "@/components/globe/types";
import type { StackItem } from "@/lib/incidentStack/build";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import type { TransportPath } from "@/data/geoTypes";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { UsCarrier } from "@/data/geoTypes";
import type { ViewerMode } from "@/lib/viewPackages";
import type { Dispatch, MutableRefObject, ReactElement, RefObject, SetStateAction } from "react";
import { ModeSelectorDropdown } from "@/components/globe/ModeSelectorDropdown";
import { ModeTransitionHud } from "@/components/globe/ModeTransitionHud";
import { ObserveScopeMask } from "@/components/globe/ObserveScopeMask";
import { zc } from "@/lib/uiStack";
import { t } from "@/lib/uiStrings";
import { MapAttributionBar } from "@/components/MapAttributionBar";
import { rightRailTop } from "@/lib/rightRailLayout";
import { RIGHT_RAIL_BOTTOM } from "@/lib/rightRailLayout";
import { RIGHT_RAIL_INSET } from "@/lib/rightRailLayout";
import { TacticalLegend } from "@/components/globe/TacticalLegend";
import { MapZoomControl } from "@/components/MapZoomControl";
import { DeskInboxToggle } from "@/components/globe/DeskInboxToggle";
import { TrackingToggles } from "@/components/globe/TrackingToggles";
import { EventDock } from "@/components/globe/EventDock";
import { LiveuaFlashToast } from "@/components/globe/LiveuaFlashToast";
import { StackItemParchment } from "@/components/globe/StackItemParchment";
import { calloutFromStackItem } from "@/lib/eventCallout";
import { PolymarketMarket } from "@/lib/polymarket/types";
import { MapCardDetailParchment } from "@/components/globe/MapCardDetailParchment";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { MajorOobDrawer } from "@/components/globe/MajorOobDrawer";
import { GlobeResetPill } from "@/components/globe/GlobeResetPill";
import { IntelSourceDrill } from "@/components/globe/IntelSourceDrill";
import { GeopoliticsMapChrome } from "@/components/globe/GeopoliticsChrome";
import { HoverCardLayer } from "@/components/globe/HoverCardLayer";
import { IntelCompactBar } from "@/components/BottomIntelStack";
import { newsTheaterFromCoords } from "@/lib/news/theaterMap";
import { HudHideToggle } from "@/components/globe/HudHideToggle";
import { toggleHudHidden } from "@/lib/hudHide";
import dynamic from "next/dynamic";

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

/** 심층 보고 사이드바는 처음 열 때만 청크를 받는다 — 지구본 첫 화면 무게를 늘리지 않는다 */
const DeepReportSidebar = dynamic(
  () => import("@/components/globe/DeepReportSidebar").then((m) => m.DeepReportSidebar),
  { ssr: false },
);

type Props = {
  isPhoneUi: boolean;
  labelLanguage: LabelLanguage;
  draftPrefs: LayerPrefs;
  applyGlobeModePreset: (modeId: GlobeModeId) => void;
  basemapMode: BasemapMode;
  handleBasemapModeChange: (mode: BasemapMode) => void;
  isCompactUi: boolean;
  traderBoardOpen: boolean;
  predictionBoardOpen: boolean;
  globeMode: GlobeModeId;
  incidentSpace: { title: string; kicker: string; ceilingAltitude: number; returnTo: { lat: number; lng: number; altitude: number; }; } | null;
  exitToMapRef: MutableRefObject<() => void>;
  hubFocusMode: "network" | "ally" | "claim" | "arms" | "regime" | "westpac-pulse" | "disputes" | null;
  activeFrictionEpisode: FrictionEpisode | null;
  exitHistoryImmersion: () => void;
  layerPrefs: LayerPrefs;
  showDisguisedVessels: boolean;
  gfwDarkFleetAvailable: boolean;
  setShowSourcesPanel: Dispatch<SetStateAction<boolean>>;
  isObserveIntelView: boolean;
  deskOpenId: string | null;
  deskInboxStacked: boolean;
  deskInboxShown: boolean;
  landingCovered: boolean;
  osintCounts: Partial<Record<string, number>>;
  togglePref: <K extends keyof LayerPrefs>(key: K, value: LayerPrefs[K]) => void;
  tacticalLegendOpen: boolean;
  setTacticalLegendOpen: Dispatch<SetStateAction<boolean>>;
  globeRef: RefObject<MapGlobeMethods>;
  deskInboxToggleShown: boolean;
  deskItems: StackItem[];
  deskFreshCount: number;
  bottomFeedDossierOriginRef: MutableRefObject<BottomFeedDossierOrigin | null>;
  deskInboxDismissedRef: MutableRefObject<boolean>;
  setStackParchmentId: Dispatch<SetStateAction<string | null>>;
  setFrontParchmentIndex: Dispatch<SetStateAction<number | null>>;
  setDeskInboxOpen: Dispatch<SetStateAction<boolean>>;
  breaking: { enabled: boolean; setEnabled: (next: boolean) => void; toast: EventCallout | null; dismissToast: () => void; };
  incidentStackItems: StackItem[];
  liveuaEvents: import("@/lib/liveuamap/types").LiveuamapEvent[];
  deskNewsPool: NewsStreamItem[];
  unifiedFlyTo: (lat: number, lng: number, altitude?: number, durationMs?: number, camera?: import("@/lib/globeCamera").FlyCameraOpts) => void;
  handleAisSymbolSelect: (vessel: AisVessel) => void;
  selectDeskItem: (id: string) => void;
  mobileFlashBlocked: boolean;
  strikeParchmentId: string | null;
  strikeStackItems: StackItem[];
  setStrikeParchmentId: Dispatch<SetStateAction<string | null>>;
  openEventCallout: (c: EventCallout) => void;
  offerGlobeResetAfterClose: () => void;
  setPredictFocusId: Dispatch<SetStateAction<string | null>>;
  setDockOpenRequest: Dispatch<SetStateAction<{ id: string; nonce: number; } | null>>;
  mapCardDetail: MapCardDetail | null;
  setMapCardDetail: Dispatch<SetStateAction<MapCardDetail | null>>;
  deskFlyToCoordsStable: (lat: number, lng: number) => void;
  deskStackBox: import("@/lib/rightRailLayout").InboxStackBox | undefined;
  deskFeedLoading: boolean;
  openBriefingSignup: () => void;
  liveDeskShipIds: Set<string>;
  deskMarketLinks: import("@/components/globe/polymarket/usePolymarketNewsLinks").PolymarketNewsLinks;
  openDeskMarket: (marketId: string) => void;
  deskBackToInboxStable: () => void;
  deskCloseStable: () => void;
  aisVessels: AisVessel[];
  firmsFires: FirmsFire[];
  navareaFeatures: NavareaFeaturePoint[];
  viewportCountries: CountryFeature[];
  milAircraft: MilitaryAircraft[];
  telegramAlerts: TelegramAlert[];
  liveuaControlGeoJson: FeatureCollection<import("/home/claude/brave-new-world/node_modules/@types/geojson/index").Geometry, import("/home/claude/brave-new-world/node_modules/@types/geojson/index").GeoJsonProperties> | null;
  dossierGoToLocationStable: (item: StackItem) => void;
  deskOpenOriginalStable: (it: StackItem) => void;
  oobDrawerData: { site: import("@/data/majorMilitaryOob").MajorOobSite; node: import("@/data/majorMilitaryOob").MajorOobNode; flagshipLinks: import("@/lib/majorOobFlagshipLinks").MajorOobFlagshipLink[]; activity: import("@/lib/majorOobActivity").OobActivityMatch[]; observations: import("@/lib/exerciseConvergenceWatch").ConvergenceObservation[]; } | null;
  handleOobNodeSelect: (nodeId: string) => void;
  flyToOobCommand: (nodeId: string, assetId?: string) => void;
  setOobSelection: Dispatch<SetStateAction<{ siteId: string; nodeId: string; } | null>>;
  briefingSignupOpen: boolean;
  setBriefingSignupOpen: Dispatch<SetStateAction<boolean>>;
  showGlobeReset: boolean;
  resetGlobeView: () => void;
  deepReportOpen: boolean;
  setDeepReportOpen: Dispatch<SetStateAction<boolean>>;
  intelDrillGate: GateResult | null;
  intelDrillPirStatuses: PirModalityStatus[];
  closeIntelDrill: () => void;
  isEconomyViewer: boolean;
  regionNavSelection: NavSelection | null;
  selected: Selection | null;
  intelSheetOpen: boolean;
  showLeftPanel: boolean;
  theaterFocusConfig: import("@/lib/theaterFocus").TheaterFocusConfig | null;
  flyToTheaterDetailStable: () => void;
  ukraineFrontLegendEngaged: boolean;
  showUkraineControl: boolean;
  ukraineControlDate: string | null;
  viinaDisplay: import("@/lib/viinaLod").ViinaPolygonLayers;
  showAnyDisputeOverlay: boolean;
  showDisputeLegendPanel: boolean;
  isUkraineTheaterFocus: boolean;
  onCloseDisputeLegendStable: () => void;
  onReopenDisputeLegendStable: () => void;
  telegramMiniPanelVisible: false;
  telegramLive: boolean;
  telegramStatus: "idle" | "loading" | "ok" | "error" | "stub" | "waiting";
  telegramNeedsAuth: boolean;
  telegramSessionExists: boolean;
  telegramEmbedMode: boolean;
  closeTelegramOsintLayer: () => void;
  handleTelegramFlyToPlace: (place: { lat: number; lng: number; label: string; }) => void;
  feedDrawerActive: boolean;
  bottomAlertPanel: import("@/lib/localOverlayPolicy").BottomAlertPanel;
  gdeltMenuCoreAlerts: MenuCoreAlert[];
  gdeltLoading: boolean;
  gdeltError: string | null;
  handleGdeltAlertSelect: (alert: MenuCoreAlert) => void;
  onCloseGdeltPanelStable: () => void;
  localDisputeAlerts: DisputeAlert[];
  isLoading: boolean;
  loadError: string | null;
  handleAlertSelectStable: (alert: DisputeAlert) => void;
  onCloseLocalPanelStable: () => void;
  showGdeltWar: boolean;
  showGdeltDiplomatic: boolean;
  showGdeltProtests: boolean;
  showUsCarriers: boolean;
  usCarriers: UsCarrier[];
  onCarrierHoverEndStable: () => void;
  showLayerHoverInfo: boolean;
  hoveredChokepointStress: { title: string; stress: import("@/lib/logisticsStress").ChokepointStress; } | null;
  showLogisticsStress: boolean;
  hoveredCarrier: UsCarrier | null;
  hoveredMilAircraft: MilitaryAircraft | null;
  civAircraft: MilitaryAircraft[];
  hoveredNeptunThreat: NeptunLiveThreat | null;
  hoveredPoint: GlobeDisplayPoint | null;
  hoveredPolygon: PolygonLayerFeature | null;
  hoveredPath: TransportPath | null;
  gpsJamDate: string | null;
  gpsJamSpaceWeather: import("@/lib/spaceWeather").GpsJamContext | null;
  ukmtoIncidents: UkmtoIncidentPoint[];
  launchHazardZones: import("@/lib/launchHazardZones").LaunchHazardZone[];
  displayMilitaryExercises: MilitaryExercise[];
  disputeFromPath: (path: TransportPath) => import("@/data/geoTypes").DisputeArea | undefined;
  disputeOverviews: Map<string, import("@/data/geoTypes").DisputeOverview>;
  viewerMode: ViewerMode;
  filterCenter: { lat: number; lng: number; };
  intelBackdropProbe: { center: { lat: number; lng: number; }; altitude: number; globeRef: RefObject<MapGlobeMethods>; };
  openCurrentLocationNews: () => void;
  intelOpenSheetStable: (theater: IntelTheaterFilter | undefined) => void;
  intelFlyToTheaterStable: (theater: NewsTheater) => void;
  intelEnableLayerStable: (layerKey: string) => void;
  intelFlyToCoordsStable: (lat: number, lng: number) => void;
  isMobileFeedViewport: boolean;
  mobileEventFeedNode: ReactElement | null;
  hudHidden: boolean;
  setHudHidden: Dispatch<SetStateAction<boolean>>;
};

/** 지도 섹션 위에 얹는 단추·패널·창 — GlobeDashboard에서 옮겼다(동작 동일). */
export function DashboardMapOverlays({
  isPhoneUi,
  labelLanguage,
  draftPrefs,
  applyGlobeModePreset,
  basemapMode,
  handleBasemapModeChange,
  isCompactUi,
  traderBoardOpen,
  predictionBoardOpen,
  globeMode,
  incidentSpace,
  exitToMapRef,
  hubFocusMode,
  activeFrictionEpisode,
  exitHistoryImmersion,
  layerPrefs,
  showDisguisedVessels,
  gfwDarkFleetAvailable,
  setShowSourcesPanel,
  isObserveIntelView,
  deskOpenId,
  deskInboxStacked,
  deskInboxShown,
  landingCovered,
  osintCounts,
  togglePref,
  tacticalLegendOpen,
  setTacticalLegendOpen,
  globeRef,
  deskInboxToggleShown,
  deskItems,
  deskFreshCount,
  bottomFeedDossierOriginRef,
  deskInboxDismissedRef,
  setStackParchmentId,
  setFrontParchmentIndex,
  setDeskInboxOpen,
  breaking,
  incidentStackItems,
  liveuaEvents,
  deskNewsPool,
  unifiedFlyTo,
  handleAisSymbolSelect,
  selectDeskItem,
  mobileFlashBlocked,
  strikeParchmentId,
  strikeStackItems,
  setStrikeParchmentId,
  openEventCallout,
  offerGlobeResetAfterClose,
  setPredictFocusId,
  setDockOpenRequest,
  mapCardDetail,
  setMapCardDetail,
  deskFlyToCoordsStable,
  deskStackBox,
  deskFeedLoading,
  openBriefingSignup,
  liveDeskShipIds,
  deskMarketLinks,
  openDeskMarket,
  deskBackToInboxStable,
  deskCloseStable,
  aisVessels,
  firmsFires,
  navareaFeatures,
  viewportCountries,
  milAircraft,
  telegramAlerts,
  liveuaControlGeoJson,
  dossierGoToLocationStable,
  deskOpenOriginalStable,
  oobDrawerData,
  handleOobNodeSelect,
  flyToOobCommand,
  setOobSelection,
  briefingSignupOpen,
  setBriefingSignupOpen,
  showGlobeReset,
  resetGlobeView,
  deepReportOpen,
  setDeepReportOpen,
  intelDrillGate,
  intelDrillPirStatuses,
  closeIntelDrill,
  isEconomyViewer,
  regionNavSelection,
  selected,
  intelSheetOpen,
  showLeftPanel,
  theaterFocusConfig,
  flyToTheaterDetailStable,
  ukraineFrontLegendEngaged,
  showUkraineControl,
  ukraineControlDate,
  viinaDisplay,
  showAnyDisputeOverlay,
  showDisputeLegendPanel,
  isUkraineTheaterFocus,
  onCloseDisputeLegendStable,
  onReopenDisputeLegendStable,
  telegramMiniPanelVisible,
  telegramLive,
  telegramStatus,
  telegramNeedsAuth,
  telegramSessionExists,
  telegramEmbedMode,
  closeTelegramOsintLayer,
  handleTelegramFlyToPlace,
  feedDrawerActive,
  bottomAlertPanel,
  gdeltMenuCoreAlerts,
  gdeltLoading,
  gdeltError,
  handleGdeltAlertSelect,
  onCloseGdeltPanelStable,
  localDisputeAlerts,
  isLoading,
  loadError,
  handleAlertSelectStable,
  onCloseLocalPanelStable,
  showGdeltWar,
  showGdeltDiplomatic,
  showGdeltProtests,
  showUsCarriers,
  usCarriers,
  onCarrierHoverEndStable,
  showLayerHoverInfo,
  hoveredChokepointStress,
  showLogisticsStress,
  hoveredCarrier,
  hoveredMilAircraft,
  civAircraft,
  hoveredNeptunThreat,
  hoveredPoint,
  hoveredPolygon,
  hoveredPath,
  gpsJamDate,
  gpsJamSpaceWeather,
  ukmtoIncidents,
  launchHazardZones,
  displayMilitaryExercises,
  disputeFromPath,
  disputeOverviews,
  viewerMode,
  filterCenter,
  intelBackdropProbe,
  openCurrentLocationNews,
  intelOpenSheetStable,
  intelFlyToTheaterStable,
  intelEnableLayerStable,
  intelFlyToCoordsStable,
  isMobileFeedViewport,
  mobileEventFeedNode,
  hudHidden,
  setHudHidden,
}: Props) {
  return (
    <>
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

        {/* 모드 전환 1.3초 HUD — 상단 중앙 다크 글라스 한 줄, 클릭을 막지 않는다(pointer-events: none) */}
        <ModeTransitionHud mode={globeMode} lang={labelLanguage} />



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
                collapsedByDefault={globeMode === "observe"}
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
      
    </>
  );
}
