"use client";

import { useState } from "react";
import { zc } from "@/lib/uiStack";
import { rightRailTop } from "@/lib/rightRailLayout";
import type { LayerPrefs } from "@/lib/layerPrefs";
import { OsintSwatch, type OsintLegendCounts } from "@/components/globe/OsintGroupedLegend";
import {
  TACTICAL_LEGEND_GROUPS,
  tacticalGroupCount,
  tacticalItemCount,
  tacticalItemOn,
  tacticalItemToggleUpdates,
  tacticalOverallCount,
  type TacticalLegendItem,
} from "@/lib/tacticalLegend";

export type TacticalLegendViewProps = {
  en: boolean;
  compact: boolean;
  prefs: Partial<LayerPrefs>;
  counts?: OsintLegendCounts;
  open: boolean;
  onToggleOpen: () => void;
  onToggle: (key: keyof LayerPrefs, value: boolean) => void;
};

/**
 * 전술창(2키) 우측 토글 범례 — 「전쟁의 양상」.
 * 관측창의 11개 범례(ObserveLegend)와 달리 전술창에서만 선다.
 * 접힌 칩(전술 범례 N/M)으로 시작해, 누르면 타격·교전 / 전선·구역 / 위성 열감지 토글이 펼쳐진다.
 */
export function TacticalLegendView({
  en,
  compact,
  prefs,
  counts,
  open,
  onToggleOpen,
  onToggle,
}: TacticalLegendViewProps) {
  const overall = tacticalOverallCount(prefs);
  const chipPrefix = en ? "TACTICAL" : "전술 범례";

  const toggleItem = (item: TacticalLegendItem) => {
    for (const [key, value] of tacticalItemToggleUpdates(prefs, item)) onToggle(key, value);
  };

  return (
    <div
      data-tactical-legend
      data-tactical-legend-open={open ? "1" : "0"}
      className="pointer-events-none flex flex-col items-end gap-1.5"
    >
      <button
        type="button"
        onClick={onToggleOpen}
        data-tactical-legend-toggle
        aria-expanded={open}
        aria-label={en ? "Toggle tactical layer legend" : "전술 레이어 범례 토글"}
        className="pointer-events-auto inline-flex h-7 items-center gap-1.5 rounded-full border border-white/15 bg-[#050a14] px-2.5 font-mono text-micro font-semibold uppercase tracking-wider text-white/90 shadow-[0_6px_18px_rgba(0,0,0,0.55)] transition duration-150 ease-out hover:border-[#c62828]/70 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#c62828] motion-reduce:transition-none"
      >
        <span className="text-[#e0483a]" aria-hidden>
          ⚔
        </span>
        <span className="whitespace-nowrap" data-tactical-legend-chip-count>
          {chipPrefix} {overall.on}/{overall.total}
        </span>
        <span className="text-white/55" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open ? (
        <section
          data-tactical-legend-panel
          aria-label={en ? "Tactical layer legend" : "전술 레이어 범례"}
          className={`pointer-events-auto flex flex-col overflow-hidden rounded-[4px] border border-white/10 bg-[#050a14] text-white shadow-[0_16px_44px_rgba(0,0,0,0.7)] ${
            compact ? "w-[min(19rem,calc(100vw-1rem))]" : "w-[17.5rem]"
          }`}
        >
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
            <span className="font-mono text-micro font-bold uppercase tracking-[0.16em] text-white/85">
              {en ? "WAR ASPECTS" : "전쟁의 양상"}
            </span>
            <span data-tactical-legend-total className="font-mono text-micro tabular-nums text-white/55">
              {overall.on} / {overall.total}
            </span>
          </header>

          <div
            className="flex min-h-0 flex-col overflow-y-auto"
            data-tactical-legend-scroll
            style={{ maxHeight: compact ? "42dvh" : "50dvh" }}
          >
            {TACTICAL_LEGEND_GROUPS.map((group) => {
              const gc = tacticalGroupCount(prefs, group);
              return (
                <div key={group.id} data-tactical-legend-group={group.id} className="border-b border-white/10 last:border-b-0">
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
                      data-tactical-legend-group-count={group.id}
                      className="rounded-[2px] border border-white/10 bg-white/5 px-1.5 font-mono text-micro tabular-nums text-white/60"
                    >
                      {gc.on}/{gc.total}
                    </span>
                  </div>
                  <ul className="flex flex-col px-2 pb-1.5">
                    {group.items.map((item) => {
                      const on = tacticalItemOn(prefs, item);
                      const count = tacticalItemCount(item, counts);
                      const derived = item.keys.length === 0;
                      return (
                        <li
                          key={item.id}
                          data-tactical-legend-item={item.id}
                          data-tactical-legend-on={on === null ? "derived" : on ? "1" : "0"}
                        >
                          <div
                            title={en ? item.noteEn ?? item.en : item.noteKo ?? item.ko}
                            className="flex items-center gap-2 rounded-[2px] px-1.5 py-[5px] transition-colors duration-150 ease-out motion-reduce:transition-none"
                            style={{ backgroundColor: on === true ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0)" }}
                          >
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                              <OsintSwatch shape={item.shape} color={item.color} />
                            </span>
                            <span
                              className={`min-w-0 flex-1 truncate font-sans text-micro leading-4 transition-colors duration-150 ease-out motion-reduce:transition-none ${
                                on === false ? "text-white/70" : "text-white"
                              }`}
                            >
                              {en ? item.en : item.ko}
                            </span>
                            {count != null ? (
                              <span
                                data-tactical-legend-count={item.id}
                                className="shrink-0 font-mono text-micro tabular-nums text-white/45"
                              >
                                {on === false ? "—" : count.toLocaleString("en-US")}
                              </span>
                            ) : null}
                            {derived ? (
                              <span className="shrink-0 rounded-[2px] border border-white/10 px-1 font-mono text-micro text-white/40">
                                {en ? "auto" : "자동"}
                              </span>
                            ) : (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={on === true}
                                aria-label={`${en ? item.en : item.ko} ${on === true ? (en ? "on" : "켜짐") : en ? "off" : "꺼짐"}`}
                                data-tactical-legend-toggle-pref={item.keys[0] as string}
                                onClick={() => toggleItem(item)}
                                className="relative h-4 w-8 shrink-0 rounded-full border transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#c62828] motion-reduce:transition-none"
                                style={{
                                  borderColor: on === true ? item.color : "rgba(255,255,255,0.18)",
                                  backgroundColor: on === true ? item.color : "rgba(255,255,255,0.06)",
                                }}
                              >
                                <span
                                  aria-hidden
                                  className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white transition-[left] duration-150 ease-out motion-reduce:transition-none"
                                  style={{ left: on === true ? "calc(100% - 0.125rem - 0.75rem)" : "0.125rem" }}
                                />
                              </button>
                            )}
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
              ? "Counts are live loaded features only (— = off or not loaded). Thin crimson marks = strikes, thin red lines = frontlines, pale amber = satellite heat."
              : "숫자는 지금 불러온 실제 피처 수만 셉니다(— = 꺼짐/미로딩). 딥 크림슨 = 타격, 진빨강 선 = 전선, 옅은 앰버 = 위성 열감지."}
          </p>
        </section>
      ) : null}
    </div>
  );
}

export type TacticalLegendProps = {
  en: boolean;
  compact: boolean;
  prefs: Partial<LayerPrefs>;
  counts?: OsintLegendCounts;
  onToggle: (key: keyof LayerPrefs, value: boolean) => void;
  /** 속보 수신함(LiveFlashDesk)이 오른쪽에 열려 있으면 그 왼쪽으로 비켜 선다 */
  deskOpen?: boolean;
};

/** 우측 고정 — 전술창에서만 선다. 접힌 칩으로 시작해 지도를 가리지 않는다 */
export function TacticalLegend({
  en,
  compact,
  prefs,
  counts,
  onToggle,
  deskOpen = false,
}: TacticalLegendProps) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-tactical-legend-host
      data-floating-obstacle="tactical-legend"
      className={`pointer-events-none fixed flex flex-col items-end gap-1.5 ${zc("mapControl")}`}
      style={{
        top: rightRailTop(compact),
        right: deskOpen ? "calc(min(26rem, 92vw) + 1.25rem)" : "0.75rem",
        maxWidth: "calc(100vw - 1rem)",
      }}
    >
      <TacticalLegendView
        en={en}
        compact={compact}
        prefs={prefs}
        counts={counts}
        open={open}
        onToggleOpen={() => setOpen((v) => !v)}
        onToggle={onToggle}
      />
    </div>
  );
}
