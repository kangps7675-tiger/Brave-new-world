"use client";

import { PM_ALERT, PM_OK, PM_RULE } from "@/components/globe/polymarket/paper";
import { sparkTrend } from "@/lib/polymarket/liveBatch";

/**
 * 목록 한 줄의 미니 그래프 — 최근 확률 흐름과 지금 끝점.
 *
 * 눈금도 축도 없다. 숫자는 옆 칸에 이미 있고, 여기서는 **방향과 끝점**만 보여 준다.
 * 값은 모두 Polymarket이 알려 준 것이라 지어낸 선이 아니고, 실시간 값이 들어오면
 * 오른쪽 끝이 그 값으로 옮겨 간다. 글자를 읽지 않아도 줄이 살아 있는지 보인다.
 *
 * 점이 하나뿐이면(변동 값을 못 받은 마켓) 그리지 않는다 — 점 하나짜리 선은 거짓말이 된다.
 */
export function PolymarketSparkline({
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
  // 위아래로 잘리지 않게 1.5px씩 띄운다. 거의 평평하면 가운데 줄로 그린다.
  const y = (value: number) =>
    span < 1e-9 ? height / 2 : height - 1.5 - ((value - min) / span) * (height - 3);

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
      data-pm-spark={trend}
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
