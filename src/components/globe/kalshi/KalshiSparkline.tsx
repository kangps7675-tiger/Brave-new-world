"use client";

import { PM_ALERT, PM_OK, PM_RULE } from "@/components/globe/polymarket/paper";
import { sparkTrend } from "@/lib/polymarket/liveBatch";

/**
 * Kalshi 목록 한 줄의 미니 그래프 — Kalshi 공개 캔들의 실제 체결 종가만 잇는다.
 *
 * 서버가 준 점이 2개 미만이면 아무것도 그리지 않는다. 점 하나짜리 선이나
 * 지어낸 값은 없느니만 못하다. 값은 `useKalshiHistory`가 받아 온다.
 */
export function KalshiSparkline({
  points,
  width = 46,
  height = 14,
}: {
  points: readonly number[];
  width?: number;
  height?: number;
}) {
  if (points.length < 2) return null;

  const trend = sparkTrend(points);
  const color = trend === "up" ? PM_OK : trend === "down" ? PM_ALERT : PM_RULE;
  let min = points[0]!;
  let max = points[0]!;
  for (const point of points) {
    if (point < min) min = point;
    if (point > max) max = point;
  }
  const span = max - min;
  const last = points.length - 1;
  const x = (index: number) => (index / last) * width;
  const y = (value: number) => (span < 1e-9 ? height / 2 : height - 1.5 - ((value - min) / span) * (height - 3));

  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(2)} ${y(point).toFixed(2)}`)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="block shrink-0 overflow-visible"
      aria-hidden
      focusable="false"
      data-kalshi-spark={trend}
      data-kalshi-spark-points={points.length}
    >
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={1}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={x(last)} cy={y(points[last]!)} r={1.3} fill={color} />
    </svg>
  );
}
