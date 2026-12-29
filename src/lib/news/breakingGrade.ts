/**
 * 속보 등급 엔진
 * - 내부: 1~10 (Impact · Fresh · Trust · Cluster)
 * - UI: S / A / B
 * - Tier3(미검증) 단독: 피드·Flash에서 차단(2026-12-20), 교차확인 있는 Tier3만 최대 7
 * - S(9~10): Impact·Fresh 겹침 + Tier1 교차확인(≥2)
 *
 * 「단독 Tier3」는 교차확인(같은 사안을 Tier1 매체 또는 검증된 1차 원문이 함께 보도)이 없는
 * `trustTier === 3` 항목이다. 그런 항목은 등급을 낮춰 노출하던 예전 방식(TIER3_GRADE_CAP)을 거두고
 * 파이프라인에서 아예 뺀다(`dropUnconfirmedTier3Solo`). 같은 사안에 Tier1 매체가 한 곳 이상
 * 함께 보도한 클러스터라면 기존처럼 남긴다.
 */

import type { MediaTrustTier, NewsStreamItem, NewsStreamPayload, NewsTheater } from "@/lib/news/types";
import { intelBriefFor, intelBriefImpactFloor } from "@/lib/intel/thinkTankSignal";
import { eventTextMark, marksSameEvent } from "@/lib/news/eventScenarios";
import { isVettedOutlet } from "@/lib/news/mediaTiers";
import { statsAfterDrop } from "@/lib/news/domesticNonSecurityNoise";

export type BreakingGrade = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type BreakingUiRank = "S" | "A" | "B";

export type BreakingAxes = {
  impact: number;
  fresh: number;
  trust: number;
  cluster: number;
};

export type BreakingGradeResult = {
  /** 1~10 내부 눈금 */
  grade: BreakingGrade;
  /** 유저 노출 등급 */
  rank: BreakingUiRank;
  axes: BreakingAxes;
  /** 하위 호환·정렬용 (grade × 10) */
  urgencyScore: number;
};

/** 충격 — 교전·핵·초크포인트·시장 쇼크 등 */
const IMPACT_CRITICAL =
  /\b(nuclear|invasion|hormuz|suez|malacca|bab[\s-]?el[\s-]?mandeb|taiwan\s?strait|panama\s?canal|red\s?sea|genocide|massacre|assassinate|default|bankrupt|record\s?crash|black\s?swan)\b/i;
const IMPACT_HIGH =
  /\b(missile|airstrike|drone\s?strike|explosion|war|offensive|ceasefire\s?collapse|sanction|embargo|blockade|crash|plunge|selloff|surge|soar|tumble|bosporus|gibraltar)\b/i;
const IMPACT_MED =
  /\b(attack|strike|shelling|clash|troops|carrier|escalat|retaliat|killed|dead|bomb|hike|cut|rally|shutdown|breaking|urgent|just\s?in|drill|military\s?exercise|deploy(?:s|ed|ment)?|mobiliz\w*|summit|ceasefire|peace\s?talks|negotiat\w*|diplomatic|cyber\s?attack|cyberattack|hack(?:ed|ing)?|sabotage|coup|martial\s?law|unrest|nato|defense\s?pact)\b/i;
// 2026-09-22: 하이브리드전·안보위협·군사훈련·외교·안보재편까지 신속 속보 대상으로 확장 — 필성 요청

/**
 * 국가적 소요·정치 혼란 — 정권·치안 체제가 흔들리는 수준 (충격 3).
 * 단순 집회(MED)와 구분: 계엄·비상사태·통금·무력진압·사망·총파업·탄핵·정부 붕괴.
 */
const IMPACT_UNREST_HIGH =
  /\b(martial\s?law|state\s?of\s?emergency|curfew|crackdown|tear\s?gas|live\s?(?:fire|rounds)|protesters?\s?(?:killed|dead|shot)|(?:nation|country)[\s-]?wide\s?(?:protests?|strike|unrest)|mass\s?protests?|general\s?strike|impeach\w*|no[\s-]?confidence|government\s?(?:collapse[sd]?|falls?|toppled)|coalition\s?collapse\w*|cabinet\s?(?:resign\w*|dissolved)|parliament\s?(?:dissolved|stormed)|storm(?:ed|ing)\s?(?:the\s?)?(?:parliament|capitol|palace)|regime\s?change|junta|election\s?(?:fraud|rigg\w*|annul\w*|dispute[sd]?)|rigged\s?election|stolen\s?election|vote\s?(?:rigging|tampering)|ballot\s?stuffing|results?\s?(?:rejected|annulled|disputed)|refuses?\s?to\s?concede)\b|부정\s?선거|선거\s?(?:조작|불복|무효)|개표\s?조작|계엄|비상사태|통행금지|무력\s?진압|최루탄|총파업|탄핵|불신임|정부\s?붕괴|내각\s?총사퇴|의회\s?해산|대규모\s?시위|전국\s?시위/i;
/** 시위·집회·정치적 압박 — 규모 미확인 단계 (충격 2) */
const IMPACT_UNREST_MED =
  /\b(protest(?:s|ers?|ing)?|demonstrat(?:ion|ions|ors?)|rall(?:y|ies)|riots?|unrest|uprising|strikes?|walkout|sit[\s-]?in|blockad(?:e|es)\s?(?:roads?|highway)|approval\s?(?:rating|ratings)|poll\s?(?:rating|slump)|snap\s?election|resign(?:s|ed|ation)?|political\s?crisis|power\s?struggle|opposition\s?(?:leader|rally)|coup\s?attempt|elections?|runoff|recount|front[ -]?runner|poll\s?(?:leader|lead)|candidacy|presidential\s?(?:bid|hopeful|candidate)|successor|dark\s?horse)\b|선거|출마|차기|후계|시위|집회|항의|폭동|소요|지지율|조기\s?총선|사퇴|정치\s?위기|정국\s?혼란/i;

/**
 * 나토 동부 전선(발트 3국·폴란드·루마니아·몰도바·핀란드 등) + 하이브리드 수단.
 * 위험도 순서(우크라이나 → 이란 → 중동 → 동유럽·발트)상 네 번째 권역이라, 이 조합은 전장 테마가 "global"이어도
 * 충격을 한 단계 올린다 (최소 3). 군사 충돌 보도가 아니라 침범·교란·사보타주 보도를 겨냥한다.
 */
const EASTERN_FLANK_RE =
  /\b(poland|polish|lithuania\w*|latvia\w*|estonia\w*|baltic|romania\w*|moldova\w*|slovakia|finland|finnish|suwalki|kaliningrad|narva)\b|폴란드|발트|리투아니아|라트비아|에스토니아|루마니아|몰도바|핀란드|칼리닌그라드|수바우키/i;
const FLANK_HYBRID_RE =
  /\b(airspace|border\s?(?:violation|incursion|crossing)|drone\s?incursion|drones?\b[^.]{0,40}\b(?:entered|crossed|violat\w*|fell|crash\w*)|sabotage|arson|gps\s?(?:jamming|spoofing)|jamming|cable\s?(?:cut|damaged)|balloons?|hybrid)\b|영공|국경\s?침범|사보타주|방화|GPS\s?(?:교란|재밍)|해저\s?케이블|풍선|하이브리드/i;

/**
 * 신무기·군사훈련 — 전략 무기 시험·전장 첫 사용(충격 3), 일반 시험·배치·훈련·공개(충격 2).
 * 타격 결과 보도는 기존 HIGH/MED가 처리하므로 여기선 무기 이벤트 자체만 본다.
 */
const IMPACT_WEAPONS_HIGH =
  /\b(?:(?:icbm|slbm|irbm|hypersonic|ballistic|cruise|intercontinental)\s?(?:missile)?[^.]{0,40}\b(?:test[\s-]?fire[sd]?|test\s?launch\w*|launch(?:ed|es)?|flight\s?test)|(?:test[\s-]?fire[sd]?|test\s?launch\w*|flight\s?test)[^.]{0,40}\b(?:icbm|slbm|irbm|hypersonic|ballistic|nuclear[\s-]?capable)|first\s?(?:combat\s?)?use|combat\s?debut|battlefield\s?debut|first\s?used\s?in\s?(?:combat|battle)|nuclear[\s-]?capable)\b|대륙간|극초음속|전장\s?(?:투입|첫\s?사용)|실전\s?투입|핵\s?탑재/i;
const IMPACT_WEAPONS_MED =
  /\b(?:test[\s-]?fire[sd]?|test\s?launch\w*|flight\s?test|enter(?:s|ed)?\s?service|commission(?:s|ed|ing)?|operational(?:ly)?\s?deploy\w*|unveil(?:s|ed)|prototype|next[\s-]?generation|new\s?(?:missile|weapon|drone|fighter|warship|submarine)|live[\s-]?fire|war\s?games?|military\s?(?:drills?|exercises?)|joint\s?exercises?|amphibious\s?(?:landing|assault))\b|시험\s?발사|실전\s?배치|취역|신형|신무기|차세대|합동\s?(?:훈련|연습)|군사\s?훈련|실사격/i;

const THEATER_IMPACT_BONUS: Partial<Record<NewsTheater, number>> = {
  "middle-east": 1,
  "russia-ukraine": 1,
};

/**
 * 충격 점수에서 지정학 충격어로 읽지 않는 거짓친구 — 판정 전에 지운다.
 * «무역 전쟁»·«NATO 정상회담 폐막»·«통신사 carrier»가 전쟁·동맹·항모 충격으로 승격되던 자리다.
 */
const IMPACT_FALSE_FRIEND_RE = new RegExp(
  [
    String.raw`\b(?:trade|tariff|price|bidding|culture|class|talent|pricing|gas)\s+wars?\b`,
    String.raw`\bwar\s+(?:on|against)\s+(?:drugs?|inflation|poverty|crime|cancer|corruption)\b|\bwar\s+of\s+words\b`,
    String.raw`\b(?:[\w-]+\s+){0,2}summits?\s+(?:ends?|ended|opens?|opened|closes?|closed|concludes?|concluded|wraps?\s+up|begins?|began|kicks?\s+off|starts?)\b`,
    String.raw`\b(?:telecom|wireless|mobile|insurance|mail|postal|freight|airlines?|energy|gas|food|bottling|air)\s+carriers?\b|\bcarriers?\s+(?:earnings|results|revenue|shares|stocks)\b`,
    String.raw`무역\s?전쟁|관세\s?전쟁|가격\s?전쟁|정상회담\s?(?:종료|폐막|개막|시작|끝)|회담\s?결렬`,
  ].join("|"),
  "gi",
);

/** 시장·가격·운임 이야기에 쓰이는 주어 — 이런 제목은 지정학 충격어가 아니라 시장 기사다 */
const MARKET_SUBJECT_RE =
  /\b(?:shipping|freight|container|tanker|bulk|stock|stocks|share|shares|equit(?:y|ies)|bond|bonds|yield|yields|mortgage|interest|policy|exchange|oil|crude|gold|bitcoin|commodit(?:y|ies))\s+(?:rates?|prices?|costs?|futures?|index|indices|earnings|stocks?|yields?)\b|\b(?:rates?|prices?|costs?|futures?|stocks?|shares?|yields?|index|indices|tariffs?|sales|revenue|profits?|earnings|inflation|dollar|euro|yen|yuan|won|bitcoin|oil|crude|gold)\b|운임|시세|가격|유가|환율|주가|증시|지수/i;
const MARKET_MOVE_TITLE_RE =
  /\b(?:plunge[ds]?|surge[ds]?|soar(?:ed|s)?|tumble[ds]?|jump(?:ed|s)?|slump(?:ed|s)?|fall(?:s|ing)?|fell|rise[sd]?|rising|rose|climb(?:ed|s)?|drop(?:ped|s)?|slides?|slid|spike[ds]?|crash(?:ed|es)?|rall(?:y|ies|ied)|rebound(?:ed|s)?|escalat\w*)\b|급등|급락|폭락|폭등|상승|하락|강세|약세/i;
/** 무력 사건·군사 주체 — 하나라도 있으면 시장 기사가 아니라 지정학 사건으로 본다 */
const MARKET_MILITARY_RE =
  /\b(?:wars?|attack\w*|strikes?|struck|missile|drone|airstrike|air\s?strike|invasion|invade\w*|blockade|seiz\w+|hijack\w*|shelling|shelled|bombing|bomb\w*|killed|dead|wounded|troops|forces|military|warships?|nav(?:y|al)|houthi\w*|hezbollah|hamas|explosion|blast)\b|공격|미사일|드론|공습|폭격|침공|봉쇄|나포|사망|부상/i;

/** 운임·시세·주가 등 시장 가격이 주어인 기사 — «Red Sea shipping rates plunge» 같은 시장 기사 */
function isMarketRateStory(title: string): boolean {
  return MARKET_SUBJECT_RE.test(title) && MARKET_MOVE_TITLE_RE.test(title) && !MARKET_MILITARY_RE.test(title);
}

/** 찌라시(Tier3) 단독 상한 — 교차확인이 붙은 Tier3에만 남는 옛 천장(단독 Tier3는 파이프라인에서 차단) */
export const TIER3_GRADE_CAP = 7;

/** S급 최소 등급 */
export const S_GRADE_MIN = 9;

/** A급 최소 등급 (히어로 배너) */
export const A_GRADE_MIN = 6;

export function breakingRankFromGrade(grade: number): BreakingUiRank {
  if (grade >= S_GRADE_MIN) return "S";
  if (grade >= A_GRADE_MIN) return "A";
  return "B";
}

function scoreImpact(item: NewsStreamItem): number {
  const { title, theater, feedTopic: topic } = item;
  // 거짓친구(«무역 전쟁»·«NATO 정상회담 폐막» 등)는 지우고 본다
  const impactTitle = title.replace(IMPACT_FALSE_FRIEND_RE, " ").replace(/\s+/g, " ").trim();
  // 경제(비지정학) 피드이거나 시장 가격·운임 기사면 지정학 충격어를 쓰지 않는다
  const econTopic = topic === "economy";
  const marketStory = !econTopic && isMarketRateStory(impactTitle);
  let impact = 0;
  if (econTopic || marketStory) {
    impact = 1;
  } else if (IMPACT_CRITICAL.test(impactTitle)) impact = 4;
  else if (IMPACT_HIGH.test(impactTitle) || IMPACT_UNREST_HIGH.test(impactTitle)) impact = 3;
  else if (IMPACT_WEAPONS_HIGH.test(impactTitle)) impact = 3;
  else if (
    IMPACT_MED.test(impactTitle) ||
    IMPACT_UNREST_MED.test(impactTitle) ||
    IMPACT_WEAPONS_MED.test(impactTitle)
  ) {
    impact = 2;
  }
  else impact = 0;

  // 확인된 싱크탱크·의회 청문·정보기관 발표가 안보 사안을 다루면, 제목에 급보 낱말이 없어도 충격을 3으로 올린다.
  // 국내 매체가 며칠 늦게 따라오는 사안을 먼저 보여 주려는 것이고, 출처가 확인된 기관일 때만 얹는다.
  const briefFloor = intelBriefImpactFloor(item);
  if (briefFloor > impact) impact = briefFloor;

  // 경제 피드·시장 기사에는 전장 가증치·동부 전선 보너스도 얹지 않는다
  if (!econTopic && !marketStory) {
    impact += THEATER_IMPACT_BONUS[theater] ?? 0;
    if (EASTERN_FLANK_RE.test(title) && FLANK_HYBRID_RE.test(title)) {
      impact = Math.max(impact, 3);
    }
  }
  return Math.min(4, impact);
}

function scoreFresh(ageMinutes: number): number {
  // "지금 당장" 가중 — 30분 이내를 최상으로
  if (ageMinutes <= 30) return 3;
  if (ageMinutes <= 90) return 2;
  if (ageMinutes <= 240) return 1;
  return 0;
}

function uniqueSources(cluster: NewsStreamItem[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of cluster) {
    const key = (item.source || item.publisher || item.link).toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function tier1Count(cluster: NewsStreamItem[]): number {
  const sources = new Set<string>();
  for (const item of cluster) {
    if (item.trustTier !== 1) continue;
    sources.add((item.source || item.link).toLowerCase().trim());
  }
  return sources.size;
}

function scoreTrust(candidate: NewsStreamItem, cluster: NewsStreamItem[]): number {
  const t1 = tier1Count(cluster);
  if (t1 >= 2) return 3;
  if (candidate.trustTier === 1 || t1 >= 1) return 2;
  if (candidate.trustTier === 2 || cluster.some((c) => c.trustTier === 2)) return 1;
  return 0;
}

function scoreCluster(cluster: NewsStreamItem[]): number {
  const n = uniqueSources(cluster).length;
  if (n >= 3) return 2;
  if (n >= 2) return 1;
  return 0;
}

/**
 * 교차확인으로 쳐 주는 기사인가 — Tier 1 매체(편집 데스크가 분명한 와이어·주요 언론) 또는
 * 검증된 1차 원문(등록된 연구소·의회 청문·정보기관 안보 브리핑).
 *
 * Tier 3(국영·당사자 발표)은 서로를 확인해 주지 못하고, Tier 2 한 곳도 Tier 3 단독을 구제하지 못한다.
 */
export function isCrossConfirmationSource(item: ConfirmableItem): boolean {
  if (item.trustTier === 1) {
    if (item.outletVetted === false) return false;
    if (item.outletVetted === true) return true;
    // 식별 정보가 없는 옛 스냅샷·단위 시험 재료는 Tier 1 자체를 믿는다
    if (!item.source && !item.publisher && !item.link) return true;
    return isVettedOutlet(item.publisher || item.source || "", item.link ?? "");
  }
  if (item.trustTier === 2) {
    return Boolean(
      intelBriefFor({
        title: item.title,
        titleKo: item.titleKo,
        summary: item.summary,
        bodyKo: item.bodyKo,
        link: item.link,
        publisher: item.publisher,
        source: item.source,
      })?.securityRelevant,
    );
  }
  return false;
}

export type ConfirmableItem = Pick<NewsStreamItem, "trustTier"> &
  Partial<
    Pick<
      NewsStreamItem,
      | "id"
      | "title"
      | "titleKo"
      | "summary"
      | "bodyKo"
      | "source"
      | "publisher"
      | "link"
      | "outletVetted"
    >
  >;

/** 클러스터 안에 Tier 1 매체·검증된 1차 원문이 한 곳 이상 있는가 */
export function hasTier1CrossConfirmation(cluster: ReadonlyArray<ConfirmableItem>): boolean {
  return cluster.some(isCrossConfirmationSource);
}

/**
 * 단독 Tier 3인가 — 교차확인 없는 `trustTier === 3` 항목. 속보 피드·Flash에서 차단한다.
 * 같은 사안을 Tier 1 매체(또는 검증된 1차 원문)가 함께 보도한 클러스터는 통과한다.
 */
export function isUnconfirmedTier3Solo(
  candidate: Pick<NewsStreamItem, "trustTier">,
  cluster: ReadonlyArray<ConfirmableItem>,
): boolean {
  if (candidate.trustTier !== 3) return false;
  return !hasTier1CrossConfirmation(cluster);
}

function isTier3Solo(candidate: ConfirmableItem, cluster: ReadonlyArray<ConfirmableItem>): boolean {
  return isUnconfirmedTier3Solo(candidate, cluster);
}

/**
 * Hero에 담긴 판정으로 Tier1 교차확인 여부를 가린다 — 단독 Tier3를 Flash·수신함에서 막는 이중 방어.
 * `verdict.tier1Confirmed`가 먼저고, 그 필드가 없는 옛 스냅샷은 판정값으로 되짚는다.
 */
export function heroHasTier1Confirmation(hero: {
  trustTier: MediaTrustTier;
  verdict?: { verdict: string; tier1Confirmed?: boolean } | null;
  heroStatus?: string | null;
}): boolean {
  if (hero.trustTier !== 3) return true;
  const verdict = hero.verdict;
  if (verdict?.tier1Confirmed === true) return true;
  if (verdict?.tier1Confirmed === false) return false;
  if (verdict?.verdict === "confirmed") return true;
  if (verdict?.verdict === "likely" && hero.heroStatus !== "unverified") return true;
  return false;
}

/** 같은 사안 묶음에서 뺄 제목 낱말 — 어느 기사에나 붙는 말 */
const STORY_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "after", "amid", "over", "into",
  "says", "said", "say", "report", "reports", "reportedly", "news", "live", "update", "updates",
  "new", "has", "have", "had", "will", "are", "was", "were", "its", "his", "her", "their",
  "not", "but", "out", "about", "against", "between", "under", "more", "than", "also", "just",
  "now", "today", "yesterday", "official", "officials", "source", "sources", "could", "would",
  "should", "may", "might", "can", "who", "what", "when", "where", "why", "how", "most",
  "한", "이", "그", "저", "및", "등", "위해", "대한", "관련", "오늘", "방금", "속보", "단독", "보도", "발표",
]);

function storyTokenSet(text: string): Set<string> {
  const out = new Set<string>();
  const tokens = text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const token of tokens) {
    if (/^[a-z0-9]+$/i.test(token)) {
      if (token.length >= 4 && !STORY_STOPWORDS.has(token)) out.add(token);
    } else if (token.length >= 2 && !STORY_STOPWORDS.has(token)) {
      out.add(token);
    }
  }
  return out;
}

type StoryMark = { title: string; tokens: Set<string>; mark: ReturnType<typeof eventTextMark> };

function storyMarkOf(item: ConfirmableItem): StoryMark {
  const title = [item.title, item.titleKo]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .trim();
  return { title, tokens: storyTokenSet(title), mark: eventTextMark(title) };
}

/**
 * 두 기사가 같은 사안인가 — 기존 사건 표식(희귀 지명 또는 당사자×행위, `eventScenarios`)이
 * 맞거나, 제목의 고유 낱말이 둘 이상 겹치면 같은 사안으로 본다.
 * 나라 이름 하나만 겹치는 정도로는 묶지 않는다.
 */
function isSameStory(a: StoryMark, b: StoryMark): boolean {
  if (!a.title || !b.title) return false;
  if (marksSameEvent(a.mark, b.mark)) return true;
  let shared = 0;
  for (const token of a.tokens) if (b.tokens.has(token)) shared += 1;
  return shared >= 2;
}

/**
 * 목록에서 교차확인 없는 단독 Tier 3 항목을 뺀다.
 * Tier 1 매체·검증된 1차 원문이 같은 사안을 함께 보도한 Tier 3는 남긴다.
 */
export function dropUnconfirmedTier3Solo<T extends ConfirmableItem>(items: T[]): T[] {
  if (!items.some((item) => item.trustTier === 3)) return items;
  const confirmers = items.filter(isCrossConfirmationSource);
  if (confirmers.length === 0) {
    const kept = items.filter((item) => item.trustTier !== 3);
    return kept.length === items.length ? items : kept;
  }
  const confirmerMarks = confirmers.map(storyMarkOf);
  const kept = items.filter((item) => {
    if (item.trustTier !== 3) return true;
    const mine = storyMarkOf(item);
    return confirmerMarks.some((confirmer) => isSameStory(mine, confirmer));
  });
  return kept.length === items.length ? items : kept;
}

/**
 * 페이로드에서 교차확인 없는 단독 Tier 3를 덜어 낸다 — 캐시 사본(최대 2시간) 정리용.
 * 뺄 것이 없으면 받은 객체를 그대로 돌려준다.
 */
export function dropUnconfirmedTier3FromPayload(payload: NewsStreamPayload): NewsStreamPayload {
  const all: NewsStreamItem[] = [
    ...(payload.hero ? [payload.hero] : []),
    ...(payload.flashHeroes ?? []),
    ...payload.verified,
    ...payload.stateMedia,
  ];
  if (!all.some((item) => item.trustTier === 3)) return payload;
  const kept = dropUnconfirmedTier3Solo(all);
  const keptIds = new Set(kept.map((item) => item.id));
  const bad = (item: NewsStreamItem) => item.trustTier === 3 && !keptIds.has(item.id);

  const verified = payload.verified.filter((item) => !bad(item));
  const stateMedia = payload.stateMedia.filter((item) => !bad(item));
  const flashHeroes = payload.flashHeroes?.filter((item) => !bad(item));
  const heroBad = payload.hero ? bad(payload.hero) : false;
  const hero = heroBad ? (flashHeroes?.[0] ?? null) : payload.hero;

  const dropped = new Map<string, NewsStreamItem>();
  const collect = (items: NewsStreamItem[]) => {
    for (const item of items) if (bad(item)) dropped.set(item.id, item);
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

/**
 * 큰일(Impact) × 급함(Fresh)이 겹치면 최상위 후보.
 * Trust·Cluster로 승급, Tier3 단독·교차확인 부족 시 캡.
 */
export function computeBreakingGrade(
  item: NewsStreamItem,
  cluster: NewsStreamItem[],
  ageMinutes: number,
): BreakingGradeResult {
  const impact = scoreImpact(item);
  const fresh = scoreFresh(ageMinutes);
  const trust = scoreTrust(item, cluster);
  const clusterPts = scoreCluster(cluster);

  // 큰일×급함 코어
  let raw = impact + fresh;
  if (impact >= 3 && fresh >= 2) raw += 2; // 겹침 보너스 → S 후보
  raw += trust + clusterPts;

  let grade = Math.min(10, Math.max(1, Math.round(raw))) as BreakingGrade;

  // 찌라시 단독 천장
  if (isTier3Solo(item, cluster)) {
    grade = Math.min(grade, TIER3_GRADE_CAP) as BreakingGrade;
  }

  // S는 Tier1 교차확인(서로 다른 Tier1 매체 ≥2) 필수
  if (grade >= S_GRADE_MIN && tier1Count(cluster) < 2) {
    grade = Math.min(grade, A_GRADE_MIN + 2) as BreakingGrade; // max 8 → A
  }

  const rank = breakingRankFromGrade(grade);
  return {
    grade,
    rank,
    axes: { impact, fresh, trust, cluster: clusterPts },
    urgencyScore: grade * 10,
  };
}

export function shouldEmitBreakingSos(rank: BreakingUiRank | undefined | null): boolean {
  return rank === "S";
}

/** 테스트·디버그용 */
export function describeBreakingGrade(result: BreakingGradeResult): string {
  const { grade, rank, axes } = result;
  return `G${grade}/${rank} I${axes.impact} F${axes.fresh} T${axes.trust} C${axes.cluster}`;
}

export type { MediaTrustTier };
