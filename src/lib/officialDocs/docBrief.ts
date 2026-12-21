/**
 * 공식 문서·성명 한 건을 큰 화면에서 읽을 때 쓰는 세 칸: 문서의 성격, 핵심 요약, 향후 파장.
 *
 * 원칙
 *  - 서버 LLM(ANTHROPIC_API_KEY)이 원문 제목·요약·메타데이터만 보고 쓴다. 없는 기관·수치·날짜를 만들지 않는다.
 *  - 키가 없거나 호출이 실패해도 화면이 비지 않도록, 같은 자료로 만드는 규칙 기반 폴백을 항상 함께 돌려준다.
 *  - 결과 문장은 `scrubAiTells`를 거친다. 엠대시로 문장을 끊지 않고, "(추정)" 꼬리표를 남기지 않는다.
 */

import type { DocKind } from "@/data/officialDocs";
import { sanitizeGroundedText, type GroundingViolation } from "@/lib/aiGroundingGuard";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import {
  CROSS_AXIS_LABEL,
  CROSS_DOMAIN_LABEL,
  CROSS_GRADE_LABEL,
  crossWatchHints,
  type CrossSignalReport,
} from "@/lib/officialDocs/briefCrossSignals";
import { KIND_KO } from "@/lib/officialDocs/classify";
import { josa } from "@/lib/koreanJosa";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { DiplomacyThread } from "@/lib/officialDocs/threads";
import { actorLabel } from "@/lib/officialDocs/threads";
import { localizedDoc } from "@/lib/officialDocs/translate";

export type DocBriefLang = "ko" | "en";

export type DocBrief = {
  /** 문서의 성격: 누가 어떤 형식으로 냈는지 */
  what: string;
  /** 핵심 요약 3~4줄 */
  points: string[];
  /** 향후 파장과 다음에 볼 지점 */
  outlook: string;
  /** 이어서 확인할 것 1~3개 */
  watch: string[];
};

/** LLM과 폴백이 함께 쓰는 입력. 화면은 문서 또는 외교 가닥에서 이 모양으로 만든다. */
export type DocBriefInput = {
  /** 문서 id 또는 가닥 id. 캐시 키로 쓴다. */
  sourceId: string;
  title: string;
  issuerId: string;
  issuerName: string;
  kind: string;
  publishedAt: string | null;
  agency?: string;
  summary: string;
  tags?: string;
  /** 같은 가닥에 묶인 다른 문서 제목 */
  relatedTitles?: string[];
  /** 이 문서가 나온 맥락. 가닥의 당사자와 기간처럼 자료에 있는 것만 적는다. */
  context?: string;
  /**
   * 원문(주로 영어) 제목·요약. 교차 신호를 맞대는 데만 쓰고 화면 문장에는 쓰지 않는다.
   * 화면 언어가 한국어라 제목이 번역문이면, 영어 낱말로만 도는 엄격 매칭이 아무것도 잡지 못한다.
   */
  matchText?: string;
};

export type DocBriefSource = "claude" | "cache" | "rule-fallback";

/** 응답에 함께 실어 보내는 교차 신호 요약. 화면이 출처를 밝히는 데 쓴다 */
export type DocBriefCrossSummary = {
  axes: Record<string, { total: number; looked: boolean }>;
  axesFired: number;
  index: number;
  grade: string;
};

export type DocBriefResponse = {
  ok: boolean;
  source: DocBriefSource;
  reason?: string;
  brief: DocBrief | null;
  model?: string;
  cross?: DocBriefCrossSummary;
};

const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
  "press-release": "Press release",
  remarks: "Remarks",
  report: "Report",
  briefing: "Briefing",
};

export function briefKindLabel(kind: string, en: boolean): string {
  return en ? (KIND_EN[kind] ?? kind.replace("-", " ")) : (KIND_KO[kind as DocKind] ?? kind);
}

/** 문서 하나를 브리핑 입력으로. 화면 언어의 제목·요약을 쓰고, 번역이 없으면 원문 요약을 넘긴다. */
export function briefInputOfDoc(doc: PolledDoc, en: boolean): DocBriefInput {
  const shown = localizedDoc(doc, en);
  const summary = shown.summary || doc.summary || "";
  return {
    sourceId: doc.id,
    title: shown.title || doc.title,
    issuerId: doc.issuerId,
    issuerName: en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId),
    kind: doc.kind,
    publishedAt: doc.publishedAt,
    agency: doc.agency || undefined,
    summary,
    tags: doc.tags || undefined,
    matchText: [doc.title, doc.titleEn, doc.summary, doc.summaryEn].filter(Boolean).join(" ") || undefined,
  };
}

/** 외교·협상 가닥 하나를 브리핑 입력으로. 가장 최근 성명을 본문으로 삼고 가닥 맥락을 덧붙인다. */
export function briefInputOfThread(thread: DiplomacyThread, en: boolean): DocBriefInput {
  const lead = thread.docs[thread.docs.length - 1];
  const base: DocBriefInput = lead
    ? briefInputOfDoc(lead, en)
    : {
        sourceId: thread.id,
        title: thread.id,
        issuerId: "",
        issuerName: "",
        kind: "statement",
        publishedAt: null,
        summary: "",
      };
  const actors = thread.actors.map((a) => actorLabel(a, en)).join(", ");
  const related = thread.docs.slice(-4).map((d) => localizedDoc(d, en).title).filter(Boolean);
  const context = en
    ? `Thread: ${actors || "actors not read"}. ${thread.docs.length} official documents collected between ${thread.firstAt} and ${thread.lastAt}.`
    : `가닥: ${actors || "당사자를 읽지 못함"}. ${thread.firstAt}부터 ${thread.lastAt}까지 공식 문서 ${thread.docs.length}건이 묶여 있다.`;
  return {
    ...base,
    sourceId: thread.id,
    relatedTitles: related,
    context,
  };
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function trimTo(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

/** 문장 단위로 자른다. 마침표가 없는 글은 통째로 한 문장으로 본다. */
export function sentencesOf(text: string): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return [];
  const out = flat.match(/[^.!?。]+[.!?。]?/g) ?? [flat];
  return out.map((s) => s.trim()).filter(Boolean);
}

/** topic: 태그만 화면 언어로. 지명 태그는 그대로 둔다. */
function topicLabelsOf(tags: string | undefined, en: boolean): string[] {
  if (!tags) return [];
  const map: Record<string, string> = {
    semiconductor: en ? "semiconductors" : "반도체",
    "ai-compute": en ? "AI compute" : "AI 연산",
    "defense-industry": en ? "defense industry" : "방산",
    "export-control": en ? "export controls" : "수출통제",
    sanctions: en ? "sanctions" : "제재",
    "investment-screening": en ? "investment screening" : "투자심사",
    "critical-minerals": en ? "critical minerals" : "핵심광물",
    "tech-supply-chain": en ? "tech supply chain" : "기술 공급망",
    "biotech-quantum": en ? "biotech and quantum" : "바이오·양자",
    macro: en ? "macro" : "거시",
    "monetary-policy": en ? "monetary policy" : "통화정책",
    rates: en ? "rates" : "금리",
    inflation: en ? "inflation" : "물가",
    "labor-market": en ? "labor market" : "고용",
    growth: en ? "growth" : "경기",
    tariff: en ? "tariffs" : "관세",
    fiscal: en ? "fiscal" : "재정",
    energy: en ? "energy" : "에너지",
  };
  return tags
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.startsWith("topic:"))
    .map((t) => t.slice(6))
    .map((t) => map[t] ?? t)
    .slice(0, 4);
}

/**
 * 교차 신호로 쓰는 03 향후 파장 문장. 서버 LLM이 답하지 못해도 이 문장은 숫자로 채워진다.
 * 붙은 축과 건수, 최근 집중도, 문서와 현장의 온도차, 걸린 분야만 적고 결과를 지어내지 않는다.
 */
export function crossOutlook(cross: CrossSignalReport, en: boolean): string {
  const p = cross.perAxis;
  const sentences: string[] = [];
  const grade = CROSS_GRADE_LABEL[cross.grade][en ? "en" : "ko"];
  const missed = cross.axes.filter((axis) => !axis.looked).map((axis) => CROSS_AXIS_LABEL[axis.id][en ? "en" : "ko"]);

  if (cross.axesFired === 0) {
    sentences.push(
      en
        ? `Overall reading: ${grade}. No RSS, Telegram, GDELT or think-tank signal on the same matter was caught at the same time.`
        : `종합 파장은 ${grade}입니다. RSS·텔레그램·GDELT·싱크탱크에서 같은 사안으로 동시에 잡힌 후속 신호가 없습니다.`,
    );
  } else {
    sentences.push(
      en
        ? `Overall reading: ${grade}. Signals on the same matter came in on ${cross.axesFired} of the five axes.`
        : `종합 파장은 ${grade}입니다. 다섯 축 가운데 ${cross.axesFired}개 축에서 같은 사안이 붙었습니다.`,
    );
    sentences.push(
      en
        ? `RSS ${p.rss}, Telegram ${p.telegram}, GDELT ${p.gdelt}, think tanks ${p.thinktank}, fact sheets and gazettes ${p.factsheet}.`
        : `RSS ${p.rss}건, 텔레그램 ${p.telegram}건, GDELT ${p.gdelt}건, 싱크탱크 ${p.thinktank}건, 팩트시트·관보 ${p.factsheet}건입니다.`,
    );
    if (cross.recent24h > 0 || cross.recent72h > 0) {
      sentences.push(
        en
          ? `${cross.recent24h} arrived in the last 24 hours and ${cross.recent72h} in the last 72 hours.`
          : `최근 24시간 안에 ${cross.recent24h}건, 72시간 안에 ${cross.recent72h}건이 함께 움직였습니다.`,
      );
    }
    if (cross.divergence.label === "field-hot") {
      sentences.push(en ? "The field signal runs hotter than the document's wording." : "현장 신호가 문서의 문구보다 강합니다.");
    } else if (cross.divergence.label === "words-ahead") {
      sentences.push(
        en
          ? "The document's wording is strong, but few field signals have landed yet."
          : "문서 문구는 강한데 현장에서 붙은 신호는 적습니다.",
      );
    } else if (cross.divergence.label === "aligned") {
      sentences.push(
        en ? "The document's wording and the field signal are at a similar level." : "문서 문구와 현장 신호가 비슷한 수준입니다.",
      );
    }
  }

  const domains = cross.domains.map((domain) => CROSS_DOMAIN_LABEL[domain][en ? "en" : "ko"]).join(en ? ", " : "·");
  if (domains) {
    sentences.push(
      en
        ? `What follows in the next one to two weeks will show on the ${domains} side.`
        : `앞으로 1~2주 안에 ${domains} 쪽에서 후속 신호가 붙는지가 판단을 가릅니다.`,
    );
  }
  if (missed.length > 0) {
    sentences.push(
      en
        ? `${missed.join(", ")} could not be read this time, so that axis counts as unconfirmed, not empty.`
        : `${josa(missed.join("·"), "은/는")} 이번에 조회하지 못했습니다. 그 축은 신호 없음이 아니라 미확인입니다.`,
    );
  }
  return sentences.join(" ");
}

/**
 * 규칙 기반 폴백. 자료에 있는 것만 적는다.
 * 요약이 없으면 없다고 적고, 전망은 "이 문서만으로는 판단할 수 없다"까지만 말한다.
 * 교차 신호 보고서를 받으면 03 칸은 그 숫자로 채운다.
 */
export function fallbackDocBrief(input: DocBriefInput, en: boolean, cross?: CrossSignalReport | null): DocBrief {
  const kind = briefKindLabel(input.kind, en);
  const date = input.publishedAt ? input.publishedAt.slice(0, 10) : en ? "date not given" : "날짜 없음";
  const agency = input.agency && input.agency !== input.issuerName ? input.agency : "";
  const issuer = input.issuerName || (en ? "issuer not read" : "발행처를 읽지 못함");

  const what = en
    ? `${issuer}, ${kind}. Published ${date}${agency ? `, issued by ${agency}` : ""}. Title as published: "${trimTo(input.title, 180)}".`
    : `${issuer}의 ${kind}. 발행일 ${date}${agency ? `, 담당 ${agency}` : ""}. 공개된 제목은 "${trimTo(input.title, 180)}"이다.`;

  const summary = input.summary.trim();
  const points = summary
    ? (() => {
        const picked = sentencesOf(summary).slice(0, 4).map((s) => trimTo(s, 220));
        return picked.length > 0 ? picked : [trimTo(summary, 220)];
      })()
    : [
        en
          ? "The issuer's feed carried no summary and we hold no saved copy of the text. Read the original from the link below."
          : "발행처 피드에 본문 요약이 없고 저장본도 없습니다. 아래 원문 링크에서 확인해야 합니다.",
      ];

  const topics = topicLabelsOf(input.tags, en);
  const base = en
    ? "One document does not settle how the other side will answer or what it will do next. Official responses, press reports and analysis on the same matter are collected into this view as they arrive."
    : "이 문서 하나로 상대 당국이 어떻게 답할지, 어떤 조치를 할지 판단할 수는 없습니다. 같은 사안의 공식 발표와 보도, 분석이 들어오는 대로 이 화면에 함께 묶입니다.";
  const topicLine = topics.length > 0 ? (en ? ` Topics in play: ${topics.join(", ")}.` : ` 지금 걸린 주제는 ${topics.join(", ")}입니다.`) : "";
  const outlook = cross ? crossOutlook(cross, en) : `${base}${topicLine}`;

  const watch =
    cross && cross.watchHints.length > 0
      ? crossWatchHints(cross, en)
      : en
        ? [
            "Official response from the other party or from international bodies",
            "Follow-up official documents on the same matter",
            "Implementation steps confirmed in press reports",
          ]
        : ["상대 당국과 국제기구의 공식 반응", "같은 사안의 후속 공식 문서", "보도에서 확인되는 이행 조치"];

  return { what, points, outlook, watch };
}

const AI_TELL_TOKENS = [
  /\(\s*추정\s*\)/g,
  /\(\s*추정됨\s*\)/g,
  /\(\s*예상\s*\)/g,
  /\(\s*사료\s*\)/g,
  /\(\s*likely\s*\)/gi,
  /\(\s*presumed\s*\)/gi,
  /\(\s*estimated\s*\)/gi,
];

/**
 * AI 문체를 걷어 낸다.
 *  - 엠대시(U+2014)·엔대시(U+2013)로 문장을 끊지 않는다. 쉼표로 바꾼다.
 *  - "(추정)" 같은 괄호 꼬리표를 지운다.
 *  - 줄머리 기호와 겹친 쉼표를 정리한다.
 * "A가 아니라 B다" 대조투와 번역투 피동은 프롬프트에서 금지하고, 여기서는 잡히는 표면만 고친다.
 */
export function scrubAiTells(text: string): string {
  let out = text.replace(/\r/g, " ");
  for (const re of AI_TELL_TOKENS) out = out.replace(re, "");
  out = out.replace(/\s*[\u2014\u2013]\s*/g, ", ");
  out = out.replace(/[,]{2,}/g, ",");
  out = out.replace(/,\s*([.!?。])/g, "$1");
  out = out.replace(/,\s*,/g, ",");
  out = out.replace(/^[\s\-•·]+/gm, "");
  out = out.replace(/[ \t]{2,}/g, " ");
  out = out.replace(/\s+([.!?。])/g, "$1");
  out = out.replace(/\s+,/g, ",");
  return out.trim();
}

const MAX_WHAT = 600;
const MAX_OUTLOOK = 900;
const MAX_POINT = 240;
const MAX_WATCH = 200;

/** 모델이 준 JSON을 화면이 쓸 수 있는 모양으로 다듬는다. 세 칸이 다 차지 않으면 null. */
export function normalizeDocBrief(value: unknown): DocBrief | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const what = typeof row.what === "string" ? trimTo(scrubAiTells(row.what), MAX_WHAT) : "";
  const outlook = typeof row.outlook === "string" ? trimTo(scrubAiTells(row.outlook), MAX_OUTLOOK) : "";
  const points = Array.isArray(row.points)
    ? row.points
        .filter((x): x is string => typeof x === "string")
        .map((x) => trimTo(scrubAiTells(x), MAX_POINT))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  const watch = Array.isArray(row.watch)
    ? row.watch
        .filter((x): x is string => typeof x === "string")
        .map((x) => trimTo(scrubAiTells(x), MAX_WATCH))
        .filter(Boolean)
        .slice(0, 3)
    : [];
  if (!what || points.length === 0 || !outlook) return null;
  return { what, points, outlook, watch };
}

/** 모델 응답 텍스트(코드펜스가 섞일 수 있다)에서 JSON 객체 하나를 꺼낸다. */
export function parseDocBriefText(text: string): DocBrief | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return normalizeDocBrief(JSON.parse(text.slice(start, end + 1)));
  } catch {
    return null;
  }
}

/**
 * 모델이 쓴 세 칸을 모델에 건넨 자료(sourceText)에 묶는다.
 * 자료에 없는 URL·수치·출처·단정 표현은 걷어 내고, 필수 칸이 비면 null을 돌려준다(라우트는 규칙 폴백으로 간다).
 */
export function groundDocBrief(
  brief: DocBrief,
  sourceText: string,
  lang: DocBriefLang,
): { brief: DocBrief | null; changed: boolean; violations: GroundingViolation[] } {
  const violations: GroundingViolation[] = [];
  const clean = (text: string): string => {
    const out = sanitizeGroundedText(text, { sourceText, lang });
    violations.push(...out.violations);
    return out.text;
  };
  const what = clean(brief.what);
  const outlook = clean(brief.outlook);
  const points = brief.points.map(clean).filter(Boolean);
  const watch = brief.watch.map(clean).filter(Boolean);
  const changed = violations.length > 0 || what !== brief.what || outlook !== brief.outlook;
  if (!what || !outlook || points.length === 0) {
    return { brief: null, changed, violations };
  }
  return { brief: { what, points, outlook, watch }, changed, violations };
}

/** 라우트로 들어온 본문을 잠근다. 길이와 모양만 보고, 내용은 공개 자료라 그대로 쓴다. */
export function sanitizeBriefRequest(value: unknown): { lang: DocBriefLang; input: DocBriefInput } | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const lang: DocBriefLang = row.lang === "en" ? "en" : "ko";
  const rawInput = row.input;
  if (!rawInput || typeof rawInput !== "object") return null;
  const doc = rawInput as Record<string, unknown>;

  const sourceId = cleanText(doc.sourceId, 120);
  const title = cleanText(doc.title, 400);
  const issuerId = cleanText(doc.issuerId, 12);
  if (!sourceId || !title) return null;

  const relatedTitles = Array.isArray(doc.relatedTitles)
    ? doc.relatedTitles
        .filter((x): x is string => typeof x === "string")
        .map((x) => cleanText(x, 200))
        .filter(Boolean)
        .slice(0, 6)
    : [];

  return {
    lang,
    input: {
      sourceId,
      title,
      issuerId,
      issuerName: cleanText(doc.issuerName, 120),
      kind: cleanText(doc.kind, 40) || "statement",
      publishedAt: cleanText(doc.publishedAt, 40) || null,
      agency: cleanText(doc.agency, 160) || undefined,
      summary: cleanText(doc.summary, 4000),
      tags: cleanText(doc.tags, 400) || undefined,
      relatedTitles: relatedTitles.length > 0 ? relatedTitles : undefined,
      context: cleanText(doc.context, 800) || undefined,
      matchText: cleanText(doc.matchText, 1200) || undefined,
    },
  };
}
