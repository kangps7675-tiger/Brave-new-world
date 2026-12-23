import type {
  ExpertVoice,
  Leader,
  LeaderMention,
  LeaderMentions,
  LeadershipFeedItem,
  MentionVia,
} from "./types";
import { aliasAllowed } from "./disambiguate";

/**
 * 조직도 인물과 기사·공식문서를 잇는 규칙.
 *
 * 이름으로 찾은 것을 우선하고, 이름 없이 직책만 나온 기사는 `post`로 따로 표시한다.
 * 점수는 순위를 매기는 데만 쓴다. 화면에는 "속보 몇 건, 문서 몇 건"으로 보여 준다.
 */

export type LeaderGroup = "admin" | "command";

/** 동향 필터의 두 갈래. 전문가는 따로 다룬다 */
export function groupOfRole(role: Leader["role"]): LeaderGroup {
  return role === "defense" || role === "intel" || role === "security" ? "command" : "admin";
}

export function normalizeText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

/** 영어 낱말은 단어 경계를 본다. "RAND"가 "brand" 안에서 걸리지 않게 */
function includesTerm(haystack: string, term: string): boolean {
  const needle = normalizeText(term);
  if (!needle) return false;
  if (/^[a-z0-9 .&'’-]+$/.test(needle)) {
    const pattern = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    return pattern.test(` ${haystack} `);
  }
  if (!isShortHangul(needle)) return haystack.includes(needle);
  let from = 0;
  while (from <= haystack.length) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) return false;
    if (!isHangul(haystack[at - 1])) return true;
    from = at + 1;
  }
  return false;
}

const HANGUL = /[가-힣]/;

function isHangul(char: string | undefined): boolean {
  return char !== undefined && HANGUL.test(char);
}

/**
 * 한글 두 글자 이하 이름은 낱말 꼬리에서도 걸린다.
 * "하라"가 "복수하라"에, "모디"가 "모디아"에 붙는 식이다. 앞 글자가 한글이면 다른 낱말로 본다.
 */
function isShortHangul(term: string): boolean {
  return term.length <= 2 && HANGUL.test(term);
}

export function matchLeaderText(text: string, leader: Leader): MentionVia | null {
  const haystack = normalizeText(text);
  if (leader.aliases.some((alias) => aliasAllowed(leader.id, alias, haystack) && includesTerm(haystack, alias))) return "name";
  if (leader.postKeywords?.some((keyword) => includesTerm(haystack, keyword))) return "post";
  return null;
}

export type LeaderHit = { leader: Leader; via: MentionVia };

/** 이름·직책을 미리 다듬어 두는 색인. 전체 인물을 카드마다 다시 훑지 않으려고 한 번만 만든다 */
export type LeaderIndex = readonly {
  leader: Leader;
  names: string[];
  posts: string[];
}[];

export function buildLeaderIndex(leaders: readonly Leader[]): LeaderIndex {
  return leaders
    .filter((leader) => !leader.vacant)
    .map((leader) => ({
      leader,
      names: leader.aliases.map(normalizeText).filter(Boolean),
      posts: (leader.postKeywords ?? []).map(normalizeText).filter(Boolean),
    }));
}

/** 정규식 없이 같은 규칙으로 찾는다. 영어 낱말은 앞뒤가 글자·숫자면 건너뛴다 */
function termInText(haystack: string, term: string): boolean {
  const asciiLeft = /[a-z0-9]/.test(term[0] ?? "");
  const asciiRight = /[a-z0-9]/.test(term[term.length - 1] ?? "");
  let from = 0;
  while (from <= haystack.length) {
    const at = haystack.indexOf(term, from);
    if (at < 0) return false;
    const before = at > 0 ? haystack[at - 1] : undefined;
    const after = at + term.length < haystack.length ? haystack[at + term.length] : undefined;
    const leftOk =
      (!asciiLeft || before === undefined || !/[a-z0-9]/.test(before)) &&
      !(isShortHangul(term) && isHangul(before));
    const rightOk = !asciiRight || after === undefined || !/[a-z0-9]/.test(after);
    if (leftOk && rightOk) return true;
    from = at + 1;
  }
  return false;
}

/**
 * 속보 한 줄에서 이름이 잡힌 인물. 카드에 붙는 뱃지가 쓴다.
 *
 * 이름이 잡히면 직책만 나온 사람은 버린다. 동명이인·직책 언급이 카드에 붙어
 * 엉뚱한 사람으로 읽히는 것을 줄이기 위해서다. 최대 `limit`명.
 */
export function leadersInText(text: string, index: LeaderIndex, limit = 2): LeaderHit[] {
  const haystack = normalizeText(text);
  const byName: LeaderHit[] = [];
  const byPost: LeaderHit[] = [];
  for (const entry of index) {
    if (entry.names.some((term) => aliasAllowed(entry.leader.id, term, haystack) && termInText(haystack, term))) {
      byName.push({ leader: entry.leader, via: "name" });
      if (byName.length >= limit) break;
    } else if (entry.posts.some((term) => termInText(haystack, term))) {
      byPost.push({ leader: entry.leader, via: "post" });
    }
  }
  return byName.length > 0 ? byName : byPost.slice(0, limit);
}

export function matchExperts(text: string, experts: readonly ExpertVoice[]): string[] {
  const haystack = normalizeText(text);
  return experts.filter((expert) => expert.keywords.some((keyword) => includesTerm(haystack, keyword))).map((expert) => expert.id);
}

const HOUR = 3_600_000;

/** 최근일수록 높다. 하루 4, 사흘 3, 일주일 2, 그 밖은 1 */
export function recencyScore(at: string, now: number): number {
  const time = Date.parse(at);
  if (!Number.isFinite(time)) return 0;
  const hours = Math.max(0, (now - time) / HOUR);
  if (hours <= 24) return 4;
  if (hours <= 72) return 3;
  if (hours <= 168) return 2;
  return 1;
}

/**
 * 인물 카드에는 제목과 출처만 쓴다. 본문까지 보면 제목에 없는 이름이 걸려
 * 카드에 그 사람과 무관해 보이는 기사가 앉는다(2026-12-09 배포 확인).
 * 전문가 발언은 본문 인용이 핵심이라 본문까지 본다.
 */
function textOf(item: LeadershipFeedItem, includeBody = false): string {
  return `${item.title} ${includeBody ? (item.text ?? "") : ""} ${item.source}`;
}

export function buildLeaderMentions(
  leaders: readonly Leader[],
  items: readonly LeadershipFeedItem[],
  now: number,
): LeaderMentions[] {
  return leaders.map((leader) => {
    const mentions: LeaderMention[] = [];
    for (const item of items) {
      const via = matchLeaderText(textOf(item), leader);
      if (via) mentions.push({ item, via });
    }
    mentions.sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at));
    const kept = mentions.slice(0, 12);
    const news = kept.filter((m) => m.item.kind === "news").length;
    const docs = kept.filter((m) => m.item.kind === "doc").length;
    const score = kept.reduce((sum, m) => sum + recencyScore(m.item.at, now), 0);
    return {
      leaderId: leader.id,
      mentions: kept,
      newsCount: news,
      docCount: docs,
      reportCount: 0,
      score,
      latestAt: kept[0]?.item.at ?? null,
    };
  });
}

/** 기관 카드마다 그 기관이 낸 보고서를 묶는다. 이름·직책 검색이 아니라 낸 곳(sourceId)으로만 묶는다 */
export function buildExpertMentions(
  experts: readonly ExpertVoice[],
  items: readonly LeadershipFeedItem[],
  now: number,
): LeaderMentions[] {
  return experts.map((expert) => {
    const mentions: LeaderMention[] = items
      .filter((item) => item.kind === "report" && item.sourceId === expert.id)
      .map((item) => ({ item, via: "name" as const }));
    mentions.sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at));
    const kept = mentions.slice(0, 12);
    return {
      leaderId: expert.id,
      mentions: kept,
      newsCount: 0,
      docCount: 0,
      reportCount: kept.length,
      score: kept.reduce((sum, m) => sum + recencyScore(m.item.at, now), 0),
      latestAt: kept[0]?.item.at ?? null,
    };
  });
}

/** 움직인 순서. 점수가 같으면 최근 것이 앞 */
export function rankMoving(mentions: readonly LeaderMentions[], limit = 6): LeaderMentions[] {
  return [...mentions]
    .filter((m) => m.mentions.length > 0 && m.score > 0)
    .sort((a, b) => b.score - a.score || (Date.parse(b.latestAt ?? "") || 0) - (Date.parse(a.latestAt ?? "") || 0))
    .slice(0, limit);
}

const DAY = 86_400_000;

export function isWithinDays(date: string, asOf: string, days: number): boolean {
  const target = Date.parse(`${date}T00:00:00Z`);
  const base = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(target) || !Number.isFinite(base)) return false;
  return base - target <= days * DAY;
}

export type ChangeKind = "new" | "update" | "pending";

export type RecentChange = {
  leader: Leader;
  /** 배지를 붙이는 기준일. 신임은 취임일, 변동은 그 일, 내정은 청문회 날 */
  date: string;
  kind: ChangeKind;
};

/**
 * 최근 교체 목록. 새로 취임한 사람, 자리는 그대로인데 역할이 바뀐 사람,
 * 후임이 지명만 된 사람을 한 목록에 모은다. 목록 순서는 날짜 내림차순이다.
 */
export function recentChanges(leaders: readonly Leader[], asOf: string, days: number): RecentChange[] {
  const rows: RecentChange[] = [];
  for (const leader of leaders) {
    if (isWithinDays(leader.since, asOf, days)) {
      rows.push({ leader, date: leader.since, kind: "new" });
    }
    if (leader.update && isWithinDays(leader.update.date, asOf, days)) {
      rows.push({ leader, date: leader.update.date, kind: "update" });
    }
    if (leader.pending) {
      rows.push({ leader, date: leader.pending.nominatedAt ?? leader.pending.hearingAt ?? leader.since, kind: "pending" });
    }
  }
  return rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

/** 카드에 붙는 배지. 신임이 가장 세고, 내정은 교체 예정으로 따로 적는다 */
export type LeaderBadge = "new" | "update" | "pending" | null;

export function badgeOf(leader: Leader, asOf: string, days: number): LeaderBadge {
  if (leader.vacant) return null;
  if (isWithinDays(leader.since, asOf, days)) return "new";
  if (leader.update && isWithinDays(leader.update.date, asOf, days)) return "update";
  if (leader.pending) return "pending";
  return null;
}
