/**
 * 트레이더 「내 포지션 워치리스트」 — 관심 화약고·티커·예측시장을 핀 고정해 두고
 * 웹을 켜자마자 0~5초 안에 숫자 색깔로 훑게 하는 작은 저장소다.
 *
 * 로그인 없는 베타라 서버에 계정을 만들지 않는다. 핀 목록은 이 기기의 localStorage에만
 * 저장하고, 버전이 붙은 키로 읽는다. 깨진 값·중복·상한 초과분은 읽을 때 버리고,
 * SSR(window 없음)에서는 빈 목록으로 답한다. 네트워크·React 없이 순수 함수만 둔다.
 *
 * 칩 숫자와 1-클릭 드릴다운의 판정은 `traderWatchlistModel.ts`가 맡는다.
 */

export type TraderPinKind = "flashpoint" | "ticker" | "polymarket" | "kalshi";

export type TraderWatchPin = {
  kind: TraderPinKind;
  /** 화약고 id(fp-cuba-caribbean) · 티커 심볼(CL=F) · Polymarket id · Kalshi ticker */
  id: string;
  /** 화면에 보여 줄 이름 — 자료를 못 받았을 때도 이 이름으로 핀을 찾는다 */
  label?: string;
  addedAt: number;
};

export type TraderWatchStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/** 버전이 붙은 저장 키 — 모양이 바뀌면 버전을 올린다 */
export const TRADER_WATCHLIST_KEY = "straitdesk-trader-watchlist-v1";

/** 합산 핀 상한 — 한 줄 스트립이 길어지지 않게 10개로 묶는다 */
export const MAX_TRADER_WATCH_PINS = 10;

const PIN_KINDS: readonly TraderPinKind[] = ["flashpoint", "ticker", "polymarket", "kalshi"];

function isPinKind(value: unknown): value is TraderPinKind {
  return typeof value === "string" && (PIN_KINDS as readonly string[]).includes(value);
}

function defaultStorage(): TraderWatchStorage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 핀 하나를 가리키는 키 — 종류가 다르면 같은 id라도 다른 핀이다 */
export function traderWatchPinKey(kind: TraderPinKind, id: string): string {
  return `${kind}:${id}`;
}

function sanitizePin(value: unknown): TraderWatchPin | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Partial<TraderWatchPin>;
  if (!isPinKind(row.kind)) return null;
  if (typeof row.id !== "string") return null;
  const id = row.id.trim();
  if (!id) return null;
  const label = typeof row.label === "string" ? row.label.trim().slice(0, 160) : "";
  const addedAt = Number(row.addedAt);
  return {
    kind: row.kind,
    id,
    ...(label ? { label } : {}),
    addedAt: Number.isFinite(addedAt) ? addedAt : 0,
  };
}

/** 저장된 JSON 문자열 읽기 — 깨진 값·중복·상한 초과분은 버린다 */
export function parseTraderWatchlist(raw: string | null | undefined): TraderWatchPin[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const out: TraderWatchPin[] = [];
  for (const item of parsed) {
    const pin = sanitizePin(item);
    if (!pin) continue;
    const key = traderWatchPinKey(pin.kind, pin.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pin);
    if (out.length >= MAX_TRADER_WATCH_PINS) break;
  }
  return out;
}

/** 이 기기에 저장된 핀 목록. SSR이거나 저장소가 막혀 있으면 빈 목록이다 */
export function readTraderWatchlist(
  storage: TraderWatchStorage | null = defaultStorage(),
): TraderWatchPin[] {
  if (!storage) return [];
  try {
    return parseTraderWatchlist(storage.getItem(TRADER_WATCHLIST_KEY));
  } catch {
    return [];
  }
}

/** 상한과 중복을 정리한 뒤 저장한다. 저장소가 막혀 있어도 화면은 계속 쓴다 */
export function writeTraderWatchlist(
  pins: readonly TraderWatchPin[],
  storage: TraderWatchStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  const seen = new Set<string>();
  const clean: TraderWatchPin[] = [];
  for (const item of pins) {
    const pin = sanitizePin(item);
    if (!pin) continue;
    const key = traderWatchPinKey(pin.kind, pin.id);
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(pin);
    if (clean.length >= MAX_TRADER_WATCH_PINS) break;
  }
  try {
    storage.setItem(TRADER_WATCHLIST_KEY, JSON.stringify(clean));
  } catch {
    // 저장 공간이 꽉 차도 화면은 계속 쓴다
  }
}

export function isTraderWatchPinned(
  pins: readonly TraderWatchPin[],
  kind: TraderPinKind,
  id: string,
): boolean {
  const key = traderWatchPinKey(kind, id);
  return pins.some((pin) => traderWatchPinKey(pin.kind, pin.id) === key);
}

export function isTraderWatchlistFull(pins: readonly TraderWatchPin[]): boolean {
  return pins.length >= MAX_TRADER_WATCH_PINS;
}

/**
 * 핀 추가·해제 한 번. 이미 있으면 빼고, 없으면 상한 안에서 더한다.
 * 상한을 넘겨 더하려 하면 원래 목록을 그대로 돌려준다(참조가 같다).
 */
export function toggleTraderWatchPin(
  pins: readonly TraderWatchPin[],
  input: { kind: TraderPinKind; id: string; label?: string },
  now: number = Date.now(),
): TraderWatchPin[] {
  const id = input.id.trim();
  if (!id) return pins as TraderWatchPin[];
  const key = traderWatchPinKey(input.kind, id);
  if (pins.some((pin) => traderWatchPinKey(pin.kind, pin.id) === key)) {
    return pins.filter((pin) => traderWatchPinKey(pin.kind, pin.id) !== key);
  }
  if (pins.length >= MAX_TRADER_WATCH_PINS) return pins as TraderWatchPin[];
  const label = typeof input.label === "string" ? input.label.trim().slice(0, 160) : "";
  const pin: TraderWatchPin = {
    kind: input.kind,
    id,
    ...(label ? { label } : {}),
    addedAt: Number.isFinite(now) ? now : Date.now(),
  };
  return [...pins, pin];
}

/** 핀 해제 — 목록에 없으면 그대로 돌려준다 */
export function removeTraderWatchPin(
  pins: readonly TraderWatchPin[],
  kind: TraderPinKind,
  id: string,
): TraderWatchPin[] {
  const key = traderWatchPinKey(kind, id);
  const next = pins.filter((pin) => traderWatchPinKey(pin.kind, pin.id) !== key);
  return next.length === pins.length ? (pins as TraderWatchPin[]) : next;
}
