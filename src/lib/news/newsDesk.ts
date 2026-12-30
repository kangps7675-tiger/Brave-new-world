/**
 * 편집 데스크 — 뉴스 스트림이 화면으로 나가기 직전에 한 번 거치는 관문.
 *
 * 2026-12-23 하루 점검(1~6차)에서 찾은 오류는 대부분 빌드 단계의 거름망 하나가 빠뜨린 것이었다.
 * 출처 칸에 「report」가 들어가 판정 근거가 두 곳으로 셌고, 경제면 투자 소식과 통계 기사가 속보 칸에 올랐고,
 * 같은 기사가 두 번 실렸고, 이라크 공습이 테헤란에 찍혔다. 캐시 사본(최대 2시간)과 D1 사본에 든 기사는
 * 빌드 거름망을 고쳐도 그대로 나갔다.
 *
 * 데스크는 새 빌드든 캐시 사본이든 나가기 직전에 같은 검사를 한다.
 *  1. 주제 — 찌라시·교차확인 없는 단독 Tier3·국내 소식·스포츠·연예·시세(기존 거름망)
 *  2. 중복 — 같은 줄 안의 같은 id는 처음 것만 싣는다.
 *     매체만 다른 같은 사건(셰이크 하시나 귀국 시도 6건)은 목록에 한 줄로 접고 나머지 매체는 `alsoBy`에 남긴다
 *  3. 출처 — 출처 칸의 일반 낱말(report·analysis…)을 지우고 판정의 근거 매체 수를 다시 센다
 *  4. 번역 — 알려진 오역 교정(`fixKoreanTranslation`)을 캐시 번역에도 다시 적용한다
 *  5. 속보 칸 — 통계·경제면·팟캐스트·묶음 기사·기획 해설은 대표·속보 칸에서 뺀다(목록에는 남긴다)
 *  6. 좌표 — 제목이 가리키는 나라 밖에 찍힌 핀은 뗀다
 *
 * 뺀 수는 이유별로 `payload.desk`에 남겨 실서버에서 무엇을 걸렀는지 볼 수 있게 한다.
 */

import { dropDomesticNoiseFromPayload, isRelocationNews } from "@/lib/news/domesticNonSecurityNoise";
import { applyDprkMediaPolicy, isKrBlockedDprkUrl } from "@/lib/dprkMedia";
import { dropRumorTabloidNoiseFromPayload } from "@/lib/news/rumorTabloidNoise";
import { dropUnconfirmedTier3FromPayload } from "@/lib/news/breakingGrade";
import { isEconomySectionItem, isPodcastItem, isRoundupItem, isStatisticsItem } from "@/lib/news/pipeline";
import { isLongformNews } from "@/lib/news/featureAnalysisNoise";
import { isGenericOutletWord, looksLikeOutletName } from "@/lib/news/rssParser";
import { fixKoreanTranslation, isMeaningFlip } from "@/lib/news/translationKoPostEdit";
import { isTitleEchoSummary } from "@/lib/news/titleEcho";
import { eventTokens, isSameEventTitles, SAME_EVENT_WINDOW_MS } from "@/lib/news/clusterKey";

/**
 * 목록 접기의 느슨한 기준 — 판정 묶음(작은 쪽 60%)보다 조금 넓게, 의미 낱말 3개 이상·절반 이상이 겹치면 같은 사건으로 본다.
 * 「No valid visa…: Hasina's return attempt blocked at Bangladesh border」와 「…Sheikh Hasina's Return Attempt? Bangladesh PM's Aide…」는
 * 9개 중 5개(56%)가 겹친다. 접기는 목록을 줄일 뿐 확인 매체 수를 바꾸지 않아 판정 기준보다 넓게 잡는다.
 */
function isSameStoryForList(a: Set<string>, b: Set<string>): boolean {
  if (isSameEventTitles(a, b)) return true;
  const smaller = Math.min(a.size, b.size);
  if (smaller === 0) return false;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared >= 3 && shared / smaller >= 0.5;
}
import { pointFitsTitleCountries } from "@/lib/news/titleCountryBounds";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";

export type NewsDeskReason =
  | "off-topic"
  | "duplicate"
  | "same-event"
  | "bad-source"
  | "translation-fixed"
  | "not-breaking"
  | "bad-pin"
  | "hero-refill";

export type NewsDeskReport = Partial<Record<NewsDeskReason, number>>;

type Tally = (reason: NewsDeskReason, n?: number) => void;

function itemCount(p: NewsStreamPayload): number {
  return (p.hero ? 1 : 0) + (p.flashHeroes?.length ?? 0) + p.verified.length + p.stateMedia.length;
}

/**
 * 하루치 모음·실시간 묶음 페이지 — 날짜가 붙은 「News Today: Breaking Updates & Live Coverage」 같은 글은
 * 사건 하나가 아니라 그날의 목록이다(2026-12-23 9차 점검: Kyiv Post). 목록과 속보 칸 모두에서 뺀다.
 */
const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
const DAILY_DIGEST_RE = new RegExp(
  `\\b(?:news today|today's news|live coverage|live updates|daily (?:digest|briefing|roundup))\\b.{0,80}\\b(?:${MONTHS})\\s+\\d{1,2},?\\s+\\d{4}\\b`,
  "i",
);
/** 31차 점검: Kyiv Post 「Ukraine War News Today - Top Stories and Breaking Updates」 모음 페이지 */
const ROUNDUP_PAGE_RE = /\b(?:top stories and breaking updates|news today\s*[-–—:]\s*top stories|breaking updates and top stories)\b/i;
/** 33차 점검: 「Breaking News, World News and Video from Al Jazeera」 — 기사 대신 매체 첫 화면 제목이 항목으로 들어옴 */
const SITE_HOME_TITLE_RE =
  /^\s*(?:breaking news,\s*)?(?:world news|latest news|top news)(?:,?\s*(?:and\s+)?video)?\s+(?:from|on|at)\s+[\w .&'-]{2,40}\s*$|^\s*breaking news,\s*world news and video from\b/i;
export function isDailyDigest(item: Pick<NewsStreamItem, "title">): boolean {
  const title = item.title ?? "";
  return DAILY_DIGEST_RE.test(title) || ROUNDUP_PAGE_RE.test(title) || SITE_HOME_TITLE_RE.test(title);
}

/** 1. 주제 — 기존 거름망을 한곳에서 돌린다 */
function deskTopic(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  const before = itemCount(payload);
  // 팟캐스트 회차(주소 `/podcasts/`)는 기사가 아니다 — 목록에서도 뺀다(2026-12-23 11차 점검: The National 「Trending Middle East」)
  const keep = <T extends NewsStreamItem>(item: T) => !isDailyDigest(item) && !isPodcastItem(item);
  const flash = payload.flashHeroes?.filter(keep);
  const heroOk = !payload.hero || keep(payload.hero);
  const filtered: NewsStreamPayload = {
    ...payload,
    hero: heroOk ? payload.hero : (flash?.[0] ?? null),
    flashHeroes: heroOk ? flash : flash?.slice(1),
    verified: payload.verified.filter(keep),
    stateMedia: payload.stateMedia.filter(keep),
  };
  const out = dropDomesticNoiseFromPayload(
    dropUnconfirmedTier3FromPayload(dropRumorTabloidNoiseFromPayload(filtered)),
  );
  tally("off-topic", Math.max(0, before - itemCount(out)));
  return out;
}

function uniqueById<T extends { id: string }>(items: T[], seen: Set<string>, tally: Tally): T[] {
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) {
      tally("duplicate");
      continue;
    }
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/** 2. 중복 — 목록 안의 같은 id, 속보 줄 안의 같은 id와 대표 칸과 같은 글 */
function deskDuplicates(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  // 대표 칸 글이 속보 줄 첫머리에 함께 실리는 판도 있어(양피지 타전 줄) 대표와 겹치는 건 건드리지 않는다
  const flashSeen = new Set<string>();
  const flashHeroes = payload.flashHeroes ? uniqueById(payload.flashHeroes, flashSeen, tally) : undefined;
  const { kept: verified, folded } = foldSameEvent(uniqueById(payload.verified, new Set(), tally), tally);
  const stateMedia = uniqueById(payload.stateMedia, new Set(), tally);
  // 접힌 기사는 버리지 않는다 — 화면의 속보 판정(flashVerdictFor)이 같은 사건을 다룬 매체 수를 셀 때 쓴다
  const allFolded = [...(payload.folded ?? []), ...folded];
  return { ...payload, flashHeroes, verified, stateMedia, ...(allFolded.length ? { folded: allFolded } : {}) };
}

/**
 * 같은 사건 접기 — 목록 안에서 제목 낱말이 겹치고(`isSameEventTitles`) 6시간 안이면 같은 사건이다.
 * 속보 판정의 묶음은 대표 한 건하고만 비교하지만, 여기서는 묶음의 어느 기사와 겹쳐도 붙인다.
 * 「No valid visa, no entry: Hasina's return attempt blocked」와 「Sheikh Hasina attempted to enter … Petrapole」은
 * 직접은 덜 겹쳐도 중간 제목들로 이어진다. 먼저 나온(최신) 기사가 줄에 남는다.
 */
/** 「같이 보도한 곳」에 쓸 매체 이름 — 발행처 칸이 제목 조각이면 피드 이름으로 대신한다 */
function outletLabel(item: Pick<NewsStreamItem, "publisher" | "source">): string {
  const publisher = item.publisher?.trim();
  if (publisher && looksLikeOutletName(publisher)) return publisher;
  return item.source;
}

export function foldSameEvent<T extends NewsStreamItem>(
  items: T[],
  tally: Tally = () => {},
): { kept: T[]; folded: T[] } {
  type Member = { item: T; tokens: Set<string>; ts: number | null };
  type Group = { members: Member[] };
  const groups: Group[] = [];
  const near = (a: Member, b: Member) =>
    !(a.ts != null && b.ts != null && Math.abs(a.ts - b.ts) > SAME_EVENT_WINDOW_MS) &&
    isSameStoryForList(a.tokens, b.tokens);
  for (const item of items) {
    const parsed = Date.parse(item.pubDate ?? "");
    const member: Member = { item, tokens: eventTokens(item.title), ts: Number.isFinite(parsed) ? parsed : null };
    const homes = groups.filter((g) => g.members.some((m) => near(m, member)));
    if (homes.length === 0) {
      groups.push({ members: [member] });
      continue;
    }
    const [home, ...others] = homes;
    home!.members.push(member);
    // 이 글이 두 묶음을 잇는다면 한 묶음으로 합친다(먼저 생긴 묶음이 남는다)
    for (const other of others) {
      home!.members.push(...other.members);
      groups.splice(groups.indexOf(other), 1);
    }
  }
  tally("same-event", items.length - groups.length);
  const kept: T[] = [];
  const folded: T[] = [];
  for (const { members } of groups) {
    const ordered = [...members].sort((a, b) => items.indexOf(a.item) - items.indexOf(b.item));
    const lead = ordered[0]!.item;
    const leadName = outletLabel(lead);
    const alsoBy: string[] = [];
    for (const { item } of ordered.slice(1)) {
      folded.push(item);
      const name = outletLabel(item);
      if (name && name !== leadName && !alsoBy.includes(name)) alsoBy.push(name);
    }
    kept.push(alsoBy.length ? { ...lead, alsoBy } : lead);
  }
  // 목록 순서(최신순)를 지킨다
  kept.sort((a, b) => items.findIndex((i) => i.id === a.id) - items.findIndex((i) => i.id === b.id));
  return { kept, folded };
}

/** 3. 출처 — 일반 낱말이 출처 칸에 들어간 기사는 링크의 주소 이름으로 바꾼다 */
function hostLabel(link: string): string | null {
  try {
    return new URL(link).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

function fixSource<T extends NewsStreamItem>(item: T, tally: Tally): T {
  const badSource = isGenericOutletWord(item.source);
  const badPublisher = isGenericOutletWord(item.publisher);
  let next = item;
  if (badSource || badPublisher) {
    tally("bad-source");
    const host = hostLabel(item.link);
    next = {
      ...next,
      ...(badSource ? { source: (!badPublisher && item.publisher) || host || item.source } : {}),
      ...(badPublisher ? { publisher: undefined } : {}),
    };
  }
  const verdict = (next as { verdict?: FlashVerdictInfo }).verdict;
  if (verdict?.sources?.some((name) => isGenericOutletWord(name))) {
    if (!badSource && !badPublisher) tally("bad-source");
    const sources = verdict.sources.filter((name) => !isGenericOutletWord(name));
    const removed = verdict.sources.length - sources.length;
    const independentCount = Math.max(0, verdict.independentCount - removed);
    let level = verdict.verdict;
    if (level === "confirmed" && independentCount < 2) level = "likely";
    if (level === "likely" && independentCount < 2 && !verdict.tier1Confirmed) level = "solo";
    next = { ...next, verdict: { ...verdict, sources, independentCount, verdict: level } };
  }
  return next;
}

function deskSources(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  const fix = <T extends NewsStreamItem>(item: T) => fixSource(item, tally);
  return {
    ...payload,
    hero: payload.hero ? fix(payload.hero) : null,
    flashHeroes: payload.flashHeroes?.map(fix),
    verified: payload.verified.map(fix),
    stateMedia: payload.stateMedia.map(fix),
  };
}

/** 4. 번역 — 캐시에 든 번역에도 오늘의 오역 교정을 다시 적용한다 */
function fixTranslation<T extends NewsStreamItem>(item: T, tally: Tally): T {
  // 요약이 「제목 + 매체 이름」뿐이면 요약·번역 본문을 비운다(구글 뉴스 묶음 피드)
  if (item.summary && isTitleEchoSummary(item.summary, item.title, [item.publisher, item.source])) {
    tally("translation-fixed");
    const rest = { ...item };
    delete rest.summary;
    delete rest.bodyKo;
    return fixTranslation(rest, () => {});
  }
  let titleKo = item.titleKo ? fixKoreanTranslation(item.title, item.titleKo) : item.titleKo;
  // 뜻이 뒤집힌 번역(부정·배제가 빠짐, 오르내림이 거꾸로)은 버리고 원문 제목을 둔다
  let held = item.translationHeld === true;
  if (titleKo && isMeaningFlip(item.title, titleKo)) {
    titleKo = undefined;
    held = true;
  }
  const bodyKo = item.bodyKo ? fixKoreanTranslation(item.summary ?? "", item.bodyKo) : item.bodyKo;
  if (titleKo === item.titleKo && bodyKo === item.bodyKo && held === (item.translationHeld === true)) return item;
  tally("translation-fixed");
  return { ...item, titleKo, bodyKo, ...(held ? { translationHeld: true } : {}) };
}

const HANGUL_RE = /[가-힣]/;

/**
 * 같은 글은 어느 칸에서든 같은 번역 — 속보 칸은 한국어인데 목록은 영어 원문인 글이 있었다(2026-12-23 14차 점검, 5건쯤).
 * 한국어 판(번역 제목 대부분이 한글)에서만, 한글 번역이 없는 칸에 다른 칸의 번역을 옮겨 쓴다. 번역기를 다시 부르지 않는다.
 */
function shareTranslations(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  const all: NewsStreamItem[] = [
    ...(payload.hero ? [payload.hero] : []),
    ...(payload.flashHeroes ?? []),
    ...payload.verified,
    ...payload.stateMedia,
  ];
  const withKo = all.filter((i) => i.titleKo && HANGUL_RE.test(i.titleKo));
  if (withKo.length * 2 < all.length) return payload;
  const byKey = new Map<string, NewsStreamItem>();
  for (const item of withKo) {
    byKey.set(item.link, item);
    byKey.set(item.title.trim().toLowerCase(), item);
  }
  const fill = <T extends NewsStreamItem>(item: T): T => {
    if (item.titleKo && HANGUL_RE.test(item.titleKo)) return item;
    const donor = byKey.get(item.link) ?? byKey.get(item.title.trim().toLowerCase());
    if (!donor) return item;
    tally("translation-fixed");
    const bodyKo = item.bodyKo && HANGUL_RE.test(item.bodyKo) ? item.bodyKo : (donor.bodyKo ?? item.bodyKo);
    return { ...item, titleKo: donor.titleKo, ...(bodyKo ? { bodyKo } : {}) };
  };
  return {
    ...payload,
    hero: payload.hero ? fill(payload.hero) : null,
    flashHeroes: payload.flashHeroes?.map(fill),
    verified: payload.verified.map(fill),
    stateMedia: payload.stateMedia.map(fill),
  };
}

function deskTranslation(input: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  const payload = shareTranslations(input, tally);
  const fix = <T extends NewsStreamItem>(item: T) => fixTranslation(item, tally);
  return {
    ...payload,
    hero: payload.hero ? fix(payload.hero) : null,
    flashHeroes: payload.flashHeroes?.map(fix),
    verified: payload.verified.map(fix),
    stateMedia: payload.stateMedia.map(fix),
  };
}

/** 5. 속보 칸 — 내용으로 보아 속보가 아닌 글. 시간(신선도)은 빌드 때 이미 봤으니 여기서는 보지 않는다 */
export function isNotBreakingContent(item: NewsStreamItem): boolean {
  return (
    isPodcastItem(item) ||
    isStatisticsItem(item) ||
    isEconomySectionItem(item) ||
    isRoundupItem(item) ||
    isLongformNews(item) ||
    isRelocationNews(item.title)
  );
}

function deskBreakingSlots(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  const flash = payload.flashHeroes?.filter((h) => {
    if (!isNotBreakingContent(h)) return true;
    tally("not-breaking");
    return false;
  });
  const heroBad = payload.hero ? isNotBreakingContent(payload.hero) : false;
  if (heroBad) tally("not-breaking");
  if (!heroBad && (flash?.length ?? 0) === (payload.flashHeroes?.length ?? 0)) return payload;
  if (!heroBad) return { ...payload, flashHeroes: flash };
  const [next, ...rest] = flash ?? [];
  return { ...payload, hero: next ?? null, flashHeroes: next ? rest : flash };
}

/**
 * 5-1. 대표 기사 빈칸 채우기 — 거름망이 hero를 빼고 대신할 flash도 없으면 대표 자리가 비었다(30차 점검: 트레이더판 hero null).
 * 여러 매체가 함께 보도한(alsoBy 2곳 이상) Tier1·2 기사 중 가장 최근 것을 올린다. 배너(S·A)가 아닌 B로만 올려 경보처럼 보이지 않게 한다.
 */
const HERO_REFILL_MAX_AGE_MIN = 12 * 60;
function deskRefillHero(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  if (payload.hero || (payload.flashHeroes?.length ?? 0) > 0) return payload;
  const now = Date.now();
  const ageOf = (item: NewsStreamItem): number => {
    const t = Date.parse(item.pubDate ?? "");
    return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 60_000)) : Number.POSITIVE_INFINITY;
  };
  const candidates = payload.verified.filter(
    (item) =>
      (item.alsoBy?.length ?? 0) >= 2 &&
      item.trustTier <= 2 &&
      !item.translationHeld &&
      !isNotBreakingContent(item) &&
      ageOf(item) <= HERO_REFILL_MAX_AGE_MIN,
  );
  if (candidates.length === 0) return payload;
  const pick = candidates.reduce((best, item) => (ageOf(item) < ageOf(best) ? item : best));
  const sources = (pick.alsoBy?.length ?? 0) + 1;
  const grade = Math.min(6, 3 + Math.floor(sources / 3));
  const hero: HeroBreakingItem = {
    ...pick,
    heroStatus: "confirmed",
    urgencyScore: grade * 10,
    breakingGrade: grade,
    breakingRank: "B",
    ageMinutes: ageOf(pick),
  };
  tally("hero-refill");
  return { ...payload, hero, verified: payload.verified.filter((item) => item !== pick) };
}

/** 6. 좌표 — 제목이 가리키는 나라 밖의 핀 */
function fixPin(item: HeroBreakingItem, tally: Tally): HeroBreakingItem {
  if (typeof item.lat !== "number" || typeof item.lng !== "number") return item;
  if (pointFitsTitleCountries(item.title, item.lat, item.lng)) return item;
  tally("bad-pin");
  const { lat: _lat, lng: _lng, ...rest } = item;
  void _lat;
  void _lng;
  return rest as HeroBreakingItem;
}

function deskPins(payload: NewsStreamPayload, tally: Tally): NewsStreamPayload {
  const fix = (h: HeroBreakingItem) => fixPin(h, tally);
  return {
    ...payload,
    hero: payload.hero ? fix(payload.hero) : null,
    flashHeroes: payload.flashHeroes?.map(fix),
  };
}

/**
 * 데스크를 한 번 돌린다. 빈 페이로드·모으는 중 페이로드는 그대로 돌려준다.
 * 두 번 돌려도 결과가 같다(접힌 기사는 `folded`에 쌓이고, 수는 새로 뺀 만큼만 는다).
 */
/** 북한 매체 글은 본문·사진을 덜어 내고 차단 표시를 붙인다(`dprkMedia.ts`) */
function applyDprkPolicyToPayload(payload: NewsStreamPayload): NewsStreamPayload {
  const all = [...(payload.hero ? [payload.hero] : []), ...(payload.flashHeroes ?? []), ...payload.verified, ...payload.stateMedia];
  if (!all.some((i) => isKrBlockedDprkUrl(i.link) && !i.krBlocked)) return payload;
  return {
    ...payload,
    hero: payload.hero ? applyDprkMediaPolicy(payload.hero) : null,
    flashHeroes: payload.flashHeroes?.map((i) => applyDprkMediaPolicy(i)),
    verified: payload.verified.map((i) => applyDprkMediaPolicy(i)),
    stateMedia: payload.stateMedia.map((i) => applyDprkMediaPolicy(i)),
  };
}

export function runNewsDesk(payload: NewsStreamPayload): NewsStreamPayload {
  if (payload.pending || itemCount(payload) === 0) return payload;
  // 빌드 때 한 번, 나가기 직전에 한 번 돈다 — 앞서 센 수에 이번에 더 뺀 수를 보탠다
  const report: NewsDeskReport = { ...(payload.desk ?? {}) };
  let changed = false;
  const tally: Tally = (reason, n = 1) => {
    if (n <= 0) return;
    changed = true;
    report[reason] = (report[reason] ?? 0) + n;
  };
  let out = deskTopic(applyDprkPolicyToPayload(payload), tally);
  out = deskDuplicates(out, tally);
  out = deskSources(out, tally);
  out = deskTranslation(out, tally);
  out = deskBreakingSlots(out, tally);
  out = deskRefillHero(out, tally);
  out = deskPins(out, tally);
  // 거른 것이 없으면 같은 객체를 돌려준다 — 부르는 쪽이 「바뀌지 않음」을 객체 비교로 안다
  // 북한 매체 처리는 거른 수에 들지 않지만 바뀐 사본을 내보내야 한다
  if (!changed) return applyDprkPolicyToPayload(payload);
  return { ...out, desk: report };
}
