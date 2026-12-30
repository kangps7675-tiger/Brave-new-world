"use client";

import { useState, useEffect } from "react";
import { useMacroDeskFeed } from "@/components/globe/macro/useMacroDeskFeed";
import { ChartTimeframeSelector } from "@/components/globe/charts/ChartTimeframeSelector";
import {
  DEFAULT_MACRO_TIMEFRAME,
  chartTimeframeLabel,
  slicePointsByTimeframeDate,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { TrendSparkline } from "@/components/globe/charts/TrendSparkline";
import { useTrendHover } from "@/components/globe/charts/useTrendHover";
import { TrendTooltip } from "@/components/globe/charts/TrendTooltip";
import {
  TREND_FLAT_COLOR,
  buildTrendSegments,
  buildTrendTooltip,
  trendSegmentColor,
  type TrendPoint,
} from "@/lib/trendChart";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { ProFeatureGate } from "@/components/beta/ProFeatureGate";
import {
  formatMacroDeskDelta,
  formatMacroDeskValue,
  MACRO_DESK_CADENCE,
  MACRO_DESK_THRESHOLDS,
  type MacroDeskIndicator,
  type MacroDeskIndicatorId,
  type MacroDeskLadder,
  type MacroDeskPayload,
  type MacroDeskPoint,
  type MacroDeskRegime,
  type MacroDeskRegimeTone,
  type MacroDeskSeries,
  type MacroDeskSourceId,
  type MacroDeskUnit,
} from "@/lib/macroDeskSignals";

/**
 * 기관 매크로 데스크 — 왼쪽 「오늘 시장이 움직인 사안」 카드 아래 붙는 줄.
 *
 * 기본은 펼친 상태 — 네 지표가 각각 한 줄씩 서고(미니 추세선 + 레짐 배지).
 * 헤더를 누르면 접혀 네 레짐(확장/긴축 · 위험/안정 · 역전/정상 · 인플레 경계/안정)만 남는다.
 * 지표 줄을 누르면 그 지표가 다시 펼쳐지며 두 가지를 보여 준다.
 *
 *  1) 호가창 모양의 레짐 래더 — 현재값 위(빨강)에 최근 1년 관측 최고·분위수·임계선,
 *     아래(초록)에 최저·분위수·임계선. 막대 길이는 그 수준 이상·이하에 머문 관측일의
 *     비율이다. 실시간 호가 잔량이 아니다.
 *  2) 다중 시계열 터미널 SVG 차트 — 지표별 2~3개 계열을 왼쪽·오른쪽 축에 나눠 그린다.
 *
 * 받은 값만 그린다. 못 받은 계열은 값을 만들지 않고 「자료 없음」으로 둔다.
 *
 * 데이터 주기·지연을 지표 줄과 상세의 출처 줄에 적는다: ^MOVE·HG=F·GC=F는 Yahoo Finance
 * 장중 시세(약 15분 지연), T10Y2Y·DFII10·T10YIE·BAMLH0A0HYM2는 미 연준(세인트루이스 연은)
 * 공식 일간(영업일 종가), WALCL은 미 연준 주간 발표(매주 목요일).
 */

const SPARK_W = 46;
const SPARK_H = 14;
const EMPTY_AXIS: number[] = [];

export const MACRO_CHART_WIDTH = 320;
export const MACRO_CHART_HEIGHT = 132;
const CHART_PAD = { left: 40, right: 46, top: 12, bottom: 16 };

const REGIME_TONE_TEXT: Record<MacroDeskRegimeTone, string> = {
  ok: "text-cv-up",
  warn: "text-cv-warn",
  danger: "text-cv-down",
  info: "text-cv-info",
  muted: "text-cv-termMuted",
};

const REGIME_TONE_BADGE: Record<MacroDeskRegimeTone, string> = {
  ok: "border-cv-up/50 text-cv-up",
  warn: "border-cv-warn/50 text-cv-warn",
  danger: "border-cv-down/50 text-cv-down",
  info: "border-cv-info/50 text-cv-info",
  muted: "border-cv-termLine text-cv-termMuted",
};

const CHART_TONE_COLOR: Record<MacroDeskRegimeTone, string> = {
  ok: "#34d399",
  warn: "#f59e0b",
  danger: "#ef4444",
  info: "#38bdf8",
  muted: "#64748b",
};

export const INDICATOR_TITLE: Record<MacroDeskIndicatorId, { ko: string; en: string; sub: string }> = {
  liquidity: { ko: "연준 순유동성", en: "Fed net liquidity", sub: "WALCL−TGA−RRP" },
  risk: { ko: "MOVE · 하이일드", en: "MOVE · High yield", sub: "^MOVE · HY OAS" },
  curve: { ko: "금리차 · 실질금리", en: "Curve · Real yield", sub: "10Y−2Y · 10Y TIPS" },
  inflation: { ko: "기대인플레 · 구리/금", en: "Breakeven · Copper/gold", sub: "10Y BE · HG÷GC" },
};

const SERIES_LABEL: Record<string, { ko: string; en: string }> = {
  "derived-net-liquidity": { ko: "순유동성", en: "Net liquidity" },
  "fred-walcl": { ko: "WALCL (연준 총자산)", en: "WALCL (Fed total assets)" },
  "treasury-tga": { ko: "TGA (재무부 계좌)", en: "TGA (Treasury account)" },
  "nyfed-rrp": { ko: "ON RRP (역환매)", en: "ON RRP (reverse repo)" },
  "yahoo-move": { ko: "^MOVE", en: "^MOVE" },
  "fred-hy-oas": { ko: "하이일드 OAS", en: "High-yield OAS" },
  "fred-t10y2y": { ko: "10Y–2Y 금리차", en: "10Y–2Y spread" },
  "fred-dfii10": { ko: "10Y 실질금리", en: "10Y real yield" },
  "fred-t10yie": { ko: "10Y 기대인플레", en: "10Y breakeven" },
  "derived-copper-gold": { ko: "구리/금 비율", en: "Copper/gold ratio" },
  "yahoo-copper": { ko: "구리 HG=F", en: "Copper HG=F" },
  "yahoo-gold": { ko: "금 GC=F", en: "Gold GC=F" },
};

/** 원문 링크 툴팃 — 주기·지연을 함께 적는다. 생짜 FRED 대신 미 연준(세인트루이스 연은)으로 표기 */
const SERIES_SOURCE_TITLE: Record<string, { ko: string; en: string }> = {
  "fred-walcl": {
    ko: "미 연준(세인트루이스 연은) 공식 발표 — WALCL 연준 총자산 (주간 발표, 매주 목요일)",
    en: "US Federal Reserve (St. Louis Fed) — WALCL total assets (weekly release, Thursdays)",
  },
  "fred-hy-oas": {
    ko: "미 연준(세인트루이스 연은) 공식 일간 종가 — BAMLH0A0HYM2, 미 하이일드 채권 OAS (하루~이틀 지연)",
    en: "US Federal Reserve (St. Louis Fed) — BAMLH0A0HYM2, ICE BofA US High Yield OAS (daily official close, 1–2 day lag)",
  },
  "fred-t10y2y": {
    ko: "미 연준(세인트루이스 연은) 공식 일간 종가 — T10Y2Y, 10년물−2년물 미 국채 금리차 (하루~이틀 지연)",
    en: "US Federal Reserve (St. Louis Fed) — T10Y2Y, 10Y minus 2Y Treasury spread (daily official close, 1–2 day lag)",
  },
  "fred-dfii10": {
    ko: "미 연준(세인트루이스 연은) 공식 일간 종가 — DFII10, 10년물 TIPS 실질금리 (하루~이틀 지연)",
    en: "US Federal Reserve (St. Louis Fed) — DFII10, 10Y TIPS real yield (daily official close, 1–2 day lag)",
  },
  "fred-t10yie": {
    ko: "미 연준(세인트루이스 연은) 공식 일간 종가 — T10YIE, 10년 기대인플레 (하루~이틀 지연)",
    en: "US Federal Reserve (St. Louis Fed) — T10YIE, 10Y breakeven inflation (daily official close, 1–2 day lag)",
  },
  "yahoo-move": {
    ko: "Yahoo Finance — ^MOVE, ICE BofA MOVE 채권 변동성 지수 (장중 시세, 약 15분 지연)",
    en: "Yahoo Finance — ^MOVE, ICE BofA MOVE Index (~15m delayed intraday quote)",
  },
  "yahoo-copper": {
    ko: "Yahoo Finance — 구리 선물 HG=F (장중 시세, 약 15분 지연)",
    en: "Yahoo Finance — Copper futures HG=F (~15m delayed intraday quote)",
  },
  "yahoo-gold": {
    ko: "Yahoo Finance — 금 선물 GC=F (장중 시세, 약 15분 지연)",
    en: "Yahoo Finance — Gold futures GC=F (~15m delayed intraday quote)",
  },
  "treasury-tga": {
    ko: "미 재무부 Fiscal Data — Daily Treasury Statement TGA 잔액 (일간 공시)",
    en: "U.S. Treasury Fiscal Data — Daily Treasury Statement TGA balance (daily)",
  },
  "nyfed-rrp": {
    ko: "뉴욕 연은 — ON RRP 운영 결과 (일간)",
    en: "Federal Reserve Bank of New York — ON RRP operations (daily)",
  },
  "derived-net-liquidity": {
    ko: "미 연준(세인트루이스 연은) WALCL 주간 발표 − 미 재무부 TGA − 뉴욕 연은 ON RRP",
    en: "US Federal Reserve (St. Louis Fed) weekly WALCL − U.S. Treasury TGA − NY Fed ON RRP",
  },
  "derived-copper-gold": {
    ko: "Yahoo Finance — 구리 HG=F ÷ 금 GC=F (장중 시세, 약 15분 지연)",
    en: "Yahoo Finance — Copper HG=F ÷ Gold GC=F (~15m delayed intraday quote)",
  },
};

/** 지표 줄에 붙는 짧은 주기 표 — 실시간으로 오인되지 않게 */
export const INDICATOR_CADENCE_SHORT: Record<MacroDeskIndicatorId, { ko: string; en: string }> = {
  liquidity: { ko: "주간 발표(목) + 일간", en: "Weekly (Thu) + daily" },
  risk: { ko: "약 15분 지연 · 일간 종가", en: "~15m delayed · daily close" },
  curve: { ko: "일간 종가 (하루~이틀 지연)", en: "Daily close (1–2d lag)" },
  inflation: { ko: "일간 종가 · 약 15분 지연", en: "Daily close · ~15m delayed" },
};

function sourceTitleFor(sourceId: string, en: boolean): string {
  const entry = SERIES_SOURCE_TITLE[sourceId];
  if (!entry) return sourceId;
  return en ? entry.en : entry.ko;
}

// ── 차트 기하 ────────────────────────────────────────────────────

export type MacroChartThreshold = {
  value: number;
  tone?: MacroDeskRegimeTone;
};

export type MacroChartSeries = {
  id: string;
  labelKo: string;
  labelEn: string;
  color: string;
  unit: MacroDeskUnit;
  digits: number;
  points: readonly MacroDeskPoint[];
  axis: "left" | "right";
  thresholds?: readonly MacroChartThreshold[];
  fill?: boolean;
};

export type MacroChartGeometry = {
  width: number;
  height: number;
  plot: { x: number; y: number; w: number; h: number };
  axes: {
    left: { min: number; max: number; unit: MacroDeskUnit; digits: number } | null;
    right: { min: number; max: number; unit: MacroDeskUnit; digits: number } | null;
  };
  lines: Array<{
    id: string;
    color: string;
    path: string;
    areaPath: string | null;
    /** 선 위 점들(날짜·값) — 호버와 구간별 초록/빨강 선에 쓴다 */
    coords: Array<{ x: number; y: number; date: string; value: number }>;
    unit: MacroDeskUnit;
    digits: number;
    labelKo: string;
    labelEn: string;
    last: { x: number; y: number; value: number; date: string } | null;
  }>;
  thresholds: Array<{
    y: number;
    axis: "left" | "right";
    value: number;
    color: string;
    label: string;
  }>;
  grid: Array<{ y: number; left: number | null; right: number | null }>;
  dateTicks: Array<{ x: number; label: string }>;
};

/** 지표 하나에 그릴 다중 시계열 — 계열이 실패했으면 그 선은 빠진다 */
export function macroChartSeriesFor(indicator: MacroDeskIndicator): MacroChartSeries[] {
  const bySource = (id: MacroDeskSourceId) => indicator.series.find((s) => s.sourceId === id);
  const build = (
    series: MacroDeskSeries | undefined,
    spec: {
      color: string;
      axis: "left" | "right";
      labelKo: string;
      labelEn: string;
      thresholds?: readonly MacroChartThreshold[];
      fill?: boolean;
    },
  ): MacroChartSeries | null => {
    if (!series || !series.ok || series.value == null || series.history.length < 2) return null;
    return {
      id: series.sourceId,
      labelKo: spec.labelKo,
      labelEn: spec.labelEn,
      color: spec.color,
      unit: series.unit,
      digits: series.digits,
      points: series.history,
      axis: spec.axis,
      thresholds: spec.thresholds,
      fill: spec.fill,
    };
  };

  const built: Array<MacroChartSeries | null> = [];
  switch (indicator.id) {
    case "liquidity":
      built.push(
        build(bySource("derived-net-liquidity"), {
          color: "#f59e0b",
          axis: "left",
          labelKo: "순유동성",
          labelEn: "Net liquidity",
          fill: true,
        }),
        build(bySource("fred-walcl"), { color: "#38bdf8", axis: "left", labelKo: "WALCL", labelEn: "WALCL" }),
        build(bySource("treasury-tga"), { color: "#94a3b8", axis: "left", labelKo: "TGA", labelEn: "TGA" }),
      );
      break;
    case "risk":
      built.push(
        build(bySource("yahoo-move"), {
          color: "#f59e0b",
          axis: "left",
          labelKo: "^MOVE",
          labelEn: "^MOVE",
          thresholds: [{ value: MACRO_DESK_THRESHOLDS.moveStress, tone: "danger" }],
          fill: true,
        }),
        build(bySource("fred-hy-oas"), {
          color: "#38bdf8",
          axis: "right",
          labelKo: "HY OAS",
          labelEn: "HY OAS",
          thresholds: [{ value: MACRO_DESK_THRESHOLDS.hyOasStressPct, tone: "danger" }],
        }),
      );
      break;
    case "curve":
      built.push(
        build(bySource("fred-t10y2y"), {
          color: "#f59e0b",
          axis: "left",
          labelKo: "10Y–2Y",
          labelEn: "10Y–2Y",
          thresholds: [{ value: 0, tone: "warn" }],
          fill: true,
        }),
        build(bySource("fred-dfii10"), {
          color: "#38bdf8",
          axis: "right",
          labelKo: "실질금리",
          labelEn: "Real yield",
          thresholds: [{ value: MACRO_DESK_THRESHOLDS.realRateRestrictivePct, tone: "warn" }],
        }),
      );
      break;
    case "inflation":
      built.push(
        build(bySource("fred-t10yie"), {
          color: "#f59e0b",
          axis: "left",
          labelKo: "10Y 기대인플레",
          labelEn: "10Y breakeven",
          thresholds: [{ value: MACRO_DESK_THRESHOLDS.breakevenElevatedPct, tone: "warn" }],
          fill: true,
        }),
        build(bySource("derived-copper-gold"), {
          color: "#38bdf8",
          axis: "right",
          labelKo: "구리/금",
          labelEn: "Copper/gold",
        }),
      );
      break;
  }
  return built.filter((series): series is MacroChartSeries => series != null);
}

/** 차트 시리즈를 고른 기간으로 자른다 — 기준은 각 계열의 마지막 관측일 */
export function sliceMacroChartSeries(
  series: readonly MacroChartSeries[],
  timeframe: ChartTimeframeKey,
): MacroChartSeries[] {
  return series.map((entry) => ({
    ...entry,
    points: slicePointsByTimeframeDate(entry.points, timeframe),
  }));
}

/** 1년을 넘는 구간(3년·5년·10년)은 그 구간 이력을 따로 받아야 한다 */
export function needsLongMacroHistory(timeframe: ChartTimeframeKey): boolean {
  return timeframe === "3Y" || timeframe === "5Y" || timeframe === "10Y";
}

export function buildMacroChartGeometry(
  series: readonly MacroChartSeries[],
  options?: { width?: number; height?: number },
): MacroChartGeometry | null {
  const valid = series.filter((s) => s.points.length >= 2);
  if (valid.length === 0) return null;

  const width = options?.width ?? MACRO_CHART_WIDTH;
  const height = options?.height ?? MACRO_CHART_HEIGHT;
  const plot = {
    x: CHART_PAD.left,
    y: CHART_PAD.top,
    w: width - CHART_PAD.left - CHART_PAD.right,
    h: height - CHART_PAD.top - CHART_PAD.bottom,
  };

  const dates = valid
    .flatMap((s) => s.points.map((p) => p.date))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort();
  if (dates.length === 0) return null;
  const startMs = Date.parse(`${dates[0]}T00:00:00Z`);
  const endMs = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`);
  const span = Math.max(1, endMs - startMs);
  const xForDate = (date: string) =>
    plot.x + ((Date.parse(`${date}T00:00:00Z`) - startMs) / span) * plot.w;

  const buildAxis = (axis: "left" | "right") => {
    const onAxis = valid.filter((s) => s.axis === axis);
    const values: number[] = [];
    for (const s of onAxis) {
      for (const point of s.points) values.push(point.value);
      for (const threshold of s.thresholds ?? []) values.push(threshold.value);
    }
    if (values.length === 0) return null;
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (max === min) {
      const bump = Math.abs(max) > 0 ? Math.abs(max) * 0.05 : 1;
      min -= bump;
      max += bump;
    }
    const pad = (max - min) * 0.08;
    const meta = onAxis[0]!;
    return { min: min - pad, max: max + pad, unit: meta.unit, digits: meta.digits };
  };

  const left = buildAxis("left");
  const right = buildAxis("right");
  const yFor = (value: number, axis: "left" | "right") => {
    const a = axis === "left" ? left : right;
    if (!a) return plot.y + plot.h;
    return plot.y + plot.h - ((value - a.min) / (a.max - a.min)) * plot.h;
  };

  const lines: MacroChartGeometry["lines"] = valid.map((s, index) => {
    const coords = s.points
      .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date))
      .map((p) => ({
        x: xForDate(p.date),
        y: yFor(p.value, s.axis),
        date: p.date,
        value: p.value,
      }));
    const path = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
      .join(" ");
    const firstCoord = coords[0] ?? null;
    const lastCoord = coords[coords.length - 1] ?? null;
    const baseY = plot.y + plot.h;
    const areaPath =
      (s.fill ?? index === 0) && coords.length >= 2 && firstCoord && lastCoord
        ? `${path} L${lastCoord.x.toFixed(2)} ${baseY.toFixed(2)} L${firstCoord.x.toFixed(2)} ${baseY.toFixed(2)} Z`
        : null;
    return {
      id: s.id,
      color: s.color,
      path,
      areaPath,
      coords,
      unit: s.unit,
      digits: s.digits,
      labelKo: s.labelKo,
      labelEn: s.labelEn,
      last: lastCoord
        ? { x: lastCoord.x, y: lastCoord.y, value: lastCoord.value, date: lastCoord.date }
        : null,
    };
  });

  const thresholds: MacroChartGeometry["thresholds"] = [];
  for (const s of valid) {
    for (const threshold of s.thresholds ?? []) {
      thresholds.push({
        y: yFor(threshold.value, s.axis),
        axis: s.axis,
        value: threshold.value,
        color: CHART_TONE_COLOR[threshold.tone ?? "warn"],
        label: formatMacroDeskValue(threshold.value, s.unit, s.digits),
      });
    }
  }

  const grid: MacroChartGeometry["grid"] = [0, 0.5, 1].map((fraction) => ({
    y: plot.y + fraction * plot.h,
    left: left ? left.max - fraction * (left.max - left.min) : null,
    right: right ? right.max - fraction * (right.max - right.min) : null,
  }));

  const midMs = startMs + span / 2;
  let midDate = dates[0]!;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const date of dates) {
    const diff = Math.abs(Date.parse(`${date}T00:00:00Z`) - midMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      midDate = date;
    }
  }
  const dateTicks = [
    { x: plot.x, label: dates[0]!.slice(2, 7) },
    { x: xForDate(midDate), label: midDate.slice(2, 7) },
    { x: plot.x + plot.w, label: dates[dates.length - 1]!.slice(2, 7) },
  ];

  return { width, height, plot, axes: { left, right }, lines, thresholds, grid, dateTicks };
}

// ── 순수 텍스트 도우미 ────────────────────────────────────────────

export function indicatorHeadline(
  indicator: MacroDeskIndicator,
  en: boolean,
): { primary: string; secondary: string } {
  const bySource = (id: MacroDeskSourceId) => indicator.series.find((s) => s.sourceId === id);
  const noData = en ? "no data" : "자료 없음";

  switch (indicator.id) {
    case "liquidity": {
      const net = bySource("derived-net-liquidity");
      if (!net?.ok || net.value == null) {
        const walcl = bySource("fred-walcl");
        if (walcl?.ok && walcl.value != null) {
          return {
            primary: formatMacroDeskValue(walcl.value, walcl.unit, walcl.digits),
            secondary: en ? `WALCL only · net n/a` : `WALCL만 · 순유동성 미계산`,
          };
        }
        return { primary: noData, secondary: "" };
      }
      return {
        primary: formatMacroDeskValue(net.value, net.unit, net.digits),
        secondary: net.weeklyChange != null
          ? `${en ? "1w" : "전주"} ${formatMacroDeskDelta(net.weeklyChange, net.unit, net.digits)}`
          : "",
      };
    }
    case "risk": {
      const move = bySource("yahoo-move");
      const hy = bySource("fred-hy-oas");
      const parts: string[] = [];
      if (move?.ok && move.value != null) {
        parts.push(`MOVE ${formatMacroDeskValue(move.value, move.unit, move.digits)}`);
      }
      if (hy?.ok && hy.value != null) {
        parts.push(`HY ${formatMacroDeskValue(hy.value, hy.unit, hy.digits)}`);
      }
      if (parts.length === 0) return { primary: noData, secondary: "" };
      return { primary: parts.join(" · "), secondary: "" };
    }
    case "curve": {
      const t10y2y = bySource("fred-t10y2y");
      const dfii10 = bySource("fred-dfii10");
      const parts: string[] = [];
      if (t10y2y?.ok && t10y2y.value != null) {
        parts.push(formatMacroDeskValue(t10y2y.value, t10y2y.unit, t10y2y.digits));
      }
      if (dfii10?.ok && dfii10.value != null) {
        parts.push(`${en ? "real" : "실질"} ${formatMacroDeskValue(dfii10.value, dfii10.unit, dfii10.digits)}`);
      }
      if (parts.length === 0) return { primary: noData, secondary: "" };
      return { primary: parts.join(" · "), secondary: "" };
    }
    case "inflation": {
      const be = bySource("fred-t10yie");
      const ratio = bySource("derived-copper-gold");
      const parts: string[] = [];
      if (be?.ok && be.value != null) {
        parts.push(formatMacroDeskValue(be.value, be.unit, be.digits));
      }
      if (ratio?.ok && ratio.value != null) {
        parts.push(`${en ? "Cu/Au" : "구리/금"} ${formatMacroDeskValue(ratio.value, ratio.unit, ratio.digits)}`);
      }
      if (parts.length === 0) return { primary: noData, secondary: "" };
      return { primary: parts.join(" · "), secondary: "" };
    }
  }
}

function primarySeries(indicator: MacroDeskIndicator): MacroDeskSeries | null {
  if (indicator.id === "liquidity") {
    return indicator.series.find((s) => s.ok && s.value != null) ?? null;
  }
  return indicator.series.find((s) => s.ok && s.value != null) ?? null;
}

// ── 화면 조각 ────────────────────────────────────────────────────

export function RegimeBadge({ regime, en }: { regime: MacroDeskRegime; en: boolean }) {
  return (
    <span
      data-macro-desk-regime={regime.id}
      className={`${DESK_NUM} inline-block shrink-0 whitespace-nowrap rounded-[2px] border px-1 py-[1px] text-micro font-semibold leading-none ${REGIME_TONE_BADGE[regime.tone]}`}
    >
      {en ? regime.labelEn : regime.labelKo}
    </span>
  );
}

function MiniSpark({
  points,
  label,
  formatValue,
  formatDelta,
}: {
  /** 지표 관측점(날짜+값) — 선은 인접 구간(i−1 → i)마다 오르면 초록·내리면 빨강 */
  points: readonly MacroDeskPoint[];
  label: string;
  formatValue: (value: number) => string;
  formatDelta: (delta: number) => string;
}) {
  const trendPoints: TrendPoint[] = points.map((point) => ({ value: point.value, date: point.date }));
  if (trendPoints.length < 2) {
    return (
      <span
        aria-hidden
        className="inline-block w-[46px] shrink-0 text-right font-mono text-micro leading-none text-cv-termMuted"
      >
        —
      </span>
    );
  }
  return (
    <TrendSparkline
      points={trendPoints}
      width={SPARK_W}
      height={SPARK_H}
      pad={1.5}
      lineWidth={1.3}
      formatValue={formatValue}
      formatDelta={formatDelta}
      ariaLabel={label}
      className="shrink-0"
      dataAttrs={{ "data-macro-desk-spark": "" }}
    />
  );
}

function SourceLink({ href, title, en }: { href: string; title: string; en: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      className="shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted underline-offset-2 hover:text-cv-termText hover:underline"
    >
      {en ? "source" : "원문"} ↗
    </a>
  );
}

function rungToneClass(row: MacroDeskLadder["rows"][number]): string {
  if (row.kind === "threshold" && row.tone) return REGIME_TONE_TEXT[row.tone];
  if (row.kind === "threshold") return "text-cv-amberText";
  return row.side === "above" ? "text-cv-down" : "text-cv-up";
}

/**
 * 호가창 모양의 레짐 래더.
 * 위(빨강 막대)= 현재값보다 높은 저항/경계 구간, 아래(초록 막대)= 낮은 지지/완화 구간.
 * 막대는 오른쪽(위)·왼쪽(아래)에서 차오르고 길이는 관측일 비율(sharePct)이다.
 */
export function RegimeLadder({ ladder, en }: { ladder: MacroDeskLadder; en: boolean }) {
  return (
    <div className="mt-0.5" data-macro-desk-ladder={ladder.sourceId}>
      {ladder.rows.map((row, index) => {
        if (row.side === "current") {
          return (
            <div
              key={`current-${index}`}
              className="my-0.5 flex items-center gap-1 px-1"
              data-macro-desk-ladder-current={row.value}
            >
              <span className="h-[1px] flex-1 bg-cv-termLine" aria-hidden />
              <span className={`${DESK_NUM} whitespace-nowrap text-micro font-semibold text-cv-amberText`}>
                {en ? "Current" : "현재"} {formatMacroDeskValue(row.value, ladder.unit, ladder.digits)}
                {row.sharePct != null ? (
                  <span className="ml-1 font-normal text-cv-termMuted">
                    · {en ? "pctile" : "백분위"} {row.sharePct.toFixed(1)}%
                  </span>
                ) : null}
              </span>
              <span className="h-[1px] flex-1 bg-cv-termLine" aria-hidden />
            </div>
          );
        }
        const above = row.side === "above";
        const width = row.sharePct == null ? 0 : Math.min(100, Math.max(2, row.sharePct));
        return (
          <div
            key={`${row.kind}-${row.value}-${index}`}
            data-macro-desk-rung={row.kind}
            data-side={row.side}
            data-share={row.sharePct ?? ""}
            className="relative grid grid-cols-[1fr_auto_2.6rem] items-baseline gap-x-1 px-1 py-[1px]"
          >
            <span
              aria-hidden
              className={`absolute inset-y-[1px] rounded-[1px] ${above ? "right-0" : "left-0"}`}
              style={{
                width: `${width}%`,
                background: above ? "rgba(239,68,68,0.24)" : "rgba(52,211,153,0.22)",
              }}
            />
            <span className="relative flex min-w-0 items-baseline gap-1">
              <span
                className={`truncate font-mono text-micro ${
                  row.kind === "threshold" ? "text-cv-amberText" : "text-cv-text2"
                }`}
              >
                {en ? row.labelEn : row.labelKo}
              </span>
              {row.date ? (
                <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>{row.date.slice(2)}</span>
              ) : null}
            </span>
            <span className={`relative ${DESK_NUM} whitespace-nowrap text-micro font-semibold ${rungToneClass(row)}`}>
              {formatMacroDeskValue(row.value, ladder.unit, ladder.digits)}
            </span>
            <span className={`relative ${DESK_NUM} text-right text-micro text-cv-termMuted`}>
              {row.sharePct == null ? "—" : `${row.sharePct.toFixed(1)}%`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** 다중 시계열 터미널 SVG 차트 — 왼쪽·오른쪽 축에 계열을 나눠 그린다 */
export function MacroDeskChart({
  chartId,
  series,
  en,
  width,
  height,
  timeframeLabel,
}: {
  chartId: string;
  series: readonly MacroChartSeries[];
  en: boolean;
  /** 큰 창에서는 넓게 그린다 — 없으면 기본 크기(320×132) */
  width?: number;
  height?: number;
  /** 고른 기간 표기(기본 1Y) — 접근성 라벨에 쓴다 */
  timeframeLabel?: string;
}) {
  const geo = buildMacroChartGeometry(series, width != null || height != null ? { width, height } : undefined);
  /* 2026-12-27 지시: 선은 인접 구간(i−1 → i)마다 오르면 초록·내리면 빨강, 호버 시 십자선·점·툴팁 */
  const hoverXs = geo ? geo.lines.flatMap((line) => line.coords.map((coord) => coord.x)) : EMPTY_AXIS;
  const hoverYs = geo ? geo.lines.flatMap((line) => line.coords.map((coord) => coord.y)) : EMPTY_AXIS;
  const {
    hover,
    onMouseMove,
    onMouseLeave,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
  } = useTrendHover(hoverXs, hoverYs);
  if (!geo) return null;
  const lastOf = (s: MacroChartSeries) => s.points[s.points.length - 1]?.value ?? null;
  const tfName = timeframeLabel ?? (en ? "1Y" : "1년");
  const hits = geo.lines.flatMap((line) =>
    line.coords.map((coord, coordIndex) => ({
      lineId: line.id,
      coordIndex,
      x: coord.x,
      y: coord.y,
    })),
  );
  const hit = hover ? hits[hover.index] ?? null : null;
  const hitLine = hit ? geo.lines.find((line) => line.id === hit.lineId) ?? null : null;
  const hitCoord = hit && hitLine ? hitLine.coords[hit.coordIndex] ?? null : null;
  const hitPrev = hit && hitLine && hit.coordIndex > 0 ? hitLine.coords[hit.coordIndex - 1] ?? null : null;
  const hitTip =
    hit && hitLine && hitCoord
      ? buildTrendTooltip({
          points: hitLine.coords.map((coord) => ({ value: coord.value, date: coord.date })),
          index: hit.coordIndex,
          formatValue: (value) => formatMacroDeskValue(value, hitLine.unit, hitLine.digits),
          formatDelta: (delta) => formatMacroDeskDelta(delta, hitLine.unit, hitLine.digits),
          lang: en ? "en" : "ko",
          seriesLabel: en ? hitLine.labelEn : hitLine.labelKo,
        })
      : null;
  const hitColor = hitCoord
    ? hitPrev
      ? trendSegmentColor(hitPrev.value, hitCoord.value)
      : TREND_FLAT_COLOR
    : TREND_FLAT_COLOR;
  const endColorOf = (s: MacroChartSeries): string => {
    const last = s.points[s.points.length - 1];
    const prev = s.points[s.points.length - 2];
    if (!last || !prev) return TREND_FLAT_COLOR;
    return trendSegmentColor(prev.value, last.value);
  };

  return (
    <div className="mt-1" data-macro-desk-chart={chartId}>
      <svg
        viewBox={`0 0 ${geo.width} ${geo.height}`}
        className="block h-auto w-full"
        role="img"
        aria-label={en ? `${chartId} ${tfName} chart` : `${chartId} ${tfName} 추이 차트`}
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerLeave}
      >
        {geo.grid.map((line, index) => (
          <g key={`grid-${index}`}>
            <line
              x1={geo.plot.x}
              x2={geo.plot.x + geo.plot.w}
              y1={line.y}
              y2={line.y}
              stroke="#1e293b"
              strokeWidth={1}
            />
            {line.left != null && geo.axes.left ? (
              <text
                x={geo.plot.x - 4}
                y={line.y + 2.5}
                fontSize={7}
                textAnchor="end"
                fill="#64748b"
              >
                {formatMacroDeskValue(line.left, geo.axes.left.unit, geo.axes.left.digits)}
              </text>
            ) : null}
            {line.right != null && geo.axes.right ? (
              <text
                x={geo.plot.x + geo.plot.w + 4}
                y={line.y + 2.5}
                fontSize={7}
                textAnchor="start"
                fill="#64748b"
              >
                {formatMacroDeskValue(line.right, geo.axes.right.unit, geo.axes.right.digits)}
              </text>
            ) : null}
          </g>
        ))}

        {geo.thresholds.map((thresholdLine, index) => (
          <g key={`threshold-${index}`} data-macro-desk-chart-threshold={thresholdLine.value}>
            <line
              x1={geo.plot.x}
              x2={geo.plot.x + geo.plot.w}
              y1={thresholdLine.y}
              y2={thresholdLine.y}
              stroke={thresholdLine.color}
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.7}
            />
            <text
              x={thresholdLine.axis === "left" ? geo.plot.x + 2 : geo.plot.x + geo.plot.w - 2}
              y={thresholdLine.y - 2}
              fontSize={6.5}
              textAnchor={thresholdLine.axis === "left" ? "start" : "end"}
              fill={thresholdLine.color}
            >
              {thresholdLine.label}
            </text>
          </g>
        ))}

        {geo.lines.map((line) => {
          const segments = buildTrendSegments(
            line.coords.map((coord) => ({ x: coord.x, y: coord.y, value: coord.value })),
          );
          const endColor =
            segments.length > 0 ? segments[segments.length - 1]!.color : TREND_FLAT_COLOR;
          return (
            <g key={line.id} data-macro-desk-chart-line={line.id}>
              {line.areaPath ? <path d={line.areaPath} fill={line.color} opacity={0.06} /> : null}
              {segments.map((segment) => (
                <line
                  key={segment.index}
                  x1={segment.x1.toFixed(2)}
                  y1={segment.y1.toFixed(2)}
                  x2={segment.x2.toFixed(2)}
                  y2={segment.y2.toFixed(2)}
                  stroke={segment.color}
                  strokeWidth={1.4}
                  strokeLinecap="round"
                  data-trend-segment={segment.direction}
                  data-trend-from={segment.from}
                  data-trend-to={segment.to}
                />
              ))}
              {line.last ? <circle cx={line.last.x} cy={line.last.y} r={2} fill={endColor} /> : null}
            </g>
          );
        })}

        {hit && hitCoord && hitLine ? (
          <g data-macro-desk-chart-hover>
            <line
              data-macro-desk-chart-crosshair
              x1={hitCoord.x}
              x2={hitCoord.x}
              y1={geo.plot.y}
              y2={geo.plot.y + geo.plot.h}
              stroke="#94a3b8"
              strokeOpacity="0.55"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <circle
              data-macro-desk-chart-dot
              cx={hitCoord.x}
              cy={hitCoord.y}
              r={2.8}
              fill={hitColor}
              stroke="#02040a"
              strokeWidth={1}
            />
          </g>
        ) : null}

        {geo.dateTicks.map((tick, index) => (
          <text
            key={`date-${index}`}
            x={tick.x}
            y={geo.height - 4}
            fontSize={7}
            fill="#64748b"
            textAnchor={index === 0 ? "start" : index === geo.dateTicks.length - 1 ? "end" : "middle"}
          >
            {tick.label}
          </text>
        ))}
      </svg>
      {hover && hitTip ? (
        <TrendTooltip anchor={hover} tip={hitTip} lang={en ? "en" : "ko"} />
      ) : null}

      <div
        className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro"
        data-macro-desk-legend
      >
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-baseline gap-1">
            <span
              aria-hidden
              className="inline-block h-[2px] w-2.5 translate-y-[-2px]"
              style={{ background: endColorOf(s) }}
            />
            <span className="text-cv-termMuted">{en ? s.labelEn : s.labelKo}</span>
            <span className="text-cv-termText">{formatMacroDeskValue(lastOf(s), s.unit, s.digits)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

type MacroLongHistoryState =
  | { status: "idle" }
  | { status: "loading"; timeframe: ChartTimeframeKey }
  | { status: "ready"; timeframe: ChartTimeframeKey; indicator: MacroDeskIndicator | null }
  | { status: "failed"; timeframe: ChartTimeframeKey };

/**
 * 지표 차트 + 공용 기간 10단(6시간~10년).
 *
 * 지표의 계열은 일간·주간 발표라 6시간·1일은 잠그고 1주부터 연다. 1주~1년은 이미 받아 둔
 * 1년 이력을 기간으로 잘라 그리고, 3년·5년·10년은 `/api/macro-desk?timeframe=…`으로 그 구간
 * 이력을 따로 받는다. 못 받으면 값을 지어내지 않고 비워 둔다.
 */
export function MacroDeskChartPanel({
  indicator,
  en,
  width,
  height,
}: {
  indicator: MacroDeskIndicator;
  en: boolean;
  width?: number;
  height?: number;
}) {
  const lang = en ? "en" : "ko";
  const [timeframe, setTimeframe] = useState<ChartTimeframeKey>(DEFAULT_MACRO_TIMEFRAME);
  const [longState, setLongState] = useState<MacroLongHistoryState>({ status: "idle" });
  const wantsLong = needsLongMacroHistory(timeframe);

  useEffect(() => {
    if (!wantsLong) return;
    let cancelled = false;
    setLongState({ status: "loading", timeframe });
    fetch(`/api/macro-desk?timeframe=${encodeURIComponent(timeframe)}`, { cache: "no-store" })
      .then(async (res) => {
        const payload = (await res.json()) as MacroDeskPayload;
        if (cancelled) return;
        if (!res.ok || !payload || typeof payload !== "object") {
          setLongState({ status: "failed", timeframe });
          return;
        }
        const found = Array.isArray(payload.indicators)
          ? payload.indicators.find((item) => item.id === indicator.id) ?? null
          : null;
        setLongState({ status: "ready", timeframe, indicator: found });
      })
      .catch(() => {
        if (!cancelled) setLongState({ status: "failed", timeframe });
      });
    return () => {
      cancelled = true;
    };
  }, [wantsLong, timeframe, indicator.id]);

  const tfLabel = chartTimeframeLabel(timeframe, lang);
  const longMatches = longState.status !== "idle" && longState.timeframe === timeframe;
  const loadingLong = wantsLong && (!longMatches || longState.status === "loading");
  const failedLong = wantsLong && longMatches && (longState.status === "failed" || (longState.status === "ready" && longState.indicator == null));

  const sourceIndicator = !wantsLong
    ? indicator
    : longMatches && longState.status === "ready"
      ? longState.indicator
      : null;
  const shownSeries = sourceIndicator ? sliceMacroChartSeries(macroChartSeriesFor(sourceIndicator), timeframe) : [];
  const usableSeries = shownSeries.filter((entry) => entry.points.length >= 2);

  return (
    <div data-macro-desk-chart-panel={indicator.id} data-macro-desk-chart-tf={timeframe}>
      <div className="flex items-baseline justify-between gap-2 border-b border-cv-termLine/20 pb-0.5">
        <span className={DESK_LABEL}>{en ? `${tfLabel} trend` : `${tfLabel} 추이`}</span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
          {usableSeries.length}
          {en ? " series" : "개 계열"}
        </span>
      </div>
      <ChartTimeframeSelector
        cadence="daily"
        value={timeframe}
        onChange={setTimeframe}
        lang={lang}
        className="mt-1"
      />
      {loadingLong ? (
        <p className="mt-1 text-micro text-cv-termMuted" data-macro-desk-chart-loading>
          {en ? `Loading ${tfLabel} history…` : `${tfLabel} 이력을 불러오는 중…`}
        </p>
      ) : failedLong ? (
        <p className="mt-1 text-micro leading-snug text-cv-termMuted" data-macro-desk-chart-missing>
          {en
            ? `Could not load ${tfLabel} history — left blank.`
            : `${tfLabel} 이력을 불러오지 못했습니다 — 비워 둡니다.`}
        </p>
      ) : usableSeries.length === 0 ? (
        <p className="mt-1 text-micro leading-snug text-cv-termMuted" data-macro-desk-chart-missing>
          {en
            ? `Fewer than 2 points in the ${tfLabel} window — left blank.`
            : `${tfLabel} 구간에 점이 2개 미만입니다 — 비워 둡니다.`}
        </p>
      ) : (
        <MacroDeskChart
          chartId={indicator.id}
          series={shownSeries}
          en={en}
          width={width}
          height={height}
          timeframeLabel={tfLabel}
        />
      )}
    </div>
  );
}

function ComponentSeriesRow({ series, en }: { series: MacroDeskSeries; en: boolean }) {
  const label = SERIES_LABEL[series.sourceId] ?? { ko: series.sourceId, en: series.sourceId };
  const sourceTitle = sourceTitleFor(series.sourceId, en);
  const cadence = MACRO_DESK_CADENCE[series.cadenceId];
  return (
    <div className="py-1" data-macro-desk-series={series.sourceId} data-ok={series.ok ? "1" : "0"}>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="min-w-0 truncate text-micro font-semibold text-cv-text2">
          {en ? label.en : label.ko}
        </span>
        <span className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}>{series.date ?? "—"}</span>
        <span
          data-macro-desk-cadence={series.cadenceId}
          title={en ? cadence.longEn : cadence.longKo}
          className="shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted"
        >
          {en ? cadence.shortEn : cadence.shortKo}
        </span>
        <SourceLink href={series.sourceUrl} title={sourceTitle} en={en} />
      </div>
      {series.ok && series.value != null ? (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={`${DESK_NUM} text-meta font-semibold text-cv-termText`}>
            {formatMacroDeskValue(series.value, series.unit, series.digits)}
          </span>
          {series.weeklyChange != null ? (
            <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>
              {en ? "1w" : "전주"} {formatMacroDeskDelta(series.weeklyChange, series.unit, series.digits)}
            </span>
          ) : null}
        </div>
      ) : (
        <p className="text-micro text-cv-termMuted" data-macro-desk-series-missing>
          {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      )}
    </div>
  );
}

export function IndicatorDetail({
  indicator,
  en,
  tasteLock = false,
  chartWidth,
  chartHeight,
}: {
  indicator: MacroDeskIndicator;
  en: boolean;
  /** 베타 퍼널 3단 — 실제 지표 줄·머리글은 보여 주고, 래더·1년 추이 이하만 잠근다 */
  tasteLock?: boolean;
  chartWidth?: number;
  chartHeight?: number;
}) {
  if (!indicator.ok) {
    return (
      <div
        className="border-t border-cv-termLine/20 bg-cv-termPanel/30 px-2.5 pb-2 pt-1.5"
        data-macro-desk-detail={indicator.id}
      >
        <p className="text-micro leading-snug text-cv-termMuted" data-macro-desk-missing>
          {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      </div>
    );
  }

  const ladderSourceIds = new Set(indicator.ladders.map((l) => l.sourceId));
  const componentSeries = indicator.series.filter((s) => !ladderSourceIds.has(s.sourceId));
  const chartSeries = macroChartSeriesFor(indicator);

  const ladderHeader = (ladder: MacroDeskIndicator["ladders"][number]) => {
    const series = indicator.series.find((s) => s.sourceId === ladder.sourceId);
    const sourceTitle = sourceTitleFor(ladder.sourceId, en);
    const cadence = series ? MACRO_DESK_CADENCE[series.cadenceId] : null;
    return (
      <>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 border-b border-cv-termLine/20 pb-0.5">
          <span className={`min-w-0 truncate ${DESK_LABEL}`}>{en ? ladder.labelEn : ladder.labelKo}</span>
          <span className="flex shrink-0 items-baseline gap-1.5">
            {series?.date ? (
              <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>{series.date}</span>
            ) : null}
            {cadence ? (
              <span
                data-macro-desk-cadence={cadence.id}
                title={en ? cadence.longEn : cadence.longKo}
                className="whitespace-nowrap font-mono text-micro text-cv-termMuted"
              >
                {en ? cadence.shortEn : cadence.shortKo}
              </span>
            ) : null}
            {series ? <SourceLink href={series.sourceUrl} title={sourceTitle} en={en} /> : null}
          </span>
        </div>
        {series?.weeklyChange != null ? (
          <div className={`${DESK_NUM} pt-0.5 text-right text-micro text-cv-termMuted`}>
            {en ? "1w" : "전주"} {formatMacroDeskDelta(series.weeklyChange, series.unit, series.digits)}
          </div>
        ) : null}
      </>
    );
  };

  const chartBlock =
    chartSeries.length > 0 ? (
      <div data-macro-desk-chart-block={indicator.id}>
        <MacroDeskChartPanel indicator={indicator} en={en} width={chartWidth} height={chartHeight} />
      </div>
    ) : null;

  const componentBlock =
    componentSeries.length > 0 ? (
      <div className="divide-y divide-cv-termLine/20" data-macro-desk-components={indicator.id}>
        {componentSeries.map((series) => (
          <ComponentSeriesRow key={series.sourceId} series={series} en={en} />
        ))}
      </div>
    ) : null;

  const timingBlock = (
    <div className="border-t border-cv-termLine/20 pt-1" data-macro-desk-timing={indicator.id}>
      <p className={DESK_LABEL}>{en ? "Release cadence · delay" : "발표 주기 · 지연"}</p>
      <ul className="mt-0.5 space-y-0.5">
        {indicator.series.map((series) => {
          const label = SERIES_LABEL[series.sourceId] ?? { ko: series.sourceId, en: series.sourceId };
          const cadence = MACRO_DESK_CADENCE[series.cadenceId];
          return (
            <li
              key={series.sourceId}
              data-macro-desk-timing-source={series.sourceId}
              className="text-micro leading-snug text-cv-termMuted"
            >
              <span className="text-cv-text2">{en ? label.en : label.ko}</span>
              {" · "}
              {en ? cadence.longEn : cadence.longKo}
            </li>
          );
        })}
      </ul>
    </div>
  );

  const ladderNote = (
    <p className="text-micro leading-snug text-cv-termMuted" data-macro-desk-ladder-note>
      {en
        ? "Regime ladder rows are the last year's observed highs/lows, percentiles and regime lines. Bar length = share of days at or beyond that level — not live order-book depth."
        : "레짐 래더 줄은 최근 1년 관측 최고·최저·분위수와 임계선입니다. 막대는 그 수준 이상·이하에 머문 날의 비율이며 실시간 호가 잔량이 아닙니다."}
    </p>
  );

  if (tasteLock) {
    /* 잠겨 있어도 보이는 것 — 래더 머리글(지표 이름·기준일·발표 주기·원문·전주 변화)은 실제 값 그대로 */
    const preview = (
      <div className="space-y-1" data-macro-desk-preview={indicator.id}>
        {indicator.ladders.map((ladder) => (
          <div key={ladder.sourceId} data-macro-desk-ladder-head={ladder.sourceId}>
            {ladderHeader(ladder)}
          </div>
        ))}
      </div>
    );

    return (
      <div
        className="space-y-2 border-t border-cv-termLine/20 bg-cv-termPanel/30 px-2.5 pb-2 pt-1.5"
        data-macro-desk-detail={indicator.id}
        data-macro-desk-taste-lock="1"
      >
        <ProFeatureGate lang={en ? "en" : "ko"} feature={`macro-desk-${indicator.id}`} preview={preview}>
          {indicator.ladders.map((ladder) => (
            <div key={ladder.sourceId} data-macro-desk-ladder-block={ladder.sourceId}>
              <RegimeLadder ladder={ladder} en={en} />
            </div>
          ))}
          {chartBlock}
          {componentBlock}
        </ProFeatureGate>
        {timingBlock}
        {ladderNote}
      </div>
    );
  }

  return (
    <div
      className="space-y-2 border-t border-cv-termLine/20 bg-cv-termPanel/30 px-2.5 pb-2 pt-1.5"
      data-macro-desk-detail={indicator.id}
    >
      {indicator.ladders.map((ladder) => (
        <div key={ladder.sourceId} data-macro-desk-ladder-block={ladder.sourceId}>
          {ladderHeader(ladder)}
          <RegimeLadder ladder={ladder} en={en} />
        </div>
      ))}

      {chartBlock}

      {componentBlock}

      {timingBlock}

      {ladderNote}
    </div>
  );
}

function IndicatorRow({
  indicator,
  en,
  expanded,
  onToggle,
  tasteLock = false,
}: {
  indicator: MacroDeskIndicator;
  en: boolean;
  expanded: boolean;
  onToggle: () => void;
  tasteLock?: boolean;
}) {
  const meta = INDICATOR_TITLE[indicator.id];
  const headline = indicatorHeadline(indicator, en);
  const primary = primarySeries(indicator);

  return (
    <li data-macro-desk-indicator={indicator.id} data-ok={indicator.ok ? "1" : "0"}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        data-macro-desk-row={indicator.id}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition hover:bg-cv-termLine/30 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5">
            <span className="truncate text-caption font-semibold leading-tight text-cv-termText">
              {en ? meta.en : meta.ko}
            </span>
            <span className="shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted">{meta.sub}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro">
            <span className={`${DESK_NUM} font-semibold text-cv-text2`} data-macro-desk-value>
              {headline.primary}
            </span>
            {headline.secondary ? (
              <span className={`${DESK_NUM} text-cv-termMuted`}>{headline.secondary}</span>
            ) : null}
            {indicator.regime ? <RegimeBadge regime={indicator.regime} en={en} /> : null}
            {indicator.secondaryRegime ? <RegimeBadge regime={indicator.secondaryRegime} en={en} /> : null}
          </span>
          <span
            className="mt-0.5 block font-mono text-micro leading-snug text-cv-termMuted"
            data-macro-desk-row-cadence={indicator.id}
          >
            {en ? INDICATOR_CADENCE_SHORT[indicator.id].en : INDICATOR_CADENCE_SHORT[indicator.id].ko}
          </span>
        </span>
        {primary?.ok ? (
          <MiniSpark
            points={primary.history}
            label={en ? `${meta.en} trend` : `${meta.ko} 추이`}
            formatValue={(value) => formatMacroDeskValue(value, primary.unit, primary.digits)}
            formatDelta={(delta) => formatMacroDeskDelta(delta, primary.unit, primary.digits)}
          />
        ) : (
          <span
            aria-hidden
            className="inline-block w-[46px] shrink-0 text-right font-mono text-micro leading-none text-cv-termMuted"
          >
            —
          </span>
        )}
        <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
          {expanded ? "▾" : "▸"}
        </span>
      </button>
      {expanded ? <IndicatorDetail indicator={indicator} en={en} tasteLock={tasteLock} /> : null}
    </li>
  );
}

export type MacroDeskBodyProps = {
  lang: LabelLanguage;
  payload: MacroDeskPayload | null;
  loading?: boolean;
  open: boolean;
  onToggle: () => void;
  expanded: readonly MacroDeskIndicatorId[];
  onToggleIndicator: (id: MacroDeskIndicatorId) => void;
  /** 베타 퍼널 3단 맛보기 잠금 — 지표 줄은 그대로, 펼친 상세(래더·1년 추이)만 잠근다 */
  tasteLock?: boolean;
  /** 「전체 창」 — 큰 창의 기관 매크로 데스크를 연다 */
  onOpenFull?: () => void;
};

/** 받은 값만 그리는 몸통 — 테스트가 고정 자료로 접힌·펼친 모습을 직접 그려 본다 */
export function MacroDeskBody({
  lang,
  payload,
  loading = false,
  open,
  onToggle,
  expanded,
  onToggleIndicator,
  tasteLock = false,
  onOpenFull,
}: MacroDeskBodyProps) {
  const en = lang === "en";
  const indicators = payload?.indicators ?? [];
  const summaryBadges = indicators
    .filter((indicator) => indicator.regime != null)
    .map((indicator) => ({ id: indicator.id, regime: indicator.regime as MacroDeskRegime }));

  return (
    <section
      aria-label={en ? "Institutional macro desk" : "기관 매크로 데스크"}
      data-macro-desk
      className="border-t border-cv-termLine/30"
    >
      <div className="flex items-center gap-1.5 bg-cv-termPanel/40 px-2.5 py-1.5 transition hover:bg-cv-termPanel/50">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          data-macro-desk-toggle
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          <span className={`min-w-0 shrink-0 ${DESK_LABEL}`}>
            {en ? "Institutional macro desk" : "기관 매크로 데스크"}
          </span>
          <span
            className="ml-auto min-w-0 truncate text-right font-mono text-micro"
            data-macro-desk-summary
          >
            {!payload ? (
              <span className="text-cv-termMuted">
                {loading ? (en ? "loading…" : "불러오는 중…") : en ? "no data" : "자료 없음"}
              </span>
            ) : summaryBadges.length === 0 ? (
              <span className="text-cv-termMuted">{en ? "no data" : "자료 없음"}</span>
            ) : (
              summaryBadges.map(({ id, regime }, index) => (
                <span key={id} className="inline-flex items-baseline gap-1">
                  {index > 0 ? (
                    <span className="text-cv-termMuted" aria-hidden>
                      ·
                    </span>
                  ) : null}
                  <span className={`${DESK_NUM} whitespace-nowrap font-semibold ${REGIME_TONE_TEXT[regime.tone]}`}>
                    {en ? regime.labelEn : regime.labelKo}
                  </span>
                </span>
              ))
            )}
          </span>
          <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
            {open ? "▾" : "▸"}
          </span>
        </button>
        {onOpenFull ? (
          <button
            type="button"
            onClick={onOpenFull}
            data-macro-desk-full-open
            aria-haspopup="dialog"
            title={en ? "Open the full institutional macro desk" : "기관 매크로 데스크 전체 창 열기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Full view ↗" : "전체 창"}
          </button>
        ) : null}
      </div>

      {open ? (
        <div data-macro-desk-body>
          {loading && !payload ? (
            <p className="px-2.5 py-1.5 text-micro text-cv-termMuted" data-macro-desk-loading>
              {en ? "Loading institutional macro desk…" : "기관 매크로 데스크를 불러오는 중…"}
            </p>
          ) : !payload || indicators.length === 0 ? (
            <p className="px-2.5 py-1.5 text-micro text-cv-termMuted" data-macro-desk-missing>
              {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
            </p>
          ) : (
            <ul className="divide-y divide-cv-termLine/30">
              {indicators.map((indicator) => (
                <IndicatorRow
                  key={indicator.id}
                  indicator={indicator}
                  en={en}
                  expanded={expanded.includes(indicator.id)}
                  onToggle={() => onToggleIndicator(indicator.id)}
                  tasteLock={tasteLock}
                />
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function MacroDeskStrip({ lang, onOpenFull }: { lang: LabelLanguage; onOpenFull?: () => void }) {
  // 첫 화면에는 접어 둔다 — 펼칠 때만 자료를 받는다(2026-12-19 첫 화면 경량화)
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<MacroDeskIndicatorId[]>([]);
  const { payload, loading } = useMacroDeskFeed(open);

  const toggleIndicator = (id: MacroDeskIndicatorId) => {
    setExpanded((prev) => (prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]));
  };

  return (
    <MacroDeskBody
      lang={lang}
      payload={payload}
      loading={loading}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      expanded={expanded}
      onToggleIndicator={toggleIndicator}
      tasteLock
      onOpenFull={onOpenFull}
    />
  );
}
