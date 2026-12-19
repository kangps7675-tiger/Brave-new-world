"use client";

import { DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { AreaChartGeometry } from "@/lib/orderbookChart";

/**
 * 호가창 스타일 차트의 공용 조각 — 사다리 줄과 터미널 영역 그래프.
 *
 * 색은 Figma 터미널 신호색이다: ask(파는 쪽·위 가격대) #ef4444, bid(사는 쪽·아래 가격대)
 * #34d399, 현재가 칸은 호박색 #f59e0b. 막대는 실제 값의 개수 비율이지 지어낸 잔량이 아니다.
 */

export const OB_UP = "#34d399";
export const OB_DOWN = "#ef4444";
export const OB_AMBER = "#f59e0b";
export const OB_MUTED = "#64748b";

const MONO_FONT = "ui-monospace, SFMono-Regular, monospace";

export type LadderRowData = {
  key: string;
  priceLabel: string;
  count: number;
  /** 0~1 — 가장 큰 칸을 1로 둔 상대 길이 */
  depth: number;
  side: "ask" | "bid" | "mid";
  countLabel?: string;
};

export function OrderbookLadderRows({
  rows,
  countTitle,
  en,
}: {
  rows: readonly LadderRowData[];
  countTitle: string;
  en: boolean;
}) {
  return (
    <ul className="mt-0.5 space-y-px" data-ob-ladder-rows aria-label={en ? "Price ladder" : "가격 사다리"}>
      {rows.map((row) => {
        const isAsk = row.side === "ask";
        const isBid = row.side === "bid";
        const ink = isAsk ? OB_DOWN : isBid ? OB_UP : OB_AMBER;
        const fill = isAsk
          ? "rgba(239,68,68,0.26)"
          : isBid
            ? "rgba(52,211,153,0.26)"
            : "rgba(245,158,11,0.22)";
        const width = Math.max(0, Math.min(1, row.depth)) * 100;
        return (
          <li
            key={row.key}
            data-ob-level={row.side}
            data-ob-count={row.count}
            className="relative flex items-center gap-1 px-0.5 py-[1px]"
          >
            <span
              className={`${DESK_NUM} relative w-[4.7rem] shrink-0 text-micro font-semibold`}
              style={{ color: ink }}
            >
              {row.priceLabel}
            </span>
            <span className="relative h-[9px] min-w-0 flex-1 overflow-hidden" aria-hidden>
              <span
                className={`absolute inset-y-0 rounded-[1px] ${isAsk ? "right-0" : "left-0"}`}
                style={{ width: `${width}%`, background: fill }}
              />
            </span>
            <span
              className={`${DESK_NUM} relative w-[1.9rem] shrink-0 text-right text-micro text-cv-termMuted`}
              title={countTitle}
            >
              {row.countLabel ?? row.count}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function TerminalAreaChart({
  geometry,
  stroke,
  fillId,
  ariaLabel,
  formatValue,
  dataAttr,
}: {
  geometry: AreaChartGeometry;
  stroke: string;
  fillId: string;
  ariaLabel: string;
  formatValue: (value: number) => string;
  dataAttr: "ticker" | "polymarket";
}) {
  const { width, height, plot } = geometry;
  const lastPoint = geometry.points[geometry.points.length - 1]!;
  const currentY = Math.min(Math.max(geometry.last.y + 3, plot.top + 8), plot.bottom);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      className="mt-1 block overflow-visible"
      role="img"
      aria-label={ariaLabel}
      data-ob-chart-svg={dataAttr}
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.26" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <line
        x1={plot.left}
        x2={plot.right}
        y1={plot.top}
        y2={plot.top}
        stroke="#1e293b"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <line
        x1={plot.left}
        x2={plot.right}
        y1={plot.bottom}
        y2={plot.bottom}
        stroke="#1e293b"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <path d={geometry.areaPath} fill={`url(#${fillId})`} data-ob-chart-area />
      <path
        d={geometry.linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-ob-chart-line
      />
      <circle cx={geometry.last.x} cy={geometry.last.y} r="2" fill={stroke} />
      <text x={plot.left + 1} y={plot.top + 8} fill={OB_MUTED} fontSize="8" fontFamily={MONO_FONT}>
        {formatValue(geometry.dataMax)}
      </text>
      <text x={plot.left + 1} y={plot.bottom - 2} fill={OB_MUTED} fontSize="8" fontFamily={MONO_FONT}>
        {formatValue(geometry.dataMin)}
      </text>
      <text
        x={width - 1}
        y={currentY}
        textAnchor="end"
        fill={stroke}
        fontSize="8"
        fontWeight="700"
        fontFamily={MONO_FONT}
      >
        {formatValue(lastPoint.value)}
      </text>
    </svg>
  );
}
