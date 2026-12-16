/**
 * 주가·지수·경기지표만 말하는 기사를 «지구본 위쪽 속보»에서 덜어 내기.
 *
 * 위쪽 가운데 배너는 «지금 세계 어디가 긴장하는가»를 한 줄로 알리는 자리다. 그런데 이 자리에
 * 「다우 320포인트 하락」·「엔비디아 실적 발표 앞두고 나스닥 혼조」·「PPI 예상치 상회」가 앉으면
 * 배너는 시황판이 되고, 정작 호르무즈 통항 중단 같은 소식은 그 뒤로 밀린다(2026-12-16 사용자 지시:
 * 「일반 주식/거시 잡음은 위쪽 속보에서 빼고 지정학 사건 + 예측시장 급변만」).
 *
 * 판정은 두 단계다. 순서가 중요하다.
 *
 *  1. **지정학 연결**이 하나라도 있으면 시황 기사가 아니다. 「유가 100달러 돌파, 이란 호르무즈
 *     봉쇄 위협에 주가 급락」은 지수 얘기가 아니라 해협 얘기다. 이 검사가 먼저다 — 놓치는 쪽이
 *     잡음 하나 남기는 쪽보다 훨씬 비싸다.
 *  2. 연결이 없을 때만 «시황 꼴»을 본다. 지수 이름, 주가 등락 동사, 실적·주주, 경기지표·금리,
 *     금·비트코인 같은 자산 시세 — 이 꼴이 있어야 시황 기사로 친다.
 *
 * 시황 꼴이 없으면 그냥 둔다. 이 필터는 «무엇을 지울지»만 정하고, 애매한 것은 남긴다.
 * 국내 정치·지역 소식을 거르는 `domesticNonSecurityNoise`와 자리가 겹치지 않게, 이 파일은
 * 시장 기사만 본다(그쪽은 안보와 무관한 생활·정치 소식을 본다).
 *
 * 부르는 곳은 위쪽 배너를 세우는 자리(`lib/arrivalWatch`) 하나다. 수신함 목록 자체는 건드리지 않는다 —
 * 목록에서는 시황 기사도 읽을 거리지만, 화면 전체를 번쩍이며 맨 위로 올릴 거리는 아니다.
 */

export type FinanceNoiseKind = "index-move" | "company-earnings" | "macro-data" | "asset-quote";

/**
 * 지정학 연결 — 이것이 하나라도 걸리면 시황 잡음으로 보지 않는다.
 *
 * `domesticNonSecurityNoise`의 작전·전략 사전을 그대로 쓰지 않는 이유가 있다. 그 사전은
 * 국내 소식을 걸러 내는 쪽이라 `strike`·`negotiation`처럼 일상에서도 쓰는 낱말을 넓게 잡았다
 * (파업·임금협상). 여기서 그런 낱말을 그대로 쓰면 「노조 파업에 주가 하락」이 지정학 기사로 남는다.
 * 그래서 충돌·해협·제재·에너지·국가 이름만 좁게 다시 적었다.
 */
const GEOPOLITICAL_TIE_RE = new RegExp(
  [
    // 무력 충돌
    "\\bwars?\\b|warfare|airstrikes?|air[\\s-]?raids?|missiles?|ballistic|drones?|\\buavs?\\b|artillery|shelling|offensive|invasion|invaded",
    "ceasefire|cease[\\s-]?fire|truce|troops?|military|\\bnavy\\b|warships?|aircraft carrier|fighter jets?|warplanes?|nuclear|warheads?",
    "coup\\b|insurg\\w*|militias?|militants?|rebels?|terror\\w*|hostages?|\\bidf\\b|\\birgc\\b|hezbollah|hamas|houthis?|taliban|al[\\s-]?qaeda",
    // 해협·항로
    "hormuz|bab[\\s-]?el[\\s-]?mandeb|suez|malacca|taiwan strait|black sea|red sea|panama canal|chokepoint|shipping lanes?|sea lanes?",
    "strait of|blockade|vessel (?:seized|detained|attacked)|tanker (?:seized|attacked|hit)|freedom of navigation",
    // 제재·통상
    "sanctions?|sanctioned|embargo|export controls?|tariffs?|blacklist|asset freezes?",
    // 에너지 공급·기반시설
    "\\bopec\\b|\\blng\\b|pipelines?|refiner\\w*|oil terminal|power grid|nuclear plant|substation",
    // 외교·국가
    "summits?|treaty|foreign ministers?|foreign ministry|embass\\w*|diplomat\\w*|security council|united nations|\\bnato\\b|\\bg7\\b|\\bg20\\b|\\bbrics\\b",
    // 당사자 이름 — 지수 기사에 이 나라가 나오면 그건 시황 기사가 아니다
    "iran|israel|gaza|west bank|lebanon|yemen|ukraine|russia|moscow|kyiv|china|beijing|taiwan|north korea|pyongyang|syria|venezuela|sahel|kashmir",
    "south china sea|saudi|qatar|turkey|houthi",
    // 한국어
    "전쟁|공습|폭격|미사일|포격|무력|침공|휴전|병력|군사|해군|함정|항모|전투기|핵무기|핵실험|쿠데타|반군|테러|인질",
    "호르무즈|해협|봉쇄|항로|수에즈|대만해협|홍해|제재|수출통제|관세|에너지\\s?공급|송유관|정유|발전소",
    "정상회담|외교|대사관|유엔|나토|이란|이스라엘|가자|레바논|예멘|우크라이나|러시아|중국|대만|북한|시리아|베네수엘라|사우디",
  ].join("|"),
  "i",
);

/** 지수 이름 — 시장 전체의 등락을 말하는 기사 */
const INDEX_RE = new RegExp(
  [
    "\\bdow\\b|dow jones|\\bs&p\\b|\\bs&p ?500\\b|\\bnasdaq\\b|russell 2000|\\bnikkei\\b|\\bkospi\\b|kosdaq|hang seng|\\bftse\\b|\\bdax\\b|cac 40|stoxx",
    "\\btsx\\b|\\basx\\b|shanghai composite|sensex|nifty|\\bwall street\\b|코스피|코스닥|나스닥|다우|증시|주가\\s?지수",
  ].join("|"),
  "i",
);

/**
 * 등락 동사 — 「주가/지수/시장」이 주어일 때만 시황으로 친다.
 * 「이란군이 미군기를 격추했다」에 `fell`이 있어도 시황 기사가 아니다.
 */
const QUOTE_SUBJECT_RE = /\b(?:stocks?|shares?|equities|markets?|index|indices|bourses?)\b|주가|주식|증시|시장/i;
const QUOTE_VERB_RE =
  /\b(?:rise|rises|rose|rising|fall|falls|fell|falling|slip|slips|slipped|jump|jumps|jumped|surge|surges|surged|tumble|tumbles|tumbled|plunge\w*|climb\w*|slide|slides|slid|sink|sinks|sank|gain\w*|drop\w*|close|closes|closed|end|ends|ended|higher|lower|record high|record low|rally|rallies|rallied|sell-?off|slump\w*|rebound\w*|recover\w*)\b|상승|하락|급등|급락|반등|마감|혼조|약세|강세/i;

/** 실적·주주 — 개별 기업 소식 */
const EARNINGS_RE = new RegExp(
  [
    "\\bearnings\\b|quarterly (?:profit|results?|revenue|sales)|\\bprofit\\b|\\brevenue\\b|\\beps\\b|net income",
    "\\bguidance\\b|beats? estimates|misses? estimates|analysts? (?:expect|estimate|say|forecast)|price target|\\bupgrade\\w*|\\bdowngrade\\w*",
    "\\bbuyback\\b|dividend\\w*|shareholders?|market cap|market capitali[sz]ation|valuation|\\bipo\\b|stock split|shares? outstanding|\\bceo\\b",
    "실적|영업이익|매출|순이익|주주|배당|자사주|공모주|기업가치|목표주가|투자의견",
  ].join("|"),
  "i",
);

/** 경기지표·금리 — 거시 시황 */
const MACRO_RE = new RegExp(
  [
    "\\bcpi\\b|\\bppi\\b|consumer price|producer price|inflation|disinflation|deflation|payrolls?|nonfarm|jobless claims|unemployment rate",
    "\\bgdp\\b|\\bpmi\\b|\\bism\\b|retail sales|consumer confidence|housing starts|building permits|industrial production|trade balance",
    "\\bfed\\b|fomc|federal reserve|\\becb\\b|\\bboj\\b|rate (?:cut|hike|decision|path)|basis points|treasury yields?|bond yields?|10-year yield|dollar index|\\bforex\\b",
    "소비자물가|생산자물가|물가|고용|실업|국내총생산|기준금리|금리\\s?(?:인상|인하|동결)|국채\\s?금리|환율|원/달러|물가지수",
  ].join("|"),
  "i",
);

/** 자산 시세 — 금·비트코인처럼 지정학과 상관없이 오르내리는 값 */
const ASSET_QUOTE_RE =
  /\b(?:gold|silver|bitcoin|btc|ether|ethereum|crypto\w*|altcoins?)\b[^.]{0,40}\b(?:rises?|rose|falls?|fell|hits?|tops?|slides?|jumps?|surges?|plunges?|record|price)\b|금값|비트코인|가상자산|암호화폐/i;

function hasGeopoliticalTie(text: string): boolean {
  return GEOPOLITICAL_TIE_RE.test(text);
}

/**
 * 시황 기사인가. 어느 갈래인지까지 돌려주고, 아니면 null.
 *
 * 지정학 연결이 먼저다 — 걸리면 아래 꼴은 보지 않는다.
 */
export function classifyFinanceOnlyNoise(text: string | null | undefined): FinanceNoiseKind | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (hasGeopoliticalTie(t)) return null;

  if (INDEX_RE.test(t)) return "index-move";
  if (EARNINGS_RE.test(t)) return "company-earnings";
  if (QUOTE_SUBJECT_RE.test(t) && QUOTE_VERB_RE.test(t)) return "index-move";
  if (MACRO_RE.test(t)) return "macro-data";
  if (ASSET_QUOTE_RE.test(t)) return "asset-quote";
  return null;
}

/** 호출부가 읽기 쉽게 쓰는 이름 */
export function isFinanceOnlyNoise(text: string | null | undefined): boolean {
  return classifyFinanceOnlyNoise(text) !== null;
}

/**
 * 배너 후보 한 건의 판정 — 제목이 먼저다.
 *
 * 본문까지 넓혀 보면 진짜 지정학 기사가 걸린다. 「사우디, 예멘 공습 강화」의 본문 첫 문장이
 * 「…에 주가가 하락했다」인 경우가 흔하다. 그건 시황 기사가 아니라 전쟁 기사다. 제목이 없을 때만
 * 매칭 글로 내려간다.
 */
export function isFinanceOnlyBannerItem(item: {
  title?: string | null;
  text?: string | null;
}): boolean {
  const title = (item.title ?? "").trim();
  if (title) return isFinanceOnlyNoise(title);
  const text = (item.text ?? "").trim();
  return text ? isFinanceOnlyNoise(text) : false;
}
