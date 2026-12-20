/**
 * 트레이더 관점 선행 지정학 트리거 — 시장 가격 반영 직전·직후에 트레이더가 먼저 보는 네 갈래.
 *
 *  1. shipping_reroute_halt   — 주요 선사의 홍해·호르무즈·수에즈·파나마·대만해협 운항 중단·우회,
 *                               전쟁위험 할증료, 선박 나포, 해협 봉쇄 (연관: BDRY · ZIM · CL=F · BZ=F)
 *  2. supply_force_majeure    — 정유·유전·가스전·파이프라인·광산 불가항력 선언·가동 중단,
 *                               전략비축유(SPR) 방출, 반도체·희토류·핵심광물 수출통제·금수 발효
 *                               (연관: CL=F · NG=F · TTF · FCX · ALB · TSM · LRCX)
 *  3. evacuation_no_fly       — 대사관 비필수 인력 철수·운영 중단, 자국민 즉시 출국 권고(Level 4),
 *                               EASA/FAA 등 영공 비행금지·영공 폐쇄 (연관: ^VIX · GC=F · JETS · LMT)
 *  4. financial_sanction_shock — OFAC/EU/G7 대규모 제재 발효, SWIFT·은행 결제망 차단,
 *                               자산 동결·긴급 자본통제·외환 통제 (연관: DX-Y.NYB · TLT · ^VIX · BTC-USD · GS)
 *
 * 지키는 경계
 *  - 검증된 매체(등록 매체·Tier 1~2)와 공식 1차 발표(정부·군·기구·동맹 도메인, 주요 선사 공식 도메인)만 통과.
 *    찌라시·타블로이드(`rumorTabloidNoise`)와 Tier 3(국영·당사자 공보)는 뺀다.
 *  - 추측·논평("could halt", "analysts warn", "우려", "전망")과 부인·반박은 차단한다.
 *    실제 실행·발효·중단·철수·재개 팩트만 잡는다.
 *  - 매수·매도·추천·수혜주 표현은 어디에도 싣지 않는다. 참고 심볼은 "연관 참고 지표 · 투자 권유 아님"으로만 적는다.
 *  - 추가 유료 API 없이 이미 받아 둔 뉴스 풀(`/api/news-stream`)만 읽는다. 순수 함수만 둔다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { classifyMediaTier, extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { officialSiteFromHost } from "@/lib/officialSites";

export type TraderTriggerKind =
  | "shipping_reroute_halt"
  | "supply_force_majeure"
  | "evacuation_no_fly"
  | "financial_sanction_shock";

/** 3단 상태 — 실제 발효·단행 / 임시 경보·부분 제한 / 완화·재개 */
export type TraderTriggerState = "active_trigger" | "pre_escalation" | "deescalation";

export const TRADER_TRIGGER_ORDER: readonly TraderTriggerKind[] = [
  "shipping_reroute_halt",
  "supply_force_majeure",
  "evacuation_no_fly",
  "financial_sanction_shock",
];

export const TRADER_TRIGGER_KIND_LABEL: Record<TraderTriggerKind, { ko: string; en: string }> = {
  shipping_reroute_halt: { ko: "선사 우회·운항 중단", en: "Carrier reroute or suspension" },
  supply_force_majeure: { ko: "공급 불가항력·수출통제", en: "Supply force majeure or export controls" },
  evacuation_no_fly: { ko: "대사관 철수·비행금지", en: "Embassy evacuation or no-fly" },
  financial_sanction_shock: { ko: "금융제재·결제망 차단", en: "Financial sanctions or payment cutoff" },
};

export const TRADER_TRIGGER_STATE_LABEL: Record<TraderTriggerState, { ko: string; en: string }> = {
  active_trigger: { ko: "발효·단행", en: "In effect" },
  pre_escalation: { ko: "임시 경보·부분 제한", en: "Advisory or partial" },
  deescalation: { ko: "완화·재개", en: "De-escalation" },
};

/** 갈래별 연관 참고 지표 — 투자 권유가 아니라 같은 사안에 붙어 움직이는 지표를 이름만 적는다 */
export const TRADER_TRIGGER_SYMBOLS: Record<TraderTriggerKind, readonly string[]> = {
  shipping_reroute_halt: ["BDRY", "ZIM", "CL=F", "BZ=F"],
  supply_force_majeure: ["CL=F", "NG=F", "TTF", "FCX", "ALB", "TSM", "LRCX"],
  evacuation_no_fly: ["^VIX", "GC=F", "JETS", "LMT"],
  financial_sanction_shock: ["DX-Y.NYB", "TLT", "^VIX", "BTC-USD", "GS"],
};

export const TRADER_TRIGGER_SYMBOL_CAVEAT = {
  ko: "연관 참고 지표 · 투자 권유 아님",
  en: "Related reference indicators · Not investment advice",
} as const;

export const TRADER_TRIGGER_STRIP_LABEL = {
  ko: "트레이더 선행 트리거",
  en: "Trader leading triggers",
} as const;

export const TRADER_TRIGGER_EMPTY = {
  ko: "현재 관측된 추가 트레이더 선행 트리거 없음",
  en: "No additional trader leading triggers observed right now",
} as const;

export function traderTriggerKindLabel(kind: TraderTriggerKind, lang: LabelLanguage): string {
  return lang === "en" ? TRADER_TRIGGER_KIND_LABEL[kind].en : TRADER_TRIGGER_KIND_LABEL[kind].ko;
}

export function traderTriggerStateLabel(state: TraderTriggerState, lang: LabelLanguage): string {
  return lang === "en" ? TRADER_TRIGGER_STATE_LABEL[state].en : TRADER_TRIGGER_STATE_LABEL[state].ko;
}

export function traderTriggerSymbols(kind: TraderTriggerKind): readonly string[] {
  return TRADER_TRIGGER_SYMBOLS[kind];
}

export function traderTriggerCaveat(lang: LabelLanguage): string {
  return lang === "en" ? TRADER_TRIGGER_SYMBOL_CAVEAT.en : TRADER_TRIGGER_SYMBOL_CAVEAT.ko;
}

/* ─────────────── 입력 모양 ─────────────── */

export type TraderTriggerNewsLike = {
  title?: string | null;
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
  link?: string | null;
  source?: string | null;
  publisher?: string | null;
  pubDate?: string | null;
  trustTier?: number | null;
  outletVetted?: boolean;
  category?: string | null;
};

function flatten(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function headlineOf(item: TraderTriggerNewsLike): string {
  return `${flatten(item.title)} ${flatten(item.titleKo)}`.trim();
}

/* ─────────────── 매체 신뢰 필터 ─────────────── */

/** 주요 선사 공식 도메인 — 선사가 직접 낸 운항 중단·우회 공지도 공식 1차 발표로 본다 */
const OFFICIAL_CARRIER_HOSTS = [
  "maersk.com",
  "msc.com",
  "cma-cgm.com",
  "hapag-lloyd.com",
  "zim.com",
  "evergreen-marine.com",
  "coscoshipping.com",
];

function isOfficialCarrierHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  if (!h) return false;
  return OFFICIAL_CARRIER_HOSTS.some((domain) => h === domain || h.endsWith(`.${domain}`));
}

/**
 * 트리거 판별에 쓸 수 있는 출처인가.
 *  - 찌라시·타블로이드(`rumorTabloidNoise`)와 소셜·블로그 주소는 뺀다.
 *  - 정부·군·기구·동맹 공식 도메인(`officialSiteFromHost`)과 주요 선사 공식 도메인은 공식 발표로 통과.
 *  - 그 밖에는 등록 매체(`isVettedOutlet`)이면서 등급이 Tier 1~2일 때만 통과(국영·당사자 Tier 3 차단).
 */
export function isTrustedTraderTriggerItem(item: TraderTriggerNewsLike): boolean {
  if (
    isRumorTabloidNoise({
      title: item.title,
      titleKo: item.titleKo,
      link: item.link,
      source: item.source,
      publisher: item.publisher,
      category: item.category,
      outletVetted: item.outletVetted,
    })
  ) {
    return false;
  }
  const link = item.link ?? "";
  const host = extractHostname(link);
  if (host && isNonDeskHost(host)) return false;
  if (host && (officialSiteFromHost(host) || isOfficialCarrierHost(host))) return true;
  if (typeof item.trustTier === "number" && item.trustTier > 2) return false;
  const sourceName = (item.publisher || item.source || "").trim();
  const vetted = typeof item.outletVetted === "boolean" ? item.outletVetted : isVettedOutlet(sourceName, link);
  if (!vetted) return false;
  // isVettedOutlet은 Tier 3 이름도 통과시키므로 등급을 한 번 더 확인한다
  return classifyMediaTier(sourceName, link) <= 2;
}

/* ─────────────── 거르는 표현 ─────────────── */

/** 매수·매도·추천·수혜주 표현 — 트리거 판별 어디에도 남기지 않는다 */
const ADVICE_RE =
  /(?:\b(?:stocks?\s+to\s+(?:buy|sell|watch|own)|top\s+(?:picks?|stock\s+picks?)|best\s+stocks?|must[ -]?buy|buy\s+rating|sell\s+rating|strong\s+buy|price\s+target\w*|investment\s+advice|buy\s+the\s+dip|beneficiar(?:y|ies)|trade\s+recommendation|short\s+this|long\s+this|(?:buy|sell)\s+(?:these|this|the|any)?\s*(?:stocks?|shares)|(?:stocks?|shares)\s+to\s+(?:benefit|gain|buy|watch)|buying\s+opportunity)\b|매수\s?(?:추천|의견|시점|기회|권유)|매도\s?(?:추천|의견|권유)|추천주|유망주|수혜주|대장주|목표주가|투자의견|매매\s?추천)/i;

/** 추측·논평·전망 — 실제 실행·발효·중단·철수 팩트가 아니면 뺀다 */
const SPECULATION_RE =
  /(?:\b(?:analysts?\s+(?:warn\w*|say\w*|said|expect\w*|estimate\w*|predict\w*|forecast\w*)|experts?\s+(?:warn\w*|say\w*|said|expect\w*)|economists?\s+(?:warn\w*|say\w*)|strategists?\s+(?:warn\w*|say\w*)|could|might|would|should|may\s+(?:follow|halt|suspend|close|impose|trigger|cut|raise|ban|block|resume|lift|evacuate|withdraw|hit|face|rise|fall|spread|widen|escalate|soon)|fears?\s+(?:of|that|grow|mount)|worries|worry\s+(?:that|about)|concerns?\s+(?:grow|mount|rise|over|that)|what\s+(?:if|to\s+watch)|outlook|preview|forecast(?:s|ed|ing)?|predict(?:s|ed|ing|ion|ions)?|speculat(?:e|es|ed|ing|ion|ions)?|reportedly|rumou?r\w*|unconfirmed|set\s+to|poised\s+to|likely\s+to|expected\s+to|weigh(?:s|ed|ing)?|consider(?:s|ing)?|mulls?|mulling|threaten(?:s|ed|ing)?)\b|우려|전망|예상|예측|가능성|관측|분석(?:가|진단)|(?:할|될)\s?(?:수\s?있|것으로)|검토\s?(?:중|하고)|논의\s?(?:중|하고)|고려\s?(?:중|하고)|계획\s?(?:중|이|을|이라고)|추진\s?(?:중|한다|하고)|예정|위협\s?(?:이|을|한다)|~?\s?설(?=\s|$|[.,])|이라는\s?(?:설|관측))/i;

/** 부인·반박·의혹 부정 — 사실이 아니라고 한 기사는 트리거가 아니다 */
const DENIAL_RE =
  /(?:\b(?:den(?:y|ies|ied|ying)|reject(?:s|ed|ing)?|dismiss(?:es|ed|ing)?|no\s+plans?\s+to|not\s+(?:halting|suspending|evacuating|closing|rerouting|withdrawing)|rules?\s+out|ruled\s+out|refus(?:e|es|ed)|debunk(?:s|ed|ing)?|false\s+(?:report|claim)s?)\b|부인|반박|사실무근|하지\s?않|않기로|철회는\s?없|거짓|가짜)/i;

/** 임시·부분·일부 제한 — 실제 단행과 구분해 pre_escalation으로 둔다 */
const QUALIFIER_RE =
  /(?:\b(?:partial(?:ly)?|limited|temporary|temporarily|precautionary|some|several|selected)\b|일부|부분|임시|잠정|제한적)/i;

/* ─────────────── 갈래 1 — 선사 운항 중단·우회 · 해협 통제 ─────────────── */

const SHIP_CTX =
  /(?:\b(?:maersk|msc|mediterranean shipping|cma[ -]cgm|hapag[ -]lloyd|evergreen|cosco|zim|yang ming|oocl|shipping (?:line|lines|company|companies|giant|firm|firms|group)|carriers?|container (?:ship|ships|vessel|vessels|line|lines)|cargo (?:ship|ships|vessel|vessels)|tankers?|vessels?|freighters?|bulkers?|red sea|suez(?: canal)?|strait of hormuz|hormuz|bab[ -]el[ -]mandeb|gulf of aden|panama canal|taiwan strait|malacca|maritime (?:traffic|trade|route|routes)|transits?)\b|(?:해운|선사|컨테이너선|유조선|화물선|운반선|홍해|수에즈|호르무즈|아덴만|바브엘만데브|파나마\s?운하|대만\s?해협|말라카|항로|상선))/i;

const SHIP_DEESC =
  /(?:\b(?:resum(?:e|es|ed|ing|ption)|return(?:s|ed|ing)?|restor(?:e|es|ed|ing)|reopen(?:s|ed|ing)?|lift(?:s|ed|ing)?|end(?:s|ed|ing)?|drop(?:s|ped|ping)?|withdraw(?:s|n|ing)?|ease(?:s|d)?|normaliz(?:e|es|ed|ing)|back\s+to\s+(?:the\s+)?(?:red sea|suez|hormuz|normal))\b|(?:운항|통항|통행|항로|취항|봉쇄|우회|중단)[^.]{0,10}(?:재개|복귀|정상화|해제|종료|해지|철회)|(?:재개|복귀|해제|정상화)(?:됐|했다|한다|결정))/i;

const SHIP_ACTIVE =
  /(?:\b(?:suspend(?:s|ed|ing|sion)?|halt(?:s|ed|ing)?|pause(?:s|d|ing)?|stop(?:s|ped|ping)?|stop\b|cancel(?:s|led|ed|ing)?|re[ -]?rout(?:e|es|ed|ing)|divert(?:s|ed|ing)?|ceas(?:e|es|ed|ing)|shut(?:s|ting)?|shut\b|clos(?:e|es|ed|ing|ure)|blockad(?:e|es|ed|ing)|block(?:s|ed|ing)?|seiz(?:e|es|ed|ing|ure)|impound(?:s|ed|ing)?|detain(?:s|ed|ing)?|hijack(?:s|ed|ing)?|captur(?:e|es|ed|ing)|extend(?:s|ed|ing|sion)?)\b|\bwar[ -]risk\b|전쟁\s?위험|(?:운항|통항|항로|수송)[^.]{0,6}(?:중단|정지|차단|폐쇄|취소)|우회|(?:상선|선박|유조선|화물선|컨테이너선)\s?(?:나포|억류|납치|압수)|(?:봉쇄|통항\s?금지|운항\s?금지))/i;

const SHIP_PRE =
  /(?:\b(?:warns?|warned|warning|advis(?:e|es|ed|ing|ory)|cautions?|cautioned|urges?|urged|recommends?)\b[^.]{0,50}\b(?:ships?|vessels?|vessel|transit|transits|sailing|sailings|red sea|hormuz|suez|avoid|stay away|reroute|route|routes|caution)\b|(?:경고|주의|권고|촉구)|(?:보안\s?등급|위험\s?등급)[^.]{0,8}(?:상향|격상))/i;

function shippingRule(head: string): string {
  if (/\bwar[ -]risk\b|전쟁\s?위험/i.test(head)) return "shipping:war-risk-surcharge";
  if (/\b(?:seiz(?:e|es|ed|ing|ure)|impound\w*|detain\w*|hijack\w*|captur\w*)\b|(?:나포|억류|납치|압수)/i.test(head)) return "shipping:vessel-seizure";
  return "shipping:suspension-reroute";
}

/* ─────────────── 갈래 2 — 공급 불가항력·비축유·수출통제 발효 ─────────────── */

const SUPPLY_CTX =
  /(?:\b(?:refiner(?:y|ies)|oilfields?|oil fields?|gasfields?|gas fields?|pipelines?|pumping station|liquefied natural gas|lng|export terminals?|import terminals?|mines?|smelters?|processing plants?|crude (?:output|production|exports?|supply)|oil (?:output|production|exports?|supply|supplies|refiner\w*)|natural gas (?:supply|supplies|output|production|flows?|exports?)|gas (?:supply|supplies|flows?)|force majeure|strategic petroleum reserve|spr|semiconductors?|chips?|chipmakers?|rare earths?|critical minerals?|lithium|gallium|germanium|graphite|antimony|cobalt|nickel|uranium|wheat|grains?|fertiliz(?:er|ers)|opec\+?|production (?:cut|halt|shutdown|outage)|output (?:cut|halt)|export (?:ban|bans|controls?|curbs?|restrictions?))\b|(?:정유|정유소|유전|가스전|파이프라인|광산|제련소?|천연가스|액화천연가스|LNG|비축유|전략비축유|반도체|희토류|핵심\s?광물|리튬|갈륨|게르마늄|흑연|안티모니|코발트|니켈|우라늄|곡물|비료|감산|수출\s?(?:통제|금지|제한)|불가항력))/i;

const SUPPLY_DEESC =
  /(?:\b(?:lift(?:s|ed|ing)?|end(?:s|ed|ing)?|ease(?:s|d|ing)?|relax(?:es|ed|ing)?|scrap(?:s|ped|ping)?|abolish(?:es|ed|ing)?|reopen(?:s|ed|ing)?|resum(?:e|es|ed|ing|ption)|restart(?:s|ed|ing)?|restor(?:e|es|ed|ing)|cancel(?:s|led|ed|ing)?|waiv(?:e|es|ed|ing)|revok(?:e|es|ed|ing))\b|(?:수출\s?(?:통제|금지|제한)|불가항력|감산|가동\s?중단|생산\s?중단|봉쇄)[^.]{0,12}(?:해제|철회|종료|면제|해지|재개)|(?:가동|생산|수출|공급)[^.]{0,8}(?:재개|재개됐|복구|정상화))/i;

const SUPPLY_ACTIVE_GENERIC =
  /(?:\b(?:halt(?:s|ed|ing)?|shut(?:s|ting)?|shut\b|shutdowns?|suspend(?:s|ed|ing|sion)?|stop(?:s|ped|ping)?|clos(?:e|es|ed|ing|ure)|ceas(?:e|es|ed|ing)|curtail(?:s|ed|ing)?|cut(?:s|ting)?|cuts?\b|idle(?:s|d|ing)?|outage|explosions?|fires?|blackouts?|disrupt(?:s|ed|ing|ion|ions)?|shortages?|take(?:s|n)?\s+offline|offline)\b|(?:가동|생산|출하|공급|수출)[^.]{0,6}(?:중단|정지|차질|감소|축소|차단)|(?:폭발|화재|정전))/i;

/** 수출통제·금수는 실제로 발효·부과·확대된 조치만 — 검토·전망은 SPECULATION_RE가 먼저 거른다 */
const SUPPLY_EXPORT_ACTION =
  /(?:\b(?:export[ -]controls?|export[ -]restrictions?|export[ -]curbs?|export[ -]bans?|export embargo|embargo(?:es)?|ban on (?:the )?exports?|bans? (?:all )?exports?|restricts? exports?|curbs? exports?|imposes? export)\b)/i;
const SUPPLY_SECTOR_RE =
  /(?:\b(?:semiconductors?|chips?|chipmakers?|rare earths?|critical minerals?|lithium|gallium|germanium|graphite|antimony|cobalt|nickel|magnets?|battery\w*)\b|(?:반도체|희토류|핵심\s?광물|리튬|갈륨|게르마늄|흑연|안티모니|코발트|니켈|자석|배터리))/i;
const SUPPLY_EXPORT_EFFECT =
  /(?:\b(?:impos(?:e|es|ed|ing)|effective|tak(?:e|es|ing) effect|took effect|enter(?:s|ed|ing)? (?:in)?to force|in force|enforc(?:e|es|ed|ing)|tighten(?:s|ed|ing)?|expand(?:s|ed|ing)?|ban(?:s|ned|ning)?|prohibit(?:s|ed|ing)?|restrict(?:s|ed|ing)?|curb(?:s|ed|ing)?|announc(?:e|es|ed|ing)|approv(?:e|es|ed|ing)|sign(?:s|ed|ing)?|issu(?:e|es|ed|ing)|introduc(?:e|es|ed|ing)|unveil(?:s|ed|ing)?|slap(?:s|ped)?|begin(?:s)?|start(?:s|ed)?)\b|(?:발효|시행|부과|확대|강화|결정|시작))/i;

function supplyActiveRule(head: string): string | null {
  if (/\bforce\s+majeure\b|불가항력/i.test(head)) return "supply:force-majeure";
  if (
    /\b(?:strategic petroleum reserve|spr|oil reserves?|stockpiles?|emergency reserves?)\b|비축유/i.test(head) &&
    /\b(?:releas(?:e|es|ed|ing)|draw(?:s|n|ing)?|tap(?:s|ped|ping)?|sell(?:s|ing)?|auction(?:s|ed|ing)?|offer(?:s|ed|ing)?|discharg(?:e|es|ed|ing)|lend(?:s|ing)?)\b|(?:방출|매각|공개|공급|풀)/i.test(head)
  ) {
    return "supply:spr-release";
  }
  if (SUPPLY_EXPORT_ACTION.test(head) && SUPPLY_SECTOR_RE.test(head) && SUPPLY_EXPORT_EFFECT.test(head)) {
    return "supply:export-control";
  }
  if (SUPPLY_ACTIVE_GENERIC.test(head)) return "supply:production-halt";
  return null;
}

/* ─────────────── 갈래 3 — 대사관 철수·자국민 대피령·비행금지 ─────────────── */

const EVAC_CTX =
  /(?:\b(?:embass(?:y|ies)|consulates?|diplomatic (?:staff|personnel|mission|missions|posts?)|diplomats?|state department|foreign ministry|foreign office|citizens|nationals|foreign nationals|expatriates|travel advisory|travel warning|level\s?[1-4]|do not travel|no[ -]fly(?: zone)?|airspace|notam|flight ban|easa|faa|federal aviation|civil aviation|aviation authority|evacuat\w+|repatriat\w+|non[ -]?essential (?:staff|personnel|employees|officials)|dependents?|family members|airlines?|flights?|overflights?)\b|(?:대사관|영사관|공관|외교관|재외국민|자국민|교민|여행\s?(?:경보|주의보|금지|자제)|비행금지|영공|철수|대피|출국|비필수|항공편|항공사|운항))/i;

const EVAC_DEESC =
  /(?:\b(?:reopen(?:s|ed|ing)?|resum(?:e|es|ed|ing|ption)|return(?:s|ed|ing)?|lift(?:s|ed|ing)?|ease(?:s|d|ing)?|lower(?:s|ed|ing)?|downgrade(?:s|d|ing)?|restor(?:e|es|ed|ing)|withdraw(?:s|n|ing)?|end(?:s|ed|ing)?|cancel(?:s|led|ed|ing)?|revok(?:e|es|ed|ing))\b[^.]{0,40}\b(?:embass(?:y|ies)|consulates?|diplomats?|staff|airspace|no[ -]fly|travel advisory|advisory|warning|evacuation|flights?|airlines?)\b|\b(?:embass(?:y|ies)|consulates?|airspace|no[ -]fly|flights?)\b[^.]{0,30}\b(?:reopen(?:s|ed|ing)?|resum(?:e|es|ed|ing|ption)|return(?:s|ed|ing)?|lift(?:s|ed|ing)?|restor(?:e|es|ed|ing)|normaliz(?:e|es|ed|ing))\b|(?:대사관|영사관|공관)[^.]{0,12}(?:재개|재개관|복귀|정상화|업무\s?재개)|영공[^.]{0,10}(?:재개|개방|정상화|해제)|비행금지[^.]{0,10}(?:해제|종료|철회)|(?:여행\s?(?:경보|주의보?)|경보)[^.]{0,10}(?:하향|해제|완화)|(?:철수|대피|출국)[^.]{0,10}(?:해제|종료|철회)|(?:항공편|운항)[^.]{0,8}(?:재개|정상화))/i;

const EVAC_ACTIVE =
  /(?:\b(?:orders?|ordered|tells?|told|instructs?|instructed|begins?|began|starts?|started|withdraw\w*|withdrew|evacuat\w*|clos(?:es?|ed|ing)|shuts?|shut|suspends?|suspended|suspension|pulls? out|pulled out|relocat\w+)\b[^.]{0,40}\b(?:embass(?:y|ies)|consulates?|diplomatic|diplomats?|staff|personnel|dependents?|families|mission|nationals|citizens|americans|expatriates)\b|\b(?:embass(?:y|ies)|consulates?|diplomats?|state department|foreign ministry)\b[^.]{0,30}\b(?:clos(?:es?|ed)|shuts?|shut|suspends?|suspended|withdraw\w*|withdrew|evacuat\w*|orders?|ordered|pulls? out)\b|\b(?:non[ -]?essential|dependents?|family members|all staff|embassy staff)\b[^.]{0,30}\b(?:ordered|told|instructed|must|to leave|to depart|evacuated|withdrawn)\b|\b(?:level\s?4|do not travel|leave (?:the country )?immediately|leave immediately|leave now|depart immediately|immediate departure|must leave|ordered to leave)\b|\bno[ -]fly(?: zone)?\b|\b(?:clos(?:es?|ed)|shuts?|shut|block\w*|restrict\w*)\b[^.]{0,20}\b(?:its |the )?airspace\b|\bairspace\b[^.]{0,25}\b(?:closed|closure|shut|no[ -]fly|banned|off[ -]limits)\b|\b(?:bans?|banned|prohibits?|prohibited|suspends?|suspended|halts?|halted|grounds?|grounded)\b[^.]{0,30}\b(?:flights?|airlines?|air traffic|overflights?|airspace)\b|\bflight ban\b|(?:대사관|영사관|공관)[^.]{0,14}(?:철수|폐쇄|운영\s?중단|업무\s?중단|문\s?닫)|(?:비필수|비상주)[^.]{0,10}(?:인원|인력|직원)[^.]{0,10}(?:철수|출국|귀국)|(?:자국민|교민|재외국민|외국인)[^.]{0,15}(?:즉시|즉각|당장|전원)\s?(?:출국|대피|철수)|출국\s?(?:권고|명령|지시)|대피령|철수\s?명령|영공\s?(?:폐쇄|봉쇄|통제)|비행금지\s?(?:구역|령|공고|조치)|항공기?\s?(?:운항\s?)?(?:중단|결항|금지)|항공\s?운항\s?(?:중단|금지))/i;

const EVAC_PRE =
  /(?:\b(?:authori[sz]\w+|allows?|allowed|permits?|permitted|voluntary|raises?|raised|increas\w+|heighten\w+|issues?|reissues?|updates?|urges?|warns?|advis\w+|cautions?|temporar\w*|partial(?:ly)?|limited|some|precautionary|level\s?[23]\b|restricts?|reduces?|draws? down)\b[^.]{0,50}\b(?:departure|staff|personnel|dependents?|families|travel advisory|advisory|warning|citizens|nationals|flights?|airspace|leav\w*|caution|evacuat\w*|embass(?:y|ies))\b|(?:자발적|일부|부분|임시|잠정|경보\s?(?:발령|상향)|주의보?\s?(?:발령|상향)|여행\s?자제|신중|단계적\s?축소|인원\s?감축))/i;

/* ─────────────── 갈래 4 — 금융제재·결제망 차단·긴급 자본통제 ─────────────── */

const FIN_CTX =
  /(?:\b(?:ofac|treasury|sanctions?|sanctioned|embargo(?:es)?|european union|eu|g7|g-7|white house|swift|banking (?:network|system|messaging)|payment (?:network|system|channel|channels)|asset freeze|frozen assets?|central bank|banks?|banking sector|capital controls?|currency controls?|foreign exchange controls?|fx controls?|exchange rate|interest rates?|emergency rate|correspondent banks?|clearing house|financial (?:system|sector|institutions?)|stock exchange|trading)\b|(?:제재|스위프트|SWIFT|결제망|자산\s?동결|자본\s?통제|외환\s?통제|외국환|환율|중앙은행|은행|금융|금리|증시|거래소))/i;

const FIN_DEESC =
  /(?:\b(?:lift(?:s|ed|ing)?|ease(?:s|d|ing)?|relax(?:es|ed|ing)?|waiv(?:e|es|ed|er|ing)|remov(?:e|es|ed|ing)|delist(?:s|ed|ing)?|suspend(?:s|ed|ing)?|end(?:s|ed|ing)?|sunset(?:s|ting)?|unfreez(?:e|es|ed|ing)|unblock(?:s|ed|ing)?|restor(?:e|es|ed|ing)|reinstat(?:e|es|ed|ing)|reconnect(?:s|ed|ing)?|eliminat(?:e|es|ed|ing)|extend(?:s|ed|ing)?)\b[^.]{0,40}\b(?:sanctions?|embargo|restrictions?|swift|assets?|funds?|capital controls?|payment|financial messaging|waiver|pause|suspension|relief)\b|(?:제재[^.]{0,12}(?:해제|완화|유예|면제|철회|종료)|(?:해제|완화|유예|면제|철회|종료)[^.]{0,10}제재|자산\s?동결[^.]{0,8}해제|SWIFT[^.]{0,10}(?:복귀|복원|재연결|복구)|스위프트[^.]{0,10}(?:복귀|복원|재연결|복구)|자본\s?통제[^.]{0,8}해제|제재\s?(?:유예|면제)\s?(?:연장|갱신)))/i;

const FIN_IN_EFFECT =
  /(?:\b(?:tak(?:e|es|ing) effect|took effect|enter(?:s|ed|ing)? (?:in)?to force|in force|effective|comes? into effect|came into effect)\b|(?:발효|시행))/i;
const FIN_SANCTION_ACTION =
  /(?:\b(?:impos(?:e|es|ed|ing)|slap(?:s|ped)?|levied|unleash(?:es|ed)?|announc(?:e|es|ed|ing)|adopt(?:s|ed|ing)?|approv(?:e|es|ed|ing)|enact(?:s|ed|ing)?|sign(?:s|ed|ing)?|issu(?:e|es|ed|ing)|introduc(?:e|es|ed|ing)|tighten(?:s|ed|ing)?|expand(?:s|ed|ing)?|block(?:s|ed|ing)?|cut(?:s|ting)? off)\b|(?:부과|발표|승인|의결|채택|강화|확대|개시))/i;
const FIN_MAJOR_SCALE =
  /(?:\b(?:major|sweeping|unprecedented|far[ -]reaching|massive|broad|wide[ -]ranging|tough|harsh|package|round|largest|biggest|coordinated|central bank|banks?|swift|oil|energy|shipping|state[ -]owned|sovereign fund|defen[cs]e|military[ -]industrial|oligarchs?|tankers?|ports?|crypto|chip\w*|semiconductors?|tech sector|technology sector)\b|(?:대규모|전면|초강력|역대급|패키지|중앙은행|은행|에너지|원유|해운|국영|국부펀드|방산|암호화폐|가상자산|반도체))/i;

const FIN_SWIFT_WORD =
  /(?:\b(?:swift|payment (?:system|network|channel|channels)|banking (?:network|system)|correspondent banks?|clearing system|financial messaging)\b|(?:스위프트|SWIFT|결제망|결제\s?시스템|은행\s?간\s?결제))/i;
const FIN_CUT_ACTION =
  /(?:\b(?:cut(?:s|ting)? off|expel(?:s|led|ling)?|remov(?:e|es|ed|ing)|disconnect(?:s|ed|ing)?|suspend(?:s|ed|ing)?|ban(?:s|ned|ning)?|bar(?:s|red|ring)?|block(?:s|ed|ing)?|isolat(?:e|es|ed|ing)|sever(?:s|ed|ing)?|exclud(?:e|es|ed|ing)|kick(?:s|ed|ing)? out|shut(?:s|ting)? out|shut out)\b|(?:차단|제외|배제|퇴출|분리|단절|중단|금지))/i;

const FIN_ASSET_FREEZE =
  /(?:\b(?:asset freeze|freez(?:e|es|ing)|frozen)\b[^.]{0,25}\b(?:assets?|reserves?|accounts?|funds?|holdings?)\b|\b(?:seiz(?:e|es|ed|ing|ure)|confiscat(?:e|es|ed|ing))\b[^.]{0,20}\b(?:assets?|reserves?|funds?|holdings?)\b|(?:자산\s?(?:동결|압수|몰수)|(?:자산|계좌|자금)[^.]{0,10}동결))/i;

const FIN_CAPITAL_CONTROLS =
  /(?:\b(?:capital controls?|currency controls?|foreign exchange controls?|fx controls?|withdrawal limits?|cash withdrawal limits?|bank holiday|payment moratorium|debt moratorium|deposit freeze|deposit freeze)\b|(?:자본\s?통제|외환\s?통제|외국환\s?통제|송금\s?(?:제한|통제)|인출\s?한도|은행\s?휴업|모라토리엄|예금\s?동결))/i;
const FIN_EMERGENCY_RATE =
  /(?:\b(?:emergency (?:interest )?rate (?:hike|cut|rise|increase|decision|action)|emergency rate|surprise (?:rate )?(?:hike|cut)|unexpected (?:rate )?(?:hike|cut)|unscheduled (?:rate )?(?:meeting|decision)|emergency meeting on (?:interest )?rates)\b|(?:긴급\s?(?:금리|인상|인하|외환|회의)|깜짝\s?(?:금리|인상|인하)|전격\s?(?:인상|인하)|임시\s?(?:금리|통화정책)))/i;

const FIN_PRE_ADVISORY =
  /(?:\b(?:warns?|advis\w+|urges?|cautions?|tells?)\b[^.]{0,40}\b(?:banks?|lenders?|financial institutions?|payment|swift|lenders?)\b|(?:은행|금융기관)[^.]{0,10}(?:권고|경고|주의))/i;

function financialActiveRule(head: string): string | null {
  const sanctionWord = /(?:\bsanctions?\b|\bembargo(?:es)?\b|제재|금수)/i.test(head);
  if (sanctionWord && FIN_IN_EFFECT.test(head)) return "financial:sanctions-effective";
  if (sanctionWord && FIN_SANCTION_ACTION.test(head) && FIN_MAJOR_SCALE.test(head)) return "financial:sanctions-package";
  if (FIN_SWIFT_WORD.test(head) && FIN_CUT_ACTION.test(head)) return "financial:swift-cutoff";
  if (FIN_ASSET_FREEZE.test(head)) return "financial:asset-freeze";
  if (FIN_CAPITAL_CONTROLS.test(head)) return "financial:capital-controls";
  if (FIN_EMERGENCY_RATE.test(head)) return "financial:emergency-rate";
  return null;
}

/* ─────────────── 갈래별 상태 판정 ─────────────── */

type RawHit = { kind: TraderTriggerKind; state: TraderTriggerState; matchedRule: string };

function matchEvacuation(head: string): RawHit | null {
  if (!EVAC_CTX.test(head)) return null;
  if (EVAC_DEESC.test(head)) {
    return { kind: "evacuation_no_fly", state: "deescalation", matchedRule: "evacuation:reopen" };
  }
  if (EVAC_ACTIVE.test(head)) {
    if (QUALIFIER_RE.test(head)) {
      return { kind: "evacuation_no_fly", state: "pre_escalation", matchedRule: "evacuation:partial" };
    }
    const rule = /\bno[ -]fly\b|airspace\b[^.]{0,25}\b(?:closed|closure|shut|banned)|flight ban|\b(?:bans?|banned|prohibits?|prohibited|suspends?|suspended|halts?|halted|grounds?|grounded)\b[^.]{0,30}\b(?:flights?|airlines?|air traffic|overflights?|airspace)\b|영공\s?(?:폐쇄|봉쇄|통제)|비행금지|항공기?\s?(?:운항\s?)?(?:중단|결항|금지)/i.test(
      head,
    )
      ? "evacuation:airspace-no-fly"
      : "evacuation:embassy-withdrawal";
    return { kind: "evacuation_no_fly", state: "active_trigger", matchedRule: rule };
  }
  if (EVAC_PRE.test(head)) {
    return { kind: "evacuation_no_fly", state: "pre_escalation", matchedRule: "evacuation:advisory" };
  }
  return null;
}

function matchShipping(head: string): RawHit | null {
  if (!SHIP_CTX.test(head)) return null;
  if (SHIP_DEESC.test(head)) {
    return { kind: "shipping_reroute_halt", state: "deescalation", matchedRule: "shipping:resume" };
  }
  if (SHIP_ACTIVE.test(head)) {
    if (QUALIFIER_RE.test(head)) {
      return { kind: "shipping_reroute_halt", state: "pre_escalation", matchedRule: "shipping:partial" };
    }
    return { kind: "shipping_reroute_halt", state: "active_trigger", matchedRule: shippingRule(head) };
  }
  if (SHIP_PRE.test(head)) {
    return { kind: "shipping_reroute_halt", state: "pre_escalation", matchedRule: "shipping:advisory" };
  }
  return null;
}

function matchSupply(head: string): RawHit | null {
  if (!SUPPLY_CTX.test(head)) return null;
  if (SUPPLY_DEESC.test(head)) {
    return { kind: "supply_force_majeure", state: "deescalation", matchedRule: "supply:resume" };
  }
  const rule = supplyActiveRule(head);
  if (rule) {
    if (QUALIFIER_RE.test(head)) {
      return { kind: "supply_force_majeure", state: "pre_escalation", matchedRule: `${rule}-partial` };
    }
    return { kind: "supply_force_majeure", state: "active_trigger", matchedRule: rule };
  }
  const pre = /\b(?:warns?|advis\w+|cautions?|urges?|temporar\w+|partial(?:ly)?|limited|some|precautionary|maintenance|curbs? some)\b|(?:일부|부분|임시|잠정|정비|점검)/i;
  if (pre.test(head)) {
    return { kind: "supply_force_majeure", state: "pre_escalation", matchedRule: "supply:partial" };
  }
  return null;
}

function matchFinancial(head: string): RawHit | null {
  if (!FIN_CTX.test(head)) return null;
  if (FIN_DEESC.test(head)) {
    return { kind: "financial_sanction_shock", state: "deescalation", matchedRule: "financial:waiver-ease" };
  }
  const rule = financialActiveRule(head);
  if (rule) {
    if (QUALIFIER_RE.test(head)) {
      return { kind: "financial_sanction_shock", state: "pre_escalation", matchedRule: `${rule}-partial` };
    }
    return { kind: "financial_sanction_shock", state: "active_trigger", matchedRule: rule };
  }
  if (FIN_PRE_ADVISORY.test(head)) {
    return { kind: "financial_sanction_shock", state: "pre_escalation", matchedRule: "financial:advisory" };
  }
  return null;
}

function classifyHeadline(head: string): RawHit | null {
  if (!head) return null;
  if (ADVICE_RE.test(head)) return null;
  if (SPECULATION_RE.test(head)) return null;
  if (DENIAL_RE.test(head)) return null;

  // 공역 폐쇄가 해협·선박 낱말과 겹칠 수 있어 대사관·비행금지 갈래를 먼저 본다
  return matchEvacuation(head) ?? matchShipping(head) ?? matchSupply(head) ?? matchFinancial(head);
}

/* ─────────────── 공개 API ─────────────── */

export type TraderTriggerClassification = {
  kind: TraderTriggerKind;
  state: TraderTriggerState;
  matchedRule: string;
  symbols: readonly string[];
};

/**
 * 기사 한 건 → 트레이더 선행 트리거 판별.
 * 신뢰 매체·공식 발표가 아니거나, 추측·논평·부인 기사면 null.
 */
export function classifyTraderTrigger(item: TraderTriggerNewsLike): TraderTriggerClassification | null {
  if (!isTrustedTraderTriggerItem(item)) return null;
  const head = headlineOf(item);
  const hit = classifyHeadline(head);
  if (!hit) return null;
  return { ...hit, symbols: TRADER_TRIGGER_SYMBOLS[hit.kind] };
}

/**
 * 배너·카드처럼 이미 통과한 속보 한 줄의 제목만으로 판별할 때.
 * 출처 등급 검사는 파이프라인이 이미 했으므로 여기서는 문장만 본다.
 */
export function classifyTraderTriggerForAlert(input: {
  title?: string | null;
  text?: string | null;
}): TraderTriggerClassification | null {
  const head = flatten(input.title);
  const hit = classifyHeadline(head);
  if (!hit) return null;
  return { ...hit, symbols: TRADER_TRIGGER_SYMBOLS[hit.kind] };
}

/** 트리거 목록에 보여 줄 신선도 창 — 72시간 */
export const TRADER_TRIGGER_MAX_AGE_MS = 72 * 3_600_000;
/** 목록 기본 상한 */
export const TRADER_TRIGGER_LIMIT = 6;

export type TraderTriggerEntry = {
  item: NewsStreamItem;
  kind: TraderTriggerKind;
  state: TraderTriggerState;
  matchedRule: string;
  symbols: readonly string[];
  /** epoch ms */
  at: number;
};

export type SelectTraderTriggerOptions = {
  now?: number;
  limit?: number;
  maxAgeMs?: number;
};

/**
 * 뉴스 풀 → 트레이더 선행 트리거 목록.
 * 신뢰 매체·공식 발표만, 최근 72시간, 최신순, 링크 중복 제거.
 */
export function selectTraderTriggers(
  items: readonly NewsStreamItem[],
  options: SelectTraderTriggerOptions = {},
): TraderTriggerEntry[] {
  const now = options.now ?? Date.now();
  const limit = options.limit ?? TRADER_TRIGGER_LIMIT;
  const maxAge = options.maxAgeMs ?? TRADER_TRIGGER_MAX_AGE_MS;
  const seen = new Set<string>();
  const rows: Array<{ entry: TraderTriggerEntry; at: number }> = [];

  for (const item of items) {
    if (!item || !item.id) continue;
    const at = Date.parse(item.pubDate ?? "");
    if (!Number.isFinite(at)) continue;
    if (at > now + 3_600_000) continue;
    if (now - at > maxAge) continue;
    const key = (item.link || item.id).toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    const hit = classifyTraderTrigger(item);
    if (!hit) continue;
    seen.add(key);
    rows.push({ entry: { item, ...hit, at }, at });
  }

  rows.sort((a, b) => b.at - a.at);
  return rows.slice(0, Math.max(0, limit)).map((row) => row.entry);
}
