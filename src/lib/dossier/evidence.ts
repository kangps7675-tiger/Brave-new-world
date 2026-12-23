/**
 * 사건 파일 하단 「연관 근거」의 값 — 문서 보관함(관보·발표문·싱크탱크)과
 * 같은 사건을 다룬 보도를 한 줄 목록으로 펴고, 묶음을 1차 발표 → 주요 매체 → 싱크탱크 순으로 세운다.
 *
 * 원칙은 `lib/dossier/build`와 같다. 받아 둔 것만 싣고, 없는 묶음은 비운 채로 남겨
 * 화면이 "아직 없음"이라고 말하게 한다. 새 수집 경로를 여기서 만들지 않는다.
 *
 * 화면은 이 값을 `ParchmentDossier`의 문서 행 규격(DossierDocRow) 그대로 그린다.
 */

import type { DossierDocRow, DossierRow, DossierVault } from "@/lib/dossier/build";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import type { AnalysisMatch } from "@/lib/analysis/match";
import type { NonCoordSignalRow } from "@/lib/dossier/nonCoordEvidence";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { KIND_KO } from "@/lib/officialDocs/classify";
import { EVENT_FAMILY_LABELS } from "@/lib/officialDocs/relevance";
import type { DocKind } from "@/data/officialDocs";

export type EvidenceTier = "primary" | "press" | "research";

/** 화면에 세우는 순서 — 1차 발표가 먼저, 싱크탱크가 마지막 */
export const EVIDENCE_TIERS: readonly EvidenceTier[] = ["primary", "press", "research"];

export const EVIDENCE_TIER_LABEL: Record<EvidenceTier, { ko: string; en: string }> = {
  primary: {
    ko: "1차 발표 — 정부·군·국제기구",
    en: "Primary — government, military, international bodies",
  },
  press: { ko: "주요 매체", en: "Press" },
  research: { ko: "싱크탱크·연구", en: "Think tank · research" },
};

/** 한 묶음이 이만큼을 넘으면 화면이 「더 보기」로 나눈다 */
export const EVIDENCE_PAGE_SIZE = 10;

/** 문서 행 + 이 근거가 무엇을 뒷받침하는지 */
export type EvidenceRow = DossierDocRow & {
  /** 대조표에서 이 근거가 붙은 판단. 연결이 없으면 null (배경 자료) */
  supports: string | null;
};

export type EvidenceGroup = {
  tier: EvidenceTier;
  rows: EvidenceRow[];
  /** 「더 보기」를 접었을 때도 총계를 말할 수 있게 — rows.length와 같다 */
  total: number;
};

function stamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** 같은 문서를 두 번 싣지 않기 위한 열쇠 — 호스트·경로·질의만 남긴다(www·끝슬래시·대소문자 무시) */
function hrefKey(href: string | null | undefined): string {
  const raw = (href ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.host.replace(/^www\./i, "").toLowerCase()}${path}${url.search}`;
  } catch {
    return raw.replace(/\/+$/, "").toLowerCase();
  }
}

/** 날짜 문자열/시각을 정렬용 밀리초로. 못 읽으면 null(맨 뒤로) */
function timeOf(date: string | null | undefined): number | null {
  const raw = (date ?? "").trim();
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * 매체 이름이 주소 그대로 들어오는 피드가 있다(예: `https://houseofsaud.com/`).
 * 목록에서 주소를 매체처럼 읽히게 두지 않고 호스트만 남긴다.
 */
function outletName(source: string): string {
  const raw = source.trim();
  if (!/^https?:\/\//i.test(raw)) return raw;
  try {
    return new URL(raw).host.replace(/^www\./i, "");
  } catch {
    return raw;
  }
}

/**
 * 같은 사건 보도를 문서 행 모양으로 바꾼다.
 * 발표일시는 날짜만 있는 문서와 달리 시분까지 적는다 — 보도는 시각이 판단을 가르기 때문이다.
 */
function pressRow(article: RelatedArticle, en: boolean, supports: string | null): EvidenceRow {
  const partyOnly = article.tier === 3;
  const kind = partyOnly ? (en ? "Party media" : "당사자 매체") : en ? "Press" : "보도";
  const label = article.label?.trim();
  return {
    id: `press:${article.url}`,
    title: article.title,
    issuer: outletName(article.source),
    date: stamp(article.at),
    href: article.url,
    kindLabel: label ? `${kind} · ${label}` : kind,
    note: null,
    summaryExcerpt: null,
    supports,
  };
}

/**
 * 근거 묶음 세 개를 만든다.
 *
 *  - primary: 받아 둔 정부 문서(발표문·팩트시트·관보·PDF)와 기관 보고(해사기구 등)
 *  - press: 같은 사건을 다룬 보도 — 매체 등급(tier 3 = 당사자 매체)을 이름에 붙인다
 *  - research: 싱크탱크 보고서. 수집 경로가 아직 없어 늘 비어 있고, 화면이 그렇게 적는다
 *
 * 같은 주소는 한 번만 싣는다(1차 발표가 먼저 자리를 잡는다). 정렬은 발표일시 최신순,
 * 시각을 못 읽는 항목은 묶음 맨 뒤로 보낸다.
 */
/**
 * 자동 수집 공식 문서(`/api/official-docs`) 한 건 → 문서 행.
 * 제목·요약은 번역본이 있으면 그것을 쓰고, 없으면 원문 제목 그대로 둔다.
 */
function polledRow(match: PolledDocMatch, en: boolean, supports: string | null): EvidenceRow {
  const { doc, reasons } = match;
  const text = localizedDoc(doc, en);
  const kind = KIND_KO[doc.kind as DocKind] ?? doc.kind;
  const why = [
    ...reasons.places,
    ...reasons.families.map((id) => (en ? EVENT_FAMILY_LABELS[id].en : EVENT_FAMILY_LABELS[id].ko)),
    ...reasons.terms,
    ...(reasons.actor ? [en ? "the issuing side is named in the report" : "속보에 나온 당사국이 낸 문서"] : []),
  ].filter(Boolean);
  return {
    id: `polled:${doc.id}`,
    title: text.title,
    issuer: en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId),
    date: doc.publishedAt ?? "",
    href: doc.url,
    kindLabel: kind,
    note: why.length > 0 ? (en ? `Attached because: ${why.join(" · ")}` : `붙은 이유: ${why.join(" · ")}`) : null,
    summaryExcerpt: text.summary ? text.summary.slice(0, 240) : null,
    supports,
  };
}

/** 싱크탱크 분석 글 → 문서 행. 기관(발행처) · 발표일시 · 제목 · 원문 링크 */
function analysisRow(match: AnalysisMatch, en: boolean, supports: string | null): EvidenceRow {
  const item = match.item;
  const at = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
  return {
    id: `analysis:${item.url}`,
    title: item.title,
    issuer: item.source.org || item.source.name,
    date: stamp(Number.isFinite(at) ? at : null),
    href: item.url,
    kindLabel: en ? "Analysis" : "분석",
    note: item.author ? item.author : null,
    summaryExcerpt: item.summary ? item.summary.slice(0, 240) : null,
    supports,
  };
}

export function buildDossierEvidence(args: {
  vault: DossierVault;
  articles?: readonly RelatedArticle[];
  /** 대조표 행 — 근거가 어느 판단에 붙었는지 찾는 데만 쓴다 */
  rows?: readonly DossierRow[];
  /** 자동 수집 공식 문서 — 검수 전이라 붙은 이유를 함께 적는다 */
  polledDocs?: readonly PolledDocMatch[];
  /** 싱크탱크 분석 글 */
  analyses?: readonly AnalysisMatch[];
  /** 문맥에 맞을 때만 붙는 검증 원문 — 동맹국 핵 임계 감시 등 */
  extraResearch?: readonly EvidenceRow[];
  /** 좌표 없는 사건에 이미 받아 둔 1차 신호로 연결한 줄 — 판정은 바꾸지 않고 근거만 보인다 */
  primarySignals?: readonly NonCoordSignalRow[];
  en: boolean;
}): EvidenceGroup[] {
  const { vault, articles = [], rows = [], polledDocs = [], analyses = [], extraResearch = [], primarySignals = [], en } = args;

  const supportsFor = (href: string | null | undefined): string | null => {
    const key = hrefKey(href);
    if (!key) return null;
    for (const row of rows) {
      if (hrefKey(row.href) === key || hrefKey(row.pdfHref) === key) return row.claim;
    }
    return null;
  };

  const seen = new Set<string>();
  const take = (row: EvidenceRow): boolean => {
    const key = hrefKey(row.href);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  };

  const primary: EvidenceRow[] = [];
  for (const doc of [...vault.statements, ...vault.filings]) {
    const row: EvidenceRow = { ...doc, supports: supportsFor(doc.href) };
    if (take(row)) primary.push(row);
  }
  // 검수 전 자동 수집 문서도 1차 발표다 — 붙은 이유를 한 줄로 달아 둔다
  for (const match of polledDocs) {
    const row = polledRow(match, en, supportsFor(match.doc.url));
    if (take(row)) primary.push(row);
  }
  // 좌표 없는 사건도 이미 받아 둔 1차 신호(BGP·전력·중앙은행·공시 등)가 맞으면 근거에 올린다
  for (const signal of primarySignals) {
    const row: EvidenceRow = { ...signal, supports: signal.supports ?? supportsFor(signal.href) };
    if (take(row)) primary.push(row);
  }

  const press: EvidenceRow[] = [];
  for (const article of articles) {
    const row = pressRow(article, en, supportsFor(article.url));
    if (take(row)) press.push(row);
  }

  const research: EvidenceRow[] = [];
  for (const doc of vault.research) {
    const row: EvidenceRow = { ...doc, supports: supportsFor(doc.href) };
    if (take(row)) research.push(row);
  }
  for (const match of analyses) {
    const row = analysisRow(match, en, supportsFor(match.item.url));
    if (take(row)) research.push(row);
  }
  for (const extra of extraResearch) {
    const row: EvidenceRow = { ...extra, supports: extra.supports ?? supportsFor(extra.href) };
    if (take(row)) research.push(row);
  }

  const byNewest = (a: EvidenceRow, b: EvidenceRow): number => {
    const ta = timeOf(a.date);
    const tb = timeOf(b.date);
    if (ta === null && tb === null) return a.title.localeCompare(b.title);
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  };

  const groups: Record<EvidenceTier, EvidenceRow[]> = {
    primary: primary.sort(byNewest),
    press: press.sort(byNewest),
    research: research.sort(byNewest),
  };

  return EVIDENCE_TIERS.map((tier) => ({
    tier,
    rows: groups[tier],
    total: groups[tier].length,
  }));
}

/** 근거 총계 — 머리말의 숫자 */
export function countEvidence(groups: readonly EvidenceGroup[]): number {
  return groups.reduce((n, g) => n + g.rows.length, 0);
}
