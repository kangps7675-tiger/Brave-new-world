import type { FredObservation } from "@/lib/macro/fredCsv";
import type { AnnouncementEvent, AnnouncementKind } from "@/lib/announcementCalendar";

/**
 * 거시 일정의 «실제 결과» — 공식 원문에서 읽은 값만 만든다.
 *
 * 일정 경보는 «오늘 발표»까지만 알려 주고 숫자는 말하지 않았다. 여기서는 발표가 나온 뒤
 * 결과를 한 줄로 만든다. 읽을 수 없거나 아직 안 나왔으면 만들지 않고(null), 예상치·시장
 * 기대와의 비교는 쓰지 않는다(기대치 자료가 없다).
 *
 * 읽는 곳
 *  - FOMC: 연준 성명 페이지(결정일 날짜로 주소가 정해진다)
 *  - BOJ: 일본은행 성명 페이지(같은 방식)
 *  - 미 CPI·고용·PCE: FRED 월간 계열(BLS·BEA 발표를 그대로 싣는다). 변동률은 지수에서 계산한다.
 * ECB와 OPEC+는 읽을 공식 주소를 확인하지 못해 여기서 다루지 않는다(`RELEASE_RESULT_KINDS`에 없다).
 */

export type LocalizedText = { ko: string; en: string };

export type ReleaseResult = {
  eventId: string;
  kind: AnnouncementKind;
  /** 배너 제목 — 결과 한 줄 */
  headline: LocalizedText;
  /** 배너 둘째 줄 — 직전 값·표결·계산 방식 */
  detail: LocalizedText;
  /** 출처 이름 */
  source: string;
  sourceUrl: string;
};

export type ReleaseResultResponse =
  | { status: "out"; result: ReleaseResult }
  /** 아직 발표 전이거나 원문이 아직 안 올라왔다 */
  | { status: "pending" }
  /** 이 일정은 공식 원문으로 결과를 읽지 않는다 */
  | { status: "unsupported" }
  /** 읽다가 실패했거나 원문 문장을 해석하지 못했다 */
  | { status: "unavailable" };

/** 결과를 읽는 일정 종류 */
export const RELEASE_RESULT_KINDS: readonly AnnouncementKind[] = ["fomc", "cpi", "nfp", "pce", "boj"];

export function supportsReleaseResult(kind: AnnouncementKind): boolean {
  return RELEASE_RESULT_KINDS.includes(kind);
}

// ───────────────────────── 공통 ─────────────────────────

const round1 = (value: number) => Math.round(value * 10) / 10;
const pctChange = (now: number, before: number) => (now / before - 1) * 100;

function signed(value: number, digits = 1): string {
  const fixed = value.toFixed(digits);
  return value > 0 ? `+${fixed}` : fixed;
}

/** HTML을 글자만 남긴다 — 태그·공백 문자·특수 하이픈·분수 기호를 정리한다 */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0/gi, " ")
    .replace(/&#8209;|&#x2011;|[\u2010\u2011\u2012\u2013\u2212]/g, "-")
    .replace(/(\d)\s*¼/g, "$1-1/4")
    .replace(/(\d)\s*½/g, "$1-1/2")
    .replace(/(\d)\s*¾/g, "$1-3/4")
    .replace(/\s+/g, " ")
    .trim();
}

const RATE_NUM = String.raw`\d+-\d\/\d|\d\/\d|\d+(?:\.\d+)?`;

/** "3-1/2" → 3.5, "1/4" → 0.25, "4" → 4 */
export function parseRateNumber(raw: string): number | null {
  const text = raw.trim();
  let match = text.match(/^(\d+)-(\d)\/(\d)$/);
  if (match) return Number(match[1]) + Number(match[2]) / Number(match[3]);
  match = text.match(/^(\d)\/(\d)$/);
  if (match) return Number(match[1]) / Number(match[2]);
  match = text.match(/^\d+(?:\.\d+)?$/);
  return match ? Number(text) : null;
}

const rate2 = (value: number) => value.toFixed(2);

// ───────────────────────── FOMC ─────────────────────────

export type FomcDecision = {
  action: "raise" | "lower" | "hold";
  lower: number;
  upper: number;
  /** 성명이 적은 변동 폭(퍼센트포인트). 동결이면 null */
  byPoints: number | null;
  /** 표결 "12-0" 형태. 못 읽으면 null */
  vote: string | null;
};

const FOMC_DECISION_RE = new RegExp(
  String.raw`decided to (raise|lower|maintain) the target range for the federal funds rate\s+(?:by (${RATE_NUM}) percentage points?\s+)?(?:to|at) (${RATE_NUM}) to (${RATE_NUM}) percent`,
  "i",
);
const FOMC_VOTE_RE = /approved the following statement for release by a (\d+)-(\d+) vote/i;

/** 연준 성명 페이지에서 금리 결정 문장을 읽는다. 문장이 다르면 null — 짐작하지 않는다 */
export function parseFomcDecision(html: string): FomcDecision | null {
  const text = htmlToPlainText(html);
  const match = text.match(FOMC_DECISION_RE);
  if (!match) return null;
  const lower = parseRateNumber(match[3]!);
  const upper = parseRateNumber(match[4]!);
  if (lower == null || upper == null || upper < lower) return null;
  const verb = match[1]!.toLowerCase();
  const by = match[2] ? parseRateNumber(match[2]) : null;
  const vote = text.match(FOMC_VOTE_RE);
  return {
    action: verb === "raise" ? "raise" : verb === "lower" ? "lower" : "hold",
    lower,
    upper,
    byPoints: verb === "maintain" ? null : by,
    vote: vote ? `${vote[1]}-${vote[2]}` : null,
  };
}

export function fomcStatementUrl(date: string): string {
  return `https://www.federalreserve.gov/newsevents/pressreleases/monetary${date.replace(/-/g, "")}a.htm`;
}

export function buildFomcResult(event: AnnouncementEvent, decision: FomcDecision): ReleaseResult {
  const range = `${rate2(decision.lower)}~${rate2(decision.upper)}%`;
  const bp = decision.byPoints != null ? Math.round(decision.byPoints * 100) : null;
  const sign = decision.action === "raise" ? 1 : decision.action === "lower" ? -1 : 0;
  const prior =
    bp != null && sign !== 0
      ? `${rate2(decision.lower - (sign * bp) / 100)}~${rate2(decision.upper - (sign * bp) / 100)}%`
      : null;

  let ko: string;
  let en: string;
  if (decision.action === "hold") {
    ko = `연준, 기준금리 동결 ${range}`;
    en = `Fed holds rates at ${range}`;
  } else {
    const word = decision.action === "raise" ? { ko: "인상", en: "raises" } : { ko: "인하", en: "cuts" };
    ko = `연준, 기준금리 ${bp != null ? `${bp}bp ` : ""}${word.ko} ${range}`;
    en = `Fed ${word.en} rates${bp != null ? ` ${bp}bp` : ""} to ${range}`;
  }

  const partsKo = ["FOMC 성명"];
  const partsEn = ["FOMC statement"];
  if (decision.vote) {
    partsKo.push(`표결 ${decision.vote}`);
    partsEn.push(`vote ${decision.vote}`);
  }
  if (prior) {
    partsKo.push(`직전 ${prior}`);
    partsEn.push(`prior ${prior}`);
  }
  return {
    eventId: event.id,
    kind: event.kind,
    headline: { ko, en },
    detail: { ko: partsKo.join(" · "), en: partsEn.join(" · ") },
    source: "Federal Reserve",
    sourceUrl: fomcStatementUrl(event.date),
  };
}

// ───────────────────────── BOJ ─────────────────────────

export type BojDecision = {
  /** 목표 콜금리(%) */
  rate: number;
  hold: boolean;
};

const BOJ_RATE_RE = /uncollateralized overnight call rate to ([^.]*?)around (\d+(?:\.\d+)?) percent/i;

/** 일본은행 성명에서 무담보 콜금리 목표 문장을 읽는다. 못 읽으면 null */
export function parseBojDecision(html: string): BojDecision | null {
  const text = htmlToPlainText(html);
  const match = text.match(BOJ_RATE_RE);
  if (!match) return null;
  const rate = Number(match[2]);
  if (!Number.isFinite(rate)) return null;
  return { rate, hold: /\bremain\b/i.test(match[1] ?? "") };
}

/**
 * 일본은행 성명 주소. 전망 보고서가 붙는 4·7·10월 회의는 PDF라 읽지 않는다(null).
 * 나머지 달은 `state_<연도>/k<yymmdd>a.htm`이다(2026-01·03 성명으로 확인한 형식).
 */
export function bojStatementUrl(date: string): string | null {
  const month = Number(date.slice(5, 7));
  if (month === 4 || month === 7 || month === 10) return null;
  const compact = date.replace(/-/g, "");
  return `https://www.boj.or.jp/en/mopo/mpmdeci/state_${compact.slice(0, 4)}/k${compact.slice(2)}a.htm`;
}

export function buildBojResult(event: AnnouncementEvent, decision: BojDecision, url: string): ReleaseResult {
  const rate = `${decision.rate}%`;
  return {
    eventId: event.id,
    kind: event.kind,
    headline: decision.hold
      ? { ko: `BOJ, 정책금리 동결 ${rate} 안팎`, en: `BOJ holds policy rate at around ${rate}` }
      : { ko: `BOJ, 정책금리 ${rate} 안팎으로 변경`, en: `BOJ sets policy rate at around ${rate}` },
    detail: {
      ko: "일본은행 성명 · 무담보 콜금리 목표",
      en: "BOJ statement · uncollateralized overnight call rate target",
    },
    source: "Bank of Japan",
    sourceUrl: url,
  };
}

// ───────────────────────── FRED 월간 지표 ─────────────────────────

export type FredSeriesMap = Record<string, FredObservation[]>;

/** 발표일(YYYY-MM-DD)이 다루는 기준 월의 첫날 — 발표 전달이다 */
export function expectedReferenceDate(releaseDate: string): string {
  const year = Number(releaseDate.slice(0, 4));
  const month = Number(releaseDate.slice(5, 7));
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
}

function shiftMonths(date: string, months: number): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7)) - 1 + months;
  const y = year + Math.floor(month / 12);
  const m = ((month % 12) + 12) % 12;
  return `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

function valueOn(rows: readonly FredObservation[] | undefined, date: string): number | null {
  const hit = rows?.find((row) => row.date === date);
  return hit && Number.isFinite(hit.value) ? hit.value : null;
}

/** 이 계열의 마지막 관측일이 기대한 기준 월이어야 «발표가 나왔다»고 본다 */
function hasReference(rows: readonly FredObservation[] | undefined, ref: string): boolean {
  if (!rows || rows.length === 0) return false;
  return rows[rows.length - 1]!.date === ref;
}

type Change = { mom: number; yoy: number; yoyPrev: number };

/** 전월비·전년비·직전 달 전년비. 한 값이라도 없으면 null */
function changes(sa: readonly FredObservation[] | undefined, yoyRows: readonly FredObservation[] | undefined, ref: string): Change | null {
  const prevRef = shiftMonths(ref, -1);
  const now = valueOn(sa, ref);
  const before = valueOn(sa, prevRef);
  const yNow = valueOn(yoyRows, ref);
  const yYear = valueOn(yoyRows, shiftMonths(ref, -12));
  const yPrev = valueOn(yoyRows, prevRef);
  const yPrevYear = valueOn(yoyRows, shiftMonths(ref, -13));
  if (now == null || before == null || yNow == null || yYear == null || yPrev == null || yPrevYear == null) {
    return null;
  }
  return {
    mom: round1(pctChange(now, before)),
    yoy: round1(pctChange(yNow, yYear)),
    yoyPrev: round1(pctChange(yPrev, yPrevYear)),
  };
}

export const CPI_SERIES = ["CPIAUCSL", "CPIAUCNS", "CPILFESL", "CPILFENS"] as const;
export const PCE_SERIES = ["PCEPI", "PCEPILFE"] as const;
export const NFP_SERIES = ["PAYEMS", "UNRATE"] as const;

const monthNumber = (ref: string) => Number(ref.slice(5, 7));

export function buildCpiResult(event: AnnouncementEvent, series: FredSeriesMap): ReleaseResult | null {
  const ref = expectedReferenceDate(event.date);
  if (!hasReference(series.CPIAUCSL, ref) || !hasReference(series.CPIAUCNS, ref)) return null;
  const head = changes(series.CPIAUCSL, series.CPIAUCNS, ref);
  const core = changes(series.CPILFESL, series.CPILFENS, ref);
  if (!head || !core) return null;
  const m = monthNumber(ref);
  const prevM = monthNumber(shiftMonths(ref, -1));
  return {
    eventId: event.id,
    kind: event.kind,
    headline: {
      ko: `미 CPI ${m}월 전년비 ${head.yoy.toFixed(1)}%, 전월비 ${signed(head.mom)}%`,
      en: `US CPI (${monthName(m)}) ${head.yoy.toFixed(1)}% y/y, ${signed(head.mom)}% m/m`,
    },
    detail: {
      ko: `근원 전년비 ${core.yoy.toFixed(1)}%·전월비 ${signed(core.mom)}% · ${prevM}월 전년비 ${head.yoyPrev.toFixed(1)}% · BLS 지수로 계산`,
      en: `Core ${core.yoy.toFixed(1)}% y/y, ${signed(core.mom)}% m/m · ${monthName(prevM)} ${head.yoyPrev.toFixed(1)}% y/y · computed from BLS index`,
    },
    source: "BLS via FRED",
    sourceUrl: "https://www.bls.gov/cpi/",
  };
}

export function buildPceResult(event: AnnouncementEvent, series: FredSeriesMap): ReleaseResult | null {
  const ref = expectedReferenceDate(event.date);
  if (!hasReference(series.PCEPI, ref) || !hasReference(series.PCEPILFE, ref)) return null;
  const head = changes(series.PCEPI, series.PCEPI, ref);
  const core = changes(series.PCEPILFE, series.PCEPILFE, ref);
  if (!head || !core) return null;
  const m = monthNumber(ref);
  const prevM = monthNumber(shiftMonths(ref, -1));
  return {
    eventId: event.id,
    kind: event.kind,
    headline: {
      ko: `미 PCE ${m}월 전년비 ${head.yoy.toFixed(1)}%, 전월비 ${signed(head.mom)}%`,
      en: `US PCE (${monthName(m)}) ${head.yoy.toFixed(1)}% y/y, ${signed(head.mom)}% m/m`,
    },
    detail: {
      ko: `근원 전년비 ${core.yoy.toFixed(1)}%·전월비 ${signed(core.mom)}% · ${prevM}월 전년비 ${head.yoyPrev.toFixed(1)}% · BEA 지수로 계산`,
      en: `Core ${core.yoy.toFixed(1)}% y/y, ${signed(core.mom)}% m/m · ${monthName(prevM)} ${head.yoyPrev.toFixed(1)}% y/y · computed from BEA index`,
    },
    source: "BEA via FRED",
    sourceUrl: "https://www.bea.gov/data/personal-consumption-expenditures-price-index",
  };
}

export function buildNfpResult(event: AnnouncementEvent, series: FredSeriesMap): ReleaseResult | null {
  const ref = expectedReferenceDate(event.date);
  if (!hasReference(series.PAYEMS, ref) || !hasReference(series.UNRATE, ref)) return null;
  const prevRef = shiftMonths(ref, -1);
  const jobs = valueOn(series.PAYEMS, ref);
  const jobsPrev = valueOn(series.PAYEMS, prevRef);
  const unemp = valueOn(series.UNRATE, ref);
  const unempPrev = valueOn(series.UNRATE, prevRef);
  if (jobs == null || jobsPrev == null || unemp == null || unempPrev == null) return null;
  const delta = Math.round(jobs - jobsPrev); // 천 명
  const people = `${delta > 0 ? "+" : delta < 0 ? "-" : ""}${Math.abs(delta * 1000).toLocaleString("en-US")}명`;
  const m = monthNumber(ref);
  return {
    eventId: event.id,
    kind: event.kind,
    headline: {
      ko: `미 비농업 고용 ${m}월 ${people}, 실업률 ${unemp.toFixed(1)}%`,
      en: `US payrolls (${monthName(m)}) ${delta > 0 ? "+" : delta < 0 ? "-" : ""}${Math.abs(delta)}K, unemployment ${unemp.toFixed(1)}%`,
    },
    detail: {
      ko: `직전 실업률 ${unempPrev.toFixed(1)}% · 증감은 수정된 직전 월 대비 · BLS`,
      en: `Prior unemployment ${unempPrev.toFixed(1)}% · change vs revised prior month · BLS`,
    },
    source: "BLS via FRED",
    sourceUrl: "https://www.bls.gov/news.release/empsit.nr0.htm",
  };
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function monthName(month: number): string {
  return MONTHS_EN[month - 1] ?? String(month);
}

/** 이 일정이 읽는 FRED 계열 — 없으면 FRED로 읽는 일정이 아니다 */
export function fredSeriesFor(kind: AnnouncementKind): readonly string[] | null {
  if (kind === "cpi") return CPI_SERIES;
  if (kind === "pce") return PCE_SERIES;
  if (kind === "nfp") return NFP_SERIES;
  return null;
}

export function buildFredResult(event: AnnouncementEvent, series: FredSeriesMap): ReleaseResult | null {
  if (event.kind === "cpi") return buildCpiResult(event, series);
  if (event.kind === "pce") return buildPceResult(event, series);
  if (event.kind === "nfp") return buildNfpResult(event, series);
  return null;
}

/** FRED를 읽을 때 앞쪽 몇 달부터 받을지 — 전년비에 14개월이 필요하다 */
export function fredStartDate(event: AnnouncementEvent): string {
  return shiftMonths(expectedReferenceDate(event.date), -15);
}
