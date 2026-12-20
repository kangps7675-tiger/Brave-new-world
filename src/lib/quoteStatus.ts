/**
 * 시세가 지금 어느 장 상태인지 — 실시간 / 15분 지연 / 프리마켓 / 애프터마켓 / 휴장.
 *
 * 트레이더는 숫자만 보고「지금 이 값이 실시간인가, 지연된 값인가, 어제 종가인가」를
 * 구분할 수 없으면 오해한다. Yahoo Finance 무료 응답에는 이미 시장 상태가 들어 있다
 * (`marketState`·`exchangeDataDelayedBy`·`regularMarketTime`·`preMarketPrice`·`postMarketPrice`).
 * 추가 유료 API 없이 그 값만으로 장 상태를 가린다.
 *
 * 지키는 것
 *  - 응답에 없는 메타는 지어내지 않는다. 상태를 읽지 못하면 null을 돌려주고 배지를 그리지 않는다.
 *  - 선물(=F)·외환(=X)은 주말 전면 휴장(CLOSED) 때만 「휴장」이다. 그 밖에는 정규장 전후에도
 *    계속 거래되므로 거래 중(지연) 또는 실시간으로 적는다.
 *  - 크립토(-USD)는 24시간 거래라 실시간이다.
 *  - 상장 주식·ETF·지수만 `PRE`(프리마켓)·`POST`(애프터마켓)를 따로 적고, 그때는 Yahoo가 준
 *    프리·애프터마켓 가격·등락률을 우선 쓴다.
 *  - `CLOSED`일 때만 마지막 체결 기준 시각을 붙여 「휴장 · 12/19 06:00 KST」로 적는다.
 *  - 선물·외환은 응답이 `REGULAR`라도 CME 주말 휴장 시간이거나 마지막 체결이 3시간 넘게 묵었으면 휴장이다.
 *  - Databento 값은 일봉 종가라 「일봉 종가 · 12/18」로 적는다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import type { LabelLanguage } from "@/lib/layerPrefs";

export type QuoteStatusKind = "live" | "delayed" | "pre" | "post" | "closed" | "daily";

export type QuoteStatus = {
  kind: QuoteStatusKind;
  /** Yahoo `exchangeDataDelayedBy` — 지연 분. 모르면 null */
  delayMinutes: number | null;
  /** 마지막 체결 시각 ISO 8601. 모르면 null */
  asOf: string | null;
};

export type QuoteInstrumentClass = "crypto" | "fx" | "futures" | "listed";

export type QuoteStatusInput = {
  symbol: string;
  /** 값 출처. Yahoo가 아니면 장 상태 메타가 없다(FRED 관측치·Databento 일봉) */
  quoteSource?: "yahoo" | "databento" | "fred" | null;
  /** Yahoo marketState 원문 — REGULAR · PRE · PREPRE · POST · POSTPOST · CLOSED */
  marketState?: string | null;
  /** Yahoo exchangeDataDelayedBy(분) */
  exchangeDataDelayedBy?: number | null;
  /** 마지막 체결 시각 ISO 8601 */
  quoteTime?: string | null;
  /** 값의 기준일(YYYY-MM-DD) — Databento 일봉은 이것만 있다 */
  asOf?: string | null;
  /** 지금 시각(테스트용). 없으면 Date.now() */
  nowMs?: number;
};

/**
 * CME Globex 주말 휴장인가 — 금요일 17:00부터 일요일 17:00(미국 중부 시각)까지.
 *
 * 2026-12-20(일) 점검: 휴장 중인데 Yahoo가 HO·RB·ES 같은 선물을 `marketState: "REGULAR"`로 주어
 * 화면에 「10m 지연」이 떴다. 응답의 장 상태만 믿지 않고 거래소 시간표로 한 번 더 본다.
 * 외환(=X)도 같은 주말 창으로 본다(시드니 개장 전까지 거래가 거의 없다).
 */
export function isGlobexWeekendClosure(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(nowMs));
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? NaN);
  if (weekday === "Sat") return true;
  if (weekday === "Fri") return Number.isFinite(hour) && hour >= 17;
  if (weekday === "Sun") return Number.isFinite(hour) && hour < 17;
  return false;
}

/** 거래 중이라는데 마지막 체결이 이보다 오래면 휴장으로 본다(공휴일 휴장처럼 시간표에 없는 날) */
export const FUTURES_STALE_TRADE_MS = 3 * 60 * 60 * 1000;

function validDate(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value.trim())) return null;
  return value.trim().slice(0, 10);
}

/** Yahoo 무료 시세가 지연 값을 주지 않을 때 쓰는 기본값(분) */
export const DEFAULT_QUOTE_DELAY_MINUTES = 15;

const KNOWN_MARKET_STATES = new Set([
  "REGULAR",
  "PRE",
  "PREPRE",
  "POST",
  "POSTPOST",
  "CLOSED",
]);

/** Yahoo `marketState`를 대문자로 정리한다. 모르는 값은 null — 짐작하지 않는다. */
export function normalizeMarketState(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const state = value.trim().toUpperCase();
  return KNOWN_MARKET_STATES.has(state) ? state : null;
}

/** 심볼로 거래 시간대 갈래를 가른다 */
export function quoteInstrumentClass(symbol: string): QuoteInstrumentClass {
  const s = symbol.trim().toUpperCase();
  if (s.endsWith("-USD")) return "crypto";
  if (s.includes("=X")) return "fx";
  if (s.endsWith("=F")) return "futures";
  return "listed";
}

function delayValue(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

function validIso(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/**
 * 시세 항목의 메타로 장 상태를 가린다.
 * 상태를 읽을 수 없으면 null — 화면은 배지를 그리지 않는다.
 */
export function quoteStatusOf(input: QuoteStatusInput): QuoteStatus | null {
  // Databento는 CME 일봉 종가만 받는다 — 장중 값이 아니라고 밝힌다(예전엔 배지가 아예 없었다)
  if (input.quoteSource === "databento") {
    const day = validDate(input.asOf);
    return day ? { kind: "daily", delayMinutes: null, asOf: day } : null;
  }
  if (input.quoteSource && input.quoteSource !== "yahoo") return null;
  const state = normalizeMarketState(input.marketState);
  if (!state) return null;

  const cls = quoteInstrumentClass(input.symbol);
  const delay = delayValue(input.exchangeDataDelayedBy);
  const asOf = validIso(input.quoteTime);

  // 24시간 거래 — 크립토는 항상 실시간
  if (cls === "crypto") {
    return { kind: "live", delayMinutes: 0, asOf };
  }

  // 선물·외환 — 주말 전면 휴장 때만 멈춘다. 장전·장후에도 거래는 계속된다
  if (cls === "fx" || cls === "futures") {
    if (state === "CLOSED") return { kind: "closed", delayMinutes: delay, asOf };
    const nowMs = input.nowMs ?? Date.now();
    if (isGlobexWeekendClosure(nowMs)) return { kind: "closed", delayMinutes: delay, asOf };
    const tradeMs = asOf ? Date.parse(asOf) : NaN;
    if (Number.isFinite(tradeMs) && nowMs - tradeMs > FUTURES_STALE_TRADE_MS) {
      return { kind: "closed", delayMinutes: delay, asOf };
    }
    const minutes = delay ?? DEFAULT_QUOTE_DELAY_MINUTES;
    return { kind: minutes >= 1 ? "delayed" : "live", delayMinutes: minutes, asOf };
  }

  // 상장 주식·ETF·지수 — 프리·애프터마켓을 따로 가른다
  if (state === "PRE" || state === "PREPRE") {
    return { kind: "pre", delayMinutes: delay, asOf };
  }
  if (state === "POST" || state === "POSTPOST") {
    return { kind: "post", delayMinutes: delay, asOf };
  }
  if (state === "REGULAR") {
    const minutes = delay ?? DEFAULT_QUOTE_DELAY_MINUTES;
    return { kind: minutes >= 1 ? "delayed" : "live", delayMinutes: minutes, asOf };
  }
  return { kind: "closed", delayMinutes: delay, asOf };
}

/* ── 프리·애프터마켓 가격 고르기 ───────────────────────────── */

export type ExtendedSessionQuoteInput = {
  prePrice: number | null;
  preChangePercent: number | null;
  preTimeMs: number | null;
  postPrice: number | null;
  postChangePercent: number | null;
  postTimeMs: number | null;
  /** 전일 종가 — 등락률이 따로 없을 때 계산 기준 */
  previousClose: number | null;
};

export type ExtendedSessionQuotePick = {
  price: number;
  changePercent: number | null;
  timeMs: number | null;
};

/**
 * `PRE`·`POST`인 상장 종목이면 Yahoo가 준 프리·애프터마켓 가격을 고른다.
 * 값이 없으면 null — 부르는 쪽이 정규장 마지막 가격으로 돌아간다.
 */
export function pickExtendedSessionQuote(
  symbol: string,
  marketState: string | null | undefined,
  input: ExtendedSessionQuoteInput,
): ExtendedSessionQuotePick | null {
  if (quoteInstrumentClass(symbol) !== "listed") return null;
  const state = normalizeMarketState(marketState);
  const usePre = state === "PRE" || state === "PREPRE";
  const usePost = state === "POST" || state === "POSTPOST";
  if (!usePre && !usePost) return null;

  const price = usePre ? input.prePrice : input.postPrice;
  if (price == null || !Number.isFinite(price) || price <= 0) return null;

  const given = usePre ? input.preChangePercent : input.postChangePercent;
  const prev = input.previousClose;
  const changePercent =
    given != null && Number.isFinite(given)
      ? given
      : prev != null && Number.isFinite(prev) && prev !== 0
        ? ((price - prev) / prev) * 100
        : null;

  return { price, changePercent, timeMs: usePre ? input.preTimeMs : input.postTimeMs };
}

/* ── 배지 문구 ─────────────────────────────────────────────── */

/** 한국 시각(Asia/Seoul) `MM/DD HH:mm` — 서버·브라우저가 같은 글자를 쓰게 시간대를 못 박는다 */
export function formatQuoteStamp(iso: string | null | undefined): string | null {
  if (typeof iso !== "string" || !iso.trim()) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const month = pick("month");
  const day = pick("day");
  const hour = pick("hour");
  const minute = pick("minute");
  if (!month || !day || !hour || !minute) return null;
  return `${month}/${day} ${hour}:${minute}`;
}

/**
 * 컴팩트 배지 글자.
 *  - 실시간 / 15분 지연 / 프리마켓 / 애프터마켓 / 휴장 · 12/19 06:00 KST
 * compact면 휴장의 `KST`를 줄인다(좁은 줄용 — 기준 시각 글자는 그대로).
 */
export function quoteStatusLabel(
  status: QuoteStatus | null | undefined,
  lang: LabelLanguage,
  options?: { compact?: boolean },
): string | null {
  if (!status) return null;
  const en = lang === "en";
  switch (status.kind) {
    case "live":
      return en ? "live" : "실시간";
    case "delayed": {
      const minutes = status.delayMinutes ?? DEFAULT_QUOTE_DELAY_MINUTES;
      return en ? `${minutes}m delayed` : `${minutes}m 지연`;
    }
    case "pre":
      return en ? "pre-market" : "프리마켓";
    case "post":
      return en ? "after-market" : "애프터마켓";
    case "closed": {
      const stamp = formatQuoteStamp(status.asOf);
      if (!stamp) return en ? "closed" : "휴장";
      if (options?.compact) return en ? `closed · ${stamp}` : `휴장 · ${stamp}`;
      return en ? `closed · ${stamp} KST` : `휴장 · ${stamp} KST`;
    }
    case "daily": {
      const day = dayStamp(status.asOf);
      return en ? `daily close${day ? ` · ${day}` : ""}` : `일봉 종가${day ? ` · ${day}` : ""}`;
    }
  }
}

/** `2026-12-18` → `12/18` */
function dayStamp(value: string | null | undefined): string | null {
  const day = validDate(value);
  return day ? `${day.slice(5, 7)}/${day.slice(8, 10)}` : null;
}

/** 배지에 마우스를 올리면 보이는 설명 — 기준은 무엇인지 한 문장 */
export function quoteStatusTitle(
  status: QuoteStatus | null | undefined,
  lang: LabelLanguage,
): string | null {
  if (!status) return null;
  const en = lang === "en";
  switch (status.kind) {
    case "live":
      return en
        ? "Quote with no exchange delay reported"
        : "거래소 지연 없이 받은 시세";
    case "delayed": {
      const minutes = status.delayMinutes ?? DEFAULT_QUOTE_DELAY_MINUTES;
      return en
        ? `Yahoo Finance free quote, delayed about ${minutes} min`
        : `Yahoo Finance 무료 시세, 약 ${minutes}분 지연`;
    }
    case "pre":
      return en ? "Pre-market quote" : "프리마켓 호가 기준";
    case "post":
      return en ? "After-market quote" : "애프터마켓 호가 기준";
    case "closed": {
      const stamp = formatQuoteStamp(status.asOf);
      if (!stamp) return en ? "Market closed, last trade" : "휴장, 마지막 체결 기준";
      return en
        ? `Market closed, last trade ${stamp} KST`
        : `휴장, 마지막 체결 ${stamp} KST`;
    }
    case "daily": {
      const day = dayStamp(status.asOf);
      return en
        ? `CME daily bar close via Databento${day ? ` (${day})` : ""}, not an intraday quote`
        : `Databento로 받은 CME 일봉 종가${day ? `(${day})` : ""}, 장중 시세 아님`;
    }
  }
}
