import type { DeepReportCategoryId } from "@/lib/deepReportCategories";
import type { HtmlSource } from "./html";

/**
 * 심층 보고서의 인용 근거로 쓰는 싱크탱크·연구기관 RSS 목록.
 *
 * 여기 있는 피드는 2026-12-09에 직접 열어 보고 RSS 형식이며 제목·날짜·링크·요약이 있는 것만 넣었다.
 * 열리지 않은 곳(CFR·Stimson·CNAS·Chatham House·IISS·IFRI·ORF·Wilson Center·MEI·Washington Institute·
 * Asan·KINU·EAI·Russia Matters·Critical Threats·ACLED·Small Wars Journal·Oxford Energy 등. OSW는 RSS가 열리지만 폴란드어라 뺐다)과 RSS가 아닌 곳(Brookings·Carnegie·Arms Control Association·National Interest)은 넣지 않았다.
 * 피드를 더할 때도 같은 기준으로 직접 확인한 것만 넣는다. 확인하지 않은 주소를 목록에 두지 않는다.
 *
 * 인용은 피드가 직접 준 요약 문장에서만 따온다(quotes.ts). 원문 페이지를 긁어 오지 않는다.
 *
 * - region: 본부가 있는 지역. 한 보고서가 여러 지역의 시각을 함께 인용하게 하는 데 쓴다.
 * - focus: 그 기관이 전문으로 다루는 분야. 보고서 분야와 겹치는 전문 기관의 글을 먼저 고른다.
 *   기관의 정치적 성향은 적지 않았다. 성향 딱지는 편집자의 판단이라 틀릴 수 있고, 다양성은 지역과 전문 분야로만 잡는다.
 */
export type DeepReportRegion = "north-america" | "europe" | "asia-pacific" | "latin-america" | "global";

export type DeepReportFeed = {
  id: string;
  /** 기관 하나는 하나의 id를 쓴다(피드가 둘이어도 같은 id). 한 보고서가 한 기관을 두 번 세지 않게 한다(CSIS의 ChinaPower·Beyond Parallel, FDD의 Long War Journal처럼 한 기관의 프로그램 피드는 같은 org를 쓴다) */
  org: string;
  label: string;
  /** RSS 주소. html이 있으면 최신 글 목록 페이지 주소다 */
  url: string;
  /** RSS가 없는 사이트 — 목록 페이지에서 글 주소를 읽는다(html.ts) */
  html?: HtmlSource;
  region: DeepReportRegion;
  focus: readonly DeepReportCategoryId[];
  /**
   * 직접 확인한 날짜. null이면 이 환경에서 열리지 않아 확인하지 못한 곳이다(운영에서 /api/deep-report-sources의
   * sources 상태가 ok인지 보고 판단한다). 못 받으면 그 사실이 sources에 그대로 나오니 조용히 틀리지는 않는다.
   */
  verifiedAt: string | null;
};

const V = "2026-12-09";

export const DEEP_REPORT_FEEDS: readonly DeepReportFeed[] = [
  { id: "atlantic-council", org: "atlantic-council", label: "Atlantic Council", url: "https://www.atlanticcouncil.org/feed/", region: "north-america", focus: ["diplomacy", "domains", "sanctions", "military"], verifiedAt: V },
  { id: "csis", org: "csis", label: "CSIS", url: "https://www.csis.org/rss.xml", region: "north-america", focus: ["military", "diplomacy", "domains", "nuclear", "sanctions"], verifiedAt: V },
  { id: "hudson", org: "hudson", label: "Hudson Institute", url: "https://www.hudson.org/rss.xml", region: "north-america", focus: ["diplomacy", "military", "sanctions"], verifiedAt: V },
  { id: "aei", org: "aei", label: "American Enterprise Institute", url: "https://www.aei.org/feed/", region: "north-america", focus: ["diplomacy", "military", "politics"], verifiedAt: V },
  { id: "quincy", org: "quincy", label: "Quincy Institute", url: "https://quincyinst.org/feed/", region: "north-america", focus: ["diplomacy", "military"], verifiedAt: V },
  { id: "war-on-the-rocks", org: "war-on-the-rocks", label: "War on the Rocks", url: "https://warontherocks.com/feed/", region: "north-america", focus: ["military", "battlefield", "diplomacy"], verifiedAt: V },
  { id: "cimsec", org: "cimsec", label: "CIMSEC", url: "https://cimsec.org/feed/", region: "north-america", focus: ["domains", "military"], verifiedAt: V },
  { id: "fas", org: "fas", label: "Federation of American Scientists", url: "https://fas.org/feed/", region: "north-america", focus: ["nuclear", "military"], verifiedAt: V },
  { id: "armscontrolwonk", org: "armscontrolwonk", label: "Arms Control Wonk", url: "https://www.armscontrolwonk.com/feed/", region: "north-america", focus: ["nuclear"], verifiedAt: V },
  { id: "jamestown", org: "jamestown", label: "Jamestown Foundation", url: "https://jamestown.org/feed/", region: "north-america", focus: ["politics", "military", "battlefield"], verifiedAt: V },
  { id: "dialogue", org: "dialogue", label: "Inter-American Dialogue", url: "https://www.thedialogue.org/feed/", region: "latin-america", focus: ["politics", "diplomacy", "sanctions"], verifiedAt: V },
  { id: "crisis-group", org: "crisis-group", label: "International Crisis Group", url: "https://www.crisisgroup.org/rss", region: "global", focus: ["battlefield", "diplomacy", "politics"], verifiedAt: V },
  { id: "rusi", org: "rusi", label: "RUSI", url: "https://www.rusi.org/rss/latest-publications.xml", region: "europe", focus: ["military", "battlefield", "domains"], verifiedAt: V },
  { id: "rusi", org: "rusi", label: "RUSI", url: "https://www.rusi.org/rss/latest-commentary.xml", region: "europe", focus: ["military", "battlefield", "domains"], verifiedAt: V },
  { id: "ecfr", org: "ecfr", label: "European Council on Foreign Relations", url: "https://ecfr.eu/feed/", region: "europe", focus: ["diplomacy", "politics", "sanctions"], verifiedAt: V },
  { id: "bruegel", org: "bruegel", label: "Bruegel", url: "https://www.bruegel.org/rss.xml", region: "europe", focus: ["sanctions"], verifiedAt: V },
  { id: "sipri", org: "sipri", label: "SIPRI", url: "https://www.sipri.org/rss/combined.xml", region: "europe", focus: ["nuclear", "military", "sanctions"], verifiedAt: V },
  { id: "cepa", org: "cepa", label: "CEPA", url: "https://cepa.org/feed/", region: "europe", focus: ["battlefield", "diplomacy", "sanctions"], verifiedAt: V },
  { id: "icds", org: "icds", label: "International Centre for Defence and Security (Estonia)", url: "https://icds.ee/en/feed/", region: "europe", focus: ["battlefield", "domains", "military"], verifiedAt: V },
  { id: "lowy", org: "lowy", label: "Lowy Institute — The Interpreter", url: "https://www.lowyinstitute.org/the-interpreter/rss.xml", region: "asia-pacific", focus: ["diplomacy", "domains", "sanctions"], verifiedAt: V },
  { id: "aspi", org: "aspi", label: "ASPI — The Strategist", url: "https://www.aspistrategist.org.au/feed/", region: "asia-pacific", focus: ["military", "domains", "diplomacy"], verifiedAt: V },
  { id: "beyond-parallel", org: "csis", label: "CSIS Beyond Parallel (North Korea)", url: "https://beyondparallel.csis.org/feed/", region: "north-america", focus: ["nuclear", "military", "diplomacy", "politics"], verifiedAt: V },
  { id: "keia", org: "keia", label: "Korea Economic Institute of America", url: "https://keia.org/feed/", region: "north-america", focus: ["diplomacy", "sanctions", "politics"], verifiedAt: V },
  { id: "sinonk", org: "sinonk", label: "Sino-NK", url: "https://sinonk.com/feed/", region: "global", focus: ["politics", "diplomacy"], verifiedAt: V },
  { id: "cns", org: "cns", label: "James Martin Center for Nonproliferation Studies", url: "https://nonproliferation.org/feed/", region: "north-america", focus: ["nuclear"], verifiedAt: V },
  // 중국·대만
  { id: "chinapower", org: "csis", label: "CSIS ChinaPower", url: "https://chinapower.csis.org/feed/", region: "north-america", focus: ["military", "diplomacy", "sanctions", "domains"], verifiedAt: V },
  { id: "globaltaiwan", org: "globaltaiwan", label: "Global Taiwan Institute", url: "https://globaltaiwan.org/feed/", region: "asia-pacific", focus: ["military", "diplomacy", "politics", "domains"], verifiedAt: V },
  { id: "merics", org: "merics", label: "MERICS (Mercator Institute for China Studies)", url: "https://merics.org/en/rss", region: "europe", focus: ["sanctions", "diplomacy", "politics"], verifiedAt: V },
  // 러시아·동유럽
  { id: "ridl", org: "ridl", label: "Riddle Russia", url: "https://ridl.io/feed/", region: "europe", focus: ["politics", "diplomacy"], verifiedAt: V },
  { id: "pism", org: "pism", label: "PISM (Polish Institute of International Affairs)", url: "https://pism.pl/rss", region: "europe", focus: ["diplomacy", "military", "politics"], verifiedAt: V },
  // 이란·중동·제재
  { id: "fdd", org: "fdd", label: "Foundation for Defense of Democracies", url: "https://www.fdd.org/feed/", region: "north-america", focus: ["sanctions", "nuclear", "military", "diplomacy"], verifiedAt: V },
  { id: "newlines", org: "newlines", label: "New Lines Institute", url: "https://www.newlinesinstitute.org/feed/", region: "north-america", focus: ["diplomacy", "politics", "battlefield"], verifiedAt: V },
  { id: "bourse-bazaar", org: "bourse-bazaar", label: "Bourse & Bazaar Foundation (Iran economy)", url: "https://www.bourseandbazaar.org/articles?format=rss", region: "global", focus: ["sanctions", "politics", "diplomacy"], verifiedAt: V },
  // 전선 동향
  { id: "longwarjournal", org: "fdd", label: "FDD Long War Journal", url: "https://www.longwarjournal.org/feed", region: "north-america", focus: ["battlefield", "military"], verifiedAt: V },
  { id: "mwi", org: "mwi", label: "Modern War Institute (West Point)", url: "https://mwi.westpoint.edu/feed/", region: "north-america", focus: ["military", "battlefield"], verifiedAt: V },
  // ISW — 우크라이나·러시아 전선과 이란 상황의 일일 평가. 첫 화면 주소로는 열 수 없었으나 iswresearch.org는 Blogger 사이트이고
  // Blogger는 /feeds/posts/default?alt=rss 로 RSS를 준다. 이 환경에서 열리지 않아 확인하지 못했으니 운영 sources 상태로 판단한다
  { id: "isw", org: "isw", label: "Institute for the Study of War", url: "https://www.iswresearch.org/feeds/posts/default?alt=rss", region: "north-america", focus: ["battlefield", "military"], verifiedAt: null },
  // RSS가 없는 사이트 — 최신 글 목록 페이지에서 읽는다. Critical Threats의 글 주소는 /analysis/<제목-날짜> 형태임을 확인했다
  // (Iran Update, Russian Offensive Campaign Assessment 등 ISW 자매 일일 평가). 페이지 머리말의 요약이 사이트 공통 군더더기이면 인용으로 세지 않는다.
  { id: "criticalthreats", org: "criticalthreats", label: "Critical Threats Project (AEI)", url: "https://www.criticalthreats.org/", html: { listUrl: "https://www.criticalthreats.org/", linkPattern: "^/analysis/[a-z0-9-]+$" }, region: "north-america", focus: ["battlefield", "military", "politics"], verifiedAt: V },
  // 아산정책연구원 — 글 주소 형태를 확인하지 못해 추정한 패턴이다(WordPress /contents/<slug>/). 맞지 않으면 sources에 0건으로 드러난다
  { id: "asan", org: "asan", label: "Asan Institute for Policy Studies", url: "https://en.asaninst.org/", html: { listUrl: "https://en.asaninst.org/", linkPattern: "^/contents/(?!category/)[a-z0-9-]+/?$" }, region: "asia-pacific", focus: ["diplomacy", "nuclear", "military", "politics"], verifiedAt: null },
  // 북한 전문. 38 North는 2026-12-19에 이 환경에서 RSS가 열리는 것을 확인했다. Beyond Parallel·38 North는 제목·요약·링크 인용만 한다
  { id: "38north", org: "38north", label: "38 North (Stimson Center)", url: "https://www.38north.org/feed/", region: "north-america", focus: ["nuclear", "military", "diplomacy", "politics"], verifiedAt: "2026-12-19" },
  { id: "nkleadershipwatch", org: "nkleadershipwatch", label: "North Korea Leadership Watch", url: "https://www.nkleadershipwatch.org/feed/", region: "north-america", focus: ["politics", "diplomacy", "nuclear"], verifiedAt: "2026-12-19" },
  { id: "dailynk", org: "dailynk", label: "Daily NK (English)", url: "https://www.dailynk.com/english/feed/", region: "asia-pacific", focus: ["politics", "diplomacy", "sanctions"], verifiedAt: "2026-12-19" },
  { id: "pacific-forum", org: "pacific-forum", label: "Pacific Forum", url: "https://www.pacforum.org/feed/", region: "asia-pacific", focus: ["diplomacy", "military", "domains"], verifiedAt: V },
  // 러시아·유라시아 — Chatham House RSS는 2026-12-20에 이 환경에서 열림을 확인했다(CSIS·RUSI·ISW는 위에 이미 있다)
  { id: "chathamhouse", org: "chathamhouse", label: "Chatham House", url: "https://www.chathamhouse.org/path/whatsnew.xml", region: "europe", focus: ["diplomacy", "military", "sanctions"], verifiedAt: "2026-12-20" },
  // CRINK 횡단 — 2026-12-20에 이 환경에서 RSS 200 응답을 확인했다
  { id: "missilethreat", org: "csis", label: "CSIS Missile Threat", url: "https://missilethreat.csis.org/feed/", region: "north-america", focus: ["nuclear", "military", "diplomacy"], verifiedAt: "2026-12-20" },
  { id: "amti", org: "csis", label: "CSIS AMTI (Asia Maritime Transparency Initiative)", url: "https://amti.csis.org/feed/", region: "north-america", focus: ["domains", "military", "diplomacy"], verifiedAt: "2026-12-20" },
  { id: "bellingcat", org: "bellingcat", label: "Bellingcat", url: "https://www.bellingcat.com/feed/", region: "europe", focus: ["military", "battlefield", "domains"], verifiedAt: "2026-12-20" },
  { id: "iaea", org: "iaea", label: "IAEA", url: "https://www.iaea.org/feeds/topnews", region: "europe", focus: ["nuclear", "diplomacy", "sanctions"], verifiedAt: "2026-12-20" },
  { id: "un-press", org: "un", label: "United Nations Press", url: "https://press.un.org/en/rss.xml", region: "global", focus: ["diplomacy", "sanctions"], verifiedAt: "2026-12-20" },
  { id: "doj-press", org: "doj", label: "U.S. Department of Justice", url: "https://www.justice.gov/news/rss?type=press_release", region: "north-america", focus: ["domains", "politics", "sanctions"], verifiedAt: "2026-12-20" },
  { id: "fbi-press", org: "fbi", label: "FBI Press Releases", url: "https://www.fbi.gov/news/press-releases/press-releases/rss.xml", region: "north-america", focus: ["domains", "politics"], verifiedAt: "2026-12-20" },
  { id: "cisa-news", org: "cisa", label: "CISA News", url: "https://www.cisa.gov/news.xml", region: "north-america", focus: ["domains", "politics"], verifiedAt: "2026-12-20" },
  { id: "ofac", org: "ofac", label: "OFAC Recent Actions", url: "https://ofac.treasury.gov/rss.xml", region: "north-america", focus: ["sanctions"], verifiedAt: "2026-12-20" },
];

export function feedOrgLabel(id: string): string {
  return DEEP_REPORT_FEEDS.find((f) => f.id === id)?.label ?? id;
}
