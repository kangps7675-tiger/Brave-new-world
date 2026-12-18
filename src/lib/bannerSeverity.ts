import { classifyConflictFlash, FLASH_ROUTINE_SHELLING_RE, isWeaponsFlashText } from "@/lib/news/breakingFlash";
import { FLASH_SOFT_EXCLUDE_RE } from "@/lib/news/breakingFlashNarrative";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";
import { isStrategicInvestmentFlash } from "@/lib/strategicInvestmentFlash";

/**
 * 위쪽 가운데 경보를 띄울 만한 속보인가.
 *
 * 새 속보가 들어올 때마다 화면 테두리가 타오르고 배너가 서면 정작 큰 일이 묻힌다.
 * 그래서 속보마다 심각도를 매기고, 가장 큰 것만 위쪽 가운데로 올린다.
 *   3  요란하게 띄운다: 핵 실험·경보, 실제로 벌어진 타격·침공·학살, 봉쇄·통항 중단,
 *      쿠데타·계엄·테러, 북한 탄도미사일 시험발사, 신무기(시험·실전배치·첫 사용·개발 발표),
 *      군사교리·핵 사용 원칙 변경, 거시경제 큰 속보(금리 결정, 긴급 인하·인상, 디폴트·뱅크런, 증시 급락 정지), 확인된 큰 타격,
 *      국책·전략 인프라 대형 투자(반도체·AI 데이터센터·국부펀드·원전/전력망 계약 — 금색 배너, `lib/strategicInvestmentFlash`)
 *   2  눈에 띄지만 경보까지는 아니다: 사이버·해저케이블, 소요
 *   1  그 밖의 정세(외교·훈련·선거·배치)
 *   0  띄우지 않는다: 스포츠·연예·사설, 일상 포격·미확인 보도
 * 3보다 낮은 속보는 아래 한 줄 알림에만 남는다.
 */
export type BannerSeverity = 0 | 1 | 2 | 3;

/** 이 값 이상일 때만 위쪽 가운데 경보를 세운다 */
export const BANNER_ALERT_MIN_SEVERITY: BannerSeverity = 3;

export type SeverityInput = {
  title: string;
  text?: string | null;
  category?: string | null;
};

/** 아직 안 일어났거나 가정인 말 — 이런 문장은 실제 타격으로 읽지 않는다 */
const NOT_YET_RE =
  /\b(?:will|would|could|may|might|plans? to|prepares? to|threatens?|vows?|warns?|fears?|feared|possible|alleged|unconfirmed|rumou?rs?|analysis|explainer|what\s?if)\b|예고|위협|경고|우려|가능성|추정|미확인|분석|전망/i;

/** 핵: 실험·경보·타격만. «이란 핵 협상»은 핵 낱말이 있어도 경보가 아니다 */
const NUCLEAR_ALARM_RE =
  /\bnuclear\s?(?:test|alert|strike|attack|detonation|explosion|missile\s?launch)|\bicbm\b.{0,24}\b(?:launch\w*|fired|test\w*)|\bdefcon\b|\bnuclear\s?(?:power\s?)?plant\b.{0,30}\b(?:struck|hit|attacked|shelled|fire|drone)|핵\s?(?:실험|경보|공격|타격)|ICBM.{0,12}발사|원전.{0,10}(?:타격|피격|공격)/i;

/** 실제로 벌어진 전투를 말하는 낱말 */
const KINETIC_EVENT_RE =
  /\b(?:air\s?strikes?|airstrikes?|missile\s?(?:strikes?|attacks?)|drone\s?(?:strikes?|attacks?)|rocket\s?attacks?|bombard\w*|shelling|invaded|invasion|massacre|genocide|explosions?|killed|dead|casualt\w*|assassinat\w*)\b|\b(?:missiles?|rockets?|drones?|bombs?|shells?|strikes?)\s+(?:hit|hits|struck|slammed)\b|공습|폭격|포격|침공|학살|암살|사망|사상|타격|피격|폭발|미사일\s?공격|드론\s?공격/i;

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

export function bannerSeverity(item: SeverityInput): BannerSeverity {
  const blob = `${item.title} ${item.text ?? ""}`.trim();
  if (!blob) return 0;
  if (FLASH_SOFT_EXCLUDE_RE.test(blob) || isSportsOrEntertainmentText(blob)) return 0;
  if (FLASH_ROUTINE_SHELLING_RE.test(blob)) return 0;

  // 국책·전략 인프라 대형 투자 — 승인·체결·착공·보조금처럼 이미 확정된 수주·투자만 경보로 올린다.
  // 루머·검토 단계와 주가 반응 기사는 판별기가 먼저 걸러 낸다. «예고·전망» 낱말 검사보다 먼저 본다.
  if (isStrategicInvestmentFlash(item.title, item.text)) return 3;

  // 제목에 «경고·위협·가능성»이 있으면 실제로 벌어진 일이 아니다. 본문 한 줄 때문에 놓치지 않도록 제목만 본다.
  const hypothetical = NOT_YET_RE.test(item.title);

  if (item.category === "strike" && !hypothetical) return 3;

  // 거시경제 큰 속보: 금리 결정·긴급 조치·디폴트·뱅크런·증시 거래 정지. «경고»가 결과 뒤에 붙는 제목이 많아
  // 위의 hypothetical 검사를 거치지 않고 자체 미래형 검사(isMajorMacroTitle)만 쓴다.
  if (isMajorMacroTitle(item.title)) return 3;

  const { eventClass, polarity } = classifyConflictFlash(blob);

  if (!hypothetical) {
    if (NUCLEAR_ALARM_RE.test(blob)) return 3;
    if (DPRK_BALLISTIC_RE.test(blob) && /ballistic|icbm|탄도|발사|launch/i.test(blob)) return 3;
    if (COUP_TERROR_RE.test(blob)) return 3;
    // 타격은 제목이 말해야 한다. 본문 어딘가의 «hit»·«killed» 한 낱말로는 경보를 세우지 않는다.
    if (classifyConflictFlash(item.title).eventClass === "kinetic" && KINETIC_EVENT_RE.test(item.title)) return 3;
    // 군사교리·핵 사용 원칙이 바뀐 속보: 교리 낱말과 바꿨다는 동사가 제목에 같이 있어야 한다
    if (DOCTRINE_NOUN_RE.test(item.title) && DOCTRINE_CHANGE_RE.test(item.title)) return 3;
    // 신무기: 시험발사·실전배치·전장 첫 사용·개발 발표 (`isWeaponsFlashText`). «극초음속»이 핵 분류에 먼저 걸리므로 분류가 아니라 제목으로 본다
    if (eventClass === "weapons" || isWeaponsFlashText(item.title)) return 3;
    if (BLOCKADE_ALARM_RE.test(blob) && polarity !== "ease") return 3;
    if (eventClass === "blockade" && polarity !== "ease") return 3;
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
