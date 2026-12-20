/**
 * 회색지대 드론·영공 침범 & NATO 4·5조·동맹 조약 공식 발동 신호 (순수 함수만 둔다).
 *
 * 추가 유료 API 0원 — 이미 받아 둔 뉴스 속보·공식 발표의 제목·요약만 읽는다.
 *
 * 갈래는 둘이다.
 *  A. greyzone_drone_incursion — 회색지대 드론·영공/ADIZ 침범
 *     비교전국·접경국 영공 침범, ADIZ 월선, 공항·원전·군기지·핵심 인프라 상공의
 *     미확인 드론 출현과 공역 폐쇄·대응(NOTAM·운항 중단 포함)만. 우크라이나·중동의
 *     일상 소모전 드론 공습(Belgorod·frontline FPV·Shahed 타격 등)은 뺀다.
 *  B. alliance_treaty_trigger — NATO 4·5조 및 동맹 조약 공식 소집·발동
 *     NATO Article 4/5, North Atlantic Council(NAC) 긴급 회의, 상호방위조약
 *     (한미·미일·미필리핀 등), CSTO Article 4의 실제 공식 요청·소집·발동 행위만.
 *     「analysts warn」「could trigger」「가능성 제기」「우려」「전망」 같은 추측·논평은
 *     무조건 버린다.
 *
 * 트레이더 관점의 3단 상태(`phase`)
 *  - leading     : 시장 반응 직전 단계 — NATO 4조 협의 요청·NAC 긴급 소집, 공항·정유/가스/
 *                  원전/항만 상공 드론 출현으로 인한 실제 폐쇄·운항 중단·NOTAM, ADIZ 월선.
 *  - triggered   : 공식 발동 — NATO 5조 발동, 상호방위조약 발동, CSTO 4조 발동.
 *  - deescalation: 공식 완화 — NATO·정부 당국이 「5조 적용 대상 아님 / 우발적·의도적 공격
 *                  아님」으로 선을 긋는 공식 발표. (추측·칼럼은 여전히 차단)
 *
 * 매체 가드
 *  - 루머·타블로이드(`rumorTabloidNoise`)와 소셜·블로그 주소는 뺀다.
 *  - Tier 3(국영·당사자 언론)는 뺀다. 다만 정부·군·동맹 공식 도메인(officialSiteFromHost)의
 *    1차 발표는 그 자체가 행위 주체의 기록이므로 통과시킨다.
 *  - 그 밖에는 `isVettedOutlet`(Tier 1~2 확인 매체)만 통과시킨다.
 *
 * 출력에는 투자 권유·매수·매도·추천·수혜주 표현을 0건으로 둔다. 판정은 보도에 적힌 사실
 * 낱말만 보고 미래를 예측하지 않는다. `relatedSymbols`는 가격 반응을 대조하기 위한 참고
 * 심볼일 뿐이다.
 */

import { extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { officialSiteFromHost } from "@/lib/officialSites";
import type { NewsStreamItem } from "@/lib/news/types";
import { issueMatchOf, prepareMarket } from "@/lib/polymarket/newsLinks";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";

export type AllianceGreyzoneKind = "greyzone_drone_incursion" | "alliance_treaty_trigger";

export type AllianceGreyzoneSeverity = "elevated" | "high" | "critical";

/** 트레이더 관점의 3단 상태 — 선행 협의·폐쇄 / 공식 발동 / 공식 완화 */
export type AllianceGreyzonePhase = "leading" | "triggered" | "deescalation";

/** 연관 참고 심볼을 고르는 권역 */
export type AllianceGreyzoneTheater = "europe-nato" | "east-asia" | "gulf-red-sea" | "global";

export type AllianceGreyzoneInput = {
  title?: string | null;
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
  link?: string | null;
  url?: string | null;
  source?: string | null;
  publisher?: string | null;
  sourceLabel?: string | null;
  category?: string | null;
  outletVetted?: boolean | null;
  trustTier?: number | null;
};

export type AllianceGreyzoneSignal = {
  kind: AllianceGreyzoneKind;
  badgeKo: string;
  badgeEn: string;
  severity: AllianceGreyzoneSeverity;
  /** leading(선행) · triggered(공식 발동) · deescalation(공식 완화) */
  phase: AllianceGreyzonePhase;
  summaryKo: string;
  summaryEn: string;
  sourceUrl: string;
  matchedRule: string;
  /** 연관 참고 심볼 권역 */
  theater: AllianceGreyzoneTheater;
  /** 가격 반응 대조용 참고 심볼 — 투자 권유 아님 */
  relatedSymbols: readonly string[];
};

export type AllianceGreyzoneObserved = {
  id: string;
  signal: AllianceGreyzoneSignal;
  titleKo: string;
  titleEn: string;
  sourceLabel: string;
  /** epoch ms — 없으면 null */
  at: number | null;
  /** 마켓 매칭용 원문 글 — 제목(한/영)+요약 */
  matchText: string;
};

export type AllianceGreyzoneMarketRef = {
  venue: "polymarket" | "kalshi";
  question: string;
  url: string;
  probability: number | null;
};

export const ALLIANCE_GREYZONE_BADGE: Record<AllianceGreyzoneKind, { ko: string; en: string }> = {
  greyzone_drone_incursion: { ko: "회색지대 영공·드론", en: "Grey-zone airspace · drone" },
  alliance_treaty_trigger: { ko: "동맹 조약·NATO 4·5조", en: "Alliance treaty · NATO Art. 4–5" },
};

/** 카드에서 한눈에 띄는 강조 칩에 쓰는 짧은 이름 */
export const ALLIANCE_GREYZONE_CHIP: Record<AllianceGreyzoneKind, { ko: string; en: string }> = {
  greyzone_drone_incursion: { ko: "영공·드론 회색지대 신호", en: "AIRSPACE · DRONE SIGNAL" },
  alliance_treaty_trigger: { ko: "동맹 조약 발동 공식 신호", en: "TREATY TRIGGER SIGNAL" },
};

export const ALLIANCE_GREYZONE_PHASE_LABEL: Record<AllianceGreyzonePhase, { ko: string; en: string }> = {
  leading: { ko: "선행 협의·폐쇄", en: "LEADING · CONSULT/CLOSURE" },
  triggered: { ko: "공식 발동", en: "OFFICIAL TRIGGER" },
  deescalation: { ko: "공식 완화", en: "DE-ESCALATION" },
};

export const ALLIANCE_GREYZONE_PHASE_HINT: Record<AllianceGreyzonePhase, { ko: string; en: string }> = {
  leading: {
    ko: "시장 반응 직전 단계 — 협의 요청·긴급 소집·공역/공항 폐쇄",
    en: "Step just before the market move — consultation request, emergency convening, airspace/airport closure",
  },
  triggered: {
    ko: "공식 발동 단계 — 조약 조항 적용 행위 보도",
    en: "Official trigger — reported activation of the treaty clause",
  },
  deescalation: {
    ko: "공식 완화 — 당국이 적용 대상·공격이 아니라고 선을 그음",
    en: "Official de-escalation — authorities rule out coverage or an attack",
  },
};

export const ALLIANCE_GREYZONE_THEATER_LABEL: Record<AllianceGreyzoneTheater, { ko: string; en: string }> = {
  "europe-nato": { ko: "유럽·NATO", en: "Europe · NATO" },
  "east-asia": { ko: "동아시아", en: "East Asia" },
  "gulf-red-sea": { ko: "걸프·홍해", en: "Gulf · Red Sea" },
  global: { ko: "글로벌", en: "Global" },
};

/**
 * 사건과 구조적으로 맞물리는 참고 심볼(가격 반응 대조용).
 * 매수·매도·추천·수혜주 안내가 아니다.
 */
export const ALLIANCE_GREYZONE_THEATER_SYMBOLS: Record<AllianceGreyzoneTheater, readonly string[]> = {
  "europe-nato": ["^VIX", "TTF", "BZ=F", "RHM.DE", "LMT"],
  "east-asia": ["TSM", "005930.KS", "012450.KS"],
  "gulf-red-sea": ["CL=F", "BZ=F", "^OVX"],
  global: ["^VIX", "CL=F", "BZ=F", "LMT"],
};

export const ALLIANCE_GREYZONE_SYMBOL_NOTE = {
  ko: "가격 반응 대조용 참고 심볼 · 투자 권유·추천 아님",
  en: "Reference symbols to compare price reaction · not investment advice or a recommendation",
} as const;

export const ALLIANCE_GREYZONE_SYMBOL_NOTE_SHORT = {
  ko: "참고 심볼 · 투자 권유 아님",
  en: "Ref only · not investment advice",
} as const;

export const ALLIANCE_GREYZONE_PANEL_TITLE = {
  ko: "회색지대 드론·영공 침범 · NATO 4·5조 신호",
  en: "Grey-zone drone · airspace incursion & NATO Art. 4/5 signals",
} as const;

export const ALLIANCE_GREYZONE_EMPTY = {
  ko: "현재 관측된 회색지대 침범·동맹 조약 발동 공식 신호 없음",
  en: "No grey-zone incursion or alliance-treaty activation signal observed right now",
} as const;

export const ALLIANCE_GREYZONE_CAVEAT = {
  ko: "검증 매체 보도와 공식 1차 발표의 사실 낱말만 봅니다. 추측·논평·루머·Tier 3 국영 매체는 제외하며, 투자 권유가 아닙니다.",
  en: "Reads factual wording only from vetted-outlet reports and official primary releases. Speculation, commentary, rumours and Tier 3 state media are excluded. Not investment advice.",
} as const;

/* ─────────────────────────── 매체 가드 ─────────────────────────── */

/**
 * `미확인 드론`·`무인기 침투`는 회색지대의 정상 사실 표현이다.
 * `rumorTabloidNoise`의 제목 필터는 「미확인」을 루머 표지로 보므로, 이 표현만
 * 검사용 제목에서 걷어 내 오탐 차단을 피한다. (다른 「미확인 …」 표지는 그대로 막힌다)
 */
function stripBenignDronePhrases(text: string): string {
  return text
    .replace(/미확인\s*(?=드론|무인기|항공기|비행체|물체)/g, "")
    .replace(/\bunidentified\s+(?=(?:drones?|uavs?|unmanned\s+(?:aerial\s+)?(?:vehicles?|aircraft)))/gi, "");
}

const TIER3_OUTLET_NAMES =
  /\b(?:tass|ria\s+novosti|rt|sputnik|xinhua|global\s+times|kcna|korea\s+central\s+news\s+agency|cctv|cgtn|press\s+tv|irna|fars|tasnim|bernama|antaranews)\b|타스|스푸트니크|신화통신|글로벌\s*타임스|조선중앙통신|중앙통신|CCTV|CGTN|이르나|파르스|타스님|이라놉|베르나마|안타라/i;

function isTier3Outlet(outlet: string, link: string): boolean {
  const host = extractHostname(link);
  if (
    host &&
    /(?:^|\.)(?:tass\.com|tass\.ru|rt\.com|sputnik\w*\.\w+|xinhuanet\.com|news\.cn|globaltimes\.cn|kcna\.kp|irna\.ir|farsnews\.ir|tasnimnews\.com)$/i.test(
      host,
    )
  ) {
    return true;
  }
  return TIER3_OUTLET_NAMES.test(outlet);
}

function isVettedGreyzoneSource(input: AllianceGreyzoneInput, link: string): boolean {
  const outlet = (input.publisher ?? input.sourceLabel ?? input.source ?? "").trim();
  const host = extractHostname(link);

  if (
    isRumorTabloidNoise({
      title: stripBenignDronePhrases(input.title ?? ""),
      titleKo: stripBenignDronePhrases(input.titleKo ?? ""),
      link,
      source: input.source ?? null,
      publisher: input.publisher ?? input.sourceLabel ?? null,
      category: input.category ?? null,
      outletVetted: typeof input.outletVetted === "boolean" ? input.outletVetted : undefined,
    })
  ) {
    return false;
  }

  if (host && isNonDeskHost(host)) return false;
  if (input.outletVetted === false) return false;

  // 정부·군·동맹 공식 도메인의 1차 발표는 행위 주체 자신의 기록이다.
  const official = host ? officialSiteFromHost(host) : null;
  if (official) return true;

  // Tier 3(국영·당사자 언론)는 공식 도메인이 아니면 뺀다.
  if (typeof input.trustTier === "number") {
    if (input.trustTier > 2) return false;
  } else if (outlet) {
    // Tier 정보가 없는 옛 스냅샷은 이름·주소로 다시 가린다(국영 매체 차단).
    if (isTier3Outlet(outlet, link)) return false;
  }

  if (input.outletVetted === true) return true;
  if (!outlet) return false;
  return isVettedOutlet(outlet, link);
}

/* ─────────────────────────── 추측·논평 가드 ─────────────────────────── */

/** 추측·논평·해설 — 갈래와 무관하게 무조건 버린다. */
const COMMENTARY_SPECULATION_RE = new RegExp(
  [
    // 「analysts warn」 「experts say」 「observers fear」 — 전문가·논평가 이름 자체도 해설 표지
    "\\b(?:analysts?|experts?|observers?|commentators?|pundits?|critics?|scholars?|columnists?)\\b",
    // 「could trigger」 「might invoke」 「would be activated」
    "\\b(?:could|might|may|would|can)\\s+(?:be\\s+|still\\s+|yet\\s+|now\\s+|also\\s+)?(?:trigger\\w*|invok\\w*|activat\\w*|convene\\w*|spark\\w*|lead\\s+to|prompt\\w*|set\\s+off)\\b",
    // 「fears of」 「concerns over」 「fears grow」
    "\\b(?:fears?|concerns?)\\s+(?:of|over|that|grow|grows|growing|mount|mounts|mounting|rise|rises|rising|spread|spreading)\\b",
    "\\b(?:raises?|raising|sparks?|sparking|fuels?|fueling|fuelling|fans?|fanning)\\s+(?:fears?|concerns?|speculation)\\b",
    // 「opinion」 「commentary」 「analysis」 「what if」 「speculation」
    "\\b(?:opinion|commentary|editorial|column|op-?ed|analysis|explainer|speculat\\w*|outlook|debate|what\\s+if|potentially|possibly|probably|likely\\s+to|expected\\s+to|set\\s+to|weighs?|weighing|considering|pressure\\s+grows?|calls?\\s+grow|urges?|urged|should)\\b",
    // 한국어 — 가능성·우려·전망·추측·논평·전문가
    "가능성|우려|전망|관측|예상|추측|논평|사설|칼럼|전문가|분석가|제기|촉구|논란|할\\s*수\\s*(?:있다|있을|있습니다|도)|될\\s*것\\s*같|것으로\\s*(?:보인|예상|전망)",
  ].join("|"),
  "i",
);

/** 발동 오탐을 막는 부정문 — 공식 완화(별도 상태)에서 다시 쓰인다. */
const NEGATION_RE = new RegExp(
  [
    "\\b(?:no\\s+plans?\\s+to\\s+(?:invoke|trigger|activate)|will\\s+not\\s+(?:invoke|trigger|activate)|won'?t\\s+(?:invoke|trigger|activate)|would\\s+not\\s+(?:invoke|trigger|activate)|ruled?\\s+out|unlikely|not\\s+(?:be\\s+)?(?:trigger\\w*|invok\\w*|activat\\w*)|does\\s+not\\s+(?:meet|constitute|trigger|qualify|invoke|apply)|doesn'?t\\s+(?:meet|constitute|trigger|qualify|invoke|apply)|not\\s+(?:applicable|covered))\\b",
    "않는다|않을|않기|계획\\s*없|부인|반박|해당\\s*없|적용\\s*대상\\s*아님|적용되지\\s*않",
  ].join("|"),
  "i",
);

/* ─────────────────────────── 갈래 A — 회색지대 ─────────────────────────── */

const AIRSPACE_VIOLATION_RE =
  /\bairspace\s+(?:violation|violations|incursion|incursions|breach|breaches|intrusion|intrusions|penetration|penetrations)\b|\bviolat(?:e|ed|es|ing)\s+(?:[a-z][a-z'-]*\s+){0,3}airspace\b|\bairspace\s+(?:was|is|has\s+been|were)\s+violated\b|\bviolation\s+of\s+(?:[a-z][a-z'-]*\s+){0,3}airspace\b/i;

const AIRSPACE_VIOLATION_KO_RE =
  /영공\s*(?:침범|침입|위반)|영공을?\s*(?:침범|침입|위반)|(?:침범|침입|위반)[^.\n]{0,8}영공/;

const ADIZ_TOKEN_RE = /\bADIZ\b|\bair\s+defen[cs]e\s+identification\s+zone\b/i;
const ADIZ_MOVEMENT_RE =
  /\b(?:incursion|incursions|intrusion|intrusions|violat(?:e|ed|es|ing)|enter(?:ed|s|ing)?|cross(?:ed|es|ing)?|penetrat(?:e|ed|es|ing)|scrambl(?:e|ed|es|ing)|intercept(?:ed|s|ing)?|shadow(?:ed|s|ing)?|tail(?:ed|s|ing)?|sorties?|incurs\w*)\b/i;

const ADIZ_KO_TOKEN_RE = /방공식별구역/;
const ADIZ_KO_MOVEMENT_RE = /침범|침입|진입|월선|무인기|드론|군용기|항공기|출현|포착|초계|요격|격추|월경/;

const DRONE_TOKEN_RE =
  /\b(?:drones?|uavs?|unmanned\s+(?:aerial\s+)?(?:vehicles?|aircraft|systems?)|quadcopters?)\b/i;
const DRONE_TOKEN_KO_RE = /드론|무인기|무인\s*항공기/;

const INFRA_TOKEN_RE =
  /\b(?:airports?|airfields?|air\s*bases?|military\s+bases?|naval\s+bases?|nuclear\s+(?:power\s+)?(?:plants?|facility|facilities|reactors?)|refiner(?:y|ies)|oil\s+(?:terminal|refiner(?:y|ies)|facility|facilities)|lng\s+(?:terminal|plant|facility)|gas\s+(?:terminal|plant|facility|facilities)|power\s+plants?|substations?|critical\s+infrastructure|ports?|radar\s+(?:sites?|stations?)|missile\s+(?:sites?|bases?)|government\s+buildings?|parliament)\b/i;
const INFRA_TOKEN_KO_RE =
  /공항|군\s*기지|군기지|원전|원자력\s*발전소|발전소|정유소|정유\s*공장|가스\s*터미널|LNG\s*(?:터미널|기지)|변전소|핵심\s*인프라|항만|레이더\s*기지|미사일\s*기지|해군\s*기지|정부\s*청사|국회|\bLNG\b/i;

const DRONE_EVENT_RE =
  /\b(?:unidentified|unknown|mystery|suspected)\s+(?:drones?|uavs?|unmanned\s+(?:aerial\s+)?(?:vehicles?|aircraft))\b|\bdrones?\s+(?:spotted|sighted|seen|detected|reported|flying)\b|\b(?:spotted|sighted|seen|detected|reported)\s+(?:drones?|uavs?)\b|\bdrone\s+(?:incursion|intrusion|overflight|activity)\b|\b(?:airport|airfields?|airspace|air\s*bases?|nuclear\s+(?:plant|facility)|port)\s+(?:closed|shut|suspended|halted|restricted)\b|\b(?:flights?|operations?)\s+(?:halted|suspended|diverted|grounded)\b[\s\S]{0,80}\b(?:drones?|uavs?)\b/i;

const DRONE_EVENT_KO_RE =
  /미확인\s*(?:드론|무인기)|(?:드론|무인기)[은는이가을를도의]?\s*(?:출현|포착|침투|진입|월선|침범|소동)|(?:출현|포착|침투|진입|격추|요격|월선)[^.\n]{0,12}(?:드론|무인기)|(?:공항|공역|군기지|원전|항만)[^.\n]{0,14}(?:폐쇄|운항\s*중단|통제|제한)/;

const NOTAM_RE = /\bNOTAM\b|공역\s*폐쇄|운항\s*중단/i;

/**
 * 우크라이나·중동 등 실제 교전 지역의 일상 소모전 표지.
 * 이 표지가 있으면 회색지대 침범이 아니라 전장 타격 기사로 본다.
 */
const ACTIVE_WAR_ATTRITION_RE =
  /\b(?:belgorod|kursk|donetsk|luhansk|kharkiv|kherson|zaporizh\w*|pokrovsk|bakhmut|avdiivka|frontline|front[\s-]line|first[\s-]person\s+view|fpv|kamikaze|shahed|lancet|battlefield|trench|shelling|artillery)\b|벨고로드|쿠르스크|도네츠크|루한스크|하르키우|헤르손|자포리자|포크롭스크|바흐무트|전선|1인칭\s*시점|FPV|자폭\s*드론|샤헤드|참호|포격/i;

/** 인프라를 향한 실제 타격(드론 공습·폭격)은 회색지대 출현이 아니라 전쟁 타격이다. */
const KINETIC_STRIKE_RE =
  /\b(?:airstrike|air\s+strike|strikes?|struck|hits?|hit|attack(?:ed|s|ing)?|bomb(?:ed|ing)?|blast|explosion|destroy(?:ed|s)?|damaged?|target(?:ed|s)?|downed)\b|공습|타격|폭격|피격|폭발|파괴|손상/i;

/* ─────────────────────────── 갈래 B — 동맹 조약 ─────────────────────────── */

const NATO_TOKEN_RE = /\b(?:NATO|North\s+Atlantic\s+Treaty\s+Organization|North\s+Atlantic\s+Alliance)\b|나토|북대서양조약(?:기구)?/i;

const ARTICLE4_RE = /\barticle\s*(?:4|four|IV)\b|제?\s*4\s*조/i;
const ARTICLE5_RE = /\barticle\s*(?:5|five|V)\b|제?\s*5\s*조/i;

const ARTICLE_ACTION_RE =
  /\b(?:invok(?:e|ed|es|ing)|invocation|request(?:ed|s|ing)?|trigger(?:ed|s|ing)?|activat(?:e|ed|es|ing)|conven(?:e|ed|es|ing)|call(?:ed|s|ing)?|hold(?:s|ing)?|held|start(?:ed|s|ing)?|begin|began|begins|initiat(?:e|ed|es|ing)|enter(?:ed|s)?\s+(?:into\s+)?(?:force|consultations?)|consultations?)\b/i;

const ARTICLE_ACTION_KO_RE = /발동|소집|요청|협의|적용|개시|개최|긴급\s*(?:회의|소집|협의)/;

const NAC_TOKEN_RE = /\b(?:North\s+Atlantic\s+Council|NAC)\b|북대서양이사회/i;
const NAC_EMERGENCY_RE = /\b(?:emergency|extraordinary|special)\b[^.!?\n]{0,40}\b(?:meeting|session|summit)\b/i;
const NAC_EMERGENCY_KO_RE = /(?:긴급|임시)\s*(?:회의|소집|회동)/;

const MUTUAL_DEFENSE_RE =
  /\b(?:mutual\s+defen[cs]e\s+treaty|mutual\s+defen[cs]e\s+pact|mutual\s+defen[cs]e|US-?ROK\s+Mutual\s+Defen[cs]e|US-?Japan\s+(?:Security\s+Treaty|Mutual\s+Defen[cs]e)|US-?Philippines?\s+Mutual\s+Defen[cs]e|U\.?S\.?-?(?:South\s+Korea|Japan|Philippines)\s+(?:Mutual\s+Defen[cs]e|Security\s+Treaty)|MDT)\b|상호방위\s*조약|한미\s*상호방위|미일\s*(?:안보\s*조약|상호방위)|미[\s-]*필리핀\s*상호방위/i;

const CSTO_TOKEN_RE =
  /\b(?:CSTO|Collective\s+Security\s+Treaty\s+Organization|Collective\s+Security\s+Treaty\s+Organisation)\b|집단안보조약기구|집단\s*안보\s*조약\s*기구/i;

/* ─────────────────────────── 공식 완화(De-escalation) ─────────────────────────── */

const DEESCALATION_CLAIM_RE = new RegExp(
  [
    // 「not an attack」 「not an act of war」 「not an Article 5 issue」
    "\\bnot\\s+(?:an?\\s+|the\\s+)?(?:armed\\s+)?attack(?:\\s+on\\s+(?:nato|the\\s+alliance|allies))?\\b",
    "\\bnot\\s+(?:an?\\s+)?act\\s+of\\s+war\\b",
    "\\bnot\\s+(?:an?\\s+)?attack\\s+on\\s+(?:nato|the\\s+alliance|allies|alliance\\s+territory)\\b",
    "\\bnot\\s+(?:an?\\s+)?article\\s*(?:4|5|iv|v)\\s+(?:issue|matter|case|trigger)\\b",
    // 「Article 5 not applicable」 「does not trigger Article 5」 「does not meet the threshold」
    "\\b(?:article\\s*(?:4|5|iv|v)|mutual\\s+defen[cs]e(?:\\s+treaty)?)\\s+(?:is\\s+|was\\s+|does\\s+not\\s+)?not\\s+(?:applicable|triggered|invoked|activated|relevant|warranted|needed|met)\\b",
    "\\b(?:article\\s*(?:4|5|iv|v)|mutual\\s+defen[cs]e(?:\\s+treaty)?)\\s+(?:does\\s+not|doesn'?t|will\\s+not|won'?t|would\\s+not|wouldn'?t)\\s+(?:apply|trigger|be\\s+invoked|be\\s+triggered|be\\s+activated)\\b",
    "\\b(?:does\\s+not|doesn'?t|did\\s+not|didn'?t)\\s+(?:meet|constitute|trigger|qualify|invoke|apply|reach)\\b[^.!?\\n]{0,40}\\b(?:article\\s*(?:4|5|iv|v)|attack|threshold|mutual\\s+defen[cs]e)?\\b",
    "\\bnot\\s+(?:applicable|covered|warranted|relevant)\\b",
    // 「accidental / stray / unintentional drone」 「not deliberate」
    "\\b(?:accidental|inadvertent|unintentional|stray|errant|off[- ]course)\\s+(?:drone|uav|aircraft|incursion|intrusion|flight|violation|crash|object)\\b",
    "\\b(?:drone|uav|aircraft|incursion|intrusion|violation|object|crash)\\s+(?:was|is|were|appears?\\s+to\\s+be)\\s+(?:accidental|inadvertent|unintentional|stray|not\\s+(?:deliberate|intentional|hostile|an?\\s+attack))\\b",
    "\\bnot\\s+(?:deliberate|intentional|hostile|a\\s+targeted\\s+attack|an?\\s+attack)\\b",
    "\\bno\\s+(?:evidence|indication|sign)\\s+of\\s+(?:intent|hostile|attack|deliberate|state\\s+involvement)\\b",
    "\\bno\\s+plans?\\s+to\\s+(?:invoke|trigger|activate)\\b",
    "\\b(?:will\\s+not|won'?t|would\\s+not|wouldn'?t)\\s+(?:invoke|trigger|activate)\\b",
    "\\bruled?\\s+out\\s+(?:an?\\s+)?(?:attack|article\\s*(?:4|5)|mutual\\s+defen[cs]e)\\b",
    "\\bdownplayed\\b",
    // 한국어
    "적용\\s*대상\\s*아님|적용되지\\s*않|적용\\s*안\\s*됨|해당\\s*없|해당되지\\s*않|의도적(?:인)?\\s*(?:공격|침범)?\\s*아님|의도적이지\\s*않|우발적|미의도|공격\\s*아님|공격이\\s*아니|발동\\s*대상\\s*아님|발동\\s*대상이\\s*아니|발동\\s*하지\\s*않|발동\\s*안\\s*함|계획\\s*없|선을\\s*긋|일축",
  ].join("|"),
  "i",
);

const OFFICIAL_ACTOR_RE =
  /\b(?:NATO|North\s+Atlantic\s+Council|NAC|government|governments?|ministry|ministries|defen[cs]e\s+ministry|foreign\s+ministry|state\s+department|spokesperson|spokesman|spokeswoman|spokespeople|official|officials|authorities|prime\s+minister|prime\s+ministry|president|presidential\s+office|minister|chancellor|Pentagon|White\s+House|Kremlin)\b|정부|국방부|외교부|대변인|당국|장관|총리|대통령|대통령실|국무원|북대서양조약기구|나토|합동참모본부|합참|군\s*당국|백악관|국무부|펜타곤/i;

/* ─────────────────────────── 참고 심볼 권역 판정 ─────────────────────────── */

const EAST_ASIA_RE =
  /\b(?:taiwan|taiwanese|china|chinese|pla|plaaf|japan|japanese|jsdf|south\s+korea|north\s+korea|dprk|rok|korea|korean|senkaku|okinawa|east\s+china\s+sea|south\s+china\s+sea|yellow\s+sea|adiz|hanmi|us-?rok|us-?japan)\b|대만|중국|일본|한국|북한|남북|서해|동해|남중국해|동중국해|방공식별구역|한미|미일|주한미군/i;

const GULF_RED_SEA_RE =
  /\b(?:gulf|persian\s+gulf|hormuz|strait\s+of\s+hormuz|red\s+sea|bab\s+el[\s-]?mandeb|houthi\w*|yemen|saudi|uae|emirates|qatar|bahrain|kuwait|oman|iran|iranian|iraq|gulf\s+of\s+aden)\b|중동|홍해|호르무즈|후티|예멘|사우디|아랍에미리트|카타르|이란|이라크|페르시아만|걸프/i;

const EUROPE_NATO_RE =
  /\b(?:nato|europe|european|poland|polish|romania|romanian|baltic|latvia|latvian|lithuania|lithuanian|estonia|estonian|finland|finnish|sweden|swedish|norway|norwegian|denmark|danish|copenhagen|oslo|stockholm|germany|german|france|french|united\s+kingdom|britain|british|netherlands|dutch|belgium|moldova|turkey|türkiye|turkish|north\s+atlantic\s+council|nac|csto|armenia|russia|russian|belarus|black\s+sea)\b|유럽|나토|폴란드|루마니아|발트|라트비아|리투아니아|에스토니아|핀란드|스웨덴|노르웨이|덴마크|코펜하겐|오슬로|스톡홀름|독일|프랑스|영국|네덜란드|벨기에|몰도바|튀르키예|터키|북대서양이사회|집단안보조약기구|아르메니아|러시아|벨라루스|흑해/i;

function detectTheater(text: string): AllianceGreyzoneTheater {
  if (EAST_ASIA_RE.test(text)) return "east-asia";
  if (GULF_RED_SEA_RE.test(text)) return "gulf-red-sea";
  if (EUROPE_NATO_RE.test(text)) return "europe-nato";
  return "global";
}

/* ─────────────────────────── 규칙 정의 ─────────────────────────── */

type GreyRule = {
  id: string;
  /** airspace: 영공 침범 / adiz: 방공식별구역 / infra: 인프라 드론 출현·폐쇄 */
  category: "airspace" | "adiz" | "infra";
  severity: AllianceGreyzoneSeverity;
};

const GREY_RULE_AIRSPACE: GreyRule = {
  id: "greyzone:airspace_violation",
  category: "airspace",
  severity: "high",
};
const GREY_RULE_ADIZ: GreyRule = {
  id: "greyzone:adiz_incursion",
  category: "adiz",
  severity: "elevated",
};
const GREY_RULE_INFRA: GreyRule = {
  id: "greyzone:drone_infrastructure",
  category: "infra",
  severity: "high",
};

type TreatyRule = {
  id: string;
  severity: AllianceGreyzoneSeverity;
  phase: AllianceGreyzonePhase;
};

const TREATY_RULE_NATO5: TreatyRule = {
  id: "alliance:nato_article_5",
  severity: "critical",
  phase: "triggered",
};
const TREATY_RULE_NATO4: TreatyRule = {
  id: "alliance:nato_article_4",
  severity: "high",
  phase: "leading",
};
const TREATY_RULE_NAC: TreatyRule = {
  id: "alliance:nac_emergency",
  severity: "high",
  phase: "leading",
};
const TREATY_RULE_MDT: TreatyRule = {
  id: "alliance:mutual_defense_treaty",
  severity: "high",
  phase: "triggered",
};
const TREATY_RULE_CSTO4: TreatyRule = {
  id: "alliance:csto_article_4",
  severity: "high",
  phase: "triggered",
};
const TREATY_RULE_DEESCALATION: TreatyRule = {
  id: "alliance:official_deescalation",
  severity: "elevated",
  phase: "deescalation",
};

const GREY_SUMMARY: Record<string, { ko: string; en: string }> = {
  [GREY_RULE_AIRSPACE.id]: {
    ko: "비교전국·접경국 영공 침범 보도가 감지됐습니다. 공식 발표와 교차 보도로 확인이 필요합니다.",
    en: "Reported airspace violation by a non-belligerent or border state. Verify against official statements and cross-coverage.",
  },
  [GREY_RULE_ADIZ.id]: {
    ko: "방공식별구역(ADIZ) 월선·진입 보도가 감지됐습니다. 영공 침범과 구분해 읽어야 합니다.",
    en: "Reported incursion into an air defense identification zone (ADIZ), distinct from a sovereign airspace violation.",
  },
  [GREY_RULE_INFRA.id]: {
    ko: "공항·원전·군기지·핵심 인프라 상공의 미확인 드론 출현, 또는 공역 폐쇄·운항 중단·NOTAM 보도가 감지됐습니다.",
    en: "Reported unidentified drone activity over an airport, nuclear plant, military base or critical infrastructure, or a related airspace closure, flight suspension or NOTAM.",
  },
};

const TREATY_SUMMARY: Record<string, { ko: string; en: string }> = {
  [TREATY_RULE_NATO5.id]: {
    ko: "검증 매체가 NATO 5조 발동 행위를 보도했습니다. 집단방위 조항 적용 행위 보도입니다.",
    en: "A vetted-outlet report of an official NATO Article 5 invocation. Reports the collective-defence clause being activated.",
  },
  [TREATY_RULE_NATO4.id]: {
    ko: "검증 매체가 NATO 4조 협의 요청·소집 행위를 보도했습니다. 5조 발동 전 선행 협의 단계입니다.",
    en: "A vetted-outlet report of an official NATO Article 4 consultation request or convening. A leading consultation step before any Article 5 invocation.",
  },
  [TREATY_RULE_NAC.id]: {
    ko: "북대서양이사회(NAC) 긴급 회의 소집 보도가 감지됐습니다. 조약 발동 전 선행 단계입니다.",
    en: "Reported convening of an emergency North Atlantic Council (NAC) meeting. A leading step before any treaty invocation.",
  },
  [TREATY_RULE_MDT.id]: {
    ko: "검증 매체가 상호방위조약 발동·공식 요청 행위를 보도했습니다.",
    en: "A vetted-outlet report of an official invocation or request under a mutual defense treaty.",
  },
  [TREATY_RULE_CSTO4.id]: {
    ko: "CSTO(집단안보조약기구) 4조 발동·요청 행위 보도가 감지됐습니다.",
    en: "Reported official invocation or request under CSTO (Collective Security Treaty Organization) Article 4.",
  },
  [TREATY_RULE_DEESCALATION.id]: {
    ko: "NATO·정부 당국이 이번 사안을 5조 적용 대상이나 공격이 아니라고 공식적으로 선을 그었습니다. 우발적·비의도적 사안으로 분류됐다는 발표입니다.",
    en: "NATO or government authorities officially stated this is not covered by Article 5 or was not an attack. An official statement classifying the incident as accidental or non-intentional.",
  },
};

function buildSignal(
  kind: AllianceGreyzoneKind,
  severity: AllianceGreyzoneSeverity,
  phase: AllianceGreyzonePhase,
  ruleId: string,
  summary: { ko: string; en: string },
  sourceUrl: string,
  text: string,
): AllianceGreyzoneSignal {
  const badge = ALLIANCE_GREYZONE_BADGE[kind];
  const theater = detectTheater(text);
  return {
    kind,
    badgeKo: badge.ko,
    badgeEn: badge.en,
    severity,
    phase,
    summaryKo: summary.ko,
    summaryEn: summary.en,
    sourceUrl,
    matchedRule: ruleId,
    theater,
    relatedSymbols: ALLIANCE_GREYZONE_THEATER_SYMBOLS[theater],
  };
}

function detectDeescalation(text: string, sourceUrl: string): AllianceGreyzoneSignal | null {
  const allianceContext =
    NATO_TOKEN_RE.test(text) ||
    ARTICLE4_RE.test(text) ||
    ARTICLE5_RE.test(text) ||
    NAC_TOKEN_RE.test(text) ||
    MUTUAL_DEFENSE_RE.test(text) ||
    CSTO_TOKEN_RE.test(text) ||
    // 「폴란드 정부, 우발적 드론이었다」처럼 조항 이름 없이 영공·드론 사안을 당국이 정리하는 발표
    /airspace|drone|uav|incursion|intrusion|영공|드론|무인기|침범/i.test(text);
  if (!allianceContext) return null;
  if (!OFFICIAL_ACTOR_RE.test(text)) return null;
  if (!DEESCALATION_CLAIM_RE.test(text)) return null;
  return buildSignal(
    "alliance_treaty_trigger",
    TREATY_RULE_DEESCALATION.severity,
    TREATY_RULE_DEESCALATION.phase,
    TREATY_RULE_DEESCALATION.id,
    TREATY_SUMMARY[TREATY_RULE_DEESCALATION.id],
    sourceUrl,
    text,
  );
}

function detectTreaty(text: string, sourceUrl: string): AllianceGreyzoneSignal | null {
  // 발동 오탐을 막는 부정문은 공식 완화(위)에서 먼저 잡고, 여기서는 발동으로 세지 않는다.
  if (NEGATION_RE.test(text)) return null;

  const nato = NATO_TOKEN_RE.test(text);
  const action = ARTICLE_ACTION_RE.test(text) || ARTICLE_ACTION_KO_RE.test(text);

  // 1) NATO 5조 — 집단방위 발동 (공식 발동 · 가장 강한 신호)
  if (nato && ARTICLE5_RE.test(text) && action) {
    return buildSignal(
      "alliance_treaty_trigger",
      TREATY_RULE_NATO5.severity,
      TREATY_RULE_NATO5.phase,
      TREATY_RULE_NATO5.id,
      TREATY_SUMMARY[TREATY_RULE_NATO5.id],
      sourceUrl,
      text,
    );
  }

  // 2) NATO 4조 — 협의 요청·소집 (선행 단계)
  if (nato && ARTICLE4_RE.test(text) && action) {
    return buildSignal(
      "alliance_treaty_trigger",
      TREATY_RULE_NATO4.severity,
      TREATY_RULE_NATO4.phase,
      TREATY_RULE_NATO4.id,
      TREATY_SUMMARY[TREATY_RULE_NATO4.id],
      sourceUrl,
      text,
    );
  }

  // 3) 북대서양이사회(NAC) 긴급 회의 — 선행 단계
  const nac =
    (NAC_TOKEN_RE.test(text) || nato) &&
    (NAC_EMERGENCY_RE.test(text) || NAC_EMERGENCY_KO_RE.test(text)) &&
    (action || /\b(?:meeting|session|summit)\b|회의|소집/.test(text));
  if (nac) {
    return buildSignal(
      "alliance_treaty_trigger",
      TREATY_RULE_NAC.severity,
      TREATY_RULE_NAC.phase,
      TREATY_RULE_NAC.id,
      TREATY_SUMMARY[TREATY_RULE_NAC.id],
      sourceUrl,
      text,
    );
  }

  // 4) 상호방위조약(한미·미일·미필리핀 등) 발동·공식 요청 — 공식 발동
  if (MUTUAL_DEFENSE_RE.test(text) && action) {
    return buildSignal(
      "alliance_treaty_trigger",
      TREATY_RULE_MDT.severity,
      TREATY_RULE_MDT.phase,
      TREATY_RULE_MDT.id,
      TREATY_SUMMARY[TREATY_RULE_MDT.id],
      sourceUrl,
      text,
    );
  }

  // 5) CSTO 4조 — 집단안보 조항 발동·요청
  if (CSTO_TOKEN_RE.test(text) && ARTICLE4_RE.test(text) && action) {
    return buildSignal(
      "alliance_treaty_trigger",
      TREATY_RULE_CSTO4.severity,
      TREATY_RULE_CSTO4.phase,
      TREATY_RULE_CSTO4.id,
      TREATY_SUMMARY[TREATY_RULE_CSTO4.id],
      sourceUrl,
      text,
    );
  }

  return null;
}

function detectGreyzone(text: string, sourceUrl: string): AllianceGreyzoneSignal | null {
  let rule: GreyRule | null = null;
  if (AIRSPACE_VIOLATION_RE.test(text) || AIRSPACE_VIOLATION_KO_RE.test(text)) {
    rule = GREY_RULE_AIRSPACE;
  } else if (
    (ADIZ_TOKEN_RE.test(text) && ADIZ_MOVEMENT_RE.test(text)) ||
    (ADIZ_KO_TOKEN_RE.test(text) && ADIZ_KO_MOVEMENT_RE.test(text))
  ) {
    rule = GREY_RULE_ADIZ;
  } else {
    const drone = DRONE_TOKEN_RE.test(text) || DRONE_TOKEN_KO_RE.test(text);
    const infra = INFRA_TOKEN_RE.test(text) || INFRA_TOKEN_KO_RE.test(text);
    const event = DRONE_EVENT_RE.test(text) || DRONE_EVENT_KO_RE.test(text) || NOTAM_RE.test(text);
    if (drone && (infra || event)) rule = GREY_RULE_INFRA;
  }
  if (!rule) return null;

  // 우크라이나·중동 전장의 일상 소모전(벨고로드·전선 FPV·샤헤드 등)은 회색지대가 아니다.
  if (ACTIVE_WAR_ATTRITION_RE.test(text)) return null;
  // 인프라를 향한 실제 타격은 「드론 출현·공역 폐쇄」가 아니라 전쟁 타격 보도다.
  if (rule.category === "infra" && KINETIC_STRIKE_RE.test(text)) return null;

  return buildSignal(
    "greyzone_drone_incursion",
    rule.severity,
    "leading",
    rule.id,
    GREY_SUMMARY[rule.id],
    sourceUrl,
    text,
  );
}

/**
 * 한 건의 기사·전보·공식 발표에서 회색지대 침범 또는 동맹 조약 발동·완화 신호를 판별한다.
 * 신호가 아니면 null. 반환된 요약에는 추측·투자 권유 표현이 없다.
 */
export function detectAllianceGreyzoneSignal(
  input: AllianceGreyzoneInput,
): AllianceGreyzoneSignal | null {
  const link = (input.link ?? input.url ?? "").trim();
  if (!isVettedGreyzoneSource(input, link)) return null;

  const headline = [input.title, input.titleKo]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .trim();
  const body = [input.summary, input.bodyKo]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .trim();
  const text = `${headline} ${body}`.trim();
  if (!text) return null;

  // 추측·논평·전문가 해설은 어느 갈래에서도 통과하지 않는다.
  if (COMMENTARY_SPECULATION_RE.test(text)) return null;

  // 갈래 순서: 공식 완화 → 동맹 조약(선행/발동) → 회색지대.
  const deescalation = detectDeescalation(text, link);
  if (deescalation) return deescalation;
  const treaty = detectTreaty(text, link);
  if (treaty) return treaty;
  if (NEGATION_RE.test(text) && (ARTICLE4_RE.test(text) || ARTICLE5_RE.test(text) || MUTUAL_DEFENSE_RE.test(text))) {
    return null;
  }
  return detectGreyzone(text, link);
}

/** 타입 좁히기용 — 입력이 회색지대·동맹 조약 신호인지 불리언으로만 본다 */
export function isAllianceGreyzoneSignal(input: AllianceGreyzoneInput): boolean {
  return detectAllianceGreyzoneSignal(input) !== null;
}

function normalizeDedupeKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim()
    .slice(0, 90);
}

/** 원문 글 — 마켓 매칭에 쓴다 */
export function allianceGreyzoneMatchText(input: AllianceGreyzoneInput): string {
  return [input.title, input.titleKo, input.summary, input.bodyKo]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .trim();
}

/**
 * 뉴스 목록에서 신호가 걸린 항목만 최신순으로 골라 중복을 걷어낸다.
 * `NewsStreamItem`(RSS·속보)을 그대로 받는다.
 */
export function pickAllianceGreyzoneSignals(
  items: readonly NewsStreamItem[] | null | undefined,
  limit = 6,
): AllianceGreyzoneObserved[] {
  if (!items || items.length === 0) return [];
  const seen = new Set<string>();
  const out: AllianceGreyzoneObserved[] = [];
  for (const item of items) {
    const input: AllianceGreyzoneInput = {
      title: item.title,
      titleKo: item.titleKo,
      summary: item.summary,
      bodyKo: item.bodyKo,
      link: item.link,
      source: item.source,
      publisher: item.publisher,
      category: item.category,
      outletVetted: item.outletVetted,
      trustTier: item.trustTier,
    };
    const signal = detectAllianceGreyzoneSignal(input);
    if (!signal) continue;
    const key = normalizeDedupeKey(item.title || item.titleKo || item.link);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const at = Date.parse(item.pubDate);
    out.push({
      id: item.id,
      signal,
      titleKo: item.titleKo?.trim() || item.title.trim(),
      titleEn: item.title.trim(),
      sourceLabel: (item.publisher || item.source || "").trim(),
      at: Number.isFinite(at) ? at : null,
      matchText: allianceGreyzoneMatchText(input),
    });
  }
  out.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return out.slice(0, Math.max(0, limit));
}

/**
 * 신호가 걸린 글과 구조적으로 맞물리는 Polymarket·Kalshi 마켓을 찾는다.
 * 이미 화면이 들고 있는 목록만 쓴다(추가 요청 없음). 없으면 빈 배열.
 */
export function matchGreyzoneMarketLinks(
  text: string,
  sources: { polymarket?: readonly PolymarketMarket[] | null; kalshi?: readonly KalshiMarket[] | null },
  limit = 2,
): AllianceGreyzoneMarketRef[] {
  const trimmed = text.trim();
  if (!trimmed || limit <= 0) return [];
  const out: AllianceGreyzoneMarketRef[] = [];
  for (const m of sources.polymarket ?? []) {
    if (!m || !m.question || !m.url) continue;
    const prepared = prepareMarket(m);
    if (!issueMatchOf(trimmed, prepared.signal)) continue;
    out.push({
      venue: "polymarket",
      question: m.question,
      url: m.url,
      probability: typeof m.probability === "number" ? m.probability : null,
    });
    if (out.length >= limit) return out;
  }
  for (const k of sources.kalshi ?? []) {
    if (!k || !k.question || !k.url) continue;
    const prepared = prepareMarket({
      question: k.question,
      eventTitle: k.eventTitle || k.question,
      tags: k.category ?? k.topic ?? "",
    });
    if (!issueMatchOf(trimmed, prepared.signal)) continue;
    out.push({
      venue: "kalshi",
      question: k.question,
      url: k.url,
      probability: typeof k.probability === "number" ? k.probability : null,
    });
    if (out.length >= limit) return out;
  }
  return out;
}
