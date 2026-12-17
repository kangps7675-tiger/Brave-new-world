import {
  CONFIRMED_WORD_RE,
  GROUND_HIT_RE,
  HARD_VETO_RE,
  SOFT_VETO_RE,
  hasStrikePoint,
  mentionsDroneMissileBomb,
  strikeBlob,
  type StrikeText,
} from "@/lib/liveuamap/confirmedStrike";

/**
 * 드론·미사일·유도폭탄 말고 공습·로켓·포격·폭발로 맞은 속보를 가려낸다.
 * 불꽃은 아주 좁게 받는다. 아래가 전부 맞을 때만 통과하고, 하나라도 어긋나면 불꽃이 아니다.
 *   1. 좌표가 진짜다.
 *   2. 드론·미사일·유도폭탄 낱말이 없다(있으면 `liveuaConfirmedStrike`가 이미 판정했다).
 *   3. 요격·경보·훈련·미확인·예고·주장 같은 표현이 없다(맞은 곳이 따로 적혔으면 요격 문장과 겹쳐도 넘긴다).
 *   4. 가스·공장 사고, 폭죽, 불발탄 처리, 우주 로켓, 스포츠, 기념일 같은 전투 아닌 글이 아니다.
 *   5. 실제로 맞았다는 낱말이나 «공습으로»·«shelling of»처럼 이미 벌어졌음을 말하는 틀이 있다.
 *   6. 폭발은 전투 낱말(공격·공습·포격·군·무장 세력)이 같이 있을 때만 받는다.
 */
export type StrikeBlastKind = "airstrike" | "rocket" | "shell" | "blast";

export type StrikeBlast = { kind: StrikeBlastKind };

const AIRSTRIKE_RE =
  /\b(?:air ?strikes?|air raids?|aerial (?:strikes?|bombardment|bombing)|bombing (?:raids?|run)|bombed|bombardment)\b|공습|폭격/i;

const ROCKET_RE =
  /\b(?:rockets?|mlrs|multiple rocket launchers?|katyushas?|grad rockets?)\b|로켓|다연장/i;

const SHELL_RE =
  /\b(?:shelling|shelled|artillery|howitzers?|mortar (?:fire|shells?|rounds?|attacks?|bombs?)|mortared)\b|포격|박격포|곡사포|포탄|야포/i;

const BLAST_RE = /\b(?:explosions?|blasts?|exploded|detonat(?:ed|ion))\b|폭발/i;

/** 맞았다는 낱말. 공습·포격 같은 사건 이름 뒤에서 이것이 하나라도 있으면 실제로 벌어진 일로 읽는다 */
const IMPACT_EN_RE =
  /\b(?:struck|hit|hits|slammed|landed|fell on|crashed into|killed|kills|dead|died|wounded|injured|injuring|casualties|destroyed|damaged|razed|flattened|levell?ed|pounded|hammered)\b/i;
const IMPACT_KO_RE = /타격|피격|명중|낙하|떨어|사망|숨져|숨졌|부상|사상|파괴|파손|불타|인명\s*피해/;

/** «airstrikes on Gaza»·«공습으로»처럼 이미 벌어졌음을 말하는 틀 */
const FRAME_EN_RE =
  /\b(?:air ?strikes?|aerial (?:strikes?|bombardment)|shelling|bombardment|bombing (?:raids?|run)|rocket (?:attacks?|strikes?|barrage))\b\s+(?:on|in|at|near|over|across|of|hits?|kills?|killed|struck)\b/i;
const FRAME_KO_RE = /(?:공습|폭격|포격)(?:으로|해|했|하여|해서|에서|당)|(?:공습|폭격|포격)\s*(?:사망|부상|피해)/;

/** 같이 있어야 하는 전투 낱말 (폭발·로켓에만 요구한다) */
const COMBAT_RE =
  /\b(?:attacks?|attacked|shell(?:ing|ed)|bombard(?:ment|ed)|bombing|bombed|air ?strikes?|barrage|salvo|militants?|military|troops|soldiers?|army|idf|hamas|hezbollah|houthis?|rebels?|insurgents?|front ?line|war|iron dome|intercept(?:ed|ion)?)\b|공격|공습|폭격|포격|군사|군인|러시아군|우크라이나군|이스라엘군|하마스|헤즈볼라|후티|반군|무장|전선|전쟁/i;

/** 전투가 아닌 글: 사고·처리·우주·스포츠·사이버·기념·영화 */
const NOT_WAR_RE =
  /\b(?:gas (?:leak|explosion|cylinder|station|pipeline)|boiler|fireworks?|firecrackers?|coal ?mine|mine accident|industrial accident|accidental(?:ly)?|accident|demolition|controlled (?:explosion|detonation)|bomb disposal|defused|demining|unexploded|world war|wwii|spacex|nasa|starship|falcon ?9|orbit|satellite|spaceport|cosmodrome|rocket launch|nba|nfl|mlb|nhl|playoffs?|rebounds?|touchdowns?|cyber|ransomware|hack(?:ed|ers?)?|anniversary|commemorat\w*|memorial|movie|film|video game|documentary|novel)\b|가스|보일러|폭죽|탄광|사고|철거|불발탄|우주|위성|발사체|기념|추모|주년|영화|게임|드라마|사이버/i;

/** 아직 안 일어났거나 확인이 안 된 이야기 */
const NOT_YET_RE =
  /\b(?:will|would|could|may|might|plans? to|prepares? to|ready to|set to|expected to|to (?:resume|launch|carry out)|threatens?|vows?|pledges?|warns?|considers?|claims?|claimed|purported|unverified|rumou?rs?|denies|denied)\b|예고|위협|경고|계획|검토|가능성|주장|소문|부인/i;

function bodyOnly(event: StrikeText): string {
  return strikeBlob(event, false);
}

function firstKind(text: string): StrikeBlastKind | null {
  if (AIRSTRIKE_RE.test(text)) return "airstrike";
  if (ROCKET_RE.test(text)) return "rocket";
  if (SHELL_RE.test(text)) return "shell";
  if (BLAST_RE.test(text)) return "blast";
  return null;
}

/**
 * 공습·로켓·포격·폭발이 실제로 어딘가에 떨어진 속보면 종류를, 아니면 null.
 * 드론·미사일·유도폭탄은 `liveuaConfirmedStrike`가 먼저 보고, 여기서는 다시 읽지 않는다.
 */
export function strikeBlast(event: StrikeText): StrikeBlast | null {
  if (!hasStrikePoint(event.lat, event.lng)) return null;
  // 분류 태그는 쓰지 않는다. 제목·본문에 그 낱말이 실제로 있어야 한다.
  const text = bodyOnly(event);
  if (!text.trim()) return null;
  if (mentionsDroneMissileBomb(text)) return null;

  const kind = firstKind(text);
  if (!kind) return null;

  if (NOT_WAR_RE.test(text)) return null;
  if (NOT_YET_RE.test(text) && !CONFIRMED_WORD_RE.test(text)) return null;
  if (HARD_VETO_RE.test(text) && !CONFIRMED_WORD_RE.test(text)) return null;
  if (SOFT_VETO_RE.test(text) && !GROUND_HIT_RE.test(text)) return null;

  const impact = IMPACT_EN_RE.test(text) || IMPACT_KO_RE.test(text);
  const frame = FRAME_EN_RE.test(text) || FRAME_KO_RE.test(text);

  if (kind === "airstrike" || kind === "shell") {
    if (!impact && !frame) return null;
  } else if (kind === "rocket") {
    // 로켓은 발사만으로 부족하다. 맞았다는 낱말이나 «rocket attack on» 같은 틀이 있어야 한다
    if (!impact && !frame) return null;
    if (!COMBAT_RE.test(text)) return null;
  } else {
    // 폭발은 그 자체가 사건이라 맞았다는 낱말은 안 요구하지만, 전투 낱말이 같이 없으면 사고일 수 있다
    if (!COMBAT_RE.test(text)) return null;
  }
  return { kind };
}
