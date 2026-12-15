/**
 * 지정학적으로 의미 있는 투자 뉴스 판별.
 *
 * 기업 실적이나 주가가 아니라 국가가 움직이는 큰 돈만 잡는다. 세 조건이 같이 맞아야 한다.
 *   1) 돈이 움직인다: 투자·인수·지분·출자·펀딩, 또는 투자 심사·제한
 *   2) 전략 분야다: 항만·반도체·핵심광물·해저케이블·데이터센터·조선·송유관
 *   3) 국가가 주체이거나 국경을 넘는다: 정부·국부펀드·국영기업·보조금·외국인 직접투자·일대일로·CFIUS
 *      어느 나라든 같다. 미중이 가장 크게 걸릴 뿐 별도 조건이 아니다(미중만 따로 한 번 더 잡는다)
 * 투자 심사와 제한(CFIUS, 대외투자 규제)은 분야 단어가 없어도 중국이 같이 나오면 통과시킨다.
 *
 * 투자 화면(`SHOW_INVESTMENT_UI`)이 꺼져 있어도 이 판별을 통과한 경제 피드 기사는 지정학 속보로 본다.
 */

const MONEY_MOVE_RE =
  /\b(invest(?:s|ed|ing|ment|ments|ors?)?|financ(?:e|es|ed|ing)|back(?:s|ed|ing)|subsid(?:y|ies|ize|izes|ized)|stakes?|acquir(?:e|es|ed|ing)|acquisition|takeover|buy(?:s|ing)?\s+(?:a\s+)?(?:majority|controlling)|fund(?:s|ed|ing)|bankroll(?:s|ed)?|fdi|pledg(?:e|es|ed)|concession|lease[sd]?)\b|투자|인수|지분|출자|유치|펀딩|조성|임차|운영권|사업권/i;

const STRATEGIC_SECTOR_RE =
  /\b((?:sea|container|deep[\s-]?water)?\s?ports?|terminals?|shipyards?|shipbuilding|semiconductors?|chip(?:makers?|\s?plants?|\s?factor(?:y|ies)|\s?fabs?)|fabs?|foundr(?:y|ies)|critical\s?minerals?|rare\s?earths?|lithium|cobalt|nickel|graphite|subsea\s?cables?|undersea\s?cables?|submarine\s?cables?|data\s?cent(?:er|re)s?|ai\s?(?:chips?|compute|infrastructure)|pipelines?|lng\s?terminals?|power\s?grids?)\b|항만|항구|터미널|조선소|조선업|반도체|핵심\s?광물|희토류|리튬|코발트|니켈|흑연|해저\s?케이블|데이터\s?센터|송유관|가스관|전력망/i;

/** 이름만으로 국가 자본이 분명한 주체 */
const STRONG_ACTOR_RE =
  /\b(sovereign\s?wealth\s?funds?|swf\b|pif\b|public\s?investment\s?fund|qatar\s?investment\s?authority|qia\b|adia\b|abu\s?dhabi\s?investment\s?authority|mubadala|adq\b|china\s?investment\s?corp(?:oration)?|\bcic\b|temasek|gic\b|state[\s-]?owned|soe\b|soes\b|cosco|china\s?merchants|cmport|belt\s?and\s?road|bri\b|aiib|development\s?bank|export[\s-]?import\s?bank|exim|cfius|outbound\s?investment|investment\s?screening)\b|국부\s?펀드|국영|일대일로|국책\s?은행|수출입\s?은행|투자\s?심사|대외\s?투자\s?(?:규제|제한)/i;

/** 일반 산업정책 기사에도 흔한 말 — 이것만으로는 통과하지 못하고 구체적 거래 표지가 따로 있어야 한다 */
const WEAK_ACTOR_RE =
  /\b(governments?|ministry|ministries|state[\s-]?backed|state[\s-]?run|national\s?(?:fund|champion|development)|subsid(?:y|ies)|foreign\s?(?:direct\s?)?invest(?:ment|ors?)?|overseas\s?invest(?:ment|ors?)?|cross[\s-]?border)\b|정부|국가\s?(?:주도|전략)|보조금|외국인\s?직접|해외\s?(?:투자|진출)/i;

/** 금액 — 숫자와 통화·단위가 붙어 있어야 한다 */
const AMOUNT_RE =
  /(?:[$€£¥₩]\s?\d[\d.,]*\s?(?:bn|billion|million|m\b|b\b|trillion|조|억|만)?)|\b\d[\d.,]*\s?(?:billion|million|trillion|bn)\b|\d[\d.,]*\s?(?:조|억)\s?(?:원|달러|엔|위안|유로)?/i;

/** 협상·계획이 아니라 이미 벌어진 거래를 말하는 동사 */
const CONCRETE_DEAL_RE =
  /\b(acquires?|acquired|agrees?\s+to\s+(?:buy|acquire|invest)|signs?|signed|completes?|completed|closes?\s+(?:deal|acquisition)|takes?\s+(?:a\s+)?stake|buys?\s+(?:a\s+)?stake|wins?\s+(?:the\s+)?concession|awarded|approves?|approved|blocks?|blocked|bans?|banned)\b|인수했|인수한다|인수\s?계약|체결|지분\s?(?:확보|취득|인수)|운영권\s?(?:확보|획득)|승인했|차단했|금지했/i;

/** 전망·계획·해설·의견 — 거래가 아니라 말이다 */
const POLICY_CHATTER_RE =
  /\b(plans?\s+to|plan\b|roadmap|strategy|outlook|forecast|explainer|what\s+to\s+know|opinion|analysis|analysts?\s+say|could|may\b|might|considering|weighs?|mulls?|eyes?|aims?\s+to|hopes?\s+to|pledge\s+to|calls?\s+for|urges?|seeks?\s+to)\b|방안|전망|검토|추진|계획|로드맵|구상|칼럼|사설|기고|분석|해설|목표/i;

const US_CHINA_RE =
  /\b(?:u\.?s\.?|united\s?states|american|washington)\b[^.]{0,80}\b(?:china|chinese|beijing)\b|\b(?:china|chinese|beijing)\b[^.]{0,80}\b(?:u\.?s\.?|united\s?states|american|washington)\b|미중|미·중|미국[^.]{0,30}중국|중국[^.]{0,30}미국/i;

/** 투자 심사·제한 — 분야 단어가 없어도 중국과 같이 나오면 지정학이다 */
const SCREENING_RE =
  /\b(cfius|reverse\s?cfius|outbound\s?investment|investment\s?screening|divest(?:iture|ment)?|forced\s?sale|blocked?\s+(?:the\s+)?(?:acquisition|takeover|deal))\b|투자\s?심사|대외\s?투자\s?(?:규제|제한)|강제\s?매각|인수\s?(?:차단|불허)/i;

const CHINA_RE = /\b(china|chinese|beijing|prc)\b|중국|베이징/i;

/** 투자라는 단어가 들어 있어도 지정학이 아닌 글 */
const NOISE_RE =
  /\b(crypto|bitcoin|meme\s?stock|real\s?estate\s?listing|celebrity|box\s?office|startup\s?round|series\s?[a-c]\b|ipo\s?pricing)\b|가상\s?자산|비트코인|연예|스타트업\s?투자\s?유치/i;

/**
 * 통과 경로 셋.
 *  A) 투자 심사·제한 + 중국
 *  B) 돈, 전략 분야, 이름만으로 국가 자본인 주체(또는 미중)
 *  C) 돈, 전략 분야, 흔한 정부·보조금 말 + 구체적 거래 표지(금액이나 이미 벌어진 거래 동사)가 있고 전망·계획 글이 아님
 */
export function isStrategicInvestmentNews(text: string): boolean {
  if (!text.trim()) return false;
  if (NOISE_RE.test(text)) return false;

  if (SCREENING_RE.test(text) && CHINA_RE.test(text)) return true;

  if (!MONEY_MOVE_RE.test(text)) return false;
  if (!STRATEGIC_SECTOR_RE.test(text)) return false;

  if (STRONG_ACTOR_RE.test(text) || US_CHINA_RE.test(text)) return true;

  if (!WEAK_ACTOR_RE.test(text)) return false;
  if (POLICY_CHATTER_RE.test(text)) return false;
  return AMOUNT_RE.test(text) || CONCRETE_DEAL_RE.test(text);
}
