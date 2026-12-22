/**
 * 거시·에너지를 내는 1차 기관의 공식 피드 규칙.
 *
 * 워커가 모으는 공식 문서는 원래 외교부 성명·조약처럼 "누가 무엇을 약속했나"를 보는 자료다.
 * 연준 성명·의사록, ECB 통화정책 결정, 일본은행 문면, EIA 에너지 전망은 성격이 다르다.
 * 나라·분쟁 낱말이 거의 없어서 기존 분류기(`worthKeeping`)는 이것들을 전부 보도자료로 보고 버렸고,
 * 핵심어 사전에도 '연준'이 없어 예측시장 근거로 붙지도 못했다.
 *
 * 이 파일이 정하는 것
 *  - 어느 주소의 문서가 어느 기관 문서인가(`agencyOfUrl`)
 *  - 그 문서를 문서함에 남길지, 어떤 주제 태그를 붙일지(`agencyDocVerdict`)
 *  - 예측시장 질문·속보 글에 그 문서를 붙일지(`macroDocMatchesMarket`, `macroDocFlashMatch`)
 *
 * 남길지 정하는 기준은 "이 문서가 금리·물가·경기 판단에 쓰이는가"다.
 *  - 통화정책 발표(FOMC 성명·의사록·경제전망·ECB 결정)는 갈래 전체를 남긴다.
 *  - 연설·인터뷰는 제목에 감독·결제·금융안정만 있는 것을 버린다. 금리·물가·경기·고용·재정·관세를
 *    말한 것만 남긴다(중앙은행 이름만 나오는 환영사나 장소 이름만 화려한 연설은 남기지 않는다).
 *  - EIA 'Today in Energy'는 미국 주(州) 연료 시장 이야기가 대부분이라 세계·가격·전망·핵심 항로가 걸린 것만 남긴다.
 *  - 일본은행 'What's New'는 통계 표·연구논문이 대부분이라 통화정책(`/en/mopo/`)과 단칸(`/en/statistics/tk/`)만 남긴다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·저장소·React 없음). 워커와 화면 번들이 함께 쓴다.
 */

import {
  conceptTopicsOf,
  hasSubstantiveConcept,
  macroConceptsOf,
  macroRegionOf,
  sharedConcepts,
  type MacroConcept,
  type MacroRegion,
} from "@/lib/officialDocs/macroTerms";
import { eventFamilies } from "@/lib/officialDocs/relevance";
import { regionMismatch } from "@/lib/officialDocs/strictMatch";

export type AgencyDocInput = {
  url: string;
  /** 제목(+번역 제목). 사안 낱말은 여기서 읽는다 */
  title: string;
  summary?: string | null;
};

export type AgencyFeedRule = {
  /** 진단·테스트용 이름 */
  id: string;
  /** 문서의 `agency` 칸에 적는 발행처 */
  agency: string;
  region: MacroRegion;
  host: RegExp;
  /** 같은 사이트의 여러 갈래를 가르는 문서 주소 경로. 없으면 호스트 전체 */
  path?: RegExp;
  /** 갈래가 늘 갖는 태그 */
  topics: readonly string[];
  /** 제목에 그 낱말이 없어도 이 갈래 문서가 갖는 사안 */
  implied: readonly MacroConcept[];
  /** 남길지. 없으면 갈래 전체를 남긴다. 제목·요약·문서 주소를 받는다 */
  keep?: (title: string, summary: string, url: string) => boolean;
};

/** EIA 'Today in Energy'는 주(州) 연료 시장 단신이 많다 — 세계·가격·전망·핵심 항로가 걸린 것만 남긴다 */
const EIA_MARKET_RELEVANT =
  /\b(?:global|world|international|opec|crude|brent|wti|natural gas|lng|prices?|forecast|outlook|inventor(?:y|ies)|chokepoints?|strait|middle east)\b|원유|유가|세계|국제/i;

/**
 * 순서가 곧 우선순위다(위에서 먼저 맞는 규칙을 쓴다).
 * 같은 사이트에 갈래가 둘 이상이면 `path`로 가른다.
 */
export const AGENCY_FEEDS: readonly AgencyFeedRule[] = [
  {
    id: "fed-monetary",
    agency: "Federal Reserve",
    region: "us",
    host: /(^|\.)federalreserve\.gov$/i,
    path: /\/pressreleases\/monetary/i,
    topics: ["monetary-policy", "macro"],
    // 통화정책 발표는 제목에 '금리'·'물가'가 없어도 그 두 갈래를 다루는 문서다(FOMC 성명·의사록·경제전망).
    implied: ["central-bank", "monetary-policy", "rates", "inflation"],
  },
  {
    id: "fed-speech",
    agency: "Federal Reserve",
    region: "us",
    host: /(^|\.)federalreserve\.gov$/i,
    path: /\/speech\//i,
    topics: ["macro"],
    implied: ["central-bank"],
    // 연설 제목을 본다. 장소 이름("Bangkok Economic Festival")까지 보면 감독 연설이 금리 연설로 둔갑한다.
    keep: (title) => hasSubstantiveConcept(macroConceptsOf(title)),
  },
  {
    id: "eia-press",
    agency: "Energy Information Administration",
    region: "us",
    host: /(^|\.)eia\.gov$/i,
    path: /\/pressroom\//i,
    topics: ["energy", "macro"],
    implied: ["energy"],
  },
  {
    id: "eia-today-in-energy",
    agency: "Energy Information Administration",
    region: "us",
    host: /(^|\.)eia\.gov$/i,
    path: /\/todayinenergy\//i,
    topics: ["energy", "macro"],
    implied: ["energy"],
    // 제목만 본다. 설명은 모든 글에 'crude oil'·'natural gas'가 들어 있어 주(州) 연료 단신까지 걸러내지 못한다.
    keep: (title) => EIA_MARKET_RELEVANT.test(title),
  },
  {
    id: "ecb-press",
    agency: "European Central Bank",
    region: "euro-area",
    host: /(^|\.)ecb\.europa\.eu$/i,
    topics: ["macro"],
    implied: ["central-bank"],
    keep: (title) => hasSubstantiveConcept(macroConceptsOf(title)),
  },
  {
    id: "boj-whatsnew",
    agency: "Bank of Japan",
    region: "japan",
    host: /(^|\.)boj\.or\.jp$/i,
    topics: ["macro", "monetary-policy"],
    implied: ["central-bank"],
    // 통계 표·연구논문이 40건씩 올라온다 — 통화정책 문면과 단칸만 문서로 남긴다
    keep: (_title, _summary, url) => /\/en\/(?:mopo|statistics\/tk)\//i.test(url),
  },
];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** 이 주소가 어느 기관 갈래인가. 모르면 null */
export function agencyOfUrl(url: string): AgencyFeedRule | null {
  const host = hostOf(url);
  if (!host) return null;
  for (const rule of AGENCY_FEEDS) {
    if (!rule.host.test(host)) continue;
    if (rule.path && !rule.path.test(url)) continue;
    return rule;
  }
  return null;
}

/** 이 주소의 문서가 거시 기관(연준·EIA·ECB·일본은행) 갈래인가 */
export function isMacroAgencyUrl(url: string): boolean {
  return agencyOfUrl(url) !== null;
}

/** 사안 → 문서 태그. 카드에 "왜 붙였나"를 적을 때 쓴다(중앙은행 자체는 태그가 없다) */
export function macroConceptTopics(concepts: readonly MacroConcept[]): string[] {
  return conceptTopicsOf(new Set(concepts));
}

export type AgencyDocVerdict = {
  /** 문서의 `agency` 칸 */
  agency: string;
  /** 문서 태그(`topic:` 없이). 앞에 사안별 태그, 뒤에 갈래 태그 */
  topics: string[];
  /** 이 문서가 다루는 거시 사안 */
  concepts: MacroConcept[];
  /** 문서함에 남길지 */
  keep: boolean;
};

/** 문서 한 건의 발행처·태그·보관 판정. 기관 갈래가 아니면 null */
function resolveDoc(doc: AgencyDocInput): { rule: AgencyFeedRule; verdict: AgencyDocVerdict; concepts: Set<MacroConcept> } | null {
  const rule = agencyOfUrl(doc.url);
  if (!rule) return null;
  const wordy = [doc.title, doc.summary ?? ""].filter((part) => part && part.trim()).join(" ");
  const concepts = new Set<MacroConcept>(rule.implied);
  for (const concept of macroConceptsOf(wordy)) concepts.add(concept);
  const topics = [...new Set([...conceptTopicsOf(concepts), ...rule.topics])];
  return {
    rule,
    concepts,
    verdict: {
      agency: rule.agency,
      topics,
      concepts: [...concepts],
      keep: rule.keep ? rule.keep(doc.title, doc.summary ?? "", doc.url) : true,
    },
  };
}

/** 문서 한 건의 발행처·태그·보관 판정. 기관 갈래가 아니면 null */
export function agencyDocVerdict(doc: AgencyDocInput): AgencyDocVerdict | null {
  return resolveDoc(doc)?.verdict ?? null;
}

/** 유가·가스 시장·가격 문맥 — 이 말 없이 "energy"만 겹치는 전력망·전선 기사는 시장 근거가 아니다 */
const ENERGY_MARKET_RE =
  /\b(?:crude|brent|wti|opec|natural gas|lng|petroleum|gasoline|distillate|heating oil|oil prices?|energy prices?|prices?|pricing|forecast|outlook|inventor(?:y|ies)|barrels?|refin\w*|production|output|supply|demand|stocks?|futures?|shale|rigs?|exports?|imports?)\b|원유|유가|천연가스|가스\s?가격|에너지\s?가격|국제\s?유가|가격|전망|재고|감산|증산/i;

/** 전력망·발전소 타격, 공습·미사일처럼 전선·군사 성격이 강한 글 */
const FRONTLINE_INFRA_RE =
  /\b(?:power grid|power plant|power station|substation|electricity grid|blackout|outages?|airstrikes?|missiles?|drones?|shelling|bombard\w*)\b|전력망|발전소|변전소|정전|블랙아웃|공습|미사일|포격|폭격|드론|피격/i;

function isFrontlineConflict(text: string): boolean {
  const families = eventFamilies(text);
  if (families.includes("attack") || families.includes("exercise")) return true;
  return FRONTLINE_INFRA_RE.test(text);
}

/**
 * "에너지는 국경이 없다" 예외는 유가·가스 시장·가격을 말할 때만 인정한다.
 * 다른 전선(regionMismatch)이거나 전선 타격·군사 성격의 글에 우크라이나 전력망 타격 속보에
 * 미 EIA 세계 에너지 가격 전망이 붙던 길을 막는다.
 */
function energyMarketExceptionApplies(text: string, doc: AgencyDocInput): boolean {
  if (regionMismatch(text, `${doc.title} ${doc.summary ?? ""}`)) return false;
  if (isFrontlineConflict(text)) return false;
  return ENERGY_MARKET_RE.test(text);
}

/**
 * 예측시장 질문에 이 기관 문서를 근거로 붙일지.
 *
 * 붙는 조건은 둘 다다.
 *  1) 사안이 겹친다(질문의 낱말 ∩ 문서의 사안). "연준"만 아는 질문과 "금리"만 아는 문서는 붙지 않는다.
 *  2) 같은 지역이다(미국 질문 ↔ 미국 기관 문서). 지역을 못 읽은 질문에는 붙이지 않는다.
 *     단 에너지는 국경이 없다 — 원유·가스 시장은 세계 시장이라 EIA 자료가 지역 없이도 근거가 된다.
 *
 * 이 두 조건이 있어 "ECB rate cut?" 질문에 연준 성명이 붙거나, 호르무즈 항로 질문에 금리 문서가 붙는 일이 없다.
 */
export function macroDocMatchesMarket(question: string, doc: AgencyDocInput): boolean {
  const resolved = resolveDoc(doc);
  // 남기지 않은 문서(감독·결제 연설)는 근거 자리에 올리지 않는다
  if (!resolved || !resolved.verdict.keep) return false;
  const asked = macroConceptsOf(question);
  if (asked.size === 0) return false;
  const shared = sharedConcepts(asked, resolved.concepts);
  if (shared.length === 0) return false;
  if (shared.includes("energy") && energyMarketExceptionApplies(question, doc)) return true;
  if (isFrontlineConflict(question)) return false;
  const region = macroRegionOf(question);
  return region !== null && region === resolved.rule.region;
}

/**
 * 속보 글에 이 기관 문서를 붙일지. 붙이면 겹친 사안을 돌려준다(카드에 이유로 적는다).
 *
 * 속보 쪽은 한 겹 더 좁힌다. '제재'만 말한 글은 여기서 다루지 않는다 — 그런 글은 기존 분쟁·외교 문서
 * 매칭이 이미 맡고 있고, 여기서 넓히면 전선 속보에 금리 문서가 섞인다.
 * 에너지 사안이 겹치면 지역을 보지 않는다(시장 질문과 같은 이유).
 */
export function macroDocFlashMatch(text: string, doc: AgencyDocInput): MacroConcept[] {
  const resolved = resolveDoc(doc);
  if (!resolved || !resolved.verdict.keep) return [];
  const said = macroConceptsOf(text);
  if (said.size === 0) return [];
  if (![...said].some((concept) => concept !== "sanctions")) return [];
  const shared = sharedConcepts(said, resolved.concepts);
  if (shared.length === 0) return [];
  if (shared.includes("energy") && energyMarketExceptionApplies(text, doc)) return shared;
  if (isFrontlineConflict(text)) return [];
  const region = macroRegionOf(text);
  if (region === null || region !== resolved.rule.region) return [];
  return shared;
}
