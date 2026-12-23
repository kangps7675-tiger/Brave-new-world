/**
 * 판 사이 넘기기 — 안보 판에서 빠지는 기사라도 트레이더 판 섹터에 맞으면 그쪽으로 옮긴다.
 * 필성 님 규칙(2026-12-23): 「잡기사는 트레이더랑 안보 카테고리에 맞게 조율하고 아예 안맞는건 버린다」.
 *
 * 기본(안보) 빌드가 시세·기업·제품·데이터센터·공공기관 이전 갈래로 뺀 기사 가운데 8개 섹터 중 하나에 맞는 것을
 * `payload.handoff.economy`에 실어 두면, 트레이더 판 빌드가 같은 언어의 기본 판 사본에서 받아 섞는다.
 * 어느 섹터에도 안 맞는 기사(문화재 반환·지역 폭행 같은)는 그대로 버린다.
 */
import {
  ECONOMY_GENRE_ORDER,
  matchesAnySectorGenre,
  economyGenreContentMatches,
  isEconomySoftNoise,
  isMajorCompanyNews,
  type EconomyNewsGenre,
} from "@/lib/news/economyGenres";
import { classifyDomesticNonSecurityNoise, newsNoiseBlob, type DomesticNoiseKind } from "@/lib/news/domesticNonSecurityNoise";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/** 경제 기사인 갈래 — 이 갈래로 안보 판에서 빠진 기사만 트레이더 판 후보다 */
const ECONOMY_KINDS: ReadonlySet<DomesticNoiseKind> = new Set([
  "market",
  "corporate",
  "product",
  "data-center",
  "relocation",
  "consumer",
]);

/** 회사 실적 기사 */
const COMPANY_EARNINGS_RE =
  /\b(?:quarterly|q[1-4]|first[- ]half|first (?:three|nine) (?:quarters|months)|full[- ]year|annual) (?:results|earnings|profits?|revenue|sales|net)\b|\b(?:net|operating) (?:profit|income|loss)\b|영업이익|순이익|매출액|당기순|분기\s?실적|사상\s?최대\s?실적/i;

/** 넘겨받는 기사 수 상한 — 트레이더 판 목록을 안보 판 잔여물로 채우지 않는다 */
export const ECONOMY_HANDOFF_MAX = 30;
/** 이보다 오래된 넘김 기사는 받지 않는다 */
const HANDOFF_MAX_AGE_MS = 24 * 60 * 60_000;

/** 이 글이 맞는 트레이더 판 섹터. 맞는 섹터가 없으면 null */
export function economyGenreFor(text: string): EconomyNewsGenre | null {
  if (!text.trim() || isEconomySoftNoise(text)) return null;
  // 대형 기업이 아닌 회사의 실적 기사는 트레이더 판에도 맞지 않는다(20차 점검: 대만 내수 중소 전선회사 다산전선)
  if (COMPANY_EARNINGS_RE.test(text) && !isMajorCompanyNews(text)) return null;
  for (const genre of ECONOMY_GENRE_ORDER) {
    if (genre === "markets") continue;
    if (economyGenreContentMatches(text, genre)) return genre;
  }
  // 넓은 경제 관련성(`ECON_RELEVANCE`)은 나라 이름만으로도 맞아 쓰지 않는다 — 시장 낱말이나 대형 기업 이름이 있어야 한다
  if (isMajorCompanyNews(text) || economyGenreContentMatches(text, "markets")) {
    return "markets";
  }
  return null;
}

/** 안보 판에서 경제 갈래로 빠진 기사 가운데 트레이더 판 섹터에 맞는 것 — 경제 기사로 바꿔 돌려준다 */
export function pickEconomyHandoff(items: NewsStreamItem[]): NewsStreamItem[] {
  const out: NewsStreamItem[] = [];
  for (const item of items) {
    if (item.feedTopic === "economy") continue;
    const kind = classifyDomesticNonSecurityNoise(newsNoiseBlob(item), item.category);
    if (!kind || !ECONOMY_KINDS.has(kind)) continue;
    const genre = economyGenreFor(`${item.title} ${item.summary ?? ""}`);
    if (!genre) continue;
    out.push({ ...item, feedTopic: "economy", econGenre: genre });
    if (out.length >= ECONOMY_HANDOFF_MAX) break;
  }
  return out;
}

function itemKey(item: NewsStreamItem): string {
  return item.title.toLowerCase().trim().slice(0, 72);
}

/** 트레이더 판 빌드에 기본 판이 넘긴 기사를 섞는다 — 이미 있는 글·오래된 글은 넣지 않는다 */
export function mergeEconomyHandoff(
  economy: NewsStreamPayload,
  handoff: NewsStreamItem[] | undefined,
  now = Date.now(),
): NewsStreamPayload {
  if (!handoff?.length) return economy;
  const seenKeys = new Set([...economy.verified, ...economy.stateMedia].map(itemKey));
  const seenLinks = new Set([...economy.verified, ...economy.stateMedia].map((i) => i.link));
  const add = handoff.filter((item) => {
    const age = now - Date.parse(item.pubDate);
    if (!Number.isFinite(age) || age > HANDOFF_MAX_AGE_MS) return false;
    if (seenKeys.has(itemKey(item)) || seenLinks.has(item.link)) return false;
    seenKeys.add(itemKey(item));
    return true;
  });
  if (add.length === 0) return economy;
  const verified = [...economy.verified, ...add.filter((i) => i.trustTier <= 2)].sort(
    (a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate),
  );
  const stateMedia = [...economy.stateMedia, ...add.filter((i) => i.trustTier === 3)].sort(
    (a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate),
  );
  const genres = { ...(economy.stats.genres ?? {}) };
  for (const item of add) {
    const g = item.econGenre ?? "markets";
    genres[g] = (genres[g] ?? 0) + 1;
  }
  return {
    ...economy,
    verified,
    stateMedia,
    stats: {
      ...economy.stats,
      total: economy.stats.total + add.length,
      tier1: economy.stats.tier1 + add.filter((i) => i.trustTier === 1).length,
      tier2: economy.stats.tier2 + add.filter((i) => i.trustTier === 2).length,
      tier3: economy.stats.tier3 + add.filter((i) => i.trustTier === 3).length,
      economy: (economy.stats.economy ?? 0) + add.length,
      genres,
    },
  };
}

/**
 * 트레이더 판 → 안보 판 — 시장 와이어(거르지 않는 피드)로 들어왔지만 돈·섹터 낱말이 하나도 없고 국제 정치·안보를 다룬 글
 * (2026-12-23 14차 점검: CNBC 「America's relationships and global order will be tested in 2027's electoral supercycle」).
 */
const GEOPOLITICS_RE =
  /\b(?:global order|world order|geopolitic\w*|elections?|electoral|nato|alliances?|ukraine|russia|china|taiwan|iran|israel|gaza|north korea|war|ceasefire|sanctions?|summit|diplomac\w*|military|troops?|missiles?)\b/i;

export function isDefenseHandoffCandidate(item: NewsStreamItem): boolean {
  if (item.feedTopic !== "economy") return false;
  const text = `${item.title} ${item.summary ?? ""}`;
  if (matchesAnySectorGenre(item.title) || economyGenreContentMatches(item.title, "markets")) return false;
  if (isMajorCompanyNews(item.title)) return false;
  return GEOPOLITICS_RE.test(text);
}

/** 트레이더 판 목록에서 안보 판으로 넘길 글을 떼어 낸다 — [남는 목록, 넘길 글] */
export function splitDefenseHandoff(items: NewsStreamItem[]): [NewsStreamItem[], NewsStreamItem[]] {
  const keep: NewsStreamItem[] = [];
  const out: NewsStreamItem[] = [];
  for (const item of items) {
    if (out.length < ECONOMY_HANDOFF_MAX && isDefenseHandoffCandidate(item)) {
      out.push({ ...item, feedTopic: "defense", econGenre: undefined });
    } else {
      keep.push(item);
    }
  }
  return [keep, out];
}

/** 안보 판 빌드에 트레이더 판이 넘긴 글을 섞는다 */
export function mergeDefenseHandoff(
  defense: NewsStreamPayload,
  handoff: NewsStreamItem[] | undefined,
  now = Date.now(),
): NewsStreamPayload {
  if (!handoff?.length) return defense;
  const merged = mergeEconomyHandoff(defense, handoff, now);
  if (merged === defense) return merged;
  return {
    ...merged,
    stats: { ...merged.stats, economy: defense.stats.economy, genres: defense.stats.genres },
  };
}

/**
 * 지수에 영향 없는 대형사 소식은 트레이더 판 목록 아래쪽에 둔다 — 필성 님 결정(2026-12-23, 씨티 사우디 지점 기사: 「ㅇㅇ그러자」).
 * 대형 기업 이름이 있지만 주가·실적·거래 규모·공급 같은 시장 낱말이 없는 글(지점 인가, 근무 환경 기사 같은)이다.
 * 순서만 바꾸고 빼지는 않는다. 같은 무리 안에서는 원래 순서(최신순)를 지킨다.
 */
const MARKET_IMPACT_RE =
  /\b(?:shares?|stocks?|index|indices|earnings|profits?|revenues?|sales|guidance|forecasts?|outlook|results|quarter(?:ly)?|q[1-4]|billion|bn|trillion|tn|mln|million|merger|acquisitions?|acquires?|takeover|stake|ipo|layoffs?|cuts?|job cuts|downgrades?|upgrades?|ratings?|dividends?|buybacks?|tariffs?|sanctions?|export controls?|bans?|investments?|invests?|deals?|contracts?|supply|supplies|production|output|capex|plants?|factory|fabs?|orders?|prices?|rates?|bonds?|yields?|losses|loss|bankrupt\w*|default\w*|lawsuits?|fines?|probes?)\b|%|\$\s?\d/i;

export function isLowImpactCorporate(item: Pick<NewsStreamItem, "title" | "summary">): boolean {
  const text = `${item.title} ${item.summary ?? ""}`;
  return isMajorCompanyNews(text) && !MARKET_IMPACT_RE.test(item.title);
}

export function sinkLowImpactCorporate(payload: NewsStreamPayload): NewsStreamPayload {
  const keep: NewsStreamItem[] = [];
  const low: NewsStreamItem[] = [];
  for (const item of payload.verified) (isLowImpactCorporate(item) ? low : keep).push(item);
  if (low.length === 0) return payload;
  return { ...payload, verified: [...keep, ...low] };
}
