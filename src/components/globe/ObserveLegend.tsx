"use client";

import { useCallback, useState, type RefObject } from "react";
import { zc } from "@/lib/uiStack";
import { rightRailTop } from "@/lib/rightRailLayout";
import type { LayerPrefs } from "@/lib/layerPrefs";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { MapZoomControl } from "@/components/MapZoomControl";
import {
  OsintGroupedLegendView,
  OsintSwatch,
  type OsintLegendCounts,
} from "@/components/globe/OsintGroupedLegend";
import { GlobeVisualKeySection } from "@/components/globe/GlobeVisualKey";
import { buildGlobeVisualKey } from "@/lib/globeVisualKey";
import {
  OBSERVE_LEGEND_GROUPS,
  OBSERVE_NIGHT_TOGGLE,
  observeGroupCount,
  observeItemCount,
  observeItemOn,
  observeItemToggleUpdates,
  observeNightOn,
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
 * 카운터 숫자가 바뀔 때 짧게 롤링하는 숫자 — key가 바뀌면 다시 마운트돼 CSS 애니메이션이 한 번 돈다.
 * `prefers-reduced-motion: reduce`에서는 globals.css의 전역 규칙(animation-duration 0.01ms)이 멈춘다.
 */
/** 작은 스위치(16×32px)의 보이는 크기는 그대로 두고, 모바일(compact)에서만 투명한 터치 영역을 사방으로 넓힌다 */
const SWITCH_HIT_SLOP = "after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-['']";

export function RollingCount({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span
      key={value}
      data-legend-roll
      className={`cv-legend-roll inline-block tabular-nums ${className}`}
    >
      {value}
    </span>
  );
}

/**
 * 관측창(인텔 다크) 우측 토글 범례 — 2026-12-27 최종 시안.
 * SIGNALS · NETWORK · ENERGY 세 그룹, 11개 스위치. 뉴스 속보창 자리를 대신한다.
 * 맨 위에 배경 조명 「야경」 토글 하나가 따로 선다(기본 OFF · 11개 집계에는 안 들어간다).
 *
 * 손맛 UX(2026-12-27): 활성 상태 전환·스위치에 120~150ms 마이크로 전환, 그룹/전체 카운터가
 * 바뀔 때 숫자 롤링(`tabular-nums`). 이 범례는 어떤 소리도 내지 않는다(모바일 무음 원칙).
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
  const nightOn = observeNightOn(prefs);
  /** 범례 건수를 사람 말로 — 「인프라 범례 11/11」 대신 「인프라 · 켜진 표시 N개」 */
  const visualKey = buildGlobeVisualKey("observe", prefs, counts);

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
        aria-label={en ? "Toggle Infra layer legend" : "인프라 레이어 범례 토글"}
        className={`pointer-events-auto inline-flex ${compact ? "h-9" : "h-7"} items-center gap-1.5 rounded-full border border-white/15 bg-[#050a14] px-2.5 font-mono text-micro font-semibold uppercase tracking-wider text-white/90 shadow-[0_6px_18px_rgba(0,0,0,0.55)] transition duration-150 ease-out hover:border-[#ff6a2b]/60 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none`}
      >
        <span className="text-[#ff6a2b]" aria-hidden>
          ▤
        </span>
        <span className="whitespace-nowrap" data-observe-legend-chip-count>
          {en ? "Infra · shown " : "인프라 · 켜진 표시 "}
          <RollingCount value={visualKey.activeCount} />
          {en ? "" : "개"}
        </span>
        <span className="text-white/55" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open ? (
        <section
          data-observe-legend-panel
          aria-label={en ? "Infra layer legend" : "인프라 레이어 범례"}
          className={`cv-panel-enter pointer-events-auto flex flex-col overflow-hidden rounded-[4px] border border-white/10 bg-[#050a14] text-white shadow-[0_16px_44px_rgba(0,0,0,0.7)] ${
            compact ? "w-[min(21rem,calc(100vw-1rem))]" : "w-[19.5rem]"
          }`}
        >
          <header className="flex shrink-0 flex-col gap-0.5 border-b border-white/10 px-3 py-2">
            <span className="flex items-center justify-between gap-2">
              <span className="font-mono text-micro font-bold uppercase tracking-[0.16em] text-white/85">
                {en ? "INFRA LEGEND" : "인프라 범례"}
              </span>
              <span
                data-observe-legend-total
                className="font-mono text-micro tabular-nums text-white/55"
              >
                <RollingCount value={overall.on} />{` / ${overall.total}`}
              </span>
            </span>
            {/* 이 창이 뭘 보여 주는지 1줄 안내 */}
            <span data-legend-guide className="font-sans text-micro leading-snug text-white/55">
              {en
                ? "Layers currently on the globe. Toggle them here; numbers are live loaded features."
                : "지금 지구본에 켜진 인프라 레이어입니다. 여기서 켜고 끄고, 숫자는 불러온 실제 개수입니다."}
            </span>
          </header>

          <div
            className="flex min-h-0 flex-col overflow-y-auto"
            data-observe-legend-scroll
            style={{ maxHeight: compact ? "44dvh" : "52dvh" }}
          >
            <GlobeVisualKeySection mode="observe" prefs={prefs} counts={counts} en={en} />
            {/* 야경 — 배경 조명 하나. 11개 핵심 항목과 따로 세고 기본은 OFF다 */}
            <div
              data-observe-legend-night={nightOn ? "1" : "0"}
              className="border-b border-white/10"
            >
              <div
                className={`flex items-center gap-2 px-3 transition-colors duration-150 ease-out motion-reduce:transition-none ${compact ? "py-3" : "py-2"}`}
                style={{ backgroundColor: nightOn ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0)" }}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  <OsintSwatch shape={OBSERVE_NIGHT_TOGGLE.shape} color={OBSERVE_NIGHT_TOGGLE.color} />
                </span>
                <span
                  className={`min-w-0 flex-1 truncate font-sans text-micro leading-4 transition-colors duration-150 ease-out motion-reduce:transition-none ${
                    nightOn ? "text-white" : "text-white/70"
                  }`}
                >
                  {en ? OBSERVE_NIGHT_TOGGLE.en : OBSERVE_NIGHT_TOGGLE.ko}
                </span>
                <span className="shrink-0 font-mono text-micro uppercase text-white/40">
                  {nightOn ? (en ? "on" : "켜짐") : en ? "off" : "꺼짐"}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={nightOn}
                  aria-label={`${en ? OBSERVE_NIGHT_TOGGLE.en : OBSERVE_NIGHT_TOGGLE.ko} ${nightOn ? (en ? "on" : "켜짐") : en ? "off" : "꺼짐"}`}
                  data-observe-legend-night-toggle
                  onClick={() => onToggle(OBSERVE_NIGHT_TOGGLE.key, !nightOn)}
                  className={`relative h-4 w-8 shrink-0 rounded-full border transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none ${compact ? SWITCH_HIT_SLOP : ""}`}
                  style={{
                    borderColor: nightOn ? OBSERVE_NIGHT_TOGGLE.color : "rgba(255,255,255,0.18)",
                    backgroundColor: nightOn ? OBSERVE_NIGHT_TOGGLE.color : "rgba(255,255,255,0.06)",
                  }}
                >
                  <span
                    aria-hidden
                    className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white transition-[left] duration-150 ease-out motion-reduce:transition-none"
                    style={{ left: nightOn ? "calc(100% - 0.125rem - 0.75rem)" : "0.125rem" }}
                  />
                </button>
              </div>
            </div>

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
                      className="rounded-[2px] border border-white/10 bg-white/5 px-1.5 font-mono text-micro tabular-nums text-white/60 transition-colors duration-150 ease-out motion-reduce:transition-none"
                    >
                      <RollingCount value={gc.on} />/{gc.total}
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
                          <div
                            className={`flex items-center gap-2 rounded-[2px] px-1.5 transition-colors duration-150 ease-out motion-reduce:transition-none ${compact ? "py-2" : "py-[5px]"}`}
                            style={{ backgroundColor: on ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0)" }}
                          >
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                              <OsintSwatch shape={item.shape} color={item.color} />
                            </span>
                            <span
                              className={`min-w-0 flex-1 truncate font-sans text-micro leading-4 transition-colors duration-150 ease-out motion-reduce:transition-none ${
                                on ? "text-white" : "text-white/70"
                              }`}
                            >
                              {en ? item.en : item.ko}
                            </span>
                            {count != null ? (
                              <span
                                key={on ? "on" : "off"}
                                data-observe-legend-count={item.id}
                                className={`shrink-0 font-mono text-micro tabular-nums text-white/45 ${
                                  on ? "cv-legend-count-pop" : ""
                                }`}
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
                              className={`relative h-4 w-8 shrink-0 rounded-full border transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none ${compact ? SWITCH_HIT_SLOP : ""}`}
                              style={{
                                borderColor: on ? item.color : "rgba(255,255,255,0.18)",
                                backgroundColor: on ? item.color : "rgba(255,255,255,0.06)",
                              }}
                            >
                              <span
                                aria-hidden
                                className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white transition-[left] duration-150 ease-out motion-reduce:transition-none"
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

/**
 * 우측 고정 토글 범례 — 관측창(인텔 다크)에서만 선다.
 * 위에서부터 flex 기둥 하나로 쌓는다: 11개 요약 토글 → 121개 전체 레이어 범례 → 확대/축소.
 * 두 범례는 한 번에 하나만 펼쳐진다(아코디언) — 겹침 0건, 같은 자리를 두 번 쓰지 않는다.
 * 2026-12-27 필성 지시(「121 전체 범례는 관측창 우측 토글 영역에만」 · 「우측 UI 겹치지 않게!」).
 */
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
  const [fullOpen, setFullOpen] = useState(false);
  const [fullDetailId, setFullDetailId] = useState<string | null>(null);

  // 한 번에 하나만 펼친다 — 둘 다 펼치면 우측 기둥이 화면 높이를 넘는다
  const onToggleOpen = useCallback(() => {
    setFullOpen(false);
    setOpen((v) => !v);
  }, []);
  const onToggleFullOpen = useCallback(() => {
    setOpen(false);
    setFullOpen((v) => !v);
  }, []);

  return (
    <div
      data-observe-legend-host
      data-floating-obstacle="observe-legend"
      className={`pointer-events-none fixed flex flex-col items-end gap-1.5 ${zc("mapControl")}`}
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
      <OsintGroupedLegendView
        en={en}
        compact={compact}
        prefs={prefs}
        counts={counts}
        open={fullOpen}
        onToggleOpen={onToggleFullOpen}
        onToggle={onToggle}
        detailId={fullDetailId}
        onDetail={setFullDetailId}
      />
      {globeRef ? (
        <div className="pointer-events-auto flex justify-end pr-0.5" data-observe-zoom-slot>
          <MapZoomControl globeRef={globeRef} isCompactUi={compact} inline />
        </div>
      ) : null}
    </div>
  );
}
