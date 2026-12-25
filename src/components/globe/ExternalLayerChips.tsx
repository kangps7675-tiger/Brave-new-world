"use client";

import { Fragment, useSyncExternalStore } from "react";
import {
  getViinaReplayServerState,
  getViinaReplayState,
  startViinaReplay,
  stopViinaReplay,
  subscribeViinaReplay,
} from "@/lib/viinaReplayStore";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import type { BasemapMode } from "@/lib/basemapMode";
import { t } from "@/lib/uiStrings";
import { chipsForMode, isChipOn, type ExternalLayerChipMode } from "@/lib/externalLayerChips";
import { factionModeOptions, type FactionMode } from "@/lib/factionModes";
import { LineIcon } from "@/components/ui/LineIcon";

/**
 * 지구본 아래 가운데 체크박스 줄 — 선박 · 민항기 · 군용기 · 진영색 · 전선 · 구름.
 *
 * 레이어 서랍을 열지 않고, 보면서 바로 켜고 끄는 것만 꺼내 두었다. 칸마다 네모 체크
 * 표시가 있어서 켜짐과 꺼짐이 색을 보지 않아도 읽힌다. 단추 본체는 그대로 토글 단추라
 * `aria-pressed`가 바뀐다.
 *
 * 생김새는 IBM Carbon 터미널 말투다 — 각진 `rounded-[2px]` 판, 불투명 `bg-cv-bg`, 1px
 * `border-cv-line` 헤어라인, 그림자 없음, `font-mono text-micro tracking-wider` 라벨.
 * 칸 사이는 `divide-x` 헤어라인으로 가르고, 켜진 칸은 `border-cv-focus bg-cv-focus/15`
 * 로 표시한다(2026-12-19, 둥근 알약을 쓰던 줄을 필성 지시로 맞췄다).
 *
 * 맨 왼쪽 「인텔 / 지형」은 베이스맵 모드다 — 인텔은 위성 지형색 없이 시커먼 다크 지구본,
 * 지형은 위성 지형(Blue Marble·Esri) 지구본이다. 두 모드 모두 속보 핀·열점·항모·뉴스 마커와
 * 이 줄의 체크박스 6개·야경·구름이 그대로 올라간다.
 *
 * 「진영색」 오른쪽에는 **진영 모드 세그먼트**가 붙는다(2026-12-21, 필성 지시).
 * ① 서방 / 반서방 = 대항 구도(NATO·동맹 vs CRINK) ② 스윙 및 브릭스 = 실리·줄타기 한 묶음
 * (인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트, 앰버/골드 국토). 두 모드는
 * 서로 배타적이며, 켠 모드의 성격을 칩 줄 아래 한 줄 범례로 함께 적는다.
 *
 * 맨 오른쪽 「UI 숨김」은 화면의 다른 UI를 한 번에 감춘다(단축키 H). 숨기고 나면 이 줄도
 * 사라지므로 복귀 단추는 `HudHideToggle`이 따로 그린다.
 *
 * `prefs`에는 지도에 이미 올라간 값(layerPrefs)이 아니라, 방금 누른 값(draftPrefs)을 받는다.
 * 지도 상태는 startTransition 에서 한 박자 늦게 따라오므로 그걸 보여 주면 선박을 켜는 동안
 * 칩이 1초씩 굳어 보인다(2026-12-16 웹킷 스모크 ②).
 */
export function ExternalLayerChips({
  lang,
  prefs,
  onToggle,
  mode = "conflict",
  onHideHud,
  compact = false,
  basemapMode = "intel",
  onBasemapModeChange,
  factionMode = "west",
  onFactionModeChange,
}: {
  lang: LabelLanguage;
  prefs: LayerPrefs;
  onToggle: (key: keyof LayerPrefs, next: boolean) => void;
  /** 진영색처럼 지정학 모드에서만 뜻이 있는 칸을 거른다 */
  mode?: ExternalLayerChipMode;
  /** 있으면 맨 오른쪽에 「UI 숨김」 단추를 단다 */
  onHideHud?: () => void;
  compact?: boolean;
  /** 베이스맵 모드 — 인텔(다크 지구본) / 지형(위성 지형) */
  basemapMode?: BasemapMode;
  /** 있으면 맨 왼쪽에 「인텔 / 지형」 세그먼트를 단다 */
  onBasemapModeChange?: (mode: BasemapMode) => void;
  /** 진영 모드 — ① 서방/반서방(대항 구도) / ② 스윙 및 브릭스(실리 한 묶음) */
  factionMode?: FactionMode;
  /** 있으면 「진영색」 오른쪽에 진영 모드 세그먼트와 범례 한 줄을 단다 */
  onFactionModeChange?: (mode: FactionMode) => void;
}) {
  const en = lang === "en";
  const replay = useSyncExternalStore(subscribeViinaReplay, getViinaReplayState, getViinaReplayServerState);
  const chips = chipsForMode(mode);
  const control = compact ? "h-7 gap-1 px-1.5" : "h-7 gap-1.5 px-2";
  const label = "font-mono text-micro font-semibold uppercase tracking-wider";
  const factionsChip = chips.find((chip) => chip.id === "factions");
  const factionColorsOn = factionsChip ? isChipOn(prefs, factionsChip) : false;
  const showFactionControls = Boolean(onFactionModeChange) && mode === "conflict";
  const activeFactionMeta = factionModeOptions().find((m) => m.id === factionMode) ?? factionModeOptions()[0];
  return (
    <div
      id="external-layer-chips"
      data-external-layer-chips
      role="group"
      aria-label={en ? "Map layers" : "지도 레이어"}
      className="pointer-events-auto flex max-w-full flex-col items-stretch rounded-[2px] border border-cv-termLine bg-cv-termBg shadow-[0_8px_20px_rgba(0,0,0,0.55)]"
    >
      <div className="flex max-w-full flex-wrap items-stretch justify-center divide-x divide-cv-termLine">
        {onBasemapModeChange ? (
          <div
            role="group"
            aria-label={t("globeViewModeLabel", lang)}
            data-globe-view-toggle
            data-basemap-mode-toggle
            className="flex shrink-0 items-stretch divide-x divide-cv-termLine rounded-[2px]"
          >
            {(["intel", "terrain"] as const).map((id) => {
              const active = basemapMode === id;
              const labelKey = id === "intel" ? "globeViewIntel" : "globeViewTerrain";
              const hintKey = id === "intel" ? "globeViewIntelHint" : "globeViewTerrainHint";
              return (
                <button
                  key={id}
                  type="button"
                  data-globe-view-mode={id}
                  data-basemap-mode={id}
                  aria-pressed={active}
                  aria-label={t(hintKey, lang)}
                  title={t(hintKey, lang)}
                  onClick={() => {
                    if (!active) onBasemapModeChange(id);
                  }}
                  className={`flex shrink-0 items-center rounded-[2px] border transition ${label} ${control} ${
                    active
                      ? "border-cv-amber/60 bg-cv-amber/15 text-cv-amberText"
                      : "border-transparent text-cv-termMuted hover:bg-cv-termPanel hover:text-cv-termText"
                  }`}
                >
                  <span
                    aria-hidden
                    data-globe-view-dot
                    className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${
                      active ? "bg-cv-amber" : "bg-cv-termLine"
                    }`}
                  />
                  <span className="whitespace-nowrap">{t(labelKey, lang)}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        {chips.map((chip) => {
          const on = isChipOn(prefs, chip);
          return (
            <Fragment key={chip.id}>
              <button
                type="button"
                data-layer-chip={chip.id}
                /* 레이어를 켰을 때 뜨는 설명 코치가 서랍이 아니라 이 칩을 가리키게 */
                data-layer-toggle={chip.layerId}
                aria-pressed={on}
                aria-label={en ? chip.hintEn : chip.hintKo}
                title={en ? chip.hintEn : chip.hintKo}
                onClick={() => onToggle(chip.prefKey, !on)}
                className={`group flex shrink-0 items-center rounded-[2px] border transition ${label} ${control} ${
                  on
                    ? "border-cv-amber/60 bg-cv-amber/15 text-cv-amberText"
                    : "border-transparent text-cv-termMuted hover:bg-cv-termPanel hover:text-cv-termText"
                }`}
              >
                <span
                  aria-hidden
                  data-chip-box
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[1px] border transition ${
                    on
                      ? "border-cv-amber bg-cv-amber text-[#02040a]"
                      : "border-cv-termLine bg-transparent text-transparent group-hover:border-cv-amber/70"
                  }`}
                >
                  <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3.5 8.5l3 3 6-6.5" />
                  </svg>
                </span>
                <span className="whitespace-nowrap">{en ? chip.en : chip.ko}</span>
              </button>
              {chip.id === "factions" && showFactionControls && onFactionModeChange ? (
                <div
                  role="group"
                  aria-label={en ? "Faction mode" : "진영 모드"}
                  data-faction-mode-toggle
                  className="flex shrink-0 items-stretch divide-x divide-cv-termLine"
                >
                  {factionModeOptions().map((option) => {
                    const active = factionMode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        data-faction-mode={option.id}
                        aria-pressed={active}
                        aria-label={en ? option.hintEn : option.hintKo}
                        title={en ? option.hintEn : option.hintKo}
                        onClick={() => {
                          if (!active) onFactionModeChange(option.id);
                        }}
                        className={`flex shrink-0 items-center gap-1 rounded-[2px] border transition ${label} ${control} ${
                          active
                            ? option.id === "swing"
                              ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                              : "border-cv-amber/60 bg-cv-amber/15 text-cv-amberText"
                            : "border-transparent text-cv-termMuted hover:bg-cv-termPanel hover:text-cv-termText"
                        }`}
                      >
                        <span
                          aria-hidden
                          data-faction-mode-dot
                          className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${
                            active ? (option.id === "swing" ? "bg-amber-400" : "bg-cv-amber") : "bg-cv-termLine"
                          }`}
                        />
                        <span className="whitespace-nowrap">{en ? option.shortEn : option.shortKo}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </Fragment>
          );
        })}
        {mode === "conflict" && replay.available ? (
          <button
            type="button"
            data-viina-replay-button
            aria-pressed={replay.running}
            aria-label={en ? "Replay the last 72 hours of VIINA events" : "VIINA 최근 72시간 사건 재생"}
            title={en ? "Replay the last 72 hours of VIINA events" : "VIINA 최근 72시간 사건 재생"}
            onClick={() => (replay.running ? stopViinaReplay() : startViinaReplay())}
            className={`flex shrink-0 items-center rounded-[2px] border border-transparent transition hover:bg-cv-termPanel hover:text-cv-amberText ${label} ${control} ${
              replay.running ? "text-cv-amberText" : "text-cv-termMuted"
            }`}
          >
            <span aria-hidden className="text-micro leading-none">{replay.running ? "■" : "▶"}</span>
            <span className="whitespace-nowrap">{en ? "72h replay" : "72시간 재생"}</span>
          </button>
        ) : null}
        {onHideHud ? (
          <button
            type="button"
            data-hud-hide-in-bar
            onClick={onHideHud}
            aria-label={en ? "Hide the interface (H)" : "화면 UI 숨기기 (H)"}
            title={en ? "Hide the interface (H)" : "화면 UI 숨기기 (H)"}
            className={`flex shrink-0 items-center rounded-[2px] border border-transparent text-cv-termMuted transition hover:bg-cv-termPanel hover:text-cv-amberText ${label} ${control}`}
          >
            <LineIcon name="eyeOff" size={14} />
            <span className="whitespace-nowrap">{en ? "Hide UI" : "UI 숨김"}</span>
            <kbd className="rounded-[1px] border border-cv-termLine px-1 font-mono text-micro text-cv-termMuted">H</kbd>
          </button>
        ) : null}
      </div>
      {showFactionControls && factionColorsOn ? (
        <p
          data-faction-mode-legend
          data-faction-mode-active={activeFactionMeta.id}
          className="border-t border-cv-termLine px-2 py-1 text-center font-mono text-micro leading-snug text-cv-termMuted"
        >
          {en ? activeFactionMeta.legendEn : activeFactionMeta.legendKo}
        </p>
      ) : null}
    </div>
  );
}
