import { significantTerms } from "@/lib/deepReport/cluster";
import type { IssueDef } from "./registry";

/**
 * 사안에 쌓인 자료 한 건(`issue_materials` 한 줄). 원문을 옮기지 않고 제목·링크·짧은 인용(또는 문서 요약)만 둔다.
 *  - official: 각국 정부·기구 공식 문서(성명·회담 요약·팩트시트·조약). 수집 원본은 180일 뒤 지워지지만 여기 남는다.
 *  - research: 연구기관 글. 인용은 피드가 준 요약의 문장 그대로다(`verifyQuote` 통과분만).
 */
export type IssueMaterialKind = "official" | "research";

export type IssueMaterial = {
  id: string;
  issueId: string;
  kind: IssueMaterialKind;
  /** 발행처 id(공식 문서는 issuer id, 연구기관은 피드 org id). 출처 수를 셀 때 쓴다 */
  sourceId: string;
  /** 화면에 쓰는 발행처 이름 */
  source: string;
  title: string;
  titleKo: string;
  url: string;
  /** 발행 시각(ISO). 모르면 빈 문자열 */
  publishedAt: string;
  /** 우리가 처음 모은 시각(ISO). 「지난번 이후」는 이 시각으로 가른다 */
  firstSeenAt: string;
  /** 짧은 인용 또는 문서 요약. 없으면 빈 문자열 */
  quote: string;
  /** 공식 문서 갈래(statement·treaty…). 연구기관 글은 빈 문자열 */
  docKind: string;
};

const DAY_MS = 86_400_000;

export function materialTime(row: Pick<IssueMaterial, "publishedAt" | "firstSeenAt">): number {
  const pub = Date.parse(row.publishedAt);
  if (Number.isFinite(pub)) return pub;
  const seen = Date.parse(row.firstSeenAt);
  return Number.isFinite(seen) ? seen : 0;
}

/** 최신 발행 순 */
export function sortTimeline<T extends Pick<IssueMaterial, "publishedAt" | "firstSeenAt">>(rows: readonly T[]): T[] {
  return rows.slice().sort((a, b) => materialTime(b) - materialTime(a));
}

/** 달(YYYY-MM)별로 나눈다. 최신 달이 먼저 */
export function groupByMonth<T extends Pick<IssueMaterial, "publishedAt" | "firstSeenAt">>(
  rows: readonly T[],
): Array<{ month: string; rows: T[] }> {
  const map = new Map<string, T[]>();
  for (const row of sortTimeline(rows)) {
    const t = materialTime(row);
    const month = t > 0 ? new Date(t).toISOString().slice(0, 7) : "unknown";
    const list = map.get(month) ?? [];
    list.push(row);
    map.set(month, list);
  }
  return [...map.entries()].map(([month, list]) => ({ month, rows: list }));
}

/** 이 시각 뒤에 새로 모인 자료(우리가 처음 본 시각 기준) */
export function newSince<T extends Pick<IssueMaterial, "firstSeenAt" | "publishedAt">>(rows: readonly T[], sinceIso: string): T[] {
  const since = Date.parse(sinceIso);
  if (!Number.isFinite(since)) return [];
  return sortTimeline(rows.filter((row) => Date.parse(row.firstSeenAt) > since));
}

export type IssueMomentum = {
  /** 최근 30일 / 그 전 30일 건수(발행일 기준) */
  recent: { official: number; research: number };
  prior: { official: number; research: number };
  /** 최근 30일에 자료를 낸 발행처 수 */
  recentSources: number;
  /** 최근 30일에 처음 나온 발행처(그 전 1년에는 이 사안 자료가 없던 곳) */
  newSources: string[];
  /** 최근 30일에 가장 많이 낸 발행처(많은 순, 최대 4) */
  topSources: Array<{ source: string; count: number }>;
};

/**
 * 「향후 파장」의 판단 재료. 예측이 아니라 쌓인 자료의 흐름을 센 숫자다.
 * 건수가 늘었다고 사안이 커졌다는 뜻은 아니다. 수집처가 늘거나 줄어도 숫자가 움직인다. 화면은 이 한계를 같이 적는다.
 */
export function issueMomentum(rows: readonly IssueMaterial[], now: number): IssueMomentum {
  const recent = { official: 0, research: 0 };
  const prior = { official: 0, research: 0 };
  const recentBy = new Map<string, { source: string; count: number }>();
  const earlier = new Set<string>();
  for (const row of rows) {
    const t = materialTime(row);
    const age = now - t;
    if (age < 0) continue;
    if (age <= 30 * DAY_MS) {
      recent[row.kind] += 1;
      const cur = recentBy.get(row.sourceId) ?? { source: row.source, count: 0 };
      cur.count += 1;
      recentBy.set(row.sourceId, cur);
    } else if (age <= 60 * DAY_MS) {
      prior[row.kind] += 1;
    }
    if (age > 30 * DAY_MS && age <= 365 * DAY_MS) earlier.add(row.sourceId);
  }
  const newSources = [...recentBy.entries()].filter(([id]) => !earlier.has(id)).map(([, v]) => v.source);
  const topSources = [...recentBy.values()].sort((a, b) => b.count - a.count || a.source.localeCompare(b.source)).slice(0, 4);
  return { recent, prior, recentSources: recentBy.size, newSources: earlier.size > 0 ? newSources : [], topSources };
}

/* ── 새 갈래 후보 ─────────────────────────────────────────── */

export type EmergingThread = {
  /** 왜 묶였나 — 최근에 새로 나온 낱말(많이 나온 순) */
  terms: string[];
  /** 이 낱말이 나온 최근 자료(최신순) */
  materials: IssueMaterial[];
  /** 서로 다른 발행처 수 */
  sourceCount: number;
};

export type EmergingResult =
  | { state: "ok"; threads: EmergingThread[] }
  /** 비교할 이전 자료가 적어 무엇이 "새로" 나왔는지 가를 수 없다 */
  | { state: "thin"; baseline: number; threads: [] };

const RECENT_DAYS = 30;
const BASELINE_DAYS = 180;
/** 이전 자료가 이만큼은 있어야 "전에 없던 말"을 가를 수 있다 */
export const MIN_BASELINE = 20;
/** 후보가 되려면 서로 다른 발행처가 이만큼 그 말을 써야 한다 — 한 곳의 글만으로는 올리지 않는다 */
export const MIN_THREAD_SOURCES = 2;
const MAX_THREADS = 3;

const EXTRA_STOP = new Set(
  "government ministry minister president statement press release secretary foreign affairs defense defence security military forces force national international state states country countries region regional global world policy official officials people support meeting meetings talks visit report reports analysis commentary latest news update issue issues situation development developments relations cooperation partner partners agreement week month december january february march april june july august september october november".split(" "),
);

function termsOf(row: IssueMaterial): Set<string> {
  return significantTerms({ title: row.title, excerpt: row.quote });
}

/**
 * 사안 안에서 최근 30일에 새로 생긴 갈래 후보. 사람이 확인하기 전까지는 「후보」다.
 *
 *  - 최근 30일 자료에 나오고, 그 전 180일 자료에는 한 번 이하로 나온 낱말만 본다.
 *  - 그 낱말을 쓴 발행처가 서로 다른 곳 두 곳 이상이어야 한다(한 기관 글 여러 편은 한 곳으로 센다).
 *  - 사안을 고르는 표지(우크라이나·이란…) 자체와 흔한 행정 낱말은 뺀다.
 *  - 같은 자료에 함께 나오는 낱말은 한 후보로 묶는다(자료가 절반 이상 겹치면 같은 갈래).
 *  - 이전 자료가 20건이 안 되면 무엇이 새로 나왔는지 가를 수 없으니 후보를 내지 않는다.
 */
export function emergingThreads(issue: Pick<IssueDef, "terms" | "support">, rows: readonly IssueMaterial[], now: number): EmergingResult {
  const recent: IssueMaterial[] = [];
  const baseline: IssueMaterial[] = [];
  for (const row of rows) {
    const age = now - materialTime(row);
    if (age < 0) continue;
    if (age <= RECENT_DAYS * DAY_MS) recent.push(row);
    else if (age <= (RECENT_DAYS + BASELINE_DAYS) * DAY_MS) baseline.push(row);
  }
  if (baseline.length < MIN_BASELINE) return { state: "thin", baseline: baseline.length, threads: [] };

  const baseCount = new Map<string, number>();
  for (const row of baseline) for (const t of termsOf(row)) baseCount.set(t, (baseCount.get(t) ?? 0) + 1);

  const markers = [...issue.terms, ...(issue.support ?? [])];
  const byTerm = new Map<string, { rows: IssueMaterial[]; sources: Set<string> }>();
  for (const row of recent) {
    for (const t of termsOf(row)) {
      if (EXTRA_STOP.has(t) || (baseCount.get(t) ?? 0) > 1) continue;
      if (markers.some((re) => re.test(t))) continue;
      const cur = byTerm.get(t) ?? { rows: [], sources: new Set<string>() };
      cur.rows.push(row);
      cur.sources.add(row.sourceId);
      byTerm.set(t, cur);
    }
  }

  const candidates = [...byTerm.entries()]
    .filter(([, v]) => v.sources.size >= MIN_THREAD_SOURCES)
    .sort((a, b) => b[1].sources.size - a[1].sources.size || b[1].rows.length - a[1].rows.length || a[0].localeCompare(b[0]));

  const threads: EmergingThread[] = [];
  const used = new Set<string>();
  for (const [seed, seedRow] of candidates) {
    if (used.has(seed)) continue;
    used.add(seed);
    const seedIds = new Set(seedRow.rows.map((r) => r.id));
    const terms = [seed];
    const members = new Map(seedRow.rows.map((r) => [r.id, r]));
    for (const [term, v] of candidates) {
      if (used.has(term) || terms.length >= 3) continue;
      const shared = v.rows.filter((r) => seedIds.has(r.id)).length;
      if (shared / Math.min(v.rows.length, seedIds.size) >= 0.5) {
        used.add(term);
        terms.push(term);
        for (const r of v.rows) members.set(r.id, r);
      }
    }
    const materials = sortTimeline([...members.values()]);
    threads.push({ terms, materials, sourceCount: new Set(materials.map((m) => m.sourceId)).size });
    if (threads.length >= MAX_THREADS) break;
  }
  return { state: "ok", threads };
}
