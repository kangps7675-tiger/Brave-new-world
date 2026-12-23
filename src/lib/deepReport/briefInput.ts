/**
 * 심층 보고서 본문 요청 만들기 — 웹 사이드바와 모바일 화면이 같은 근거를 같은 모양으로 넘긴다.
 *
 * 두 화면 모두 이 함수가 만든 `WebBriefInput`을 `/api/deep-report/brief`에 보내고,
 * 돌아온 글을 `WEB_BRIEF_SECTIONS` 차례로 그린다. 입력을 한 곳에서 만들지 않으면
 * 같은 사안이라도 화면마다 근거 건수와 각주 번호가 어긋난다.
 *
 * 여기서는 새 사실을 만들지 않는다. 이미 세워 둔 보고서 한 장(`DeepReportSheet`)의
 * 근거를 요청 모양으로 옮기기만 한다.
 */

import { formatDay, type DeepEvidence, type DeepReportSheet } from "@/lib/mobileApp/deepReport";
import type { ClaimMatrix } from "@/lib/dossierClaims";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { WebBriefInput } from "@/lib/deepReport/webBrief";

function evidenceToSourceRow(ev: DeepEvidence) {
  return {
    org: ev.org,
    title: ev.title,
    date: ev.date ?? "",
    url: ev.url,
    quote: ev.quote,
    bodySeen: false,
    // 근거가 담고 있는 속 내용을 버리지 않고 그대로 넘긴다. 없으면 null이고, 서버는 제목만 확인했다고 밝힌다
    summary: (ev.summary ?? null) as string | null,
  };
}

export type BriefInputArgs = {
  sheet: DeepReportSheet;
  anchorKind: WebBriefInput["anchorKind"];
  en: boolean;
  /** 사건 보고서일 때만 있다 — 보도 목록과 교차 판정을 근거로 넘긴다 */
  verdict: FlashVerdictBundle | null;
  /** 사건 보고서일 때만 있다 — 비어 있는 칸과 확인할 점을 넘긴다 */
  matrix: ClaimMatrix | null;
};

/** 보고서 한 장 → `/api/deep-report/brief`에 보낼 입력 */
export function briefInputFromSheet({ sheet, anchorKind, en, verdict, matrix }: BriefInputArgs): WebBriefInput {
  const official = sheet.official.map((ev) => {
    const row = evidenceToSourceRow(ev);
    return { org: row.org, title: row.title, date: row.date, url: row.url, summary: row.summary };
  });
  const research = sheet.research.map(evidenceToSourceRow);
  const articles = (verdict?.articles ?? []).map((row) => ({
    org: row.source,
    title: row.title,
    date: formatDay(new Date(row.at).toISOString(), en),
    url: row.url,
    summary: row.summary ?? null,
  }));

  const conclusion = matrix?.conclusion;
  const counts = {
    checked: conclusion?.confirmedCount != null ? matrix!.rows.length : official.length + research.length,
    confirmed: conclusion?.confirmedCount ?? 0,
    likely: conclusion?.likelyCount ?? 0,
    noData: conclusion?.noDataCount ?? sheet.unknown.length,
    articles: articles.length,
    official: official.length,
    research: research.length,
  };

  const gaps = matrix
    ? matrix.rows.filter((row) => row.status === "no_data").map((row) => `${row.claim}. ${row.summary}`)
    : sheet.unknown;
  const checks = matrix ? matrix.nextChecks.map((row) => `${row.label} → ${row.target}`) : [];

  return {
    lang: en ? "en" : "ko",
    anchorKind,
    title: sheet.title,
    place: sheet.meta[0] ?? "",
    dateLabel: sheet.meta.slice(1).join(" · "),
    verdict: sheet.verdict ? { label: sheet.verdict.label, tone: sheet.verdict.tone, basis: sheet.verdict.basis } : null,
    counts,
    officialDocs: official,
    researchItems: research,
    articles,
    gaps,
    checks,
  };
}
