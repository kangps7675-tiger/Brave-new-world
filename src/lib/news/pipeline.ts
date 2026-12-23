/**
 * RSS·GDELT 뉴스 스트림 빌드.
 * Telegram OSINT는 절대 포함하지 않음 — @see src/lib/licensing/telegramOsintPolicy.ts
 */
import { pickEconomyHandoff, splitDefenseHandoff } from "@/lib/news/boardHandoff";
import { computeFlashVerdict, type FlashVerdictInfo } from "@/lib/news/flashVerdict";
import { eventGroupKey as clusterKey, groupSameEventKeys } from "@/lib/news/clusterKey";
import {
  ALL_NEWS_FEEDS,
  feedsForPackages,
  isEconomyNewsMode,
  isFeedItemRelevant,
  type NewsFeedDef,
} from "@/lib/news/feedCatalog";
import {
  computeBreakingGrade,
  dropUnconfirmedTier3Solo,
  hasTier1CrossConfirmation,
  isUnconfirmedTier3Solo,
} from "@/lib/news/breakingGrade";
import { demoteLongformNews, isLongformNews } from "@/lib/news/featureAnalysisNoise";
import { isRumorTabloidNewsItem } from "@/lib/news/rumorTabloidNoise";
import {
  isDomesticNonSecurityNoise,
  isOffTopicNewsItem,
  newsNoiseBlob,
  noiseCategoryOf,
} from "@/lib/news/domesticNonSecurityNoise";
import { enrichNewsStreamImages } from "@/lib/news/enrichArticleImage";
import { dropRepeatedImages } from "@/lib/news/imageRepeat";
import { hasLampPhoto } from "@/lib/news/lampThumbnail";
import { classifyMediaTier, extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { fetchNewfeedsIranNewsItems } from "@/lib/news/newfeedsIranNews";
import { isIranRelatedBreakingText } from "@/lib/news/breakingFlashNarrative";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";
import { fetchRssFeed, looksLikeOutletName } from "@/lib/news/rssParser";
import { theaterFromTitle } from "@/lib/news/theaterFromTitle";
import { resolveBreakingAlertLocation } from "@/lib/news/flashLocation";
import { resolveWorldPlace } from "@/lib/geo/worldPlaceMatch";
import type {
  HeroBreakingItem,
  HeroStatus,
  MediaTrustTier,
  NewsFeedTopic,
  NewsStreamItem,
  NewsStreamPayload,
  NewsTheater,
} from "@/lib/news/types";
import type { EconomyNewsGenre } from "@/lib/news/economyGenres";
import type { ViewPackageId } from "@/lib/viewPackages";
import { isCrinkAnalysisUrl } from "@/data/crinkSourceRegistry";
import { intelBriefFor } from "@/lib/intel/thinkTankSignal";

const URGENCY =
  /\b(breaking|urgent|just\s?in|live|attack|strike|missile|drone|explosion|war|invasion|ceasefire|nuclear|killed|dead|shelling|airstrike|bomb|blockade|escalat|retaliat|offensive|clash|troops|carrier|hormuz|suez|malacca|bab[\s-]?el[\s-]?mandeb|taiwan\s?strait|panama\s?canal|red\s?sea)\b/i;

const ECON_URGENCY =
  /\b(breaking|surge|plunge|crash|rally|cut|hike|sanction|embargo|blockade|default|bankrupt|strike|shutdown|record\s?high|record\s?low|selloff|soar|tumble|hormuz|suez|malacca|freight|tanker|lng|oil\s?price|brent|wti|red\s?sea|shipping\s?rate)\b/i;

function stableId(title: string, link: string, theater: NewsTheater): string {
  const key = `${theater}:${title.toLowerCase().slice(0, 80)}:${link.slice(0, 60)}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return `news-${Math.abs(hash).toString(36)}`;
}

/**
 * 최종 뉴스 출력 상한 — "한 사건, 여러 관점"을 위해 재료를 넉넉히.
 * 번역은 이 목록에만 도므로(전건 아님) 부하는 이 값에 선형 비례.
 * 성능 여유 보고 이 숫자만 조정하면 된다.
 */
const VERIFIED_MAX = 240; // 기존 130 · 모바일 홈 3배 풀링
const STATE_MEDIA_MAX = 120; // 기존 60

function isValidPubDate(pubDate: string | undefined): boolean {
  if (!pubDate) return false;
  const ts = Date.parse(pubDate);
  return Number.isFinite(ts) && ts <= Date.now() + 3_600_000;
}

const SKIP_URL = /\/live-news\/|\/specials\/|\/videos?\//i;
const SKIP_TITLE = /^(israel|ukraine|russia|iran)$/i;

function parseAgeMinutes(pubDate: string): number {
  const ts = Date.parse(pubDate);
  if (!Number.isFinite(ts)) return 9999;
  return Math.max(0, Math.round((Date.now() - ts) / 60_000));
}

/**
 * 속보 hero의 상태. 「confirmed」는 판정(`computeFlashVerdict`)이 확인일 때만 붙인다.
 *
 * 2026-12-20 점검: 예전에는 1등급 한 곳이면 hero를 confirmed로 두고 판정은 유력으로 내서,
 * 같은 기사에 「확인」과 「유력」이 함께 붙었다. 이제 둘은 같은 셈에서 나온다.
 */
export function resolveHeroStatus(
  candidate: Pick<NewsStreamItem, "trustTier">,
  cluster: ReadonlyArray<Pick<NewsStreamItem, "trustTier">>,
  verdict: FlashVerdictInfo,
): HeroStatus {
  const hasTier1 = hasTier1CrossConfirmation(cluster);
  // Tier3(국영·당사자 발표)는 Tier1 교차확인 없으면 미확인 — 이제 단독 Tier3는 피드·Flash에서 차단한다
  if (candidate.trustTier === 3 && !hasTier1) return "unverified";
  if (verdict.verdict === "confirmed") return "confirmed";
  return "breaking";
}

/** 같은 등록 도메인인가(예: rss.example.com 과 www.example.com) */
function sameSite(a: string, b: string): boolean {
  if (!a || !b) return false;
  const tail = (host: string) => {
    const parts = host.split(".");
    // co.uk·com.au 같은 두 단계 국가 도메인은 세 칸을 본다
    const keep = parts.length >= 3 && parts[parts.length - 2]!.length <= 3 && parts[parts.length - 1]!.length === 2 ? 3 : 2;
    return parts.slice(-keep).join(".");
  };
  return tail(a) === tail(b);
}

/** 남의 글을 모아 주는 피드(구글 뉴스) 주소인가 */
function isAggregatorHost(host: string): boolean {
  return /(?:^|\.)google\.com$/i.test(host);
}

/**
 * 매체를 가릴 때 볼 주소. 구글 뉴스 글은 주소가 news.google.com 이라 매체를 알 수 없으므로,
 * 피드가 `<source url>`로 준 실제 발행 매체 주소를 쓴다(2026-12-20). 그 밖에는 글 주소 그대로.
 */
export function outletLinkFor(link: string, feedUrl: string, publisherUrl?: string): string {
  if (!publisherUrl) return link;
  const linkHost = extractHostname(link);
  const feedHost = extractHostname(feedUrl);
  if (isAggregatorHost(linkHost) || (!linkHost && isAggregatorHost(feedHost))) return publisherUrl;
  return link;
}

/**
 * 피드에서 받은 글이 데스크가 확인된 매체의 글인가. 정해 둔 피드가 자기 도메인의 글을 내면 그 매체로 본다.
 * 구글 뉴스처럼 남의 글을 모으는 피드는 피드가 밝힌 실제 발행 매체(이름·주소)로 가린다.
 */
export function feedItemOutletVetted(source: string, link: string, feedUrl: string, publisherUrl?: string): boolean {
  const outletLink = outletLinkFor(link, feedUrl, publisherUrl);
  if (isVettedOutlet(source, outletLink)) return true;
  const feedHost = extractHostname(feedUrl);
  const linkHost = extractHostname(outletLink);
  if (!feedHost || !linkHost) return false;
  if (isAggregatorHost(feedHost)) return false;
  if (isNonDeskHost(linkHost)) return false;
  return sameSite(feedHost, linkHost);
}

/** 속보 hero 후보 — 방금 터진 고신뢰 오피셜 우선. Tier3는 급보·초신선만. */
const HERO_FRESH_MAX_MIN = 360; // 6시간
const HERO_VERY_FRESH_MIN = 90; // Tier3 단독 허용 창
const HERO_FALLBACK_MAX_MIN = 1_440;

/**
 * 팟캐스트·방송 회차는 속보가 아니다. 연구소 피드의 «Episode 9: Sanctions in 2026»이
 * 안보 낱말(sanctions) 때문에 A등급 hero로 떴다(2026-12-23 점검).
 */
const PODCAST_TITLE = /^\s*(?:the\s+)?(?:episode|ep\.?|season)\s*\d+\b|\bpodcast\b|\bwebinar\b/i;
const PODCAST_LINK = /\/podcasts?\/|\/episodes?\/|(?:^|\.)(?:podcasts\.apple\.com|open\.spotify\.com|soundcloud\.com|anchor\.fm|buzzsprout\.com)\b/i;

export function isPodcastItem(item: Pick<NewsStreamItem, "title" | "link">): boolean {
  return PODCAST_TITLE.test(item.title ?? "") || PODCAST_LINK.test(item.link ?? "");
}

/**
 * 하루치 소식을 모은 페이지는 한 사건의 속보가 아니다. Kyiv Post 「Ukraine War News Today」(주소 `/thread/`,
 * 요약 「This page compiles the top headlines」)가 A등급 Flash로 떴다(2026-12-23 점검).
 * 제목에 사건이 들어간 생중계(«Iran live updates: 3 Iranians killed …»)는 여기 걸리지 않는다.
 * 연구소의 날짜 붙은 정기 보고서(«Iran Update, December 22, 2026», «Ethiopia War Security Review, …»)도
 * 하루치 모음이다. ISW 이란 보고서가 A등급 대표로 떴다(2026-12-23 재점검). 제목이 날짜로 끝나는 것만 거른다.
 */
const ROUNDUP_TITLE =
  /\b(?:news today|news (?:digest|roundup|round-up|wrap|in brief)|(?:daily|morning|evening|weekly|weekend|week'?s) (?:briefing|digest|roundup|round-up|wrap(?:-up)?|update|recap)|what (?:happened|you missed) (?:today|overnight|this week)|in case you missed it|week in review|top (?:stories|headlines)(?: of| today| this)|list of key events)\b|^\s*[^:]{0,60}\bday\s+[\d,]{2,6}\s*$|^\s*[^:]{0,60}\b(?:update|review|assessment|brief(?:ing)?|sitrep|situation report|campaign assessment)\s*[,:\u2013\u2014-]\s*(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{1,2}(?:\s*,\s*(?:19|20)\d{2})?\s*$/i;
const ROUNDUP_SUMMARY =
  /\b(?:this page (?:compiles|collects|brings together)|compiles the top headlines|round-?up of (?:the )?(?:day|week|latest)|our daily (?:briefing|digest|newsletter)|here are the (?:key|main) events)\b/i;

export function isRoundupItem(item: Pick<NewsStreamItem, "title" | "summary">): boolean {
  return ROUNDUP_TITLE.test(item.title ?? "") || ROUNDUP_SUMMARY.test(item.summary ?? "");
}

/**
 * 통계·설문 기사는 속보 칸에 올리지 않는다(2026-12-23 재점검: 연합뉴스 「북한이탈주민, 임금·근속기간
 * 늘었지만 고용률은 떨어져」가 속보 B로 떴다). 목록에는 그대로 남는다. 안보 낱말이 있는 통계(병력·사상자)는 건드리지 않는다.
 */
const STAT_TITLE_RE =
  /고용률|취업률|근속\s?기간|임금|실태\s?조사|설문|여론\s?조사|\b(?:survey|poll(?:s|ing)? (?:shows?|finds?)|employment rate|unemployment rate|census)\b/i;
const STAT_SECURITY_RE = /사상자|병력|전사|공습|미사일|\b(?:casualt\w*|troops?|killed|strikes?|missiles?)\b/i;
export function isStatisticsItem(item: Pick<NewsStreamItem, "title">): boolean {
  const title = item.title ?? "";
  return STAT_TITLE_RE.test(title) && !STAT_SECURITY_RE.test(title);
}

/**
 * 안보 피드에 실린 경제면 글은 속보 칸에 올리지 않는다(2026-12-23 6차 점검: Ukrinform 「Economy」 칸의
 * 미국 펀드 1억 달러 국유재산 매입 소식이 속보 B로 떴다). 목록에는 남는다. 제재·공격 같은 안보 낱말이 있으면 건드리지 않는다.
 */
const ECONOMY_SECTION_RE = /^(?:economy|economics|business|finance|markets?|money|경제|산업|금융)$/i;
const ECONOMY_SECURITY_RE = /제재|공습|미사일|\b(?:sanctions?|attacks?|strikes?|missiles?|drones?|troops?|killed|war)\b/i;
export function isEconomySectionItem(item: Pick<NewsStreamItem, "title" | "category" | "feedTopic">): boolean {
  if (item.feedTopic === "economy") return false;
  if (!ECONOMY_SECTION_RE.test((item.category ?? "").trim())) return false;
  return !ECONOMY_SECURITY_RE.test(item.title ?? "");
}

export function isHeroEligible(item: NewsStreamItem): boolean {
  if (isPodcastItem(item)) return false;
  if (isStatisticsItem(item)) return false;
  if (isEconomySectionItem(item)) return false;
  if (isRoundupItem(item)) return false;
  // 기획·해설·전망(사건 동사 없는 명사구 제목, `[2027전망]`)도 여기서 한 번 더 막는다. pickHero도 같은 검사를 한다.
  if (isLongformNews(item)) return false;
  // 주간 분석·연구소 글은 속보 hero에 올리지 않음 (허브 모니터 전용).
  // 다만 확인된 싱크탱크·의회 청문·정보기관 발표가 안보 사안을 다루면 속보로 올린다 —
  // 국내 매체보다 먼저 짚어야 하는 사안이고, 출처가 주소나 발행처로 확인된 건만 해당한다.
  const intelBrief = intelBriefFor(item);
  if (isCrinkAnalysisUrl(item.link) && !intelBrief?.securityRelevant) return false;
  const age = parseAgeMinutes(item.pubDate);
  const fresh = age <= HERO_FRESH_MAX_MIN;
  const veryFresh = age <= HERO_VERY_FRESH_MIN;
  const urgent =
    item.feedTopic === "economy"
      ? ECON_URGENCY.test(item.title)
      : URGENCY.test(item.title);

  if (item.feedTopic === "economy") {
    // 시장: Tier1·2 신선 기사 + 급보 키워드. Tier3는 급보·초신선만.
    if (item.trustTier <= 2) return fresh || urgent;
    return urgent || veryFresh;
  }

  // 지정학: Tier1·2 공식·와이어가 신선하면 키워드 없어도 후보
  if (item.trustTier === 1 || item.trustTier === 2) return fresh || urgent;
  // Tier3: 급보 키워드 또는 초신선만 — 선정돼도 unverified
  return urgent || veryFresh;
}

function heroStatusRank(status: HeroStatus): number {
  if (status === "confirmed") return 2;
  if (status === "breaking") return 1;
  return 0;
}

function isBetterHero(a: HeroBreakingItem, b: HeroBreakingItem): boolean {
  if (a.breakingGrade !== b.breakingGrade) return a.breakingGrade > b.breakingGrade;
  // 같은 등급이면 확인·교차확인 > 미확인
  const sa = heroStatusRank(a.heroStatus);
  const sb = heroStatusRank(b.heroStatus);
  if (sa !== sb) return sa > sb;
  // 더 방금 터진 것
  if (a.ageMinutes !== b.ageMinutes) return a.ageMinutes < b.ageMinutes;
  // 신뢰 높은 출처 (Tier 숫자 작을수록 높음)
  if (a.trustTier !== b.trustTier) return a.trustTier < b.trustTier;
  return a.urgencyScore > b.urgencyScore;
}

function pickHero(
  items: NewsStreamItem[],
  opts?: { filter?: (item: NewsStreamItem) => boolean },
): HeroBreakingItem | null {
  const pool = opts?.filter ? items.filter(opts.filter) : items;
  const eligible = pool.filter(
    (item) =>
      isValidPubDate(item.pubDate) &&
      !SKIP_URL.test(item.link) &&
      !SKIP_TITLE.test(item.title.trim()) &&
      // 스포츠·연예 기사는 제목의 clash·strike 때문에 급보 키워드가 붙어도 속보 후보가 아니다
      !isSportsOrEntertainmentText(`${item.title} ${item.summary ?? ""}`) &&
      // 국내 정치·지역 사건(탄핵 시국선언·빌딩 화재·자전거 사고)은 속보가 아니다
      !isDomesticNonSecurityNoise(newsNoiseBlob(item), noiseCategoryOf(item)) &&
      // 찌라시·루머·타블로이드·미확인 카더라는 속보 후보가 아니다 (2026-12-20)
      !isRumorTabloidNewsItem(item) &&
      // 주말 특집·인물 기획은 신선해도 속보가 아니다 (2026-12-15 `The hunt for …`)
      !isLongformNews(item) &&
      isHeroEligible(item),
  );
  if (eligible.length === 0) return null;

  // 같은 사건을 다르게 쓴 매체도 한 묶음으로 센다(제목 낱말 겹침 + 6시간). 전체 목록으로 만든 열쇠를 같이 쓴다.
  const eventKeys = new Map<NewsStreamItem, string>();
  const grouped = groupSameEventKeys(items);
  items.forEach((item, i) => eventKeys.set(item, grouped[i]!));
  const keyOf = (item: NewsStreamItem): string => eventKeys.get(item) ?? clusterKey(item.title);

  const clusters = new Map<string, NewsStreamItem[]>();
  for (const item of eligible) {
    const key = keyOf(item);
    const list = clusters.get(key) || [];
    list.push(item);
    clusters.set(key, list);
  }

  // 확인 상태는 전장·신선도 필터 앞의 전체 목록에서 같은 사건을 센다 (다른 전장 피드가 받쳐 줄 수 있다)
  const verdictClusters = new Map<string, NewsStreamItem[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = verdictClusters.get(key) || [];
    list.push(item);
    verdictClusters.set(key, list);
  }

  let best: HeroBreakingItem | null = null;

  for (const item of eligible) {
    const key = keyOf(item);
    const cluster = clusters.get(key) || [item];
    // 교차확인 없는 단독 Tier3는 hero 후보에서도 뺀다 (파이프라인 kept 필터의 이중 방어)
    if (isUnconfirmedTier3Solo(item, cluster)) continue;
    const ageMinutes = parseAgeMinutes(item.pubDate);
    const graded = computeBreakingGrade(item, cluster, ageMinutes);
    const verdict = computeFlashVerdict(verdictClusters.get(key) || cluster);
    const heroStatus = resolveHeroStatus(item, cluster, verdict);

    const entry: HeroBreakingItem = {
      ...item,
      heroStatus,
      urgencyScore: graded.urgencyScore,
      breakingGrade: graded.grade,
      breakingRank: graded.rank,
      ageMinutes,
      clusterId: key,
      verdict,
    };

    if (!best || isBetterHero(entry, best)) {
      best = entry;
    }
  }

  // Prefer Tier1 headline when cluster has confirmation
  if (best?.clusterId) {
    const cluster = clusters.get(best.clusterId) || [];
    const tier1 = cluster
      .filter((c) => c.trustTier === 1)
      .sort((a, b) => parseAgeMinutes(a.pubDate) - parseAgeMinutes(b.pubDate))[0];
    if (tier1 && best.heroStatus !== "unverified") {
      const graded = computeBreakingGrade(tier1, cluster, parseAgeMinutes(tier1.pubDate));
      best = {
        ...best,
        title: tier1.title,
        link: tier1.link,
        source: tier1.source,
        publisher: tier1.publisher,
        pubDate: tier1.pubDate,
        trustTier: tier1.trustTier,
        outletVetted: tier1.outletVetted,
        // 제목만 1등급 기사로 바꾼다. 상태는 판정이 정한 그대로 둔다(확인이 아니면 확인이라 적지 않는다)
        heroStatus: best.verdict?.verdict === "confirmed" ? "confirmed" : best.heroStatus,
        urgencyScore: graded.urgencyScore,
        breakingGrade: graded.grade,
        breakingRank: graded.rank,
        ageMinutes: parseAgeMinutes(tier1.pubDate),
      };
    }
  }

  return best;
}

/** 양피지 타전 — 전선(전장)별 최고 후보. global 포함. */
const FLASH_THEATERS: NewsTheater[] = [
  "russia-ukraine",
  "middle-east",
  "china-taiwan",
  "korea",
  "japan",
  "south-asia",
  "southeast-asia",
  "south-america",
  "africa",
  "arctic",
  "atlantic",
  "global",
];

/**
 * 전역 hero와 별도로 전선별 타전 후보를 뽑는다.
 * (특정 전장 피드리량이 많아 전역 hero가 한쪽에만 잡히는 경우를 보완)
 */
function buildFlashHeroes(
  candidates: NewsStreamItem[],
  globalHero: HeroBreakingItem | null,
): HeroBreakingItem[] {
  const out: HeroBreakingItem[] = [];
  const seen = new Set<string>();
  const push = (h: HeroBreakingItem | null) => {
    if (!h || seen.has(h.id)) return;
    if (globalHero && h.id === globalHero.id) return;
    seen.add(h.id);
    out.push(h);
  };

  for (const theater of FLASH_THEATERS) {
    push(
      pickHero(candidates, {
        filter: (item) => item.theater === theater,
      }),
    );
  }

  // 중동 슬롯이 레반트에 잡혀도 이란 본토·IRGC 키네틱이 빠지지 않게 전용 후보 1개
  push(
    pickHero(candidates, {
      filter: (item) => {
        if (item.theater !== "middle-east") return false;
        const blob = `${item.title} ${item.summary ?? ""}`;
        return isIranRelatedBreakingText(blob);
      },
    }),
  );

  return out;
}

/**
 * 속보 후보에 사건 자리 좌표를 붙인다 — RSS에는 좌표가 없다.
 *
 * 제목·요약에 도시나 해협·해역 이름이 있으면 그 자리를 쓰고, 나라 이름만 있으면 붙이지 않는다(중심 좌표는 사건 자리가 아니다).
 * 이 좌표가 있어야 사건 파일의 위성 열원·항행경보·지도 핀이 이 사건에 붙는다.
 * 이미 좌표가 있는 건(라이브유에이맵 등)은 그대로 둔다.
 *
 * «(서울=연합뉴스)» 같은 머리말 도시가 본문 지명으로 잡히지 않도록 `flashLocation`이
 * 머리말을 걷어 낸 뒤 제목 → 본문 순으로 다시 찾는다. 전장 사전에 없는 세계 도시·시험장도 같이 본다.
 */
export function withFlashPlace(h: HeroBreakingItem | null): HeroBreakingItem | null {
  if (!h) return h;
  const hasSource =
    typeof h.lat === "number" &&
    typeof h.lng === "number" &&
    Number.isFinite(h.lat) &&
    Number.isFinite(h.lng);
  const located = resolveBreakingAlertLocation(
    {
      title: [h.title, h.titleKo ?? ""].filter(Boolean).join("\n"),
      text: [h.summary ?? "", h.imageCaption ?? "", h.bodyKo ?? ""].filter(Boolean).join("\n"),
      theater: h.theater,
      sourceCoords: hasSource ? { lat: h.lat as number, lng: h.lng as number } : null,
    },
    resolveWorldPlace,
  );
  if (!located) return h;
  if (located.from === "source") return h;
  return { ...h, lat: located.lat, lng: located.lng };
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function sortByRecency(items: NewsStreamItem[]): NewsStreamItem[] {
  const now = Date.now();
  return [...items].sort((a, b) => {
    const da = Math.abs(now - Date.parse(a.pubDate || "0"));
    const db = Math.abs(now - Date.parse(b.pubDate || "0"));
    return da - db;
  });
}

export type BuildNewsStreamOptions = {
  packages?: ViewPackageId[];
};

export async function buildNewsStream(
  options: BuildNewsStreamOptions = {},
): Promise<NewsStreamPayload> {
  const feeds = options.packages ? feedsForPackages(options.packages) : ALL_NEWS_FEEDS;
  const economyOnly = Boolean(options.packages && isEconomyNewsMode(options.packages));
  const [results, newfeedsIran] = await Promise.all([
    mapPool(feeds, fetchFeedItems, 10),
    // 지경학 전용 스트림에는 이란 NewFeeds(defense)를 섞지 않음
    economyOnly ? Promise.resolve([]) : fetchNewfeedsIranNewsItems(30),
  ]);
  const merged = [...results.flat(), ...newfeedsIran];

  const seen = new Set<string>();
  const deduped = merged.filter((item) => {
    const key = item.title.toLowerCase().trim().slice(0, 72);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // RSS 이미지 있는 기사를 앞에 — og 보강이 느려도 등불이 사진을 바로 쓸 수 있음
  // 같은 매체가 여러 기사에 되풀이하는 그림은 기본 배너다 — og 보강 전에 먼저 뗀다
  const byRecency = sortByRecency(dropRepeatedImages(deduped));
  const photoFirst = [
    ...byRecency.filter((i) => hasLampPhoto(i.imageUrl)),
    ...byRecency.filter((i) => !hasLampPhoto(i.imageUrl)),
  ];
  // og:image 보강이 사이트 공통 기본 그림을 가져오는 경우가 있어 보강 뒤에 한 번 더 뗀다
  const enriched = dropRepeatedImages(
    await enrichNewsStreamImages(photoFirst, {
      maxEnrich: 40,
      concurrency: 5,
      timeoutMs: 2_400,
      budgetMs: 12_000,
    }),
  );

  // 국내 정치·지역 사건·찌라시·루머·타블로이드는 목록·속보·지구본 사건 핀에서 뺀다.
  // 지구본 핀은 `hero`·`verified`·`stateMedia`에서 모이므로, 여기서 빼면 세 자리가 함께 깨끗해진다.
  // 스포츠·연예도 목록에서 뺀다(예전엔 속보 후보에서만 뺐다. 크리켓 기사가 「검증됨」에 남았다, 2026-12-20).
  const clean = enriched.filter(
    (item) => !isOffTopicNewsItem(item) && !isRumorTabloidNewsItem(item),
  );
  // 판 넘기기 — 안보 판에서 경제 갈래로 빠진 글 가운데 트레이더 판 섹터에 맞는 것은 그쪽 빌드가 받아 간다
  const economyHandoff = economyOnly
    ? []
    : pickEconomyHandoff(enriched.filter((item) => isOffTopicNewsItem(item) && !isRumorTabloidNewsItem(item)));

  // 교차확인 없는 단독 Tier3(국영·당사자 발표)는 속보 피드·Flash에서 원천 차단한다 (2026-12-20).
  // 같은 사안을 Tier1 매체(또는 검증된 1차 원문)가 함께 보도한 Tier3는 기존처럼 남긴다.
  // 같은 글이 두 피드(예: 연합뉴스 북한 + 연합 전체)에서 같은 id로 들어오면 목록에 두 번 실렸다(2026-12-23 재점검).
  // D1 아이템 표의 기본 키도 이 id라 쓰기가 UNIQUE 제약에 걸렸다. 처음 나온 것만 남긴다.
  const kept = uniqueById(dropUnconfirmedTier3Solo(clean));

  // 기획·해설은 지우지 않고 최신순 줄의 뒤로 미룬다 — 속보 자리를 먼저 채운다
  // 판 넘기기(트레이더 → 안보) — 시장 와이어의 국제 정치 글은 안보 판 빌드가 받아 간다
  const [keptHere, defenseHandoff] = economyOnly ? splitDefenseHandoff(kept) : [kept, []];
  const verified = demoteLongformNews(sortByRecency(keptHere.filter((i) => i.trustTier <= 2)));
  const stateMedia = demoteLongformNews(sortByRecency(keptHere.filter((i) => i.trustTier === 3)));
  // 속보: 최근 6시간 우선. 너무 적으면 24시간으로 폴백.
  let heroCandidates = keptHere.filter(
    (i) => parseAgeMinutes(i.pubDate) <= HERO_FRESH_MAX_MIN,
  );
  if (heroCandidates.length < 8) {
    heroCandidates = keptHere.filter(
      (i) => parseAgeMinutes(i.pubDate) <= HERO_FALLBACK_MAX_MIN,
    );
  }
  const heroPool = heroCandidates.length > 0 ? heroCandidates : keptHere.slice(0, 40);
  const hero = withFlashPlace(pickHero(heroPool));
  const flashHeroes = buildFlashHeroes(heroPool, hero).map(withFlashPlace).filter((h): h is HeroBreakingItem => h !== null);

  const theaters = {} as Record<NewsTheater, number>;
  for (const item of keptHere) {
    theaters[item.theater] = (theaters[item.theater] || 0) + 1;
  }

  return {
    fetchedAt: new Date().toISOString(),
    hero,
    flashHeroes,
    verified: verified.slice(0, VERIFIED_MAX),
    stateMedia: stateMedia.slice(0, STATE_MEDIA_MAX),
    stats: {
      total: keptHere.length,
      tier1: keptHere.filter((i) => i.trustTier === 1).length,
      tier2: keptHere.filter((i) => i.trustTier === 2).length,
      tier3: keptHere.filter((i) => i.trustTier === 3).length,
      economy: keptHere.filter((i) => i.feedTopic === "economy").length,
      theaters,
      genres: countEconomyGenres(keptHere),
    },
    ...(economyHandoff.length || defenseHandoff.length
      ? {
          handoff: {
            ...(economyHandoff.length ? { economy: economyHandoff } : {}),
            ...(defenseHandoff.length ? { defense: defenseHandoff } : {}),
          },
        }
      : {}),
  };
}

function countEconomyGenres(
  items: NewsStreamItem[],
): Partial<Record<EconomyNewsGenre, number>> {
  const out: Partial<Record<EconomyNewsGenre, number>> = {};
  for (const item of items) {
    if (item.feedTopic !== "economy") continue;
    const g = item.econGenre ?? "markets";
    out[g] = (out[g] ?? 0) + 1;
  }
  return out;
}

export function tierBadgeLabel(tier: MediaTrustTier): string {
  if (tier === 1) return "Tier 1";
  if (tier === 2) return "Tier 2";
  return "Tier 3";
}

async function fetchFeedItems(feed: NewsFeedDef): Promise<NewsStreamItem[]> {
  const raw = await fetchRssFeed(feed.url);
  return raw
    .map((item) => {
      const tail = item.title.match(/- ([^-]+)$/)?.[1];
      // 제목 끝 「- report」·「- analysis」 같은 꼬리는 발행처가 아니다(rssParser와 같은 기준)
      const publisher = item.publisher || (tail && looksLikeOutletName(tail) ? tail.trim() : undefined);
      return { item, publisher };
    })
    .filter(({ item, publisher }) =>
      isFeedItemRelevant(item.title, item.category, feed, {
        publisher,
        link: item.link,
        summary: item.summary,
      }),
    )
    .map(({ item }) => item)
    .filter((item) => isValidPubDate(item.pubDate))
    .filter((item) => !SKIP_URL.test(item.link))
    .filter((item) => !SKIP_TITLE.test(item.title.trim()))
    .map((item) => {
      // 위 거름망과 같은 기준 — 「…drones - report」의 꼬리가 출처 칸에 「report」로 들어가 독립 매체 하나로 셌다(2026-12-23 6차 점검, JPost)
      const tail = item.title.match(/- ([^-]+)$/)?.[1];
      const publisher = item.publisher || (tail && looksLikeOutletName(tail) ? tail.trim() : undefined);
      const source = publisher || feed.name;
      const trustTier = classifyMediaTier(source, outletLinkFor(item.link, feed.url, item.publisherUrl));
      const outletVetted = feedItemOutletVetted(source, item.link, feed.url, item.publisherUrl);
      const feedTopic: NewsFeedTopic = feed.topic ?? "defense";
      return {
        id: stableId(item.title, item.link, feed.theater),
        title: item.title,
        link: item.link,
        source,
        publisher: item.publisher,
        pubDate: item.pubDate!,
        // 세계면처럼 여러 전장에 실린 피드는 제목으로 전장을 다시 고른다. 낱말이 없으면 global.
        theater: feed.multiTheater ? (theaterFromTitle(item.title) ?? "global") : feed.theater,
        trustTier,
        outletVetted,
        feedTopic,
        econGenre: feedTopic === "economy" ? feed.econGenre ?? "markets" : undefined,
        category: item.category,
        imageUrl: item.imageUrl,
        imageCaption: item.imageCaption,
        summary: item.summary,
      } satisfies NewsStreamItem;
    });
}

async function mapPool<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;

  async function run() {
    while (index < items.length) {
      const current = index++;
      try {
        results[current] = await worker(items[current]);
      } catch {
        results[current] = [] as R;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => run()),
  );
  return results;
}
