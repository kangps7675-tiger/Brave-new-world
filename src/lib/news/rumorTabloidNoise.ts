/**
 * 찌라시·루머·타블로이드·미확인 카더라 기사 하드 필터.
 *
 * 2026-12-20 필성 지시 — 속보·RSS·Flash 파이프라인에서 찌라시를 원천 차단한다.
 * 기존 필터(`featureAnalysisNoise`·`sportEntertainmentNoise`·`domesticNonSecurityNoise`)는
 * 칼럼·스포츠·국내 사회면을 거르지만, 「루머」「미확인」「~설」「익명 소식통 단독」처럼
 * 사실 확인 없이 도는 소문 기사는 걸러 내는 자리가 없었다.
 *
 * 판정은 세 갈래다.
 *  1. 매체·주소 — 타블로이드·가십·가짜뉴스·새티어 도메인과 매체 이름. 이건 예외 없이 막는다.
 *     Google News 중계 주소는 도메인이 news.google.com 이므로 발행처 이름(`publisher`)으로도 본다.
 *  2. 제목 — 전형적인 루머·미확인·카더라·~설 표지. 제목과 발행처만 본다(요약·본문은 보지 않는다).
 *     본문의 「원인은 아직 미확인」 같은 정상 보도 문장까지 삼키지 않기 위해서다.
 *  3. 공식 부인·반박·팩트체크 — Tier 1 공식 매체가 「~라는 루머를 부인/반박/팩트체크」하는
 *     1차 기사는 오탐으로 날리지 않는다. 루머 낱말이 제목에 있어도 제목이 부인·반박을 말하고
 *     매체가 Tier 1(와이어·주요 언론)이면 남긴다. Tier 2 이하 매체의 「부인」 보도는 막는다.
 *
 * 부르는 곳: 피드 인제스트(`feedCatalog.isFeedItemRelevant`), 스트림 빌드(`pipeline`),
 * Flash 판정(`breakingFlash.shouldOpenBreakingFlash`), 상단 경보(`bannerSeverity`),
 * 등불 선정(`periodicBriefing`), 캐시 사본 정리(`translateNews` → `dropRumorTabloidNoiseFromPayload`).
 */

import { classifyMediaTier, extractHostname } from "@/lib/news/mediaTiers";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import { statsAfterDrop } from "@/lib/news/domesticNonSecurityNoise";

export type RumorTabloidKind = "rumor" | "tabloid";

export type RumorTabloidInput = {
  title?: string | null;
  titleKo?: string | null;
  link?: string | null;
  source?: string | null;
  publisher?: string | null;
  category?: string | null;
  outletVetted?: boolean;
};

/**
 * 타블로이드·가십·가짜뉴스·새티어 주소 — 예외 없이 막는다.
 * (정식 언론사 계열이라도 사실 확인 기구가 없는 타블로이드·연예 스캔들 매체는 제외한다)
 */
const BLOCKED_RUMOR_TABLOID_HOSTS = [
  // 타블로이드
  "dailymail.co.uk",
  "dailymail.com",
  "thesun.co.uk",
  "the-sun.com",
  "mirror.co.uk",
  "express.co.uk",
  "dailystar.co.uk",
  "nypost.com",
  // 가십·연예 스캔들
  "nationalenquirer.com",
  "tmz.com",
  "radaronline.com",
  "pagesix.com",
  "hollywoodlife.com",
  "perezhilton.com",
  "mediamass.net",
  // 가짜뉴스·음모론·새티어
  "worldnewsdailyreport.com",
  "beforeitsnews.com",
  "whatdoesitmean.com",
  "empirenews.net",
  "nationalreport.net",
  "huzlers.com",
  "theonion.com",
  "babylonbee.com",
];

/** Google News 중계 주소에서도 잡히도록 발행처 이름으로 한 번 더 본다 */
const BLOCKED_OUTLET_NAME_RE =
  /\b(?:daily\s+mail|mail\s+online|the\s+sun|daily\s+mirror|new\s+york\s+post|ny\s+post|daily\s+express|daily\s+star|tmz|radar\s+online|page\s+six|hollywood\s+life|perez\s+hilton|national\s+enquirer|media\s?mass|world\s+news\s+daily\s+report|before\s+it'?s\s+news|the\s+onion|babylon\s+bee|empire\s+news|national\s+report|huzlers)\b/i;

/** 매체 이름이 스스로 루머·가십·타블로이드라고 말하는 경우 */
const RUMOR_SOURCE_NAME_RE =
  /\b(?:rumou?r|gossip|hearsay|tabloid)(?:s|\s?(?:mill|news|wire|daily|report|blog|site|online))?\b|찌라시|카더라|소문/i;

/** 주소 경로에 루머·가십 칸이 있는 경우 — 예: /gossip/, /rumors/, /tabloid/ */
const RUMOR_LINK_PATH_RE = /\/(?:rumou?rs?|gossip|tabloids?|hearsay)(?:\/|[-_.])/i;

/** 영어 제목 — 루머·미확인·익명 단독·타블로이드 보도 표지 */
const TITLE_RUMOR_EN =
  /\b(?:rumou?rs?|rumou?red|hearsay|gossip(?:y)?|unconfirmed|unsubstantiated|rumou?r\s+mill|word\s+on\s+the\s+street|speculative\s+(?:reports?|claims?|stor(?:y|ies))|wild\s+(?:rumou?rs?|claims?|speculation)|single\s+(?:anonymous|unnamed)\s+(?:source|insider|official)|(?:anonymous|unnamed)\s+(?:source|insider|official)\s+(?:claims?|says?|alleges?|reveals?)|tabloids?\s+(?:reports?|reported|claims?|claimed|says?|said|speculat\w*|tout\w*)|(?:per|according\s+to)\s+(?:a\s+|the\s+)?tabloid)\b/i;

/** 한국어 제목 — 카더라·찌라시·소문·미확인·익명 단독 표지 */
const TITLE_RUMOR_KO =
  /(?:카더라|찌라시|지라시|유언비어|음모론|루머|소문(?!자)|미확인|확인되지\s?않은|확인\s?안\s?된|추측성|근거\s?없는\s?(?:주장|보도|설|소문|추측)|익명(?:의)?\s?(?:소식통|관계자|정보원|취재원)[^.]{0,12}(?:단독|독점)|(?:단독|독점)[^.]{0,12}익명(?:의)?\s?(?:소식통|관계자|정보원|취재원)|(?:이라는|라는|한다는|된다는|했다는|이다는|아니라는)\s?(?:설|소문|루머|추측)|(?:~|∼)\s?설|(?:의혹|추측|설)\s?(?:이|은|을)?\s?(?:일고|증폭|확산|제기|유포|번지|커지|무성|분분|솔솔))/;

/** 한국어 「~설」 — 흔한 「시설」「가설」은 피하려고 소문이 붙는 어근만 좁게 잡는다 */
const TITLE_SUFFIX_SEOL_KO =
  /(?:사퇴|탄핵|쿠데타|핵실험|핵개발|핵무장|열애|결별|이혼|임신|출산|출마|사망|부상|체포|구속|망명|도주|반란|정변|암살|침공|폭발|전쟁|휴전|종전|파병|증원|감금|숙청|해임|사임|복귀|재개|중단|봉쇄|개전|개입|퇴진|하야|당선|낙선|부정선거|개표|투표|교체|경질|영장|기소|선고|무죄|유죄|내각|총리|대통령|지도자|후계|건강이상|유착|비리|스캔들|폭로|고발|해고|총파업|정전|단전|폭동|소요|계엄|선거|개헌|정상회담|방문|이동|인사|중태|위독|호송|재판|수감|석방|이적|방출|선임)설(?=$|[\s,.:"'”’)\]은는이가을를도만과와로에])|(?:[가-힣A-Za-z0-9]{2,8})(?:설이|설을|설에)\s?(?:돌고|돌던|돌아|퍼지|번지|확산|제기|유포|나돌)|['"‘“][^'"’”]{1,20}설['"’”]/;

/** 공식 부인·반박·팩트체크 — Tier 1 매체의 1차 팩트 기사만 오탐에서 구제한다 */
const DENIAL_OR_FACTCHECK_RE =
  /\b(?:debunk(?:s|ed|ing)?|fact[-\s]?check(?:s|ed|ing)?|den(?:y|ies|ied|ying)|dismiss(?:es|ed|ing)?|reject(?:s|ed|ing)?|refut(?:e|es|ed|ing)|disprov(?:e|es|ed|ing)|baseless|unfounded|groundless|no\s+(?:evidence|truth)|not\s+true|untrue|false\s+(?:claim|report|rumou?r|story|allegation|hood)s?|hoax|shoots?\s+down|sets?\s+(?:the\s+)?record\s+straight|clarif(?:y|ies|ied)|corrects?\s+(?:rumou?r|claim|report)s?)\b|부인|반박|논박|사실무근|근거\s?(?:가\s?)?없|사실이?\s?아니|사실\s?아님|허위|가짜|조작|날조|팩트\s?체크|팩트체크|거짓|터무니없|말도\s?안|아니라고|아니다고|정정/i;

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

function isBlockedHost(host: string): boolean {
  const h = normalizeHost(host);
  if (!h) return false;
  return BLOCKED_RUMOR_TABLOID_HOSTS.some((domain) => h === domain || h.endsWith(`.${domain}`));
}

function isBlockedOutletName(name: string | null | undefined): boolean {
  const value = (name ?? "").trim();
  if (!value) return false;
  return BLOCKED_OUTLET_NAME_RE.test(value);
}

/** 도메인·발행처가 타블로이드·가십·가짜뉴스 매체인가(제목과 무관하게 차단) */
export function isRumorTabloidOutlet(input: Pick<RumorTabloidInput, "link" | "source" | "publisher">): boolean {
  const host = extractHostname(input.link ?? "");
  if (isBlockedHost(host)) return true;
  return isBlockedOutletName(input.publisher) || isBlockedOutletName(input.source);
}

/** Tier 1 공식 매체인가 — 루머를 공식 부인·반박·팩트체크한 기사만 예외로 남기는 기준 */
function isTier1OfficialSource(input: RumorTabloidInput): boolean {
  const source = (input.publisher || input.source || "").trim();
  if (!source) return false;
  if (input.outletVetted === false) return false;
  return classifyMediaTier(source, input.link ?? "") === 1;
}

function hasLinkRumorSlug(link: string | null | undefined): boolean {
  const value = (link ?? "").trim();
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    // Google News 중계 주소의 경로는 기사 슬러그가 아니므로 호스트 경로만 본다
    if (/(?:^|\.)news\.google\.com$/i.test(normalizeHost(url.hostname))) return false;
    return RUMOR_LINK_PATH_RE.test(url.pathname);
  } catch {
    return false;
  }
}

/**
 * 이 기사가 찌라시·루머·타블로이드·미확인 카더라인가. 어느 갈래인지까지 돌려주고 아니면 null.
 *
 * 순서: 도메인·매체 이름(예외 없음) → 제목·주소·매체 이름의 루머 표지 → Tier 1 매체의
 * 공식 부인·반박 제목만 예외.
 */
export function classifyRumorTabloid(input: RumorTabloidInput): RumorTabloidKind | null {
  if (isRumorTabloidOutlet(input)) return "tabloid";

  const title = [input.title, input.titleKo]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .trim();
  const source = `${input.publisher ?? ""} ${input.source ?? ""}`.trim();
  const category = (input.category ?? "").trim();

  const sourceHit = RUMOR_SOURCE_NAME_RE.test(source);
  const categoryHit = /\b(?:rumou?rs?|gossip|tabloid|hearsay)\b|찌라시|카더라|소문/i.test(category);
  const linkHit = hasLinkRumorSlug(input.link);
  const tabloidTitleHit =
    /\btabloids?\b|타블로이드/i.test(title) &&
    (TITLE_RUMOR_EN.test(title) || TITLE_RUMOR_KO.test(title) || /타블로이드\s?(?:보도|주장|제보|보도에)/.test(title));
  const titleHit =
    TITLE_RUMOR_EN.test(title) ||
    TITLE_RUMOR_KO.test(title) ||
    TITLE_SUFFIX_SEOL_KO.test(title) ||
    tabloidTitleHit;

  if (!titleHit && !sourceHit && !categoryHit && !linkHit) return null;

  // Tier 1 공식 매체가 루머를 공식 부인·반박·팩트체크하는 1차 기사는 오탐으로 날리지 않는다.
  if (title && isTier1OfficialSource(input) && DENIAL_OR_FACTCHECK_RE.test(title)) return null;

  return sourceHit || categoryHit || linkHit || /\btabloids?\b|타블로이드/i.test(title) ? "tabloid" : "rumor";
}

/** 지정학 속보·피드에서 빼야 하는 글인가 — 호출부가 읽기 쉽게 쓰는 이름 */
export function isRumorTabloidNoise(input: RumorTabloidInput): boolean {
  return classifyRumorTabloid(input) !== null;
}

export function isRumorTabloidText(text: string | null | undefined): boolean {
  const value = (text ?? "").trim();
  if (!value) return false;
  return isRumorTabloidNoise({ title: value });
}

/** 기사 한 건이 루머·타블로이드인가 (NewsStreamItem 공통 모양) */
export function isRumorTabloidNewsItem(
  item: Pick<NewsStreamItem, "title" | "titleKo" | "link" | "source" | "publisher" | "category" | "outletVetted">,
): boolean {
  return isRumorTabloidNoise({
    title: item.title,
    titleKo: item.titleKo,
    link: item.link,
    source: item.source,
    publisher: item.publisher,
    category: item.category,
    outletVetted: item.outletVetted,
  });
}

/**
 * 페이로드에서 루머·타블로이드 기사를 덜어 낸다 — 캐시 사본에 이미 들어간 기사도 여기서 걸러진다.
 * 뺄 것이 없으면 받은 객체를 그대로 돌려준다(캐시 사본을 새 것으로 오인하지 않게).
 */
export function dropRumorTabloidNoiseFromPayload(payload: NewsStreamPayload): NewsStreamPayload {
  const isNoise = (item: NewsStreamItem) => isRumorTabloidNewsItem(item);

  const verified = payload.verified.filter((item) => !isNoise(item));
  const stateMedia = payload.stateMedia.filter((item) => !isNoise(item));
  const flashHeroes = payload.flashHeroes?.filter((item) => !isNoise(item));
  const heroBad = payload.hero ? isNoise(payload.hero) : false;
  const hero = heroBad ? (flashHeroes?.[0] ?? null) : payload.hero;

  const dropped = new Map<string, NewsStreamItem>();
  const collect = (items: NewsStreamItem[]) => {
    for (const item of items) if (isNoise(item)) dropped.set(item.id, item);
  };
  collect(payload.verified);
  collect(payload.stateMedia);
  collect(payload.flashHeroes ?? []);
  if (payload.hero && heroBad) dropped.set(payload.hero.id, payload.hero);

  const unchanged =
    !heroBad &&
    verified.length === payload.verified.length &&
    stateMedia.length === payload.stateMedia.length &&
    (flashHeroes?.length ?? 0) === (payload.flashHeroes?.length ?? 0);
  if (unchanged) return payload;

  return {
    ...payload,
    hero,
    flashHeroes,
    verified,
    stateMedia,
    stats: statsAfterDrop(payload.stats, [...dropped.values()]),
  };
}
