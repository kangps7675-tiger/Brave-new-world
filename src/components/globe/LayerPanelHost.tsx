"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Metric } from "@/components/globe/Metric";
import { LoadErrorBanner } from "@/components/LoadErrorBanner";
import { NeptunLayerPanel } from "@/components/NeptunLayerPanel";
import { LayerCategoryDraftHost } from "@/components/LayerCategoryDraftHost";
import { LayerPanelLanguagePicker } from "@/components/LayerPanelLanguagePicker";
import { UiFontPicker } from "@/components/UiFontPicker";
import { SoundMuteControl } from "@/components/SoundMuteControl";
import { LayerInfoHoverPanel } from "@/components/LayerInfoHoverPanel";
import {
  type LayerCategory,
  type LayerInfoHoverTarget,
} from "@/components/LayerCategoryPanel";
import { activeLayerCap, countActiveLayers } from "@/lib/layerExclusiveCap";
import { formatDateTime } from "@/components/globe/formatters";
import { buildLayerInfoHoverContent } from "@/lib/layerInfoHover";
import { t } from "@/lib/uiStrings";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { ScenarioPreset, ScenarioPresetId } from "@/lib/scenarioPresets";
import type { NeptunAlerts, NeptunLiveThreat } from "@/lib/neptun";
import type { NeptunStreamStatus } from "@/hooks/useNeptunStream";
import type { NeptunRenderMode } from "@/lib/neptunLod";
import type { ViinaLod } from "@/lib/viinaLod";
import { describeFeedMeta } from "@/lib/feedFreshness";
import type { VesselAirFeedMeta } from "@/components/globe/hooks/useLiveVesselAirPolling";

/** 레이어 패널 탭 (P1-3) — 성격이 다른 것을 한 서랍에 담지 않는다 */
export type LayerPanelTab = "layers" | "settings" | "data";

const LAYER_INFO_HOVER_CLEAR_MS = 120;

export type LayerPanelHostProps = {
  isCompactUi: boolean;
  /** tablet | desktop-wide 등 — 패널 폭·높이 조정 */
  isTabletUi?: boolean;
  isDesktopWideUi?: boolean;
  labelLanguage: LabelLanguage;
  /**
   * 부모가 탭을 고른다 (메뉴 → 레이어 / 설정 / 데이터).
   * 미지정 시 내부 state — 기본 「레이어」만.
   */
  activeTab?: LayerPanelTab;
  /** false면 탭바 숨김 — 사이드는 한 역할만 (기본) */
  showTabBar?: boolean;
  layerPanelDirty: boolean;
  onConfirmDraft: () => void;
  onCancelDraft: () => void;
  navHeaderLabel: string;
  layerPanelTitle: string;
  onClose: () => void;
  onLangDraftChange: (lang: LabelLanguage) => void;
  ultraLite: boolean;
  onUltraLiteToggle: (on: boolean) => void;
  /** 레이어·지도 호버 데이터 패널 */
  showLayerHoverInfo: boolean;
  onShowLayerHoverInfoToggle: (on: boolean) => void;
  draftPrefs: LayerPrefs;
  onOpenModePicker: () => void;
  onResetCheckboxSettings: () => void;
  /** 주제 프리셋 칩 — 비어 있거나 핸들러가 없으면 기존 체크박스 화면 그대로 */
  scenarioPresets?: ScenarioPreset[];
  onApplyScenarioPreset?: (id: ScenarioPresetId) => void;
  frozenPanelCategories: LayerCategory[] | null;
  layerPanelSessionKey: number;
  batchPending: boolean;
  isEconomyViewer: boolean;
  /** 역사 모드 — map 카테고리만 있으므로 그걸 자동 펼침 */
  showUkraineControl: boolean;
  onPanelDraftPatch: (patch: Partial<LayerPrefs>) => void;
  showNeptun: boolean;
  neptunThreats: NeptunLiveThreat[];
  neptunAlerts: NeptunAlerts;
  neptunLive: boolean;
  neptunStatus: NeptunStreamStatus;
  neptunServerTime?: string | null;
  neptunError?: string | null;
  neptunFetchEnabled: boolean;
  neptunRenderMode: NeptunRenderMode;
  onNeptunThreatSelect: (threat: NeptunLiveThreat) => void;
  transportLoading: boolean;
  transportError: string | null;
  globeLodLabel: string;
  viinaLodMode: ViinaLod["mode"];
  globePointsCount: number;
  aisLoading: boolean;
  showAis: boolean;
  onRefreshAis: () => void;
  aisError: string | null;
  syncBusy: boolean;
  syncRunning: boolean;
  onForceSync: () => void;
  gdeltEventsCount: number;
  disputesCount: number;
  railPathsCount: number;
  aisVesselsCount: number;
  milAircraftCount: number;
  civAircraftCount: number;
  /** AIS·ADS-B 응답의 실제 기준 시각·스테일 여부 — 데이터 탭에 지연 경고를 띄운다 */
  aisFeedMeta?: VesselAirFeedMeta | null;
  milFeedMeta?: VesselAirFeedMeta | null;
  civFeedMeta?: VesselAirFeedMeta | null;
  visibleFirmsFiresCount: number;
  countriesCount: number;
  labelPlacesCount: number;
  generatedAt: string;
  loadError: string | null;
};

/** 프리셋이 있을 때만 체크박스 목록을 「직접 고르기」 서랍 안으로 접는다. 없으면 그대로 펼쳐 둔다. */
function AdvancedLayerDrawer({
  enabled,
  label,
  children,
}: {
  enabled: boolean;
  label: string;
  children: ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <details className="mt-3 rounded-[2px] border border-cv-line/70 bg-cv-bg px-3 py-2" data-testid="layer-panel-advanced">
      <summary className="cursor-pointer select-none font-mono text-micro uppercase tracking-wider text-cv-text2">{label}</summary>
      {children}
    </details>
  );
}

/** 좌측 레이어 패널 — GlobeDashboard에서 추출 (분리 5단계) */
export const LayerPanelHost = memo(function LayerPanelHost({
  isCompactUi,
  isTabletUi = false,
  labelLanguage,
  activeTab,
  showTabBar = false,
  layerPanelDirty,
  onConfirmDraft,
  onCancelDraft,
  navHeaderLabel,
  layerPanelTitle,
  onClose,
  onLangDraftChange,
  ultraLite,
  onUltraLiteToggle,
  showLayerHoverInfo,
  onShowLayerHoverInfoToggle,
  draftPrefs,
  onOpenModePicker,
  onResetCheckboxSettings,
  scenarioPresets,
  onApplyScenarioPreset,
  frozenPanelCategories,
  layerPanelSessionKey,
  batchPending,
  isEconomyViewer,
  showUkraineControl,
  onPanelDraftPatch,
  showNeptun,
  neptunThreats,
  neptunAlerts,
  neptunLive,
  neptunStatus,
  neptunServerTime,
  neptunError,
  neptunFetchEnabled,
  neptunRenderMode,
  onNeptunThreatSelect,
  transportLoading,
  transportError,
  globeLodLabel,
  viinaLodMode,
  globePointsCount,
  aisLoading,
  showAis,
  onRefreshAis,
  aisError,
  syncBusy,
  syncRunning,
  onForceSync,
  gdeltEventsCount,
  disputesCount,
  railPathsCount,
  aisVesselsCount,
  milAircraftCount,
  civAircraftCount,
  aisFeedMeta = null,
  milFeedMeta = null,
  civFeedMeta = null,
  visibleFirmsFiresCount,
  countriesCount,
  labelPlacesCount,
  generatedAt,
  loadError,
}: LayerPanelHostProps) {
  /** 기본은 「레이어」 — 설정·데이터는 햄버거 메뉴에서 연다 */
  const [internalTab, setInternalTab] = useState<LayerPanelTab>("layers");
  const tab = activeTab ?? internalTab;
  const setTab = setInternalTab;
  const [layerInfoHover, setLayerInfoHover] = useState<LayerInfoHoverTarget | null>(null);
  const [activePresetId, setActivePresetId] = useState<ScenarioPresetId | null>(null);
  const hasPresets = (scenarioPresets?.length ?? 0) > 0 && Boolean(onApplyScenarioPreset);
  // 체크박스를 직접 만지면 프리셋 강조는 더 이상 맞지 않는다
  useEffect(() => {
    if (layerPanelDirty) setActivePresetId(null);
  }, [layerPanelDirty]);
  const clearHoverTimerRef = useRef<number | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (clearHoverTimerRef.current != null) {
      window.clearTimeout(clearHoverTimerRef.current);
      clearHoverTimerRef.current = null;
    }
  }, []);

  const handleLayerInfoHover = useCallback(
    (target: LayerInfoHoverTarget | null) => {
      if (!showLayerHoverInfo) return;
      clearHoverTimer();
      if (target) {
        setLayerInfoHover(target);
        return;
      }
      clearHoverTimerRef.current = window.setTimeout(() => {
        setLayerInfoHover(null);
        clearHoverTimerRef.current = null;
      }, LAYER_INFO_HOVER_CLEAR_MS);
    },
    [clearHoverTimer, showLayerHoverInfo],
  );

  useEffect(() => {
    if (!showLayerHoverInfo) setLayerInfoHover(null);
  }, [showLayerHoverInfo]);

  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.layerDrawer = "open";
    return () => {
      delete root.dataset.layerDrawer;
    };
  }, []);

  const layerInfoContent = useMemo(() => {
    if (!layerInfoHover) return null;
    return buildLayerInfoHoverContent(layerInfoHover.id, labelLanguage, {
      title: layerInfoHover.label,
      detail: layerInfoHover.detail,
    });
  }, [labelLanguage, layerInfoHover]);

  const panelLayoutClass = isTabletUi || isCompactUi
    ? "top-[4.75rem] max-h-[calc(100dvh-5.75rem)]"
    : // top-14(3.5rem) 아래에서 시작해 하단 크롬(날짜 막대·「오늘의 GTS」) 영역 위에서 끝난다.
      // 예전 100vh-5rem 은 하단 크롬 자리까지 내려가 그 위에 겹쳤다.
      "top-14 max-h-[calc(100dvh-3.5rem-var(--bottom-intel-stack-clearance,3.5rem)-1rem)]";

  return (
    <aside
      className={`intel-panel intel-sidebar-left pointer-events-auto absolute left-3 z-[600] flex flex-col rounded-[3px] shadow-2xl ${panelLayoutClass}`}
    >
      {/*
        고정 머리 — 제목·닫기·적용 확인은 스크롤해도 사라지지 않는다.
        aside 에는 overflow-hidden 을 걸지 않는다: 넓은 화면의 레이어 설명 카드가 서랍 오른쪽 바깥(left: 100%)에 뜨기 때문.
      */}
      <div className="flex shrink-0 flex-col gap-3 border-b border-cv-line/70 px-4 pb-3 pt-4">
      {layerPanelDirty ? (
        <div
          role="dialog"
          aria-label={t("layerApplyConfirm", labelLanguage)}
          className="-mx-1 rounded-[3px] border border-cv-focus bg-cv-layer px-3 py-2.5 shadow-lg"
        >
          <p className="text-body font-semibold text-cv-text">
            {t("layerApplyConfirm", labelLanguage)}
          </p>
          <p className="mt-0.5 text-meta text-cv-text2">
            {t("layerApplyConfirmHint", labelLanguage)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onConfirmDraft}
              className="rounded-[2px] border border-cv-focus bg-cv-focus/15 px-3 py-1.5 font-mono text-caption font-semibold text-cv-text hover:bg-cv-focus/25 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            >
              {t("layerApplyConfirmYes", labelLanguage)}
            </button>
            <button
              type="button"
              onClick={onCancelDraft}
              className="rounded-[2px] border border-cv-line/70 bg-transparent px-3 py-1.5 text-caption text-cv-text2 hover:border-cv-lineStrong hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            >
              {t("cancel", labelLanguage)}
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
            {navHeaderLabel}
          </p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-cv-text">
            {layerPanelTitle}
          </h1>
        </div>
        <button
          type="button"
          onClick={(event) => {
            // 닫기는 닫기만 한다 — 클릭이 지도로 새서 0.12 줌인이 터지지 않게 막는다
            event.stopPropagation();
            onClose();
          }}
          data-ui-dismiss
          className="rounded-[2px] border border-cv-line/70 px-2 py-1 font-mono text-micro text-cv-text3 hover:border-cv-focus hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          ✕
        </button>
      </div>

      {/* 탭바는 기본 숨김 — 햄버거에서 역할별로 연다. showTabBar로만 복구. */}
      {showTabBar ? (
      <div role="tablist" aria-label={t("layers", labelLanguage)} className="flex gap-1">
        {(["layers", "settings", "data"] as const).map((tabId) => {
          const active = tab === tabId;
          const label =
            tabId === "layers"
              ? t("layerTabLayers", labelLanguage)
              : tabId === "settings"
                ? t("layerTabSettings", labelLanguage)
                : t("layerTabData", labelLanguage);
          return (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(tabId)}
              className={`min-h-[var(--tap-target-min)] flex-1 rounded-[2px] border px-3 font-mono text-micro font-semibold uppercase tracking-wider transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus ${
                active
                  ? "border-cv-focus bg-cv-focus/15 text-cv-text"
                  : "border-cv-line/70 bg-cv-bg text-cv-text3 hover:border-cv-lineStrong hover:text-cv-text"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      ) : null}
      </div>

      {/* 안쪽 스크롤 — 얇은 스크롤바가 둥근 모서리 안쪽 여백에 머문다 */}
      <div className="intel-scroll-y intel-drawer-scroll flex min-h-0 flex-1 flex-col gap-4 px-4 pb-4 pt-3">

      {tab === "settings" ? (
      <>
      <LayerPanelLanguagePicker initialLang={labelLanguage} onChange={onLangDraftChange} />

      <UiFontPicker lang={labelLanguage} />

      <div className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-3">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("layerPerformance", labelLanguage)}</p>
        <p className="mt-1 text-meta text-cv-text3">
          {t("layerUltraLiteHint", labelLanguage).replace("{cap}", String(activeLayerCap(true)))}
        </p>
        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-[2px] border border-cv-line/70 bg-cv-layer px-3 py-2.5">
          <span className="text-xs text-cv-text">{t("layerUltraLiteToggle", labelLanguage)}</span>
          <input
            type="checkbox"
            className="h-4 w-4 accent-cv-focus"
            checked={ultraLite}
            onChange={(event) => onUltraLiteToggle(event.target.checked)}
          />
        </label>
        <p className="mt-2 text-meta text-cv-text3">
          {t("layerCapStatus", labelLanguage)
            .replace("{full}", String(activeLayerCap(false)))
            .replace("{active}", String(countActiveLayers(draftPrefs)))
            .replace("{cap}", String(activeLayerCap(ultraLite)))}
        </p>
      </div>

      <div className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-3">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
          {t("viewSettings", labelLanguage)}
        </p>
        <p className="mt-1 text-meta text-cv-text3">
          {t("viewSettingsHint", labelLanguage)}
        </p>
        <button
          type="button"
          onClick={onOpenModePicker}
          className="mt-3 w-full rounded-[2px] border border-cv-warn/50 bg-cv-warn/10 px-3 py-2 text-xs text-cv-warn transition hover:border-cv-warn hover:bg-cv-warn/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          {t("changeViewMode", labelLanguage)}
        </button>
        <button
          type="button"
          onClick={onResetCheckboxSettings}
          className="mt-2 w-full rounded-[2px] border border-cv-line/70 bg-cv-layer px-3 py-2 text-xs text-cv-text2 transition hover:border-cv-lineStrong hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          {t("resetCheckboxSettings", labelLanguage)}
        </button>
        <SoundMuteControl lang={labelLanguage} variant="panel" />
        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-[2px] border border-cv-line/70 bg-cv-layer px-3 py-2.5">
          <span className="min-w-0">
            <span className="block text-xs text-cv-text">
              {t("layerHoverInfoToggle", labelLanguage)}
            </span>
            <span className="mt-0.5 block text-meta text-cv-text3">
              {t("layerHoverInfoHint", labelLanguage)}
            </span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 shrink-0 accent-cv-focus"
            checked={showLayerHoverInfo}
            onChange={(event) => onShowLayerHoverInfoToggle(event.target.checked)}
          />
        </label>
      </div>
      </>
      ) : null}

      {tab === "layers" ? (
      <div className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-3">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
          {t("layers", labelLanguage)}
        </p>
        <p className="mt-1 text-meta text-cv-text3">{t("layerDraftHint", labelLanguage)}</p>
        {hasPresets ? (
          <div className="mt-3" data-testid="layer-panel-scenario-presets">
            <p className="text-xs text-cv-text3">
              {labelLanguage === "en" ? "Pick a topic" : "주제를 고르세요"}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {scenarioPresets!.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={labelLanguage === "en" ? preset.hintEn : preset.hintKo}
                    aria-pressed={active}
                    onClick={() => {
                      setActivePresetId(preset.id);
                      onApplyScenarioPreset?.(preset.id);
                    }}
                    className={`min-h-[var(--tap-target-min)] rounded-[2px] border px-3 text-caption font-medium transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus ${
                      active
                        ? "border-cv-focus bg-cv-focus/15 text-cv-text"
                        : "border-cv-line/70 bg-cv-bg text-cv-text2 hover:border-cv-lineStrong hover:text-cv-text"
                    }`}
                  >
                    {labelLanguage === "en" ? preset.labelEn : preset.labelKo}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-meta text-cv-text3">
              {labelLanguage === "en"
                ? "Choosing a topic turns on only its layers. Open “Pick layers yourself” below to adjust."
                : "주제를 고르면 그 주제에 맞는 레이어만 켜집니다. 직접 고르려면 아래 「직접 고르기」를 여세요."}
            </p>
          </div>
        ) : null}
        <div className="mt-3 grid gap-2" data-testid="layer-panel-maritime-links">
          <a href="/strikes" target="_blank" rel="noopener noreferrer"
            className="block rounded-[2px] border border-cv-line/70 bg-cv-bg px-3 py-2 text-xs text-cv-text2 hover:border-cv-focus hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus">
            {labelLanguage === "en" ? "Which ship was hit? · Strike cases ↗" : "어느 배가 맞았나 · 피격 사건 확인 ↗"}
            <span className="mt-1 block text-meta text-cv-text3">
              {labelLanguage === "en" ? "UKMTO alert + AIS track — opens in a new tab" : "UKMTO 경보 + AIS 항적 대조 — 새 탭에서 열기"}
            </span>
          </a>
          <a href="/chokepoints/bab-el-mandeb" target="_blank" rel="noopener noreferrer"
            className="block rounded-[2px] border border-cv-line/70 bg-cv-bg px-3 py-2 text-xs text-cv-text2 hover:border-cv-focus hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus">
            {labelLanguage === "en" ? "Sea area · war-risk premium & weather ↗" : "해역별 보험료 · 날씨 ↗"}
            <span className="mt-1 block text-meta text-cv-text3">
              {labelLanguage === "en" ? "Red Sea · Hormuz · Black Sea — opens in a new tab" : "홍해 · 호르무즈 · 흑해 — 새 탭에서 열기"}
            </span>
          </a>
        </div>
        {!isEconomyViewer ? (
          <a href="/missile-tracker" target="_blank" rel="noopener noreferrer"
            className="mt-3 block rounded-[2px] border border-cv-warn/50 bg-cv-bg px-3 py-2 text-xs text-cv-warn hover:border-cv-warn hover:bg-cv-warn/10 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus">
            {labelLanguage === "en" ? "DPRK missile reports · Compare & replay ↗" : "북한 미사일 발표 비교 · 경로 재생 ↗"}
            <span className="mt-1 block text-meta text-cv-text3">
              {labelLanguage === "en" ? "JCS · Japan MOD · Pentagon — opens in a new tab" : "합참 · 일본 방위성 · 펜타곤 — 새 탭에서 열기"}
            </span>
          </a>
        ) : null}
        <AdvancedLayerDrawer
          enabled={hasPresets}
          label={labelLanguage === "en" ? "Pick layers yourself (advanced)" : "직접 고르기 (고급)"}
        >
        <div className="mt-3 text-sm">
          {frozenPanelCategories ? (
            <LayerCategoryDraftHost
              key={layerPanelSessionKey}
              categories={frozenPanelCategories}
              ultraLite={ultraLite}
              batchStatus={
                layerPanelDirty
                  ? t("layerApplyConfirmHint", labelLanguage)
                  : batchPending
                    ? t("layerBatchApplying", labelLanguage)
                    : null
              }
              autoExpandCategoryId={
                isEconomyViewer ? "energy" : "conflict"
              }
              autoExpandWhen={isEconomyViewer || showUkraineControl}
              expandActiveCategories
              onPatch={onPanelDraftPatch}
              onLayerInfoHover={showLayerHoverInfo ? handleLayerInfoHover : undefined}
            />
          ) : (
            <p className="rounded-[2px] border border-cv-line/70 bg-cv-bg px-3 py-4 text-xs text-cv-text3">
              {t("layerListLoading", labelLanguage)}
            </p>
          )}
        </div>
        </AdvancedLayerDrawer>
        {showNeptun ? (
          <div className="mt-3">
            <NeptunLayerPanel
              threats={neptunThreats}
              alerts={neptunAlerts}
              live={neptunLive}
              liveStatus={neptunStatus}
              serverTime={neptunServerTime}
              error={neptunError}
              lang={labelLanguage}
              viewportHint={
                !neptunFetchEnabled
                  ? "우크라이나 극동부로 이동하거나 전선 레이어를 켜면 데이터를 불러옵니다."
                  : neptunRenderMode === "hidden"
                    ? "우크라이나 극동부로 이동하면 궤적이 표시됩니다."
                    : neptunRenderMode === "flat"
                      ? "개요 모드: 가벼운 평면 궤적. 더 가까이 줌인하면 상세 궤적이 나타납니다."
                      : neptunRenderMode === "low"
                        ? "저고도 궤적. 더 가까이 줌인하면 예측 항로가 표시됩니다."
                        : null
              }
              onSelectThreat={onNeptunThreatSelect}
            />
          </div>
        ) : null}
      </div>
      ) : null}

      {tab === "data" ? (
      <div className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-3">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
          {t("layerTabData", labelLanguage)}
        </p>
        <p className="mt-3 text-micro leading-4 text-cv-text3">
          GEM · TeleGeography · OurAirports · NGA WPI · Natural Earth
        </p>
        {transportLoading && (
          <p className="mt-2 text-xs leading-5 text-cv-text3">{t("layerRailLoading", labelLanguage)}</p>
        )}
        <p className="mt-2 text-xs leading-5 text-cv-text3">
          {t("layerCurrentScale", labelLanguage)}: {globeLodLabel}
          {showUkraineControl && viinaLodMode === "overview"
            ? ` · ${t("layerOccupationOverview", labelLanguage)}`
            : showUkraineControl && viinaLodMode === "hidden"
              ? ` · ${t("layerOccupationZoomIn", labelLanguage)}`
              : ""}{" "}
          · {t("layerEventCount", labelLanguage).replace("{n}", globePointsCount.toLocaleString())}
        </p>
        {transportError && <p className="mt-2 text-xs leading-5 text-cv-danger">{transportError}</p>}
        <button
          type="button"
          onClick={onRefreshAis}
          disabled={aisLoading || !showAis}
          className="mt-3 w-full rounded-[2px] border border-cv-info/50 bg-cv-info/10 px-3 py-2 text-xs text-cv-info transition hover:border-cv-info hover:bg-cv-info/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          {aisLoading ? t("layerAisRefreshing", labelLanguage) : t("layerAisRefresh", labelLanguage)}
        </button>
        {aisError && <p className="mt-2 text-xs leading-5 text-cv-danger">{aisError}</p>}
        <button
          type="button"
          onClick={onForceSync}
          disabled={syncBusy || syncRunning}
          className="mt-3 w-full rounded-[2px] border border-cv-warn/50 bg-cv-warn/10 px-3 py-2 text-xs text-cv-warn transition hover:border-cv-warn hover:bg-cv-warn/20 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          {syncBusy || syncRunning ? t("layerSnapshotSyncing", labelLanguage) : t("layerSnapshotSync", labelLanguage)}
        </button>
        <p className="mt-2 text-meta leading-5 text-cv-text3">
          {t("layerSnapshotNote", labelLanguage)}
        </p>
        {/* 「GDELT 실시간은 꺼 두었습니다」 등 내부 운영 사정 문구 제거 (P0-5).
            사용자에게 필요한 건 "이 데이터가 언제 것인가"이지 우리 설정이 아니다. */}
      </div>
      ) : null}

      {tab === "data" ? (
      <div className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-3">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">{t("layerDataStatus", labelLanguage)}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <Metric label="GDELT" value={gdeltEventsCount.toLocaleString()} />
          <Metric label={t("layerMetricDisputes", labelLanguage)} value={disputesCount.toLocaleString()} />
          <Metric label={t("layerMetricRail", labelLanguage)} value={railPathsCount.toLocaleString()} />
          <Metric label="AIS 선박" value={aisVesselsCount.toLocaleString()} />
          <Metric label="ADS-B mil" value={milAircraftCount.toLocaleString()} />
          <Metric label="ADS-B civ" value={civAircraftCount.toLocaleString()} />
          <Metric
            label={labelLanguage === "en" ? "NASA Satellite Thermal" : "미 항공우주국(NASA) 위성 열점"}
            value={visibleFirmsFiresCount.toLocaleString()}
          />
          <Metric label={t("layerMetricCountries", labelLanguage)} value={countriesCount.toLocaleString()} />
          <Metric label={t("layerMetricCityLabels", labelLanguage)} value={labelPlacesCount.toLocaleString()} />
        </dl>
        {(() => {
          const lang = labelLanguage === "en" ? "en" : "ko";
          const lines = [
            ["AIS", aisFeedMeta] as const,
            ["ADS-B mil", milFeedMeta] as const,
            ["ADS-B civ", civFeedMeta] as const,
          ]
            .map(([name, meta]) => {
              const text = describeFeedMeta(meta, lang, { label: lang === "en" ? "pos." : "위치" });
              return text ? `${name} ${text}` : null;
            })
            .filter((line): line is string => Boolean(line));
          const anyStale = Boolean(aisFeedMeta?.stale || milFeedMeta?.stale || civFeedMeta?.stale);
          if (lines.length === 0) return null;
          return (
            <p
              className={`mt-2 font-mono text-micro leading-5 ${anyStale ? "text-cv-warn" : "text-cv-text3"}`}
              data-feed-freshness
            >
              {lines.join(" · ")}
              {anyStale ? (lang === "en" ? " — stale snapshot, not live" : " — 실시간 아님(스테일 스냅샷)") : ""}
            </p>
          );
        })()}
        <p className="mt-3 text-meta leading-5 text-cv-text3">
          {t("layerGeneratedAt", labelLanguage)}: {formatDateTime(generatedAt)}
        </p>
        {/* 제거됨 (P0-5): QA 체크리스트("점멸 체크 A/B")와 구현 사정("데모 탐지")은
            개발자 메모다. 사용자 화면이 아니라 docs/에 있어야 한다.
            전쟁구역 산출 방식은 「출처·방법론」 패널에서 정식으로 설명한다. */}
      </div>
      ) : null}

      {/* 로드 실패는 어느 탭에서든 보여야 한다 */}
      {loadError ? <LoadErrorBanner message={loadError} className="mt-3" /> : null}

      {/* 좁은 화면 — 패널 안 sticky */}
      {showLayerHoverInfo && layerInfoContent ? (
        <div className="sticky bottom-0 z-10 -mx-1 mt-1 lg:hidden">
          <LayerInfoHoverPanel content={layerInfoContent} lang={labelLanguage} />
        </div>
      ) : null}
      </div>

      {showLayerHoverInfo && layerInfoContent ? (
        <>
          {/* 넓은 화면 — 서랍 오른쪽 바깥 */}
          <div className="pointer-events-none absolute left-[calc(100%+0.5rem)] top-14 z-10 hidden w-[min(18rem,28vw)] lg:block">
            <LayerInfoHoverPanel
              content={layerInfoContent}
              lang={labelLanguage}
              className="pointer-events-auto rounded-[3px] border border-cv-focus/50 bg-cv-layer px-3 py-2.5 text-xs shadow-xl"
            />
          </div>
        </>
      ) : null}
    </aside>
  );
});
