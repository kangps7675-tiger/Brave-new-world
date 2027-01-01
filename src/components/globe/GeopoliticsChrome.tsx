"use client";

import { memo } from "react";
import { LAB_UI } from "@/lib/labFlag";
import dynamic from "next/dynamic";
import { DisputeZoneLegend } from "@/components/DisputeZoneLegend";
import { MapLegend } from "@/components/MapLegend";
import { LegendReopenButton } from "@/components/MapOverlayLegendPanel";
import { UkraineFrontLegend } from "@/components/UkraineFrontLegend";
import { GdeltAlertPanel } from "@/components/GdeltAlertPanel";
import { LocalAlertPanel } from "@/components/LocalAlertPanel";
import { TheaterIntelSidebar } from "@/components/TheaterIntelSidebar";
import { TheaterDetailCta } from "@/components/TheaterDetailCta";
import { ParchmentLetter } from "@/components/ParchmentLetter";
import { HubMonitorRail } from "@/components/HubMonitorRail";
import { AxisLinkChip } from "@/components/AxisLinkChip";
import { CorridorRailChip } from "@/components/CorridorRailChip";
import type { SelectedAxisLink } from "@/lib/axisLinkSelection";
import type { SelectedCorridor } from "@/lib/corridorSelection";
import type { HubBriefDoc } from "@/data/hubBriefs";
import type { AxisHubId } from "@/data/axisNetwork";
import type { NavSelection } from "@/data/navRegions";
import type { FrictionEpisode } from "@/data/frictionEpisodes";
import type { ScoredEvent } from "@/data/eventTiers";
import type { Selection } from "@/components/globe/types";
import {
  frictionParchmentParagraphs,
  type FrictionTimelineStage,
} from "@/data/frictionEpisodeDeep";
import { filterArmsForHub, type AxisArmsPayload } from "@/lib/axisArmsPaths";
import { isSipriArmsLensActive } from "@/lib/licensing/sipriPolicy";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PublicShipObservation } from "@/lib/shipMovements/types";
import { shipMovementParchmentParagraphs } from "@/lib/shipMovements/shipMovementBrief";
import type { TheaterFocusConfig, TheaterSidebarTab } from "@/lib/theaterFocus";
import type { BottomAlertPanel } from "@/lib/localOverlayPolicy";
import type { MenuCoreAlert } from "@/lib/regionFilter";
import type { DisputeAlert } from "@/lib/disputeAlerts";

/** P3-1: on-demand 패널 — 열릴 때만 청크 로드 */
const AxisArmsPanel = dynamic(
  () => import("@/components/AxisArmsPanel").then((m) => m.AxisArmsPanel),
  { ssr: false },
);
const AxisRegimePanel = dynamic(
  () => import("@/components/AxisRegimePanel").then((m) => m.AxisRegimePanel),
  { ssr: false },
);
const FrictionHistoryChrome = dynamic(
  () =>
    import("@/components/FrictionHistoryChrome").then((m) => m.FrictionHistoryChrome),
  { ssr: false },
);
const LivingConflictPanel = dynamic(
  () =>
    import("@/components/LivingConflictPanel").then((m) => m.LivingConflictPanel),
  { ssr: false },
);
const TelegramOsintPanel = dynamic(
  () => import("@/components/TelegramOsintPanel").then((m) => m.TelegramOsintPanel),
  { ssr: false },
);
import {
  TELEGRAM_CHANNEL_COUNT,
  type TelegramAlert,
} from "@/lib/telegramAlerts";
import type { TelegramFlyPlace } from "@/components/TelegramIntelFeed";
import type { ViinaLod } from "@/lib/viinaLod";
import { t } from "@/lib/uiStrings";

export type GeopoliticsHubChromeProps = {
  activeHubId: AxisHubId | null;
  hubFocusMode: NavSelection["focusMode"] | null;
  axisArmsPayload: AxisArmsPayload | null;
  hubBriefOpen: boolean;
  labelLanguage: LabelLanguage;
  onArmsClose: () => void;
  regimeSelectedEpisodeId: string | null;
  onRegimeSelectEpisode: (episode: FrictionEpisode) => void;
  onExitHistoryImmersion: () => void;
  historyImmersionActive: boolean;
  activeFrictionEpisode: FrictionEpisode | null;
  frictionActiveStageId: string | null;
  onSelectFrictionStage: (stage: FrictionTimelineStage) => void;
  onOpenFrictionBrief: () => void;
  onBackToFrictionList: () => void;
  isEconomyViewer: boolean;
  livingTaiwanOpen: boolean;
  onLivingTaiwanClose: () => void;
  onLivingTaiwanFlyToMap: (lat: number, lng: number, altitude: number) => void;
  selectedAxisLink?: SelectedAxisLink | null;
  onAxisLinkDismiss?: () => void;
  onAxisLinkHubBrief?: () => void;
  onAxisLinkArms?: () => void;
  onAxisLinkNews?: () => void;
  onAxisLinkHighlightArms?: () => void;
  armsHighlightPair?: { a: string; b: string } | null;
  selectedCorridor?: SelectedCorridor | null;
  onCorridorDismiss?: () => void;
};

export const GeopoliticsHubChrome = memo(function GeopoliticsHubChrome({
  activeHubId,
  hubFocusMode,
  axisArmsPayload,
  hubBriefOpen,
  labelLanguage,
  onArmsClose,
  regimeSelectedEpisodeId,
  onRegimeSelectEpisode,
  onExitHistoryImmersion,
  historyImmersionActive,
  activeFrictionEpisode,
  frictionActiveStageId,
  onSelectFrictionStage,
  onOpenFrictionBrief,
  onBackToFrictionList,
  isEconomyViewer,
  livingTaiwanOpen,
  onLivingTaiwanClose,
  onLivingTaiwanFlyToMap,
  selectedAxisLink = null,
  onAxisLinkDismiss,
  onAxisLinkHubBrief,
  onAxisLinkArms,
  onAxisLinkNews,
  onAxisLinkHighlightArms,
  armsHighlightPair = null,
  selectedCorridor = null,
  onCorridorDismiss,
}: GeopoliticsHubChromeProps) {
  return (
    <>
      {LAB_UI &&
      selectedCorridor &&
      !selectedAxisLink &&
      !hubBriefOpen &&
      hubFocusMode !== "regime" &&
      hubFocusMode !== "arms" &&
      !historyImmersionActive ? (
        <CorridorRailChip
          corridor={selectedCorridor}
          lang={labelLanguage}
          onDismiss={() => onCorridorDismiss?.()}
        />
      ) : null}

      {LAB_UI &&
      selectedAxisLink &&
      !hubBriefOpen &&
      hubFocusMode !== "regime" &&
      hubFocusMode !== "arms" &&
      !historyImmersionActive ? (
        <AxisLinkChip
          link={selectedAxisLink}
          lang={labelLanguage}
          onDismiss={() => onAxisLinkDismiss?.()}
          onHubBrief={() => onAxisLinkHubBrief?.()}
          onArms={() => onAxisLinkArms?.()}
          onNews={() => onAxisLinkNews?.()}
          onHighlightArmsDeals={() => onAxisLinkHighlightArms?.()}
        />
      ) : null}

      {LAB_UI &&
      isSipriArmsLensActive() &&
      activeHubId &&
      hubFocusMode === "arms" &&
      axisArmsPayload &&
      !hubBriefOpen ? (
        <AxisArmsPanel
          hubId={activeHubId}
          deals={filterArmsForHub(axisArmsPayload, activeHubId).deals}
          citation={axisArmsPayload.citation}
          lang={labelLanguage}
          highlightPair={armsHighlightPair}
          onClose={onArmsClose}
        />
      ) : null}

      {LAB_UI && hubFocusMode === "regime" && !hubBriefOpen && !regimeSelectedEpisodeId ? (
        <AxisRegimePanel
          hubId={activeHubId}
          selectedEpisodeId={regimeSelectedEpisodeId}
          lang={labelLanguage}
          onSelectEpisode={onRegimeSelectEpisode}
          onClose={onExitHistoryImmersion}
        />
      ) : null}

      {historyImmersionActive && activeFrictionEpisode && !hubBriefOpen ? (
        <FrictionHistoryChrome
          episode={activeFrictionEpisode}
          lang={labelLanguage}
          activeStageId={frictionActiveStageId}
          onSelectStage={onSelectFrictionStage}
          onExitHistory={onExitHistoryImmersion}
          onOpenBrief={onOpenFrictionBrief}
          onBackToList={onBackToFrictionList}
        />
      ) : null}

      {LAB_UI && !isEconomyViewer && livingTaiwanOpen ? (
        <LivingConflictPanel
          lang={labelLanguage}
          open={livingTaiwanOpen}
          onClose={onLivingTaiwanClose}
          onFlyToMap={onLivingTaiwanFlyToMap}
        />
      ) : null}
    </>
  );
});

export type GeopoliticsMapChromeProps = {
  isEconomyViewer: boolean;
  regionNavSelection: NavSelection | null;
  selected: Selection | null;
  intelSheetOpen: boolean;
  showLeftPanel: boolean;
  theaterFocusConfig: TheaterFocusConfig | null;
  onTheaterDetailClick: () => void;
  ukraineFrontLegendEngaged: boolean;
  showUkraineControl: boolean;
  ukraineControlDate: string | null;
  viinaLodMode: ViinaLod["mode"];
  showAnyDisputeOverlay: boolean;
  showDisputeLegendPanel: boolean;
  isUkraineTheaterFocus: boolean;
  onCloseDisputeLegend: () => void;
  onReopenDisputeLegend: () => void;
  telegramMiniPanelVisible: boolean;
  telegramAlerts: TelegramAlert[];
  telegramLive: boolean;
  telegramStatus: "idle" | "loading" | "ok" | "error" | "stub" | "waiting";
  telegramNeedsAuth: boolean;
  telegramSessionExists: boolean;
  telegramEmbedMode: boolean;
  isCompactUi: boolean;
  onCloseTelegram: () => void;
  onTelegramFlyToPlace?: (place: TelegramFlyPlace) => void;
  bottomAlertPanel: BottomAlertPanel;
  gdeltMenuCoreAlerts: MenuCoreAlert[];
  gdeltLoading: boolean;
  gdeltError: string | null;
  onGdeltAlertSelect: (alert: MenuCoreAlert) => void;
  onCloseGdeltPanel: () => void;
  localDisputeAlerts: DisputeAlert[];
  isLoading: boolean;
  loadError: string | null;
  onLocalAlertSelect: (alert: DisputeAlert) => void;
  onCloseLocalPanel: () => void;
  labelLanguage: LabelLanguage;
  /** P3-6: 활성 레이어 범례 */
  showGdeltWar?: boolean;
  showGdeltDiplomatic?: boolean;
  showGdeltProtests?: boolean;
  showUsCarriers?: boolean;
  deployedCarrierCount?: number;
};

export const GeopoliticsMapChrome = memo(function GeopoliticsMapChrome({
  isEconomyViewer,
  regionNavSelection,
  selected,
  intelSheetOpen,
  showLeftPanel,
  theaterFocusConfig,
  onTheaterDetailClick,
  ukraineFrontLegendEngaged,
  showUkraineControl,
  ukraineControlDate,
  viinaLodMode,
  showAnyDisputeOverlay,
  showDisputeLegendPanel,
  isUkraineTheaterFocus,
  onCloseDisputeLegend,
  onReopenDisputeLegend,
  telegramMiniPanelVisible,
  telegramAlerts,
  telegramLive,
  telegramStatus,
  telegramNeedsAuth,
  telegramSessionExists,
  telegramEmbedMode,
  isCompactUi,
  onCloseTelegram,
  onTelegramFlyToPlace,
  bottomAlertPanel,
  gdeltMenuCoreAlerts,
  gdeltLoading,
  gdeltError,
  onGdeltAlertSelect,
  onCloseGdeltPanel,
  localDisputeAlerts,
  isLoading,
  loadError,
  onLocalAlertSelect,
  onCloseLocalPanel,
  labelLanguage,
  showGdeltWar = false,
  showGdeltDiplomatic = false,
  showGdeltProtests = false,
  showUsCarriers = false,
  deployedCarrierCount = 0,
}: GeopoliticsMapChromeProps) {
  return (
    <>
      {regionNavSelection &&
      !isEconomyViewer &&
      !selected &&
      !intelSheetOpen &&
      theaterFocusConfig ? (
        <TheaterDetailCta
          label={labelLanguage === "en" ? theaterFocusConfig.ctaLabelEn : theaterFocusConfig.ctaLabel}
          hint={t("theaterCtaHint", labelLanguage)}
          onClick={onTheaterDetailClick}
        />
      ) : null}

      {!isEconomyViewer ? (
        <UkraineFrontLegend
          visible={
            ukraineFrontLegendEngaged &&
            showUkraineControl &&
            !intelSheetOpen &&
            !showLeftPanel &&
            (!selected || selected.kind === "neptun-threat")
          }
          dockLow={ukraineFrontLegendEngaged && showUkraineControl}
          controlDate={ukraineControlDate}
          lodLabel={
            viinaLodMode === "hidden"
              ? "줌인 필요"
              : viinaLodMode === "overview"
                ? "점령 개요"
                : "상세"
          }
        />
      ) : null}
      {!isEconomyViewer ? (
        <DisputeZoneLegend
          open={
            showAnyDisputeOverlay &&
            showDisputeLegendPanel &&
            !isUkraineTheaterFocus &&
            !showLeftPanel &&
            !selected &&
            !regionNavSelection
          }
          onClose={onCloseDisputeLegend}
        />
      ) : null}
      {/*
        2026-12-27 겹침 수리 — 예전에는 이 범례 줄도 `.cv-bottom-chrome-above-stack`을 썼다.
        하단 기둥(「▴ 레이어 · 상태」 + 면책 한 줄, DashboardOverlayHost)과 같은 앵커·같은 z-20이라
        범례 알약이 기둥 뒤에 깔려 글자가 잘렸다. 이제 기둥 실제 높이(`--bottom-slim-stack-height`)만큼
        위로 올려 세운다(`.cv-bottom-chrome-above-slim`).
      */}
      {!intelSheetOpen &&
        !showLeftPanel &&
        !selected &&
        !regionNavSelection &&
        !isUkraineTheaterFocus && (
          <div className="cv-bottom-chrome-above-slim pointer-events-none z-20 flex flex-wrap items-center justify-center gap-2">
            {isEconomyViewer ? (
              <MapLegend variant="economy" defaultOpen={false} />
            ) : (
              <>
                <MapLegend
                  variant="conflict"
                  defaultOpen={false}
                  deployedCarrierCount={showUsCarriers ? deployedCarrierCount : 0}
                  visible={{
                    carriers: showUsCarriers && deployedCarrierCount > 0,
                    gdelt: showGdeltWar || showGdeltDiplomatic || showGdeltProtests,
                    war: showGdeltWar,
                    diplomatic: showGdeltDiplomatic,
                    protest: showGdeltProtests,
                    fresh: showGdeltWar || showGdeltDiplomatic || showGdeltProtests,
                  }}
                />
                {showAnyDisputeOverlay && !showDisputeLegendPanel && (
                  <LegendReopenButton
                    label="전쟁·외교 긴장 범례"
                    accent="orange"
                    onClick={onReopenDisputeLegend}
                  />
                )}
              </>
            )}
          </div>
        )}
      {telegramMiniPanelVisible && (
        <TelegramOsintPanel
          alerts={telegramAlerts}
          live={telegramLive}
          liveStatus={telegramStatus}
          needsAuth={telegramNeedsAuth}
          sessionExists={telegramSessionExists}
          embedMode={telegramEmbedMode}
          channelCount={TELEGRAM_CHANNEL_COUNT}
          onClose={onCloseTelegram}
          compactUi={isCompactUi}
          onFlyToPlace={onTelegramFlyToPlace}
        />
      )}
      {!isEconomyViewer &&
        !isUkraineTheaterFocus &&
        !selected &&
        !regionNavSelection &&
        !isCompactUi &&
        bottomAlertPanel === "gdelt" && (
          <GdeltAlertPanel
            alerts={gdeltMenuCoreAlerts}
            liveStatus={gdeltLoading ? "loading" : gdeltError ? "error" : "ok"}
            errorMessage={gdeltError}
            onSelect={onGdeltAlertSelect}
            onClose={onCloseGdeltPanel}
            lang={labelLanguage}
          />
        )}
      {!isEconomyViewer &&
        !isUkraineTheaterFocus &&
        !selected &&
        !regionNavSelection &&
        bottomAlertPanel === "local" && (
          <LocalAlertPanel
            alerts={localDisputeAlerts}
            dataStatus={isLoading ? "loading" : loadError ? "error" : "ok"}
            errorMessage={loadError}
            onSelect={onLocalAlertSelect}
            onClose={onCloseLocalPanel}
          />
        )}
    </>
  );
});

export type GeopoliticsSidebarChromeProps = {
  regionNavSelection: NavSelection | null;
  isEconomyViewer: boolean;
  selected: Selection | null;
  showLeftPanel: boolean;
  labelLanguage: LabelLanguage;
  theaterFocusConfig: TheaterFocusConfig | null;
  regionFilteredEvents: ScoredEvent[];
  telegramAlerts: TelegramAlert[];
  telegramLive: boolean;
  telegramStatus: "idle" | "loading" | "ok" | "error" | "stub" | "waiting";
  telegramNeedsAuth: boolean;
  telegramSessionExists: boolean;
  telegramEmbedMode: boolean;
  theaterSidebarTab: TheaterSidebarTab;
  onClearRegionNav: () => void;
  onFlyToCoords: (lat: number, lng: number, altitude?: number) => void;
  onSelectGdeltEvent: (event: ScoredEvent) => void;
};

export const GeopoliticsSidebarChrome = memo(function GeopoliticsSidebarChrome({
  regionNavSelection,
  isEconomyViewer,
  selected,
  showLeftPanel,
  labelLanguage,
  theaterFocusConfig,
  regionFilteredEvents,
  telegramAlerts,
  telegramLive,
  telegramStatus,
  telegramNeedsAuth,
  telegramSessionExists,
  telegramEmbedMode,
  theaterSidebarTab,
  onClearRegionNav,
  onFlyToCoords,
  onSelectGdeltEvent,
}: GeopoliticsSidebarChromeProps) {
  // 서태평양은 전용 패널이 관련 기사/에피소드를 담당 — 무관한 GDELT/RSS 사이드바 억제
  const focus = regionNavSelection?.focusMode;
  if (
    !regionNavSelection ||
    regionNavSelection.hubId ||
    focus === "westpac-pulse" ||
    isEconomyViewer ||
    selected ||
    showLeftPanel
  ) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        aria-label={t("ariaCloseRegionNews", labelLanguage)}
        className="absolute inset-0 z-[500] bg-black/20 lg:bg-black/10"
        onClick={onClearRegionNav}
      />
      <aside className="intel-panel intel-sidebar-right z-[600] flex min-h-0 flex-col overflow-hidden p-4">
        {theaterFocusConfig ? (
          <TheaterIntelSidebar
            selection={regionNavSelection}
            newsTheater={theaterFocusConfig.newsTheater}
            telegramRegion={theaterFocusConfig.telegramRegion}
            gdeltEvents={regionFilteredEvents}
            telegramAlerts={telegramAlerts}
            telegramLive={telegramLive}
            telegramStatus={telegramStatus}
            telegramNeedsAuth={telegramNeedsAuth}
            telegramSessionExists={telegramSessionExists}
            telegramEmbedMode={telegramEmbedMode}
            telegramChannelCount={TELEGRAM_CHANNEL_COUNT}
            initialTab={theaterSidebarTab}
            onClose={onClearRegionNav}
            onFlyToCoords={onFlyToCoords}
            onSelectGdeltEvent={onSelectGdeltEvent}
          />
        ) : null}
      </aside>
    </>
  );
});

export type GeopoliticsParchmentChromeProps = {
  labelLanguage: LabelLanguage;
  hubBriefDoc: HubBriefDoc | null;
  onCloseHubBrief: () => void;
  frictionEpisodeBrief: FrictionEpisode | null;
  onCloseFrictionBrief: () => void;
  shipMovementBriefTrack?: PublicShipObservation[] | null;
  shipMovementBriefFocusId?: string | null;
  onCloseShipMovementBrief?: () => void;
  /** CRINK hub — 우레일 전문 소스 */
  activeHubId?: AxisHubId | null;
};

export const GeopoliticsParchmentChrome = memo(function GeopoliticsParchmentChrome({
  labelLanguage,
  hubBriefDoc,
  onCloseHubBrief,
  frictionEpisodeBrief,
  onCloseFrictionBrief,
  shipMovementBriefTrack = null,
  shipMovementBriefFocusId = null,
  onCloseShipMovementBrief,
  activeHubId = null,
}: GeopoliticsParchmentChromeProps) {
  const shipBrief =
    shipMovementBriefTrack && shipMovementBriefTrack.length > 0
      ? shipMovementParchmentParagraphs(
          shipMovementBriefTrack,
          labelLanguage === "en" ? "en" : "ko",
          shipMovementBriefFocusId,
        )
      : null;

  return (
    <>
      {LAB_UI && activeHubId ? (
        <HubMonitorRail
          hubId={activeHubId}
          labelLanguage={labelLanguage}
          open
        />
      ) : null}

      {hubBriefDoc ? (
        <ParchmentLetter
          lang={labelLanguage}
          title={hubBriefDoc.title}
          paragraphs={hubBriefDoc.paragraphs}
          signOff={hubBriefDoc.signOff}
          ctaLabel={t("hubBriefCta", labelLanguage)}
          onContinue={onCloseHubBrief}
          playBreakingDispatch={hubBriefDoc.playBreakingDispatch}
          typewriter={hubBriefDoc.playBreakingDispatch}
          titleId="hub-brief-letter-title"
          zIndexClass="z-[700]"
        />
      ) : null}

      {frictionEpisodeBrief ? (
        <ParchmentLetter
          lang={labelLanguage}
          title={frictionEpisodeBrief.title}
          paragraphs={frictionParchmentParagraphs(frictionEpisodeBrief, labelLanguage)}
          signOff={
            labelLanguage === "en"
              ? `${frictionEpisodeBrief.historicalYear}${
                  frictionEpisodeBrief.yearEnd ? `–${frictionEpisodeBrief.yearEnd}` : ""
                }\nGlobe Observatory · friction brief`
              : `${frictionEpisodeBrief.historicalYear}${
                  frictionEpisodeBrief.yearEnd ? `–${frictionEpisodeBrief.yearEnd}` : ""
                }\n지구본 관측대 · 분쟁 외교사`
          }
          ctaLabel={t("hubBriefCta", labelLanguage)}
          onContinue={onCloseFrictionBrief}
          playBreakingDispatch
          typewriter
          historyHandFont
          titleId="friction-episode-letter-title"
          zIndexClass="z-[700]"
        />
      ) : null}

      {shipBrief ? (
        <ParchmentLetter
          lang={labelLanguage}
          title={shipBrief.title}
          paragraphs={shipBrief.paragraphs}
          signOff={shipBrief.signOff}
          ctaLabel={t("hubBriefCta", labelLanguage)}
          onContinue={() => onCloseShipMovementBrief?.()}
          playBreakingDispatch
          typewriter
          historyHandFont
          titleId="ship-movement-brief-letter-title"
          zIndexClass="z-[700]"
        />
      ) : null}
    </>
  );
});
