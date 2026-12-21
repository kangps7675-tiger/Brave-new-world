"use client";

import { useId } from "react";
import { sparklineGeometry, type SparklineDirection } from "@/lib/mobileApp/sparkline";

const COLORS: Record<SparklineDirection, string> = {
  up: "#34d399",
  down: "#ef4444",
  flat: "#94a3b8",
};

/**
 * 경량 SVG 터미널 스파크라인 — 2026-12-21 지시("그래프 같이").
 *
 * IBM Carbon + 블룸버그 터미널 톤: 1px 헤어라인 격자 위에 에메랄드(상승)·로즈(하락)·
 * 슬레이트(보합) 선. 실제 히스토리 값이 2개 미만이면 선을 그리지 않고 「차트 대기」로 둔다.
 * 장식이 목적이 아니라 «값이 움직였는지»만 한눈에 보여 주는 최소 그래프다.
 */
export function MobileSparkline({
  values,
  width = 64,
  height = 18,
  className = "",
  ariaLabel,
  waitingLabel,
  showWaiting = true,
  directionOverride,
}: {
  values: readonly (number | null | undefined)[];
  width?: number;
  height?: number;
  className?: string;
  ariaLabel?: string;
  /** 히스토리가 없을 때 적는 말 — 기본 「차트 대기」 */
  waitingLabel?: string;
  /** 목록 쪽에서는 데이터 없을 때 아무것도 그리지 않을 수도 있다 */
  showWaiting?: boolean;
  directionOverride?: SparklineDirection;
}) {
  const gradientId = useId().replace(/[:]/g, "");
  const geo = sparklineGeometry(values, { width, height });
  if (!geo) {
    if (!showWaiting) return null;
    return (
      <span
        data-mobile-sparkline
        data-mobile-sparkline-state="waiting"
        className={`inline-flex shrink-0 items-center font-mono text-micro leading-none ${className}`}
        style={{ color: "#94a3b8" }}
      >
        {waitingLabel ?? "차트 대기"}
      </span>
    );
  }
  const direction = directionOverride ?? geo.direction;
  const stroke = COLORS[direction];
  const grid = "rgba(148,163,184,0.22)";
  return (
    <svg
      data-mobile-sparkline
      data-mobile-sparkline-state="ready"
      data-mobile-sparkline-direction={direction}
      data-mobile-sparkline-points={geo.count}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`shrink-0 ${className}`}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <defs>
        <linearGradient id={`sp-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* 1px 헤어라인 격자 — 위·가운데·아래 */}
      <line x1="0" y1="0.5" x2={width} y2="0.5" stroke={grid} strokeWidth="1" />
      <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke={grid} strokeWidth="1" strokeDasharray="2 2" />
      <line x1="0" y1={height - 0.5} x2={width} y2={height - 0.5} stroke={grid} strokeWidth="1" />
      <path d={geo.area} fill={`url(#sp-${gradientId})`} />
      <polyline
        points={geo.points}
        fill="none"
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default MobileSparkline;
