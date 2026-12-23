/**
 * 대러시아 심층 OSINT·싱크탱크·제재·경제·사이버·아프리카·북극·우주 공개 소스 목록.
 *
 * 원칙
 *  - 무료·공개·합법 소스만 둔다. 유료 API·로그인 필요한 곳(Space-Track 등)은 넣지 않는다.
 *  - URL은 2026-12-20에 이 환경에서 직접 열어 응답을 확인한 것만 `verifiedAt`에 날짜를 적는다.
 *    막힌 곳(ISW 403, EU 이사회 403, FBI RSS 404)은 직접 주소를 넣지 않고 Google News 검색 쿼리나
 *    아웃바운드 링크로만 둔다(`verifiedAt: null`).
 *  - 상업 이용 가부는 `commercialUse`에 적는다. 확실하지 않으면 `link-only` 또는 `unknown`으로 두고
 *    제목·짧은 요약·원문 링크 인용만 한다(원문 재배시·이미지 재호스팅 금지).
 *
 * 이 파일은 순수 데이터만 둔다(React·네트워크 없음).
 */

export type RussiaOsintSourceCategory =
  | "think-tank"
  | "sanctions"
  | "macro"
  | "cyber"
  | "africa-syria"
  | "arctic"
  | "space";

export type RussiaOsintSourceKind = "rss" | "html" | "api" | "google-news" | "outbound";

export type RussiaOsintCommercialUse = "allowed" | "attribution" | "link-only" | "unknown";

export type RussiaOsintSource = {
  id: string;
  name: string;
  org: string;
  category: RussiaOsintSourceCategory;
  kind: RussiaOsintSourceKind;
  url: string;
  homepage: string;
  commercialUse: RussiaOsintCommercialUse;
  licenseNote: string;
  /** 2026-12-20에 이 환경에서 직접 응답을 확인한 소스만 날짜. 확인 못 하면 null */
  verifiedAt: string | null;
  noteKo: string;
  noteEn: string;
};

const G = (q: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;

const V = "2026-12-20";

export const RUSSIA_OSINT_SOURCES: readonly RussiaOsintSource[] = [
  /* ── 전문 OSINT·싱크탱크 ─────────────────────────────────── */
  {
    id: "isw-russia",
    name: "ISW · Russian Offensive Campaign Assessment",
    org: "Institute for the Study of War",
    category: "think-tank",
    kind: "google-news",
    url: G('site:understandingwar.org ("Russian Offensive Campaign Assessment" OR Ukraine OR Russia)'),
    homepage: "https://www.understandingwar.org/",
    commercialUse: "link-only",
    licenseNote: "ISW — 제목·링크 인용만. 전선 지도·그래픽 재전시 금지.",
    verifiedAt: null,
    noteKo: "understandingwar.org 직접 접속이 이 환경에서 403이라 Google News 사이트 질의로만 받는다.",
    noteEn: "Direct access to understandingwar.org returned 403 here, so this is a Google News site query only.",
  },
  {
    id: "csis-russia",
    name: "CSIS · Russia and Eurasia Program",
    org: "Center for Strategic and International Studies",
    category: "think-tank",
    kind: "rss",
    url: "https://www.csis.org/rss.xml",
    homepage: "https://www.csis.org/programs/russia-and-eurasia-program",
    commercialUse: "link-only",
    licenseNote: "CSIS — RSS 제목·요약·링크 인용만. 원문 전재·이미지 재사용 금지.",
    verifiedAt: V,
    noteKo: "CSIS 전체 RSS(2026-12-20 확인). 러시아·유라시아 프로그램 페이지도 200 확인.",
    noteEn: "CSIS site-wide RSS verified 2026-12-20; the Russia and Eurasia program page also returned 200.",
  },
  {
    id: "rusi",
    name: "RUSI · Latest Publications",
    org: "Royal United Services Institute",
    category: "think-tank",
    kind: "rss",
    url: "https://www.rusi.org/rss/latest-publications.xml",
    homepage: "https://www.rusi.org/",
    commercialUse: "link-only",
    licenseNote: "RUSI — RSS 인용만. 보고서 PDF 재배포 금지.",
    verifiedAt: V,
    noteKo: "영국 국방·안보 싱크탱크 RUSI 최신 발간 RSS(2026-12-20 확인).",
    noteEn: "RUSI latest-publications RSS verified 2026-12-20.",
  },
  {
    id: "chatham-house-russia",
    name: "Chatham House · Russia and Eurasia",
    org: "Chatham House",
    category: "think-tank",
    kind: "rss",
    url: "https://www.chathamhouse.org/path/whatsnew.xml",
    homepage: "https://www.chathamhouse.org/",
    commercialUse: "link-only",
    licenseNote: "Chatham House — RSS 제목·링크 인용만. 보고서 재배포 금지.",
    verifiedAt: V,
    noteKo: "Chatham House 신규 발간 RSS(2026-12-20 확인). 러시아·유라시아 프로그램 페이지는 봇 차단(403)이라 RSS로 받는다.",
    noteEn: "Chatham House whatsnew RSS verified 2026-12-20; the Russia and Eurasia program page blocked bots (403), so we use the RSS.",
  },
  {
    id: "russia-matters",
    name: "Russia Matters (Harvard Belfer)",
    org: "Belfer Center, Harvard Kennedy School",
    category: "think-tank",
    kind: "outbound",
    url: "https://www.russiamatters.org/",
    homepage: "https://www.russiamatters.org/",
    commercialUse: "link-only",
    licenseNote: "Russia Matters — 사이트 링크·인용만. RSS 없음(404 확인).",
    verifiedAt: V,
    noteKo: "하버드 벨퍼센터의 러시아 분석 포털(2026-12-20 홈페이지 200 확인, RSS 404).",
    noteEn: "Harvard Belfer's Russia analysis portal (homepage 200 on 2026-12-20; RSS 404).",
  },
  {
    id: "carnegie-russia",
    name: "Carnegie Endowment · Russia and Eurasia",
    org: "Carnegie Endowment for International Peace",
    category: "think-tank",
    kind: "outbound",
    url: "https://carnegieendowment.org/russia-eurasia/",
    homepage: "https://carnegieendowment.org/russia-eurasia/",
    commercialUse: "link-only",
    licenseNote: "Carnegie — 링크·인용만. 공개 RSS 없음.",
    verifiedAt: V,
    noteKo: "카네기 러시아·유라시아 프로그램 페이지(2026-12-20 확인).",
    noteEn: "Carnegie Russia and Eurasia program page verified 2026-12-20.",
  },
  {
    id: "interfax-russia",
    name: "Interfax (Russia)",
    org: "Interfax",
    category: "macro",
    kind: "rss",
    url: "https://www.interfax.ru/rss.asp",
    homepage: "https://www.interfax.ru/",
    commercialUse: "link-only",
    licenseNote: "Interfax — RSS 제목·링크 인용만. 본문 전재 금지.",
    verifiedAt: V,
    noteKo: "러시아 독립 통신사 인터팍스 RSS(2026-12-20 확인). 러시아어.",
    noteEn: "Russian outlet Interfax RSS verified 2026-12-20 (Russian-language).",
  },
  /* ── 제재·결제망 ─────────────────────────────────────────── */
  {
    id: "ofac-recent-actions",
    name: "US Treasury OFAC · Recent Actions (RSS)",
    org: "U.S. Department of the Treasury, OFAC",
    category: "sanctions",
    kind: "rss",
    url: "https://ofac.treasury.gov/rss.xml",
    homepage: "https://ofac.treasury.gov/recent-actions",
    commercialUse: "allowed",
    licenseNote: "미 연방정부 저작물 — 공공 도메인. 출처 표기.",
    verifiedAt: V,
    noteKo: "OFAC 제재 지정·해제 최신 목록 RSS(2026-12-20 확인). 러시아 제재·그림자 보험·유조선 지정이 여기로 들어온다.",
    noteEn: "OFAC recent actions RSS verified 2026-12-20; Russian sanctions, shadow insurance and tanker designations appear here.",
  },
  {
    id: "ofac-russia-program",
    name: "OFAC · Russian Harmful Foreign Activities Sanctions",
    org: "U.S. Department of the Treasury, OFAC",
    category: "sanctions",
    kind: "html",
    url: "https://ofac.treasury.gov/sanctions-programs-and-country-information/russian-harmful-foreign-activities-sanctions",
    homepage: "https://ofac.treasury.gov/",
    commercialUse: "allowed",
    licenseNote: "미 연방정부 저작물 — 공공 도메인.",
    verifiedAt: V,
    noteKo: "러시아 제재 프로그램 안내·지정 목록 페이지(2026-12-20 확인).",
    noteEn: "OFAC Russia sanctions program page verified 2026-12-20.",
  },
  {
    id: "eu-sanctions-map",
    name: "EU Sanctions Map",
    org: "European Union",
    category: "sanctions",
    kind: "html",
    url: "https://www.sanctionsmap.eu/",
    homepage: "https://www.sanctionsmap.eu/",
    commercialUse: "unknown",
    licenseNote: "EU 공식 자료 — EU 재사용 정책 조건 확인 필요. 링크·인용만.",
    verifiedAt: V,
    noteKo: "EU 제재 지도(2026-12-20 확인). 러시아 제재 패키지별 품목·대상 범위를 본다.",
    noteEn: "EU Sanctions Map verified 2026-12-20; shows the scope of each Russia sanctions package.",
  },
  {
    id: "eu-council-russia-sanctions",
    name: "EU Council · Russia sanctions news",
    org: "Council of the European Union",
    category: "sanctions",
    kind: "google-news",
    url: G("site:consilium.europa.eu Russia sanctions OR \"restrictive measures\" OR shadow fleet OR price cap"),
    homepage: "https://www.consilium.europa.eu/en/policies/sanctions-against-russia/",
    commercialUse: "unknown",
    licenseNote: "EU 이사회 — 발표 제목·링크 인용만. 재사용 조건 확인 필요.",
    verifiedAt: null,
    noteKo: "이사회 페이지·RSS가 이 환경에서 403이라 Google News 사이트 질의로만 받는다.",
    noteEn: "The Council page and RSS returned 403 here, so this is a Google News site query only.",
  },
  /* ── 전시 경제·우회 결제·그림자 보험 ──────────────────────── */
  {
    id: "cbr-key-rate",
    name: "Bank of Russia · Key Rate",
    org: "Central Bank of the Russian Federation",
    category: "macro",
    kind: "html",
    url: "https://www.cbr.ru/eng/hd_base/KeyRate/",
    homepage: "https://www.cbr.ru/eng/",
    commercialUse: "unknown",
    licenseNote: "러시아 중앙은행 공개 통계 — 약관 별도 확인. 수치 인용 시 출처 표기.",
    verifiedAt: V,
    noteKo: "CBR 기준금리 공개 페이지(2026-12-20 확인). 금리 수치는 이 페이지에서만 옮긴다.",
    noteEn: "CBR key-rate page verified 2026-12-20; rate figures are taken only from here.",
  },
  {
    id: "cbr-rss",
    name: "Bank of Russia · Новое на сайте (RSS)",
    org: "Central Bank of the Russian Federation",
    category: "macro",
    kind: "rss",
    url: "https://www.cbr.ru/rss/RssNews",
    homepage: "https://www.cbr.ru/",
    commercialUse: "unknown",
    licenseNote: "CBR 공개 RSS — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "CBR 새 글 RSS(2026-12-20 확인, 러시아어). 기준금리·외환·금융안정 발표가 올라온다.",
    noteEn: "CBR site-new RSS verified 2026-12-20 (Russian); key-rate, FX and financial-stability releases appear here.",
  },
  {
    id: "ural-crude-query",
    name: "Urals crude & Russian oil revenue (query)",
    org: "Google News",
    category: "macro",
    kind: "google-news",
    url: G('("Urals crude" OR "Russian oil revenue" OR "oil price cap" OR "shadow fleet" OR "refinery outage") (Russia OR Russian OR discount OR refinery)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 개별 매체 약관을 따른다. 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "우랄유 할인폭·러시아 원유 수입·정유소 가동중단·그림자 보험 보도를 한 질의로 모은다. 수치를 지어내지 않고 기사 원문으로만 확인한다.",
    noteEn: "Single query for Urals discount, Russian oil revenue, refinery outages and shadow-insurance coverage; figures are confirmed only from article sources, never invented.",
  },
  {
    id: "russia-circumvention-payments",
    name: "Russia circumvention payments (query)",
    org: "Google News",
    category: "macro",
    kind: "google-news",
    url: G('(Russia OR Russian) (rupee OR rouble OR dirham OR lira OR "vostro" OR "re-export" OR "third-country" OR "shadow insurance" OR "Ingosstrakh" OR "price cap") (India OR UAE OR Turkey OR Türkiye OR sanctions OR payment)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "인도·UAE·튀르키예 경유 우회 결제와 그림자 보험(OFAC/EU 제재) 보도를 모은다.",
    noteEn: "Tracks India, UAE and Turkey circumvention payments and shadow-insurance sanctions coverage.",
  },
  /* ── 사이버전 (GRU·SVR) ──────────────────────────────────── */
  {
    id: "cisa-advisories",
    name: "CISA · Cybersecurity Advisories (RSS)",
    org: "Cybersecurity and Infrastructure Security Agency",
    category: "cyber",
    kind: "rss",
    url: "https://www.cisa.gov/cybersecurity-advisories/all.xml",
    homepage: "https://www.cisa.gov/",
    commercialUse: "allowed",
    licenseNote: "미 연방정부 저작물 — 공공 도메인(제3자 제공 자료는 별도 표기).",
    verifiedAt: V,
    noteKo: "CISA 전체 보안 권고 RSS(2026-12-20 확인, 약 3MB로 큼). 러시아 GRU·SVR 관련 공동 권고가 여기 들어온다.",
    noteEn: "CISA cybersecurity advisories RSS verified 2026-12-20 (about 3 MB); joint GRU/SVR advisories appear here.",
  },
  {
    id: "cisa-news",
    name: "CISA · News (RSS)",
    org: "Cybersecurity and Infrastructure Security Agency",
    category: "cyber",
    kind: "rss",
    url: "https://www.cisa.gov/news.xml",
    homepage: "https://www.cisa.gov/news-events",
    commercialUse: "allowed",
    licenseNote: "미 연방정부 저작물 — 공공 도메인.",
    verifiedAt: V,
    noteKo: "CISA 발표 RSS(2026-12-20 확인). 전체 권고 피드보다 가볍다.",
    noteEn: "CISA news RSS verified 2026-12-20; lighter than the full advisory feed.",
  },
  {
    id: "ncsc-news",
    name: "UK NCSC · News (RSS)",
    org: "National Cyber Security Centre (UK)",
    category: "cyber",
    kind: "rss",
    url: "https://www.ncsc.gov.uk/api/1/services/v1/news-rss-feed.xml",
    homepage: "https://www.ncsc.gov.uk/",
    commercialUse: "attribution",
    licenseNote: "영국 정부 공개물 — Open Government Licence v3.0(출처 표기 조건).",
    verifiedAt: V,
    noteKo: "영국 NCSC 뉴스 RSS(2026-12-20 확인). Sandworm·APT28·APT29 공동 권고가 자주 올라온다.",
    noteEn: "UK NCSC news RSS verified 2026-12-20; joint Sandworm, APT28 and APT29 advisories often appear here.",
  },
  {
    id: "fbi-cyber-query",
    name: "FBI / IC3 · Russia cyber (query)",
    org: "Federal Bureau of Investigation",
    category: "cyber",
    kind: "google-news",
    url: G('(site:fbi.gov OR site:ic3.gov) (Russia OR Russian OR Sandworm OR APT28 OR APT29 OR GRU OR SVR) (cyber OR malware OR advisory)'),
    homepage: "https://www.fbi.gov/",
    commercialUse: "allowed",
    licenseNote: "미 연방정부 저작물 — Google News 질의로 받는다.",
    verifiedAt: null,
    noteKo: "FBI 보도자료 RSS 주소가 404라 Google News 사이트 질의로만 받는다.",
    noteEn: "FBI press-release RSS returned 404, so this is a Google News site query only.",
  },
  /* ── 아프리카 군단·시리아 병참선 ─────────────────────────── */
  {
    id: "africa-corps-query",
    name: "Africa Corps / ex-Wagner (query)",
    org: "Google News",
    category: "africa-syria",
    kind: "google-news",
    url: G('("Africa Corps" OR "Африканский корпус" OR Wagner) (Mali OR Niger OR "Burkina Faso" OR "Central African Republic" OR Libya) (Russia OR Russian OR mercenary OR mining OR gold)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "아프리카 군단·구 바그너의 말리·니제르·부르키나파소·중앙아공·리비아 활동과 광물 이권 보도를 모은다.",
    noteEn: "Tracks Africa Corps / ex-Wagner activity and mining concessions in Mali, Niger, Burkina Faso, CAR and Libya.",
  },
  {
    id: "syria-med-logistics-query",
    name: "Tartus · Khmeimim logistics (query)",
    org: "Google News",
    category: "africa-syria",
    kind: "google-news",
    url: G('(Tartus OR Khmeimim OR Latakia OR Hmeimim) (Russia OR Russian) (navy OR "air base" OR logistics OR withdrawal OR "Il-76" OR transport)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "타르투스·흐메이밈과 지중해 병참선(Il-76 수송기 포함) 보도를 모은다.",
    noteEn: "Tracks Tartus, Khmeimim and Mediterranean logistics coverage, including Il-76 transport flights.",
  },
  /* ── 북극 군사화·원자력 쇄빙선(NSR) ───────────────────────── */
  {
    id: "arctic-nsr-query",
    name: "Northern Sea Route · nuclear icebreakers (query)",
    org: "Google News",
    category: "arctic",
    kind: "google-news",
    url: G('("Northern Sea Route" OR "Северный морской путь" OR NSR OR "nuclear icebreaker" OR Rosatomflot OR "Project 22220") (Russia OR Russian OR transit OR convoy OR sanctions)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "북극항로 통항·원자력 쇄빙선(22220·10510 계열) 전개 보도를 모은다.",
    noteEn: "Tracks Northern Sea Route transits and nuclear icebreaker (Project 22220/10510) deployment coverage.",
  },
  {
    id: "arctic-base-query",
    name: "Russian Arctic forward bases (query)",
    org: "Google News",
    category: "arctic",
    kind: "google-news",
    url: G('(Nagurskoye OR "Alexandra Land" OR Kotelny OR Tiksi OR "Franz Josef Land" OR "New Siberian Islands") (Russia OR Russian OR military OR "air base" OR Arctic)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "알렉산드라랜드(나구르스코예)·코텔니(템프)·틱시 등 북극 전진기지 보도를 모은다.",
    noteEn: "Tracks Russian Arctic forward bases including Nagurskoye on Alexandra Land, Temp on Kotelny and Tiksi.",
  },
  /* ── 우주 ASAT·코스모스 위성 ─────────────────────────────── */
  {
    id: "celestrak-active",
    name: "CelesTrak · Active Satellites (GP JSON)",
    org: "CelesTrak",
    category: "space",
    kind: "api",
    url: "https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json",
    homepage: "https://celestrak.org/",
    commercialUse: "unknown",
    licenseNote: "CelesTrak 공개 궤도 요소 — 무료 공개. 출처 표기. 운영 시 용도·트래픽 조건 확인.",
    verifiedAt: V,
    noteKo: "활성 위성 전체 공개 궤도 요소(2026-12-20 확인, 약 7MB). 이름이 COSMOS인 위성·근접 경보 계산에만 쓴다. 유료 Space-Track은 쓰지 않는다.",
    noteEn: "Public GP elements for active satellites verified 2026-12-20 (about 7 MB); used only for COSMOS-named satellites and conjunction screens. No paid Space-Track.",
  },
  {
    id: "asat-kosmos-query",
    name: "Kosmos satellite · ASAT alert (query)",
    org: "Google News",
    category: "space",
    kind: "google-news",
    url: G('(Kosmos OR Cosmos) (satellite OR ASAT OR "close approach" OR conjunction OR debris OR inspection) (Russia OR Russian OR military OR space)'),
    homepage: "https://news.google.com/",
    commercialUse: "unknown",
    licenseNote: "Google News 검색 결과 — 제목·링크 인용만.",
    verifiedAt: V,
    noteKo: "코스모스 위성 근접·검사·ASAT·파편 보도를 모은다. 요격·폭발 주장은 원문 확인 전까지 미확인이다.",
    noteEn: "Tracks Kosmos close-approach, inspection, ASAT and debris coverage; intercept or explosion claims stay unconfirmed until sourced.",
  },
];

const BY_ID = new Map(RUSSIA_OSINT_SOURCES.map((s) => [s.id, s]));

export function russiaOsintSourceById(id: string): RussiaOsintSource | undefined {
  return BY_ID.get(id);
}

export function russiaOsintSourcesByCategory(
  category: RussiaOsintSourceCategory,
): RussiaOsintSource[] {
  return RUSSIA_OSINT_SOURCES.filter((s) => s.category === category);
}

export function isVerifiedRussiaOsintSource(source: RussiaOsintSource): boolean {
  return source.verifiedAt != null;
}

/** Google News 질의 목록 — 뉴스 카탈로그와 같은 문장을 쓰는지 테스트로 묶는다 */
export const RUSSIA_OSINT_SOURCE_QUERIES = RUSSIA_OSINT_SOURCES.filter(
  (s) => s.kind === "google-news",
);

/* ── 사이버 행위자 공개 귀속 ─────────────────────────────────── */

export type RussiaCyberActorId = "sandworm" | "apt28" | "apt29" | "other-gru-svr";

export type RussiaCyberActor = {
  id: RussiaCyberActorId;
  nameKo: string;
  nameEn: string;
  attributionKo: string;
  attributionEn: string;
  aliases: string[];
};

/**
 * 공개 권고(CISA·FBI·NCSC 등)에서 통용되는 별칭만 적는다.
 * 개별 사건의 귀속은 그 사건을 다룬 당국 권고가 있을 때만 단정한다.
 */
export const RUSSIA_CYBER_ACTORS: readonly RussiaCyberActor[] = [
  {
    id: "sandworm",
    nameKo: "샌드웜(GRU 제74455부대)",
    nameEn: "Sandworm (GRU Unit 74455)",
    attributionKo: "러시아 총정보국(GRU) 소속으로 서방 당국이 공개 귀속",
    attributionEn: "Publicly attributed by Western governments to Russia's GRU",
    aliases: ["sandworm", "sandworm team", "unit 74455", "apt44", "voodoo bear", "iridium", "telebots", "electrum", "샌드웜"],
  },
  {
    id: "apt28",
    nameKo: "APT28(GRU 제26165부대)",
    nameEn: "APT28 (GRU Unit 26165)",
    attributionKo: "러시아 총정보국(GRU) 소속으로 서방 당국이 공개 귀속",
    attributionEn: "Publicly attributed by Western governments to Russia's GRU",
    aliases: ["apt28", "fancy bear", "forest blizzard", "sofacy", "strontium", "sednit", "gru 26165", "unit 26165", "ファンシーベア"],
  },
  {
    id: "apt29",
    nameKo: "APT29(SVR)",
    nameEn: "APT29 (SVR)",
    attributionKo: "러시아 대외정보국(SVR) 소속으로 서방 당국이 공개 귀속",
    attributionEn: "Publicly attributed by Western governments to Russia's SVR",
    aliases: ["apt29", "cozy bear", "midnight blizzard", "nobelium", "the dukes", "unc2452", "svr", "noisy bear", "코지 베어"],
  },
  {
    id: "other-gru-svr",
    nameKo: "GRU·SVR 연계(명칭 미확인)",
    nameEn: "GRU/SVR-linked (unnamed)",
    attributionKo: "러시아 정보기관 연계가 의심되지만 행위자 명칭·귀속은 미확인",
    attributionEn: "Suspected Russian intelligence link, but the actor name and attribution are unconfirmed",
    aliases: ["gru", "svr", "fsb", "russian intelligence", "러시아 정보기관"],
  },
];

/** 사이버 공격 표적 분류 — 권고 제목·요약에서만 읽는다 */
export type RussiaCyberTarget = "energy" | "telecom" | "government" | "defense" | "water" | "transport";

export const RUSSIA_CYBER_TARGET_LABEL: Record<RussiaCyberTarget, { ko: string; en: string }> = {
  energy: { ko: "전력·에너지", en: "Energy / grid" },
  telecom: { ko: "통신", en: "Telecom" },
  government: { ko: "정부·공공", en: "Government" },
  defense: { ko: "국방·방산", en: "Defense" },
  water: { ko: "상하수도", en: "Water" },
  transport: { ko: "수송·교통", en: "Transport" },
};
