/**
 * 단독·후속 보도의 선후 관측(Source Lineage) — 같은 사건 묶음 안 기사들을
 * **공개 발행 시각(publishedAt)** 만으로 정렬해 최초 관측과 뒤에 이어진 보도를 나란히 놓는다.
 *
 * 지키는 것:
 *  - 발행 시각이 없거나 숫자로 읽히지 않는 기사는 선후 판정에서 빼고 "시각 미확인"으로 따로 둔다.
 *  - "베꼈다"·"복붙"처럼 매체 사이의 작성 경로를 단정하는 문구를 만들지 않는다.
 *    같은 출처인지, 제목 낱말이 겹치는지, 같은 사건 묶음인지만 결정론적으로 적는다.
 *  - 같은 주소(정규화한 URL)는 한 번만 센다. 중복이 있으면 시각이 확인된 가장 이른 쪽을 남긴다.
 *  - 모든 정렬은 같은 입력이면 같은 결과를 내도록 시각 → 출처 → 제목 → 주소 순으로 고정한다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React 의존 없음).
 */

import { extractHostname } from "@/lib/news/mediaTiers";
import { mediaByHost } from "@/lib/news/mediaRegistry";

/** 계보 계산에 필요한 최소 기사 모양 — `RelatedArticle`과 호환된다 */
export type LineageArticleInput = {
  title: string;
  url?: string | null;
  source: string;
  /** 공개 발행 시각(epoch ms). 없거나 NaN이면 "시각 미확인"으로 분류한다 */
  at?: number | null;
  tier?: number | null;
  label?: string | null;
  labelEn?: string | null;
};

export type LineageRelation = "same-outlet" | "similar-title" | "same-event";

export type SourceLineageEntry = {
  id: string;
  title: string;
  url: string | null;
  source: string;
  /** 확인된 공개 발행 시각(epoch ms). 시각 미확인이면 null */
  at: number | null;
  timeKnown: boolean;
  role: "earliest" | "follow" | "unknown-time";
  /** 최초 관측 대비 경과(ms). 최초 관측은 0, 후속만 계산, 시각 미확인은 null */
  deltaMs: number | null;
  /** 후속 기사에만 붙는 결정론적 관계 분류 */
  relation: LineageRelation | null;
  /** 최초 관측 제목과 겹치는 낱말(최초 관측 제목 순서) */
  sharedTitleTokens: string[];
  tier: number | null;
  label: string | null;
  labelEn: string | null;
};

export type SourceLineage = {
  /** 공개 발행 시각이 확인된 기사 중 가장 이른 기사. 확인된 시각이 없으면 null */
  earliest: SourceLineageEntry | null;
  /** 최초 관측 뒤 시각이 확인된 기사 — 경과 오름차순 */
  followers: SourceLineageEntry[];
  /** 발행 시각이 없거나 읽히지 않는 기사 — 선후 판정에서 제외 */
  unknownTime: SourceLineageEntry[];
  /** 중복 주소를 접은 뒤 전체 기사 수 */
  observedCount: number;
  /** 발행 시각이 확인된 기사 수 */
  knownTimeCount: number;
};

const TITLE_STOPWORDS = new Set([
  "the", "a", "an", "of", "in", "on", "at", "to", "for", "and", "or", "with", "from", "by", "as",
  "is", "are", "was", "were", "be", "been", "after", "before", "over", "under", "into", "than",
  "new", "says", "say", "said", "report", "reports", "reported", "update", "updates", "live",
  "video", "photos", "photo", "news", "breaking",
  "관련", "속보", "단독", "보도", "업데이트",
]);

const MAX_SHARED_TOKENS = 4;

function normalizeSpace(value: string): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function isKnownTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** 같은 기사 주소인지 가리는 정규화 키 — 호스트·경로의 대소문자와 끝 슬래시를 맞춘다 */
function urlKey(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(value);
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.host.replace(/^www\./i, "").toLowerCase()}${path}${parsed.search}`.toLowerCase();
  } catch {
    return value.replace(/\/+$/, "").toLowerCase();
  }
}

/**
 * 같은 출처인지 가리는 키.
 * 주소가 매체 등록부(`mediaRegistry`)에 있으면 등록된 매체 이름을 쓰고, 없으면 출처 표기를 쓴다.
 */
export function sourceLineageOutletKey(source: string, url?: string | null): string {
  const host = extractHostname(url ?? "");
  const entry = host ? mediaByHost(host) : null;
  if (entry) return `media:${entry.name.toLowerCase()}`;
  const cleanSource = normalizeSpace(source).toLowerCase();
  if (cleanSource) return `source:${cleanSource}`;
  return host ? `host:${host.replace(/^www\./i, "").toLowerCase()}` : "";
}

/** 제목 비교용 낱말 — 소문자로 맞추고 구두점을 걷어 낸 뒤 두 글자 이상만 남긴다 */
export function titleTokens(title: string): string[] {
  const normalized = normalizeSpace(
    (title ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/([a-z0-9])[-_]([a-z0-9])/g, "$1$2")
      .replace(/[^\p{L}\p{N}]+/gu, " "),
  );
  if (!normalized) return [];
  const out: string[] = [];
  for (const token of normalized.split(" ")) {
    if (token.length < 2 || TITLE_STOPWORDS.has(token)) continue;
    out.push(token);
  }
  return out;
}

function sharedTokensOf(earliestTitle: string, followerTitle: string): string[] {
  const followerSet = new Set(titleTokens(followerTitle));
  const out: string[] = [];
  for (const token of titleTokens(earliestTitle)) {
    if (followerSet.has(token) && !out.includes(token)) out.push(token);
    if (out.length >= MAX_SHARED_TOKENS) break;
  }
  return out;
}

function diceSimilarity(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const token of setA) if (setB.has(token)) shared += 1;
  return (2 * shared) / (setA.size + setB.size);
}

function relationOf(args: {
  earliestSourceKey: string;
  followerSourceKey: string;
  earliestTokens: readonly string[];
  followerTokens: readonly string[];
  shared: readonly string[];
}): LineageRelation {
  if (args.earliestSourceKey && args.earliestSourceKey === args.followerSourceKey) return "same-outlet";
  if (args.shared.length >= 2) return "similar-title";
  if (args.shared.length >= 1 && diceSimilarity(args.earliestTokens, args.followerTokens) >= 0.5) {
    return "similar-title";
  }
  return "same-event";
}

type PreparedEntry = {
  originalIndex: number;
  id: string;
  title: string;
  url: string | null;
  source: string;
  at: number | null;
  tier: number | null;
  label: string | null;
  labelEn: string | null;
};

function prepareEntry(article: LineageArticleInput, index: number): PreparedEntry | null {
  const title = normalizeSpace(article.title ?? "");
  const source = normalizeSpace(article.source ?? "");
  const urlRaw = normalizeSpace(article.url ?? "");
  const url = urlRaw || null;
  if (!title && !url) return null;
  const at = isKnownTime(article.at) ? article.at : null;
  return {
    originalIndex: index,
    id: url ?? `${source || "unknown"}|${title || "untitled"}|${index}`,
    title: title || url || "",
    url,
    source: source || (url ? extractHostname(url) : ""),
    at,
    tier: typeof article.tier === "number" && Number.isFinite(article.tier) ? article.tier : null,
    label: normalizeSpace(article.label ?? "") || null,
    labelEn: normalizeSpace(article.labelEn ?? "") || null,
  };
}

function compareKnown(a: PreparedEntry, b: PreparedEntry): number {
  return (
    (a.at ?? Number.POSITIVE_INFINITY) - (b.at ?? Number.POSITIVE_INFINITY) ||
    a.source.localeCompare(b.source) ||
    a.title.localeCompare(b.title) ||
    (a.url ?? "").localeCompare(b.url ?? "") ||
    a.originalIndex - b.originalIndex
  );
}

function compareUnknown(a: PreparedEntry, b: PreparedEntry): number {
  return (
    a.source.localeCompare(b.source) ||
    a.title.localeCompare(b.title) ||
    (a.url ?? "").localeCompare(b.url ?? "") ||
    a.originalIndex - b.originalIndex
  );
}

/**
 * 같은 사건 보도 묶음 → 공개 발행 시각 기준 선후 관측.
 * 발행 시각이 확인된 기사만 순서에 넣고, 나머지는 `unknownTime`에 그대로 둔다.
 */
export function buildSourceLineage(articles: readonly LineageArticleInput[]): SourceLineage {
  const prepared: PreparedEntry[] = [];
  for (let i = 0; i < articles.length; i += 1) {
    const entry = prepareEntry(articles[i]!, i);
    if (entry) prepared.push(entry);
  }

  // 같은 주소는 한 번만 — 시각이 확인된 가장 이른 기사를 남긴다
  const byUrl = new Map<string, PreparedEntry>();
  const unique: PreparedEntry[] = [];
  for (const entry of prepared) {
    const key = urlKey(entry.url);
    if (!key) {
      unique.push(entry);
      continue;
    }
    const existing = byUrl.get(key);
    if (!existing) {
      byUrl.set(key, entry);
      unique.push(entry);
      continue;
    }
    // 같은 주소의 다른 행: 시각이 있는 쪽 → 더 이른 시각 → 안정적 정렬키 순으로 대표를 고른다
    const better =
      (existing.at == null && entry.at != null) ||
      (existing.at != null && entry.at != null && entry.at < existing.at) ||
      (existing.at === entry.at &&
        (entry.source.localeCompare(existing.source) ||
          entry.title.localeCompare(existing.title) ||
          entry.originalIndex - existing.originalIndex) < 0);
    if (better) {
      const at = unique.indexOf(existing);
      if (at !== -1) unique[at] = entry;
      byUrl.set(key, entry);
    }
  }

  const known = unique.filter((entry) => entry.at != null).sort(compareKnown);
  const unknown = unique.filter((entry) => entry.at == null).sort(compareUnknown);

  const earliestEntry = known[0] ?? null;
  const earliestSourceKey = earliestEntry
    ? sourceLineageOutletKey(earliestEntry.source, earliestEntry.url)
    : "";
  const earliestTokens = earliestEntry ? titleTokens(earliestEntry.title) : [];

  const toEntry = (
    entry: PreparedEntry,
    role: SourceLineageEntry["role"],
    deltaMs: number | null,
    relation: LineageRelation | null,
    sharedTitleTokens: string[],
  ): SourceLineageEntry => ({
    id: entry.id,
    title: entry.title,
    url: entry.url,
    source: entry.source,
    at: entry.at,
    timeKnown: entry.at != null,
    role,
    deltaMs,
    relation,
    sharedTitleTokens,
    tier: entry.tier,
    label: entry.label,
    labelEn: entry.labelEn,
  });

  const earliest = earliestEntry
    ? toEntry(earliestEntry, "earliest", 0, null, [])
    : null;

  const followers: SourceLineageEntry[] = [];
  if (earliestEntry) {
    for (let i = 1; i < known.length; i += 1) {
      const row = known[i]!;
      const shared = sharedTokensOf(earliestEntry.title, row.title);
      const relation = relationOf({
        earliestSourceKey,
        followerSourceKey: sourceLineageOutletKey(row.source, row.url),
        earliestTokens,
        followerTokens: titleTokens(row.title),
        shared,
      });
      followers.push(
        toEntry(row, "follow", (row.at as number) - (earliestEntry.at as number), relation, shared),
      );
    }
  }

  const unknownTime = unknown.map((row) => toEntry(row, "unknown-time", null, null, []));

  return {
    earliest,
    followers,
    unknownTime,
    observedCount: unique.length,
    knownTimeCount: known.length,
  };
}

/* ── 표시 문구 ─────────────────────────────────────────────── */

export function sourceLineageTitle(en: boolean): string {
  return en ? "Report order · public publication times" : "보도 선후 관측 · 공개 발행 시각 기준";
}

export function sourceLineageEarliestLabel(en: boolean): string {
  return en ? "Earliest observed" : "최초 관측";
}

export function sourceLineageUnknownTimeLabel(en: boolean): string {
  return en ? "Time not confirmed" : "시각 미확인";
}

export function sourceLineageFollowHeading(en: boolean): string {
  return en ? "Later observed reports" : "이어 올라온 관측";
}

export function sourceLineageUnknownHeading(en: boolean): string {
  return en ? "Excluded from ordering" : "선후 판정에서 제외";
}

export function sourceLineageRelationLabel(relation: LineageRelation, en: boolean): string {
  if (relation === "same-outlet") return en ? "Same outlet, later time" : "같은 출처 후속";
  if (relation === "similar-title") return en ? "Similar title" : "유사 제목";
  return en ? "Same event cluster" : "동일 사건 묶음";
}

export function sourceLineageSharedWordsLabel(en: boolean): string {
  return en ? "Shared title words" : "겹친 제목 낱말";
}

export function sourceLineageUnknownNote(en: boolean): string {
  return en
    ? "No confirmed public publication time, so this report is not placed in the order."
    : "공개 발행 시각이 확인되지 않아 선후 순서에서 뺐습니다.";
}

export function sourceLineageAttribution(en: boolean): string {
  return en
    ? "Ordering compares public publication timestamps only. Shared title words and same-event grouping are shown; no other relationship between outlets is established."
    : "공개 발행 시각만 비교한 선후 관측입니다. 제목 낱말과 같은 사건 묶음을 함께 보여 줄 뿐, 매체 사이의 그 밖의 관계는 확인하지 않았습니다.";
}

export function sourceLineageSummary(lineage: SourceLineage, en: boolean): string {
  if (lineage.observedCount === 0) {
    return en ? "No linked report to order." : "나열할 연결 보도가 없습니다.";
  }
  if (!lineage.earliest || lineage.earliest.at == null) {
    return en
      ? `No public publication time confirmed for ${lineage.unknownTime.length} report(s) — order not determined.`
      : `공개 발행 시각이 확인된 보도가 없습니다 — ${lineage.unknownTime.length}건 시각 미확인, 선후 미확인.`;
  }
  const clock = lineageClock(lineage.earliest.at);
  return en
    ? `Earliest observed by public time: ${lineage.earliest.source} ${clock} UTC · ${lineage.knownTimeCount} of ${lineage.observedCount} reports carry a confirmed time`
    : `공개 발행 시각 기준 최초 관측: ${lineage.earliest.source} ${clock} UTC · 전체 ${lineage.observedCount}건 중 시각 확인 ${lineage.knownTimeCount}건`;
}

/** 시각 표기 — "12-20 08:12" (UTC) */
export function lineageClock(at: number): string {
  return new Date(at).toISOString().slice(5, 16).replace("T", " ");
}

/** 최초 관측 대비 경과 — "+12분" / "+2시간 10분" / "+12m" / "+2h 10m" */
export function formatLineageOffset(ms: number | null | undefined, en: boolean): string | null {
  if (ms == null || !Number.isFinite(ms)) return null;
  if (ms <= 0) return en ? "same time" : "같은 시각";
  const m = Math.round(ms / 60_000);
  if (m < 1) return en ? "<1m" : "1분 미만";
  if (m < 60) return `+${m}${en ? "m" : "분"}`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h < 48) {
    if (en) return rem ? `+${h}h ${rem}m` : `+${h}h`;
    return rem ? `+${h}시간 ${rem}분` : `+${h}시간`;
  }
  const d = Math.floor(h / 24);
  const restH = h % 24;
  if (en) return restH ? `+${d}d ${restH}h` : `+${d}d`;
  return restH ? `+${d}일 ${restH}시간` : `+${d}일`;
}

/* ── 문구 가드 — 테스트가 이 함수들로 새 문구를 검사한다 ── */

/** 매체 사이의 작성 경로를 단정하는 말 — 이 판의 문구에는 하나도 없어야 한다 */
const LINEAGE_ASSERTION_WORDING =
  /베꼈|베끼|복붙|복사|표절|도용|훔치|훔쳤|무단\s?(?:전재|게재)|재전송|그대로\s?옮|인용\s?(?:했다|확정)|복제|단정/i;

/** 매수·매도·목표가 같은 투자 의견 문구 — 이 판의 문구에는 하나도 없어야 한다 */
const LINEAGE_ADVICE_WORDING =
  /매수|매도|추천|수혜|유망|저평가|고평가|목표가|투자의견|\bbuy\b|\bsell\b|\brecommend(?:ation|ed)?\b|\bundervalued\b|\btarget price\b/i;

export function containsLineageAssertionWording(text: string): boolean {
  return LINEAGE_ASSERTION_WORDING.test(text ?? "");
}

export function containsLineageAdviceWording(text: string): boolean {
  return LINEAGE_ADVICE_WORDING.test(text ?? "");
}
