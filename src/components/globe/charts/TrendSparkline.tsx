"use client";

import { useId, type ReactNode } from "react";
import {
  TREND_FLAT_COLOR,
  buildTrendSegments,
  buildTrendSparklineGeometry,
  buildTrendTooltip,
  trendColorForDirection,
  type TrendPoint,
} from "@/lib/trendChart";
import { useTrendHover } from "@/components/globe/charts/useTrendHover";
import { TrendTooltip } from "@/components/globe/charts/TrendTooltip";

/**
 * 미니 스파크라인 — 거시 지표·금리차·COT·트레이더 월 차트 공용.
 *
 * 2026-12-27 필성 지시로 선을 **인접 구간(i−1 → i) 단위**로 나눠 칠한다.
 * 오른 구간은 초록(#34d399), 내린 구간은 빨강(#ef4444), 보합은 중립(#64748b).
 * 마우스를 올리면 그 점에 십자선·점 강조가 서고, 정확한 시각(원본에 없으면 「시각 미확인」)·
 * 값·직전 대비 등락(+/-)·%가 뜬다. 값은 받은 것만 그린다 — 점이 2개 미만이면 아무것도 안 그린다.
 */

const EMPTY: number[] = [];

export type TrendSparklineProps = {
  points: readonly TrendPoint[];
  width: number;
  height: number;
  pad?: number;
  lineWidth?: number;
  lang?: "ko" | "en";
  formatValue: (value: number) => string;
  formatDelta?: (delta: number) => string;
  /** 있으면 role="img" + aria-label, 없으면 aria-hidden */
  ariaLabel?: string;
  /** <svg> 에 붙일 data-* 속성 (예: { "data-desk-spark": "rate-us" }) */
  dataAttrs?: Record<string, string | undefined>;
  className?: string;
  /** 부모 크기를 가득 채우고 viewBox 를 늘려 그린다(트레이더 월 180×44) */
  stretch?: boolean;
  /** 선 아래 옅은 면 채움 */
  area?: boolean;
  /** 기준선: "first" = 첫 값 높이, "zero" = 0 을 사이에 둘 때만 */
  baseline?: "first" | "zero";
  /** 마지막 점 동그라미 */
  endDot?: boolean;
  /** 호버 십자선·툴팁 (기본 true) */
  interactive?: boolean;
  /** 그릴 점이 없을 때 대신 보여 줄 것 */
  fallback?: ReactNode;
};

export function TrendSparkline({
  points,
  width,
  height,
  pad = 2,
  lineWidth = 1.3,
  lang = "ko",
  formatValue,
  formatDelta,
  ariaLabel,
  dataAttrs,
  className,
  stretch = false,
  area = false,
  baseline,
  endDot = false,
  interactive = true,
  fallback = null,
}: TrendSparklineProps) {
  const reactId = useId();
  const clean = points.filter((point) => point && Number.isFinite(point.value));
  const geo = buildTrendSparklineGeometry(
    clean.map((point) => point.value),
    width,
    height,
    pad,
  );
  const xs = geo ? geo.points.map((point) => point.x) : EMPTY;
  const ys = geo ? geo.points.map((point) => point.y) : EMPTY;
  const {
    hover,
    onMouseMove,
    onMouseLeave,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
  } = useTrendHover(xs, ys);

  if (!geo) return <>{fallback}</>;

  const segments = buildTrendSegments(geo.points);
  const firstValue = clean[0]!.value;
  const lastValue = clean[clean.length - 1]!.value;
  const overallDirection = lastValue > firstValue ? "up" : lastValue < firstValue ? "down" : "flat";
  const areaColor = trendColorForDirection(overallDirection);
  const gradientId = `trend-area-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const hoverIndex = interactive && hover ? hover.index : null;
  const hoverPoint = hoverIndex != null ? geo.points[hoverIndex] : null;
  const tip =
    hoverIndex != null
      ? buildTrendTooltip({ points: clean, index: hoverIndex, formatValue, formatDelta, lang })
      : null;
  const baselineY =
    baseline === "first" ? geo.points[0]!.y : baseline === "zero" ? geo.zeroY : null;
  const lastPoint = geo.points[geo.points.length - 1]!;
  const lastSegmentColor =
    segments.length > 0 ? segments[segments.length - 1]!.color : TREND_FLAT_COLOR;
  const vectorEffect = stretch ? "non-scaling-stroke" : undefined;

  return (
    <>
      <svg
        width={stretch ? undefined : width}
        height={stretch ? undefined : height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio={stretch ? "none" : undefined}
        className={className ?? "block"}
        role={ariaLabel ? "img" : undefined}
        aria-label={ariaLabel}
        aria-hidden={ariaLabel ? undefined : true}
        onMouseMove={interactive ? onMouseMove : undefined}
        onMouseLeave={interactive ? onMouseLeave : undefined}
        onPointerDown={interactive ? onPointerDown : undefined}
        onPointerMove={interactive ? onPointerMove : undefined}
        onPointerUp={interactive ? onPointerUp : undefined}
        onPointerCancel={interactive ? onPointerCancel : undefined}
        onPointerLeave={interactive ? onPointerLeave : undefined}
        {...dataAttrs}
      >
        {area ? (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={areaColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor={areaColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>
        ) : null}
        {area ? <path d={geo.areaPath} fill={`url(#${gradientId})`} stroke="none" /> : null}
        {baselineY != null ? (
          <line
            x1={0}
            x2={width}
            y1={baselineY}
            y2={baselineY}
            stroke="#64748b"
            strokeOpacity="0.4"
            strokeWidth="1"
            strokeDasharray="2 3"
            vectorEffect={vectorEffect}
          />
        ) : null}
        {segments.map((segment) => (
          <line
            key={segment.index}
            x1={segment.x1.toFixed(2)}
            y1={segment.y1.toFixed(2)}
            x2={segment.x2.toFixed(2)}
            y2={segment.y2.toFixed(2)}
            stroke={segment.color}
            strokeWidth={lineWidth}
            strokeLinecap="round"
            vectorEffect={vectorEffect}
            data-trend-segment={segment.direction}
            data-trend-from={segment.from}
            data-trend-to={segment.to}
          />
        ))}
        {endDot ? (
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r={1.6}
            fill={lastSegmentColor}
            vectorEffect={vectorEffect}
          />
        ) : null}
        {hoverPoint ? (
          <g data-trend-hover>
            <line
              data-trend-crosshair
              x1={hoverPoint.x}
              x2={hoverPoint.x}
              y1={0}
              y2={height}
              stroke="#94a3b8"
              strokeOpacity="0.5"
              strokeWidth="1"
              strokeDasharray="2 2"
              vectorEffect={vectorEffect}
            />
            <circle
              data-trend-dot
              cx={hoverPoint.x}
              cy={hoverPoint.y}
              r={2.4}
              fill={
                hoverIndex != null && hoverIndex > 0
                  ? segments[hoverIndex - 1]?.color ?? TREND_FLAT_COLOR
                  : TREND_FLAT_COLOR
              }
              stroke="#02040a"
              strokeWidth="1"
            />
          </g>
        ) : null}
      </svg>
      {hover && tip ? (
        <TrendTooltip anchor={{ x: hover.anchorX, y: hover.anchorY }} tip={tip} lang={lang} />
      ) : null}
    </>
  );
}
