"use client";

import { useCallback, useState, type RefObject } from "react";
import { zc } from "@/lib/uiStack";
import { rightRailTop } from "@/lib/rightRailLayout";
import type { LayerPrefs } from "@/lib/layerPrefs";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { MapZoomControl } from "@/components/MapZoomControl";
import { OsintSwatch, type OsintLegendCounts } from "@/components/globe/OsintGroupedLegend";
import {
  OBSERVE_LEGEND_GROUPS,
  observeGroupCount,
  observeItemCount,
  observeItemOn,
  observeItemToggleUpdates,
  observeOverallCount,
  type ObserveLegendItem,
} from "@/lib/observeLegend";

export type ObserveLegendViewProps = {
  en: boolean;
  compact: boolean;
  prefs: Partial<LayerPrefs>;
  counts?: OsintLegendCounts;
  open: boolean;
  onToggleOpen: () => void;
  onToggle: (key: keyof LayerPrefs, value: boolean) => void;
};

/**
 * 관측창(인텔 다크) 우측 토글 범례 — 2026-12-27 최종 시안.
 * SIGNALS · NETWORK · ENERGY 세 그룹, 11개 스위치. 뉴스 속보창 자리를 대신한다.
 */
export function ObserveLegendView({
  en,
  compact,
  prefs,
  counts,
  open,
  onToggleOpen,
  onToggle,
}: ObserveLegendViewProps) {
  const overall = observeOverallCount(prefs);
  const chipLabel = en ? `LEGEND ${overall.on}/${overall.total}` : `범례 ${overall.on}/${overall.total}`;

  const toggleItem = (item: ObserveLegendItem) => {
    for (const [key, value] of observeItemToggleUpdates(prefs, item)) onToggle(key, value);
  };

  return (
    <div
      data-observe-legend
      data-observe-legend-open={open ? "1" : "0"}
      className="pointer-events-none flex flex-col items-end gap-1.5"
    >
      <button
        type="button"
        onClick={onToggleOpen}
        data-observe-legend-toggle
        aria-expanded={open}
        aria-label={en ? "Toggle layer legend" : "레이어 범례 토글"}
        className="pointer-events-auto inline-flex h-7 items-center gap-1.5 rounded-full border border-white/15 bg-[#050a14] px-2.5 font-mono text-micro font-semibold uppercase tracking-wider text-white/90 shadow-[0_6px_18px_rgba(0,0,0,0.55)] transition hover:border-[#ff6a2b]/60 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b]"
      >
        <span className="text-[#ff6a2b]" aria-hidden>
          ▤
        </span>
        <span className="whitespace-nowrap">{chipLabel}</span>
        <span className="text-white/55" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open ? (
        <section
          data-observe-legend-panel
          aria-label={en ? "Toggle layer legend" : "토글 레이어 범례"}
          className={`cv-panel-enter pointer-events-auto flex flex-col overflow-hidden rounded-[4px] border border-white/10 bg-[#050a14]/95 text-white shadow-[0_16px_44px_rgba(0,0,0,0.7)] backdrop-blur-sm ${
            compact ? "w-[min(21rem,calc(100vw-1rem))]" : "w-[19.5rem]"
          }`}
        >
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
            <span className="font-mono text-micro font-bold uppercase tracking-[0.16em] text-white/85">
              {en ? "LEGEND" : "범례"}
            </span>
            <span
              data-observe-legend-total
              className="font-mono text-micro tabular-nums text-white/55"
            >
              {overall.on} / {overall.total}
            </span>
          </header>

          <div className="flex flex-col" data-observe-legend-scroll>
            {OBSERVE_LEGEND_GROUPS.map((group) => {
              const gc = observeGroupCount(prefs, group);
              return (
                <div
                  key={group.id}
                  data-observe-legend-group={group.id}
                  className="border-b border-white/10 last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2.5">
                    <span className="flex items-center gap-1.5 font-mono text-micro font-bold uppercase tracking-[0.14em] text-white/80">
                      <span
                        aria-hidden
                        className="inline-block h-0 w-0 border-x-[4px] border-t-[5px] border-x-transparent"
                        style={{ borderTopColor: group.accent }}
                      />
                      {en ? group.en : group.ko}
                    </span>
                    <span
                      data-observe-legend-group-count={group.id}
                      className="rounded-[2px] border border-white/10 bg-white/5 px-1.5 font-mono text-micro tabular-nums text-white/60"
                    >
                      {gc.on}/{gc.total}
                    </span>
                  </div>
                  <ul className="flex flex-col px-2 pb-1.5">
                    {group.items.map((item) => {
                      const on = observeItemOn(prefs, item);
                      const count = observeItemCount(item, counts);
                      return (
                        <li
                          key={item.id}
                          data-observe-legend-item={item.id}
                          data-observe-legend-on={on ? "1" : "0"}
                        >
                          <div className="flex items-center gap-2 rounded-[2px] px-1.5 py-[5px] hover:bg-white/5">
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                              <OsintSwatch shape={item.shape} color={item.color} />
                            </span>
                            <span className="min-w-0 flex-1 truncate font-sans text-micro leading-4 text-white/90">
                              {en ? item.en : item.ko}
                            </span>
                            {count != null ? (
                              <span
                                data-observe-legend-count={item.id}
                                className="shrink-0 font-mono text-micro tabular-nums text-white/45"
                              >
                                {on ? count.toLocaleString("en-US") : "—"}
                              </span>
                            ) : null}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={on}
                              aria-label={`${en ? item.en : item.ko} ${on ? (en ? "on" : "켜짐") : en ? "off" : "꺼짐"}`}
                              data-observe-legend-toggle-pref={item.keys[0] as string}
                              onClick={() => toggleItem(item)}
                              className="relative h-4 w-8 shrink-0 rounded-full border transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b]"
                              style={{
                                borderColor: on ? item.color : "rgba(255,255,255,0.18)",
                                backgroundColor: on ? item.color : "rgba(255,255,255,0.06)",
                              }}
                            >
                              <span
                                aria-hidden
                                className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white transition-all"
                                style={{ left: on ? "calc(100% - 0.125rem - 0.75rem)" : "0.125rem" }}
                              />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>

          <p className="shrink-0 border-t border-white/10 px-3 py-1.5 font-sans text-micro leading-snug text-white/40">
            {en
              ? "Global coverage. Counts are live loaded features only (— = off or not loaded)."
              : "전 세계 공통. 숫자는 지금 불러온 실제 피처 수만 셉니다(— = 꺼짐/미로딩)."}
          </p>
        </section>
      ) : null}
    </div>
  );
}

export type ObserveLegendProps = {
  en: boolean;
  compact: boolean;
  prefs: Partial<LayerPrefs>;
  counts?: OsintLegendCounts;
  /** 데스크톱 관측창 첫 진입 — 펼쳐진 토글 범례로 시작한다 */
  defaultOpen?: boolean;
  onToggle: (key: keyof LayerPrefs, value: boolean) => void;
  /** 우측 소형 +／− 확대·축소를 범례 바로 아래에 인라인으로 세운다(시안) */
  globeRef?: RefObject<MapGlobeMethods | null>;
};

/** 우측 고정 토글 범례 — 관측창(인텔 다크)에서 뉴스 속보창 대신 선다 */
export function ObserveLegend({
  en,
  compact,
  prefs,
  counts,
  defaultOpen = true,
  onToggle,
  globeRef,
}: ObserveLegendProps) {
  const [open, setOpen] = useState(defaultOpen);
  const onToggleOpen = useCallback(() => setOpen((v) => !v), []);

  return (
    <div
      data-observe-legend-host
      className={`pointer-events-none fixed flex justify-end ${zc("mapControl")}`}
      style={{
        top: rightRailTop(compact),
        right: "0.75rem",
        maxWidth: "calc(100vw - 1rem)",
      }}
    >
      <ObserveLegendView
        en={en}
        compact={compact}
        prefs={prefs}
        counts={counts}
        open={open}
        onToggleOpen={onToggleOpen}
        onToggle={onToggle}
      />
      {globeRef ? (
        <div className="pointer-events-auto flex justify-end pr-0.5" data-observe-zoom-slot>
          <MapZoomControl globeRef={globeRef} isCompactUi={compact} inline />
        </div>
      ) : null}
    </div>
  );
}
