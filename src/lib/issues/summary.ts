import { scrubAiTells } from "@/lib/officialDocs/docBrief";
import { sanitizeGroundedText } from "@/lib/aiGroundingGuard";
import { hasVerifiedExcerpt } from "@/lib/evidenceGrounding";
import { KOREAN_PROSE_RULES_PROMPT } from "@/lib/koreanProseRules";
import { withDeskStyle } from "@/lib/llm/deskStyle";
import { materialTime, sortTimeline, type IssueMaterial } from "./materials";
import type { IssueDef } from "./registry";

/**
 * 장기 사안 짧은 요약 — 사안에 쌓인 자료만 읽고 서버 LLM이 쓰는 서너 문장.
 *
 * 원칙
 *  - 모델은 번호 붙은 자료(제목·발행처·날짜·인용 또는 발행처 요약)만 본다. 원문 본문은 넘기지 않는다.
 *  - 본문 발췌(quote)와 http(s) 원문 주소가 없는 제목만의 자료는 넘기지 않는다. 검증된 자료가 3건 미만이면 요약을 만들지 않는다.
 *  - 문장마다 근거 번호가 있어야 한다. 근거 없는 문장, 없는 번호를 단 문장은 버린다.
 *  - 남은 문장이 둘 미만이면 요약을 내지 않는다(화면은 요약 칸을 숨긴다).
 *  - 화면은 「AI 요약」이라고 밝히고, 몇 건을 읽고 언제 썼는지 함께 적는다.
 */

export type IssueSummaryLang = "ko" | "en";

export type IssueSummarySource = {
  n: number;
  materialId: string;
  kind: IssueMaterial["kind"];
  source: string;
  title: string;
  url: string;
  publishedAt: string;
  quote: string;
};

export type IssueSummarySentence = { text: string; refs: number[] };

export type IssueSummary = {
  issueId: string;
  lang: IssueSummaryLang;
  sentences: IssueSummarySentence[];
  sources: IssueSummarySource[];
  /** 읽은 자료가 걸친 기간 */
  from: string;
  to: string;
  generatedAt: string;
  model: string;
};

const DAY_MS = 86_400_000;
/** 요약이 읽는 기간과 자료 수 */
export const SUMMARY_WINDOW_DAYS = 45;
export const MAX_SUMMARY_SOURCES = 16;
/** 한 발행처가 자료를 독차지하지 않게 */
const MAX_PER_SOURCE = 3;
const MAX_SENTENCES = 4;
const MAX_SENTENCE_CHARS = 260;
export const MIN_SUMMARY_SOURCES = 3;
/** 캐시 열쇠 버전 — 근거 검증 기준이 바뀌면 올려 제목만으로 만든 옛 캐시를 버린다 */
export const SUMMARY_BASIS_VERSION = "v2";

/** 저장된 요약의 근거 하나가 검증된 본문·인용문과 원문 주소를 갖췄는가 */
export function isVerifiedSummarySource(source: Pick<IssueSummarySource, "title" | "url" | "quote">): boolean {
  return hasVerifiedExcerpt({ title: source.title, url: source.url, quote: source.quote });
}

/** 저장된 캐시가 지금 기준으로 만든 것인가 */
export function isCurrentSummaryBasisKey(key: string): boolean {
  return key.startsWith(`${SUMMARY_BASIS_VERSION}:`);
}

/**
 * 최근 자료에서 요약에 넘길 것을 고른다. 최신 순, 발행처당 3건까지.
 * 제목만 있고 본문 발췌(quote)가 없거나 원문 URL이 없는 자료는 아예 넘기지 않는다.
 */
export function summarySources(rows: readonly IssueMaterial[], now: number): IssueSummarySource[] {
  const cutoff = now - SUMMARY_WINDOW_DAYS * DAY_MS;
  const perSource = new Map<string, number>();
  const picked: IssueMaterial[] = [];
  const seenUrl = new Set<string>();
  for (const row of sortTimeline(rows)) {
    const t = materialTime(row);
    if (t < cutoff || t > now + DAY_MS) continue;
    if (seenUrl.has(row.url)) continue;
    if (!hasVerifiedExcerpt({ title: row.title, url: row.url, quote: row.quote })) continue;
    const used = perSource.get(row.sourceId) ?? 0;
    if (used >= MAX_PER_SOURCE) continue;
    perSource.set(row.sourceId, used + 1);
    seenUrl.add(row.url);
    picked.push(row);
    if (picked.length >= MAX_SUMMARY_SOURCES) break;
  }
  return picked.map((row, i) => ({
    n: i + 1,
    materialId: row.id,
    kind: row.kind,
    source: row.source,
    title: row.title,
    url: row.url,
    publishedAt: row.publishedAt,
    quote: row.quote,
  }));
}

/** 같은 자료 묶음이면 같은 키 — 바뀌지 않았으면 다시 쓰지 않는다 */
export function summaryBasisKey(lang: IssueSummaryLang, sources: readonly IssueSummarySource[]): string {
  return `${SUMMARY_BASIS_VERSION}:${lang}:${sources.map((s) => s.materialId).join(",")}`;
}

export function buildIssueSummarySystem(lang: IssueSummaryLang): string {
  if (lang === "en") {
    return withDeskStyle(`You write a short summary of one long-running geopolitical issue for a briefing desk, using only the numbered materials given to you (publishers, dates, verified excerpts and any title kept for identification).

RULES
- Write 3 or 4 plain sentences. Together they say where the issue stands now and what the recent material is mostly about.
- Every sentence must cite at least one material number. Cite only numbers you were given.
- Use only facts written in the excerpts. Do not add numbers, dates, names, causes or events that are not in them. A title only names what a piece is about: never expand a title into events, causality, numbers or actors. Write "X argues" or "Y reported", not "X happened", unless an official document states it.
- No forecasts. No headings, lists, quotation marks around your own words, or em dashes.

OUTPUT
Return one JSON object and nothing else: {"sentences": [{"text": string, "refs": number[]}]}`, "en");
  }
  return withDeskStyle(`장기 지정학 사안 하나를 짧게 요약한다. 번호가 붙은 자료(발행처·날짜·확인된 발췌문과 식별용 제목)만 쓴다.

규칙
- 문장 3~4개를 쓴다. 이 사안이 지금 어디에 와 있고, 최근 자료가 주로 무엇을 다루는지 말한다.
- 문장마다 근거 자료 번호를 하나 이상 단다. 받은 번호만 쓴다.
- 발췌문에 직접 적힌 사실만 쓴다. 발췌문에 없는 수치·날짜·인물·사건·원인을 더하지 않는다. 제목은 그 글이 무엇을 다루는지 가리키는 데만 쓰고, 제목에서 사건이나 인과를 추측해 확장하지 않는다. 공식 문서가 밝힌 것이 아니면 "X가 일어났다"가 아니라 "A는 X를 다뤘다", "B는 X라고 밝혔다"로 쓴다.
- 예측하지 않는다. 소제목·목록·내 말에 씌운 따옴표·엠대시(—)를 쓰지 않는다.
- ${KOREAN_PROSE_RULES_PROMPT}

출력
JSON 객체 하나만 돌려준다: {"sentences": [{"text": string, "refs": number[]}]}`, "ko");
}

export function buildIssueSummaryUser(issue: Pick<IssueDef, "ko" | "en" | "scopeKo" | "scopeEn">, sources: readonly IssueSummarySource[], lang: IssueSummaryLang): string {
  const en = lang === "en";
  const head = en ? `Issue: ${issue.en} (${issue.scopeEn})` : `사안: ${issue.ko} (${issue.scopeKo})`;
  const lines = sources.map((s) => {
    const kind = s.kind === "official" ? (en ? "official document" : "공식 문서") : en ? "research institute" : "연구기관";
    const day = s.publishedAt ? s.publishedAt.slice(0, 10) : en ? "date unknown" : "날짜 미상";
    const excerpt = s.quote ? `\n   ${en ? "excerpt" : "발췌"}: ${s.quote.replace(/\s+/g, " ").slice(0, 300)}` : "";
    return `[${s.n}] ${day} · ${kind} · ${s.source}\n   ${en ? "title" : "제목"}: ${s.title}${excerpt}`;
  });
  return `${head}\n\n${en ? "Materials" : "자료"}:\n${lines.join("\n")}`;
}

function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

/** 모델 응답을 문장 목록으로. 근거 번호가 맞고, 넘긴 자료에 묶이는 문장만 남긴다. 둘 미만이면 null */
export function parseIssueSummary(
  text: string,
  sourceCount: number,
  grounding?: { sourceText: string; lang?: IssueSummaryLang },
): IssueSummarySentence[] | null {
  const raw = extractJson(text);
  if (!raw || typeof raw !== "object") return null;
  const list = (raw as { sentences?: unknown }).sentences;
  if (!Array.isArray(list)) return null;
  const out: IssueSummarySentence[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as { text?: unknown; refs?: unknown };
    if (typeof row.text !== "string" || !Array.isArray(row.refs)) continue;
    const refs = [...new Set(row.refs.filter((n): n is number => Number.isInteger(n)))];
    if (refs.length === 0 || refs.some((n) => n < 1 || n > sourceCount)) continue;
    const cleaned = scrubAiTells(row.text.replace(/\[\[?\d+\]?\]/g, "")).replace(/\s+/g, " ").trim();
    if (cleaned.length < 8 || cleaned.length > MAX_SENTENCE_CHARS) continue;
    let finalText = cleaned;
    if (grounding) {
      // 넘긴 자료 밖의 URL·수치·출처·단정 표현을 문장 단위로 걷어 낸다
      const grounded = sanitizeGroundedText(cleaned, {
        sourceText: grounding.sourceText,
        lang: grounding.lang ?? "ko",
      });
      finalText = grounded.text;
      if (!finalText || finalText.length < 8 || finalText.length > MAX_SENTENCE_CHARS) continue;
    }
    out.push({ text: finalText, refs: refs.sort((a, b) => a - b) });
    if (out.length >= MAX_SENTENCES) break;
  }
  return out.length >= 2 ? out : null;
}
