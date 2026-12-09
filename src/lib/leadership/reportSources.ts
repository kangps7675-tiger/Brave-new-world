/**
 * 조직·인물 동향 보고서를 모으는 곳: 미 의회조사국(CRS) 하나.
 *
 * 속도보다 정확도를 택했다. 의회가 쓰는 공식 조사기관의 보고서만 근거로 삼고,
 * 연구기관 논평·블로그는 쓰지 않는다. 의회도서관 공식 API에서 보고서 번호·제목·날짜·요약·주제를 받아
 * 판별에만 쓰고, 화면에는 제목·날짜·원문 링크만 싣는다. 본문은 가져오지 않는다.
 */

/** 인물 칸의 「기관」 카드 id. 보고서는 이 id로 묶인다 */
export const CRS_SOURCE = { id: "crs", label: "Congressional Research Service" } as const;

export const CONGRESS_API_BASE = "https://api.congress.gov/v3/crsreport";

/**
 * 의회도서관 CRS 보고서 목록 주소. 열쇠(api_key)는 서버 환경 변수 `CONGRESS_API_KEY`에서만 넣고,
 * 이 함수는 열쇠 자리를 비워 둔 주소를 돌려준다(화면·로그에 열쇠가 나가지 않게).
 * 예: https://api.congress.gov/v3/crsreport?format=json&limit=250&fromDateTime=2026-11-10T00:00:00Z
 */
export function crsListUrl(fromIso: string, limit = 250, offset = 0): string {
  const url = new URL(CONGRESS_API_BASE);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(limit));
  if (offset > 0) url.searchParams.set("offset", String(offset));
  url.searchParams.set("fromDateTime", `${fromIso.slice(0, 10)}T00:00:00Z`);
  return url.toString();
}

/** 보고서 한 건의 상세 주소(요약·주제가 들어 있다). 열쇠 자리는 비워 둔다 */
export function crsDetailUrl(reportId: string): string {
  const url = new URL(`${CONGRESS_API_BASE}/${encodeURIComponent(reportId)}`);
  url.searchParams.set("format", "json");
  return url.toString();
}

/** 보고서 번호로 만드는 원문 주소. 옛 crsreports.congress.gov 링크도 여기로 넘어간다 */
export function crsProductUrl(reportId: string): string {
  return `https://www.congress.gov/crs-product/${encodeURIComponent(reportId)}`;
}
