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
 */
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
  /* 화면 위·좌우 끝에 걸리면 안쪽으로 뒤집는다 */
  const flipY = y < 96;
  const alignX = x < 110 ? "left" : x > vw - 110 ? "right" : "center";
  const transformX = alignX === "left" ? "0%" : alignX === "right" ? "-100%" : "-50%";
  const top = flipY ? y + 14 : y - 10;
  const transformY = flipY ? "0%" : "-100%";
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
      style={{ left: x, top, transform: `translate(${transformX}, ${transformY})` }}
      className={`pointer-events-none fixed ${zc("toast")} max-w-[18rem] rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-1 font-mono text-micro leading-tight text-cv-termText shadow-[0_6px_16px_rgba(0,0,0,0.6)]`}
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
