/**
 * 핵심 기업 주식(방산·반도체·에너지·해운 23개사) — 자잘한 단기 등락을 거르는 노이즈 컷.
 *
 * 강필성 확정 범위(2026-12-22):
 *   "그냥 기업주식은 다 요렇게 해줘. 단기 등락신호 무시하고 장기 등락 또는 급등락 위주로 보고 싶어"
 *
 * 표시 기준 — 둘 중 하나를 넘을 때만 「주목 변동」이다.
 *  - 단기 급등락: 일간 변동 |1d| ≥ 4.0%
 *  - 장기 등락 추세: |1m| ≥ 15.0% 또는 |3m| ≥ 25.0%
 *
 * 2026-12-23 강필성 확정: [기업] 탭 기본 화면을 「전체 보기」(핵심 23개사 전체)로 바꾼다.
 * 「주목 변동」 종목은 맨 위에 강조 배지로 올리고, 보조 토글 「주목 변동만 보기」로 좁힌다.
 *
 * 지키는 것
 *  - 23개사 목록은 `companyNewsCore`의 정본(#1100 [기업] 탭과 같은 목록)을 그대로 쓴다 — 새 목록을 베끼지 않는다.
 *  - 값이 없는 기간은 0으로 채우지 않는다. 1개월·3개월 이력이 없으면 「장기 이력 미확인」으로 정직하게 둔다.
 *  - 문구에는 인과 단정(「악재 때문에 폭락」)이나 투자 권유(매수·매도·목표가·적중)를 쓰지 않는다.
 *    이 파일이 만드는 문구는 `containsEquityMoveForbiddenWording` 테스트가 전부 검사한다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  CORE_SECTOR_COMPANIES,
  coreCompanyLabel,
  coreSectorLabel,
  type CoreCompany,
  type CoreCompanySector,
} from "@/lib/companyNewsCore";
import type { StockTickerItem } from "@/lib/stockTickers";

/** 단기 급등락 — 일간 변동 절댓값(%)이 이 이상이면 주목 변동 */
export const EQUITY_DAY_MOVE_THRESHOLD = 4.0;
/** 장기 등락 추세 — 1개월 변동 절댓값(%)이 이 이상이면 주목 변동 */
export const EQUITY_MONTH_TREND_THRESHOLD = 15.0;
/** 장기 등락 추세 — 3개월 변동 절댓값(%)이 이 이상이면 주목 변동 */
export const EQUITY_QUARTER_TREND_THRESHOLD = 25.0;

export type EquityMoveHorizon = "1d" | "1m" | "3m";

/** 동시간대 단서 피드(공시·뉴스·공식 원문·DSCA·뉴스스트림)의 조회 상태 */
export type EquityMoveClueFeedStatus = "ok" | "loading" | "unavailable";

export const EQUITY_MOVE_HORIZON_ORDER: readonly EquityMoveHorizon[] = ["1d", "1m", "3m"];

/** 종목 하나의 등락 읽기 — 없는 기간은 null(0이 아니다) */
export type EquityMoveReading = {
  /** 전일 대비 % */
  dayPercent: number | null;
  /** 1개월 전 종가 대비 % (일봉 이력) */
  monthPercent: number | null;
  /** 3개월 전 종가 대비 % (일봉 이력) */
  quarterPercent: number | null;
};

export type EquityMoveVerdict = {
  ticker: string;
  /** 주목 변동 — 임계치를 하나라도 넘었는가 */
  major: boolean;
  /** 넘은 임계치 (1d → 1m → 3m 순) */
  triggers: EquityMoveHorizon[];
  dayMove: boolean;
  monthTrend: boolean;
  quarterTrend: boolean;
  /** 임계치를 넘은 신호 기준 방향. 넘은 신호가 없으면 1일 → 1개월 → 3개월 순 값으로 판정. 값이 없으면 flat */
  direction: "up" | "down" | "flat";
  /** 1개월·3개월 값이 둘 다 없음 — 「장기 이력 미확인」 */
  longTermUnconfirmed: boolean;
  /** 값이 비어 있는 기간 */
  missingHorizons: EquityMoveHorizon[];
  /** 임계치 대비 몇 배 움직였나(가장 큰 값). 임계치를 넘지 못하면 0 */
  strength: number;
};

export type EquityMoveReadingInput = {
  changePercent?: number | null;
  change1mPercent?: number | null;
  change3mPercent?: number | null;
};

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 시세 한 줄(`StockTickerItem` 모양) → 등락 읽기. 없는 값은 null로 둔다 */
export function equityMoveReadingOf(item: EquityMoveReadingInput | null | undefined): EquityMoveReading {
  return {
    dayPercent: finiteOrNull(item?.changePercent),
    monthPercent: finiteOrNull(item?.change1mPercent),
    quarterPercent: finiteOrNull(item?.change3mPercent),
  };
}

function directionOf(value: number | null): "up" | "down" | "flat" {
  if (value == null || value === 0) return "flat";
  return value > 0 ? "up" : "down";
}

/** 종목 하나의 등락을 임계치와 견준다. 경계값은 이상(>=)이면 넘은 것으로 본다(3.9%는 미달, 4.0%는 주목) */
export function evaluateEquityMove(ticker: string, reading: EquityMoveReading): EquityMoveVerdict {
  const day = finiteOrNull(reading.dayPercent);
  const month = finiteOrNull(reading.monthPercent);
  const quarter = finiteOrNull(reading.quarterPercent);

  const dayMove = day != null && Math.abs(day) >= EQUITY_DAY_MOVE_THRESHOLD;
  const monthTrend = month != null && Math.abs(month) >= EQUITY_MONTH_TREND_THRESHOLD;
  const quarterTrend = quarter != null && Math.abs(quarter) >= EQUITY_QUARTER_TREND_THRESHOLD;

  const triggers: EquityMoveHorizon[] = [];
  if (dayMove) triggers.push("1d");
  if (monthTrend) triggers.push("1m");
  if (quarterTrend) triggers.push("3m");

  const missingHorizons: EquityMoveHorizon[] = [];
  if (day == null) missingHorizons.push("1d");
  if (month == null) missingHorizons.push("1m");
  if (quarter == null) missingHorizons.push("3m");

  // 방향 — 넘은 신호의 값부터, 없으면 있는 값 순서대로
  const directionSource = dayMove
    ? day
    : monthTrend
      ? month
      : quarterTrend
        ? quarter
        : (day ?? month ?? quarter);

  const ratios: number[] = [];
  if (dayMove) ratios.push(Math.abs(day!) / EQUITY_DAY_MOVE_THRESHOLD);
  if (monthTrend) ratios.push(Math.abs(month!) / EQUITY_MONTH_TREND_THRESHOLD);
  if (quarterTrend) ratios.push(Math.abs(quarter!) / EQUITY_QUARTER_TREND_THRESHOLD);

  return {
    ticker: ticker.trim().toUpperCase(),
    major: triggers.length > 0,
    triggers,
    dayMove,
    monthTrend,
    quarterTrend,
    direction: directionOf(directionSource),
    longTermUnconfirmed: month == null && quarter == null,
    missingHorizons,
    strength: ratios.length > 0 ? Math.max(...ratios) : 0,
  };
}

/* ── 23개사 분류 ───────────────────────────────────────────── */

export type CoreEquityMoveRow = {
  company: CoreCompany;
  /** 시세가 있으면 그 줄. 없으면 null — 값을 지어내지 않는다 */
  quote: StockTickerItem | null;
  reading: EquityMoveReading;
  verdict: EquityMoveVerdict;
  /** 가격 자체가 확인되지 않음 */
  priceUnconfirmed: boolean;
};

export type EquityMoveFilterMode = "major" | "all";

/** [기업] 탭 기본값 — 핵심 23개사 전체 보기(주목 변동 종목을 맨 위에 올린다) */
export const DEFAULT_EQUITY_MOVE_FILTER_MODE: EquityMoveFilterMode = "all";

/** 토글 순서 — 기본(전체 보기)을 앞에, 보조(주목 변동만 보기)를 뒤에 둔다 */
export const EQUITY_MOVE_FILTER_MODES: readonly EquityMoveFilterMode[] = ["all", "major"];

/**
 * 핵심 23개사(방산·반도체·에너지·해운 — #1100 [기업] 탭 정본 목록)를
 * 받아 온 시세와 맞춰 주목 변동 여부를 가린다. 시세가 없는 회사도 빠뜨리지 않고
 * 「가격 미확인」으로 남긴다.
 */
export function classifyCoreEquityMoves(tickers: readonly StockTickerItem[]): CoreEquityMoveRow[] {
  const bySymbol = new Map(tickers.map((item) => [item.symbol.trim().toUpperCase(), item]));
  return CORE_SECTOR_COMPANIES.map((company) => {
    const symbol = company.ticker.trim().toUpperCase();
    const quote = bySymbol.get(symbol) ?? null;
    const reading = equityMoveReadingOf(quote);
    const verdict = evaluateEquityMove(symbol, reading);
    return {
      company,
      quote,
      reading,
      verdict,
      priceUnconfirmed: quote == null || quote.price == null || !Number.isFinite(quote.price),
    };
  });
}

/**
 * 화면 모드에 맞는 줄을 고른다.
 *  - all(기본): 핵심 23개사 전체. 「주목 변동」 종목을 맨 위에(임계치 대비 초과 폭이 큰 순서,
 *    같으면 섹터 순서) 올리고, 그 아래에 임계치 미만 종목을 섹터 순서대로 둔다.
 *  - major(보조 토글 「주목 변동만 보기」): 주목 변동만, 임계치 대비 초과 폭이 큰 순서
 */
export function filterEquityMoveRows(
  rows: readonly CoreEquityMoveRow[],
  mode: EquityMoveFilterMode,
): CoreEquityMoveRow[] {
  const order = new Map(rows.map((row, index) => [row.company.ticker, index]));
  const byStrength = (a: CoreEquityMoveRow, b: CoreEquityMoveRow) =>
    b.verdict.strength - a.verdict.strength ||
    (order.get(a.company.ticker) ?? 0) - (order.get(b.company.ticker) ?? 0);
  const major = rows.filter((row) => row.verdict.major).slice().sort(byStrength);
  if (mode === "major") return major;
  const minor = rows.filter((row) => !row.verdict.major);
  return [...major, ...minor];
}

/** 임계치 미달로 기본 화면에서 숨긴 종목 수 */
export function hiddenMinorCount(rows: readonly CoreEquityMoveRow[]): number {
  return rows.reduce((sum, row) => sum + (row.verdict.major ? 0 : 1), 0);
}

/* ── 표시 문구 ─────────────────────────────────────────────── */

export function equityMovePanelTitle(lang: LabelLanguage): string {
  return lang === "en" ? "Sharp moves · long-term trend" : "급등락 · 장기 변동 종목";
}

export function equityMoveThresholdNote(lang: LabelLanguage): string {
  return lang === "en"
    ? `Shown when |1d| ≥ ${EQUITY_DAY_MOVE_THRESHOLD.toFixed(1)}% · |1m| ≥ ${EQUITY_MONTH_TREND_THRESHOLD.toFixed(1)}% · |3m| ≥ ${EQUITY_QUARTER_TREND_THRESHOLD.toFixed(1)}%`
    : `표시 기준 · 일간 |${EQUITY_DAY_MOVE_THRESHOLD.toFixed(1)}%| 이상 · 1개월 |${EQUITY_MONTH_TREND_THRESHOLD.toFixed(1)}%| 이상 · 3개월 |${EQUITY_QUARTER_TREND_THRESHOLD.toFixed(1)}%| 이상`;
}

export function equityMoveFilterModeLabel(mode: EquityMoveFilterMode, lang: LabelLanguage): string {
  if (mode === "major") {
    return lang === "en" ? "Major moves only" : "주목 변동만 보기";
  }
  return lang === "en" ? "Show all" : "전체 보기";
}

export function equityMoveBadgeLabel(lang: LabelLanguage): string {
  return lang === "en" ? "Major move" : "주목 변동";
}

export function equityMoveMinorLabel(lang: LabelLanguage): string {
  return lang === "en" ? "Below threshold" : "임계치 미만";
}

export function equityMoveHorizonLabel(horizon: EquityMoveHorizon, lang: LabelLanguage): string {
  if (horizon === "1d") return lang === "en" ? "1d" : "1일";
  if (horizon === "1m") return lang === "en" ? "1m" : "1개월";
  return lang === "en" ? "3m" : "3개월";
}

export function equityMoveTriggerLabel(horizon: EquityMoveHorizon, lang: LabelLanguage): string {
  if (horizon === "1d") return lang === "en" ? "Daily spike" : "단기 급등락";
  if (horizon === "1m") return lang === "en" ? "1-month trend" : "1개월 추세";
  return lang === "en" ? "3-month trend" : "3개월 추세";
}

/** 이력이 없어 값을 적지 않는 자리 — 숫자를 지어내지 않고 이 문구만 둔다 */
export function equityMoveLongTermUnconfirmed(lang: LabelLanguage): string {
  return lang === "en" ? "Long-term history unconfirmed" : "장기 이력 미확인";
}

export function equityMovePriceUnconfirmed(lang: LabelLanguage): string {
  return lang === "en" ? "Price unconfirmed" : "가격 미확인";
}

export function equityMoveHiddenCountCopy(hidden: number, total: number, lang: LabelLanguage): string {
  return lang === "en"
    ? `${hidden} of ${total} below threshold — hidden`
    : `임계치 미만 ${hidden}개 숨김 · 전체 ${total}개`;
}

export function equityMoveEmptyMajor(lang: LabelLanguage): string {
  return lang === "en"
    ? "No core-sector stock is above the threshold right now. Open 「Show all」 to see every name."
    : "지금은 임계치를 넘은 핵심 기업 종목이 없습니다. 「전체 보기」로 23개사를 모두 볼 수 있습니다.";
}

export function equityMoveLoading(lang: LabelLanguage): string {
  return lang === "en" ? "Checking prices… unconfirmed" : "가격을 확인하는 중… 미확인";
}

export function equityMoveFailed(lang: LabelLanguage): string {
  return lang === "en"
    ? "Could not read price data — unconfirmed. No values are filled in."
    : "가격 자료를 읽지 못했습니다 — 미확인. 값을 지어내지 않습니다.";
}

/* ── 동시간대 단서 묶음 문구 ───────────────────────────────── */

/** 인과 단정을 막는 고정 문구 — 화면에 반드시 이대로 적는다 */
export const EQUITY_MOVE_CLUE_DISCLAIMER_KO = "동시간대 확인된 공시·보도 · 원인 단정 아님";
export const EQUITY_MOVE_CLUE_DISCLAIMER_EN =
  "Same-window filings and press · no causal link asserted";

export function equityMoveClueDisclaimer(lang: LabelLanguage): string {
  return lang === "en" ? EQUITY_MOVE_CLUE_DISCLAIMER_EN : EQUITY_MOVE_CLUE_DISCLAIMER_KO;
}

export type EquityMoveClueGroupId = "documents" | "defense" | "geopolitical";

export const EQUITY_MOVE_CLUE_GROUP_ORDER: readonly EquityMoveClueGroupId[] = [
  "documents",
  "defense",
  "geopolitical",
];

export function equityMoveClueGroupLabel(group: EquityMoveClueGroupId, lang: LabelLanguage): string {
  if (group === "documents") {
    return lang === "en" ? "Company news · SEC 8-K filings" : "기업 뉴스 · SEC 8-K 공시";
  }
  if (group === "defense") {
    return lang === "en" ? "DoD / DSCA notices" : "DoD/DSCA 공고";
  }
  return lang === "en" ? "Geopolitical events in the same window" : "동시간대 지정학 이벤트";
}

/** 단서가 없을 때 그대로 비워 두는 문구 */
export function equityMoveClueEmpty(lang: LabelLanguage): string {
  return lang === "en" ? "No confirmed related record" : "확인된 관련 기록 없음";
}

export function equityMoveClueLoading(lang: LabelLanguage): string {
  return lang === "en" ? "Checking…" : "확인 중…";
}

export function equityMoveClueUnavailable(lang: LabelLanguage): string {
  return lang === "en" ? "Feed unavailable — unconfirmed" : "피드 미확인";
}

export function equityMoveClueTitle(lang: LabelLanguage): string {
  return lang === "en" ? "Same-window clues (3 kinds)" : "동시간대 단서 3종";
}

export function equityMoveClueNote(lang: LabelLanguage): string {
  return lang === "en"
    ? "Lists only filings, official notices and press items confirmed in the same window, as received. No causal link to the price move is asserted, and this is not investment advice."
    : "같은 시간대에 확인된 공시·공고·보도를 받은 그대로 나열했습니다. 주가 등락의 원인으로 단정하지 않으며 투자 권유·매매 의견이 아닙니다.";
}

export function equityMoveClueTruncatedCopy(shown: number, total: number, lang: LabelLanguage): string {
  return lang === "en"
    ? `Showing newest ${shown} of ${total}`
    : `최신 ${shown}건만 표시 · 이 창 ${total}건`;
}

/* ── 금지 문구 가드 ────────────────────────────────────────── */

/**
 * 인과 단정·투자 권유 문구 — 이 기능이 만드는 문구에는 하나도 없어야 한다.
 * (밖에서 받아온 기사 제목·공시 제목은 원문 그대로 두므로 검사 대상이 아니다)
 */
const FORBIDDEN_WORDING =
  /악재\s*때문|호재\s*때문|때문|덕분|탓|매수|매도|목표가|적중|투자의견|추천|수혜|유망|저평가|고평가|상승\s*이유|하락\s*이유|급등\s*이유|급락\s*이유|\bbuy\b|\bsell\b|\btarget price\b|\brecommend(?:ation|ed)?\b|\bhit rate\b|\bbecause\b|\bdue to\b|\bcaused by\b/i;

export function containsEquityMoveForbiddenWording(text: string): boolean {
  return FORBIDDEN_WORDING.test(text ?? "");
}

/** 이 기능이 직접 만드는 모든 문구 — 테스트가 한 번에 검사한다 */
export function equityMoveCopyStrings(lang: LabelLanguage): string[] {
  return [
    equityMovePanelTitle(lang),
    equityMoveThresholdNote(lang),
    equityMoveFilterModeLabel("major", lang),
    equityMoveFilterModeLabel("all", lang),
    equityMoveBadgeLabel(lang),
    equityMoveMinorLabel(lang),
    equityMoveHorizonLabel("1d", lang),
    equityMoveHorizonLabel("1m", lang),
    equityMoveHorizonLabel("3m", lang),
    equityMoveTriggerLabel("1d", lang),
    equityMoveTriggerLabel("1m", lang),
    equityMoveTriggerLabel("3m", lang),
    equityMoveLongTermUnconfirmed(lang),
    equityMovePriceUnconfirmed(lang),
    equityMoveHiddenCountCopy(3, 23, lang),
    equityMoveEmptyMajor(lang),
    equityMoveLoading(lang),
    equityMoveFailed(lang),
    equityMoveClueDisclaimer(lang),
    equityMoveClueGroupLabel("documents", lang),
    equityMoveClueGroupLabel("defense", lang),
    equityMoveClueGroupLabel("geopolitical", lang),
    equityMoveClueEmpty(lang),
    equityMoveClueLoading(lang),
    equityMoveClueUnavailable(lang),
    equityMoveClueTitle(lang),
    equityMoveClueNote(lang),
    equityMoveClueTruncatedCopy(3, 7, lang),
  ];
}

/* ── 숫자 표기 ─────────────────────────────────────────────── */

/** `+4.2%` · `-26.3%` · `0.0%`. 값이 없으면 `—` */
export function formatEquityMovePercent(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return "—";
  const sign = pct > 0 ? "+" : pct < 0 ? "-" : "";
  return `${sign}${Math.abs(pct).toFixed(1)}%`;
}

export function coreEquitySectorLabel(sector: CoreCompanySector, lang: LabelLanguage): string {
  return coreSectorLabel(sector, lang === "en" ? "en" : "ko");
}

export function coreEquityCompanyLabel(ticker: string, lang: LabelLanguage): string {
  return coreCompanyLabel(ticker, lang === "en" ? "en" : "ko");
}
