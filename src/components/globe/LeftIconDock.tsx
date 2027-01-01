"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { zc } from "@/lib/uiStack";
import {
  predictionMarketPulseClass,
  type PredictionMarketPulseMode,
} from "@/lib/predictionMarketFlashPulse";

export type LeftDockItem = {
  id: string;
  label: string;
  hint: string;
  /** 선 아이콘(`dockIcons.tsx`). 이모지는 쓰지 않는다 */
  icon?: ReactNode;
  active?: boolean;
  onPress?: () => void;
  href?: string;
  /** 아이콘 모서리에 붙는 숫자. 0이거나 없으면 달지 않는다 */
  badge?: number;
  /**
   * 시장 관련 Flash가 뜬 동안의 잠깐 깜빡임(예측시장 칸). `pulse`는 opacity 애니메이션,
   * `static`은 모션 줄이기·저사양에서의 정지 점, `none`/없음은 평소 모양 그대로.
   */
  pulse?: PredictionMarketPulseMode;
  /** 예측 시장처럼 자체 팝오버를 가진 칸은 그 컴포넌트를 그대로 꽂는다 */
  node?: ReactNode;
  /**
   * 독 안에서 성격이 바뀌는 자리 — 앞 칸과 이 값이 다르면 그 사이에 얇은 구분선과
   * 작은 갈래 이름(실시간 · 분석·기록 · 시장)이 선다.
   */
  group?: DockGroupId;
};

export type DockGroupId = "live" | "analysis" | "market";

/** 독 갈래 이름 — 왼쪽 독에서 성격별 묶음을 나누는 작은 표기 */
export const DOCK_GROUP_LABEL: Record<DockGroupId, { ko: string; en: string }> = {
  live: { ko: "실시간", en: "Live" },
  analysis: { ko: "분석·기록", en: "Analysis" },
  market: { ko: "시장", en: "Market" },
};

/**
 * 왼쪽 세로 슬림 독 — 지구본 왼쪽 가장자리에 붙은 아이콘 기둥.
 *
 * 전에는 이것들이 모두 상단 바에 글자 단추로 늘어서 있었다(레이어·항로 위험도·심층 보고·
 * 조직도·예측 시장·메일). 상단은 네 줄로 두꺼워져 지구본 위 하늘을 덮었고, 정작 지구본을
 * 보러 온 사람은 도구를 찾느라 위를 읽어야 했다(2026-12-14).
 *
 * 여기서는 한 줄 아이콘으로 세로로 세우고, 이름은 아이콘 아래 11px 라벨로 붙인다(전에는 호버에만 떴다).
 * Figma 「독 개선안」(2026-12-19): 선 아이콘 24px · 라벨 11px · 선택 표시(호박색 왼쪽 막대와 올린 표면) —
 * 순서는 속보 → 항로 → 심층 → 조직도 → 색인함 → 예측시장(맨 아래 칸). 지구본 가운데는
 * 건드리지 않는다(폭 2.75rem). 각 칸의 id는 상단 바에 있을 때 쓰던 것을 그대로 둔다 —
 * e2e·검증 스크립트가 `#layer-panel-toggle` 같은 이름으로 이 단추를 찾는다.
 */
export function LeftIconDock({
  en,
  items,
  hidden = false,
}: {
  en: boolean;
  items: LeftDockItem[];
  hidden?: boolean;
}) {
  if (hidden || items.length === 0) return null;
  return (
    <nav
      className={`cv-desktop-only pointer-events-auto fixed left-1.5 top-1/2 flex -translate-y-1/2 flex-col items-stretch gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg p-1 text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.6)] ${zc("nav")}`}
      aria-label={en ? "Main tools" : "주요 도구"}
      data-left-icon-dock
    >
      {items.map((item, index) => {
        const prevGroup = index > 0 ? items[index - 1]!.group : undefined;
        const showGroupDivider = Boolean(item.group) && item.group !== prevGroup;
        const groupLabel = item.group ? DOCK_GROUP_LABEL[item.group] : null;
        const body = (
          <>
            {item.active ? (
              <span aria-hidden className="absolute -left-1 top-2 h-7 w-[2px] rounded-none bg-cv-amber" />
            ) : null}
            <span aria-hidden className="flex h-6 w-6 items-center justify-center">
              {item.icon}
            </span>
            <span className="mt-0.5 text-center text-micro font-medium leading-[1.05]">{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span
                aria-hidden
                data-left-dock-badge={item.id}
                className="absolute -right-0.5 -top-0.5 min-w-[1.05rem] rounded-[2px] border border-cv-termBg bg-cv-amber px-1 text-center font-mono text-micro font-semibold leading-[1.05rem] tabular-nums text-[#02040a]"
              >
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            ) : null}
          </>
        );
        const base = `group relative flex h-11 w-12 flex-col items-center justify-center rounded-[2px] border transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-info ${
          item.active
            ? "border-cv-amber/60 bg-cv-termRaised text-cv-termText shadow-[inset_0_0_0_1px_rgb(var(--cv-amber)/0.25)]"
            : "border-transparent text-cv-termMuted hover:border-cv-termLine hover:bg-cv-termPanel hover:text-cv-termText"
        }`;
        const tooltip = (
          <span className="pointer-events-none absolute left-full top-1/2 z-10 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1 font-mono text-micro text-cv-termText shadow-[0_8px_20px_rgba(0,0,0,0.6)] group-hover:block group-focus-visible:block">
            {item.hint}
          </span>
        );

        const itemNode = item.node ? (
          <div key={item.id} className="relative flex w-12 flex-col items-center" data-left-dock-item={item.id}>
            {item.node}
            {tooltip}
          </div>
        ) : (() => {
          const pulseMode = item.pulse && item.pulse !== "none" ? item.pulse : null;
          const pulseClass = pulseMode ? ` ${predictionMarketPulseClass(pulseMode)}` : "";
          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                id={item.id}
                title={item.hint}
                className={`${base}${pulseClass}`}
                aria-label={item.hint}
                data-left-dock-item={item.id}
                data-pm-flash-pulse={pulseMode ?? undefined}
              >
                {body}
                {tooltip}
              </Link>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              id={item.id}
              onClick={item.onPress}
              title={item.hint}
              className={`${base}${pulseClass}`}
              aria-label={item.hint}
              aria-pressed={item.active}
              data-left-dock-item={item.id}
              data-pm-flash-pulse={pulseMode ?? undefined}
            >
              {body}
              {tooltip}
            </button>
          );
        })();
        return (
          <Fragment key={`row-${item.id}`}>
            {showGroupDivider && groupLabel ? (
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label={en ? groupLabel.en : groupLabel.ko}
                title={en ? groupLabel.en : groupLabel.ko}
                data-left-dock-group-divider={item.group}
                className="flex w-full flex-col items-center gap-0.5 py-0.5"
              >
                <span aria-hidden className="h-px w-7 bg-cv-termLine/80" />
                <span className="text-center text-[9px] font-medium leading-none text-cv-termMuted/85">
                  {en ? groupLabel.en : groupLabel.ko}
                </span>
              </div>
            ) : null}
            {itemNode}
          </Fragment>
        );
      })}
    </nav>
  );
}
