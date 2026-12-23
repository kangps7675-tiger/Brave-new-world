/**
 * 거시(macro) 낱말·지역 사전.
 *
 * 연준·ECB·일본은행·EIA 같은 1차 기관 문서를 예측시장·속보와 맞댈 때 쓰는 최소한의 공통 어휘다.
 * 기존 핵심어 사전(`lib/polymarket/keywords`)은 나라·분쟁 행위자 중심이라 "Fed rate cut in March?" 같은
 * 질문에서 주체를 하나도 잡지 못했다. 그래서 연준 성명이 금리 시장 근거로 붙을 길이 없었다.
 *
 * 두 가지를 따로 읽는다.
 *  - 지역(region): 미국·유로존·일본. 같은 사안이라도 다른 중앙은행 문서가 붙으면 안 된다
 *    ("ECB rate cut" 시장에 연준 성명이 붙는 사고).
 *  - 사안(concept): 통화정책·금리·물가·고용·경기·관세·재정·에너지·제재.
 *
 * 흔한 낱말은 단독으로 세지 않는다. `rate`·`jobs`처럼 어디에나 붙는 말 대신 `rate cut`·`nonfarm payrolls`
 * 처럼 그 사안에서만 쓰는 꼴로 적는다. ("approval rating"을 금리로, "Zelensky's job"을 고용으로 읽지 않게.)
 *
 * 이 파일은 순수 함수만 둔다(네트워크·저장소·React 없음).
 */

export type MacroRegion = "us" | "euro-area" | "japan";

export type MacroConcept =
  | "central-bank"
  | "monetary-policy"
  | "rates"
  | "inflation"
  | "labor"
  | "growth"
  | "tariff"
  | "fiscal"
  | "energy"
  | "sanctions";

/** 사안 → 문서 태그(`topic:<id>`)로 쓸 이름. 중앙은행 자체는 태그를 만들지 않는다 */
export const CONCEPT_TOPIC: Partial<Record<MacroConcept, string>> = {
  "monetary-policy": "monetary-policy",
  rates: "rates",
  inflation: "inflation",
  labor: "labor-market",
  growth: "growth",
  tariff: "tariff",
  fiscal: "fiscal",
  energy: "energy",
  sanctions: "sanctions",
};

const CONCEPT_PATTERNS: ReadonlyArray<readonly [MacroConcept, RegExp]> = [
  [
    "central-bank",
    /\b(?:fed|fomc|federal reserve|federal open market|powell|central banks?|ecb|european central bank|boj|bank of japan|lagarde|ueda)\b|연준|연방준비|중앙은행|유럽중앙은행|일본은행/,
  ],
  [
    "monetary-policy",
    /\bmonetary polic(?:y|ies)\b|\bpolicy (?:rate|decision|meeting)\b|\bgoverning council\b|\bfomc statement\b|\boutlook report\b|\bsummary of opinions\b|\basset purchases?\b|\bquantitative (?:easing|tightening)\b|통화정책|기준금리 결정|자산매입/,
  ],
  [
    "rates",
    /\brate (?:cut|hike|rise|hold|decision|change|move|increase|decrease)s?\b|\b(?:cut|hike|raise|lower|hold|keep)s? (?:interest )?rates?\b|\binterest rates?\b|\bfederal funds rate\b|\bpolicy rate\b|\byield curves?\b|\bbasis points?\b|금리/,
  ],
  [
    "inflation",
    /\binflation\b|\bcpi\b|\bpce\b|\bconsumer prices?\b|\bprice stability\b|\bdisinflation\b|\bdeflation\b|물가|인플레이션/,
  ],
  [
    "labor",
    /\bunemployment\b|\bnonfarm\b|\bpayrolls?\b|\blabor market\b|\bjobless\b|\bemployment\b|\bhiring\b|실업|고용/,
  ],
  [
    "growth",
    /\beconomic growth\b|\bgdp\b|\brecession\b|\bslowdown\b|\bsoft landing\b|\bhard landing\b|\bmacroeconom\w*\b|\beconom(?:y|ic|ies)\b|\bproductivity\b|경기 ?침체|성장률|경제 성장/,
  ],
  ["tariff", /\btariffs?\b|\btrade war\b|\btrade (?:deal|pact|agreement|policy)\b|관세|무역전쟁|무역협정/],
  [
    "fiscal",
    /\bfiscal\b|\bgovernment debt\b|\bdebt ceiling\b|\bbudget deficit\b|\btreasury (?:yields?|securities|bills?|notes?|department)\b|\bsovereign debt\b|국채|재정/,
  ],
  [
    "energy",
    /\bcrude oil\b|\bbrent\b|\bwti\b|\bopec\b|\bnatural gas\b|\blng\b|\bpetroleum\b|\bgasoline\b|\bdistillate\b|\boil prices?\b|\benergy\b|\belectricity\b|원유|유가|천연가스|에너지/,
  ],
  ["sanctions", /\bsanctions?\b|\bsanctioned\b|\bembargo(?:es)?\b|\bofac\b|\bspecially designated\b|제재/],
];

const REGION_PATTERNS: ReadonlyArray<readonly [MacroRegion, RegExp]> = [
  [
    "us",
    /\b(?:united states|u\.s\.|usa|american|washington|fed|fomc|federal reserve|powell)\b|미국|연준|워싱턴/,
  ],
  [
    "euro-area",
    /\b(?:ecb|euro ?area|eurozone|european central bank|lagarde|eurosystem|euro ?group)\b|유로존|유럽중앙은행|유로화/,
  ],
  ["japan", /\b(?:boj|bank of japan|japan|japanese|ueda|tankan)\b|일본|일본은행|엔화/],
];

/** 글에 나온 거시 사안. 여러 개면 여러 개를 담는다 */
export function macroConceptsOf(text: string): Set<MacroConcept> {
  const lower = (text ?? "").toLowerCase();
  const out = new Set<MacroConcept>();
  if (!lower.trim()) return out;
  for (const [concept, re] of CONCEPT_PATTERNS) if (re.test(lower)) out.add(concept);
  return out;
}

/**
 * 대문자로만 쓰는 `US` — 소문자로 바꾸기 전 원문에서 본다. `let us`처럼 문장 속 `us`를 미국으로 읽지 않으려는 것.
 * ("US inflation"·"US CPI" 같은 예측시장 질문은 대문자로 쓴다.)
 */
const US_UPPER = /\bUS\b|\bU\.S\./;

/**
 * 글의 지역. 두 지역이 함께 나오면(미·일 공동 발표 같은 글) 어느 쪽 문서를 붙일지 정할 수 없으므로 null.
 * 지역을 못 읽은 글에는 기관 문서를 붙이지 않는다 — 다른 나라 중앙은행 성명이 근거 자리에 앉는 사고를 막는다.
 */
export function macroRegionOf(text: string): MacroRegion | null {
  const raw = text ?? "";
  if (!raw.trim()) return null;
  const lower = raw.toLowerCase();
  const hits = REGION_PATTERNS.filter(([region, re]) => (region === "us" && US_UPPER.test(raw) ? true : re.test(lower))).map(
    ([region]) => region,
  );
  return hits.length === 1 ? hits[0] : null;
}

/** 중앙은행 이름만으로는 문서를 남길 이유가 되지 않는다(연설 제목이 장소만 말하는 경우) */
export function hasSubstantiveConcept(concepts: ReadonlySet<MacroConcept>): boolean {
  for (const concept of concepts) if (concept !== "central-bank") return true;
  return false;
}

/** 사안을 문서 태그로 바꾼다(중복 없이, 중앙은행 자체는 태그 없음) */
export function conceptTopicsOf(concepts: ReadonlySet<MacroConcept>): string[] {
  const out: string[] = [];
  for (const concept of concepts) {
    const topic = CONCEPT_TOPIC[concept];
    if (topic) out.push(topic);
  }
  return out;
}

/** 두 사안 집합에 함께 있는 것 */
export function sharedConcepts(a: ReadonlySet<MacroConcept>, b: ReadonlySet<MacroConcept>): MacroConcept[] {
  const out: MacroConcept[] = [];
  for (const concept of a) if (b.has(concept)) out.push(concept);
  return out;
}
