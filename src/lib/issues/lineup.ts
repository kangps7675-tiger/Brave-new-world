/**
 * 이번 달 장기 사안 목록 고르기.
 *
 * 목록 = 고정 자리 + 달마다 바뀌는 자리.
 *  - 고정 자리(`fixed`)는 연례 평가 보고서가 받쳐 주는 사안이다. 새 판이 나올 때 사람이 다시 맞춘다.
 *  - 바뀌는 자리(`rotating`개)는 지난달(기준 달) 서로 다른 연구기관이 가장 많이 다룬 후보로 채운다.
 *    세는 것은 「연구기관 글」의 발행처 수다. 위험도가 아니라 전문가의 관심도이고, 받는 피드 구성(북미 비중)에 따라 기운다.
 *
 * 기준 달 자료가 온전하지 않으면(수집이 그 달 1일 뒤에 시작됐으면) 바뀌는 자리는 `fallback` 순서로 채운다.
 * 기준 달 숫자는 이번 달 1일 전에 처음 본 자료만 센다 — 달 중간에 늦게 들어온 글로 목록이 흔들리지 않게.
 */

export type LineupCount = {
  issueId: string;
  /** 기준 달에 이 사안 글을 낸 서로 다른 연구기관 수 */
  sources: number;
  /** 기준 달 연구기관 글 수 */
  items: number;
  /** 기관 이름(화면 근거 표시용) */
  orgs: readonly string[];
};

export type LineupEntry = {
  id: string;
  slot: "fixed" | "rotating";
  /** 바뀌는 자리가 어떻게 채워졌나 — 순위(ranked)인지 자료 부족 대체(fallback)인지. 고정 자리는 null */
  how: "ranked" | "fallback" | null;
  sources: number;
  items: number;
  orgs: readonly string[];
};

export type Lineup = {
  /** 이 목록이 쓰이는 달(YYYY-MM) */
  month: string;
  /** 숫자를 센 달(YYYY-MM) */
  basisMonth: string;
  /** 기준 달 자료가 온전한가 */
  complete: boolean;
  entries: LineupEntry[];
};

/** 바뀌는 자리에 오르려면 지난달 이 수 이상의 기관이 다뤄야 한다 */
export const MIN_ROTATING_SOURCES = 2;

export function monthKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 7);
}

/** 이번 달 1일 00:00 UTC와 지난달 1일 00:00 UTC */
export function lineupWindow(now: number): { monthStart: string; basisStart: string; month: string; basisMonth: string } {
  const d = new Date(now);
  const monthStartMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const basisStartMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1);
  return {
    monthStart: new Date(monthStartMs).toISOString(),
    basisStart: new Date(basisStartMs).toISOString(),
    month: monthKey(monthStartMs),
    basisMonth: monthKey(basisStartMs),
  };
}

export function monthlyLineup(input: {
  now: number;
  candidates: readonly string[];
  fixed: readonly string[];
  rotating: number;
  /** 바뀌는 자리를 자료 부족일 때 채울 순서 */
  fallback: readonly string[];
  counts: readonly LineupCount[];
  /** 수집이 처음 돈 때(ISO). 없으면 자료 없음 */
  firstCollectAt: string | null;
}): Lineup {
  const win = lineupWindow(input.now);
  const complete = input.firstCollectAt !== null && input.firstCollectAt <= win.basisStart;
  const byId = new Map(input.counts.map((c) => [c.issueId, c]));
  const stat = (id: string) => {
    const c = byId.get(id);
    return { sources: c?.sources ?? 0, items: c?.items ?? 0, orgs: c?.orgs ?? [] };
  };

  const entries: LineupEntry[] = input.fixed.map((id) => ({ id, slot: "fixed", how: null, ...stat(id) }));
  const taken = new Set(input.fixed);
  const order = (id: string) => {
    const i = input.fallback.indexOf(id);
    return i < 0 ? input.fallback.length + input.candidates.indexOf(id) : i;
  };

  if (complete) {
    const ranked = input.candidates
      .filter((id) => !taken.has(id) && stat(id).sources >= MIN_ROTATING_SOURCES)
      .sort((a, b) => stat(b).sources - stat(a).sources || stat(b).items - stat(a).items || order(a) - order(b));
    for (const id of ranked) {
      if (entries.length >= input.fixed.length + input.rotating) break;
      entries.push({ id, slot: "rotating", how: "ranked", ...stat(id) });
      taken.add(id);
    }
  }
  for (const id of input.fallback) {
    if (entries.length >= input.fixed.length + input.rotating) break;
    if (taken.has(id) || !input.candidates.includes(id)) continue;
    entries.push({ id, slot: "rotating", how: "fallback", ...stat(id) });
    taken.add(id);
  }

  return { month: win.month, basisMonth: win.basisMonth, complete, entries };
}
