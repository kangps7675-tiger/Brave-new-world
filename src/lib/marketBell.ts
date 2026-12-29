/**
 * 글로벌 주요 거래소 정규장 시작·마감 벨 (2026-12-27 필성 지시).
 *
 * 「장시작하면 시작벨 울리지? 마감벨이랑」
 *
 *  - 대상: NYSE·NASDAQ(America/New_York) · KRX(Asia/Seoul) · 도쿄 TSE(Asia/Tokyo, 2024-11-05부터 15:30 마감) ·
 *    런던 LSE(Europe/London). 서머타임·표준시는 IANA 시간대와 Intl.DateTimeFormat으로 계산한다
 *    (UTC 오프셋 하드코딩 없음).
 *  - 주말(토·일)에는 울리지 않는다. 정각 ±60초 창 안에서만 잡고, 같은 날 같은 이벤트는 한 번만 울린다
 *    (`localStorage`/`sessionStorage` 기억, 이틀 지나면 버림).
 *  - 소리는 Web Audio로 그 자리에서 합성한다(`playMarketBell`) — mp3 파일·저작권 0원.
 *    개장은 맑고 경쾌한 3연타(약 1.24초), 마감은 깊고 안정적인 2연타(약 1.62초), 1.2~1.8초 안에 끝난다.
 *  - PC 전용. 모바일(`isMobileAudioBlocked` · compact 뷰포트)에서는 소리도 UI도 내지 않는다.
 *  - `prefers-reduced-motion: reduce` · AudioContext 잠김(자동재생 거부) · AudioContext 없음(SSR)이면
 *    예외 없이 조용히 건너뛴다.
 *
 * 방송과의 충돌 규칙(2026-12-27 필성 추가 지시 — 「영상 켰을때는 하지말고 껐을때만. 재생시 자동 알림벨
 * 재생중이더라도 꺼짐」)
 *  ① 방송이 재생 중(`liveTvActive === true`)일 때 정각이 되면 벨 소리는 내지 않고 토스트만 띄운다.
 *  ② 벨이 울리는 도중에 방송이 켜지면 `stopMarketBell()`이 실행 중인 오실레이터·게인 노드를 그 자리에서 끊는다.
 *  ③ 벨 소리는 방송이 꺼져 있을 때(`liveTvActive === false`)에만 낸다.
 *
 * 이 모듈은 React·네트워크를 모른다. 화면 감시는 `components/globe/traderWall/useMarketBell.ts`,
 * 토글·토스트는 `components/globe/traderWall/MarketBellSwitch.tsx`가 맡는다.
 */

import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import { isEntrySoundGraceActive } from "@/lib/entrySoundGrace";
import { readSoundEnabled } from "@/lib/soundPrefs";

export type MarketBellMarketId = "nyse" | "krx" | "tse" | "lse";
export type MarketBellEventKind = "open" | "close";

export type MarketBellMarket = {
  id: MarketBellMarketId;
  /** 토스트·단추에 쓰는 짧은 이름 — "NYSE" · "KRX" · "TSE" · "LSE" */
  badge: string;
  venueKo: string;
  venueEn: string;
  /** IANA 시간대 — 서머타임 자동 반영 */
  timeZone: string;
  open: { hour: number; minute: number };
  close: { hour: number; minute: number };
};

/** 정각 ±60초 창 — 이 안에서만 잡는다 */
export const MARKET_BELL_WINDOW_MS = 60_000;
/**
 * 정각 2초 전부터 울림 — 창(±60초) 안이어도 아직 정각보다 너무 이르면(예: 50초 전)
 * 이번 확인은 건너뛰고 다음 확인(10초 뒤)에 잡는다. 탭이 늦게 깨어난 경우(+60초 안)는 그 자리에서 울린다.
 */
export const MARKET_BELL_LEAD_MS = 2_000;
/** 감시 주기 — 120초 창 안에서 최소 12번 확인한다 */
export const MARKET_BELL_CHECK_MS = 10_000;
/** 토스트 배지가 머무는 시간 */
export const MARKET_BELL_TOAST_MS = 5_000;
export const MARKET_BELL_MEMORY_KEY = "cv-market-bell-fired-v1";
export const MARKET_BELL_PREF_KEY = "cv-market-bell-pref-v1";
/** 장 벨 선호 변경 알림 — 상단 「알림음」 알약과 3키 벨 토글이 서로 값을 따라가게 한다 */
export const CV_MARKET_BELL_PREF_EVENT = "cv-market-bell-pref";
export const MARKET_BELL_MEMORY_TTL_MS = 48 * 3_600_000;
export const MARKET_BELL_MEMORY_MAX = 120;
export const DEFAULT_MARKET_BELL_ENABLED = true;

export const MARKET_BELL_MARKETS: readonly MarketBellMarket[] = [
  {
    id: "nyse",
    badge: "NYSE",
    venueKo: "뉴욕증권거래소(NYSE)·나스닥",
    venueEn: "NYSE · NASDAQ",
    timeZone: "America/New_York",
    open: { hour: 9, minute: 30 },
    close: { hour: 16, minute: 0 },
  },
  {
    id: "krx",
    badge: "KRX",
    venueKo: "한국거래소(KRX)",
    venueEn: "Korea Exchange (KRX)",
    timeZone: "Asia/Seoul",
    open: { hour: 9, minute: 0 },
    close: { hour: 15, minute: 30 },
  },
  {
    id: "tse",
    badge: "TSE",
    venueKo: "도쿄증권거래소(TSE)",
    venueEn: "Tokyo Stock Exchange (TSE)",
    timeZone: "Asia/Tokyo",
    open: { hour: 9, minute: 0 },
    // 2024-11-05부터 정규장 마감이 15:00 → 15:30으로 연장됐다
    close: { hour: 15, minute: 30 },
  },
  {
    id: "lse",
    badge: "LSE",
    venueKo: "런던증권거래소(LSE)",
    venueEn: "London Stock Exchange (LSE)",
    timeZone: "Europe/London",
    open: { hour: 8, minute: 0 },
    close: { hour: 16, minute: 30 },
  },
];

/* ───────────── 시간대 계산 (Intl, 오프셋 하드코딩 없음) ───────────── */

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0=일요일 … 6=토요일 */
  weekday: number;
};

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = FORMATTERS.get(timeZone);
  if (cached) return cached;
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  FORMATTERS.set(timeZone, fmt);
  return fmt;
}

/** epoch ms를 그 시간대의 벽시계 조각으로 읽는다 */
export function zonedClockParts(ms: number, timeZone: string): ZonedParts {
  const out: ZonedParts = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, weekday: 4 };
  for (const part of formatterFor(timeZone).formatToParts(new Date(ms))) {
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
      default:
        break;
    }
  }
  return out;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 거래소 현지 날짜 YYYY-MM-DD — 하루 한 번 중복 차단 키에 쓴다 */
export function marketBellDayKey(parts: Pick<ZonedParts, "year" | "month" | "day">): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/**
 * 그 시간대의 벽시계 시각 → epoch ms. 오프셋을 두 번 맞춰 서머타임 경계에서도 정확하다.
 * (예: 2026-03-08 미국 서머타임 시작일에도 NYSE 09:30은 실제 13:30 UTC.)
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
  const offset2 = Date.UTC(second.year, second.month - 1, second.day, second.hour, second.minute, second.second) - result;
  if (offset2 !== offset) result = guess - offset2;
  return result;
}

/* ───────────── 이벤트 판정 ───────────── */

export type MarketBellEvent = {
  /** `${market}:${kind}:${dayKey}` — 하루 한 번 중복 차단 키 */
  id: string;
  market: MarketBellMarketId;
  kind: MarketBellEventKind;
  /** 거래소 현지 날짜 YYYY-MM-DD */
  dayKey: string;
  /** 정각(현지 개장·마감) epoch ms */
  eventAt: number;
  /** 정각을 지난 초 — 음수면 정각 전(최대 60초 전) */
  secondsFromEvent: number;
  badge: string;
  /** 짧은 토스트 문구 — "NYSE 개장" */
  labelKo: string;
  labelEn: string;
  venueKo: string;
  venueEn: string;
};

export function marketBellEventId(
  market: MarketBellMarketId,
  kind: MarketBellEventKind,
  dayKey: string,
): string {
  return `${market}:${kind}:${dayKey}`;
}

function buildEvent(
  market: MarketBellMarket,
  kind: MarketBellEventKind,
  dayKey: string,
  eventAt: number,
  nowMs: number,
): MarketBellEvent {
  const open = kind === "open";
  return {
    id: marketBellEventId(market.id, kind, dayKey),
    market: market.id,
    kind,
    dayKey,
    eventAt,
    secondsFromEvent: Math.round((nowMs - eventAt) / 100) / 10,
    badge: market.badge,
    labelKo: `${market.badge} ${open ? "개장" : "마감"}`,
    labelEn: `${market.badge} ${open ? "open" : "close"}`,
    venueKo: market.venueKo,
    venueEn: market.venueEn,
  };
}

/**
 * 지금(now)이 어느 거래소의 개장·마감 정각 ±60초 창 안이고 아직 울리지 않은 이벤트를 돌려준다.
 * 주말(거래소 현지 토·일)은 건너뛴다. `fired`에는 이미 울린 이벤트 id를 넣는다.
 */
export function detectDueMarketBell(
  nowMs: number = Date.now(),
  fired: Iterable<string> = [],
): MarketBellEvent[] {
  if (!Number.isFinite(nowMs)) return [];
  const firedSet = new Set(fired);
  const out: MarketBellEvent[] = [];
  for (const market of MARKET_BELL_MARKETS) {
    const parts = zonedClockParts(nowMs, market.timeZone);
    if (parts.weekday === 0 || parts.weekday === 6) continue;
    const dayKey = marketBellDayKey(parts);
    for (const kind of ["open", "close"] as const) {
      const t = kind === "open" ? market.open : market.close;
      const eventAt = zonedWallTimeToUtcMs(parts.year, parts.month, parts.day, t.hour, t.minute, market.timeZone);
      const deltaMs = nowMs - eventAt;
      if (deltaMs < -MARKET_BELL_WINDOW_MS || deltaMs > MARKET_BELL_WINDOW_MS) continue;
      const id = marketBellEventId(market.id, kind, dayKey);
      if (firedSet.has(id)) continue;
      out.push(buildEvent(market, kind, dayKey, eventAt, nowMs));
    }
  }
  return out;
}

/* ───────────── 하루 한 번 기억 (localStorage → sessionStorage) ───────────── */

export type MarketBellMemoryEntry = {
  key: string;
  at: number;
  market: MarketBellMarketId;
  kind: MarketBellEventKind;
  dayKey: string;
};

function bellStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    if (window.localStorage) return window.localStorage;
  } catch {
    /* 저장소 접근이 막힌 환경 */
  }
  try {
    if (window.sessionStorage) return window.sessionStorage;
  } catch {
    /* ignore */
  }
  return null;
}

function isValidEntry(entry: MarketBellMemoryEntry, now: number): boolean {
  return now - entry.at <= MARKET_BELL_MEMORY_TTL_MS && entry.at - now <= 60_000;
}

/** 저장소에서 발동 기록을 읽는다 — 이틀 넘은 기록과 깨진 값은 버린다 */
export function loadMarketBellMemory(now: number = Date.now()): MarketBellMemoryEntry[] {
  const storage = bellStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(MARKET_BELL_MEMORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const out: MarketBellMemoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Partial<MarketBellMemoryEntry>;
      if (typeof rec.key !== "string" || typeof rec.at !== "number" || !Number.isFinite(rec.at)) continue;
      const [market, kind] = rec.key.split(":");
      const dayKey = rec.key.split(":")[2] ?? "";
      const entry: MarketBellMemoryEntry = {
        key: rec.key,
        at: rec.at,
        market: (rec.market ?? (market as MarketBellMarketId)) as MarketBellMarketId,
        kind: (rec.kind ?? (kind as MarketBellEventKind)) as MarketBellEventKind,
        dayKey: rec.dayKey ?? dayKey,
      };
      if (!isValidEntry(entry, now)) continue;
      out.push(entry);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveMarketBellMemory(
  entries: readonly MarketBellMemoryEntry[],
  now: number = Date.now(),
): void {
  const storage = bellStorage();
  if (!storage) return;
  try {
    const fresh = entries.filter((entry) => isValidEntry(entry, now)).slice(-MARKET_BELL_MEMORY_MAX);
    storage.setItem(MARKET_BELL_MEMORY_KEY, JSON.stringify(fresh));
  } catch {
    /* 저장이 안 되면 이번 탭에서만 한 번 울린다 */
  }
}

/** 발동 기록에 이 이벤트를 더한다 — 같은 키는 다시 넣지 않는다 */
export function rememberMarketBell(
  entries: readonly MarketBellMemoryEntry[],
  event: Pick<MarketBellEvent, "id" | "market" | "kind" | "dayKey">,
  now: number = Date.now(),
): MarketBellMemoryEntry[] {
  if (entries.some((entry) => entry.key === event.id)) return [...entries];
  const next: MarketBellMemoryEntry[] = [
    ...entries,
    { key: event.id, at: now, market: event.market, kind: event.kind, dayKey: event.dayKey },
  ];
  return next.filter((entry) => isValidEntry(entry, now)).slice(-MARKET_BELL_MEMORY_MAX);
}

/** 테스트 전용 — 저장된 기록을 지운다 */
export function resetMarketBellMemory(): void {
  const storage = bellStorage();
  if (!storage) return;
  try {
    storage.removeItem(MARKET_BELL_MEMORY_KEY);
  } catch {
    /* ignore */
  }
}

/* ───────────── 벨 토글 선호 (기본 ON) ───────────── */

export type MarketBellPref = "on" | "off";

export function parseMarketBellPref(raw: string | null | undefined): MarketBellPref | null {
  if (raw === "on" || raw === "1") return "on";
  if (raw === "off" || raw === "0") return "off";
  return null;
}

/** 벨 토글 — 저장값이 없거나 깨졌으면 기본 ON */
export function readMarketBellEnabled(): boolean {
  const storage = bellStorage();
  if (!storage) return DEFAULT_MARKET_BELL_ENABLED;
  try {
    const pref = parseMarketBellPref(storage.getItem(MARKET_BELL_PREF_KEY));
    return pref == null ? DEFAULT_MARKET_BELL_ENABLED : pref === "on";
  } catch {
    return DEFAULT_MARKET_BELL_ENABLED;
  }
}

export function writeMarketBellEnabled(enabled: boolean): void {
  const storage = bellStorage();
  if (storage) {
    try {
      storage.setItem(MARKET_BELL_PREF_KEY, enabled ? "on" : "off");
    } catch {
      /* ignore */
    }
  }
  // 같은 탭의 다른 토글(상단 알림음 알약 ↔ 3키 벨 스위치)이 바로 값을 따라가게
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent(CV_MARKET_BELL_PREF_EVENT, { detail: { enabled } }),
      );
    }
  } catch {
    /* CustomEvent가 없는 환경 */
  }
}

/* ───────────── 방송 충돌 판정 (순수 함수) ───────────── */

export type MarketBellAction = "ring" | "toast-only" | "silent";

/**
 * 정각에 벨을 어떻게 할지 — 방송 재생 중이면 소리를 내지 않고 토스트만, 꺼져 있으면 벨을 울린다.
 * 모바일·벨 끔이면 아무것도 하지 않고, 모션 줄이기면 소리만 건너뛴다.
 */
export function decideMarketBellAction(args: {
  /** 유튜브 방송이 재생 중인가 (방송 스위치 ON) */
  liveTvActive: boolean;
  /** 벨 토글 선호 (기본 ON) */
  bellEnabled: boolean;
  /** 모바일 소리 차단 · compact 뷰포트 */
  mobileBlocked: boolean;
  /** prefers-reduced-motion: reduce */
  reducedMotion?: boolean;
  /** 첫 진입 30초 사운드 유예 — 토스트만 띄우고 소리는 내지 않는다 */
  soundGraceActive?: boolean;
}): MarketBellAction {
  if (args.mobileBlocked || !args.bellEnabled) return "silent";
  if (args.liveTvActive) return "toast-only"; // 방송 재생 중 — 소리는 스킵, 토스트만
  // 첫 진입 30초 유예 — 토스트(시각)만 띄우고 소리는 스킵. 이벤트는 발동 기록에 남겨 유예 뒤 몰아 울리지 않는다
  if (args.soundGraceActive) return "toast-only";
  if (args.reducedMotion) return "toast-only"; // 모션 줄이기 — 조용히 스킵
  return "ring"; // 방송이 꺼져 있을 때만 소리를 낸다
}

export type MarketBellTickHandled = { event: MarketBellEvent; action: MarketBellAction };

export type MarketBellTickResult = {
  /** 이번 확인에서 잡힌 이벤트와 판정 */
  handled: MarketBellTickHandled[];
  /** 화면에 띄울 토스트 — 방송 재생 중이면 토스트만(소리 0), 벨 끔이면 빈 배열 */
  toastEvents: MarketBellEvent[];
  /** 실제로 벨 소리를 걸었나 */
  played: boolean;
};

/**
 * 감시 한 번 — 잡힌 이벤트마다 판정하고, 방송이 꺼져 있을 때만 벨을 울린다(한 확인에 한 번).
 * 방송이 켜져 있으면 두 겹으로 막는다: `decideMarketBellAction`이 toast-only를 주고,
 * 여기서도 `liveTvActive`이면 `play`를 부르지 않는다.
 */
export function runMarketBellTick(args: {
  nowMs: number;
  fired: Iterable<string>;
  liveTvActive: boolean;
  bellEnabled: boolean;
  mobileBlocked: boolean;
  reducedMotion: boolean;
  /** 첫 진입 30초 사운드 유예 — 이벤트는 처리·기록하되 소리 없이 토스트만 */
  soundGraceActive?: boolean;
  /** 테스트 주입용 — 기본은 Web Audio 합성 `playMarketBell` */
  play?: (kind: MarketBellEventKind) => boolean;
}): MarketBellTickResult {
  const play = args.play ?? playMarketBell;
  const due = detectDueMarketBell(args.nowMs, args.fired);
  const handled: MarketBellTickHandled[] = [];
  const toastEvents: MarketBellEvent[] = [];
  let played = false;
  let rung = false;
  for (const event of due) {
    // 아직 정각보다 너무 이르면(±60초 창 안이라도) 다음 확인에 울린다 — 정각 전에 울리지 않게
    if (event.eventAt - args.nowMs > MARKET_BELL_LEAD_MS) continue;
    const action = decideMarketBellAction({
      liveTvActive: args.liveTvActive,
      bellEnabled: args.bellEnabled,
      mobileBlocked: args.mobileBlocked,
      reducedMotion: args.reducedMotion,
      soundGraceActive: args.soundGraceActive === true,
    });
    handled.push({ event, action });
    if (action === "silent") continue;
    toastEvents.push(event);
    if (action === "ring" && !rung && !args.liveTvActive) {
      rung = true;
      played = play(event.kind) || played;
    }
  }
  return { handled, toastEvents, played };
}

/* ───────────── Web Audio 황동 벨 (mp3 0원) ───────────── */

export type MarketBellNote = {
  /** Hz */
  freq: number;
  /** 소리 시작까지의 지연 (ms) */
  atMs: number;
  durationMs: number;
  /** 음 하나의 상대 크기 (0~1) */
  gain: number;
  type?: OscillatorType;
};

type Strike = { atMs: number; durationMs: number; gain: number };
type BellPartial = { ratio: number; gain: number; decay?: number };

/** 개장 3연타 전체 길이 — 1.2~1.8초 안 */
export const MARKET_BELL_OPEN_MS = 1_240;
/** 마감 2연타 전체 길이 — 1.2~1.8초 안 */
export const MARKET_BELL_CLOSE_MS = 1_620;

/** 개장 — 맑고 경쾌한 배음(높은 기본음 + 빠르게 사그라드는 이음) */
const OPEN_PRIME_HZ = 1046.5; // C6
const OPEN_PARTIALS: readonly BellPartial[] = [
  { ratio: 0.5, gain: 0.22, decay: 1 },
  { ratio: 1, gain: 1, decay: 1 },
  { ratio: 2.0, gain: 0.42, decay: 0.78 },
  { ratio: 2.76, gain: 0.24, decay: 0.58 },
  { ratio: 4.07, gain: 0.13, decay: 0.4 },
  { ratio: 5.4, gain: 0.07, decay: 0.3 },
];

/** 마감 — 깊고 안정적인 낮은 기본음 + 길게 남는 배음 */
const CLOSE_PRIME_HZ = 523.25; // C5
const CLOSE_PARTIALS: readonly BellPartial[] = [
  { ratio: 0.5, gain: 0.4, decay: 1 },
  { ratio: 1, gain: 1, decay: 1 },
  { ratio: 1.19, gain: 0.3, decay: 0.82 },
  { ratio: 1.5, gain: 0.24, decay: 0.72 },
  { ratio: 2.0, gain: 0.34, decay: 0.56 },
  { ratio: 2.52, gain: 0.14, decay: 0.42 },
];

function buildStrikes(primeHz: number, strikes: readonly Strike[], partials: readonly BellPartial[]): MarketBellNote[] {
  const notes: MarketBellNote[] = [];
  for (const strike of strikes) {
    for (const partial of partials) {
      notes.push({
        freq: primeHz * partial.ratio,
        atMs: strike.atMs,
        durationMs: Math.round(strike.durationMs * (partial.decay ?? 1)),
        gain: strike.gain * partial.gain,
        type: "sine",
      });
    }
  }
  return notes;
}

/**
 * 벨 한 번의 음 목록 — 개장: 맑고 경쾌한 3연타 / 마감: 깊고 안정적인 2연타.
 * 각 타격은 황동 종의 비화성 배음(0.5·1·1.19·1.5·2·2.76·4.07배)을 겹쳐 종소리 결을 만든다.
 */
export function marketBellNotes(kind: MarketBellEventKind): MarketBellNote[] {
  if (kind === "open") {
    const gain = 0.1;
    return buildStrikes(
      OPEN_PRIME_HZ,
      [
        { atMs: 0, durationMs: 520, gain },
        { atMs: 300, durationMs: 520, gain: gain * 0.92 },
        { atMs: 600, durationMs: 640, gain },
      ],
      OPEN_PARTIALS,
    );
  }
  const gain = 0.14;
  return buildStrikes(
    CLOSE_PRIME_HZ,
    [
      { atMs: 0, durationMs: 1_000, gain },
      { atMs: 520, durationMs: 1_100, gain: gain * 0.95 },
    ],
    CLOSE_PARTIALS,
  );
}

/** 그 종류의 벨 전체 길이(ms) — 음 하나라도 더 길면 그 길이로 */
export function marketBellDurationMs(kind: MarketBellEventKind): number {
  let end = 0;
  for (const note of marketBellNotes(kind)) end = Math.max(end, note.atMs + note.durationMs);
  return end;
}

let bellContext: AudioContext | null = null;
let bellOscillators: OscillatorNode[] = [];
let bellGains: GainNode[] = [];
let bellPlaying = false;
let bellStopTimer: ReturnType<typeof setTimeout> | null = null;

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 모션 줄이기 설정 — true면 벨 소리를 조용히 건너뛴다 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** 지금 벨이 울리고 있나 — 테스트·충돌 확인용 */
export function isMarketBellPlaying(): boolean {
  return bellPlaying;
}

/**
 * 벨을 울린다. 개장 3연타 · 마감 2연타. 실제로 소리를 걸었으면 true.
 * 모바일·모션 줄이기·AudioContext 없음/잠김·자동재생 거부에서는 예외 없이 false로 조용히 건너뛴다.
 */
export function playMarketBell(kind: MarketBellEventKind): boolean {
  if (isMobileAudioBlocked()) return false;
  // 첫 진입 30초 유예 — 순간적으로 우는 벨도 이 문을 지난다
  if (isEntrySoundGraceActive()) return false;
  // 전체 소리(알림음)가 꺼져 있으면 장 벨도 울리지 않는다 — 상단 「알림음 OFF」 하나로 전부 침묵
  if (!readSoundEnabled()) return false;
  if (prefersReducedMotion()) return false;
  const Ctor = audioContextCtor();
  if (!Ctor) return false;
  try {
    bellContext = bellContext ?? new Ctor();
    const ctx = bellContext;
    if (ctx.state !== "running") {
      try {
        void ctx.resume().catch(() => undefined);
      } catch {
        /* resume이 없거나 거부되는 환경 */
      }
      return false;
    }
    // 앞서 울리던 벨이 남아 있으면 끊고 새로 건다
    stopMarketBell();

    const notes = marketBellNotes(kind);
    const origin = ctx.currentTime + 0.01;
    const oscillators: OscillatorNode[] = [];
    const gains: GainNode[] = [];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? "sine";
      osc.frequency.setValueAtTime(note.freq, origin);
      const start = origin + note.atMs / 1_000;
      const end = start + note.durationMs / 1_000;
      // 짧은 어택 뒤 지수 감쇠 — 황동 종이 «뎅» 하고 남다가 사그라드는 포락선
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(note.gain, 0.0002), start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
      oscillators.push(osc);
      gains.push(gain);
    }
    bellOscillators = oscillators;
    bellGains = gains;
    bellPlaying = true;
    const totalMs = marketBellDurationMs(kind);
    bellStopTimer = setTimeout(() => {
      bellPlaying = false;
      bellOscillators = [];
      bellGains = [];
      bellStopTimer = null;
    }, totalMs + 120);
    return true;
  } catch {
    stopMarketBell();
    return false;
  }
}

/**
 * 울리는 벨을 그 자리에서 끊는다 — 방송이 켜지는 순간(또는 벨 토글을 끄는 순간) 호출.
 * 실행 중인 오실레이터를 즉시 stop하고 게인 예약 값을 지운 뒤 노드를 분리한다.
 */
export function stopMarketBell(): boolean {
  if (bellStopTimer != null) {
    clearTimeout(bellStopTimer);
    bellStopTimer = null;
  }
  const hadVoices = bellOscillators.length > 0 || bellGains.length > 0 || bellPlaying;
  const ctx = bellContext;
  const now = ctx ? ctx.currentTime : 0;
  for (const osc of bellOscillators) {
    try {
      osc.stop(now);
    } catch {
      /* 이미 멈췄거나 시작 전 */
    }
    try {
      osc.disconnect();
    } catch {
      /* ignore */
    }
  }
  for (const gain of bellGains) {
    try {
      const param = gain.gain as AudioParam & { cancelScheduledValues?: (t: number) => void };
      if (typeof param.cancelScheduledValues === "function") param.cancelScheduledValues(now);
    } catch {
      /* ignore */
    }
    try {
      gain.disconnect();
    } catch {
      /* ignore */
    }
  }
  bellOscillators = [];
  bellGains = [];
  bellPlaying = false;
  return hadVoices;
}

/** 테스트·세션 초기화용 — 만들어 둔 AudioContext와 울림 상태를 비운다 */
export function resetMarketBellAudio(): void {
  stopMarketBell();
  bellContext = null;
}
