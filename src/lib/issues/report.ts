import { emergingThreads, groupByMonth, issueMomentum, newSince, sortTimeline, type EmergingResult, type IssueMaterial, type IssueMomentum } from "./materials";
import { threadsOf } from "./match";
import type { IssueDef } from "./registry";

/** `/api/issues` 목록의 한 줄 */
export type IssueSummaryRow = {
  id: string;
  total: number;
  newestPublishedAt?: string | null;
  newestSeenAt?: string | null;
  oldestPublishedAt?: string | null;
};

/** 다른 사안과 같은 자료를 나눠 가진 정도(최근 90일) — 「사안끼리 얽힘」 */
export type IssueLink = {
  issueId: string;
  /** 두 사안에 함께 걸린 자료 수 */
  shared: number;
  /** 예시 자료(최신순, 최대 3) */
  examples: Array<Pick<IssueMaterial, "title" | "titleKo" | "url" | "source" | "sourceId" | "kind" | "publishedAt">>;
};

export type IssueReport = {
  id: string;
  /** 타임라인(최신 발행 순, 최대 300) */
  timeline: Array<IssueMaterial & { threadIds: string[] }>;
  /** 달별 건수(발행 달 기준, 최신 달 먼저) */
  months: Array<{ month: string; official: number; research: number }>;
  /** since 뒤에 새로 모인 자료. since가 없으면 최근 7일 */
  fresh: { since: string; rows: IssueMaterial[] };
  /** since 뒤에 사람이 올린 갈래 */
  freshThreads: string[];
  momentum: IssueMomentum;
  emerging: EmergingResult;
  links: IssueLink[];
  /** 최근 90일 이 사안 자료 수(얽힘 비율의 분모) */
  recent90: number;
  total: number;
};

const TIMELINE_MAX = 300;
const DAY_MS = 86_400_000;

export function buildIssueReport(input: {
  issue: IssueDef;
  rows: readonly IssueMaterial[];
  months: ReadonlyArray<{ month: string; kind: string; count: number }>;
  since: string;
  now: number;
  links?: IssueLink[];
}): IssueReport {
  const { issue, rows, now } = input;
  const sorted = sortTimeline(rows);
  const timeline = sorted.slice(0, TIMELINE_MAX).map((row) => ({
    ...row,
    threadIds: threadsOf(issue, { title: row.title, summary: row.quote }).map((t) => t.id),
  }));

  const monthMap = new Map<string, { month: string; official: number; research: number }>();
  for (const m of input.months) {
    const cur = monthMap.get(m.month) ?? { month: m.month, official: 0, research: 0 };
    if (m.kind === "official") cur.official += m.count;
    else cur.research += m.count;
    monthMap.set(m.month, cur);
  }
  const months = [...monthMap.values()].sort((a, b) => b.month.localeCompare(a.month));

  const sinceOk = Number.isFinite(Date.parse(input.since));
  const since = sinceOk ? new Date(Date.parse(input.since)).toISOString() : new Date(now - 7 * DAY_MS).toISOString();
  const fresh = newSince(rows, since).slice(0, 40);
  const freshThreads = (issue.threads ?? [])
    .filter((t) => Date.parse(`${t.addedOn}T00:00:00Z`) > Date.parse(since))
    .map((t) => t.id);

  const recent90 = rows.filter((row) => now - Date.parse(row.publishedAt || row.firstSeenAt) <= 90 * DAY_MS).length;
  const total = months.reduce((sum, m) => sum + m.official + m.research, 0);

  return {
    id: issue.id,
    timeline,
    months,
    fresh: { since, rows: fresh },
    freshThreads,
    momentum: issueMomentum(rows, now),
    emerging: emergingThreads(issue, rows, now),
    links: input.links ?? [],
    recent90,
    total: Math.max(total, rows.length),
  };
}

/** 같은 URL이 여러 사안에 걸린 줄들에서 「사안끼리 얽힘」을 만든다 */
export function buildIssueLinks(
  selfId: string,
  rows: ReadonlyArray<Pick<IssueMaterial, "issueId" | "title" | "titleKo" | "url" | "source" | "sourceId" | "kind" | "publishedAt">>,
): IssueLink[] {
  const map = new Map<string, IssueLink>();
  const seen = new Set<string>();
  const sorted = rows.slice().sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
  for (const row of sorted) {
    if (row.issueId === selfId) continue;
    const key = `${row.issueId}|${row.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const cur = map.get(row.issueId) ?? { issueId: row.issueId, shared: 0, examples: [] };
    cur.shared += 1;
    if (cur.examples.length < 3) {
      cur.examples.push({ title: row.title, titleKo: row.titleKo, url: row.url, source: row.source, sourceId: row.sourceId, kind: row.kind, publishedAt: row.publishedAt });
    }
    map.set(row.issueId, cur);
  }
  return [...map.values()].sort((a, b) => b.shared - a.shared);
}

export { groupByMonth };
