/**
 * 모바일 알림 기록 — 증시 장 시작·마감 알림을 앱 안 「알림 목록」에 남긴다.
 *
 * 모바일에서는 Flash 팝업을 띄우지 않는다. 권한이 있으면 브라우저/PWA 알림을 띄우고,
 * 권한이 없거나 앱에서 Web Notification을 못 쓰면 이 기록만 남는다. 새로고침해도 남도록
 * `localStorage`(`cv-market-session-inbox-v1`)에 최근 40건을 둔다.
 */

import type { MarketSessionAlertEvent, MarketSessionEventKind, MarketSessionMarketId } from "@/lib/marketSessionAlert";

export const MARKET_SESSION_INBOX_KEY = "cv-market-session-inbox-v1";
export const MARKET_SESSION_INBOX_MAX = 40;

export type MarketSessionInboxItem = {
  id: string;
  market: MarketSessionMarketId;
  event: MarketSessionEventKind;
  dayKey: string;
  /** 앱이 알림을 받은 시각(epoch ms) */
  at: number;
  /** 정해진 개장·마감 시각(epoch ms) */
  eventAt: number;
  localTime: string;
  headlineKo: string;
  headlineEn: string;
  detailKo: string;
  detailEn: string;
  /** push = 시스템 알림도 띄웠다, inbox = 권한이 없어 목록에만 남겼다 */
  delivery: "push" | "inbox";
};

export const EMPTY_MARKET_SESSION_INBOX: readonly MarketSessionInboxItem[] = [];

let items: MarketSessionInboxItem[] = EMPTY_MARKET_SESSION_INBOX as MarketSessionInboxItem[];
let hydrated = false;
const listeners = new Set<() => void>();

function hasWindow(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isItem(value: unknown): value is MarketSessionInboxItem {
  if (!value || typeof value !== "object") return false;
  const rec = value as Partial<MarketSessionInboxItem>;
  return (
    typeof rec.id === "string" &&
    typeof rec.at === "number" &&
    Number.isFinite(rec.at) &&
    typeof rec.headlineKo === "string" &&
    (rec.event === "market-open" || rec.event === "market-close")
  );
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  if (!hasWindow()) return;
  try {
    const raw = window.localStorage.getItem(MARKET_SESSION_INBOX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return;
    items = parsed.filter(isItem).slice(0, MARKET_SESSION_INBOX_MAX);
  } catch {
    items = [];
  }
}

function persist(): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(MARKET_SESSION_INBOX_KEY, JSON.stringify(items.slice(0, MARKET_SESSION_INBOX_MAX)));
  } catch {
    // 저장이 안 되면 이번 탭에서만 보인다
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * 알림 하나를 목록 맨 위에 남긴다.
 * 같은 이벤트 id가 이미 있으면 다시 넣지 않고, 알림을 띄운 쪽이면 delivery만 올린다.
 */
export function recordMarketSessionInbox(
  event: MarketSessionAlertEvent,
  delivery: "push" | "inbox",
  now: number = Date.now(),
): void {
  hydrate();
  const existing = items.findIndex((item) => item.id === event.id);
  const item: MarketSessionInboxItem = {
    id: event.id,
    market: event.market,
    event: event.event,
    dayKey: event.dayKey,
    at: existing >= 0 ? items[existing]!.at : now,
    eventAt: event.eventAt,
    localTime: event.localTime,
    headlineKo: event.headlineKo,
    headlineEn: event.headlineEn,
    detailKo: event.detailKo,
    detailEn: event.detailEn,
    delivery: delivery === "push" || (existing >= 0 && items[existing]!.delivery === "push") ? "push" : "inbox",
  };
  if (existing >= 0) {
    if (items[existing]!.delivery === item.delivery) return;
    const next = items.slice();
    next[existing] = item;
    items = next;
  } else {
    items = [item, ...items].slice(0, MARKET_SESSION_INBOX_MAX);
  }
  persist();
  emit();
}

export function getMarketSessionInbox(): readonly MarketSessionInboxItem[] {
  hydrate();
  return items;
}

export function subscribeMarketSessionInbox(listener: () => void): () => void {
  hydrate();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 — 목록과 저장소를 비운다 */
export function resetMarketSessionInbox(): void {
  items = [];
  hydrated = true;
  if (hasWindow()) {
    try {
      window.localStorage.removeItem(MARKET_SESSION_INBOX_KEY);
    } catch {
      // ignore
    }
  }
  emit();
}
