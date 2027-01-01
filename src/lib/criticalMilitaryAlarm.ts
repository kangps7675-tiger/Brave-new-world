/**
 * 초긴급 지정학 속보 판정 — 4초 모스 «FLASH»와 함께 군용 비상경보를 울릴 Flash인가.
 *
 * 일반 지정학 Flash(`geo`)는 4초 모스 전보음만 울린다. 군용 비상경보
 * (`/sounds/military-alarm.mp3`)는 아래 셋 중 하나를 넘는 «초긴급 지정학 속보»에만,
 * 전역 30분에 한 번(`lib/militaryAlarmCooldown`) 겹쳐 울린다.
 *
 *   1. 직접 군사 타격·공습·전선 도시 함락·핵/방사능/영공 폐쇄급
 *      — 기존 분류 규칙(`isCityFallText`·`isKineticEventText`·`classifyConflictFlash`·
 *        소음·루머·일상 포격 필터)을 그대로 쓰고, 훈련·발언·비난·협상·전망·체포 기사는 뺀다.
 *   2. 복수 출처·수렴 경보 — 전선 수렴 레이더가 같은 권역에서 3개 이상 독립 축을 동시에 감지
 *      (`theaterConvergence.axisCount >= 3`).
 *   3. 예측시장·핵심 자산 급변 동반 — 짝을 이룬 예측 마켓의 24시간 변동(`market.change`)이나
 *      실물 자산 등락률(`marketSurge.changePercent`)이 큰 폭일 때.
 *
 * FlashAlert에 실제로 실려 오는 값만 본다 — 없는 등급·점수 필드를 지어내지 않는다.
 * 순수 함수라 저장소·오디오를 건드리지 않는다(테스트에서 그대로 부른다).
 */

import type { FlashAlert } from "@/lib/flashAlert";
import { isKineticEventText } from "@/lib/bannerSeverity";
import { isCityFallText } from "@/lib/cityFallFlash";
import { classifyConflictFlash, FLASH_ROUTINE_SHELLING_RE } from "@/lib/news/breakingFlash";
import { FLASH_SOFT_EXCLUDE_RE } from "@/lib/news/breakingFlashNarrative";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";

/** 예측 마켓 24시간 변동(확률 비율)이 이 이상이면 «급변 동반» — 0.10 = 10%p */
export const CRITICAL_PREDICTION_MARKET_CHANGE = 0.1;

/** 실물 자산 등락률 문턱(%) — 기존 실물시장 급변 기준(±2%)과 같은 값 */
export const CRITICAL_ASSET_SURGE_PCT = 2.0;

/** 초긴급 판정에 필요한 FlashAlert의 실제 필드만 */
export type CriticalMilitaryAlarmInput = Pick<
  FlashAlert,
  | "kind"
  | "title"
  | "text"
  | "category"
  | "theaterConvergence"
  | "market"
  | "marketSurge"
  | "physicalAnomaly"
>;

/** 아직 벌어지지 않았거나 가정·전망인 제목 — 실제 사건이 아니다 */
const NOT_YET_TITLE_RE = new RegExp(
  [
    String.raw`\b(?:will|would|could|may|might|plans? to|planning to|prepares? to|preparing to|set to|expected to)\b`,
    String.raw`\b(?:threat(?:en)?s?|threatening|vows?|warns?|warning|fears?|feared|possible|possibly|alleged|allegedly)\b`,
    String.raw`\b(?:unconfirmed|rumou?rs?|analysis|explainer|what\s?if|risks?|risk of|preview|outlook|speculat\w*|ahead of)\b`,
    String.raw`예고|위협|경고|우려|가능성|추정|미확인|분석|전망|예상|앞두고|할\s?것으로|할\s?예정`,
  ].join("|"),
  "i",
);

/** 발언·비난·체포·수사 기사 — 실제 타격이 벌어졌다는 보도가 아니다 */
const SPEECH_OR_ARRESTS_RE = new RegExp(
  [
    String.raw`\b(?:accus(?:e|es|ed|ing)|blam(?:e|es|ed|ing)|condemn\w*|denounc\w*|criticiz\w*|slams?(?:med|ming)?)\b`,
    String.raw`\b(?:remarks?|comments?|speech|urges?|appeals?|protests?)\b`,
    String.raw`\b(?:arrest(?:s|ed|ing)?|detain(?:s|ed|ing)?|charges?|charged|convict\w*|sentenc\w*|indict\w*|extradit\w*|trial|prosecut\w*)\b`,
    String.raw`비난|규탄|성명|발언|촉구|항의|체포|구속|기소|검거|송치|재판|선고|유죄|수사|법정`,
  ].join("|"),
  "i",
);

/** 협상·회담 기사 — 핵이라는 낱말이 있어도 회담 소식은 초긴급이 아니다 */
const NEGOTIATION_TITLE_RE = new RegExp(
  [
    String.raw`\b(?:talks?|negotiat\w*|summit|deal|truce|ceasefire|meeting|discuss\w*|conference|dialogue)\b`,
    String.raw`협상|회담|정상회담|합의|휴전|대화|논의`,
  ].join("|"),
  "i",
);

/** 훈련·연습 — 공습·미사일이라는 낱말이 있어도 실제 타격이 아니다 */
const EXERCISE_TITLE_RE = new RegExp(
  [
    String.raw`\b(?:drills?|exercises?|war\s?games?|wargames?|live[-\s]?fire|maneuvers?|manoeuvres?|training|simulat\w*|rehears\w*)\b`,
    String.raw`훈련|연습|실사격|모의|합동\s?훈련|기동\s?훈련`,
  ].join("|"),
  "i",
);

/** 핵·방사능 — 실험·경보·타격·원전 피격·방사능 유출. «핵 위협·우려» 같은 전망은 뺀다 */
const CRITICAL_NUCLEAR_RE = new RegExp(
  [
    String.raw`\bnuclear\s?(?:test|tests|testing|alert|alerts|strike|strikes|attack|attacks|detonation|explosion|blast)\b`,
    String.raw`\b(?:tactical\s+nuke|nuke\s+use|nuclear\s+weapons?\s+(?:use|used)|use\s+(?:of\s+)?(?:tactical\s+)?nuclear)\b`,
    String.raw`\bicbm\b.{0,24}\b(?:launch\w*|fired|test\w*)`,
    String.raw`\bdefcon\b`,
    String.raw`\bnuclear\s?(?:power\s?)?(?:plant|reactor|facility)\b.{0,40}\b(?:struck|hit|attacked|shelled|damaged|fire|explosion|exploded|meltdown|drone|missile|airstrike)\b`,
    String.raw`\b(?:radiation|radioactive)\s+(?:leak|release|emergency)\b`,
    String.raw`\bdirty\s+bomb\b|\bradiological\s+(?:attack|device|dispersal)\b`,
    String.raw`핵\s?(?:실험|시험|경보|공격|타격|폭발|사용)`,
    String.raw`ICBM.{0,12}발사|DEFCON`,
    String.raw`(?:원전|원자력\s?발전소|핵\s?시설).{0,15}(?:타격|피격|공격|폭발|폭격|화재|공습|피폭)`,
    String.raw`방사능\s?(?:유출|누출)|방사선\s?(?:유출|누출)|더티\s?밤`,
  ].join("|"),
  "i",
);

/** 영공 폐쇄·비행금지구역 */
const AIRSPACE_CLOSURE_RE = new RegExp(
  [
    String.raw`\bairspace\b.{0,30}\b(?:closed|closure|shut|suspended|banned|ban|restricted|no[-\s]?fly)\b`,
    String.raw`\b(?:close[sd]?|closure|shut(?:s|ting)?|suspend(?:s|ed)?|ban(?:s|ned)?|restrict(?:s|ed)?)\s+(?:its\s+|the\s+|all\s+|their\s+)?airspace\b`,
    String.raw`\bno[-\s]?fly\s+zone\b`,
    String.raw`영공\s?(?:폐쇄|봉쇄|통제|사용\s?금지|닫)|비행\s?금지\s?구역`,
  ].join("|"),
  "i",
);

/** 해협 봉쇄·통항 중단 — 영공 폐쇄급 */
const BLOCKADE_CLOSURE_RE = new RegExp(
  [
    String.raw`\b(?:blockade|strait\s?(?:closed|closure|shut)|closed\s+(?:the\s+)?strait)\b`,
    String.raw`\b(?:close[sd]?|shut(?:s|ting)?|block(?:s|ed|ing)?)\s+(?:the\s+)?(?:strait|hormuz|malacca|bab\s?el[-\s]?mandeb|suez)\b`,
    String.raw`\b(?:shipping|transit|maritime\s+traffic)\s+(?:halted|suspended)\b`,
    String.raw`봉쇄|해협\s?폐쇄|통항\s?(?:중단|금지)|항행\s?중단`,
  ].join("|"),
  "i",
);

/** 폐쇄가 풀렸다는 제목 — 초긴급이 아니다 */
const RELIEF_TITLE_RE =
  /\b(?:reopen\w*|resum\w*|lift(?:s|ed|ing)?|eases?|eased|ends?\s+(?:the\s+)?(?:closure|ban|blockade))\b|재개|해제|복구|재허용|풀려/i;

/** 직접 타격·공습 표현 — `isKineticEventText` 문맥과 함께 볼 때만 쓴다 */
const DIRECT_STRIKE_RE = new RegExp(
  [
    // 영어 — 공습·미사일·드론·폭격·포격
    String.raw`\b(?:air[\s-]?strikes?|airstrikes?|air\s?raids?|precision[\s-]?strikes?|surgical[\s-]?strikes?)\b`,
    String.raw`\b(?:missile\s?(?:strikes?|attacks?|barrage)|drone\s?(?:strikes?|attacks?)|rocket\s?(?:attacks?|strikes?|fire))\b`,
    String.raw`\b(?:mortar\s?(?:attacks?|fire|shells?|strikes?)|artillery\s?(?:strikes?|shelling|fire|attacks?|barrage)|bombard\w*|bombed|bombings?|shelled|shelling)\b`,
    String.raw`\b(?:missiles?|rockets?|drones?|bombs?|shells?|warplanes?|jets?)\s+(?:hit|hits|struck|slammed|destroyed|damaged|targeted)\b`,
    String.raw`\b(?:hit|hits|struck|strikes?|attacks?|shells?|bombs?)\b[^.]{0,30}\bwith\s+(?:airstrikes?|missiles?|drones?|glide\s?bombs?|bombs?|rockets?|shells?|artillery)\b`,
    String.raw`\b(?:hit|hits|struck|slammed)\s+by\s+(?:a\s+|an\s+|the\s+)?(?:missile|rocket|drone|bomb|shell|airstrike|air\s?strike|strike|artillery|warplane|jet|fighter\s?jet)\b`,
    // «strikes/struck/targeted» 맨낱말은 두지 않는다 — 무역·정치·경제 「타격」 기사가 초긴급이 된다.
    // 한국어 — 공습·폭격·포격·타격·피격·피폭
    String.raw`공습|폭격(?!기)|포격|정밀\s?타격|타격|피격|피폭|폭탄\s?투하|폭탄\s?세례`,
    String.raw`로켓\s?(?:공격|포격)|미사일\s?(?:공격|타격|피격|포격)|드론\s?(?:공격|타격|피격)`,
    String.raw`(?:미사일|드론|포탄|폭탄|로켓|전투기|항공기)(?:이|가|의)?\s?(?:맞|직격|명중)`,
  ].join("|"),
  "i",
);

/** «경제적 타격»처럼 무력 충돌이 아닌 한국어 표현을 지운 제목 */
function stripNonKineticKorean(text: string): string {
  return text.replace(/경제적\s?타격|외교적\s?타격|정치적\s?타격|이미지\s?타격|치명타/g, " ");
}

function isCriticalStrikeEvent(alert: CriticalMilitaryAlarmInput): boolean {
  // 물리 신호 — 핵실험장·핵시설 반경의 천발 지진만 초긴급이다. GPS 재밍·열점·전력망·BGP 등은 모스만
  if (alert.physicalAnomaly) {
    return alert.physicalAnomaly.kind === "nuclear-site-seismic";
  }

  const title = (alert.title ?? "").replace(/\s+/g, " ").trim();
  if (!title) return false;
  const titleText = stripNonKineticKorean(title);
  const blob = `${titleText} ${(alert.text ?? "").replace(/\s+/g, " ")}`.trim();

  // 소음·루머·일상 포격은 초긴급이 아니다
  if (isRumorTabloidNoise({ title })) return false;
  if (FLASH_SOFT_EXCLUDE_RE.test(blob) || isSportsOrEntertainmentText(blob)) return false;
  if (FLASH_ROUTINE_SHELLING_RE.test(blob)) return false;

  // 훈련·발언·비난·협상·체포 기사 — 낱말이 겹쳐도 초긴급에서 뺀다
  if (EXERCISE_TITLE_RE.test(title)) return false;
  if (SPEECH_OR_ARRESTS_RE.test(title)) return false;
  if (NEGOTIATION_TITLE_RE.test(title)) return false;

  // 핵·방사능 — 실험·경보·원전 피격·방사능 유출
  // «예고·전망» 검사를 먼저 한다 — «North Korea's nuclear threat grows»·«이란 핵 위협 고조»는 사건이 아니다.
  if (NOT_YET_TITLE_RE.test(title)) return false;
  if (CRITICAL_NUCLEAR_RE.test(title)) return true;

  // 전선 도시 함락·장악 — 기존 규칙 그대로
  if (isCityFallText(title, blob)) return true;

  // 영공 폐쇄·비행금지구역 / 해협 봉쇄·통항 중단
  const relieving = RELIEF_TITLE_RE.test(title);
  if (!relieving && AIRSPACE_CLOSURE_RE.test(blob)) return true;
  if (!relieving && BLOCKADE_CLOSURE_RE.test(blob)) {
    const { polarity } = classifyConflictFlash(blob);
    if (polarity !== "ease") return true;
  }

  // 직접 타격·공습 — 기존 키네틱 문맥 판별을 통과한 제목만
  if (alert.category === "strike" && isKineticEventText(titleText)) return true;
  if (isKineticEventText(titleText) && DIRECT_STRIKE_RE.test(titleText)) return true;

  // 공식·교차확인된 탄도미사일·ICBM 발사
  if (alert.category === "ballistic_icbm") return true;

  return false;
}

/**
 * 이 FlashAlert가 초긴급 지정학 속보인가 — 모스 «FLASH»와 군용 비상경보를 함께 울릴지 판단한다.
 * 지정학 속보(`kind: "breaking"`)에만 참이다. 다른 갈래(급등·급락·장 세션·조건 경보)는 각자의 소리를 쓴다.
 */
export function isCriticalMilitaryAlarmAlert(
  alert: CriticalMilitaryAlarmInput | null | undefined,
): boolean {
  if (!alert) return false;
  if (alert.kind !== "breaking") return false;

  // 복수 출처·수렴 경보 — 같은 권역에서 3개 이상 독립 축이 동시에 활성
  const convergence = alert.theaterConvergence;
  if (convergence && Number.isFinite(convergence.axisCount) && convergence.axisCount >= 3) {
    return true;
  }

  // 예측시장 급변 동반 — 짝을 이룬 마켓의 24시간 확률 변동
  const marketChange = alert.market?.change;
  if (
    typeof marketChange === "number" &&
    Number.isFinite(marketChange) &&
    Math.abs(marketChange) >= CRITICAL_PREDICTION_MARKET_CHANGE
  ) {
    return true;
  }

  // 핵심 자산 급변 동반 — 시세 등락률
  const assetChange = alert.marketSurge?.changePercent;
  if (
    typeof assetChange === "number" &&
    Number.isFinite(assetChange) &&
    Math.abs(assetChange) >= CRITICAL_ASSET_SURGE_PCT
  ) {
    return true;
  }

  return isCriticalStrikeEvent(alert);
}
