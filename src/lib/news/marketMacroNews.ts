/**
 * 하단 뉴스탭 「시장·거시 뉴스」 · 속보수신함 급보 판정.
 *
 * 하단 뉴스탭에는 중앙은행·금리·국채·원자재(원유/가스/금/구리)·반도체/원전/조선/방산
 * 대형 계약·국부펀드 같은 거시·전략산업 투자 **사실** 보도만 모은다.
 * 우측 속보수신함에는 그 가운데 즉시 충격이 큰 급보만 붙인다 — 긴급 금리·중앙은행 결정,
 * 공급망·원자재 급변, 확정된 대형 국책투자(capex), 관세·수출통제·제재 충격.
 *
 * 지키는 경계
 *  - 매수·매도·추천·유망·수혜주·목표주가 같은 투자 자문 표현은 어느 쪽에도 싣지 않는다.
 *  - 찌라시·루머·타블로이드(`rumorTabloidNoise`)와 3등급(국영·당사자 입장) 매체는 뺀다.
 *  - `mediaRegistry`·`mediaTiers`가 등록 매체로 확인한 기사만 남긴다.
 *  - 일상적인 시황·전망·오피니언·프리뷰는 속보수신함에 넣지 않는다.
 *
 * 추가 유료 API 없이 기존 무료 RSS(`/api/news-stream`의 geo-trader·frontline-live 페이로드)만 쓴다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";
import { classifyStrategicInvestmentFlash } from "@/lib/strategicInvestmentFlash";
import {
  isDeskInboxEligibleStackItem,
  isMarketMovingGeopoliticalFlash,
} from "@/lib/liveDesk/inboxEligibility";

export type MarketMacroCategory =
  | "central_bank"
  | "commodities"
  | "strategic_industry"
  | "sovereign_fund"
  | "trade_policy";

/** 탭 분류 칩 순서 — 앞의 갈래가 여러 개 걸리면 대표 갈래가 된다 */
export const MARKET_MACRO_CATEGORY_ORDER: readonly MarketMacroCategory[] = [
  "central_bank",
  "commodities",
  "strategic_industry",
  "sovereign_fund",
  "trade_policy",
];

export type MarketMacroFilter = MarketMacroCategory | "all";

/** 탭 칩 순서 — 전체 + 다섯 갈래 */
export const MARKET_MACRO_FILTERS: readonly MarketMacroFilter[] = [
  "all",
  ...MARKET_MACRO_CATEGORY_ORDER,
];

const LABELS: Record<
  MarketMacroCategory,
  { ko: string; en: string; hintKo: string; hintEn: string }
> = {
  central_bank: {
    ko: "금리·중앙은행",
    en: "Rates & central banks",
    hintKo: "연준·ECB·일본은행·한국은행의 금리 결정, 국채·수익률·환율",
    hintEn: "Fed, ECB, BOJ and BOK decisions; bonds, yields and FX",
  },
  commodities: {
    ko: "원자재·공급망",
    en: "Commodities & supply",
    hintKo: "원유·가스·금·구리·곡물과 공급망·해협·파이프라인",
    hintEn: "Oil, gas, gold, copper, grains; supply chains, chokepoints and pipelines",
  },
  strategic_industry: {
    ko: "전략산업·대형 계약",
    en: "Strategic industry deals",
    hintKo: "반도체·원전·조선·방산 대형 계약과 설비투자(capex)",
    hintEn: "Semiconductor, nuclear, shipbuilding and defense contracts; capex",
  },
  sovereign_fund: {
    ko: "국부펀드·국책투자",
    en: "Sovereign funds",
    hintKo: "PIF·ADIA·테마섹·국책은행·정책금융의 대형 투자",
    hintEn: "PIF, ADIA, Temasek and state banks' large investments",
  },
  trade_policy: {
    ko: "무역·제재",
    en: "Trade & sanctions",
    hintKo: "관세·수출통제·제재·엔티티리스트",
    hintEn: "Tariffs, export controls, sanctions and entity lists",
  },
};

export function marketMacroCategoryLabel(
  category: MarketMacroCategory,
  lang: LabelLanguage,
): string {
  const entry = LABELS[category];
  return lang === "en" ? entry.en : entry.ko;
}

export function marketMacroCategoryHint(
  category: MarketMacroCategory,
  lang: LabelLanguage,
): string {
  const entry = LABELS[category];
  return lang === "en" ? entry.hintEn : entry.hintKo;
}

/** 탭 필터 칩 라벨 — 「전체」 포함 */
export function marketMacroFilterLabel(
  filter: MarketMacroFilter,
  lang: LabelLanguage,
): string {
  if (filter === "all") return lang === "en" ? "All" : "전체";
  return marketMacroCategoryLabel(filter, lang);
}

/* ─────────────── 갈래 판별 정규식 ─────────────── */

const CENTRAL_BANK_RE =
  /\b(?:federal\s?reserve|the\s+fed|fed\b|fomc|jerome\s+powell|powell|ecb\b|european\s+central\s+bank|christine\s+lagarde|lagarde|bank\s+of\s+japan|boj\b|kazuo\s+ueda|ueda|bank\s+of\s+korea|bok\b|pboc\b|people'?s\s+bank\s+of\s+china|bank\s+of\s+england|boe\b|reserve\s+bank\s+of\s+australia|rba\b|reserve\s+bank\s+of\s+india|rbi\b|swiss\s+national\s+bank|snb\b|banxico|central\s+bank(?:s|er)?|monetary\s+policy|federal\s+funds\s+rate|interest\s+rates?|policy\s+rate|rate\s+(?:decision|cut|hike|hold|pause)|treasury\s+yields?|bond\s+yields?|sovereign\s+(?:bond|debt)|government\s+bonds?|gilts?\b|bunds?\b|jgb\b|quantitative\s+(?:easing|tightening)|\bqe\b|\bqt\b|taper\w*)\b|연준|연방준비제도|FOMC|파월|유럽중앙은행|라가르드|일본은행|우에다|한국은행|한은\b|인민은행|영란은행|중앙은행|통화정책|기준금리|금리\s?(?:인상|인하|동결|결정)|국채|국고채|회사채|채권\s?수익률|금리\s?수익률|양적\s?(?:완화|긴축)|테이퍼링/i;

const COMMODITY_RE =
  /\b(?:crude|brent|wti|oil(?:\s+prices?)?|opec\+?|barrel|petroleum|natural\s+gas|gas\s+prices?|lng\b|henry\s+hub|ttf\b|jkm\b|gold(?:\s+prices?)?|bullion|copper|silver|alumin(?:um|ium)|iron\s+ore|uranium|wheat|corn|soybeans?|cocoa|coffee|commodit(?:y|ies)|strategic\s+petroleum\s+reserve|\bspr\b|pipeline|refiner(?:y|ies)|chokepoint|hormuz|strait\s+of\s+hormuz|red\s+sea|suez(?:\s+canal)?|malacca|panama\s+canal|bab\s?el[\s-]?mandeb|supply\s+chains?|export\s+ban|output\s+cut|production\s+cut|critical\s+minerals?|rare\s+earths?|lithium|cobalt|nickel|graphite)\b|원유|유가|브렌트|WTI|OPEC|천연가스|가스\s?(?:가격|공급)|LNG|헨리\s?허브|금값|금\s?가격|구리|은\s?가격|알루미늄|철광석|우라늄|원자재|곡물|밀\s?가격|대두|옥수수|비축유|전략비축유|유조선|유류|파이프라인|정유|호르무즈|홍해|수에즈|말라카|파나마\s?운하|공급망|수출\s?금지|감산|증산|희토류|핵심\s?광물|리튬|코발트|니켈|흑연/i;

const STRATEGIC_INDUSTRY_RE =
  /\b(?:semiconductors?|chipmakers?|chip\s+(?:plant|factory|fab|facility|manufacturing|production|subsid\w*|funding|export\w*|deal\w*|orders?|contracts?|supply|ban|controls?|makers?)|microchips?|wafers?|foundr(?:y|ies)|lithography|\beuv\b|fabs?\b|tsmc|nvidia|samsung|hynix|asml|smic|chips\s+(?:act|and\s+science\s+act)|nuclear\s+(?:reactor\w*|plant\w*|power|energy|contract\w*|deals?|projects?)|small\s+modular\s+reactor\w*|\bsmrs?\b|power\s+grid|grid\s+(?:capacity|expansion|upgrade|investment|connection|infrastructure)|transmission\s+(?:line\w*|network|grid)|subsea\s+cable\w*|undersea\s+cable\w*|hvdc|data\s?cent(?:er|re)s?|hyperscale|ai\s+(?:factory|factories|gigafactor(?:y|ies)|cloud|infrastructure|supercluster\w*)|sovereign\s+(?:ai|cloud|compute)|shipbuild\w*|shipyard\w*|defen[cs]e\s+(?:contract\w*|orders?|deals?|production|procurement|industrial)|arms\s+(?:deals?|contract\w*|orders?|package|sale)|military\s+(?:contract\w*|orders?|procurement)|missile\s+(?:production|plant|factory)|batter(?:y|ies)\s+(?:plant|factory|gigafactory|manufacturing|cell)|gigafactor(?:y|ies)|advanced\s+manufactur\w*)\b|반도체|칩\s?법|CHIPS\s?법|파운드리|팹|웨이퍼|노광장비|EUV|TSMC|엔비디아|삼성전자|하이닉스|원전|원자로|소형\s?모듈\s?원자로|SMR|전력망|송전망|변전소|해저\s?케이블|초고압|HVDC|데이터\s?센터|하이퍼스케일|AI\s?(?:공장|팩토리|기가팩토리|클라우드|인프라)|소버린\s?AI|조선소|조선업|조선\s?(?:수주|계약)|방산|방위산업|배터리\s?(?:공장|증설|셀)|기가팩토리|첨단\s?제조/i;

/** 함정·잠수함·전투기 같은 무기체계는 수주·계약·금액 문맥이 있을 때만 계약 뉴스로 본다 (단순 교전·이동 보도 제외) */
const STRATEGIC_DEFENSE_DEAL_RE =
  /\b(?:frigates?|submarines?|warships?|aircraft\s+carriers?|fighter\s+jets?|missiles?|tanks?|artillery|howitzers?|air\s+defen[cs]e)\b[^.]{0,40}\b(?:contract\w*|deals?|orders?|awards?|signs?|signed|wins?|won|procurement|purchase\w*|supply|billion|million)\b|(?:함정|잠수함|항공모함|전투기|미사일|장갑차|포병|방공체계).{0,20}(?:수주|계약|발주|수출|구매|도입|억|조원)/i;

const SOVEREIGN_FUND_RE =
  /\b(?:pif\b|public\s+investment\s+fund|adia\b|mubadala|qatar\s+investment\s+authority|\bqia\b|temasek|\bgic\b|sovereign\s+wealth\s+fund\w*|china\s+investment\s+corporation|\bcic\b|korea\s+investment\s+corporation|\bkic\b|national\s+wealth\s+fund|state\s+(?:investment|development)\s+(?:fund|bank)|export[-\s]?import\s+bank|exim\b|kexim|jbic|jica|development\s+finance|us\s+dfc|dfc\b|aiib|norfund|state[-\s]?owned\s+(?:fund|investor)|strategic\s+fund|public\s+pension\s+fund|national\s+pension)\b|국부\s?펀드|국민연금|산업은행|국책\s?(?:은행|금융|펀드)|정책\s?금융|수출입은행|국가\s?(?:투자|개발)\s?(?:은행|펀드)|해외\s?투자\s?펀드/i;

const TRADE_POLICY_RE =
  /\b(?:tariffs?|export\s+controls?|export\s+(?:bans?|restrictions?|curbs?)|sanctions?|entity\s+list|section\s+301|section\s+232|trade\s+(?:war|deal|agreement|pact|talks|truce)|wto\b|anti[-\s]?dumping|countervailing\s+dut\w*|embargo\w*|quotas?|customs\s+dut\w*|import\s+(?:bans?|dut\w*|tariff\w*)|export\s+dut\w*|retaliat\w*)\b|관세|수출\s?통제|수출\s?금지|수출\s?제한|제재|엔티티\s?리스트|무역\s?(?:전쟁|협정|분쟁|협상|합의)|통상\s?(?:마찰|분쟁|협상)|보복\s?관세|반덤핑|상계관세|금수\s?조치|수입\s?(?:금지|관세|제한)|수출\s?규제/i;

/** 그 자체로 통상·시장 조치인 좁은 말 — 섹터 낱말이 없어도 시장·거시로 본다 */
const STRONG_TRADE_WORD_RE =
  /\b(?:tariffs?|export\s+controls?|export\s+(?:bans?|restrictions?|curbs?)|entity\s+list|section\s+301|section\s+232|anti[-\s]?dumping|countervailing\s+dut\w*|embargo\w*|quotas?|customs\s+dut\w*|import\s+(?:bans?|dut\w*|tariff\w*)|export\s+dut\w*)\b|관세|수출\s?통제|수출\s?금지|수출\s?제한|엔티티\s?리스트|보복\s?관세|반덤핑|상계관세|금수\s?조치|수입\s?(?:금지|관세|제한)|수출\s?규제/i;

/** 「제재」처럼 넓은 말은 경제·산업 섹터 낱말이 함께 있을 때만 시장·거시로 본다 */
const TRADE_SECTOR_RE =
  /\b(?:oil|gas|energy|crude|lng|chip|chips|semiconductor\w*|tech(?:nology)?|bank\w*|finance|financial|batter\w*|ev\b|electric\s+vehicle|steel|alumin(?:um|ium)|rare\s+earth\w*|critical\s+mineral\w*|shipping|tanker\w*|trade|export\w*|import\w*|economy|economic|market\w*|inflation|tariff\w*|currency|defen[cs]e|arms|naval|shipbuilding|shipyard|industry|industrial|factory|manufactur\w*|port\w*|rail\w*|infrastructure|investment|capital)\b|원유|가스|에너지|반도체|기술|은행|금융|배터리|전기차|철강|알루미늄|희토류|핵심\s?광물|해운|유조선|무역|수출|수입|경제|시장|물가|관세|통화|방산|무기|조선|산업|공장|제조|항만|철도|인프라|투자/i;

/* ─────────────── 거르는 표현 ─────────────── */

/** 투자 자문·추천 표현 — 어느 쪽에도 싣지 않는다 */
const ADVICE_RE =
  /\b(?:stocks?\s+to\s+(?:buy|sell|watch|own)|top\s+(?:picks?|stock\s+picks?)|best\s+stocks?|must[-\s]?buy|buy\s+rating|sell\s+rating|upgrade[ds]?\s+(?:stock|shares)|analyst\s+(?:picks?|recommend\w*|upgrade\w*)|price\s+target\w*|investment\s+advice|buy\s+the\s+dip|multi-?bagger)\b|매수\s?(?:추천|의견|시점|기회)|매도\s?(?:추천|의견)|추천주|유망주|수혜주|대장주|목표주가|투자의견|투자\s?추천|매수\s?권유/i;

/** 오피니언·전망·프리뷰·시황 — 사실 보도가 아니다 */
const OPINION_RE =
  /\b(?:op[-\s]?ed|opinion|editorial|column(?:ist)?|commentary|essay|analyst\s?view|guest\s?essay|explainer|explained|what\s+to\s+watch|week\s+ahead|daily\s+briefing|morning\s+(?:brief|briefing|newsletter)|market\s+wrap|markets\s+wrap|stock\s+market\s+today|market\s+(?:outlook|preview)|outlook|preview|forecast\w*|prediction\w*)\b|오피니언|칼럼|사설|논평|기고|시론|해설|시황|전망|예측|장\s?마감|오늘의\s?증시|주간\s?(?:전망|브리핑|리뷰)|데일리\s?브리핑|모닝\s?브리프/i;

/** 아직 아닌 말 — 예정·검토·가능성·소문 */
const SPECULATION_RE =
  /\b(?:could|might|would|should|expected\s+to|set\s+to|likely\s+to|plan(?:s|ning)?\s+to|weighs?|weighing|mulls?|mulling|consider(?:s|ing)?|explor(?:es?|ing)|in\s+(?:early\s+|preliminary\s+)?talks|rumou?rs?|reportedly|speculat\w*|proposals?|proposed|drafts?|prepares?|preparing|seeks?|seeking|urges?|urged|calls?\s+on|threaten\w*|forecast\w*|outlook|preview|odds|bets?|priced\s+in|ahead\s+of|await\w*)\b|가능성|전망|예정|검토|논의\s?(?:중|중인)|추진|고려|계획|구상|관측|기대감|앞두고|예고|위협/i;

/** 주가 등락만 말하는 시황 기사 — 확정된 사실 동사가 없으면 급보가 아니다 */
const MARKET_MOVE_RE =
  /\b(?:rises?|rose|rising|falls?|fell|falling|jumps?|jumped|surges?|surged|soars?|soared|slips?|slipped|drops?|dropped|gains?|gained|rall(?:y|ies|ied)|climbs?|climbed|plunges?|plunged|tumbles?|tumbled|slides?|slid|rebounds?|rebounded|higher|lower|record\s+(?:high|low))\b|상승|하락|급등|급락|반등|강세|약세|혼조/i;

/** 이미 벌어진 확정 동사 — 루머·전망과 가르는 기준 */
const CONFIRMED_ACTION_RE =
  /\b(?:approv\w*|signs?|signed|award\w*|grants?|granted|breaks?\s+ground|broke\s+ground|groundbreaking|commit(?:s|ted|ting|ment)?|contracts?|contracted|finaliz\w*|enacts?|enacted|imposes?|imposed|slaps?|slapped|announces?|announced|unveils?|unveiled|effective|bans?|banned|halts?|halted|expands?|expanded|adds?|added|orders?|ordered)\b|승인|인가|확정|착공|기공|체결|수주|발주|시행|발효|부과|금지|중단/i;

/* ─────────────── 급보 판정 정규식 ─────────────── */

const CENTRAL_BANK_ACTION_RE =
  /\b(?:cuts?|hikes?|raises?|lowers?|reduces?|trims?)\s+(?:its\s+)?(?:key\s+|benchmark\s+|policy\s+|deposit\s+|lending\s+|main\s+|refinancing\s+|interest\s+)*rates?\b|\b(?:holds?|keeps?|leaves?)\s+(?:its\s+)?(?:key\s+|benchmark\s+|policy\s+|deposit\s+|lending\s+|interest\s+)*rates?\b(?:\s+(?:steady|unchanged|at))?|\b(?:rate|interest[-\s]?rate)\s+(?:cut|hike|decision|hold|pause|increase|reduction)\b(?!\s*(?:fears?|worries|bets?|odds|expectations?|hopes|speculation|talk))|\bemergency\s+(?:rate\s+)?(?:cut|hike|meeting|decision|action)\b|\b(?:surprise|unexpected)\s+(?:rate\s+)?(?:cut|hike|decision)\b|\bquantitative\s+(?:easing|tightening)\b|\b(?:yield\s+curve\s+control|outright\s+purchase|bond[-\s]?buying|taper\w*|rrr\s+cut|reserve\s+requirement\s+cut)\b|\b(?:yen|yuan|euro|dollar|currency)\s+intervention\b|\binterven(?:es|ed)\s+in\s+(?:the\s+)?(?:fx|currency|forex)\b|(?:금리|기준금리)\s?(?:인상|인하|동결|결정)|(?:인상|인하|동결)\s?(?:결정|발표)|깜짝\s?(?:인상|인하)|긴급\s?(?:회의|금리)|양적\s?(?:완화|긴축)|국채\s?매입|수익률\s?곡선\s?제어|지급준비율\s?(?:인하|인상)|외환\s?시장\s?개입/i;

const COMMODITY_SHOCK_RE =
  /\b(?:surges?|surged|soars?|soared|spikes?|spiked|jumps?|jumped|plunges?|plunged|tumbles?|tumbled|slumps?|slumped|crashes?|crashed|record\s+(?:high|low)|hits?\s+(?:a\s+)?(?:new\s+)?record|(?:tops?|crosses?|breaches?)\s+\$?\d+(?:\.\d+)?|(?:above|below|over|under)\s+\$?\d{2,}|halt(?:s|ed|ing)?|shuts?\s+down|shut(?:offs?)?|disrupt(?:s|ed|ion|ions)?|outage\w*|embargo\w*|export\s+bans?|export\s+(?:curbs?|restrictions?)|output\s+cuts?|production\s+cuts?|supply\s+cuts?|shortages?|blockade\w*|seiz(?:e|es|ed|ure)\w*|explosion\w*|fire\b|closures?|rerout\w*|cuts?\s+(?:output|production|supply|exports?)|raises?\s+(?:output|production)|releases?\s+(?:oil|crude|barrels)|opec\+?\s+(?:agrees?|agreed|decides?|decided|announces?|announced|cuts?|raises?)|force\s+majeure)\b|급등|급락|폭등|폭락|급증|급감|사상\s?최(?:고|저)|최고치|최저치|중단|폐쇄|차질|공급\s?(?:부족|차질|중단)|감산|증산|수출\s?(?:금지|제한|차단)|봉쇄|공격\s?받|폭발|화재|정유소\s?(?:가동|중단)|불\\s?발생|가동\s?(?:중단|정지)/i;

const SOVEREIGN_DEAL_VERB_RE =
  /\b(?:signs?|signed|agrees?|agreed|commits?|committed|invests?|invested|investing|buys?|bought|acquires?|acquired|takes?\s+(?:a\s+)?stake|awards?|awarded|approves?|approved|finaliz\w*|wins?|won|launches?|launched|unveils?|unveiled|breaks?\s+ground|contracts?|contracted|orders?|ordered|to\s+supply|supply\s+(?:deal|contract)|purchase\s+agreement|joint\s+venture)\b|체결|승인|확정|투자|출자|인수|지분\s?(?:매입|인수|투자|확보)|수주|착공|기공|준공|발주|공급\s?계약/i;

/** 규모 — $10 billion · €5bn · 10조원 … */
const BIG_MONEY_RE =
  /[$€£¥]\s?\d[\d.,]*\s?(?:t|tn|trillion|b|bn|billion|m|mn|million)\b|\b\d+(?:\.\d+)?\s?(?:billion|trillion)\b|\b(?:billion|trillion)[-\s]?(?:dollars?|euros?|won|yen|pounds?)\b|\b\d+(?:\.\d+)?\s?million\s?(?:dollars?|euros?|won|yen|pounds?)\b|\d[\d,.]*\s?조\s?(?:원|달러|유로|엔)?|\d[\d,.]*\s?(?:억|천)\s?(?:달러|유로|원|엔)/i;

const TRADE_ACTION_RE =
  /\b(?:new|imposes?|imposed|slaps?|slapped|announces?|announced|unveils?|unveiled|signs?|signed|approves?|approved|enacts?|enacted|orders?|ordered|expands?|expanded|adds?|added|raises?|raised|cuts?|lifts?|effective|places?|placed|blocks?|blocked|bans?|banned|halts?|halted|restricts?|restricted|hits?|hit|sanctions?)\b|부과|인상|확대|시행|발효|체결|금지|제한|추가|개시/i;

/* ─────────────── 입력 모양 ─────────────── */

export type MarketMacroNewsLike = {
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
  feedTopic?: string | null;
  econGenre?: string | null;
  category?: string | null;
};

function flatten(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function headlineOf(item: MarketMacroNewsLike): string {
  return `${flatten(item.title)} ${flatten(item.titleKo)}`.trim();
}

function bodyOf(item: MarketMacroNewsLike): string {
  return `${flatten(item.summary)} ${flatten(item.bodyKo)}`.trim();
}

function fullTextOf(item: MarketMacroNewsLike): string {
  return `${headlineOf(item)} ${bodyOf(item)}`.trim();
}

/* ─────────────── 탭 선별 ─────────────── */

/**
 * 매체 신뢰 필터 — `rumorTabloidNoise`(찌라시·루머·타블로이드 차단)와 `mediaRegistry` 기반
 * 등록 매체(`isVettedOutlet`)만 통과시킨다. 3등급(국영·당사자 입장)은 뺀다.
 */
export function isTrustedMarketMacroItem(item: MarketMacroNewsLike): boolean {
  if (typeof item.trustTier === "number" && item.trustTier > 2) return false;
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
  const vetted =
    typeof item.outletVetted === "boolean"
      ? item.outletVetted
      : isVettedOutlet(item.publisher || item.source || "", link);
  return vetted;
}

/** 한 기사가 속한 시장·거시 갈래 전부 (대표 갈래는 앞의 것) */
export function classifyMarketMacroCategories(item: MarketMacroNewsLike): MarketMacroCategory[] {
  const head = headlineOf(item);
  const text = fullTextOf(item);
  if (!head || !text) return [];
  if (isSportsOrEntertainmentText(text)) return [];
  if (isEconomySoftNoise(text)) return [];
  if (ADVICE_RE.test(head)) return [];
  if (OPINION_RE.test(head)) return [];

  const categories: MarketMacroCategory[] = [];
  if (CENTRAL_BANK_RE.test(text)) categories.push("central_bank");
  if (COMMODITY_RE.test(text)) categories.push("commodities");
  if (
    STRATEGIC_INDUSTRY_RE.test(text) ||
    STRATEGIC_DEFENSE_DEAL_RE.test(text) ||
    classifyStrategicInvestmentFlash(head, bodyOf(item))
  ) {
    categories.push("strategic_industry");
  }
  if (SOVEREIGN_FUND_RE.test(text)) categories.push("sovereign_fund");
  // 「제재」 단독으로 지정학 인사 제재까지 끌어오지 않는다 — 통상 조치 낱말이나 섹터 낱말이 함께 있을 때만
  if (
    TRADE_POLICY_RE.test(text) &&
    (STRONG_TRADE_WORD_RE.test(text) || TRADE_SECTOR_RE.test(text)) &&
    (TRADE_POLICY_RE.test(head) || STRONG_TRADE_WORD_RE.test(head))
  ) {
    categories.push("trade_policy");
  }
  return categories;
}

/** 대표 갈래 하나 — 없으면 null */
export function classifyMarketMacroNews(item: MarketMacroNewsLike): MarketMacroCategory | null {
  return classifyMarketMacroCategories(item)[0] ?? null;
}

export type MarketMacroEntry = {
  item: NewsStreamItem;
  /** 대표 갈래 (칩 필터·뱃지용) */
  category: MarketMacroCategory;
  /** 걸린 갈래 전부 */
  categories: MarketMacroCategory[];
};

/** 탭에 보여 줄 신선도 창 — 72시간 */
export const MARKET_MACRO_MAX_AGE_MS = 72 * 3_600_000;
/** 탭 목록 기본 상한 */
export const MARKET_MACRO_LIMIT = 80;

export type SelectMarketMacroOptions = {
  now?: number;
  limit?: number;
  maxAgeMs?: number;
};

/**
 * 뉴스 풀 → 「시장·거시 뉴스」 탭 목록.
 * 신뢰 매체 · 최근 72시간 · 투자 자문/오피니언 제외 · 최신순 · 링크 중복 제거.
 */
export function selectMarketMacroNews(
  items: readonly NewsStreamItem[],
  options: SelectMarketMacroOptions = {},
): MarketMacroEntry[] {
  const now = options.now ?? Date.now();
  const limit = options.limit ?? MARKET_MACRO_LIMIT;
  const maxAge = options.maxAgeMs ?? MARKET_MACRO_MAX_AGE_MS;
  const seen = new Set<string>();
  const rows: Array<{ entry: MarketMacroEntry; at: number }> = [];

  for (const item of items) {
    if (!item || !item.id) continue;
    const at = Date.parse(item.pubDate ?? "");
    if (!Number.isFinite(at)) continue;
    if (at > now + 3_600_000) continue;
    if (now - at > maxAge) continue;
    const key = (item.link || item.id).toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    if (!isTrustedMarketMacroItem(item)) continue;
    const categories = classifyMarketMacroCategories(item);
    if (categories.length === 0) continue;
    seen.add(key);
    rows.push({
      entry: { item, category: categories[0], categories },
      at,
    });
  }

  rows.sort((a, b) => b.at - a.at);
  return rows.slice(0, Math.max(0, limit)).map((row) => row.entry);
}

/** 칩 필터 — 전체면 그대로, 갈래를 고르면 그 갈래가 걸린 항목만 */
export function filterMarketMacroEntries(
  entries: readonly MarketMacroEntry[],
  filter: MarketMacroFilter,
): MarketMacroEntry[] {
  if (filter === "all") return [...entries];
  return entries.filter((entry) => entry.categories.includes(filter));
}

/* ─────────────── 속보수신함 급보 판정 ─────────────── */

export type MarketMacroFlashKind =
  | "central_bank"
  | "commodity_supply"
  | "strategic_capex"
  | "trade_shock";

export type MarketMacroFlashMatch = {
  kind: MarketMacroFlashKind;
  category: MarketMacroCategory;
};

function centralBankFlash(head: string, category: MarketMacroCategory): MarketMacroFlashMatch | null {
  if (!CENTRAL_BANK_RE.test(head)) return null;
  if (!CENTRAL_BANK_ACTION_RE.test(head)) return null;
  if (SPECULATION_RE.test(head)) return null;
  return { kind: "central_bank", category };
}

function commodityFlash(head: string, category: MarketMacroCategory): MarketMacroFlashMatch | null {
  if (!COMMODITY_RE.test(head)) return null;
  if (!COMMODITY_SHOCK_RE.test(head)) return null;
  return { kind: "commodity_supply", category };
}

function strategicCapexFlash(
  item: MarketMacroNewsLike,
  head: string,
  categories: readonly MarketMacroCategory[],
): MarketMacroFlashMatch | null {
  const category: MarketMacroCategory = categories.includes("strategic_industry")
    ? "strategic_industry"
    : "sovereign_fund";
  // 국책·전략 인프라 대형 투자 판별기 재사용 — 루머·검토·시황 반응은 이미 걸러진다
  if (classifyStrategicInvestmentFlash(item.title, item.summary)) {
    return { kind: "strategic_capex", category };
  }
  if (SPECULATION_RE.test(head)) return null;
  const sectorOrFund =
    SOVEREIGN_FUND_RE.test(head) ||
    STRATEGIC_INDUSTRY_RE.test(head) ||
    STRATEGIC_DEFENSE_DEAL_RE.test(head);
  if (!sectorOrFund) return null;
  if (!SOVEREIGN_DEAL_VERB_RE.test(head)) return null;
  const scale = BIG_MONEY_RE.test(head) || BIG_MONEY_RE.test(bodyOf(item));
  if (!scale) return null;
  // 주가 등락 기사에 대형 계약 낱말만 붙은 경우 제외 — 확정 동사가 함께 있어야 한다
  if (MARKET_MOVE_RE.test(head) && !CONFIRMED_ACTION_RE.test(head)) return null;
  return { kind: "strategic_capex", category };
}

function tradeShockFlash(head: string, category: MarketMacroCategory): MarketMacroFlashMatch | null {
  if (!TRADE_POLICY_RE.test(head)) return null;
  if (!TRADE_ACTION_RE.test(head)) return null;
  if (SPECULATION_RE.test(head)) return null;
  return { kind: "trade_shock", category };
}

/**
 * 거시·투자 급보 판정 — 속보수신함 「속보 뉴스」 갈래에 붙일 만큼 즉시 충격이 큰가.
 *
 * 통과 조건: 신뢰 매체 · 시장·거시 갈래 · 아래 중 하나
 *  - 긴급 금리·중앙은행 결정 (실제 결정·발표, 전망·기대는 제외)
 *  - 공급망·원자재 급변 (급등락·차단·감산·봉쇄·사고 등)
 *  - 확정된 대형 국책투자 capex / 대형 전략 계약 (규모 드러남)
 *  - 관세·수출통제·제재 충격 (실제 부과·발표, 위협·검토는 제외)
 * 일상적인 시황·전망 기사는 null.
 */
export function classifyMarketMacroUrgentFlash(
  item: MarketMacroNewsLike,
): MarketMacroFlashMatch | null {
  if (!isTrustedMarketMacroItem(item)) return null;
  const categories = classifyMarketMacroCategories(item);
  if (categories.length === 0) return null;
  const head = headlineOf(item);

  const cb = centralBankFlash(head, "central_bank");
  if (cb) return cb;

  const commodity = commodityFlash(head, "commodities");
  if (commodity) return commodity;

  const capex = strategicCapexFlash(item, head, categories);
  if (capex) return capex;

  const trade = tradeShockFlash(head, "trade_policy");
  if (trade) return trade;

  return null;
}

export function isMarketMacroUrgentFlash(item: MarketMacroNewsLike): boolean {
  return classifyMarketMacroUrgentFlash(item) !== null;
}

/**
 * 속보수신함에 붙일 시장·거시 급보 — 2026-12-21 강화.
 * 확정된 대형 국책투자(capex) 계획·발표 기사는 급보 배지에는 남기되 「시장·거시 뉴스」 탭에만 두고
 * 속보수신함에서는 뺀다(장기 계획은 지금 포지션을 움직이는 급보가 아니다).
 */
export function isMarketMacroInboxFlash(item: MarketMacroNewsLike): boolean {
  const m = classifyMarketMacroUrgentFlash(item);
  return m !== null && m.kind !== "strategic_capex";
}

/** 시장·거시(경제) 피드 기사인가 — 이 갈래만 속보수신함에서 급보 여부를 따진다 */
export function isEconomyMarketFeedItem(item: {
  feedTopic?: string | null;
  econGenre?: string | null;
}): boolean {
  return item.feedTopic === "economy" || Boolean(item.econGenre);
}

/**
 * RSS 속보 한 건을 속보수신함 「속보 뉴스」 갈래에 남길지 — 2026-12-21 강화.
 *  - 경제·시장 피드: 급보 가운데서도 장기 capex 계획은 빼고 통과
 *  - 지정학·안보 피드: 하드 카탈리스트(운항 중단·불가항력·제재 발효·대피령·동맹 조약 발동·핵/직접 확전 타격)만 통과
 */
export function shouldKeepRssFlashInInbox(item: MarketMacroNewsLike): boolean {
  if (isEconomyMarketFeedItem(item)) return isMarketMacroInboxFlash(item);
  return isMarketMovingGeopoliticalFlash({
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
  });
}

/** 속보수신함에 붙일 시장·거시 급보 — 탭 목록에서 급보 판정을 통과한 것만(장기 capex 제외) */
export function selectUrgentMarketMacroFlashes(
  entries: readonly MarketMacroEntry[],
): MarketMacroEntry[] {
  return entries.filter((entry) => isMarketMacroInboxFlash(entry.item));
}

/**
 * 속보수신함 목록 카드(StackItem 모양) 가드 — `lib/liveDesk/inboxEligibility`의 강화 기준을 그대로 쓴다.
 * 경제·시장 RSS는 급보만, 지정학·안보 RSS는 하드 카탈리스트만, 전보는 그대로 통과.
 */
export function isDeskInboxEligible(item: {
  source?: string | null;
  feedTopic?: string | null;
  marketMacroUrgent?: boolean;
  deskFill?: boolean;
  title?: string | null;
  titleEn?: string | null;
  detail?: string | null;
  detailEn?: string | null;
  url?: string | null;
  sourceLabel?: string | null;
}): boolean {
  return isDeskInboxEligibleStackItem(item);
}
