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
 * 장기 사안(`anchorKind: "issue"`)도 같은 차례로 쓴다. 속보 한 건 대신 몇 달~몇 해 쌓인 공식 문서·연구기관 글이
 * 근거가 되고, 교차 판정 대신 쌓인 자료를 센 문장(`facts`)을 넘긴다.
 *
 * 원칙
 *  - 인용은 서버가 이미 확인한 문장만 쓴다. 모델은 인용문을 직접 쓰지 못하고 `{{q:3}}`
 *    표지만 쓴다. 조립 단계에서 그 표지를 원문 문장으로 바꾼다.
 *  - 번호표(`[[3]]`)에 없는 번호가 오면 그 글은 쓰지 않고 폴백으로 돌아간다.
 *  - 수치·날짜·기관명은 넘겨준 근거에 있는 것만 쓴다. 근거가 없으면 "자료 없음"이다.
 *  - 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */

import { hasBatchim, josa } from "@/lib/koreanJosa";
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
  /** 발행처·피드가 붙인 요약(보도·공식 문서). 모델과 규칙 글이 「무슨 일이 있었나」를 채울 때 읽는다 */
  summary?: string | null;
};

export type WebBriefInput = {
  lang: WebBriefLang;
  anchorKind: "case" | "doc" | "research" | "issue";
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
  /** 장기 사안: 쌓인 자료를 센 문장(흐름·발행처·다른 사안과 얽힘). 예측이 아니다 */
  facts?: string[];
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
const MAX_FACT = 400;
const MAX_FACTS = 8;
const MAX_SOURCE_SUMMARY = 400;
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
      summary: clean(article.summary, MAX_SOURCE_SUMMARY) || null,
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
      summary: clean(doc.summary, MAX_SOURCE_SUMMARY) || null,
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
    const summary = s.summary ? `\n    ${en ? "Summary from the issuer or feed" : "발행처·피드 요약"}: ${s.summary}` : "";
    return `[${s.n}] ${s.org} · ${kind} · ${s.date} · ${en ? "title only" : "제목만 확인"} 「${s.title}」${summary}${s.url ? `\n    ${s.url}` : ""}`;
  });

  const facts = (input.facts ?? []).map((row) => clean(row, MAX_FACT)).filter(Boolean).slice(0, MAX_FACTS);
  if (input.anchorKind === "issue") {
    const issueHead = en
      ? [
          `Long-running issue: ${input.title}`,
          `Scope: ${input.place || "unknown"} · Material period: ${input.dateLabel || "unknown"}`,
          "This is not a single event. It is an issue that has run for months or years. Write where it stands now and how the recent material moves it, not the story of one incident.",
          '- "What happened": what the recent official documents and research pieces show has happened lately, in date order, kept apart from what a party only claims.',
          '- "Where institutions part ways" and "consensus": compare how the research groups read the same issue. If they do not disagree in this material, say so.',
          '- "Our reading": the inference about where the issue is heading, from this material only, stated as an inference.',
          "Counted facts (these are counts of the material we hold, not findings):",
          ...facts.map((row) => `- ${row}`),
        ]
      : [
          `장기 사안: ${input.title}`,
          `범위: ${input.place || "미상"} · 자료 기간: ${input.dateLabel || "미상"}`,
          "사건 한 건이 아니라 몇 달~몇 해 이어지는 사안이다. 사건 하나의 경위가 아니라, 이 사안이 지금 어디에 와 있고 최근 자료가 그 흐름을 어떻게 움직였는지를 쓴다.",
          "- 「무슨 일이 있었나」: 최근 공식 문서와 연구기관 글이 보여 주는 최근 일을 날짜 순서로 쓰고, 당사자가 주장만 한 것과 나눈다.",
          "- 「기관들이 갈리는 곳」과 「합의와 쟁점」: 연구기관들이 같은 사안을 어떻게 다르게 읽는지 견준다. 이 자료에서 갈리지 않으면 그렇다고 쓴다.",
          "- 「이 보고서를 쓴 쪽의 분석」: 이 자료만으로 사안이 어디로 가는지 추론하고, 추론이라고 밝힌다.",
          "센 것(쌓인 자료를 센 값이고 판정이 아니다):",
          ...facts.map((row) => `- ${row}`),
        ];
    return `${issueHead.join("\n")}\n\n${en ? "Sources you may use" : "쓸 수 있는 근거"}:\n${lines.join("\n")}\n`;
  }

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
    // 확인된 원문 문장이거나, 근거 글의 제목을 그대로 옮긴 경우만 통과한다(제목도 그 글이 쓴 말이다)
    const verified = sources.some((s) => (s.quote && s.quote.includes(inner)) || (s.title && s.title.includes(inner.trim())) || (s.summary && s.summary.includes(inner.trim())));
    if (!verified) found.push(inner);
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

/** 문장 끝(마침표 뒤, 번호표가 붙어 있으면 그 뒤)에서 자른다 */
const SENTENCE_END = /(?<=[.!?。](?:\[\[\d{1,2}\]\])*)\s+/;

function plainOf(row: string): string {
  return scrubAiTells(row)
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#{1,4}\s+/gm, "");
}

/**
 * 문장마다 번호표·인용 표지를 조립하고, 규칙을 어긴 문장만 뺀다.
 * 없는 번호를 단 문장, 근거 없는 인용 표지, 확인되지 않은 직접 인용이 든 문장은 지어냈을 수 있어 통째로 뺀다.
 * 예전에는 한 문장 때문에 글 전체를 버려, 화면이 규칙 글로 떨어지는 일이 잦았다.
 */
function keptSentences(raw: string, sources: readonly WebBriefSource[]): { text: string; issues: string[] } {
  const kept: string[] = [];
  const issues: string[] = [];
  for (const sentence of raw.split(SENTENCE_END)) {
    if (!sentence.trim()) continue;
    const assembled = assembleWebBriefText(sentence, sources);
    if (assembled.issues.length > 0) {
      issues.push(...assembled.issues);
      continue;
    }
    if (unverifiedQuotes(assembled.text, sources).length > 0) {
      issues.push("unverified-quote");
      continue;
    }
    kept.push(assembled.text);
  }
  return { text: kept.join(" ").trim(), issues };
}

function paragraphsOf(value: unknown, sources: readonly WebBriefSource[]): { paragraphs: string[]; issues: string[] } {
  if (!Array.isArray(value)) return { paragraphs: [], issues: ["missing-section"] };
  const paragraphs: string[] = [];
  const issues: string[] = [];
  for (const row of value.slice(0, 6)) {
    if (typeof row !== "string") continue;
    const built = keptSentences(plainOf(row), sources);
    issues.push(...built.issues);
    if (built.text.length < 8) continue;
    paragraphs.push(built.text.slice(0, MAX_PARAGRAPH));
  }
  return { paragraphs, issues };
}

function fillTo<T>(rows: T[], n: number, filler: T): T[] {
  const out = rows.slice(0, n);
  while (out.length < n) out.push(filler);
  return out;
}

/**
 * 모델이 준 JSON을 화면 모양으로 다듬는다.
 * 규칙을 어긴 문장은 빼고 `issues`에 남긴다. 다섯 장 가운데 하나라도 비거나 요약이 너무 짧으면 null이다.
 * 여기서 null이면 라우트가 폴백으로 돌아간다 — 빈 칸을 남기지 않는다.
 */
export function parseWebBriefResponse(
  text: string,
  sources: readonly WebBriefSource[],
  lang: WebBriefLang = "ko",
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
  const thesisRaw = clean(plainOf(typeof raw.thesis === "string" ? raw.thesis : ""), MAX_THESIS);
  const summaryRaw = clean(plainOf(typeof raw.summary === "string" ? raw.summary : ""), MAX_SUMMARY);
  if (!thesisRaw || !summaryRaw) return null;

  const thesis = keptSentences(thesisRaw, sources);
  const summary = keptSentences(summaryRaw, sources);
  issues.push(...thesis.issues, ...summary.issues);
  if (!thesis.text || summary.text.length < 40) return null;

  const rawSections = (raw.sections ?? {}) as Record<string, unknown>;
  const sections: { id: WebBriefSectionId; paragraphs: string[] }[] = [];
  for (const def of WEB_BRIEF_SECTIONS) {
    const built = paragraphsOf(rawSections[def.id], sources);
    issues.push(...built.issues);
    if (built.paragraphs.length === 0) return null;
    sections.push({ id: def.id, paragraphs: built.paragraphs });
  }

  const en = lang === "en";
  const watchRows = Array.isArray(raw.watch)
    ? raw.watch.map((row) => clean(scrubAiTells(typeof row === "string" ? row : ""), MAX_WATCH)).filter(Boolean)
    : [];
  if (watchRows.length < 2) return null;
  const watch = fillTo(
    watchRows,
    3,
    en ? "A later independent report on this matter, from a source not listed here." : "여기 없는 출처에서 이 사안을 다룬 독립 보도가 나오는지.",
  );

  const limitRows = Array.isArray(raw.limits)
    ? raw.limits
        .map((row) => clean(scrubAiTells(typeof row === "string" ? row : ""), MAX_LIMIT))
        .filter(Boolean)
        .slice(0, MAX_BULLETS)
    : [];
  const limits =
    limitRows.length >= 2
      ? limitRows
      : [
          ...limitRows,
          en
            ? "Only headlines, summaries and verified quotes were read, so a nuance inside a full text may be missing."
            : "제목·요약과 확인된 인용문만 봤습니다. 원문 전체를 대조하지 않아, 본문 안의 뉘앙스는 빠져 있을 수 있습니다.",
        ];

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

  const issue = input.anchorKind === "issue";
  const facts = (input.facts ?? []).map((row) => clean(row, MAX_FACT)).filter(Boolean);

  const summaryOf = (s: WebBriefSource) => {
    const text = clean(s.summary, 280);
    if (!text) return "";
    return /[.!?。]$/.test(text) ? text : `${text}.`;
  };
  const cite = (s: WebBriefSource) =>
    en ? `${s.org}'s "${s.title}"${s.date ? ` (${s.date})` : ""}[${s.n}]` : `${s.date ? `${s.date} ` : ""}${s.org}의 「${s.title}」[${s.n}]`;
  const orgsOf = (rows: readonly WebBriefSource[]) => [...new Set(rows.map((s) => s.org))];
  /** 따옴표로 옮긴 제목 뒤의 「라고/이라고」 */
  const said = (title: string) => (hasBatchim(title) ? "이라고" : "라고");
  const sentence = (row: string) => {
    const text = row.trim().replace(/[.。]+$/, "");
    return text ? `${text}.` : "";
  };
  const shortQuote = quoted.find((s) => (s.quote ?? "").length <= 220) ?? null;

  const verdictLine = input.verdict
    ? en
      ? `The cross-check verdict for this matter is "${input.verdict.label}". ${input.verdict.basis}`
      : `이 사안의 교차 판정은 '${input.verdict.label}'입니다. ${input.verdict.basis}`
    : null;

  const countLine = en
    ? `We hold ${news.length} reports, ${official.length} official documents and ${research.length} research pieces on it.`
    : `보도 ${news.length}건, 정부·국제기구 문서 ${official.length}건, 연구기관 글 ${research.length}건을 묶었습니다.`;

  const lead = news[0] ?? official[0] ?? research[0] ?? null;
  const leadLine = !lead
    ? ""
    : lead.kind === "news"
      ? en
        ? `${lead.org} reported "${lead.title}"[${lead.n}].`
        : `${josa(lead.org, "이/가")} "${lead.title}"${said(lead.title)} 보도했습니다[${lead.n}].`
      : en
        ? `The latest piece is ${cite(lead)}.`
        : `가장 최근 자료는 ${cite(lead)}입니다.`;

  const thesis =
    verdictLine ??
    (issue
      ? en
        ? `${input.title} is a long-running issue, so this report follows the material that has built up on it instead of a single verdict.`
        : `${josa(input.title, "은/는")} 장기 사안이라, 판정 한 줄 대신 최근에 쌓인 자료를 따라 씁니다.`
      : leadLine ||
        (en ? "No cross-check verdict has been recorded for this matter yet." : "이 사안에는 아직 교차 판정이 붙지 않았습니다."));

  const summaryParts: string[] = [];
  if (issue) summaryParts.push(thesis);
  if (leadLine && leadLine !== thesis) summaryParts.push(leadLine);
  if (shortQuote && shortQuote !== lead) {
    summaryParts.push(
      en
        ? `${shortQuote.org} wrote “${shortQuote.quote}”[${shortQuote.n}].`
        : `${josa(shortQuote.org, "은/는")} “${shortQuote.quote}”라고 썼습니다[${shortQuote.n}].`,
    );
  }
  if (issue && facts[0]) summaryParts.push(facts[0]);
  if (!issue && verdictLine && verdictLine !== thesis) summaryParts.push(verdictLine);
  summaryParts.push(countLine);
  const summary = summaryParts.join(" ");

  const what: string[] = [];
  if (news.length > 0) {
    const first = news[0]!;
    const firstSummary = summaryOf(first);
    what.push(
      en
        ? `${first.org} first reported "${first.title}"${first.date ? ` (${first.date})` : ""}[${first.n}].${firstSummary ? ` Its summary reads: ${firstSummary}` : ""}`
        : `${josa(first.org, "이/가")} "${first.title}"${said(first.title)} 전했습니다[${first.n}].${firstSummary ? ` ${first.org}가 붙인 요약은 이렇습니다. ${firstSummary}` : ""}`,
    );
    const others = news.slice(1, 4);
    if (others.length > 0) {
      what.push(
        en
          ? `Other reports on the same matter: ${others.map((s) => `"${s.title}" (${s.org})[${s.n}]`).join(", ")}.`
          : `같은 사안을 다룬 다른 보도는 ${others.map((s) => `"${s.title}"(${s.org})[${s.n}]`).join(", ")}입니다.`,
      );
    }
  }
  for (const doc of official.slice(0, news.length > 0 ? 2 : 3)) {
    const docSummary = summaryOf(doc);
    what.push(
      en
        ? `${doc.org} issued "${doc.title}"${doc.date ? ` on ${doc.date}` : ""}[${doc.n}].${docSummary ? ` In its own words: ${docSummary}` : ""}`
        : `${doc.date ? `${doc.date}에 ` : ""}${josa(doc.org, "이/가")} ${josa(`「${doc.title}」`, "을/를")} 냈습니다[${doc.n}].${docSummary ? ` 발행처가 밝힌 요지는 이렇습니다. ${docSummary}` : ""}`,
    );
  }
  if (what.length === 0) {
    what.push(
      en
        ? "No report or official document tied to this matter is in our pool yet; what we hold is the research below."
        : "이 사안에 맞물린 보도나 공식 문서가 우리 쪽에 아직 없고, 아래 연구기관 글만 있습니다.",
    );
  }

  const independent: string[] = [];
  for (const src of quoted.slice(0, 3)) {
    independent.push(
      en
        ? `${src.org} wrote “${src.quote}” in "${src.title}"[${src.n}].`
        : `${josa(src.org, "은/는")} 「${src.title}」에서 “${src.quote}”라고 썼습니다[${src.n}].`,
    );
  }
  const unquoted = research.filter((s) => !s.quote).slice(0, Math.max(0, 4 - independent.length));
  if (unquoted.length > 0) {
    independent.push(
      en
        ? `${unquoted.map(cite).join(", ")} also cover this matter; we could not verify a sentence from their text, so only the titles are given.`
        : `${unquoted.map(cite).join(", ")}도 이 사안을 다뤘습니다. 본문 문장은 확인하지 못해 제목만 옮겼습니다.`,
    );
  }
  if (independent.length === 0) {
    independent.push(
      en ? "No independent research piece is tied to this matter yet." : "이 사안에 붙은 독립 연구기관 글이 아직 없습니다.",
    );
  }

  const officialOrgs = orgsOf(official);
  const researchOrgs = orgsOf(research);
  const divide: string[] = [];
  if (officialOrgs.length + researchOrgs.length >= 2) {
    const parts: string[] = [];
    if (officialOrgs.length > 0)
      parts.push(en ? `${officialOrgs.length} government or international issuers (${officialOrgs.slice(0, 4).join(", ")})` : `정부·국제기구 ${officialOrgs.length}곳(${officialOrgs.slice(0, 4).join(", ")})`);
    if (researchOrgs.length > 0)
      parts.push(en ? `${researchOrgs.length} research groups (${researchOrgs.slice(0, 4).join(", ")})` : `연구기관 ${researchOrgs.length}곳(${researchOrgs.slice(0, 4).join(", ")})`);
    divide.push(
      en
        ? `Those who have written on this are ${parts.join(" and ")}. This rule-built version does not judge where their conclusions part; open each source below to compare.`
        : `이 사안을 두고 글을 낸 곳은 ${parts.join("과 ")}입니다. 이 글은 기관별 결론이 어디서 갈리는지 가리지 않았으니, 아래 출처에서 원문을 비교해 주세요.`,
    );
  } else {
    divide.push(
      en
        ? `Only ${officialOrgs.length + researchOrgs.length} issuer has written on this so far, too few to show where institutions part ways.`
        : `지금까지 이 사안에 글을 낸 기관은 ${officialOrgs.length + researchOrgs.length}곳뿐이라, 기관들이 갈리는 지점을 보여 줄 수 없습니다.`,
    );
  }

  const consensus: string[] = [];
  if (issue && facts.length > 1) consensus.push(facts.slice(1).join(" "));
  else if (verdictLine) {
    consensus.push(
      en
        ? `Of ${input.counts.checked} checkpoints, ${input.counts.confirmed} are confirmed, ${input.counts.likely} likely and ${input.counts.noData} have no material yet.`
        : `확인할 점 ${input.counts.checked}개 가운데 확인 ${input.counts.confirmed}개, 유력 ${input.counts.likely}개, 자료가 없는 점 ${input.counts.noData}개입니다.`,
    );
  } else consensus.push(countLine);
  if (input.gaps.length > 0) {
    consensus.push(
      en
        ? `Not yet settled, ${input.gaps.length} point${input.gaps.length > 1 ? "s" : ""}: ${input.gaps.slice(0, 3).map(sentence).join(" ")}`
        : `아직 확인하지 못한 점이 ${input.gaps.length}가지 있습니다. ${input.gaps.slice(0, 3).map(sentence).join(" ")}`,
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

  const analysis: string[] = [];
  if (input.gaps.length > 0) {
    analysis.push(
      en
        ? `The reading of this matter can still change on what is not yet confirmed. The largest gap is this: ${sentence(input.gaps[0]!)}`
        : `이 사안의 판단은 아직 확인하지 못한 점에 따라 바뀔 수 있습니다. 가장 큰 빈칸은 이것입니다. ${sentence(input.gaps[0]!)}`,
    );
  }
  analysis.push(
    en
      ? `The three signals below are what would move it next. The first is: ${watch[0]}`
      : `다음에 흐름을 바꿀 신호는 아래 세 가지이고, 가장 먼저 볼 것은 이것입니다. ${watch[0]}`,
  );

  const limits: string[] = [];
  limits.push(
    en
      ? "The model text could not be used, so this version strings together the titles, summaries and verified quotes we hold. It carries no interpretation of its own."
      : "모델 글을 받지 못해, 받아 둔 자료의 제목·요약·확인된 인용만 이은 글입니다. 기관별 해석이나 분석은 들어 있지 않습니다.",
  );
  limits.push(
    en
      ? `Built from ${sources.length} sources: ${news.length} reports, ${official.length} official documents, ${research.length} research pieces. ${quoted.length} of them carry a quote we could verify.`
      : `근거 ${sources.length}건으로 썼습니다. 보도 ${news.length}건, 정부·국제기구 문서 ${official.length}건, 연구기관 글 ${research.length}건이고, 확인된 인용문이 붙은 근거는 ${quoted.length}건입니다.`,
  );
  if (official.length > 0) {
    limits.push(
      en
        ? "Official documents are the issuers' own words: they show what a party says, not whether it is true."
        : "공식 문서는 발행처가 직접 쓴 글이라, 무엇을 말했는지는 보여 주지만 그것이 사실인지는 말해 주지 않습니다.",
    );
  }
  if (issue) {
    limits.push(
      en
        ? "Only the most recent pieces are used as sources here. Older material on the issue is in the full record below the report."
        : "근거로는 가장 최근 자료만 넘겼습니다. 이 사안의 더 오래된 자료는 보고서 아래 쌓인 자료에 있습니다.",
    );
  }
  limits.push(
    en
      ? "A gap in our collection is not evidence that nothing happened or that no analysis exists."
      : "우리 수집에 없는 것은 일이 없었다거나 분석이 없다는 뜻이 아닙니다.",
  );

  return {
    thesis,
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
    row.anchorKind === "case" || row.anchorKind === "doc" || row.anchorKind === "research" || row.anchorKind === "issue"
      ? row.anchorKind
      : null;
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
    facts: anchorKind === "issue" ? strings(row.facts, MAX_FACT).slice(0, MAX_FACTS) : [],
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
    ...(input.facts ?? []),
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
