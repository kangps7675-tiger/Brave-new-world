/**
 * 글로벌 주요 증시 정규장 개장·마감 감지기.
 *
 * 미국(NYSE·NASDAQ), 한국(KRX), 일본(TSE), 영국(LSE), 독일(Xetra), 홍콩(HKEX)의
 * 정규장 개장·마감 시각을 시장 현지 시간대 기준으로 판별한다. 서머타임은 IANA 시간대
 * (`America/New_York` 등)로 자동 반영되므로 따로 오프셋 표를 두지 않는다.
 *
 * 규칙
 *  - 개장·마감 시각이 지난 뒤 5분 안에 들어오면 «직후 창»으로 본다(0초 이상 300초 미만).
 *  - 시장 현지 날짜가 주말이면 발동하지 않는다.
 *  - 기본 휴장일은 시장별 고정 공휴일과 미국·영국의 n번째 요일 공휴일, 부활절 기반 휴장만 거른다.
 *    음력 연휴(한국 설·추석, 홍콩 음력설), 일본 대체휴일, 임시 휴장, 조기 마감은 넣지 않았다.
 *    이 목록에 없는 휴장일에는 알림이 한 번 울릴 수 있다.
 *  - 같은 시장·같은 이벤트는 시장 현지 날짜마다 한 번만 발동한다. 발동 기록은
 *    `localStorage`(`cv-market-session-alert-shown-v1`)에 남겨 새로고침해도 다시 울리지 않게 한다.
 *
 * 이 모듈은 네트워크·React를 모른다. 실제 전달(데스크톱 황금 Flash / 모바일 푸시·기록)은
 * `marketSessionDelivery.ts`, 화면 감시자는 `MarketSessionFlashWatcher.tsx`가 맡는다.
 */

import type { FlashAlertInput, MarketSessionFlashInfo } from "@/lib/flashAlert";

export type MarketSessionMarketId = "us" | "kr" | "jp" | "uk" | "de" | "hk";
export type MarketSessionEventKind = "market-open" | "market-close";

export type MarketSessionDefinition = {
  id: MarketSessionMarketId;
  marketKo: string;
  marketEn: string;
  venueKo: string;
  venueEn: string;
  /** IANA 시간대 — 서머타임 자동 반영 */
  timeZone: string;
  /** 시간대 약어를 고정 표기할 시장(ET·KST·JST·HKT). 없으면 Intl에서 읽는다 */
  fixedZoneLabel?: string;
  /** 영국·독일은 en-GB가 BST/CEST/CET를 정확히 준다 */
  zoneLocale: "en-US" | "en-GB";
  open: { hour: number; minute: number };
  close: { hour: number; minute: number };
};

/** 개장·마감 직후 이 창 안에서만 발동한다 — 5분 */
export const MARKET_SESSION_WINDOW_MS = 5 * 60_000;
/** 감시자 확인 주기 — 5분 창 안에서 최소 서른 번 확인한다 */
export const MARKET_SESSION_CHECK_MS = 10_000;
export const MARKET_SESSION_MEMORY_KEY = "cv-market-session-alert-shown-v1";
export const MARKET_SESSION_MEMORY_MAX = 120;
/** 기억은 이틀만 남긴다 — 하루 한 번 중복 차단에만 쓰고 오래 쌓지 않는다 */
export const MARKET_SESSION_MEMORY_TTL_MS = 48 * 3_600_000;

export const MARKET_SESSION_MARKETS: readonly MarketSessionMarketId[] = ["us", "kr", "jp", "uk", "de", "hk"];

export const MARKET_SESSION_DEFINITIONS: readonly MarketSessionDefinition[] = [
  {
    id: "us",
    marketKo: "미국 증시",
    marketEn: "US market",
    venueKo: "뉴욕증권거래소(NYSE)·나스닥(NASDAQ)",
    venueEn: "NYSE · NASDAQ",
    timeZone: "America/New_York",
    fixedZoneLabel: "ET",
    zoneLocale: "en-US",
    open: { hour: 9, minute: 30 },
    close: { hour: 16, minute: 0 },
  },
  {
    id: "kr",
    marketKo: "한국 증시",
    marketEn: "Korean market",
    venueKo: "한국거래소(KRX) 유가증권·코스닥",
    venueEn: "KRX KOSPI · KOSDAQ",
    timeZone: "Asia/Seoul",
    fixedZoneLabel: "KST",
    zoneLocale: "en-US",
    open: { hour: 9, minute: 0 },
    close: { hour: 15, minute: 30 },
  },
  {
    id: "jp",
    marketKo: "일본 증시",
    marketEn: "Japanese market",
    venueKo: "도쿄증권거래소(TSE)",
    venueEn: "Tokyo Stock Exchange",
    timeZone: "Asia/Tokyo",
    fixedZoneLabel: "JST",
    zoneLocale: "en-US",
    open: { hour: 9, minute: 0 },
    close: { hour: 15, minute: 30 },
  },
  {
    id: "uk",
    marketKo: "영국 증시",
    marketEn: "UK market",
    venueKo: "런던증권거래소(LSE)",
    venueEn: "London Stock Exchange",
    timeZone: "Europe/London",
    zoneLocale: "en-GB",
    open: { hour: 8, minute: 0 },
    close: { hour: 16, minute: 30 },
  },
  {
    id: "de",
    marketKo: "독일 증시",
    marketEn: "German market",
    venueKo: "프랑크푸르트증권거래소(Xetra)",
    venueEn: "Xetra · Frankfurt",
    timeZone: "Europe/Berlin",
    zoneLocale: "en-GB",
    open: { hour: 9, minute: 0 },
    close: { hour: 17, minute: 30 },
  },
  {
    id: "hk",
    marketKo: "홍콩 증시",
    marketEn: "Hong Kong market",
    venueKo: "홍콩거래소(HKEX)",
    venueEn: "Hong Kong Exchange",
    timeZone: "Asia/Hong_Kong",
    fixedZoneLabel: "HKT",
    zoneLocale: "en-US",
    open: { hour: 9, minute: 30 },
    close: { hour: 16, minute: 0 },
  },
];

const DEF_BY_ID = new Map(MARKET_SESSION_DEFINITIONS.map((def) => [def.id, def]));

export function marketSessionDefinition(id: MarketSessionMarketId): MarketSessionDefinition | null {
  return DEF_BY_ID.get(id) ?? null;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0=일요일 … 6=토요일 */
  weekday: number;
  zoneName: string;
};

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatterFor(locale: string, timeZone: string): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}`;
  const cached = FORMATTERS.get(key);
  if (cached) return cached;
  const fmt = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  });
  FORMATTERS.set(key, fmt);
  return fmt;
}

/** epoch ms를 시장 현지 벽시계 조각으로 읽는다 */
export function zonedClockParts(ms: number, timeZone: string, locale: "en-US" | "en-GB" = "en-US"): ZonedParts {
  const out: ZonedParts = {
    year: 1970,
    month: 1,
    day: 1,
    hour: 0,
    minute: 0,
    second: 0,
    weekday: 4,
    zoneName: "",
  };
  for (const part of formatterFor(locale, timeZone).formatToParts(new Date(ms))) {
    switch (part.type) {
      case "year":
        out.year = Number(part.value);
        break;
      case "month":
        out.month = Number(part.value);
        break;
      case "day":
        out.day = Number(part.value);
        break;
      case "hour":
        out.hour = Number(part.value) % 24;
        break;
      case "minute":
        out.minute = Number(part.value);
        break;
      case "second":
        out.second = Number(part.value);
        break;
      case "weekday":
        out.weekday = WEEKDAY_INDEX[part.value] ?? 0;
        break;
      case "timeZoneName":
        out.zoneName = part.value;
        break;
      default:
        break;
    }
  }
  return out;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 시장 현지 날짜 YYYY-MM-DD — 하루 한 번 중복 차단 키에 쓴다 */
export function marketSessionDayKey(parts: Pick<ZonedParts, "year" | "month" | "day">): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/**
 * 시장 현지 벽시계 시각 → epoch ms.
 * 오프셋을 두 번 맞춰 서머타임 경계에서도 시장 개장 시각(8~9시)을 정확히 집는다.
 */
export function zonedWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const first = zonedClockParts(guess, timeZone);
  const offset = Date.UTC(first.year, first.month - 1, first.day, first.hour, first.minute, first.second) - guess;
  let result = guess - offset;
  const second = zonedClockParts(result, timeZone);
  const offset2 =
    Date.UTC(second.year, second.month - 1, second.day, second.hour, second.minute, second.second) - result;
  if (offset2 !== offset) result = guess - offset2;
  return result;
}

/* ───────────── 기본 휴장일 ───────────── */

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** 그 달 n번째 요일(0=일 … 6=토)의 일(1~31) */
function nthWeekdayDay(year: number, month: number, weekday: number, n: number): number {
  const firstWeekday = utcDate(year, month, 1).getUTCDay();
  const offset = (weekday - firstWeekday + 7) % 7;
  return 1 + offset + (n - 1) * 7;
}

/** 그 달 마지막 요일의 일 */
function lastWeekdayDay(year: number, month: number, weekday: number): number {
  const lastDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastWeekday = utcDate(year, month, lastDate).getUTCDay();
  return lastDate - ((lastWeekday - weekday + 7) % 7);
}

/** 부활절 일요일(그레고리력) — Meeus/Jones/Butcher 알고리즘 */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/** 부활절로부터 offset일 떨어진 날(월, 일) */
function easterOffset(year: number, offsetDays: number): { month: number; day: number } {
  const e = easterSunday(year);
  const d = new Date(Date.UTC(year, e.month - 1, e.day + offsetDays));
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

type MonthDay = readonly [month: number, day: number];

function hasMonthDay(list: readonly MonthDay[], month: number, day: number): boolean {
  return list.some(([m, d]) => m === month && d === day);
}

/** 시장별 기본 휴장일 — 고정 날짜와 규칙 공휴일만. 음력·대체휴일·임시휴장은 넣지 않았다 */
export function isMarketHoliday(market: MarketSessionMarketId, year: number, month: number, day: number): boolean {
  switch (market) {
    case "us": {
      const fixed: MonthDay[] = [
        [1, 1],
        [6, 19],
        [7, 4],
        [12, 25],
      ];
      if (hasMonthDay(fixed, month, day)) return true;
      if (month === 1 && day === nthWeekdayDay(year, 1, 1, 3)) return true; // MLK Day
      if (month === 2 && day === nthWeekdayDay(year, 2, 1, 3)) return true; // Presidents Day
      if (month === 5 && day === lastWeekdayDay(year, 5, 1)) return true; // Memorial Day
      if (month === 9 && day === nthWeekdayDay(year, 9, 1, 1)) return true; // Labor Day
      if (month === 11 && day === nthWeekdayDay(year, 11, 4, 4)) return true; // Thanksgiving
      const goodFriday = easterOffset(year, -2);
      return month === goodFriday.month && day === goodFriday.day;
    }
    case "kr": {
      const fixed: MonthDay[] = [
        [1, 1],
        [3, 1],
        [5, 1],
        [5, 5],
        [6, 6],
        [8, 15],
        [10, 3],
        [10, 9],
        [12, 25],
        [12, 31],
      ];
      return hasMonthDay(fixed, month, day);
    }
    case "jp": {
      const fixed: MonthDay[] = [
        [1, 1],
        [1, 2],
        [1, 3],
        [2, 11],
        [2, 23],
        [3, 20], // 춘분의 날(연도에 따라 20~21일)
        [4, 29],
        [5, 3],
        [5, 4],
        [5, 5],
        [8, 11],
        [9, 23], // 추분의 날(연도에 따라 22~23일)
        [11, 3],
        [11, 23],
        [12, 31],
      ];
      if (hasMonthDay(fixed, month, day)) return true;
      if (month === 1 && day === nthWeekdayDay(year, 1, 1, 2)) return true; // 성인의 날
      if (month === 7 && day === nthWeekdayDay(year, 7, 1, 3)) return true; // 바다의 날
      if (month === 9 && day === nthWeekdayDay(year, 9, 1, 3)) return true; // 경로의 날
      if (month === 10 && day === nthWeekdayDay(year, 10, 1, 2)) return true; // 스포츠의 날
      return false;
    }
    case "uk": {
      const fixed: MonthDay[] = [
        [1, 1],
        [12, 25],
        [12, 26],
      ];
      if (hasMonthDay(fixed, month, day)) return true;
      if (month === 5 && day === nthWeekdayDay(year, 5, 1, 1)) return true; // Early May bank holiday
      if (month === 5 && day === lastWeekdayDay(year, 5, 1)) return true; // Spring bank holiday
      if (month === 8 && day === lastWeekdayDay(year, 8, 1)) return true; // Summer bank holiday
      const goodFriday = easterOffset(year, -2);
      const easterMonday = easterOffset(year, 1);
      if (month === goodFriday.month && day === goodFriday.day) return true;
      return month === easterMonday.month && day === easterMonday.day;
    }
    case "de": {
      const fixed: MonthDay[] = [
        [1, 1],
        [5, 1],
        [10, 3],
        [12, 24],
        [12, 25],
        [12, 26],
        [12, 31],
      ];
      if (hasMonthDay(fixed, month, day)) return true;
      const goodFriday = easterOffset(year, -2);
      const easterMonday = easterOffset(year, 1);
      const ascension = easterOffset(year, 39);
      const whitMonday = easterOffset(year, 50);
      return (
        (month === goodFriday.month && day === goodFriday.day) ||
        (month === easterMonday.month && day === easterMonday.day) ||
        (month === ascension.month && day === ascension.day) ||
        (month === whitMonday.month && day === whitMonday.day)
      );
    }
    case "hk": {
      const fixed: MonthDay[] = [
        [1, 1],
        [5, 1],
        [7, 1],
        [10, 1],
        [12, 25],
        [12, 26],
      ];
      if (hasMonthDay(fixed, month, day)) return true;
      const goodFriday = easterOffset(year, -2);
      const easterMonday = easterOffset(year, 1);
      if (month === goodFriday.month && day === goodFriday.day) return true;
      return month === easterMonday.month && day === easterMonday.day;
    }
  }
}

/* ───────────── 발동 판별 ───────────── */

export type MarketSessionAlertEvent = {
  /** `${market}:${event}:${dayKey}` — 하루 한 번 중복 차단 키 */
  id: string;
  market: MarketSessionMarketId;
  event: MarketSessionEventKind;
  /** 시장 현지 날짜 YYYY-MM-DD */
  dayKey: string;
  /** 정해진 개장·마감 시각(epoch ms) */
  eventAt: number;
  /** 현지 시각 + 시간대 약어 — "09:30 ET" */
  localTime: string;
  /** 개장·마감이 지난 뒤 흐른 초(0 이상 299 이하) */
  secondsSinceEvent: number;
  marketKo: string;
  marketEn: string;
  venueKo: string;
  venueEn: string;
  headlineKo: string;
  headlineEn: string;
  detailKo: string;
  detailEn: string;
};

function zoneLabel(def: MarketSessionDefinition, nowMs: number): string {
  if (def.fixedZoneLabel) return def.fixedZoneLabel;
  const parts = zonedClockParts(nowMs, def.timeZone, def.zoneLocale);
  if (parts.zoneName) return parts.zoneName;
  return def.id === "uk" ? "UK" : def.id === "de" ? "CET" : "";
}

function clockLabel(def: MarketSessionDefinition, event: MarketSessionEventKind, nowMs: number): string {
  const t = event === "market-open" ? def.open : def.close;
  return `${pad2(t.hour)}:${pad2(t.minute)} ${zoneLabel(def, nowMs)}`.trim();
}

export function marketSessionEventId(
  market: MarketSessionMarketId,
  event: MarketSessionEventKind,
  dayKey: string,
): string {
  return `${market}:${event}:${dayKey}`;
}

function buildEvent(
  def: MarketSessionDefinition,
  event: MarketSessionEventKind,
  parts: ZonedParts,
  nowMs: number,
  secondsSinceEvent: number,
): MarketSessionAlertEvent {
  const t = event === "market-open" ? def.open : def.close;
  const dayKey = marketSessionDayKey(parts);
  const eventAt = zonedWallTimeToUtcMs(parts.year, parts.month, parts.day, t.hour, t.minute, def.timeZone);
  const localTime = clockLabel(def, event, nowMs);
  const open = event === "market-open";
  const headlineKo = `${def.marketKo} ${open ? "장 시작" : "장 마감"} · ${localTime}`;
  const headlineEn = `${def.marketEn} ${open ? "open" : "close"} · ${localTime}`;
  const detailKo = `${def.venueKo} ${open ? "정규장 개장" : "정규장 마감"}`;
  const detailEn = `${def.venueEn} regular session ${open ? "opens" : "closes"}`;
  return {
    id: marketSessionEventId(def.id, event, dayKey),
    market: def.id,
    event,
    dayKey,
    eventAt,
    localTime,
    secondsSinceEvent,
    marketKo: def.marketKo,
    marketEn: def.marketEn,
    venueKo: def.venueKo,
    venueEn: def.venueEn,
    headlineKo,
    headlineEn,
    detailKo,
    detailEn,
  };
}

/**
 * 지금(now) 개장·마감 직후 5분 창 안에 있고 아직 발동하지 않은 이벤트를 돌려준다.
 * `fired`에는 이미 발동한 이벤트 id(`marketSessionEventId`)를 넣는다.
 */
export function detectDueMarketSessionEvents(
  now: number = Date.now(),
  fired: Iterable<string> = [],
): MarketSessionAlertEvent[] {
  if (!Number.isFinite(now)) return [];
  const firedSet = new Set(fired);
  const out: MarketSessionAlertEvent[] = [];
  for (const def of MARKET_SESSION_DEFINITIONS) {
    const parts = zonedClockParts(now, def.timeZone);
    if (parts.weekday === 0 || parts.weekday === 6) continue;
    if (isMarketHoliday(def.id, parts.year, parts.month, parts.day)) continue;
    const secondsOfDay = parts.hour * 3600 + parts.minute * 60 + parts.second;
    const dayKey = marketSessionDayKey(parts);
    const events: readonly MarketSessionEventKind[] = ["market-open", "market-close"];
    for (const event of events) {
      const t = event === "market-open" ? def.open : def.close;
      const deltaSec = secondsOfDay - (t.hour * 3600 + t.minute * 60);
      if (deltaSec < 0 || deltaSec >= MARKET_SESSION_WINDOW_MS / 1000) continue;
      const id = marketSessionEventId(def.id, event, dayKey);
      if (firedSet.has(id)) continue;
      out.push(buildEvent(def, event, parts, now, deltaSec));
    }
  }
  return out;
}

/** 이 시장·이벤트가 하루 중 이미 발동했는지 — 시장 현지 날짜 기준 */
export function hasFiredMarketSession(
  market: MarketSessionMarketId,
  event: MarketSessionEventKind,
  now: number,
  memory: readonly MarketSessionMemoryEntry[],
): boolean {
  const def = DEF_BY_ID.get(market);
  if (!def) return false;
  const dayKey = marketSessionDayKey(zonedClockParts(now, def.timeZone));
  const id = marketSessionEventId(market, event, dayKey);
  return memory.some((entry) => entry.key === id);
}

export type MarketSessionFlashInfoInput = MarketSessionFlashInfo;

/** 데스크톱 FlashAlertOverlay에 넣을 입력 — kind `market_session`, 톤은 gold */
export function buildMarketSessionFlashInput(event: MarketSessionAlertEvent): FlashAlertInput {
  return {
    kind: "market_session",
    title: event.headlineKo,
    text: `${event.detailKo}\n${event.detailEn}`,
    source: "CrossCheckGlobe · Market hours",
    category: null,
    market: null,
    macro: null,
    marketSurge: null,
    physicalAnomaly: null,
    lat: null,
    lng: null,
    marketSession: {
      market: event.market,
      event: event.event,
      dayKey: event.dayKey,
      localTime: event.localTime,
      headlineKo: event.headlineKo,
      headlineEn: event.headlineEn,
      detailKo: event.detailKo,
      detailEn: event.detailEn,
    },
  };
}

/* ───────────── 하루 한 번 기억 ───────────── */

export type MarketSessionMemoryEntry = {
  key: string;
  at: number;
  market: MarketSessionMarketId;
  event: MarketSessionEventKind;
  dayKey: string;
};

function storageAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** 저장소에서 발동 기록을 읽는다 — 이틀 넘은 기록과 깨진 값은 버린다 */
export function loadMarketSessionMemory(now: number = Date.now()): MarketSessionMemoryEntry[] {
  if (!storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(MARKET_SESSION_MEMORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const out: MarketSessionMemoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Partial<MarketSessionMemoryEntry>;
      if (typeof rec.key !== "string" || typeof rec.at !== "number" || !Number.isFinite(rec.at)) continue;
      if (now - rec.at > MARKET_SESSION_MEMORY_TTL_MS || rec.at - now > 60_000) continue;
      const [market, event] = rec.key.split(":");
      const dayKey = rec.key.split(":")[2] ?? "";
      out.push({
        key: rec.key,
        at: rec.at,
        market: (rec.market ?? (market as MarketSessionMarketId)) as MarketSessionMarketId,
        event: (rec.event ?? (event as MarketSessionEventKind)) as MarketSessionEventKind,
        dayKey: rec.dayKey ?? dayKey,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveMarketSessionMemory(
  entries: readonly MarketSessionMemoryEntry[],
  now: number = Date.now(),
): void {
  if (!storageAvailable()) return;
  try {
    const fresh = entries
      .filter((entry) => now - entry.at <= MARKET_SESSION_MEMORY_TTL_MS && entry.at - now <= 60_000)
      .slice(-MARKET_SESSION_MEMORY_MAX);
    window.localStorage.setItem(MARKET_SESSION_MEMORY_KEY, JSON.stringify(fresh));
  } catch {
    // 저장이 안 되면 이번 탭에서만 한 번 울린다
  }
}

/** 발동 기록에 이 이벤트를 더한다 — 같은 키는 다시 넣지 않는다 */
export function rememberMarketSession(
  entries: readonly MarketSessionMemoryEntry[],
  event: MarketSessionAlertEvent,
  now: number = Date.now(),
): MarketSessionMemoryEntry[] {
  if (entries.some((entry) => entry.key === event.id)) return [...entries];
  const next: MarketSessionMemoryEntry[] = [
    ...entries,
    { key: event.id, at: now, market: event.market, event: event.event, dayKey: event.dayKey },
  ];
  return next.filter((entry) => now - entry.at <= MARKET_SESSION_MEMORY_TTL_MS).slice(-MARKET_SESSION_MEMORY_MAX);
}

/** 테스트 전용 — 저장된 기록을 지운다 */
export function resetMarketSessionMemory(): void {
  if (!storageAvailable()) return;
  try {
    window.localStorage.removeItem(MARKET_SESSION_MEMORY_KEY);
  } catch {
    // ignore
  }
}
