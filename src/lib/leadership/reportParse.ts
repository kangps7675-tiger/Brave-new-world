import { crsProductUrl } from "./reportSources";

/** 받아 온 보고서 한 건. 제목·날짜·주소만 담는다 */
export type ReportRow = {
  id: string;
  sourceId: string;
  source: string;
  title: string;
  url: string;
  /** ISO 시각 */
  at: string;
  /** 연구기관 글은 분석·논평이 섞여 있어 공식 조사기관(CRS)과 구분해 표시한다. 없으면 공식 자료 */
  origin?: "think-tank";
};

/** ISO·RFC 날짜를 ISO로 바꾼다. 못 읽으면 빈 문자열 */
export function parseFeedDate(raw: string): string {
  const direct = Date.parse(raw);
  if (Number.isFinite(direct)) return new Date(direct).toISOString();
  return "";
}

type CrsListPayload = { CRSReports?: { id?: string; title?: string; updateDate?: string; publishDate?: string; contentType?: string }[] };

/** 의회도서관 CRS 목록 응답을 읽는다. 갱신일이 있으면 갱신일, 없으면 발행일을 쓴다 */
export function parseCrsList(payload: unknown, source: { id: string; label: string }): ReportRow[] {
  const list = (payload as CrsListPayload | null)?.CRSReports;
  if (!Array.isArray(list)) return [];
  const rows: ReportRow[] = [];
  for (const entry of list) {
    const reportId = entry.id?.trim();
    const title = entry.title?.trim();
    const at = parseFeedDate(entry.updateDate ?? entry.publishDate ?? "");
    if (!reportId || !title || !at) continue;
    rows.push({ id: `${source.id}-${reportId}`, sourceId: source.id, source: source.label, title, url: crsProductUrl(reportId), at });
  }
  return rows;
}

/** CRS 상세 응답에서 판별에 쓸 요약과 주제만 꺼낸다. 화면에는 싣지 않는다 */
export function parseCrsDetail(payload: unknown): { summary: string; topics: string[] } {
  const report = (payload as { CRSReport?: { summary?: unknown; topics?: unknown } } | null)?.CRSReport;
  const summary = typeof report?.summary === "string" ? report.summary.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
  const topics = Array.isArray(report?.topics)
    ? report.topics.map((row) => (typeof row === "string" ? row : (row as { topic?: unknown })?.topic)).filter((row): row is string => typeof row === "string")
    : [];
  return { summary, topics };
}
