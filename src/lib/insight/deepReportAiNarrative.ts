import { withDeskStyle } from "@/lib/llm/deskStyle";
import {
  buildDeepNarrative,
  narrativeHeadings,
  NOTE_SUMMARY_CHARS,
  TALKS_DOC_KINDS,
  type DeepNarrative,
  type NarrativeInput,
  type NarrativeSection,
  type NarrativeSource,
} from "./deepReportNarrative";

/**
 * 심층 보고서 메일의 7단 줄글을 **첨부되는 근거만 넘겨** 모델에게 쓰게 한다.
 *
 * 흐름
 *  1) 이 메일이 실제로 싣는 보도·공식 문서·연구기관 인용을 번호표([1], [2]…)로 세운다.
 *  2) 모델은 그 번호만 쓸 수 있고, 인용은 `{{q:7}}` 표지만 쓴다. 조립 단계에서 우리가 가진
 *     원문 문장으로 바꾼다(모델이 인용문을 타이핑할 길이 없다).
 *  3) 사후 점검: 없는 번호, 인용이 없는 근거, 확인되지 않은 직접 인용, 근거에 없는 연도를 쓴
 *     문장은 통째로 뺀다. 다섯 절 가운데 하나라도 비면 모델 글을 쓰지 않고 규칙 조립으로 내려간다.
 *  4) 안내 상자와 6번 절(한계)은 서버가 계산한 값으로 고정한다. 모델이 근거 밖 수치를 쓰지 않게.
 *
 * 비용
 *  - 같은 날·분야·언어의 원고는 D1에 남겼다가 다시 쓴다(`deepReportDraftCache.ts`).
 *    확인 직후 여러 분야, 같은 분야의 여러 구독자에게 나가도 호출은 한 번이다.
 *
 * 이 파일은 프롬프트·조립·점검만 둔다. 키가 없거나 호출이 실패하면 `buildDeepNarrative`로 내려간다.
 */

export type DeepTextWriter = (request: { system: string; user: string; maxTokens: number }) => Promise<string | null>;
/** 부르는 쪽이 넣는 모델 호출 — 테스트는 가짜를, 워커는 `createAnthropicNarrativeWriter`를 넣는다 */
export type DeepNarrativeWriter = DeepTextWriter;

export type DeepDraftKey = { dateKey: string; category: string; lang: "ko" | "en" };

/** 같은 날·분야·언어의 원고를 남겨 두는 곳 — 없는 표에 물으면 null, 쓰기 실패는 조용히 넘긴다 */
export interface DeepDraftStore {
  get(key: DeepDraftKey): Promise<DeepNarrative | null>;
  put(key: DeepDraftKey, narrative: DeepNarrative, meta?: { model?: string; source?: string }): Promise<void>;
}

/** 번호표를 붙인 근거 — 프롬프트와 출처 목록이 같은 번호를 쓴다 */
export type NarrativeSourceRow = {
  n: number;
  kind: "news" | "doc" | "research";
  org: string;
  title: string;
  /** YYYY-MM-DD (한국시간) */
  date: string;
  url: string;
  /** 연구기관 인용 — 서버가 대조한 문장만. 보도·문서는 null */
  quote: string | null;
  /** 발행처·매체가 붙인 요약. 모델이 「무슨 일이 있었나」를 채울 때 읽는다 */
  summary: string | null;
  /** 공식 문서의 갈래(readout·joint-statement·treaty 등) — 회담 당사자 규칙이 쓴다 */
  docKind?: string;
};

const MAX_TITLE = 300;
/** 모델이 다각도로 해부하려면 요약이 한 줄로는 모자란다. 900자까지 넘긴다 */
const MAX_SUMMARY = 900;
/** 한 글에서 확인된 문장 둘을 이어 붙여도 들어가는 길이 */
const MAX_QUOTE = 1_000;
/** 같은 글의 인용 문장을 몇 개까지 붙일지 */
const QUOTES_PER_SOURCE = 3;

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function dayOf(value: string | number): string {
  const ms = typeof value === "number" ? value : Date.parse(value.length <= 10 ? `${value}T00:00:00Z` : value);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * 이 메일이 싣는 자료를 번호 순서(보도 → 공식 문서 → 연구기관)로 세운다.
 * 연구기관 글은 주소 하나를 한 줄로 보고, 그 글에서 확인된 문장을 붙인다.
 */
export function narrativeSourcesOf(input: NarrativeInput): NarrativeSourceRow[] {
  const rows: NarrativeSourceRow[] = [];
  for (const item of input.news) {
    rows.push({
      n: rows.length + 1,
      kind: "news",
      org: clean(item.source, 80) || (input.lang === "en" ? "Outlet" : "매체"),
      title: clean(item.title, MAX_TITLE),
      date: dayOf(item.at),
      url: item.link,
      quote: null,
      summary: clean(item.summary, MAX_SUMMARY) || null,
    });
  }
  for (const doc of input.docs) {
    rows.push({
      n: rows.length + 1,
      kind: "doc",
      org: clean(doc.issuer, 80) || (input.lang === "en" ? "Issuer" : "발행처"),
      title: clean(doc.title, MAX_TITLE),
      date: dayOf(doc.date),
      url: doc.link,
      quote: null,
      summary: clean(doc.summary, MAX_SUMMARY) || null,
      docKind: doc.kind,
    });
  }
  const seen = new Set<string>();
  for (const quote of input.research.quotes) {
    if (seen.has(quote.url)) continue;
    seen.add(quote.url);
    const sameUrlQuotes = input.research.quotes.filter((q) => q.url === quote.url);
    const sentences = [...new Set(sameUrlQuotes.map((q) => q.quote.trim()).filter(Boolean))].slice(0, QUOTES_PER_SOURCE);
    const text = sentences.map((q) => clean(q, MAX_QUOTE)).filter(Boolean).join(" ");
    rows.push({
      n: rows.length + 1,
      kind: "research",
      org: clean(quote.org, 80) || (input.lang === "en" ? "Research group" : "연구기관"),
      title: clean(quote.title, MAX_TITLE),
      date: dayOf(quote.at),
      url: quote.url,
      quote: text || null,
      // 글에 붙은 요약이 있으면 그것도 맥락으로 넘긴다 — 인용 표지는 확인된 문장에만 붙는다
      summary: clean(sameUrlQuotes.find((q) => q.summary)?.summary, MAX_SUMMARY) || null,
    });
  }
  return rows;
}

/* ── 프롬프트 ───────────────────────────────────────────────── */

const SECTIONS_JSON_KEYS = ["what", "analysis", "divide", "consensus", "inference"] as const;
type SectionKey = (typeof SECTIONS_JSON_KEYS)[number];

/** 모델이 쓰는 다섯 절과 화면 제목의 짝 — 6번(한계)은 서버가 채운다 */
export function aiSectionHeadings(lang: "ko" | "en"): Record<SectionKey, string> {
  const all = narrativeHeadings(lang);
  return {
    what: all[0]!,
    analysis: all[1]!,
    divide: all[2]!,
    consensus: all[3]!,
    inference: all[4]!,
  };
}

export function buildDeepNarrativeSystem(lang: "ko" | "en"): string {
  if (lang === "en") {
    return withDeskStyle(
      `You write the in-depth report that goes out by email to subscribers of a geopolitics desk. The reader is an informed non-specialist who reads, not skims.

FORM
- Prose only. No bullet lists, no tables, no markdown marks (#, **). Each part is 2 to 4 paragraphs.
- The order is fixed: one-paragraph summary, then 1. What happened, 2. What independent analysis says, 3. Where the institutes part ways on the bigger picture, 4. Where agreement ends and the dispute starts, 5. The writer's analysis. Do not write section 6 (limits); the server fills it.
- Cite a source by its number in double brackets: [[3]]. Only the numbered sources may be used. Never invent a number.
- The body carries no quotation marks and no copied headlines. Say in your own words, in the reader's language, what each source said (translate it and unpack it like a researcher), and end that sentence with {{q:7}} when it rests on a quoted line. The assembler turns {{q:7}} into the footnote marker [7]; the original headline and sentence are printed in the notes below the report. Never type a quotation yourself.
- After you report what a source says, the next sentence says why it matters here. Do not reproduce titles or original sentences in the body; the notes carry them.

CONTEXT AND EXPLANATION
- The value of this report is the explanation, not the summary. Every part says why the matter is a problem now, how the reports and documents fit together or pull apart, and what it means on the ground, in diplomacy or in the market.
- Do not copy titles and summaries source by source. "A reported X. B said Y." leaves the reader without a view of what matters. Write the difference between reports, the question a document answers and the angle a research group takes as connected sentences.
- Part 2 uses only the research quotations given to you. If only one institute is quoted, say so and do not compare it with others.
- Part 3 names a division only where the material actually shows one. If the material does not show institutes differing, say that.
- Write it as a thesis paper. The summary states the central thesis first. Part 5 states the inference and the concrete conditions that would falsify it, such as which observation or which datum returning to its earlier level would overturn the reading. Do not settle for a generic list of risks.
- Part 5 is inference drawn from the material. Say in its first sentence that it is inference, and never write it as a claim by a quoted institute. Do not invent causes, intentions or forecasts the sources do not support.
- Do not invent numbers, dates, casualty counts, units or institute names. Where the material is silent, write that it is silent.
- Keep apart what a party claims and what independent sources establish. "It happened" and "it was reported to have happened" are different sentences.

MULTI-ANGLE DISSECTION
- Start from what each source actually contains: the order in which events happened, the figures and scale it confirms, the measure a party actually took, and the argument the piece advances. Do not restate a headline or a one-line summary and move on.
- Then take that substance apart from several angles: (1) the ground and military effect, who controls what and what physically moved; (2) the parties and their diplomatic interests, what each side gains, demands or concedes, and where other countries stand; (3) market and supply-chain consequences, what reaches prices, shipping, insurance, energy or procurement; (4) where reporting, official documents and research agree or collide, including which side treats a claim as established and which as unproven.
- Write only the angles the material supports. Where an angle has no support, say the material is silent. Never fill it from another source or from your own picture of the world.
- Never line sources up: "A reported X. B said Y." Name a source only when you say where its substance bites.
- Weave each part from what is at stake on an angle, how the material fits together or pulls apart, and what it leaves open. If an angle has no material, leave it out rather than returning to a list.
- A research source may come with both a verified sentence and the summary its feed published. Read the summary for context, and put the quote marker only on the verified sentence.

TALKS AND AGREEMENTS
- When you write about a summit readout, a joint statement, a treaty or a negotiated agreement, the positions you report belong only to the states and factions that took part in it. Do not attach a reaction, concern or position to any other country.
- The reaction of a country that did not take part is not in that document. If another source carries it, cite that source by number; if none does, write that the material does not have it.
- Take the signatories and participants from the document itself and stay inside that list.

OUTPUT
Return one JSON object and nothing else:
{"summary": string, "sections": {"what": string[], "analysis": string[], "divide": string[], "consensus": string[], "inference": string[]}}
- summary: one paragraph of 3 to 5 sentences: what happened, what independent institutes say, and where the dispute is.
- each array holds 2 to 4 paragraph strings, and every paragraph carries at least one [[n]] marker.`,
      "en",
    );
  }
  return withDeskStyle(
    `지정학 데스크가 구독자에게 메일로 보내는 심층 보고서를 쓴다. 독자는 전문가와 비전문가 성인이고, 훑어보는 표가 아니라 읽는 글이다.

형식
- 줄글만 쓴다. 글머리표·번호 목록·표를 쓰지 않고, 마크다운 표시(#, **)도 쓰지 않는다. 각 절은 문단 2~4개다.
- 차례는 정해져 있다. 한 문단 요약, 1. 무슨 일이 있었나, 2. 독립 분석은 무엇이라고 하나, 3. 큰 그림에서 기관들이 갈리는 곳, 4. 어디까지가 합의이고 어디부터가 쟁점인가, 5. 이 보고서를 쓴 쪽의 분석. 6번(이 보고서의 한계)은 서버가 채우므로 쓰지 않는다.
- 근거는 번호를 이중 대괄호로 단다: [[3]]. 번호가 붙은 근거만 쓸 수 있고, 없는 번호를 만들지 않는다.
- 본문에는 따옴표와 원문 제목을 옮겨 적지 않는다. 각 근거가 무엇을 말하는지 전문 연구자가 정리하듯 한국어로 옮기고 풀어 쓰되, 그 문장이 확인된 원문 문장에 기대고 있으면 문장 끝에 {{q:7}}을 단다. 조립 단계에서 {{q:7}}은 각주 표지 [7]이 되고, 원문 제목과 원문 문장은 보고서 아래 주석에 실린다. 인용문을 직접 타이핑하지 않는다.
- 근거가 무엇을 말하는지 풀어 쓴 다음 문장에서 그것이 이 사안에서 왜 중요한지 쉽게 설명한다. 제목과 원문 문장은 본문에 옮기지 않는다. 주석이 그것을 싣는다.

맥락과 해설
- 이 보고서의 값은 요약이 아니라 설명에 있다. 각 절에서 왜 이 사안이 지금 문제가 되는지, 보도·문서·연구기관 글이 어떻게 맞물리거나 어긋나는지, 현장·외교·시장에서 무엇을 뜻하는지 쓴다.
- 근거를 하나씩 옮겨 적지 않는다. "A는 …라고 보도했다. B는 …라고 밝혔다."를 이어 붙이면 독자는 무엇이 중요한지 알 수 없다. 보도 사이의 차이, 문서가 답하는 질문, 연구기관이 보는 각도를 문장으로 잇는다.
- 2번 절은 넘겨받은 연구기관 인용만 쓴다. 기관이 한 곳이면 그렇다고 적고 다른 기관과 견주지 않는다.
- 3번 절은 자료가 실제로 보여 주는 차이만 적는다. 자료에 갈리는 대목이 없으면 갈리지 않는다고 쓴다.
- 논문처럼 쓴다. 한 문단 요약에서 중심 가설을 먼저 세우고, 5번 절에서 그 가설이 틀렸다고 드러날 구체적인 조건(어떤 관측이 나오거나 어떤 수치가 이전 수준으로 되돌아가면 반증인지)을 함께 적는다. "반대 의견이 있을 수 있다" 같은 일반론으로 대신하지 않는다.
- 5번 절은 근거에서 이끌어 낸 추론이다. 첫 문장에서 추론임을 밝히고, 인용된 기관의 주장처럼 쓰지 않는다. 근거가 받쳐 주지 않는 원인·의도·전망을 지어내지 않는다.
- 근거에 없는 수치·날짜·사망자 수·인원·기관명을 만들지 않는다. 자료가 비어 있는 대목은 비어 있다고 쓴다.
- 당사자가 주장한 것과 독립 근거가 세운 것을 나눈다. "일어났다"와 "일어났다고 보도했다"는 다른 문장이다.

다각도 해부
- 근거가 실제로 담은 속 내용부터 짚는다. 사건이 어떤 순서로 일어났는지, 어떤 수치와 규모가 확인됐는지, 당사자가 실제로 한 조치는 무엇인지, 그 글이 내세운 핵심 논거는 무엇인지 적는다. 제목과 한 줄 요약을 옮기고 지나가지 않는다.
- 속 내용을 적은 다음에는 여러 각도에서 견주고 풀어 쓴다. ① 현장과 군사적 영향: 누가 무엇을 통제하고 무엇이 실제로 움직였는지. ② 당사자와 외교적 이해관계: 어느 쪽이 무엇을 얻고 무엇을 요구하는지, 다른 나라가 어디에 서는지. ③ 시장과 공급망 파장: 가격, 물류, 보험, 에너지, 조달에 무엇이 닿는지. ④ 보도·정부 문서·연구기관 사이의 일치와 충돌: 같은 사실을 어느 쪽은 확인으로, 어느 쪽은 주장으로 다루는지.
- 네 각도 가운데 자료가 받쳐 주는 것만 쓴다. 받쳐 주는 근거가 없는 각도는 비어 있다고 적고, 다른 근거로 메우거나 짐작으로 채우지 않는다.
- "A가 …라고 보도했고 B는 …라고 했다"처럼 출처를 줄 세우는 서술은 쓰지 않는다. 출처는 그 내용이 어느 각도에서 문제가 되는지 밝힐 때만 문장 안에 둔다.
- 각 절은 그 각도에서 무엇이 문제인지, 근거가 어떻게 맞물리거나 어긋나는지, 그것이 무엇을 남기는지로 문단을 잇는다. 각도를 다 채우지 못해도 나열식으로 되돌리지 않는다.
- 연구기관 근거에는 확인된 문장과 함께 그 글이 붙인 요약이 올 수 있다. 요약은 맥락으로 읽되, 인용은 확인된 문장에만 표지를 단다.

회담·합의 문서
- 회담 결과·회담 요약(readout)·공동성명·조약·협상 타결문을 다룰 때, 당사자의 입장은 **그 자리에 참여한 국가와 세력의 것만** 쓴다. 문서가 이름을 대지 않은 나라의 반응·입장·우려를 추측해 붙이지 않는다.
- 참여하지 않은 나라의 반응은 그 문서의 내용이 아니다. 다른 근거에 그 나라의 반응이 있으면 그 근거 번호로 따로 인용하고, 없으면 "그 나라의 반응은 자료에 없다"고 쓴다.
- 공동성명의 서명자, 회담의 참석자를 문서에서 확인해 그 범위 안에서만 쓴다. 문서에 없는 참석자를 더하지 않는다.

출력
JSON 객체 하나만 돌려준다.
{"summary": string, "sections": {"what": string[], "analysis": string[], "divide": string[], "consensus": string[], "inference": string[]}}
- summary: 한 문단 3~5문장. 무엇이 있었고, 독립 기관이 무엇이라 했고, 어디가 쟁점인지 압축한다.
- 각 배열은 문단 문자열 2~4개이고, 문단마다 [[n]] 표지를 하나 이상 단다.`,
    "ko",
  );
}

const KIND_LABEL: Record<NarrativeSourceRow["kind"], { ko: string; en: string }> = {
  news: { ko: "보도", en: "news report" },
  doc: { ko: "정부·국제기구 문서", en: "official document" },
  research: { ko: "연구기관", en: "research institute" },
};

/** 문서 갈래 — 모델이 무엇이 회담 결과·공동성명인지 알아야 당사자 규칙을 지킬 수 있다 */
const DOC_KIND_LABEL: Record<string, { ko: string; en: string }> = {
  readout: { ko: "회담 요약", en: "readout" },
  "joint-statement": { ko: "공동성명", en: "joint statement" },
  treaty: { ko: "조약", en: "treaty" },
  statement: { ko: "성명", en: "statement" },
  remarks: { ko: "발언", en: "remarks" },
  "press-release": { ko: "보도자료", en: "press release" },
  factsheet: { ko: "팩트시트", en: "fact sheet" },
  report: { ko: "보고서", en: "report" },
  briefing: { ko: "조사 브리핑", en: "briefing" },
};

export function buildDeepNarrativeUser(input: NarrativeInput, sources: readonly NarrativeSourceRow[]): string {
  const en = input.lang === "en";
  const lines = sources.map((s) => {
    const kind = KIND_LABEL[s.kind][en ? "en" : "ko"];
    const sub = s.kind === "doc" && s.docKind ? DOC_KIND_LABEL[s.docKind]?.[en ? "en" : "ko"] : undefined;
    const kindLabel = sub ? `${kind} (${sub})` : kind;
    const seen =
      s.kind === "research"
        ? en
          ? "quote verified"
          : "인용 확인"
        : en
          ? "headline and summary only"
          : "제목·요약만 확인";
    const head = `[${s.n}] ${s.org} · ${kindLabel} · ${s.date || (en ? "date unknown" : "날짜 미상")} · ${seen} 「${s.title}」`;
    const tail: string[] = [];
    if (s.quote) tail.push(`    ${en ? "Verified sentence" : "확인된 문장"}: “${s.quote}”`);
    if (s.summary) tail.push(`    ${en ? "Summary from the outlet or issuer" : "매체·발행처 요약"}: ${s.summary}`);
    tail.push(`    ${s.url}`);
    return [head, ...tail].join("\n");
  });

  const head = en
    ? [
        `Topic: ${input.categoryLabel}`,
        `Window: ${input.windowLabel}`,
        `Cut-off: ${dayOf(input.now)} (KST)`,
      ]
    : [`분야: ${input.categoryLabel}`, `기간: ${input.windowLabel}`, `기준일: ${dayOf(input.now)} (한국시간)`];

  const guide = en
    ? [
        "HOW TO WRITE",
        "- Each part explains why the matter is a problem now, how the sources fit together or pull apart, and what it means on the ground, in diplomacy or in the market. Do not copy titles and summaries source by source.",
        "- After you report what a source says, the next sentence says why it matters here. Titles and original sentences stay out of the body; the notes carry them.",
        "- The numbered sources run news first, then official documents, then research institutes. Say in the text what each layer adds.",
        "- When a readout, joint statement or treaty is cited, report only the positions of the states and factions named in that document. Do not add another country's reaction.",
        "- Give what each source actually contains first, then take it apart from the angles the material supports: the ground and military effect, the parties and their interests, the market and supply-chain consequences, and where the sources agree or collide. Say when an angle has no material instead of filling it.",
        `- The research section has ${new Set(input.research.quotes.map((q) => q.org)).size} institute(s). If it is one, say that no second institute could be compared.`,
      ].join("\n")
    : [
        "쓰는 법",
        "- 각 절은 왜 이 사안이 지금 문제가 되는지, 근거가 서로 어떻게 맞물리거나 어긋나는지, 현장·외교·시장에서 무엇을 뜻하는지 풀어 쓴다. 제목과 요약을 출처 순서대로 옮겨 적지 않는다.",
        "- 근거가 무엇을 말하는지 풀어 쓴 다음 문장에서 이 사안에서 왜 중요한지 쉽게 설명한다. 제목과 원문 문장은 본문에 옮기지 않는다. 주석이 싣는다.",
        "- 번호 근거는 보도 → 정부 문서 → 연구기관 순서다. 어느 층이 무엇을 더해 주는지 본문에서 말해 준다.",
        "- 회담 요약·공동성명·조약을 인용할 때는 그 문서에 이름이 있는 국가·세력의 입장만 쓴다. 참여하지 않은 나라의 반응을 더하지 않는다.",
        "- 근거가 실제로 담은 속 내용을 먼저 쓰고, 그것을 현장·군사, 당사자·외교, 시장·공급망, 보도·문서·연구기관 사이의 일치와 충돌이라는 각도에서 풀어 쓴다. 자료가 받쳐 주지 않는 각도는 비어 있다고 적고 메우지 않는다.",
        `- 연구기관 인용은 ${new Set(input.research.quotes.map((q) => q.org)).size}곳입니다. 한 곳이면 다른 기관과 견줄 자료가 없다는 점을 본문에 적는다.`,
      ].join("\n");

  const empty =
    sources.length === 0
      ? en
        ? "No source with a working link is attached to this report. Say plainly that the material is missing and do not describe events."
        : "이 보고서에 붙은 원문 근거가 없습니다. 자료가 없다는 점을 그대로 적고, 사건을 설명하지 않는다."
      : "";

  return [...head, "", en ? "Sources you may use" : "쓸 수 있는 근거", ...(lines.length ? lines : [empty]), "", guide].join("\n");
}

/* ── 모델 응답 조립 ─────────────────────────────────────────── */

const MARKER = /\[\[(\d{1,2})\]\]/g;
const QUOTE_TOKEN = /\{\{q:(\d{1,2})\}\}/g;
const SENTENCE_END = /(?<=[.!?。])\s+/;
const FOUR_DIGIT_YEAR = /\b(?:19|20)\d{2}\b/g;

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** 따옴표 안의 문장이 근거에서 온 것인지 — 확인된 인용·제목·요약에 없는 직접 인용은 버린다 */
function unverifiedQuotes(text: string, sources: readonly NarrativeSourceRow[]): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/[“"]([^”"]{15,})[”"]/g)) {
    const inner = m[1]!.trim();
    const english = /[A-Za-z]/.test(inner) && wordCount(inner) >= 8;
    if (!english && inner.length < 15) continue;
    const verified = sources.some(
      (s) =>
        (s.quote && s.quote.includes(inner)) ||
        (s.title && s.title.includes(inner)) ||
        (s.summary && s.summary.includes(inner)),
    );
    if (!verified) found.push(inner);
  }
  return found;
}

/** 입장을 밝히는 말 — 나라 이름이 문장에 있어도 이 말이 없으면 ‘입장 서술’로 보지 않는다 */
const POSITION_MARK = /(밝혔|밝힌|강조했|강조한|요구했|요구한|촉구했|촉구한|주장했|주장한|입장|우려|환영했|환영한|반대했|반대한|지지했|지지한|규탄|비판했|논평|said|stated|urged|welcomed|expressed|condemned|opposed|supported|insisted|position)/i;

/** 국가 이름 — Intl.DisplayNames가 아는 두 글자 지역 코드에서 만든다(몇 번 쓰고 기억한다) */
type CountryGroup = { code: string; names: string[] };
let countryGroupsMemo: CountryGroup[] | null = null;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/**
 * 나라 하나가 언어마다 다른 이름을 갖는다(대한민국 / South Korea). 문장은 한국어, 문서 요약은 영어일 수 있어
 * **이름을 코드 하나로 묶어** 둔다. 그러지 않으면 참여국이 문서에 있어도 다른 언어 이름 때문에 놓친다.
 */
export function countryGroups(): CountryGroup[] {
  if (countryGroupsMemo) return countryGroupsMemo;
  const out: CountryGroup[] = [];
  let ko: Intl.DisplayNames | null = null;
  let en: Intl.DisplayNames | null = null;
  try {
    ko = new Intl.DisplayNames(["ko"], { type: "region" });
    en = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    ko = null;
    en = null;
  }
  if (ko && en) {
    for (const a of LETTERS) {
      for (const b of LETTERS) {
        const code = `${a}${b}`;
        if (code === "ZZ") continue;
        try {
          const names = new Set(
            [ko.of(code), en.of(code)].filter((n): n is string => typeof n === "string" && n !== code && n.length >= 2),
          );
          if (names.size > 0) out.push({ code, names: [...names] });
        } catch {
          /* 모르는 코드는 건너뛴다 */
        }
      }
    }
  }
  countryGroupsMemo = out;
  return out;
}

/** 이름이 글에 나오는 자리 — 영어 이름은 낱말 경계를 본다(Chad가 Chadian 안에 걸리지 않게) */
function nameHits(hay: string, name: string): number[] {
  const needle = name.toLowerCase();
  if (!needle) return [];
  const ascii = /^[a-z][a-z .'-]*$/.test(needle);
  const out: number[] = [];
  let i = hay.indexOf(needle);
  while (i >= 0) {
    if (!ascii) out.push(i);
    else {
      const before = i === 0 ? " " : hay[i - 1]!;
      const after = i + needle.length >= hay.length ? " " : hay[i + needle.length]!;
      if (!/[a-z]/.test(before) && !/[a-z]/.test(after)) out.push(i);
    }
    i = hay.indexOf(needle, i + 1);
  }
  return out;
}

/** 글에 이름이 나온 나라 — 이름이 여러 언어로 있어도 한 나라로 센다 */
export function countriesIn(text: string): string[] {
  const hay = text.toLowerCase();
  return countryGroups()
    .filter((group) => group.names.some((name) => nameHits(hay, name).length > 0))
    .map((group) => group.code);
}

/** 나라 이름 근처(앞뒤 40자)에 입장을 밝히는 말이 있는 나라 — ‘인도적 지원’, ‘~이란 뜻’ 같은 동음 오탐을 줄인다 */
function countriesNearPosition(text: string): string[] {
  const hay = text.toLowerCase();
  const out = new Set<string>();
  for (const group of countryGroups()) {
    for (const name of group.names) {
      for (const at of nameHits(hay, name)) {
        const window = hay.slice(Math.max(0, at - 40), at + name.length + 40);
        if (POSITION_MARK.test(window)) {
          out.add(group.code);
          break;
        }
      }
      if (out.has(group.code)) break;
    }
  }
  return [...out];
}

/**
 * 회담 요약·공동성명만 인용한 문장에서, 그 문서에 없는 나라·세력의 입장을 말하고 있으면 그 나라를 돌려준다.
 *
 * 왜: 회담 결과 문서에는 그 자리에 참여한 당사자의 말만 적혀 있다. 참여하지 않은 나라의 반응을
 * 그 문서에 기대어 쓰면, 문서가 하지 않은 말을 문서 탓으로 돌리는 셈이다. 보도나 연구기관 글을
 * 함께 인용한 문장은 검사하지 않는다(다른 근거가 그 말을 받치고 있을 수 있다).
 */
export function offParticipants(
  text: string,
  cited: readonly NarrativeSourceRow[],
  sourceFor: (n: number) => NarrativeSourceRow | undefined,
): string[] {
  if (!POSITION_MARK.test(text)) return [];
  const rows = cited.map((row) => sourceFor(row.n)).filter((row): row is NarrativeSourceRow => Boolean(row));
  if (rows.length === 0) return [];
  if (!rows.every((row) => row.kind === "doc" && row.docKind && TALKS_DOC_KINDS.includes(row.docKind))) return [];
  const docText = rows.map((row) => `${row.title} ${row.summary ?? ""} ${row.org}`).join(" ");
  const allowed = new Set(countriesIn(docText));
  return countriesNearPosition(text).filter((code) => !allowed.has(code));
}

/** 근거에 없는 연도를 쓴 문장은 지어낸 날짜일 수 있어 버린다 */
function inventedYears(text: string, known: ReadonlySet<string>): string[] {
  return [...text.matchAll(FOUR_DIGIT_YEAR)].map((m) => m[0]).filter((year) => !known.has(year));
}

function knownYearsOf(input: NarrativeInput, sources: readonly NarrativeSourceRow[]): Set<string> {
  const known = new Set<string>();
  const add = (text: string | null | undefined) => {
    if (!text) return;
    for (const m of text.matchAll(FOUR_DIGIT_YEAR)) known.add(m[0]);
  };
  for (const s of sources) {
    add(s.title);
    add(s.summary);
    add(s.quote);
    add(s.date);
  }
  // 넘겨준 기간·기준일도 근거다
  add(dayOf(input.now));
  return known;
}

/** 한 문장 — 표지를 실제 번호·인용문으로 바꾸고, 규칙을 어기면 버린다 */
function assembleSentence(
  raw: string,
  sources: readonly NarrativeSourceRow[],
  knownYears: ReadonlySet<string>,
): { text: string; ok: boolean } {
  const byN = new Map(sources.map((s) => [s.n, s]));
  const cited: NarrativeSourceRow[] = [];
  for (const m of raw.matchAll(MARKER)) {
    const row = byN.get(Number(m[1]));
    if (row && !cited.some((c) => c.n === row.n)) cited.push(row);
  }
  let bad = false;
  let text = raw.replace(QUOTE_TOKEN, (_full, digits: string) => {
    const src = byN.get(Number(digits));
    if (!src || !src.quote) {
      bad = true;
      return "";
    }
    // 원문 문장은 본문에 넣지 않는다 — 번호만 달고, 문장은 보고서 아래 주석이 싣는다
    return `[[${src.n}]]`;
  });
  text = text.replace(MARKER, (_full, digits: string) => {
    const n = Number(digits);
    if (!byN.has(n)) {
      bad = true;
      return "";
    }
    return `[${n}]`;
  });
  // 같은 번호가 이어 붙으면 한 번만 둔다([3][3] → [3])
  text = text.replace(/(\[\d{1,2}\])(?:\s*\1)+/g, "$1");
  if (bad) return { text: "", ok: false };
  if (unverifiedQuotes(text, sources).length > 0) return { text: "", ok: false };
  if (inventedYears(text, knownYears).length > 0) return { text: "", ok: false };
  if (offParticipants(text, cited, (n) => byN.get(n)).length > 0) return { text: "", ok: false };
  return { text: text.replace(/\s{2,}/g, " ").trim(), ok: true };
}

/** 화면·메일에 그대로 들어가는 글이라 표시를 걷어 낸다 — 엠대시는 쉼표로 바꾼다(문체 규칙과 같은 기준) */
function plainOf(text: string): string {
  return String(text ?? "")
    .replace(/\r/g, " ")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")
    .replace(/[,]{2,}/g, ",")
    .replace(/^[\s\-•·]+/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** 문단 하나 — 문장 단위로 점검하고 남은 문장만 잇는다 */
function assembleParagraph(
  raw: string,
  sources: readonly NarrativeSourceRow[],
  knownYears: ReadonlySet<string>,
): { text: string; kept: number; dropped: number } {
  const plain = plainOf(raw);
  let kept = 0;
  let dropped = 0;
  const sentences: string[] = [];
  for (const sentence of plain.split(SENTENCE_END)) {
    if (!sentence.trim()) continue;
    const built = assembleSentence(sentence.trim(), sources, knownYears);
    if (!built.ok || built.text.length < 8) {
      dropped += 1;
      continue;
    }
    sentences.push(built.text);
    kept += 1;
  }
  return { text: sentences.join(" ").replace(/\s{2,}/g, " ").trim(), kept, dropped };
}

export type GroundedDraft = {
  summary: string;
  sections: Record<SectionKey, string[]>;
};

/**
 * 모델 응답을 이 메일의 7단 줄글로 조립한다.
 * 다섯 절 가운데 하나라도 비면 null — 반쪽 모델 글을 보내지 않고 규칙 조립으로 내려간다.
 */
export function parseGroundedDraft(
  text: string,
  input: NarrativeInput,
  sources: readonly NarrativeSourceRow[],
): GroundedDraft | null {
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
  const knownYears = knownYearsOf(input, sources);
  const summary = assembleParagraph(typeof raw.summary === "string" ? raw.summary : "", sources, knownYears);
  if (summary.kept === 0 || summary.text.length < 40) return null;

  const rawSections = (raw.sections ?? {}) as Record<string, unknown>;
  const sections = {} as Record<SectionKey, string[]>;
  for (const key of SECTIONS_JSON_KEYS) {
    const value = rawSections[key];
    const paragraphs = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    const kept: string[] = [];
    for (const row of paragraphs.slice(0, 5)) {
      if (typeof row !== "string") continue;
      const built = assembleParagraph(row, sources, knownYears);
      if (built.text.length < 40) continue;
      kept.push(built.text);
    }
    if (kept.length === 0) return null;
    sections[key] = kept;
  }
  // 표지를 하나도 쓰지 않았다면 근거에 붙은 글이 아니다
  const all = [summary.text, ...SECTIONS_JSON_KEYS.flatMap((k) => sections[k])].join(" ");
  if (!/\[\d{1,2}\]/.test(all)) return null;
  return { summary: summary.text, sections };
}

function sourceNote(kind: NarrativeSourceRow["kind"], lang: "ko" | "en"): string {
  if (lang === "en") {
    return kind === "research" ? "quoted from summary; full text not read" : "headline and summary only";
  }
  return kind === "research" ? "요약에서 인용, 본문 미확인" : "제목·요약만 확인";
}

/** 조립한 모델 글 + 서버가 계산한 안내·한계 = 메일이 그리는 7단 줄글 */
export function composeGroundedNarrative(
  input: NarrativeInput,
  draft: GroundedDraft,
  sources: readonly NarrativeSourceRow[],
): DeepNarrative {
  const rules = buildDeepNarrative(input);
  const headings = aiSectionHeadings(input.lang);
  const sections: NarrativeSection[] = [
    { n: "1", heading: headings.what, paragraphs: draft.sections.what },
    { n: "2", heading: headings.analysis, paragraphs: draft.sections.analysis },
    { n: "3", heading: headings.divide, paragraphs: draft.sections.divide },
    { n: "4", heading: headings.consensus, paragraphs: draft.sections.consensus },
    { n: "5", heading: headings.inference, paragraphs: draft.sections.inference },
    // 6번(한계)은 서버가 센 값으로 고정한다 — 근거 건수·창·인용 검증 여부
    { n: "6", heading: rules.sections[5]?.heading ?? narrativeHeadings(input.lang)[5]!, paragraphs: rules.sections[5]?.paragraphs ?? [] },
  ];
  const note: NarrativeSource[] = sources.map((s) => ({
    n: s.n,
    org: s.org,
    title: s.title,
    date: s.date,
    url: s.url,
    note: sourceNote(s.kind, input.lang),
    quote: s.quote,
    // 주석은 원문을 찾아갈 만큼만 싣는다. 모델은 더 긴 요약으로 해설했다
    summary: s.summary ? s.summary.slice(0, NOTE_SUMMARY_CHARS) : null,
  }));
  // 본문이 실제로 가리킨 자료만 출처에 남긴다 — 다루지 않은 글을 출처로 올리지 않는다
  const cited = new Set<number>();
  for (const m of [draft.summary, ...sections.flatMap((s) => s.paragraphs)].join(" ").matchAll(/\[(\d{1,2})\]/g)) {
    cited.add(Number(m[1]));
  }
  const citedSources = note.filter((row) => cited.has(row.n));
  return {
    notice: rules.notice,
    summaryHeading: rules.summaryHeading,
    summary: draft.summary,
    sections,
    sourcesHeading: rules.sourcesHeading,
    sources: citedSources.length > 0 ? citedSources : note,
    researchOrgs: rules.researchOrgs,
    researchQuotes: rules.researchQuotes,
  };
}

/**
 * 모델 글을 쓸 수 있으면 쓰고, 아니면 규칙 조립으로 내려간다.
 * 저장소에 같은 날·분야·언어의 원고가 있으면 모델을 부르지 않는다.
 */
export async function groundedDeepNarrative(
  input: NarrativeInput,
  options: { writer?: DeepNarrativeWriter; store?: DeepDraftStore; key?: DeepDraftKey; log?: (message: string) => void } = {},
): Promise<{ narrative: DeepNarrative; from: "ai" | "cache" | "rules" }> {
  const log = options.log ?? (() => {});
  if (options.store && options.key) {
    const cached = await options.store.get(options.key);
    if (cached) return { narrative: cached, from: "cache" };
  }
  const rules = buildDeepNarrative({ ...input, assist: input.assist ?? "off" });
  if (!options.writer) return { narrative: rules, from: "rules" };

  const sources = narrativeSourcesOf(input);
  if (sources.length === 0) return { narrative: rules, from: "rules" };

  let text: string | null = null;
  try {
    text = await options.writer({
      system: buildDeepNarrativeSystem(input.lang),
      user: buildDeepNarrativeUser(input, sources),
      maxTokens: 3_500,
    });
  } catch (error) {
    log(`deep report: model call failed — ${error instanceof Error ? error.message : "unknown"}`);
    return { narrative: buildDeepNarrative({ ...input, assist: "failed" }), from: "rules" };
  }
  if (!text) return { narrative: buildDeepNarrative({ ...input, assist: "failed" }), from: "rules" };

  const draft = parseGroundedDraft(text, input, sources);
  if (!draft) {
    log("deep report: model draft rejected by checks — using rules");
    return { narrative: buildDeepNarrative({ ...input, assist: "failed" }), from: "rules" };
  }
  const narrative = composeGroundedNarrative(input, draft, sources);
  if (options.store && options.key) await options.store.put(options.key, narrative, { source: "ai" });
  return { narrative, from: "ai" };
}

/* ── Anthropic 호출 ────────────────────────────────────────── */

export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const DEFAULT_DEEP_REPORT_MODEL = "claude-sonnet-4-6";

/**
 * 워커·서버에서 쓰는 얇은 Messages API 호출. SDK 없이 fetch만 쓴다
 * (Cloudflare Workers에서 SDK의 node 의존을 피한다).
 * 키가 비어 있으면 null을 돌려주고, 부르는 쪽은 규칙 조립으로 내려간다.
 */
export function createAnthropicNarrativeWriter(options: {
  apiKey?: string | null;
  model?: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): DeepNarrativeWriter | undefined {
  const apiKey = options.apiKey?.trim();
  if (!apiKey) return undefined;
  const model = options.model?.trim() || DEFAULT_DEEP_REPORT_MODEL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 60_000;
  return async ({ system, user, maxTokens }) => {
    const res = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: 0.2,
        system,
        messages: [{ role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: { type?: string; text?: unknown }[] };
    const text = (data.content ?? [])
      .filter((block) => block.type === "text" && typeof block.text === "string")
      .map((block) => String(block.text))
      .join("\n")
      .trim();
    return text || null;
  };
}
