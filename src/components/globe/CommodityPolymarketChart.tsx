"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  buildDualAxis,
  closeCommodityOverlay,
  commodityOverlayConfig,
  getCommodityOverlayFocus,
  subscribeCommodityOverlayFocus,
  utcDateOf,
  type CommodityOverlayPayload,
  type CommodityOverlayUnavailable,
  type DualAxis,
} from "@/lib/commodityPolymarketOverlay";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import { formatUtcShort } from "@/lib/feedFreshness";
import { formatTickerPrice } from "@/lib/stockTickers";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { zc } from "@/lib/uiStack";

const CHART_W = 360;
const CHART_H = 148;
const PAD_L = 44;
const PAD_R = 44;
const PAD_T = 12;
const PAD_B = 20;

export const COMMODITY_LINE_COLOR = "#a855f7";
export const PROBABILITY_LINE_COLOR = "#22d3ee";

function axisNumber(value: number, symbol: string): string {
  if (symbol === "^TNX") return value.toFixed(2);
  if (Math.abs(value) >= 1000) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  return value.toFixed(2);
}

function shortUtcDate(tSec: number): string {
  return new Date(tSec * 1000).toISOString().slice(5, 10).replace("-", "/");
}

function signedPct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function toneClass(value: number | null): string {
  if (value == null || !Number.isFinite(value) || Math.abs(value) < 0.05) return "text-cv-text2";
  return value > 0 ? "text-cv-ok" : "text-cv-danger";
}

function unavailableReason(entry: CommodityOverlayUnavailable, en: boolean): string {
  if (entry === "yahoo") {
    return en
      ? "Yahoo Finance price series could not be loaded."
      : "야후 파이낸스 가격 시계열을 받지 못했습니다.";
  }
  if (entry === "polymarket") {
    return en
      ? "The linked Polymarket probability series could not be loaded."
      : "연결된 폴리마켓 확률 시계열을 받지 못했습니다.";
  }
  return en
    ? "The two series share too few dates to line up."
    : "두 시계열의 겹치는 날짜가 부족합니다.";
}

/**
 * 「미확인」 화면 — 한쪽 시계열이라도 없으면 그래프를 그리지 않는다.
 * 없는 점을 0이나 임의 값으로 채우지 않는다.
 */
export function CommodityOverlayUnavailable({
  en,
  unavailable,
}: {
  en: boolean;
  unavailable: readonly CommodityOverlayUnavailable[];
}) {
  return (
    <div className="px-2.5 py-4" data-commodity-overlay-unavailable>
      <p className={`${DESK_LABEL} text-meta`}>
        {en ? "Unconfirmed" : "미확인"}
      </p>
      <p className="mt-1.5 font-sans text-meta leading-snug text-cv-text2">
        {en
          ? "One of the two series is missing, so the overlap chart is not drawn."
          : "두 시계열 중 하나가 없어 겹침 그래프를 그리지 않습니다."}
      </p>
      <ul className="mt-2 space-y-1 font-sans text-micro leading-snug text-cv-text3">
        {(unavailable.length > 0 ? unavailable : (["yahoo", "polymarket"] as const)).map((entry) => (
          <li key={entry} data-commodity-overlay-reason={entry}>
            · {unavailableReason(entry, en)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 이중축 SVG — 왼쪽 축 원자재 가격(보라 선), 오른쪽 축 Polymarket 확률(청록 선).
 * 두 선은 같은 UTC 일 시간축에 놓이고, 각자 자기 축 범위로 0~1 정규화한다.
 */
export function CommodityOverlayChartSvg({
  payload,
  axis,
  en,
}: {
  payload: CommodityOverlayPayload;
  axis: DualAxis;
  en: boolean;
}) {
  const symbol = payload.symbol;
  const pts = axis.points;
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xOf = (index: number): number => {
    if (pts.length <= 1) return PAD_L + innerW / 2;
    return PAD_L + (index / (pts.length - 1)) * innerW;
  };
  const yOf = (norm: number): number => PAD_T + (1 - norm) * innerH;

  const commodityPath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.commodityNorm).toFixed(1)}`)
    .join(" ");
  const probabilityPath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.probabilityNorm).toFixed(1)}`)
    .join(" ");

  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const midY = PAD_T + innerH / 2;

  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="block h-auto w-full"
      role="img"
      aria-label={en ? "Commodity and Polymarket probability chart" : "원자재 가격과 폴리마켓 확률 겹침 그래프"}
      data-commodity-overlay-chart
    >
      {/* 가로 눈금 */}
      <line x1={PAD_L} x2={CHART_W - PAD_R} y1={PAD_T} y2={PAD_T} stroke="rgba(141,141,141,0.28)" strokeWidth="1" />
      <line x1={PAD_L} x2={CHART_W - PAD_R} y1={midY} y2={midY} stroke="rgba(141,141,141,0.18)" strokeWidth="1" strokeDasharray="2 3" />
      <line x1={PAD_L} x2={CHART_W - PAD_R} y1={PAD_T + innerH} y2={PAD_T + innerH} stroke="rgba(141,141,141,0.28)" strokeWidth="1" />

      {/* 왼쪽 축 — 원자재 가격 */}
      <text x={PAD_L - 6} y={PAD_T + 4} textAnchor="end" fontSize="9" fill="#c6c6c6" fontFamily="ui-monospace, monospace" data-axis-left>
        {axisNumber(axis.commodityAxis.max, symbol)}
      </text>
      <text x={PAD_L - 6} y={PAD_T + innerH + 3} textAnchor="end" fontSize="9" fill="#c6c6c6" fontFamily="ui-monospace, monospace">
        {axisNumber(axis.commodityAxis.min, symbol)}
      </text>

      {/* 오른쪽 축 — Polymarket 확률 */}
      <text x={CHART_W - PAD_R + 6} y={PAD_T + 4} textAnchor="start" fontSize="9" fill="#64748b" fontFamily="ui-monospace, monospace" data-axis-right>
        {formatProbabilityPercent(axis.probabilityAxis.max)}
      </text>
      <text x={CHART_W - PAD_R + 6} y={PAD_T + innerH + 3} textAnchor="start" fontSize="9" fill="#64748b" fontFamily="ui-monospace, monospace">
        {formatProbabilityPercent(axis.probabilityAxis.min)}
      </text>

      {/* 원자재 선 — 보라 */}
      <path
        d={commodityPath}
        fill="none"
        stroke={COMMODITY_LINE_COLOR}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-commodity-line
      />
      {/* 폴리마켓 확률선 — 청록 */}
      <path
        d={probabilityPath}
        fill="none"
        stroke={PROBABILITY_LINE_COLOR}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-polymarket-line
      />

      <circle cx={xOf(pts.length - 1)} cy={yOf(last.commodityNorm)} r="2.6" fill={COMMODITY_LINE_COLOR} />
      <circle cx={xOf(pts.length - 1)} cy={yOf(last.probabilityNorm)} r="2.6" fill={PROBABILITY_LINE_COLOR} />

      <text x={PAD_L} y={CHART_H - 5} textAnchor="start" fontSize="9" fill="#64748b" fontFamily="ui-monospace, monospace">
        {shortUtcDate(first.t)}
      </text>
      <text x={CHART_W - PAD_R} y={CHART_H - 5} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="ui-monospace, monospace">
        {shortUtcDate(last.t)}
      </text>
    </svg>
  );
}

/**
 * 창 본문 — 순수 렌더(훅 없음). SSR 테스트에서 그대로 그려 확인한다.
 * 왼쪽 축: 원자재 가격 / 오른쪽 축: 연관 Polymarket 확률.
 */
export function CommodityOverlayBody({
  payload,
  en,
}: {
  payload: CommodityOverlayPayload;
  en: boolean;
}) {
  if (!payload.ok) {
    return <CommodityOverlayUnavailable en={en} unavailable={payload.unavailable} />;
  }
  const axis = buildDualAxis(payload.aligned);
  if (!axis || !payload.divergence || !payload.name || !payload.unit) {
    return <CommodityOverlayUnavailable en={en} unavailable={["alignment"]} />;
  }

  const first = payload.aligned[0]!;
  const last = payload.aligned[payload.aligned.length - 1]!;
  const range = payload.alignedRange ?? {
    from: utcDateOf(first.t),
    to: utcDateOf(last.t),
  };
  const rangeLabel = `${range.from.slice(5).replace("-", "/")}~${range.to.slice(5).replace("-", "/")}`;
  const latestPoly = payload.latest?.polymarket ?? null;
  const latestPolyTime = latestPoly ? formatUtcShort(latestPoly.at) : null;
  const latestPolyIsNewer = latestPoly ? latestPoly.at.slice(0, 10) > range.to : false;
  const commodityChangePct =
    first.commodity !== 0 ? ((last.commodity - first.commodity) / first.commodity) * 100 : null;
  const probabilityChange = last.probability - first.probability;
  const divergence = payload.divergence;
  const poly = payload.polymarket;
  const name = en ? payload.name.en : payload.name.ko;
  const unit = en ? payload.unit.en : payload.unit.ko;

  return (
    <div className="px-2.5 py-3">
      {/* 정렬 구간 종가 — 원자재 가격·변동률, 폴리마켓 확률·변동 (마지막 정렬일 기준) */}
      <div className="flex items-start justify-between gap-2" data-commodity-overlay-latest>
        <div className="min-w-0">
          <p className={`${DESK_LABEL} leading-none`}>
            {en ? `Commodity (left) · aligned ${rangeLabel}` : `원자재 (좌축) · 정렬 ${rangeLabel}`}
          </p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className={`${DESK_NUM} text-base font-medium text-cv-text`}>
              {formatTickerPrice(last.commodity)}
            </span>
            <span className="font-mono text-micro leading-none text-cv-text3">{unit}</span>
            <span className={`${DESK_NUM} text-meta font-bold ${toneClass(commodityChangePct)}`}>
              {signedPct(commodityChangePct)}
            </span>
          </p>
        </div>
        <div className="min-w-0 text-right">
          <p className={`${DESK_LABEL} leading-none`}>
            {en ? `Polymarket (right) · ${range.to.slice(5).replace("-", "/")}` : `폴리마켓 확률 (우축) · ${range.to.slice(5).replace("-", "/")}`}
          </p>
          <p className="mt-1 flex items-baseline justify-end gap-1.5">
            <span className={`${DESK_NUM} text-base font-medium text-cv-text`}>
              {formatProbabilityPercent(last.probability)}
            </span>
            <span className={`${DESK_NUM} text-meta font-bold ${toneClass(probabilityChange)}`}>
              {formatChangePoints(probabilityChange)}
            </span>
          </p>
        </div>
      </div>
      {latestPoly && latestPolyIsNewer ? (
        <p className="mt-1 font-mono text-micro leading-snug text-cv-text3" data-commodity-overlay-latest-live>
          {en
            ? `Polymarket raw series latest ${formatProbabilityPercent(latestPoly.probability)} · ${latestPolyTime ?? "time unknown"} — the aligned value above is the ${range.to} close`
            : `폴리마켓 원계열 최신 ${formatProbabilityPercent(latestPoly.probability)} · ${latestPolyTime ?? "시각 미확인"} — 위 정렬값은 ${range.to} 종가 기준`}
        </p>
      ) : null}

      {/* 겹침 그래프 — 같은 시간축, 이중축 */}
      <div className="mt-2" data-commodity-overlay-chart-wrap>
        <CommodityOverlayChartSvg payload={payload} axis={axis} en={en} />
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono text-micro leading-none text-cv-text3">
        <span className="inline-flex items-center gap-1">
          <span aria-hidden className="inline-block h-1.5 w-3 rounded-[3px]" style={{ background: COMMODITY_LINE_COLOR }} />
          {name}
        </span>
        <span className="inline-flex items-center gap-1">
          <span aria-hidden className="inline-block h-1.5 w-3 rounded-[3px]" style={{ background: PROBABILITY_LINE_COLOR }} />
          {en ? "Polymarket probability" : "폴리마켓 확률"}
        </span>
      </div>

      {/* 정렬 구간 괴리 요약 */}
      <div className={`mt-2.5 rounded-[3px] border border-cv-line/60 bg-cv-layer/60 px-2.5 py-2`} data-commodity-overlay-summary>
        <p className={DESK_LABEL}>
          {en ? `Gap over aligned window (${rangeLabel})` : `정렬 구간 괴리 (${rangeLabel})`}
        </p>
        <p className="mt-1 font-sans text-meta font-bold leading-snug text-cv-text" data-commodity-overlay-summary-text>
          {en ? divergence.en : divergence.ko}
        </p>
        <p className={`mt-1 font-mono text-micro leading-none text-cv-text3 ${DESK_NUM}`} data-commodity-overlay-summary-nums>
          {en
            ? `${range.from} → ${range.to} · ${payload.aligned.length} UTC days · commodity ${signedPct(divergence.commodityChangePct)} · probability ${formatChangePoints((divergence.probabilityChangePp ?? 0) / 100)}`
            : `${range.from} → ${range.to} · ${payload.aligned.length}일(UTC) · 원자재 ${signedPct(divergence.commodityChangePct)} · 확률 ${formatChangePoints((divergence.probabilityChangePp ?? 0) / 100)}`}
        </p>
      </div>

      {/* 연결 마켓 */}
      {poly ? (
        <div className={`mt-2 border-t ${DESK_HAIRLINE} pt-2`} data-commodity-overlay-market>
          <p className="font-sans text-micro font-bold leading-snug text-cv-text2">
            <span className="mr-1 bg-cv-layer2 px-1 font-mono text-micro font-extrabold uppercase leading-[1.35] tracking-[0.02em] text-cv-text2">
              Polymarket
            </span>
            {poly.question ?? (en ? poly.label.en : poly.label.ko)}
          </p>
          {poly.url ? (
            <a
              href={poly.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block font-mono text-micro font-bold leading-none text-cv-focus underline decoration-dotted underline-offset-2"
            >
              {en ? "Open on Polymarket ↗" : "Polymarket에서 보기 ↗"}
            </a>
          ) : null}
        </div>
      ) : null}

      <p className="mt-2 font-mono text-micro leading-none text-cv-text3">
        {en
          ? "Yahoo Finance daily closes · Polymarket Data API · not investment advice"
          : "야후 파이낸스 일봉 종가 · Polymarket Data API · 투자 조언 아님"}
      </p>
    </div>
  );
}

/**
 * 원자재 × 폴리마켓 겹침 차트 창.
 * 시세 띠의 원자재 행이나 보라색 상단 경보 배너를 누르면 전역 포커스가 서고 이 창이 열린다.
 */
export function CommodityPolymarketChart({ lang }: { lang: LabelLanguage }) {
  const en = lang === "en";
  const focus = useSyncExternalStore(
    subscribeCommodityOverlayFocus,
    getCommodityOverlayFocus,
    getCommodityOverlayFocus,
  );
  const [mounted, setMounted] = useState(false);
  const [payload, setPayload] = useState<CommodityOverlayPayload | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!focus) return undefined;
    let cancelled = false;
    setPayload(null);
    setFailed(false);
    fetch(`/api/commodity-overlay?symbol=${encodeURIComponent(focus.symbol)}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`commodity-overlay ${res.status}`);
        return (await res.json()) as CommodityOverlayPayload;
      })
      .then((data) => {
        if (!cancelled) setPayload(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [focus]);

  useEffect(() => {
    if (!focus) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCommodityOverlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  if (!mounted || typeof document === "undefined" || !focus) return null;

  const config = commodityOverlayConfig(focus.symbol);
  const title = config ? (en ? config.name.en : config.name.ko) : focus.symbol;
  const closeLabel = en ? "Close overlay chart" : "겹침 차트 닫기";
  const aria = en ? "Commodity and Polymarket overlay chart" : "원자재·폴리마켓 겹침 차트";

  return createPortal(
    <aside
      role="dialog"
      aria-label={aria}
      data-commodity-overlay-window
      data-commodity-overlay-symbol={focus.symbol}
      className={`pointer-events-auto fixed inset-x-3 top-16 mx-auto max-h-[calc(100dvh-5rem)] w-auto max-w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-[3px] border border-cv-line/60 bg-cv-bg/95 text-cv-text shadow-lg sm:inset-x-auto sm:right-6 sm:top-24 sm:mx-0 sm:w-[26rem] ${zc("panel")}`}
    >
      <div className={`flex items-start justify-between gap-2 border-b ${DESK_HAIRLINE} bg-cv-layer/60 px-2.5 py-1.5`}>
        <div className="min-w-0">
          <p className="truncate font-mono text-meta font-semibold leading-tight text-cv-text">
            {title}
          </p>
          <p className="mt-0.5 font-mono text-micro leading-none text-cv-text3">
            {en ? "Commodity × Polymarket probability" : "원자재 × 폴리마켓 확률"} · {focus.symbol}
          </p>
        </div>
        <button
          type="button"
          onClick={closeCommodityOverlay}
          aria-label={closeLabel}
          className="shrink-0 px-1.5 py-0.5 font-mono text-caption leading-none text-cv-text3 hover:text-cv-text"
        >
          ✕
        </button>
      </div>

      {payload ? (
        <CommodityOverlayBody payload={payload} en={en} />
      ) : failed ? (
        <CommodityOverlayUnavailable en={en} unavailable={["yahoo", "polymarket"]} />
      ) : (
        <p className="px-3 py-4 font-sans text-meta leading-snug text-cv-text2" data-commodity-overlay-loading>
          {en ? "Loading both series…" : "두 시계열을 불러오는 중입니다…"}
        </p>
      )}
    </aside>,
    document.body,
  );
}
