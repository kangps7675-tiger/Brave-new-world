"use client";

import Link from "next/link";
import { LAB_UI } from "@/lib/labFlag";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { useState } from "react";
import { HoverNav } from "@/components/HoverNav";
import { ViewModeSwitcher } from "@/components/ViewModeSwitcher";
import { UtilityChromeMenu } from "@/components/UtilityChromeMenu";
import { RouteRiskDialog } from "@/components/globe/RouteRiskDialog";
import { ModeGlobalIndexChip } from "@/components/ModeGlobalIndexChip";
import { HoverSideDrawer } from "@/components/HoverSideDrawer";
import { TopMenuDropdown } from "@/components/TopMenuDropdown";
import type { NavSelection } from "@/data/navRegions";
import type { ChromeKeywordSuggestion, ChromeSearchHit } from "@/lib/chromeSearch";
import type { EntryGate } from "@/components/globe/types";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { ViewerMode } from "@/lib/viewPackages";
import type { ChromeCoachStep } from "@/components/ChromeOnboardingCoach";
import { t } from "@/lib/uiStrings";
import { brandName } from "@/lib/brand";
import { zc } from "@/lib/uiStack";
import { ImmersionDigitalClock } from "@/components/ImmersionDigitalClock";
import { ExitLinks } from "@/components/nav/ExitLinks";
import { openDeepReport } from "@/lib/deepReportOpen";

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
  /**
   * @deprecated 상단 「장면으로 들어가기」를 없애며 쓰지 않는다.
   * GlobeDashboard가 아직 넘기고 있지만 그 파일은 다른 PR이 잡고 있어 이 PR에서는 넘김을 정리하지 않는다.
   */
  onSceneStart?: () => void;
  /** 「항로 위험도」 버튼·메뉴 항목을 둘지 (기본 둔다) */
  showRouteRiskEntry?: boolean;
  onRouteRiskShownOnGlobe?: (lat: number, lng: number) => void;
  onOpenSources?: () => void;
  /** 「매일 아침 메일로 받기」 — 신청 창을 연다 (데스크톱) */
  onOpenBriefingSignup?: () => void;
  onOpenPurposeJob?: () => void;
  onOpenLayers?: () => void;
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
  /** 좌측 레일 슬롯 — OverlayHost가 포털하거나 children 대신 비움 */
  leftRailSlotId?: string;
  /** 거시 요약본 창 토글 */
  macroBriefingOpen?: boolean;
  onToggleMacroBriefing?: () => void;
  /** 관측대 soft unlock — ViewModeSwitcher 잠금 표시 */
  /** 검색 아래. 지정학의 전쟁 흐름 네 갈래. */
  belowNav?: ReactNode;
  /** 상단 스트립 오른쪽 — 예측 시장 칩(확률·변동). 시계 왼쪽에 놓는다 */
  polymarketChip?: ReactNode;
}

/**
 * 상단 크롬 + 우측 서랍 — LTR 읽기 순서.
 * 1) 좌: 「메뉴」 버튼 (누르면 반투명 드롭다운 — 레이어·설정·출처·왼쪽 레일 위젯)
 * 2) 상단 스트립: 메뉴 → 나가기 → 주요국 조직도 → 보조 도구 → 시계(상태)
 * 3) 검색 행: 렌즈(Job) → 찾기 → 묻기 → 아카이브(영토·역사·허브)
 * 4) 우: 지표 칩 (데스크톱 상시 / 모바일 peep)
 */
export function DashboardTopChrome({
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
  isCompactUi,
  isTabletUi = false,
  setAskLayersOpen,
  handleViewerModeChange,
  globeRef,
  getSceneForShare,
  setChromeCoachStep,
  setShowFeatureGuide,
  showRouteRiskEntry = true,
  onRouteRiskShownOnGlobe,
  onOpenSources,
  onOpenBriefingSignup,
  onOpenPurposeJob,
  onOpenLayers,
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
  leftRailSlotId = "chrome-left-rail-slot",
  macroBriefingOpen = false,
  onToggleMacroBriefing,
  belowNav,
  polymarketChip,
}: DashboardTopChromeProps) {
  const [rightMetricsPinned, setRightMetricsPinned] = useState(false);
  // 「항로 위험도」 창 — 상단 버튼과 메뉴 항목이 같은 창을 열도록 여기서 상태를 쥔다
  const [routeRiskOpen, setRouteRiskOpen] = useState(false);
  if (intelSheetOpen) return null;

  const chromeVisible = entryGate === null && !showModePicker;
  if (!chromeVisible) return null;

  /** 데스크톱: 지정학·지경학 우측 지표를 호버 없이 상시 공개. 모바일은 peep 유지. */
  const rightMetricsAlwaysOpen = !isCompactUi;
  const showShippingRail =
    viewerMode === "economy" && !isCompactUi && !isTabletUi;

  const stripBtn =
    "whitespace-nowrap rounded-full border border-sky-200/30 bg-transparent px-3 py-1 text-meta font-medium tracking-wide text-sky-50/90 shadow-none backdrop-blur-none transition hover:border-sky-100/50 hover:bg-sky-400/10";

  /**
   * 랜딩으로 나가는 「나가기」 버튼 — 옆의 도구(레이어·장면으로 들어가기)와 같은 모양이면
   * 무엇을 하는 버튼인지 알 수 없다는 지적(2026-12-08)에 따라 테두리를 밝히고 바탕을 살짝 칠한다.
   * stripBtn과 겹치는 속성(border·bg·text 색)을 덮어써야 해서 조합하지 않고 통째로 따로 쓴다.
   */
  const stripExitBtn =
    "whitespace-nowrap rounded-full border border-sky-100/60 bg-sky-400/15 px-3 py-1 text-meta font-semibold tracking-wide text-sky-50 shadow-none backdrop-blur-none transition hover:border-sky-50/80 hover:bg-sky-400/25";

  const showBriefing =
    LAB_UI &&
    Boolean(onToggleMacroBriefing) &&
    viewerMode !== "history";

  /**
   * 메일 신청 — 지구본을 구경하다 나가는 사람이 가장 먼저 볼 자리.
   * 도구 버튼들과 섞이지 않도록 테두리·바탕을 채워 둔다.
   */
  const stripMailBtn =
    "whitespace-nowrap rounded-full border border-amber-200/70 bg-amber-400/20 px-3 py-1 text-meta font-semibold tracking-wide text-amber-50 shadow-none backdrop-blur-none transition hover:border-amber-100 hover:bg-amber-400/30";

  return (
    <>
      {/* 우측 지표 — 열리면 nav 위. 역사·3D 라이브에서는 숨김 */}
      {LAB_UI && viewerMode !== "history" ? (
      <HoverSideDrawer
        side="right"
        peepLabel={
          rightMetricsAlwaysOpen
            ? undefined
            : labelLanguage === "en"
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
        />
      </HoverSideDrawer>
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
        onKeywordSelect={setQuery}
        compact={isCompactUi}
        showDesktopToolsSlot={!isCompactUi}
        onAskLayersOpen={() => setAskLayersOpen(true)}
        askLayersLabel={t("askLayersButton", labelLanguage)}
        labelLanguage={labelLanguage}
        belowNav={belowNav}
        onHistoryMapOpen={LAB_UI ? () => handleViewerModeChange("history") : undefined}
        leadingSlot={
          LAB_UI ? (
            <ViewModeSwitcher
              mode={viewerMode}
              onChange={handleViewerModeChange}
            />
          ) : null
        }
        aboveNav={
          <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 bg-transparent py-0">
            {/* LTR: 보조 도구(좌) → 시계(우, 지표 옆) */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-2">
              {/* 좌상단 「메뉴」 — 왼쪽 가장자리 호버 서랍을 대신한다. 누르면 반투명 드롭다운이 내려온다. */}
              <TopMenuDropdown
                lang={labelLanguage}
                triggerId="chrome-menu-peep"
              >
                {(closeMenu) => (
                  <>
                    <UtilityChromeMenu
                      lang={labelLanguage}
                      showProTip={false}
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
                      onTour={() => setChromeCoachStep("nav")}
                      onHelp={() => setShowFeatureGuide(true)}
                      onOpenRouteRisk={() => setRouteRiskOpen(true)}
                      onOpenSources={onOpenSources}
                      onOpenPurposeJob={onOpenPurposeJob}
                      onOpenLayers={onOpenLayers}
                      onOpenSettings={onOpenSettings}
                      onOpenData={onOpenData}
                      onOpenControlsGuide={onOpenControlsGuide}
                      siteName={brandName(labelLanguage)}
                      footerLink={
                        labelLanguage === "en"
                          ? { href: "/korea", label: "Korea brief" }
                          : undefined
                      }
                    />
                    {/* DashboardOverlayHost가 포털로 넣는 왼쪽 레일 — 접힌 동안에도 마운트 유지 */}
                    <div
                      id={leftRailSlotId}
                      className="cv-desktop-only mt-1 flex w-full flex-col items-start gap-2 border-t border-sky-300/15 pt-2"
                    />
                  </>
                )}
              </TopMenuDropdown>
              {/* 다른 화면으로 나가는 출구 — 지구본에서 한국 시사점·랜딩으로 갈 길이 없었다.
                  좁은 폭에서도 먼저 보이도록 도구보다 앞에 둔다. 랜딩으로 나가는 문은
                  도구 버튼과 헷갈리지 않게 다른 테두리·바탕으로 그린다. */}
              <ExitLinks
                screen="globe"
                lang={labelLanguage}
                linkClassName={stripBtn}
                exitLinkClassName={stripExitBtn}
                omitKorea={labelLanguage === "en"}
              />
              {/* 주요국 조직도 — 도구 버튼 줄 안에 두어 시계·지표와 겹치지 않는다. */}
              {onOpenBriefingSignup && !isCompactUi ? (
                <button
                  type="button"
                  id="briefing-signup-open"
                  onClick={onOpenBriefingSignup}
                  className={stripMailBtn}
                  aria-haspopup="dialog"
                  aria-label={
                    labelLanguage === "en"
                      ? "Get the morning briefing by email"
                      : "매일 아침 브리핑 메일 받기"
                  }
                >
                  {labelLanguage === "en" ? "Morning email" : "매일 아침 메일"}
                </button>
              ) : null}
              <Link
                href="/leadership"
                className={stripBtn}
                data-nav-exit="leadership"
                data-nav-exit-from="globe"
                aria-label={labelLanguage === "en" ? "Open the org chart and people watch" : "주요국 조직도 및 인물동향 열기"}
              >
                {labelLanguage === "en" ? "Org chart & people" : "주요국 조직도 및 인물동향"}
              </Link>
              {/* 심층 보고 — 한 사안을 오른쪽 지면에서 길게 읽는다. 같은 문을 양피지 사건 파일 안에도 둔다. */}
              <button
                type="button"
                id="deep-report-open"
                onClick={() => openDeepReport(null)}
                className={stripBtn}
                aria-haspopup="dialog"
                aria-label={labelLanguage === "en" ? "Open the deep report" : "심층 보고 열기"}
              >
                {labelLanguage === "en" ? "Deep report" : "심층 보고"}
              </button>
              <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-sky-200/25" />
              {showBriefing ? (
                <button
                  type="button"
                  id="macro-briefing-toggle"
                  onClick={onToggleMacroBriefing}
                  className={`${stripBtn} ${
                    macroBriefingOpen
                      ? "border-sky-100/60 bg-sky-400/15 text-sky-50"
                      : ""
                  }`}
                  aria-pressed={macroBriefingOpen}
                  aria-haspopup="dialog"
                  aria-label={
                    labelLanguage === "en"
                      ? "Toggle today’s overview"
                      : "오늘 한눈에 창 토글"
                  }
                >
                  {labelLanguage === "en" ? "Overview" : "오늘 한눈에"}
                </button>
              ) : null}
              {onOpenLayers ? (
                <button
                  type="button"
                  id="layer-panel-toggle"
                  onClick={onOpenLayers}
                  className={stripBtn}
                  aria-haspopup="dialog"
                  aria-label={
                    labelLanguage === "en"
                      ? "Choose which layers to show on the map"
                      : "지도에 표시할 레이어 고르기"
                  }
                >
                  {labelLanguage === "en" ? "Layers" : "레이어"}
                </button>
              ) : null}
              <button
                type="button"
                id="route-risk-open"
                onClick={() => setRouteRiskOpen(true)}
                className={stripBtn}
                aria-haspopup="dialog"
                aria-label={
                  labelLanguage === "en"
                    ? "Open the route risk check for any two ports"
                    : "전 세계 두 항구의 항로 위험도 열기"
                }
              >
                ⚓ {labelLanguage === "en" ? "Route risk" : "항로 위험도"}
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {polymarketChip}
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
}
