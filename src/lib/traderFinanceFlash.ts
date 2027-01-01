/**
 * 「3 시장」 화면 맨 위 FLASH 배너에 **금융·거시·시장에 걸린 속보만** 통과시킨다 (2026-12-28 필성 지시:
 * 「트레이딩 창에서는 금융 관련된 Flash alarm만 뜨는걸로」).
 *
 * 지키는 것
 *  - 규칙 기반 순수 함수 — 새 AI·유료 API·네트워크 호출 0건. 1회 호출 비용 0원.
 *  - 새 중요도 문턱을 만들지 않는다. `selectTraderWallFlashHero`의 기존 문턱
 *    (`shouldOpenBreakingFlash` + `isMajorBreakingFlashHero`)을 이미 넘은 후보 중에서 이 함수가 거르기만 한다.
 *  - 통과: 중앙은행·금리·물가·고용·성장 같은 거시 지표, 증시·채권·환율·원자재·에너지·해협 공급 차질,
 *    관세·제재·수출통제, 부도·신용등급·유동성·서킷브레이커, 실적·M&A·대형 기업 쇼크,
 *    예측시장(Polymarket/Kalshi) 직접 연결(`polymarketLinked`) 또는 기존 분류상 경제·시장 항목.
 *  - 제외: 금융·시장 낱말이 하나도 없는 순수 전선 교전·도시 함락(`isCityFallText`)·드론/포격·사상자·
 *    군사 이동·체포·일반 외교·정치 Flash.
 *  - 남는 금융 Flash가 없으면 호출자가 배너를 그리지 않는다(가짜 알람 0건).
 *
 * 실제 코드 분류 필드(이 함수가 쓰는 것)
 *  - `feedTopic`: `"defense" | "economy"` — 경제 피드는 통과
 *  - `econGenre`: `"macro" | "infra" | "energy" | "shipping" | "chips" | "tech" | "auto" | "markets"` — 값이 있으면 통과
 *  - `category`: RSS 원문 자유 문자열(예: "Economy", "Markets") — 경제·시장 계열이면 통과
 *  - `polymarketLinked`: HeroBreakingItem에는 필드가 없다 — `linkNewsToMarkets`로 계산한 id 집합(`linkedIds`)으로 받는다
 */

import type { NewsStreamItem } from "@/lib/news/types";
import type { EconomyNewsGenre } from "@/lib/news/economyGenres";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { linkNewsToMarkets } from "@/lib/polymarket/newsLinks";
import { newsItemMatchText } from "@/lib/news/matchText";
import { isCityFallText } from "@/lib/cityFallFlash";

/** 경제 뉴스 장르 실제 enum — 이 가운데 하나라도 붙은 속보는 시장 판의 Flash다 */
export const TRADER_FINANCE_ECON_GENRES: ReadonlySet<EconomyNewsGenre> = new Set<EconomyNewsGenre>([
  "macro",
  "infra",
  "energy",
  "shipping",
  "chips",
  "tech",
  "auto",
  "markets",
]);

/** RSS `category` 자유 문자열에서 경제·시장 계열을 찾는다 (실제 enum이 아닌 발행처 태그) */
const ECONOMY_CATEGORY_RE = new RegExp(
  [
    String.raw`\b(?:economy|economic|economics|markets?|financial|finance|business|rates?|fx|foreign\s+exchange|currenc(?:y|ies)|commodit(?:y|ies)|energy|trade|tariffs?|bonds?|stocks?|equit(?:y|ies)|monetary|central\s?banks?|banking|wall\s+street)\b`,
    String.raw`경제|시장|금융|무역|통상|원자재|에너지`,
  ].join("|"),
  "i",
);

/* ── 중앙은행·금리·통화정책 ───────────────────────────────────── */

const CENTRAL_BANK_RATE_RE = new RegExp(
  [
    // 기관 이름
    String.raw`\b(?:federal\s+reserve|the\s+fed|fomc|fed(?:'s)?\s+(?:rate|rates|decision|policy|cut|hike|hold|pivot|funds|chair|officials?|minutes|meeting|statement|balance\s+sheet|dot\s?plot|tightening|easing)|powell|ecb|european\s+central\s+bank|lagarde|bank\s+of\s+japan|boj|ueda|bank\s+of\s+korea|bok|pboc|people'?s\s+bank\s+of\s+china|bank\s+of\s+england|boe|rba|rbnz|snb|bank\s+of\s+canada|banxico|central\s+bank(?:s|ers?)?|monetary\s+policy|interest\s+rates?|policy\s+rates?|key\s+rates?|benchmark\s+rates?|deposit\s+rates?|lending\s+rates?|repo\s+rates?|federal\s+funds\s+rate|quantitative\s+(?:easing|tightening)|\bqe\b|\bqt\b|taper(?:ing|s)?|yield\s+curve\s+control|rrr\s+cut|reserve\s+requirement\s+cut)\b`,
    // 금리 행동
    String.raw`\brate\s+(?:cut|cuts|hike|hikes|hold|decision|pause|increase|reduction|rise|move)\b`,
    String.raw`\b(?:interest\s+)?rates?\s+(?:raised|cut|lowered|hiked|held|kept|paused|frozen)\b`,
    String.raw`\b(?:raised|cut|lowered|hiked|held|kept|holds|keeps|cuts|raises|lowers)\s+(?:its\s+)?(?:key\s+|benchmark\s+|policy\s+|interest\s+)?rates?\b`,
    String.raw`연준|연방준비제도|FOMC|파월|유럽중앙은행|라가르드|일본은행|우에다|한국은행|한은|인민은행|영란은행|호주중앙은행|캐나다은행|스위스중앙은행|중앙은행|통화정책|기준금리|정책금리|금리\s?(?:인상|인하|동결|결정|발표)|(?:인상|인하|동결)\s?(?:결정|발표)|빅스텝|빅컷|자이언트\s?스텝|양적\s?(?:완화|긴축)|테이퍼링|지급준비율|외환\s?시장\s?개입`,
  ].join("|"),
  "i",
);

/* ── 물가·고용·성장·신용·유동성 ───────────────────────────────── */

const MACRO_DATA_RE = new RegExp(
  [
    String.raw`\b(?:inflation|deflation|disinflation|consumer\s+price\s+index|\bcpi\b|producer\s+price\s+index|\bppi\b|personal\s+consumption\s+expenditures|\bpce\b|\bgdp\b|gross\s+domestic\s+product|non-?farm\s+payrolls?|\bnfp\b|payrolls?|jobs\s+report|unemployment\s+rate|jobless\s+claims|retail\s+sales|industrial\s+production|purchasing\s+managers'?\s+index|\bpmi\b|stagflation|recession|soft\s+landing|hard\s+landing|economic\s+growth|growth\s+(?:forecast|outlook|slowdown)|fiscal\s+(?:deficit|crisis|stimulus)|debt\s+ceiling|sovereign\s+debt|sovereign\s+default|debt\s+default|trade\s+(?:surplus|deficit)|current\s+account|export\s+orders?|factory\s+orders?|durable\s+goods|\bimf\b\s+(?:loan|programme|program|bailout|deal|review)|defaults?\s+on\s+(?:its\s+|their\s+|the\s+)?(?:debt|bonds?|loans?)|credit\s+rating|rating\s+downgrade|credit\s+downgrade|downgrad\w*\s+(?:its\s+|the\s+)?(?:credit|sovereign|debt)\s+rating|bank\s+run|bank\s+(?:collapse|failure)|bankruptcy|chapter\s+11|insolvency|liquidity\s+(?:crisis|squeeze|crunch|support|injection)|credit\s+crunch|capital\s+controls?|currency\s+(?:crisis|collapse)|financial\s+crisis|circuit\s+breakers?|trading\s+(?:halted|suspended)|flash\s+crash|black\s+monday|contagion|bailout|bail-?out|stimulus\s+(?:package|plan|measures?))\b`,
    String.raw`\b(?:moody's|s&p\s+global|fitch)\b[^.]{0,48}\b(?:downgrad\w*|upgrad\w*|outlook|rating)`,
    // 한국어
    String.raw`소비자물가|생산자물가|물가\s?(?:상승률|상승|하락|급등|급락|둔화|안정)|인플레이션|디플레이션|스태그플레이션|국내총생산|경제\s?성장률|성장률|비농업|고용\s?(?:지표|보고서|통계)|실업률|신규\s?실업수당|소매판매|산업생산|구매관리자지수|재정\s?적자|국가\s?채무|재정\s?위기|부채\s?한도|디폴트|채무\s?불이행|국가\s?부도|부도\s?(?:위기|선언|우려)|파산\s?(?:신청|위기|선언)|법정관리|워크아웃|뱅크런|은행\s?(?:파산|붕괴|영업정지)|신용\s?등급|등급\s?(?:강등|하향)|유동성\s?(?:위기|경색|공급)|신용\s?경색|자본\s?통제|통화\s?위기|금융\s?위기|경제\s?위기|경기\s?침체|침체\s?진입|서킷\s?브레이커|사이드카|거래\s?정지|매매\s?정지|임시\s?휴장|구제금융|경기\s?부양|부양책`,
  ].join("|"),
  "i",
);

/* ── 증시·채권·환율·암호화폐·예측시장 ─────────────────────────── */

const MARKET_ASSET_RE = new RegExp(
  [
    // 지수·증시
    String.raw`\b(?:stock\s+markets?|equity\s+markets?|global\s+markets?|financial\s+markets?|world\s+markets?|asian\s+markets?|european\s+markets?|us\s+markets?|wall\s+street|nasdaq|s&p\s?500|dow\s+jones|ftse\s?\d*|nikkei|kospi|hang\s+seng|stoxx|dax|cac\s?40|stock\s+index|equity\s+index|index\s+futures|stock\s+futures|equity\s+futures|market\s+(?:rout|sell-?off|rally|crash|tumble|plunge|turmoil|panic|jitters|fears|reaction|impact|movers?)|markets\s+(?:rout|sell-?off|rally|tumble|plunge|crash|fall|fell|rise|rose|slip|slipped|jump|jumped|surge|surged|slide|slid|reel)|sell-?off|bear\s+market|bull\s+market|market\s+correction)\b`,
    // 주가·주식 등락
    String.raw`\b(?:stocks?|shares?|equities|blue\s?chips?)\s+(?:plunge[ds]?|tumble[ds]?|slump(?:ed|s)?|soar(?:ed|s)?|surge[ds]?|jump(?:ed|s)?|drop(?:ped|s)?|fall(?:s|ing)?|fell|rise|rises|rising|rose|rall(?:y|ies|ied)|rebound(?:ed|s)?|slide|slid|sink|sank|slipped|slip|climb(?:ed|s)?|spike[ds]?|crash(?:ed|es)?|gain(?:ed|s)?|close[ds]?\s+(?:higher|lower)|hit\s+(?:a\s+)?record|at\s+record)\b`,
    String.raw`\b(?:stocks?|shares?)\s+(?:of|in)\s+[^.]{0,40}\b(?:plunge|plunged|tumble|tumbled|soar|soared|surge|surged|jump|jumped|drop|dropped|fall|fell|rise|rose|slump|slumped|crash|crashed|slip|slipped)\b`,
    // 채권·수익률
    String.raw`\b(?:bond\s+(?:market|yields?|sell-?off|rout|slump|rally)|treasury\s+yields?|sovereign\s+(?:bond|bonds|debt)|government\s+bonds?|corporate\s+bonds?|10-year\s+(?:treasury\s+)?yield|2-year\s+(?:treasury\s+)?yield|yields?\s+(?:rose|rise|fell|fall|surged|surge|jumped|jump|spiked|spike|climbed|slipped|dropped|drop|hit)|bond\s+prices?|inverted\s+yield|yield\s+curve)\b`,
    // 달러·환율
    String.raw`\b(?:dollar\s+(?:index|rises|rose|falls|fell|strengthens|strengthened|weakens|weakened|surges|surged|slips|slipped|jumps|jumped|climbs|climbed|hits|hit|to\s+a)|u\.?s\.?\s+dollar|strong\s+dollar|weak\s+dollar|greenback|\bdxy\b|dollar[-\s]?(?:yuan|yen|euro|rupee|won)|(?:yuan|yen|euro|rupee|pound|peso|won|lira|ruble|hryvnia|real|rand|baht|ringgit|rupiah|dong)\s+(?:falls|fell|rises|rose|weakens|weakened|strengthens|strengthened|slips|slipped|surges|surged|plunges|plunged|tumbles|tumbled|hits\s+(?:a\s+)?(?:record\s+)?low|record\s+low)|currency\s+(?:market|markets|crisis|collapse|intervention|plunge|slump|devaluation)|foreign\s+exchange|\bforex\b|exchange\s+rate|\bfx\s+(?:market|markets|reserves?|intervention)|currency\s+intervention|interven(?:es|ed)\s+in\s+(?:the\s+)?(?:fx|currency|forex))\b`,
    // 암호화폐·예측시장
    String.raw`\b(?:bitcoin|btc|ethereum|ether|eth|crypto(?:currencies|currency)?|stablecoins?|digital\s+assets?|polymarket|kalshi|prediction\s+markets?|implied\s+probability|betting\s+odds|odds\s+(?:surge|surged|shift|shifted|jump|jumped|spike|spiked))\b`,
    // 한국어
    String.raw`증시|주가|주식\s?(?:시장|급락|급등|폭락|폭등|하락|상승|매수|매도)|코스피|코스닥|나스닥|다우\s?존스|다우지수|닛케이|항셍|상하이\s?종합|유로\s?스톡스|지수\s?선물|선물\s?(?:지수|시장)|채권\s?(?:시장|수익률|금리)|국채\s?(?:수익률|금리|선물)|미\s?국채|수익률\s?(?:급등|급락|상승|하락)|장단기\s?금리|금리\s?역전|환율|원[·\-\/]?달러|달러[·\-\/]?원|달러\s?(?:강세|약세|지수|인덱스|가치|급등|급락)|달러화|엔화\s?(?:강세|약세|급등|급락)|엔\s?강세|엔\s?약세|위안화|위안\s?(?:강세|약세|절하|절상)|유로화|파운드화|루피|비트코인|이더리움|암호화폐|가상자산|가상화폐|코인\s?(?:시장|급락|급등)|스테이블코인|디지털\s?자산|자산\s?시장|금융\s?시장|글로벌\s?시장|국제\s?금융|시장\s?(?:급락|급등|폭락|폭등|패닉|불안|충격|매도|매수|랠리|반등|조정)|(?:주가|증시|코스피|코스닥|나스닥|다우|닛케이|항셍|지수|채권|국채|수익률|금리|환율|원[·\-\/]?달러|달러|엔화|위안화|유로화|유가|원유|금값|은값|구리|비트코인|이더리움|코인|암호화폐|가상자산|자산|시장|주식|종목|선물)[^.]{0,20}(?:급락|급등|폭락|폭등|반등|랠리)|(?:급락|급등|폭락|폭등|반등|랠리)[^.]{0,10}(?:주가|증시|코스피|코스닥|지수|환율|유가|원유|금값|비트코인|채권|주식|종목)|매도\s?세|매수\s?세|공매도|상한가|하한가|공모주|기업\s?공개|\bIPO\b|예측\s?시장|폴리마켓|칼시|베팅\s?확률|시장\s?확률`,
  ].join("|"),
  "i",
);

/* ── 원자재·에너지 ───────────────────────────────────────────── */

const COMMODITY_ENERGY_RE = new RegExp(
  [
    String.raw`\b(?:crude(?:\s+oil)?|brent|wti|oil\s+(?:prices?|markets?|supply|supplies|exports?|imports?|output|production|demand|facility|facilities|refiner(?:y|ies)|terminal|terminals|depots?|tankers?|fields?|ministry|minister|trading|futures|benchmark|inventories|stocks|reserves?|cuts?|output\s+cut|production\s+cut|loadings?|shipments?|flows?|cargoes?|producers?)|opec\+?|barrels?\s+(?:a\s+day|of\s+(?:oil|crude))|petroleum|refiner(?:y|ies)|refining\s+capacity|natural\s+gas|nat\s+gas|\blng\b|henry\s+hub|\bttf\b|\bjkm\b|gas\s+(?:prices?|supply|supplies|exports?|imports?|flows?|output|production|cuts?|shortage)|(?:gold|silver|copper|wheat|corn|soybeans?|cocoa|coffee)\s+(?:prices?|futures|rall(?:y|ies|ied)|surges?|surged|soars?|soared|hits?|hit|record|falls?|fell|jumps?|jumped|slips?|slipped|trades?|spot|tumbles?|tumbled|plunges?|plunged|slumps?|slumped|slides?|slid|rises?|rose|climbs?|climbed|drops?|dropped)|spot\s+gold|bullion|iron\s+ore|uranium\s+(?:prices?|supply|output)|commodit(?:y|ies)\s+(?:prices?|markets?|boom|crash|rally|futures)|oil\s+and\s+gas|energy\s+(?:prices?|markets?|crisis|shock|supply|stocks?|sector|companies|shares?|inflation)|strategic\s+petroleum\s+reserve|pipeline\s+(?:attack|blast|explosion|fire|halt|shutdown|closure|disruption|leak|flows?)|force\s+majeure)\b`,
    String.raw`\b(?:oil|crude|brent|wti)\s+(?:surges?|surged|soars?|soared|spikes?|spiked|jumps?|jumped|plunges?|plunged|tumbles?|tumbled|slumps?|slumped|crashes?|crashed|rall(?:y|ies|ied)|rises?|rose|falls?|fell|climbs?|climbed|slides?|slid|hits?|hit|tops?|crosses?|above|below|trades?|opens?|prices?)\b`,
    // 한국어
    String.raw`유가|원유|브렌트유|WTI|OPEC|석유|정유|정제\s?(?:마진|시설)|천연가스|\bLNG\b|가스\s?(?:가격|공급|수출|수입|부족|유량)|금값|금\s?시세|금\s?가격|금\s?선물|국제\s?금|구리\s?(?:가격|선물|시세)|은\s?가격|원자재|곡물\s?(?:가격|시장|수출)|밀\s?가격|대두|옥수수\s?가격|우라늄|철광석|비축유|전략비축유|파이프라인|에너지\s?(?:가격|시장|위기|공급|주식|기업|섹터|인플레)|감산|증산|원유\s?수출|원유\s?공급|원유\s?수입`,
  ].join("|"),
  "i",
);

/* ── 호르무즈·수에즈 등 해협/유조선 공급 차질 (시장 충격 문맥 필요) ── */

const CHOKEPOINT_CONTEXT_RE = new RegExp(
  [
    String.raw`\b(?:strait\s+of\s+hormuz|hormuz|suez\s+canal|suez|red\s+sea|bab\s?el[\s-]?mandeb|malacca|panama\s+canal|oil\s+tanker(?:s)?|tanker(?:s)?|vlcc|container\s+ship(?:s)?|merchant\s+ship(?:s)?|shipping\s+(?:lanes?|routes?|traffic|industry|rates?|costs?)|freight\s+(?:rates?|costs?)|container\s+rates?|chokepoints?)\b`,
    String.raw`호르무즈|수에즈(?:\s?운하)?|홍해|바브엘만데브|바브\s?엘\s?만데브|말라카(?:\s?해협)?|파나마\s?운하|유조선|탱커|VLCC|컨테이너선|상선\s?(?:피격|나포|억류|공격)|해운\s?(?:운임|차질|중단|업황)|운임|초크포인트`,
  ].join("|"),
  "i",
);

const SUPPLY_DISRUPTION_RE = new RegExp(
  [
    String.raw`\b(?:blockade[ds]?|blockading|strait\s+(?:closed|shut)|closed\s+(?:the\s+)?strait|closure|clos(?:es|ed)|halt(?:s|ed|ing)?|suspend(?:s|ed|ing|sion)?|disrupt(?:s|ed|ing|ion|ions)?|rerout(?:e|es|ed|ing)|divert(?:s|ed|ing)?|shortages?|force\s+majeure|seiz(?:e|es|ed|ing|ure)|interdict\w*|quarantine|attacks?\s+on\s+(?:shipping|tankers?|vessels?|ships?)|strikes?\s+on\s+(?:shipping|tankers?|vessels?|ships?)|(?:hit|hits|struck|attacked|targeted|seized|seizes|detained|boarded)\s+(?:an?\s+|the\s+|two\s+)?(?:oil\s+|crude\s+)?tankers?|tankers?\s+(?:hit|struck|attacked|seized|detained|boarded|disabled)|shipping\s+(?:halted|suspended|disrupted)|transit\s+(?:halted|suspended|disrupted)|traffic\s+(?:halted|suspended|falls?|fell|plunges?|plunged|slumps?|slumped)|volumes?\s+(?:fall|fell|drop|dropped|plunge|plunged)|rates?\s+(?:surge|surged|soar|soared|jump|jumped|spike|spiked|rise|rose)|insurance\s+(?:rates?|premiums?|costs?)|(?:freight|shipping|tanker)\s+(?:rates?|costs?|premiums?)|oil\s+(?:prices?|supply|supplies|exports?|shipments?)|crude\s+(?:prices?|supply|exports?|shipments?)|lng\s+(?:prices?|supply|shipments?|cargoes?)|barrels?|cargoes?\s+(?:diverted|halted|suspended)|supply\s+(?:cut|cuts|disruption|shock|shortage)|exports?\s+(?:halted|suspended|cut|disrupted))\b`,
    String.raw`봉쇄|폐쇄|마비|중단|정지|차질|우회|회피|부족|급등|급락|폭등|폭락|운임|보험료|물동량|통항|억류|나포|피격|유조선\s?(?:피격|나포|억류|공격)|출항\s?중단|입항\s?금지|운송\s?비용|수출\s?(?:중단|금지|제한)|원유\s?수출`,
  ].join("|"),
  "i",
);

/* ── 무역·관세·제재·수출통제 ─────────────────────────────────── */

const TRADE_POLICY_RE = new RegExp(
  [
    String.raw`\b(?:tariffs?|tariff\s+(?:hike|cut|threat|war|rate|rates)|export\s+(?:controls?|bans?|restrictions?|curbs?|quotas?|duties|levies)|import\s+(?:bans?|restrictions?|curbs?|duties|tariffs?)|entity\s+list|section\s+301|section\s+232|anti-?dumping|countervailing\s+dut(?:y|ies)|embargo(?:es)?|quotas?|customs\s+dut(?:y|ies)|trade\s+(?:war|deal|agreement|pact|truce|talks|dispute|barrier)|retaliat\w+\s+tariffs?|wto\s+(?:ruling|dispute|complaint)|world\s+trade\s+organization|sanctions?)\b`,
    String.raw`관세|무역\s?(?:전쟁|협정|분쟁|협상|합의|적자|보복)|제재|수출\s?(?:통제|금지|제한|규제|쿼터)|수입\s?(?:금지|관세|제한|쿼터)|엔티티\s?리스트|보복\s?관세|반덤핑|상계관세|통상\s?(?:마찰|분쟁|협상)|금수\s?조치|세계무역기구|섹션\s?301|섹션\s?232`,
  ].join("|"),
  "i",
);

/* ── 실적·M&A·대형 기업 쇼크 ─────────────────────────────────── */

const CORPORATE_EVENT_RE = new RegExp(
  [
    String.raw`\b(?:quarterly\s+(?:results|earnings|profit)|earnings\s+(?:call|report|season|beat|miss|surprise|results|estimate)|profit\s+(?:warning|alert|outlook|forecast|plunge|jump|surge|drop)|revenue\s+(?:miss|beat|warning)|guidance\s+(?:cut|raise|slash)|merger|acquisition|takeover|buyout|tender\s+offer|initial\s+public\s+offering|\bipo\b|share\s+buyback|buyback|layoffs?|job\s+cuts?|restructuring|write-?down|impairment|spin-?off|spinoff|activist\s+investor|stake\s+(?:sale|sold|purchase)|chapter\s+11)\b`,
    String.raw`분기\s?실적|실적\s?(?:발표|부진|악화|호조)|영업이익|순이익|매출액|어닝\s?(?:쇼크|서프라이즈)|인수\s?합병|M&A|인수\s?(?:계약|합의|발표)|합병|경영권\s?분쟁|자사주\s?매입|배당\s?(?:확대|축소|중단|발표)|구조조정|대규모\s?감원|감원|권고사직|희망퇴직|정리해고`,
  ].join("|"),
  "i",
);

/* ── 판정 ─────────────────────────────────────────────────────── */

export type TraderFinanceFlashInput = Pick<
  NewsStreamItem,
  "id" | "title" | "titleKo" | "summary" | "bodyKo" | "category" | "feedTopic" | "econGenre"
> &
  Partial<Pick<NewsStreamItem, "link" | "source" | "publisher" | "pubDate">>;

export type TraderFinanceFlashOptions = {
  /** 예측시장 직접 연결로 판정된 id 집합 — `linkNewsToMarkets` 결과의 키 */
  linkedIds?: ReadonlySet<string>;
  /** 직접 계산할 때 쓸 마켓 목록 (linkedIds가 없을 때만) */
  markets?: readonly PolymarketMarket[];
  /** 기준 시각(epoch ms) — 기본 Date.now() */
  now?: number;
};

function financeBlobOf(item: TraderFinanceFlashInput): string {
  // 번역 본문(bodyKo)은 보지 않는다 — 본문 한 줄의 «유가·금리» 낱말로 시장 무관 Flash가 통과하던 자리
  return [item.title, item.titleKo, item.summary]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ");
}

function isLinkedToPredictionMarket(
  item: TraderFinanceFlashInput,
  options: TraderFinanceFlashOptions,
): boolean {
  if (options.linkedIds?.has(item.id)) return true;
  const markets = options.markets;
  if (!Array.isArray(markets) || markets.length === 0) return false;
  const at = item.pubDate ? Date.parse(item.pubDate) : NaN;
  if (!Number.isFinite(at)) return false;
  const now = typeof options.now === "number" && Number.isFinite(options.now) ? options.now : Date.now();
  const text = newsItemMatchText({
    title: item.title ?? "",
    titleKo: item.titleKo,
    summary: item.summary,
    bodyKo: item.bodyKo,
  });
  if (!text.trim()) return false;
  const links = linkNewsToMarkets([{ id: item.id, at, text }], markets, now, { limit: 1 });
  return links.has(item.id);
}

/**
 * 이 속보가 「3 시장」 화면 FLASH 배너에 뜰 만한 금융·거시·시장 속보인가.
 * 순수 함수 — 같은 입력이면 늘 같은 답이고 새 외부 호출이 없다(마켓 연결 판정은 이미 받은 마켓 목록만 쓴다).
 */
export function isTraderFinanceFlash(
  item: TraderFinanceFlashInput | null | undefined,
  options: TraderFinanceFlashOptions = {},
): boolean {
  if (!item) return false;
  const blob = financeBlobOf(item);
  if (!blob.trim()) return false;

  // 1) 글 기반 금융·거시·시장 규칙 — 제목·번역 제목·요약까지만 본다(bodyKo 제외).
  //    도시 함락 낱말과 우연히 겹쳐도(예: «Ukrainian hryvnia falls to record low») 금융 낱말이 분명하면 통과시킨다.
  const textIsFinance =
    CENTRAL_BANK_RATE_RE.test(blob) ||
    MACRO_DATA_RE.test(blob) ||
    MARKET_ASSET_RE.test(blob) ||
    COMMODITY_ENERGY_RE.test(blob) ||
    TRADE_POLICY_RE.test(blob) ||
    CORPORATE_EVENT_RE.test(blob) ||
    // 에너지·해협 공급 차질 — 초크포인트·유조선 문맥이 있고 시장·공급 충격 낱말이 함께 있을 때만
    (CHOKEPOINT_CONTEXT_RE.test(blob) && SUPPLY_DISRUPTION_RE.test(blob));
  if (textIsFinance) return true;

  // 2) 도시 함락 속보(제목이 함락을 말하고 전선 맥락) — 금융 Flash가 아니다
  const cityBlob = `${item.title ?? ""} ${item.titleKo ?? ""} ${item.summary ?? ""}`;
  if (isCityFallText(item.title ?? "", cityBlob) || (item.titleKo ? isCityFallText(item.titleKo, cityBlob) : false)) {
    return false;
  }

  // 3) 기존 분류 필드 — 경제 피드 · 경제 장르 enum · 경제·시장 RSS 카테고리
  if (item.feedTopic === "economy") return true;
  if (item.econGenre && TRADER_FINANCE_ECON_GENRES.has(item.econGenre)) return true;
  if (typeof item.category === "string" && ECONOMY_CATEGORY_RE.test(item.category)) return true;

  // 4) 예측시장(Polymarket/Kalshi) 직접 연결 — polymarketLinked
  if (isLinkedToPredictionMarket(item, options)) return true;

  return false;
}
