/**
 * 속보 카드 하나 → 「노트 보고서」 (연례 보고서 노트 형식의 정리).
 *
 * 순수 함수다. 외부 요청·번역 호출·모델 호출이 없다.
 * 이미 받아 둔 값(판정 번들 `flashVerdictFor` · 규칙 쟁점표 `buildRuleBasedClaimMatrix` ·
 * 연관 근거 묶음 `buildDossierEvidence`)만 노트 문장으로 옮긴다.
 *
 * 지키는 것
 *  - 없는 칸은 「없음」·「미확인」으로 적고 지어내지 않는다.
 *  - 이미 받아 둔 번역 필드(titleKo·bodyKo·detail)만 쓴다 — 새 번역을 만들지 않는다.
 *  - 투자 권유 표현(매수·매도·목표주가 등)을 쓰지 않는다.
 */
import type { StackItem } from "@/lib/incidentStack/build";
import { summarizeArticleBody } from "./articleDigest";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import { flashVerdictHint, flashVerdictLabel } from "@/lib/news/flashVerdict";
import { CLAIM_ROW_STATUS_LABEL, type ClaimMatrix, type ClaimMatrixRow } from "@/lib/dossierClaims";
import {
  EVIDENCE_TIER_LABEL,
  countEvidence,
  type EvidenceGroup,
  type EvidenceRow,
  type EvidenceTier,
} from "@/lib/dossier/evidence";

export type FlashNoteKind = "observation" | "claim" | "limit";

export const FLASH_NOTE_KIND_LABEL: Record<FlashNoteKind, { ko: string; en: string }> = {
  observation: { ko: "관측", en: "Observation" },
  claim: { ko: "주장", en: "Claim" },
  limit: { ko: "한계", en: "Limit" },
};

export type FlashNoteSource = {
  outlet: string;
  /** 표기용 시각 — 없으면 null */
  at: string | null;
  url: string | null;
};

export type FlashNoteEntry = {
  id: string;
  kind: FlashNoteKind;
  headline: string;
  summary: string;
  /** 출처 칩 — 주로 근거 줄에 붙는다 */
  source?: FlashNoteSource | null;
  /** 「30초 핵심만」에 남는 줄인가 */
  core?: boolean;
};

export type FlashNoteSectionId = "what" | "confirmed" | "unconfirmed" | "evidence" | "limits";

export type FlashNoteSection = {
  id: FlashNoteSectionId;
  title: string;
  entries: FlashNoteEntry[];
};

export type FlashNoteEvidenceRow = {
  id: string;
  title: string;
  outlet: string;
  at: string | null;
  url: string | null;
  kindLabel: string;
  note: string | null;
  supports: string | null;
};

export type FlashNoteEvidenceGroup = {
  tier: EvidenceTier;
  label: string;
  rows: FlashNoteEvidenceRow[];
  total: number;
};

export type FlashNote = {
  id: string;
  /** 규칙 정리만 — 모델이 쓴 문장은 없다 */
  generatedBy: "rule";
  verdict: FlashVerdict;
  verdictLabel: string;
  verdictHint: string;
  independentCount: number;
  title: string;
  titleEn: string;
  sourceLabel: string;
  at: number;
  sections: FlashNoteSection[];
  evidenceGroups: FlashNoteEvidenceGroup[];
  evidenceCount: number;
  /** 다음 확인 지점 — 받아 둔 자료 기준 */
  nextChecks: string[];
};

const SECTION_TITLE: Record<FlashNoteSectionId, { ko: string; en: string }> = {
  what: { ko: "무슨 일", en: "What happened" },
  confirmed: { ko: "확인된 것", en: "Confirmed" },
  unconfirmed: { ko: "아직 확인되지 않은 것", en: "Not yet confirmed" },
  evidence: { ko: "관련 근거", en: "Related evidence" },
  limits: { ko: "한계", en: "Limits" },
};

const MAX_SUMMARY_CHARS = 420;
const MAX_EVIDENCE_ENTRIES = 12;

/** 주소를 걷어 내고 공백을 정리한다. 빈 문자열이면 빈 문자열 */
export function cleanNoteText(raw: string | null | undefined): string {
  return (raw ?? "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/** 이미 받아 둔 번역 필드만으로 본문 발췌를 고른다 */
function flashNoteRawBody(item: StackItem, en: boolean): string {
  const ev = item.liveua;
  const raw = en
    ? ev?.body || item.detailEn || (item.source === "rss" ? "" : item.detail) || ""
    : item.detail || ev?.bodyKo || ev?.body || "";
  return cleanNoteText(raw);
}

export function flashNoteBody(item: StackItem, en: boolean): string {
  return clip(flashNoteRawBody(item, en), MAX_SUMMARY_CHARS);
}

function rowIsEmpty(row: ClaimMatrixRow): boolean {
  return !cleanNoteText(row.summary);
}

function evidenceRow(row: EvidenceRow): FlashNoteEvidenceRow {
  return {
    id: row.id,
    title: row.title,
    outlet: row.issuer,
    at: row.date || null,
    url: row.href || null,
    kindLabel: row.kindLabel,
    note: row.note,
    supports: row.supports ?? null,
  };
}

function buildEvidenceGroups(evidence: readonly EvidenceGroup[], en: boolean): FlashNoteEvidenceGroup[] {
  return evidence.map((group) => ({
    tier: group.tier,
    label: en ? EVIDENCE_TIER_LABEL[group.tier].en : EVIDENCE_TIER_LABEL[group.tier].ko,
    rows: group.rows.map(evidenceRow),
    total: group.total,
  }));
}

/**
 * 노트 보고서를 만든다 — 받아 둔 판정·쟁점표·근거만 문단으로 옮긴다.
 * 근거가 비면 그 칸에 「없음」·「미확인」을 그대로 적는다.
 */
export function buildFlashNote(args: {
  item: StackItem;
  verdict: FlashVerdictBundle;
  claim: ClaimMatrix;
  evidence: readonly EvidenceGroup[];
  en: boolean;
}): FlashNote {
  const { item, verdict, claim, evidence, en } = args;
  const lang: "ko" | "en" = en ? "en" : "ko";
  const verdictCode = verdict.info.verdict;
  const verdictLabel = flashVerdictLabel(verdictCode, lang);
  const verdictHint = flashVerdictHint(verdictCode, lang);

  const title = cleanNoteText(en ? item.titleEn ?? item.title : item.title) || cleanNoteText(item.titleEn ?? item.title);
  const titleEn = cleanNoteText(item.titleEn ?? "");
  const sourceLabel = cleanNoteText(item.sourceLabel ?? "") || (en ? "Source unknown" : "출처 미확인");
  const body = flashNoteBody(item, en);
  const sources = verdict.info.sources.filter(Boolean).slice(0, 4);
  const independentCount = verdict.info.independentCount;

  /* ── 무슨 일 ── */
  const what: FlashNoteEntry[] = [
    {
      id: "what-headline",
      kind: "observation",
      core: true,
      headline: title || (en ? "No headline" : "제목 없음"),
      summary: body || (en ? "No article body was collected — headline and source only." : "수집된 본문이 없어 제목·출처만으로 정리했습니다."),
    },
  ];
  // 본문 줄 요약(규칙) — 점수로 고른 요점 최대 5문장(역할 표시·수치 형광펜), 따옴표 발언은 15낱말 이하 주장으로 싣는다
  const digest = summarizeArticleBody(flashNoteRawBody(item, en));
  // 첫 요점은 제목 줄이 받고(본문 덩어리를 대신한다), 나머지만 줄로 더한다
  if (digest.points.length > 0) what[0]!.summary = digest.points[0]!;
  const ROLE_LABEL = {
    lead: { ko: "핵심 사건", en: "Key event" },
    figure: { ko: "수치·규모", en: "Figures" },
    statement: { ko: "발표·입장", en: "Statements" },
    detail: { ko: "세부", en: "Detail" },
  } as const;
  digest.points.slice(1).forEach((point, i) => {
    const role = digest.roles[i + 1] ?? "detail";
    what.push({
      id: `what-point-${i + 2}`,
      kind: role === "statement" ? "claim" : "observation",
      headline: en ? ROLE_LABEL[role].en : ROLE_LABEL[role].ko,
      summary: point,
    });
  });
  digest.quotes.forEach((quote, i) => {
    what.push({
      id: `what-quote-${i + 1}`,
      kind: "claim",
      headline: en ? "Quoted statement" : "기사 속 발언",
      summary: `“${quote}”`,
    });
  });
  if (titleEn && titleEn !== title) {
    what.push({
      id: "what-title-en",
      kind: "observation",
      headline: en ? "Original headline" : "원문 제목",
      summary: titleEn,
    });
  }
  const targetClaim = cleanNoteText(claim.targetClaim.claim);
  if (targetClaim) {
    what.push({
      id: "what-claim",
      kind: "claim",
      headline: en ? "Claim under check" : "검증 대상 주장",
      summary: targetClaim,
      core: true,
    });
  }

  /* ── 확인된 것 ── */
  const confirmed: FlashNoteEntry[] = [];
  if (verdictCode === "confirmed") {
    confirmed.push({
      id: "confirmed-verdict",
      kind: "observation",
      core: true,
      headline: `${en ? "Verdict" : "판정"}: ${verdictLabel}`,
      summary: `${verdictHint}${sources.length > 0 ? ` (${sources.join(" · ")})` : ""}`,
    });
  }
  for (const row of claim.rows) {
    if (row.status !== "confirmed" || rowIsEmpty(row)) continue;
    confirmed.push({
      id: `confirmed-${row.n}`,
      kind: "observation",
      core: confirmed.length === 0,
      headline: row.claim,
      summary: row.summary,
    });
  }
  if (confirmed.length === 0) {
    confirmed.push({
      id: "confirmed-empty",
      kind: "limit",
      core: true,
      headline: en ? "Nothing confirmed — unconfirmed" : "확인된 것 없음 — 미확인",
      summary: en
        ? "On the material we hold, there is no first-hand official record and no independent cross-report."
        : "받아 둔 자료 기준으로 1차 공식 기록도, 독립 매체 교차 보도도 아직 없습니다.",
    });
  }

  /* ── 아직 확인되지 않은 것 ── */
  const unconfirmed: FlashNoteEntry[] = [];
  for (const row of claim.rows) {
    if (row.status === "confirmed") continue;
    const statusLabel = CLAIM_ROW_STATUS_LABEL[row.status][lang];
    unconfirmed.push({
      id: `unconfirmed-${row.n}`,
      kind: "claim",
      headline: `${statusLabel} · ${row.claim}`,
      summary: rowIsEmpty(row) ? (en ? "No data yet — unconfirmed." : "아직 자료 없음 — 미확인.") : row.summary,
    });
  }
  if (unconfirmed.length === 0) {
    unconfirmed.push({
      id: "unconfirmed-empty",
      kind: "observation",
      headline: en ? "Nothing further left unconfirmed" : "추가로 확인되지 않은 항목 없음",
      summary: en
        ? "Still only within the material we hold. Nothing beyond the source was added."
        : "다만 받아 둔 자료 범위 안에서의 판단입니다. 원문에 없는 내용은 더하지 않았습니다.",
    });
  }

  /* ── 관련 근거 ── */
  const evidenceGroups = buildEvidenceGroups(evidence, en);
  const evidenceEntries: FlashNoteEntry[] = [];
  for (const group of evidenceGroups) {
    for (const row of group.rows) {
      if (evidenceEntries.length >= MAX_EVIDENCE_ENTRIES) break;
      evidenceEntries.push({
        id: `evidence-${row.id}`,
        kind: "observation",
        headline: row.title,
        summary: [row.outlet, row.at, row.kindLabel, row.note].filter(Boolean).join(" · "),
        source: { outlet: row.outlet, at: row.at, url: row.url },
      });
    }
  }
  const evidenceCount = countEvidence(evidence);
  if (evidenceEntries.length === 0) {
    evidenceEntries.push({
      id: "evidence-empty",
      kind: "limit",
      headline: en ? "No related evidence — unconfirmed" : "관련 근거 없음 — 미확인",
      summary: en
        ? "No first-hand document and no report on the same event has been collected yet."
        : "받아 둔 1차 문서·같은 사건을 다룬 보도가 아직 없습니다.",
    });
  }

  /* ── 한계 ── */
  const limits: FlashNoteEntry[] = [
    {
      id: "limits-verdict",
      kind: "limit",
      core: true,
      headline: `${en ? "Verdict basis" : "판정 기준"}: ${verdictLabel}`,
      summary: `${verdictHint}${independentCount > 0 ? (en ? ` Independent outlets: ${independentCount}.` : ` 독립 매체 ${independentCount}곳.`) : ""}`,
    },
    {
      id: "limits-rule",
      kind: "limit",
      core: true,
      headline: en ? "How this note was made" : "정리 방식",
      summary: en
        ? "Filled by rule from the material already held and its stored translations only. No new translation or AI request was made, and nothing outside the source was added."
        : "받아 둔 자료와 이미 받아 둔 번역문만 규칙으로 정리했습니다. 새 번역·AI 호출 없이 원문에 없는 해석을 넣지 않았습니다.",
    },
  ];
  if (verdict.docCount === 0) {
    limits.push({
      id: "limits-docs",
      kind: "limit",
      headline: en ? "No first-hand official document" : "공식 1차 문서 없음",
      summary: en
        ? "No matching government or military primary document is held yet — unconfirmed."
        : "맞는 정부·군 1차 문서가 아직 없습니다 — 미확인.",
    });
  }
  if (!body) {
    limits.push({
      id: "limits-body",
      kind: "limit",
      headline: en ? "No body collected" : "본문 미수집",
      summary: en
        ? "The article body was not stored, so this note leans on headline and source only."
        : "원문 본문을 받아 두지 않아 제목·출처 중심으로 정리했습니다.",
    });
  }
  const nextChecks = claim.nextChecks.map((c) => cleanNoteText(`${c.label}: ${c.statusText}`)).filter(Boolean);
  limits.push({
    id: "limits-copyright",
    kind: "limit",
    headline: en ? "Quotation" : "인용",
    summary: en
      ? "Only short excerpts are quoted. Copyright stays with the original publisher."
      : "인용은 짧은 발췌분만 썼고 저작권은 원 발행처에 있습니다.",
  });

  const sections: FlashNoteSection[] = [
    { id: "what", title: SECTION_TITLE.what[lang], entries: what },
    { id: "confirmed", title: SECTION_TITLE.confirmed[lang], entries: confirmed },
    { id: "unconfirmed", title: SECTION_TITLE.unconfirmed[lang], entries: unconfirmed },
    { id: "evidence", title: SECTION_TITLE.evidence[lang], entries: evidenceEntries },
    { id: "limits", title: SECTION_TITLE.limits[lang], entries: limits },
  ];

  return {
    id: item.id,
    generatedBy: "rule",
    verdict: verdictCode,
    verdictLabel,
    verdictHint,
    independentCount,
    title,
    titleEn,
    sourceLabel,
    at: item.at,
    sections,
    evidenceGroups,
    evidenceCount,
    nextChecks,
  };
}

/** 「30초 핵심만」 화면 — core 표시가 붙은 줄만 남긴다. 비면 원래대로 */
export function coreNoteSections(note: FlashNote): FlashNoteSection[] {
  const out = note.sections
    .map((section) => ({ ...section, entries: section.entries.filter((e) => e.core) }))
    .filter((section) => section.entries.length > 0);
  return out.length > 0 ? out : note.sections;
}
