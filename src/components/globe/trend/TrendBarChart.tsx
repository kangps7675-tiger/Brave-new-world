"use client";

import { useRef, useState } from "react";

export type BarDatum = {
  key: string;
  /** 축에 찍는 짧은 표기 (예: 22/09) */
  axis: string;
  /** 툴팁 제목 (예: 2022년 9월, 12/09 15시) */
  title: string;
  /** null = 그 칸에 자료 없음 */
  value: number | null;
  /** 툴팁에 덧붙이는 줄 — 같은 칸의 다른 숫자 */
  detail?: Array<{ label: string; text: string }>;
};

type Props = {
  data: BarDatum[];
  /** 값 뒤에 붙는 단위 */
  unit: string;
  ariaLabel: string;
  emptyText: string;
  missingText?: string;
  color?: string;
  height?: number;
};

const W = 300;

function fmt(v: number): string {
  return Math.abs(v) >= 1000 ? v.toLocaleString("ko-KR") : String(v);
}

/**
 * 세로 막대 — 연/월/일/시간 칸의 값을 그대로 세운다.
 * 값이 없는 칸은 막대를 세우지 않고, 눌렀을 때 '자료 없음'이라고 적는다.
 * (0으로 그리면 없던 바닥이 생긴다)
 */
export function TrendBarChart({
  data,
  unit,
  ariaLabel,
  emptyText,
  missingText = "자료 없음",
  color = "rgb(251 191 36)",
  height = 84,
}: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const n = data.length;
  const max = Math.max(0, ...data.map((d) => d.value ?? 0));

  if (n === 0 || max <= 0) {
    return <p className="px-2 py-3 text-micro text-amber-200/50">{emptyText}</p>;
  }

  const slot = W / n;
  const barW = Math.max(0.8, slot * 0.72);
  const y = (v: number) => height - (v / max) * (height - 8) - 1;
  const onMove = (clientX: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHover(Math.min(n - 1, Math.floor(ratio * n)));
  };

  const point = hover != null ? data[hover] : null;
  const mid = Math.floor((n - 1) / 2);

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
          <line
            x1={0}
            x2={W}
            y1={height}
            y2={height}
            stroke="rgba(245,158,11,0.25)"
            strokeWidth={0.5}
            vectorEffect="non-scaling-stroke"
          />
          {data.map((d, i) => {
            if (d.value == null || d.value <= 0) return null;
            const top = y(d.value);
            return (
              <rect
                key={d.key}
                x={i * slot + (slot - barW) / 2}
                y={top}
                width={barW}
                height={Math.max(0.7, height - top - 1)}
                fill={hover === i ? "rgb(253 230 138)" : color}
                opacity={hover == null || hover === i ? 0.9 : 0.62}
              />
            );
          })}
        </svg>
        {point ? (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-[6rem] rounded-[2px] border border-amber-500/40 bg-[#171008]/95 px-1.5 py-1 text-micro leading-tight text-amber-50"
            style={{
              left: `${((hover ?? 0) / Math.max(1, n - 1)) * 100}%`,
              transform:
                (hover ?? 0) > n / 2
                  ? "translateX(calc(-100% - 4px))"
                  : "translateX(4px)",
            }}
          >
            <div className="font-mono text-amber-200/70">{point.title}</div>
            <div className="font-mono tabular-nums">
              {point.value == null ? (
                <span className="text-amber-200/45">{missingText}</span>
              ) : (
                <>
                  {fmt(point.value)}
                  <span className="text-amber-200/60">{unit}</span>
                </>
              )}
            </div>
            {point.detail?.map((row) => (
              <div key={row.label} className="font-mono text-micro tabular-nums text-amber-200/70">
                <span className="text-amber-200/50">{row.label} </span>
                {row.text}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className="mt-0.5 flex items-baseline justify-between font-mono text-micro text-amber-200/45">
        <span>{data[0]?.axis}</span>
        {n > 4 ? <span>{data[mid]?.axis}</span> : null}
        <span>{data[n - 1]?.axis}</span>
      </div>
    </div>
  );
}
