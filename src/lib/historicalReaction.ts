/**
 * 과거 유사 사건 실측 반응표 — 「WarHistoryAnalogModal」·전쟁사 데이터(PR #1022·#1048)와 잇는 자산군별 팩트 표.
 *
 * 1970년 이후 실제 시세가 기록된 전쟁사·지정학 사례(`WAR_HISTORY_ANALOGS[].marketReaction.comparison`)에서
 * 자산군(원유·통화·주가지수·해상 운임)별로 D+7·D+30 실측 변동률의 중앙값·범위(최소~최대)와 상승·하락 횟수를 낸다.
 *
 * 지키는 것
 *  - 표본은 시세가 있는 1970년 이후 사례만. d7Pct·d30Pct가 없는 행(복수 지표 혼재·일별 시세 없음)은 제외하고
 *    `excludedCount`로 밝힌다.
 *  - 표본 2건 미만이면 중앙값·범위를 지어내지 않고 `enough:false`로 남긴다(실측값만 사례 표에 보여 준다).
 *  - 표본 수·기간(시작 연도 범위)·확전/불발·되돌림 반례 수를 함께 적는다. 미래 결과를 예측하지 않는다.
 *  - 매수·매도·추천 같은 투자 의견 문구를 만들지 않는다(금지어 테스트는 `flowFacts.ts`의 정규식을 공유).
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  WAR_HISTORY_ANALOGS,
  WAR_HISTORY_MARKET_DATA_FROM,
  formatSignedPct,
  type Bilingual,
  type WarHistoryAnalog,
  type WarHistoryMarketVerdict,
  type WarHistoryOutcome,
} from "@/lib/warHistoryAnalogs";

/** 통계를 내는 최소 표본 — 2건 미만이면 숫자를 내지 않는다 */
export const REACTION_MIN_SAMPLE = 2;

export type ReactionAssetClassId = "oil" | "currency" | "equity" | "freight";

export type ReactionAssetClassDef = {
  id: ReactionAssetClassId;
  label: Bilingual;
  pattern: RegExp;
};

export const REACTION_ASSET_CLASSES: readonly ReactionAssetClassDef[] = [
  {
    id: "oil",
    label: { ko: "원유", en: "Crude oil" },
    pattern: /원유|브렌트|\bwti\b|\bbrent\b|crude|posted/i,
  },
  {
    id: "currency",
    label: { ko: "통화(파운드)", en: "Currency (pound)" },
    pattern: /파운드|환율|통화|pound|sterling|usd\/gbp|currency/i,
  },
  {
    id: "equity",
    label: { ko: "주가지수", en: "Equity index" },
    pattern: /지수|index|taiex|가권/i,
  },
  {
    id: "freight",
    label: { ko: "해상 운임", en: "Freight & shipping" },
    pattern: /운임|해상|통항|수에즈|freight|shipping|suez/i,
  },
];

export function reactionAssetClassLabel(id: ReactionAssetClassId, lang: LabelLanguage): string {
  const found = REACTION_ASSET_CLASSES.find((item) => item.id === id);
  if (!found) return id;
  return found.label[lang === "en" ? "en" : "ko"];
}

export function classifyReactionAsset(asset: Bilingual): ReactionAssetClassId | null {
  const text = `${asset.ko} ${asset.en}`;
  for (const def of REACTION_ASSET_CLASSES) {
    if (def.pattern.test(text)) return def.id;
  }
  return null;
}

const OIL_SYMBOLS = new Set(["CL=F", "BZ=F", "WTI", "BRENT", "USOIL", "UKOIL", "XTIUSD", "XBRUSD"]);
const EQUITY_SYMBOLS = new Set(["ES=F", "NQ=F", "^GSPC", "^NDX", "^SPX", "SPX", "US500", "^TWII"]);
const CURRENCY_SYMBOLS = new Set(["JPY=X", "USDJPY=X", "EURUSD=X", "GBPUSD=X", "DX-Y.NYB", "DX=F"]);
const FREIGHT_SYMBOLS = new Set(["BDI"]);

/** 자산 심볼 → 실측 표의 어느 자산군을 강조·상세 표시할지. 대응이 없으면 null */
export function reactionAssetClassForSymbol(symbol: string): ReactionAssetClassId | null {
  const key = symbol.trim().toUpperCase();
  if (!key) return null;
  if (OIL_SYMBOLS.has(key)) return "oil";
  if (EQUITY_SYMBOLS.has(key)) return "equity";
  if (CURRENCY_SYMBOLS.has(key)) return "currency";
  if (FREIGHT_SYMBOLS.has(key)) return "freight";
  return null;
}

export type ReactionWindowId = "d7" | "d30";

export type ReactionWindowStats = {
  window: ReactionWindowId;
  /** 숫자 변동률이 있는 사례 수 */
  sampleCount: number;
  /** 시세 행은 있으나 이 창의 단일 변동률이 없어 제외한 사례 수 */
  excludedCount: number;
  /** 표본이 `REACTION_MIN_SAMPLE` 이상인가 */
  enough: boolean;
  up: number;
  down: number;
  flat: number;
  medianPct: number | null;
  minPct: number | null;
  maxPct: number | null;
  meanPct: number | null;
};

export type ReactionCase = {
  id: string;
  title: Bilingual;
  years: Bilingual;
  startedYear: number;
  outcome: WarHistoryOutcome;
  verdict: WarHistoryMarketVerdict | null;
  asset: Bilingual;
  d7Pct: number | null;
  d7Basis: Bilingual | null;
  d30Pct: number | null;
  d30Basis: Bilingual | null;
  sources: { name: string; url: string }[];
};

export type ReactionClassGroup = {
  id: ReactionAssetClassId;
  label: Bilingual;
  /** 이 자산군의 1970년 이후 시세 사례 수(숫자 유무 무관) */
  caseCount: number;
  escalatedCount: number;
  deescalatedCount: number;
  /** 사례 시작 연도 범위 */
  fromYear: number;
  toYear: number;
  d7: ReactionWindowStats;
  d30: ReactionWindowStats;
  cases: ReactionCase[];
};

export type HistoricalReactionTable = {
  groups: ReactionClassGroup[];
  totalCases: number;
  minSample: number;
  fromYear: number | null;
  toYear: number | null;
};

/** 부호 있는 반올림 — -5.15는 -5.2, 5.15는 5.2 */
function round1Signed(value: number): number {
  return (Math.sign(value) * Math.round(Math.abs(value) * 10 + 1e-9)) / 10;
}

function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return round1Signed(sorted[mid]!);
  return round1Signed((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function buildWindowStats(
  window: ReactionWindowId,
  cases: readonly ReactionCase[],
): ReactionWindowStats {
  const values: number[] = [];
  let excludedCount = 0;
  for (const item of cases) {
    const value = window === "d7" ? item.d7Pct : item.d30Pct;
    if (typeof value === "number" && Number.isFinite(value)) values.push(value);
    else excludedCount += 1;
  }
  const sampleCount = values.length;
  const enough = sampleCount >= REACTION_MIN_SAMPLE;
  if (!enough) {
    return {
      window,
      sampleCount,
      excludedCount,
      enough: false,
      up: values.filter((v) => v > 0).length,
      down: values.filter((v) => v < 0).length,
      flat: values.filter((v) => v === 0).length,
      medianPct: null,
      minPct: null,
      maxPct: null,
      meanPct: null,
    };
  }
  const sum = values.reduce((acc, v) => acc + v, 0);
  return {
    window,
    sampleCount,
    excludedCount,
    enough: true,
    up: values.filter((v) => v > 0).length,
    down: values.filter((v) => v < 0).length,
    flat: values.filter((v) => v === 0).length,
    medianPct: medianOf(values),
    minPct: round1Signed(Math.min(...values)),
    maxPct: round1Signed(Math.max(...values)),
    meanPct: round1Signed(sum / values.length),
  };
}

function caseFromAnalog(analog: WarHistoryAnalog): ReactionCase | null {
  const mr = analog.marketReaction;
  if (!mr) return null;
  if (analog.startedYear < WAR_HISTORY_MARKET_DATA_FROM) return null;
  const comparison = mr.comparison;
  const d7 = typeof comparison.d7Pct === "number" && Number.isFinite(comparison.d7Pct) ? comparison.d7Pct : null;
  const d30 =
    typeof comparison.d30Pct === "number" && Number.isFinite(comparison.d30Pct) ? comparison.d30Pct : null;
  return {
    id: analog.id,
    title: analog.title,
    years: analog.years,
    startedYear: analog.startedYear,
    outcome: analog.outcome,
    verdict: comparison.verdict,
    asset: comparison.asset,
    d7Pct: d7,
    d7Basis: d7 != null ? comparison.d7PctBasis ?? null : null,
    d30Pct: d30,
    d30Basis: d30 != null ? comparison.d30PctBasis ?? null : null,
    sources: mr.sources.map((source) => ({ name: source.name, url: source.url })),
  };
}

/**
 * 전쟁사 아카이브에서 자산군별 실측 반응표를 만든다 — 순수 함수.
 * 같은 자산군 안에서 기간·자산 정의가 다르므로(게시가격·현물·지수) 값은 사례별 기준(`d7PctBasis`·`d30PctBasis`)을 함께 본다.
 */
export function buildHistoricalReactionTable(
  analogs: readonly WarHistoryAnalog[] = WAR_HISTORY_ANALOGS,
): HistoricalReactionTable {
  const buckets = new Map<ReactionAssetClassId, ReactionCase[]>();
  for (const def of REACTION_ASSET_CLASSES) buckets.set(def.id, []);

  let totalCases = 0;
  let fromYear: number | null = null;
  let toYear: number | null = null;

  for (const analog of analogs) {
    const item = caseFromAnalog(analog);
    if (!item) continue;
    const classId = classifyReactionAsset(item.asset);
    if (!classId) continue;
    buckets.get(classId)!.push(item);
    totalCases += 1;
    fromYear = fromYear == null ? item.startedYear : Math.min(fromYear, item.startedYear);
    toYear = toYear == null ? item.startedYear : Math.max(toYear, item.startedYear);
  }

  const groups: ReactionClassGroup[] = [];
  for (const def of REACTION_ASSET_CLASSES) {
    const cases = (buckets.get(def.id) ?? []).sort((a, b) => a.startedYear - b.startedYear);
    if (cases.length === 0) continue;
    groups.push({
      id: def.id,
      label: def.label,
      caseCount: cases.length,
      escalatedCount: cases.filter((item) => item.outcome === "escalated").length,
      deescalatedCount: cases.filter((item) => item.outcome === "deescalated").length,
      fromYear: Math.min(...cases.map((item) => item.startedYear)),
      toYear: Math.max(...cases.map((item) => item.startedYear)),
      d7: buildWindowStats("d7", cases),
      d30: buildWindowStats("d30", cases),
      cases,
    });
  }

  return {
    groups,
    totalCases,
    minSample: REACTION_MIN_SAMPLE,
    fromYear,
    toYear,
  };
}

/** 실측 창 하나를 한 줄로 — 표본이 모자라면 「표본 N건 — 통계 미산출」 */
export function reactionWindowLine(stats: ReactionWindowStats, lang: LabelLanguage): string {
  const en = lang === "en";
  const windowLabel = stats.window === "d7" ? "D+7" : "D+30";
  if (!stats.enough) {
    if (stats.sampleCount === 0) {
      return en
        ? `${windowLabel}: no single-asset rate — no data`
        : `${windowLabel}: 단일 변동률 없음 — 해당 자료 없음`;
    }
    return en
      ? `${windowLabel}: ${stats.sampleCount} measured ${stats.sampleCount === 1 ? "case" : "cases"} — too few for a statistic`
      : `${windowLabel}: 실측 ${stats.sampleCount}건 — 표본 부족으로 통계 미산출`;
  }
  const flatKo = stats.flat > 0 ? ` · 보합 ${stats.flat}건` : "";
  const flatEn = stats.flat > 0 ? ` · flat ${stats.flat}` : "";
  const excludedKo = stats.excludedCount > 0 ? ` · 제외 ${stats.excludedCount}건` : "";
  const excludedEn = stats.excludedCount > 0 ? ` · ${stats.excludedCount} excluded` : "";
  const median = stats.medianPct != null ? formatSignedPct(stats.medianPct) : "—";
  const min = stats.minPct != null ? formatSignedPct(stats.minPct) : "—";
  const max = stats.maxPct != null ? formatSignedPct(stats.maxPct) : "—";
  if (en) {
    return `${windowLabel} n=${stats.sampleCount} · median ${median} · range ${min} ~ ${max} · up ${stats.up} · down ${stats.down}${flatEn}${excludedEn}`;
  }
  return `${windowLabel} 표본 ${stats.sampleCount}건 · 중앙값 ${median} · 범위 ${min} ~ ${max} · 상승 ${stats.up}건 · 하락 ${stats.down}건${flatKo}${excludedKo}`;
}

/** 자산군 하나의 요약 문장 — 표본 수·기간·반례 포함 */
export function historicalReactionClassLine(group: ReactionClassGroup, lang: LabelLanguage): string {
  const en = lang === "en";
  const period = group.fromYear === group.toYear ? String(group.fromYear) : `${group.fromYear}–${group.toYear}`;
  if (en) {
    return `${group.label.en} · ${group.caseCount} cases (${period}) · ${reactionWindowLine(group.d7, "en")} · ${reactionWindowLine(group.d30, "en")} · counter-examples (de-escalated) ${group.deescalatedCount}`;
  }
  return `${group.label.ko} · ${group.caseCount}건(${period}) · ${reactionWindowLine(group.d7, "ko")} · ${reactionWindowLine(group.d30, "ko")} · 불발·되돌림 반례 ${group.deescalatedCount}건`;
}

/** 표 하단 고지 — 기준·한계·예측 아님 */
export function historicalReactionNote(lang: LabelLanguage): string {
  const en = lang === "en";
  if (en) {
    return `Measured only from war-history cases from 1970 onward that have actual price records (comparison assets: crude oil, pound sterling, TAIEX, Suez freight). Each case has its own basis; figures are historical measurements and do not predict future outcomes. Statistics are not shown below ${REACTION_MIN_SAMPLE} samples. Cases with mixed metrics or no daily series are excluded.`;
  }
  return `1970년 이후 실제 시세 기록이 있는 전쟁사 사례만 셉니다(비교 자산: 원유·파운드화·대만 가권지수·수에즈 운임). 사례마다 기준 자산과 기간이 다르며, 과거 실측값이지 미래 결과를 예측하지 않습니다. 표본 ${REACTION_MIN_SAMPLE}건 미만은 통계를 내지 않고, 복수 지표가 섞이거나 일별 시세가 없는 사례는 제외합니다.`;
}

export function historicalReactionTitle(lang: LabelLanguage): string {
  return lang === "en" ? "HISTORICAL REACTION — MEASURED" : "과거 유사 사건 실측 반응";
}

export function historicalReactionEmptyNote(lang: LabelLanguage): string {
  const en = lang === "en";
  return en
    ? "No measured asset class maps directly to this asset. The table lists only the asset classes with measured cases (crude oil, currency, equity index, freight)."
    : "이 자산에 직접 대응하는 실측 자산군이 없습니다. 실측 사례가 있는 자산군(원유·통화·주가지수·해상 운임)만 표에 싣습니다.";
}
