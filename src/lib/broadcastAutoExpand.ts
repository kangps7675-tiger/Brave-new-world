/**
 * 유튜브 방송 미니 플레이어 「자동 확대」 판정 — 2026-12-27 필성 지시.
 *
 *  - 일반 속보/FLASH 배너로는 절대 자동 확대하지 않는다.
 *  - 공식 정부·외교·국방·중앙은행·국제기구가 예고한 브리핑·발표 가운데
 *    ① 중요도가 높고(Tier-1 / high-impact) ② 지금이 실제 생중계·발표 시간 창 안이며
 *    ③ 방송이 켜져(재생 중) 있고 ④ 사용자가 이 일정에 대해 「축소」를 누른 적이 없을 때만 확대한다.
 *  - 특정 기관 이름(문자열)로 매칭하지 않는다 — `sourceType`·`category`·`importance`·시간 창이라는
 *    시스템 규칙만 본다. 자료는 검증된 공식 일정(`officialLiveBriefings`)만 쓴다(가짜 일정·추정 라이브 0).
 */

export type OfficialBroadcastSourceType =
  | "central_bank"
  | "government"
  | "diplomacy"
  | "defense"
  | "international_org";

export type OfficialBroadcastImportance = "tier1" | "high" | "low";

export type AutoExpandTarget = {
  id: string;
  /** 공식 기관 분류 — 중앙은행·정부·외교·국방·국제기구 */
  sourceType: OfficialBroadcastSourceType;
  /** 발표 종류 — 예: monetary_policy_briefing, official_live_stream, press_briefing */
  category: string;
  importance: OfficialBroadcastImportance;
  titleKo: string;
  titleEn: string;
};

export type OfficialBroadcastEvent = AutoExpandTarget & {
  /** 실제 생중계·발표 시간 창 (UTC epoch ms) — 공식 일정 원문에서 확인한 것만 */
  windowStartMs: number;
  windowEndMs: number;
  sourceUrl: string;
};

/** 지금 실제 LIVE로 확인된 공식 기관 방송 — 시간 창 대신 「지금 살아 있음」 자체가 창이다 */
export type LiveOfficialBroadcast = AutoExpandTarget;

/** 자동 확대를 허용하는 공식 출처 분류 */
export const AUTO_EXPAND_SOURCE_TYPES: readonly OfficialBroadcastSourceType[] = [
  "central_bank",
  "government",
  "diplomacy",
  "defense",
  "international_org",
];

/** 자동 확대를 허용하는 중요도 — Tier-1(최상위)·high-impact */
export const AUTO_EXPAND_IMPORTANCE: readonly OfficialBroadcastImportance[] = ["tier1", "high"];

const IMPORTANCE_RANK: Record<OfficialBroadcastImportance, number> = { tier1: 3, high: 2, low: 1 };

export type ShouldAutoExpandArgs = {
  /** 지금 시각 (UTC epoch ms) */
  nowMs: number;
  /** 방송이 켜져 재생 중인가 — 꺼져 있으면 절대 켜거나 키우지 않는다 */
  broadcastOn: boolean;
  /** 모바일 소리 차단 등 — true면 절대 확대(재생)하지 않는다 */
  blocked: boolean;
  /** 검증된 공식 일정 목록 (기본: officialLiveBriefings.OFFICIAL_LIVE_BRIEFINGS) */
  events?: readonly OfficialBroadcastEvent[];
  /** 지금 실제 LIVE로 확인된 공식 기관 방송(중앙은행 공식 라이브 채널 등) */
  liveBroadcasts?: readonly LiveOfficialBroadcast[];
  /** 사용자가 같은 일정에서 「축소」를 눌러 기억한 이벤트 id */
  suppressedEventId?: string | null;
};

function isEligible(target: AutoExpandTarget): boolean {
  return (
    AUTO_EXPAND_SOURCE_TYPES.includes(target.sourceType) &&
    AUTO_EXPAND_IMPORTANCE.includes(target.importance)
  );
}

/**
 * 지금 자동으로 확대해야 할 공식 일정·공식 라이브가 있으면 그 대상을, 없으면 null.
 * 일반 FLASH는 여기 들어오지 않는다 — 이 함수는 공식 일정 시간 창과 실제 LIVE 확인만 본다.
 */
export function shouldAutoExpandBroadcast({
  nowMs,
  broadcastOn,
  blocked,
  events = [],
  liveBroadcasts = [],
  suppressedEventId = null,
}: ShouldAutoExpandArgs): AutoExpandTarget | null {
  if (!broadcastOn || blocked) return null;
  if (!Number.isFinite(nowMs)) return null;
  type Candidate = { target: AutoExpandTarget; rank: number; start: number; live: boolean };
  const candidates: Candidate[] = [];
  for (const ev of events) {
    if (!isEligible(ev)) continue;
    if (!(ev.windowEndMs > ev.windowStartMs)) continue;
    if (nowMs < ev.windowStartMs || nowMs >= ev.windowEndMs) continue;
    candidates.push({ target: ev, rank: IMPORTANCE_RANK[ev.importance], start: ev.windowStartMs, live: false });
  }
  for (const live of liveBroadcasts) {
    if (!isEligible(live)) continue;
    candidates.push({ target: live, rank: IMPORTANCE_RANK[live.importance], start: nowMs, live: true });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (a.live !== b.live) return a.live ? -1 : 1;
    if (a.rank !== b.rank) return b.rank - a.rank;
    return b.start - a.start;
  });
  const top = candidates[0]!.target;
  if (suppressedEventId && top.id === suppressedEventId) return null;
  return top;
}

/** 날짜 문자열(YYYY-MM-DD)과 현지 벽시계 시:분 → 실제 UTC epoch ms (서머타임 자동 반영) */
export function zonedWallTimeToUtcMs(
  date: string,
  hour: number,
  minute: number,
  timeZone: string,
): number {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return Number.NaN;
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  const offset1 = tzOffsetMsAt(guess, timeZone);
  const first = guess - offset1;
  const offset2 = tzOffsetMsAt(first, timeZone);
  return guess - offset2;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function tzOffsetMsAt(utcMs: number, timeZone: string): number {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, fmt);
  }
  const parts = fmt.formatToParts(new Date(utcMs));
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asUtc = Date.UTC(pick("year"), pick("month") - 1, pick("day"), pick("hour") % 24, pick("minute"), pick("second"));
  return asUtc - utcMs;
}
