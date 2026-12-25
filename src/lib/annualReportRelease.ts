/**
 * 새 연례·월간 보고서 노트가 나오면 한 번만 자동으로 연다.
 * 발행일이 최근 `RELEASE_WINDOW_DAYS`일 안이고 이 브라우저가 아직 연 적 없는 보고서만 대상이다.
 * 창을 열 때 바로 「본 것」으로 적으므로 닫지 않고 새로고침해도 다시 뜨지 않는다.
 */
import type { AnnualReport } from "@/data/annualReports/types";

export const RELEASE_WINDOW_DAYS = 45;
export const ANNUAL_REPORT_SEEN_KEY = "cv-annual-report-seen-v1";

export type SeenStorage = Pick<Storage, "getItem" | "setItem">;

const DAY_MS = 24 * 60 * 60 * 1000;

function safeStorage(): SeenStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readSeenReportIds(storage: SeenStorage | null = safeStorage()): string[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(ANNUAL_REPORT_SEEN_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markReportSeen(id: string, storage: SeenStorage | null = safeStorage()): void {
  if (!storage) return;
  try {
    const ids = new Set(readSeenReportIds(storage));
    ids.add(id);
    storage.setItem(ANNUAL_REPORT_SEEN_KEY, JSON.stringify([...ids].slice(-50)));
  } catch {
    /* 저장이 막힌 브라우저는 세션 안에서만 한 번 뜬다 */
  }
}

/** 발행일이 `now` 이전이고 창 안인 보고서를 가장 새 것부터. 미래 날짜와 읽을 수 없는 날짜는 뺀다 */
export function freshReports(
  reports: readonly AnnualReport[],
  now: number,
  windowDays: number = RELEASE_WINDOW_DAYS,
): AnnualReport[] {
  return reports
    .map((r) => ({ r, at: Date.parse(`${r.publishedOn}T00:00:00Z`) }))
    .filter(({ at }) => Number.isFinite(at) && at <= now && now - at <= windowDays * DAY_MS)
    .sort((a, b) => b.at - a.at)
    .map(({ r }) => r);
}

/** 지금 열 보고서 하나. 없으면 null. 한 번에 하나만 열고, 나머지는 다음 접속에 이어진다 */
export function pickReleaseToOpen(
  reports: readonly AnnualReport[],
  now: number,
  seen: readonly string[],
): AnnualReport | null {
  const done = new Set(seen);
  return freshReports(reports, now).find((r) => !done.has(r.id)) ?? null;
}
