"use client";

import { useMemo, useRef, useState } from "react";
import { useDockExpanded } from "@/components/globe/dockExpandContext";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type {
  PolymarketHistoryPoint,
  PolymarketInflection,
  PolymarketInterval,
  PolymarketPin,
} from "@/lib/polymarket/types";

/**
 * 확률 시계열 — 0~100% 눈금을 고정해 두고 그린다.
 * 변곡점(급변 구간)은 선 위의 마름모로 찍고, 누르면 그 시각에 붙은 근거를 연다.
 * 세로축을 값에 맞춰 늘리면 작은 움직임이 큰 사건처럼 보이므로 늘리지 않는다.
 */

const W = 300;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatPointTime(t: number, interval: PolymarketInterval): string {
  const d = new Date(t * 1000);
  const md = `${pad2(d.getUTCMonth() + 1)}/${pad2(d.getUTCDate())}`;
  if (interval === "1d") return `${md} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return md;
}

function pctLabel(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}%`;
}

type Props = {
  points: PolymarketHistoryPoint[];
  inflections: PolymarketInflection[];
  pins: PolymarketPin[];
  interval: PolymarketInterval;
  lang: LabelLanguage;
  livePrice: number | null;
  liveAt: number | null;
  selectedPin: number | null;
  onSelectPin: (t: number | null) => void;
  emptyText: string;
  ariaLabel: string;
  /** 큰 분석 창처럼 고정 높이가 필요할 때 */
  height?: number;
};

export function PolymarketChart({
  points,
  inflections,
  pins,
  interval,
  lang,
  livePrice,
  liveAt,
  selectedPin,
  onSelectPin,
  emptyText,
  ariaLabel,
  height: heightProp,
}: Props) {
  const en = lang === "en";
  const expanded = useDockExpanded();
  const height = heightProp ?? (expanded ? 240 : 92);
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const series = useMemo(() => {
    const all = [...points];
    if (livePrice != null) {
      const t = liveAt ?? Math.round(Date.now() / 1000);
      const last = all[all.length - 1];
      if (last && t <= last.t) all[all.length - 1] = { t: last.t, p: livePrice };
      else all.push({ t, p: livePrice });
    }
    return all;
  }, [points, livePrice, liveAt]);

  const n = series.length;
  if (n < 2) {
    return <p className="px-2 py-3 text-micro text-amber-200/50">{emptyText}</p>;
  }

  const t0 = series[0]!.t;
  const t1 = series[n - 1]!.t;
  const span = Math.max(1, t1 - t0);
  const x = (t: number) => ((t - t0) / span) * W;
  const y = (p: number) => height - p * (height - 8) - 4;

  const line = series.map((pt, i) => `${i === 0 ? "M" : "L"}${x(pt.t).toFixed(2)} ${y(pt.p).toFixed(2)}`).join(" ");
  const area = `${line} L${W} ${height} L0 ${height} Z`;

  const onMove = (clientX: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const target = t0 + ratio * span;
    let best = 0;
    let bestGap = Infinity;
    series.forEach((pt, i) => {
      const gap = Math.abs(pt.t - target);
      if (gap < bestGap) {
        bestGap = gap;
        best = i;
      }
    });
    setHover(best);
  };

  const hoverPoint = hover != null ? series[hover] : null;
  const hoverLabel = hoverPoint ? formatPointTime(hoverPoint.t, interval) : null;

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
        <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} preserveAspectRatio="none" className="block overflow-visible">
          <defs>
            <linearGradient id="pm-prob-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(245 158 11)" stopOpacity="0.3" />
              <stop offset="100%" stopColor="rgb(245 158 11)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={0}
              x2={W}
              y1={y(f)}
              y2={y(f)}
              stroke="rgba(245,158,11,0.12)"
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#pm-prob-fill)" />
          <path
            d={line}
            fill="none"
            stroke="rgb(251 191 36)"
            strokeWidth={1.4}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
          {inflections.map((inf) => {
            const pin = pins.find((p) => p.t === inf.t);
            const count = pin?.items.length ?? 0;
            const on = selectedPin === inf.t;
            const px = x(inf.t);
            const py = y(inf.to);
            const hasEvidence = count > 0;
            return (
              <g key={inf.t} className="cursor-pointer" onClick={() => onSelectPin(on ? null : inf.t)}>
                {/* 누를 수 있는 넓은 자리 */}
                <rect x={px - 7} y={Math.max(0, py - 22)} width={14} height={26} fill="transparent" />
                <line
                  x1={px}
                  x2={px}
                  y1={py}
                  y2={Math.max(0, py - 7)}
                  stroke={on ? "rgb(253 230 138)" : "rgba(251,191,36,0.6)"}
                  strokeWidth={0.8}
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={`M${px} ${py - 11} l3 3.4 l-3 3.4 l-3 -3.4 Z`}
                  fill={hasEvidence ? (on ? "rgb(253 230 138)" : "rgb(251 191 36)") : "rgba(214,211,209,0.55)"}
                  stroke="rgba(13,10,6,0.9)"
                  strokeWidth={0.6}
                  vectorEffect="non-scaling-stroke"
                />
                {hasEvidence ? (
                  <text x={px} y={Math.max(6, py - 14)} textAnchor="middle" fontSize={6.5} fill="rgb(253 230 138)" className="font-mono">
                    {count}
                  </text>
                ) : null}
              </g>
            );
          })}
          {livePrice != null ? <circle cx={x(series[n - 1]!.t)} cy={y(livePrice)} r={1.8} fill="rgb(52 211 153)" /> : null}
          {hoverPoint ? (
            <g>
              <line
                x1={x(hoverPoint.t)}
                x2={x(hoverPoint.t)}
                y1={0}
                y2={height}
                stroke="rgba(253,230,138,0.5)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <circle cx={x(hoverPoint.t)} cy={y(hoverPoint.p)} r={2} fill="rgb(253 230 138)" />
            </g>
          ) : null}
        </svg>

        {hoverPoint && hoverLabel ? (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-[5rem] rounded-[2px] border border-amber-500/40 bg-[#171008]/95 px-1.5 py-1 text-micro leading-tight text-amber-50"
            style={{
              left: `${(x(hoverPoint.t) / W) * 100}%`,
              transform: hover != null && hover > n / 2 ? "translateX(calc(-100% - 4px))" : "translateX(4px)",
            }}
          >
            <div className="font-mono text-amber-200/70">{hoverLabel}</div>
            <div className="font-mono tabular-nums">{pctLabel(hoverPoint.p)}</div>
          </div>
        ) : null}
      </div>
      <div className="mt-0.5 flex items-baseline justify-between font-mono text-micro text-amber-200/45">
        <span>{formatPointTime(t0, interval)}</span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-1.5 w-1.5 rotate-45 bg-amber-400" />
          {en ? "turning point" : "변곡점"}
        </span>
        <span>{formatPointTime(t1, interval)}</span>
      </div>
    </div>
  );
}
