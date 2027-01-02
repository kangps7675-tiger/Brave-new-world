/**
 * 모달·위치 카드 안에 띄울 «진짜 관련 속보» 순위 매기기 (규칙만, LLM·유료 호출 0건).
 *
 * 사건 하나(제목·본문·지명·좌표·시각)를 기준으로, 이미 받아 둔 기사·신호 중
 * ① 같은 고유 낱말(지명·기관·시설·인명 같은 흔치 않은 토큰)이 겹치거나
 * ② 좌표가 있어 가까우면(하버사인 거리) 관련 있다고 보고,
 * ③ 점수가 비슷하면 기준 시각에 더 가까운 것을 앞에 둔다.
 *
 * 지명·국가를 코드에 박아 두지 않는다 — 어느 지역 사건이든 같은 규칙으로 센다.
 * "미사일·공격·발사" 같은 흔한 주제 낱말만 겹치는 기사는 관련으로 치지 않는다.
 * 맞는 기사가 없으면 빈 배열을 돌려주고, 화면은 «관련 속보 없음»을 그대로 보여 준다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { haversineKm } from "@/lib/vesselIncidentMatch";

export const RELATED_NEWS_LIMIT = 5;
/** 기준 시각 앞뒤로 이 안의 기사만 «관련 속보» 후보로 본다 */
export const RELATED_NEWS_WINDOW_MS = 72 * 3_600_000;
/** 좌표가 둘 다 있을 때 이 거리 안이면 낱말이 거의 안 겹쳐도 가깝다고 본다 */
export const RELATED_NEWS_GEO_ONLY_KM = 60;
/** 낱말 없이 거리만으로 묶을 때는 시각도 이 안이어야 한다 */
export const RELATED_NEWS_GEO_ONLY_WINDOW_MS = 6 * 3_600_000;

export type RelatedNewsAnchor = {
  id?: string | null;
  url?: string | null;
  /** 원문(영어) 제목 — 매칭의 중심 */
  title: string;
  /** 한국어 제목 — 있으면 함께 본다 */
  titleKo?: string | null;
  detail?: string | null;
  detailEn?: string | null;
  place?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** 기준 시각(epoch ms) */
  at?: number | null;
};

export type RelatedNewsCandidate = {
  id: string;
  /** 원문 제목(영어 등) */
  title: string;
  titleKo?: string | null;
  summary?: string | null;
  publisher: string;
  url: string;
  /** epoch ms */
  at: number;
  lat?: number | null;
  lng?: number | null;
  trustTier?: number | null;
};

export type RelatedNewsMatch = {
  item: RelatedNewsCandidate;
  score: number;
  /** 겹친 고유 낱말 (많아야 3개) */
  sharedTokens: string[];
  /** 두 좌표 사이 거리(km). 좌표가 없으면 null */
  distanceKm: number | null;
  basis: "token" | "geo" | "token+geo";
  /** 기준 시각과의 차이(ms) */
  timeDeltaMs: number;
};

export type RankRelatedNewsOptions = {
  limit?: number;
  /** 기준 시각이 없을 때 «지금»으로 쓸 시각 */
  now?: number;
  windowMs?: number;
};

/** 흔한 기능어 — 겹쳐도 관련 근거로 세지 않는다 (특정 국가·지역과 무관한 일반 목록) */
const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "these", "those", "will", "would", "could",
  "should", "has", "have", "had", "are", "was", "were", "been", "being", "says", "said", "say",
  "after", "amid", "over", "into", "than", "then", "also", "more", "most", "new", "its", "their",
  "they", "them", "his", "her", "our", "you", "your", "who", "what", "when", "where", "why", "how",
  "of", "on", "in", "to", "at", "by", "as", "is", "be", "an", "or", "but", "not", "no", "up",
  "down", "out", "off", "about", "against", "between", "during", "before", "while", "under",
  "report", "reports", "reported", "update", "updates", "live", "news", "breaking", "latest",
  "video", "watch", "first", "last", "now", "today", "yesterday", "week", "year", "day", "time",
  "및", "또는", "그리고", "하지만", "대한", "관련", "발표", "보도", "속보", "사건", "오늘", "현지",
  "단독", "종합", "영상", "사진", "인터뷰", "업데이트",
]);

/**
 * 어느 사건 기사에나 흔히 붙는 주제 낱말. 이것만 겹치는 기사는 관련으로 치지 않는다.
 * 나라·지역 이름은 여기 넣지 않는다 — 특정 국가를 특별 취급하지 않기 위해서다.
 */
const GENERIC_TOPIC_TOKENS = new Set([
  "missile", "missiles", "drone", "drones", "uav", "uavs", "rocket", "rockets", "air", "strike",
  "strikes", "struck", "attack", "attacks", "attacked", "war", "military", "army", "navy", "forces", "force",
  "killed", "dead", "death", "deaths", "injured", "wounded", "blast", "explosion", "explosions",
  "hit", "hits", "target", "targets", "targeted", "launch", "launched", "launches", "fire", "fired",
  "officials", "official", "government", "minister", "ministry", "president", "security", "defense",
  "defence", "forces", "troops", "soldiers", "region", "area", "city", "country", "border", "port",
  "ship", "vessel", "tanker", "oil", "gas", "market", "markets", "price", "prices", "trade",
  "미사일", "드론", "무인기", "로켓", "공격", "공습", "폭격", "타격", "발사", "전쟁", "군사", "군대",
  "사망", "부상", "폭발", "피격", "요격", "정부", "당국", "군", "병력", "지역", "도시", "국경",
]);

function normalizeUrl(url: string | null | undefined): string {
  if (!url) return "";
  return url.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
}

/** 한국어 조사 꼬리 — 형태소 분석기 없이 «이란이»·«호르무즈의»를 «이란»·«호르무즈»로 맞춘다 */
const KO_PARTICLE_TAILS = [
  "에서는", "으로는", "에서도", "으로도", "에서", "으로", "부터", "까지", "에게", "한테", "보다", "이나",
  "은", "는", "이", "가", "을", "를", "의", "에", "로", "도", "만", "과", "와",
];

function stripKoreanParticle(token: string): string {
  if (!/^[가-힣]+$/.test(token) || token.length < 3) return token;
  for (const tail of KO_PARTICLE_TAILS) {
    if (token.length - tail.length >= 2 && token.endsWith(tail)) {
      return token.slice(0, -tail.length);
    }
  }
  return token;
}

/** 제목·본문을 비교용 낱말로 쪼갠다. 영어 복수형은 단수로 줄이고, 기능어는 버린다. */
export function tokenizeNewsText(text: string | null | undefined): string[] {
  if (!text) return [];
  const norm = text.normalize("NFKC").toLowerCase();
  const raw = norm.match(/[a-z][a-z0-9'-]+|[가-힣]{2,}/g) ?? [];
  const out: string[] = [];
  for (const piece of raw) {
    let token = piece.replace(/^['-]+|['-]+$/g, "");
    if (token.length < 2 || STOPWORDS.has(token)) continue;
    if (/^[a-z]+$/.test(token) && token.length > 4 && token.endsWith("s") && !token.endsWith("ss")) {
      const singular = token.slice(0, -1);
      if (!STOPWORDS.has(singular)) token = singular;
    }
    token = stripKoreanParticle(token);
    if (token.length < 2 || STOPWORDS.has(token)) continue;
    out.push(token);
  }
  return out;
}

export function isGenericTopicToken(token: string): boolean {
  return GENERIC_TOPIC_TOKENS.has(token);
}

export function anchorFromStackItem(item: StackItem): RelatedNewsAnchor {
  const titleEn = item.titleEn?.trim() ?? "";
  return {
    id: item.id,
    url: item.url ?? item.liveua?.sourceUrl ?? null,
    title: titleEn || item.title,
    titleKo: titleEn ? item.title : null,
    detail: item.detail ?? null,
    detailEn: item.detailEn ?? null,
    place: item.place ?? null,
    lat: Number.isFinite(item.lat) ? item.lat : null,
    lng: Number.isFinite(item.lng) ? item.lng : null,
    at: Number.isFinite(item.at) ? item.at : null,
  };
}

export function candidateFromNewsStream(n: NewsStreamItem): RelatedNewsCandidate | null {
  const at = Date.parse(n.pubDate);
  if (!Number.isFinite(at) || !n.link) return null;
  const hero = n as Partial<{ lat: number; lng: number }>;
  return {
    id: n.id,
    title: n.title,
    titleKo: n.titleKo && !n.translationHeld ? n.titleKo : null,
    summary: n.summary || n.bodyKo || null,
    publisher: (n.publisher || n.source || "").trim(),
    url: n.link,
    at,
    lat: Number.isFinite(hero.lat) ? (hero.lat as number) : null,
    lng: Number.isFinite(hero.lng) ? (hero.lng as number) : null,
    trustTier: n.trustTier,
  };
}

export function candidateFromStackItem(item: StackItem): RelatedNewsCandidate | null {
  const url = item.url ?? item.liveua?.sourceUrl ?? "";
  if (!Number.isFinite(item.at)) return null;
  const titleEn = item.titleEn?.trim() ?? "";
  return {
    id: item.id,
    title: titleEn || item.title,
    titleKo: titleEn ? item.title : null,
    summary: item.detailEn || item.detail || null,
    publisher: (item.sourceLabel || item.source || "").trim(),
    url,
    at: item.at,
    lat: Number.isFinite(item.lat) ? item.lat : null,
    lng: Number.isFinite(item.lng) ? item.lng : null,
    trustTier: item.trustTier ?? null,
  };
}

/**
 * 기준 사건과 후보 목록을 견줘 «관련 속보»만 점수순으로 돌려준다.
 * 같은 id·같은 주소의 기사(자기 자신)는 뺀다. 후보가 없거나 맞는 것이 없으면 [].
 */
export function rankRelatedBreakingNews(
  anchor: RelatedNewsAnchor,
  candidates: readonly RelatedNewsCandidate[],
  opts: RankRelatedNewsOptions = {},
): RelatedNewsMatch[] {
  const limit = Math.max(0, opts.limit ?? RELATED_NEWS_LIMIT);
  if (limit === 0 || candidates.length === 0) return [];
  const windowMs = opts.windowMs ?? RELATED_NEWS_WINDOW_MS;
  const anchorAt = Number.isFinite(anchor.at) ? (anchor.at as number) : opts.now ?? Date.now();
  const anchorUrl = normalizeUrl(anchor.url);

  // 기준 사건의 낱말 — 제목에 큰 가중치, 본문·지명에 작은 가중치
  const anchorWeights = new Map<string, number>();
  const addAnchorText = (text: string | null | undefined, weight: number) => {
    for (const token of tokenizeNewsText(text)) {
      if (token.length < 2) continue;
      const prev = anchorWeights.get(token) ?? 0;
      if (weight > prev) anchorWeights.set(token, weight);
    }
  };
  addAnchorText(anchor.title, 1.5);
  addAnchorText(anchor.titleKo, 1.3);
  addAnchorText(anchor.place, 1.2);
  addAnchorText(anchor.detail, 0.8);
  addAnchorText(anchor.detailEn, 1.0);
  if (anchorWeights.size === 0 && !Number.isFinite(anchor.lat)) return [];

  // 후보별 낱말 집합
  const prepped = candidates.map((item) => {
    const tokens = new Set<string>();
    for (const t of tokenizeNewsText(item.title)) tokens.add(t);
    for (const t of tokenizeNewsText(item.titleKo)) tokens.add(t);
    for (const t of tokenizeNewsText(item.summary)) tokens.add(t);
    return { item, tokens };
  });

  // 문서 빈도 — 흔한 낱말일수록 가중치를 낮춘다
  const df = new Map<string, number>();
  for (const row of prepped) {
    for (const token of row.tokens) {
      if (!anchorWeights.has(token)) continue;
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  const n = prepped.length;
  // 후보가 넉넉할 때만 «거의 모든 기사에 나오는 낱말»을 흔한 것으로 본다
  const commonLimit = Math.ceil(n * 0.6);
  const isCommonToken = (token: string): boolean => n >= 4 && (df.get(token) ?? 0) > commonLimit;
  const weightOf = (token: string): number => {
    const base = anchorWeights.get(token) ?? 1;
    const appear = df.get(token) ?? 1;
    const idf = Math.log(1 + (n + 1) / (appear + 0.5));
    return base * Math.max(0.4, idf);
  };

  const matches: RelatedNewsMatch[] = [];
  for (const { item, tokens } of prepped) {
    if (anchor.id && item.id === anchor.id) continue;
    if (anchorUrl && normalizeUrl(item.url) === anchorUrl) continue;
    if (!Number.isFinite(item.at)) continue;
    const timeDelta = Math.abs(item.at - anchorAt);
    if (timeDelta > windowMs) continue;

    const shared: string[] = [];
    for (const token of tokens) {
      if (!anchorWeights.has(token)) continue;
      shared.push(token);
    }
    const qualifying = shared.filter((t) => !isGenericTopicToken(t) && !isCommonToken(t));

    let distanceKm: number | null = null;
    let geoScore = 0;
    if (
      Number.isFinite(anchor.lat) &&
      Number.isFinite(anchor.lng) &&
      Number.isFinite(item.lat) &&
      Number.isFinite(item.lng)
    ) {
      distanceKm = haversineKm(
        anchor.lat as number,
        anchor.lng as number,
        item.lat as number,
        item.lng as number,
      );
      if (distanceKm <= 80) geoScore = 2.0;
      else if (distanceKm <= 250) geoScore = 1.0;
      else if (distanceKm <= 600) geoScore = 0.3;
    }
    const geoOnlyQualifies = distanceKm != null && distanceKm <= RELATED_NEWS_GEO_ONLY_KM && timeDelta <= RELATED_NEWS_GEO_ONLY_WINDOW_MS;
    if (qualifying.length === 0 && !geoOnlyQualifies) continue;

    let tokenScore = 0;
    for (const token of shared) {
      tokenScore += weightOf(token) * (isGenericTopicToken(token) ? 0.2 : 1);
    }
    // 겹친 낱말이 아주 많아도 한 기사가 점수를 독차지하지 않게 상한을 둔다
    tokenScore = Math.min(tokenScore, 7.5);
    const recencyBonus = 0.35 * (1 - timeDelta / windowMs);
    const score = tokenScore + geoScore + recencyBonus;

    const basis: RelatedNewsMatch["basis"] =
      qualifying.length > 0 || shared.length > 0 ? (geoScore > 0.5 ? "token+geo" : "token") : "geo";
    const topShared = [...shared]
      .sort((a, b) => (isGenericTopicToken(a) ? 1 : 0) - (isGenericTopicToken(b) ? 1 : 0) || weightOf(b) - weightOf(a))
      .slice(0, 3);
    matches.push({ item, score, sharedTokens: topShared, distanceKm, basis, timeDeltaMs: timeDelta });
  }

  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.timeDeltaMs - b.timeDeltaMs ||
      b.item.at - a.item.at,
  );
  return matches.slice(0, limit);
}

/** 이미 받아 둔 뉴스 스트림(NewsStreamItem[])에서 관련 속보를 골라 준다 */
export function relatedBreakingNewsFromStream(
  anchor: RelatedNewsAnchor,
  pool: readonly NewsStreamItem[],
  opts: RankRelatedNewsOptions = {},
): RelatedNewsMatch[] {
  if (!pool || pool.length === 0) return [];
  const candidates: RelatedNewsCandidate[] = [];
  for (const n of pool) {
    const c = candidateFromNewsStream(n);
    if (c) candidates.push(c);
  }
  return rankRelatedBreakingNews(anchor, candidates, opts);
}

/** 관련으로 고른 이유 한 줄 — 화면에 그대로 쓴다 */
export function relatedNewsReason(match: RelatedNewsMatch, en: boolean): string {
  const parts: string[] = [];
  if (match.sharedTokens.length > 0) {
    parts.push(en ? `shared: ${match.sharedTokens.join(", ")}` : `같은 낱말: ${match.sharedTokens.join(", ")}`);
  }
  if (match.distanceKm != null && match.distanceKm <= 600) {
    const km = match.distanceKm < 10 ? match.distanceKm.toFixed(1) : String(Math.round(match.distanceKm));
    parts.push(en ? `~${km} km away` : `인근 ${km} km`);
  }
  return parts.join(en ? " · " : " · ");
}
