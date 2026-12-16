"use client";

import { PM_ALERT, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_RULE } from "@/components/globe/polymarket/paper";
import { cumulativeExpectedBps, rateWindowLabel } from "@/lib/macro/ratePath";
import type { RatePathWindow } from "@/lib/macro/types";

/**
 * 연준 금리 경로 — 회의마다 시장이 매긴 확률을 기대 변화(bp)로 바꿔 계단선으로 잇는다.
 *
 * 세로축은 오늘 0bp에서 시작해 회의를 지날수록 쌓이는 기대 변화다. 각 점은 그 회의까지의
 * 누적 기대치(확률 가중)이고, 회의 하나의 값은 그 회의의 기대 변화를 더한 것이다. 확률의
 * 합을 1로 맞춘 뒤 계산하므로 회의별 분포가 그대로 눈금이 된다.
 *
 * 값이 붙지 않은 회의는 점을 찍지 않는다. 회의가 하나도 없으면 이 그림을 그리지 않고,
 * 부르는 쪽이 빈 상태 문구를 세운다.
 */

export type RatePathPoint = {
  x: number;
  y: number;
  cumulativeBps: number;
  window: RatePathWindow;
};

export type RatePathGeometry = {
  points: RatePathPoint[];
  stepPath: string;
  zeroY: number;
  minBps: number;
  maxBps: number;
  width: number;
  height: number;
};

export const RATE_PATH_VIEWBOX = { width: 300, height: 84 } as const;

const PAD_LEFT = 24;
const PAD_RIGHT = 38;
const PAD_TOP = 10;
const PAD_BOTTOM = 15;
/** 눈금을 이 단위로 넓혀 그린다 — 10bp 아래로는 읽기 어렵다 */
const SCALE_STEP_BPS = 10;

export function ratePathGeometry(
  windows: readonly RatePathWindow[],
  options?: { width?: number; height?: number },
): RatePathGeometry | null {
  if (windows.length === 0) return null;
  const width = options?.width ?? RATE_PATH_VIEWBOX.width;
  const height = options?.height ?? RATE_PATH_VIEWBOX.height;
  const plotWidth = width - PAD_LEFT - PAD_RIGHT;
  const plotHeight = height - PAD_TOP - PAD_BOTTOM;

  const cumulative = cumulativeExpectedBps(windows);
  const values = [0, ...cumulative];
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < SCALE_STEP_BPS) {
    const middle = (min + max) / 2;
    min = middle - SCALE_STEP_BPS;
    max = middle + SCALE_STEP_BPS;
  }
  min = Math.floor(min / SCALE_STEP_BPS) * SCALE_STEP_BPS;
  max = Math.ceil(max / SCALE_STEP_BPS) * SCALE_STEP_BPS;
  if (max === min) max = min + SCALE_STEP_BPS;

  const yFor = (bps: number) => PAD_TOP + plotHeight - ((bps - min) / (max - min)) * plotHeight;
  const xFor = (index: number) => PAD_LEFT + ((index + 1) / windows.length) * plotWidth;

  const points: RatePathPoint[] = windows.map((window, index) => ({
    x: xFor(index),
    y: yFor(cumulative[index] ?? 0),
    cumulativeBps: cumulative[index] ?? 0,
    window,
  }));

  let stepPath = `M${PAD_LEFT} ${yFor(0)}`;
  for (const point of points) {
    stepPath += ` H${point.x.toFixed(2)} V${point.y.toFixed(2)}`;
  }

  return {
    points,
    stepPath,
    zeroY: yFor(0),
    minBps: min,
    maxBps: max,
    width,
    height,
  };
}

/** 점의 방향 — 인상(위)은 붉게, 인하(아래)는 청록으로 */
export function ratePathPointColor(bps: number): string {
  if (bps > 0) return PM_ALERT;
  if (bps < 0) return PM_OK;
  return PM_MUTED;
}

/** 툴팁·스크린리더용 한 줄 — 회의와 결과별 확률을 그대로 적는다 */
export function rateWindowSummaryText(window: RatePathWindow, lang: "ko" | "en"): string {
  const date = rateWindowLabel(window.decisionDate, lang);
  const outcomes = window.outcomes
    .map((outcome) => {
      const label =
        outcome.bps === 0
          ? lang === "ko"
            ? "동결"
            : "Hold"
          : `${Math.abs(outcome.bps)}bp ${outcome.bps > 0 ? (lang === "ko" ? "인상" : "hike") : lang === "ko" ? "인하" : "cut"}`;
      return `${label} ${(outcome.probability * 100).toFixed(1)}%`;
    })
    .join(" · ");
  const expected = `${window.expectedBps > 0 ? "+" : ""}${window.expectedBps}bp`;
  return lang === "ko" ? `${date} · ${outcomes} · 기대 ${expected}` : `${date} · ${outcomes} · expected ${expected}`;
}

export function RatePathCurve({
  windows,
  lang,
  width = RATE_PATH_VIEWBOX.width,
  height = RATE_PATH_VIEWBOX.height,
}: {
  windows: readonly RatePathWindow[];
  lang: "ko" | "en";
  width?: number;
  height?: number;
}) {
  const geometry = ratePathGeometry(windows, { width, height });
  if (!geometry) return null;
  const en = lang === "en";
  const last = geometry.points[geometry.points.length - 1]!;
  const lastText = `${last.cumulativeBps > 0 ? "+" : ""}${last.cumulativeBps}bp`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      role="image"
      aria-label={
        en
          ? `Market-implied Fed path: ${lastText} cumulative through ${rateWindowLabel(last.window.decisionDate, lang)}`
          : `시장이 매긴 연준 금리 경로: ${rateWindowLabel(last.window.decisionDate, lang)}까지 누적 ${lastText}`
      }
      className="block w-full overflow-visible"
      data-rate-path-curve
    >
      {/* 0bp 기준선 */}
      <line
        x1={PAD_LEFT}
        x2={width - PAD_RIGHT + 6}
        y1={geometry.zeroY}
        y2={geometry.zeroY}
        stroke={PM_RULE}
        strokeWidth={1}
        strokeDasharray="3 3"
      />
      <text x={2} y={geometry.zeroY + 3} fontSize={8} fill={PM_FAINT}>
        0
      </text>

      <path d={geometry.stepPath} fill="none" stroke={PM_INK} strokeWidth={1.4} strokeLinejoin="round" />

      {geometry.points.map((point) => (
        <g key={point.window.id}>
          <circle cx={point.x} cy={point.y} r={2.4} fill={ratePathPointColor(point.cumulativeBps)} />
          <text x={point.x} y={height - 4} fontSize={8} fill={PM_MUTED} textAnchor="middle">
            {rateWindowLabel(point.window.decisionDate, lang, "short")}
          </text>
          <title>{rateWindowSummaryText(point.window, lang)}</title>
        </g>
      ))}

      <text
        x={width - 2}
        y={Math.min(height - 4, Math.max(9, last.y - 4))}
        fontSize={9}
        fontWeight={600}
        fill={ratePathPointColor(last.cumulativeBps)}
        textAnchor="end"
      >
        {lastText}
      </text>
    </svg>
  );
}
