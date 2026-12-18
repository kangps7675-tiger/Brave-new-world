/**
 * 미 상무부 산업안보국(BIS) 수출통제 문서 판별.
 *
 * 연방관보에는 상무부 문서가 관세·반덤핑·정보수집 공고까지 섞여 올라온다. 그중에서도
 * BIS가 낸 수출통제 규칙(Entity List 등재, EAR·15 CFR Part 744, 반도체·양자·첨단컴퓨팅
 * 통제, Foreign Direct Product·Military End-User 요건)만 따로 골라내는 순수 함수다.
 * 기관 이름만으로 BIS를 잡지 않고, 수출통제 신호가 함께 있을 때만 통과시킨다.
 * (예: BIS가 받은 Section 232 배터리·UAS 관세 의견 수렴 공고는 제외)
 */

export type BisExportControlTopic =
  | "entity-list"
  | "semiconductor"
  | "advanced-computing"
  | "quantum"
  | "foreign-direct-product"
  | "military-end-user"
  | "ear"
  | "export-control";

export type BisExportControlSignal = {
  matched: boolean;
  /** Entity List 등재·수정·삭제를 다루는 문서인가 */
  entityList: boolean;
  topics: BisExportControlTopic[];
  score: number;
};

export type BisExportControlInput = {
  title?: string | null;
  summary?: string | null;
  excerpt?: string | null;
  agency?: string | null;
};

/** BIS 기관명 — 연방관보 표기("Industry and Security Bureau")와 슬러그를 모두 읽는다 */
const BIS_AGENCY_RE = /\b(?:bureau of industry and security|industry and security bureau|industry-and-security-bureau)\b/i;
const BIS_ACRONYM_RE = /\bBIS\b/;

/** 절차성 사무 공고 — 제목에 이것이 있으면 수출통제 규칙이 아니다 */
const ROUTINE_RE = /\b(?:agency )?information collection(?:\s+activities)?\b|\bpaperwork reduction\b/i;

const ENTITY_LIST_RE = /\bentity list\b/i;
const EAR_RE = /\bexport administration regulations?\b|\bcommerce control list\b|\b15\s*CFR\s*(?:parts?\s*)?7\d{2}\b/i;
const EAR_ACRONYM_RE = /\bEAR\b/;

const EXPORT_CONTROL_RE = new RegExp(
  [
    "\\bexport (?:controls?|control|licensing|restrictions?|requirements?|privileges?|classification numbers?)\\b",
    "\\b(?:re-?exports?|deemed exports?|export privileges?|licensing requirements?)\\b",
    "\\b(?:unverified list|denied persons?(?: list)?|military end[- ]users?|military end[- ]uses?|affiliates rule|foreign direct product(?: rule)?)\\b",
    "\\b(?:adds?|adding|remov(?:es?|ing)|revis(?:es?|ing)|modif(?:y|ies|ying))\\b[^.]{0,80}\\bentity list\\b",
    "\\bentity list\\b[^.]{0,80}\\b(?:additions?|removals?|revisions?|modifications?)\\b",
  ].join("|"),
  "i",
);

const TOPIC_RULES: ReadonlyArray<readonly [BisExportControlTopic, RegExp]> = [
  ["semiconductor", /\bsemiconductors?\b|\bsemiconductor (?:manufacturing|equipment|technolog\w*|commodit\w*)\b/i],
  [
    "advanced-computing",
    /\badvanced (?:computing|semiconductors?|chips?)\b|\b(?:ai|artificial intelligence) (?:chips?|accelerators?|computing|models?|model weights)\b|\bhigh[- ]performance computing\b/i,
  ],
  ["quantum", /\bquantum\b/i],
  ["foreign-direct-product", /\bforeign direct product(?: rule)?\b/i],
  ["military-end-user", /\bmilitary end[- ]users?\b|\bmilitary end[- ]uses?\b|\bMEU\b/i],
];

function clean(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 기관명이 BIS(산업안보국)인가. 상무부 전체(관세·반덤핑 포함)는 BIS로 보지 않는다 */
export function isBisAgency(agency: string | null | undefined): boolean {
  const text = clean(agency);
  if (!text) return false;
  return BIS_AGENCY_RE.test(text) || BIS_ACRONYM_RE.test(text);
}

/**
 * 문서 한 건이 BIS 수출통제(Entity List·EAR·반도체·AI 통제)에 해당하는지 판정한다.
 *
 * - Entity List가 나오면 기관 표기가 없어도 통제 문서로 본다.
 * - 그 밖에는 BIS 문맥(BIS 기관명 또는 본문의 Bureau of Industry and Security)과
 *   EAR·수출통제 신호가 함께 있어야 한다.
 * - 정보수집 공고, Section 232 관세 의견 공고는 수출통제가 아니라 제외한다.
 */
export function detectBisExportControl(input: BisExportControlInput): BisExportControlSignal {
  const title = clean(input.title);
  const body = clean([input.summary, input.excerpt].filter(Boolean).join(" "));
  const text = `${title} ${body}`.trim();
  const agency = clean(input.agency);

  const empty: BisExportControlSignal = { matched: false, entityList: false, topics: [], score: 0 };
  if (!title && !body) return empty;
  if (ROUTINE_RE.test(title)) return empty;

  const entityList = ENTITY_LIST_RE.test(text);
  const ear = EAR_RE.test(text) || EAR_ACRONYM_RE.test(text);
  const exportControl = EXPORT_CONTROL_RE.test(text) || /\bFDPR?\b/.test(text);
  const bisContext = isBisAgency(agency) || BIS_AGENCY_RE.test(text);

  let score = 0;
  if (entityList) score += 4;
  if (ear) score += 2;
  if (exportControl) score += 2;
  if (bisContext) score += 1;

  const matched = entityList || (bisContext && (ear || exportControl));
  if (!matched) return empty;

  const topics: BisExportControlTopic[] = [];
  if (entityList) topics.push("entity-list");
  for (const [topic, re] of TOPIC_RULES) {
    if (re.test(text) && !topics.includes(topic)) topics.push(topic);
  }
  if (ear) topics.push("ear");
  if (exportControl) topics.push("export-control");

  return { matched: true, entityList, topics, score };
}
