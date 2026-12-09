/**
 * 심층 보고서의 인용 근거로 쓰는 연구기관 RSS 목록.
 *
 * 여기 있는 피드는 2026-12-09에 직접 열어 보고 RSS 2.0 형식이며 제목·날짜·링크·요약이 있는 것만 넣었다.
 * 열어 보지 못한 곳(CFR·Stimson·CNAS 등)과 RSS가 아닌 곳(Arms Control Association는 언론 인용 목록 페이지)은 넣지 않았다.
 * 피드를 더할 때도 같은 기준으로 직접 확인한 것만 넣는다. 확인하지 않은 주소를 목록에 두지 않는다.
 *
 * 인용은 피드가 직접 준 요약 문장에서만 따온다(quotes.ts). 원문 페이지를 긁어 오지 않는다.
 */
export type DeepReportFeed = {
  id: string;
  label: string;
  url: string;
  /** 직접 확인한 날짜 */
  verifiedAt: string;
};

export const DEEP_REPORT_FEEDS: readonly DeepReportFeed[] = [
  { id: "atlantic-council", label: "Atlantic Council", url: "https://www.atlanticcouncil.org/feed/", verifiedAt: "2026-12-09" },
  { id: "crisis-group", label: "International Crisis Group", url: "https://www.crisisgroup.org/rss", verifiedAt: "2026-12-09" },
  { id: "rusi", label: "RUSI", url: "https://www.rusi.org/rss/latest-publications.xml", verifiedAt: "2026-12-09" },
  { id: "jamestown", label: "Jamestown Foundation", url: "https://jamestown.org/feed/", verifiedAt: "2026-12-09" },
  { id: "war-on-the-rocks", label: "War on the Rocks", url: "https://warontherocks.com/feed/", verifiedAt: "2026-12-09" },
  { id: "ecfr", label: "European Council on Foreign Relations", url: "https://ecfr.eu/feed/", verifiedAt: "2026-12-09" },
  { id: "lowy", label: "Lowy Institute — The Interpreter", url: "https://www.lowyinstitute.org/the-interpreter/rss.xml", verifiedAt: "2026-12-09" },
];
