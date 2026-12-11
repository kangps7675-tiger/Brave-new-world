/**
 * 웹 사이드바 심층 보고서 — 한 사안을 정보기관 브리핑처럼 줄글로 읽는 글.
 *
 * 모바일 심층 보고서(`mobileApp/deepReport.ts`)가 카드와 표로 정리한 것을,
 * 넓은 화면에서는 샘플 PDF(`deep-report-sample-battlefield.md`)의 차례를 따라
 * 한 편의 글로 다시 쓴다.
 *
 *   1. 무슨 일이 있었나 (보도와 당사자 주장 구분)
 *   2. 독립 분석은 무엇이라고 하나 (기관 원문 인용)
 *   3. 큰 그림에서 기관들이 갈리는 곳
 *   4. 어디까지가 합의이고 어디부터가 쟁점인가
 *   5. 이 보고서를 쓴 쪽의 분석 (인용이 아니라 추론)
 *   6. 이 보고서의 한계
 *   출처 목록
 *
 * 원칙
 *  - 인용은 서버가 이미 확인한 문장만 쓴다. 모델은 인용문을 직접 쓰지 못하고 `{{q:3}}`
 *    표지만 쓴다. 조립 단계에서 그 표지를 원문 문장으로 바꾼다.
 *  - 번호표(`[[3]]`)에 없는 번호가 오면 그 글은 쓰지 않고 폴백으로 돌아간다.
 *  - 수치·날짜·기관명은 넘겨준 근거에 있는 것만 쓴다. 근거가 없으면 "자료 없음"이다.
 *  - 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */

import { scrubAiTells } from "@/lib/officialDocs/docBrief";

export type WebBriefLang = "ko" | "en";

export type WebBriefSectionId = "what" | "independent" | "divide" | "consensus" | "analysis";

/** 화면 차례 — 샘플 PDF와 같은 순서. 제목은 화면에서도 이 값을 쓴다 */
export const WEB_BRIEF_SECTIONS: { id: WebBriefSectionId; ko: string; en: string }[] = [
  { id: "what", ko: "무슨 일이 있었나", en: "What happened" },
  { id: "independent", ko: "독립 분석은 무엇이라고 하나", en: "What independent analysis says" },
  { id: "divide", ko: "큰 그림에서 기관들이 갈리는 곳", en: "Where institutions part ways" },
  { id: "consensus", ko: "어디까지가 합의이고 어디부터가 쟁점인가", en: "Consensus and dispute" },
  { id: "analysis", ko: "이 보고서를 쓴 쪽의 분석", en: "Our reading" },
];

export type WebBriefSourceKind = "news" | "official" | "research";

/** 본문 각주 한 줄. `n`이 본문 `[n]`과 출처 목록을 잇는다 */
export type WebBriefSource = {
  n: number;
  kind: WebBriefSourceKind;
  org: string;
  title: string;
  /** 화면에 쓰는 날짜 표기 (YYYY-MM-DD 또는 2026년 12월 9일) */
  date: string;
  url: string | null;
  /** 서버가 확인한 원문 문장. 없으면 null — 모델이 이 자리에 인용을 지어낼 수 없다 */
  quote: string | null;
  /** 인용 문장을 본문까지 확인했는가. 요약(RSS)에서만 뽑았으면 false */
  bodySeen: boolean;
};

export type WebBriefInput = {
  lang: WebBriefLang;
  anchorKind: "case" | "doc" | "research";
  title: string;
  /** 장소·발행처 같은 한 줄 */
  place: string;
  /** 사안 기준일 표기 */
  dateLabel: string;
  verdict: { label: string; tone: "confirmed" | "likely" | "nodata"; basis: string } | null;
  counts: {
    /** 교차 확인한 점 */
    checked: number;
    confirmed: number;
    likely: number;
    noData: number;
    /** 같은 사안을 다룬 보도 수 */
    articles: number;
    /** 맞물린 정부·국제기구 문서 수 */
    official: number;
    /** 맞물린 연구기관 글 수 */
    research: number;
  };
  /** 정부·국제기구 문서 — 제목과 주소, 요약만 넘긴다 */
  officialDocs: { org: string; title: string; date: string; url: string | null; summary: string | null }[];
  /** 연구기관 글 — quote는 서버가 확인한 문장만 */
  researchItems: { org: string; title: string; date: string; url: string | null; quote: string | null; bodySeen: boolean }[];
  /** 같은 사안을 다룬 보도 — 제목과 매체, 주소 */
  articles: { org: string; title: string; date: string; url: string | null; summary: string | null }[];
  /** 아직 비어 있는 칸 (확인하지 못한 것) */
  gaps: string[];
  /** 앞으로 확인할 신호 */
  checks: string[];
};

export type WebBriefBody = {
  /** 머리말 아래 두 줄 안의 핵심 판단 */
  thesis: string;
  /** 한 문단 요약 */
  summary: string;
  sections: { id: WebBriefSectionId; paragraphs: string[] }[];
  /** 이 보고서를 쓴 쪽이 앞으로 확인할 신호 3가지 */
  watch: string[];
  /** 이 보고서의 한계 — 불릿 */
  limits: string[];
};

export type WebBrief = WebBriefBody & {
  sources: WebBriefSource[];
  /** 이 글이 어디서 나왔는지 — 화면이 안내 문구를 고른다 */
  source: "claude" | "cache" | "fallback";
  generatedAt: string;
  /** 확인된 인용문이 붙은 출처 수 — 한계 문구에 쓴다 */
  quotedSources: number;
};

const MAX_TITLE = 300;
const MAX_PARAGRAPH = 1_600;
const MAX_SUMMARY = 1_600;
const MAX_THESIS = 400;
const MAX_LIMIT = 300;
const MAX_WATCH = 240;
const MAX_GAP = 300;
const MAX_BULLETS = 8;
export const MAX_SOURCES = 14;

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function hasUrl(value: string | null): value is string {
  return Boolean(value && /^https?:\/\//i.test(value));
}

/* ── 근거 목록 ───────────────────────────────────────────────── */

/**
 * 사안에 붙은 근거를 번호순으로 세운다. 보도 → 정부 문서 → 연구기관 순서다.
 * 같은 주소는 한 번만, 인용문이 있는 근거를 먼저 두어 모델이 인용할 자리를 앞에 보게 한다.
 */
export function webBriefSourcesOf(input: WebBriefInput): WebBriefSource[] {
  const out: WebBriefSource[] = [];
  const seen = new Set<string>();
  const push = (row: Omit<WebBriefSource, "n">) => {
    const key = row.url ?? `${row.kind}:${row.org}:${row.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...row, n: out.length + 1 });
  };

  for (const article of input.articles) {
    push({
      kind: "news",
      org: clean(article.org, 80) || (input.lang === "en" ? "Outlet" : "매체"),
      title: clean(article.title, MAX_TITLE),
      date: clean(article.date, 40),
      url: hasUrl(article.url) ? article.url : null,
      quote: null,
      bodySeen: false,
    });
  }
  for (const doc of input.officialDocs) {
    push({
      kind: "official",
      org: clean(doc.org, 80) || (input.lang === "en" ? "Issuer" : "발행처"),
      title: clean(doc.title, MAX_TITLE),
      date: clean(doc.date, 40),
      url: hasUrl(doc.url) ? doc.url : null,
      quote: null,
      bodySeen: false,
    });
  }
  for (const item of input.researchItems) {
    const quote = clean(item.quote, 600) || null;
    push({
      kind: "research",
      org: clean(item.org, 80) || (input.lang === "en" ? "Research group" : "연구기관"),
      title: clean(item.title, MAX_TITLE),
      date: clean(item.date, 40),
      url: hasUrl(item.url) ? item.url : null,
      quote,
      bodySeen: item.bodySeen && Boolean(quote),
    });
  }
  return out.slice(0, MAX_SOURCES).map((row, i) => ({ ...row, n: i + 1 }));
}

/* ── 프롬프트 ───────────────────────────────────────────────── */

export function buildWebBriefSystem(lang: WebBriefLang): string {
  if (lang === "en") {
    return `You write a deep briefing for a geopolitics desk, in the manner of an intelligence assessment. The reader is an informed non-specialist who wants to read, not skim.

FORM
- Prose only. No bullet lists, no tables, no headings inside paragraphs. Write 2 to 4 paragraphs for each numbered part.
- The tone is calm and specific: who said or did what, when, and how sure we are. Explain a term the first time you use it.
- Keep direct quotations in their original language. Do not translate a quotation and present it as a quotation.

EVIDENCE
- You may cite only the numbered sources given to you. Put the number in the text as [[3]]. Never invent a source number.
- To quote a source, write {{q:3}}. The original sentence is inserted at that place by the assembler. Quote only sources marked "quote verified". Never type a quotation yourself, and never put quotation marks around your own paraphrase.
- Say "reported" when a party claimed something and "confirmed" only when independent sources establish it. "A said X" and "X happened" are different sentences.
- Do not invent numbers, dates, names, units or document titles. If the sources do not support a point, write that the material is missing.
- Separate what is agreed from what is disputed. If the sources do not show a disagreement, say so instead of manufacturing one.

OUTPUT
Return one JSON object and nothing else:
{"thesis": string, "summary": string, "sections": {"what": string[], "independent": string[], "divide": string[], "consensus": string[], "analysis": string[]}, "watch": string[], "limits": string[]}
- "thesis": at most two sentences, the core judgement a reader should keep.
- "summary": one paragraph (3 to 5 sentences) that compresses the claim, the independent verification, and where institutions differ.
- "analysis": explicitly the author's inference from the evidence above, not a quoted claim. Start by saying it is an inference.
- "watch": exactly three signals to check next, each one sentence.
- "limits": two to five bullets. State how many sources were used, which period has no material, and whether only titles or summaries were read. "No material" never means "nothing happened".`;
  }
  return `당신은 지정학 데스크의 심층 보고서를 쓰는 분석가다. 정보기관 브리핑처럼 쓰되, 독자는 전문가가 아닌 성인이다. 훑어보는 표가 아니라 읽는 글을 쓴다.

형식
- 줄글만 쓴다. 번호 목록·표·소제목을 문단 안에 넣지 않는다. 각 장은 문단 2~4개로 쓴다.
- 담백하고 구체적으로 쓴다. 누가 언제 무엇을 말했는지, 얼마나 확인됐는지를 적는다. 전문용어는 처음 한 번 괄호로 뜻을 풀어 준다.
- 직접 인용은 원문 언어 그대로 둔다. 인용문을 한국어로 바꿔 따옴표 안에 넣지 않는다.

근거
- 번호가 붙은 근거만 인용할 수 있다. 본문에는 [[3]]처럼 번호표를 쓴다. 없는 번호를 만들지 않는다.
- 인용하려면 {{q:3}}이라고 쓴다. 그 자리에 확인된 원문 문장이 들어간다. "인용 확인"으로 표시된 근거에만 쓸 수 있다. 인용문을 직접 타이핑하지 않고, 내가 바꿔 쓴 말을 따옴표로 감싸지 않는다.
- 당사자가 주장한 것은 "보고했다·주장했다"로, 독립된 근거가 세운 것은 "확인됐다"로 구분한다. "A가 일어났다"와 "A가 일어났다고 말했다"는 다른 문장이다.
- 근거에 없는 수치·날짜·인물·문서 제목을 만들지 않는다. 근거가 받쳐 주지 못하는 판단은 "자료가 없다"고 쓴다.
- 합의된 지점과 갈리는 지점을 나눈다. 근거에 갈리는 대목이 없으면 억지로 만들지 말고 그렇다고 쓴다.
- 엠대시(—)를 연결어로 쓰지 않는다. "첫째/둘째"로 기계적으로 나열하지 않는다.

출력
JSON 객체 하나만 돌려준다.
{"thesis": string, "summary": string, "sections": {"what": string[], "independent": string[], "divide": string[], "consensus": string[], "analysis": string[]}, "watch": string[], "limits": string[]}
- "thesis": 두 문장 안. 독자가 가져갈 핵심 판단.
- "summary": 한 문단(3~5문장). 핵심 주장, 독립 검증 결과, 기관별 시각 차이를 압축한다.
- "analysis": 위 근거에서 이끌어 낸 작성자의 추론임을 첫 문장에서 밝힌다. 인용된 주장이 아니다.
- "watch": 앞으로 확인할 신호 세 가지. 각각 한 문장.
- "limits": 불릿 2~5개. 근거가 몇 건인지, 어느 기간 자료가 비었는지, 제목만 봤는지 요약만 봤는지 적는다. "자료가 없다"는 "아무 일도 없었다"가 아니라고 밝힌다.`;
}

export function buildWebBriefUser(input: WebBriefInput, sources: readonly WebBriefSource[]): string {
  const en = input.lang === "en";
  const lines = sources.map((s) => {
    const kind =
      s.kind === "news"
        ? en
          ? "news report"
          : "보도"
        : s.kind === "official"
          ? en
            ? "official document"
            : "정부·국제기구 문서"
          : en
            ? "research group"
            : "연구기관";
    if (s.quote) {
      return `[${s.n}] ${s.org} · ${kind} · ${s.date} · ${en ? "quote verified" : "인용 확인"} 「${s.title}」\n    ${s.quote}${s.url ? `\n    ${s.url}` : ""}`;
    }
    return `[${s.n}] ${s.org} · ${kind} · ${s.date} · ${en ? "title only" : "제목만 확인"} 「${s.title}」${s.url ? `\n    ${s.url}` : ""}`;
  });

  const head = en
    ? [
        `Matter: ${input.title}`,
        `Where: ${input.place || "unknown"} · When: ${input.dateLabel || "unknown"}`,
        input.verdict ? `Cross-check verdict: ${input.verdict.label} (${input.verdict.basis})` : "Cross-check verdict: none",
        `Counts: ${input.counts.checked} checkpoints, ${input.counts.confirmed} confirmed, ${input.counts.likely} likely, ${input.counts.noData} with no material. ${input.counts.articles} reports, ${input.counts.official} official documents, ${input.counts.research} research pieces.`,
      ]
    : [
        `사안: ${input.title}`,
        `장소: ${input.place || "미상"} · 시각: ${input.dateLabel || "미상"}`,
        input.verdict ? `교차 판정: ${input.verdict.label} (${input.verdict.basis})` : "교차 판정: 없음",
        `센 것: 확인할 점 ${input.counts.checked}개, 확인 ${input.counts.confirmed}, 유력 ${input.counts.likely}, 자료 없음 ${input.counts.noData}. 보도 ${input.counts.articles}건, 정부 문서 ${input.counts.official}건, 연구기관 글 ${input.counts.research}건.`,
      ];

  const tail: string[] = [];
  if (input.gaps.length > 0) {
    tail.push(en ? "Empty cells:" : "비어 있는 칸:");
    for (const gap of input.gaps.slice(0, 6)) tail.push(`- ${clean(gap, MAX_GAP)}`);
  }
  if (input.checks.length > 0) {
    tail.push(en ? "Signals the desk already listed:" : "이미 적어 둔 확인 지점:");
    for (const check of input.checks.slice(0, 6)) tail.push(`- ${clean(check, MAX_GAP)}`);
  }

  return `${head.join("\n")}\n\n${en ? "Sources you may use" : "쓸 수 있는 근거"}:\n${lines.join("\n")}\n${tail.length > 0 ? `\n${tail.join("\n")}` : ""}`;
}

/* ── 모델 응답 다듬기 ───────────────────────────────────────── */

const MARKER = /\[\[(\d{1,2})\]\]/g;
const QUOTE_TOKEN = /\{\{q:(\d{1,2})\}\}/g;

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * 따옴표 안의 문장이 근거에서 온 것인지 본다.
 * 확인된 원문 문장은 조립 단계에서 그대로 들어오므로 통과하고,
 * 모델이 직접 쓴 인용(영어 8단어 이상, 또는 15자 이상)은 거절한다.
 */
function unverifiedQuotes(text: string, sources: readonly WebBriefSource[]): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/[“"]([^”"]{15,})[”"]/g)) {
    const inner = m[1]!;
    const english = /[A-Za-z]/.test(inner) && wordCount(inner) >= 8;
    if (!english && inner.trim().length < 15) continue;
    if (!sources.some((s) => s.quote && s.quote.includes(inner))) found.push(inner);
  }
  return found;
}

/**
 * 본문의 번호표와 인용 표지를 실제 문장으로 바꾼다.
 * - 없는 번호는 `issues`에 남기고 표지를 지운다(지어낸 근거가 화면에 남지 않게).
 * - 인용 표지는 확인된 문장이 있는 근거에만 붙일 수 있다.
 */
export function assembleWebBriefText(
  raw: string,
  sources: readonly WebBriefSource[],
): { text: string; issues: string[] } {
  const byN = new Map(sources.map((s) => [s.n, s]));
  const issues: string[] = [];
  let text = raw;

  text = text.replace(QUOTE_TOKEN, (_full, digits: string) => {
    const n = Number(digits);
    const src = byN.get(n);
    if (!src || !src.quote) {
      issues.push(`quote-without-source:${n}`);
      return "";
    }
    return `“${src.quote}”[[${n}]]`;
  });

  text = text.replace(MARKER, (_full, digits: string) => {
    const n = Number(digits);
    if (!byN.has(n)) {
      issues.push(`unknown-marker:${n}`);
      return "";
    }
    return `[${n}]`;
  });

  return { text: text.replace(/\s{2,}/g, " ").trim(), issues };
}

function paragraphsOf(value: unknown, sources: readonly WebBriefSource[]): { paragraphs: string[]; issues: string[] } {
  if (!Array.isArray(value)) return { paragraphs: [], issues: ["missing-section"] };
  const paragraphs: string[] = [];
  const issues: string[] = [];
  for (const row of value.slice(0, 6)) {
    if (typeof row !== "string") continue;
    const plain = scrubAiTells(row)
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/^#{1,4}\s+/gm, "");
    const assembled = assembleWebBriefText(plain, sources);
    issues.push(...assembled.issues);
    if (assembled.text.length < 8) continue;
    if (unverifiedQuotes(assembled.text, sources).length > 0) issues.push("unverified-quote");
    paragraphs.push(assembled.text.slice(0, MAX_PARAGRAPH));
  }
  return { paragraphs, issues };
}

/**
 * 모델이 준 JSON을 화면 모양으로 다듬는다. 다섯 장이 다 서지 않으면 null이다.
 * 여기서 null이면 라우트가 폴백으로 돌아간다 — 빈 칸을 남기지 않는다.
 */
export function parseWebBriefResponse(
  text: string,
  sources: readonly WebBriefSource[],
): { brief: WebBriefBody; issues: string[] } | null {
  const body = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(body.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }

  const issues: string[] = [];
  const thesisRaw = clean(scrubAiTells(typeof raw.thesis === "string" ? raw.thesis : ""), MAX_THESIS);
  const summaryRaw = clean(scrubAiTells(typeof raw.summary === "string" ? raw.summary : ""), MAX_SUMMARY);
  if (!thesisRaw || !summaryRaw) return null;

  const thesis = assembleWebBriefText(thesisRaw, sources);
  const summary = assembleWebBriefText(summaryRaw, sources);
  issues.push(...thesis.issues, ...summary.issues);
  if (unverifiedQuotes(summary.text, sources).length > 0) issues.push("unverified-quote");
  if (summary.text.length < 40) return null;

  const rawSections = (raw.sections ?? {}) as Record<string, unknown>;
  const sections: { id: WebBriefSectionId; paragraphs: string[] }[] = [];
  for (const def of WEB_BRIEF_SECTIONS) {
    const built = paragraphsOf(rawSections[def.id], sources);
    issues.push(...built.issues);
    if (built.paragraphs.length === 0) return null;
    sections.push({ id: def.id, paragraphs: built.paragraphs });
  }

  const watch = Array.isArray(raw.watch)
    ? raw.watch
        .map((row) => clean(scrubAiTells(typeof row === "string" ? row : ""), MAX_WATCH))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  if (watch.length !== 3) return null;

  const limits = Array.isArray(raw.limits)
    ? raw.limits
        .map((row) => clean(scrubAiTells(typeof row === "string" ? row : ""), MAX_LIMIT))
        .filter(Boolean)
        .slice(0, MAX_BULLETS)
    : [];
  if (limits.length < 2) return null;

  return {
    brief: {
      thesis: thesis.text,
      summary: summary.text,
      sections,
      watch,
      limits,
    },
    issues,
  };
}

/* ── 규칙 폴백 ──────────────────────────────────────────────── */

/**
 * 모델을 못 쓰거나 응답이 규칙을 어겼을 때 같은 근거로 만드는 글.
 * 새 사실을 만들지 않고, 넘겨받은 판정·근거·공백만 문장으로 잇는다.
 * 인용은 확인된 연구기관 문장에만 붙는다.
 */
export function fallbackWebBrief(input: WebBriefInput, sources: readonly WebBriefSource[]): WebBriefBody {
  const en = input.lang === "en";
  const byKind = (kind: WebBriefSourceKind) => sources.filter((s) => s.kind === kind);
  const news = byKind("news");
  const official = byKind("official");
  const research = byKind("research");
  const quoted = research.filter((s) => s.quote);

  const verdictLine = input.verdict
    ? en
      ? `The cross-check verdict for this matter is "${input.verdict.label}". ${input.verdict.basis}`
      : `이 사안의 교차 판정은 '${input.verdict.label}'입니다. ${input.verdict.basis}`
    : en
      ? "No cross-check verdict has been recorded for this matter yet."
      : "이 사안에는 아직 교차 판정이 붙지 않았습니다.";

  const countLine = en
    ? `Of ${input.counts.checked} checkpoints, ${input.counts.confirmed} are confirmed, ${input.counts.likely} likely and ${input.counts.noData} have no material yet. We hold ${input.counts.articles} reports, ${input.counts.official} official documents and ${input.counts.research} research pieces.`
    : `확인할 점 ${input.counts.checked}개 가운데 확인 ${input.counts.confirmed}개, 유력 ${input.counts.likely}개, 자료가 없는 칸 ${input.counts.noData}개입니다. 보도 ${input.counts.articles}건, 정부·국제기구 문서 ${input.counts.official}건, 연구기관 글 ${input.counts.research}건을 근거로 삼았습니다.`;

  const summary = en
    ? `${input.title} ${verdictLine} ${countLine} This summary is assembled from the material we already hold, and it does not add a finding of its own.`
    : `${input.title}. ${verdictLine} ${countLine} 이 요약은 이미 받아 둔 자료만으로 이었고, 새로운 판정을 더하지 않습니다.`;

  const what: string[] = [];
  if (news.length > 0) {
    const first = news[0]!;
    what.push(
      en
        ? `The headline came from ${first.org}: "${first.title}"[${first.n}]. ${news.length > 1 ? `${news.length - 1} other outlets in our pool reported the same matter.` : "No other outlet in our pool carried it at the time of writing."} We have the headline and, where the feed supplied one, the summary. We have not read every full article.`
        : `이 사안은 ${first.org}가 "${first.title}"라고 전하면서 들어왔습니다[${first.n}]. 같은 사안을 다룬 보도가 우리 쪽에 ${news.length}건 있습니다. 제목과, 피드가 준 경우 요약까지 봤고 모든 기사 본문을 읽지는 못했습니다.`,
    );
    what.push(
      en
        ? "A report that a party made a claim is not the same as the claim being established. Where only one side is quoted, the other side's account is still missing."
        : "당사자가 그렇게 말했다는 보도와 그 일이 확인됐다는 것은 다른 문장입니다. 한쪽 발언만 실린 경우 반대쪽 설명은 아직 비어 있습니다.",
    );
  } else {
    what.push(
      en
        ? "No news report tied to this matter is in our pool, so this section has nothing to describe."
        : "이 사안에 맞물린 보도가 우리 쪽에 없어, 이 장에 적을 내용이 없습니다.",
    );
  }

  const independent: string[] = [];
  if (quoted.length > 0) {
    for (const src of quoted.slice(0, 3)) {
      independent.push(
        en
          ? `${src.org} wrote “${src.quote}” in "${src.title}"[${src.n}]. The sentence is quoted from the group's own text, and the rest of that text was not checked line by line.`
          : `${src.org}는 "${src.title}"에서 “${src.quote}”라고 썼습니다[${src.n}]. 그 기관이 쓴 문장을 그대로 옮겼고, 글 전체를 줄마다 대조하지는 않았습니다.`,
      );
    }
  } else if (research.length > 0) {
    independent.push(
      en
        ? `${research.length} research pieces are tied to this matter, but none of them carries a quote we could verify. We list their titles and links and draw no conclusion from the text.`
        : `이 사안에 붙은 연구기관 글은 ${research.length}건이지만, 확인된 인용문이 없습니다. 제목과 주소만 실었고 본문에서 결론을 끌어내지 않았습니다.`,
    );
  } else {
    independent.push(
      en
        ? "No independent research piece is tied to this matter yet. That is a gap in our collection, not evidence that no analysis exists."
        : "이 사안에 붙은 독립 연구기관 글이 아직 없습니다. 우리 수집이 비었다는 뜻이지, 세상에 분석이 없다는 뜻이 아닙니다.",
    );
  }
  if (official.length > 0) {
    independent.push(
      en
        ? `${official.length} official documents from governments or international bodies are attached. They are the issuers' own words, so they tell us what a party says, not whether it is true.`
        : `정부·국제기구 문서 ${official.length}건이 붙어 있습니다. 발행처가 직접 쓴 글이라, 당사자가 무엇을 말하는지는 알려 주지만 그것이 사실인지는 말해 주지 않습니다.`,
    );
  }

  const divide: string[] = [];
  if (research.length >= 2) {
    divide.push(
      en
        ? "The research pieces we hold do not line up into two clear camps that this material can prove. Their emphases differ, but we do not rank which reading has the stronger evidence."
        : "받아 둔 연구기관 글은 이 자료만으로 둘로 갈라 세울 만큼 뚜렷하지 않습니다. 강조점은 다르지만 어느 해석이 더 강한 근거를 가졌는지는 이 글에서 판정하지 않습니다.",
    );
  } else {
    divide.push(
      en
        ? "There is not enough independent material here to show where institutions part ways. We do not manufacture a disagreement to fill the section."
        : "기관들이 갈리는 지점을 보여 줄 만큼 독립 자료가 모이지 않았습니다. 장을 채우려고 갈등을 만들지 않습니다.",
    );
  }

  const consensus: string[] = [];
  consensus.push(countLine);
  if (input.gaps.length > 0) {
    consensus.push(
      en
        ? `What is not settled is listed as an empty cell, not as a denial: ${input.gaps.slice(0, 3).join("; ")}.`
        : `아직 정해지지 않은 것은 부정이 아니라 빈칸으로 적었습니다. ${input.gaps.slice(0, 3).join(", ")}.`,
    );
  }
  if (input.checks.length > 0) {
    consensus.push(
      en
        ? `The desk had already marked these points to check: ${input.checks.slice(0, 3).join("; ")}.`
        : `데스크가 이미 확인 지점으로 적어 둔 것은 ${input.checks.slice(0, 3).join(", ")}입니다.`,
    );
  }

  const watch = (input.checks.length > 0 ? input.checks : input.gaps)
    .slice(0, 3)
    .map((row) => clean(row, MAX_WATCH));
  while (watch.length < 3) {
    watch.push(
      en
        ? "A later independent report on this matter, from a source not listed here."
        : "여기 없는 출처에서 이 사안을 다룬 독립 보도가 나오는지.",
    );
  }

  const analysis = [
    en
      ? "This part is our inference, not a quoted claim. Read it as a direction to watch, not as a finding."
      : "이 부분은 인용된 주장이 아니라 작성자의 추론입니다. 판정이 아니라 지켜볼 방향으로 읽어 주세요.",
    en
      ? `From what is above, the matter turns on whether independent material appears for the empty cells. ${watch[0] ?? ""}`
      : `위 근거에서 이어지는 판단은, 비어 있는 칸에 독립 자료가 붙는지에 이 사안의 방향이 달려 있다는 것입니다. ${watch[0] ?? ""}`,
  ];

  const limits: string[] = [];
  limits.push(
    en
      ? `Built from ${sources.length} sources: ${news.length} reports, ${official.length} official documents, ${research.length} research pieces. ${quoted.length} of them carry a quote we could verify.`
      : `근거 ${sources.length}건으로 썼습니다. 보도 ${news.length}건, 정부·국제기구 문서 ${official.length}건, 연구기관 글 ${research.length}건이고, 확인된 인용문이 붙은 근거는 ${quoted.length}건입니다.`,
  );
  limits.push(
    en
      ? "Only headlines, summaries and verified quotes were read. Full article text was not checked, so a nuance inside an article may be missing here."
      : "제목·요약과 확인된 인용문만 봤습니다. 기사 본문 전체를 대조하지 않아, 본문 안의 뉘앙스는 빠져 있을 수 있습니다.",
  );
  limits.push(
    en
      ? "A period with no material is written as no material. It does not mean that nothing happened."
      : "자료가 없는 기간은 '자료가 없다'로 적었습니다. 아무 일도 없었다는 뜻이 아닙니다.",
  );
  if (input.gaps.length > 0) {
    limits.push(
      en
        ? `${input.gaps.length} checkpoints had no material at the time of writing.`
        : `쓰는 시점에 근거가 없던 확인 지점이 ${input.gaps.length}개입니다.`,
    );
  }

  return {
    thesis: verdictLine,
    summary,
    sections: [
      { id: "what", paragraphs: what },
      { id: "independent", paragraphs: independent },
      { id: "divide", paragraphs: divide },
      { id: "consensus", paragraphs: consensus },
      { id: "analysis", paragraphs: analysis },
    ],
    watch,
    limits,
  };
}

/* ── 요청 다듬기 ───────────────────────────────────────────── */

function strings(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => clean(row, max)).filter(Boolean).slice(0, 10);
}

/**
 * 화면이 보낸 본문을 서버가 쓸 수 있는 모양으로 줄인다.
 * 크기 제한은 라우트에서 하고, 여기서는 값의 모양과 길이만 본다.
 */
export function sanitizeWebBriefInput(body: unknown): WebBriefInput | null {
  if (!body || typeof body !== "object") return null;
  const row = body as Record<string, unknown>;
  const lang = row.lang === "en" ? "en" : row.lang === "ko" ? "ko" : null;
  if (!lang) return null;
  const anchorKind =
    row.anchorKind === "case" || row.anchorKind === "doc" || row.anchorKind === "research" ? row.anchorKind : null;
  if (!anchorKind) return null;
  const title = clean(row.title, MAX_TITLE);
  if (!title) return null;

  const countsRaw = (row.counts ?? {}) as Record<string, unknown>;
  const int = (value: unknown, max = 9999) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0;
  };
  const counts = {
    checked: int(countsRaw.checked, 99),
    confirmed: int(countsRaw.confirmed, 99),
    likely: int(countsRaw.likely, 99),
    noData: int(countsRaw.noData, 99),
    articles: int(countsRaw.articles, 99),
    official: int(countsRaw.official, 99),
    research: int(countsRaw.research, 99),
  };

  const verdictRaw = (row.verdict ?? null) as Record<string, unknown> | null;
  const verdictTone: "confirmed" | "likely" | "nodata" | null =
    verdictRaw?.tone === "confirmed" || verdictRaw?.tone === "likely" || verdictRaw?.tone === "nodata"
      ? verdictRaw.tone
      : null;
  const verdict =
    verdictRaw && verdictTone
      ? {
          label: clean(verdictRaw.label, 40),
          tone: verdictTone,
          basis: clean(verdictRaw.basis, 400),
        }
      : null;

  const officialDocs = Array.isArray(row.officialDocs)
    ? row.officialDocs
        .slice(0, 8)
        .map((item) => {
          const doc = (item ?? {}) as Record<string, unknown>;
          return {
            org: clean(doc.org, 80),
            title: clean(doc.title, MAX_TITLE),
            date: clean(doc.date, 40),
            url: clean(doc.url, 500) || null,
            summary: clean(doc.summary, 600) || null,
          };
        })
        .filter((doc) => doc.title)
    : [];

  const researchItems = Array.isArray(row.researchItems)
    ? row.researchItems
        .slice(0, 8)
        .map((item) => {
          const piece = (item ?? {}) as Record<string, unknown>;
          const quote = clean(piece.quote, 600) || null;
          return {
            org: clean(piece.org, 80),
            title: clean(piece.title, MAX_TITLE),
            date: clean(piece.date, 40),
            url: clean(piece.url, 500) || null,
            quote,
            bodySeen: piece.bodySeen === true && Boolean(quote),
          };
        })
        .filter((piece) => piece.title)
    : [];

  const articles = Array.isArray(row.articles)
    ? row.articles
        .slice(0, 8)
        .map((item) => {
          const article = (item ?? {}) as Record<string, unknown>;
          return {
            org: clean(article.org, 80),
            title: clean(article.title, MAX_TITLE),
            date: clean(article.date, 40),
            url: clean(article.url, 500) || null,
            summary: clean(article.summary, 600) || null,
          };
        })
        .filter((article) => article.title)
    : [];

  return {
    lang,
    anchorKind,
    title,
    place: clean(row.place, 120),
    dateLabel: clean(row.dateLabel, 60),
    verdict,
    counts,
    officialDocs,
    researchItems,
    articles,
    gaps: strings(row.gaps, MAX_GAP).slice(0, 8),
    checks: strings(row.checks, MAX_GAP).slice(0, 8),
  };
}

/** 캐시·중복 요청 열쇠 — 사안과 근거 주소가 같으면 같은 글이다 */
export function webBriefKey(input: WebBriefInput, sources: readonly WebBriefSource[]): string {
  const parts = [
    input.lang,
    input.anchorKind,
    input.title,
    input.dateLabel,
    input.counts.checked,
    input.counts.articles,
    input.counts.official,
    input.counts.research,
    ...sources.map((s) => `${s.n}:${s.url ?? s.title}:${s.quote ? s.quote.length : 0}`),
  ];
  const text = parts.join("|");
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `webbrief:${(hash >>> 0).toString(36)}:${text.length}`;
}

/** 화면이 머리말에 쓰는 두 줄 판단 — 폴백은 판정 근거, 모델 글은 thesis */
export function briefThesisOrNull(brief: Pick<WebBriefBody, "thesis">): string | null {
  const text = brief.thesis.trim();
  return text ? text : null;
}

/** 출처 한 줄 표기 — 「[1] 매체, "제목", 날짜, URL」 */
export function sourceLine(source: WebBriefSource, lang: WebBriefLang): string {
  const en = lang === "en";
  const url = source.url ?? (en ? "no original link" : "원문 없음");
  const date = source.date || (en ? "date unknown" : "날짜 미상");
  return `[${source.n}] ${source.org}, “${source.title}”, ${date}, ${url}`;
}
