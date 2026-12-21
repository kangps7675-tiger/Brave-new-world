/**
 * 모바일 심층 보고서 — 한 사안을 종이 보고서처럼 읽는 값.
 *
 * 카니우 공개 검증 카드의 차례를 그대로 따른다: 핵심 결론 → 아직 모르는 것 →
 * 정부·국제기구 원문(관보·PDF) → 연구기관(싱크탱크) 근거.
 *
 * 원칙
 *  - 없는 자료를 만들지 않는다. 자료가 없으면 "아직 못 찾음"·"없음"으로 적는다.
 *  - 숫자는 받아 둔 자료에서만 센다(기사 수·문서 수·인용 문장 수).
 *  - 처음 보는 사람을 기준으로 쓴다. 관보·1차 자료·교차 확인 같은 말은
 *    화면에서 바로 풀어 주고, 여기서는 문장을 짧게 유지한다.
 *  - 자료의 성격(weight·kind)에 따라 "어떻게 읽어야 하는지"를 붙인다. 이건 해설이지
 *    새로운 사실이 아니다 — 같은 종류의 문서를 읽는 법만 알려 준다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React·localStorage 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { OfficialDocMeta, DocKind } from "@/data/officialDocs";
import { isStandingDoc, type PolledDoc, type PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import {
  coreOverlapNeeded,
  coreTerms,
  regionMismatch,
  sharedCoreTerms,
  withinMatchWindow,
} from "@/lib/officialDocs/strictMatch";
import type { Citation } from "@/lib/deepReport/quotes";
import { DEEP_REPORT_CATEGORIES, type DeepReportCategoryId } from "@/lib/deepReportCategories";
import { docBundleText, type DocBundle } from "@/lib/officialDocs/bundle";
import { isUkraineCase } from "@/lib/ukraineEvents/summary";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { buildRuleBasedClaimMatrix, type ClaimMatrix } from "@/lib/dossierClaims";
import { weightOf } from "@/lib/officialDocs/classify";
import { flashVerdictBasis, flashVerdictHint, flashVerdictLabel } from "@/lib/news/flashVerdict";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import {
  ALLIED_NUCLEAR_TITLE,
  alliedNuclearSourcesForText,
} from "@/lib/alliedNuclear";

/**
 * 심층 보고서가 모델에 넘기는 근거의 속 내용 한도.
 * 제목만 넘기면 글이 근거를 나열하는 데 그친다. 요약·확인된 문장을 이 길이까지 넘겨 다각도 분석의 재료로 쓴다.
 */
const MAX_EVIDENCE_SUMMARY = 1_000;
const MAX_EVIDENCE_QUOTE = 1_000;

/* ── 종류 · 이름 ─────────────────────────────────────────────── */

export type DeepKind = "case" | "doc" | "research";

/** 어느 사안을 펼쳤는지 — 화면 상태와 읽음 기록의 열쇠 */
export type DeepAnchor = { kind: DeepKind; id: string };

export function anchorKey(a: DeepAnchor): string {
  return `${a.kind}:${a.id}`;
}

export const DEEP_KIND_LABEL: Record<DeepKind, { ko: string; en: string }> = {
  case: { ko: "사건 심층 보고서", en: "Case deep report" },
  doc: { ko: "정부·국제기구 원문 보고서", en: "Official document report" },
  research: { ko: "연구기관 분석 보고서", en: "Research report" },
};

/** `/api/deep-report-sources`가 돌려주는 글 한 건 — 화면은 이 모양만 받는다 */
export type ResearchItem = {
  id: string;
  /** 기관 이름(피드가 준 표기) */
  source: string;
  title: string;
  url: string;
  /** ISO 시각 */
  at: string;
  categories: readonly DeepReportCategoryId[];
  citations: readonly Citation[];
};

const KIND_LABEL: Record<string, { ko: string; en: string }> = {
  factsheet: { ko: "팩트시트", en: "Fact sheet" },
  "joint-statement": { ko: "공동성명", en: "Joint statement" },
  readout: { ko: "회담 요약", en: "Readout" },
  statement: { ko: "성명", en: "Statement" },
  "press-release": { ko: "보도자료", en: "Press release" },
  remarks: { ko: "발언·기자회견", en: "Remarks" },
  treaty: { ko: "조약·협정", en: "Treaty" },
  gazette: { ko: "관보", en: "Official gazette" },
  report: { ko: "보고서", en: "Report" },
  briefing: { ko: "조사 브리핑", en: "Briefing" },
};

const WEIGHT_LABEL: Record<string, { ko: string; en: string }> = {
  agreed: { ko: "함께 낸 합의 문서", en: "Agreed by more than one side" },
  unilateral: { ko: "한쪽이 낸 발표", en: "One side's announcement" },
  remarks: { ko: "한 사람의 발언", en: "One person's remarks" },
  analysis: { ko: "연구기관의 해석", en: "A research group's reading" },
};

export function docKindLabel(kind: string, en: boolean): string {
  const row = KIND_LABEL[kind];
  return row ? row[en ? "en" : "ko"] : kind;
}

function weightLabel(weight: string, en: boolean): string {
  const row = WEIGHT_LABEL[weight];
  return row ? row[en ? "en" : "ko"] : weight;
}

export function categoryLabels(ids: readonly DeepReportCategoryId[], en: boolean): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const row = DEEP_REPORT_CATEGORIES.find((c) => c.id === id);
    if (row) out.push(en ? row.en : row.ko);
  }
  return out;
}

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 2026-12-09 · 2026-12-09T03:00:00Z → "2026년 12월 9일" / "Dec 9, 2026" */
export function formatDay(iso: string | null | undefined, en: boolean): string {
  if (!iso) return en ? "date unknown" : "날짜 미상";
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return en ? `${MONTH_EN[m - 1]} ${day}, ${y}` : `${y}년 ${m}월 ${day}일`;
}

/* ── 읽는 법 ─────────────────────────────────────────────────── */

export type DeepReadGuide = {
  /** 이 자료가 무엇인지 한 줄 */
  what: string;
  /** 읽을 때 조심할 점 */
  caution: string;
  /** 무엇과 나란히 볼지 */
  compare: string;
};

/**
 * 자료의 성격에서 "읽는 법"을 만든다.
 * 문서 종류(kind)와 무게(weight)만 보고 쓰므로, 어떤 사안에 붙어도 내용을 지어내지 않는다.
 */
export function officialReadGuide(doc: { kind: string; weight?: string | null }, en: boolean): DeepReadGuide {
  const kind = doc.kind;
  const weight = doc.weight ?? weightOf(kind as DocKind);
  const what = `${docKindLabel(kind, en)} · ${weightLabel(weight, en)}`;
  const extra = KIND_EXTRA[en ? "en" : "ko"][kind] ?? "";

  if (weight === "agreed") {
    return {
      what,
      caution: en
        ? "More than one side agreed to this. It records what they promised, not that it already happened."
        : "여러 곳이 함께 낸 약속 문서입니다. '이렇게 하기로 했다'는 내용이지, 이미 그렇게 됐다는 기록은 아닙니다.",
      compare: en
        ? `Put it next to what each side said afterwards and what happened on the ground.${extra}`
        : `뒤에 나온 양쪽 발표와 현장 소식을 나란히 놓고 약속이 지켜졌는지 보세요.${extra}`,
    };
  }
  if (weight === "remarks") {
    return {
      what,
      caution: en
        ? "One person said this. It is not settled policy; it may be that person's view or a way of applying pressure."
        : "한 사람이 한 말입니다. 기관이 정한 정책이 아니라 그 사람의 생각이거나 압박 수단일 수 있습니다.",
      compare: en
        ? `Read it with what the same person said earlier and what actually followed.${extra}`
        : `같은 사람이 앞서 한 말과, 그 뒤에 실제로 벌어진 일을 함께 보세요.${extra}`,
    };
  }
  return {
    what,
    caution: en
      ? "One side issued this alone. Numbers and wording may be chosen to favour that side."
      : "한쪽이 혼자 낸 발표입니다. 자기 쪽에 유리한 숫자와 표현을 골랐을 수 있습니다.",
    compare: en
      ? `Set it beside the other side's document, an international body's record, and reporting not run by either government.${extra}`
      : `상대 나라나 국제기구가 낸 문서, 어느 정부에도 속하지 않은 매체 보도와 나란히 놓고 보세요.${extra}`,
  };
}

/** 문서 종류마다 한 줄 더 — 왜 그렇게 읽어야 하는지 */
const KIND_EXTRA: Record<"ko" | "en", Record<string, string>> = {
  ko: {
    treaty: " 조약은 서명한 날과 효력이 생긴 날이 다릅니다. 발효됐는지 원문에서 확인하세요.",
    gazette: " 관보는 법이 정한 절차를 밟았다는 공식 기록입니다.",
    readout: " 상대쪽이 낸 요약과 비교하면 서로 다르게 적은 부분이 드러납니다.",
    factsheet: " 반대쪽 근거가 빠져 있지 않은지 보세요.",
    statement: " 성명은 사실 기록이 아니라 요구와 항의입니다.",
    "press-release": " 보도자료는 알리려고 쓴 글입니다.",
    "joint-statement": " 함께 냈다고 해서 양쪽이 같은 뜻으로 읽는다는 보장은 없습니다.",
  },
  en: {
    treaty: " A treaty is signed on one day and takes effect on another; check whether it is in force.",
    gazette: " A gazette is the official record that the required procedure was followed.",
    readout: " Compared with the other side's readout, differences in wording show what each side chose to remember.",
    factsheet: " Check whether the other side's evidence is left out.",
    statement: " A statement is a demand or a protest, not a record of facts.",
    "press-release": " A press release is written to publicise.",
    "joint-statement": " Issuing it together does not guarantee both sides read it the same way.",
  },
};

/** 연구기관(싱크탱크) 글을 읽는 법 — 기관 이름과 무관하게 같은 규칙을 쓴다 */
export function researchReadGuide(en: boolean): DeepReadGuide {
  return {
    what: en ? "Research group analysis" : "연구기관 분석",
    caution: en
      ? "A university or policy institute wrote this. It is an argument, not a verified record."
      : "대학·연구소 같은 곳이 쓴 분석입니다. 확인된 기록이 아니라 '이렇게 보는 게 맞다'는 주장입니다.",
    compare: en
      ? "Check whether the sources at the end actually support the claim, and whether another institute reads it differently."
      : "글 끝에 붙은 자료가 그 주장을 실제로 받쳐 주는지, 다른 기관은 다르게 보는지 확인하세요.",
  };
}

/* ── 근거 한 칸 ──────────────────────────────────────────────── */

export type DeepEvidence = {
  /** 읽음 기록의 열쇠 — 같은 문서를 두 보고서에서 봐도 한 번만 센다 */
  key: string;
  family: "official" | "research";
  title: string;
  org: string;
  kindLabel: string;
  weightLabel: string;
  date: string | null;
  url: string | null;
  /** 연구기관 글에서 그대로 따온 문장(없으면 null). 같은 글의 문장이 둘이면 이어 붙인다 */
  quote: string | null;
  /**
   * 근거가 담고 있는 속 내용 — 보도·공식 문서는 매체·발행처가 붙인 요약,
   * 연구기관 글은 확인된 문장 여러 개를 합친 것. 없으면 null이고, 심층 보고서는 제목만 확인했다고 밝힌다.
   */
  summary?: string | null;
  /** 이 자리에 왜 실렸는지 — "맞서는 쪽 문서", "지명·낱말이 겹치는 글" 등 */
  note: string | null;
  guide: DeepReadGuide;
  /** 우리 화면 안에서 PDF로 바로 띄울 수 있는 문서(자동 수집분만) */
  pdfDoc: PolledDoc | null;
};

export function docEvidenceKey(docId: string): string {
  return `doc:${docId}`;
}

export function researchEvidenceKey(url: string): string {
  return `research:${url}`;
}

/** 자동 수집한 정부·기구 문서 한 건 */
export function officialEvidenceFrom(doc: PolledDoc, en: boolean, note: string | null = null): DeepEvidence {
  const shown = localizedDoc(doc, en);
  return {
    key: docEvidenceKey(doc.id),
    family: "official",
    title: shown.title,
    org: en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId),
    kindLabel: docKindLabel(doc.kind, en),
    weightLabel: weightLabel(doc.weight || weightOf(doc.kind as DocKind), en),
    date: doc.publishedAt ? formatDay(doc.publishedAt, en) : null,
    url: doc.url || null,
    quote: null,
    // 언어 판 요약이 없으면 원문 요약을 넘긴다. 모델은 원문을 읽고 독자 언어로 풀어 쓴다
    summary: (shown.summary || doc.summary || "").trim().slice(0, MAX_EVIDENCE_SUMMARY) || null,
    note,
    guide: officialReadGuide(doc, en),
    pdfDoc: doc,
  };
}

/** 사람이 고른(검수한) 정부 문서 한 건 — PDF 사본 자리가 없어 원문 링크만 준다 */
export function officialEvidenceFromMeta(doc: OfficialDocMeta, en: boolean): DeepEvidence {
  return {
    key: docEvidenceKey(doc.id),
    family: "official",
    title: doc.title,
    org: en ? issuerNameEn(doc.issuerIds[0] ?? "") : issuerNameKo(doc.issuerIds[0] ?? ""),
    kindLabel: docKindLabel(doc.kind, en),
    weightLabel: weightLabel(doc.weight, en),
    date: doc.publishedAt ? formatDay(doc.publishedAt, en) : null,
    url: doc.sourceUrl || null,
    quote: null,
    summary: null,
    note: null,
    guide: officialReadGuide(doc, en),
    pdfDoc: null,
  };
}

/** 연구기관 글 한 건 — 인용 문장은 서버가 확인한 것만 들어온다 */
export function researchEvidenceFrom(item: ResearchItem, en: boolean, note: string | null = null): DeepEvidence {
  // 확인된 문장을 둘까지 이어 붙여 글의 속 내용을 넓힌다(같은 글에서 나온 문장이다)
  const quote = [...new Set(item.citations.map((c) => c.quote.trim()).filter(Boolean))].slice(0, 2).join(" ").slice(0, MAX_EVIDENCE_QUOTE) || null;
  return {
    key: researchEvidenceKey(item.url),
    family: "research",
    title: item.title,
    org: item.source,
    kindLabel: en ? "Analysis" : "분석 글",
    weightLabel: weightLabel("analysis", en),
    date: item.at ? formatDay(item.at, en) : null,
    url: item.url || null,
    quote,
    summary: null,
    note,
    guide: researchReadGuide(en),
    pdfDoc: null,
  };
}

/* ── 연구기관 글 고르기 ──────────────────────────────────────── */

/** 글 주소의 사이트 — 같은 기관이 글을 여러 개 올려도 한 곳으로 센다 */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function itemText(item: ResearchItem): string {
  return `${item.title}. ${item.citations.map((c) => c.quote).join(" ")}`;
}

export type ResearchPick = { item: ResearchItem; shared: number };

/* ── 근거 고르는 기준 ───────────────────────────────────────── */

/**
 * 기준은 `@/lib/officialDocs/strictMatch` 한 곳에 있다 — 사건 카드·양피지 사건 파일과 같은 규칙을 쓴다.
 * 범용 낱말 제외, 핵심어 3개 이상 일치(짧은 글은 2개, 한 개로는 붙이지 않음), 지역·주체 불일치 차단,
 * ±30일 제한이 모두 그곳에 있다.
 */

/** 문서가 사건 시각 앞뒤 30일 안인가. 조약·관보처럼 세상에 서 있는 규범은 나이로 자르지 않는다 */
function withinDocWindow(doc: PolledDoc, at: number | string | null | undefined): boolean {
  if (isStandingDoc(doc)) return true;
  return withinMatchWindow(doc.publishedAt, at);
}

/**
 * 사안 글과 실제로 맞물리는 연구기관 글.
 * 범용 낱말은 빼고 지명·인물·기관·구체적 사안 낱말이 겹쳐야 하며(3개, 짧은 글은 2개),
 * 지역·주체가 다른 전선을 가리키면 낱말이 겹쳐도 붙이지 않는다. 낡은 글도 붙이지 않는다.
 */
export function researchForText(
  text: string,
  items: readonly ResearchItem[],
  opts: { at: number | string | null; limit?: number; exclude?: ReadonlySet<string> },
): ResearchPick[] {
  const limit = opts.limit ?? 2;
  if (!text.trim()) return [];
  const wanted = coreTerms(text);
  if (wanted.size === 0) return [];
  const need = coreOverlapNeeded(wanted);
  const out: ResearchPick[] = [];
  for (const item of items) {
    if (opts.exclude?.has(item.url)) continue;
    if (!withinMatchWindow(item.at, opts.at)) continue;
    const itemBody = itemText(item);
    if (regionMismatch(text, itemBody)) continue;
    const shared = sharedCoreTerms(wanted, itemBody).length;
    if (shared >= need) out.push({ item, shared });
  }
  out.sort((a, b) => b.shared - a.shared || Date.parse(b.item.at) - Date.parse(a.item.at));
  const seenHost = new Set<string>();
  const picked: ResearchPick[] = [];
  for (const row of out) {
    const host = hostOf(row.item.url);
    if (seenHost.has(host)) continue;
    seenHost.add(host);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}

/** 연구기관 보고서 아래에 붙는 '낱말이 실제로 겹치는 다른 기관 글' */
export function researchSiblings(item: ResearchItem, items: readonly ResearchItem[], limit = 2): ResearchItem[] {
  return researchForText(itemText(item), items, { at: item.at, limit, exclude: new Set([item.url]) }).map((p) => p.item);
}

/**
 * 정부 문서와 낱말이 겹치는 연구기관 글 — 문서 제목·요약과 글 제목·인용이 같은 말을 쓰는지 본다.
 * 두 문서 모두 영어라 사건 제목 대조보다 정확하다.
 */
export function researchForDoc(doc: PolledDoc, items: readonly ResearchItem[], limit = 2): ResearchItem[] {
  return researchForText(docBundleText(doc), items, { at: doc.publishedAt, limit }).map((p) => p.item);
}

/** 연구기관 글과 낱말이 겹치는 정부 문서 — 이 글을 1차 자료로 받쳐 주는지 보려는 용도 */
export function officialForResearch(
  item: ResearchItem,
  docs: readonly PolledDoc[],
  limit = 2,
): PolledDoc[] {
  const text = itemText(item);
  const wanted = coreTerms(text);
  if (wanted.size === 0) return [];
  const need = coreOverlapNeeded(wanted);
  const out: { doc: PolledDoc; shared: number }[] = [];
  for (const doc of docs) {
    if (!withinDocWindow(doc, item.at)) continue;
    const docText = docBundleText(doc);
    if (regionMismatch(text, docText)) continue;
    const shared = sharedCoreTerms(wanted, docText).length;
    if (shared >= need) out.push({ doc, shared });
  }
  out.sort((a, b) => b.shared - a.shared || (b.doc.publishedAt ?? "").localeCompare(a.doc.publishedAt ?? ""));
  return out.slice(0, limit).map((r) => r.doc);
}

/* ── 자동 수집 문서 걸러 내기 ────────────────────────────────── */

/** 심층 보고서에 실을 만큼 사건과 뚜렷이 맞물린 자동 수집 문서의 최소 점수(사건 화면의 3점보다 높다) */
export const DEEP_DOC_MIN_SCORE = 4;
/** 관보·법령처럼 어느 사건에나 걸치는 문서는 이 점수를 넘어야 근거 자리로 올린다 */
export const DEEP_GAZETTE_MIN_SCORE = 6;

/**
 * 사건에 붙은 문서 가운데 심층 보고서에 실을 것만 고른다.
 * 점수가 낮은 애매한 관보는 빼되, 맞서는 쪽(양쪽 입장) 문서로 표시된 것은 남겨 양측이 함께 보이게 한다.
 */
export function deepDocMatches(matches: readonly PolledDocMatch[]): PolledDocMatch[] {
  return matches.filter((m) => {
    if (m.reasons.rival) return m.score >= 2;
    const standing = m.doc.kind === "gazette" || isStandingDoc(m.doc);
    return m.score >= (standing ? DEEP_GAZETTE_MIN_SCORE : DEEP_DOC_MIN_SCORE);
  });
}

/* ── 보고서 한 장 ────────────────────────────────────────────── */

export type DeepReportSheet = {
  key: string;
  kind: DeepKind;
  kicker: string;
  title: string;
  meta: string[];
  /** 이 보고서가 무엇을 확인하려는지 한 줄 */
  lead: string;
  verdict: { label: string; hint: string; basis: string; tone: "confirmed" | "likely" | "nodata" } | null;
  conclusion: string[];
  conclusionNote: string;
  unknown: string[];
  unknownNote: string;
  official: DeepEvidence[];
  research: DeepEvidence[];
  researchNote: string;
  /** 이 보고서에 실린 근거의 열쇠 — 읽음 진도를 셀 때 쓴다 */
  evidenceKeys: string[];
  /** 사건이 우크라이나일 때 — 보고서에 VIINA 사건 지도를 붙인다 */
  regionId?: "ukraine";
};

function sheetOf(sheet: Omit<DeepReportSheet, "evidenceKeys">): DeepReportSheet {
  return { ...sheet, evidenceKeys: [...sheet.official, ...sheet.research].map((e) => e.key) };
}

export type CaseSheetArgs = {
  item: StackItem;
  verdict: FlashVerdictBundle;
  /** 이 사건과 맞물리는 자동 수집 문서(점수·이유 포함) */
  docs: readonly PolledDocMatch[];
  /** 최근 연구기관 글 후보 */
  research: readonly ResearchItem[];
  en: boolean;
};

/** 동맹국 핵 임계·핵확산 도미노 문맥에 닿을 때만 붙는 검증 원문 — 클릭 가능한 원문 링크를 그대로 싣는다 */
function alliedNuclearDeepEvidence(
  text: string,
  en: boolean,
  limit = 4,
  exclude?: ReadonlySet<string>,
): DeepEvidence[] {
  const sources = alliedNuclearSourcesForText(text, limit + (exclude?.size ?? 0));
  const out: DeepEvidence[] = [];
  for (const source of sources) {
    if (exclude?.has(source.url)) continue;
    out.push({
      key: researchEvidenceKey(source.url),
      family: "research",
      title: source.title,
      org: source.publisher,
      kindLabel: en ? "Allied nuclear watch · verified source" : "동맹국 핵 감시 · 검증 원문",
      weightLabel: weightLabel("analysis", en),
      date: source.publishedAt ? formatDay(source.publishedAt, en) : null,
      url: source.url,
      quote: null,
      summary: (en ? source.noteEn : source.noteKo).slice(0, MAX_EVIDENCE_SUMMARY) || null,
      note: en
        ? `Linked from the allied nuclear threshold watch dataset: ${ALLIED_NUCLEAR_TITLE.en}`
        : `동맹국 핵 임계 감시 데이터에서 연결: ${ALLIED_NUCLEAR_TITLE.ko}`,
      guide: researchReadGuide(en),
      pdfDoc: null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** 사건 하나 — 속보 한 줄을 근거 위에 올려 읽는 보고서 */
export function buildCaseSheet({ item, verdict, docs, research, en }: CaseSheetArgs): DeepReportSheet {
  const matrix: ClaimMatrix = buildRuleBasedClaimMatrix({
    item,
    verdict: verdict.info,
    articles: verdict.articles,
    officialDocs: verdict.docs,
    en,
  });
  const official = caseOfficialEvidence(deepDocMatches(docs), verdict.docs, en);

  const matched = researchForText(verdict.text, research, { at: item.at, limit: 2 });
  const researchRows: DeepEvidence[] = matched.map((p) =>
    researchEvidenceFrom(
      p.item,
      en,
      en ? "Shares places and wording with this case" : "이 사건과 지명·낱말이 겹치는 글",
    ),
  );
  const alliedText = `${verdict.text} ${item.title} ${item.titleEn ?? ""} ${item.detail ?? ""} ${item.place ?? ""}`;
  const alliedRows = alliedNuclearDeepEvidence(
    alliedText,
    en,
    4,
    new Set(researchRows.map((row) => row.url).filter((url): url is string => Boolean(url))),
  );
  researchRows.push(...alliedRows);

  const { confirmedCount, likelyCount, noDataCount } = matrix.conclusion;
  const conclusion = [
    flashVerdictBasis(verdict.info, en ? "en" : "ko"),
    en
      ? `Of ${matrix.rows.length} things we check, ${confirmedCount} are confirmed, ${likelyCount} likely, ${noDataCount} have no material yet.`
      : `확인할 점 ${matrix.rows.length}개 가운데 확인 ${confirmedCount} · 유력 ${likelyCount} · 자료 없음 ${noDataCount}입니다.`,
    official.length > 0
      ? en
        ? `${official.length} official document${official.length > 1 ? "s" : ""} tied to this case are listed below.`
        : `이 사건과 맞물리는 정부·국제기구 문서 ${official.length}건은 보고서 뒤에 붙였습니다.`
      : en
        ? "No official document tied to this case has been collected yet."
        : "이 사건과 맞물리는 정부·국제기구 문서는 아직 못 찾았습니다.",
    researchRows.length > 0
      ? en
        ? `${researchRows.length} research group piece${researchRows.length > 1 ? "s" : ""} are listed at the bottom.`
        : `연구기관 글 ${researchRows.length}건은 맨 뒤에 붙였습니다.`
      : en
        ? "No research group piece could be tied to this case yet."
        : "이 사건에 붙일 연구기관 글은 아직 못 찾았습니다.",
  ];

  const unknown: string[] = matrix.rows
    .filter((row) => row.status === "no_data")
    .map((row) => `${plainAxisLabel(row.claim, en)} — ${row.summary}`);
  for (const check of matrix.nextChecks) {
    unknown.push(en ? `To check: ${check.label} → ${check.target}` : `확인할 것: ${check.label} → ${check.target}`);
  }
  if (unknown.length === 0) {
    unknown.push(
      en ? "No checkpoint is empty in the material we hold." : "지금 받아 둔 자료에서는 비어 있는 칸이 없습니다.",
    );
  }

  const regionId = isUkraineCase({
    lat: item.lat,
    lng: item.lng,
    text: `${item.title} ${item.titleEn ?? ""} ${item.place}`,
  })
    ? ("ukraine" as const)
    : undefined;

  return sheetOf({
    key: anchorKey({ kind: "case", id: item.id }),
    kind: "case",
    regionId,
    kicker: DEEP_KIND_LABEL.case[en ? "en" : "ko"],
    title: item.title,
    meta: [
      item.place || (en ? "place unknown" : "위치 미상"),
      formatDay(Number.isFinite(item.at) ? new Date(item.at).toISOString() : null, en),
    ],
    lead: matrix.targetClaim.claim,
    verdict: {
      label: flashVerdictLabel(verdict.info.verdict, en ? "en" : "ko"),
      hint: flashVerdictHint(verdict.info.verdict, en ? "en" : "ko"),
      basis: flashVerdictBasis(verdict.info, en ? "en" : "ko"),
      // 단독 보도는 색만 자료 없음과 같은 옅은 칸을 쓴다(이름은 label이 따로 말한다)
      tone: verdict.info.verdict === "solo" ? "nodata" : verdict.info.verdict,
    },
    conclusion,
    conclusionNote: en
      ? "Built only from material we already hold. This screen does not create new findings."
      : "받아 둔 자료만으로 기본 틀을 채웠습니다. 이 화면은 판정을 새로 만들지 않습니다.",
    unknown,
    unknownNote: en
      ? "An empty cell means we have not found it, not that it does not exist. Nothing unconfirmed is written up as confirmed."
      : "빈칸은 '없다'가 아니라 '아직 찾지 못했다'는 뜻입니다. 확인되지 않은 것을 확인된 것으로 바꾸지 않습니다.",
    official,
    research: researchRows,
    researchNote: en
      ? "Research group pieces are that group's reading, not a verified record."
      : "연구기관 글은 확인된 사실이 아니라 그 기관의 해석입니다.",
  });
}

/**
 * 검증표의 축 이름을 처음 보는 사람의 말로 바꾼다.
 * 규칙 표의 다섯 축(교차 보도·공식 문서·양쪽 입장·현장 신호·통행 통제)은 고정이고,
 * "물리·센서 신호(FIRMS·IODA)" 같은 말은 배경지식이 없으면 뜻이 통하지 않는다.
 * 표에 없는 이름이 오면 그대로 둔다(지어내지 않는다).
 */
const PLAIN_AXIS: Record<"ko" | "en", Record<string, string>> = {
  ko: {
    "사건 교차 보도": "여러 매체가 같은 사건을 말했는가",
    "공식 발표·관보": "정부·기관이 직접 낸 문서가 있는가",
    "당사자·반대 측 입장": "양쪽이 각각 뭐라고 말했는가",
    "물리·센서 신호 (FIRMS·IODA)": "불꽃·정전 같은 현장 신호가 잡혔는가",
    "항행·공역 통제": "배·비행기가 다니지 못하게 막았는가",
  },
  en: {
    "Cross-reporting": "Did more than one outlet report the same event?",
    "Official statements · gazettes": "Is there a document the government or body issued itself?",
    "Both sides' positions": "What did each side say?",
    "Physical · sensor signals (FIRMS · IODA)": "Were there physical signals such as fires or outages?",
    "Navigation · airspace restrictions": "Did shipping or flights get restricted?",
  },
};

export function plainAxisLabel(claim: string, en: boolean): string {
  return PLAIN_AXIS[en ? "en" : "ko"][claim] ?? claim;
}

/** 사건에 붙는 정부 문서 — 자동 수집분(사본까지) 먼저, 검수한 문서는 링크만 */
function caseOfficialEvidence(
  docs: readonly PolledDocMatch[],
  curated: readonly OfficialDocMeta[],
  en: boolean,
): DeepEvidence[] {
  const out: DeepEvidence[] = [];
  const seen = new Set<string>();
  for (const match of docs) {
    if (seen.has(match.doc.url)) continue;
    seen.add(match.doc.url);
    out.push(officialEvidenceFrom(match.doc, en, en ? "Tied to this case by shared places and wording" : "같은 지명·표현으로 이어 붙인 문서"));
  }
  for (const doc of curated) {
    if (seen.has(doc.sourceUrl)) continue;
    seen.add(doc.sourceUrl);
    out.push(officialEvidenceFromMeta(doc, en));
  }
  return out.slice(0, 5);
}

export type DocSheetArgs = {
  doc: PolledDoc;
  bundle: DocBundle;
  research: readonly ResearchItem[];
  en: boolean;
};

/** 정부·국제기구 원문 하나 — 그 문서를 중심으로 양쪽 문서와 해석을 늘어놓는다 */
export function buildDocSheet({ doc, bundle, research, en }: DocSheetArgs): DeepReportSheet {
  const lang = en ? "en" : "ko";
  const shown = localizedDoc(doc, en);
  const summary = shown.summary || doc.summary;
  const originalSummary = !shown.summary && Boolean(doc.summary);
  const issuer = en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId);
  const kind = docKindLabel(doc.kind, en);
  const weight = doc.weight || weightOf(doc.kind as DocKind);

  const official: DeepEvidence[] = [officialEvidenceFrom(doc, en, en ? "The document itself" : "이 보고서의 본문")];
  for (const match of deepDocMatches(bundle.docs)) {
    if (match.doc.id === doc.id || match.doc.url === doc.url) continue;
    official.push(
      officialEvidenceFrom(
        match.doc,
        en,
        match.reasons.rival ? (en ? "The other side's document" : "맞서는 쪽 문서") : en ? "Same matter" : "같은 사안 문서",
      ),
    );
  }

  const matched = researchForDoc(doc, research, 2);
  const researchRows = matched.map((it) =>
    researchEvidenceFrom(
      it,
      en,
      en ? "Shares places and wording with this document" : "이 문서와 지명·낱말이 겹치는 글",
    ),
  );
  const docText = `${shown.title} ${summary} ${doc.title} ${doc.summary ?? ""} ${doc.tags ?? ""}`;
  const alliedRows = alliedNuclearDeepEvidence(
    docText,
    en,
    3,
    new Set(researchRows.map((row) => row.url).filter((url): url is string => Boolean(url))),
  );
  researchRows.push(...alliedRows);

  const rivalCount = deepDocMatches(bundle.docs).filter((m) => m.reasons.rival).length;
  const copyLine = doc.fileAvailable
    ? en
      ? "We hold a copy and can show the file on this screen."
      : "본문 사본을 우리가 갖고 있어 이 화면에서 그대로 펼쳐 볼 수 있습니다."
    : doc.fileSaved
      ? en
        ? "We hold a copy, but this issuer's terms for showing it here are not confirmed, so the original opens on their page."
        : "사본은 갖고 있지만 이 발행처 파일을 우리 화면에 띄우는 것은 이용 조건 확인 전이라, 원문은 발행처 페이지에서 엽니다."
      : en
        ? "We hold no saved copy of the full text; the link opens the publisher's page."
        : "본문 사본은 갖고 있지 않습니다. 링크로 발행처 페이지에서 여세요.";

  const conclusion = [
    en
      ? `${issuer} · ${kind} — the issuer's own words, not a press summary.`
      : `발행: ${issuer} · ${kind}. 기자가 쓴 기사가 아니라 발행처가 자기 말로 쓴 1차 자료입니다.`,
    en
      ? `Weight: ${weightLabel(weight, en)}. ${weight === "agreed" ? "More than one side agreed to it." : weight === "remarks" ? "It is one person's words, not settled policy." : "Only one side issued it."}`
      : `무게: ${weightLabel(weight, en)}. ${weight === "agreed" ? "둘 이상이 함께 낸 문서입니다." : weight === "remarks" ? "한 사람의 말이지 정해진 정책이 아닙니다." : "한쪽만 낸 문서입니다."}`,
    copyLine,
    bundle.articles.length + bundle.analysis.length > 0
      ? en
        ? `Attached alongside: ${bundle.articles.length} press report(s) and ${bundle.analysis.length} research piece(s).`
        : `함께 붙은 자료: 보도 ${bundle.articles.length}건, 연구기관 분석 ${bundle.analysis.length}건.`
      : en
        ? "No press report or research piece is attached to it yet."
        : "이 문서에 붙은 보도나 연구기관 분석은 아직 없습니다.",
  ];

  const unknown = [
    rivalCount > 0
      ? en
        ? `The other side's document: ${rivalCount} found (listed below).`
        : `맞서는 쪽 문서: ${rivalCount}건 찾았습니다. 뒤에 붙였습니다.`
      : en
        ? "The other side's document: none found yet."
        : "맞서는 쪽 문서: 아직 못 찾았습니다.",
    bundle.articles.length > 0
      ? en
        ? `Independent reporting that checked this document: ${bundle.articles.length} item(s).`
        : `이 문서를 확인해 다룬 보도: ${bundle.articles.length}건.`
      : en
        ? "Independent reporting that checked this document: none yet."
        : "이 문서를 확인해 다룬 보도: 아직 없습니다.",
    originalSummary
      ? en
        ? "The summary below is the issuer's own wording, not yet translated."
        : "아래 요약은 발행처가 쓴 원문 그대로이며 아직 번역 전입니다."
      : summary
        ? en
          ? "The summary is the issuer's feed text, not the full document."
          : "요약은 발행처가 피드로 준 글입니다. 문서 전문이 아닙니다."
        : en
          ? "The feed carried no summary and we hold no saved text."
          : "발행처가 준 요약이 없고 보관한 본문도 없습니다.",
    en
      ? "Whether what the document says is true is not checked here. This screen records that it was said."
      : "문서가 한 말이 사실인지는 이 화면에서 확인하지 않습니다. '이렇게 말했다'까지만 기록합니다.",
  ];

  return sheetOf({
    key: anchorKey({ kind: "doc", id: doc.id }),
    kind: "doc",
    kicker: DEEP_KIND_LABEL.doc[lang],
    title: shown.title,
    meta: [issuer, kind, doc.publishedAt ? formatDay(doc.publishedAt, en) : en ? "date unknown" : "날짜 미상"].filter(Boolean),
    lead: summary || (en ? "The issuer gave no summary." : "발행처가 준 요약이 없습니다."),
    verdict: null,
    conclusion,
    conclusionNote: en
      ? "Built only from what the issuer published and what we collected. Nothing was added."
      : "발행처가 낸 글과 우리가 모은 자료만으로 적었습니다. 없는 내용은 더하지 않았습니다.",
    unknown,
    unknownNote: en
      ? "A document saying something is different from that thing being true."
      : "문서가 '이렇게 말했다'는 것과 그 말이 사실이라는 것은 다릅니다.",
    official,
    research: researchRows,
    researchNote: en
      ? "Research group pieces are that group's reading, not a verified record."
      : "연구기관 글은 확인된 사실이 아니라 그 기관의 해석입니다.",
  });
}

export type ResearchSheetArgs = {
  item: ResearchItem;
  /** 낱말이 실제로 겹치는 다른 기관 글 */
  siblings: readonly ResearchItem[];
  /** 최근 자동 수집 문서 후보 */
  docs: readonly PolledDoc[];
  en: boolean;
};

/** 연구기관 글 하나 — 이 글을 1차 문서와 나란히 놓고 읽는 보고서 */
export function buildResearchSheet({ item, siblings, docs, en }: ResearchSheetArgs): DeepReportSheet {
  const lang = en ? "en" : "ko";
  const fields = categoryLabels(item.categories, en);
  const official = officialForResearch(item, docs, 2).map((doc) =>
    officialEvidenceFrom(doc, en, en ? "Wording overlaps this piece" : "이 글과 낱말이 겹치는 정부 문서"),
  );
  const self = researchEvidenceFrom(item, en, en ? "The piece itself" : "이 보고서의 본문");
  const others = siblings
    .filter((s) => s.url !== item.url)
    .slice(0, 2)
    .map((s) => researchEvidenceFrom(s, en, en ? "Shares wording, different institute" : "낱말이 겹치는 다른 기관 글"));
  const pieceText = `${item.title} ${item.citations.map((c) => c.quote).join(" ")}`;
  const alliedRows = alliedNuclearDeepEvidence(
    pieceText,
    en,
    3,
    new Set([item.url, ...others.map((row) => row.url)].filter((url): url is string => Boolean(url))),
  );

  const conclusion = [
    en ? `Written by: ${item.source}` : `쓴 곳: ${item.source}`,
    fields.length > 0
      ? en
        ? `Field: ${fields.join(" · ")}`
        : `분야: ${fields.join(" · ")}`
      : en
        ? "Field: not classified (the wording did not clearly match one of the seven fields)"
        : "분야: 나누지 못함(낱말이 일곱 분야 중 하나에 뚜렷하게 걸리지 않았습니다)",
    item.citations.length > 0
      ? en
        ? `${item.citations.length} sentence(s) quoted word for word from the summary the institute published.`
        : `이 기관이 공개한 요약에서 문장 ${item.citations.length}개를 그대로 따왔습니다.`
      : en
        ? "No usable sentence was found in the summary the feed gave."
        : "피드가 준 요약에서 그대로 따올 만한 문장을 찾지 못했습니다.",
    official.length > 0
      ? en
        ? `${official.length} official document(s) share wording with this piece.`
        : `이 글과 낱말이 겹치는 정부 문서가 ${official.length}건 있습니다.`
      : en
        ? "No official document shares enough wording with this piece."
        : "이 글과 낱말이 겹치는 정부 문서는 아직 못 찾았습니다.",
  ];

  const unknown = [
    en
      ? "The conclusion here belongs to this institute, not to a verified record."
      : "이 글의 결론은 이 기관의 판단입니다. 확인된 기록이 아닙니다.",
    en
      ? "What the piece did not cite is as important as what it cited: check the sources at the end of the original."
      : "이 글이 인용하지 않은 자료도 인용한 자료만큼 중요합니다. 원문 끝의 출처를 직접 보세요.",
    en
      ? `Other institutes in the same field: ${others.length} listed below.`
      : `낱말이 겹치는 다른 기관 글: ${others.length}건은 뒤에 붙였습니다.`,
  ];

  return sheetOf({
    key: anchorKey({ kind: "research", id: item.url }),
    kind: "research",
    kicker: DEEP_KIND_LABEL.research[lang],
    title: item.title,
    meta: [item.source, formatDay(item.at, en), ...fields].filter(Boolean),
    lead: item.citations[0]?.quote ?? (en ? "The feed gave no quotable sentence." : "피드가 준 요약에서 따올 문장이 없습니다."),
    verdict: null,
    conclusion,
    conclusionNote: en
      ? "Quotes come only from the summary the institute itself published; the original page is not copied."
      : "인용은 이 기관이 스스로 공개한 요약에서만 따왔습니다. 원문 페이지를 긁어 오지 않습니다.",
    unknown,
    unknownNote: en
      ? "A research piece is an argument. It is not evidence that the argument is right."
      : "연구기관 글은 주장입니다. 그 주장이 맞다는 증거는 아닙니다.",
    official,
    research: [self, ...others, ...alliedRows],
    researchNote: en
      ? "Sibling pieces share wording; that is not a guarantee of the same story."
      : "함께 실린 글은 낱말이 겹칠 뿐 같은 사안이라는 보장은 없습니다.",
  });
}

/* ── 처음 보는 사람을 위한 낱말 풀이 ─────────────────────────── */

export type DeepGlossaryRow = { term: string; ko: string; en: string };

export const DEEP_REPORT_GLOSSARY: readonly DeepGlossaryRow[] = [
  {
    term: "1차 자료",
    ko: "사건을 겪은 당사자나 기관이 직접 남긴 기록. 남의 말을 옮긴 기사와 구분합니다.",
    en: "A record left by the party or body involved, not a report of what someone else said.",
  },
  {
    term: "관보",
    ko: "정부가 정한 일을 공식적으로 알리는 문서. 법이나 조치가 정해진 절차를 밟았다는 기록입니다.",
    en: "The official record in which a government publishes what it has decided.",
  },
  {
    term: "싱크탱크·연구기관",
    ko: "대학이나 민간이 세운 연구소. 자료를 모아 자기 판단으로 분석 글을 씁니다.",
    en: "A research institute attached to a university or funded privately that publishes its own analysis.",
  },
  {
    term: "현장 신호",
    ko: "위성 사진의 불꽃 자국, 전기가 끊긴 기록처럼 기계가 남긴 흔적. 사람의 말이 아니라 관측입니다.",
    en: "Traces machines record, such as fire marks in satellite images or power outages. Observation, not testimony.",
  },
  {
    term: "교차 확인",
    ko: "서로 다른 곳이 같은 내용을 말하는지 맞춰 보는 것. 한 곳만 말하면 아직 확인되지 않은 것으로 봅니다.",
    en: "Checking whether independent places say the same thing; one place alone is not treated as confirmed.",
  },
  {
    term: "자료 없음",
    ko: "없다는 뜻이 아니라, 지금 모은 자료에서는 찾지 못했다는 뜻입니다.",
    en: "Not 'it does not exist' but 'we have not found it in the material collected so far'.",
  },
];
