"use client";

import { createPortal } from "react-dom";
import { zc } from "@/lib/uiStack";
import type { TrendTooltipData } from "@/lib/trendChart";

/**
 * 선 그래프 호버 툴팁 — 화면에 fixed 로 띄워 표·카드의 overflow 에 잘리지 않게 한다.
 * 십자선·점 강조는 각 차트가 그리고, 이 상자만 화면 좌표(anchor)에 붙인다.
 *
 * 첫 줄: 정확한 시각(원본에 시각이 없으면 「관측일 · 시각 미확인」 또는 「시각 미확인」).
 * 둘째 줄: 가격(값). 셋째 줄: 직전 대비 등락(+/-)과 % — 오르면 초록, 내리면 빨강.
 *
 * 좌우 끝 판단은 툴팁 반폭(18rem의 절반)을 기준으로 한다 — 좁은 폰(390px)에서 가운데 정렬이
 * 화면 밖으로 넘치지 않게 2026-12-27 모바일 완성도에서 고침.
 */

export const TREND_TOOLTIP_MAX_WIDTH = 288;
const TREND_TOOLTIP_MARGIN = 8;
/** 이 폭 밑이면 좁은 화면(폰) — 툴팁을 화면 안으로 밀어 넣는다. 이상이면 데스크톱 규칙 그대로 */
export const TREND_TOOLTIP_NARROW_VW = 640;

export type TrendTooltipPlacement = {
  alignX: "left" | "center" | "right";
  flipY: boolean;
  /** 툴팁의 left(px) — 좁은 화면에서는 화면 안으로 밀어 넣은 값 */
  left: number;
  transformX: string;
  transformY: string;
  top: number;
};

export function trendTooltipPlacement(anchor: { x: number; y: number }, vw: number): TrendTooltipPlacement {
  /* 화면 위에 걸리면 아래로 뒤집는다 */
  const flipY = anchor.y < 96;
  const top = flipY ? anchor.y + 14 : anchor.y - 10;
  const transformY = flipY ? "0%" : "-100%";
  if (vw >= TREND_TOOLTIP_NARROW_VW) {
    /* 데스크톱 — 2026-12-27 이전과 같은 규칙(점에서 110px 안이면 왼/오른쪽 정렬) */
    const alignX = anchor.x < 110 ? "left" : anchor.x > vw - 110 ? "right" : "center";
    const transformX = alignX === "left" ? "0%" : alignX === "right" ? "-100%" : "-50%";
    return { alignX, flipY, left: anchor.x, transformX, transformY, top };
  }
  /* 좁은 화면(390px 등) — 툴팁 최대 폭이 화면 폭보다 크면 가장자리에서 잘리므로,
     중심을 화면 안 [margin + 반폭, vw - margin - 반폭] 으로 가둔다 */
  const tipWidth = Math.min(TREND_TOOLTIP_MAX_WIDTH, Math.max(0, vw - TREND_TOOLTIP_MARGIN * 2));
  const half = tipWidth / 2;
  const left = Math.min(Math.max(anchor.x, TREND_TOOLTIP_MARGIN + half), Math.max(TREND_TOOLTIP_MARGIN + half, vw - TREND_TOOLTIP_MARGIN - half));
  return { alignX: "center", flipY, left, transformX: "-50%", transformY, top };
}

export function TrendTooltip({
  anchor,
  tip,
  lang = "ko",
}: {
  anchor: { anchorX: number; anchorY: number } | { x: number; y: number };
  tip: TrendTooltipData | null;
  lang?: "ko" | "en";
}) {
  if (!tip || typeof document === "undefined" || !document.body) return null;
  const en = lang === "en";
  const x = "anchorX" in anchor ? anchor.anchorX : anchor.x;
  const y = "anchorY" in anchor ? anchor.anchorY : anchor.y;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const place = trendTooltipPlacement({ x, y }, vw);
  const { transformX, transformY, top } = place;
  const changeTone =
    tip.direction === "up"
      ? "text-cv-up"
      : tip.direction === "down"
        ? "text-cv-down"
        : "text-cv-termMuted";

  return createPortal(
    <div
      role="tooltip"
      data-trend-tooltip
      data-trend-tooltip-direction={tip.direction}
      data-time-known={tip.timeKnown ? "1" : "0"}
      data-trend-tooltip-align={place.alignX}
      style={{ left: place.left, top, transform: `translate(${transformX}, ${transformY})` }}
      className={`pointer-events-none fixed ${zc("toast")} max-w-[min(18rem,calc(100vw-1rem))] rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 font-mono text-micro leading-tight text-cv-termText shadow-[0_6px_16px_rgba(0,0,0,0.6)]`}
    >
      <div data-trend-tooltip-time className="whitespace-nowrap text-cv-termMuted">
        {tip.timeText}
      </div>
      {tip.seriesLabel ? (
        <div data-trend-tooltip-series className="whitespace-nowrap text-cv-text2">
          {tip.seriesLabel}
        </div>
      ) : null}
      <div className="whitespace-nowrap">
        <span data-trend-tooltip-value className="font-bold">
          {tip.valueText}
        </span>{" "}
        {tip.changeKnown ? (
          <span data-trend-tooltip-change className={changeTone}>
            {en ? "vs prior" : "직전 대비"} {tip.changeText}
          </span>
        ) : (
          <span data-trend-tooltip-change className="text-cv-termMuted">
            {tip.changeText}
          </span>
        )}
      </div>
    </div>,
    document.body,
  );
}
