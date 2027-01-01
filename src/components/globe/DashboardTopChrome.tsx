"use client";

import Link from "next/link";
import { LAB_UI } from "@/lib/labFlag";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { memo, useEffect, useMemo, useState } from "react";
import { ESPIONAGE_OPEN_EVENT, type EspionageOpenTarget } from "@/lib/espionageOpen";
import { LEAD_TIME_RECORD_OPEN_EVENT } from "@/lib/leadTimeRecordOpen";
import { HoverNav } from "@/components/HoverNav";
import { ViewModeSwitcher } from "@/components/ViewModeSwitcher";
import { UtilityChromeMenu } from "@/components/UtilityChromeMenu";
import { RouteRiskDialog } from "@/components/globe/RouteRiskDialog";
import { ModeGlobalIndexChip } from "@/components/ModeGlobalIndexChip";
import { HoverSideDrawer } from "@/components/HoverSideDrawer";
import { TopMenuDropdown } from "@/components/TopMenuDropdown";
import { FlashIcon, IndexIcon, MarketIcon, OrgIcon, ReportIcon, RouteIcon } from "@/components/globe/dockIcons";
import { EspionageIcon, WarHistoryIcon, CrinkWatchIcon, TrackIcon } from "@/components/globe/dockIcons";
import { LeftIconDock, type LeftDockItem } from "@/components/globe/LeftIconDock";
import { LiteModeChip } from "@/components/globe/LiteModeChip";
import { WarHistoryAnalogModal } from "@/components/globe/WarHistoryAnalogModal";
import { LeadTimeTrackRecordModal } from "@/components/globe/LeadTimeTrackRecordModal";
import { EspionageModal } from "@/components/globe/espionage/EspionageModal";
import type { NavSelection } from "@/data/navRegions";
import type { ChromeKeywordSuggestion, ChromeSearchHit } from "@/lib/chromeSearch";
import type { SearchDoc } from "@/lib/unifiedSearch";
import type { CommandPaletteActionId } from "@/lib/commandPaletteActions";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { dockBadgeHint, leadershipDockBadge } from "@/lib/leadership/dockBadge";
import type { EntryGate } from "@/components/globe/types";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { ViewerMode } from "@/lib/viewPackages";
import type { ChromeCoachStep } from "@/components/ChromeOnboardingCoach";
import { t } from "@/lib/uiStrings";
import { rightMetricsAlwaysOpen as shouldAlwaysShowRightMetrics } from "@/lib/firstScreenLayout";
import { brandName } from "@/lib/brand";
import { zc } from "@/lib/uiStack";
import { ImmersionDigitalClock } from "@/components/ImmersionDigitalClock";
import { ExitLinks } from "@/components/nav/ExitLinks";
import { LineIcon } from "@/components/ui/LineIcon";
import { openDeepReport } from "@/lib/deepReportOpen";
import { openProEarlyBirdModal, requestEmailLeadPrompt } from "@/lib/betaFunnel";
import { usePredictionMarketFlashPulse } from "@/hooks/usePredictionMarketFlashPulse";

export interface DashboardTopChromeProps {
  intelSheetOpen: boolean;
  entryGate: EntryGate;
  showModePicker: boolean;
  viewerMode: ViewerMode;
  labelLanguage: LabelLanguage;
  handleNavNavigate: (selection: NavSelection) => void;
  liveUpdatedAt: string | null;
  dataGeneratedAt: string | null;
  liveStatus: "idle" | "loading" | "ok" | "error";
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  searchResults: ChromeSearchHit[];
  searchKeywordSuggestions?: ChromeKeywordSuggestion[];
  handleSearchSelect: (hit: ChromeSearchHit) => void;
  /** 통합 검색 — 공식 자료 결과를 골랐을 때 원문으로 */
  onOpenSearchDoc?: (doc: SearchDoc) => void;
  /** 통합 검색 — 예측 시장 결과를 골랐을 때 그 마켓 열기 */
  onOpenSearchMarket?: (market: PolymarketMarket) => void;
  isCompactUi: boolean;
  isTabletUi?: boolean;
  setAskLayersOpen: Dispatch<SetStateAction<boolean>>;
  handleViewerModeChange: (mode: ViewerMode) => void;
  globeRef: RefObject<MapGlobeMethods>;
  getSceneForShare: () => {
    mode: ViewerMode;
    lat: number;
    lng: number;
    altitude: number;
    prefs: LayerPrefs;
    asOf?: string | null;
  } | null;
  setChromeCoachStep: Dispatch<SetStateAction<ChromeCoachStep | null>>;
  setShowFeatureGuide: Dispatch<SetStateAction<boolean>>;
  /** 메뉴 「투어」 — 도움말의 「화면 투어 시작」과 같은 8단계 투어를 연다 */
  onStartFirstVisitTour: () => void;
  /**
   * @deprecated 상단 「장면으로 들어가기」를 없애며 쓰지 않는다.
   * GlobeDashboard가 아직 넘기고 있지만 그 파일은 다른 PR이 잡고 있어 이 PR에서는 넘김을 정리하지 않는다.
   */
  onSceneStart?: () => void;
  /** 「항로 위험도」 독 칸과 창을 둘지 (기본 둔다) */
  showRouteRiskEntry?: boolean;
  onRouteRiskShownOnGlobe?: (lat: number, lng: number) => void;
  onOpenSources?: () => void;
  /** 「매일 아침 메일로 받기」 — 신청 창을 연다 (데스크톱) */
  onOpenBriefingSignup?: () => void;
  onOpenPurposeJob?: () => void;
  onOpenSettings?: () => void;
  onOpenData?: () => void;
  onOpenControlsGuide?: () => void;
  /** 위성(Cesium) 모드 — MapLibre globeRef 대신 이 캡처 사용 */
  captureFrameOverride?: () => Promise<HTMLCanvasElement | null>;
  recordClip?: () => Promise<void>;
  recordClipBusy?: boolean;
  /** 가운데~우상단 고정 — DEFCON / 공급망 압력 + 시계 */
  wtiScore?: number | null;
  wtiDelta?: number | null;
  wtiAsOf?: string | null;
  wtiIsEstimate?: boolean | null;
  showSesChip?: boolean;
  showGscpi?: boolean;
  /** 해협 통과량 패널에서 해협을 누를 때 — 지구본을 그 좌표로 옮긴다 (unifiedFlyTo) */
  onFlyToCoords?: (lat: number, lng: number, altitude?: number) => void;
  /** 좌측 레일 슬롯 — OverlayHost가 포털하거나 children 대신 비움 */
  leftRailSlotId?: string;
  /** 거시 요약본 창 토글 */
  macroBriefingOpen?: boolean;
  onToggleMacroBriefing?: () => void;
  /** 관측대 soft unlock — ViewModeSwitcher 잠금 표시 */
  /** 검색 아래. 지정학의 전쟁 흐름 네 갈래. */
  belowNav?: ReactNode;
  /**
   * 상단에 늘 보이는 4모드 스위처 — `1 시장 · 2 예측 | 3 전황 · 4 인프라` 한 줄과 1줄 부제.
   * GlobeDashboard가 `TopModeSwitcher`를 넘긴다. 없으면 상단 스트립은 예전 그대로다.
   */
  topModeSwitcher?: ReactNode;
  /** 상단 스트립 오른쪽 — 예측 시장 칩(확률·변동). 시계 왼쪽에 놓는다 */
  polymarketChip?: ReactNode;
  /**
   * 상단 오른쪽의 어두운 상황 알약 — 「외교 3 · 교전 5 ▾」.
   * 예전에는 검색 아래 베이지 상자(belowNav)였는데, 그 상자가 위쪽을 네 줄로 밀어냈다.
   */
  situationPill?: ReactNode;
  /** 메뉴 안에 넣을 보조 도구 — 정치일정·분기점 쪽지처럼 늘 펼칠 필요 없는 것 */
  menuExtras?: ReactNode;
  /** 내 색인함이 열려 있는가 — 독의 색인함 단추가 켜진 모양이 된다 */
  myIndexOpen?: boolean;
  onToggleMyIndex?: () => void;
  /** 내 색인함 창 — 열려 있을 때만 그린다 */
  myIndexPanel?: ReactNode;
  /** 속보 수신함(실시간 속보 데스크)이 열려 있는가 — 독 맨 위 「속보」 칸의 선택 표시가 된다 */
  liveDeskOpen?: boolean;
  onToggleLiveDesk?: () => void;
  /**
   * 조직도·인물동향을 지구본을 내리지 않고 그 위에 창으로 연다(2026-12-19
   * "인물조직도에서 지구본으로 나가면 로딩이 또 걸림"). 페이지 이동을 하면 지구본이
   * 언마운트되고 돌아올 때 로딩이 처음부터 다시 걸린다. 없으면 예전처럼 /leadership으로 이동한다.
   */
  onOpenLeadership?: () => void;
  /**
   * 상황실(Situation Room) 창이 열려 있는가 — 왼쪽 독 「상황실」 칸의 선택 표시가 되고,
   * 메뉴 항목과 독 아이콘이 같은 창을 연다(2026-12-20).
   */
  crinkWatchOpen?: boolean;
  onOpenCrinkWatch?: () => void;
  /**
   * 예측시장 보조 창(작은 보드 · MarketMoversCard)이 열려 있는가 — 독 「예측시장」 칸의 선택 표시에
   * 함께 쓴다.
   */
  marketBoardOpen?: boolean;
  /**
   * 예측시장 큰 창(호가창 · 폴리마켓·칼시 · 매크로 데스크)이 열려 있는가 — 독 칸의 선택 표시와
   * 깜빡임 해제에 쓴다.
   */
  predictionMarketOpen?: boolean;
  /**
   * 독 「예측시장」 칸 누름 — 2026-12-22 지시 "예측시장은 바로 큰창이 열리도록" —
   * 작은 보드를 여는 대신 예측시장 큰 창을 바로 연다. 작은 보드는 큰 창 안 「보조 창」 단추가 연다.
   */
  onOpenPredictionMarket?: () => void;
  /** 저사양(ultra-lite) 모드 — 예측시장 칸의 시장 Flash 깜빡임을 정지 점으로 바꾼다 */
  ultraLite?: boolean;
  /**
   * 라이트 모드(저사양) 원클릭 토글 — GlobeDashboard `handleUltraLiteToggle` 그대로.
   * 넓은 화면은 상단 바 오른쪽 칩, 좁은 화면(compact)은 ☰ 메뉴 안 항목이다.
   */
  onUltraLiteToggle?: (on: boolean) => void;
  /**
   * 인류 전쟁사 패턴 창이 지금 사안으로 TOP 3를 고를 때 쓰는 글 — 최근 속보 제목을 합친 것.
   * 없으면 검색어·신호 칩으로 고르거나 아카이브 기본 3건을 보여 준다.
   */
  warHistoryContext?: string | null;
  /** ⌘K 커맨드 팔레트 — 최신 유효 UKMTO 피격 공문 A4 (없으면 undefined=미노출) */
  onOpenUkmtoAlertA4?: () => void;
  /** ⌘K 커맨드 팔레트 — 지형 ↔ 인텔 지도 전환 */
  onToggleBasemap?: () => void;
  /** ⌘K 커맨드 팔레트 — 한국어 ↔ English 전환 */
  onToggleLanguage?: () => void;
  /** ⌘K 커맨드 팔레트 — 하단 속보 피드 확장 창 [기업] 탭 */
  onOpenCorporateNews?: () => void;
  /** ⌘K 커맨드 팔레트 — 시그널 데스크 열기 */
  onOpenSignalDesk?: () => void;
}

/**
 * 상단 크롬 + 왼쪽 독 — LTR 읽기 순서.
 *
 * 1) 왼쪽 독: 예측 시장 · 항로 위험도 · 심층 보고 · 조직도 · 내 색인함
 *    (레이어 서랍 단추는 2026-12-15에 빠졌다 — 전선·군용기·민항기·선박·구름 다섯은
 *     지구본 위 칩으로 꺼내 두었고, 나머지 레이어는 「무엇을 볼까요 → 직접 설정」에서 연다)
 * 2) 상단 한 줄: [☰ 메뉴] ……… [상황 알약] [시계]
 * 3) 검색 줄: 렌즈(Job) + 통합 검색 + 묻기 + 아카이브
 *
 * 2026-12-14 이전에는 상단에 네 줄이 쌓였다: 도구 줄(메뉴·나가기·조직도·심층·개요·레이어·
 * 항로 위험도·메일·시계), 렌즈 줄, 검색 줄, 베이지 상황 상자. 지구본 위 하늘이 그만큼 가려졌고,
 * 같은 기능이 두 곳(상단 바·메뉴)에 겹쳐 있었다. 이제 글자 단추는 메뉴와 독으로 나누고,
 * 상단에는 메뉴·검색·상황 알약·시계만 남긴다.
 */
export const DashboardTopChrome = memo(function DashboardTopChrome({
  intelSheetOpen,
  entryGate,
  showModePicker,
  viewerMode,
  labelLanguage,
  handleNavNavigate,
  liveUpdatedAt,
  dataGeneratedAt,
  liveStatus,
  query,
  setQuery,
  searchResults,
  handleSearchSelect,
  searchKeywordSuggestions = [],
  onOpenSearchDoc,
  onOpenSearchMarket,
  isCompactUi,
  isTabletUi = false,
  setAskLayersOpen,
  handleViewerModeChange,
  globeRef,
  getSceneForShare,
  setShowFeatureGuide,
  onStartFirstVisitTour,
  showRouteRiskEntry = true,
  onRouteRiskShownOnGlobe,
  onOpenSources,
  onOpenBriefingSignup,
  onOpenLeadership,
  crinkWatchOpen,
  onOpenCrinkWatch,
  onOpenPurposeJob,
  onOpenSettings,
  onOpenData,
  onOpenControlsGuide,
  captureFrameOverride,
  recordClip,
  recordClipBusy = false,
  wtiScore = null,
  wtiDelta = null,
  wtiAsOf = null,
  wtiIsEstimate = null,
  showSesChip = true,
  showGscpi = true,
  onFlyToCoords,
  leftRailSlotId = "chrome-left-rail-slot",
  macroBriefingOpen = false,
  onToggleMacroBriefing,
  belowNav,
  topModeSwitcher,
  polymarketChip,
  situationPill,
  menuExtras,
  myIndexOpen = false,
  onToggleMyIndex,
  myIndexPanel,
  liveDeskOpen = false,
  onToggleLiveDesk,
  marketBoardOpen = false,
  predictionMarketOpen = false,
  onOpenPredictionMarket,
  ultraLite = false,
  onUltraLiteToggle,
  warHistoryContext = null,
  onOpenUkmtoAlertA4,
  onToggleBasemap,
  onToggleLanguage,
  onOpenCorporateNews,
  onOpenSignalDesk,
}: DashboardTopChromeProps) {
  /**
   * 예측시장 칸 깜빡임 — 시장 관련 Flash가 뜨면 왼쪽 독 「예측시장」이 잠깐 깜빡인다.
   * 큰 창이나 보조 창을 열면 지운다. 모션 줄이기·저사양이면 정지 점만 남긴다.
   */
  const pmFlashPulse = usePredictionMarketFlashPulse({
    acknowledged: marketBoardOpen || predictionMarketOpen,
    ultraLite,
  });
  const [rightMetricsPinned, setRightMetricsPinned] = useState(false);
  // 「항로 위험도」 창 — 독 단추와 메뉴 항목이 같은 창을 열도록 여기서 상태를 쥔다
  const [routeRiskOpen, setRouteRiskOpen] = useState(false);
  // 인류 전쟁사 패턴 분석 창 — 왼쪽 독 「전쟁사」 칸이 여닫고, 지구본 위 정중앙에 선다
  const [warHistoryOpen, setWarHistoryOpen] = useState(false);
  // 선행 적중 기록(Track Record) — 독 「적중」 칸·☰ 메뉴·시차 레이더 띠의 「적중 기록」이 같은 창을 연다
  const [leadTimeRecordOpen, setLeadTimeRecordOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setLeadTimeRecordOpen(true);
    window.addEventListener(LEAD_TIME_RECORD_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(LEAD_TIME_RECORD_OPEN_EVENT, onOpen);
  }, []);
  // 「첩보전」 — 3대 진영 정보기관 상황판. 독 칸과 ☰ 메뉴가 같은 창을 연다
  const [espionageOpen, setEspionageOpen] = useState(false);
  // 상황실 동향 카드에서 연결된 첩보전 사건을 바로 열 때 쓰는 초기 대상
  const [espionageTarget, setEspionageTarget] = useState<EspionageOpenTarget>(null);
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<EspionageOpenTarget>).detail;
      setEspionageTarget(detail ?? null);
      setEspionageOpen(true);
    };
    window.addEventListener(ESPIONAGE_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ESPIONAGE_OPEN_EVENT, onOpen);
  }, []);
  /**
   * ⌘K 자연어 커맨드 팔레트에 넘기는 실제 핸들러.
   * 핸들러가 없는 칸은 아예 넣지 않아 팔레트에 가짜 액션이 뜨지 않는다.
   */
  const paletteActionHandlers = useMemo(() => {
    const handlers: Partial<Record<CommandPaletteActionId, () => void>> = {};
    if (onOpenUkmtoAlertA4) handlers["ukmto-a4"] = onOpenUkmtoAlertA4;
    if (onToggleBasemap) handlers["toggle-basemap"] = onToggleBasemap;
    if (onUltraLiteToggle && !isCompactUi) handlers["toggle-lite"] = () => onUltraLiteToggle(!ultraLite);
    if (onToggleLanguage) handlers["toggle-language"] = onToggleLanguage;
    if (onOpenLeadership) handlers["open-leadership"] = onOpenLeadership;
    if (onOpenPredictionMarket) handlers["open-prediction-market"] = onOpenPredictionMarket;
    if (onOpenCorporateNews) handlers["open-corporate-news"] = onOpenCorporateNews;
    if (onOpenSignalDesk) handlers["open-signal-desk"] = onOpenSignalDesk;
    return handlers;
  }, [
    onOpenUkmtoAlertA4,
    onToggleBasemap,
    onUltraLiteToggle,
    ultraLite,
    isCompactUi,
    onToggleLanguage,
    onOpenLeadership,
    onOpenPredictionMarket,
    onOpenCorporateNews,
    onOpenSignalDesk,
  ]);
  if (intelSheetOpen) return null;

  const chromeVisible = entryGate === null && !showModePicker;
  if (!chromeVisible) return null;

  const en = labelLanguage === "en";
  /** 데스크톱: 지정학·지경학 우측 지표를 호버 없이 상시 공개. 모바일·태블릿은 peep 유지(첫 화면 지구본 자리 확보). */
  const rightMetricsAlwaysOpen = shouldAlwaysShowRightMetrics({ isCompactUi, isTabletUi });
  const showShippingRail =
    viewerMode === "economy" && !isCompactUi && !isTabletUi;

  const showBriefing =
    LAB_UI &&
    Boolean(onToggleMacroBriefing);

  /** 메뉴 안 항목 — 평평한 목록에 맞춘 클래스 (flat 모드의 UtilityChromeMenu와 같은 결) */
  const menuItem =
    "flex w-full items-center gap-2 rounded-[2px] px-2.5 py-1.5 text-left text-meta text-cv-text2 transition hover:bg-cv-amber/10 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

  /**
   * 왼쪽 세로 독. 상단 바에 있던 글자 단추들이 여기로 내려왔다.
   * id는 상단 바 시절의 이름을 그대로 쓴다 — e2e·검증 스크립트·투어가
   * 그 이름으로 이 단추를 찾기 때문이다.
   * 레이어 단추(`#layer-panel-toggle`)는 2026-12-15에 독에서 뺐다 — 다섯 레이어는
   * 지구본 위 칩(`#external-layer-chips`)이 맡는다.
   */
  const leadershipBadge = leadershipDockBadge();
  /** Figma 「독 개선안」 순서: 속보 → 항로 → 심층 → 조직도 → 색인함 → 예측시장(맨 아래 칸) */
  const dockItems: LeftDockItem[] = [
    ...(onToggleLiveDesk
      ? [
          {
            id: "dock-live-desk",
            group: "live" as const,
            label: en ? "Flash" : "속보",
            hint: en
              ? "Live flash desk — verified breaking flashes as they arrive"
              : "실시간 속보 데스크 — 지금 들어오는 교차검증 속보",
            icon: FlashIcon,
            active: liveDeskOpen,
            onPress: onToggleLiveDesk,
          } satisfies LeftDockItem,
        ]
      : []),
    ...(showRouteRiskEntry
      ? [
          {
            id: "route-risk-open",
            group: "live" as const,
            label: en ? "Route" : "항로",
            hint: en
              ? "Route risk — check hazards between any two ports"
              : "항로 위험도 — 두 항구를 잇는 항로의 위험 구간 확인",
            icon: RouteIcon,
            onPress: () => setRouteRiskOpen(true),
          } satisfies LeftDockItem,
        ]
      : []),
    ...(onOpenCrinkWatch
      ? [
          {
            id: "dock-crink-watch",
            group: "live" as const,
            label: en ? "Situation" : "상황실",
            hint: en
              ? "Situation Room — China, Russia, Iran, North Korea (CRINK): diplomacy, nuclear, sabotage"
              : "상황실 — 중국·러시아·이란·북한(CRINK) 외교·핵·사보타주",
            icon: CrinkWatchIcon,
            active: crinkWatchOpen,
            onPress: onOpenCrinkWatch,
          } satisfies LeftDockItem,
        ]
      : []),
    {
      id: "deep-report-open",
      group: "analysis" as const,
      label: en ? "Deep" : "심층",
      hint: en
        ? "Deep report — background, evidence and outlook as a paper"
        : "심층 보고서 — 사건의 배경·근거·전망을 논문형으로",
      icon: ReportIcon,
      onPress: () => openDeepReport(),
    },
    {
      id: "dock-war-history",
      group: "analysis" as const,
      label: en ? "History" : "전쟁사",
      hint: en
        ? "War history patterns — past images, pre-war omens, counter-thesis"
        : "전쟁사 패턴 — 과거 전쟁 사례·전조·반례 비교",
      icon: WarHistoryIcon,
      active: warHistoryOpen,
      onPress: () => setWarHistoryOpen((open) => !open),
    },
    {
      id: "dock-espionage",
      group: "analysis" as const,
      label: en ? "Espionage" : "첩보전",
      hint: en
        ? "Three-bloc espionage desk — West · Neutral · Adversary services"
        : "첩보전 — 서방·중립·반서방 3대 진영 정보기관 상황판",
      icon: EspionageIcon,
      active: espionageOpen,
      onPress: () => setEspionageOpen((open) => !open),
    },
    {
      id: "dock-leadership",
      group: "analysis" as const,
      label: en ? "People" : "조직도",
      hint: dockBadgeHint(leadershipBadge, en),
      icon: OrgIcon,
      // 지구본 위 창으로 연다(지구본을 내리지 않는다) — 없으면 예전처럼 페이지로 간다
      href: onOpenLeadership ? undefined : "/leadership",
      onPress: onOpenLeadership,
      badge: leadershipBadge.count,
    },
    ...(onToggleMyIndex
      ? [
          {
            id: "my-index-toggle",
            group: "analysis" as const,
            label: en ? "Index" : "색인함",
            hint: en ? "My index — highlights, notes, saved documents" : "내 색인함 — 형광펜·메모·저장한 문서",
            icon: IndexIcon,
            active: myIndexOpen,
            onPress: onToggleMyIndex,
          } satisfies LeftDockItem,
        ]
      : []),
    // 선행 적중 기록(Track Record) — 선행신호가 후속 속보보다 얼마나 먼저였는지 실측 로그
    {
      id: "dock-lead-time-record",
      group: "analysis" as const,
      label: en ? "Track" : "적중",
      hint: en
        ? "Lead-time track record — how far ahead of the news earlier signals fired"
        : "선행 적중 기록 — 선행신호가 후속 속보보다 얼마나 먼저였는지 실측 로그",
      icon: TrackIcon,
      active: leadTimeRecordOpen,
      onPress: () => setLeadTimeRecordOpen((open) => !open),
    },
    // 예측시장은 맨 아래. 숫자가 늘 움직여서 맨 위에 두면 눈이 거기로 먼저 간다
    // 2026-12-22: 이 칸을 누르면 작은 보드가 아니라 예측시장 큰 창(호가창 · 폴리마켓·칼시 · 매크로 데스크)을
    // 「폴리마켓·칼시」 칸으로 바로 연다(지시 "예측시장은 바로 큰창이 열리도록").
    // 작은 보드(MarketMoversCard: 오늘 움직인 사안·호가창·선물옵션환율·방산주식·M2·유동성·매크로 데스크)는
    // 큰 창 머리의 「보조 창」 단추가 여닫는다(지시 "기존 작은 창은 큰 창의 보조창으로 킬 수 있게").
    // 시장 관련 Flash가 뜨면 이 칸이 잠깐 깜빡인다(pulse).
    {
      id: "dock-polymarket",
      group: "market" as const,
      label: en ? "Markets" : "예측시장",
      hint: en
        ? "Prediction markets — Polymarket · Kalshi odds, orderbook, defense stocks"
        : "예측시장 — 폴리마켓·칼시 확률과 시장 호가창·방산주식",
      icon: MarketIcon,
      active: marketBoardOpen || predictionMarketOpen,
      onPress: onOpenPredictionMarket,
      pulse: pmFlashPulse.mode,
    },
  ].filter((item) => Boolean(item.onPress || item.href));

  return (
    <>
      {/* 우측 지표 — 열리면 nav 위. 3D 라이브에서는 숨김 */}
      {LAB_UI ? (
      <HoverSideDrawer
        side="right"
        peepLabel={
          rightMetricsAlwaysOpen
            ? undefined
            : en
              ? "Metrics"
              : "지표"
        }
        zIndexClass={zc("nav")}
        forceOpen={rightMetricsAlwaysOpen || rightMetricsPinned}
      >
        <ModeGlobalIndexChip
          viewerMode={viewerMode}
          lang={labelLanguage}
          wtiScore={wtiScore}
          wtiDelta={wtiDelta}
          wtiAsOf={wtiAsOf}
          wtiIsEstimate={wtiIsEstimate}
          showSesChip={showSesChip}
          showGscpi={showGscpi}
          dense={isCompactUi || isTabletUi}
          showShippingRail={showShippingRail}
          embedded
          onPanelOpenChange={setRightMetricsPinned}
          onFlyToCoords={onFlyToCoords}
        />
      </HoverSideDrawer>
      ) : null}

      <LeftIconDock en={en} items={dockItems} hidden={isCompactUi} />
      {myIndexOpen && myIndexPanel ? myIndexPanel : null}
      {warHistoryOpen ? (
        <WarHistoryAnalogModal
          open={warHistoryOpen}
          onClose={() => setWarHistoryOpen(false)}
          lang={labelLanguage}
          liveContext={warHistoryContext}
        />
      ) : null}
      {leadTimeRecordOpen ? (
        <LeadTimeTrackRecordModal
          open={leadTimeRecordOpen}
          onClose={() => setLeadTimeRecordOpen(false)}
          lang={labelLanguage}
        />
      ) : null}
      {espionageOpen ? (
        <EspionageModal
          open={espionageOpen}
          onClose={() => {
            setEspionageOpen(false);
            setEspionageTarget(null);
          }}
          lang={labelLanguage}
          onFlyTo={onFlyToCoords}
          initialCardId={espionageTarget?.cardId ?? null}
          initialAgencyId={espionageTarget?.agencyId ?? null}
        />
      ) : null}

      <HoverNav
        viewerMode={viewerMode}
        onNavigate={handleNavNavigate}
        lastUpdated={liveUpdatedAt || dataGeneratedAt || null}
        liveStatus={liveStatus}
        query={query}
        onQueryChange={setQuery}
        searchResults={searchResults}
        keywordSuggestions={searchKeywordSuggestions}
        onSearchSelect={handleSearchSelect}
        onOpenDoc={onOpenSearchDoc}
        onOpenMarket={onOpenSearchMarket}
        onKeywordSelect={setQuery}
        compact={isCompactUi}
        showDesktopToolsSlot={false}        onAskLayersOpen={() => setAskLayersOpen(true)}
        askLayersLabel={t("askLayersButton", labelLanguage)}
        labelLanguage={labelLanguage}
        paletteActionHandlers={paletteActionHandlers}
        belowNav={belowNav}
        leadingSlot={
          LAB_UI ? (
            <ViewModeSwitcher
              mode={viewerMode}
              onChange={handleViewerModeChange}
            />
          ) : null
        }
        aboveNav={
          <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1">
            {/* LTR: 메뉴(좌) ……… 상황 알약 · 시계(우) */}
            <div className="flex min-w-0 items-center gap-2">
              {/* 좌상단 「메뉴」 — 도구·출구·보조 정보가 모두 이 안에 산다 */}
              <TopMenuDropdown
                lang={labelLanguage}
                triggerId="chrome-menu-peep"
              >
                {(closeMenu) => (
                  <div className="space-y-1">
                    <UtilityChromeMenu
                      lang={labelLanguage}
                      showProTip
                      menuAlign="left"
                      flat
                      onAction={closeMenu}
                      captureFrame={
                        captureFrameOverride ??
                        (async () => (await globeRef.current?.captureFrame()) ?? null)
                      }
                      recordClip={recordClip}
                      recordClipBusy={recordClipBusy}
                      getScene={getSceneForShare}
                      onTour={onStartFirstVisitTour}
                      onHelp={() => setShowFeatureGuide(true)}
                      onOpenSources={onOpenSources}
                      onOpenPurposeJob={onOpenPurposeJob}
                      onOpenSettings={onOpenSettings}
                      onOpenData={onOpenData}
                      onOpenControlsGuide={onOpenControlsGuide}
                      siteName={brandName(labelLanguage)}
                      footerLink={
                        en
                          ? { href: "/korea", label: "Korea brief" }
                          : undefined
                      }
                    />

                    {/* 분기점·정치일정 — 전에는 검색 아래 베이지 상자였다 */}
                    {menuExtras ? (
                      <div className="border-t border-cv-termLine pt-1.5">{menuExtras}</div>
                    ) : null}

                    {/* 첩보전 — 3대 진영 정보기관 상황판 (모바일 ☰ 메뉴 포함) */}
                    <button
                      type="button"
                      id="espionage-open"
                      onClick={() => {
                        setEspionageOpen(true);
                        closeMenu();
                      }}
                      className={menuItem}
                      aria-haspopup="dialog"
                      aria-label={en ? "Open the espionage desk" : "첩보전 창 열기"}
                    >
                      <LineIcon name="eye" />
                      <span>{en ? "Espionage · three blocs" : "첩보전 · 3대 진영"}</span>
                    </button>
                    {/* 상황실 — 모바일 ☰ 메뉴에서도 여는 문 (데스크톱은 왼쪽 독과 같은 창) */}
                    {onOpenCrinkWatch ? (
                      <button
                        type="button"
                        id="crink-watch-open"
                        data-crink-menu-open
                        data-situation-room-open
                        onClick={() => {
                          onOpenCrinkWatch();
                          closeMenu();
                        }}
                        className={`${menuItem} text-cv-amberText`}
                        aria-haspopup="dialog"
                        aria-label={en ? "Open Situation Room" : "상황실 열기"}
                      >
                        <span aria-hidden>☢</span>
                        <span>{en ? "Situation Room" : "상황실"}</span>
                      </button>
                    ) : null}

                    {/* 선행 적중 기록 — 모바일 ☰ 메뉴에서도 여는 문 (데스크톱은 왼쪽 독 「적중」과 같은 창) */}
                    <button
                      type="button"
                      id="lead-time-record-open"
                      onClick={() => {
                        setLeadTimeRecordOpen(true);
                        closeMenu();
                      }}
                      className={menuItem}
                      aria-haspopup="dialog"
                      aria-label={en ? "Open the lead-time track record" : "선행 적중 기록 열기"}
                    >
                      <LineIcon name="clock" />
                      <span>{en ? "Lead-time track record" : "선행 적중 기록"}</span>
                    </button>

                    {/* 라이트 모드(저사양) — 좁은 화면(compact)에서는 상단 툴바 대신 이 메뉴 항목이 입구다 */}
                    {onUltraLiteToggle ? (
                      <LiteModeChip
                        lang={labelLanguage}
                        on={ultraLite}
                        onToggle={onUltraLiteToggle}
                        variant="menu"
                        onAfterToggle={closeMenu}
                      />
                    ) : null}

                    {/* 오늘 한눈에 — 도구 줄의 단추를 메뉴 항목으로 */}
                    {showBriefing ? (
                      <button
                        type="button"
                        id="macro-briefing-toggle"
                        onClick={() => {
                          onToggleMacroBriefing?.();
                          closeMenu();
                        }}
                        className={menuItem}
                        aria-pressed={macroBriefingOpen}
                        aria-haspopup="dialog"
                        aria-label={en ? "Toggle today’s overview" : "오늘 한눈에 창 토글"}
                      >
                        <span aria-hidden>◎</span>
                        <span>{en ? "Today at a glance" : "오늘 한눈에"}</span>
                      </button>
                    ) : null}

                    {/* 매일 아침 메일 — 상단에서 빼고 메뉴 안에서 같은 id로 */}
                    {onOpenBriefingSignup ? (
                      <button
                        type="button"
                        id="briefing-signup-open"
                        onClick={() => {
                          onOpenBriefingSignup();
                          closeMenu();
                        }}
                        className={`${menuItem} text-cv-amberText`}
                        aria-haspopup="dialog"
                        aria-label={en ? "Get the morning briefing by email" : "매일 아침 브리핑 메일 받기"}
                      >
                        <LineIcon name="mail" />
                        <span>{en ? "Morning email" : "매일 아침 메일"}</span>
                      </button>
                    ) : null}

                    {/* 알림·브리핑 손잡이 — A4 횟수와 상관없이 한 줄 이메일 리드 배너를 지금 띄운다 */}
                    <button
                      type="button"
                      id="email-lead-prompt-open"
                      onClick={() => {
                        requestEmailLeadPrompt();
                        closeMenu();
                      }}
                      className={menuItem}
                      aria-haspopup="dialog"
                      aria-label={en ? "Get alerts and the morning briefing" : "알림·브리핑 받기"}
                    >
                      <LineIcon name="mail" />
                      <span>{en ? "Alerts & briefing" : "알림·브리핑 받기"}</span>
                    </button>

                    {/* 다른 화면으로 나가는 문 — 상단 스트립을 걷어 내고 여기로 모았다 */}
                    <div className="flex flex-wrap items-center gap-1 border-t border-cv-termLine pt-1.5">
                      <ExitLinks
                        screen="globe"
                        lang={labelLanguage}
                        linkClassName="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/50 hover:text-cv-amberText"
                        exitLinkClassName="rounded-[2px] border border-cv-amber/50 bg-cv-amber/10 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber/80 hover:bg-cv-amber/20"
                        omitKorea={en}
                        omitExit
                      />
                      {onOpenLeadership ? (
                        <button
                          type="button"
                          onClick={onOpenLeadership}
                          className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/50 hover:text-cv-amberText"
                          data-nav-exit="leadership"
                          data-nav-exit-from="globe"
                        >
                          {en ? "Org chart & people" : "주요국 조직도 및 인물동향"}
                        </button>
                      ) : (
                        <Link
                          href="/leadership"
                          className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/50 hover:text-cv-amberText"
                          data-nav-exit="leadership"
                          data-nav-exit-from="globe"
                        >
                          {en ? "Org chart & people" : "주요국 조직도 및 인물동향"}
                        </Link>
                      )}
                      <Link
                        href="/corrections"
                        className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/50 hover:text-cv-amberText"
                        data-nav-exit="corrections"
                        data-nav-exit-from="globe"
                      >
                        {en ? "Corrections log" : "정정 기록"}
                      </Link>
                      <Link
                        href={en ? "/sources?lang=en" : "/sources"}
                        className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/50 hover:text-cv-amberText"
                        data-nav-exit="sources"
                        data-nav-exit-from="globe"
                      >
                        {en ? "Sources and limits" : "출처와 한계"}
                      </Link>
                      <Link
                        href="/lead-record"
                        className="rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termMuted transition hover:border-cv-amber/50 hover:text-cv-amberText"
                        data-nav-exit="lead-record"
                        data-nav-exit-from="globe"
                      >
                        {en ? "Market lead record (this device)" : "시장 선행 기록(내 기기)"}
                      </Link>
                    </div>

                    {/* DashboardOverlayHost가 포털로 넣는 왼쪽 레일 — 접힌 동안에도 마운트 유지 */}
                    <div
                      id={leftRailSlotId}
                      className="cv-desktop-only mt-1 flex w-full flex-col items-start gap-2 border-t border-cv-termLine pt-2"
                    />
                  </div>
                )}
              </TopMenuDropdown>
              {/* 나가기는 메뉴에 숨기지 않고 메뉴 옆에 바로 둔다(2026-12-16) */}
              <ExitLinks
                screen="globe"
                lang={labelLanguage}
                linkClassName=""
                exitLinkClassName="rounded-[2px] border border-cv-amber/50 bg-cv-amber/10 px-2 py-1 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-amberText transition hover:border-cv-amber/80 hover:bg-cv-amber/20"
                onlyExit
              />
            </div>
            {topModeSwitcher ? (
              <div
                data-top-mode-switcher-host
                className={
                  isCompactUi
                    ? "order-last flex w-full justify-center"
                    : "order-none flex min-w-0 flex-1 justify-center"
                }
              >
                {topModeSwitcher}
              </div>
            ) : null}
            <div className="flex shrink-0 items-center gap-2">
              {/* 라이트 모드(저사양) 상시 칩 — 버벅이면 여기서 바로 켜고 끈다. 좁은 화면은 ☰ 메뉴 안에 있다 */}
              {!isCompactUi && onUltraLiteToggle ? (
                <LiteModeChip
                  lang={labelLanguage}
                  on={ultraLite}
                  onToggle={onUltraLiteToggle}
                />
              ) : null}
              {/*
               * 예측시장 전체 창·급변 카드의 훅(PolymarketNavChip). 독이 보이는 데스크톱에서는 단추 없이
               * (headless) 숨은 자리에 마운트해 두고 보드 안 「전체 창」이 연다. 독이 숨는
               * 컴팩트 화면에서는 예전처럼 이 자리의 칩이 전체 창을 연다.
               */}
              {/* 베타 퍼널 4단 — 눈에 띄지 않는 PRO · EARLY BIRD 배지. 누르면 얼리버드·Pro 비교 창 */}
              <button
                type="button"
                data-beta-pro-badge
                onClick={() => openProEarlyBirdModal()}
                aria-label={
                  en
                    ? "Beta Early Bird — $29/mo for the first 2 months, $49/mo after"
                    : "베타 얼리버드 — 첫 2개월 $29/월, 이후 $49/월"
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-cv-amber/50 bg-cv-amber/10 px-1.5 py-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
              >
                <span>PRO</span>
                <span aria-hidden className="text-[#22d3ee]">
                  {"//"}
                </span>
                <span className="text-cv-termText2">{isCompactUi ? "$29" : en ? "EARLY BIRD $29" : "얼리버드 $29"}</span>
              </button>
              {polymarketChip ? (
                <div className={isCompactUi ? "flex items-center" : "hidden"} data-polymarket-topbar-host>
                  {polymarketChip}
                </div>
              ) : null}
              {/*
               * 공습경보·알림·팁·음소거 자리. 전에는 `showDesktopToolsSlot`이 검색 줄 위에
               * 별도 줄을 하나 더 만들었다. 여기 오른쪽 끝에 붙여 줄을 늘리지 않는다.
               * 공습경보는 메뉴로 숨기면 안 되는 것이라 작은 칩으로 남긴다.
               */}
              {!isCompactUi ?
                <div
                  id="hover-nav-desktop-tools"
                  className="flex items-center gap-1"
                  aria-label={en ? "Air alerts and tips" : "공습경보·꿀팁"}
                /> : null}
              {situationPill}
              <ImmersionDigitalClock lang={labelLanguage} variant="top" />
            </div>
          </div>
        }
      />

      {showRouteRiskEntry && routeRiskOpen ? (
        <RouteRiskDialog
          lang={labelLanguage}
          onClose={() => setRouteRiskOpen(false)}
          onShowRoute={onRouteRiskShownOnGlobe}
        />
      ) : null}
    </>
  );
});
