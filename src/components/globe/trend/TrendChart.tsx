"use client";

import { useRef, useState } from "react";
import { useDockExpanded } from "@/components/globe/dockExpandContext";

export type ChartSeries = {
  key: string;
  label: string;
  /** null = 그날 집계 없음 */
  values: Array<number | null>;
  /** amber 기본 팔레트 */
  color?: string;
  /** 첫 계열만 면을 채운다 */
  fill?: boolean;
  dashed?: boolean;
};

type Props = {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  /** 툴팁·축에 붙는 단위 */
  unit: string;
  /** 값 표시 자릿수 */
  digits?: number;
  ariaLabel: string;
  emptyText: string;
  /** 값이 없는 지점의 툴팁 표기 */
  missingText?: string;
};

const W = 300;

function fmt(v: number, digits: number): string {
  if (digits === 0 && Math.abs(v) >= 1000) return v.toLocaleString("ko-KR");
  return v.toFixed(digits).replace(/\.0+$/, "");
}

/**
 * 날짜별 추세선 — 마우스/터치 위치의 날짜 값을 보여 준다.
 * 값이 없는 날은 선을 끊는다(0으로 이어 붙이면 없던 바닥이 생긴다).
 */
export function TrendChart({
  labels,
  series,
  height: heightProp,
  unit,
  digits = 1,
  ariaLabel,
  emptyText,
  missingText = "집계 없음",
}: Props) {
  const expanded = useDockExpanded();
  const height = heightProp ?? (expanded ? 240 : 88);
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const n = labels.length;
  const max = Math.max(
    0,
    ...series.flatMap((s) => s.values.filter((v): v is number => v != null)),
  );
  if (n < 2 || max <= 0) {
    return (
      <p className="px-2 py-3 text-micro text-amber-200/50">{emptyText}</p>
    );
  }

  const y = (v: number) => height - (v / max) * (height - 6) - 2;
  const x = (i: number) => (i / (n - 1)) * W;

  const segmentsOf = (s: ChartSeries) => {
    const out: string[] = [];
    let current: string[] = [];
    s.values.forEach((v, i) => {
      if (v == null) {
        if (current.length > 1) out.push(current.join(" "));
        current = [];
        return;
      }
      current.push(`${current.length === 0 ? "M" : "L"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`);
    });
    if (current.length > 1) out.push(current.join(" "));
    return out;
  };

  const areaOf = (s: ChartSeries) => {
    const pts = s.values
      .map((v, i) => ({ v, i }))
      .filter((p): p is { v: number; i: number } => p.v != null);
    if (pts.length < 2) return null;
    const up = pts
      .map((p, k) => `${k === 0 ? "M" : "L"}${x(p.i).toFixed(2)} ${y(p.v).toFixed(2)}`)
      .join(" ");
    return `${up} L${x(pts[pts.length - 1].i).toFixed(2)} ${height} L${x(pts[0].i).toFixed(2)} ${height} Z`;
  };

  const onMove = (clientX: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHover(Math.round(ratio * (n - 1)));
  };

  const hoverLabel = hover != null ? labels[hover] : null;

  return (
    <div className="px-2 pb-1 pt-1">
      <div
        ref={boxRef}
        className="relative touch-pan-y"
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerDown={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onPointerCancel={() => setHover(null)}
        role="img"
        aria-label={ariaLabel}
      >
        <svg
          viewBox={`0 0 ${W} ${height}`}
          width="100%"
          height={height}
          preserveAspectRatio="none"
          className="block overflow-visible"
        >
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(245 158 11)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="rgb(245 158 11)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={0}
              x2={W}
              y1={height * f}
              y2={height * f}
              stroke="rgba(245,158,11,0.12)"
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {series.map((s) => {
            const area = s.fill ? areaOf(s) : null;
            return (
              <g key={s.key}>
                {area ? <path d={area} fill="url(#trend-fill)" /> : null}
                {segmentsOf(s).map((d, k) => (
                  <path
                    key={k}
                    d={d}
                    fill="none"
                    stroke={s.color ?? "rgb(251 191 36)"}
                    strokeWidth={1.4}
                    strokeDasharray={s.dashed ? "3 2" : undefined}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            );
          })}
          {hover != null ? (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={0}
              y2={height}
              stroke="rgba(253,230,138,0.55)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {hover != null && hoverLabel ? (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-[5.5rem] rounded-[2px] border border-amber-500/40 bg-[#171008]/95 px-1.5 py-1 text-micro leading-tight text-amber-50"
            style={{
              left: `${(hover / Math.max(1, n - 1)) * 100}%`,
              transform:
                hover > n / 2 ? "translateX(calc(-100% - 4px))" : "translateX(4px)",
            }}
          >
            <div className="font-mono text-amber-200/70">{hoverLabel}</div>
            {series.map((s) => {
              const v = s.values[hover];
              return (
                <div key={s.key} className="font-mono tabular-nums">
                  {series.length > 1 ? (
                    <span className="text-amber-200/60">{s.label} </span>
                  ) : null}
                  {v == null ? (
                    <span className="text-amber-200/45">{missingText}</span>
                  ) : (
                    <>
                      {fmt(v, digits)}
                      <span className="text-amber-200/60">{unit}</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
      <div className="mt-0.5 flex items-baseline justify-between font-mono text-micro text-amber-200/45">
        <span>{labels[0]?.slice(2)}</span>
        {series.length > 1 ? (
          <span className="flex gap-2">
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1">
                <span
                  aria-hidden
                  className="inline-block h-[2px] w-2.5"
                  style={{ backgroundColor: s.color ?? "rgb(251 191 36)" }}
                />
                {s.label}
              </span>
            ))}
          </span>
        ) : null}
        <span>{labels[n - 1]?.slice(2)}</span>
      </div>
    </div>
  );
}
