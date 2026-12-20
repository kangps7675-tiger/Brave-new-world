/**
 * AI 출력 무근거 차단(No-Citation-No-Claim) 가드.
 *
 * 모델에 넘긴 원문·근거 데이터(sourceText)에 없는 것을 모델이 지어내지 못하게, 출력 직전에
 * 코드로 다시 검사한다. 프롬프트 지시는 모델이 언제든 어길 수 있으므로 마지막 그물을 코드에 둔다.
 *
 * 잡는 것
 *  1. 지어낸 URL — sourceText(또는 allowedUrls)에 없는 주소는 지운다. 주소만 남은 문장은 문장째 뺀다.
 *  2. 지어낸 출처 — 널리 인용되는 매체·기관 이름이 sourceText에 없는데 붙으면 "공개 자료"로 바꾼다.
 *  3. 지어낸 수치 — sourceText에 없는 숫자·퍼센트·날짜·시각을 단 문장은 문장째 뺀다.
 *     sourceText 숫자에서 바로 더하고 빼고 나눈 값과 반올림 값은 허용해 정상적인 계산·요약을 살린다.
 *  4. 미검증 단정 — "~로 확인됨", "입증되었다", "때문이다" 같은 단정 표현은 "미확인"·"추정" 쪽으로 중립화한다.
 *     "틀림없다", "명백하다"처럼 중립화가 문법을 깨는 표현은 문장을 뺀다.
 *
 * 한국어·영어 출력을 모두 다룬다. 순수 함수만 둔다(네트워크·React·Next 의존 없음).
 */

export type GroundingViolationKind =
  | "fabricated-url"
  | "fabricated-source"
  | "unsupported-number"
  | "unverified-claim";

export type GroundingViolation = {
  kind: GroundingViolationKind;
  /** 문제가 된 값(URL·숫자·출처 이름·단정 표현) */
  value: string;
  /** 바꿔 넣은 표현. 문장째 뺀 경우에는 없다 */
  replacement?: string;
  /** 위반이 있던 문장(최대 200자) */
  sentence?: string;
};

export type GroundingOptions = {
  /** 모델에 넘긴 원문·근거 데이터. 배열이면 줄바꿈으로 합친다 */
  sourceText: string | readonly string[];
  /** sourceText 밖에서 추가로 허용할 URL */
  allowedUrls?: readonly string[];
  /** sourceText 밖에서 추가로 허용할 수치 */
  allowedNumbers?: readonly number[];
  lang?: "ko" | "en";
  /** 기본 true. false면 수치 검사를 건너뛴다 */
  checkNumbers?: boolean;
  /** 기본 true. false면 URL 검사를 건너뛴다 */
  checkUrls?: boolean;
  /** 기본 true. false면 출처 이름 검사를 건너뛴다 */
  checkSources?: boolean;
  /** 기본 true. false면 단정 표현을 바꾸지 않는다 */
  neutralizeClaims?: boolean;
  /** 기본 true. false면 수치·URL이 걸린 문장을 빼지 않고 표시만 한다 */
  dropTaintedSentences?: boolean;
};

export type GroundingResult = {
  text: string;
  changed: boolean;
  violations: GroundingViolation[];
  droppedSentences: number;
};

type Harvest = {
  urls: Set<string>;
  urlHosts: Set<string>;
  dates: Set<string>;
  monthDays: Set<string>;
  times: Set<string>;
  numbers: number[];
};

/* ── 숫자 다듬기 ─────────────────────────────────────────────── */

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

const NUM_TOKEN = /(?<![A-Za-z0-9_])\d[\d,]*(?:\.\d+)?(?![A-Za-z0-9_])/g;
const ISO_DATE = /(?<![A-Za-z0-9])(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?![A-Za-z0-9])/g;
const KOREAN_FULL_DATE = /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/g;
const KOREAN_MONTH_DAY = /(?<!\d)(\d{1,2})월\s*(\d{1,2})일/g;
const TIME_TOKEN = /(?<![A-Za-z0-9])(\d{1,2}):(\d{2})(?![A-Za-z0-9])/g;

const EN_MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const EN_MONTH_FIRST = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/gi;
const EN_DAY_FIRST = /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?(?:,?\s+(\d{4}))?\b/gi;

function pad2(n: number | string): string {
  const v = typeof n === "number" ? n : Number(n);
  return String(v).padStart(2, "0");
}

function dateKey(y: string | number, m: string | number, d: string | number): string {
  return `${String(y)}-${pad2(m)}-${pad2(d)}`;
}

function monthDayKey(m: string | number, d: string | number): string {
  return `${pad2(m)}-${pad2(d)}`;
}

function timeKey(h: string | number, m: string | number): string {
  return `${pad2(h)}:${pad2(m)}`;
}

const KO_UNIT_MULT: Record<string, number> = { 천: 1_000, 만: 10_000, 억: 100_000_000, 조: 1_000_000_000_000 };
const EN_UNIT_MULT: Record<string, number> = {
  thousand: 1_000,
  million: 1_000_000,
  billion: 1_000_000_000,
  trillion: 1_000_000_000_000,
};

/** 숫자 토큰(이미 매치된 부분) 뒤에 붙은 단위(만·억·million 등)까지 읽어 실제 값으로 바꾼다. */
function valueAt(text: string, matchText: string, end: number): number {
  const raw = matchText.replace(/,/g, "");
  let value = Number(raw);
  if (!Number.isFinite(value)) return NaN;
  const rest = text.slice(end);
  const ko = /^\s?(만|억|조|천)(?!큼)/.exec(rest);
  if (ko) {
    const unit = ko[1]!;
    // "3만 원" 같은 금액·수량만 단위로 본다. "3만큼"·"3만이" 같은 조사 결합은 막는다
    const after = rest.slice(ko[0].length, ko[0].length + 1);
    if (!/[가는을를이은의에도로와과면은]/.test(after)) value *= KO_UNIT_MULT[unit]!;
  }
  const en = /^\s?(thousand|million|billion|trillion)\b/i.exec(rest);
  if (en) value *= EN_UNIT_MULT[en[1]!.toLowerCase()] ?? 1;
  return round6(value);
}

function addFormatted(set: Set<number>, value: number): void {
  if (!Number.isFinite(value)) return;
  const abs = Math.abs(value);
  if (abs > 1e15) return;
  set.add(round6(value));
  set.add(round6(Math.round(value * 10) / 10));
  set.add(Math.round(value));
  for (const unit of [10, 100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000]) {
    if (abs >= unit) set.add(Math.round(value / unit) * unit);
  }
}

/* ── URL ─────────────────────────────────────────────────────── */

const URL_CHARS = "^\\s<>\"'`()\\[\\]{}*，。、）】」』";
const ANY_URL = new RegExp(
  `(?:https?:\\/\\/|www\\.)[${URL_CHARS}]+|(?<![@\\w./-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:com|org|net|gov|mil|edu|int|io|co|kr|uk|jp|cn|ru|ua|de|fr|it|es|ca|au|in|br|nl|se|no|fi|pl|tr|il|ir|sa|ae|qa|tw|hk|sg|my|id|th|vn|ph|pk|eg|gr|ch|at|be|cz|ro|hu|pt|nz|za|mx|ar|cl|info|biz|news|media|tv|me|ai|app|dev|site|online|xyz|link|live)(?![a-z0-9-])(?:\\/[${URL_CHARS}]*)?`,
  "gi",
);

function trimUrlToken(raw: string): string {
  return raw.replace(/[.,;:!?。、]+$/u, "");
}

function urlKey(raw: string): string | null {
  let u = trimUrlToken(raw.trim());
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!host.includes(".")) return null;
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${host}${path}${parsed.search}`;
  } catch {
    return null;
  }
}

function addUrl(harvest: Harvest, raw: string): void {
  const key = urlKey(raw);
  if (!key) return;
  harvest.urls.add(key);
  harvest.urlHosts.add(key.split("/")[0]!);
}

function urlAllowed(key: string | null, harvest: Harvest): boolean {
  if (!key) return false;
  if (harvest.urls.has(key)) return true;
  // 경로 없는 루트 주소(예: state.gov)는 근거에 같은 호스트가 있으면 허용한다
  if (!key.includes("/")) return harvest.urlHosts.has(key);
  return false;
}

/* ── 출처 이름 ───────────────────────────────────────────────── */

type SourceGroup = { id: string; patterns: RegExp[] };

/** 널리 인용되는 매체·기관. 출력에 이름이 붙었는데 근거에 없으면 지어낸 출처로 본다. */
const SOURCE_GROUPS: SourceGroup[] = [
  { id: "Reuters", patterns: [/reuters/i, /로이터/] },
  { id: "Associated Press", patterns: [/\bAP\b/, /\bAssociated Press\b/i, /에이피통신/] },
  { id: "AFP", patterns: [/\bAFP\b/, /Agence France-Presse/i, /에이에프피/] },
  { id: "Bloomberg", patterns: [/bloomberg/i, /블룸버그/] },
  { id: "Wall Street Journal", patterns: [/\bWSJ\b/, /Wall Street Journal/i, /월스트리트\s?저널/] },
  { id: "Financial Times", patterns: [/\bFinancial Times\b/i, /파이낸셜\s?타임스/] },
  { id: "New York Times", patterns: [/\bNYT\b/, /New York Times/i, /뉴욕\s?타임스/] },
  { id: "Washington Post", patterns: [/Washington Post/i, /워싱턴\s?포스트/] },
  { id: "The Guardian", patterns: [/\bThe Guardian\b/i, /가디언/] },
  { id: "BBC", patterns: [/\bBBC\b/] },
  { id: "CNN", patterns: [/\bCNN\b/] },
  { id: "CNBC", patterns: [/\bCNBC\b/] },
  { id: "Al Jazeera", patterns: [/Al Jazeera/i, /알자지라/] },
  { id: "Politico", patterns: [/\bPolitico\b/i] },
  { id: "Axios", patterns: [/\bAxios\b/i] },
  { id: "Kyiv Post", patterns: [/Kyiv Post/i, /키이우\s?포스트|키예프\s?포스트/] },
  { id: "Ukrainska Pravda", patterns: [/Ukrainska Pravda/i, /우크라인스카\s?프라우다/] },
  { id: "Institute for the Study of War", patterns: [/\bISW\b/, /Institute for the Study of War/i, /전쟁연구소/] },
  { id: "CSIS", patterns: [/\bCSIS\b/] },
  { id: "RAND", patterns: [/\bRAND\b/] },
  { id: "RUSI", patterns: [/\bRUSI\b/] },
  { id: "IMF", patterns: [/\bIMF\b/, /International Monetary Fund/i, /국제통화기금/] },
  { id: "World Bank", patterns: [/World Bank/i, /세계은행/] },
  { id: "IAEA", patterns: [/\bIAEA\b/, /국제원자력기구/] },
  { id: "OPEC", patterns: [/\bOPEC\b/] },
  { id: "IEA", patterns: [/\bIEA\b/, /International Energy Agency/i, /국제에너지기구/] },
  { id: "NATO", patterns: [/\bNATO\b/, /나토/] },
  { id: "United Nations", patterns: [/\bUnited Nations\b/i, /\bU\.N\.\b/, /유엔/] },
  { id: "WHO", patterns: [/\bWHO\b/, /세계보건기구/] },
  { id: "TASS", patterns: [/\bTASS\b/, /타스통신/] },
  { id: "Xinhua", patterns: [/\bXinhua\b/i, /신화통신/] },
  { id: "Yonhap", patterns: [/\bYonhap\b/i, /연합뉴스/] },
];

function sourceInContext(group: SourceGroup, context: string): boolean {
  return group.patterns.some((re) => {
    re.lastIndex = 0;
    return re.test(context);
  });
}

function findUngroundedSources(sentence: string, context: string): { id: string; index: number; length: number }[] {
  const hits: { id: string; index: number; length: number }[] = [];
  for (const group of SOURCE_GROUPS) {
    if (sourceInContext(group, context)) continue;
    for (const re of group.patterns) {
      const global = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
      for (const m of sentence.matchAll(global)) {
        hits.push({ id: group.id, index: m.index ?? 0, length: m[0].length });
        break;
      }
    }
  }
  // 겹치면 긴 것만 남긴다
  hits.sort((a, b) => a.index - b.index || b.length - a.length);
  const out: typeof hits = [];
  for (const hit of hits) {
    if (out.some((o) => hit.index < o.index + o.length)) continue;
    out.push(hit);
  }
  return out;
}

/* ── 미검증 단정 표현 ─────────────────────────────────────────── */

type ClaimRule = {
  id: string;
  re: RegExp;
  action: "rewrite" | "drop";
  replacement?: string;
};

const KO_CLAIM_RULES: ClaimRule[] = [
  { id: "confirmed-formal", re: /확인(?:이)?\s*(?:되었|됐)습니다/g, action: "rewrite", replacement: "보도되었지만 아직 확인되지 않았습니다" },
  { id: "confirmed-plain", re: /확인(?:이)?\s*(?:되었|됐)다/g, action: "rewrite", replacement: "보도되었지만 아직 확인되지 않았다" },
  { id: "confirmed-noun", re: /확인됨/g, action: "rewrite", replacement: "보도됨(미확인)" },
  { id: "confirmed-present", re: /확인된다/g, action: "rewrite", replacement: "보도된다(미확인)" },
  { id: "proven-formal", re: /입증(?:이)?\s*(?:되었|됐)습니다/g, action: "rewrite", replacement: "보도되었지만 아직 입증되지 않았습니다" },
  { id: "proven-plain", re: /입증(?:이)?\s*(?:되었|됐)다/g, action: "rewrite", replacement: "보도되었지만 아직 입증되지 않았다" },
  { id: "proven-noun", re: /입증됨/g, action: "rewrite", replacement: "아직 입증되지 않음" },
  { id: "proven-verb", re: /입증한다/g, action: "rewrite", replacement: "시사한다" },
  { id: "proved-formal", re: /증명(?:이)?\s*(?:되었|됐)습니다/g, action: "rewrite", replacement: "보도되었지만 아직 증명되지 않았습니다" },
  { id: "proved-plain", re: /증명(?:이)?\s*(?:되었|됐)다/g, action: "rewrite", replacement: "보도되었지만 아직 증명되지 않았다" },
  { id: "proved-noun", re: /증명됨/g, action: "rewrite", replacement: "아직 증명되지 않음" },
  { id: "proved-verb", re: /증명한다/g, action: "rewrite", replacement: "시사한다" },
  { id: "revealed-formal", re: /밝혀졌습니다/g, action: "rewrite", replacement: "보도되었지만 아직 확인되지 않았습니다" },
  { id: "revealed-plain", re: /밝혀졌다/g, action: "rewrite", replacement: "보도되었지만 아직 확인되지 않았다" },
  { id: "revealed-noun", re: /밝혀짐/g, action: "rewrite", replacement: "보도됨(미확인)" },
  { id: "cause-formal", re: /때문입니다/g, action: "rewrite", replacement: "때문으로 추정됩니다" },
  { id: "cause-plain", re: /때문이다/g, action: "rewrite", replacement: "때문으로 추정된다" },
  { id: "reason-formal", re: /원인입니다/g, action: "rewrite", replacement: "원인일 가능성이 있습니다" },
  { id: "reason-plain", re: /원인이다/g, action: "rewrite", replacement: "원인일 가능성이 있다" },
  { id: "certainty-adverb", re: /확실히/g, action: "rewrite", replacement: "잠정적으로" },
  { id: "manifestly-adverb", re: /명백히/g, action: "rewrite", replacement: "잠정적으로" },
  // 빈도만 높이고 아무 사실도 더하지 않는 분위기 문구 — 문장째 빼고 근거 문장은 살린다
  { id: "escalation-cliche", re: /긴장(?:이|은|감이)?\s*(?:고조|격화|악화)(?:되고|되어|돼|된다|됐다|하고)\s*(?:있다|있습니다)?/g, action: "drop" },
  { id: "absolute-certain", re: /틀림없(?:다|습니다|이)|명백(?:하다|합니다)|확실(?:하다|합니다)/g, action: "drop" },
];

const EN_CLAIM_RULES: ClaimRule[] = [
  { id: "confirmed-present-perfect", re: /\bhas been confirmed\b/gi, action: "rewrite", replacement: "has been reported but not confirmed" },
  { id: "confirmed-present-perfect-plural", re: /\bhave been confirmed\b/gi, action: "rewrite", replacement: "have been reported but not confirmed" },
  { id: "confirmed-past", re: /\bwas confirmed\b/gi, action: "rewrite", replacement: "was reported but not confirmed" },
  { id: "confirmed-past-plural", re: /\bwere confirmed\b/gi, action: "rewrite", replacement: "were reported but not confirmed" },
  { id: "confirmed-present", re: /\bis confirmed\b/gi, action: "rewrite", replacement: "is reported but not confirmed" },
  { id: "confirmed-present-plural", re: /\bare confirmed\b/gi, action: "rewrite", replacement: "are reported but not confirmed" },
  { id: "verified-present-perfect", re: /\bhas been verified\b/gi, action: "rewrite", replacement: "has been reported but not independently verified" },
  { id: "verified-past", re: /\bwas verified\b/gi, action: "rewrite", replacement: "was reported but not independently verified" },
  { id: "verified-present", re: /\bis verified\b/gi, action: "rewrite", replacement: "is reported but not independently verified" },
  { id: "proven-present-perfect", re: /\bhas been proven\b/gi, action: "rewrite", replacement: "has not been proven" },
  { id: "proven-present", re: /\bis proven\b/gi, action: "rewrite", replacement: "is not proven" },
  { id: "proves-that", re: /\bproves that\b/gi, action: "rewrite", replacement: "may suggest that" },
  { id: "proved-that", re: /\bproved that\b/gi, action: "rewrite", replacement: "suggested that" },
  { id: "proves", re: /\bproves\b/gi, action: "rewrite", replacement: "may suggest" },
  { id: "proof-that", re: /\bis proof that\b/gi, action: "rewrite", replacement: "may suggest that" },
  { id: "clearly-demonstrates", re: /\bclearly demonstrates?\b/gi, action: "rewrite", replacement: "may suggest" },
  { id: "clearly-obviously", re: /\b(?:clearly|obviously)\b/gi, action: "rewrite", replacement: "apparently" },
  { id: "undoubtedly", re: /\bundoubtedly\b/gi, action: "rewrite", replacement: "possibly" },
  { id: "definitely", re: /\bdefinitely\b/gi, action: "rewrite", replacement: "possibly" },
  { id: "escalation-cliche-en", re: /\btensions?\s+(?:are|is)\s+(?:escalating|rising|mounting|heightening)\b/gi, action: "drop" },
];

/* ── 근거 수집 ───────────────────────────────────────────────── */

function stripForHarvest(text: string): string {
  let out = text.replace(ANY_URL, " ");
  out = out.replace(/\[\[?\s*\d+(?:\s*,\s*\d+)*\s*\]\]?/g, " ");
  out = out.replace(/\{\{q:\d+\}\}/g, " ");
  return out;
}

function harvestUrls(text: string, harvest: Harvest): void {
  const re = new RegExp(ANY_URL.source, ANY_URL.flags);
  for (const m of text.matchAll(re)) addUrl(harvest, m[0]);
}

function harvestDates(text: string, harvest: Harvest, numbers: number[]): void {
  for (const m of text.matchAll(new RegExp(ISO_DATE.source, "g"))) {
    const key = dateKey(m[1]!, m[2]!, m[3]!);
    harvest.dates.add(key);
    harvest.monthDays.add(monthDayKey(m[2]!, m[3]!));
    numbers.push(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  for (const m of text.matchAll(new RegExp(KOREAN_FULL_DATE.source, "g"))) {
    const key = dateKey(m[1]!, m[2]!, m[3]!);
    harvest.dates.add(key);
    harvest.monthDays.add(monthDayKey(m[2]!, m[3]!));
    numbers.push(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  for (const m of text.matchAll(new RegExp(KOREAN_MONTH_DAY.source, "g"))) {
    harvest.monthDays.add(monthDayKey(m[1]!, m[2]!));
  }
  for (const m of text.matchAll(new RegExp(EN_MONTH_FIRST.source, "gi"))) {
    const month = EN_MONTHS[m[1]!.toLowerCase().replace(/\./g, "")];
    const day = Number(m[2]);
    if (month && day >= 1 && day <= 31) {
      harvest.monthDays.add(monthDayKey(month, day));
      numbers.push(month, day);
      if (m[3]) {
        harvest.dates.add(dateKey(m[3], month, day));
        numbers.push(Number(m[3]));
      }
    }
  }
  for (const m of text.matchAll(new RegExp(EN_DAY_FIRST.source, "gi"))) {
    const day = Number(m[1]);
    const month = EN_MONTHS[m[2]!.toLowerCase().replace(/\./g, "")];
    if (month && day >= 1 && day <= 31) {
      harvest.monthDays.add(monthDayKey(month, day));
      numbers.push(month, day);
      if (m[3]) {
        harvest.dates.add(dateKey(m[3], month, day));
        numbers.push(Number(m[3]));
      }
    }
  }
  for (const m of text.matchAll(new RegExp(TIME_TOKEN.source, "g"))) {
    harvest.times.add(timeKey(m[1]!, m[2]!));
  }
}

function collectHarvest(sourceText: string | readonly string[], allowedUrls: readonly string[] = []): Harvest {
  const text = Array.isArray(sourceText) ? sourceText.join("\n") : String(sourceText);
  const harvest: Harvest = {
    urls: new Set(),
    urlHosts: new Set(),
    dates: new Set(),
    monthDays: new Set(),
    times: new Set(),
    numbers: [],
  };
  harvestUrls(text, harvest);
  for (const url of allowedUrls) addUrl(harvest, url);

  const clean = stripForHarvest(text);
  harvestDates(clean, harvest, harvest.numbers);
  for (const m of clean.matchAll(new RegExp(NUM_TOKEN.source, "g"))) {
    const value = valueAt(clean, m[0], (m.index ?? 0) + m[0].length);
    if (Number.isFinite(value)) harvest.numbers.push(value);
  }
  return harvest;
}

/** sourceText에 있는 URL + 추가 허용 URL을 정규화해 돌려준다. */
export function collectGroundedUrls(sourceText: string | readonly string[], allowedUrls: readonly string[] = []): string[] {
  return [...collectHarvest(sourceText, allowedUrls).urls];
}

/** sourceText 숫자와 거기서 바로 계산되는 값(합·차·평균·비율)·반올림 값을 허용 집합으로 만든다. */
export function collectGroundedNumbers(sourceText: string | readonly string[], allowedNumbers: readonly number[] = []): Set<number> {
  const harvest = collectHarvest(sourceText, []);
  const allowed = new Set<number>();
  const base: number[] = [];

  for (const value of harvest.numbers) {
    if (!Number.isFinite(value)) continue;
    addFormatted(allowed, value);
    if (value < 1900 || value > 2100) {
      if (value <= 1e12 && !base.includes(value)) base.push(value);
    } else {
      // 연도는 계산 재료에서 빼되 값 자체는 허용한다
      addFormatted(allowed, value);
    }
  }
  for (const value of allowedNumbers) {
    if (!Number.isFinite(value)) continue;
    addFormatted(allowed, value);
    if (value <= 1e12 && !base.includes(value)) base.push(value);
  }

  const pool = base.slice(0, 60);
  for (let i = 0; i < pool.length; i += 1) {
    for (let j = i + 1; j < pool.length; j += 1) {
      const a = pool[i]!;
      const b = pool[j]!;
      addFormatted(allowed, a + b);
      addFormatted(allowed, Math.abs(a - b));
      addFormatted(allowed, (a + b) / 2);
    }
  }
  return allowed;
}

/* ── 문장 검사 ───────────────────────────────────────────────── */

function maskWithSpaces(text: string, re: RegExp): string {
  return text.replace(re, (m) => " ".repeat(m.length));
}

/** 목록 번호·서수·수사적 열거("3가지")처럼 데이터가 아닌 숫자를 가린다 */
function maskNonDataNumbers(text: string): string {
  let out = text.replace(/^\s*\d{1,2}[.)]\s/, (m) => " ".repeat(m.length));
  out = maskWithSpaces(out, /제\s?\d+/g);
  out = maskWithSpaces(out, /\d+\s?(?:차|번째|주차|단계|항|장|절|호)(?![가-힣])/g);
  out = maskWithSpaces(out, /\d+\s?(?:가지|문단|문장|줄|항목|하원칙)/g);
  return out;
}

type NumberScan = { violations: GroundingViolation[] };

function scanNumbers(
  sentence: string,
  original: string,
  harvest: Harvest,
  allowedNumbers: Set<number>,
): NumberScan {
  const violations: GroundingViolation[] = [];
  let scan = maskWithSpaces(sentence, new RegExp(ANY_URL.source, ANY_URL.flags));
  scan = maskWithSpaces(scan, /\[\[?\s*\d+(?:\s*,\s*\d+)*\s*\]\]?/g);
  scan = maskWithSpaces(scan, /\{\{q:\d+\}\}/g);
  scan = maskNonDataNumbers(scan);

  // 날짜(연-월-일)는 통째로 본다 — "2026-12-20"처럼 하루만 바꿔 단 날조를 막는다
  const checkDate = (re: RegExp, toKey: (m: RegExpMatchArray) => string | null, set: Set<string>) => {
    scan = scan.replace(re, (full, ...args) => {
      const m = [full, ...args.slice(0, -2)] as unknown as RegExpMatchArray;
      const key = toKey(m);
      if (key && !set.has(key)) {
        violations.push({ kind: "unsupported-number", value: full.trim(), sentence: original.slice(0, 200) });
      }
      return " ".repeat(full.length);
    });
  };
  checkDate(
    new RegExp(ISO_DATE.source, "g"),
    (m) => dateKey(m[1]!, m[2]!, m[3]!),
    harvest.dates,
  );
  checkDate(
    new RegExp(KOREAN_FULL_DATE.source, "g"),
    (m) => dateKey(m[1]!, m[2]!, m[3]!),
    harvest.dates,
  );
  checkDate(
    new RegExp(KOREAN_MONTH_DAY.source, "g"),
    (m) => monthDayKey(m[1]!, m[2]!),
    harvest.monthDays,
  );
  // 영어 월 이름은 유지한 채 숫자(일·연도)를 검사한다 — "December 20"처럼 날조한 날을 잡는다
  for (const re of [new RegExp(EN_MONTH_FIRST.source, "gi"), new RegExp(EN_DAY_FIRST.source, "gi")]) {
    scan = scan.replace(re, (full, ...args) => {
      const m = [full, ...args.slice(0, -2)] as unknown as RegExpMatchArray;
      let month: number | undefined;
      let day: number | undefined;
      let year: string | undefined;
      if (Number.isNaN(Number(m[1]))) {
        // Month day[, year]
        month = EN_MONTHS[m[1]!.toLowerCase().replace(/\./g, "")];
        day = Number(m[2]);
        year = m[3];
      } else {
        // day Month [year]
        day = Number(m[1]);
        month = EN_MONTHS[m[2]!.toLowerCase().replace(/\./g, "")];
        year = m[3];
      }
      if (month && day) {
        if (!harvest.monthDays.has(monthDayKey(month, day))) {
          violations.push({ kind: "unsupported-number", value: full.trim(), sentence: original.slice(0, 200) });
        }
        if (year && !harvest.dates.has(dateKey(year, month, day))) {
          violations.push({ kind: "unsupported-number", value: full.trim(), sentence: original.slice(0, 200) });
        }
      }
      return " ".repeat(full.length);
    });
  }
  // 시각
  scan = scan.replace(new RegExp(TIME_TOKEN.source, "g"), (full, h: string, min: string) => {
    if (!harvest.times.has(timeKey(h, min))) {
      violations.push({ kind: "unsupported-number", value: full, sentence: original.slice(0, 200) });
    }
    return " ".repeat(full.length);
  });

  for (const m of scan.matchAll(new RegExp(NUM_TOKEN.source, "g"))) {
    const end = (m.index ?? 0) + m[0].length;
    const value = valueAt(scan, m[0], end);
    if (!Number.isFinite(value)) continue;
    if (!allowedNumbers.has(round6(value))) {
      violations.push({ kind: "unsupported-number", value: m[0], sentence: original.slice(0, 200) });
    }
  }
  return { violations };
}

/* ── 문장 하나 처리 ─────────────────────────────────────────── */

type SentenceOutcome = {
  text: string;
  drop: boolean;
  violations: GroundingViolation[];
};

function cleanAfterUrlRemoval(text: string): string {
  return text
    .replace(/\(\s*\)/g, "")
    .replace(/\[\s*\]/g, "")
    .replace(/\s+([.,;:!?。])/g, "$1")
    .replace(/[,;:·-]\s*(?=[.!?。]?$)/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const EMPTY_AFTER_URL_RE =
  /^(?:출처|원문|링크|참고|자세히\s*보기|더\s*보기|source|link|url|here|read more|see)\s*[:：]?\s*$/i;

function isSubstantive(text: string): boolean {
  const core = text.replace(/[\s\p{P}\p{S}]/gu, "");
  if (core.length < 8) return false;
  if (EMPTY_AFTER_URL_RE.test(text.trim())) return false;
  return true;
}

function processSentence(
  raw: string,
  harvest: Harvest,
  allowedNumbers: Set<number>,
  options: Required<
    Pick<GroundingOptions, "checkNumbers" | "checkUrls" | "checkSources" | "neutralizeClaims" | "dropTaintedSentences">
  > & { lang: "ko" | "en"; sourceJoined: string },
): SentenceOutcome {
  let sentence = raw.trim();
  if (!sentence) return { text: raw, drop: false, violations: [] };
  const original = sentence;
  const violations: GroundingViolation[] = [];
  let hardTaint = false;

  // 1) URL — 마크다운 링크는 라벨만 남긴다. 맨 주소를 지어낸 문장은 내용을 믿을 수 없어 통째로 뺀다
  if (options.checkUrls) {
    let dropWhole = false;
    const mdLink = /\[([^\]]{1,120})\]\(\s*((?:https?:\/\/|www\.)[^\s)]+)\s*\)/g;
    sentence = sentence.replace(mdLink, (full, label: string, url: string) => {
      const key = urlKey(url);
      if (urlAllowed(key, harvest)) return full;
      violations.push({ kind: "fabricated-url", value: trimUrlToken(url), sentence: original.slice(0, 200) });
      hardTaint = true;
      return label;
    });
    const urlRe = new RegExp(ANY_URL.source, ANY_URL.flags);
    sentence = sentence.replace(urlRe, (full) => {
      const token = trimUrlToken(full);
      const key = urlKey(token);
      if (urlAllowed(key, harvest)) return full;
      violations.push({ kind: "fabricated-url", value: token, sentence: original.slice(0, 200) });
      hardTaint = true;
      dropWhole = true;
      return "";
    });
    if (dropWhole) {
      return { text: "", drop: true, violations };
    }
    if (hardTaint) {
      sentence = cleanAfterUrlRemoval(sentence);
      if (!isSubstantive(sentence)) {
        return { text: "", drop: true, violations };
      }
      // 라벨만 남기고 문장이 살아남았으면 더는 오염된 문장이 아니다
      hardTaint = false;
    }
  }

  // 2) 출처 이름 — 근거에 없는 매체·기관 이름은 일반 표현으로 바꾼다
  if (options.checkSources) {
    const badSources = findUngroundedSources(sentence, options.sourceJoined);
    if (badSources.length > 0) {
      let out = "";
      let cursor = 0;
      for (const hit of badSources) {
        out += sentence.slice(cursor, hit.index);
        const replacement = options.lang === "en" ? "public sources" : "공개 자료";
        out += replacement;
        violations.push({
          kind: "fabricated-source",
          value: sentence.slice(hit.index, hit.index + hit.length),
          replacement,
          sentence: original.slice(0, 200),
        });
        cursor = hit.index + hit.length;
      }
      out += sentence.slice(cursor);
      sentence = out.replace(/\s{2,}/g, " ").trim();
    }
  }

  // 3) 수치 — 근거에 없고 계산으로도 나오지 않는 숫자가 있으면 문장을 뺀다
  if (options.checkNumbers) {
    const scan = scanNumbers(sentence, original, harvest, allowedNumbers);
    if (scan.violations.length > 0) {
      violations.push(...scan.violations);
      hardTaint = true;
    }
  }
  if (hardTaint && options.dropTaintedSentences) {
    return { text: "", drop: true, violations };
  }

  // 4) 미검증 단정 표현 — 중립 표현으로 바꾸거나 문장을 뺀다
  if (options.neutralizeClaims) {
    const rules = options.lang === "en" ? EN_CLAIM_RULES : KO_CLAIM_RULES;
    for (const rule of rules) {
      const re = new RegExp(rule.re.source, rule.re.flags.includes("g") ? rule.re.flags : `${rule.re.flags}g`);
      const matches = [...sentence.matchAll(re)];
      if (matches.length === 0) continue;
      if (rule.action === "drop") {
        for (const m of matches) {
          violations.push({ kind: "unverified-claim", value: m[0], sentence: original.slice(0, 200) });
        }
        return { text: "", drop: true, violations };
      }
      sentence = sentence.replace(re, () => {
        return rule.replacement ?? "";
      });
      for (const m of matches) {
        violations.push({
          kind: "unverified-claim",
          value: m[0],
          replacement: rule.replacement,
          sentence: original.slice(0, 200),
        });
      }
    }
    sentence = sentence.replace(/\s{2,}/g, " ").trim();
  }

  return { text: sentence, drop: false, violations };
}

function splitSentences(line: string): string[] {
  const parts = line.split(/(?<=[.!?。])\s+/);
  return parts.filter((p) => p.length > 0);
}

/**
 * 모델 출력 하나를 근거에 묶는다. 여러 문단·줄바꿈·목록 모양은 그대로 두고,
 * 문제가 있는 문장만 빼거나 표현을 바꾼다.
 */
export function sanitizeGroundedText(text: string, options: GroundingOptions): GroundingResult {
  if (!text) return { text, changed: false, violations: [], droppedSentences: 0 };
  const lang = options.lang ?? "ko";
  const sourceJoined = Array.isArray(options.sourceText)
    ? options.sourceText.join("\n")
    : String(options.sourceText);
  const harvest = collectHarvest(options.sourceText, options.allowedUrls ?? []);
  const allowedNumbers = collectGroundedNumbers(options.sourceText, options.allowedNumbers ?? []);
  for (const value of options.allowedNumbers ?? []) addFormatted(allowedNumbers, value);

  const opts = {
    lang,
    sourceJoined,
    checkNumbers: options.checkNumbers !== false,
    checkUrls: options.checkUrls !== false,
    checkSources: options.checkSources !== false,
    neutralizeClaims: options.neutralizeClaims !== false,
    dropTaintedSentences: options.dropTaintedSentences !== false,
  };

  const violations: GroundingViolation[] = [];
  let droppedSentences = 0;
  const lines = text.split("\n");
  const outLines: string[] = [];
  for (const line of lines) {
    if (!line.trim()) {
      outLines.push(line);
      continue;
    }
    const sentences = splitSentences(line);
    const kept: string[] = [];
    for (const sentence of sentences) {
      const outcome = processSentence(sentence, harvest, allowedNumbers, opts);
      violations.push(...outcome.violations);
      if (outcome.drop) {
        droppedSentences += 1;
        continue;
      }
      kept.push(outcome.text);
    }
    outLines.push(kept.join(" ").trim());
  }
  // 마지막에 빈 줄이 연달아 남지 않게 정리하되, 원래 문단 구조는 살린다
  const rebuilt = outLines
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const changed = rebuilt !== text;
  return { text: rebuilt, changed, violations, droppedSentences };
}

/** 하드 위반(지어낸 URL·출처·수치)이 있었는지 — 라우트가 폴백 여부를 정할 때 쓴다. */
export function hasHardGroundingViolation(violations: readonly GroundingViolation[]): boolean {
  return violations.some((v) => v.kind !== "unverified-claim");
}

/** 진단 로그용 요약 — 원문은 남기지 않고 위반 종류와 건수만 센다. */
export function summarizeGroundingViolations(violations: readonly GroundingViolation[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const v of violations) counts[v.kind] = (counts[v.kind] ?? 0) + 1;
  return counts;
}
