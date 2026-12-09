/**
 * 조직·인물 동향 보고서를 모으는 곳.
 *
 * 연구기관은 공개 RSS 목록에서 제목·날짜·링크만 받고, 미 의회조사국(CRS)은
 * 의회도서관 공식 API에서 보고서 번호·제목·날짜만 받는다. 본문은 가져오지 않는다.
 * 화면에는 원문 주소로 보내는 링크만 싣는다.
 */

export type ReportSource =
  | { id: string; label: string; kind: "rss"; url: string }
  | { id: string; label: string; kind: "congress-api" };

/** 인물 칸의 「전문가」 카드 id와 같다. 보고서는 이 id로 그 기관 카드에 묶인다 */
export const REPORT_SOURCES: readonly ReportSource[] = [
  { id: "rusi", label: "RUSI", kind: "rss", url: "https://www.rusi.org/rss/latest-publications.xml" },
  { id: "rusi", label: "RUSI", kind: "rss", url: "https://www.rusi.org/rss/latest-commentary.xml" },
  { id: "atlantic-council", label: "Atlantic Council", kind: "rss", url: "https://www.atlanticcouncil.org/feed/" },
  { id: "crisis-group", label: "Crisis Group", kind: "rss", url: "https://www.crisisgroup.org/rss" },
  { id: "jamestown", label: "Jamestown Foundation", kind: "rss", url: "https://jamestown.org/feed/" },
  { id: "war-on-the-rocks", label: "War on the Rocks", kind: "rss", url: "https://warontherocks.com/feed/" },
  { id: "crs", label: "Congressional Research Service", kind: "congress-api" },
];

export const CONGRESS_API_BASE = "https://api.congress.gov/v3/crsreport";

/**
 * 의회도서관 CRS 보고서 목록 주소. 열쇠(api_key)는 서버 환경 변수 `CONGRESS_API_KEY`에서만 넣고,
 * 이 함수는 열쇠 자리를 비워 둔 주소를 돌려준다(화면·로그에 열쇠가 나가지 않게).
 * 예: https://api.congress.gov/v3/crsreport?format=json&limit=250&fromDateTime=2026-11-10T00:00:00Z
 */
export function crsListUrl(fromIso: string, limit = 250): string {
  const url = new URL(CONGRESS_API_BASE);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("fromDateTime", `${fromIso.slice(0, 10)}T00:00:00Z`);
  return url.toString();
}

/** 보고서 번호로 만드는 원문 주소. 옛 crsreports.congress.gov 링크도 여기로 넘어간다 */
export function crsProductUrl(reportId: string): string {
  return `https://www.congress.gov/crs-product/${encodeURIComponent(reportId)}`;
}
