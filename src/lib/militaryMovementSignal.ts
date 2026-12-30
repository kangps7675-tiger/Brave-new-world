/**
 * 군사동향 시그널 분류기 — 속보(제목·요약)를 결정론적 규칙으로만 가른다.
 *
 * 목적(2026-12-25 지시): 「군사동향」 탭에서 **군사 이동·전개·훈련·순찰·통과·발사·지휘부 개편** 위주로
 * 보여 준다. 국내 정치·시장·스포츠 같은 잡음은 거른다.
 *
 * 원칙
 *  - LLM·확률 추론 0. 낱말 규칙만 쓴다.
 *  - 「군」 같은 한 글자 토큰은 다른 낱말에 흔히 들어가므로 쓰지 않는다.
 *    군사 주체(부대·군종·미사일·함정·항모·국방부 등)와 움직임 낱말이 **둘 다** 있어야 통과한다.
 *  - 예측·판단 문구는 만들지 않는다. `kind`는 표시용 분류일 뿐이다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

export type MilitaryMovementKind =
  | "exercise"
  | "naval"
  | "air"
  | "missile"
  | "deployment"
  | "readiness"
  | "command";

export type MilitaryMovementSignal = {
  isMilitaryMovement: boolean;
  kind: MilitaryMovementKind | null;
  /** 근거가 된 낱말(디버그·검사용, 최대 4개) */
  matched: string[];
};

export const MILITARY_MOVEMENT_KIND_LABEL: Record<MilitaryMovementKind, { ko: string; en: string }> = {
  exercise: { ko: "훈련·사격", en: "Exercise / firing" },
  naval: { ko: "함정·함대", en: "Naval" },
  air: { ko: "군용기", en: "Aircraft" },
  missile: { ko: "미사일·발사", en: "Missile / launch" },
  deployment: { ko: "전개·파병·철수", en: "Deployment / withdrawal" },
  readiness: { ko: "경계·동원", en: "Readiness / mobilisation" },
  command: { ko: "지휘부·인사", en: "Command change" },
};

/** 군사 주체 — 이게 있어야 군사동향으로 본다 */
const MILITARY_ACTOR =
  /\b(?:military|forces?|troops?|soldiers?|army|navy|naval|air ?force|air ?base|marines?|paratroopers?|warships?|warship|destroyer|frigate|corvette|carrier(?: strike group| group)?|aircraft carrier|submarines?|nuclear submarine|ssbn|ssn|bombers?|fighter jets?|fighter aircraft|warplanes?|(?:military|combat|fighter|bomber|transport|reconnaissance|naval|navy|air ?force|attack|strike|patrol|stealth|unmanned|tanker|carrier[- ]based)\s+(?:aircraft|planes?)|helicopters?|drones?|missiles?|ballistic missile|cruise missile|hypersonic|air defen[cs]e|missile defen[cs]e|defen[cs]e ministry|ministry of defen[cs]e|pentagon|kremlin|nato|pla\b|irgc|kpa\b|jsdf\b|idf\b|coast ?guard|garrison|corps|brigade|division|battalion|regiment|squadron|flotilla|fleet|(?:indo-?pacific|central|european|african|northern|southern|space|cyber|strategic|transportation|special\s+operations|homeland|air\s?force|navy|army|marine|joint|unified|combatant|military|regional|theater|high)\s+command(?:er|ers)?|joint chiefs|general staff|military drill|air ?raid|airspace|no-?fly|naval exercise|live[- ]fire|war games?|wargames?)\b|군사|군대|병력|장병|(?:군사|작전|전투|기동|특수|공수|해병|포병|기갑|방공|미사일|드론|용병|러시아|우크라이나|중국|북한|이스라엘|반군|무장|해외|주둔|국경)\s?부대|부대\s?(?:전개|이동|배치|증원|철수|재배치|편성|개편|창설|해체)|여단|사단|군단|대대|연대|함정|구축함|호위함|항모|항공모함|잠수함|전투기|폭격기|군용기|미사일|탄도미사일|순항미사일|방공|국방부|합참|합동참모|참모부|사령부|함대|전대|(?:군사|공군|해군|미사일|방공|주둔|전진|해외|작전|연합|미군|러시아군|중국군|우크라이나군|이스라엘군|해병|드론|무기|병참|보급)\s?기지|기지\s?(?:재배치|이전|증설|확장|폐쇄|착공|건설|공격|피격|타격)|해군|육군|공군|해병대|예비군|민방위|적군|아군|여단급|사단급|군수|군비|군용|군사훈련|군사동향|군사행동|군사력|군부/i;

/** 움직임·활동 — 이게 있어야 군사동향으로 본다 */
const MOVEMENT_ACTIVITY =
  /\b(?:deploy(?:s|ed|ment|ing)?|dispatched|dispatch(?:es)?|mobilis(?:e|ed|ation)|mobiliz(?:e|ed|ation)|reinforc(?:e|es|ed|ement|ments)|withdraw(?:s|n|al)?|pull(?:s|ed)? back|redeploy(?:s|ed|ment)?|relocat(?:e|es|ed|ion)|exercise(?:s|d)?|drill(?:s|ed)?|live[- ]fire|wargames?|war games?|patrol(?:s|led|ling)?|transit(?:s|ed|ing)?|sail(?:s|ed|ing)?|sortie(?:s|d)?|scrambl(?:e|ed|es)|intercept(?:s|ed|ion)?|launch(?:es|ed|ing)?|fired|fire[sd]?|test[- ]fire[ds]?|test[- ]launch(?:es|ed)?|missile test|arriv(?:e|es|ed|al)|enter(?:s|ed|ing)? (?:the )?(?:strait|waters|airspace|sea)|concentrat(?:e|es|ed|ion)|build[- ]?up|buildup|surge(?:s|d)?|head(?:s|ed|ing)? (?:to|toward|for)|moving (?:troops|forces|ships|assets)|troop movement|force posture|heightened alert|on alert|alert level|standby|call[- ]?up|conscription|reservists?|air defen[cs]e activat|activat(?:e|ed|es) (?:air defen[cs]e|missile)|interceptor|takes? command|assum(?:e|es|ed) command|new commander|appointed commander|reorganis(?:e|ed|ation)|reorganiz(?:e|ed|ation)|inaugurat(?:e|ed)|stood up|established)\b|전개|파병|증파|파견|이동|행군|집결|배치|재배치|철수|훈련|연습|사격|기동|순찰|초계|출동|통과|진입|기항|입항|출항|발진|요격|격추|발사|시험발사|시험 발사|탄착|비행|정찰|포착|추적|집중|증강|증원|경계태세|경계 태세|대기태세|동원|소집|징발|예비군|민방위|교대|지휘관|취임|사령관|개편|창설|해체/i;

/**
 * 움직임 낱말이 있어도 군사동향이 아닌 잡음 — 국내 정치·시장·법정·스포츠.
 * 낱말이 걸려도 이 신호만 있으면 내보내지 않는다.
 */
const DOMESTIC_NOISE =
  /\b(?:election|elections|poll|polls|parliament(?:ary)? (?:vote|bill|session)|budget (?:vote|passed)|tariff|tariffs|inflation|interest rate|rate cut|rate hike|stock|stocks|market|markets|earnings|football|soccer|basketball|olympic|olympics|tennis|cricket|celebrity|movie|film|concert|award|festival|protest(?:s|ers)?|strike (?:by|of) (?:workers|nurses|rail)|court (?:rules|order)|sentenc(?:e|ed)|lawsuit|impeachment|by-?election)\b|선거|투표|국회|의결|예산안|관세|물가|금리|주가|증시|실적|축구|야구|농구|배구|올림픽|테니스|크리켓|연예|영화|콘서트|시상식|축제|시위|파업|법원|판결|선고|소송|탄핵|재보선/i;

const KIND_RULES: ReadonlyArray<{ kind: MilitaryMovementKind; re: RegExp }> = [
  {
    kind: "missile",
    re: /\b(?:missile(?:s)? (?:test|launch|fired)|test[- ](?:fir(?:e|ed)|launch(?:es|ed)?)|ballistic missile|cruise missile|hypersonic|icbm|slbm|slam|interceptor|air defen[cs]e activat|missile (?:strike|attack|barrage)|fired (?:a |an )?(?:missile|rocket)|launch(?:es|ed) (?:a |an )?missile|launches? missile|rocket launch|rocket launch(?:es|ed)?)\b|미사일|탄도|순항|요격|격추|시험발사|시험 발사|발사|탄착|포탄|방공/i,
  },
  {
    kind: "exercise",
    re: /\b(?:exercise(?:s|d)?|drill(?:s|ed)?|live[- ]fire|wargames?|war games?|joint exercise|naval exercise|military exercise|maneuver(?:s)?|manoeuvre(?:s)?|training (?:area|zone|exercise))\b|훈련|연습|사격|기동훈련|기동 훈련|전술훈련|야외훈련|합동훈련|해상훈련|육상훈련/i,
  },
  {
    kind: "naval",
    re: /\b(?:warships?|destroyer|frigate|corvette|carrier(?: strike group| group)?|aircraft carrier|submarines?|ssbn|ssn|flotilla|fleet|naval (?:group|task force|vessel|ship)|vessel|patrol ship|coast guard|strait transit|transit(?:s|ed|ing)? (?:the )?(?:strait|waters)|sail(?:s|ed|ing)?|sortie(?:s|d)?|port call|maritime (?:exercise|patrol))\b|함정|구축함|호위함|항모|항공모함|잠수함|전단|함대|기항|입항|출항|통과|해상|선단|수상함/i,
  },
  {
    kind: "air",
    re: /\b(?:fighter jets?|fighter aircraft|warplanes?|bombers?|bomber|transport aircraft|aircraft|helicopters?|drones?|reconnaissance (?:aircraft|flight)|air patrol|scrambl(?:e|ed|es)|intercept(?:s|ed)?|airspace|air raid|sortie(?:s|d)?|air wing|squadron)\b|전투기|폭격기|군용기|정찰기|무인기|드론|헬기|편대|출격|발진|영공|공군기|항공/i,
  },
  {
    kind: "readiness",
    re: /\b(?:heightened alert|on (?:high )?alert|alert level|standby|call[- ]?up|conscription|reservists?|mobilis(?:e|ed|ation)|mobiliz(?:e|ed|ation)|state of emergency|martial law|evacuation order|air raid warning|shelter-in-place)\b|경계태세|경계 태세|대기태세|동원|소집|징발|예비군|민방위|대피령|공습경보|공습 경보|계엄|비상사태/i,
  },
  {
    kind: "command",
    re: /\b(?:takes? command|assum(?:e|es|ed) command|appointed (?:as )?(?:commander|chief)|new commander|commander of (?:the )?|reorganis(?:e|ed|ation)|reorganiz(?:e|ed|ation)|stood up (?:a )?(?:new )?command|inaugurat(?:e|ed) (?:a )?(?:new )?command|relieved of command)\b|지휘관|사령관|취임|교체|개편|창설|해체|부대 편성|전력 편성|편제|지휘부/i,
  },
  {
    kind: "deployment",
    re: /\b(?:deploy(?:s|ed|ment|ing)?|dispatched|dispatch(?:es)?|reinforc(?:e|es|ed|ement|ments)|withdraw(?:s|n|al)?|pull(?:s|ed)? back|redeploy(?:s|ed|ment)?|relocat(?:e|es|ed|ion)|troop movement|concentrat(?:e|es|ed|ion)|build[- ]?up|buildup|surge(?:s|d)?|arriv(?:e|es|ed|al)|garrison|station(?:ed|ing)|forward[- ]deployed|forward base|expeditionary)\b|전개|파병|증파|파견|이동|집결|배치|재배치|철수|집중|증강|증원|주둔|도착|상륙/i,
  },
];

function matchUnique(re: RegExp, text: string): string[] {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null && out.length < 4) {
    if (m[0].length > 0) out.push(m[0]);
    if (m.index === g.lastIndex) g.lastIndex += 1;
  }
  return out;
}

/**
 * 입력 텍스트가 군사동향 신호인지 가른다.
 * 군사 주체 + 움직임 낱말이 모두 있어야 하고, 국내 정치·시장 잡음만 있으면 아니다.
 */
export function classifyMilitaryMovementSignal(input: {
  title?: string | null;
  summary?: string | null;
}): MilitaryMovementSignal {
  const text = [input.title ?? "", input.summary ?? ""].join(" ").replace(/\s+/g, " ").trim();
  if (!text) return { isMilitaryMovement: false, kind: null, matched: [] };

  const actor = matchUnique(MILITARY_ACTOR, text);
  const movement = matchUnique(MOVEMENT_ACTIVITY, text);
  if (actor.length === 0 || movement.length === 0) {
    return { isMilitaryMovement: false, kind: null, matched: [] };
  }

  // 국내 잡음만 있고 군사 움직임 낱말이 따로 없으면 거른다 —
  // 군사 주체·움직임이 둘 다 있어도 선거·시장 낱말만 있는 기사는 군사동향이 아니다.
  // 면제는 «실제 군사 사건» 낱말이 함께 있을 때만 — 주체 낱말(military·aircraft·기지…)만으로는 면제하지 않는다.
  const noise = matchUnique(DOMESTIC_NOISE, text);
  if (noise.length > 0) {
    const realMilitaryEvent = /\b(?:deploy(?:s|ed|ment)?|exercise(?:s|d)?|drill(?:s|ed)?|missile\s+(?:test|launch|fired)|test[- ]fire[ds]?|warships?\s+(?:sail|deploy|transit)|submarine\s+(?:transit|deploy|patrol)|troops?\s+(?:move|deploy|withdraw|advance)|airstrike|air strike|patrol|strait transit|airspace violation|live[- ]fire|mobiliz\w*|mobilis\w*|reinforc\w*|force posture|wargames?|war games?)\b|파병|증파|훈련|시험\s?발사|미사일\s?발사|함정\s?(?:이동|출항|배치|전개)|병력\s?(?:이동|전개|증파|철수|배치)|순찰|초계|영공\s?침범|공습|실사격|합동\s?훈련|기동\s?훈련/i;
    if (!realMilitaryEvent.test(text)) {
      return { isMilitaryMovement: false, kind: null, matched: [] };
    }
  }

  let kind: MilitaryMovementKind = "deployment";
  for (const rule of KIND_RULES) {
    if (rule.re.test(text)) {
      kind = rule.kind;
      break;
    }
  }
  return {
    isMilitaryMovement: true,
    kind,
    matched: [...actor.slice(0, 2), ...movement.slice(0, 2)],
  };
}

/** StackItem 처럼 제목·요약을 가진 객체에서 곧바로 분류한다 */
export function classifyMilitaryMovementItem(item: {
  title?: string | null;
  titleEn?: string | null;
  detail?: string | null;
  detailEn?: string | null;
}): MilitaryMovementSignal {
  const title = [item.title, item.titleEn].filter(Boolean).join(" ");
  const summary = [item.detail, item.detailEn].filter(Boolean).join(" ");
  return classifyMilitaryMovementSignal({ title, summary });
}
