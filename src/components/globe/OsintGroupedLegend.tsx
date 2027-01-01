"use client";

import { useCallback, useState } from "react";
import { zc } from "@/lib/uiStack";
import { rightRailTop } from "@/lib/rightRailLayout";
import type { LayerPrefs } from "@/lib/layerPrefs";
import { getLayerItemDescription } from "@/lib/layerItemDescriptions";
import { prefSourceCredit } from "@/lib/layerAttribution";
import {
  OSINT_GROUPS,
  OSINT_LAYER_ITEMS,
  isOsintItemOn,
  osintGroupCounts,
  osintItemsForGroup,
  osintOverallCounts,
  osintWhyFor,
  type OsintLayerItem,
  type OsintSwatchShape,
} from "@/lib/osintVisualHierarchy";

export type OsintLegendCounts = Partial<Record<string, number>>;

export type OsintGroupedLegendViewProps = {
  en: boolean;
  compact: boolean;
  prefs: Partial<LayerPrefs>;
  counts?: OsintLegendCounts;
  open: boolean;
  onToggleOpen: () => void;
  onToggle: (key: keyof LayerPrefs, value: boolean) => void;
  /** 호버·클릭한 레이어의 상세(설명·출처) 카드 */
  detailId?: string | null;
  onDetail?: (id: string | null) => void;
};

/** 범례 스와치 — 지도에 실제로 그려지는 마커 모양·3계열 색과 맞춘 14px 아이콘 */
export function OsintSwatch({ shape, color }: { shape: OsintSwatchShape; color: string }) {
  const common = { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": true as const };
  switch (shape) {
    case "glow":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="6" fill={color} opacity="0.28" />
          <circle cx="7" cy="7" r="3.4" fill={color} />
        </svg>
      );
    case "ring":
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="4.6" fill="none" stroke={color} strokeWidth="1.6" />
        </svg>
      );
    case "diamond":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="8" height="8" transform="rotate(45 7 7)" fill={color} />
        </svg>
      );
    case "square":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="8" height="8" rx="1" fill={color} />
        </svg>
      );
    case "line":
      return (
        <svg {...common}>
          <line x1="1" y1="7" x2="13" y2="7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "dash":
      return (
        <svg {...common}>
          <line
            x1="1"
            y1="7"
            x2="13"
            y2="7"
            stroke={color}
            strokeWidth="1.8"
            strokeDasharray="3 2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "hatch":
      return (
        <svg {...common}>
          <rect x="2" y="2" width="10" height="10" fill={color} opacity="0.16" />
          <rect x="2" y="2" width="10" height="10" fill="none" stroke={color} strokeWidth="1" />
          <line x1="3" y1="10" x2="10" y2="3" stroke={color} strokeWidth="1" />
          <line x1="6" y1="12" x2="12" y2="6" stroke={color} strokeWidth="1" />
        </svg>
      );
    case "fill":
      return (
        <svg {...common}>
          <rect x="2" y="2" width="10" height="10" fill={color} opacity="0.32" />
          <rect x="2" y="2" width="10" height="10" fill="none" stroke={color} strokeWidth="1.2" />
        </svg>
      );
    case "aircraft":
      return (
        <svg {...common}>
          <path d="M7 1.4 L8.4 6.2 L12.6 7.6 L8.4 8.6 L7.6 12.6 L7 10.6 L6.4 12.6 L5.6 8.6 L1.4 7.6 L5.6 6.2 Z" fill={color} />
        </svg>
      );
    case "ship":
      return (
        <svg {...common}>
          <path d="M2 8.6 H12 L10.4 11.4 H3.6 Z" fill={color} />
          <line x1="7" y1="2.4" x2="7" y2="8.6" stroke={color} strokeWidth="1.4" />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="M7 1.2 L8.6 5.2 L12.8 5.5 L9.6 8.2 L10.6 12.4 L7 10.1 L3.4 12.4 L4.4 8.2 L1.2 5.5 L5.4 5.2 Z" fill={color} />
        </svg>
      );
    case "triangle":
      return (
        <svg {...common}>
          <path d="M7 2.2 L12.4 11.4 H1.6 Z" fill={color} />
        </svg>
      );
    case "arc":
      return (
        <svg {...common}>
          <path d="M1.5 11 Q7 0.5 12.5 11" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "dot":
    default:
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="3.2" fill={color} />
        </svg>
      );
  }
}

function countText(
  item: OsintLayerItem,
  counts: OsintLegendCounts | undefined,
  on: boolean,
): string | null {
  if (!item.countKey && !item.staticKind) return null;
  const key = item.staticKind ? `kind:${item.staticKind}` : (item.countKey as string);
  const value = counts?.[key];
  if (typeof value === "number" && Number.isFinite(value)) {
    // 꺼진 레이어는 「—」로 둔다 — 지어낸 0이 아니라 아직 안 불러온 상태를 정직하게 표시
    return on ? value.toLocaleString("en-US") : "—";
  }
  return "—";
}

export function OsintGroupedLegendView({
  en,
  compact,
  prefs,
  counts,
  open,
  onToggleOpen,
  onToggle,
  detailId = null,
  onDetail,
}: OsintGroupedLegendViewProps) {
  const overall = osintOverallCounts(prefs);
  /** 암호 같은 「범례 32/121」 대신 사람 말로 — 「전체 레이어 · 켜진 표시 32개」 */
  const chipLabel = en ? `All layers · shown ${overall.on}` : `전체 레이어 · 켜진 표시 ${overall.on}개`;
  const detailItem =
    detailId != null ? OSINT_LAYER_ITEMS.find((item) => item.id === detailId) ?? null : null;
  const detailDesc = detailItem
    ? getLayerItemDescription(detailItem.descId ?? detailItem.id) ??
      (en ? "No description registered for this layer." : "이 레이어에 등록된 설명이 없습니다.")
    : null;
  const detailWhy = detailItem ? osintWhyFor(detailItem.id, en) : null;
  const detailCredit = detailItem ? prefSourceCredit(detailItem.sourceKey ?? detailItem.prefKey) : null;
  const detailSources = detailCredit
    ? Array.isArray(detailCredit)
      ? detailCredit.map((c) => c.label)
      : [detailCredit.label]
    : [];

  return (
    <div
      data-osint-legend
      data-osint-legend-open={open ? "1" : "0"}
      className="pointer-events-none flex flex-col items-end gap-1.5"
    >
      <button
        type="button"
        onClick={onToggleOpen}
        data-osint-legend-toggle
        aria-expanded={open}
        aria-label={en ? "Layer legend" : "레이어 범례"}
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
          data-osint-legend-panel
          aria-label={en ? "OSINT grouped layer legend" : "OSINT 그룹 레이어 범례"}
          className={`pointer-events-auto flex flex-col overflow-hidden rounded-[2px] border border-white/15 bg-[#050a14] text-white shadow-[0_16px_44px_rgba(0,0,0,0.7)] ${
            compact ? "w-[min(21rem,calc(100vw-1rem))]" : "w-[19.5rem]"
          }`}
        >
          <header className="flex shrink-0 flex-col gap-0.5 border-b border-white/10 px-2.5 py-1.5">
            <span className="flex items-center justify-between gap-2">
              <span className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-white/90">
                {en ? "LEGEND" : "범례"}
              </span>
              <span
                data-osint-legend-total
                className="font-mono text-micro tabular-nums text-[#ff6a2b]"
              >
                {overall.on} / {overall.total}
              </span>
            </span>
            {/* 이 창이 뭘 보여 주는지 1줄 안내 */}
            <span data-legend-guide className="font-sans text-micro leading-snug text-white/55">
              {en
                ? `All ${overall.total} layers in one list. Only the ones switched on are drawn on the globe.`
                : `전체 ${overall.total}개 레이어 목록입니다. 켜진 것만 지구본에 그려지고, 여기서 하나씩 켜고 끕니다.`}
            </span>
          </header>

          <div
            className="min-h-0 overflow-y-auto px-1.5 py-1"
            style={{ maxHeight: compact ? "52dvh" : "62dvh" }}
            data-osint-legend-scroll
          >
            {OSINT_GROUPS.map((group) => {
              const items = osintItemsForGroup(group.id);
              const gc = osintGroupCounts(prefs, group.id);
              return (
                <div key={group.id} data-osint-legend-group={group.id} className="mb-1">
                  <div className="flex items-center justify-between gap-2 px-1 py-1">
                    <span className="flex items-center gap-1.5 font-mono text-micro font-bold uppercase tracking-[0.12em] text-white/80">
                      <span
                        aria-hidden
                        className="inline-block h-1.5 w-1.5"
                        style={{ backgroundColor: group.accent }}
                      />
                      {en ? group.en : group.ko}
                    </span>
                    <span
                      data-osint-legend-group-count={group.id}
                      className="rounded-[2px] border border-white/10 bg-white/5 px-1 font-mono text-micro tabular-nums text-white/60"
                    >
                      {gc.on}/{gc.total}
                    </span>
                  </div>
                  <ul className="flex flex-col">
                    {items.map((item) => {
                      const on = isOsintItemOn(prefs, item);
                      const count = countText(item, counts, on);
                      const active = detailId === item.id;
                      const why = osintWhyFor(item.id, en);
                      return (
                        <li
                          key={item.prefKey as string}
                          data-osint-legend-item={item.id}
                          data-osint-legend-on={on ? "1" : "0"}
                        >
                          <div
                            className={`group flex items-center gap-1.5 rounded-[2px] px-1 py-[3px] ${
                              active ? "bg-white/10" : "hover:bg-white/5"
                            }`}
                          >
                            <button
                              type="button"
                              data-osint-legend-detail={item.id}
                              onClick={() => onDetail?.(active ? null : item.id)}
                              title={why ?? (en ? "Show source & description" : "출처·설명 보기")}
                              className="flex min-w-0 flex-1 flex-col items-stretch gap-0 text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b]"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                                  <OsintSwatch shape={item.shape} color={item.color} />
                                </span>
                                <span className="min-w-0 flex-1 truncate font-sans text-micro leading-4 text-white/90">
                                  {en ? item.en : item.ko}
                                </span>
                                {count != null ? (
                                  <span
                                    data-osint-legend-count={item.id}
                                    className="shrink-0 font-mono text-micro tabular-nums text-white/55"
                                  >
                                    {count}
                                  </span>
                                ) : null}
                              </span>
                              {why ? (
                                <span
                                  data-osint-legend-why={item.id}
                                  className="hidden pl-5 font-sans text-micro leading-snug text-white/55 group-hover:block group-focus-within:block"
                                >
                                  {why}
                                </span>
                              ) : null}
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={on}
                              aria-label={`${en ? item.en : item.ko} ${on ? (en ? "on" : "켜짐") : en ? "off" : "꺼짐"}`}
                              data-osint-legend-toggle-pref={item.prefKey as string}
                              onClick={() => onToggle(item.prefKey, !on)}
                              className="relative h-3.5 w-7 shrink-0 rounded-full border transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b]"
                              style={{
                                borderColor: on ? item.color : "rgba(255,255,255,0.18)",
                                backgroundColor: on ? item.color : "rgba(255,255,255,0.06)",
                              }}
                            >
                              <span
                                aria-hidden
                                className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-white transition-all"
                                style={{ left: on ? "calc(100% - 0.125rem - 0.625rem)" : "0.125rem" }}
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

          {detailItem ? (
            <footer
              data-osint-legend-detail-card={detailItem.id}
              className="shrink-0 border-t border-white/10 bg-[#080f1c] px-2.5 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <OsintSwatch shape={detailItem.shape} color={detailItem.color} />
                  <span className="truncate font-sans text-micro font-semibold text-white/95">
                    {en ? detailItem.en : detailItem.ko}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onDetail?.(null)}
                  aria-label={en ? "Close layer details" : "레이어 설명 닫기"}
                  className="shrink-0 font-mono text-micro text-white/50 hover:text-white"
                >
                  ✕
                </button>
              </div>
              {detailWhy ? (
                <p
                  data-osint-legend-detail-why
                  className="mt-1 font-sans text-micro font-medium leading-snug text-[#ffb08a]"
                >
                  {detailWhy}
                </p>
              ) : null}
              {detailDesc ? (
                <p className="mt-1 font-sans text-micro leading-snug text-white/70">{detailDesc}</p>
              ) : null}
              {detailSources.length > 0 ? (
                <p
                  data-osint-legend-detail-source
                  className="mt-1 font-mono text-micro leading-snug text-white/55"
                >
                  {en ? "Source: " : "출처: "}
                  {detailSources.join(" · ")}
                </p>
              ) : (
                <p className="mt-1 font-mono text-micro leading-snug text-white/45">
                  {en ? "Source: not linked" : "출처: 미연결"}
                </p>
              )}
            </footer>
          ) : (
            <p className="shrink-0 border-t border-white/10 px-2.5 py-1 font-sans text-micro leading-snug text-white/45">
              {en
                ? "Tap a name for its source & description. Counts show live loaded features only (— = off/not loaded)."
                : "이름을 누르면 출처·설명이 뜹니다. 숫자는 지금 불러온 실제 피처 수만 셉니다(— = 꺼짐/미로딩)."}
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}

export type OsintGroupedLegendProps = {
  en: boolean;
  compact: boolean;
  prefs: Partial<LayerPrefs>;
  counts?: OsintLegendCounts;
  onToggle: (key: keyof LayerPrefs, value: boolean) => void;
};

/** 우측 고정 그룹 범례 — 첫 진입에는 접힌 칩(`범례 N/M`)으로 시작한다 */
export function OsintGroupedLegend({ en, compact, prefs, counts, onToggle }: OsintGroupedLegendProps) {
  const [open, setOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const onToggleOpen = useCallback(() => setOpen((v) => !v), []);

  return (
    <div
      data-osint-legend-host
      data-floating-obstacle="osint-legend"
      className={`pointer-events-none fixed flex justify-end ${zc("mapControl")}`}
      style={{
        top: rightRailTop(compact),
        right: "0.75rem",
        maxWidth: "calc(100vw - 1rem)",
      }}
    >
      <OsintGroupedLegendView
        en={en}
        compact={compact}
        prefs={prefs}
        counts={counts}
        open={open}
        onToggleOpen={onToggleOpen}
        onToggle={onToggle}
        detailId={detailId}
        onDetail={setDetailId}
      />
    </div>
  );
}
