import { deskStyle } from "@/lib/llm/deskStyle";
import type { Cluster } from "./cluster";
import { verifyQuote, type Citation } from "./quotes";

/**
 * 심층 보고서 작성기 — 모델은 글을 쓰되 인용 문장은 쓰지 못한다.
 *
 * 구조
 *  1) 근거 목록(Evidence)을 만든다. 인용 문장은 이미 verifyQuote를 통과한 것만 들어간다.
 *  2) 모델에게는 근거의 번호표(e1, e2…)와 문장을 주고, 본문에서는 인용 자리에 [[e3]] 표지만 쓰게 한다.
 *  3) 조립 단계에서 표지를 우리가 가진 원문 문장으로 바꾼다. 모델이 문장을 고쳐 쓸 길이 없다.
 *  4) 사후 점검: 없는 번호, 따옴표로 직접 인용한 긴 영어 문장, 서로 다른 기관 수 부족, 근거 없는 근거 절을 거절한다.
 *
 * 인용이 아닌 문장은 모델의 서술이다. 서술이 근거 문장이 말한 것 이상을 주장하지 않는지는 이 점검이 못 잡는다.
 * 그래서 보고서마다 「작성자 분석」 절을 따로 표시하고, 사람이 검수한 뒤 발송하는 단계를 둔다.
 */
export type Evidence = {
  id: string;
  orgId: string;
  source: string;
  title: string;
  url: string;
  publishedAt: string;
  quote: string;
  /** 본문을 읽고 뽑은 문장이면 true, 요약(RSS)에서만 뽑았으면 false */
  fromBody: boolean;
};

export type DraftSection = { heading: string; kind: "evidence" | "analysis" | "limits"; body: string };
export type Draft = { title: string; summary: string; sections: DraftSection[] };

export const MIN_EVIDENCE_ORGS = 3;

/** 묶음의 검증된 인용만 번호를 매겨 근거 목록으로 만든다. 근거 목록의 인용은 한 번 더 원문과 대조한다 */
export function buildEvidence(cluster: Cluster, bodyChecked: ReadonlySet<string> = new Set()): Evidence[] {
  const out: Evidence[] = [];
  for (const member of cluster.members) {
    for (const c of member.citations) {
      if (!verifyQuote(c.quote, member.item)) continue;
      out.push({
        id: `e${out.length + 1}`,
        orgId: member.item.sourceId,
        source: member.item.source,
        title: member.item.title,
        url: member.item.url,
        publishedAt: member.item.at,
        quote: c.quote,
        fromBody: bodyChecked.has(member.item.url),
      });
    }
  }
  return out;
}

export function evidenceOrgs(evidence: readonly Evidence[]): number {
  return new Set(evidence.map((e) => e.orgId)).size;
}

export const WRITER_SYSTEM = `지정학 연구기관 글을 모아 심층 보고서를 쓴다. 독자는 전문가와 비전문가 성인이다.

맥락과 해설
- 이 보고서의 값은 요약이 아니라 설명에 있다. 각 절에서 세 가지를 갖춘다. 왜 이 사안이 지금 문제가 되는지 배경과 앞뒤 맥락, 근거들이 서로 어떻게 맞물리거나 어긋나는지, 이 움직임이 현장·외교·시장에서 무엇을 뜻하는지.
- 근거를 하나씩 옮겨 적지 않는다. "A는 …라고 썼다. B는 …라고 밝혔다."처럼 이어 붙이면 독자는 무엇이 중요한지 알 수 없다. 근거 사이의 차이와 그 차이가 뜻하는 바를 문장으로 잇는다.
- 근거가 실제로 담은 속 내용을 먼저 짚고, 그것을 현장·군사적 영향, 당사자·외교적 이해관계, 시장·공급망 파장, 근거 사이의 일치와 충돌이라는 각도에서 풀어 쓴다. 자료가 받쳐 주지 않는 각도는 비어 있다고 적고 메우지 않는다.
- 인용([[e3]]) 뒤에는 그 문장의 뜻을 바로 다음 문장에서 한국어로 풀어 쓴다. 연구기관 인용문은 영어 원문이 많으니 원문은 그대로 두고 설명을 우리말로 붙인다. 인용문만 두고 지나가지 않는다.
- 배경도 근거에서 가져온다. 근거가 말하지 않은 원인·역사·의도를 짐작으로 채우지 않고, 근거가 비어 있는 대목은 비어 있다고 쓴다.

규칙
- 한국어 줄글로 쓴다. 글머리표·번호 목록·표를 쓰지 않는다. 약어와 전문용어는 처음 나올 때 괄호로 뜻을 풀어 준다.
- 근거 문장은 직접 쓰지 않는다. 인용하려면 그 자리에 [[e3]]처럼 근거 번호표만 쓴다. 조립 단계에서 원문 문장으로 바뀐다. 근거 문장을 한국어로 바꿔 따옴표 안에 넣지도 않는다.
- 근거에 없는 사실·수치·날짜·인물 이름을 만들지 않는다. 근거가 말한 것보다 세게 쓰지 않는다. "다뤘다"와 "같은 결론을 냈다"를 구분한다.
- 주장과 확인된 사실을 구분한다. "A가 점령했다"와 "A가 점령했다고 주장했다"는 다른 문장이다.
- 기관마다 의견이 모이는 곳과 갈리는 곳을 나눠 쓴다. 서로 다른 기관 근거가 최소 3곳은 본문에 나와야 한다.
- 회담 결과·회담 요약(readout)·공동성명·조약·협상 타결문을 다룰 때 당사자의 입장은 그 자리에 참여한 국가·세력의 것만 쓴다. 참여하지 않은 나라의 반응을 추측해 붙이지 않고, 문서에 없으면 없다고 쓴다.
- 근거에서 읽을 수 없는 것은 "자료가 없다"고 쓴다. 없었다는 뜻으로 쓰지 않는다.
- 섹션 종류: evidence(근거를 인용해 서술), analysis(근거에서 이끌어 낸 작성자의 추론이며 인용 주장이 아님을 첫 문장에 밝힌다), limits(한계).
- 출력은 JSON 하나만. {"title":string,"summary":string,"sections":[{"heading":string,"kind":"evidence"|"analysis"|"limits","body":string}]}. body 안 문단은 빈 줄로 나눈다.

${deskStyle("ko")}`;

export function buildWriterUser(topic: string, evidence: readonly Evidence[]): string {
  const lines = evidence.map(
    (e) => `[${e.id}] ${e.source} (${e.publishedAt.slice(0, 10)}, ${e.fromBody ? "본문 확인" : "요약만 확인"}) 「${e.title}」\n    ${e.quote}`,
  );
  return `주제: ${topic}\n\n사용할 수 있는 근거(번호표로만 인용할 것):\n${lines.join("\n")}\n\n쓰는 법: 각 절은 왜 지금 문제인지, 근거가 어떻게 맞물리거나 어긋나는지, 현장·외교·시장에서 무엇을 뜻하는지 풀어 쓴다. [[e3]] 뒤에는 그 문장의 뜻을 한국어로 설명한다. 제목과 인용문을 하나씩 나열하지 않는다.`;
}

/** 모델 응답에서 JSON을 꺼낸다. 코드 펜스를 걷고, 모양이 틀리면 null */
export function parseDraft(text: string): Draft | null {
  const body = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(body.slice(start, end + 1)) as Partial<Draft>;
    if (typeof raw.title !== "string" || typeof raw.summary !== "string" || !Array.isArray(raw.sections)) return null;
    const sections: DraftSection[] = [];
    for (const s of raw.sections) {
      if (!s || typeof s.heading !== "string" || typeof s.body !== "string") return null;
      if (s.kind !== "evidence" && s.kind !== "analysis" && s.kind !== "limits") return null;
      sections.push({ heading: s.heading, kind: s.kind, body: s.body });
    }
    return { title: raw.title, summary: raw.summary, sections };
  } catch {
    return null;
  }
}

export type AssembleResult = { ok: true; markdown: string; footnotes: Citation[] } | { ok: false; issues: string[] };

const MARKER = /\[\[(e\d+)\]\]/g;
const BULLET = /^\s*([-*•]|\d+[.)])\s/m;

function wordCount(t: string): number {
  return t.split(/\s+/).filter(Boolean).length;
}

/** 따옴표 안의 영어 문장이 8단어 이상이면 직접 인용이다. 표지가 아닌 직접 인용은 검증을 거치지 않았으므로 거절 */
function looseEnglishQuotes(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/[“"]([^”"]{20,})[”"]/g)) {
    const inner = m[1]!;
    if (/[A-Za-z]/.test(inner) && wordCount(inner) >= 8) found.push(inner);
  }
  return found;
}

export function assembleReport(draft: Draft, evidence: readonly Evidence[], opts: { minOrgs?: number; sample?: boolean } = {}): AssembleResult {
  const minOrgs = opts.minOrgs ?? MIN_EVIDENCE_ORGS;
  const byId = new Map(evidence.map((e) => [e.id, e]));
  const issues: string[] = [];
  const numbering = new Map<string, number>();
  const footnoteOrder: Evidence[] = [];

  const texts = [draft.title, draft.summary, ...draft.sections.map((s) => s.body)];
  for (const text of texts) {
    for (const m of text.matchAll(MARKER)) {
      if (!byId.has(m[1]!)) issues.push(`없는 근거 번호 ${m[1]}`);
    }
    for (const loose of looseEnglishQuotes(text.replace(MARKER, ""))) issues.push(`표지 없이 직접 인용한 문장: ${loose.slice(0, 60)}`);
    if (BULLET.test(text)) issues.push("줄글이 아닌 목록 표기");
  }
  if (draft.sections.length === 0) issues.push("섹션 없음");
  for (const s of draft.sections) {
    if (s.kind === "evidence" && !MARKER.test(s.body)) issues.push(`근거 절에 인용이 없음: ${s.heading}`);
    MARKER.lastIndex = 0;
  }
  if (!draft.sections.some((s) => s.kind === "limits")) issues.push("한계 절 없음");

  const usedIds = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(MARKER)) usedIds.add(m[1]!);
  const orgsUsed = new Set([...usedIds].map((id) => byId.get(id)?.orgId).filter(Boolean));
  if (orgsUsed.size < minOrgs) issues.push(`본문에 인용된 서로 다른 기관 ${orgsUsed.size}곳 (최소 ${minOrgs}곳)`);

  if (issues.length > 0) return { ok: false, issues };

  const replace = (text: string): string =>
    text.replace(MARKER, (_, id: string) => {
      const e = byId.get(id)!;
      let n = numbering.get(id);
      if (!n) {
        n = numbering.size + 1;
        numbering.set(id, n);
        footnoteOrder.push(e);
      }
      return `“${e.quote}” [${n}]`;
    });

  const parts: string[] = [`# ${replace(draft.title)}`];
  if (opts.sample) parts.push("> 예시 보고서입니다. 실제 발송 전 사람이 검수합니다.");
  parts.push("## 한 문단 요약", replace(draft.summary));
  for (const s of draft.sections) {
    const label = s.kind === "analysis" ? `${s.heading} (작성자 분석 — 인용이 아닌 추론)` : s.heading;
    parts.push(`## ${label}`, replace(s.body));
  }
  const footnotes: Citation[] = footnoteOrder.map((e, i) => ({
    n: i + 1,
    quote: e.quote,
    source: e.source,
    title: e.title,
    url: e.url,
    publishedAt: e.publishedAt,
  }));
  const refs = footnoteOrder.map((e, i) => `[${i + 1}] ${e.source}, “${e.title}”, ${e.publishedAt.slice(0, 10)}${e.fromBody ? "" : " (요약만 확인)"}. ${e.url}`);
  parts.push("## 출처", refs.join("\n"));
  return { ok: true, markdown: parts.join("\n\n") + "\n", footnotes };
}
