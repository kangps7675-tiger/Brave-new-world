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
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return match ? decode(match[1]!) : "";
}

/** RFC 822 날짜, 그리고 Crisis Group처럼 "Monday, December 7, 2026 - 13:59"로 쓰는 날짜를 읽는다. 못 읽으면 빈 문자열 */
export function parseFeedDate(raw: string): string {
  const direct = Date.parse(raw);
  if (Number.isFinite(direct)) return new Date(direct).toISOString();
  const match = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})(?:\s*-\s*(\d{1,2}):(\d{2}))?/.exec(raw);
  if (!match) return "";
  const month = MONTHS.indexOf(match[1]!.toLowerCase());
  if (month < 0) return "";
  const time = Date.UTC(Number(match[3]), month, Number(match[2]), Number(match[4] ?? 0), Number(match[5] ?? 0));
  return Number.isFinite(time) ? new Date(time).toISOString() : "";
}

/** RSS 2.0의 item을 읽는다. 제목·링크·날짜 중 하나라도 없으면 건너뛴다 */
export function parseRss(xml: string, source: { id: string; label: string }): ReportRow[] {
  const rows: ReportRow[] = [];
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const block of items) {
    const title = tag(block, "title");
    const url = tag(block, "link");
    const at = parseFeedDate(tag(block, "pubDate"));
    if (!title || !/^https?:\/\//.test(url) || !at) continue;
    // 영어가 아닌 번역판(/es/, /uk/ 같은 언어 길)은 같은 글이 겹쳐 들어오므로 뺀다
    if (/^https?:\/\/[^/]+\/[a-z]{2}\//.test(url)) continue;
    rows.push({ id: `${source.id}-${url}`, sourceId: source.id, source: source.label, title, url, at });
  }
  return rows;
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
