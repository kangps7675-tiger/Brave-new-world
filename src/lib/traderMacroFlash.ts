/**
 * 「3 시장」 화면 상단 FLASH 배너 — **순수 거시·경제 속보 공급 경로** (2026-12-28).
 *
 * 문제: 3키 배너 후보는 국방·지정학 피드(`/api/news-stream`의 hero·flashHeroes)뿐이었다.
 * `marketMacroItems`(경제 RSS: geo-trader·frontline-live)는 좌측 뉴스 불릿으로만 들어갔고,
 * 국방 피드에 섞여 오는 경제 속보는 `shouldOpenBreakingFlash`가
 *  - `SHOW_INVESTMENT_UI`(기본 OFF)로 `feedTopic: "economy"`를 막고
 *  - `feedTopic` 없는 «Fed cuts interest rates»를 `detectConflictEventClass === "unknown"`으로 막아
 * 3 시장 배너까지 도달하지 못했다.
 *
 * 이 모듈은 1 인프라·2 분쟁 화면 문턱(`shouldOpenBreakingFlash`)을 건드리지 않고,
 * **3 시장 전용** 규칙으로 이미 내려온 경제 피드 항목 가운데 실제로 중요한 거시 속보만 골라
 * FLASH 후보(HeroBreakingItem 모양)로 바꾼다. 새 유료 API·AI·번역 호출 0건 — 정규식 판정뿐이다.
 *
 * 통과(제목 기준, 결과 보도만):
 *  1) 중앙은행 금리 결정·긴급 조치 — Fed/ECB/BOJ/BOE/BOK/PBOC… 「cuts/hikes/holds rates」, 「기준금리 인하/동결」
 *  2) 거시 지표 서프라이즈 — CPI/PCE/GDP/NFP/PPI/실업률·소매판매 등이 예상치를 상회·하회
 *  3) 대형 관세·제재·수출통제 — 실제 부과·발효·확정 (위협·검토·협상은 제외)
 *  4) 국가 디폴트·뱅크런·신용등급 강등·서킷브레이커·거래 정지
 *  5) 대형 기업 쇼크 — 실적 서프라이즈·어닝쇼크·이익 경고·파산·대규모 감원·대형 M&A(규모 확인)
 *  6) 원자재·에너지·금·비트코인 가격 충격 — 급등락·사상 최고/최저·공급 차단·기록 돌파
 *
 * 차단: 예고·전망·검토·가능성·«ahead of»·미래형, 의견·해설·시황·추천, 단순 시황 잡담
 *       («Stocks edge higher», «Oil prices steady», «골드만, S&P 500 전망 상향» 등),
 *       45분보다 오래된 기사, 전선 단독 속보(«Pokrovsk falls»·«Russian missile strike…»).
 */

import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";
import type { MarketMacroEntry } from "@/lib/news/marketMacroNews";
import { isTrustedMarketMacroItem } from "@/lib/news/marketMacroNews";
import { isCityFallText } from "@/lib/cityFallFlash";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";

/** 3키 거시 Flash 신선도 — 기존 신속 속보(`FLASH_MAX_AGE_MINUTES`)와 같은 45분 */
export const TRADER_MACRO_FLASH_MAX_AGE_MINUTES = 45;
/** 발행처 선표기·시계 오차 허용 — 이보다 미래면 버린다 */
const TRADER_MACRO_FLASH_FUTURE_SKEW_MINUTES = 60;
/** `/api/market-macro-news`가 함께 내려보내는 3키 전용 후보 상한 */
export const TRADER_MACRO_FLASH_POOL_LIMIT = 24;

export type TraderMacroFlashKind =
  | "central_bank"
  | "macro_shock"
  | "macro_data"
  | "trade_shock"
  | "corporate_shock"
  | "commodity_shock";

export type TraderMacroFlashAssessment = {
  tier: 3 | 2;
  grade: 10 | 8;
  rank: "S" | "A";
  kind: TraderMacroFlashKind;
};

export type TraderMacroFlashInput = Pick<NewsStreamItem, "id" | "title"> &
  Partial<
    Pick<
      NewsStreamItem,
      | "titleKo"
      | "summary"
      | "bodyKo"
      | "link"
      | "source"
      | "publisher"
      | "pubDate"
      | "trustTier"
      | "outletVetted"
      | "category"
      | "feedTopic"
      | "econGenre"
    >
  > & {
    /** HeroBreakingItem이 이미 계산해 둔 나이(분) — 있으면 pubDate보다 우선한다 */
    ageMinutes?: number;
  };

export type TraderMacroFlashOptions = {
  /** 기준 시각(epoch ms) — 기본 Date.now() */
  now?: number;
};

/* ── 미래·예고·의견·추천 — 결과 보도가 아니다 ─────────────────── */

const MACRO_PREVIEW_OR_OPINION_RE = new RegExp(
  [
    // 앞으로의 일·예정·전망. «expected» 단독은 넣지 않는다 — «hotter than expected»는 결과 보도다
    String.raw`\b(?:ahead\s+of|what\s+to\s+(?:expect|watch)|week\s+ahead|preview|outlook|expected\s+to|(?:is|are|was|were)\s+expected|due\s+(?:to|on|this|next)|scheduled|set\s+to|poised\s+to|plans?\s+to|planning\s+to|prepares?\s+to|seeking\s+to|weighs?\s+to|awaits?|awaiting|eyes?\s+on|looks?\s+ahead)\b`,
    String.raw`\b(?:will|would|could|might)\b|\bmay\s+(?:cut|raise|hike|hold|lower|slash|fall|rise|drop|surge|miss|beat|not|be|face|post|report|impose|announce)\b`,
    // 헤드라인 미래형 «Fed to cut rates» 시작 구 — «OPEC+ agrees to cut» 같은 결과 보도는 잡지 않는다
    String.raw`^\s*(?:fed|ecb|boj|bok|pboc|boe|rba|snb|bank\s+of\s+[a-z]+|central\s+bank\w*|opec\+?|trump|biden|white\s+house|us|china|eu|kremlin|russia)\s+to\s+(?:cut|raise|hike|hold|lower|slash|impose|ban)\b`,
    String.raw`\b(?:opinion|editorial|column|commentary|analysis|explainer|explained|recap|roundup|wrap|live\s+(?:updates?|blog)|as\s+it\s+happened|newsletter|daily\s+brief|morning\s+brief)\b`,
    String.raw`\b(?:stocks?\s+to\s+(?:buy|sell|watch|own)|top\s+(?:picks?|stock\s+picks?)|best\s+stocks?|buy\s+rating|sell\s+rating|price\s+targets?|buy\s+the\s+dip|investment\s+advice|analyst\s+(?:picks?|recommend\w*))\b`,
    String.raw`전망|예상된다|예상되는|예상\s?중|앞두고|예정|관측|가능성|검토|논의|추진|계획|예고|오피니언|칼럼|사설|논평|해설|시론|시황|장\s?마감|오늘의\s?증시|주간\s?(?:전망|리뷰)|매수\s?추천|매도\s?추천|추천주|유망주|목표주가|투자의견`,
  ].join("|"),
  "i",
);

/** 아직 안 벌어진 일이라는 신호 — 뉴스성 문장을 걸러낸다 */
const SPECULATIVE_RE = new RegExp(
  [
    String.raw`\b(?:fears?|feared|worries|worry|concerns?|risk\s+of|risks?\s+of|threat\w*|possible|possibility|could|might|may\s+\w+|rumou?rs?|speculat\w*|jitters|prepares?|weighs?|mulls?|considers?|warns?|urges?|calls?\s+for)\b`,
    String.raw`우려|가능성|공포|위험|경계|촉각|진단|분석`,
  ].join("|"),
  "i",
);

/* ── 1) 중앙은행 금리 결정 ─────────────────────────────────────── */

const CENTRAL_BANK_NAME_RE = new RegExp(
  [
    String.raw`\b(?:fed|federal\s+reserve|fomc|powell|ecb|european\s+central\s+bank|lagarde|bank\s+of\s+japan|boj|ueda|bank\s+of\s+korea|bok|pboc|people'?s\s+bank\s+of\s+china|bank\s+of\s+england|boe|rba|rbnz|snb|bank\s+of\s+canada|banxico|reserve\s+bank\s+of\s+india|rbi|central\s+bank(?:s|ers?)?|monetary\s+policy)\b`,
    String.raw`연준|연방준비제도|FOMC|파월|유럽중앙은행|라가르드|일본은행|우에다|한국은행|한은|인민은행|영란은행|호주중앙은행|캐나다은행|스위스중앙은행|뉴질랜드중앙은행|중앙은행|금융통화위원회|금통위`,
  ].join("|"),
  "i",
);

/** 동사 + (관형어) + rates — «Fed cuts interest rates by 50 bps», «ECB holds rates steady» */
const RATE_ACTION_VERB_EN_RE =
  /\b(?:cut|cuts|hike|hikes|raise|raises|raised|lower|lowers|lowered|hold|holds|held|keep|keeps|kept|leave|leaves|left|slash|slashes|slashed|lifts?|lifted|maintains?|maintained)\b(?:\s+[\w%.-]+){0,5}\s+(?:interest\s+)?(?:rates?|borrowing\s+costs?)\b/i;

/** 현재진행형 결정은 문장 첫머리의 주체 바로 뒤일 때만 — «Fed minutes show officials wary of cutting rates»는 제외 */
const RATE_ACTION_GERUND_EN_RE =
  /^\s*(?:the\s+)?(?:fed|federal\s+reserve|fomc|ecb|boj|bank\s+of\s+[a-z]+|[a-z]+(?:'s)?\s+central\s+bank|central\s+bank(?:s|ers?)?|pboc|boe|rba|snb|banxico|reserve\s+bank\s+of\s+[a-z]+)\s+(?:is\s+)?(?:cutting|hiking|raising|lowering|holding|slashing|lifting)\b(?:[^.]{0,40})\b(?:interest\s+)?rates?\b/i;

/** 명사형 결정 — «surprise rate cut», «delivers rate cut», «rate cut by 25 bps» 끝맺음만 */
const RATE_ACTION_NOUN_EN_RE =
  /\b(?:emergency\s+(?:rate\s+)?(?:cut|hike|meeting|decision|action)|surprise\s+(?:rate\s+)?(?:cut|hike|meeting|decision|action)|(?:announces?|announced|unveils?|unveiled|delivers?|delivered)\b[^.]{0,32}\b(?:rate\s+)?(?:cut|hike|hold|decision)|(?:rate|interest[- ]rate)\s+(?:cut|hike|hold|decision|pause)(?=\s*(?:,|$|as\b|after\b|amid\b|to\b|by\b|of\b|\d))|(?:surprise|surprises|surprised|unexpected(?:ly)?)\b[^.]{0,40}\b(?:rate\s+)?(?:cut|hike)\b|quantitative\s+(?:easing|tightening)|rrr\s+cut|reserve\s+requirement\s+cut|yield\s+curve\s+control)/i;

/** 한국어 — «연준, 기준금리 0.25%p 인하», «한국은행 기준금리 동결 결정» */
const RATE_ACTION_KO_RE =
  /(?:기준|정책)\s?금리.{0,20}?(?:인상|인하|동결|결정|발표)|금리\s?(?:인상|인하|동결)\s?(?:결정|발표)|빅\s?컷|빅\s?스텝|자이언트\s?스텝|긴급\s?(?:금리|회의|인하|인상)|양적\s?(?:완화|긴축)|지급준비율\s?(?:인하|인상)/;

/** 결정이 아니라 «시사·기대»일 뿐인 제목을 거르는 보조 신호 (동사형 결정이 있으면 무시) */
const CB_SOFT_HINT_RE =
  /\b(?:signals?|hinted|hints?|expects?|hopes?|bets?|odds|debate|split|divided|dilemma|uncertain\w*|options?)\b|시사|기대감|논쟁|엇갈|분열/i;

function isCentralBankDecision(head: string): boolean {
  if (!CENTRAL_BANK_NAME_RE.test(head)) return false;
  const verb = RATE_ACTION_VERB_EN_RE.test(head) || RATE_ACTION_GERUND_EN_RE.test(head);
  const strong = verb || RATE_ACTION_NOUN_EN_RE.test(head) || RATE_ACTION_KO_RE.test(head);
  if (!strong) return false;
  if (!verb && CB_SOFT_HINT_RE.test(head)) return false;
  return true;
}

/* ── 2) 국가 단위 거시 충격 ────────────────────────────────────── */

const MACRO_SHOCK_RE = new RegExp(
  [
    String.raw`\b(?:sovereign\s+default|debt\s+default|sovereign\s+insolvency|defaults?\s+on\s+(?:its\s+|their\s+|the\s+)?(?:sovereign\s+)?(?:debt|bonds?|loans?)|bank\s+run|bank\s+(?:collapse[sd]?|failure|fails?|insolvency)|liquidity\s+(?:crisis|squeeze|crunch)|credit\s+crunch|capital\s+controls?|currency\s+(?:crisis|collapse)|financial\s+crisis|circuit\s+breakers?|trading\s+(?:halted|suspended)|flash\s+crash|black\s+(?:monday|friday|thursday)|contagion|bailout|bail-?out|debt\s+ceiling\s+(?:breach\w*|reached)|(?:enters?|fell\s+into|falls\s+into|declared)\s+(?:a\s+)?recession)\b`,
    String.raw`\b(?:moody'?s|s&p(?:\s+global)?|fitch|scope\s+ratings)\b[^.]{0,60}\b(?:downgrad\w*|upgrad\w*|cut\w*\s+(?:its\s+|the\s+)?(?:credit\s+|sovereign\s+|debt\s+)?rating)\b`,
    String.raw`\b(?:downgrad\w*|downgrade)\b[^.]{0,30}\b(?:credit|sovereign|debt)\s+rating\b|\bcredit\s+rating\s+(?:cut|downgrade|downgraded|lowered)\b`,
    String.raw`국가\s?디폴트|채무\s?불이행|국가\s?부도|뱅크런|은행\s?(?:파산|붕괴|영업정지)|신용\s?등급\s?(?:강등|하향)|등급\s?(?:강등|하향)|유동성\s?(?:위기|경색)|신용\s?경색|자본\s?통제|통화\s?위기|환율\s?위기|금융\s?위기|경제\s?위기|서킷\s?브레이커|사이드카|거래\s?정지|매매\s?정지|플래시\s?크래시|침체\s?진입|구제금융|긴급\s?자금\s?지원`,
  ].join("|"),
  "i",
);

/* ── 3) 거시 지표 서프라이즈 ───────────────────────────────────── */

const MACRO_DATA_INDICATOR_RE = new RegExp(
  [
    String.raw`\b(?:consumer\s+price\s+index|core\s+cpi|\bcpi\b|producer\s+price\s+index|core\s+ppi|\bppi\b|personal\s+consumption\s+expenditures?|core\s+pce|\bpce\b|gross\s+domestic\s+product|\bgdp\b|non-?farm\s+payrolls?|\bnfp\b|payrolls?|jobs\s+report|unemployment\s+rate|jobless\s+claims|retail\s+sales|home\s+sales|new\s+home\s+sales|existing\s+home\s+sales|auto\s+sales|vehicle\s+sales|industrial\s+production|\bpmi\b|inflation|consumer\s+prices?|wholesale\s+prices?|wage\s+growth|average\s+hourly\s+earnings|trade\s+balance|durable\s+goods|factory\s+orders)\b`,
    String.raw`소비자\s?물가|생산자\s?물가|물가\s?(?:상승률|지표|상승|하락|둔화|급등|급락)|인플레이션|국내총생산|경제\s?성장률|성장률|비농업|고용\s?(?:지표|보고서|통계)|실업률|신규\s?실업수당|소매판매|주택\s?판매|자동차\s?판매|산업생산|구매관리자지수`,
  ].join("|"),
  "i",
);

const DATA_SURPRISE_RE = new RegExp(
  [
    String.raw`\b(?:hotter|cooler|higher|lower|softer|stronger|weaker|slower|faster|more|less|bigger|smaller|worse|better)\s+than\s+(?:expected|forecast|forecasts|estimates?|consensus|projections?)\b`,
    String.raw`\b(?:beats?|misses?|missed|tops?|topped|trails?|surpasses?|exceeds?|falls?\s+short\s+of|smash(?:es|ed)?|blows?\s+(?:past|through))\s+(?:analysts'?\s+|economists'?\s+|market\s+)?(?:expectations?|forecasts?|estimates?|consensus|projections?)\b`,
    String.raw`\b(?:surprise|surprises|surprised|unexpectedly|unexpected|blowout|beat\s+estimates?|miss(?:es)?\s+estimates?|above\s+forecasts?|below\s+forecasts?)\b`,
    String.raw`예상\s?(?:치|보다)\s?(?:상회|하회|웃돌|밑돌|초과|미달)|예상보다\s?(?:높|낮|많|적|강|약|커|작)|서프라이즈|깜짝`,
  ].join("|"),
  "i",
);

/** 실제 발표·집계 동사 — «Fed's Waller says inflation is higher than expected» 같은 발언은 거른다 */
const DATA_RELEASE_VERB_RE = new RegExp(
  [
    String.raw`\b(?:comes?\s+in|came\s+in|climbs?|climbed|rises?|rose|risen|eases?|eased|accelerates?|accelerated|slows?|slowed|beats?|misses?|missed|tops?|topped|trails?|falls?|fell|jumps?|jumped|drops?|dropped|holds?|held|surges?|surged|unexpectedly|surprises?|surprised|posts?|posted|logs?|logged|hits?|hit|reaches?|reached|records?|recorded|remains?|stays?|steady|picks?\s+up|cools?|cooled|heats?\s+up|heated|worsens?|narrows?|widens?)\b`,
    String.raw`올라|올랐|내려|내렸|상승|하락|둔화|가속|상회|하회|웃돌|밑돌|서프라이즈|기록|발표|나타나|집계|깜짝`,
  ].join("|"),
  "i",
);

function isMacroDataSurprise(head: string): boolean {
  if (!MACRO_DATA_INDICATOR_RE.test(head)) return false;
  if (!DATA_SURPRISE_RE.test(head)) return false;
  return DATA_RELEASE_VERB_RE.test(head);
}

/* ── 4) 대형 관세·제재·수출통제 ────────────────────────────────── */

const TRADE_TERM_RE = new RegExp(
  [
    String.raw`\b(?:tariffs?|tariff\s+(?:hike|cut|threat|war|rate|rates)|export\s+controls?|export\s+(?:bans?|restrictions?|curbs?|duties)|import\s+(?:bans?|duties|tariffs?|restrictions?|curbs?)|entity\s+list|section\s+301|section\s+232|anti-?dumping|countervailing\s+dut(?:y|ies)|embargo(?:es)?|sanctions?|trade\s+(?:war|deal|agreement|pact|truce|dispute)|retaliat\w+\s+tariffs?|wto\s+(?:ruling|dispute|complaint))\b`,
    String.raw`관세|수출\s?통제|수출\s?금지|수출\s?제한|수출\s?규제|수입\s?금지|수입\s?관세|수입\s?제한|엔티티\s?리스트|제재|보복\s?관세|반덤핑|상계관세|금수\s?조치|무역\s?전쟁|무역\s?협정|무역\s?분쟁|통상\s?마찰`,
  ].join("|"),
  "i",
);

const TRADE_ACTION_RE = new RegExp(
  [
    String.raw`\b(?:imposes?|imposed|slaps?|slapped|announces?|announced|unveils?|unveiled|signs?|signed|approves?|approved|enacts?|enacted|orders?|ordered|expands?|expanded|adds?|added|raises?|raised|cuts?|lifts?|effective|places?|placed|blocks?|blocked|bans?|banned|halts?|halted|restricts?|restricted|sanctions?|sanctioned|retaliat\w*|hits?|hit|agrees?|agreed|strikes?\s+(?:a\s+)?(?:deal|pact|agreement))\b`,
    String.raw`부과|인상|확대|시행|발효|체결|금지|제한|추가|개시|합의|보복`,
  ].join("|"),
  "i",
);

const TRADE_SPECULATIVE_RE = new RegExp(
  [
    String.raw`\b(?:plans?|planning|weighs?|mulls?|considers?|threatens?|warns?|expected\s+to|sets?\s+to|poised|ready\s+to|prepares?|seeking|urges?|calls?|proposes?|proposed|draft|talks?|negotiat\w*|fears?|hopes?|bets?|could|might)\b`,
    String.raw`가능성|검토|논의|추진|계획|예고|위협|협상|전망`,
  ].join("|"),
  "i",
);

function isTradeShock(head: string): boolean {
  if (!TRADE_TERM_RE.test(head)) return false;
  if (!TRADE_ACTION_RE.test(head)) return false;
  return !TRADE_SPECULATIVE_RE.test(head);
}

/* ── 5) 대형 기업 쇼크 ─────────────────────────────────────────── */

const PROFIT_WARNING_RE = new RegExp(
  [
    String.raw`\b(?:profit\s+warning|profit\s+alert|guidance\s+(?:cut|slash\w*|lowered|cuts|slashed)|cuts?\s+(?:its\s+)?(?:full[- ]year\s+)?(?:profit\s+|revenue\s+|sales\s+)?(?:forecast|outlook|guidance)|lowers?\s+(?:its\s+)?(?:profit\s+|revenue\s+)?(?:forecast|outlook|guidance))\b`,
    String.raw`이익\s?경고|영업\s?이익\s?경고|가이던스\s?(?:하향|컷)|실적\s?전망\s?(?:하향|하락)`,
  ].join("|"),
  "i",
);

/** 기업 파산·법정관리 */
const BANKRUPTCY_RE =
  /\b(?:files?\s+for\s+bankruptcy|chapter\s+11|insolvency)\b|파산|법정관리/i;

/** «job cuts»·«감원»은 규모(1,000명 이상)와 회사 주체가 확인될 때만 대규모 감원으로 본다 */
const LAYOFF_EN_NUMBER_RE =
  /\b(?:(?:cut|cuts|cutting|slash|slashes|shed|sheds|shedding|eliminate|eliminates|axe|axes|lay\s+off|layoffs?\s+of)\s+(?:about\s+|around\s+|some\s+|up\s+to\s+|more\s+than\s+|nearly\s+|at\s+least\s+)?(\d[\d,]*)\s+(?:jobs|workers|positions|employees|staff)|(\d[\d,]*)\s+(?:jobs|workers|positions|employees)\s+(?:to\s+be\s+)?(?:cut|axed|slashed|shed|eliminated))\b/i;
const LAYOFF_KO_NUMBER_RE = /(\d[\d,]*)\s?(?:명|개)\s?(?:감원|해고|정리해고)/;
const MASS_LAYOFF_WORD_RE = /\bmass\s+layoffs?\b|대규모\s?감원|대량\s?해고/i;

/** «Company to cut … jobs»처럼 일반 명사뿐인 주체는 기업 쇼크로 보지 않는다 */
const GENERIC_EMPLOYER_ONLY_RE =
  /^\s*(?:a\s+|the\s+)?(?:company|firm|employer|business|startup|manufacturer|retailer|corporation|tech\s+company|auto\s+maker)\b/i;
/** 사명·법인 표지 또는 상장사 표기 */
const NAMED_COMPANY_SIGNAL_RE =
  /\b(?:inc\.?|corp\.?|corporation|ltd\.?|limited|plc|llc|co\.|holdings?|group|technologies|systems|airlines?|motors|pharma|bank|industries)\b|\([A-Z]{1,5}(?::\s*[A-Z]{1,5})?\)|\$[A-Z]{1,5}\b|주\)|㈜|주식회사|[가-힣]{2,}(?:전자|물산|화학|중공업|자동차|항공|은행|증권|그룹)/;

/** 대규모 감원 — 1,000명 이상이거나 «mass layoffs·대규모 감원»이 명시될 때만 */
const LAYOFF_MIN_JOBS = 1000;

function layoffCount(head: string): number | null {
  const en = LAYOFF_EN_NUMBER_RE.exec(head);
  if (en) {
    const raw = en[1] ?? en[2] ?? "";
    return Number(raw.replace(/,/g, ""));
  }
  const ko = LAYOFF_KO_NUMBER_RE.exec(head);
  if (ko) return Number(ko[1]!.replace(/,/g, ""));
  return null;
}

function isLargeLayoff(head: string): boolean {
  if (MASS_LAYOFF_WORD_RE.test(head)) return true;
  const n = layoffCount(head);
  if (n == null || !Number.isFinite(n) || n < LAYOFF_MIN_JOBS) return false;
  // «Company to cut 1,000 jobs»처럼 주체가 일반 명사뿐이면 기업 주체가 확인되지 않았다
  if (GENERIC_EMPLOYER_ONLY_RE.test(head) && !NAMED_COMPANY_SIGNAL_RE.test(head)) return false;
  return true;
}

const EARNINGS_TERM_RE =
  /\b(?:earnings|quarterly\s+(?:results|profit|earnings|sales)|profit|revenue|results|outlook)\b|실적|영업이익|순이익|매출/;

/** «sales»는 기업 실적 문맥일 때만 — «US home sales»·«retail sales» 같은 지표 기사는 기업 쇼크가 아니다 */
const SALES_TERM_RE = /\bsales\b/;
const MACRO_SALES_RE =
  /\b(?:(?:new|existing|pending|home|retail|auto|automobile|vehicle|car|truck|wholesale|factory|durable|manufacturing|industrial|commercial|housing)\s+)+sales\b|\bsales\s+of\s+(?:new\s+|existing\s+)?(?:homes?|houses?|vehicles?|cars?|trucks?)\b/i;
const CORPORATE_SALES_CONTEXT_RE =
  /\b(?:quarterly|annual|full[- ]year|fiscal|Q[1-4]|company|corporate|group)\s+sales\b|\bsales\s+(?:beat|beats|miss|misses|missed|top|tops|topped|exceed|exceeds|surpass|surpasses|fall\s+short|jump|jumps|jumped|surge|surges|surged|soar|soars|soared|plunge|plunges|plunged|slump|slumps|slumped|tumble|tumbles|tumbled|drop|drops|dropped|rise|rises|rose)\b|\b(?:shares?|stocks?|earnings|profit|revenue|guidance|forecast|Inc\.?|Corp\.?|Ltd\.?|plc)\b/i;

const EARNINGS_SHOCK_RE =
  /\b(?:beat|beats|miss|misses|missed|surge[sd]?|plunge[sd]?|jump(?:s|ed)?|slump(?:s|ed)?|collapse[sd]?|top(?:s|ped)?|falls?\s+short|exceeds?|soar(?:s|ed)?|tumble[sd]?|shock(?:ing)?|disappoint\w*|warning)\b|쇼크|서프라이즈|부진|급감|급증|상회|하회|웃돌|밑돌/;

const MEGA_DEAL_RE =
  /\b(?:merger|merges?|acquisition|acquires?|acquired|takeover|buyout|stake\s+sale|buys?)\b|인수\s?합병|M&A|인수\s?(?:계약|합의|발표)|합병/;

const BIG_MONEY_RE =
  /[$€£¥]\s?\d[\d.,]*\s?(?:t|tn|trillion|b|bn|billion|m|mn|million)\b|\b\d+(?:\.\d+)?\s?(?:billion|trillion)\b|\b(?:billion|trillion)[-\s]?(?:dollars?|euros?|won|yen|pounds?)\b|\d[\d,.]*\s?조\s?(?:원|달러|유로|엔)?|\d[\d,.]*\s?(?:억|천)\s?(?:달러|유로|원|엔)/i;

function isCorporateShock(head: string): boolean {
  if (PROFIT_WARNING_RE.test(head)) return true;
  if (BANKRUPTCY_RE.test(head)) return true;
  if (isLargeLayoff(head)) return true;
  if (EARNINGS_SHOCK_RE.test(head)) {
    if (EARNINGS_TERM_RE.test(head)) return true;
    // «sales» 단독은 지표(주택·소매·자동차 판매)를 빼고 기업 실적 문맥일 때만
    if (SALES_TERM_RE.test(head) && !MACRO_SALES_RE.test(head) && CORPORATE_SALES_CONTEXT_RE.test(head)) {
      return true;
    }
  }
  if (MEGA_DEAL_RE.test(head) && BIG_MONEY_RE.test(head)) return true;
  return false;
}

/* ── 6) 원자재·에너지·금·비트코인 가격 충격 ─────────────────────── */

const COMMODITY_TERM_RE = new RegExp(
  [
    String.raw`\b(?:oil|crude|brent|wti|opec\+?|natural\s+gas|gas\s+prices?|lng|gold|silver|copper|wheat|corn|soybeans?|cocoa|coffee|uranium|iron\s+ore|commodit(?:y|ies)|bitcoin|btc|ethereum|crypto(?:currencies|currency)?|dollar\s+index|treasury\s+yields?|10-year\s+(?:treasury\s+)?yield)\b`,
    String.raw`원유|유가|브렌트|WTI|OPEC|천연가스|LNG|금값|금\s?가격|구리|은값|원자재|곡물|밀\s?가격|대두|우라늄|철광석|비트코인|이더리움|암호화폐|가상자산|달러\s?인덱스|달러\s?지수|미\s?국채\s?수익률|국채\s?수익률`,
  ].join("|"),
  "i",
);

const COMMODITY_SHOCK_RE = new RegExp(
  [
    String.raw`\b(?:surges?|surged|soars?|soared|spikes?|spiked|jumps?|jumped|plunges?|plunged|tumbles?|tumbled|slumps?|slumped|crashes?|crashed|slides?|slid|hits?\s+(?:a\s+|new\s+)?record|record\s+(?:high|low)|all[- ]time\s+high|tops?\s+\$?\d[\d,.]{1,}|crosses?\s+\$?\d[\d,.]{1,}|breaches?\s+\$?\d[\d,.]{1,}|halts?|shuts?\s+down|shutdowns?|disrupt(?:s|ed|ion|ions)?|outages?|embargo\w*|export\s+bans?|export\s+(?:curbs?|restrictions?)|(?:cut|cuts|reduce|reduces|raise|raises|boost|boosts)\s+(?:\w+\s+){0,2}(?:output|production|supply|exports?)|output\s+cuts?|production\s+cuts?|supply\s+cuts?|shortages?|force\s+majeure)\b`,
    String.raw`급등|급락|폭등|폭락|사상\s?최(?:고|저)|최고치|최저치|중단|폐쇄|차질|공급\s?(?:부족|차질|중단)|감산|증산|수출\s?(?:금지|제한|차단)`,
  ].join("|"),
  "i",
);

// 사고·무력 사건(«explosion», «on fire», «seiz…», «blockade»)은 원자재 가격 충격이 아니다 —
// «Oil tanker on fire after Houthi attack»·«Explosion at gold mine»은 원자재 쇼크로 세지 않는다.

/** 주가·지수 등락 보도는 원자재 가격 충격이 아니다 («Coinbase shares jump after bitcoin rally») */
const EQUITIES_MOVE_RE =
  /\b(?:stocks?|shares?|equit(?:y|ies))\b[^.]{0,24}\b(?:surge[sd]?|jump(?:s|ed)?|plunge[sd]?|tumble[sd]?|soar(?:s|ed)?|sink(?:s|ing)?|slide[sd]?|slump(?:s|ed)?|drop(?:s|ped)?|fall(?:s|ing)?|fell|rise[s]?|rising|rose|climb(?:s|ed)?|gain(?:s|ed)?)\b|주가\s?(?:급등|급락|폭등|폭락|상승|하락)/i;

function isCommodityShock(head: string): boolean {
  if (!COMMODITY_TERM_RE.test(head)) return false;
  if (!COMMODITY_SHOCK_RE.test(head)) return false;
  return !EQUITIES_MOVE_RE.test(head);
}

/* ── 판정 ─────────────────────────────────────────────────────── */

function macroHeadOf(item: TraderMacroFlashInput): string {
  return [item.title, item.titleKo]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 이 항목의 나이(분). HeroBreakingItem의 ageMinutes가 있으면 그것을, 없으면 pubDate와 now로 센다 */
export function traderMacroFlashAgeMinutes(
  item: Pick<TraderMacroFlashInput, "ageMinutes" | "pubDate">,
  now: number = Date.now(),
): number | null {
  if (typeof item.ageMinutes === "number" && Number.isFinite(item.ageMinutes)) {
    return Math.max(0, item.ageMinutes);
  }
  const at = item.pubDate ? Date.parse(item.pubDate) : NaN;
  if (!Number.isFinite(at)) return null;
  const minutes = (now - at) / 60_000;
  if (minutes < -TRADER_MACRO_FLASH_FUTURE_SKEW_MINUTES) return null;
  return Math.max(0, minutes);
}

/**
 * 3 시장 FLASH 배너에 뜰 만한 순수 거시·경제 속보인가 — 등급(tier 3/2)과 사건 종류.
 * 제목(원문+번역)만 본다 — 본문 한 줄로 시황 기사를 경보로 올리지 않는다.
 * 순수 함수, 새 외부 호출 없음.
 */
export function assessTraderMacroFlash(
  item: TraderMacroFlashInput | null | undefined,
  options: TraderMacroFlashOptions = {},
): TraderMacroFlashAssessment | null {
  if (!item || typeof item.title !== "string" || !item.title.trim()) return null;
  const now =
    typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
  const age = traderMacroFlashAgeMinutes(item, now);
  if (age == null || age > TRADER_MACRO_FLASH_MAX_AGE_MINUTES) return null;
  // 출처·찌라시·비데스크 가드 — 시장·거시 탭과 같은 기준
  if (!isTrustedMarketMacroItem(item)) return null;

  const head = macroHeadOf(item);
  if (!head) return null;
  if (isSportsOrEntertainmentText(head)) return null;
  if (isCityFallText(item.title, `${item.title} ${item.titleKo ?? ""}`)) return null;
  // 질문형·예고·전망·오피니언·추천은 속보가 아니다
  if (/[?？]\s*$/.test(item.title.trim()) || /[?？]\s*$/.test((item.titleKo ?? "").trim())) {
    return null;
  }
  if (MACRO_PREVIEW_OR_OPINION_RE.test(head)) return null;

  // tier 3 — 중앙은행 결정·국가 단위 충격
  if (isCentralBankDecision(head)) {
    return { tier: 3, grade: 10, rank: "S", kind: "central_bank" };
  }
  if (MACRO_SHOCK_RE.test(head) && !SPECULATIVE_RE.test(head)) {
    return { tier: 3, grade: 10, rank: "S", kind: "macro_shock" };
  }

  // tier 2 — 지표 서프라이즈·무역 조치·기업 쇼크·원자재 가격 충격
  if (isMacroDataSurprise(head)) {
    return { tier: 2, grade: 8, rank: "A", kind: "macro_data" };
  }
  if (isTradeShock(head)) {
    return { tier: 2, grade: 8, rank: "A", kind: "trade_shock" };
  }
  if (isCorporateShock(head) && !SPECULATIVE_RE.test(head)) {
    return { tier: 2, grade: 8, rank: "A", kind: "corporate_shock" };
  }
  if (isCommodityShock(head)) {
    return { tier: 2, grade: 8, rank: "A", kind: "commodity_shock" };
  }
  return null;
}

/** 3 시장 FLASH 배너 후보인가 (등급 무관) */
export function isTraderMacroUrgentFlash(
  item: TraderMacroFlashInput | null | undefined,
  options: TraderMacroFlashOptions = {},
): boolean {
  return assessTraderMacroFlash(item, options) !== null;
}

/** 같은 기사를 두 번 띄우지 않기 위한 키 — 링크(정규화) 우선, 없으면 제목 */
export function traderFlashDedupeKey(item: {
  link?: string | null;
  title?: string | null;
}): string {
  const link = (item.link ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(?:www\.)?/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  if (link) return `l:${link}`;
  const title = (item.title ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return title ? `t:${title}` : "";
}

/** NewsStreamItem → 3 시장 FLASH 후보(HeroBreakingItem 모양). 등급·나이를 계산해 채운다 */
export function toTraderMacroFlashHero(
  item: NewsStreamItem,
  assessment: TraderMacroFlashAssessment,
  now: number = Date.now(),
): HeroBreakingItem {
  const age = traderMacroFlashAgeMinutes(item, now);
  return {
    ...item,
    heroStatus: "breaking",
    urgencyScore: assessment.grade * 10,
    breakingGrade: assessment.grade,
    breakingRank: assessment.rank,
    ageMinutes: age == null ? TRADER_MACRO_FLASH_MAX_AGE_MINUTES + 1 : age,
  };
}

export type TraderMacroFlashSources = {
  /** 「시장·거시 뉴스」 탭 목록 — 이미 매체·광고 필터를 거친 항목 */
  macroItems?: readonly MarketMacroEntry[];
  /** `/api/market-macro-news`가 같은 경제 피드 풀에서 추린 3키 전용 후보 */
  macroFlashItems?: readonly NewsStreamItem[];
  now?: number;
};

/**
 * 시장·거시 피드 항목 → 3 시장 FLASH 후보 배열.
 * 45분 신선도·중요도 문턱을 다시 확인하고 id·링크·제목 중복을 없앤다. 최신순.
 */
export function buildTraderMacroFlashHeroes(
  sources: TraderMacroFlashSources,
): HeroBreakingItem[] {
  const now =
    typeof sources.now === "number" && Number.isFinite(sources.now) ? sources.now : Date.now();
  const items: NewsStreamItem[] = [];
  for (const entry of Array.isArray(sources.macroItems) ? sources.macroItems : []) {
    if (entry?.item) items.push(entry.item);
  }
  for (const item of Array.isArray(sources.macroFlashItems) ? sources.macroFlashItems : []) {
    if (item) items.push(item);
  }

  const seenId = new Set<string>();
  const seenKey = new Set<string>();
  const out: Array<{ hero: HeroBreakingItem; at: number }> = [];
  for (const item of items) {
    if (!item || !item.id || seenId.has(item.id)) continue;
    const assessment = assessTraderMacroFlash(item, { now });
    if (!assessment) continue;
    const key = traderFlashDedupeKey(item);
    if (key && seenKey.has(key)) continue;
    seenId.add(item.id);
    if (key) seenKey.add(key);
    const hero = toTraderMacroFlashHero(item, assessment, now);
    const at = Date.parse(item.pubDate ?? "");
    out.push({ hero, at: Number.isFinite(at) ? at : 0 });
  }
  out.sort((a, b) => b.at - a.at);
  return out.map((row) => row.hero);
}

/**
 * 서버 공급용 — `/api/market-macro-news`가 이미 받아 둔 경제 피드 풀(geo-trader·frontline-live)에서
 * 3 시장 FLASH 후보가 될 만한 순수 거시 속보만 추린다. 새 외부 호출 없음.
 * (`selectMarketMacroNews`는 갈래 분류가 맞아야 통과하므로 CPI 서프라이즈처럼 갈래 밖 거시 속보가 빠졌다)
 */
export function selectTraderMacroFlashPool(
  pool: readonly NewsStreamItem[] | null | undefined,
  options: TraderMacroFlashOptions & { limit?: number } = {},
): NewsStreamItem[] {
  const now =
    typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
  const limit =
    typeof options.limit === "number" && Number.isFinite(options.limit)
      ? Math.max(0, Math.floor(options.limit))
      : TRADER_MACRO_FLASH_POOL_LIMIT;
  if (!Array.isArray(pool) || pool.length === 0 || limit === 0) return [];

  const seenId = new Set<string>();
  const seenKey = new Set<string>();
  const rows: Array<{ item: NewsStreamItem; at: number }> = [];
  for (const item of pool) {
    if (!item || !item.id || seenId.has(item.id)) continue;
    if (!assessTraderMacroFlash(item, { now })) continue;
    const key = traderFlashDedupeKey(item);
    if (key && seenKey.has(key)) continue;
    seenId.add(item.id);
    if (key) seenKey.add(key);
    const at = Date.parse(item.pubDate ?? "");
    rows.push({ item, at: Number.isFinite(at) ? at : 0 });
  }
  rows.sort((a, b) => b.at - a.at);
  return rows.slice(0, limit).map((row) => row.item);
}
