/**
 * 양피지 사건 파일(ParchmentDossier)의 값 — 화면에서 계산하지 않고 여기서 만든다.
 *
 * 원칙: 없는 것을 만들지 않는다. 문서·시각·제목은 우리가 실제로 받아 둔 값만 쓰고,
 * 받아 두지 않은 칸은 `null`로 남겨 화면이 "아직 없음"이라고 말하게 한다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import { chinaBriefingLine } from "@/lib/chinaOsintWatch";
import { stackSourceName } from "@/lib/incidentStack/build";
import type { CheckSlot } from "@/lib/crossCheck/incidentSlots";
import {
  claim,
  dossierStatus,
  DOSSIER_STATUS_LABEL,
  note,
  outletOf,
  sourceTypeLabel,
  type DossierStatus,
} from "@/lib/crossCheck/slotCopy";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import { issuerById, type DocKind, type OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedReport } from "@/lib/crossCheck/relatedReports";
import { gazetteLinkLabel, gazetteLinkNote, normalizeGazetteUrl } from "@/lib/gazetteUrl";

const PREVIEW_EXCERPT_MAX = 220;

function clip(text: string | null | undefined, max = PREVIEW_EXCERPT_MAX): string | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length <= max ? t : `${t.slice(0, max - 1).trim()}…`;
}

/** 원문을 열기 전에 보는 카드. 우리가 모르는 칸은 비워 두고 화면이 그렇다고 적는다. */
export type DossierPreview = {
  outlet: string;
  title: string | null;
  at: number | null;
  excerpt: string | null;
};

export type DossierRow = {
  id: string;
  /** 01, 02 … — 카드의 행 번호 */
  n: string;
  claim: string;
  sourceType: string;
  status: DossierStatus;
  statusLabel: string;
  result: CheckSlot["result"];
  note: string;
  href: string | null;
  hrefLabel: string;
  /** 같은 문서의 관보 PDF — 링크가 정식 문서 화면일 때 함께 건다 */
  pdfHref: string | null;
  preview: DossierPreview;
  /** 받아 둔 원문 앞부분. 없으면 null */
  body: string | null;
  looked: boolean;
};

export type DossierCounts = Record<DossierStatus, number> & { total: number };

export function dossierCounts(rows: readonly DossierRow[]): DossierCounts {
  const out: DossierCounts = { confirmed: 0, likely: 0, nodata: 0, conflict: 0, total: rows.length };
  for (const row of rows) out[row.status] += 1;
  return out;
}

/**
 * 대조 칸이 없는 속보(거시 RSS)에서도 표를 비우지 않는다 — 이 문장이 실린 곳 한 줄은 남긴다.
 * 새 판정을 만들지 않고, 대조 칸의 보도 칸과 같은 말을 쓴다.
 */
function fallbackReportSlot(item: StackItem): CheckSlot | null {
  const raw = item.liveua?.sourceUrl || item.url;
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  let host: string = item.source;
  let kind: CheckSlot["kind"] = "web";
  try {
    const url = new URL(raw);
    host = url.host.replace(/^www\./, "");
    kind = url.pathname.toLowerCase().endsWith(".pdf") ? "pdf" : "web";
  } catch {
    return null;
  }
  return {
    id: "report",
    place: "front",
    result: "thin",
    sourceName: host,
    href: raw,
    kind,
    vesselName: null,
    body: null,
    partial: false,
    observedName: null,
    distanceKm: null,
    nearby: false,
    sensor: null,
    looked: false,
  };
}

export function buildDossierRows(args: {
  item: StackItem;
  slots: readonly CheckSlot[];
  /** 같은 사건을 다룬 기사 — 원문 주소가 같으면 실제 제목·시각·요약을 미리보기에 쓴다 */
  articles?: readonly RelatedArticle[];
  en: boolean;
}): DossierRow[] {
  const { item, slots, articles = [], en } = args;
  const fallback = slots.length === 0 ? fallbackReportSlot(item) : null;
  const shown = slots.length === 0 ? (fallback ? [fallback] : []) : slots;
  return shown.map((slot, i) => {
    const status = dossierStatus(slot.result);
    const article = slot.href ? articles.find((a) => a.url === slot.href) : undefined;
    // 관보 원문 파일이면 정식 문서 화면으로 올리고, 올릴 수 없으면 "아카이브"라고 부른다
    const link = slot.href ? linkFields(slot.href, en) : null;
    return {
      id: slot.id,
      n: String(i + 1).padStart(2, "0"),
      claim: claim(slot, item, en),
      sourceType: sourceTypeLabel(slot, en),
      status,
      statusLabel: en ? DOSSIER_STATUS_LABEL[status].en : DOSSIER_STATUS_LABEL[status].ko,
      result: slot.result,
      note: note(slot, en),
      href: link?.href ?? null,
      hrefLabel:
        link?.linkLabel ??
        (slot.kind === "pdf" ? (en ? "Open PDF ↗" : "PDF 열기 ↗") : en ? "Open original ↗" : "원문 열기 ↗"),
      pdfHref: link?.pdfHref ?? null,
      preview: {
        outlet: article?.source ?? outletOf(slot),
        title: article?.title ?? null,
        at: article?.at ?? null,
        excerpt: clip(article?.summary) ?? clip(slot.body),
      },
      body: clip(slot.body, 900),
      looked: slot.looked,
    };
  });
}

/* ── 원문 보관함(아래 탭) ─────────────────────────────────────────── */

export const DOC_KIND_LABEL: Record<DocKind, { ko: string; en: string }> = {
  factsheet: { ko: "팩트시트", en: "Factsheet" },
  "joint-statement": { ko: "공동성명", en: "Joint statement" },
  readout: { ko: "회담 요약", en: "Readout" },
  statement: { ko: "성명", en: "Statement" },
  "press-release": { ko: "보도자료", en: "Press release" },
  remarks: { ko: "발언", en: "Remarks" },
  treaty: { ko: "조약·합의문", en: "Treaty" },
  report: { ko: "보고서", en: "Report" },
  briefing: { ko: "조사 브리핑", en: "Briefing" },
};

/** 정부 발표문으로 보는 종류 — `정부 관보·PDF` 탭에서 뺀다(중복 방지) */
const STATEMENT_KINDS: ReadonlySet<DocKind> = new Set<DocKind>([
  "factsheet",
  "joint-statement",
  "readout",
  "statement",
  "remarks",
  "treaty",
]);

export type DossierDocRow = {
  id: string;
  title: string;
  issuer: string;
  /** YYYY-MM-DD (문서에 적힌 날짜) */
  date: string;
  href: string;
  kindLabel: string;
  note: string | null;
  /** 관보 문서가 준 초록(SUMMARY) — 카드 안 외부 링크 위에 그대로 놓는다. 없으면 null */
  summaryExcerpt?: string | null;
  /** 링크 이름을 원문 형식에 맞춰 바꿔야 할 때(관보 원문·텍스트 아카이브 등) */
  linkLabel?: string | null;
  /** 링크 아래 한 줄 — 서식이 없는 이유, 왜 다른 주소인지 */
  linkNote?: string | null;
  /** 같은 문서의 관보 PDF — 링크가 문서 화면일 때 함께 건다 */
  pdfHref?: string | null;
};

export function issuerNames(doc: OfficialDocMeta, en: boolean): string {
  const names = doc.issuerIds.map((id) => {
    const row = issuerById(id);
    return row ? (en ? row.nameEn : row.nameKo) : id.toUpperCase();
  });
  return names.slice(0, 3).join(" · ") + (names.length > 3 ? ` +${names.length - 3}` : "");
}

function docRow(doc: OfficialDocMeta, en: boolean, note: string | null): DossierDocRow {
  const link = linkFields(doc.sourceUrl, en);
  return {
    id: doc.id,
    title: doc.title,
    issuer: issuerNames(doc, en),
    date: doc.publishedAt,
    kindLabel: en ? DOC_KIND_LABEL[doc.kind].en : DOC_KIND_LABEL[doc.kind].ko,
    note,
    ...link,
    summaryExcerpt: doc.summary ? clip(doc.summary, 240) : null,
  };
}

/**
 * 원문 주소를 화면에 걸 수 있는 형태로 바꾼다.
 * 관보·정부 원문(.txt·.htm)이면 정식 문서 화면으로 올리고,
 * 올릴 수 없는 텍스트 원문은 "아카이브"로 부르게 한다. 그 밖의 주소는 그대로 둔다.
 */
function linkFields(
  href: string,
  en: boolean,
): { href: string; linkLabel: string | null; linkNote: string | null; pdfHref: string | null } {
  const gazette = normalizeGazetteUrl(href);
  if (!gazette) return { href, linkLabel: null, linkNote: null, pdfHref: null };
  return {
    href: gazette.href,
    linkLabel: gazetteLinkLabel(gazette, en),
    linkNote: gazetteLinkNote(gazette, en),
    pdfHref: gazette.pdfUrl && gazette.pdfUrl !== gazette.href ? gazette.pdfUrl : null,
  };
}

export type DossierSequenceEntry = {
  /** null이면 시각을 모르는 항목(맨 뒤) */
  at: number | null;
  label: string;
  source: string;
  kind: "flash" | "report" | "doc";
};

export type DossierVault = {
  /** 정부 관보·PDF — 실제로 받아 둔 PDF·보도자료 */
  filings: DossierDocRow[];
  /** 공식 발표·팩트시트 */
  statements: DossierDocRow[];
  /** 싱크탱크 보고서 — 수집 경로가 아직 없다. 항상 비어 있고 화면이 그렇게 적는다. */
  research: DossierDocRow[];
  sequence: DossierSequenceEntry[];
  nextChecks: string[];
};

/**
 * 원문 보관함 네 탭.
 *  - filings: 대조 칸이 PDF 원문을 가리키거나, 같은 사건에서 열 보고가 있을 때
 *  - statements: 받아 둔 정부 문서 중 발표문 계열
 *  - research: 싱크탱크 수집 경로가 없어 늘 빈 배열(가짜 문서를 만들지 않는다)
 */
export function buildDossierVault(args: {
  item: StackItem;
  slots: readonly CheckSlot[];
  rows: readonly DossierRow[];
  docs?: readonly OfficialDocMeta[];
  reports?: readonly RelatedReport[];
  articles?: readonly RelatedArticle[];
  en: boolean;
}): DossierVault {
  const { item, slots, docs = [], reports = [], articles = [], en } = args;

  const filings: DossierDocRow[] = [];
  for (const slot of slots) {
    if (!slot.href || slot.kind !== "pdf") continue;
    filings.push({
      id: `pdf:${slot.id}`,
      title: slot.id === "report" ? item.title : en ? "PDF referenced by this check" : "대조 칸이 가리킨 PDF",
      issuer: outletOf(slot),
      date: "",
      kindLabel: en ? "PDF" : "PDF",
      note: en ? "Linked from this check's original." : "이 대조 칸의 원문에서 연결됩니다.",
      ...linkFields(slot.href, en),
      summaryExcerpt: clip(slot.body, 240),
    });
  }
  for (const report of reports) {
    filings.push({
      id: `report:${report.id}`,
      title: report.matched ? (en ? "Incident note (PDF)" : "이 사건을 다룬 보고(PDF)") : report.sourceName,
      issuer: report.sourceName,
      date: "",
      kindLabel: report.kind === "pdf" ? "PDF" : en ? "Web" : "웹",
      note: en ? report.noteEn : report.noteKo,
      ...linkFields(report.href, en),
    });
  }
  for (const doc of docs) {
    if (STATEMENT_KINDS.has(doc.kind)) continue;
    filings.push(docRow(doc, en, null));
  }

  const statements = docs.filter((doc) => STATEMENT_KINDS.has(doc.kind)).map((doc) => docRow(doc, en, null));

  const sequence: DossierSequenceEntry[] = [
    {
      at: Number.isFinite(item.at) ? item.at : null,
      label: item.title,
      source: stackSourceName(item),
      kind: "flash",
    },
    ...articles.map((a) => ({ at: a.at, label: a.title, source: a.source, kind: "report" as const })),
    ...docs.map((d) => ({
      at: Number.isFinite(Date.parse(d.publishedAt)) ? Date.parse(d.publishedAt) : null,
      label: d.title,
      source: issuerNames(d, en),
      kind: "doc" as const,
    })),
  ];
  sequence.sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER));
  // 사건 순서의 자리 — 속보와 공식 발표는 기사를 넓혀도 빠지지 않게 먼저 넣고, 기사로 남는 자리를 채웁니다
  const SEQUENCE_MAX = 10;
  const anchors = sequence.filter((e) => e.kind !== "report");
  const reportsInOrder = sequence.filter((e) => e.kind === "report");
  const sequenceShown = [...anchors, ...reportsInOrder]
    .slice(0, SEQUENCE_MAX)
    .sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER));

  const checks = nextChecks(slots, en);
  // 대중국 OSINT 맥락 — 사건 좌표·제목이 중국 거점 반경에 들 때만 다음 확인 지점에 한 줄로 붙인다.
  // 거점 맥락은 "가능성"이며 직접 인과는 미확인이다(문구에 함께 적힌다).
  const chinaLine = chinaBriefingLine({
    lat: item.lat,
    lng: item.lng,
    text: `${item.title} ${item.detail ?? ""}`,
    lang: en ? "en" : "ko",
  });
  if (chinaLine && checks.length < 5) checks.push(chinaLine);

  return { filings, statements, research: [], sequence: sequenceShown, nextChecks: checks };
}

/**
 * 다음 확인 지점 — 우리 데이터에서 "무엇이 비어 있는지"만 말한다.
 * 예측이나 없는 일정을 만들지 않는다.
 */
export function nextChecks(slots: readonly CheckSlot[], en: boolean): string[] {
  const out: string[] = [];
  const push = (line: string) => {
    if (!out.includes(line)) out.push(line);
  };
  for (const slot of slots) {
    const type = sourceTypeLabel(slot, en);
    if (slot.id === "witness" && !slot.looked) {
      push(en ? `Not compared yet · ${type}` : `아직 대조 안 함 · ${type}`);
      continue;
    }
    if (slot.result === "silent" && slot.looked) {
      push(en ? `Looked and found no record · ${type}` : `뒤졌고 기록 없음 · ${type}`);
      continue;
    }
    if (slot.result === "thin") {
      push(en ? "One original only. Waiting on another outlet." : "원문 1곳뿐. 다른 매체 보도를 기다립니다.");
      continue;
    }
    if (slot.result === "conflict") {
      push(en ? "Values disagree. Check which original is right." : "값이 어긋납니다. 어느 원문이 맞는지 다시 확인합니다.");
      continue;
    }
    if (slot.id === "report" && !slot.body) {
      push(en ? "Original text not stored. Open the link." : "원문 전문을 받아 두지 않았습니다. 링크에서 확인하세요.");
    }
  }
  if (out.length === 0) {
    push(en ? "Nothing left to check with what we hold." : "받아 둔 자료로는 더 확인할 지점이 없습니다.");
  }
  return out.slice(0, 4);
}

/** 머리말의 좌표 — 소수 둘째 자리까지, 방향은 N/S·E/W */
export function coordLabel(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lng).toFixed(2)}°${ew}`;
}
