/**
 * CIA ACH(경쟁가설 분석) 3가설 대조 — 사건·속보 카드용 결정론적 규칙 표.
 *
 * 분석적 경쟁가설(ACH)의 기본형을 그대로 따른다. 가설을 세 개 두고, 각 가설에 맞는 팩트와
 * 어긋나는 팩트를 나란히 놓는다. 모든 가설에 똑같이 맞는 근거는 쓰지 않는다.
 *
 *  - 가설 A · 실제 군사 확전
 *  - 가설 B · 우발 사고 · 정례 훈련 · 방어 대응
 *  - 가설 C · 협상 지렛대 · 심리전 압박
 *
 * 지키는 것
 *  - 추가 LLM 호출 0건 · 추가 유료 API 0원. 사건 글과 이미 받아 둔 센서·확인 상태만 읽는다.
 *  - 문장에서 잡은 것은 "표현 관측(인용)"으로만 적는다. 표현이 없다고 해서 현실에 없다고 하지 않는다.
 *  - 센서가 없는 축은 0이 아니라 `미확인`으로 남긴다. `없음(none)`은 센서가 직접 확인한 경우만 쓴다.
 *  - 확률·점수·매수·매도·추천은 쓰지 않는다. "확률 예측 아님 · 관측 팩트 기준 가설 대조"를 항상 붙인다.
 *  - 호출자가 검토한 AI ACH 요약 줄을 넘기면 그 줄을 먼저 쓴다(나머지 줄만 규칙으로 채운다).
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크·LLM 없음).
 */

import type { FlashVerdict } from "@/lib/news/flashVerdict";

export type AchBilingual = { ko: string; en: string };
export type AchLang = "ko" | "en";

export type AchHypothesisId = "A" | "B" | "C";

/** 지지 팩트 우세 / 반박 팩트 우세 / 판별 미확인 — 확률이 아니다 */
export type AchStance = "supported" | "contradicted" | "pending";

export type AchFactKey =
  | "massing"
  | "strike"
  | "strikeEvidence"
  | "airspaceClosed"
  | "gpsJamming"
  | "shippingRerouted"
  | "evacuation"
  | "exercise"
  | "denial"
  | "accident"
  | "diplomacy"
  | "calming";

export const ACH_FACT_KEYS: readonly AchFactKey[] = [
  "massing",
  "strike",
  "strikeEvidence",
  "airspaceClosed",
  "gpsJamming",
  "shippingRerouted",
  "evacuation",
  "exercise",
  "denial",
  "accident",
  "diplomacy",
  "calming",
];

/**
 * 물리·공시·시장 신호. 값의 뜻은 세 가지다.
 *  - true: 수신한 센서·물리 자료에서 관측됨
 *  - false: 센서를 받았고 그 축이 `없음`으로 확인됨
 *  - null/undefined: 자료를 받지 못해 미확인
 * 텍스트에서 잡힌 표현은 이 값과 상관없이 `관측(표현)`으로 표시한다.
 */
export type AchSignals = Partial<Record<AchFactKey, boolean | null>>;

export const ACH_HYPOTHESIS_LABELS: Record<AchHypothesisId, AchBilingual> = {
  A: { ko: "가설 A · 실제 군사 확전", en: "Hypothesis A · Actual military escalation" },
  B: {
    ko: "가설 B · 우발 사고 · 정례 훈련 · 방어 대응",
    en: "Hypothesis B · Accident, scheduled drill or defensive response",
  },
  C: { ko: "가설 C · 협상 지렛대 · 심리전 압박", en: "Hypothesis C · Bargaining leverage or psychological pressure" },
};

export const ACH_STANCE_LABELS: Record<AchStance, AchBilingual> = {
  supported: { ko: "지지 팩트 우세", en: "Supporting facts lead" },
  contradicted: { ko: "반박 팩트 우세", en: "Counter-facts lead" },
  pending: { ko: "판별 미확인", en: "Undetermined" },
};

export const ACH_TITLE: AchBilingual = {
  ko: "CIA ACH · 경쟁가설 3안 대조",
  en: "CIA ACH · three competing hypotheses",
};

/** 화면에 항상 붙는 문구 — 이 표가 확률이 아니라는 뜻 */
export const ACH_NOTE: AchBilingual = {
  ko: "확률 예측 아님 · 관측 팩트 기준 가설 대조",
  en: "Not a probability forecast · hypotheses checked against observed facts",
};

export const ACH_BASIS_NOTE: AchBilingual = {
  ko: "사건 글과 수신된 센서, 확인 상태만으로 만든 표입니다. 추가 AI 호출은 없습니다.",
  en: "Table built only from the event text, received sensors and verification state. No additional AI call.",
};

/** 텍스트에서 잡는 표현. 인용문 그대로 화면에 붙이므로 과장하지 않게 좁게 잡는다 */
const ACH_TEXT_PATTERNS: ReadonlyArray<readonly [AchFactKey, RegExp]> = [
  [
    "massing",
    /병력\s*(?:집결|배치|증강|이동)|군사\s*(?:집결|배치)|대규모\s*집결|함대\s*(?:집결|배치|출항)|항모\s*(?:전단|배치|이동)|군함\s*(?:집결|배치)|집결|troop\s+(?:buildup|build-up|massing|movement|deployment)|forces?\s+(?:massing|gathering|buildup|build-up)|military\s+(?:buildup|build-up|massing|deployment)|fleet\s+(?:massing|deployment|sails|sailing)|carrier\s+(?:strike\s+group|deployment)|warships?\s+(?:deploy\w*|gather\w*)/i,
  ],
  [
    "strike",
    /공습|폭격|포격|미사일\s*(?:공격|타격|발사)|드론\s*(?:공격|타격)|군사\s*타격|공중\s*타격|타격을\s*(?:가|입|받)|피격|폭발|무력\s*충돌|교전\s*발생|airstrikes?|air\s+strikes?|missile\s+(?:strike|attack|launch)|drone\s+(?:strike|attack)|kamikaze\s+drone|shelling|bombardment|bombed|rocket\s+attack|artillery\s+attack|explosion|exploded/i,
  ],
  [
    "airspaceClosed",
    /NOTAM|TFR\b|공역\s*(?:폐쇄|통제|제한)|영공\s*(?:폐쇄|통제|회피)|항행\s*금지|airspace\s+(?:clos\w*|restrict\w*|ban\w*)|flight\s+ban|no-?fly\s+zone|air\s+corridor\s+clos\w*/i,
  ],
  [
    "gpsJamming",
    /GPS\s*(?:재밍|교란|방해|스푸핑)|전파\s*교란|재밍|jamming|spoofing|GPS\s+interference/i,
  ],
  [
    "shippingRerouted",
    /선사\s*(?:우회|항로\s*변경)|우회\s*(?:항로|운항|선적)|항로\s*(?:변경|우회)|운항\s*중단|봉쇄|컨테이너선|유조선\s*(?:운항|우회)|shipping\s+(?:rerout\w*|diversion)|rerout\w*|bypass\s+(?:the\s+)?(?:suez|red\s+sea|strait)|carriers?\s+(?:suspend\w*|halt\w*|divert\w*)|vessels?\s+(?:divert\w*|rerout\w*)/i,
  ],
  [
    "evacuation",
    /대사관\s*(?:철수|폐쇄|대피)|철수\s*(?:명령|권고)|시민\s*대피|교민\s*대피|evacuat\w*|embassy\s+(?:shut\w*|clos\w*|evacuat\w*)|consular\s+(?:departure|withdraw\w*)|non-?essential\s+(?:staff|personnel)/i,
  ],
  [
    "exercise",
    /군사\s*(?:훈련|연습)|합동\s*훈련|정례\s*훈련|훈련\s*(?:중|실시|공고|예정)|기동\s*훈련|전투\s*준비\s*훈련|drill|military\s+exercise|joint\s+exercise|routine\s+exercise|war\s*game|manoeuvres?|maneuvers?/i,
  ],
  [
    "denial",
    /부인|혐의를\s*부|아닙니다|아니라고|선을\s*긋|선긋|관여하지\s*않|의도가\s*없|계획\s*없|not\s+(?:involved|responsible|behind|aware)|den(?:y|ies|ied)|denial|disavow\w*|dismiss(?:ed|es)?\s+(?:as|the)|reject(?:ed|s)?\s+(?:the\s+)?(?:claim|report)|no\s+(?:plan|intention)/i,
  ],
  [
    "accident",
    /우발|오발|사고로|오인|인명\s*사고|misfire|accident(?:al)?|inadvertent|misidentified|by\s+mistake|stray\s+(?:round|drone|missile)/i,
  ],
  [
    "diplomacy",
    /협상|회담|정상회담|제재|외교|지렛대|negotiat\w*|\btalks?\b|summit|diplomat\w*|sanction\w*|leverage|ultimatum/i,
  ],
  [
    "calming",
    /휴전|정전|긴장\s*완화|완화\s*(?:조치|발표|모드)|(?:군대|군|병력|부대|전투부대)\s*철수|철수하기로|철수한다|후퇴|공격\s*중단|ceasefire|truce|de-?escalat\w*|troops?\s+withdraw\w*|forces?\s+withdraw\w*|withdraw(?:al|s)?\s+of\s+(?:troops|forces)|pull\s+back\s+(?:troops|forces)|stand\s+down|humanitarian\s+corridor/i,
  ],
];

export function extractAchTextHits(text: string): Partial<Record<AchFactKey, string>> {
  const out: Partial<Record<AchFactKey, string>> = {};
  const source = (text ?? "").replace(/\s+/g, " ").trim();
  if (!source) return out;
  for (const [key, re] of ACH_TEXT_PATTERNS) {
    const m = re.exec(source);
    if (m) out[key] = m[0].replace(/\s+/g, " ").trim().slice(0, 48);
  }
  return out;
}

type FactState = "seen" | "none" | "unknown";
type ResolvedFact = { state: FactState; phrase: string | null };

function resolveFacts(
  text: string,
  signals?: AchSignals | null,
): { facts: Record<AchFactKey, ResolvedFact>; textHits: Partial<Record<AchFactKey, string>> } {
  const textHits = extractAchTextHits(text);
  const facts = {} as Record<AchFactKey, ResolvedFact>;
  for (const key of ACH_FACT_KEYS) {
    const phrase = textHits[key] ?? null;
    const flag = signals?.[key];
    if (phrase) facts[key] = { state: "seen", phrase };
    else if (flag === true) facts[key] = { state: "seen", phrase: null };
    else if (flag === false) facts[key] = { state: "none", phrase: null };
    else facts[key] = { state: "unknown", phrase: null };
  }
  return { facts, textHits };
}

function quote(lang: AchLang, phrase: string | null): string {
  if (!phrase) return "";
  return lang === "en" ? ` ("${phrase}")` : `("${phrase}")`;
}

function pick(words: AchBilingual, lang: AchLang): string {
  return words[lang];
}

function someText(
  lang: AchLang,
  ko: string,
  en: string,
): string {
  return lang === "en" ? en : ko;
}

export type AchHypothesisRow = {
  id: AchHypothesisId;
  label: AchBilingual;
  /** 현재 관측 팩트 한 줄 */
  observed: AchBilingual;
  /** 미관측 · 반박 근거 한 줄 */
  counter: AchBilingual;
  stance: AchStance;
  /** 근거가 된 팩트 키 — 화면 title과 테스트가 쓴다 */
  observedFacts: AchFactKey[];
  counterFacts: AchFactKey[];
  /** ai = 호출자가 넘긴 검토된 ACH 줄을 썼다, rule = 규칙 표 그대로 */
  source: "rule" | "ai";
};

export type AchOverrideLine = AchBilingual | string;

/** 호출자가 이미 검토한 AI ACH 요약 줄. 있으면 규칙 표보다 먼저 쓴다 */
export type AchAiOverride = Partial<
  Record<AchHypothesisId, { observed?: AchOverrideLine | null; counter?: AchOverrideLine | null }>
>;

export type AchHypothesisMatrix = {
  title: AchBilingual;
  note: AchBilingual;
  basisNote: AchBilingual;
  basis: "rule" | "ai";
  hypotheses: AchHypothesisRow[];
  textHits: Partial<Record<AchFactKey, string>>;
  counts: { seen: number; none: number; unknown: number };
};

export type AchMatrixInput = {
  /** 사건 제목·본문(번역문과 원문 모두). 같은 사건 기사 제목을 섞어도 된다 */
  text: string;
  /** 속보 확인 상태 — confirmed/likely면 교차검증된 보도로 본다 */
  verdict?: FlashVerdict | null;
  independentCount?: number | null;
  /** 받아 둔 센서·물리 신호. 빠진 축은 미확인으로 남는다 */
  signals?: AchSignals | null;
  /** 검토된 AI ACH 줄이 있으면 먼저 쓴다(없으면 null) */
  ai?: AchAiOverride | null;
};

function isCrossVerified(verdict: FlashVerdict | null | undefined, independentCount: number | null | undefined): boolean {
  if (verdict === "confirmed") return true;
  return typeof independentCount === "number" && independentCount >= 2;
}

function buildRowA(
  facts: Record<AchFactKey, ResolvedFact>,
  verdict: FlashVerdict | null | undefined,
  independentCount: number | null | undefined,
): Pick<AchHypothesisRow, "observed" | "counter" | "stance" | "observedFacts" | "counterFacts"> {
  const strongKeys: AchFactKey[] = ["strike", "strikeEvidence", "massing", "airspaceClosed", "evacuation"];
  const weakKeys: AchFactKey[] = ["shippingRerouted", "gpsJamming"];
  const order: AchFactKey[] = [...strongKeys, ...weakKeys];
  const seenKeys = order.filter((k) => facts[k].state === "seen");
  const againstKeys: AchFactKey[] = ["denial", "exercise", "calming", "accident"];
  const againstSeen = againstKeys.filter((k) => facts[k].state === "seen");
  const cross = isCrossVerified(verdict, independentCount);

  const first = seenKeys[0] ?? null;
  const observedKo: Record<AchFactKey, string> = {
    strike: "실제 타격·폭발 보도 관측",
    strikeEvidence: "물리 타격 흔적 관측(위성 열점·천층 진동·항공기 비상신호)",
    massing: "군용기·함대·병력 집결 관측",
    airspaceClosed: "공역 폐쇄·통제 관측",
    evacuation: "대사관 철수·대피 관측",
    shippingRerouted: "선사 우회·항로 차질 관측",
    gpsJamming: "GPS 재밍·전파 교란 관측",
    exercise: "",
    denial: "",
    accident: "",
    diplomacy: "",
    calming: "",
  };
  const observedEn: Record<AchFactKey, string> = {
    strike: "Reported strike or explosion seen",
    strikeEvidence: "Physical strike traces seen (satellite heat, shallow quake, emergency squawk)",
    massing: "Military aircraft, fleet or troop massing seen",
    airspaceClosed: "Airspace closure or restriction seen",
    evacuation: "Embassy evacuation or departure seen",
    shippingRerouted: "Carrier rerouting or shipping disruption seen",
    gpsJamming: "GPS jamming or interference seen",
    exercise: "",
    denial: "",
    accident: "",
    diplomacy: "",
    calming: "",
  };

  const observed: AchBilingual = first
    ? {
        ko: `${observedKo[first]}${quote("ko", facts[first].phrase)}`,
        en: `${observedEn[first]}${quote("en", facts[first].phrase)}`,
      }
    : {
        ko: "현재 관측된 확전 팩트 없음",
        en: "No observed escalation fact so far",
      };

  let counter: AchBilingual;
  let counterFacts: AchFactKey[] = [];
  if (againstSeen.length > 0) {
    const key = againstSeen[0];
    counterFacts = [key];
    const koMap: Record<string, string> = {
      denial: "반박 · 당사자 부인·선긋기 관측",
      exercise: "반박 · 정례 훈련·훈련 공고 관측",
      calming: "반박 · 완화·휴전·철수 표현 관측",
      accident: "반박 · 우발·오발 표현 관측",
    };
    const enMap: Record<string, string> = {
      denial: "Counter · official denial or distancing seen",
      exercise: "Counter · scheduled drill or training notice seen",
      calming: "Counter · de-escalation, ceasefire or withdrawal wording seen",
      accident: "Counter · accident or misfire wording seen",
    };
    counter = {
      ko: `${koMap[key]}${quote("ko", facts[key].phrase)}`,
      en: `${enMap[key]}${quote("en", facts[key].phrase)}`,
    };
  } else if (facts.massing.state === "none") {
    counterFacts = ["massing"];
    counter = { ko: "미관측 · 병력·함대 추가 집결 없음", en: "Not seen · no further troop or fleet massing" };
  } else if (facts.airspaceClosed.state === "none") {
    counterFacts = ["airspaceClosed"];
    counter = { ko: "미관측 · 공역 폐쇄·통제 없음", en: "Not seen · no airspace closure or restriction" };
  } else if (facts.evacuation.state === "none") {
    counterFacts = ["evacuation"];
    counter = { ko: "미관측 · 대사관 철수·대피 없음", en: "Not seen · no embassy evacuation" };
  } else if (verdict === "solo" || verdict === "nodata") {
    counter = {
      ko: "미관측 · 교차검증 안 됨(단독 보도·자료 없음)",
      en: "Not seen · not cross-verified (single report or no material)",
    };
  } else {
    counter = {
      ko: "미관측 · 반박할 물리 신호 수신 안 됨(미확인)",
      en: "Not seen · no countervailing physical signal received (unknown)",
    };
  }

  const strongCount = strongKeys.filter((k) => facts[k].state === "seen").length;
  let stance: AchStance = "pending";
  const blockedByOfficial = againstSeen.includes("denial") || againstSeen.includes("exercise");
  if (strongCount >= 2 || (strongCount >= 1 && cross && !blockedByOfficial)) stance = "supported";
  else if (strongCount === 0 && againstSeen.length > 0) stance = "contradicted";
  else if (
    strongCount === 0 &&
    facts.massing.state === "none" &&
    facts.strike.state === "none" &&
    facts.airspaceClosed.state === "none"
  ) {
    stance = "contradicted";
  }

  return { observed, counter, stance, observedFacts: seenKeys, counterFacts };
}

function buildRowB(
  facts: Record<AchFactKey, ResolvedFact>,
  verdict: FlashVerdict | null | undefined,
  independentCount: number | null | undefined,
): Pick<AchHypothesisRow, "observed" | "counter" | "stance" | "observedFacts" | "counterFacts"> {
  const supportKeys: AchFactKey[] = ["accident", "exercise", "denial", "calming"];
  const supportSeen = supportKeys.filter((k) => facts[k].state === "seen");
  const first = supportSeen[0] ?? null;
  const cross = isCrossVerified(verdict, independentCount);

  const observedKo: Record<string, string> = {
    accident: "우발·오발·사고 표현 관측",
    exercise: "정례 훈련·군사훈련 관측",
    denial: "당사자 부인·선긋기 관측",
    calming: "완화·휴전·철수 표현 관측",
  };
  const observedEn: Record<string, string> = {
    accident: "Accident or misfire wording seen",
    exercise: "Scheduled drill or military exercise seen",
    denial: "Official denial or distancing seen",
    calming: "De-escalation, ceasefire or withdrawal wording seen",
  };
  const observed: AchBilingual = first
    ? {
        ko: `${observedKo[first]}${quote("ko", facts[first].phrase)}`,
        en: `${observedEn[first]}${quote("en", facts[first].phrase)}`,
      }
    : {
        ko: "관측된 우발·훈련·방어 대응 팩트 없음",
        en: "No observed accident, drill or defensive-response fact so far",
      };

  const hardAgainst: AchFactKey[] = ["massing", "airspaceClosed", "evacuation"];
  const hardSeen = hardAgainst.filter((k) => facts[k].state === "seen");
  const strikeCross = facts.strike.state === "seen" && cross;

  let counter: AchBilingual;
  let counterFacts: AchFactKey[] = [];
  if (hardSeen.length > 0) {
    const key = hardSeen[0];
    counterFacts = [key];
    if (key === "massing") {
      counter = {
        ko: `반박 · 군용기·함대·병력 집결 관측${quote("ko", facts.massing.phrase)} · 우발·정례 훈련만으로 설명하기 어려움`,
        en: `Counter · military aircraft, fleet or troop massing seen${quote("en", facts.massing.phrase)} · hard to explain as an accident or routine drill`,
      };
    } else if (key === "airspaceClosed") {
      counter = {
        ko: `반박 · 공역 폐쇄·통제 관측${quote("ko", facts.airspaceClosed.phrase)}`,
        en: `Counter · airspace closure or restriction seen${quote("en", facts.airspaceClosed.phrase)}`,
      };
    } else {
      counter = {
        ko: `반박 · 대사관 철수·대피 관측${quote("ko", facts.evacuation.phrase)}`,
        en: `Counter · embassy evacuation seen${quote("en", facts.evacuation.phrase)}`,
      };
    }
  } else if (strikeCross) {
    counterFacts = ["strike"];
    counter = {
      ko: `반박 · 교차 보도된 타격 관측${quote("ko", facts.strike.phrase)}`,
      en: `Counter · cross-reported strike seen${quote("en", facts.strike.phrase)}`,
    };
  } else if (cross && facts.strike.state === "seen") {
    const n = typeof independentCount === "number" && independentCount >= 2 ? independentCount : null;
    counter = n
      ? {
          ko: `반박 · 독립 매체 ${n}곳 교차 보도(단발 사고로 보기 어려움)`,
          en: `Counter · ${n} independent outlets cross-reported (hard to see as one accident)`,
        }
      : {
          ko: "반박 · 교차검증된 보도(단발 사고로 보기 어려움)",
          en: "Counter · cross-verified reporting (hard to see as one accident)",
        };
  } else if (supportSeen.length === 0) {
    counter = {
      ko: "미관측 · 훈련 공고·부인·완화 표현 없음",
      en: "Not seen · no drill notice, denial or de-escalation wording",
    };
  } else {
    counter = {
      ko: "미관측 · 반박할 물리 신호 수신 안 됨(미확인)",
      en: "Not seen · no countervailing physical signal received (unknown)",
    };
  }

  const hard = hardSeen.length > 0 || strikeCross;
  let stance: AchStance = "pending";
  if (supportSeen.length > 0 && !hard) stance = "supported";
  else if (hard && supportSeen.length === 0) stance = "contradicted";

  return { observed, counter, stance, observedFacts: supportSeen, counterFacts };
}

function buildRowC(
  facts: Record<AchFactKey, ResolvedFact>,
): Pick<AchHypothesisRow, "observed" | "counter" | "stance" | "observedFacts" | "counterFacts"> {
  const pressureKeys: AchFactKey[] = ["massing", "airspaceClosed", "gpsJamming", "shippingRerouted"];
  const pressureSeen = pressureKeys.filter((k) => facts[k].state === "seen");
  const dipSeen = facts.diplomacy.state === "seen";
  const strikeSeen = facts.strike.state === "seen";
  const evacSeen = facts.evacuation.state === "seen";

  let observed: AchBilingual;
  const observedFacts: AchFactKey[] = [];
  if (dipSeen) {
    observedFacts.push("diplomacy");
    const tailKo = facts.massing.state === "none" ? " · 추가 병력 집결 미관측" : "";
    const tailEn = facts.massing.state === "none" ? " · no further troop massing seen" : "";
    observed = {
      ko: `외교·제재·협상 문맥 관측${quote("ko", facts.diplomacy.phrase)}${tailKo}`,
      en: `Diplomatic, sanctions or talks context seen${quote("en", facts.diplomacy.phrase)}${tailEn}`,
    };
  } else if (pressureSeen.length > 0 && !strikeSeen) {
    const key = pressureSeen[0];
    observedFacts.push(key);
    const tailKo = facts.massing.state === "none" ? " · 추가 병력 집결 미관측" : "";
    const tailEn = facts.massing.state === "none" ? " · no further troop massing seen" : "";
    observed = {
      ko: `실제 타격 없이 군사 압박 관측${quote("ko", facts[key].phrase)}${tailKo}`,
      en: `Military pressure seen without a reported strike${quote("en", facts[key].phrase)}${tailEn}`,
    };
  } else if (pressureSeen.length > 0) {
    const key = pressureSeen[0];
    observedFacts.push(key);
    observed = {
      ko: `군사 압박 신호 관측${quote("ko", facts[key].phrase)} · 타격 병행`,
      en: `Military pressure signal seen${quote("en", facts[key].phrase)} · alongside a strike`,
    };
  } else {
    observed = {
      ko: "협상·제재·심리전 문맥 관측 없음",
      en: "No observed diplomacy, sanctions or pressure context",
    };
  }

  let counter: AchBilingual;
  let counterFacts: AchFactKey[] = [];
  if (strikeSeen) {
    counterFacts = ["strike"];
    counter = {
      ko: `반박 · 실제 타격·폭발 보도 관측${quote("ko", facts.strike.phrase)} · 압박을 넘어선 실행`,
      en: `Counter · reported strike or explosion seen${quote("en", facts.strike.phrase)} · beyond pressure`,
    };
  } else if (evacSeen) {
    counterFacts = ["evacuation"];
    counter = {
      ko: `반박 · 대사관 철수·대피 관측${quote("ko", facts.evacuation.phrase)}`,
      en: `Counter · embassy evacuation seen${quote("en", facts.evacuation.phrase)}`,
    };
  } else if (!dipSeen) {
    counter = {
      ko: "미관측 · 외교·제재·협상 문맥 없음",
      en: "Not seen · no diplomatic, sanctions or talks context",
    };
  } else if (pressureSeen.length === 0) {
    counter = {
      ko: "미관측 · 군사 압박 신호(집결·공역·GPS) 없음",
      en: "Not seen · no military pressure signal (massing, airspace, GPS)",
    };
  } else {
    counter = {
      ko: "미관측 · 반박할 물리 신호 수신 안 됨(미확인)",
      en: "Not seen · no countervailing physical signal received (unknown)",
    };
  }

  let stance: AchStance = "pending";
  if (strikeSeen || evacSeen) stance = dipSeen ? "pending" : "contradicted";
  else if (dipSeen || pressureSeen.length > 0) stance = "supported";

  return { observed, counter, stance, observedFacts, counterFacts };
}

function toBilingual(value: AchOverrideLine): AchBilingual {
  if (typeof value === "string") return { ko: value, en: value };
  return { ko: value.ko, en: value.en };
}

/**
 * 사건·속보 글과 센서 상태로 ACH 3가설 대조 표를 만든다. 추가 LLM 호출 없음.
 */
export function buildAchHypothesisMatrix(input: AchMatrixInput): AchHypothesisMatrix {
  const { facts, textHits } = resolveFacts(input.text, input.signals);
  const verdict = input.verdict ?? null;
  const independentCount = input.independentCount ?? null;

  const rows: AchHypothesisRow[] = [
    {
      id: "A",
      label: ACH_HYPOTHESIS_LABELS.A,
      ...buildRowA(facts, verdict, independentCount),
      source: "rule",
    },
    {
      id: "B",
      label: ACH_HYPOTHESIS_LABELS.B,
      ...buildRowB(facts, verdict, independentCount),
      source: "rule",
    },
    {
      id: "C",
      label: ACH_HYPOTHESIS_LABELS.C,
      ...buildRowC(facts),
      source: "rule",
    },
  ];

  let usedAi = false;
  if (input.ai) {
    for (const row of rows) {
      const override = input.ai[row.id];
      if (!override) continue;
      let touched = false;
      if (override.observed && (typeof override.observed === "string" ? override.observed.trim() : override.observed.ko.trim() || override.observed.en.trim())) {
        row.observed = toBilingual(override.observed);
        touched = true;
      }
      if (override.counter && (typeof override.counter === "string" ? override.counter.trim() : override.counter.ko.trim() || override.counter.en.trim())) {
        row.counter = toBilingual(override.counter);
        touched = true;
      }
      if (touched) {
        row.source = "ai";
        usedAi = true;
      }
    }
  }

  const counts = { seen: 0, none: 0, unknown: 0 };
  for (const key of ACH_FACT_KEYS) counts[facts[key].state] += 1;

  return {
    title: ACH_TITLE,
    note: ACH_NOTE,
    basisNote: ACH_BASIS_NOTE,
    basis: usedAi ? "ai" : "rule",
    hypotheses: rows,
    textHits,
    counts,
  };
}

/* ── 교차검증 축 → ACH 신호 ─────────────────────────────────── */

export type AchAxisLike = {
  id: string;
  state: "hit" | "clear" | "unknown";
  outOfScope?: boolean;
};

/**
 * `buildCrossVerify`의 블록 축을 ACH 물리 신호로 옮긴다.
 *  - gpsjam → GPS 재밍, notam → 공역 통제, exercise → 군사훈련 구역
 *  - firms·usgs·squawk → 물리 타격 흔적
 * 나머지 축(AIS 배 위치, ADS-B 단일 기체 등)은 집결이나 타격으로 단정하지 않고 비워 둔다(미확인).
 */
export function achSignalsFromAxes(blocks: readonly { axes: readonly AchAxisLike[] }[] | null | undefined): AchSignals {
  const states = new Map<string, "hit" | "clear" | "unknown">();
  for (const block of blocks ?? []) {
    for (const axis of block.axes) {
      if (axis.outOfScope) continue;
      const prev = states.get(axis.id);
      if (prev === "hit") continue;
      if (prev === "clear" && axis.state === "unknown") continue;
      states.set(axis.id, axis.state);
    }
  }
  const tri = (ids: string[]): boolean | null => {
    const found = ids.map((id) => states.get(id)).filter((s): s is "hit" | "clear" | "unknown" => Boolean(s));
    if (found.includes("hit")) return true;
    if (found.length > 0 && found.every((s) => s === "clear")) return false;
    return null;
  };
  return {
    gpsJamming: tri(["gpsjam"]),
    airspaceClosed: tri(["notam"]),
    strikeEvidence: tri(["firms", "usgs", "squawk"]),
    exercise: tri(["exercise"]),
  };
}

/** 화면·테스트가 공용으로 쓰는 한 줄 요약 — 가설별 대조 결과를 괄호로 붙인다 */
export function achStanceSummary(matrix: AchHypothesisMatrix, lang: AchLang): string {
  return matrix.hypotheses
    .map((row) => `${row.id} ${pick(ACH_STANCE_LABELS[row.stance], lang)}`)
    .join(" · ");
}

/** 한 가설 row의 관측 또는 반박 줄을 꺼낸다(없으면 null) */
export function achLineText(matrix: AchHypothesisMatrix, id: AchHypothesisId, part: "observed" | "counter", lang: AchLang): string {
  const row = matrix.hypotheses.find((r) => r.id === id);
  if (!row) return "";
  return someText(lang, row[part].ko, row[part].en);
}
