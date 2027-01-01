/**
 * 속보수신함 「속보 뉴스」 갈래의 통과 기준 — 트레이더가 포지션 때문에 반드시 봐야 하는 급보만.
 *
 * 2026-12-21 지시: 일반 종합 뉴스 피드가 아니라 «트레이더 홀릭» 급보 전용으로 좁힌다.
 *  - 확실히 돈·포지션이 움직이는 것만 통과:
 *      · 해운 운항 중단·희망봉 우회·선박 피격/나포
 *      · 정유/가스/광산 불가항력(Force Majeure)·SPR 방출·수출통제 실제 발효
 *      · 긴급 금리 결정·중앙은행 개입·OFAC/SWIFT 제재 발효
 *      · 대사관 철수·자국민 대피령·FAA/EASA 비행금지·공항/원전/항만 실제 폐쇄
 *      · NATO 4·5조/상호방위조약 공식 소집·발동·핵/ICBM/직접 확전 타격
 *  - 무딘 것 제외:
 *      · 장기 국책투자(capex) 계획/발표 기사 → 하단 「시장·거시 뉴스」 탭으로만
 *      · 실제 폐쇄·운항 중단·요격 대응이 없는 단순 드론 목격·구두 경고
 *      · 단순 국지 단신·의전·외교 회담 예고
 *  - 전보 갈래(피격·전술 전보, UKMTO/NGA/사건 파일)는 기존 갈래 분리(#1034)대로 그대로 둔다.
 *  - 추가 유료 API 0원 · 순수 함수만.
 */

import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { classifyMediaTier, extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { officialSiteFromHost } from "@/lib/officialSites";
import {
  classifyTraderTrigger,
  type TraderTriggerClassification,
} from "@/lib/traderGeopoliticalTriggers";
import {
  detectAllianceGreyzoneSignal,
  type AllianceGreyzoneInput,
  type AllianceGreyzoneSignal,
} from "@/lib/allianceGreyzoneSignals";

/** 통과한 하드 카탈리스트의 갈래 */
export type HardCatalystKind =
  | "shipping_halt"
  | "supply_sanction"
  | "rates_sanctions"
  | "evacuation_closure"
  | "alliance_nuclear_strike";

export type HardCatalystInput = {
  title?: string | null;
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
  link?: string | null;
  source?: string | null;
  publisher?: string | null;
  category?: string | null;
  outletVetted?: boolean;
  trustTier?: number | null;
  sourceLabel?: string | null;
};

export type HardCatalystMatch = {
  kinds: HardCatalystKind[];
  /** 트레이더 선행 트리거 판별이 걸렸으면 그 결과(발효·단행 / 완화·재개만 통과) */
  traderTrigger: TraderTriggerClassification | null;
  /** 회색지대·동맹 조약 신호가 걸렸으면 그 결과(공식 발동·공식 소집만 통과) */
  greyzone: AllianceGreyzoneSignal | null;
  matchedRule: string;
};

function flatten(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function headlineOf(input: HardCatalystInput): string {
  return `${flatten(input.title)} ${flatten(input.titleKo)}`.trim();
}

function bodyOf(input: HardCatalystInput): string {
  return `${flatten(input.summary)} ${flatten(input.bodyKo)}`.trim();
}

/* ─────────────── 매체 가드 ─────────────── */

/**
 * 하드 카탈리스트 판별에 쓸 수 있는 출처인가.
 * 링크·발행처가 아예 없는 경우(상위 파이프라인이 이미 거른 테스트·내부 항목)만 통과를 허용하고,
 * 출처가 적혀 있으면 검증 매체(Tier 1~2) 또는 공식 도메인만 통과한다.
 */
export function isTrustedCatalystSource(input: HardCatalystInput): boolean {
  const sourceName = (input.publisher || input.source || input.sourceLabel || "").trim();
  const link = (input.link ?? "").trim();
  // 링크가 없으면 매체 등급을 확인할 수 없다 — 수집 단계(`shouldKeepRssFlashInInbox`)가 이미 거른 항목으로 본다
  if (!link) return true;
  if (!sourceName) return true;
  if (
    isRumorTabloidNoise({
      title: input.title,
      titleKo: input.titleKo,
      link: input.link,
      source: input.source,
      publisher: input.publisher,
      category: input.category,
      outletVetted: input.outletVetted,
    })
  ) {
    return false;
  }
  const host = extractHostname(link);
  if (host && isNonDeskHost(host)) return false;
  if (host && officialSiteFromHost(host)) return true;
  if (typeof input.trustTier === "number" && input.trustTier > 2) return false;
  const vetted =
    typeof input.outletVetted === "boolean" ? input.outletVetted : isVettedOutlet(sourceName, link);
  if (!vetted) return false;
  return classifyMediaTier(sourceName, link) <= 2;
}

/* ─────────────── 하드 카탈리스트 문장 규칙 ─────────────── */

const SHIPPING_CTX =
  /(?:\b(?:strait of hormuz|hormuz|red sea|suez(?: canal)?|panama canal|taiwan strait|malacca|bab[ -]el[ -]mandeb|gulf of aden|black sea|chokepoints?|ports?|harbou?rs?|terminals?|tankers?|vessels?|ships?|cargo|freight|shipping|carriers?|transits?)\b|호르무즈|홍해|수에즈|파나마\s?운하|대만\s?해협|말라카|바브엘만데브|아덴만|흑해|항만|항구|터미널|유조선|선박|상선|화물선|컨테이너선|해운|선사|운항|통항)/i;
const SHIPPING_ACT =
  /(?:\b(?:clos(?:e|es|ed|ing|ure)|shut(?:s|ting)?|halt(?:s|ed|ing)?|suspend(?:s|ed|ing|sion)?|block(?:s|ed|ing|ade)|seiz(?:e|es|ed|ing|ure)|hijack(?:s|ed|ing)?|detain(?:s|ed|ing)?|captur(?:e|es|ed|ing)|attack(?:s|ed|ing)?|struck|hit|damag(?:e|es|ed)|mine(?:s|d)?|rerout(?:e|es|ed|ing)|divert(?:s|ed|ing)?|cape of good hope|grounded?)\b|폐쇄|봉쇄|중단|정지|차단|나포|억류|납치|피격|공격|폭발|화재|우회|희망봉|좌초)/i;
const SHIPPING_REROUTE_RE =
  /(?:\b(?:cape of good hope|rerout(?:e|es|ed|ing)|divert(?:s|ed|ing)?)\b|희망봉|우회)/i;

const SUPPLY_CTX =
  /(?:\b(?:refiner(?:y|ies)|oilfields?|oil fields?|gasfields?|gas fields?|pipelines?|lng|export terminals?|import terminals?|mines?|smelters?|crude|oil|natural gas|gas (?:supply|flows?|output)|force majeure|strategic petroleum reserve|spr|semiconductors?|chips?|chipmakers?|rare earths?|critical minerals?|lithium|gallium|germanium|graphite|antimony|cobalt|nickel|uranium|wheat|grains?|fertiliz(?:er|ers)|opec\+?)\b|정유|유전|가스전|파이프라인|광산|제련소|원유|천연가스|액화천연가스|비축유|전략비축유|반도체|희토류|핵심\s?광물|리튬|갈륨|게르마늄|흑연|안티모니|코발트|니켈|우라늄|곡물|비료|불가항력)/i;
const SUPPLY_ACT =
  /(?:\b(?:force majeure|halt(?:s|ed|ing)?|shut(?:s|ting)?|shutdown|suspend(?:s|ed|ing|sion)?|stop(?:s|ped|ping)?|clos(?:e|es|ed|ing|ure)|cut(?:s|ting)?|outage|explosion|fire|offline|disrupt(?:s|ed|ing|ion|ions)|releas(?:e|es|ed|ing)|takes? effect|effective|in force|impos(?:e|es|ed|ing)|ban(?:s|ned|ning)?|prohibit(?:s|ed|ing)?|restrict(?:s|ed|ing)?|curb(?:s|ed|ing)?|embargo)\b|불가항력|가동\s?중단|생산\s?중단|수출\s?중단|봉쇄|폐쇄|중단|정지|감산|방출|발효|시행|부과|금지|제한|화재|폭발|정전)/i;

const RATES_CTX =
  /(?:\b(?:federal reserve|the fed|fed\b|fomc|ecb\b|bank of japan|boj\b|bank of korea|bok\b|pboc\b|central bank(?:s)?|interest rates?|policy rates?|emergency rate|currency|forex|fx|ofac|treasury|swift|sanctions?|embargo|asset freeze|capital controls?)\b|연준|연방준비제도|FOMC|유럽중앙은행|일본은행|한국은행|한은|인민은행|중앙은행|기준금리|긴급\s?금리|외환|환율|제재|스위프트|SWIFT|자산\s?동결|자본\s?통제|외환\s?통제)/i;
const RATES_ACT =
  /(?:\b(?:emergency (?:interest )?rate (?:hike|cut|rise|increase|decision|action)|emergency rate|surprise (?:rate )?(?:hike|cut)|unexpected (?:rate )?(?:hike|cut)|unscheduled (?:rate )?(?:meeting|decision)|interven(?:e|es|ed|ing|tion)|cuts? rates?|hikes? rates?|raises? rates?|lowers? rates?|takes? effect|took effect|in force|effective|impos(?:e|es|ed|ing)|slap(?:s|ped)?|cut(?:s|ting)?\b[^.]{0,40}\boff\b|cut(?:s|ting)? off|expel(?:s|led|ling)?|disconnect(?:s|ed|ing)?|asset freeze|freez(?:e|es|ing)|frozen)\b|긴급\s?(?:금리|인상|인하|회의|개입)|깜짝\s?(?:금리|인상|인하)|전격\s?(?:인상|인하)|개입|발효|시행|부과|동결|차단|퇴출)/i;

const CLOSURE_CTX =
  /(?:\b(?:embass(?:y|ies)|consulates?|state department|citizens|nationals|foreign nationals|travel advisory|no[ -]fly|airspace|faa|easa|flight ban|airports?|nuclear (?:power )?plants?|reactors?|ports?|harbou?rs?)\b|대사관|영사관|공관|재외국민|자국민|교민|여행\s?경보|비행금지|영공|공항|원전|원자로|항만|항구)/i;
const CLOSURE_ACT =
  /(?:\b(?:evacuat\w*|orders? to leave|ordered to leave|leave immediately|immediate departure|must leave|withdraw\w*|clos(?:e|es|ed|ing|ure)|shuts?|shut|suspends?|suspended|suspension|halts?|halted|grounds?|grounded|no[ -]fly|flight ban|bans? (?:all )?flights?|level\s?4|do not travel|takes? effect|effective)\b|철수|대피|대피령|즉시\s?출국|출국\s?(?:권고|명령)|폐쇄|봉쇄|운영\s?중단|업무\s?중단|운항\s?중단|결항|비행금지|통제)/i;

const ALLIANCE_TREATY_CTX =
  /(?:\b(?:nato|article 4|article 5|article iv|article v|mutual defense|collective defense|csto|north atlantic council)\b|나토|NATO|4조|5조|상호방위|집단방위|집단안보|북대서양이사회)/i;
const ALLIANCE_TREATY_ACT =
  /(?:\b(?:invok(?:e|es|ed|ing)|trigger(?:s|ed|ing)?|conven(?:e|es|ed|ing)|activ(?:e|es|ed|ing|ation)|appl(?:y|ies|ied))\b|발동|소집|적용|개시)/i;
/** 핵·ICBM·수뇌부 타격·직접 확전처럼 «확전을 넘어선 타격»만 — 일상 미사일 보도는 거른다 */
const NUCLEAR_STRIKE_CTX =
  /(?:\b(?:icbm|intercontinental ballistic|nuclear (?:strike|attack|warhead|test|launch|detonation|escalation)|tactical nuclear|decapitation strike|direct (?:strike|attack|conflict|clash)|nato member|allied territory)\b|대륙간탄도미사일|ICBM|핵\s?(?:타격|공격|탄두|실험|시험|발사|확전)|수뇌부\s?(?:타격|제거)|직접\s?(?:타격|공격|충돌|확전))/i;
const NUCLEAR_STRIKE_ACT =
  /(?:\b(?:launch(?:es|ed|ing)?|test(?:s|ed|ing)?|fir(?:e|es|ed|ing)|strikes?|struck|attack(?:s|ed|ing)?|detonat(?:e|es|ed)|escalat(?:e|es|ed|ing)|invoked?|triggered?)\b|발사|시험|실험|타격|공격|폭발|확전|발동)/i;

/** 공식 발동·소집으로 보는 동맹 조약 규칙 — NATO 4조 소집·NAC 긴급 회의·5조·상호방위·CSTO 4조 */
const ALLIANCE_ACCEPT_RULES = new Set([
  "alliance:nato_article_5",
  "alliance:nato_article_4",
  "alliance:nac_emergency",
  "alliance:mutual_defense_treaty",
  "alliance:csto_article_4",
  "alliance:official_deescalation",
]);

/** 회색지대 드론·영공 신호 가운데 «실제 폐쇄·운항 중단·요격 대응»이 동반된 것만 */
const GREYZONE_ACTION_RE =
  /(?:\b(?:clos(?:e|es|ed|ing|ure)|shut(?:s|ting)?|halt(?:s|ed|ing)?|suspend(?:s|ed|ing|sion)?|ground(?:s|ed|ing)?|cancel(?:s|led|ed|ing)?|divert(?:s|ed|ing)?|rerout(?:e|es|ed|ing)|scrambl(?:e|es|ed|ing)|intercept(?:s|ed|ing)?|shot down|down(?:s|ed|ing)?|notam|evacuat\w*)\b|폐쇄|봉쇄|중단|결항|회항|요격|격추|발진|긴급\s?출항)/i;

/** 추측·논평·전망 — 실제 실행이 아니면 뺀다 (트리거 판별기와 같은 경계) */
const SPECULATION_RE =
  /(?:\b(?:could|might|would|should|may|fears?|worries|outlook|preview|forecast\w*|predict\w*|speculat\w*|reportedly|rumou?rs?|unconfirmed|set to|poised to|likely to|expected to|weigh\w*|consider\w*|mulls?|mulling|threaten\w*)\b|우려|전망|예상|예측|가능성|검토\s?(?:중|하고)|논의\s?(?:중|하고)|고려\s?(?:중|하고)|계획\s?(?:중|이|을|이라고)|예정|위협)/i;

/**
 * 일반 지정학·안보 RSS 속보 한 건이 «자산/예측시장 가격에 직접 꽂히는 급보»인지 판별.
 * 통과하면 갈래 목록과 걸린 규칙, 아니면 null.
 */
export function classifyHardCatalyst(input: HardCatalystInput): HardCatalystMatch | null {
  if (!isTrustedCatalystSource(input)) return null;
  const head = headlineOf(input);
  if (!head) return null;
  const text = `${head} ${bodyOf(input)}`.trim();
  if (SPECULATION_RE.test(head)) return null;

  // ① 트레이더 선행 트리거 — 발효·단행과 완화·재개만 통과(임시 경보·부분 제한은 거른다)
  const traderTrigger = classifyTraderTrigger({
    title: input.title ?? undefined,
    titleKo: input.titleKo ?? undefined,
    summary: input.summary ?? undefined,
    bodyKo: input.bodyKo ?? undefined,
    link: input.link ?? undefined,
    source: input.source ?? undefined,
    publisher: input.publisher ?? input.sourceLabel ?? undefined,
    trustTier: input.trustTier ?? undefined,
    outletVetted: input.outletVetted,
    category: input.category ?? undefined,
  });
  const acceptedTrigger =
    traderTrigger && traderTrigger.state !== "pre_escalation" ? traderTrigger : null;

  // ② 회색지대·동맹 조약 신호 — 공식 발동·공식 소집만. 단순 드론 목격은 실제 대응이 있을 때만
  const greyInput: AllianceGreyzoneInput = {
    title: input.title ?? "",
    titleKo: input.titleKo ?? null,
    summary: input.summary ?? null,
    bodyKo: input.bodyKo ?? null,
    link: input.link ?? null,
    source: input.source ?? null,
    publisher: input.publisher ?? input.sourceLabel ?? null,
    category: input.category ?? null,
    outletVetted: input.outletVetted,
    trustTier: input.trustTier ?? null,
  };
  let greyzone = detectAllianceGreyzoneSignal(greyInput);
  if (greyzone) {
    const accepted =
      greyzone.kind === "alliance_treaty_trigger"
        ? ALLIANCE_ACCEPT_RULES.has(greyzone.matchedRule)
        : GREYZONE_ACTION_RE.test(text);
    if (!accepted) greyzone = null;
  }

  const kinds: HardCatalystKind[] = [];
  let matchedRule = "";

  if (acceptedTrigger) {
    kinds.push(
      acceptedTrigger.kind === "shipping_reroute_halt"
        ? "shipping_halt"
        : acceptedTrigger.kind === "supply_force_majeure"
          ? "supply_sanction"
          : acceptedTrigger.kind === "evacuation_no_fly"
            ? "evacuation_closure"
            : "rates_sanctions",
    );
    matchedRule = acceptedTrigger.matchedRule;
  }

  if (greyzone) {
    kinds.push("alliance_nuclear_strike");
    matchedRule = matchedRule || greyzone.matchedRule;
  }

  // ③ 트리거·회색지대 판별이 놓친 하드 카탈리스트 문장 규칙
  if (kinds.length === 0) {
    if (SHIPPING_CTX.test(head) && SHIPPING_ACT.test(head)) {
      kinds.push("shipping_halt");
      matchedRule = SHIPPING_REROUTE_RE.test(head) ? "hard:reroute" : "hard:shipping-halt";
    } else if (SUPPLY_CTX.test(head) && SUPPLY_ACT.test(head)) {
      kinds.push("supply_sanction");
      matchedRule = "hard:supply-halt";
    } else if (RATES_CTX.test(head) && RATES_ACT.test(head)) {
      kinds.push("rates_sanctions");
      matchedRule = "hard:rates-sanctions";
    } else if (CLOSURE_CTX.test(head) && CLOSURE_ACT.test(head)) {
      kinds.push("evacuation_closure");
      matchedRule = "hard:closure";
    } else if (ALLIANCE_TREATY_CTX.test(head) && ALLIANCE_TREATY_ACT.test(head)) {
      kinds.push("alliance_nuclear_strike");
      matchedRule = "hard:alliance-trigger";
    } else if (NUCLEAR_STRIKE_CTX.test(head) && NUCLEAR_STRIKE_ACT.test(head)) {
      kinds.push("alliance_nuclear_strike");
      matchedRule = "hard:nuclear-strike";
    }
  }

  if (kinds.length === 0) return null;
  return {
    kinds: Array.from(new Set(kinds)),
    traderTrigger: acceptedTrigger,
    greyzone,
    matchedRule,
  };
}

export function isMarketMovingGeopoliticalFlash(input: HardCatalystInput): boolean {
  return classifyHardCatalyst(input) !== null;
}

/**
 * 속보수신함 목록 가드 — RSS 「속보 뉴스」 가운데 트레이더 급보만 남긴다.
 *  - 경제·시장 RSS: 상위 판정(`marketMacroUrgent`)을 통과한 것만(장기 capex 계획은 그쪽에서 이미 뺀다)
 *  - 지정학·안보 RSS: 하드 카탈리스트 판별을 통과한 것만. 단 속보 탭 채움용(`deskFill`, 확인 매체 최근 24시간)은 통과
 *  - 전보(liveua·ukmto·nga·newfeeds·case): 기존 갈래 분리대로 그대로 통과
 */
export function isDeskInboxEligibleStackItem(item: {
  source?: string | null;
  feedTopic?: string | null;
  marketMacroUrgent?: boolean;
  /** 속보 탭 채움용 기사 — 하드 카탈리스트 기준을 건너뛴다(경제·시장 피드는 제외) */
  deskFill?: boolean;
  title?: string | null;
  titleEn?: string | null;
  detail?: string | null;
  detailEn?: string | null;
  url?: string | null;
  sourceLabel?: string | null;
}): boolean {
  if (item.source !== "rss") return true;
  if (item.deskFill === true && item.feedTopic !== "economy") return true;
  if (item.feedTopic === "economy") return item.marketMacroUrgent === true;
  return classifyHardCatalyst({
    title: item.titleEn ?? item.title ?? "",
    titleKo: item.title ?? null,
    summary: item.detailEn ?? null,
    bodyKo: item.detail ?? null,
    link: item.url ?? null,
    sourceLabel: item.sourceLabel ?? null,
    publisher: item.sourceLabel ?? null,
    category: item.feedTopic ?? null,
  }) !== null;
}
