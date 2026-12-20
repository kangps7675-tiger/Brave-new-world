/**
 * 웹 사이드바·모바일 심층 보고서 — 한 사안을 논문형 6단 보고서로 읽는 글.
 *
 * 화면은 같은 글을 웹(`DeepReportSidebar`)과 모바일(`MobileDeepReportView`·`MobileBriefBody`)이 나눠 그린다.
 * 차례는 논문처럼 맞춘다.
 *
 *   초록 (Abstract)                한 문단 핵심 가설 + 예측시장이 매긴 현재 확률
 *   1. 문제 제기와 시장 가격 반영    Polymarket·Kalshi %p 변화, 괴리, 큰손·보도 촉발 요인
 *   2. 실물·거시 실증 근거          해협 통과량·가스 저장고·전력·유동성·MOVE·국채 입찰을 [[n]] 각주로 엮는다
 *   3. 1차 공식 문서와 연구기관 대조  BIS·OFAC·DoD·UN·IAEA 원문과 싱크탱크 보고서의 일치와 충돌
 *   4. 반론 및 대안 가설           1차 가설을 반증할 구체적 조건과 반대 신호
 *   5. 결론·검증 기준 및 참고문헌   관측 지표와 번호순 참고문헌
 *   이 보고서의 한계
 *
 * 장기 사안(`anchorKind: "issue"`)과 실시간 논문(`anchorKind: "live"`)도 같은 차례로 쓴다.
 * 실시간 논문은 예측시장 급변·실물/거시 지표·1차 공식 원문·연구기관 글을 한 번에 번호 근거로 물린다.
 *
 * 원칙
 *  - 인용은 서버가 이미 확인한 문장만 쓴다. 모델은 인용문을 직접 쓰지 못하고 `{{q:3}}`
 *    표지만 쓴다. 조립 단계에서 그 표지를 원문 문장으로 바꾼다.
 *  - 번호표(`[[3]]`)에 없는 번호가 오면 그 문장은 쓰지 않는다. 규칙을 어긴 문장만 빼고 나머지는 살린다.
 *  - 수치·날짜·기관명은 넘겨준 근거에 있는 것만 쓴다. 근거가 없으면 "자료 없음"이고, 없는 수치를 지어내지 않는다.
 *  - 제목만 있거나 본문 발췌가 실질 내용이 없는 자료는 `webBriefSourcesOf`가 거른다. 검증된 근거가
 *    `MIN_BRIEF_SOURCES` 미만이면 보고서를 만들지 않고 화면은 검증된 원문 목록만 보여준다.
 *  - 요약을 나열하지 않는다. 왜 지금 문제인지, 근거가 어떻게 맞물리거나 어긋나는지, 어떤 조건에서 반증되는지 문장으로 풀어 쓴다.
 *  - 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */

import { josa } from "@/lib/koreanJosa";
import { withDeskStyle } from "@/lib/llm/deskStyle";
import { scrubAiTells } from "@/lib/officialDocs/docBrief";
import { sanitizeGroundedText } from "@/lib/aiGroundingGuard";
import { isHttpUrl, isSubstantiveExcerpt } from "@/lib/evidenceGrounding";

export type WebBriefLang = "ko" | "en";

export type WebBriefSectionId = "market" | "empirical" | "official" | "counter" | "conclusion";

/** 화면 차례 — 논문형 6단의 1~5장. 제목은 화면에서도 이 값을 쓴다 */
export const WEB_BRIEF_SECTIONS: { id: WebBriefSectionId; ko: string; en: string }[] = [
  { id: "market", ko: "문제 제기와 시장 가격 반영", en: "Thesis and market pricing" },
  { id: "empirical", ko: "실물·거시 실증 근거", en: "Empirical physical and macro evidence" },
  { id: "official", ko: "1차 공식 문서와 연구기관 대조", en: "Official dispatches and think-tank synthesis" },
  { id: "counter", ko: "반론 및 대안 가설", en: "Counter-thesis and falsification" },
  { id: "conclusion", ko: "결론·검증 기준 및 참고문헌", en: "Conclusion, watchlist and references" },
];

/** 초록 절의 화면 제목 */
export const WEB_BRIEF_ABSTRACT_LABEL = { ko: "초록 (Abstract)", en: "Abstract" };

/** 번호순 참고문헌 절의 화면 제목 */
export const WEB_BRIEF_REFERENCES_LABEL = { ko: "참고문헌", en: "References" };

export type WebBriefSourceKind = "market" | "signal" | "news" | "official" | "research";

/** 본문 각주 한 줄. `n`이 본문 `[n]`과 참고문헌을 잇는다 */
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
  /** 발행처·피드가 붙인 요약, 또는 시장·지표 근거의 수치 설명 */
  summary?: string | null;
  /** 발행 시각(ISO). 규칙 글이 「가장 최근 자료」를 고를 때만 쓴다 */
  at?: string;
};

/** 예측시장 가격 한 줄 — 실시간 논문의 1장 근거 */
export type WebBriefMarketRow = {
  /** 거래소 이름. 예: Polymarket */
  venue: string;
  question: string;
  url: string | null;
  /** 0~100, Yes 확률(%) */
  probabilityPct: number | null;
  /** 24시간 변화(%p, 부호 있음) */
  changePp24h: number | null;
  volumeUsd: number | null;
  causeKind: "news" | "whale" | "unknown";
  /** 촉발 요인 한 줄 — 보도·큰손·미확인 */
  cause: string;
  kalshiProbabilityPct: number | null;
  kalshiSpreadPp: number | null;
  kalshiUrl: string | null;
  daysToClose: number | null;
};

/** 실물·거시 지표 한 줄 — 실시간 논문의 2장 근거 */
export type WebBriefSignalRow = {
  label: string;
  value: string;
  detail: string;
  /** 공식 기관 이름 (약어가 아닌 이름) */
  source: string;
  url: string | null;
  tone: "alert" | "normal";
};

export type WebBriefSectionState = "ok" | "empty" | "unavailable";

export type WebBriefInput = {
  lang: WebBriefLang;
  anchorKind: "case" | "doc" | "research" | "issue" | "live";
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
    /** 실시간 논문: 예측시장 급변 수 */
    markets?: number;
    /** 실시간 논문: 실물·거시 지표 수 */
    signals?: number;
  };
  /** 실시간 논문: 예측시장 가격 근거 */
  marketRows?: WebBriefMarketRow[];
  /** 실시간 논문: 실물·거시 지표 근거 */
  signalRows?: WebBriefSignalRow[];
  /** 실시간 논문: 시장 자료 상태 (받지 못함과 빈 응답을 가른다) */
  marketState?: WebBriefSectionState;
  signalState?: WebBriefSectionState;
  /** 실시간 스냅샷 서명 — 수치가 바뀌면 캐시 열쇠도 바뀌게 한다(화면에는 안 보인다) */
  snapshotId?: string;
  /** 정부·국제기구 문서 — 제목과 주소, 요약만 넘긴다 */
  officialDocs: { org: string; title: string; date: string; url: string | null; summary: string | null; at?: string }[];
  /** 연구기관 글 — quote는 서버가 확인한 문장만, summary는 그 글이 발행처 요약에서 전한 맥락 */
  researchItems: {
    org: string;
    title: string;
    date: string;
    url: string | null;
    quote: string | null;
    summary?: string | null;
    bodySeen: boolean;
    at?: string;
  }[];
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
  /** 머리말 아래 핵심 가설 */
  thesis: string;
  /** 초록 — 한 문단 요약 */
  summary: string;
  sections: { id: WebBriefSectionId; paragraphs: string[] }[];
  /** 앞으로 확인할 관측 지표 3가지 */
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
const MAX_SOURCE_SUMMARY = 1_000;
/** 인용 문장 여러 개를 한 근거에 모을 수 있어 요약과 같은 한도를 쓴다 */
const MAX_SOURCE_QUOTE = 1_000;
export const MAX_SOURCES = 14;
/** 검증된 본문·인용문이 있는 근거가 이만큼 있어야 AI 보고서를 쓴다 */
export const MIN_BRIEF_SOURCES = 3;
/** 캐시 열쇠 버전 — 근거 검증 기준이 바뀌면 올려 제목만으로 만든 옛 캐시를 버린다 */
export const WEB_BRIEF_KEY_VERSION = "v2";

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

/**
 * 근거 하나가 실질 발췌(quote 또는 summary)를 갖췄는가.
 * 시장 가격·실물 지표는 서버가 직접 잰 값이라 URL이 없어도 수치 설명이 실질 내용이면 근거로 본다.
 * 보도·공식 문서·연구기관 글은 http(s) 원문 주소와 발췌를 모두 갖춰야 한다.
 */
function groundedSource(row: Omit<WebBriefSource, "n">): Omit<WebBriefSource, "n"> | null {
  const measured = row.kind === "market" || row.kind === "signal";
  const quote = row.quote && isSubstantiveExcerpt(row.quote, row.title) ? row.quote : null;
  const rawSummary = row.summary ?? null;
  const substantiveSummary = rawSummary && isSubstantiveExcerpt(rawSummary, row.title) ? rawSummary : null;
  if (measured) {
    // 시장 가격·실물 지표는 수치 설명이 짧아도 제목에 측정값이 있으면 근거로 본다
    const summary = substantiveSummary ?? (rawSummary && /\d/.test(row.title) ? rawSummary : null);
    if (!quote && !summary) return null;
    return { ...row, quote, summary, bodySeen: Boolean(row.bodySeen && quote) };
  }
  if (!quote && !substantiveSummary) return null;
  if (!isHttpUrl(row.url)) return null;
  return { ...row, quote, summary: substantiveSummary, bodySeen: Boolean(row.bodySeen && quote) };
}

/** 검증된 근거가 최소 기준을 넘는가 */
export function hasEnoughVerifiedSources(sources: readonly WebBriefSource[]): boolean {
  return sources.length >= MIN_BRIEF_SOURCES;
}

function signedText(value: number, digits = 1): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}`;
}

function usdShort(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return "";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${Math.round(value)}`;
}

/** 시장 가격 근거 한 줄의 속 내용 — 본문이 아니라 주석·프롬프트에 쓴다 */
function marketSummary(row: WebBriefMarketRow, lang: WebBriefLang): string {
  const en = lang === "en";
  const parts: string[] = [];
  if (row.probabilityPct !== null) parts.push(en ? `probability ${row.probabilityPct.toFixed(1)}%` : `현재 확률 ${row.probabilityPct.toFixed(1)}%`);
  if (row.changePp24h !== null) parts.push(en ? `24h ${signedText(row.changePp24h)}%p` : `24시간 ${signedText(row.changePp24h)}%p`);
  const vol = usdShort(row.volumeUsd);
  if (vol) parts.push(en ? `24h volume ${vol}` : `24시간 거래대금 ${vol}`);
  if (row.kalshiProbabilityPct !== null) {
    parts.push(
      en
        ? `Kalshi ${row.kalshiProbabilityPct.toFixed(1)}%${row.kalshiSpreadPp !== null ? ` (spread ${signedText(row.kalshiSpreadPp)}%p)` : ""}`
        : `Kalshi ${row.kalshiProbabilityPct.toFixed(1)}%${row.kalshiSpreadPp !== null ? ` (괴리 ${signedText(row.kalshiSpreadPp)}%p)` : ""}`,
    );
  }
  if (row.daysToClose !== null) parts.push(en ? `${row.daysToClose}d to close` : `마감 ${row.daysToClose}일 전`);
  if (row.cause) parts.push(en ? `trigger: ${row.cause}` : `촉발 요인: ${row.cause}`);
  return parts.join(en ? " · " : " · ");
}

/* ── 근거 목록 ───────────────────────────────────────────────── */

/**
 * 사안에 붙은 근거를 번호순으로 세운다.
 * 실시간 논문은 시장 가격 → 실물·거시 지표 → 보도 → 정부 문서 → 연구기관 순서다.
 * 시장·지표 근거가 없는 사안(사건·문서·장기 사안)은 보도 → 정부 문서 → 연구기관 순서 그대로다.
 * 같은 주소는 한 번만 둔다.
 */
export function webBriefSourcesOf(input: WebBriefInput): WebBriefSource[] {
  const out: WebBriefSource[] = [];
  const seen = new Set<string>();
  const push = (raw: Omit<WebBriefSource, "n">) => {
    // 제목만 있거나 발췌가 제목을 되풀이하는 자료, 원문 URL이 없는 자료는 번호 근거에서 뺀다
    const row = groundedSource(raw);
    if (!row) return;
    const key = row.url ?? `${row.kind}:${row.org}:${row.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...row, n: out.length + 1 });
  };

  for (const row of input.marketRows ?? []) {
    push({
      kind: "market",
      org: clean(row.venue, 40) || (input.lang === "en" ? "Prediction market" : "예측시장"),
      title: clean(row.question, MAX_TITLE),
      date: clean(input.dateLabel, 40),
      url: hasUrl(row.url) ? row.url : hasUrl(row.kalshiUrl) ? row.kalshiUrl : null,
      quote: null,
      bodySeen: false,
      summary: clean(marketSummary(row, input.lang), MAX_SOURCE_SUMMARY) || null,
    });
  }
  for (const row of input.signalRows ?? []) {
    push({
      kind: "signal",
      org: clean(row.source, 80) || (input.lang === "en" ? "Official source" : "공식 기관"),
      title: clean(`${row.label} ${row.value}`.trim(), MAX_TITLE),
      date: clean(input.dateLabel, 40),
      url: hasUrl(row.url) ? row.url : null,
      quote: null,
      bodySeen: false,
      summary: clean(row.detail, MAX_SOURCE_SUMMARY) || null,
    });
  }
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
      ...(clean(doc.at, 40) ? { at: clean(doc.at, 40) } : {}),
    });
  }
  for (const item of input.researchItems) {
    const quote = clean(item.quote, MAX_SOURCE_QUOTE) || null;
    push({
      kind: "research",
      org: clean(item.org, 80) || (input.lang === "en" ? "Research group" : "연구기관"),
      title: clean(item.title, MAX_TITLE),
      date: clean(item.date, 40),
      url: hasUrl(item.url) ? item.url : null,
      quote,
      bodySeen: item.bodySeen && Boolean(quote),
      summary: clean(item.summary, MAX_SOURCE_SUMMARY) || null,
      ...(clean(item.at, 40) ? { at: clean(item.at, 40) } : {}),
    });
  }
  return out.slice(0, MAX_SOURCES).map((row, i) => ({ ...row, n: i + 1 }));
}

/* ── 프롬프트 ───────────────────────────────────────────────── */

export function buildWebBriefSystem(lang: WebBriefLang): string {
  if (lang === "en") {
    return withDeskStyle(`You write a thesis-style deep report for a geopolitics and markets desk. The reader is an informed non-specialist who reads, not skims. This is an argued paper, not a summary of sources.

THESIS-PAPER STRUCTURE (six parts)
- Abstract: one paragraph. State the central thesis first, then the current probability the prediction market implies for this question and its 24-hour change, as numbers. If no market price is given, say it is missing.
- 1. Thesis and market pricing: why this question moved now. Weave in the Polymarket and Kalshi percentage-point moves, the spread between the two venues, and the trigger (news, a large whale fill, or an unidentified cause). When no market price is given, say why the matter is taken up now from the reporting and documents instead.
- 2. Empirical physical and macro evidence: chokepoint transit, EU gas storage, power wholesale prices, Federal Reserve net liquidity, the MOVE index and U.S. Treasury auction results, woven into prose with inline [[n]] citations. Use only the indicators handed to you; never invent a missing indicator and write "no material" instead.
- 3. Official dispatches and think-tank synthesis: where first-party records from defence, treasury, export-control, UN Security Council and IAEA sources and think-tank reports agree, and where they diverge. If the material shows no divergence, say so.
- 4. Counter-thesis and falsification: the specific conditions and contrary signals that would invalidate the primary thesis. Say which observation, or which indicator returning to its baseline, would falsify it. Draw them from gaps and conflicting evidence in the material.
- 5. Conclusion, watchlist and references: restate the thesis briefly and name observable triggers over the coming days. The numbered bibliography is printed from the numbered sources below, so cite each numbered source at least once in the text.

FORM
- Prose only. No bullet lists, no tables, no headings inside paragraphs. Write 2 to 3 paragraphs for each numbered part.
- Calm, scholarly prose: claim and fact first, short sentences. Say who said or did what, when, and how sure we are.
- The body carries no quotation marks and no copied headlines. Say in your own words what each source says, as a researcher would when summarising and translating it for the reader; the original headline and sentence are printed in the numbered notes below the report.
- Do not use bare API acronyms. Write the institution name: Federal Reserve, U.S. Treasury, Federal Reserve Bank of New York, Gas Infrastructure Europe, IMF PortWatch, Elexon, SMARD.

EVIDENCE
- You may cite only the numbered sources given to you. Put the number in the text as [[3]]. Never invent a source number.
- When a sentence rests on a source marked "quote verified", end it with {{q:3}}. The assembler turns it into the footnote marker [3] and prints the original sentence in the notes. Never type a quotation yourself, and never put quotation marks around your own paraphrase.
- Say "reported" when a party claimed something and "confirmed" only when independent sources establish it. "A said X" and "X happened" are different sentences.
- Do not invent numbers, dates, names, units or document titles. If the sources do not support a point, write that the material is missing. Never fill a missing indicator with zero or an estimate.
- Every numbered source appears at least once in the body. Market prices belong in part 1, physical and macro indicators in part 2, official documents and research pieces in part 3.
- Every numbered source carries a verified sentence, an outlet or issuer summary, or measured values. Title-only material is excluded. Use only facts written in those sentences, summaries or values. Never expand a headline or title into events, causes, numbers or actors it does not state.
- When you hold only a summary, stay inside what that summary says.

ARGUMENT
- The value of the paper is the argument. Each part connects claim, evidence and why the evidence supports the claim. Do not copy titles and summaries source by source, and never line sources up as "A reported X. B said Y."
- Background comes from the material. Do not fill in causes, history or intentions the sources never state. When the material is silent, write that it is silent.
- The counter-thesis part gives concrete falsification conditions drawn from this material, not a generic list of risks.

MULTI-ANGLE DISSECTION
- Start from what each source actually contains: the order in which events happened, the figures and scale it confirms, the measure a party actually took, and the argument the piece advances. Do not restate a headline or a one-line summary and move on.
- Then take that substance apart from several angles: (1) the ground and military effect, who controls what and what physically moved; (2) the parties and their diplomatic interests; (3) market and supply-chain consequences, what reaches prices, shipping, insurance, energy or procurement; (4) where reporting, official documents and research agree or collide.
- Write only the angles the material supports. Where an angle has no support, say the material is silent instead of filling it. Never line sources up: name a source only where its substance bites.

OUTPUT
Return one JSON object and nothing else:
{"thesis": string, "summary": string, "sections": {"market": string[], "empirical": string[], "official": string[], "counter": string[], "conclusion": string[]}, "watch": string[], "limits": string[]}
- "thesis": at most two sentences, the core claim a reader should keep.
- "summary": the abstract, one paragraph (3 to 5 sentences): the central thesis, the current market-implied probability, and the conclusion.
- The five section arrays are parts 1 to 5; each holds 2 to 3 paragraph strings.
- "watch": exactly three observable triggers to check over the coming days, each one sentence.
- "limits": two to five bullets. State how many sources were used, which material was missing, and whether only titles or summaries were read. "No material" never means "nothing happened".`, "en");
  }
  return withDeskStyle(`지정학·시장 데스크가 쓰는 논문형 심층 보고서다. 독자는 전문가가 아닌 성인이고, 훑어보는 표가 아니라 논증하는 글을 읽는다. 근거를 요약하는 데서 멈추지 않고 하나의 가설을 세워 검증한다.

논문형 6단 구조
- 초록(Abstract): 한 문단. 핵심 가설을 먼저 세우고, 예측시장이 이 질문에 매긴 현재 확률과 24시간 변화를 숫자로 적는다. 시장 수치가 없으면 없다고 밝힌다.
- 1. 문제 제기와 시장 가격 반영: 왜 이 질문이 지금 움직였는지 적는다. Polymarket·Kalshi의 %p 변화, 두 거래소의 확률 괴리, 큰손 체결이나 보도라는 촉발 요인을 문장으로 엮는다. 시장 수치가 없는 사안이면 왜 이 사안을 지금 다루는지 보도와 문서로 밝힌다.
- 2. 실물·거시 실증 근거: 해협 통과량, EU 가스 저장고, 전력 도매가, 미 연방준비제도 순유동성, MOVE 지수, 미 국채 입찰 같은 실물·거시 지표를 문장 안에 [[n]] 각주로 엮는다. 넘겨받은 지표만 쓰고, 없는 지표는 만들지 않고 "자료 없음"이라고 밝힌다. 받지 못한 지표를 0이나 추정치로 채우지 않는다.
- 3. 1차 공식 문서와 연구기관 대조: 국방부·재무부(OFAC)·산업안보국(BIS)·유엔 안보리·IAEA의 1차 원문과 싱크탱크 보고서가 같은 사실을 어떻게 다루는지, 어디서 일치하고 어디서 갈리는지 적는다. 갈리는 대목이 자료에 없으면 그렇다고 쓴다.
- 4. 반론 및 대안 가설: 1차 가설을 뒤집을 구체적 조건과 반대 신호를 적는다. 어떤 관측이 나오거나 어떤 수치가 기준선으로 되돌아가면 가설이 반증되는지 밝힌다. 자료의 빈칸과 상충하는 대목에서 끌어낸다.
- 5. 결론·검증 기준 및 참고문헌: 가설을 짧게 정리하고, 앞으로 며칠 안에 확인할 관측 지표를 제시한다. 참고문헌 목록은 아래 번호 근거가 번호순으로 인쇄되므로, 본문에서 번호 근거를 한 번 이상 인용하면 된다.

형식
- 줄글만 쓴다. 번호 목록·표·소제목을 문단 안에 넣지 않는다. 각 장은 문단 2~3개로 쓴다.
- 담백한 논문체로 쓴다. 결론과 사실을 먼저 쓰고, 짧은 문장으로 끊는다. 누가 언제 무엇을 말했는지, 얼마나 확인됐는지를 적는다. 전문용어는 처음 한 번 괄호로 뜻을 풀어 준다.
- 본문에는 따옴표와 원문 제목을 옮겨 적지 않는다. 각 근거가 무엇을 말하는지 전문 연구자가 정리하듯 한국어로 풀어 쓴다. 원문 제목과 원문 문장은 보고서 아래 번호 주석에 실린다.
- 외부 API 약어를 그대로 쓰지 않고 기관 이름을 쓴다. 예: 미 연방준비제도, 미국 재무부, 뉴욕 연방준비은행, 유럽가스인프라협회(GIE), 국제통화기금(IMF) PortWatch, 영국 Elexon, 독일 연방네트워크청 SMARD.

근거
- 번호가 붙은 근거만 인용할 수 있다. 본문에는 [[3]]처럼 번호표를 쓴다. 없는 번호를 만들지 않는다.
- 문장이 "인용 확인"으로 표시된 근거에 기대고 있으면 문장 끝에 {{q:3}}을 단다. 조립 단계에서 각주 표지 [3]이 되고 확인된 원문 문장은 주석에 실린다. 인용문을 직접 타이핑하지 않고, 내가 바꿔 쓴 말을 따옴표로 감싸지 않는다.
- 당사자가 주장한 것은 "보고했다·주장했다"로, 독립된 근거가 세운 것은 "확인됐다"로 구분한다. "A가 일어났다"와 "A가 일어났다고 말했다"는 다른 문장이다.
- 근거에 없는 수치·날짜·인물·문서 제목을 만들지 않는다. 근거가 받쳐 주지 못하는 판단은 "자료가 없다"고 쓴다.
- 근거마다 본문에 한 번은 나온다. 어느 장에 둘지는 논증의 흐름이 정한다. 시장 가격은 1장, 실물·거시 지표는 2장, 공식 문서와 연구기관 글은 3장이 기본이다.
- 번호가 붙은 근거는 모두 확인된 문장, 발행처·피드 요약, 측정값 가운데 하나를 갖고 있다. 제목만 있는 자료는 근거에서 뺐다. 그 발췌와 측정값에 직접 적힌 사실만 쓴다. 제목이나 헤드라인에서 사건의 경위·원인·수치·행위자를 추측해 확장하지 않는다.
- 요약만 받은 근거는 요약이 말한 데까지만 쓴다. 요약에 없는 경위·수치·발언을 덧붙이지 않는다.

논증
- 이 글의 값은 요약이 아니라 논증에 있다. 각 장은 주장, 근거, 그 근거가 주장을 어떻게 받치는지를 문장으로 잇는다. 제목과 요약을 출처 순서대로 옮겨 적지 않는다.
- "A가 …라고 보도했고 B는 …라고 했다"처럼 출처를 줄 세우는 서술은 쓰지 않는다. 출처는 그 내용이 어느 논점에서 문제가 되는지 밝힐 때만 문장 안에 둔다.
- 근거가 말하지 않은 원인·역사·의도를 짐작으로 채우지 않고, 자료가 비어 있는 대목은 비어 있다고 쓴다.
- 반론 장에는 "반대 의견이 있을 수 있다" 같은 일반론 대신, 이 사안의 자료에서 나오는 구체적인 반증 조건을 쓴다.

다각도 해부
- 근거가 실제로 담은 속 내용부터 짚는다. 사건이 어떤 순서로 일어났는지, 어떤 수치와 규모가 확인됐는지, 당사자가 실제로 한 조치는 무엇인지, 그 글이 내세운 핵심 논거는 무엇인지 적는다. 제목과 한 줄 요약을 옮기고 지나가지 않는다.
- 속 내용을 적은 다음에는 여러 각도에서 견주고 풀어 쓴다. ① 현장과 군사적 영향: 누가 무엇을 통제하고 무엇이 실제로 움직였는지. ② 당사자와 외교적 이해관계: 어느 쪽이 무엇을 얻고 무엇을 요구하는지. ③ 시장과 공급망 파장: 가격, 물류, 보험, 에너지, 조달에 무엇이 닿는지. ④ 보도·정부 문서·연구기관 사이의 일치와 충돌.
- 각도 가운데 자료가 받쳐 주는 것만 쓴다. 받쳐 주지 않는 각도는 비어 있다고 적고, 다른 근거로 메우거나 짐작으로 채우지 않는다.
- \"A가 …라고 보도했고 B는 …라고 했다\"처럼 출처를 줄 세우는 서술은 쓰지 않는다. 출처는 그 내용이 어느 각도에서 문제가 되는지 밝힐 때만 문장 안에 둔다.

출력
JSON 객체 하나만 돌려준다.
{"thesis": string, "summary": string, "sections": {"market": string[], "empirical": string[], "official": string[], "counter": string[], "conclusion": string[]}, "watch": string[], "limits": string[]}
- "thesis": 두 문장 안. 독자가 가져갈 핵심 가설.
- "summary": 초록 한 문단(3~5문장). 핵심 가설과 시장이 매긴 현재 확률, 결론을 압축한다.
- "sections"의 다섯 배열은 1~5장 본문이고, 각 배열은 문단 문자열 2~3개다.
- "watch": 앞으로 며칠 안에 확인할 관측 지표 세 가지. 각각 한 문장.
- "limits": 불릿 2~5개. 근거가 몇 건인지, 어느 자료가 비었는지, 제목만 봤는지 요약만 봤는지 적는다. "자료가 없다"는 "아무 일도 없었다"가 아니라고 밝힌다.`, "ko");
}

/**
 * 사용자 프롬프트 끝에 붙이는 쓰는 법.
 * 모델은 마지막에 읽은 지시를 가장 잘 따르므로, 시스템 프롬프트의 논증 요구를 근거 목록 뒤에 한 번 더 둔다.
 */
function writingGuide(lang: WebBriefLang): string {
  if (lang === "en") {
    return [
      "HOW TO WRITE",
      "- The abstract is one paragraph: the central thesis and the current market-implied probability. If no market price is given, say it is missing.",
      "- Part 1 links why it moved now to the shift in market pricing and its trigger. Part 2 weaves physical and macro indicators into sentences with [[n]] citations and never invents a missing indicator.",
      "- Part 3 says where official dispatches and think-tank pieces agree and diverge. Part 4 gives concrete conditions that would falsify the thesis. Part 5 gives the conclusion and observable triggers.",
      "- Work every numbered source into the text at least once. Every source carries a verified sentence, a summary or measured values; stay inside what they say.",
      "- Never infer events, causes or figures from a title or headline. Title-only material is not in the list.",
      "- Do not line sources up. Titles and original sentences stay out of the body; the notes carry them.",
      "- Do not invent numbers, dates, names or readings that are not in the sources.",
    ].join("\n");
  }
  return [
    "쓰는 법",
    "- 초록은 핵심 가설과 예측시장이 매긴 현재 확률을 한 문단에 담는다. 시장 수치가 없으면 없다고 밝힌다.",
    "- 1장은 왜 지금 움직였는지를 시장 가격의 변화와 촉발 요인으로 엮는다. 2장은 실물·거시 지표를 [[n]] 각주로 문장에 엮고, 없는 지표는 만들지 않는다.",
    "- 3장은 1차 공식 문서와 연구기관 글이 일치하는 지점과 갈리는 지점을 적는다. 4장은 1차 가설을 반증할 구체적인 조건과 반대 신호를 적는다. 5장은 결론과 앞으로 확인할 관측 지표를 적는다.",
    "- 근거를 하나도 빼지 말고 본문에서 한 번씩 풀어 쓴다. 모든 근거는 확인된 문장, 요약, 측정값 가운데 하나를 갖고 있다. 그 내용이 말한 데까지만 쓴다.",
    "- 제목만 보고 경위·원인·수치를 미루어 채우지 않는다. 제목만 있는 자료는 근거 목록에 없다.",
    "- 출처를 줄 세우지 않고, 제목과 원문 문장은 본문에 옮기지 않고 주석에 맡긴다.",
    "- 근거에 없는 수치·날짜·이름을 만들지 않는다. 받지 못한 지표를 0이나 추정치로 채우지 않는다.",
  ].join("\n");
}

const STATE_LABEL: Record<WebBriefSectionState, { ko: string; en: string }> = {
  ok: { ko: "받음", en: "received" },
  empty: { ko: "받았고 해당 없음", en: "received, none matched" },
  unavailable: { ko: "받지 못함", en: "unavailable" },
};

export function buildWebBriefUser(input: WebBriefInput, sources: readonly WebBriefSource[]): string {
  const en = input.lang === "en";
  const kindLabel = (kind: WebBriefSourceKind): string => {
    if (kind === "market") return en ? "market pricing" : "시장 가격";
    if (kind === "signal") return en ? "physical or macro indicator" : "실물·거시 지표";
    if (kind === "news") return en ? "news report" : "보도";
    if (kind === "official") return en ? "official document" : "정부·국제기구 문서";
    return en ? "research group" : "연구기관";
  };
  const lines = sources.map((s) => {
    // 근거마다 무엇까지 봤는지 밝힌다: 확인된 문장 > 발행처 요약 > 수치 원문 > 제목
    const seen =
      s.kind === "market" || s.kind === "signal"
        ? en
          ? "live numbers"
          : "수치 원문"
        : s.quote
          ? en
            ? "quote verified"
            : "인용 확인"
          : s.summary
            ? en
              ? "summary only"
              : "요약만 확인"
            : en
              ? "title only"
              : "제목만 확인";
    const head = `[${s.n}] ${s.org} · ${kindLabel(s.kind)} · ${s.date} · ${seen} 「${s.title}」`;
    const tail: string[] = [];
    if (s.quote) tail.push(`    ${en ? "Verified sentence" : "확인된 문장"}: “${s.quote}”`);
    if (s.summary) {
      const label =
        s.kind === "market" || s.kind === "signal"
          ? en
            ? "Measured values"
            : "측정값"
          : en
            ? "Summary from the outlet or issuer"
            : "발행처·피드 요약";
      tail.push(`    ${label}: ${s.summary}`);
    }
    if (s.url) tail.push(`    ${s.url}`);
    return [head, ...tail].join("\n");
  });

  const facts = (input.facts ?? []).map((row) => clean(row, MAX_FACT)).filter(Boolean).slice(0, MAX_FACTS);

  if (input.anchorKind === "live") {
    const marketState = input.marketState ?? ((input.marketRows?.length ?? 0) > 0 ? "ok" : "unavailable");
    const signalState = input.signalState ?? ((input.signalRows?.length ?? 0) > 0 ? "ok" : "unavailable");
    const head = en
      ? [
          `Live market snapshot: ${input.dateLabel || "time unknown"}`,
          `Central question: ${input.title}`,
          `Prediction-market data: ${STATE_LABEL[marketState].en} · physical and macro data: ${STATE_LABEL[signalState].en}`,
          "This is a thesis-style paper on the live question that moved most in the last 24 hours. Build the argument from the numbered market, indicator, official and research sources only. Where a feed was unavailable, say so instead of estimating.",
          ...(facts.length > 0 ? ["Snapshot lines (values from the live feeds, not findings):", ...facts.map((row) => `- ${row}`)] : []),
        ]
      : [
          `실시간 시장 스냅샷: ${input.dateLabel || "시각 미상"}`,
          `중심 질문: ${input.title}`,
          `예측시장 자료: ${STATE_LABEL[marketState].ko} · 실물·거시 자료: ${STATE_LABEL[signalState].ko}`,
          "지난 24시간 가장 크게 움직인 질문에 대한 논문형 심층 보고서다. 번호가 붙은 시장·지표·공식 문서·연구기관 근거만으로 논증을 세운다. 받지 못한 자료는 추정하지 말고 받지 못했다고 적는다.",
          ...(facts.length > 0 ? ["스냅샷 값(실시간 피드의 수치이고 판정이 아니다):", ...facts.map((row) => `- ${row}`)] : []),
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
    return `${head.join("\n")}\n\n${en ? "Sources you may use" : "쓸 수 있는 근거"}:\n${lines.join("\n")}${tail.length > 0 ? `\n${tail.join("\n")}` : ""}\n\n${writingGuide(input.lang)}`;
  }

  if (input.anchorKind === "issue") {
    const issueHead = en
      ? [
          `Long-running issue: ${input.title}`,
          `Scope: ${input.place || "unknown"} · Material period: ${input.dateLabel || "unknown"}`,
          "This is not a single event. It is an issue that has run for months or years. Write where it stands now and how the recent material moves it, not the story of one incident.",
          '- "Thesis and market pricing": what the recent official documents and research pieces show has happened lately, in date order, kept apart from what a party only claims. Say plainly that no prediction-market price is attached if there is none.',
          '- "Official dispatches and think-tank synthesis": compare how the research groups read the same issue. If they do not disagree in this material, say so.',
          '- "Counter-thesis and falsification": the conditions that would overturn the reading, from the gaps in this material.',
          "Counted facts (these are counts of the material we hold, not findings):",
          ...facts.map((row) => `- ${row}`),
        ]
      : [
          `장기 사안: ${input.title}`,
          `범위: ${input.place || "미상"} · 자료 기간: ${input.dateLabel || "미상"}`,
          "사건 한 건이 아니라 몇 달~몇 해 이어지는 사안이다. 사건 하나의 경위가 아니라, 이 사안이 지금 어디에 와 있고 최근 자료가 그 흐름을 어떻게 움직였는지를 쓴다.",
          "- 「문제 제기와 시장 가격 반영」: 최근 공식 문서와 연구기관 글이 보여 주는 최근 일을 날짜 순서로 쓰고, 당사자가 주장만 한 것과 나눈다. 예측시장 가격이 붙어 있지 않으면 붙어 있지 않다고 적는다.",
          "- 「1차 공식 문서와 연구기관 대조」: 연구기관들이 같은 사안을 어떻게 다르게 읽는지 견준다. 이 자료에서 갈리지 않으면 그렇다고 쓴다.",
          "- 「반론 및 대안 가설」: 이 자료의 빈칸에서 이 판단을 뒤집을 조건을 적는다.",
          "센 것(쌓인 자료를 센 값이고 판정이 아니다):",
          ...facts.map((row) => `- ${row}`),
        ];
    return `${issueHead.join("\n")}\n\n${en ? "Sources you may use" : "쓸 수 있는 근거"}:\n${lines.join("\n")}\n\n${writingGuide(input.lang)}`;
  }

  // 제목만 있던 자료는 근거에서 빠졌으므로 모델에는 실제로 넘긴 검증 근거 수를 알려 준다
  const verifiedCounts = {
    articles: sources.filter((s) => s.kind === "news").length,
    official: sources.filter((s) => s.kind === "official").length,
    research: sources.filter((s) => s.kind === "research").length,
  };
  const head = en
    ? [
        `Matter: ${input.title}`,
        `Where: ${input.place || "unknown"} · When: ${input.dateLabel || "unknown"}`,
        input.verdict ? `Cross-check verdict: ${input.verdict.label} (${input.verdict.basis})` : "Cross-check verdict: none",
        `Counts: ${input.counts.checked} checkpoints, ${input.counts.confirmed} confirmed, ${input.counts.likely} likely, ${input.counts.noData} with no material. ${verifiedCounts.articles} reports, ${verifiedCounts.official} official documents, ${verifiedCounts.research} research pieces.`,
      ]
    : [
        `사안: ${input.title}`,
        `장소: ${input.place || "미상"} · 시각: ${input.dateLabel || "미상"}`,
        input.verdict ? `교차 판정: ${input.verdict.label} (${input.verdict.basis})` : "교차 판정: 없음",
        `센 것: 확인할 점 ${input.counts.checked}개, 확인 ${input.counts.confirmed}, 유력 ${input.counts.likely}, 자료 없음 ${input.counts.noData}. 보도 ${verifiedCounts.articles}건, 정부 문서 ${verifiedCounts.official}건, 연구기관 글 ${verifiedCounts.research}건.`,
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

  return `${head.join("\n")}\n\n${en ? "Sources you may use" : "쓸 수 있는 근거"}:\n${lines.join("\n")}${tail.length > 0 ? `\n${tail.join("\n")}` : ""}\n\n${writingGuide(input.lang)}`;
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
    // 확인된 원문 문장이거나, 근거 글의 제목·요약을 그대로 옮긴 경우만 통과한다
    const verified = sources.some(
      (s) =>
        (s.quote && s.quote.includes(inner)) ||
        (s.title && s.title.includes(inner.trim())) ||
        (s.summary && s.summary.includes(inner.trim())),
    );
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
    // 원문 문장은 본문에 넣지 않는다 — 번호만 달고, 문장은 보고서 아래 주석이 싣는다
    return `[[${n}]]`;
  });

  text = text.replace(MARKER, (_full, digits: string) => {
    const n = Number(digits);
    if (!byN.has(n)) {
      issues.push(`unknown-marker:${n}`);
      return "";
    }
    return `[${n}]`;
  });
  // 같은 번호가 이어 붙으면 한 번만 둔다([3][3] → [3])
  text = text.replace(/(\[\d{1,2}\])(?:\s*\1)+/g, "$1");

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
 * 없는 번호를 단 문장, 근거 없는 인용 표지, 확인되지 않은 직접 인용이 든 문장, 근거 밖의 URL·수치·출처가 든 문장은 뺀다.
 * "~로 확인됨" 같은 미검증 단정은 중립 표현으로 바꾼 문장을 남긴다.
 */
function keptSentences(
  raw: string,
  sources: readonly WebBriefSource[],
  grounding: string,
  lang: WebBriefLang,
): { text: string; issues: string[] } {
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
    const grounded = sanitizeGroundedText(assembled.text, { sourceText: grounding, lang });
    if (grounded.violations.length > 0) {
      const hard = grounded.violations.filter((v) => v.kind !== "unverified-claim");
      if (hard.length > 0) {
        for (const kind of new Set(hard.map((v) => `grounding:${v.kind}`))) issues.push(kind);
      }
      if (!grounded.text || grounded.text.length < 8) continue;
      kept.push(grounded.text);
      continue;
    }
    kept.push(assembled.text);
  }
  return { text: kept.join(" ").trim(), issues };
}

function paragraphsOf(
  value: unknown,
  sources: readonly WebBriefSource[],
  grounding: string,
  lang: WebBriefLang,
): { paragraphs: string[]; issues: string[] } {
  if (!Array.isArray(value)) return { paragraphs: [], issues: ["missing-section"] };
  const paragraphs: string[] = [];
  const issues: string[] = [];
  for (const row of value.slice(0, 6)) {
    if (typeof row !== "string") continue;
    const built = keptSentences(plainOf(row), sources, grounding, lang);
    issues.push(...built.issues);
    if (built.text.length < 8) continue;
    paragraphs.push(built.text.slice(0, MAX_PARAGRAPH));
  }
  return { paragraphs, issues };
}

/** 번호 근거의 제목·요약·인용·날짜·주소를 한 덩어리로 묶는다 — 사후 검사의 허용 근거 */
function webBriefSourceGrounding(sources: readonly WebBriefSource[]): string {
  return sources
    .map((s) => [s.n, s.kind, s.org, s.title, s.summary ?? "", s.quote ?? "", s.date, s.url ?? ""].join(" "))
    .join("\n");
}

/** 라우트가 모델 응답 사후 검사에 쓰는 허용 근거 — 검증된 번호 근거와 모델에 건넨 입력 값 */
export function webBriefGroundingTextOf(input: WebBriefInput, sources: readonly WebBriefSource[]): string {
  // 제목만 있어 근거에서 뺀 자료의 제목·URL은 사후 검사의 허용 근거에도 넣지 않는다
  const rest: Record<string, unknown> = { ...input };
  delete rest.articles;
  delete rest.officialDocs;
  delete rest.researchItems;
  return [JSON.stringify(rest), webBriefSourceGrounding(sources)].join("\n");
}

function fillTo<T>(rows: T[], n: number, filler: T): T[] {
  const out = rows.slice(0, n);
  while (out.length < n) out.push(filler);
  return out;
}

/**
 * 모델이 준 JSON을 화면 모양으로 다듬는다.
 * 규칙을 어긴 문장은 빼고 `issues`에 남긴다. 다섯 장 가운데 하나라도 비거나 초록이 너무 짧으면 null이다.
 * 여기서 null이면 라우트가 폴백으로 돌아간다 — 빈 칸을 남기지 않는다.
 */
export function parseWebBriefResponse(
  text: string,
  sources: readonly WebBriefSource[],
  lang: WebBriefLang = "ko",
  groundingText?: string,
): { brief: WebBriefBody; issues: string[] } | null {
  const grounding = groundingText ?? webBriefSourceGrounding(sources);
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

  const thesis = keptSentences(thesisRaw, sources, grounding, lang);
  const summary = keptSentences(summaryRaw, sources, grounding, lang);
  issues.push(...thesis.issues, ...summary.issues);
  if (!thesis.text || summary.text.length < 40) return null;

  const rawSections = (raw.sections ?? {}) as Record<string, unknown>;
  const sections: { id: WebBriefSectionId; paragraphs: string[] }[] = [];
  for (const def of WEB_BRIEF_SECTIONS) {
    const built = paragraphsOf(rawSections[def.id], sources, grounding, lang);
    issues.push(...built.issues);
    if (built.paragraphs.length === 0) return null;
    sections.push({ id: def.id, paragraphs: built.paragraphs });
  }

  const en = lang === "en";
  // 신호·한계 문장도 라우트가 입력 전체를 근거로 넘긴 경우에만 같은 기준으로 검사한다
  const groundItem = (row: string): string => {
    if (!groundingText) return row;
    const grounded = sanitizeGroundedText(row, { sourceText: grounding, lang });
    if (grounded.violations.length > 0) {
      const hard = grounded.violations.filter((v) => v.kind !== "unverified-claim");
      if (hard.length > 0) {
        for (const kind of new Set(hard.map((v) => `grounding:${v.kind}`))) issues.push(kind);
      }
    }
    return grounded.text;
  };
  const watchRows = Array.isArray(raw.watch)
    ? raw.watch
        .map((row) => clean(scrubAiTells(typeof row === "string" ? row : ""), MAX_WATCH))
        .filter(Boolean)
        .map(groundItem)
        .filter(Boolean)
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
        .map(groundItem)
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
 * 모델을 못 쓰거나 응답이 규칙을 어겼을 때 같은 근거로 만드는 논문형 6단 글.
 * 새 사실을 만들지 않고, 넘겨받은 판정·시장 수치·지표·근거·공백만 문장으로 잇는다.
 * 인용은 확인된 연구기관 문장에만 붙는다.
 */
export function fallbackWebBrief(input: WebBriefInput, sources: readonly WebBriefSource[]): WebBriefBody {
  const en = input.lang === "en";
  const byKind = (kind: WebBriefSourceKind) => sources.filter((s) => s.kind === kind);
  const markets = byKind("market");
  const signals = byKind("signal");
  const news = byKind("news");
  const official = byKind("official");
  const research = byKind("research");

  const issue = input.anchorKind === "issue";
  const live = input.anchorKind === "live";
  const facts = (input.facts ?? []).map((row) => clean(row, MAX_FACT)).filter(Boolean);

  /** 문장 끝을 맞춘다 — 요약에는 마침표가 없을 때가 많다 */
  const ending = (text: string) => (/[.!?。]$/.test(text) ? text : `${text}.`);
  const summaryText = (value: string | null | undefined) => {
    const text = clean(value, MAX_SOURCE_SUMMARY);
    return text ? ending(text) : "";
  };
  /** 따옴표 안에 넣을 때는 끝 마침표를 빼 문장 부호가 겹치지 않게 한다 */
  const inside = (text: string) => text.replace(/[.。]\s*$/, "");
  const cite = (s: WebBriefSource) =>
    en
      ? `${s.org}'s piece${s.date ? ` (${s.date})` : ""}[${s.n}]`
      : `${s.date ? `${s.date} ` : ""}${s.org}의 글[${s.n}]`;
  const orgsOf = (rows: readonly WebBriefSource[]) => [...new Set(rows.map((s) => s.org))];
  const sentence = (row: string) => {
    const text = row.trim().replace(/[.。]+$/, "");
    return text ? `${text}.` : "";
  };
  const shortQuote = research.find((s) => (s.quote ?? "").length <= 220) ?? null;

  /** 근거가 담고 있는 속 내용 — 받은 요약을 마침표 하나로 다듬는다. 요약이 없으면 빈 문자열 */
  const substantial = (s: WebBriefSource): string => inside(summaryText(s.summary));

  /**
   * 한 층(보도·공식 문서)이 전한 속 내용을 한 문단으로 엮는다.
   * 자료마다 "A가 …를 보도했습니다"를 세우는 대신 요약을 이어 한 흐름으로 읽히게 하고, 번호는 그 내용 뒤에 붙인다.
   */
  const layerParagraph = (rows: readonly WebBriefSource[], opener: { ko: string; en: string }): string => {
    if (rows.length === 0) return "";
    const filled = rows.filter((s) => substantial(s));
    const bare = rows.filter((s) => !substantial(s));
    const parts: string[] = [];
    if (filled.length > 0) {
      parts.push(en ? opener.en : opener.ko);
      for (const s of filled) parts.push(`${substantial(s)}[${s.n}].`);
    }
    if (bare.length > 0) {
      const list = bare.map((s) => `${s.org}[${s.n}]`).join(", ");
      parts.push(
        en
          ? `No summary came with ${list}, so the notes hold only the title; what each reported has to be read at the original.`
          : `요약이 붙지 않은 자료는 ${list}입니다. 제목만 주석에 있고, 그 자료가 무엇을 전했는지는 원문에서 확인해야 합니다.`,
      );
    }
    return parts.join(" ");
  };

  /** 연구기관 하나가 남긴 내용 — 확인된 문장이 있으면 그것을, 없으면 붙어 온 요약을 짚는다 */
  const describeResearch = (s: WebBriefSource): string => {
    const summary = substantial(s);
    if (s.quote) {
      return en
        ? `${s.org} took up this matter${s.date ? ` (${s.date})` : ""}[${s.n}]. The sentence we verified is given word for word in note ${s.n}; the server holds no translation of it.`
        : `${josa(s.org, "은/는")} ${s.date ? `${s.date}에 ` : ""}이 사안을 다뤘습니다[${s.n}]. 확인된 원문 문장은 주석 ${s.n}에 그대로 있고, 번역은 이 글에 없습니다.`;
    }
    if (summary) {
      return en
        ? `${s.org} wrote on this matter${s.date ? ` (${s.date})` : ""}[${s.n}], and its summary says ${summary}.`
        : `${josa(s.org, "은/는")} ${s.date ? `${s.date}에 ` : ""}이 사안을 다뤘습니다[${s.n}]. 글에 붙은 요약은 이렇습니다. ${summary}`;
    }
    return en
      ? `${s.org} covered this matter${s.date ? ` (${s.date})` : ""}[${s.n}], but no sentence from its text could be verified, so only its title, in the notes, is held.`
      : `${josa(s.org, "은/는")} ${s.date ? `${s.date}에 ` : ""}이 사안을 다뤘습니다[${s.n}]. 본문 문장은 확인하지 못해 제목만 주석에 옮겼습니다.`;
  };

  /** 발행 시각 — ISO(at)를 먼저 보고, 없으면 화면용 날짜 표기에서 연·월·일을 읽는다 */
  const timeOf = (s: WebBriefSource): number | null => {
    if (s.at) {
      const t = Date.parse(s.at);
      if (Number.isFinite(t)) return t;
    }
    const m = s.date.match(/(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/);
    if (!m) return null;
    const t = Date.parse(`${m[1]}-${(m[2] ?? "").padStart(2, "0")}-${(m[3] ?? "").padStart(2, "0")}T00:00:00Z`);
    return Number.isFinite(t) ? t : null;
  };
  const chronological = [...sources]
    .map((s) => ({ s, t: timeOf(s) }))
    .filter((row): row is { s: WebBriefSource; t: number } => row.t !== null)
    .sort((a, b) => a.t - b.t)
    .map(({ s }) => `${s.date} ${s.org}[${s.n}]`);

  const verdictLine = input.verdict
    ? en
      ? `The cross-check verdict for this matter is “${input.verdict.label}”. ${input.verdict.basis}`
      : `이 사안의 교차 판정은 '${input.verdict.label}'입니다. ${input.verdict.basis}`
    : null;

  const countLine = en
    ? `We hold ${news.length} reports, ${official.length} official documents and ${research.length} research pieces on it.`
    : `보도 ${news.length}건, 정부·국제기구 문서 ${official.length}건, 연구기관 글 ${research.length}건을 묶었습니다.`;

  // 보도가 있으면 첫 보도, 없으면 공식 문서·연구기관 글 가운데 발행 시각이 가장 늦은 것
  const newest = [...official, ...research].reduce<WebBriefSource | null>(
    (best, s) => (!best || (timeOf(s) ?? -Infinity) > (timeOf(best) ?? -Infinity) ? s : best),
    null,
  );
  const lead = news[0] ?? newest;
  const leadLine = !lead
    ? ""
    : lead.kind === "news"
      ? en
        ? `${lead.org} reported on this matter[${lead.n}]; its headline is in the notes.`
        : `${josa(lead.org, "이/가")} 이 사안을 보도했습니다[${lead.n}]. 제목은 아래 주석에 있습니다.`
      : en
        ? `The latest piece is ${cite(lead)}.`
        : `가장 최근 자료는 ${cite(lead)}입니다.`;

  /* ── 시장 가격 문장 ─────────────────────────────────────── */

  const marketRows = input.marketRows ?? [];
  const signalRows = input.signalRows ?? [];
  const primary = marketRows[0] ?? null;
  const marketState = input.marketState ?? (marketRows.length > 0 ? "ok" : live ? "unavailable" : "empty");
  const signalState = input.signalState ?? (signalRows.length > 0 ? "ok" : live ? "unavailable" : "empty");

  const pct = (v: number | null) => (v === null ? "" : `${v.toFixed(1)}%`);
  const signedPp = (v: number) => `${signedText(v)}%p`;
  const venueOf = (row: WebBriefMarketRow) => clean(row.venue, 40) || (en ? "the prediction market" : "예측시장");

  /** 1차 가설 — 실시간 논문이면 첫 급변 질문, 아니면 판정·장기 사안·첫 자료 */
  let thesis: string;
  if (live) {
    if (primary) {
      const venue = venueOf(primary);
      const spread =
        primary.kalshiProbabilityPct !== null && primary.kalshiSpreadPp !== null
          ? en
            ? ` Kalshi prices it at ${pct(primary.kalshiProbabilityPct)}, a spread of ${signedText(primary.kalshiSpreadPp)}%p.`
            : ` Kalshi는 ${pct(primary.kalshiProbabilityPct)}로 매겨 두 거래소의 차이는 ${signedText(primary.kalshiSpreadPp)}%p다.`
          : "";
      if (en) {
        const first =
          primary.probabilityPct !== null
            ? `${venue} puts the probability at ${pct(primary.probabilityPct)}${primary.changePp24h !== null ? `, a ${signedPp(primary.changePp24h)} move over 24 hours` : ""}.`
            : `${venue} carries no current probability in the feed.`;
        thesis = `${first}${spread} The test is whether the move rests on physical, macro or official evidence, and what would falsify that reading.`;
      } else {
        const first =
          primary.probabilityPct !== null
            ? `${josa(venue, "은/는")} 이 질문의 확률을 ${pct(primary.probabilityPct)}로 매기고${primary.changePp24h !== null ? ` 24시간 동안 ${signedPp(primary.changePp24h)} 움직였다` : " 있다"}.`
            : `${josa(venue, "은/는")} 이 질문의 현재 확률을 제공하지 않았다.`;
        thesis = `${first}${spread} 이 움직임이 실물 지표와 공식 문서로 뒷받침되는지, 어떤 조건에서 반증되는지 짚는다.`;
      }
    } else if (en) {
      thesis = "No prediction market moved beyond the threshold in the last 24 hours, so this paper reads the physical, macro and official material that did change.";
    } else {
      thesis = "최근 24시간 안에 기준을 넘어 크게 움직인 예측시장 질문이 없다. 대신 새로 잡힌 실물·거시 지표와 공식 원문으로 판단을 세운다.";
    }
  } else {
    thesis =
      verdictLine ??
      (issue
        ? en
          ? `${input.title} is a long-running issue, so this report follows the material that has built up on it instead of a single verdict.`
          : `${josa(input.title, "은/는")} 장기 사안이라, 판정 한 줄 대신 최근에 쌓인 자료를 따라 쓴다.`
        : leadLine ||
          (en ? "No cross-check verdict has been recorded for this matter yet." : "이 사안에는 아직 교차 판정이 붙지 않았습니다."));
  }

  /* ── 초록 ─────────────────────────────────────────────── */

  const abstractParts: string[] = [];
  if (live) {
    if (primary) {
      const venue = venueOf(primary);
      const p =
        primary.probabilityPct !== null
          ? en
            ? `${venue} currently implies ${pct(primary.probabilityPct)}`
            : `${josa(venue, "은/는")} 현재 확률을 ${pct(primary.probabilityPct)}로 매긴다`
          : en
            ? `${venue} gives no current probability`
            : `${josa(venue, "은/는")} 현재 확률을 제공하지 않았다`;
      const c =
        primary.changePp24h !== null
          ? en
            ? `, ${signedPp(primary.changePp24h)} over 24 hours`
            : `. 24시간 변화는 ${signedPp(primary.changePp24h)}다`
          : "";
      const k =
        primary.kalshiProbabilityPct !== null && primary.kalshiSpreadPp !== null
          ? en
            ? ` Kalshi prices it at ${pct(primary.kalshiProbabilityPct)} (${signedText(primary.kalshiSpreadPp)}%p spread)`
            : ` Kalshi는 ${pct(primary.kalshiProbabilityPct)}로 매겨 괴리는 ${signedText(primary.kalshiSpreadPp)}%p다`
          : "";
      abstractParts.push(`${p}${c}[${markets[0]!.n}].${k ? `${k}.` : ""}`);
      abstractParts.push(en ? "The question is whether that move is backed by physical, macro and official evidence." : "그 움직임이 실물·거시 지표와 1차 공식 문서로 뒷받침되는지 확인한다.");
    } else if (marketState === "unavailable") {
      abstractParts.push(en ? "The prediction-market feed was unavailable, so no market-implied probability is given here." : "예측시장 자료를 받지 못해 시장이 매긴 확률을 적지 못했다.");
    } else {
      abstractParts.push(en ? "No market crossed the move threshold in the last 24 hours, so the paper rests on the physical, macro and official material." : "최근 24시간 안에 기준을 넘어 움직인 예측시장 질문이 없어, 실물·거시 지표와 공식 원문으로 판단을 세운다.");
    }
    if (signalRows.length > 0) {
      abstractParts.push(
        en
          ? `${signalRows.length} physical or macro indicator${signalRows.length === 1 ? "" : "s"} moved beyond the usual line.`
          : `실물·거시 지표 ${signalRows.length}건이 기준선을 넘거나 참고할 값으로 잡혔다.`,
      );
    } else if (signalState === "unavailable") {
      abstractParts.push(en ? "The physical and macro feeds were unavailable." : "실물·거시 자료는 받지 못했다.");
    } else {
      abstractParts.push(en ? "No physical or macro indicator crossed its threshold." : "기준을 넘은 실물·거시 이상 신호는 없었다.");
    }
    abstractParts.push(
      en
        ? `The report compares ${official.length} official document${official.length === 1 ? "" : "s"} and ${research.length} research piece${research.length === 1 ? "" : "s"}, then sets out what would falsify the reading in part 4.`
        : `1차 공식 문서 ${official.length}건과 연구기관 글 ${research.length}건을 대조했고, 반증 조건은 4장에 적었다.`,
    );
  } else {
    const summaryParts: string[] = [];
    if (issue) summaryParts.push(thesis);
    if (leadLine && leadLine !== thesis) summaryParts.push(leadLine);
    if (shortQuote && shortQuote !== lead) {
      summaryParts.push(
        en
          ? `${shortQuote.org} also wrote on it[${shortQuote.n}]; the verified sentence is in the notes.`
          : `${josa(shortQuote.org, "은/는")} 이 사안을 분석했습니다[${shortQuote.n}]. 확인된 원문 문장은 아래 주석에 있습니다.`,
      );
    }
    if (issue && facts[0]) summaryParts.push(facts[0]);
    if (!issue && verdictLine && verdictLine !== thesis) summaryParts.push(verdictLine);
    summaryParts.push(en ? "No prediction-market price is attached to this matter." : "이 사안에는 예측시장 가격이 붙어 있지 않다.");
    summaryParts.push(countLine);
    abstractParts.push(...summaryParts);
  }
  const summary = abstractParts.join(" ").replace(/\s{2,}/g, " ").trim();

  /* ── 1장. 문제 제기와 시장 가격 반영 ──────────────────────── */

  const market: string[] = [];
  if (marketRows.length > 0) {
    market.push(
      en
        ? `Over the last 24 hours the prediction market moved first on this question.`
        : `지난 24시간 이 질문은 예측시장에서 가장 먼저 움직였다.`,
    );
    for (let i = 0; i < marketRows.length; i += 1) {
      const row = marketRows[i]!;
      const src = markets[i];
      if (!src) continue;
      const venue = venueOf(row);
      const vol = usdShort(row.volumeUsd);
      let line: string;
      if (en) {
        const bits: string[] = [];
        bits.push(row.probabilityPct !== null ? `${venue} puts the probability at ${pct(row.probabilityPct)}` : `${venue} carries no probability in the feed`);
        if (row.changePp24h !== null) bits.push(`a 24-hour change of ${signedPp(row.changePp24h)}`);
        if (vol) bits.push(`24-hour volume ${vol}`);
        if (row.daysToClose !== null) bits.push(`${row.daysToClose} days to close`);
        line = `${bits.join(", ")}[${src.n}].`;
        line = `${line[0]!.toUpperCase()}${line.slice(1)}`;
      } else {
        const first =
          row.probabilityPct !== null
            ? `${josa(venue, "은/는")} 확률을 ${pct(row.probabilityPct)}로 매겼다`
            : `${josa(venue, "은/는")} 확률 값을 주지 않았다`;
        const parts: string[] = [first];
        if (row.changePp24h !== null) parts.push(`24시간 변화는 ${signedPp(row.changePp24h)}다`);
        if (vol) parts.push(`24시간 거래대금은 ${vol}다`);
        if (row.daysToClose !== null) parts.push(`마감까지 ${row.daysToClose}일 남았다`);
        line = `${parts.join(". ")}[${src.n}].`;
      }
      if (row.kalshiProbabilityPct !== null && row.kalshiSpreadPp !== null) {
        line += en
          ? ` Kalshi puts it at ${pct(row.kalshiProbabilityPct)}, a spread of ${signedText(row.kalshiSpreadPp)}%p[${src.n}].`
          : ` Kalshi는 ${pct(row.kalshiProbabilityPct)}로 매겨 두 거래소의 차이는 ${signedText(row.kalshiSpreadPp)}%p다[${src.n}].`;
      }
      if (row.causeKind === "news") {
        line += en ? " Recent reporting points to a news trigger, taken up below." : " 최근 보도가 촉발 요인으로 지목됐다. 그 내용은 아래에서 따로 본다.";
      } else if (row.causeKind === "whale") {
        line += en ? " No matching report was found; a large whale fill was recorded in the last 30 minutes." : " 맞는 보도는 없었고 최근 30분 안에 큰손 체결이 잡혔다.";
      } else {
        line +=
          row.cause && row.cause.length > 0
            ? en
              ? ` Trigger: ${row.cause}.`
              : ` ${row.cause}.`
            : en
              ? " No trigger was confirmed."
              : " 확인된 촉발 요인은 없다.";
      }
      market.push(line);
    }
    if (input.gaps.length > 0) {
      market.push(
        en
          ? `What is not confirmed: ${input.gaps.slice(0, 2).map(sentence).join(" ")}`
          : `아직 확인하지 못한 점이 있다. ${input.gaps.slice(0, 2).map(sentence).join(" ")}`,
      );
    } else if (verdictLine) {
      market.push(verdictLine);
    }
    if (news.length > 0) {
      const newsLayer = layerParagraph(news, {
        ko: "이 움직임을 다룬 보도가 붙인 요약은 이렇다. 기사 본문을 읽은 것은 아니다.",
        en: "The summaries attached to reports on this move are these. The article texts were not read.",
      });
      if (newsLayer) market.push(newsLayer);
    }
  } else {
    // 사건·문서·장기 사안 — 시장 가격이 없는 사안을 문서와 보도로 문제 삼는다
    market.push(
      en
        ? "No prediction-market price is attached to this matter, so the market-implied probability and its 24-hour move are not available. The case below rests on reporting and documents."
        : "이 사안에는 예측시장 가격이 붙어 있지 않아, 시장이 매긴 확률과 24시간 변화는 확인할 수 없다. 아래 문제 제기는 보도와 문서로 세운다.",
    );
    if (!issue && verdictLine) market.push(verdictLine);
    if (leadLine && leadLine !== thesis) market.push(leadLine);

    const timed = [...news, ...official]
      .map((s) => ({ s, t: timeOf(s) }))
      .filter((row): row is { s: WebBriefSource; t: number } => row.t !== null)
      .sort((a, b) => a.t - b.t);
    const span =
      timed.length >= 2 && timed[0]!.s.date !== timed[timed.length - 1]!.s.date
        ? `${timed[0]!.s.date}~${timed[timed.length - 1]!.s.date}`
        : "";
    const materialKo = [
      `원문 주소가 확인된 보도 ${news.length}건`,
      official.length > 0 ? `정부·국제기구 문서 ${official.length}건` : "",
      research.length > 0 ? `연구기관 글 ${research.length}건` : "",
    ]
      .filter(Boolean)
      .join(", ");
    market.push(
      en
        ? `${span ? `Between ${span}, the material we hold is ` : "The material we hold is "}${news.length} report${news.length === 1 ? "" : "s"} with a working link${official.length > 0 ? `, ${official.length} official document${official.length === 1 ? "" : "s"}` : ""}${research.length > 0 ? ` and ${research.length} research piece${research.length === 1 ? "" : "s"}` : ""}. What is confirmed here ends at which material exists; whether what it says is true has to be checked separately.`
        : `${span ? `${span} 자료를 보면, ` : ""}${josa(materialKo, "이/가")} 모였습니다. 여기서 확인된 것은 어떤 자료가 나왔는지까지이고, 그 자료가 전한 내용이 사실인지는 따로 확인해야 합니다.`,
    );
    const newsLayer = layerParagraph(news, {
      ko: "보도가 전한 속 내용은 이렇습니다. 매체가 붙인 요약에서 온 것이고, 기사 본문을 읽은 것은 아닙니다.",
      en: "What the reports carry is this. It comes from the summaries the outlets attached; the article texts were not read.",
    });
    if (newsLayer) market.push(newsLayer);
    if (official.length > 0) {
      market.push(
        en
          ? "A document records what its issuer says. It does not show that the claim is true, so what we hold ends at what the issuer put in its summary."
          : "문서는 발행처가 자기 입장을 적은 글이라, 무엇을 말했는지는 보여 주지만 그것이 사실인지는 말해 주지 않습니다.",
      );
    }
    if (chronological.length >= 2) {
      const order =
        chronological.length <= 5
          ? chronological.join(" → ")
          : `${chronological.slice(0, 2).join(" → ")} → … → ${chronological.slice(-2).join(" → ")}`;
      market.push(en ? `Put in date order, the material runs ${order}.` : `자료를 날짜 순으로 세우면 ${order}입니다.`);
    }
    if (news.some((s) => summaryText(s.summary))) {
      market.push(
        en
          ? "A summary on a news item is the outlet's own short description, not its article text, so how the event unfolded and who is responsible still has to be read at the original."
          : "매체 요약은 기사와 별도로 매체가 직접 단 짧은 설명이라, 사건이 어떻게 진행됐고 책임이 어디에 있는지는 원문에서 확인해야 합니다.",
      );
    }
    if (news.length === 0 && official.length === 0) {
      market.push(
        research.length > 0
          ? en
            ? "No report or official document tied to this matter is in our pool yet; what we hold is the research below."
            : "이 사안에 맞물린 보도나 공식 문서가 우리 쪽에 아직 없고, 아래 연구기관 글만 있습니다."
          : en
            ? "No report, official document or research piece tied to this matter is in our pool yet."
            : "이 사안에 맞물린 보도, 공식 문서, 연구기관 글이 우리 쪽에 아직 하나도 없습니다.",
      );
    }
  }

  /* ── 2장. 실물·거시 실증 근거 ─────────────────────────────── */

  const empirical: string[] = [];
  if (signalRows.length > 0) {
    empirical.push(
      en
        ? "The physical and macro feeds we hold show the following readings, with each value tied to its official source below."
        : "우리가 받아 둔 실물·거시 피드에서 기준선을 넘거나 참고할 값이 잡혔다. 각 수치는 아래 번호의 공식 기관 자료에서 온 것이다.",
    );
    for (let i = 0; i < signalRows.length; i += 1) {
      const row = signalRows[i]!;
      const src = signals[i];
      if (!src) continue;
      const source = clean(row.source, 80);
      const label = clean(row.label, 120);
      const value = clean(row.value, 60);
      const detail = clean(row.detail, 400);
      if (en) {
        empirical.push(
          `According to ${source || "the official source"}, ${label} stood at ${value}.${detail ? ` ${ending(detail)}` : ""}[${src.n}].`,
        );
      } else {
        const subject = label ? `${label}${josa(label, "은/는")} ${value}` : value;
        empirical.push(`${source ? `${source} 기준으로 ` : ""}${subject}.${detail ? ` ${ending(detail)}` : ""}[${src.n}].`);
      }
    }
    if (en) {
      empirical.push(
        "These readings are levels and changes in the official feeds. They are not yet proof that the market move and the physical data share one cause; part 4 sets out what would break that link.",
      );
    } else {
      empirical.push("이 수치는 공식 피드의 수준과 변화다. 시장의 움직임과 실물 수치가 같은 원인을 가리킨다는 증거는 아니다. 그 연결을 끊는 조건은 4장에 적었다.");
    }
  } else if (live) {
    empirical.push(
      signalState === "unavailable"
        ? en
          ? "The physical and macro feeds were unavailable, so this part is left empty. No missing indicator is filled with zero or an estimate."
          : "실물·거시 자료를 받지 못해 이 장을 비웠다. 받지 못한 지표를 0이나 추정치로 채우지 않는다."
        : en
          ? "No physical or macro indicator we received crossed its alert threshold. A reading inside the threshold does not mean nothing changed on the ground."
          : "받아 온 자료 가운데 기준을 넘는 실물·거시 이상 신호는 없었다. 기준 안에 있다고 해서 현장에 변화가 없었다는 뜻은 아니다.",
    );
  } else {
    empirical.push(
      en
        ? "No live physical or macro indicator is attached to this report, so the chokepoint, energy, liquidity and auction readings were not checked here."
        : "이 보고서에는 실시간 실물·거시 지표가 붙어 있지 않아, 해협 통과량·에너지·유동성·국채 입찰 수치는 따로 확인하지 못했다.",
    );
    if (facts.length > 0) empirical.push(facts.join(" "));
  }

  /* ── 3장. 1차 공식 문서와 연구기관 대조 ───────────────────── */

  const officialSection: string[] = [];
  if (official.length > 0) {
    const officialLayer = layerParagraph(official, {
      ko: "정부·국제기구 문서가 밝힌 입장은 이렇습니다. 발행처가 붙인 요약에서 온 것입니다.",
      en: "The position the official documents state is this, taken from the summaries their issuers attached.",
    });
    if (officialLayer) officialSection.push(officialLayer);
    officialSection.push(
      en
        ? "A document records what its issuer says. It does not show that the claim is true, so what we hold ends at what the issuer put in its summary."
        : "문서는 발행처가 자기 입장을 적은 글이라, 무엇을 말했는지는 보여 주지만 그것이 사실인지는 말해 주지 않습니다.",
    );
  } else {
    officialSection.push(en ? "No first-party official document tied to this matter is in our material yet." : "이 사안에 맞물린 1차 공식 문서는 우리 자료에 아직 없다.");
  }

  let quotedSeen = 0;
  for (const src of research) {
    const line = describeResearch(src);
    if (!src.quote) {
      officialSection.push(line);
      continue;
    }
    quotedSeen += 1;
    officialSection.push(
      quotedSeen === 1
        ? en
          ? `${line} The sentence in the note shows how ${src.org} reads this matter; what it rests on has to be checked in the surrounding text at the original.`
          : `${line} 주석에 실은 문장은 ${src.org}가 이 사안을 어느 지점에서 판단하는지 보여 줍니다. 무엇을 근거로 그렇게 썼는지는 원문의 앞뒤 문맥과 글 끝에 붙은 자료에서 이어서 확인해야 합니다.`
        : en
          ? `${line} That line is kept in its original wording in the note, so its meaning has to be read at the original.`
          : `${line} 이 글의 문장도 주석에 원문 그대로 옮겼으니, 뜻은 원문 앞뒤 문맥에서 마저 읽어야 합니다.`,
    );
  }
  if (research.length === 0) {
    officialSection.push(en ? "No independent research piece is tied to this matter yet." : "이 사안에 붙은 독립 연구기관 글이 아직 없습니다.");
  }

  const officialOrgs = orgsOf(official);
  const researchOrgs = orgsOf(research);
  if (officialOrgs.length + researchOrgs.length >= 2) {
    const named = [...official, ...research].map(cite);
    officialSection.push(
      en
        ? `Those who have written on this are ${named.join(", ")}. This report compares their titles, summaries and verified sentences; it does not decide whose conclusion is right. Where two accounts conflict, the original at each note is where to check.`
        : `이 사안을 두고 글을 낸 곳은 ${named.join(", ")}입니다. 이 보고서는 제목과 요약, 확인된 문장을 대조했고 어느 기관의 결론이 맞는지는 가리지 않았습니다. 같은 사실을 두고 서로 어긋나는 서술이 있으면 각 번호의 원문에서 확인해야 합니다.`,
    );
  } else {
    officialSection.push(
      en
        ? `Only ${officialOrgs.length + researchOrgs.length} issuer has written on this so far, too few to show where institutions part ways.`
        : `지금까지 이 사안에 글을 낸 기관은 ${officialOrgs.length + researchOrgs.length}곳뿐이라, 기관들이 갈리는 지점을 보여 줄 수 없습니다.`,
    );
  }
  if (issue && facts.length > 1) officialSection.push(facts.slice(1).join(" "));

  /* ── 4장. 반론 및 대안 가설 ───────────────────────────────── */

  const counter: string[] = [];
  if (live) {
    const row = primary;
    if (row) {
      if (row.causeKind === "news") {
        counter.push(
          en
            ? "The weak link in this thesis is causation. A report was cited as the trigger, but timing alone does not tie the headline to the price move. If another outlet explains the same move differently, or an official record contradicts the report, the primary reading weakens."
            : "1차 가설에서 약한 곳은 인과다. 보도가 촉발 요인으로 지목됐지만 시점이 맞는다고 보도 내용과 가격 변화가 이어졌다고 단정할 수 없다. 다른 매체가 같은 움직임을 다르게 설명하거나 공식 원문이 보도 내용을 부정하면 이 가설은 약해진다.",
        );
      } else if (row.causeKind === "whale") {
        counter.push(
          en
            ? "Only a large whale fill was recorded, with no matching report. One large order pushing the price is an alternative to a genuine shift in expectations. If follow-up fills do not continue in the same direction, the single-order reading gains weight."
            : "맞는 보도 없이 큰손 체결만 잡혔다. 기대가 실제로 바뀌었다는 설명과 한 번의 큰 주문이 가격을 밀었다는 설명이 갈린다. 후속 체결이 같은 방향으로 이어지지 않으면 후자에 무게가 실린다.",
        );
      } else {
        counter.push(
          en
            ? "The weak link in this thesis is the trigger. The probability moved sharply but no matching report or whale fill was confirmed. That leaves room for a liquidity or position-unwind move instead of a shift in expectations. A later report or whale fill explaining the move would weaken this alternative."
            : "1차 가설에서 약한 곳은 촉발 요인이다. 확률은 크게 움직였지만 맞는 보도나 큰손 체결이 확인되지 않았다. 이 경우 기대가 바뀐 것과 유동성이나 포지션 청산으로 움직인 것을 가를 수 없다. 뒤늦게라도 관련 보도나 큰손 체결이 확인되면 이 대안 가설은 약해진다.",
        );
      }
      if (row.probabilityPct !== null) {
        const before = row.changePp24h !== null ? Math.max(0, Math.min(100, row.probabilityPct - row.changePp24h)) : null;
        if (before !== null) {
          counter.push(
            en
              ? `The price test is simple: if the probability returns toward ${before.toFixed(1)}%, the move is better read as a temporary shock than a repricing.`
              : `가격으로 반증할 조건은 분명하다. 확률이 변동 전 수준인 ${before.toFixed(1)}%로 되돌아가면 이번 움직임은 일시적 충격으로 읽는 편이 맞다.`,
          );
        }
      }
    }
    if (signalRows.length === 0) {
      counter.push(
        en
          ? "No physical or macro indicator moved with this question. If chokepoint transit, energy, liquidity or auction data moves the other way when it next updates, the market move loses its physical support."
          : "이 질문과 같은 방향으로 움직인 실물·거시 지표가 없다. 해협 통과량, 에너지, 유동성, 국채 입찰 자료가 다음 갱신에서 반대 방향으로 나오면 시장의 움직임은 실물 근거를 잃는다.",
      );
    } else {
      counter.push(
        en
          ? "The physical readings and the market move are separate series. If the indicators fall back to their baseline on the next update, or no official document backs the change, the link between them stays unproven."
          : "실물 수치와 예측시장의 움직임은 별개의 계열이다. 다음 갱신에서 지표가 기준선으로 되돌아가거나 이를 뒷받침하는 공식 문서가 나오지 않으면 두 움직임을 잇는 근거는 확인되지 않은 채로 남는다.",
      );
    }
    for (const gap of input.gaps.slice(0, 2)) {
      counter.push(en ? `Unconfirmed point: ${sentence(gap)} If this changes, the reading changes with it.` : `아직 확인하지 못한 점이 하나의 반증 조건이다. ${sentence(gap)} 이것이 확인되면 판단도 바뀐다.`);
    }
  } else {
    if (input.gaps.length > 0) {
      const gap = input.gaps.length > 1 ? input.gaps[input.gaps.length - 1]! : input.gaps[0]!;
      counter.push(
        en
          ? `The reading can still change on what is not yet confirmed. ${sentence(gap)} If that point comes out the other way, the primary thesis loses its support.`
          : `아직 확인하지 못한 부분이 있어 판단이 바뀔 수 있습니다. ${sentence(gap)} 이 점이 반대로 확인되면 1차 가설이 받치지 못하게 됩니다.`,
      );
      if (input.gaps.length > 1) {
        counter.push(en ? `Another open point: ${sentence(input.gaps[0]!)}` : `또 하나의 빈칸은 이렇습니다. ${sentence(input.gaps[0]!)}`);
      }
    }
    if (input.checks.length > 0) {
      counter.push(
        en
          ? `The desk already listed these checks; if one lands against the thesis, the reading is falsified: ${input.checks.slice(0, 2).map(sentence).join(" ")}`
          : `이미 적어 둔 확인 지점 가운데 하나가 가설과 반대로 나오면 판단이 반증됩니다. ${input.checks.slice(0, 2).map(sentence).join(" ")}`,
      );
    }
    if (official.length > 0 && research.length > 0) {
      counter.push(
        en
          ? "Where an official document and a research piece describe the same fact differently, the primary thesis cannot rest on either without the original text."
          : "공식 문서와 연구기관 글이 같은 사실을 다르게 서술하는 대목에서는 어느 한쪽도 원문 확인 없이 1차 가설의 근거로 삼을 수 없습니다.",
      );
    }
    if (counter.length === 0) {
      counter.push(
        en
          ? "No falsification condition is written in the material yet. A new official document or a field confirmation that contradicts the account above would overturn it."
          : "이 판단을 뒤집을 조건은 자료에 아직 적혀 있지 않습니다. 위 서술과 어긋나는 새 공식 문서나 현장 확인이 나오면 판단을 다시 세웁니다.",
      );
    }
  }

  /* ── 5장. 결론·검증 기준 및 참고문헌 ──────────────────────── */

  const watch = (input.checks.length > 0 ? input.checks : input.gaps).slice(0, 3).map((row) => clean(row, MAX_WATCH));
  const spareWatch = live
    ? en
      ? [
          "Whether the prediction market holds this probability or returns toward the level before the move.",
          "Whether the next update of chokepoint transit, EU gas storage, power prices, Federal Reserve net liquidity, the MOVE index or Treasury auctions confirms the same direction.",
          "Whether a new first-party official document or research piece on this question appears.",
        ]
      : [
          "예측시장 확률이 이번 변동 이전 수준으로 되돌아가는지, 아니면 이 수준을 유지하는지.",
          "해협 통과량, EU 가스 저장고, 영국과 독일 전력 도매가, 미 연방준비제도 순유동성, MOVE 지수, 미 국채 입찰의 다음 갱신이 같은 방향을 확인해 주는지.",
          "이 질문에 걸린 1차 공식 문서나 연구기관 글이 새로 나오는지.",
        ]
    : en
      ? [
          "Whether a government or international body issues a new document or statement on this matter.",
          "Whether a new research piece reaches a different conclusion from the ones cited here.",
          "A later independent report on this matter, from a source not listed here.",
        ]
      : [
          "정부·국제기구가 이 사안에 새 문서나 성명을 내는지.",
          "여기 인용한 글과 다른 결론을 내는 연구기관 글이 새로 나오는지.",
          "여기 없는 출처에서 이 사안을 다룬 독립 보도가 나오는지.",
        ];
  for (const row of spareWatch) {
    if (watch.length >= 3) break;
    if (!watch.includes(row)) watch.push(row);
  }

  const conclusion: string[] = [];
  if (live && primary) {
    const venue = venueOf(primary);
    const probTxt = primary.probabilityPct !== null ? `${pct(primary.probabilityPct)}` : null;
    conclusion.push(
      en
        ? `${venue} sits at ${probTxt ?? "no quoted probability"}${primary.changePp24h !== null ? ` after a ${signedPp(primary.changePp24h)} move` : ""}. The thesis in the abstract holds only while the evidence in parts 2 and 3 supports it and the falsification conditions in part 4 do not trigger.`
        : `${josa(venue, "은/는")} ${probTxt ? `${probTxt}를 가리키고 있다` : "확률 값을 주지 않았고"}${primary.changePp24h !== null ? ` 24시간 ${signedPp(primary.changePp24h)}의 움직임을 보였다` : ""}. 1장의 가설은 2·3장의 근거가 받쳐 주고 4장의 반증 조건이 드러나지 않는 동안만 유지된다.`,
    );
  } else if (live) {
    conclusion.push(en ? "The thesis rests on the physical, macro and official material above until new data contradicts it." : "1차 가설은 위 실물·거시 자료와 공식 문서가 받쳐 주는 동안 유지되고, 새 자료가 어긋나면 다시 본다.");
  } else {
    conclusion.push(
      en
        ? "The thesis follows the material above and the gaps still open. It stands until a later document or report contradicts it."
        : "1차 가설은 위 근거와 아직 채워지지 않은 빈칸을 따라 세웠습니다. 뒤에 나오는 문서나 보도가 이를 어긋나게 하면 다시 봅니다.",
    );
  }
  conclusion.push(
    en
      ? `Signals to check next: ${watch[0]}. After that ${watch[1]}. Later ${watch[2]}.`
      : `앞으로 며칠 안에 확인할 관측 지표는 세 가지다. 먼저 ${watch[0]}. 이어서 ${watch[1]}. 마지막으로 ${watch[2]}.`,
  );
  conclusion.push(
    en
      ? `The numbered references below list all ${sources.length} sources in order, each with its link. Every [n] in the text matches that list.`
      : `참고문헌은 아래에 번호순으로 ${sources.length}건을 실었고 각 번호에 원문 링크가 붙어 있다. 본문의 [n]은 모두 이 목록의 번호다.`,
  );

  /* ── 한계 ───────────────────────────────────────────────── */

  const limits: string[] = [];
  limits.push(
    en
      ? "The model text could not be used, so this version strings together the market values, indicators, titles, summaries and verified quotes we hold. It carries no interpretation of its own."
      : "모델 글을 받지 못해, 받아 둔 시장 값·지표·제목·요약·확인된 인용만 이은 글입니다. 기관별 해석이나 분석은 들어 있지 않습니다.",
  );
  limits.push(
    en
      ? `Built from ${sources.length} sources: ${markets.length} market quotes, ${signals.length} indicators, ${news.length} reports, ${official.length} official documents, ${research.length} research pieces. ${research.filter((s) => s.quote).length} of them carry a quote we could verify.`
      : `근거 ${sources.length}건으로 썼습니다. 시장 가격 ${markets.length}건, 실물·거시 지표 ${signals.length}건, 보도 ${news.length}건, 정부·국제기구 문서 ${official.length}건, 연구기관 글 ${research.length}건이고, 확인된 인용문이 붙은 근거는 ${research.filter((s) => s.quote).length}건입니다.`,
  );
  if (live) {
    limits.push(
      en
        ? "Market prices and indicators are values from the live feeds at the snapshot time. They move after the report is written."
        : "시장 가격과 지표는 스냅샷 시각의 실시간 피드 값입니다. 보고서를 쓴 뒤에도 값은 움직입니다.",
    );
    if (marketState === "unavailable" || signalState === "unavailable") {
      limits.push(
        en
          ? "Some live feeds could not be received; the missing parts are stated as missing and not filled with estimates."
          : "일부 실시간 피드를 받지 못했습니다. 빠진 칸은 빠졌다고 적었고 추정치로 채우지 않았습니다.",
      );
    }
  }
  if (official.length > 0) {
    limits.push(
      en
        ? "Official documents are the issuers' own words: they show what a party says, not whether it is true."
        : "공식 문서는 발행처가 직접 쓴 글이라, 무엇을 말했는지는 보여 주지만 그것이 사실인지는 말해 주지 않습니다.",
    );
  }
  if (research.some((s) => s.quote)) {
    limits.push(
      en
        ? "Quotations keep their original wording, so the meaning has to be read at the original."
        : "인용문은 원문 언어 그대로 실었습니다. 뜻은 원문에서 마저 읽어야 합니다.",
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
      : "우리가 모으지 못한 자료가 있다고 해서 그 일이 없었던 것은 아닙니다.",
  );

  return {
    thesis,
    summary,
    sections: [
      { id: "market", paragraphs: market },
      { id: "empirical", paragraphs: empirical },
      { id: "official", paragraphs: officialSection },
      { id: "counter", paragraphs: counter },
      { id: "conclusion", paragraphs: conclusion },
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

const signedOrNull = (value: unknown, min: number, max: number): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const n = Math.round(value * 100) / 100;
  return n < min || n > max ? null : n;
};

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
    row.anchorKind === "case" || row.anchorKind === "doc" || row.anchorKind === "research" || row.anchorKind === "issue" || row.anchorKind === "live"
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
    markets: int(countsRaw.markets, 99),
    signals: int(countsRaw.signals, 99),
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

  const marketRows = Array.isArray(row.marketRows)
    ? row.marketRows
        .slice(0, 3)
        .map((item): WebBriefMarketRow => {
          const m = (item ?? {}) as Record<string, unknown>;
          const causeKind = m.causeKind === "news" || m.causeKind === "whale" || m.causeKind === "unknown" ? m.causeKind : "unknown";
          return {
            venue: clean(m.venue, 40),
            question: clean(m.question, MAX_TITLE),
            url: clean(m.url, 500) || null,
            probabilityPct: signedOrNull(m.probabilityPct, 0, 100),
            changePp24h: signedOrNull(m.changePp24h, -100, 100),
            volumeUsd: signedOrNull(m.volumeUsd, 0, 1e13),
            causeKind,
            cause: clean(m.cause, 400),
            kalshiProbabilityPct: signedOrNull(m.kalshiProbabilityPct, 0, 100),
            kalshiSpreadPp: signedOrNull(m.kalshiSpreadPp, -100, 100),
            kalshiUrl: clean(m.kalshiUrl, 500) || null,
            daysToClose: signedOrNull(m.daysToClose, 0, 36500),
          };
        })
        .filter((m) => m.question)
    : [];

  const signalRows = Array.isArray(row.signalRows)
    ? row.signalRows
        .slice(0, 8)
        .map((item): WebBriefSignalRow => {
          const s = (item ?? {}) as Record<string, unknown>;
          return {
            label: clean(s.label, 120),
            value: clean(s.value, 60),
            detail: clean(s.detail, 400),
            source: clean(s.source, 80),
            url: clean(s.url, 500) || null,
            tone: s.tone === "alert" ? "alert" : "normal",
          };
        })
        .filter((s) => s.label && s.value)
    : [];

  const stateOf = (value: unknown): WebBriefSectionState | undefined =>
    value === "ok" || value === "empty" || value === "unavailable" ? value : undefined;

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
            summary: clean(doc.summary, MAX_SOURCE_SUMMARY) || null,
            ...(clean(doc.at, 40) ? { at: clean(doc.at, 40) } : {}),
          };
        })
        .filter((doc) => doc.title)
    : [];

  const researchItems = Array.isArray(row.researchItems)
    ? row.researchItems
        .slice(0, 8)
        .map((item) => {
          const piece = (item ?? {}) as Record<string, unknown>;
          const quote = clean(piece.quote, MAX_SOURCE_QUOTE) || null;
          return {
            org: clean(piece.org, 80),
            title: clean(piece.title, MAX_TITLE),
            date: clean(piece.date, 40),
            url: clean(piece.url, 500) || null,
            quote,
            summary: clean(piece.summary, MAX_SOURCE_SUMMARY) || null,
            bodySeen: piece.bodySeen === true && Boolean(quote),
            ...(clean(piece.at, 40) ? { at: clean(piece.at, 40) } : {}),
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
            summary: clean(article.summary, MAX_SOURCE_SUMMARY) || null,
          };
        })
        .filter((article) => article.title)
    : [];

  const keepFacts = anchorKind === "issue" || anchorKind === "live";
  return {
    lang,
    anchorKind,
    title,
    place: clean(row.place, 120),
    dateLabel: clean(row.dateLabel, 60),
    verdict,
    counts,
    ...(marketRows.length > 0 ? { marketRows } : {}),
    ...(signalRows.length > 0 ? { signalRows } : {}),
    ...(stateOf(row.marketState) ? { marketState: stateOf(row.marketState) } : {}),
    ...(stateOf(row.signalState) ? { signalState: stateOf(row.signalState) } : {}),
    ...(clean(row.snapshotId, 120) ? { snapshotId: clean(row.snapshotId, 120) } : {}),
    officialDocs,
    researchItems,
    articles,
    gaps: strings(row.gaps, MAX_GAP).slice(0, 8),
    checks: strings(row.checks, MAX_GAP).slice(0, 8),
    facts: keepFacts ? strings(row.facts, MAX_FACT).slice(0, MAX_FACTS) : [],
  };
}

/** 캐시·중복 요청 열쇠 — 사안과 근거 주소·수치가 같으면 같은 글이다 */
export function webBriefKey(input: WebBriefInput, sources: readonly WebBriefSource[]): string {
  const parts = [
    WEB_BRIEF_KEY_VERSION,
    input.lang,
    input.anchorKind,
    input.title,
    input.dateLabel,
    input.counts.checked,
    input.counts.articles,
    input.counts.official,
    input.counts.research,
    input.counts.markets ?? 0,
    input.counts.signals ?? 0,
    input.snapshotId ?? "",
    ...(input.marketRows ?? []).map((m) => `${m.venue}:${m.question}:${m.probabilityPct}:${m.changePp24h}:${m.kalshiSpreadPp}`),
    ...(input.signalRows ?? []).map((s) => `${s.source}:${s.label}:${s.value}:${s.detail}`),
    ...(input.facts ?? []),
    ...sources.map((s) => `${s.n}:${s.url ?? s.title}:${s.quote ? s.quote.length : 0}`),
  ];
  const text = parts.join("|");
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `webbrief:${WEB_BRIEF_KEY_VERSION}:${(hash >>> 0).toString(36)}:${text.length}`;
}

/** 화면이 머리말에 쓰는 두 줄 판단 — 폴백은 판정 근거, 모델 글은 thesis */
export function briefThesisOrNull(brief: Pick<WebBriefBody, "thesis">): string | null {
  const text = brief.thesis.trim();
  return text ? text : null;
}

/** 참고문헌 한 줄 표기 — 「[1] 매체, "제목", 날짜, URL」 */
export function sourceLine(source: WebBriefSource, lang: WebBriefLang): string {
  const en = lang === "en";
  const url = source.url ?? (en ? "no original link" : "원문 없음");
  const date = source.date || (en ? "date unknown" : "날짜 미상");
  const head = `[${source.n}] ${source.org}, “${source.title}”, ${date}, ${url}`;
  const quote = source.quote ? `\n    ${en ? "Original sentence" : "원문 문장"}: “${source.quote}”` : "";
  // 요약은 인용이 있어도 싣는다 — 제목과 원문 사이의 맥락을 주석에서 바로 읽을 수 있게
  const summary = source.summary ? `\n    ${en ? "Original summary" : "원문 요약"}: ${source.summary}` : "";
  return `${head}${quote}${summary}`;
}
