import { CONFLICT_THEATER_META, CONFLICT_THEATER_ORDER } from "@/lib/conflictEvents/theaterMeta";
import type { ConflictEventCategory, ConflictTheater } from "@/lib/conflictEvents/types";

export type CategoryHit = {
  category: ConflictEventCategory;
  keywords: string[];
};

/**
 * 군사·분쟁 맥락의 최소 신호 — 아래 일반어 가드가 뜻을 좁힐 때만 쓴다.
 * (2026-12-29 상-7) 'drone'·'explosion'·'airspace' 같은 일반어 하나로
 * 항공산업·산업재해·배달 드론 기사를 '미사일·교전·월선' 이벤트로 만들지 않는다.
 */
const MILITARY_CONTEXT_RE = new RegExp(
  [
    "\\b(?:military|army|navy|air\\s?force|armed\\s+forces|troops?|soldiers?|marines?|warships?|fighter\\s+jets?|warplanes?|bombers?|artillery|air\\s+defen[cs]e|defen[cs]e\\s+(?:ministry|forces|system|official)|ministry\\s+of\\s+defen[cs]e|idf|pla|nato|kremlin|pentagon|houthis?|hezbollah|hamas|militia|militants?|rebels?|insurgents?|paramilitary|national\\s+guard|border\\s+guard|irgc|wagner|airstrikes?|air\\s+strikes?|shelling|shelled|bombard\\w*|bombing|invasion|incursion|offensive|air\\s+raid|air-raid|sirens?|intercept\\w*|uavs?|kamikaze|shahed|warheads?|weapons?|munitions?|ammunition|airbases?|air\\s+bases?|combat\\s+(?:aircraft|troops|drones?|zone|operation)|combatants?|frontline|front\\s+line|battlefield|ceasefire|occupation|occupies|occupied)\\b",
    "군사|군대|군인|군용|군함|군부|군경|병력|병사|장병|무기|포격|공습|폭격|전투기|함정|국방부|합참|방공|반군|민병대|무장|북한군|중국군|러시아군|우크라이나군|이스라엘군|정부군|연합군|격추|요격|포탄|전선|점령|탈환|교전|인민군|미군|국군",
  ].join("|"),
  "i",
);

/** 미사일·로켓의 '주제어'(프로그램·방어체계·예산)만으로는 타격 이벤트가 아니다 */
const WEAPON_TOPIC_RE =
  /\b(?:missiles?|rockets?|icbm|atacms|ballistic\s+missiles?|cruise\s+missiles?)\s+(?:programs?|defen[cs]e|shields?|budgets?|capabilit(?:y|ies)|technology|stockpiles?|arsenals?|talks?|negotiations?|treaty|deals?)\b|미사일\s*(?:방어|프로그램|개발\s*계획|예산)/gi;

/** 우주발사 문맥 — 'rocket'이 군사 로켓이 아니다 */
const SPACE_CONTEXT_RE =
  /\b(?:spacex|nasa|space\s+launch|launch\s+vehicle|satellite|orbital|space\s+station|rocket\s+lab|arianespace|starship)\b|우주|발사체|위성|나로호|누리호/i;

/** 민간 항공 문맥 — 'airspace'가 군사 침범이 아니다 */
const AVIATION_CONTEXT_RE =
  /\b(?:airlines?|aviation|passengers?|flights?|airports?|airways?|turbulence|air\s+traffic|flight\s+(?:path|paths|route|routes|tracking)|cabin|travel\s+advisory)\b|항공사|항공편|여객기|운항|항로/i;

/** 민간·산업 폭발 문맥 — 'explosion'이 군사 타격이 아니다 */
const CIVIL_BLAST_RE =
  /\b(?:gas|petrol|fuel\s+leak|lpg|pipeline|factory|steel\s+(?:plant|mill)|chemical\s+plant|power\s+plant|refinery|warehouse|fireworks?|battery|cooker|heater|boiler|restaurant|cafe|coal\s+mine|mine\s+accident|building\s+collapse|industrial\s+(?:accident|blast))\b|가스|파이프라인|공장|제철소|화학\s*공장|정유|창고|불꽃놀이|배터리|전기차|보일러|산업\s*재해/i;

/** 민간 드론 문맥 (배달·쇼·촬영·농업) */
const CIVIL_DRONE_RE =
  /\b(?:delivery\s+drones?|drones?\s+(?:delivery|show|light\s+show|race|racing|photography|videography|survey|inspection|spraying|agricultur\w*)|commercial\s+drones?|cargo\s+drones?|medical\s+drones?|hobby\s+drones?|amazon\s+drone)\b|택배\s*드론|배달\s*드론|드론\s*(?:쇼|축제|공연|촬영|항공\s*촬영|배송)/i;

/** 시위·범죄·스포츠·무역 문맥의 'clash/충돌' — 군사 교전이 아니다 */
const CIVIL_CLASH_RE =
  /\b(?:protest(?:s|ers?|ing)?|police\s+clash|clash(?:es)?\s+(?:with|between)\s+(?:police|protesters|fans|supporters|students|demonstrators)|demonstrat\w*|rally|football|soccer|hooligans?|traffic|vehicle|car\s+crash|bus|truck|train|nightclub|gang|wrestl\w*|boxing|mma|ufc|e-?sports?|video\s+game|combat\s+(?:sports?|games?|athlet\w*|fighter|veteran\w*|league)|trade\s+war|diplomatic\s+clash|court|legal\s+clash)\b|시위|집회|경찰|축구|야구|농구|차량|버스|트럭|열차|교통사고|게임|무역|관세|법정|격투/i;

type CategoryRule = {
  category: ConflictEventCategory;
  re: RegExp;
  token: string;
  /** 민간·산업 문맥이 함께 보이면 이 규칙은 무시 (군사 맥락이 있을 때만 예외) */
  civilRe?: RegExp;
  /** 주제어(무기 프로그램·방어체계)를 지우고 본다 */
  stripTopic?: boolean;
  /** 이 문맥 신호가 함께 맞아야 통과한다 */
  contextRe?: RegExp;
};

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: "airstrike",
    re: /\bairstrikes?\b|\bair\s*strikes?\b|\bbombing\b|\bbombardment\b|공습|폭격/i,
    token: "airstrike",
  },
  {
    category: "missile",
    re: /\bmissiles?\b|\bballistic\b|\bcruise\s*missile\b|\bicbm\b|\batacms\b|미사일|탄도/i,
    token: "missile",
    stripTopic: true,
  },
  {
    category: "missile",
    re: /\brockets?\b|로켓/i,
    token: "rocket",
    stripTopic: true,
    civilRe: SPACE_CONTEXT_RE,
  },
  {
    category: "drone",
    re: /\bdrones?\b|\buavs?\b|\bshahed\b|\bkamikaze\b|무인기|드론/i,
    token: "drone",
    civilRe: CIVIL_DRONE_RE,
  },
  {
    category: "explosion",
    re: /\bexplosions?\b|\bblasts?\b|폭발/i,
    token: "explosion",
    civilRe: CIVIL_BLAST_RE,
  },
  {
    category: "incursion",
    re: /\bincursion\b|\badiz\b|월선/i,
    token: "incursion",
  },
  {
    category: "incursion",
    re: /\bairspace\b|영공/i,
    token: "airspace",
    civilRe: AVIATION_CONTEXT_RE,
    contextRe:
      /\b(?:violat\w*|breach\w*|intru\w*|incursion|scramble\w*|drone|missile|jets?|warplanes?|fighter|pla|military|army|navy|defen[cs]e|air\s+raid|siren)\b|위반|침범|드론|미사일|전투기|군용/i,
  },
  {
    category: "incursion",
    re: /\bcrossing\b/i,
    token: "crossing",
    contextRe:
      /\b(?:military|troops?|soldiers?|forces|armed|warships?|naval|aircraft|fighter\s+jets?|warplanes?|dmz|adiz|median\s+line|border\s+(?:incursion|violation|breach))\b|군|무장|전투기|함정/i,
  },
  {
    category: "incursion",
    re: /침범/,
    token: "incursion",
    contextRe: /영공|월선|군|드론|미사일|전투기|군용기|함정|군함|NLL|MDL|국경|접경|감시/i,
  },
  {
    category: "clash",
    re: /\bfirefight\b|\bshelling\b|포격|격전/i,
    token: "shelling",
  },
  {
    category: "clash",
    re: /\bclash(?:es)?\b|\bcombat\b|교전|충돌/i,
    token: "clash",
    civilRe: CIVIL_CLASH_RE,
  },
];

const PRIORITY: ConflictEventCategory[] = [
  "missile",
  "airstrike",
  "drone",
  "explosion",
  "incursion",
  "clash",
];

export function matchConflictCategory(text: string): CategoryHit | null {
  const hits: CategoryHit["keywords"] = [];
  const cats = new Set<ConflictEventCategory>();
  const military = MILITARY_CONTEXT_RE.test(text);
  for (const rule of CATEGORY_RULES) {
    const hay = rule.stripTopic ? text.replace(WEAPON_TOPIC_RE, " ") : text;
    if (!rule.re.test(hay)) continue;
    // 민간·산업·우주 문맥뿐이면 군사 사건이 아니다 (군사 맥락이 함께 있을 때만 통과)
    if (rule.civilRe && !military && rule.civilRe.test(text)) continue;
    if (rule.contextRe && !rule.contextRe.test(text)) continue;
    cats.add(rule.category);
    if (!hits.includes(rule.token)) hits.push(rule.token);
  }
  if (cats.size === 0) return null;
  const category =
    PRIORITY.find((c) => cats.has(c)) ?? Array.from(cats)[0] ?? "clash";
  return { category, keywords: hits };
}

export const CONFLICT_CATEGORY_LABEL: Record<
  ConflictEventCategory | "unknown",
  { ko: string; en: string }
> = {
  airstrike: { ko: "공습", en: "Airstrike" },
  missile: { ko: "미사일", en: "Missile" },
  drone: { ko: "드론", en: "Drone" },
  clash: { ko: "교전", en: "Clash" },
  explosion: { ko: "폭발", en: "Explosion" },
  incursion: { ko: "월선", en: "Incursion" },
  unknown: { ko: "미분류", en: "Unknown" },
};

export const CONFLICT_THEATER_LABEL: Record<ConflictTheater, { ko: string; en: string }> =
  Object.fromEntries(
    CONFLICT_THEATER_ORDER.map((id) => [
      id,
      { ko: CONFLICT_THEATER_META[id].ko, en: CONFLICT_THEATER_META[id].en },
    ]),
  ) as Record<ConflictTheater, { ko: string; en: string }>;
