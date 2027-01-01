"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { BasemapMode } from "@/lib/basemapMode";
import { t } from "@/lib/uiStrings";
import {
  GLOBE_MODES,
  GLOBE_MODE_GROUPS,
  GLOBE_MODE_HOTKEY_HINT,
  detectGlobeMode,
  globeModeDesc,
  globeModeHotkeyFromEvent,
  globeModeLabel,
  globeModeTag,
  isModeDropdownEscapeKey,
  isOutsideModeDropdown,
  type GlobeModeId,
} from "@/lib/globeModes";
import {
  dismissGlobeModeNotice,
  getGlobeModeNotice,
  getServerGlobeModeNotice,
  subscribeGlobeModeNotice,
} from "@/lib/globeModeNotice";
import {
  getViinaReplayServerState,
  getViinaReplayState,
  startViinaReplay,
  stopViinaReplay,
  subscribeViinaReplay,
} from "@/lib/viinaReplayStore";
import { zc } from "@/lib/uiStack";
import { claimNonUrgentNotice } from "@/lib/nonUrgentNotices";

/** 1줄 토스트가 떠 있는 시간 */
const TOAST_MS = 2_800;

/**
 * 좌측 맨 위 단독 「모드 선택 ▸」 버튼과 우측으로 펼쳐지는 팝오버.
 *
 * - 목적별 모드 4개(1 시장 · 2 예측 | 3 전황 · 4 인프라)를 한 번에 맞추는 프리셋 — 레이어 적용은
 *   부모(`onSelectMode`)가 `globeModes.ts`의 패치로 한다. 이 컴포넌트는 고르기만 한다.
 * - 왼쪽 금융(`1 시장 · 2 예측`)과 오른쪽 지정학·물리(`3 전황 · 4 인프라`) 사이에 얇은 구분선을 긋는다.
 * - 구분선 아래에는 바탕 지도(인텔 / 지형)와 72시간 재생을 그대로 옮겨 둔다(같은 핸들러·같은 저장소).
 * - 닫혀 있을 때는 `모드 선택 ▸` 한 칸과 아주 작은 점(현재 모드 색)만 보인다. 기본(관측)이거나
 *   직접 맞춘 상태에서는 깜빡이지 않는다.
 * - 바깥 클릭·Esc로 닫히고, 입력창에 포커스가 없을 때 키보드 1 / 2 / 3 / 4로 모드를 바꾼다.
 * - 모드 전환 피드백은 상단 중앙 1.3초 HUD 토스트(`ModeTransitionHud`)가 맡는다.
 *
 * 자리: 지구본 위 왼쪽 맨 위(왼쪽 세로 독과 떨어져 따로 선다). 위쪽은 상단 바가 실제로
 * 차지한 높이(`--hover-nav-visible-height`) 아래에 앉아 상단 바·검색과 겹치지 않는다.
 * 데스크톱에서는 같은 높이의 「핵심 선행 신호」 배너가 왼쪽에서 7.5rem 뒤에 시작하도록
 * 옮겨 두어(GlobeDashboard) 버튼과 배너가 겹치지 않는다. 좁은 화면(compact)에서 768px
 * 이상은 그 배너가 맨 위에 깔리므로(4.25rem) 그 아래로 내려 앉고, 768px 미만은 배너가
 * 아예 없어(사건 카드 피드가 지구본을 덮는 폭) 바로 아래에 앉는다.
 * 팝오버는 오른쪽으로 펼쳐지되 폭을 `100vw - 7.5rem`으로 잘라 모바일 390px에서도
 * 화면 밖으로 나가지 않는다.
 */
export function ModeSelectorDropdown({
  lang,
  prefs,
  onSelectMode,
  basemapMode,
  onBasemapModeChange,
  compact = false,
  selectedMode = null,
}: {
  lang: LabelLanguage;
  /** 지금 레이어 값(draft) — 활성 모드 점과 프리셋 강조에 쓴다 */
  prefs: Partial<LayerPrefs>;
  /** 프리셋을 골랐을 때(클릭·단축키 1/2/3/4) — 부모가 레이어를 맞춘다 */
  onSelectMode: (mode: GlobeModeId) => void;
  /**
   * 레이어 값과 별개로 「지금 고른 모드」가 있을 때(트레이더 상황판이 열려 있으면 3) —
   * 보드가 화면을 덮는 동안에는 보드 모드로 표시한다. 없으면 layerPrefs로 판별한다.
   */
  selectedMode?: GlobeModeId | null;
  /** 바탕 지도 — 인텔(다크) / 지형(위성) */
  basemapMode: BasemapMode;
  onBasemapModeChange: (mode: BasemapMode) => void;
  /** 모바일·터치 간이 뷰 — 「핵심 선행 신호」 배너 아래로 내려 앉는다 */
  compact?: boolean;
}) {
  const en = lang === "en";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const replay = useSyncExternalStore(subscribeViinaReplay, getViinaReplayState, getViinaReplayServerState);
  const notice = useSyncExternalStore(subscribeGlobeModeNotice, getGlobeModeNotice, getServerGlobeModeNotice);

  const activeMode = useMemo(() => selectedMode ?? detectGlobeMode(prefs), [prefs, selectedMode]);
  const dotClass = activeMode ? GLOBE_MODES[activeMode].dotClass : "bg-cv-termLine";

  /**
   * 프리셋을 고른다 — 클릭과 단축키 1/2/3/4가 같은 길을 쓴다.
   * 모드 전환 피드백은 상단 중앙 1.3초 HUD 토스트(`ModeTransitionHud` — MODE 0x · 이름 + 한 줄 설명)가
   * 맡는다(2027-01-01 지시). 여기서 옛 1줄 토스트를 또 띄우면 같은 말을 두 번 하는 꼴이라 내렸다 —
   * 이 칸의 1줄 안내 상자는 다른 출처(신호 맞춤 등)의 globeModeNotice 만 보여 준다.
   */
  const selectMode = useCallback(
    (id: GlobeModeId) => {
      onSelectMode(id);
      setOpen(false);
    },
    [onSelectMode],
  );

  /** 키보드 1 / 2 / 3 / 4 — 입력창·수식키 조합·반복 입력은 `globeModes.ts`가 걸러 낸다 */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mode = globeModeHotkeyFromEvent(event, event.target, document.activeElement);
      if (!mode) return;
      event.preventDefault();
      selectMode(mode);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectMode]);

  /** 열려 있을 때만: Esc 닫기(버튼으로 초점 되돌림) · 바깥 클릭 닫기 */
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isModeDropdownEscapeKey(event)) return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (isOutsideModeDropdown(event.target, rootRef.current)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  /** 토스트는 잠깐 떴다가 스스로 사라진다. 늦게 끝난 타이머는 새 문구를 지우지 않는다(id 확인) */
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => dismissGlobeModeNotice(notice.id), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** 이 1줄 토스트가 떠 있는 동안 알림 옵트인 배너는 자리를 비운다 */
  useEffect(() => {
    if (!notice || open) return undefined;
    return claimNonUrgentNotice("modeToast");
  }, [notice, open]);

  const triggerLabel = activeMode
    ? en
      ? `Mode selector — current ${globeModeLabel(activeMode, "en")}`
      : `모드 선택 — 현재 ${globeModeLabel(activeMode, "ko")}`
    : en
      ? "Mode selector — custom layers"
      : "모드 선택 — 직접 맞춘 레이어";

  return (
    <div
      ref={rootRef}
      data-mode-selector
      data-active-globe-mode={activeMode ?? "custom"}
      className={`pointer-events-none absolute left-1.5 ${zc("mapControl")} ${
        compact
          ? "top-[calc(var(--hover-nav-visible-height,4.5rem)+0.45rem+4.25rem)] max-[767px]:top-[calc(var(--hover-nav-visible-height,4.5rem)+0.45rem)]"
          : ""
      }`}
      style={compact ? undefined : { top: "calc(var(--hover-nav-visible-height, 4.5rem) + 0.45rem)" }}
    >
      <div className="pointer-events-auto relative inline-flex">
        <button
          ref={triggerRef}
          type="button"
          data-mode-selector-button
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls="globe-mode-popover"
          aria-label={triggerLabel}
          title={triggerLabel}
          onClick={() => setOpen((prev) => !prev)}
          className={`flex h-7 items-center gap-1.5 rounded-[2px] border bg-cv-termBg px-2 font-mono text-micro font-semibold uppercase tracking-wider text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
            open ? "border-cv-amber/70 text-cv-amberText" : "border-cv-termLine hover:border-cv-amber/50 hover:text-cv-amberText"
          }`}
        >
          <span aria-hidden data-mode-selector-dot className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${dotClass}`} />
          <span className="whitespace-nowrap">{en ? "Modes" : "모드 선택"}</span>
          <span aria-hidden className="text-cv-termMuted">
            {open ? "▾" : "▸"}
          </span>
        </button>

        {/* 지금 모드의 작은 표기 — 트레이더 상황판 `Mode 01` · 예측 `Mode 02` 와 같은 결의 조용한 모노스페이스 */}
        {activeMode && !open ? (
          <span
            aria-hidden="true"
            data-mode-code-label={activeMode}
            className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap font-mono text-micro font-semibold uppercase tracking-[0.16em] text-cv-termMuted"
          >
            Mode {GLOBE_MODES[activeMode].hotkey.padStart(2, "0")} · {globeModeLabel(activeMode, lang)}
          </span>
        ) : null}

        {open ? (
          <div
            id="globe-mode-popover"
            role="dialog"
            aria-label={en ? "Mode selector" : "모드 선택"}
            data-mode-selector-popover
            className="absolute left-full top-0 ml-2 w-[19rem] max-w-[calc(100vw-7.5rem)] rounded-[2px] border border-cv-termLine bg-cv-termBg shadow-[0_14px_36px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-cv-termLine px-2.5 py-1.5">
              <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
                {en ? "Mode presets" : "목적별 모드"}
              </span>
              <span className="font-mono text-micro text-cv-termMuted">
                {en ? `Keys ${GLOBE_MODE_HOTKEY_HINT}` : `키 ${GLOBE_MODE_HOTKEY_HINT}`}
              </span>
            </div>

            <div role="group" aria-label={en ? "Mode presets" : "목적별 모드"} className="flex flex-col">
              {GLOBE_MODE_GROUPS.map((group, groupIndex) => (
                <Fragment key={group.id}>
                  {groupIndex > 0 ? (
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      data-mode-group-divider={group.id}
                      className="mx-2.5 my-0.5 h-px bg-cv-termLine/70"
                    />
                  ) : null}
                  {group.ids.map((id) => {
                    const def = GLOBE_MODES[id];
                    const active = activeMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-mode-preset={id}
                        data-mode-group={group.id}
                        aria-pressed={active}
                        onClick={() => {
                          selectMode(id);
                          triggerRef.current?.focus();
                        }}
                        className={`flex w-full items-start gap-2 border-b border-cv-termLine/60 px-2.5 py-2 text-left transition motion-reduce:transition-none last:border-b-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber ${
                          active ? "bg-cv-amber/15" : "hover:bg-cv-termPanel"
                        }`}
                      >
                        <kbd
                          aria-hidden
                          className={`mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-[1px] border font-mono text-micro font-bold ${
                            active ? "border-cv-amber/70 text-cv-amberText" : "border-cv-termLine text-cv-termMuted"
                          }`}
                        >
                          {def.hotkey}
                        </kbd>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-1.5">
                            <span
                              className={`font-mono text-micro font-bold uppercase tracking-wider ${
                                active ? "text-cv-amberText" : "text-cv-termText"
                              }`}
                            >
                              {globeModeLabel(id, lang)}
                            </span>
                            <span className="font-mono text-micro uppercase tracking-wider text-cv-termMuted">
                              {globeModeTag(id, lang)}
                            </span>
                            {active ? (
                              <span className="ml-auto font-mono text-micro font-bold uppercase tracking-wider text-cv-amberText">
                                {en ? "ON" : "활성"}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-micro leading-snug text-cv-termText3">
                            {globeModeDesc(id, lang)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </Fragment>
              ))}
            </div>

            {/* 구분선 아래 별도 컨트롤 — 바탕 지도(인텔 / 지형) · 72시간 재생 */}
            <div className="flex flex-col gap-1.5 border-t border-cv-termLine px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-micro uppercase tracking-wider text-cv-termMuted">
                  {en ? "Basemap" : "바탕 지도"}
                </span>
                <div
                  role="group"
                  aria-label={t("globeViewModeLabel", lang)}
                  data-mode-basemap-switch
                  className="flex shrink-0 divide-x divide-cv-termLine rounded-[2px] border border-cv-termLine"
                >
                  {(["intel", "terrain"] as const).map((id) => {
                    const active = basemapMode === id;
                    const labelKey = id === "intel" ? "globeViewIntel" : "globeViewTerrain";
                    const hintKey = id === "intel" ? "globeViewIntelHint" : "globeViewTerrainHint";
                    return (
                      <button
                        key={id}
                        type="button"
                        data-mode-basemap={id}
                        aria-pressed={active}
                        aria-label={t(hintKey, lang)}
                        title={t(hintKey, lang)}
                        onClick={() => {
                          if (!active) onBasemapModeChange(id);
                        }}
                        className={`flex h-6 items-center gap-1 px-1.5 font-mono text-micro font-semibold uppercase tracking-wider transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                          active ? "bg-cv-amber/15 text-cv-amberText" : "text-cv-termMuted hover:bg-cv-termPanel hover:text-cv-termText"
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${active ? "bg-cv-amber" : "bg-cv-termLine"}`}
                        />
                        <span className="whitespace-nowrap">{t(labelKey, lang)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-micro uppercase tracking-wider text-cv-termMuted">
                  {en ? "Replay" : "시간 재생"}
                </span>
                <button
                  type="button"
                  data-mode-replay-toggle
                  aria-pressed={replay.running}
                  disabled={!replay.available && !replay.running}
                  aria-label={en ? "Replay the last 72 hours of VIINA events" : "VIINA 최근 72시간 사건 재생"}
                  title={
                    replay.available || replay.running
                      ? en
                        ? "Replay the last 72 hours of VIINA events"
                        : "VIINA 최근 72시간 사건 재생"
                      : en
                        ? "No events to replay yet"
                        : "재생할 사건 점이 아직 없습니다"
                  }
                  onClick={() => (replay.running ? stopViinaReplay() : startViinaReplay())}
                  className={`flex h-6 items-center gap-1 rounded-[2px] border px-1.5 font-mono text-micro font-semibold uppercase tracking-wider transition motion-reduce:transition-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber disabled:cursor-not-allowed disabled:opacity-45 ${
                    replay.running
                      ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
                      : "border-cv-termLine text-cv-termMuted hover:bg-cv-termPanel hover:text-cv-termText disabled:hover:bg-transparent disabled:hover:text-cv-termMuted"
                  }`}
                >
                  <span aria-hidden>{replay.running ? "■" : "▶"}</span>
                  <span className="whitespace-nowrap">{en ? "72h replay" : "72시간 재생"}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {notice && !open ? (
          <div
            role="status"
            aria-live="polite"
            data-mode-toast
            className="pointer-events-none absolute left-0 top-full z-10 mt-1.5 w-max max-w-[min(17rem,calc(100vw-1.5rem))] rounded-[2px] border border-cv-amber/50 bg-cv-termPanel px-2.5 py-1.5 font-mono text-micro leading-snug text-cv-termText shadow-[0_10px_24px_rgba(0,0,0,0.6)]"
          >
            {en ? notice.en : notice.ko}
          </div>
        ) : null}
      </div>
    </div>
  );
}
