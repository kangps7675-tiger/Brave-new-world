import { classifyConflictFlash, FLASH_ROUTINE_SHELLING_RE } from "@/lib/news/breakingFlash";
import { FLASH_SOFT_EXCLUDE_RE } from "@/lib/news/breakingFlashNarrative";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";

/**
 * 위쪽 가운데 경보를 띄울 만한 속보인가.
 *
 * 새 속보가 들어올 때마다 화면 테두리가 타오르고 배너가 서면 정작 큰 일이 묻힌다.
 * 그래서 속보마다 심각도를 매기고, 가장 큰 것만 위쪽 가운데로 올린다.
 *   3  요란하게 띄운다: 핵 실험·경보, 실제로 벌어진 타격·침공·학살, 봉쇄·통항 중단,
 *      쿠데타·계엄·테러, 북한 탄도미사일 시험발사, 확인된 큰 타격
 *   2  눈에 띄지만 경보까지는 아니다: 사이버·해저케이블, 소요, 신무기 시험, 안보 재편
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

export function bannerSeverity(item: SeverityInput): BannerSeverity {
  const blob = `${item.title} ${item.text ?? ""}`.trim();
  if (!blob) return 0;
  if (FLASH_SOFT_EXCLUDE_RE.test(blob) || isSportsOrEntertainmentText(blob)) return 0;
  if (FLASH_ROUTINE_SHELLING_RE.test(blob)) return 0;

  // 제목에 «경고·위협·가능성»이 있으면 실제로 벌어진 일이 아니다. 본문 한 줄 때문에 놓치지 않도록 제목만 본다.
  const hypothetical = NOT_YET_RE.test(item.title);

  if (item.category === "strike" && !hypothetical) return 3;

  const { eventClass, polarity } = classifyConflictFlash(blob);

  if (!hypothetical) {
    if (NUCLEAR_ALARM_RE.test(blob)) return 3;
    if (DPRK_BALLISTIC_RE.test(blob) && /ballistic|icbm|탄도|발사|launch/i.test(blob)) return 3;
    if (COUP_TERROR_RE.test(blob)) return 3;
    // 타격은 제목이 말해야 한다. 본문 어딘가의 «hit»·«killed» 한 낱말로는 경보를 세우지 않는다.
    if (classifyConflictFlash(item.title).eventClass === "kinetic" && KINETIC_EVENT_RE.test(item.title)) return 3;
    if (BLOCKADE_ALARM_RE.test(blob) && polarity !== "ease") return 3;
    if (eventClass === "blockade" && polarity !== "ease") return 3;
  }

  switch (eventClass) {
    case "hybrid":
    case "civil_unrest":
    case "security_threat":
    case "weapons":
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
