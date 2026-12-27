/**
 * 「시장 공포 지표 독립 축(`market_fear`)」 — 이미 수집 중인 ^VIX·^OVX·원유(WTI·브렌트)·금 선물의
 * 전일 대비 등락률과 절대 수준이 급등 문턱을 넘었는지만 판정하는 순수 헬퍼.
 *
 * 입력은 `/api/stock-tickers`가 주는 `StockTickerItem[]` 그대로다(추가 유료 API 0원, LLM 호출 0건).
 *
 * 지키는 것
 *  - 투자 권유·방향 예측을 만들지 않는다. 「전일 대비 등락률이 기준을 넘었다」는 관측 사실만 돌려준다.
 *  - 자료가 없거나 값이 묵었으면(stale) 0으로 꾸미지 않고 판정 보류(unavailable)로 둔다.
 *    `detectMarketFearAxis`는 그때 null을 돌려준다.
 *  - 문턱값은 사람이 정한 시작값이며 적중률로 맞춘 값이 아니다.
 *
 * React·네트워크·저장소 없음.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  formatTickerChangePercent,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";

/* ── 문턱값 (사람이 정한 시작값) ───────────────────────────── */

export type MarketFearThresholds = {
  /** ^VIX 전일 대비 등락률(%)이 이 값 이상이면 급등 */
  vixChangePct: number;
  /** ^VIX 절대 수준이 이 값 이상이면 급등(등락률과 별개로 본다) */
  vixAbsolute: number;
  /** ^OVX 전일 대비 등락률(%) */
  ovxChangePct: number;
  /** 원유(WTI CL=F · 브렌트 BZ=F) 전일 대비 등락률(%) */
  oilChangePct: number;
  /** 금(GC=F) 전일 대비 등락률(%) */
  goldChangePct: number;
};

export const MARKET_FEAR_THRESHOLDS: MarketFearThresholds = {
  vixChangePct: 15,
  vixAbsolute: 25,
  ovxChangePct: 20,
  oilChangePct: 4,
  goldChangePct: 2.5,
};

/* ── 감시 종목 ─────────────────────────────────────────────── */

export type MarketFearInstrumentId = "vix" | "ovx" | "wti" | "brent" | "gold";

export type MarketFearInstrumentDef = {
  id: MarketFearInstrumentId;
  symbol: string;
  /** 등락률 문턱을 어느 값에서 가져오나 */
  thresholdKey: "vixChangePct" | "ovxChangePct" | "oilChangePct" | "goldChangePct";
  /** 절대 수준 문턱을 어느 값에서 가져오나(^VIX 하나만 있다) */
  absoluteKey?: "vixAbsolute";
};

export const MARKET_FEAR_INSTRUMENTS: readonly MarketFearInstrumentDef[] = [
  { id: "vix", symbol: "^VIX", thresholdKey: "vixChangePct", absoluteKey: "vixAbsolute" },
  { id: "ovx", symbol: "^OVX", thresholdKey: "ovxChangePct" },
  { id: "wti", symbol: "CL=F", thresholdKey: "oilChangePct" },
  { id: "brent", symbol: "BZ=F", thresholdKey: "oilChangePct" },
  { id: "gold", symbol: "GC=F", thresholdKey: "goldChangePct" },
];

/* ── 출력 ──────────────────────────────────────────────────── */

export type MarketFearTriggerKind = "change_pct" | "absolute_level";

export type MarketFearReading = {
  id: MarketFearInstrumentId;
  symbol: string;
  labelKo: string;
  labelEn: string;
  /** 마지막 가격. 없으면 null (묵은 값이면 마지막 값과 기준일이 함께 남는다) */
  price: number | null;
  /** 전일 대비 등락률(%). 값이 없거나 묵었으면 null */
  changePercent: number | null;
  asOf: string | null;
  stale: boolean;
  /** 판정에 쓸 수 있는 값이 있었나 — 묵었거나 값이 없으면 false */
  available: boolean;
  triggered: boolean;
  triggers: MarketFearTriggerKind[];
  changeThresholdPct: number;
  absoluteThreshold: number | null;
};

export type MarketFearState = "active" | "clear" | "unavailable";

export type MarketFearAxisResult = {
  axis: "market_fear";
  state: MarketFearState;
  /** 문턱을 넘은 종목 */
  triggered: MarketFearReading[];
  triggeredCount: number;
  /** 값이 살아 있어 판정에 쓴 종목 수 */
  availableCount: number;
  totalCount: number;
  readings: MarketFearReading[];
  /** 값들의 가장 늦은 기준일 YYYY-MM-DD */
  asOf: string | null;
  thresholds: MarketFearThresholds;
  detailKo: string;
  detailEn: string;
  note: { ko: string; en: string };
};

export const MARKET_FEAR_NOTE = {
  ko: "전일 대비 등락률과 절대 수준이 기준을 넘었는지만 적는 관측 사실이다. 투자 권유나 방향 예측이 아니다. Yahoo Finance 무료 시세는 지연될 수 있고, 값이 묵었으면 판정에서 뺀다. 기준값은 사람이 정한 시작값이며 적중률로 맞춘 값이 아니다.",
  en: "States only whether the prior-day change or the absolute level crossed a threshold. This is an observation, not investment advice or a direction forecast. Yahoo Finance quotes may be delayed and are left out of the verdict when stale. Thresholds are hand-set starting values, not back-tested.",
} as const;

export type MarketFearAxisOptions = {
  /** 문턱값 일부를 바꿔 판정한다(기본은 MARKET_FEAR_THRESHOLDS) */
  thresholds?: Partial<MarketFearThresholds>;
};

/* ── 도우미 ────────────────────────────────────────────────── */

const THRESHOLD_KEYS: readonly (keyof MarketFearThresholds)[] = [
  "vixChangePct",
  "vixAbsolute",
  "ovxChangePct",
  "oilChangePct",
  "goldChangePct",
];

function resolveThresholds(overrides?: Partial<MarketFearThresholds>): MarketFearThresholds {
  const resolved = { ...MARKET_FEAR_THRESHOLDS };
  if (!overrides) return resolved;
  for (const key of THRESHOLD_KEYS) {
    const value = overrides[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      resolved[key] = value;
    }
  }
  return resolved;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function validAsOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const day = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

function formatPrice(value: number | null): string | null {
  if (value == null) return null;
  const abs = Math.abs(value);
  if (abs >= 1000) return value.toFixed(0);
  if (abs >= 100) return value.toFixed(1);
  return value.toFixed(2);
}

function describeReading(reading: MarketFearReading, lang: LabelLanguage): string {
  const en = lang === "en";
  const changeText =
    reading.changePercent != null
      ? formatTickerChangePercent(reading.changePercent)
      : reading.stale
        ? en
          ? "stale"
          : "묵음"
        : en
          ? "no change value"
          : "등락 값 없음";
  const priceText = formatPrice(reading.price);
  return priceText
    ? `${reading.symbol} ${changeText} (${priceText})`
    : `${reading.symbol} ${changeText}`;
}

function triggerReason(reading: MarketFearReading, lang: LabelLanguage): string {
  const en = lang === "en";
  const reasons: string[] = [];
  if (reading.triggers.includes("change_pct")) {
    reasons.push(
      en
        ? `prior-day +${reading.changeThresholdPct}% or more`
        : `전일 대비 +${reading.changeThresholdPct}% 이상`,
    );
  }
  if (reading.triggers.includes("absolute_level") && reading.absoluteThreshold != null) {
    reasons.push(
      en
        ? `level ${reading.absoluteThreshold} or higher`
        : `절대 ${reading.absoluteThreshold} 이상`,
    );
  }
  return reasons.join(" · ");
}

function thresholdSummary(thresholds: MarketFearThresholds, lang: LabelLanguage): string {
  if (lang === "en") {
    return `^VIX prior-day +${thresholds.vixChangePct}% or level ≥ ${thresholds.vixAbsolute} · ^OVX +${thresholds.ovxChangePct}% · crude (WTI·Brent) +${thresholds.oilChangePct}% · gold +${thresholds.goldChangePct}%`;
  }
  return `^VIX 전일 대비 +${thresholds.vixChangePct}% 또는 ${thresholds.vixAbsolute} 이상 · ^OVX +${thresholds.ovxChangePct}% · 원유(WTI·브렌트) +${thresholds.oilChangePct}% · 금 +${thresholds.goldChangePct}%`;
}

function buildDetail(
  state: MarketFearState,
  readings: readonly MarketFearReading[],
  triggered: readonly MarketFearReading[],
  thresholds: MarketFearThresholds,
  lang: LabelLanguage,
): string {
  const en = lang === "en";
  if (state === "unavailable") {
    return en
      ? "No market price data — no verdict without ^VIX, ^OVX, crude and gold quotes."
      : "시장 가격 자료 없음 — ^VIX·^OVX·원유·금 시세를 받지 못해 판정하지 않았다.";
  }
  if (state === "active") {
    const parts = triggered.map(
      (reading) => `${describeReading(reading, lang)} — ${triggerReason(reading, lang)}`,
    );
    return en
      ? `Market price spike observed — ${parts.join(" · ")}. Thresholds: ${thresholdSummary(thresholds, "en")}. Prior-day change basis (Yahoo Finance free quotes, may be delayed).`
      : `시장 가격 급변 관측 — ${parts.join(" · ")}. 기준: ${thresholdSummary(thresholds, "ko")}. 전일 대비 등락률 기준(Yahoo Finance 무료 시세, 지연 가능).`;
  }
  const all = readings.map((reading) => describeReading(reading, lang)).join(" · ");
  return en
    ? `No indicator above threshold — ${all}. Thresholds: ${thresholdSummary(thresholds, "en")}.`
    : `기준 초과 지표 없음 — ${all}. 기준: ${thresholdSummary(thresholds, "ko")}.`;
}

/* ── 판정 ──────────────────────────────────────────────────── */

function buildReading(
  def: MarketFearInstrumentDef,
  item: StockTickerItem | undefined,
  thresholds: MarketFearThresholds,
): MarketFearReading {
  const stale = Boolean(item?.stale);
  const price = finiteNumber(item?.price);
  const rawChange = finiteNumber(item?.changePercent);
  // 묵은 값의 등락률은 판정에 쓰지 않는다.
  const changePercent = stale ? null : rawChange;
  const available = Boolean(item) && !stale && (price != null || changePercent != null);
  const changeThresholdPct = thresholds[def.thresholdKey];
  const absoluteThreshold = def.absoluteKey ? thresholds[def.absoluteKey] : null;

  const triggers: MarketFearTriggerKind[] = [];
  if (available) {
    if (changePercent != null && changePercent >= changeThresholdPct) triggers.push("change_pct");
    if (absoluteThreshold != null && price != null && price >= absoluteThreshold) {
      triggers.push("absolute_level");
    }
  }

  return {
    id: def.id,
    symbol: def.symbol,
    labelKo: tickerDisplayName(def.symbol, "ko"),
    labelEn: tickerDisplayName(def.symbol, "en"),
    price,
    changePercent,
    asOf: validAsOf(item?.asOf),
    stale,
    available,
    triggered: triggers.length > 0,
    triggers,
    changeThresholdPct,
    absoluteThreshold,
  };
}

/**
 * 시장 스냅샷(`/api/stock-tickers`의 항목 배열)을 받아 `market_fear` 축 판정을 낸다.
 * 값이 살아 있는 종목이 하나도 없으면 state `unavailable` — 단정하지 않는다.
 */
export function evaluateMarketFearAxis(
  tickers: readonly StockTickerItem[] | null | undefined,
  options: MarketFearAxisOptions = {},
): MarketFearAxisResult {
  const thresholds = resolveThresholds(options.thresholds);
  const bySymbol = new Map<string, StockTickerItem>();
  for (const item of tickers ?? []) {
    if (!item || typeof item.symbol !== "string") continue;
    if (!bySymbol.has(item.symbol)) bySymbol.set(item.symbol, item);
  }

  const readings = MARKET_FEAR_INSTRUMENTS.map((def) =>
    buildReading(def, bySymbol.get(def.symbol), thresholds),
  );
  const triggered = readings.filter((reading) => reading.triggered);
  const availableCount = readings.filter((reading) => reading.available).length;

  let state: MarketFearState;
  if (availableCount === 0) state = "unavailable";
  else if (triggered.length > 0) state = "active";
  else state = "clear";

  let asOf: string | null = null;
  for (const reading of readings) {
    if (reading.asOf && (!asOf || reading.asOf > asOf)) asOf = reading.asOf;
  }

  return {
    axis: "market_fear",
    state,
    triggered,
    triggeredCount: triggered.length,
    availableCount,
    totalCount: readings.length,
    readings,
    asOf,
    thresholds,
    detailKo: buildDetail(state, readings, triggered, thresholds, "ko"),
    detailEn: buildDetail(state, readings, triggered, thresholds, "en"),
    note: { ...MARKET_FEAR_NOTE },
  };
}

/**
 * 판정을 내되 자료가 없으면 null. 축 판정이 필요 없는 화면(자료 미수신)에서
 * 「0건」과 「자료 없음」을 가르는 데 쓴다.
 */
export function detectMarketFearAxis(
  tickers: readonly StockTickerItem[] | null | undefined,
  options: MarketFearAxisOptions = {},
): MarketFearAxisResult | null {
  const result = evaluateMarketFearAxis(tickers, options);
  return result.state === "unavailable" ? null : result;
}
