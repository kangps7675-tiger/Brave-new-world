import { classifyConflictFlash, FLASH_ROUTINE_SHELLING_RE, isWeaponsFlashText } from "@/lib/news/breakingFlash";
import { FLASH_SOFT_EXCLUDE_RE } from "@/lib/news/breakingFlashNarrative";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { isStrategicInvestmentFlash } from "@/lib/strategicInvestmentFlash";
import { assessGlobalBallisticLaunch, isBallisticMissileTopicText } from "@/lib/globalMissileWatch";
import { isCityFallText } from "@/lib/cityFallFlash";

/**
 * 위쪽 가운데 경보를 띄울 만한 속보인가.
 *
 * 새 속보가 들어올 때마다 화면 테두리가 타오르고 배너가 서면 정작 큰 일이 묻힌다.
 * 그래서 속보마다 심각도를 매기고, 가장 큰 것만 위쪽 가운데로 올린다.
 *   4  전선의 실제 전투·타격·피해·기동: 공습·폭격·포격·미사일·드론 타격·총격·교전·기습·돌격·공세,
 *      폭발·사상·파괴·격추·격침, 전선 진격·돌파·점령·탈환·후퇴·철수·반격·포위·고립·도하·상륙,
 *      도시 함락·장악(`lib/cityFallFlash`).
 *      같은 순간에 다른 속보가 함께 와도 이것이 먼저 올라간다.
 *   3  요란하게 띄운다: 핵 실험·경보, 북한 탄도미사일 발사, 쿠데타·계엄·테러·인질,
 *      신무기(시험·실전배치·첫 사용·개발 발표), 군사교리·핵 사용 원칙 변경, 봉쇄·통항 중단,
 *      거시경제 큰 속보(금리 결정, 긴급 인하·인상, 디폴트·뱅크런, 증시 급락 정지), 확인된 큰 타격,
 *      국책·전략 인프라 대형 투자(반도체·AI 데이터센터·국부펀드·원전/전력망 계약 — 금색 배너, `lib/strategicInvestmentFlash`)
 *   2  눈에 띄지만 경보까지는 아니다: 사이버·해저케이블, 소요
 *   1  그 밖의 정세(외교·훈련·선거·배치)
 *   0  띄우지 않는다: 스포츠·연예·사설, 일상 포격·미확인 보도
 * 3보다 낮은 속보는 아래 한 줄 알림에만 남는다.
 */
export type BannerSeverity = 0 | 1 | 2 | 3 | 4;

/** 이 값 이상일 때만 위쪽 가운데 경보를 세운다 */
export const BANNER_ALERT_MIN_SEVERITY: BannerSeverity = 3;

export type SeverityInput = {
  title: string;
  text?: string | null;
  category?: string | null;
  /** 속보 검증 정보 — 글로벌 탄도미사일 발사는 공식 발표·교차확인만 경보로 올린다 */
  verdict?: "confirmed" | "likely" | "solo" | "nodata" | null;
  tier1Confirmed?: boolean | null;
  independentCount?: number | null;
  trustTier?: number | null;
  outletVetted?: boolean | null;
  source?: string | null;
  url?: string | null;
};

/** 호출자가 검증 정보를 실제로 전달했는가 — 단위 테스트·직접 호출과 실제 속보를 가른다 */
function hasVerificationMeta(item: SeverityInput): boolean {
  return (
    item.verdict !== undefined ||
    item.tier1Confirmed !== undefined ||
    item.independentCount !== undefined ||
    item.trustTier !== undefined ||
    item.outletVetted !== undefined
  );
}

/** 아직 안 일어났거나 가정인 말 — 이런 문장은 실제 타격으로 읽지 않는다 */
const NOT_YET_RE =
  /\b(?:will|would|could|may|might|plans? to|prepares? to|threatens?|vows?|warns?|fears?|feared|possible|alleged|unconfirmed|rumou?rs?|analysis|explainer|what\s?if)\b|예고|위협|경고|우려|가능성|추정|미확인|분석|전망/i;

/** 핵: 실험·경보·타격만. «이란 핵 협상»은 핵 낱말이 있어도 경보가 아니다 */
const NUCLEAR_ALARM_RE =
  /\bnuclear\s?(?:test|alert|strike|attack|detonation|explosion|missile\s?launch)|\bicbm\b.{0,24}\b(?:launch\w*|fired|test\w*)|\bdefcon\b|\bnuclear\s?(?:power\s?)?plant\b.{0,30}\b(?:struck|hit|attacked|shelled|fire|drone)|핵\s?(?:실험|경보|공격|타격)|ICBM.{0,12}발사|원전.{0,10}(?:타격|피격|공격)/i;

/**
 * 실제로 벌어진 전선 전투·타격·피해·기동을 말하는 낱말.
 * 위쪽 가운데 배너는 «공습·폭격·피격·전선 진격·후퇴·반격처럼 전선에서 벌어진 일»을 먼저 올린다.
 */
const KINETIC_EVENT_RE = new RegExp(
  [
    // English — 공습·폭격·포격·미사일·드론·로켓·박격포·포병
    String.raw`\b(?:air[\s-]?strikes?|airstrikes?|air[\s-]?raids?|missile\s?(?:strikes?|attacks?|barrage)|drone\s?(?:strikes?|attacks?)|rocket\s?(?:attacks?|strikes?|fire)|mortar\s?(?:attacks?|fire|shells?|strikes?)|artillery\s?(?:strikes?|shelling|fire|attacks?|barrage)|barrage\s+of\s+(?:missiles?|rockets?|drones?|shells?)|bombard\w*|bombs?|bombed|bombing|bombings?|shells?|shell(?:ing|ed)|invad(?:ed|es|ing)|invasion|massacre|genocide|assassinat\w*)\b`,
    // English — 총격·교전·기습·매복·시가전
    String.raw`\b(?:gunfire|firefights?|shootouts?|ambush(?:es|ed|ing)?|clashes?)\b`,
    String.raw`\b(?:heavy|fierce|intense|street|urban|close[\s-]?quarters|active)\s+fighting\b|\bfighting\s+(?:rages?|continues?|erupts?|intensifies?|breaks?\s+out)\b|\b(?:fierce|heavy|intense)\s+battles?\b|\bbattles?\s+(?:rages?|continues?|erupts?)\b|\b(?:frontline|front[\s-]?line)\s+(?:battles?|fighting|combat)\b|\bblown\s+up\b|\bsurround(?:s|ed|ing)?\b`,
    // English — 공세·돌격·기습 침투·급습
    String.raw`\b(?:offensives?|assault(?:s|ed|ing)?|storm(?:ed|ing)|incursions?|raids?|raided)\b`,
    // English — 폭탄·미사일·드론 등이 맞히거나 피격
    String.raw`\b(?:bombs?|bombed|bombing|bombings?|shells?|rockets?|missiles?|drones?|strikes?|airstrikes?|air\s?raids?|attacks?|artillery|mortar)\s+(?:hit|hits|struck|slammed)\b`,
    String.raw`\b(?:hit|hits|struck|slammed)\s+by\s+(?:a\s+|an\s+|the\s+)?(?:missile|rocket|drone|bomb|shell|airstrike|air\s?strike|strike|artillery|attack|warplane|jet|fighter\s?jet)\b`,
    String.raw`\b(?:hit|hits|hitting|struck|strikes?|attacks?|shells?|bombs?)\b[^.]{0,30}\bwith\s+(?:airstrikes?|missiles?|drones?|glide\s?bombs?|bombs?|rockets?|shells?|artillery)\b`,
    // English — 격추·격침·피격
    // «killed/dead/wounded/damage» 같은 결과어는 여기 넣지 않는다 — 해외 일반 사고·재난 기사가 4등급으로 뜬다.
    // 결과어는 군사 표적·교전 주체와 함께일 때만 아래 KINETIC_RESULT_RE로 센다.
    String.raw`\b(?:downs?|downed)\s+(?:[a-z0-9-]+\s+){0,2}(?:drones?|missiles?|rockets?|aircraft|jets?|helicopters?|uavs?|warplanes?)\b`,
    String.raw`\b(?:drones?|missiles?|rockets?|aircraft|jets?|helicopters?|uavs?|warplanes?|warships?)\s+(?:was\s+|were\s+|has\s+been\s+|have\s+been\s+|is\s+|are\s+)?(?:downed|shot\s+down|sunk|sank)\b`,
    String.raw`\b(?:strikes?|attacks?|attacked|attacking|shot\s?down|sunk|sank|ablaze)\b`,
    // English — 전선 기동: 진격·돌파·점령·탈환·후퇴·철수·반격·포위·고립·도하·상륙
    String.raw`\b(?:push(?:es|ed|ing)?\s+forward|breakthroughs?|(?:re)?captur(?:e|es|ed|ing)|seiz(?:e|es|ed|ing)|liberat(?:e|es|ed|ing)|retook|retak(?:e|es|en|ing)|retreat(?:s|ed|ing)?|withdrew|withdraw(?:al|als|ing|s)?|pullback|pull(?:s|ed|ing)?\s+back|fell\s+back|counter[\s-]?offensives?|counter[\s-]?attacks?|encircl(?:e|es|ed|ing|ement)|cut\s+off|river\s+crossings?|amphibious|landings?|beachheads?|(?:gains?|gained|gaining)\s+(?:ground|territory|land|more\s+(?:ground|territory)))\b`,
    // English — «troops advance»·«troops storm»·«troops push into»·«advance on» (기술·회담 문맥의 advance 오탐을 피하려 군사 주어·방향 전치사와 함께일 때만)
    String.raw`\b(?:troops?|forces?|soldiers?|army|armies|military|units?|tanks?|columns?|insurgents?|rebels?|militia|militants?|fighters?|marines?|commandos?|paratroopers?|russians?|ukrainians?|israelis?)\s+(?:have\s+|has\s+|had\s+|are\s+|were\s+)?(?:storm(?:s|ed)?|advanced|advances?|advancing|push(?:es|ed|ing)?\s+(?:forward|back|into|toward|towards|deeper))\b`,
    String.raw`\b(?:advance[sd]?|advancing)\s+(?:on|toward|towards|into|across|through|deeper\s+into|further\s+into|past|beyond)\b`,
    // English — 주요 군사·인프라 표적 피해 (표적 + 타격·화재·파괴)
    String.raw`\b(?:warships?|airbases?|air\s?base|airfields?|depots?|ammunition\s?(?:depot|dump)s?|fuel\s?depots?|refiner(?:y|ies)|oil\s?terminals?|power\s?(?:plants?|stations?)|substations?|bridges?)\b[^.]{0,40}\b(?:hit|hits|struck|slammed|attack\w*|destroy\w*|damag\w*|ablaze|on\s+fire|in\s+flames|burning|blown\s+up|sunk|sank|knocked\s+out|disabled|shelled|bombed)\b`,
    String.raw`\b(?:hit|hits|struck|slammed|ablaze|on\s+fire|in\s+flames|burning|blown\s+up|sunk|sank|knocked\s+out|disabled)\b[^.]{0,30}\b(?:warships?|airbases?|air\s?base|airfields?|depots?|refiner(?:y|ies)|oil\s?terminals?|power\s?(?:plants?|stations?)|substations?|bridges?)\b`,
    // 한국어 — 공습·폭격·포격·총격·교전·격추·격침 (피해·사상·사망·파괴는 결과어라 KINETIC_RESULT_RE로 따로 센다)
    String.raw`공습|폭격|포격|총격|교전|포화|폭탄|격추|격침|요격|타격|피격|침공|학살|암살|공격|전투(?!기)|격돌`,
    // 한국어 — 전선 기동: 진격·돌파·점령·장악·탈환·수복·후퇴·철수·반격·역습·포위·고립·도하·상륙·교두보·공세·돌격·기습·침투·격전·전소
    String.raw`전선\s?(?:진격|후퇴|교전)|진격|돌파(?!구)|점령|장악|탈환|수복|후퇴|철수|반격|역습|포위|고립|도하|상륙|교두보|공세|돌격|기습|침투|격전|전소`,
  ].join("|"),
  "i",
);

/**
 * 결과어 — «killed»·«dead»·«wounded»·«damage»·«피해»·«사망».
 * 이 낱말만으로는 4등급(전선 타격)을 열지 않는다. 군사 표적·교전 주체가 함께 있을 때만 센다.
 */
const KINETIC_RESULT_RE =
  /\b(?:kills?|killed|dead|wounded|casualt(?:y|ies)|destroy(?:s|ed|ing)?|damag(?:e|es|ed|ing))\b|피해|파괴|사상|사망|사살|부상자|전사자/i;

/** «explosion·blast·폭발» — 공장·광산·가스 사고에도 쓰인다. 군사 맥락이 함께일 때만 타격으로 센다 */
const KINETIC_AMBIGUOUS_EVENT_RE = /\b(?:explosions?|exploded|blasts?)\b|폭발/i;

/** 군사 표적·교전 주체 — 결과어·폭발 낱말을 타격으로 읽기 위한 동반 조건 */
const MILITARY_KINETIC_CONTEXT_RE = new RegExp(
  [
    String.raw`\b(?:troops?|forces?|soldiers?|army|armies|military|navy|naval|air\s?force|airbase|air\s?base|airfields?|warships?|warship|tanks?|artillery|mortar|missiles?|rockets?|drones?|uavs?|jets?|fighters?|helicopters?|bombers?|submarines?|depots?|ammunition|garrisons?|brigades?|battalions?|regiments?|marines?|paratroopers?|insurgents?|rebels?|militants?|militia|houthis?|hezbollah|hamas|idf|irgc|kremlin|pentagon|nato|combat|front[\s-]?line|frontline|battlefield|airstrike|air\s?strike|blockade|invasion|incursion)\b`,
    String.raw`군대|병력|군인|장병|부대|여단|사단|대대|포병|전차|함정|군함|전투기|폭격기|드론|미사일|포탄|전선|전투|교전|러시아군|우크라이나군|이스라엘군|이란군|반군|무장세력`,
  ].join("|"),
  "i",
);

/**
 * «strike»·«attack»·«폭발» 같은 낱말이 충돌이 아닌 다른 뜻으로 쓰인 구절.
 * 키네틱으로 읽기 전에 지운다 — 노동 파업, 거래 타결, 사이버 공격, 폭탄 소동, 폭격기, 훈련, 기록 경신.
 */
const KINETIC_FALSE_FRIEND_RE = new RegExp(
  [
    // 사이버·의학적 공격 — 무력 충돌이 아니다
    String.raw`\b(?:cyber\s?attacks?|cyberattack\w*|phishing\s?attacks?|ransomware\s?attacks?|heart\s?attacks?|panic\s?attacks?|asthma\s?attacks?)\b`,
    // 말·정치 공격, «공격적» 발언
    String.raw`\b(?:political|verbal|smear|personal|offensive)\s?attacks?\b|\battack\s?ads?\b|\battacks?\s+(?:on|against)\s+(?:character|reputation)\b|\bcharacter\s+assassinat\w*\b|\b(?:remarks?|comments?|tweets?|posts?|language|behaviou?r|content)\s+(?:that\s+)?(?:are\s+|were\s+|is\s+|was\s+)?offensive\b|\boffensive\s+(?:remarks?|comments?|tweets?|posts?|language|behaviou?r|content|ads?|statements?|gestures?|line)\b`,
    // 폭탄 소동·위협·해체
    String.raw`\b(?:bomb\s?(?:threat|scare|hoax|squad|plot|making|maker)s?|bombing\s?plots?|bomb\s?disposal|unexploded\s+bomb|pipe\s+bomb)\b`,
    // 노동 파업
    String.raw`\b(?:hunger|general|nationwide|nation[\s-]?wide|labor|labour|union|workers?|employees?|teachers?|doctors?|nurses?|pilots?|miners?|rail(?:way)?|transit|bus|truck(?:ers)?|dock|port|steel|actors?|writers?|screenwriters?|hollywood|farmers?|civil\s?servants?)[’']?\s+strikes?\b`,
    // 거래 타결·파업 관련
    String.raw`\bstrikes?\s+(?:(?:a|an|new|trade|peace|climate|brexit|tentative|historic)\s+)*(?:deal|accord|agreement|pact|bargain|vote|action|pay|fund|ban|law|deadline)\b`,
    String.raw`\bstrike[\s-]?(?:breaker|breakers|price|prices|force|forces)\b`,
    String.raw`\b(?:on|join(?:s|ed)?|call(?:s|ed)?|begin(?:s|ing)?|end(?:s|ed)?|avert(?:s|ed)?|avoid(?:s|ed)?)\s+(?:a\s+)?strike\b`,
    String.raw`\bstrikes?\s+(?:loom|looms|threat|threatens?|averted|ends?|continues?|enters?|over)\b|\bstruck\s+(?:a\s+)?(?:deal|agreement|accord|pact|bargain)\b|\bdebt\s+strike\b`,
    // 시위대·경찰 충돌
    String.raw`\b(?:police|protesters?|demonstrators?|street|student|protest)\s+clashes?\b|\bclashes?\s+(?:with|between)\s+(?:police|protesters?|demonstrators?)\b`,
    // 훈련·연습을 가리키는 공격·상륙
    String.raw`\b(?:airstrikes?|air\s?strikes?|strikes?|bombing|shelling|amphibious|landing|assault|raid|incursion|offensive|invasion|missile|drone)\s+(?:[a-z]+\s+){0,2}(?:drill|drills|exercise|exercises|training|maneuvers?|manoeuvres?)\b`,
    String.raw`\b(?:drill|drills|exercise|exercises|training|maneuvers?|manoeuvres?)\s+(?:in|on|for|of)\s+(?:amphibious|landing|assault|invasion|airstrikes?|strikes?|bombing|shelling)\b`,
    // 시위대의 «점거»·법 집행 «급습»·성범죄 «폭행»·회담의 «진전»
    String.raw`\b(?:protesters?|demonstrators?|rioters?|crowds?|supporters?|fans?|students?|workers?|mob)\s+storm(?:ed|ing)\b|\bstorm(?:ed|ing)\s+(?:the\s+)?(?:parliament|court|capitol|presidential|government|ministry|embassy|headquarters|police\s+station|tv\s+station|airport\s+terminal)\b|\bstorm(?:ed|ing)\s+out\b|\bsurrounded\s+by\s+(?:protesters?|reporters?|journalists?|fans?|supporters?|crowds?|police)\b`,
    String.raw`\b(?:police|fbi|dea|atf|tax|customs|immigration|drug|anti[-\s]?drug|security|law\s+enforcement)\s+raids?\b|\braids?\s+(?:on|at)\s+(?:a\s+)?(?:home|house|office|business|residence|apartment)\b`,
    String.raw`\b(?:sexual|domestic|physical|common|indecent|verbal|alleged)\s+assaults?\b|\bassault\s+(?:charges?|case|allegations?|trial|conviction|sentence|victims?|weapons?|rifles?|guns?)\b`,
    String.raw`\b(?:talks?|negotiations?|peace\s+talks?|trade\s+talks?|diplomatic|tech(?:nology)?|technological|scientific|medical|research|career|political|policy)\s+advances?\b|\badvances?\s+(?:in|on)\s+(?:talks?|negotiations?|technology|science|medicine|research|ai|trade)\b`,
    String.raw`\b(?:scientific|medical|tech(?:nology)?|technological|research|diplomatic|cancer|ai)\s+breakthroughs?\b|\bbreakthroughs?\s+(?:in|for)\s+(?:cancer|medicine|science|technology|ai|disease|treatment)\b`,
    // 체포·압수·해방·후퇴·철수의 다른 뜻
    String.raw`\b(?:suspect|suspects|gunman|shooter|fugitive|criminal|smuggler)\s+captured\b|\bcaptured\s+(?:the\s+)?(?:suspects?|gunman|shooter|fugitives?|criminals?|smugglers?)\b|\bcaptured\s+on\s+(?:video|camera|film|tape)\b|\bcaptured\s+the\s+(?:moment|market|audience|imagination|attention|headlines?)\b`,
    String.raw`\b(?:police|customs|authorities|officials|prosecutors)\s+(?:have\s+|has\s+)?seized\b|\bseized\s+(?:drugs?|cocaine|heroin|fentanyl|meth|methamphetamine|contraband|cash|assets?|property|funds?|bank\s+accounts?|records?|phones?|computers?|documents?|migrants?|power|control\s+of\s+the\s+government)\b`,
    String.raw`\bliberated\s+from\s+(?:prison|slavery|debt|poverty)\b`,
    String.raw`\b(?:economic|market|consumer|business|investor|sales|profit|spending|policy)\s+retreat(?:s|ed)?\b|\bretreat(?:s|ed)?\s+from\s+(?:talks?|negotiations?|peace\s+talks?|the\s+deal|the\s+agreement|the\s+treaty|paris|commitments?|alliance|nato)\b`,
    String.raw`\bwithdraw(?:al|s|n)?\s+from\s+(?:talks?|negotiations?|peace\s+talks?|ceasefire\s+talks?|the\s+deal|the\s+agreement|the\s+treaty|paris\s+agreement|nato|the\s+un|the\s+eu|the\s+wto|the\s+race|the\s+market|competition|the\s+sale|lawsuit|charges|the\s+case)\b|\bwithdraw(?:al|n)\s+of\s+(?:charges?|indictments?|lawsuit|application|complaint|bill|nomination|candidacy)\b`,
    // 시세 하락·전력 차단·항공기 착륙
    String.raw`\b(?:stocks?|shares?|prices?|oil|gold|bitcoin|markets?|index|indices|yields?|dollar|euro|futures?|profits?|sales?|revenue|earnings|investors?|tech)\b[^.]{0,30}\b(?:pullback|pulled\s+back|pulls?\s+back|fell\s+back|falls?\s+back|falling\s+back|sank|sunk|gain(?:s|ed|ing)?\s+ground)\b|\b(?:pullback|pulled\s+back|fell\s+back)\b[^.]{0,20}\b(?:stocks?|shares?|prices?|markets?|profits?|sales?|revenue)\b|\bsunk\s+costs?\b`,
    String.raw`\b(?:gas|oil|power|electricity|water|internet|heat|funding|aid|communications?|phone\s+service)\s+(?:is\s+|are\s+|was\s+|were\s+|has\s+been\s+|have\s+been\s+)?cut\s+off\b|\bcut\s+off\s+(?:gas|oil|power|electricity|water|internet|heat|funding|aid)\b`,
    String.raw`\b(?:emergency|forced|safe|moon|lunar|smooth|hard|soft|crash)\s+landings?\b|\blanding\s+gear\b|\b(?:plane|aircraft|jet|airliner|flight|rocket|capsule|spacecraft|drone)\s+(?:has\s+|have\s+)?land(?:ed|s|ing)\b`,
    String.raw`\bblast\s?off\b|\bblast\s?furnace\b|\bdead\s+sea\b|\bdead\s+heat\b`,
    String.raw`\bshell\s+(?:compan\w*|corporation\w*|corp\w*|entit\w*|firm\w*|account\w*|bank\w*|out|game\w*)\b|\b(?:airstrikes?|air\s?strikes?|air\s?raids?|missile|drone)\s+(?:alert|alerts|siren|sirens|warning|warnings)\b`,
    // «피해 없음»·«사상자 없음» 보도
    String.raw`\b(?:no|without|zero|reportedly\s+no)\s+(?:casualties|deaths?|fatalities|injuries|wounded|killed)\b`,
    // 기록 경신·시세
    String.raw`\b(?:strikes?|hits?|hitting|tops?|smashes?|reaches?)\s+(?:a\s+|an\s+|new\s+|fresh\s+|all[\s-]?time\s+)?record(?:\s?(?:high|low|level)s?)?\b|\b(?:record\s?highs?|all[\s-]?time\s?highs?)\b`,
    // 한국어 — 사이버·말 공격·폭탄 소동·훈련·기록
    String.raw`사이버\s?(?:공격|테러)|피싱\s?공격|랜섬\s?공격|디도스\s?공격|악성코드\s?공격`,
    String.raw`공격\s?광고|인신\s?공격|비방\s?공격|공격적\w*`,
    String.raw`포화\s?상태|교전\s?(?:규칙|수칙|법|권)|폭발적\w*|(?:사상\s?(?:최고|최대)|최고치|신고가|최대치|기록)\s?(?:돌파|경신)|사상\s?(?:최고|최대|최저|최초|최악|최다|돌파|기록)`,
    String.raw`폭탄\s?(?:발언|세일|주가|매수|해체|위협|소동|버튼)|가짜\s?폭탄`,
    String.raw`폭격기|(?:폭격|포격|공습)\s?(?:훈련|시험|경보|대피)|(?:공습|폭격|포격|상륙|돌격|기습|침투|공세|타격|전투)\s?(?:훈련|연습|모의)|피해\s?(?:보상|배상|구제|지원|신고)`,
    String.raw`(?:기업|회사|브랜드|사업|투자|자본|시장|매장|공장)\s?(?:[가-힣A-Za-z]{1,8}\s?)?(?:철수|후퇴)|(?:경기|주가|증시|소비|매출|실적|성장|투자)\s?(?:[가-힣A-Za-z]{1,8}\s?)?(?:후퇴|위축)|(?:시장|업계|여론|미디어|언론|소셜|온라인)\s?(?:점령|장악)|(?:경제|외교|정치|사회|디지털|정보)\s?(?:적\s?)?고립|(?:시장|자본|기업|상업)\s?침투`,
  ].join("|"),
  "gi",
);

/** 사이버 공격 기사 — «피해»·«공격» 같은 낱말만으로 무력 충돌로 읽지 않는다 */
const CYBER_CONTEXT_RE =
  /\b(?:cyber\s?attacks?|cyberattack\w*|hacking|hacked|phishing|ransomware|malware|ddos)\b|사이버\s?(?:공격|테러|전쟁)|해킹|피싱|랜섬웨어|악성코드|디도스/i;
/** 사이버 문맥에서도 실제 무력 타격이 있다고 볼 낱말 */
const HARD_KINETIC_RE = new RegExp(
  [
    String.raw`\b(?:air[\s-]?strikes?|airstrikes?|air[\s-]?raids?|missile\s?(?:strikes?|attacks?|barrage)|drone\s?(?:strikes?|attacks?)|rocket\s?(?:attacks?|strikes?|fire)|bombard\w*|shell(?:ing|ed)|invad(?:ed|es|ing)|invasion|massacre|genocide|explosions?|exploded|blasts?|gunfire|firefights?|shootouts?|ambush(?:es|ed|ing)?|clashes?|bombs?|bombed|bombing|bombings?|strikes?|attacks?|attacked|attacking|kills?|killed|dead|wounded|casualt(?:y|ies)|shot\s?down|downed|sunk|sank|ablaze|offensives?|assault(?:s|ed|ing)?|stormed|incursions?|raids?|breakthroughs?|(?:re)?captur(?:e|es|ed|ing)|seiz(?:e|es|ed|ing)|retreat(?:s|ed|ing)?|withdrew|withdraw(?:al|als|ing|s)?|counter[\s-]?offensives?|counter[\s-]?attacks?|encircl(?:e|es|ed|ing|ement)|cut\s+off|amphibious|landings?|beachheads?)\b`,
    String.raw`\b(?:bombs?|missiles?|rockets?|drones?|shells?)\s+(?:hit|hits|struck|slammed)\b`,
    String.raw`공습|폭격|포격|총격|교전|폭탄|격추|격침|침공|미사일\s?공격|드론\s?공격|타격|피격|폭발|학살|암살|요격|전선\s?(?:진격|후퇴|교전)|진격|돌파(?!구)|점령|탈환|수복|후퇴|철수|반격|역습|포위|고립|도하|상륙|교두보|공세|돌격|기습|침투|격전|전소`,
  ].join("|"),
  "i",
);

const BLOCKADE_ALARM_RE =
  /\b(?:blockade|strait\s?closed|closed\s?strait|transit\s?(?:halted|suspended)|shipping\s?(?:halted|suspended))\b|봉쇄|해협\s?폐쇄|통항\s?(?:중단|금지)|항행\s?중단/i;

const COUP_TERROR_RE =
  /\b(?:coup|martial\s?law|terror(?:ist)?\s?attack|suicide\s?bomb\w*|hostage\s?(?:crisis|taking))\b|쿠데타|계엄|테러\s?(?:공격|발생)?|자폭\s?테러|인질\s?(?:사태|억류)/i;

const DPRK_BALLISTIC_RE =
  /(?:north\s?korea|dprk|북한|조선민주주의).{0,60}(?:ballistic|icbm|missile|탄도|미사일|발사)|(?:ballistic|icbm|탄도|미사일|발사).{0,60}(?:north\s?korea|dprk|북한)/i;

/**
 * 군사교리·핵 사용 원칙이 바뀐 속보. «교리»라는 낱말만으로는 부족하고, 바꿨다는 동사가 같이 있어야 한다.
 * 한국어는 «핵 교리 개정»처럼 낱말이 붙어 오므로 순서를 가리지 않고 가까이 있으면 본다.
 */
const DOCTRINE_NOUN_RE =
  /\b(?:(?:military|nuclear|defen[cs]e|security|naval|space|cyber|maritime)\s?(?:doctrine|strategy|posture|white\s?paper)|national\s?security\s?strategy|no[\s-]?first[\s-]?use|first[\s-]?use\s?(?:policy|doctrine)|nuclear\s?(?:use\s?)?(?:threshold|policy|posture)|rules?\s?of\s?engagement)\b|군사\s?교리|핵\s?교리|국방\s?(?:전략|백서|교리)|국가\s?안보\s?전략|핵\s?(?:사용|선제)\s?(?:원칙|조건|교리)|선제\s?(?:타격|사용)\s?(?:원칙|교리)|교전\s?수칙/i;
const DOCTRINE_CHANGE_RE =
  /\b(?:revis\w*|updat\w*|chang\w*|adopt\w*|unveil\w*|announc\w*|overhaul\w*|rewrit\w*|shift\w*|lower\w*|expand\w*|amend\w*|new)\b|개정|변경|수정|채택|공개|발표|바꾸|바꿨|전환|확대|낮추|낮췄|새로운|신규/i;

/**
 * 거시경제 큰 속보 — 금리 결정, 긴급 조치, 디폴트·뱅크런, 증시 거래 정지, 침체 진입.
 * 지수가 얼마 올랐다·내렸다만 말하는 시황은 여기 들지 않는다. 사건 이름이 있어야 한다.
 * 일정 알림(FOMC·CPI·고용 발표일)은 이 판별이 아니라 `MacroBannerWatcher`가 따로 세운다.
 */
const CENTRAL_BANK_RE =
  /\b(?:fed(?:eral reserve)?|fomc|ecb|boj|bank of japan|bank of england|boe|pboc|bank of korea|snb|rba|riksbank)\b|연준|FOMC|한국은행|유럽중앙은행|일본은행|영란은행|인민은행|금통위/i;
const RATE_ACTION_RE =
  /\b(?:raises?|raised|hikes?|hiked|cuts?|slash\w*|lowers?|lowered|holds?|held|keeps?|kept|leaves?|left)\b.{0,40}\b(?:rates?|interest)\b|\brate\s?(?:hike|cut|decision)\b|\bemergency\s?(?:rate|meeting|cut|hike)\b|금리\s?(?:인상|인하|동결|결정)|기준금리|긴급\s?(?:금리|회의|인하|인상)|빅\s?컷|자이언트\s?스텝/i;
const MACRO_SHOCK_RE =
  /\b(?:sovereign\s?default|defaults?\s?on|bank\s?run|bank\s?(?:collapse|failure)|credit\s?rating\s?(?:cut|downgrade)|downgrad\w*\s?(?:the\s?)?(?:u\.?s\.?|united states|sovereign)|circuit[\s-]?breakers?|trading\s?(?:halted|suspended)|flash\s?crash|black\s?(?:monday|friday|thursday)|(?:enters?|falls? into|declared)\s?(?:a\s?)?recession|capital\s?controls?|currency\s?(?:crisis|collapse)|debt\s?ceiling\s?(?:breach|deadline|reached))\b|국가\s?디폴트|채무\s?불이행|뱅크런|은행\s?(?:파산|붕괴|영업정지)|신용\s?등급\s?강등|서킷\s?브레이커|사이드카|거래\s?정지|매매\s?정지|플래시\s?크래시|침체\s?진입|자본\s?통제|환율\s?위기|통화\s?위기/i;
/** 큰 가격 충격 — 유가·금·비트코인이 5% 이상 한 번에 움직였거나 기록을 깼다 */
const PRICE_SHOCK_RE =
  /\b(?:oil|crude|brent|wti|gold|bitcoin|btc)\b.{0,40}\b(?:surg\w*|soar\w*|spik\w*|plung\w*|crash\w*|tumbl\w*|jump\w*)\b.{0,40}(?:\b(?:[5-9]|[1-9]\d)(?:\.\d+)?\s?%|record|all[\s-]?time)|(?:유가|원유|금값|비트코인).{0,30}(?:급등|급락|폭락|폭등).{0,30}(?:\b(?:[5-9]|[1-9]\d)(?:\.\d+)?\s?%|사상|최고|최저)/i;
/** 앞으로의 이야기 — 결정 «앞두고»·«예상»은 사건이 아니다 */
const MACRO_PREVIEW_RE =
  /\b(?:ahead of|expected|expects?|preview|what to expect|odds|bets?|forecast|projects?|poll|economists?)\b|앞두고|예상|전망|관측|가능성|예고/i;

/** 거시 속보에서 «warns»는 결과 뒤에 붙는 말이라(«연준 동결, 인플레 경고») NOT_YET_RE를 쓰지 않고 미래형만 따로 본다 */
const MACRO_FUTURE_RE =
  /\b(?:will|would|could|may|might|plans? to|set to|poised to|to\s(?:cut|raise|hike|hold|lower|slash))\b|할\s?것으로|할\s?예정|할\s?전망/i;

/** 제목이 말하는 거시경제 큰 속보인가. 제목만 본다 — 본문 한 줄로 시황 기사를 경보로 올리지 않는다. */
export function isMajorMacroTitle(title: string): boolean {
  // «예상대로 동결»은 결과 보도다. 앞으로의 이야기만 걸러야 하므로 이 표현은 먼저 뺀다.
  const t = title.replace(/\s+/g, " ").replace(/as expected|예상대로|예상\s?(?:에\s?)?부합/gi, " ").trim();
  if (!t || MACRO_PREVIEW_RE.test(t) || MACRO_FUTURE_RE.test(t)) return false;
  if (CENTRAL_BANK_RE.test(t) && RATE_ACTION_RE.test(t)) return true;
  if (/\bemergency\s?(?:rate|meeting|cut|hike)\b|긴급\s?(?:금리|회의|인하|인상)/i.test(t)) return true;
  if (MACRO_SHOCK_RE.test(t)) return true;
  return PRICE_SHOCK_RE.test(t);
}

/**
 * 충돌이 아닌 뜻으로 쓰인 낱말을 지운 뒤 전선 전투·타격·피해·기동 낱말이 남는가.
 * 에너지 Flash 게이트(`lib/energyFlashGate`)가 같은 키네틱 판별을 쓰도록 내보낸다.
 */
export function isKineticEventText(text: string): boolean {
  return isKineticText(text);
}

/** 충돌이 아닌 뜻으로 쓰인 낱말을 지운 뒤 전선 전투·타격·피해·기동 낱말이 남는가 */
function isKineticText(text: string): boolean {
  if (!text) return false;
  const cleaned = text.replace(KINETIC_FALSE_FRIEND_RE, " ");
  const clearKinetic = KINETIC_EVENT_RE.test(cleaned);
  // 결과어(killed·피해·사망…)와 «폭발·blast»는 그 자체로는 타격이 아니다 — 군사 표적·교전 주체가 함께일 때만.
  const contextual = MILITARY_KINETIC_CONTEXT_RE.test(cleaned) &&
    (KINETIC_RESULT_RE.test(cleaned) || KINETIC_AMBIGUOUS_EVENT_RE.test(cleaned));
  if (!clearKinetic && !contextual) return false;
  // 사이버 공격 기사의 «피해·공격»은 무력 타격이 아니다 — 실제 무기 타격 낱말이 함께 있을 때만 키네틱
  if (CYBER_CONTEXT_RE.test(text) && !HARD_KINETIC_RE.test(cleaned)) return false;
  return true;
}

export function bannerSeverity(item: SeverityInput): BannerSeverity {
  const title = item.title.trim();
  const blob = `${item.title} ${item.text ?? ""}`.trim();
  if (!blob) return 0;
  // 찌라시·루머·타블로이드·미확인 카더라 — 위쪽 경보를 세우지 않는다 (2026-12-20)
  if (isRumorTabloidNoise({ title: item.title })) return 0;
  if (FLASH_SOFT_EXCLUDE_RE.test(blob) || isSportsOrEntertainmentText(blob)) return 0;
  if (FLASH_ROUTINE_SHELLING_RE.test(blob)) return 0;

  // 국책·전략 인프라 대형 투자 — 승인·체결·착공·보조금처럼 이미 확정된 수주·투자만 경보로 올린다.
  // 루머·검토 단계와 주가 반응 기사는 판별기가 먼저 걸러 낸다. «예고·전망» 낱말 검사보다 먼저 본다.
  if (isStrategicInvestmentFlash(item.title, item.text)) return 3;

  // «경고·위협·가능성»이 제목뿐 아니라 판정 대상 글(요약·번역 본문 포함) 어디에 있어도 실제로 벌어진 일이 아니다.
  // 본문 한 줄 때문에 놓치는 일을 막으려던 반대 방향의 구멍이었다 — 본문의 «우려·가능성»도 실제 타격으로 읽지 않는다.
  const hypothetical = NOT_YET_RE.test(blob);

  // 확인된 타격 분류 — 실제로 벌어진 타격 속보다
  if (item.category === "strike" && !hypothetical) return 4;

  const { eventClass } = classifyConflictFlash(blob);
  // 3등급 판정용 — 제목만 분류한다. 본문 한 줄의 «무기·봉쇄» 낱말로 경보를 세우지 않는다.
  const headlineClass = classifyConflictFlash(title);

  if (!hypothetical) {
    // 기존 중요 지정학 속보 — 테러·쿠데타·계엄은 그대로 요란하다(3).
    // «Terror attack»의 «attack» 같은 낱말이 전선 타격(4)으로 덮어쓰이지 않게 먼저 본다.
    // 3등급 판정은 제목만 본다 — 요약·번역 본문(bodyKo) 한 줄로 경보를 세우지 않는다(2026-12-29).
    if (COUP_TERROR_RE.test(title)) return 3;

    // 전선의 실제 전투·타격·피해·기동 — 기존 중요 속보(3)보다 위다.
    // 제목이 먼저이고, 전선 속보(«front»)만 본문까지 본다.
    // 타격은 제목이 말해야 한다. 본문 어딘가의 «hit»·«killed» 한 낱말로는 경보를 세우지 않는다.
    if (isKineticText(title) || (item.category === "front" && isKineticText(blob))) return 4;
    // 도시 함락·장악(«falls to»·«함락»·«full control of») — 점령 낱말이 없어도 전선 경보다
    if (isCityFallText(title, blob)) return 4;
  }

  // 거시경제 큰 속보: 금리 결정·긴급 조치·디폴트·뱅크런·증시 거래 정지. «경고»가 결과 뒤에 붙는 제목이 많아
  // 위의 hypothetical 검사를 거치지 않고 자체 미래형 검사(isMajorMacroTitle)만 쓴다.
  if (isMajorMacroTitle(item.title)) return 3;

  // 글로벌 탄도미사일 · ICBM 발사 — 공식 국방부·군 발표 또는 Tier 1 교차확인만 경보(3).
  // 추정·단독·미검증 보도는 경보를 세우지 않는다("추정/단독 루머는 차단").
  const launch = assessGlobalBallisticLaunch([
    {
      title: item.title,
      summary: item.text ?? null,
      publisher: item.source ?? null,
      link: item.url ?? null,
      trustTier: item.trustTier ?? null,
      outletVetted: item.outletVetted ?? null,
      verdict: item.verdict ?? null,
      tier1Confirmed: item.tier1Confirmed ?? null,
      independentCount: item.independentCount ?? null,
    },
  ]);
  if (launch) {
    if (hasVerificationMeta(item)) {
      return launch.allowed ? 3 : 0;
    }
    if (launch.allowed) return 3;
  }
  // 탄도미사일 · ICBM 주제의 추정 · 예고 · 경고 제목은 경보 후보에서 아예 뺀다
  if (hypothetical && isBallisticMissileTopicText(item.title)) return 0;

  if (!hypothetical) {
    // 아래는 기존에 심각도 3으로 띄우던 중요 지정학 속보다 — 모두 제목 기준이다.
    // 요약·번역 본문의 한 줄(«원전이 타격받았다»·«북한 미사일»·«봉쇄»)로 3등급·양피지가 열리던 구멍을 막는다.
    if (NUCLEAR_ALARM_RE.test(title)) return 3;
    if (DPRK_BALLISTIC_RE.test(title) && /ballistic|icbm|탄도|발사|launch/i.test(title)) return 3;
    // 군사교리·핵 사용 원칙이 바뀐 속보: 교리 낱말과 바꿨다는 동사가 제목에 같이 있어야 한다
    if (DOCTRINE_NOUN_RE.test(item.title) && DOCTRINE_CHANGE_RE.test(item.title)) return 3;
    // 신무기: 시험발사·실전배치·전장 첫 사용·개발 발표 (`isWeaponsFlashText`). «극초음속»이 핵 분류에 먼저 걸리므로 분류가 아니라 제목으로 본다
    if (headlineClass.eventClass === "weapons" || isWeaponsFlashText(item.title)) return 3;
    if (BLOCKADE_ALARM_RE.test(title) && headlineClass.polarity !== "ease") return 3;
    if (headlineClass.eventClass === "blockade" && headlineClass.polarity !== "ease") return 3;
  }

  switch (eventClass) {
    case "hybrid":
    case "civil_unrest":
    case "security_threat":
    case "nuclear":
    case "kinetic":
    case "blockade":
      return 2;
    case "realignment":
    case "election_integrity":
    case "political_emergence":
    case "diplomacy":
    case "posture":
    case "unknown":
    default:
      return 1;
  }
}
