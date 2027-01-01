"use client";

import { LAB_UI } from "@/lib/labFlag";
import { LegalDisclaimerFooter } from "@/components/LegalDisclaimerFooter";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { importWithChunkRetry } from "@/lib/importWithChunkRetry";
import { NewsTrustTierPanel } from "@/components/NewsTrustTierPanel";
import { useMobileFlashBlocked } from "@/hooks/useMobileFlashBlocked";
import { EventChoreographyOverlay } from "@/components/globe/choreography/EventChoreographyOverlay";
import { LiveStreamPulse } from "@/components/globe/realtime/LiveStreamPulse";
import type { GpsJamContext } from "@/lib/spaceWeather";

/* ══ 지연 로드 오버레이 (P-perf) ═══════════════════════════════════════
 *
 * 아래는 전부 **닫힌 상태가 기본**인 모달·패널이다. 그런데 정적 import라
 * 대시보드 청크(1.9MB)에 통째로 들어가 있었다 — 사용자가 한 번도 열지
 * 않아도 지도 진입 시 파싱 비용을 낸다.
 *
 * `next/dynamic`으로 빼면 실제로 열 때만 청크를 받는다.
 * 합계 약 2,600줄 + 각자의 의존성이 초기 경로에서 빠진다.
 *
 * ssr:false — 전부 클라이언트 전용 오버레이이고 SEO 대상이 아니다.
 * loading 없음 — 모달이라 잠깐의 빈 화면이 자연스럽고, 스피너를 넣으면
 * 오히려 깜빡임이 생긴다.
 *
 * ⚠️ 주의: dynamic 컴포넌트는 **렌더되는 순간 청크를 받는다.**
 * 내부에서 `if (!open) return null` 하는 컴포넌트를 그냥 dynamic으로
 * 바꾸면 항상 렌더되므로 효과가 0이다. 그래서 아래 JSX에서는 open 조건을
 * **부모로 끌어올려** 삼항으로 감쌌다. 이 구조를 되돌리지 말 것.
 */
const FeatureGuidePanel = dynamic(
  importWithChunkRetry(() =>
    import("@/components/FeatureGuidePanel").then((m) => m.FeatureGuidePanel),
  ),
  { ssr: false },
);
const ControlsGuidePanel = dynamic(
  importWithChunkRetry(() =>
    import("@/components/ControlsGuidePanel").then((m) => m.ControlsGuidePanel),
  ),
  { ssr: false },
);
const MethodologySourcesPanel = dynamic(
  importWithChunkRetry(() =>
    import("@/components/MethodologySourcesPanel").then(
      (m) => m.MethodologySourcesPanel,
    ),
  ),
  { ssr: false },
);
const DataSourceParchmentOverlay = dynamic(
  importWithChunkRetry(() =>
    import("@/components/DataSourceParchmentOverlay").then(
      (m) => m.DataSourceParchmentOverlay,
    ),
  ),
  { ssr: false },
);
const AskLayersOverlay = dynamic(
  importWithChunkRetry(() =>
    import("@/components/AskLayersOverlay").then((m) => m.AskLayersOverlay),
  ),
  { ssr: false },
);
const ModePickerOverlay = dynamic(
  importWithChunkRetry(() =>
    import("@/components/ModePickerOverlay").then((m) => m.ModePickerOverlay),
  ),
  { ssr: false },
);
const TopWatchPanel = dynamic(
  importWithChunkRetry(() =>
    import("@/components/TopWatchPanel").then((m) => m.TopWatchPanel),
  ),
  { ssr: false },
);
import { TrustBadgeChip } from "@/components/TrustBadgeChip";
import { SourcesLinkButton, ParchmentLinkButton } from "@/components/MethodologySourcesPanel";
import { SitrepLog } from "@/components/SitrepLog";
import { MobileAlertFeed } from "@/components/MobileAlertFeed";
import { UnifiedAirRaidDropdown } from "@/components/UnifiedAirRaidDropdown";
import { type AskLayersApplyPayload } from "@/components/AskLayersOverlay";
import { EntryGateHost } from "@/components/globe/EntryGateHost";
import { TourSequencer, type TourScene } from "@/components/globe/TourSequencer";
import { ParchmentProTipChip } from "@/components/ParchmentProTipChip";
import { ParchmentLetter } from "@/components/ParchmentLetter";
import {
  ChromeOnboardingCoach,
  type ChromeCoachStep,
} from "@/components/ChromeOnboardingCoach";
import { FirstVisitTour } from "@/components/FirstVisitTour";
import { clearFirstVisitTourDone } from "@/lib/firstVisitTour";
import { LayerTurnOnCoach } from "@/components/LayerTurnOnCoach";
import {
  FrictionOnboardingCoach,
  type FrictionCoachStep,
} from "@/components/FrictionOnboardingCoach";
import { AirRaidOnboardingCoach } from "@/components/AirRaidOnboardingCoach";
import { LayerCapToast } from "@/components/LayerCapToast";
import { LayerCacheStaleBadge } from "@/components/LayerCacheStaleBadge";
import { TimeScrubberBar } from "@/components/TimeScrubberBar";
import { GtiHeroMoment } from "@/components/GtiHeroMoment";
import { SoundUnmuteNudge } from "@/components/SoundUnmuteNudge";
import type { WorldTensionSnapshot } from "@/lib/dailyRanks";
import { PeriodicBriefingParchment } from "@/components/PeriodicBriefingParchment";
import {
  AirRaidBriefingParchment,
  type AirRaidBriefingContent,
} from "@/components/AirRaidBriefingParchment";
import { BreakingFlashParchment } from "@/components/BreakingFlashParchment";
import { useLandingCurtainActive } from "@/lib/landingCurtainState";
import type { BreakingFlashBriefing } from "@/lib/news/breakingFlash";
import type { UxGuideBriefContent } from "@/lib/uxGuideBrief";
import { AirRaidOfferBanner, type AirRaidOffer } from "@/components/AirRaidOfferBanner";
import { AdsbEmergencyBanner } from "@/components/AdsbEmergencyBanner";
import type { AdsbEmergencyOffer } from "@/components/globe/hooks/useAdsbEmergencyAlert";
import { NatoPerimeterAlertChip } from "@/components/NatoPerimeterAlertChip";
import { NatoPerimeterHalfParchment } from "@/components/NatoPerimeterHalfParchment";
import type { NatoPerimeterAlertState } from "@/components/globe/hooks/useNatoPerimeterDroneAlert";
import { EscalationSignalPanel } from "@/components/EscalationSignalPanel";
import type { EscalationOffer } from "@/components/globe/hooks/useEscalationSignals";
import { ExerciseOfferBanner, type ExerciseOffer } from "@/components/ExerciseOfferBanner";
import {
  ExerciseBriefingParchment,
  type ExerciseBriefingContent,
} from "@/components/ExerciseBriefingParchment";
import { ChokepointStressParchment } from "@/components/ChokepointStressParchment";
import type { ChokepointStressBriefing } from "@/lib/chokepointStressBriefing";
import {
  MaritimeAlertOfferBanner,
  type MaritimeAlertOffer,
} from "@/components/MaritimeAlertOfferBanner";
import { TensionSpikeCutOverlay } from "@/components/TensionSpikeCutOverlay";
import type { TensionSpikeSnapshot } from "@/lib/tensionSpikeCut";
import {
  buildOverlayBannerCandidates,
  resolveTopOverlayBanner,
  type OverlayBannerKind,
} from "@/lib/overlayQueue";
import {
  applyOverlayBudget,
  markOverlayDismissed,
  markOverlayShown,
} from "@/lib/overlayBudget";
import { LanguageGateOverlay } from "@/components/LanguageGateOverlay";
import {
  PurposeJobOverlay,
  type PurposeJobId,
} from "@/components/PurposeJobOverlay";
import {
  clearWeeklyRecapFolded,
  markWeeklyRecapFolded,
  type PeriodicBriefing,
} from "@/lib/news/periodicBriefing";
import { recordInterestNews } from "@/lib/interest/recordInterest";
import { zc } from "@/lib/uiStack";
import { SoundMuteControl } from "@/components/SoundMuteControl";
import { AlertSoundPill } from "@/components/globe/AlertSoundPill";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { SHOW_TIME_SCRUBBER } from "@/lib/firstScreenChrome";
import { type AppUpdate } from "@/lib/appUpdates";
import type { EconomyHubChoice } from "@/lib/autoFlyTarget";
import { NewFeedsIranPanel } from "@/components/NewFeedsIranPanel";
import type { TzevaAdomAlert } from "@/lib/tzevaAdom";
import type { NewfeedsAttackPoint } from "@/lib/newfeeds";
import type { NeptunAlerts } from "@/lib/neptun";
import { ServerDonateChip } from "@/components/ServerDonateChip";
import { UsCarrierFixedToggle } from "@/components/UsCarrierFixedToggle";
import { GpsJamFixedToggle } from "@/components/GpsJamFixedToggle";
import { EconomySupplyChainFixedToggle } from "@/components/EconomySupplyChainFixedToggle";
import { FinintTicker } from "@/components/FinintTicker";
import { BRI_TRADE_LINK_COUNT } from "@/lib/briTradePaths";
import { US_DFC_LINK_COUNT } from "@/lib/usDfcSupplyPaths";
import type { EntryGate } from "@/components/globe/types";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { ViewerMode, ViewTheaterChoice } from "@/lib/viewPackages";
import type { TransportPath, UsCarrier } from "@/data/geoTypes";
import type { FrictionEpisode } from "@/data/frictionEpisodes";
import type { AirRaidFocusTarget } from "@/components/TzevaAdomPanel";
import type { AirRaidSirenKind } from "@/lib/airRaidFocus";
import {
  airRaidBriefingLayers,
  applyLayerPatch,
  type LiveBriefingSession,
} from "@/lib/eventBriefingSession";
import type { UkmtoBriefingContent } from "@/lib/ukmtoHatch";
import type { NavareaBriefingContent } from "@/lib/navareaSecurity";
import type { BottomIntelStackHandle } from "@/components/BottomIntelStack";
import type { NeptunStreamStatus } from "@/hooks/useNeptunStream";
import { t } from "@/lib/uiStrings";
import { LineIcon } from "@/components/ui/LineIcon";

type FlyToFn = (
  lat: number,
  lng: number,
  altitude?: number,
  durationMs?: number,
  camera?: { pitch?: number; bearing?: number },
) => void;

type SceneShareSnapshot = {
  mode: ViewerMode;
  lat: number;
  lng: number;
  altitude: number;
  prefs: LayerPrefs;
  asOf?: string | null;
} | null;

type LayerPatch = Parameters<typeof applyLayerPatch>[1];

export type DashboardOverlayHostProps = {
  labelLanguage: LabelLanguage;
  isCompactUi: boolean;
  /** 태블릿 프로파일 — soft-compact 밀도 (1025–1366 등) */
  isTabletUi?: boolean;
  /** 폰 셸(MobileHomeView) — 지도 FAB·compact 크롬 스킵, 게이트·모달만 유지 */
  isPhoneUi?: boolean;
  isEconomyViewer: boolean;
  viewerMode: ViewerMode;
  intelSheetOpen: boolean;
  showLeftPanel: boolean;
  /** 레이어 ON 코치용 — 현재 prefs 스냅샷 */
  layerPrefs: LayerPrefs;
  showIntroHint: boolean;
  showUkraineControl: boolean;
  chromeCoachStep: ChromeCoachStep | null;
  showModePicker: boolean;
  entryGate: EntryGate;
  showUsCarriers: boolean;
  usCarriers: UsCarrier[];
  deployedCarrierCount: number;
  showGpsInterference: boolean;
  gpsJamStatus: "idle" | "loading" | "ok" | "error";
  gpsJamCellCount: number;
  gpsJamDate: string | null;
  /** NOAA SWPC Kp · G 등급 — GPS 재밍 토글 툴팁의 오탐 주의 한 줄 */
  gpsJamSpaceWeather?: GpsJamContext | null;
  showUsDfcSupplyChain: boolean;
  showBriTradeConnectivity: boolean;
  usDfcSupplyPaths: TransportPath[];
  briTradePaths: TransportPath[];
  issueUiPausedForLamp: boolean;
  /** 우측 서랍장(슬롯 C)이 공습경보를 맡을 때 상단 드롭다운은 숨긴다 */
  feedDrawerActive?: boolean;
  showNeptun: boolean;
  neptunAlertCount: number;
  showTzevaAdom: boolean;
  showNewfeedsIranAttacks: boolean;
  neptunAlerts: NeptunAlerts | null;
  neptunLive: boolean;
  neptunStatus: NeptunStreamStatus;
  neptunError: string | null;
  tzevaAdomActive: TzevaAdomAlert[];
  tzevaAdomHistory: TzevaAdomAlert[];
  tzevaAdomLive: boolean;
  tzevaAdomStatus: "idle" | "loading" | "ok" | "error" | "stub" | "geo-blocked";
  tzevaAdomGeoRestricted: boolean;
  tzevaAdomError: string | null;
  newfeedsAttacks: NewfeedsAttackPoint[];
  newfeedsThreatLabel: string | null;
  newfeedsLive: boolean;
  newfeedsStatus: "idle" | "loading" | "ok" | "error";
  newfeedsError: string | null;
  tourScenes: TourScene[];
  showFeatureGuide: boolean;
  showControlsGuide: boolean;
  askLayersOpen: boolean;
  showTrustPanel: boolean;
  showSourcesPanel: boolean;
  showDataSourceParchment: boolean;
  showMobileAlertFeed: boolean;
  liveBriefingSession: LiveBriefingSession | null;
  whatsNewUpdate: AppUpdate | null;
  periodicBriefing: PeriodicBriefing | null;
  weeklyExpanded: boolean;
  tourActive: boolean;
  modePickerInitialMode: ViewerMode | null;
  viewTheater: ViewTheaterChoice;
  viewEconomyHub: EconomyHubChoice;
  modePickerLockMode: boolean;
  showFirstVisitTour: boolean;
  /** 관측창(인텔) — 하단은 슬림 LIVE|24h|72h 알약 중심으로 두고 상태줄은 펼침 안으로 (2026-12-27 시안) */
  observeMinimal?: boolean;
  hubBriefOpen: boolean;
  frictionEpisodeBrief: FrictionEpisode | null;
  frictionCoachStep: FrictionCoachStep | null;
  showAirRaidCoach: boolean;
  watchFocusLine: string | null;
  calendarDayKey: string;
  weeklyRecap: PeriodicBriefing | null;
  weeklyRecapCollapsed: boolean;
  showLanguageGate: boolean;
  showPurposeJobGate: boolean;
  purposeJobAllowDismiss?: boolean;
  showDailyRankPanel: boolean;
  airRaidOffer: AirRaidOffer | null;
  airRaidBriefing: AirRaidBriefingContent | null;
  /** 레이어 패널 첫 오픈 UX 안내 양피지 */
  uxGuideBrief: UxGuideBriefContent | null;
  onDismissUxGuideBrief: () => void;
  /** 귀중한 속보 타전 양피지 */
  breakingFlash: BreakingFlashBriefing | null;
  onDismissBreakingFlash: () => void;
  onBreakingFlashGoToLocation?: () => void;
  /** 국책투자 양피지의 대표 거점 이동 — 지정한 실존 거점 좌표로 바로 날아간다 */
  onBreakingFlashGoToPoint?: (lat: number, lng: number) => void;
  breakingFlashGrade?: import("@/lib/intelContract/types").DisplayGrade;
  onBreakingFlashDrill?: () => void;
  adsbEmergencyOffer: AdsbEmergencyOffer | null;
  /** 지정학/지경학/항적(MapLibre) 모드에서만 전달 — 관측 모드에선 자동 fly라 불필요 */
  onGoToObserveFromAdsbEmergency?: () => void;
  /** NATO 동부 접경 UAV 1차 칩 / 2차 반쪽 양피지 */
  natoPerimeterAlert: NatoPerimeterAlertState;
  /** 확전 신호 — 임계선을 넘은 사건 보도 (useEscalationSignals) */
  escalationOffer: EscalationOffer | null;
  onDismissEscalationOffer: () => void;
  escalationDisplayGrade?: import("@/lib/intelContract/types").DisplayGrade;
  onEscalationDrill?: () => void;
  exerciseOffer: ExerciseOffer | null;
  exerciseBriefing: ExerciseBriefingContent | null;
  /** 병목 통항/스트레스 양피지 — 선물 그래프 슬롯 포함 */
  chokepointStressBriefing: ChokepointStressBriefing | null;
  chokepointStressGrade?: import("@/lib/intelContract/types").DisplayGrade;
  onChokepointStressDrill?: () => void;
  onChokepointOpenObserve?: () => void;
  /** 양피지 "위치 보기" 보조 CTA — 누를 때만 실행 (자동 fly 없음) */
  onExerciseFlyTo: () => void;
  onChokepointStressFlyTo: () => void;
  maritimeOffer: MaritimeAlertOffer | null;
  /** 대만 해협 긴장 컷 — 오버레이 큐 tensionCut */
  tensionSpike: TensionSpikeSnapshot | null;
  /** 첫 90초 GTI 히어로 (gti 단계만) */
  gtiHeroSnapshot: WorldTensionSnapshot | null;
  gtiHeroVisible: boolean;
  /**
   * 지구본 위 레이어 칩 다섯 — 시간 막대 바로 위, 화면 아래 가운데.
   * 레이어 서랍을 열지 않고 보면서 켜고 끄는 것만 꽂는다(GlobeDashboard가 만든다).
   */
  externalLayerChips?: ReactNode;
  /** 지구본 아래 실시간 수신 띠 — 칩 줄 바로 위에 앉는다 */
  liveTelemetry?: ReactNode;
  /** 일별 랭크 시간 스크럽 */
  timeScrubber?: {
    asOf: string;
    today: string;
    availableDates: string[];
    onChange: (date: string) => void;
    onGoToday: () => void;
  } | null;
  /** 첫 90초 종료 후 소리 언뮤트 유도 */
  soundUnmuteReady: boolean;
  ukmtoBriefing: UkmtoBriefingContent | null;
  navareaBriefing: NavareaBriefingContent | null;
  globeRef: RefObject<MapGlobeMethods | null>;
  intelStackRef: RefObject<BottomIntelStackHandle | null>;
  onCloseLeftPanel: () => void;
  onToggleLeftPanel: () => void;
  /** 레이어 패널을 반드시 연 상태(토글 아님) */
  onOpenLeftPanel: () => void;
  onSetShowUsCarriers: (v: boolean) => void;
  onSetShowGpsInterference: (v: boolean) => void;
  onSetShowUsDfcSupplyChain: (v: boolean) => void;
  onSetShowBriTradeConnectivity: (v: boolean) => void;
  onSetShowTrustPanel: (v: boolean) => void;
  onSetShowSourcesPanel: (v: boolean) => void;
  onSetShowDataSourceParchment: (v: boolean) => void;
  onSetShowFeatureGuide: (v: boolean) => void;
  onSetShowControlsGuide: (v: boolean) => void;
  onSetAskLayersOpen: (v: boolean) => void;
  onSetShowMobileAlertFeed: Dispatch<SetStateAction<boolean>>;
  onMaybeOfferAirRaidCoach: () => void;
  onAirRaidFocus: (
    target: AirRaidFocusTarget,
    kind: AirRaidSirenKind,
    options?: { deferSirenUntilArrive?: boolean; skipSiren?: boolean },
  ) => void;
  onAskLayersApply: (payload: AskLayersApplyPayload) => void;
  onSetShowFirstVisitTour: (v: boolean) => void;
  onSetTourActive: (v: boolean) => void;
  getSceneForShare: () => SceneShareSnapshot;
  onSetShowCityLabels: (v: boolean) => void;
  onEndLiveBriefing: () => void;
  flyTo: FlyToFn;
  onSetWhatsNewUpdate: (v: AppUpdate | null) => void;
  onLabelLanguageChange: (lang: LabelLanguage) => void;
  onConfirmLabelLanguage: (lang: LabelLanguage) => void;
  onConfirmPurposeJob: (job: PurposeJobId) => void;
  onDismissPurposeJob: () => void;
  onLangChoiceConfirmed: () => void;
  onSetEntryGate: (gate: EntryGate) => void;
  onDomainSelect: (mode: ViewerMode, ultraLite: boolean) => void;
  onModeApply: (
    mode: ViewerMode,
    theater: ViewTheaterChoice,
    economyHub?: EconomyHubChoice,
  ) => void;
  onCustomLayerApply: () => void;
  onModePickerCancel: () => void;
  onSetChromeCoachStep: (step: ChromeCoachStep | null) => void;
  onSetIntelSheetOpen: (v: boolean) => void;
  onFrictionCoachStepChange: (next: FrictionCoachStep | null) => void;
  onSetShowAirRaidCoach: (v: boolean) => void;
  onSetWeeklyRecapCollapsed: (v: boolean) => void;
  onToggleDailyRankPanel: (next: boolean) => void;
  onDismissAirRaidOffer: () => void;
  onDismissAdsbEmergencyOffer: () => void;
  onDismissNatoPerimeterAlert: () => void;
  onDismissExerciseOffer: () => void;
  onSetExerciseBriefing: (v: ExerciseBriefingContent | null) => void;
  onSetChokepointStressBriefing: (v: ChokepointStressBriefing | null) => void;
  onAcceptMaritimeOffer: () => void;
  onDismissMaritimeOffer: () => void;
  onDismissTensionSpike: () => void;
  onTensionSpikeJump: (destination: import("@/lib/tensionSpikeCut").TensionCutDestination) => void;
  onCloseUkmtoBriefing: () => void;
  onCloseNavareaBriefing: () => void;
  onReleaseAirRaidAutoBusy: () => void;
  onBeginLiveBriefing: (
    kind: LiveBriefingSession["kind"],
    patch: LayerPatch,
    placeLabel: string,
  ) => void;
  onSetAirRaidBriefing: (v: AirRaidBriefingContent | null) => void;
};

export const DashboardOverlayHost = memo(function DashboardOverlayHost(props: DashboardOverlayHostProps) {
  const landingCurtainActive = useLandingCurtainActive();
  /** 모바일에서는 신속속보 Flash 양피지·배너를 띄우지 않는다(2026-12-21) */
  const mobileFlashBlocked = useMobileFlashBlocked();
  const {
    labelLanguage,
    isCompactUi,
    isTabletUi = false,
    isPhoneUi = false,
    isEconomyViewer,
    viewerMode,
    intelSheetOpen,
    showLeftPanel,
    layerPrefs,
    showIntroHint,
    showUkraineControl,
    chromeCoachStep,
    showModePicker,
    entryGate,
    showUsCarriers,
    usCarriers,
    deployedCarrierCount,
    showGpsInterference,
    gpsJamStatus,
    gpsJamCellCount,
    gpsJamDate,
    gpsJamSpaceWeather = null,
    showUsDfcSupplyChain,
    showBriTradeConnectivity,
    usDfcSupplyPaths,
    briTradePaths,
    issueUiPausedForLamp,
    feedDrawerActive = false,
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
    tourScenes,
    showFeatureGuide,
    showControlsGuide,
    askLayersOpen,
    showTrustPanel,
    showSourcesPanel,
    showDataSourceParchment,
    showMobileAlertFeed,
    liveBriefingSession,
    whatsNewUpdate,
    periodicBriefing,
    weeklyExpanded,
    tourActive,
    modePickerInitialMode,
    viewTheater,
    viewEconomyHub,
    modePickerLockMode,
    showFirstVisitTour,
    observeMinimal = false,
    hubBriefOpen,
    frictionEpisodeBrief,
    frictionCoachStep,
    showAirRaidCoach,
    watchFocusLine,
    weeklyRecap,
    weeklyRecapCollapsed,
    showLanguageGate,
    showPurposeJobGate,
    purposeJobAllowDismiss = false,
    showDailyRankPanel,
    airRaidOffer,
    airRaidBriefing,
    uxGuideBrief,
    onDismissUxGuideBrief,
    breakingFlash,
    onDismissBreakingFlash,
    onBreakingFlashGoToLocation,
    onBreakingFlashGoToPoint,
    breakingFlashGrade,
    onBreakingFlashDrill,
    adsbEmergencyOffer,
    onGoToObserveFromAdsbEmergency,
    natoPerimeterAlert,
    onDismissNatoPerimeterAlert,
    escalationOffer,
    onDismissEscalationOffer,
    escalationDisplayGrade,
    onEscalationDrill,
    exerciseOffer,
    exerciseBriefing,
    chokepointStressBriefing,
    chokepointStressGrade,
    onChokepointStressDrill,
    onChokepointOpenObserve,
    onExerciseFlyTo,
    onChokepointStressFlyTo,
    maritimeOffer,
    tensionSpike,
    gtiHeroSnapshot,
    gtiHeroVisible,
    externalLayerChips,
    liveTelemetry,
    timeScrubber = null,
    soundUnmuteReady,
    ukmtoBriefing,
    navareaBriefing,
    globeRef,
    intelStackRef,
    onCloseLeftPanel,
    onOpenLeftPanel,
    onSetShowUsCarriers,
    onSetShowGpsInterference,
    onSetShowUsDfcSupplyChain,
    onSetShowBriTradeConnectivity,
    onSetShowTrustPanel,
    onSetShowSourcesPanel,
    onSetShowDataSourceParchment,
    onSetShowFeatureGuide,
    onSetShowControlsGuide,
    onSetAskLayersOpen,
    onSetShowMobileAlertFeed,
    onMaybeOfferAirRaidCoach,
    onAirRaidFocus,
    onAskLayersApply,
    onSetShowFirstVisitTour,
    onSetTourActive,
    onEndLiveBriefing,
    onSetWhatsNewUpdate,
    onLabelLanguageChange,
    onConfirmLabelLanguage,
    onConfirmPurposeJob,
    onDismissPurposeJob,
    onLangChoiceConfirmed,
    onSetEntryGate,
    onDomainSelect,
    onModeApply,
    onCustomLayerApply,
    onModePickerCancel,
    onSetChromeCoachStep,
    onSetIntelSheetOpen,
    onFrictionCoachStepChange,
    onSetShowAirRaidCoach,
    onSetWeeklyRecapCollapsed,
    onDismissAirRaidOffer,
    onDismissAdsbEmergencyOffer,
    onDismissExerciseOffer,
    onSetExerciseBriefing,
    onSetChokepointStressBriefing,
    onAcceptMaritimeOffer,
    onDismissMaritimeOffer,
    onDismissTensionSpike,
    onTensionSpikeJump,
    onCloseUkmtoBriefing,
    onCloseNavareaBriefing,
    onReleaseAirRaidAutoBusy,
    onBeginLiveBriefing,
    onSetAirRaidBriefing,
  } = props;

  const [navToolsEl, setNavToolsEl] = useState<HTMLElement | null>(null);
  const [leftRailSlotEl, setLeftRailSlotEl] = useState<HTMLElement | null>(null);
  const [watchFocusDismissed, setWatchFocusDismissed] = useState(false);
  /** 레이어 켬 코치 — 컴포넌트 안에서 열리므로 큐에 알려 준다 */
  const [layerCoachActive, setLayerCoachActive] = useState(false);
  /**
   * 하단 기둥 펼침 — 기본은 한 줄 요약으로 접혀 있다(2026-12-26).
   * 접힘에서도 실시간 수신 띠·1차 출처 상태줄은 그대로 서고, 레이어 칩·시간 막대만
   * 「레이어 · 상태」를 눌러야 나온다. 첫 방문 투어 중에는 투어가 칩 줄을 찾으므로 펴 둔다.
   */
  const [bottomDockOpen, setBottomDockOpen] = useState(false);
  /** 펼침 조건 — 사용자가 펼쳤거나, 첫 방문 투어가 레이어 칩을 가리키는 중 */
  const bottomDockExpanded = bottomDockOpen || showFirstVisitTour;
  /**
   * 하단 기둥이 화면에 서는 조건. 높이를 재는 이펙트와 JSX가 같은 조건을 쓰게 한 곳에 둔다.
   */
  const bottomSlimVisible = !intelSheetOpen && !isPhoneUi && Boolean(externalLayerChips || (SHOW_TIME_SCRUBBER && timeScrubber));
  /**
   * 2026-12-27 겹침 수리 — 하단 기둥(「레이어 · 상태」 + 면책 한 줄)의 실측 높이를
   * `--bottom-slim-stack-height`로 적어 둔다. 하단 가운데 「범례」 알약(GeopoliticsChrome)이
   * 같은 앵커를 쓰다 기둥 뒤에 깔려 잘리던 것을, 이 값만큼 위로 올려 세운다.
   */
  const bottomSlimRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = bottomSlimRef.current;
    if (!bottomSlimVisible || !el) {
      root.style.removeProperty("--bottom-slim-stack-height");
      return;
    }
    const publish = () => {
      const h = el.getBoundingClientRect().height;
      if (!Number.isFinite(h) || h <= 0) return;
      root.style.setProperty("--bottom-slim-stack-height", `${Math.ceil(h)}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    window.addEventListener("resize", publish);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", publish);
      root.style.removeProperty("--bottom-slim-stack-height");
    };
  }, [bottomSlimVisible, bottomDockExpanded]);

  useEffect(() => {
    setWatchFocusDismissed(false);
  }, [watchFocusLine]);

  useEffect(() => {
    if (isCompactUi) {
      setNavToolsEl(null);
      return;
    }
    const sync = () => {
      setNavToolsEl(document.getElementById("hover-nav-desktop-tools"));
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [isCompactUi]);

  useEffect(() => {
    if (isCompactUi) {
      setLeftRailSlotEl(null);
      return;
    }
    const sync = () => {
      setLeftRailSlotEl(document.getElementById("chrome-left-rail-slot"));
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [isCompactUi]);

  /** 우측 독 사이드바 제거 — 칩 inset 불필요 (하단 시트만 사용) */
  useEffect(() => {
    document.documentElement.style.setProperty("--chrome-right-dock-inset", "0px");
  }, []);

  const showFoldedWeeklyTab = Boolean(
    weeklyRecap &&
      weeklyRecapCollapsed &&
      !periodicBriefing,
  );
  /**
   * 접힌 등불 탭 — 등불을 전체 화면 대신 접힌 탭으로만 낸 경우에도 사용자는 언제든 펼칠 수 있다.
   * (랜딩 막을 막 걷힌 입장 직후에는 양피지가 화면을 다시 덮지 않도록 접힌 탭으로만 점화된다)
   */
  const showFoldedBriefingTabs = showFoldedWeeklyTab;
  /** 등불·주간 회고 중엔 좌레일 언마운트 — 스크림/접기 애니에 가려지거나 위로 밀리지 않게 */
  const railVisible =
    !intelSheetOpen &&
    !isCompactUi &&
    !showLeftPanel &&
    !periodicBriefing &&
    !weeklyExpanded;

  const foldedBriefingTabs = showFoldedBriefingTabs ? (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5">
      {showFoldedWeeklyTab && weeklyRecap ? (
        <button
          type="button"
          onClick={() => {
            clearWeeklyRecapFolded(weeklyRecap.key);
            onSetWeeklyRecapCollapsed(false);
          }}
          className="group flex items-center gap-1.5 rounded-r-md border border-l-0 border-[#6b4a22]/60 bg-[#e8d4a8]/95 py-2.5 pl-1.5 pr-2 text-[#3d2a18] shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition hover:bg-[#f3e6c4] hover:pl-2.5"
          aria-label={
            labelLanguage === "en" ? "Reopen weekly recap" : "지난주 회고 다시 펼치기"
          }
          title={labelLanguage === "en" ? "Last week's recap" : "지난주 회고"}
        >
          <span
            className="text-micro font-semibold tracking-[0.14em]"
            style={{ writingMode: "vertical-rl", textOrientation: "mixed" }}
          >
            {labelLanguage === "en" ? "Recap" : "회고"}
          </span>
          <span className="text-sm leading-none" aria-hidden>
            {"\u2726"}
          </span>
        </button>
      ) : null}
    </div>
  ) : null;

  /**
   * 게이트 파생 (P2-1 8단계).
   *
   * 이 파일에서 `entryGate === null`이 13곳, 그중 `&& !showModePicker`까지
   * 붙는 조합이 6곳 반복됐다. 새 오버레이를 추가할 때마다 어느 조합을
   * 써야 하는지 매번 옆줄을 보고 베끼는 상태였다.
   *
   * `gateClear` = 게이트·모드피커가 모두 닫힘 = 오버레이를 띄워도 되는 상태.
   * (상위에서 `screen`을 prop으로 내려주게 되면 이 지역 파생은 지운다.)
   */
  const gateClosed = entryGate === null;
  const gateClear = gateClosed && !showModePicker && !showLanguageGate && !showPurposeJobGate;

  const leftRailBody = (
    <>
      {!isEconomyViewer ? (
        <>
          <GpsJamFixedToggle
            checked={showGpsInterference}
            onChange={onSetShowGpsInterference}
            status={gpsJamStatus}
            cellCount={gpsJamCellCount}
            date={gpsJamDate}
            spaceWeather={gpsJamSpaceWeather}
            hintPlacement="right"
          />
          {!showGpsInterference ? (
            <UsCarrierFixedToggle
              checked={showUsCarriers}
              onChange={onSetShowUsCarriers}
              carrierCount={usCarriers.length}
              deployedCount={deployedCarrierCount}
              hintPlacement="right"
            />
          ) : null}
        </>
      ) : (
        <>
          <EconomySupplyChainFixedToggle
            showUsDfc={showUsDfcSupplyChain}
            showChinaBri={showBriTradeConnectivity}
            onUsDfcChange={onSetShowUsDfcSupplyChain}
            onChinaBriChange={onSetShowBriTradeConnectivity}
            usLinkCount={usDfcSupplyPaths.length || US_DFC_LINK_COUNT}
            chinaLinkCount={briTradePaths.length || BRI_TRADE_LINK_COUNT}
            vertical
            align="start"
          />
          {gateClosed && !isTabletUi ? (
            <div className="pointer-events-auto w-full max-w-[min(20rem,calc(100vw-1.5rem))]">
              <FinintTicker compact />
            </div>
          ) : null}
        </>
      )}
      <div className="pointer-events-auto shrink-0">
        <ServerDonateChip lang={labelLanguage} />
      </div>
      {!isEconomyViewer && gateClosed ? (
        <div className="flex w-full max-w-[min(18rem,calc(100vw-1.5rem))] flex-col items-start gap-2">
          <TopWatchPanel lang={labelLanguage} />
          <div className="cv-tablet-hide-sitrep w-full">
            <SitrepLog lang={labelLanguage} />
          </div>
        </div>
      ) : null}
      {foldedBriefingTabs}
    </>
  );

  /**
   * 오버레이 자리 하나 — 배너·코치·소개가 모두 여기서 순서를 받는다.
   * 순서는 `straitdesk.config` overlay.bannerPriority(위험·사건 고지 → 사용자가 연 코치 → 제안형).
   * 각 코치의 기존 표시 조건은 그대로 두고, 그 위에 "지금 내 차례인가"만 더 묻는다.
   */
  const chromeCoachWants = Boolean(
    chromeCoachStep &&
      !showFirstVisitTour &&
      gateClear &&
      !hubBriefOpen &&
      !frictionEpisodeBrief &&
      !frictionCoachStep,
  );
  const firstVisitTourWants = Boolean(
    showFirstVisitTour && gateClear && !hubBriefOpen && !frictionEpisodeBrief,
  );
  const frictionCoachWants = Boolean(
    frictionCoachStep &&
      gateClear &&
      !chromeCoachStep &&
      !showFirstVisitTour &&
      !isEconomyViewer,
  );
  const airRaidCoachWants = Boolean(
    showAirRaidCoach &&
      !issueUiPausedForLamp &&
      gateClear &&
      !chromeCoachStep &&
      !showFirstVisitTour &&
      !frictionCoachStep &&
      !hubBriefOpen &&
      !frictionEpisodeBrief,
  );
  /**
   * 랜딩 막은 gate(800) 바로 아래(799)에 선다. 이 층의 위쪽 가운데 배너(공습·ADS-B 비상·훈련·해상·확전·긴장)는
   * 막 위로 떠 버리므로, 막이 걷힐 때까지 후보에서 뺀다. 상황이 그대로면 막이 걷힌 뒤에 뜬다.
   */
  const overlayBriefingBusy = Boolean(
    landingCurtainActive ||
      airRaidBriefing ||
      uxGuideBrief ||
      exerciseBriefing ||
      chokepointStressBriefing ||
      ukmtoBriefing ||
      navareaBriefing ||
      issueUiPausedForLamp,
  );
  const overlayCandidates = buildOverlayBannerCandidates({
    briefingBusy: overlayBriefingBusy,
    airRaidOffer: Boolean(airRaidOffer),
    adsbEmergencyOffer: Boolean(adsbEmergencyOffer),
    escalationOffer: Boolean(escalationOffer),
    exerciseOffer: Boolean(exerciseOffer),
    maritimeOffer: Boolean(maritimeOffer),
    tensionSpike: Boolean(tensionSpike),
    coachActive:
      chromeCoachWants ||
      firstVisitTourWants ||
      frictionCoachWants ||
      airRaidCoachWants ||
      layerCoachActive,
    isEconomyViewer,
    entryGateOpen: entryGate !== null || landingCurtainActive,
    modePickerOpen: showModePicker,
    // 첫 진입 「무엇을 볼까요?」 위로 UKMTO 경보 제안 같은 자동 배너를 겹쳐 띄우지 않는다
    onboardingOpen: showPurposeJobGate,
  });
  /**
   * P2-3: 세션 예산을 **우선순위 계산 이전에** 적용한다.
   * 뒤에 적용하면 예산 초과 배너가 1위를 차지한 채 사라져
   * 그 아래 후보까지 같이 묻힌다.
   */
  const overlaySlot: OverlayBannerKind | null = resolveTopOverlayBanner(
    applyOverlayBudget(overlayCandidates),
  );
  const coachSlot = overlaySlot === "coach";

  // 실제로 화면에 나간 뒤에만 예산을 쓴다. 종류별로 한 번만 센다.
  useEffect(() => {
    if (overlaySlot) markOverlayShown(overlaySlot);
  }, [overlaySlot]);

  return (
    <>
      {/* 「극도로 동적인 웹」 4대 기반 — 시차 연출 오버레이 · 중앙 스트림 새 데이터 펄스 */}
      <EventChoreographyOverlay />
      <LiveStreamPulse />

      {showIntroHint && !intelSheetOpen && !isPhoneUi && (
        <div
          className={`pointer-events-none fixed inset-x-0 flex justify-center ${zc("mapControl")}`}
          style={{
            top: "calc(var(--hover-nav-height, 4.5rem) + 0.45rem)",
          }}
        >
          <div className="rounded-[2px] border border-cv-line/70 bg-cv-bg px-4 py-2 font-mono text-sm text-cv-text shadow-lg">
            {showUkraineControl ? "우크라이나 전선으로 이동 중…" : "주요 분쟁 지역으로 이동 중…"}
          </div>
        </div>
      )}

      {showLeftPanel ? (
        <button
          type="button"
          aria-label={t("ariaClosePanel", labelLanguage)}
          data-ui-dismiss
          className="absolute inset-0 z-[500] bg-[#0a1528]/40"
          onClick={(event) => {
            // 백드롭 클릭이 지도로 흘러 더블클릭(0.12 줌인)으로 세어지지 않게
            event.stopPropagation();
            onCloseLeftPanel();
          }}
        />
      ) : null}

      {!isPhoneUi && !intelSheetOpen ? (
      <div
        className={`pointer-events-none absolute left-3 flex flex-col items-start gap-2 ${
          showDailyRankPanel ? zc("panel") : zc("mapControl")
        }`}
        style={{ top: "max(0.75rem, env(safe-area-inset-top, 0px))" }}
      >
        {/* 모바일: 후원만 좌측 유지. 데스크톱 항모·공급망·GSCPI·Watch는 우측 레일 */}
        {!showLeftPanel && isCompactUi ? (
          <div className="cv-compact-only pointer-events-auto shrink-0">
            <ServerDonateChip lang={labelLanguage} />
          </div>
        ) : null}
      </div>
      ) : null}

      {/* 데스크톱 좌측 레일 → TopChrome 좌 호버 서랍 슬롯 */}
      {railVisible && leftRailSlotEl
        ? createPortal(leftRailBody, leftRailSlotEl)
        : null}

      {/* 슬롯 미준비 폴백 — 예전 absolute 좌레일 */}
      {railVisible && !leftRailSlotEl ? (
        <div
          className="cv-desktop-only cv-chrome-rail-left pointer-events-none absolute left-3 z-[200] flex flex-col items-start gap-2 overflow-y-auto overscroll-contain sm:left-4"
          style={{
            maxWidth: isTabletUi
              ? "min(16rem, calc(100vw - 1.5rem))"
              : "min(20rem, calc(100vw - 1.5rem))",
          }}
        >
          {leftRailBody}
        </div>
      ) : null}

      {/* 데스크톱 우상단 → HoverNav 포털. 모바일 compact만 우측 유지 */}
      {!intelSheetOpen && !isCompactUi && navToolsEl
        ? createPortal(
            <>
              {gateClear ? (
                <div className="group/chrome-stash pointer-events-auto relative flex shrink-0 items-start">
                  <button
                    type="button"
                    className="map-chrome-control flex h-9 min-w-[2.35rem] items-center justify-center rounded-[2px] border border-cv-line/70 bg-cv-layer px-2 font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2 shadow-sm transition group-hover/chrome-stash:border-cv-focus group-hover/chrome-stash:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
                    aria-label={
                      labelLanguage === "en"
                        ? "Air alerts and tips"
                        : "공습경보·꿀팁"
                    }
                    title={
                      labelLanguage === "en"
                        ? "Hover for air alerts & tips"
                        : "호버하면 공습경보·꿀팁"
                    }
                  >
                    {labelLanguage === "en" ? "Tips" : "알림"}
                  </button>
                  <div className="pointer-events-none absolute left-0 top-full z-[200] mt-1.5 flex min-w-[max-content] flex-col items-start gap-2 opacity-0 transition-opacity duration-150 group-hover/chrome-stash:pointer-events-auto group-hover/chrome-stash:opacity-100 group-focus-within/chrome-stash:pointer-events-auto group-focus-within/chrome-stash:opacity-100">
                    {!issueUiPausedForLamp &&
                    ((!isEconomyViewer &&
                      (showNeptun ||
                        neptunAlertCount > 0 ||
                        showTzevaAdom ||
                        showNewfeedsIranAttacks)) ||
                      (isEconomyViewer && showNewfeedsIranAttacks)) ? (
                      <div
                        id="air-raid-chrome"
                        className="flex items-start gap-2"
                        onPointerEnter={onMaybeOfferAirRaidCoach}
                        onFocusCapture={onMaybeOfferAirRaidCoach}
                      >
                        {!feedDrawerActive &&
                        !isEconomyViewer &&
                        (showNeptun || neptunAlertCount > 0 || showTzevaAdom) ? (
                          <UnifiedAirRaidDropdown
                            showUkraine={showNeptun || neptunAlertCount > 0}
                            showIsrael={showTzevaAdom}
                            neptunAlerts={neptunAlerts}
                            neptunLive={neptunLive}
                            neptunStatus={neptunStatus}
                            neptunError={neptunError}
                            tzevaActive={tzevaAdomActive}
                            tzevaHistory={tzevaAdomHistory}
                            tzevaLive={tzevaAdomLive}
                            tzevaStatus={tzevaAdomStatus}
                            tzevaGeoRestricted={tzevaAdomGeoRestricted}
                            tzevaError={tzevaAdomError}
                            lang={labelLanguage}
                            onFocusUkraine={(target) =>
                              onAirRaidFocus(target, "neptun")
                            }
                            onFocusIsrael={(target) =>
                              onAirRaidFocus(target, "tzeva")
                            }
                          />
                        ) : null}
                        {LAB_UI && showNewfeedsIranAttacks ? (
                          <NewFeedsIranPanel
                            attacks={newfeedsAttacks}
                            threatLabel={newfeedsThreatLabel}
                            live={newfeedsLive}
                            liveStatus={newfeedsStatus}
                            error={newfeedsError}
                            lang={labelLanguage}
                            onFocusAttack={(target) =>
                              onAirRaidFocus(target, "newfeeds")
                            }
                          />
                        ) : null}
                      </div>
                    ) : null}
                    <div className="shrink-0">
                      <ParchmentProTipChip lang={labelLanguage} />
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="pointer-events-auto flex shrink-0 items-center gap-3 bg-transparent">
                {gateClear ? (
                  <>
                    {/* 2026-12-29 — 작은 아이콘 대신 텍스트 라벨·상태 색·유예 카운트다운이 든 「알림음 ON/OFF」 알약 */}
                    <AlertSoundPill lang={labelLanguage} />
                  </>
                ) : null}
              </div>
            </>,
            navToolsEl,
          )
        : null}

      {!isPhoneUi && !intelSheetOpen && isCompactUi ? (
        <div
          className="pointer-events-none absolute right-3 z-[200] flex flex-col items-end gap-2"
          style={{
            top: "calc(max(3.25rem, var(--mode-index-chip-bottom, 3.25rem)) + 0.35rem)",
          }}
        >
          <div className="cv-compact-only pointer-events-auto flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => onSetShowMobileAlertFeed((prev) => !prev)}
              aria-label={labelLanguage === "en" ? "Alerts" : "알림"}
              aria-pressed={showMobileAlertFeed}
              className="map-chrome-control tap-target flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-cv-line/70 bg-cv-layer text-[15px] text-cv-text shadow-sm transition hover:border-cv-focus hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            >
              <LineIcon name="bell" size={18} />
            </button>
            <TrustBadgeChip
              lang={labelLanguage}
              compact
              onClick={() => onSetShowTrustPanel(true)}
            />
            <SourcesLinkButton onClick={() => onSetShowSourcesPanel(true)} />
            <ParchmentLinkButton onClick={() => onSetShowDataSourceParchment(true)} />
          </div>
        </div>
      ) : null}

      {/* 모바일(태블릿 compact): 공습 경보 — 폰 셸에서는 MobileHomeView만 쓰므로 스킵 */}
      {!isPhoneUi &&
      !intelSheetOpen &&
      isCompactUi &&
      !issueUiPausedForLamp &&
      ((!isEconomyViewer &&
        (showNeptun || neptunAlertCount > 0 || showTzevaAdom || showNewfeedsIranAttacks)) ||
        (isEconomyViewer && showNewfeedsIranAttacks)) ? (
        <div
          id="air-raid-chrome"
          className="cv-compact-only pointer-events-none absolute bottom-[calc(var(--bottom-intel-stack-clearance)+0.65rem+env(safe-area-inset-bottom,0px))] right-3 z-[100] flex flex-col items-end gap-2"
        >
          <div
            className="pointer-events-auto flex flex-col items-end gap-2"
            onPointerEnter={onMaybeOfferAirRaidCoach}
            onFocusCapture={onMaybeOfferAirRaidCoach}
          >
          {!isEconomyViewer &&
          (showNeptun || neptunAlertCount > 0 || showTzevaAdom) ? (
            <div>
              <UnifiedAirRaidDropdown
                showUkraine={showNeptun || neptunAlertCount > 0}
                showIsrael={showTzevaAdom}
                neptunAlerts={neptunAlerts}
                neptunLive={neptunLive}
                neptunStatus={neptunStatus}
                neptunError={neptunError}
                tzevaActive={tzevaAdomActive}
                tzevaHistory={tzevaAdomHistory}
                tzevaLive={tzevaAdomLive}
                tzevaStatus={tzevaAdomStatus}
                tzevaGeoRestricted={tzevaAdomGeoRestricted}
                tzevaError={tzevaAdomError}
                lang={labelLanguage}
                compact
                onFocusUkraine={(target) => onAirRaidFocus(target, "neptun")}
                onFocusIsrael={(target) => onAirRaidFocus(target, "tzeva")}
              />
            </div>
          ) : null}
          {showNewfeedsIranAttacks ? (
            <div>
              <NewFeedsIranPanel
                attacks={newfeedsAttacks}
                threatLabel={newfeedsThreatLabel}
                live={newfeedsLive}
                liveStatus={newfeedsStatus}
                error={newfeedsError}
                lang={labelLanguage}
                compact
                onFocusAttack={(target) => onAirRaidFocus(target, "newfeeds")}
              />
            </div>
          ) : null}
          </div>
        </div>
      ) : null}
      {/* open 조건을 부모로 끌어올림 — dynamic 청크가 열릴 때만 로드되게 */}
      {showFeatureGuide ? (
        <FeatureGuidePanel
          open
          viewerMode={viewerMode}
          onClose={() => onSetShowFeatureGuide(false)}
          onOpenSources={() => {
            onSetShowFeatureGuide(false);
            onSetShowSourcesPanel(true);
          }}
          onOpenParchment={() => {
            onSetShowFeatureGuide(false);
            onSetShowDataSourceParchment(true);
          }}
          onOpenControlsGuide={() => {
            onSetShowFeatureGuide(false);
            onSetShowControlsGuide(true);
          }}
          onRestartTour={() => {
            // 기능 안내 닫기 클릭이 투어 1단계를 즉시 먹지 않게 한 틱 지연
            window.setTimeout(() => {
              clearFirstVisitTourDone();
              onSetShowFirstVisitTour(true);
            }, 320);
          }}
        />
      ) : null}
      {showControlsGuide ? (
        <ControlsGuidePanel
          open
          lang={labelLanguage}
          onClose={() => onSetShowControlsGuide(false)}
        />
      ) : null}
      {askLayersOpen ? (
        <AskLayersOverlay
          open
          lang={labelLanguage}
          viewerMode={viewerMode}
          onClose={() => onSetAskLayersOpen(false)}
          onApply={onAskLayersApply}
        />
      ) : null}
      <NewsTrustTierPanel
        open={showTrustPanel}
        lang={labelLanguage}
        onClose={() => onSetShowTrustPanel(false)}
      />
      {showSourcesPanel ? (
        <MethodologySourcesPanel
          open
          onClose={() => onSetShowSourcesPanel(false)}
          onOpenTrust={() => {
            onSetShowSourcesPanel(false);
            onSetShowTrustPanel(true);
          }}
          onOpenParchment={() => {
            onSetShowSourcesPanel(false);
            onSetShowDataSourceParchment(true);
          }}
        />
      ) : null}
      {showDataSourceParchment ? (
        <DataSourceParchmentOverlay
          lang={labelLanguage}
          variant="browse"
          onClose={() => onSetShowDataSourceParchment(false)}
        />
      ) : null}


      {/*
        음소거·세션 FAB — 데스크톱은 HoverNav 포털로 이관.
        모바일 compact만 우하단 유지. 실시간 중계 종료 칩은 양쪽.
      */}
      {gateClosed && !isPhoneUi && (isCompactUi || liveBriefingSession) ? (
        <div
          className={`pointer-events-none fixed right-4 z-[900] flex flex-col items-end gap-2 sm:right-5 ${
            isCompactUi ? "cv-chrome-fab-bottom" : "bottom-5 sm:bottom-6"
          }`}
        >
          {liveBriefingSession ? (
            <button
              type="button"
              onClick={onEndLiveBriefing}
              className="pointer-events-auto group flex max-w-[min(72vw,15rem)] items-center gap-2 rounded-[2px] border border-cv-warn/50 bg-cv-bg px-3 py-2 text-left shadow-xl transition hover:border-cv-warn hover:bg-cv-layer focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
              title={labelLanguage === "en" ? "End live briefing" : "실시간 중계 종료"}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400/70 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-warn">
                  {labelLanguage === "en" ? "Live brief" : "실시간 중계"}
                </span>
                <span className="block truncate text-meta font-medium text-cv-text">
                  {labelLanguage === "en" ? liveBriefingSession.labelEn : liveBriefingSession.labelKo}
                </span>
                <span className="block text-micro text-cv-text3 group-hover:text-cv-warn">
                  {labelLanguage === "en" ? "Tap to end" : "탭해서 중계 종료"}
                </span>
              </span>
            </button>
          ) : null}
          {isCompactUi ? <SoundMuteControl lang={labelLanguage} variant="fab" /> : null}
        </div>
      ) : null}

      {whatsNewUpdate &&
      gateClear &&
      !periodicBriefing &&
      !weeklyExpanded ? (
        <WhatsNewModal
          lang={labelLanguage}
          update={whatsNewUpdate}
          onDismiss={() => onSetWhatsNewUpdate(null)}
        />
      ) : null}

      <TourSequencer
        scenes={tourScenes}
        active={tourActive}
        lang={labelLanguage}
        flyTo={(lat, lng, altitude, durationMs) => {
          globeRef.current?.pointOfView({ lat, lng, altitude }, durationMs);
        }}
        onStop={() => onSetTourActive(false)}
      />

      <EntryGateHost
        entryGate={entryGate}
        isCompactUi={isCompactUi}
        labelLanguage={labelLanguage}
        onLabelLanguageChange={onLabelLanguageChange}
        onLangChoiceConfirmed={onLangChoiceConfirmed}
        onSetGate={onSetEntryGate}
        onDomainSelect={onDomainSelect}
      />

      {showLanguageGate ? (
        <LanguageGateOverlay lang={labelLanguage} onSelect={onConfirmLabelLanguage} />
      ) : null}

      {showPurposeJobGate ? (
        <PurposeJobOverlay
          lang={labelLanguage}
          onSelect={onConfirmPurposeJob}
          allowDismiss={purposeJobAllowDismiss}
          onDismiss={onDismissPurposeJob}
        />
      ) : null}

      {showModePicker ? (
        <ModePickerOverlay
          initialMode={modePickerInitialMode ?? viewerMode}
          initialTheater={viewTheater}
          initialEconomyHub={viewEconomyHub}
          lockMode={modePickerLockMode}
          onConfirm={onModeApply}
          onCustom={onCustomLayerApply}
          onCancel={onModePickerCancel}
        />
      ) : null}

      {chromeCoachWants && coachSlot && chromeCoachStep ? (
        <ChromeOnboardingCoach
          step={chromeCoachStep}
          viewerMode={viewerMode}
          lang={labelLanguage}
          onStepChange={onSetChromeCoachStep}
        />
      ) : null}

      {firstVisitTourWants && coachSlot ? (
        <FirstVisitTour
          active
          lang={labelLanguage}
          viewerMode={viewerMode}
          onClose={() => onSetShowFirstVisitTour(false)}
          onOpenIntel={() => {
            onSetIntelSheetOpen(true);
            intelStackRef.current?.openNewsPanel("all", "news");
          }}
          onCloseIntel={() => {
            onSetIntelSheetOpen(false);
            intelStackRef.current?.closeNewsPanel();
          }}
          onOpenLayers={onOpenLeftPanel}
          onCloseLayers={onCloseLeftPanel}
        />
      ) : null}

      <LayerTurnOnCoach
        layerPrefs={layerPrefs}
        lang={labelLanguage}
        blocked={
          Boolean(showFirstVisitTour) ||
          Boolean(chromeCoachStep) ||
          Boolean(frictionCoachStep) ||
          Boolean(showAirRaidCoach) ||
          Boolean(uxGuideBrief) ||
          Boolean(periodicBriefing) ||
          Boolean(airRaidBriefing) ||
          !gateClear ||
          // 이미 떠 있으면 코치 차례일 때만, 아직이면 자리가 비어 있을 때만
          (layerCoachActive ? !coachSlot : overlaySlot !== null)
        }
        onEnsureLayerPanelOpen={onOpenLeftPanel}
        onActiveChange={setLayerCoachActive}
      />

      {frictionCoachWants && coachSlot && frictionCoachStep ? (
        <FrictionOnboardingCoach
          step={frictionCoachStep}
          lang={labelLanguage}
          onStepChange={onFrictionCoachStepChange}
        />
      ) : null}

      {airRaidCoachWants && coachSlot ? (
        <AirRaidOnboardingCoach
          open
          lang={labelLanguage}
          placement={isCompactUi ? "above" : "below"}
          onDismiss={() => onSetShowAirRaidCoach(false)}
        />
      ) : null}

      {isCompactUi && showMobileAlertFeed ? (
        <MobileAlertFeed
          onClose={() => onSetShowMobileAlertFeed(false)}
          viewerMode={viewerMode}
          onGoTo={(lat, lng) => props.flyTo(lat, lng, 0.62, 900)}
        />
      ) : null}

      {/* watch focus는 좌하단 daily 스택으로 이동 */}

      {weeklyRecap && !weeklyRecapCollapsed ? (
        <PeriodicBriefingParchment
          briefing={weeklyRecap}
          lang={labelLanguage}
          onDismiss={() => {
            markWeeklyRecapFolded(weeklyRecap.key);
            recordInterestNews(weeklyRecap.key, weeklyRecap.title || weeklyRecap.key);
            onSetWeeklyRecapCollapsed(true);
          }}
        />
      ) : null}

      {/*
        접힌 등불·주간 회고 — 좌측 레일이 보일 때는 레일 flex 안.
        레일 숨김(레이어 패널 등)일 때만 좌측 가장자리 단독 앵커.
      */}
      {!railVisible && showFoldedBriefingTabs ? (
        <div
          className={`cv-folded-briefing-tabs pointer-events-auto fixed left-0 ${zc("panel")}`}
          style={{
            top: "calc(var(--mode-index-chip-bottom, 4rem) + 0.75rem)",
          }}
        >
          {foldedBriefingTabs}
        </div>
      ) : null}


      {!isPhoneUi &&
      !isCompactUi &&
      gateClear &&
      !periodicBriefing &&
      !weeklyExpanded ? (
        <div
          className="cv-desktop-only pointer-events-auto fixed left-3 z-[600] flex flex-col items-stretch gap-2 sm:left-4 cv-chrome-daily-bottom w-fit"
        >
          {watchFocusLine && !watchFocusDismissed ? (
            <div className="flex max-w-[min(92vw,20rem)] items-start gap-2 rounded-[3px] border border-cv-warn/50 bg-cv-bg px-2.5 py-1.5 shadow-xl">
              <p className="min-w-0 flex-1 text-meta leading-snug tracking-[0.02em] text-cv-text2 sm:text-caption">
                {watchFocusLine}
              </p>
              <button
                type="button"
                onClick={() => setWatchFocusDismissed(true)}
                aria-label={labelLanguage === "en" ? "Dismiss watch reminder" : "지켜보기 알림 닫기"}
                title={labelLanguage === "en" ? "Dismiss" : "닫기"}
                className="tap-target flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border border-cv-warn/50 bg-cv-bg text-micro text-cv-warn transition hover:border-cv-warn hover:bg-cv-warn/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
              >
                ✕
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {(() => {
        /** 배너 1개 정책 — 순서는 위 `overlaySlot` 계산과 straitdesk.config 참고 */
        const show = (kind: OverlayBannerKind) => overlaySlot === kind;

        return (
          <>
            {show("airRaid") && airRaidOffer ? (
              <AirRaidOfferBanner
                offer={airRaidOffer}
                lang={labelLanguage}
                onDismiss={onDismissAirRaidOffer}
              />
            ) : null}

            {show("adsbEmergency") && adsbEmergencyOffer ? (
              <AdsbEmergencyBanner
                offer={adsbEmergencyOffer}
                lang={labelLanguage}
                onDismiss={onDismissAdsbEmergencyOffer}
                onGoToObserve={onGoToObserveFromAdsbEmergency}
              />
            ) : null}

            {!landingCurtainActive &&
            natoPerimeterAlert.phase === "tier1" &&
            natoPerimeterAlert.cross &&
            !natoPerimeterAlert.story ? (
              <NatoPerimeterAlertChip
                cross={natoPerimeterAlert.cross}
                lang={labelLanguage}
                onDismiss={onDismissNatoPerimeterAlert}
              />
            ) : null}

            {/*
              확전 신호 — 자동 fly-to 를 하지 않는다.
              공습경보와 달리 "지금 대피하라"가 아니라 "이걸 읽어보라"이므로
              사용자가 보던 화면을 뺏지 않는다.
              속보 배너(FlashAlertOverlay, data-flash-banner)와 같은 위쪽 가운데 자리라
              배너가 떠 있는 동안은 `cv-escalation-slot` CSS가 이 창을 감춘다.
            */}
            {show("escalation") && escalationOffer ? (
              <div
                className={`cv-escalation-slot pointer-events-none fixed left-1/2 top-[calc(max(var(--hover-nav-height,4.5rem),3.5rem)+0.75rem)] ${zc("gate")} -translate-x-1/2`}
                data-escalation-slot
              >
                <EscalationSignalPanel
                  signal={escalationOffer.top.signal}
                  lang={labelLanguage}
                  title={escalationOffer.top.title}
                  link={escalationOffer.top.link}
                  sourceLabel={escalationOffer.top.publisher}
                  suppressedCount={escalationOffer.suppressed}
                  displayGrade={escalationDisplayGrade}
                  onDrill={onEscalationDrill}
                  onDismiss={onDismissEscalationOffer}
                />
              </div>
            ) : null}

            {show("exercise") && exerciseOffer ? (
              <ExerciseOfferBanner
                offer={exerciseOffer}
                lang={labelLanguage}
                onDismiss={() => {
                  markOverlayDismissed("exercise");
                  onDismissExerciseOffer();
                }}
              />
            ) : null}

            {show("maritime") && maritimeOffer ? (
              <MaritimeAlertOfferBanner
                offer={maritimeOffer}
                lang={labelLanguage}
                onAccept={onAcceptMaritimeOffer}
                onDismiss={() => {
                  markOverlayDismissed("maritime");
                  onDismissMaritimeOffer();
                }}
              />
            ) : null}

            {show("tensionCut") && tensionSpike ? (
              <TensionSpikeCutOverlay
                spike={tensionSpike}
                lang={labelLanguage === "en" ? "en" : "ko"}
                onJump={onTensionSpikeJump}
                onDismiss={() => {
                  markOverlayDismissed("tensionCut");
                  onDismissTensionSpike();
                }}
              />
            ) : null}

          </>
        );
      })()}

      {airRaidBriefing ? (
        <AirRaidBriefingParchment
          briefing={airRaidBriefing}
          lang={labelLanguage}
          onDismiss={() => {
            const kind = airRaidBriefing.kind;
            const place =
              kind === "neptun"
                ? labelLanguage === "en"
                  ? "Ukraine · NEPTUN"
                  : "우크라이나 · NEPTUN"
                : labelLanguage === "en"
                  ? airRaidBriefing.title.replace(/^Air-raid alert\s*·\s*/i, "").trim() ||
                    "Alert zone"
                  : airRaidBriefing.title.replace(/^공습경보\s*·\s*/, "").trim() || "경보 구역";
            onSetAirRaidBriefing(null);
            onReleaseAirRaidAutoBusy();
            onBeginLiveBriefing("air-raid", airRaidBriefingLayers(kind), place);
          }}
        />
      ) : null}

      {uxGuideBrief && !airRaidBriefing && !periodicBriefing && !weeklyExpanded ? (
        <ParchmentLetter
          lang={labelLanguage}
          title={uxGuideBrief.title}
          paragraphs={uxGuideBrief.paragraphs}
          ctaLabel={uxGuideBrief.ctaLabel}
          onContinue={onDismissUxGuideBrief}
          typewriter={false}
          titleId="ux-guide-brief-title"
          backMark={labelLanguage === "en" ? "Guide" : "안내"}
          backSub={"CrossCheckGlobe"}
          zIndexClass="z-[900]"
        />
      ) : null}

      {breakingFlash && !mobileFlashBlocked && !landingCurtainActive && !airRaidBriefing && !uxGuideBrief && !periodicBriefing && !weeklyExpanded ? (
        <BreakingFlashParchment
          briefing={breakingFlash}
          lang={labelLanguage}
          onDismiss={onDismissBreakingFlash}
          onGoToLocation={onBreakingFlashGoToLocation}
          onGoToPoint={onBreakingFlashGoToPoint}
          displayGrade={breakingFlashGrade}
          onDrill={onBreakingFlashDrill}
        />
      ) : null}

      {LAB_UI &&
      natoPerimeterAlert.phase === "tier2" &&
      natoPerimeterAlert.cross &&
      natoPerimeterAlert.story ? (
        <NatoPerimeterHalfParchment
          briefing={{
            cross: natoPerimeterAlert.cross,
            story: natoPerimeterAlert.story,
          }}
          lang={labelLanguage}
          onDismiss={onDismissNatoPerimeterAlert}
        />
      ) : null}

      {exerciseBriefing ? (
        <ExerciseBriefingParchment
          briefing={exerciseBriefing}
          lang={labelLanguage}
          onDismiss={() => onSetExerciseBriefing(null)}
          onFlyTo={onExerciseFlyTo}
        />
      ) : null}

      {chokepointStressBriefing &&
      !exerciseBriefing &&
      !airRaidBriefing &&
      !breakingFlash &&
      !periodicBriefing ? (
        <ChokepointStressParchment
          briefing={chokepointStressBriefing}
          lang={labelLanguage}
          onDismiss={() => onSetChokepointStressBriefing(null)}
          onFlyTo={onChokepointStressFlyTo}
          displayGrade={chokepointStressGrade}
          onDrill={onChokepointStressDrill}
          onOpenObserve={onChokepointOpenObserve}
        />
      ) : null}

      {ukmtoBriefing ? (
        <ParchmentLetter
          lang={labelLanguage}
          title={ukmtoBriefing.title}
          paragraphs={ukmtoBriefing.paragraphs}
          signOff={
            labelLanguage === "en"
              ? "UKMTO · unofficial maritime advisory\nGlobe Observatory"
              : "UKMTO · 비공식 해상 경보\n지구본 관측대"
          }
          ctaLabel={labelLanguage === "en" ? "Understood" : "확인"}
          onContinue={onCloseUkmtoBriefing}
          playBreakingDispatch
          playUnfoldSound
          newsFlashFont
          typewriter={false}
          blackInk
          titleId="ukmto-briefing-title"
          zIndexClass="z-[900]"
        />
      ) : null}

      {navareaBriefing ? (
        <ParchmentLetter
          lang={labelLanguage}
          title={navareaBriefing.title}
          paragraphs={navareaBriefing.paragraphs}
          signOff={
            labelLanguage === "en"
              ? "NAVAREA · official navigational warning\nGlobe Observatory"
              : "NAVAREA · 공식 항행 경보\n지구본 관측대"
          }
          ctaLabel={labelLanguage === "en" ? "Understood" : "확인"}
          onContinue={onCloseNavareaBriefing}
          playBreakingDispatch
          playUnfoldSound
          newsFlashFont
          typewriter={false}
          blackInk
          titleId="navarea-briefing-title"
          zIndexClass="z-[900]"
        />
      ) : null}

      {gtiHeroSnapshot ? (
        <GtiHeroMoment
          snapshot={gtiHeroSnapshot}
          lang={labelLanguage}
          visible={gtiHeroVisible}
        />
      ) : null}

      {/*
        아래 가운데 한 기둥 — 기본은 한 줄 요약으로 접혀 있다(2026-12-26).
        예전에는 실시간 수신 띠·1차 출처 상태줄·레이어 칩 두세 줄·시간 막대·면책 한 줄이
        한꺼번에 쌓여 지구본 아래를 가렸다. 이제 접힘에서는 실시간 수신 띠와 1차 출처 상태줄
        (테두리만 걷어 한 줄) + 「레이어 · 상태」 단추 + 면책 한 줄만 남고, 레이어 칩·시간 막대는
        단추를 눌러야 나온다. 첫 방문 투어 중에는 칩 줄을 찾을 수 있게 자동으로 펴 둔다.
        칩은 역사 화면에서도 남는다(전선·선박은 그때도 켜고 끈다). 시간 막대만
        「지금」이 아닌 날짜를 고르는 화면이 아니므로 역사에서는 빠진다.
      */}
      {bottomSlimVisible ? (
        <div
          ref={bottomSlimRef}
          data-bottom-slim={bottomDockExpanded ? "open" : "closed"}
          data-floating-obstacle="bottom-dock"
          className={`pointer-events-none flex flex-col items-center gap-2 cv-bottom-chrome-above-stack ${
            bottomDockExpanded
              ? isCompactUi
                ? "w-[min(96vw,28rem)]"
                : "w-[min(92vw,25rem)]"
              : "w-auto max-w-[min(94vw,44rem)]"
          }`}
        >
          {bottomDockExpanded ? (
            <>
              <div data-bottom-slim-summary className="contents">
                {liveTelemetry}
              </div>
              <div
                id="bottom-slim-full"
                className="flex w-full flex-col items-center gap-2"
              >
                {externalLayerChips}
                {SHOW_TIME_SCRUBBER && timeScrubber ? (
                  <TimeScrubberBar
                    lang={labelLanguage}
                    asOf={timeScrubber.asOf}
                    today={timeScrubber.today}
                    availableDates={timeScrubber.availableDates}
                    onChange={timeScrubber.onChange}
                    onGoToday={timeScrubber.onGoToday}
                    compact={isCompactUi}
                  />
                ) : null}
              </div>
              <button
                type="button"
                data-bottom-slim-toggle
                aria-expanded={true}
                aria-controls="bottom-slim-full"
                aria-label={labelLanguage === "en" ? "Fold the bottom bar" : "하단 바 접기"}
                title={labelLanguage === "en" ? "Fold the bottom bar" : "하단 바 접기"}
                onClick={() => setBottomDockOpen(false)}
                className="pointer-events-auto flex h-6 shrink-0 items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 font-mono text-micro font-semibold uppercase tracking-wider text-cv-termMuted transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                <span aria-hidden>▾</span>
                <span className="whitespace-nowrap">{labelLanguage === "en" ? "Fold" : "접기"}</span>
              </button>
            </>
          ) : (
            <div
              data-bottom-slim-summary
              className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1"
            >
              {/* 관측창에서는 첫 진입 하단을 슬림 알약 하나로 — 상태줄은 펼침 안에 그대로 남아 있다 */}
              <div className={observeMinimal ? "hidden" : "contents"}>{liveTelemetry}</div>
              <button
                type="button"
                data-bottom-slim-toggle
                aria-expanded={false}
                aria-controls="bottom-slim-full"
                aria-label={
                  labelLanguage === "en" ? "Expand layer chips and time bar" : "레이어 칩·시간 막대 펼치기"
                }
                title={
                  labelLanguage === "en" ? "Expand layer chips and time bar" : "레이어 칩·시간 막대 펼치기"
                }
                onClick={() => setBottomDockOpen(true)}
                className="pointer-events-auto flex h-6 shrink-0 items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 font-mono text-micro font-semibold uppercase tracking-wider text-cv-termMuted transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                <span aria-hidden>▴</span>
                <span className="whitespace-nowrap">
                  {labelLanguage === "en" ? "Layers · status" : "레이어 · 상태"}
                </span>
              </button>
            </div>
          )}
          {/* 상시 면책 한 줄 — 이 기둥 맨 아래에 붙어 도크·서랍을 피하는 자리를 같이 쓴다 */}
          <LegalDisclaimerFooter lang={labelLanguage} />
        </div>
      ) : null}

      <SoundUnmuteNudge lang={labelLanguage} ready={LAB_UI && soundUnmuteReady} />
      <LayerCapToast lang={labelLanguage} suppressed={showLeftPanel} />
      <LayerCacheStaleBadge lang={labelLanguage} />
    </>
  );
});
