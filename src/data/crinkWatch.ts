/**
 * 중·러·이·북 감시 판(CN·RU·IR·KP Watch) — 카드·외교 채널·발사 거점 데이터 SSOT.
 *
 * 이 파일은 좌표·문구·1차 근거 링크만 둔다. 센서 판정과 뉴스 매칭은 `src/lib/crinkWatch.ts`가 한다.
 *
 * 지키는 것
 *  - 확인된 사실과 미확인 경계를 카드마다 나눠 적는다. 배후·귀속·의도는 단정하지 않는다.
 *  - 좌표는 이 저장소의 거점 사전(dpkrStrategicSites·chinaOsintPlaces·iranOsintPlaces·russiaOsintPlaces)과
 *    공개 문서에서 확인한 값만 쓴다. 근사값인 곳은 note에 그 사실을 적는다.
 *  - 사진은 `crinkWatchPhotos.ts`의 2026-12-20 검증 목록만 가리킨다.
 *  - 연관 자산은 자문이 아니라 "이 사안과 함께 움직이는지 보는 자산"으로만 적는다.
 */

export type CrinkCountryId = "cn" | "ru" | "ir" | "kp";

export type CrinkWatchCountry = {
  id: CrinkCountryId;
  flag: string;
  nameKo: string;
  nameEn: string;
  /** 탭에 쓰는 짧은 이름 */
  tabKo: string;
  tabEn: string;
  pulseNoteKo: string;
  pulseNoteEn: string;
};

/** 탭 글리프 — `LineIcon.test`가 .tsx의 이모지를 막으므로 데이터에 둔다 */
export const CRINK_TAB_GLYPH = { diplomacy: "🤝", nuclear: "☢️", ledger: "📒" } as const;

export const CRINK_WATCH_COUNTRIES: readonly CrinkWatchCountry[] = [
  {
    id: "kp",
    flag: "🇰🇵",
    nameKo: "북한",
    nameEn: "North Korea",
    tabKo: "북한",
    tabEn: "North Korea",
    pulseNoteKo: "핵·미사일 발사장과 열점·천층 지진, 대북 사이버 경보",
    pulseNoteEn: "Nuclear and missile sites, heat and shallow quakes, DPRK cyber advisories",
  },
  {
    id: "cn",
    flag: "🇨🇳",
    nameKo: "중국",
    nameEn: "China",
    tabKo: "중국",
    tabEn: "China",
    pulseNoteKo: "로켓군 사일로·항모·대만해협·해저케이블·반도체 수출통제",
    pulseNoteEn: "Rocket Force silos, carriers, Taiwan Strait, subsea cables, chip export controls",
  },
  {
    id: "ru",
    flag: "🇷🇺",
    nameKo: "러시아",
    nameEn: "Russia",
    tabKo: "러시아",
    tabEn: "Russia",
    pulseNoteKo: "전략미사일·북방함대·노바야젬랴·발트 해저 인프라·사이버",
    pulseNoteEn: "Strategic missiles, Northern Fleet, Novaya Zemlya, Baltic undersea links, cyber",
  },
  {
    id: "ir",
    flag: "🇮🇷",
    nameKo: "이란",
    nameEn: "Iran",
    tabKo: "이란",
    tabEn: "Iran",
    pulseNoteKo: "나탄즈·포르도·호르무즈·하르그 원유·IRGC 미사일 기지",
    pulseNoteEn: "Natanz, Fordow, Hormuz, Kharg oil exports, IRGC missile bases",
  },
];

export const CRINK_WATCH_NAME = {
  ko: "상황실",
  en: "Situation Room",
  subKo: "중국·러시아·이란·북한(CRINK) · 외교 협상 · 핵 · 사보타주",
  subEn: "China, Russia, Iran, North Korea (CRINK) · diplomacy · nuclear · sabotage",
} as const;

/* ── 연관 자산 ─────────────────────────────────────────────── */

export type CrinkAssetId =
  | "oil"
  | "gas"
  | "tsmc"
  | "defense"
  | "krwusd"
  | "shipping"
  | "gold"
  | "ttf"
  | "eu-defense"
  | "us-defense"
  | "asml"
  | "eurusd"
  | "oat-bund"
  | "cyber"
  | "drone"
  | "uranium"
  | "rare-earth"
  | "bonds"
  | "liquidity"
  | "china-tech"
  | "nuclear-power"
  | "shipbuilding"
  | "grid-infra"
  | "critical-minerals";

export type CrinkAssetDef = {
  id: CrinkAssetId;
  labelKo: string;
  labelEn: string;
  /** 시장 화면·자산 카드에서 쓰는 기호(참고용). 폴리마켓 전체 창의 호가창·예측시장과 이어진다 */
  ticker: string;
  noteKo: string;
  noteEn: string;
  /** 이 자산과 함께 읽을 장기 사안 */
  issueId: string;
};

export const CRINK_ASSETS: readonly CrinkAssetDef[] = [
  {
    id: "oil",
    labelKo: "원유",
    labelEn: "Crude oil",
    ticker: "CL=F",
    noteKo: "호르무즈·하르그·제재 회피 유조선단과 함께 보는 자산",
    noteEn: "Read together with Hormuz, Kharg and shadow tankers",
    issueId: "iran-hormuz",
  },
  {
    id: "gas",
    labelKo: "가스",
    labelEn: "Natural gas",
    ticker: "NG=F",
    noteKo: "발트 해저 인프라·러시아 가스관·시베리아의 힘과 함께 보는 자산",
    noteEn: "Read together with Baltic undersea links and Russian pipelines",
    issueId: "russia-ukraine",
  },
  {
    id: "tsmc",
    labelKo: "TSMC·반도체",
    labelEn: "TSMC · chips",
    ticker: "TSM",
    noteKo: "대만해협 긴장·대중 수출통제와 함께 보는 자산",
    noteEn: "Read together with Taiwan Strait tension and China export controls",
    issueId: "taiwan-strait",
  },
  {
    id: "defense",
    labelKo: "방산",
    labelEn: "Defense",
    ticker: "방산주",
    noteKo: "미사일 시험·군사 시찰·제재 공시와 함께 보는 자산",
    noteEn: "Read together with missile tests, military inspections and sanctions notices",
    issueId: "crink-bloc",
  },
  {
    id: "krwusd",
    labelKo: "원/달러",
    labelEn: "KRW/USD",
    ticker: "KRW=X",
    noteKo: "한반도 리스크·미중 협상·미러 종전 협상과 함께 보는 자산",
    noteEn: "Read together with Korean Peninsula risk and US–China, US–Russia talks",
    issueId: "crink-bloc",
  },
  {
    id: "shipping",
    labelKo: "해운·물동량",
    labelEn: "Shipping",
    ticker: "BDI",
    noteKo: "호르무즈·대만해협·발트해 통과량과 함께 보는 지표",
    noteEn: "Read together with Hormuz, Taiwan Strait and Baltic traffic",
    issueId: "crink-bloc",
  },
  {
    id: "gold",
    labelKo: "금",
    labelEn: "Gold",
    ticker: "GC=F",
    noteKo: "제재·핵 위험·협상 반전과 함께 보는 자산",
    noteEn: "Read together with sanctions, nuclear risk and negotiation reversals",
    issueId: "crink-bloc",
  },
  {
    id: "ttf",
    labelKo: "TTF 가스",
    labelEn: "TTF gas",
    ticker: "TTF",
    noteKo: "네덜란드 TTF 선물·유럽 천연가스 가격 — 독일 AfD·유럽 정권 교체와 러시아 가스 재개 변수",
    noteEn: "Dutch TTF futures and European gas — read with Germany's AfD, European government change and Russian gas reopening",
    issueId: "russia-ukraine",
  },
  {
    id: "eu-defense",
    labelKo: "유럽 방산",
    labelEn: "European defense",
    ticker: "EU 방산",
    noteKo: "NATO 방위비·유럽 재무장·우크라이나 지원 변수와 함께 보는 자산",
    noteEn: "Read together with NATO burden sharing, European rearmament and Ukraine aid",
    issueId: "crink-bloc",
  },
  {
    id: "us-defense",
    labelKo: "미 방산",
    labelEn: "US defense",
    ticker: "US 방산",
    noteKo: "미·EU 방위비 갈등과 우크라이나 지원 온도차에 따라 유럽 방산과 갈리는 자산",
    noteEn: "Diverges from European defense with US–EU burden-sharing friction and Ukraine aid gaps",
    issueId: "crink-bloc",
  },
  {
    id: "asml",
    labelKo: "ASML·TSMC",
    labelEn: "ASML · TSMC",
    ticker: "ASML",
    noteKo: "대중 반도체 수출통제·노광장비 규제 갈등과 함께 보는 자산",
    noteEn: "Read together with China chip export controls and lithography equipment rules",
    issueId: "taiwan-strait",
  },
  {
    id: "eurusd",
    labelKo: "유로/달러",
    labelEn: "EUR/USD",
    ticker: "EURUSD=X",
    noteKo: "미-EU 관세·유럽 정권 교체·방위비 갈등과 함께 보는 통화",
    noteEn: "Read together with US–EU tariffs, European government change and defense spending",
    issueId: "crink-bloc",
  },
  {
    id: "oat-bund",
    labelKo: "OAT–Bund 금리차",
    labelEn: "OAT–Bund spread",
    ticker: "OAT-Bund 10y",
    noteKo: "프랑스 10년물 국채(OAT)와 독일 10년물(Bund) 금리차 — 프랑스 재정·정치 리스크 프리미엄을 보는 지표",
    noteEn: "Yield gap between French 10-year OATs and German Bunds — the French fiscal and political risk premium",
    issueId: "crink-bloc",
  },
  {
    id: "cyber",
    labelKo: "사이버보안",
    labelEn: "Cyber defence",
    ticker: "CRWD·PANW",
    noteKo: "국가배후 해킹·전력·라우팅(BGP) 사건과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside state-linked hacking, power and BGP incidents",
    issueId: "crink-bloc",
  },
  {
    id: "drone",
    labelKo: "드론·무인기",
    labelEn: "Drones & unmanned",
    ticker: "AVAV·KTOS·PLTR·RKLB",
    noteKo: "드론 공습·무인기·첩보전 사건과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside drone strikes and UAV and battlefield-intelligence reports",
    issueId: "russia-ukraine",
  },
  {
    id: "uranium",
    labelKo: "우라늄·원전연료",
    labelEn: "Uranium & fuel",
    ticker: "CCJ·URA",
    noteKo: "이란·북한 핵·농축·원전 연료 사안과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside Iran and North Korea nuclear, enrichment and fuel reports",
    issueId: "iran-hormuz",
  },
  {
    id: "rare-earth",
    labelKo: "희토류",
    labelEn: "Rare earths",
    ticker: "MP",
    noteKo: "중국 희토류·핵심광물 수출통제와 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference ticker read alongside Chinese rare-earth and critical-mineral export controls",
    issueId: "taiwan-strait",
  },
  {
    id: "bonds",
    labelKo: "채권·신용",
    labelEn: "Bonds & credit",
    ticker: "TLT·TIP·HYG",
    noteKo: "중앙은행 금리·기대인플레·신용 스트레스와 함께 보는 채권·신용 ETF",
    noteEn: "Bond and credit ETFs read alongside central-bank rates, inflation expectations and credit stress",
    issueId: "crink-bloc",
  },
  {
    id: "liquidity",
    labelKo: "유동성·은행",
    labelEn: "Liquidity & banks",
    ticker: "KRE·GS",
    noteKo: "달러 유동성·지역은행 스트레스와 함께 보는 금융주·ETF",
    noteEn: "Bank ETF and financial share read alongside dollar liquidity and regional-bank stress",
    issueId: "crink-bloc",
  },
  {
    id: "china-tech",
    labelKo: "중국 전략기업",
    labelEn: "China strategic",
    ticker: "BABA·BIDU·0700.HK·0981.HK·1211.HK·0883.HK·FXI",
    noteKo: "반도체 수출통제·남중국해·미중 관세·CRINK 사안과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside export controls, the South China Sea, US-China tariffs and CRINK issues",
    issueId: "taiwan-strait",
  },
  {
    id: "nuclear-power",
    labelKo: "원전·SMR",
    labelEn: "Nuclear & SMR",
    ticker: "CEG·VST·SMR·BWXT",
    noteKo: "원전·SMR·해군 원전 연료와 전력 수요 사안과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside nuclear power, SMRs, naval nuclear fuel and electricity demand",
    issueId: "allied-nuclear",
  },
  {
    id: "shipbuilding",
    labelKo: "조선·해양방산",
    labelEn: "Shipbuilding & naval",
    ticker: "HII·329180.KS·042660.KS",
    noteKo: "해군 함정·조선·해상 물류 사안과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside naval shipbuilding and maritime logistics",
    issueId: "crink-bloc",
  },
  {
    id: "grid-infra",
    labelKo: "전력망·데이터센터",
    labelEn: "Grid & data centres",
    ticker: "GEV·ETN·PWR·VRT",
    noteKo: "전력망·변압기·데이터센터 인프라 사안과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside power grids, transformers and data-centre infrastructure",
    issueId: "russia-ukraine",
  },
  {
    id: "critical-minerals",
    labelKo: "LNG·리튬·구리",
    labelEn: "LNG · lithium · copper",
    ticker: "LNG·ALB·FCX",
    noteKo: "에너지·핵심광물 공급망과 수출통제 사안과 함께 보는 산업군 참고 티커",
    noteEn: "Industry-group reference tickers read alongside energy, critical-mineral supply chains and export controls",
    issueId: "taiwan-strait",
  },
];

export function crinkAssetById(id: CrinkAssetId): CrinkAssetDef | undefined {
  return CRINK_ASSETS.find((a) => a.id === id);
}

/* ── 카드 공통 ─────────────────────────────────────────────── */

export type CrinkPrimarySource = { label: string; url: string };

/** 장문 심층 기사·리포트 링크 — URL은 모두 HTTP 200 응답을 확인한 것만 싣는다 */
export type CrinkDeepRead = {
  labelKo: string;
  labelEn: string;
  url: string;
  /** 매체·기관 짧은 이름 */
  source: string;
};

export type CrinkCardKind =
  | "nuclear"
  | "missile"
  | "cyber"
  | "maritime"
  | "sabotage"
  | "chip"
  | "leadership"
  | "trend";

export const CRINK_CARD_KIND_LABEL: Record<CrinkCardKind, { ko: string; en: string }> = {
  trend: { ko: "동향", en: "Trend" },
  nuclear: { ko: "핵", en: "Nuclear" },
  missile: { ko: "미사일", en: "Missile" },
  cyber: { ko: "사이버", en: "Cyber" },
  maritime: { ko: "해상", en: "Maritime" },
  sabotage: { ko: "사보타주", en: "Sabotage" },
  chip: { ko: "반도체·기술", en: "Chips & tech" },
  leadership: { ko: "지도부", en: "Leadership" },
};

export type CrinkWatchCard = {
  id: string;
  country: CrinkCountryId;
  kind: CrinkCardKind;
  titleKo: string;
  titleEn: string;
  /** 카드에 1~2줄로 줄여 싣는 요약 */
  oneLinerKo: string;
  oneLinerEn: string;
  lat: number;
  lng: number;
  placeKo: string;
  placeEn: string;
  photoId: string;
  /** 카드 번호 스탬프 — 사진 위 텔레메트리 오버레이에 쓴다 */
  stamp: string;
  /** 카드 기준 시점 YYYY-MM(또는 YYYY). 2025-01 이후는 최신 동향, 그 전은 참고 도감 */
  baseline: string;
  /** 장문 심층 기사·리포트 (HTTP 200 확인 URL만) */
  deepReads?: readonly CrinkDeepRead[];
  /** 첩보전 탭(ESPIONAGE_CARDS)의 연결 사건 id */
  espionageCardIds?: readonly string[];
  /** 이 거점 반경에서 0~5km 천층 지진을 같이 본다. 없으면 보지 않는다 */
  quakeKm?: number;
  /** 뉴스 제목·요약 매칭용 소문자 키워드 */
  keywords: readonly string[];
  assets: readonly CrinkAssetId[];
  confirmedKo: string;
  confirmedEn: string;
  unconfirmedKo: string;
  unconfirmedEn: string;
  primarySources: readonly CrinkPrimarySource[];
  /** 「심층 보고서로 분석」이 여는 장기 사안 */
  issueId: string;
  /** 미사일 사거리 지구본에 올릴 발사 거점이면 그 id */
  missileSiteId?: string;
};

/**
 * 나라 별 경보 사진 카드.
 * 문구는 "공개 자료가 지목한다" 수준으로 쓰고, 현재 상태(경보/정상/미확인)는
 * 이 카드가 아니라 `buildCrinkWatchBoard`가 실제 들어온 센서·뉴스로 정한다.
 */
export const CRINK_WATCH_CARDS: readonly CrinkWatchCard[] = [
  // ── 북한 ────────────────────────────────────────────────
  {
    id: "kp-yongbyon",
    country: "kp",
    kind: "nuclear",
    titleKo: "영변 핵단지",
    titleEn: "Yongbyon nuclear complex",
    oneLinerKo: "5MWe 원자로·재처리·농축 시설이 있는 곳으로 공개 자료가 지목합니다. 반경 25km 천층 지진과 열점을 같이 봅니다.",
    oneLinerEn: "Public sources identify the 5 MWe reactor, reprocessing and enrichment site here. Watching shallow quakes within 25 km and satellite heat.",
    lat: 39.8,
    lng: 125.754,
    placeKo: "평안북도 영변",
    placeEn: "Yongbyon, North Pyongan",
    photoId: "kp-yongbyon",
    stamp: "KP-01 · NUCLEAR",
    baseline: "2024",
    quakeKm: 25,
    keywords: ["yongbyon", "nyongbyon", "영변", "녕변"],
    assets: ["defense", "krwusd", "uranium", "nuclear-power"],
    confirmedKo: "공개 위성·IAEA 보고에서 5MWe 원자로와 재처리·농축 시설이 있는 곳으로 지목해 왔습니다.",
    confirmedEn: "Open satellite reporting and IAEA statements have identified the 5 MWe reactor, reprocessing and enrichment site here.",
    unconfirmedKo: "지금 가동 여부와 원료·농축도는 현장 확인이 없고, 보도·위성 판독 기준입니다.",
    unconfirmedEn: "Current operation and enrichment level are not field-verified; only reporting and imagery interpretation exist.",
    primarySources: [
      { label: "Wikipedia — Nyongbyon Nuclear Scientific Research Center", url: "https://en.wikipedia.org/wiki/Nyongbyon_Nuclear_Scientific_Research_Center" },
      { label: "38 North", url: "https://www.38north.org/" },
      { label: "IAEA — Iran/DPRK 검증 보도", url: "https://www.iaea.org/newscenter" },
    ],
    issueId: "dprk-nuclear",
  },
  {
    id: "kp-sohae",
    country: "kp",
    kind: "missile",
    titleKo: "동창리 서해위성발사장",
    titleEn: "Tongchang-ri / Sohae launch site",
    oneLinerKo: "위성·로켓과 대륙간탄도미사일 시험 발사가 보도된 발사장입니다. 항공·항해 경보와 열점을 같이 봅니다.",
    oneLinerEn: "Launch site cited in satellite, rocket and ICBM test reports. Watching air and maritime warnings and satellite heat.",
    lat: 39.6601,
    lng: 124.7053,
    placeKo: "평안북도 철산군 동창리",
    placeEn: "Tongchang-ri, Cholsan, North Pyongan",
    photoId: "kp-sohae",
    stamp: "KP-02 · LAUNCH",
    baseline: "2024",
    quakeKm: 15,
    keywords: ["sohae", "tongchang-ri", "동창리", "서해위성발사장", "서해 위성발사장"],
    assets: ["defense", "krwusd"],
    confirmedKo: "2012년 은하-3호 발사가 이곳에서 있었고, 위성·로켓 발사장으로 공개 자료가 일관되게 지목합니다.",
    confirmedEn: "The 2012 Unha-3 launch took place here, and public sources consistently identify the satellite and rocket launch site.",
    unconfirmedKo: "지금 다음 발사 일정과 기종은 공식 발표가 없으면 미확인입니다.",
    unconfirmedEn: "The next launch schedule and vehicle type remain unconfirmed unless officially announced.",
    primarySources: [
      { label: "Wikidata — Sohae Satellite Launching Station", url: "https://www.wikidata.org/wiki/Q377158" },
      { label: "CSIS Missile Threat — North Korea", url: "https://missilethreat.csis.org/country/dprk/" },
    ],
    issueId: "dprk-nuclear",
    missileSiteId: "kp-sohae",
  },
  {
    id: "kp-sunan-hwasong",
    country: "kp",
    kind: "missile",
    titleKo: "화성-17형 이동식 발사대",
    titleEn: "Hwasong-17 on mobile launcher",
    oneLinerKo: "평양 일대 열병식에서 공개된 대륙간탄도미사일용 이동식 발사대입니다. 발사 징후가 보이면 사거리 원을 지구본에 올립니다.",
    oneLinerEn: "Road-mobile launcher for an ICBM, shown at a Pyongyang parade. When launch indicators appear, the range ring goes onto the globe.",
    lat: 39.2239,
    lng: 125.67,
    placeKo: "평양 순안 일대",
    placeEn: "Sunan area, Pyongyang",
    photoId: "kp-hwasong17",
    stamp: "KP-03 · ICBM",
    baseline: "2024",
    keywords: ["hwasong-17", "hwasong 17", "화성-17", "화성 17", "hwasong-18", "화성-18", "icbm", "대륙간탄도미사일", "sunan", "순안"],
    assets: ["defense", "krwusd", "gold"],
    confirmedKo: "2020년 10월 열병식에서 화성-17형으로 지목된 이동식 발사대가 공개됐습니다.",
    confirmedEn: "A mobile launcher identified as Hwasong-17 was displayed at the October 2020 parade.",
    unconfirmedKo: "실전 배치 위치와 발사 준비 여부는 공개 발표만으로 확인되지 않습니다.",
    unconfirmedEn: "Operational deployment location and launch readiness are not confirmed by public statements alone.",
    primarySources: [
      { label: "CSIS Missile Threat — North Korea", url: "https://missilethreat.csis.org/country/dprk/" },
      { label: "Wikimedia Commons — Hwasong-17 (2020-10-10)", url: "https://commons.wikimedia.org/wiki/File:Hwasong17-20201010-KORN_Pyonyang-N323-2.jpg" },
    ],
    issueId: "dprk-nuclear",
    missileSiteId: "kp-sunan",
  },
  {
    id: "kp-pyongyang-parade",
    country: "kp",
    kind: "missile",
    titleKo: "북한 탄도미사일 열병식",
    titleEn: "North Korean ballistic missile parade",
    oneLinerKo: "새 탄종이 처음 드러나는 자리입니다. 열병식 보도가 잡히면 미사일 사거리 표와 대조합니다.",
    oneLinerEn: "Where new missile types first appear. When parade reports arrive, they are checked against the range table.",
    lat: 39.0194,
    lng: 125.7381,
    placeKo: "평양 김일성광장",
    placeEn: "Kim Il Sung Square, Pyongyang",
    photoId: "kp-missile-parade",
    stamp: "KP-04 · PARADE",
    baseline: "2024",
    keywords: ["parade", "열병식", "ballistic missile", "탄도미사일", "military parade", "군사 퍼레이드"],
    assets: ["defense"],
    confirmedKo: "2013년 전승절 열병식에 북한 탄도미사일이 공개됐습니다.",
    confirmedEn: "North Korean ballistic missiles were displayed at the 2013 Victory Day parade.",
    unconfirmedKo: "열병식에 나온 기종의 실전 성능은 시험 발사 기록과 별개로 확인해야 합니다.",
    unconfirmedEn: "The operational performance of parade items must be checked separately against test-launch records.",
    primarySources: [
      { label: "CSIS Missile Threat — North Korea", url: "https://missilethreat.csis.org/country/dprk/" },
      { label: "Wikimedia Commons — Victory Day 2013", url: "https://commons.wikimedia.org/wiki/File:North_Korea%27s_ballistic_missile_-_North_Korea_Victory_Day-2013_02.jpg" },
    ],
    issueId: "dprk-nuclear",
  },

  // ── 중국 ────────────────────────────────────────────────
  {
    id: "cn-fujian-carrier",
    country: "cn",
    kind: "maritime",
    titleKo: "항공모함 푸젠함",
    titleEn: "Aircraft carrier Fujian",
    oneLinerKo: "003형 전자기식 항모가 시험 항해와 비행갑판 운용 보도로 자주 나옵니다. 대만해협 주변 함정 동향과 같이 봅니다.",
    oneLinerEn: "The Type 003 carrier appears often in trial and flight-deck reports. Read together with ship movements around the Taiwan Strait.",
    lat: 31.354,
    lng: 121.737,
    placeKo: "상하이 장싱다오(강남조선소)",
    placeEn: "Changxingdao, Shanghai (Jiangnan Shipyard)",
    photoId: "cn-fujian",
    stamp: "CN-01 · CARRIER",
    baseline: "2024",
    keywords: ["fujian", "푸젠함", "푸젠", "type 003", "aircraft carrier", "항공모함", "carrier"],
    assets: ["tsmc", "defense", "china-tech", "shipbuilding"],
    confirmedKo: "003형 항모 푸젠함의 비행갑판과 함재기 관련 공개 영상·사진이 있습니다.",
    confirmedEn: "Public imagery of the Fujian's flight deck and carrier aircraft exists.",
    unconfirmedKo: "현재 작전 배치 위치와 전력화 완료 시점은 공식 발표가 없으면 미확인입니다.",
    unconfirmedEn: "Current deployment and the date of full operational capability are unconfirmed without an official statement.",
    primarySources: [
      { label: "Wikimedia Commons — Fujian flight deck", url: "https://commons.wikimedia.org/wiki/File:Chinese_aircraft_carrier_Fujian_flight_deck.jpg" },
      { label: "AMTI — CSIS", url: "https://amti.csis.org/" },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-taiwan-strait",
    country: "cn",
    kind: "maritime",
    titleKo: "대만해협",
    titleEn: "Taiwan Strait",
    oneLinerKo: "대만 국방부가 매일 공개하는 공중·해상 동향과 미·중 함정 통과 보도가 겹치는 해역입니다.",
    oneLinerEn: "Where Taiwan's daily military reporting and US–China transit reports overlap.",
    lat: 24.5,
    lng: 119.5,
    placeKo: "대만해협 중앙 수로",
    placeEn: "Taiwan Strait median line",
    photoId: "cn-taiwan-strait",
    stamp: "CN-02 · STRAIT",
    baseline: "2024",
    keywords: ["taiwan strait", "대만해협", "대만 해협", "adiz", "방공식별구역", "pla aircraft", "인민해방군", "중국군"],
    assets: ["tsmc", "defense", "shipping", "china-tech"],
    confirmedKo: "대만 국방부가 매일 중국군 항공기·함정 활동을 공개하고, 외국 군함 통과 때는 대만·미국 측 발표가 나옵니다.",
    confirmedEn: "Taiwan's defence ministry publishes daily PLA aircraft and ship activity, with statements when foreign warships transit.",
    unconfirmedKo: "단발 보도의 군함·잠수함 항적과 무장 상태는 각국 발표로 확인되지 않으면 미확인입니다.",
    unconfirmedEn: "Individual ship or submarine tracks and loadouts stay unconfirmed unless confirmed by official statements.",
    primarySources: [
      { label: "대만 국방부", url: "https://www.mnd.gov.tw/eng/" },
      { label: "INDOPACOM", url: "https://www.pacom.mil/" },
      { label: "CSIS ChinaPower", url: "https://chinapower.csis.org/" },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-matsu-cable",
    country: "cn",
    kind: "sabotage",
    titleKo: "마쭈·진먼 해저 인터넷 케이블",
    titleEn: "Matsu and Kinmen subsea internet cables",
    oneLinerKo: "대만 본섬과 섬 지역을 잇는 해저 통신선입니다. 케이블 보도가 나오면 IODA 통신 장애와 같은 시각으로 대조합니다.",
    oneLinerEn: "Subsea internet links between Taiwan's main island and outlying islands. Cable reports are checked against IODA outages.",
    lat: 26.151,
    lng: 119.927,
    placeKo: "마쭈 열도 해역",
    placeEn: "Matsu islands waters",
    photoId: "cn-taiwan-night",
    stamp: "CN-03 · CABLE",
    baseline: "2024",
    keywords: ["matsu", "마쭈", "kinmen", "진먼", "subsea cable", "해저케이블", "해저 케이블", "taiwan cable", "통신선"],
    assets: ["tsmc", "shipping", "shipbuilding", "grid-infra"],
    confirmedKo: "대만 정부는 마쭈·진먼과 본섬을 잇는 해저 인터넷 케이블의 단선 사고를 공개해 왔습니다.",
    confirmedEn: "Taiwan's authorities have publicly reported breaks in subsea internet cables linking Matsu and Kinmen to the main island.",
    unconfirmedKo: "단선의 원인이 어선 앵커인지 고의인지는 사건마다 조사 결과가 다르며, 배후는 공개 수사로 확인되지 않으면 미확인입니다.",
    unconfirmedEn: "Whether a break came from an anchor or deliberate action differs by case; attribution stays unconfirmed unless publicly investigated.",
    primarySources: [
      { label: "CSIS AMTI — Taiwan Strait", url: "https://amti.csis.org/" },
      { label: "Cloudflare Radar — Taiwan", url: "https://radar.cloudflare.com/traffic/tw" },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-jiuquan",
    country: "cn",
    kind: "missile",
    titleKo: "주취안 위성발사센터",
    titleEn: "Jiuquan Satellite Launch Center",
    oneLinerKo: "유인 우주선과 군사·정찰 위성 발사를 함께 하는 내륙 발사장입니다. 노선·NOTAM·발사 보도를 같이 봅니다.",
    oneLinerEn: "Inland launch site for crewed and military or reconnaissance satellites. Read together with NOTAMs and launch reports.",
    lat: 40.958,
    lng: 100.291,
    placeKo: "간쑤성 주취안",
    placeEn: "Jiuquan, Gansu",
    photoId: "cn-jiuquan",
    stamp: "CN-04 · LAUNCH",
    baseline: "2024",
    keywords: ["jiuquan", "주취안", "shenzhou", "선저우", "long march", "창정", "satellite launch", "위성 발사"],
    assets: ["defense", "tsmc"],
    confirmedKo: "주취안에서 선저우 유인 우주선과 여러 위성이 발사돼 왔습니다.",
    confirmedEn: "Jiuquan has launched Shenzhou crewed missions and numerous satellites.",
    unconfirmedKo: "발사체의 군사 임무 세부는 공식 발표가 없으면 미확인입니다.",
    unconfirmedEn: "Detailed military missions of the payload are not confirmed without official statements.",
    primarySources: [
      { label: "CASC — China Aerospace", url: "https://www.spacechina.com/" },
      { label: "Wikimedia Commons — Jiuquan launch tower", url: "https://commons.wikimedia.org/wiki/File:Jiuquan_Satellite_Launch_Center_main_launch_tower.JPG" },
    ],
    issueId: "taiwan-strait",
    missileSiteId: "cn-jiuquan",
  },
  {
    id: "cn-yumen-silo",
    country: "cn",
    kind: "missile",
    titleKo: "위먼 사일로군",
    titleEn: "Yumen silo field",
    oneLinerKo: "위성 판독으로 약 119기 사일로가 지목된 곳입니다. 공식 확인은 아니며, 로켓군 발사 거점 사거리 원을 여기서 띄웁니다.",
    oneLinerEn: "Imagery analysis points to roughly 119 silos here, not officially confirmed. Range rings for Rocket Force sites start from here.",
    lat: 40.13,
    lng: 96.44,
    placeKo: "간쑤성 위먼",
    placeEn: "Yumen, Gansu",
    photoId: "cn-parade",
    stamp: "CN-05 · SILO",
    baseline: "2024",
    keywords: ["yumen", "위먼", "silo", "사일로", "df-41", "dongfeng", "둥펑", "rocket force", "로켓군"],
    assets: ["defense", "tsmc"],
    confirmedKo: "상업 위성 판독으로 위먼 일대에 대규모 사일로군이 확인됐다는 연구기관 발표가 있었습니다.",
    confirmedEn: "Research groups published imagery analyses identifying a large silo field near Yumen.",
    unconfirmedKo: "사일로 수와 탑재 탄종은 공식 확인이 아닌 위성 판독 추정입니다.",
    unconfirmedEn: "Silo counts and missile types are imagery-based estimates, not official confirmations.",
    primarySources: [
      { label: "CSIS Missile Threat — China", url: "https://missilethreat.csis.org/country/china/" },
      { label: "FAS — Nuclear Notebook", url: "https://thebulletin.org/nuclear-notebook/" },
    ],
    issueId: "taiwan-strait",
    missileSiteId: "cn-yumen-silo",
  },

  // ── 러시아 ──────────────────────────────────────────────
  {
    id: "ru-severodvinsk",
    country: "ru",
    kind: "maritime",
    titleKo: "세베로드빈스크 세브마시·야센급",
    titleEn: "Severodvinsk / Sevmash (Yasen-class)",
    oneLinerKo: "북방함대 핵잠수함과 야센급이 건조되는 조선소입니다. 함정 진수·시험 항해와 AIS·위성 보도를 같이 봅니다.",
    oneLinerEn: "Shipyard building Northern Fleet submarines and Yasen-class boats. Read together with launch, sea-trial and satellite reports.",
    lat: 64.5667,
    lng: 39.8667,
    placeKo: "아르한겔스크주 세베로드빈스크",
    placeEn: "Severodvinsk, Arkhangelsk Oblast",
    photoId: "ru-severodvinsk",
    stamp: "RU-01 · SSBN/SSN",
    baseline: "2024",
    keywords: ["severodvinsk", "세베로드빈스크", "sevmash", "세브마시", "yasen", "야센", "submarine", "잠수함", "북방함대"],
    assets: ["defense", "shipbuilding"],
    confirmedKo: "야센급 핵잠수함 K-560 세베로드빈스크가 북방함대에서 운용되는 사진·보도가 공개돼 있습니다.",
    confirmedEn: "Public photos and reporting show the Yasen-class K-560 Severodvinsk in service with the Northern Fleet.",
    unconfirmedKo: "신형 잠수함의 진수·배치는 공식 발표와 위성 판독을 대조해야 하며, 단독 보도만으로는 미확인입니다.",
    unconfirmedEn: "New submarine launches and deployments need official statements checked against imagery; single reports stay unconfirmed.",
    primarySources: [
      { label: "Russian Ministry of Defence", url: "https://eng.mil.ru/" },
      { label: "Wikimedia Commons — K-560 Severodvinsk", url: "https://commons.wikimedia.org/wiki/File:%D0%9A-560_%C2%AB%D0%A1%D0%B5%D0%B2%D0%B5%D1%80%D0%BE%D0%B4%D0%B2%D0%B8%D0%BD%D1%81%D0%BA%C2%BB.jpg" },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ru-plesetsk",
    country: "ru",
    kind: "missile",
    titleKo: "플레세츠크 우주기지",
    titleEn: "Plesetsk Cosmodrome",
    oneLinerKo: "야르스·사르마트 등 전략미사일 시험 발사가 알려진 곳입니다. 발사 보도가 잡히면 사거리 원을 지구본에 띄웁니다.",
    oneLinerEn: "Site of reported strategic missile tests including Yars and Sarmat. When launch reports arrive, range rings go onto the globe.",
    lat: 62.9256,
    lng: 40.5778,
    placeKo: "아르한겔스크주 플레세츠크",
    placeEn: "Plesetsk, Arkhangelsk Oblast",
    photoId: "ru-plesetsk",
    stamp: "RU-02 · ICBM",
    baseline: "2024",
    keywords: ["plesetsk", "플레세츠크", "yars", "야르스", "sarmat", "사르마트", "icbm", "대륙간탄도미사일", "strategic missile"],
    assets: ["defense", "gold"],
    confirmedKo: "러시아 국방부는 플레세츠크에서 야르스 대륙간탄도미사일 시험 발사를 공개한 바 있습니다.",
    confirmedEn: "Russia's defence ministry has publicized Yars ICBM test launches from Plesetsk.",
    unconfirmedKo: "새 탄종의 시험 성공 여부와 배치는 러시아 발표만 있으면 그 발표 기준으로 적습니다.",
    unconfirmedEn: "Success and deployment of new types are recorded as claimed by Russia when only its statements exist.",
    primarySources: [
      { label: "Russian Ministry of Defence", url: "https://eng.mil.ru/" },
      { label: "CSIS Missile Threat — Russia", url: "https://missilethreat.csis.org/country/russia/" },
    ],
    issueId: "russia-ukraine",
    missileSiteId: "ru-plesetsk",
  },
  {
    id: "ru-novaya-zemlya",
    country: "ru",
    kind: "nuclear",
    titleKo: "노바야젬랴 핵시험장",
    titleEn: "Novaya Zemlya test site",
    oneLinerKo: "소련 시절 핵실험이 있던 북극 열도입니다. 반경 150km 천층 지진과 로가체보 기지 열점을 같이 봅니다.",
    oneLinerEn: "Arctic archipelago used for Soviet-era nuclear tests. Watching shallow quakes within 150 km and heat at Rogachevo air base.",
    lat: 73.6406,
    lng: 54.58,
    placeKo: "노바야젬랴 미추시하만",
    placeEn: "Mityushikha Bay, Novaya Zemlya",
    photoId: "ru-novaya",
    stamp: "RU-03 · TEST SITE",
    baseline: "2024",
    quakeKm: 150,
    keywords: ["novaya zemlya", "노바야젬랴", "노바야 젬랴", "mityushikha", "미추시하", "nuclear test", "핵시험", "로가체보", "rogachevo"],
    assets: ["defense", "gold", "uranium", "nuclear-power"],
    confirmedKo: "소련 시절 이곳에서 핵실험이 있었고, 러시아가 시험장으로 유지하는 것으로 공개 자료가 지목합니다.",
    confirmedEn: "Soviet-era nuclear tests took place here, and public sources identify it as a maintained Russian test site.",
    unconfirmedKo: "최근 천층 지진이 인공 기인인지 자연 지진인지는 USGS 값만으로 판정하지 않습니다.",
    unconfirmedEn: "Whether a recent shallow quake is artificial or natural is not judged from USGS values alone.",
    primarySources: [
      { label: "Wikipedia — Mityushikha Bay", url: "https://en.wikipedia.org/wiki/Mityushikha_Bay" },
      { label: "CTBTO — Preparatory Commission", url: "https://www.ctbto.org/" },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ru-baltic-sabotage",
    country: "ru",
    kind: "sabotage",
    titleKo: "발트해 해저 인프라·GPS 교란",
    titleEn: "Baltic undersea links and GPS interference",
    oneLinerKo: "가스관·전력·통신 케이블 사고와 항공 GPS 교란 보고가 겹치는 해역입니다. 배후는 조사 결과가 확인되기 전까지 미확인입니다.",
    oneLinerEn: "Where pipeline, power and data cable incidents overlap with GPS interference reports. Attribution stays unconfirmed until investigations say so.",
    lat: 57.6,
    lng: 20.0,
    placeKo: "발트해 중부(고틀란드 동쪽)",
    placeEn: "Central Baltic (east of Gotland)",
    photoId: "ru-nordstream",
    stamp: "RU-04 · HYBRID",
    baseline: "2024",
    keywords: ["baltic", "발트", "nord stream", "노르트스트림", "estlink", "에스트링크", "balticconnector", "케이블", "cable", "gps jamming", "gps 교란", "gps 스푸핑", "칼리닌그라드", "에스토니아", "핀란드"],
    assets: ["gas", "defense", "shipping", "shipbuilding", "grid-infra"],
    confirmedKo: "2022년 노르트스트림 가스관 손상과 발트해 해저 전력·통신 케이블 사고, 이 지역 항공기 GPS 교란 보고가 공개돼 있습니다.",
    confirmedEn: "Public reports document the 2022 Nord Stream damage, Baltic power and data cable incidents, and aircraft GPS interference in the region.",
    unconfirmedKo: "사고 배후와 의도는 각국 조사 결과가 나오기 전까지 미확인이며, 같은 시각의 다른 관측만 나란히 놓습니다.",
    unconfirmedEn: "Attribution and intent remain unconfirmed until national investigations report; only observations from the same time are placed side by side.",
    primarySources: [
      { label: "NATO — Baltic Sentry", url: "https://www.nato.int/" },
      { label: "Chatham House", url: "https://www.chathamhouse.org/" },
      { label: "Wikimedia Commons — Nord Stream pipe", url: "https://commons.wikimedia.org/wiki/File:Nord_Stream_pipe_in_Kotka.jpg" },
    ],
    issueId: "russia-ukraine",
  },

  // ── 이란 ────────────────────────────────────────────────
  {
    id: "ir-natanz",
    country: "ir",
    kind: "nuclear",
    titleKo: "나탄즈 농축시설",
    titleEn: "Natanz enrichment site",
    oneLinerKo: "우라늄 농축 시설로 공개 자료가 지목합니다. 반경 25km 천층 지진과 열점·통신 장애를 같이 봅니다.",
    oneLinerEn: "Identified by public sources as a uranium enrichment site. Watching shallow quakes within 25 km, heat and network outages.",
    lat: 33.725,
    lng: 51.725,
    placeKo: "이스파한주 나탄즈",
    placeEn: "Natanz, Isfahan Province",
    photoId: "ir-natanz",
    stamp: "IR-01 · ENRICHMENT",
    baseline: "2024",
    quakeKm: 25,
    keywords: ["natanz", "나탄즈", "enrichment", "농축", "centrifuge", "원심분리기"],
    assets: ["oil", "defense", "gold", "uranium", "nuclear-power"],
    confirmedKo: "IAEA와 공개 위성 자료가 나탄즈에 지하 농축동과 관련 시설이 있다고 지목해 왔습니다.",
    confirmedEn: "IAEA and open satellite reporting have identified underground enrichment halls and related facilities at Natanz.",
    unconfirmedKo: "농축도와 원심분리기 가동 대수는 IAEA 사찰이 제한되면 미확인입니다.",
    unconfirmedEn: "Enrichment levels and centrifuge counts stay unconfirmed when IAEA inspections are limited.",
    primarySources: [
      { label: "IAEA — Iran", url: "https://www.iaea.org/newscenter/focus/iran" },
      { label: "CSIS Missile Threat — Iran", url: "https://missilethreat.csis.org/country/iran/" },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-pickaxe",
    country: "ir",
    kind: "nuclear",
    titleKo: "픽액스 마운틴(콜랑가즈라)",
    titleEn: "Pickaxe Mountain (Kuh-e Kolang Gaz La)",
    oneLinerKo: "나탄즈 인근 산악 지대의 터널 공사가 위성사진으로 보도됐습니다. 새 시설의 용도는 공식 확인이 없으면 미확인입니다.",
    oneLinerEn: "Satellite imagery has shown tunnel construction in the mountains near Natanz. The purpose stays unconfirmed without official confirmation.",
    lat: 33.62,
    lng: 51.55,
    placeKo: "이스파한주 카르카스 산맥(근사 좌표)",
    placeEn: "Karkas mountains, Isfahan (approximate)",
    photoId: "ir-pickaxe",
    stamp: "IR-02 · MOUNTAIN",
    baseline: "2026-11",
    quakeKm: 30,
    keywords: ["pickaxe", "kolang", "콜랑", "픽액스", "karkas", "카르카스"],
    assets: ["oil", "defense", "uranium", "nuclear-power"],
    confirmedKo: "2026년 11월 센티널-2 위성사진에 콜랑가즈라 산의 터널 입구와 도로가 담겼습니다.",
    confirmedEn: "A November 2026 Sentinel-2 image shows tunnel entrances and roads at Kuh-e Kolang Gaz La.",
    unconfirmedKo: "시설 용도와 핵 관련 여부는 IAEA·이란 당국의 확인이 없으면 미확인입니다. 좌표는 공개 위치 기준 근사치입니다.",
    unconfirmedEn: "The facility's purpose and nuclear link remain unconfirmed without IAEA or Iranian confirmation; coordinates are approximate.",
    primarySources: [
      { label: "Copernicus Sentinel-2 이미지 (Wikimedia Commons)", url: "https://commons.wikimedia.org/wiki/File:Pickaxe_Mountain_(Kuh-e_Kolang_Gaz_La),_Sentinel-2,_2026-11-27.png" },
      { label: "IAEA — Iran", url: "https://www.iaea.org/newscenter/focus/iran" },
    ],
    deepReads: [
      {
        labelKo: "IAEA 이란 사찰·검증 보고서 (GOV/2026/33)",
        labelEn: "IAEA safeguards report on Iran (GOV/2026/33)",
        url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf",
        source: "IAEA",
      },
      {
        labelKo: "이란 군사력 재건 막기 (CSIS, 2026-06-23)",
        labelEn: "Preventing Iran's military reconstitution",
        url: "https://www.csis.org/analysis/preventing-irans-military-reconstitution",
        source: "CSIS",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-kharg",
    country: "ir",
    kind: "maritime",
    titleKo: "하르그섬 원유 수출기지",
    titleEn: "Kharg Island oil terminal",
    oneLinerKo: "이란 원유 수출의 핵심 섬 터미널입니다. 유조선 AIS와 그림자 유조선단 보도가 겹치는 곳입니다.",
    oneLinerEn: "The main oil export terminal island. Where tanker AIS and shadow-fleet reporting overlap.",
    lat: 29.245,
    lng: 50.31,
    placeKo: "페르시아만 하르그섬",
    placeEn: "Kharg Island, Persian Gulf",
    photoId: "ir-kharg",
    stamp: "IR-03 · OIL",
    baseline: "2024",
    keywords: ["kharg", "하르그", "khark", "oil terminal", "원유 수출", "tanker", "유조선"],
    assets: ["oil", "shipping", "shipbuilding"],
    confirmedKo: "하르그섬은 이란 원유 수출의 주요 터미널로 공개 자료와 위성사진이 가리킵니다.",
    confirmedEn: "Kharg Island is identified by public sources and satellite imagery as Iran's main oil export terminal.",
    unconfirmedKo: "선적량과 그림자 유조선단의 실제 원산지·귀속은 AIS와 구매자 공시가 확인되지 않으면 미확인입니다.",
    unconfirmedEn: "Loading volumes and actual origin or ownership of shadow tankers stay unconfirmed without AIS and buyer disclosures.",
    primarySources: [
      { label: "IMF PortWatch", url: "https://portwatch.imf.org/" },
      { label: "EIA — Iran", url: "https://www.eia.gov/international/analysis/country/IRN" },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-hormuz",
    country: "ir",
    kind: "maritime",
    titleKo: "호르무즈 해협",
    titleEn: "Strait of Hormuz",
    oneLinerKo: "세계 원유·LNG 물동량이 지나는 관문입니다. 해협 통과 보도·UKMTO·PortWatch 입항량을 같이 봅니다.",
    oneLinerEn: "The chokepoint for global oil and LNG. Read together with transit reports, UKMTO and PortWatch port calls.",
    lat: 26.57,
    lng: 56.25,
    placeKo: "이란-오만 호르무즈 해협",
    placeEn: "Strait of Hormuz, Iran–Oman",
    photoId: "ir-hormuz",
    stamp: "IR-04 · CHOKEPOINT",
    baseline: "2024",
    keywords: ["hormuz", "호르무즈", "strait of hormuz", "tanker seizure", "유조선 나포", "해협 통과"],
    assets: ["oil", "gas", "shipping", "gold"],
    confirmedKo: "호르무즈 해협은 전 세계 해상 원유의 상당 부분이 지나는 통로로 공개 기관 자료가 적고 있습니다.",
    confirmedEn: "Public agency reports describe the Strait of Hormuz as a passage for a significant share of seaborne oil.",
    unconfirmedKo: "봉쇄·나포 보도의 실제 지속 기간과 배후는 선주·해운 기관 확인이 없으면 미확인입니다.",
    unconfirmedEn: "Actual duration and responsibility for closure or seizure reports stay unconfirmed without shipowner or maritime agency confirmation.",
    primarySources: [
      { label: "UKMTO", url: "https://www.ukmto.org/" },
      { label: "IMF PortWatch", url: "https://portwatch.imf.org/" },
      { label: "EIA — Strait of Hormuz", url: "https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints" },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-bushehr",
    country: "ir",
    kind: "nuclear",
    titleKo: "부셰르 원자력발전소",
    titleEn: "Bushehr nuclear power plant",
    oneLinerKo: "이란의 첫 원자력발전소입니다. IAEA 사찰과 방공·공습 보도가 겹치면 반경 25km 천층 지진을 같이 봅니다.",
    oneLinerEn: "Iran's first nuclear power plant. When IAEA monitoring and air-defence or strike reports overlap, shallow quakes within 25 km are checked.",
    lat: 28.83,
    lng: 50.886,
    placeKo: "부셰르주 부셰르",
    placeEn: "Bushehr, Bushehr Province",
    photoId: "ir-bushehr",
    stamp: "IR-05 · NPP",
    baseline: "2024",
    quakeKm: 25,
    keywords: ["bushehr", "부셰르", "nuclear power plant", "원자력발전소"],
    assets: ["oil", "defense", "uranium", "nuclear-power"],
    confirmedKo: "부셰르 1호기는 IAEA 사찰 아래 가동 중인 원자력발전소로 공개 자료가 지목합니다.",
    confirmedEn: "Public sources identify Bushehr Unit 1 as an operating nuclear power plant under IAEA monitoring.",
    unconfirmedKo: "시설 피해 여부와 정전·가동 중단은 이란 당국·IAEA가 확인하기 전까지 미확인입니다.",
    unconfirmedEn: "Damage, outages or shutdowns stay unconfirmed until Iranian authorities or the IAEA confirm them.",
    primarySources: [
      { label: "IAEA — Bushehr", url: "https://www.iaea.org/newscenter/focus/iran" },
      { label: "Wikimedia Commons — Bushehr NPP (IAEA)", url: "https://commons.wikimedia.org/wiki/File:Bushehr_NPP_(04710033).jpg" },
    ],
    issueId: "iran-hormuz",
  },
  // ── AI 사이버 해킹 / AI-enabled Cyber Ops (2026-12-20) ────────
  // 귀속·기법은 공개 보안기관·위협인텔 보고서 기준이며 확정 판결이 아니다.
  {
    id: "cn-ai-cyber",
    country: "cn",
    kind: "cyber",
    titleKo: "중국 연계 APT의 AI 자동 공격",
    titleEn: "China-linked APTs using AI automation",
    oneLinerKo:
      "공개 위협인텔 보고서는 중국 연계 행위자가 에이전트형 AI 침투 도구와 AI 정책 전문가 피싱에 AI를 악용한다고 적습니다.",
    oneLinerEn:
      "Public threat-intelligence reports describe China-linked actors abusing agentic AI attack tools and AI-themed phishing against AI policy experts.",
    lat: 39.9042,
    lng: 116.4074,
    placeKo: "베이징",
    placeEn: "Beijing",
    photoId: "cn-ai-cyber",
    stamp: "CN-06 · CYBER",
    baseline: "2026-12",
    keywords: [
      "artex",
      "storm-0940",
      "ta419",
      "ai cyberattack",
      "ai cyberattacks",
      "ai-fueled cyber",
      "ai-enabled cyber",
      "ai hacking",
      "ai hacking wave",
      "ai phishing",
      "ai-generated malware",
      "agentic ai",
      "prompt injection",
      "terminator bot",
      "chinese ai tool",
    ],
    assets: ["tsmc", "defense", "cyber", "grid-infra", "china-tech"],
    confirmedKo:
      "마이크로소프트 위협인텔은 2026-10-21 보고서에서 중국 연계 Storm-0940이 에이전트형 AI 침투 도구 ARTEX로 다국적 기관을 겨낭하고 커넥트와이즈 공급망 침해에 관여했다고 평가했습니다. 2026-11-25 보고서에서는 Storm-0940·Onyx Sleet·Pearl Sleet·Crystal Typhoon·Salt Typhoon 등이 ARTEX를 도구 체계에 넣었다고 밝혔습니다. 프루프포인트는 2026-10-01 보고서에서 중국 연계 TA419가 AI 정책 전문가를 겨낭해 백악관 OSTP·앤스로픽 인사를 사칭한 자격증명 피싱을 했다고 밝혔습니다.",
    confirmedEn:
      "On 21 October 2026 Microsoft Threat Intelligence assessed that China-state-aligned Storm-0940 used the agentic AI tool ARTEX against multinational organizations and in the ConnectWise supply chain compromise. Its 25 November 2026 report said Storm-0940, Onyx Sleet, Pearl Sleet, Crystal Typhoon and Salt Typhoon had added ARTEX to their tooling. On 1 October 2026 Proofpoint reported China-aligned TA419 ran credential phishing against AI policy experts while impersonating a former White House OSTP official and an Anthropic employee.",
    unconfirmedKo:
      "이 보고서들은 보안기업·위협인텔 평가이며 정부 확정 귀속이나 법원 판결이 아닙니다. ARTEX 사용과 피해 범위는 사건마다 추가 확인이 필요합니다.",
    unconfirmedEn:
      "These are security-vendor and threat-intelligence assessments, not a government attribution or a court finding. ARTEX use and the scope of each compromise need independent confirmation.",
    primarySources: [
      {
        label: "Microsoft — Storm-0940 ARTEX 공급망 침해 (2026-10-21)",
        url: "https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/",
      },
      {
        label: "Microsoft — ARTEX 위협 분석 (2026-11-25)",
        url: "https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/",
      },
      {
        label: "Proofpoint — TA419 AI 정책 피싱 (2026-10-01)",
        url: "https://www.proofpoint.com/us/blog/threat-insight/hallucinating-credibility-china-aligned-ta419-impersonates-its-way-us-ai-policy",
      },
    ],
    deepReads: [
      {
        labelKo: "Storm-0940의 ARTEX 활용과 커넥트와이즈 공급망 침해 (2026-10-21)",
        labelEn: "Storm-0940 uses ARTEX in ConnectWise supply chain compromise",
        url: "https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/",
        source: "Microsoft Security Blog",
      },
      {
        labelKo: "방어자가 알아야 할 ARTEX — 에이전트형 AI 악용 (2026-11-25)",
        labelEn: "What defenders need to know about ARTEX",
        url: "https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/",
        source: "Microsoft Security Blog",
      },
      {
        labelKo: "중국 연계 TA419, 미국 AI 정책권 사칭 피싱",
        labelEn: "China-aligned TA419 impersonates its way into US AI policy circles",
        url: "https://www.proofpoint.com/us/blog/threat-insight/hallucinating-credibility-china-aligned-ta419-impersonates-its-way-us-ai-policy",
        source: "Proofpoint",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "ru-ai-cyber",
    country: "ru",
    kind: "cyber",
    titleKo: "러시아 연계 APT의 LLM·AI 에이전트 침투",
    titleEn: "Russia-linked APTs using LLMs and AI agents",
    oneLinerKo:
      "앤스로픽·위드시큐어 보고서는 러시아 연계 행위자가 LLM과 AI 에이전트로 정찰·피싱·침투·악성코드 작성을 자동화했다고 적습니다.",
    oneLinerEn:
      "Anthropic and WithSecure reports say Russia-linked actors automated reconnaissance, phishing, intrusion and malware development with LLMs and AI agents.",
    lat: 55.7558,
    lng: 37.6173,
    placeKo: "모스크바",
    placeEn: "Moscow",
    photoId: "ru-ai-cyber",
    stamp: "RU-05 · CYBER",
    baseline: "2026-12",
    keywords: [
      "midnight blizzard",
      "apt29",
      "apt28",
      "sandworm",
      "greyvibe",
      "promptsteal",
      "llm-powered",
      "llm-assisted",
      "claude agents",
      "ai-driven cyberattack",
      "ai-driven russian",
      "ai-enabled cyber",
      "ai hacking",
      "deepfake",
      "ai phishing",
    ],
    assets: ["defense", "oil", "cyber", "grid-infra"],
    confirmedKo:
      "더 레코드는 2026-09-11 앤스로픽 보고서를 인용해 미드나이트 블리자드(APT29·SVR 연계 공개 귀속)와 일치하는 행위자가 클로드 기반 AI 에이전트로 정찰·피싱·침투·데이터 탈취를 자동화했다고 보도했습니다. 위드시큐어는 2026-05-28 보고서에서 우크라이나 표적 그룹 GREYVIBE가 생성형 AI·LLM을 작전 전반에 체계적으로 활용했고 LegionRelay 악성코드가 LLM 지원으로 개발됐을 가능성이 있다고 평가했습니다. 키이우 인디펜던트는 2026-12-14 퀴리움 조사에서 러시아어 DSR 제어판이 DeepSeek·GLM·Qwen 모델을 묶어 키이우 인디펜던트 등 118곳을 공격했다고 보도했습니다.",
    confirmedEn:
      "On 11 September 2026 The Record cited an Anthropic report saying activity consistent with Midnight Blizzard (publicly attributed to APT29/SVR) automated reconnaissance, phishing, intrusion and data theft with Claude-based AI agents. On 28 May 2026 WithSecure reported that the Ukraine-targeting group GREYVIBE systematically used generative AI and LLMs across its operations and that LegionRelay was likely developed with LLM assistance. On 14 December 2026 the Kyiv Independent reported a Qurium investigation finding a Russian-language DSR control panel that combined DeepSeek, GLM and Qwen models to attack the Kyiv Independent and 117 other entities.",
    unconfirmedKo:
      "앤스로픽·위드시큐어·퀴리움의 기업·비영리 조사 평가이며 정부 확정 귀속이 아닙니다. 미드나이트 블리자드 연계는 공개 보도와 일치한다는 기업 평가입니다.",
    unconfirmedEn:
      "These are corporate and NGO research assessments, not a government attribution. The Midnight Blizzard link is a company assessment of consistency with public reporting.",
    primarySources: [
      {
        label: "The Record — 앤스로픽, 러시아 연계 해커의 Claude 악용 (2026-09-11)",
        url: "https://therecord.media/anthropic-russia-hackers-claude",
      },
      {
        label: "WithSecure — GREYVIBE AI 활용 분석 (2026-05-28)",
        url: "https://www.withsecure.com/en/resources-hub/w-labs/greyvibe/",
      },
      {
        label: "Kyiv Independent — AI 주도 러시아 사이버 공격 조사 (2026-12-14)",
        url: "https://kyivindependent.com/inside-the-ai-driven-russian-cyberattack-on-kyiv-independent-other-targets/",
      },
    ],
    deepReads: [
      {
        labelKo: "앤스로픽, 러시아 연계 해커의 Claude 악용 관측 (2026-09-11)",
        labelEn: "Anthropic caught Russia-linked spies using Claude in hacking operations",
        url: "https://therecord.media/anthropic-russia-hackers-claude",
        source: "The Record",
      },
      {
        labelKo: "방어자가 알아야 할 ARTEX (2026-11-25)",
        labelEn: "What defenders need to know about ARTEX",
        url: "https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/",
        source: "Microsoft Security Blog",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "ir-ai-cyber",
    country: "ir",
    kind: "cyber",
    titleKo: "이란 연계 수도시설 공격과 AI 작성 가능성",
    titleEn: "Iran-linked water utility attack and likely AI-written malware",
    oneLinerKo:
      "드라고스는 미국 수도 유틸리티 100곳 이상 공격에 쓰인 TURNTAG가 단순하지만 LLM로 작성됐을 가능성이 있다고 분석했습니다.",
    oneLinerEn:
      "Dragos analysed TURNTAG, used against more than 100 U.S. water utilities, as simple but likely written with an LLM.",
    lat: 35.6892,
    lng: 51.389,
    placeKo: "테헤란",
    placeEn: "Tehran",
    photoId: "ir-ai-cyber",
    stamp: "IR-06 · CYBER",
    baseline: "2026-12",
    keywords: [
      "turntag",
      "struvite",
      "cyberav3ngers",
      "apt33",
      "apt34",
      "ai-coded",
      "ai-written",
      "likely ai-coded",
      "llm-assisted",
      "ai-generated malware",
      "ai-enabled cyber",
      "ai cyberattack",
      "water utilities",
    ],
    assets: ["oil", "gas", "cyber", "grid-infra"],
    confirmedKo:
      "와이어드는 2026-12-09 드라고스 분석을 인용해 7월 미국 수도 유틸리티 100곳 이상을 겨낭한 공격에 TURNTAG가 쓰였고, 코드 주석 스타일로 볼 때 LLM이 작성에 관여했을 가능성이 있다고 보도했습니다. 같은 보도에서 드라고스는 이 악성코드 사용을 STRUVITE로 명명했고, 미국 정부는 7월 공격을 이란 연계 해커로 귀속했으며 CyberAv3ngers가 책임을 주장했습니다. 드라고스는 정부·업계 보고서가 겹치는 이란 연계 활동을 언급했지만 국가나 CyberAv3ngers 연계를 입증하지는 않았습니다.",
    confirmedEn:
      "On 9 December 2026 WIRED cited Dragos analysis that TURNTAG was used in the July attacks on more than 100 U.S. water utilities and that its code-comment style suggests an LLM likely helped write it. The report said Dragos named the malware user STRUVITE, the U.S. government attributed the July attacks to Iran-linked hackers and CyberAv3ngers claimed responsibility. Dragos noted overlapping Iranian-affiliated activity in government and industry reporting but did not establish a state or CyberAv3ngers link.",
    unconfirmedKo:
      "LLM 관여는 가능성 평가이며 코드 작성 비중을 측정한 근거는 공개되지 않았습니다. 기업 분석은 국가 귀속 단정이 아닙니다.",
    unconfirmedEn:
      "The LLM involvement is a likelihood assessment; no public measurement of how much code a model wrote exists. The vendor analysis is not a state-attribution finding.",
    primarySources: [
      {
        label: "WIRED — 이란 수도시설 공격 악성코드와 AI 작성 가능성 (2026-12-09)",
        url: "https://www.wired.com/story/the-malware-iran-used-to-hack-us-water-utilities-was-disruptive-simple-and-likely-ai-coded/",
      },
      {
        label: "DataBreaches.Net — 드라고스 TURNTAG 분석 정리 (2026-12-09)",
        url: "https://databreaches.net/2026/12/09/dragos-says-irans-water-utility-malware-was-simple-and-likely-ai-written/",
      },
    ],
    deepReads: [
      {
        labelKo: "이란 수도시설 공격 악성코드, AI 작성 가능성 (2026-12-09)",
        labelEn: "The malware Iran used to hack US water utilities was likely AI-coded",
        url: "https://www.wired.com/story/the-malware-iran-used-to-hack-us-water-utilities-was-disruptive-simple-and-likely-ai-coded/",
        source: "WIRED",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "kp-ai-cyber",
    country: "kp",
    kind: "cyber",
    titleKo: "북한 연계 딥페이크 화상회의·AI 신분 위장",
    titleEn: "North Korea-linked deepfake video calls and AI identity fraud",
    oneLinerKo:
      "FBI는 북한 연계 행위자가 탈취한 웹캠 영상과 SI(초지능) 딥페이크로 가짜 화상회의를 열어 4억 달러 넘게 탈취했다고 경보했습니다.",
    oneLinerEn:
      "The FBI warned that North Korea-linked actors staged fake video calls with stolen webcam footage and SI-generated deepfakes to steal over $400 million.",
    lat: 39.0392,
    lng: 125.7625,
    placeKo: "평양",
    placeEn: "Pyongyang",
    photoId: "kp-ai-cyber",
    stamp: "KP-05 · CYBER",
    baseline: "2026-12",
    keywords: [
      "facestealer",
      "bluenoroff",
      "apt38",
      "lazarus",
      "kimsuky",
      "sapphire sleet",
      "unc1069",
      "deepfake video calls",
      "deepfake meetings",
      "si deepfake",
      "ai identity fraud",
      "ai-generated phishing",
      "ai phishing",
      "ai-enabled cyber",
      "ai hacking",
      "딥페이크",
    ],
    assets: ["defense", "krwusd", "cyber"],
    confirmedKo:
      "FBI IC3는 2026-11-12 FLASH(AC-111226-MS)에서 북한 연계 행위자(Sapphire Sleet·UNC1069·APT38·BlueNoroff 등)가 가짜 Zoom·Teams 화상회의로 약 18개월간 4억 달러 이상의 암호화폐를 탈취했다고 밝혔습니다. 같은 FLASH는 900개 넘는 피해자 웹캠 영상을 재생하고, 유명 인사 사진으로 SI(초지능) 딥페이크 영상을 만들어 신뢰를 얻은 뒤 악성코드를 설치하게 했다고 적었습니다. FLASH는 오픈소스 자바스크립트 라이브러리 관리자를 가짜 Teams 통화로 유인해 악성 의존성을 심으려 한 시도도 적었습니다.",
    confirmedEn:
      "In FLASH AC-111226-MS dated 12 November 2026, the FBI IC3 said North Korea-linked actors (Sapphire Sleet, UNC1069, APT38, BlueNoroff and others) stole more than $400 million in cryptocurrency over about 18 months through fake Zoom and Teams video calls. It said they played webcam footage of over 900 victims and used SI-generated deepfake videos of prominent figures to gain trust before leading targets to install malware. The FLASH also described an attempt to lure an open-source JavaScript library maintainer into a fake Teams call to plant malicious dependencies.",
    unconfirmedKo:
      "FBI 경보는 수사·수집 기반 평가이며 법원 판결이 아닙니다. 딥페이크 사용 비중과 개별 피해의 귀속은 사건마다 다릅니다.",
    unconfirmedEn:
      "An FBI alert is an investigative assessment, not a court finding. The share of deepfake use and attribution of individual losses vary case by case.",
    primarySources: [
      {
        label: "FBI IC3 FLASH — FaceStealer (2026-11-12)",
        url: "https://www.ic3.gov/CSA/2026/261112.pdf",
      },
      {
        label: "FBI IC3 — 북한 IT 인력 경보 (2026-07-31)",
        url: "https://www.ic3.gov/CSA/2026/260731.pdf",
      },
      {
        label: "BBC — FBI, 가짜 화상통화 4억 달러 암호화폐 탈취 (2026-11-13)",
        url: "https://www.bbc.com/news/articles/cqdj1ellpd70o",
      },
    ],
    deepReads: [
      {
        labelKo: "FBI IC3 FLASH — FaceStealer 딥페이크 화상회의 (2026-11-12)",
        labelEn: "FBI IC3 FLASH — FaceStealer deepfake video calls",
        url: "https://www.ic3.gov/CSA/2026/261112.pdf",
        source: "FBI IC3",
      },
      {
        labelKo: "FBI IC3 — 북한 IT 인력 경보 (2026-07-31)",
        labelEn: "FBI IC3 alert — North Korean IT workers",
        url: "https://www.ic3.gov/CSA/2026/260731.pdf",
        source: "FBI IC3",
      },
      {
        labelKo: "BBC — FBI, 가짜 화상통화로 4억 달러 탈취 (2026-11-13)",
        labelEn: "BBC — FBI says fake video calls stole $400m",
        url: "https://www.bbc.com/news/articles/cqdj1ellpd70o",
        source: "BBC",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "kp-russia-troops",
    country: "kp",
    kind: "trend",
    titleKo: "대러 파병·탄약 공여와 반대급부",
    titleEn: "Troops and munitions for Russia, and what Pyongyang gets back",
    oneLinerKo:
      "북한이 러시아에 보내는 포탄·KN-23/24 미사일·병력과, 그 대가로 받는 방공·전자전·미사일 데이터·외화를 함께 봅니다.",
    oneLinerEn:
      "What North Korea sends Russia — shells, KN-23/24 missiles and troops — and what it receives back: air defence, electronic warfare, missile data and foreign currency.",
    lat: 42.4308,
    lng: 130.6434,
    placeKo: "라진항→하산 통로",
    placeEn: "Rajin–Khasan corridor",
    photoId: "kp-missile-parade",
    stamp: "KP-T1 · TROOPS/ARMS",
    baseline: "2026-12",
    keywords: [
      "north korea troops",
      "dprk troops",
      "north korean troops",
      "kursk",
      "북한군",
      "파병",
      "kn-23",
      "kn-24",
      "hwasong-11",
      "화성-11",
      "포탄",
      "탄약",
      "munitions",
      "artillery shells",
      "rajin",
      "라진",
    ],
    assets: ["defense", "krwusd", "gold"],
    confirmedKo:
      "우리 국방정보본부는 2026년 2월까지 북한이 러시아에 보낸 군수품 컨테이너가 약 3만 3,000개, 152mm 포탄 환산 1,500만 발 이상이라고 평가했습니다. 파병 병력은 1만 6,000명 규모로 추정되며 우크라이나와 러시아 모두 북한군의 쿠르스크 투입을 공개 확인했습니다. 공개 문서는 러시아가 대가로 방공체계·전자전 장비·탄도미사일 데이터를 넘겼다고 적습니다.",
    confirmedEn:
      "South Korea's Defense Intelligence Agency assessed in February 2026 that North Korea had sent Russia about 33,000 containers of military supplies, an estimated 15 million or more 152 mm shells. Around 16,000 North Korean troops are estimated to have been deployed, and both Ukraine and Russia have publicly confirmed their use in Kursk. Public documents record Russian transfers of air-defence systems, electronic-warfare equipment and ballistic-missile data in return.",
    unconfirmedKo:
      "북한군의 실제 전투력과 추가 파병 시점, 기술 이전의 범위는 양국 공식 발표가 없으면 미확인입니다. 일부 보도는 핵추진잠수함·정찰위성 기술 이전 가능성을 제기하지만 공개 확인된 계약은 아닙니다.",
    unconfirmedEn:
      "Actual combat performance, timing of further deployments and the scope of technology transfers stay unconfirmed without official statements from both governments. Some reports raise possible transfers of nuclear-submarine or reconnaissance-satellite technology, but no publicly confirmed contract exists.",
    primarySources: [
      { label: "UN 안보리 1718 제재위원회", url: "https://www.un.org/securitycouncil/sanctions/1718" },
      { label: "38 North — All the Way With Moscow?", url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/" },
      { label: "연합뉴스 — 북한, 러에 3만3천 컨테이너 무기", url: "https://en.yna.co.kr/view/AEN20260301001300315" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "모스크바와 끝까지? 북한의 대러 지원 계산 (2026-08-25)",
        labelEn: "All the Way With Moscow? Pyongyang's Strategic Calculations",
        url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/",
        source: "38 North",
      },
      {
        labelKo: "북한 확장 핵단지 속 러시아 연결고리 (2026-05-13)",
        labelEn: "Tracing Russian Linkages in North Korea's Expanding Nuclear Complex",
        url: "https://www.38north.org/2026/05/tracing-russian-linkages-in-north-koreas-expanding-nuclear-complex/",
        source: "38 North",
      },
      {
        labelKo: "북한, 6개월간 포탄 5천 컨테이너 추가 (2026-03-02)",
        labelEn: "North Korea has sent 5K containers of munitions to Russia since August",
        url: "https://www.nknews.org/2026/03/north-korea-has-sent-5k-containers-of-munitions-to-russia-since-august-seoul/",
        source: "NK News",
      },
      {
        labelKo: "러시아 군사 거래로 최대 144억 달러 (2026-03-17)",
        labelEn: "North Korea has earned up to $14.4B from military deals with Russia",
        url: "https://www.nknews.org/2026/03/north-korea-likely-earned-14-4b-from-military-deals-with-russia-report/",
        source: "NK News",
      },
      {
        labelKo: "연합뉴스 — 3만3천 컨테이너 무기 (2026-03-01)",
        labelEn: "N. Korea ships 33,000 containers of weapons to Russia",
        url: "https://en.yna.co.kr/view/AEN20260301001300315",
        source: "Yonhap",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "kp-yongbyon-icbm",
    country: "kp",
    kind: "nuclear",
    titleKo: "영변·강선 농축 확대와 고체연료 ICBM",
    titleEn: "Yongbyon and Kangson enrichment expansion, and solid-fuel ICBMs",
    oneLinerKo:
      "영변 신규 농축시설 가동 보도와 대륙간탄도미사일 시험, 증산 계획을 함께 봅니다.",
    oneLinerEn:
      "New centrifuge capacity at Yongbyon, ICBM testing and the production expansion plan, watched together.",
    lat: 39.8,
    lng: 125.754,
    placeKo: "평안북도 영변",
    placeEn: "Yongbyon, North Pyongan",
    photoId: "kp-yongbyon",
    stamp: "KP-T2 · ENRICHMENT/ICBM",
    baseline: "2026-12",
    keywords: [
      "yongbyon",
      "영변",
      "kangson",
      "강선",
      "uranium enrichment",
      "농축",
      "icbm",
      "hwasong-18",
      "화성-18",
      "hwasong-19",
      "화성-19",
      "고체연료",
      "solid-fuel",
      "nuclear materials",
      "핵물질",
    ],
    assets: ["defense", "krwusd", "gold", "uranium", "nuclear-power"],
    confirmedKo:
      "IAEA는 2026년 6월 김정은이 방문한 새 시설이 영변의 신축 농축 시설과 일치한다고 밝혔습니다. 38 North는 같은 달 북한이 제8차 당 대회 기간 핵물질 생산능력이 2배로 늘었다고 주장했고, 미사일 생산능력도 5년간 2.5배로 늘리겠다고 보도했다고 정리했습니다.",
    confirmedEn:
      "The IAEA said in June 2026 that the facility Kim Jong Un visited matched the new centrifuge building at Yongbyon. 38 North reported in the same month that North Korea claimed weapons-grade material capacity doubled during the Eighth Party Congress and said it would raise missile production capacity 2.5-fold over five years.",
    unconfirmedKo:
      "원심분리기 대수와 실제 고농축우라늄 생산량은 공개되지 않았습니다. 새 시설의 가동률과 ICBM 전력화 수량은 위성 판독과 발사 보도로만 추정합니다.",
    unconfirmedEn:
      "Centrifuge counts and actual highly enriched uranium output are not public. The new facility's operating rate and deployed ICBM numbers are estimated only from imagery and launch reports.",
    primarySources: [
      { label: "IAEA 이란·북한 검증 보고 관련 (GOV/2026/33)", url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf" },
      { label: "38 North — 북한 우라늄·미사일 증산 (2026-07-15)", url: "https://www.38north.org/2026/07/north-koreas-expanding-production-of-uranium-and-conventional-missiles/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "북한 우라늄·재래식 미사일 증산 (2026-07-15)",
        labelEn: "North Korea's Expanding Production of Uranium and Conventional Missiles",
        url: "https://www.38north.org/2026/07/north-koreas-expanding-production-of-uranium-and-conventional-missiles/",
        source: "38 North",
      },
      {
        labelKo: "북한 확장 핵단지 속 러시아 연결고리 (2026-05-13)",
        labelEn: "Tracing Russian Linkages in North Korea's Expanding Nuclear Complex",
        url: "https://www.38north.org/2026/05/tracing-russian-linkages-in-north-koreas-expanding-nuclear-complex/",
        source: "38 North",
      },
    ],
    issueId: "dprk-nuclear",
  },
  {
    id: "kp-west-sea-gps",
    country: "kp",
    kind: "sabotage",
    titleKo: "서해 NLL GPS 재밍·무인기 도발",
    titleEn: "West Sea NLL GPS jamming and drone incursions",
    oneLinerKo:
      "서해 북방한계선 일대 GPS 교란과 무인기 침투 보도를 항적·해운 자료와 같이 봅니다.",
    oneLinerEn:
      "GPS disruption around the West Sea Northern Limit Line and drone incursion reports, read with vessel tracks and shipping data.",
    lat: 37.79,
    lng: 124.82,
    placeKo: "서해 북방한계선(NLL) 일대",
    placeEn: "West Sea Northern Limit Line",
    photoId: "kp-hwasong17",
    stamp: "KP-T3 · GPS/UAV",
    baseline: "2026-12",
    keywords: [
      "gps jamming",
      "gps 재밍",
      "gps 교란",
      "nll",
      "서해",
      "west sea",
      "북방한계선",
      "drone incursion",
      "무인기",
      "yellow sea",
      "electronic warfare",
      "전자전",
    ],
    assets: ["defense", "krwusd", "drone"],
    confirmedKo:
      "한국 정부는 2026년 12월까지 북한발 GPS 교란으로 우리 해역 선박 78척이 영향을 받았다고 밝혔고, 해양수산부는 동·남해에 eLoran 항법 전송소 3곳을 더 설치하겠다고 발표했습니다. 주한미군 사령관은 2026년 10월 CSIS 행사에서 북한이 러시아산 전자전 장비를 들여왔다고 말했습니다.",
    confirmedEn:
      "South Korea said that by December 2026 GPS disruption from North Korea had affected 78 ships in its waters, and the Oceans Ministry announced three more eLoran navigation transmitters on the east and south coasts. USFK commander Gen. Xavier Brunson said at a CSIS event in October 2026 that North Korea had acquired Russian electronic-warfare equipment.",
    unconfirmedKo:
      "개별 교란의 발신원과 의도, 무인기 귀속은 잔해·레이더 추적이 확인되기 전까지 미확인입니다. 올해 교란 일수가 줄었다는 통계도 당국 발표 기준입니다.",
    unconfirmedEn:
      "The source and intent of individual disruptions, and attribution of drone flights, stay unconfirmed until debris or radar tracking is verified. Figures showing fewer jamming days this year also rest on government statements.",
    primarySources: [
      { label: "38 North — 북한 비동력 공격과 인천공항 (2024-11-08)", url: "https://www.38north.org/2024/11/north-korean-non-kinetic-attacks-a-problem-for-incheon-airport/" },
      { label: "NK News — eLoran 항법소 3곳 추가 (2026-12-01)", url: "https://www.nknews.org/2026/12/south-korea-to-install-3-navigation-stations-to-counter-north-korean-gps-jamming/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "한국, GPS 재밍 대응 항법소 3곳 추가 (2026-12-01)",
        labelEn: "South Korea to install 3 navigation stations to counter North Korean GPS jamming",
        url: "https://www.nknews.org/2026/12/south-korea-to-install-3-navigation-stations-to-counter-north-korean-gps-jamming/",
        source: "NK News",
      },
      {
        labelKo: "북한 GPS 재밍 급감 통계 (2026-10-16)",
        labelEn: "North Korean GPS jamming along border has plummeted this year",
        url: "https://www.nknews.org/2026/10/north-korean-gps-jamming-along-border-has-plummeted-this-year-data-shows/",
        source: "NK News",
      },
      {
        labelKo: "주한미군, 북한 러시아제 재머 확보 우려 (2026-10-14)",
        labelEn: "North Korea acquires new Russian jamming weapon",
        url: "https://news.sbs.co.kr/english/article.do?news_id=N1008798047",
        source: "SBS",
      },
      {
        labelKo: "북한 비동력 공격과 인천공항 (2024-11-08)",
        labelEn: "North Korean Non-kinetic Attacks: A Problem for Incheon Airport",
        url: "https://www.38north.org/2024/11/north-korean-non-kinetic-attacks-a-problem-for-incheon-airport/",
        source: "38 North",
      },
    ],
    issueId: "dprk-nuclear",
  },
  {
    id: "kp-inter-korean",
    country: "kp",
    kind: "trend",
    titleKo: "남북 대화·미북 외교 변수",
    titleEn: "Inter-Korean talks and the US–DPRK diplomacy variable",
    oneLinerKo:
      "이재명 정부의 대화 제안과 북한의 거부, 미북 정상회담 가능성이 한반도 리스크 프리미엄을 가릅니다.",
    oneLinerEn:
      "Seoul's dialogue offers, Pyongyang's refusal and the chance of a US–DPRK summit divide the Korean Peninsula risk premium.",
    lat: 37.956,
    lng: 126.677,
    placeKo: "판문점",
    placeEn: "Panmunjom",
    photoId: "kp-yongbyon",
    stamp: "KP-T4 · TALKS",
    baseline: "2026-12",
    keywords: [
      "inter-korean",
      "남북",
      "이재명",
      "lee jae-myung",
      "trump kim",
      "미북",
      "us-dprk",
      "핫라인",
      "대화 재개",
      "판문점",
      "unification ministry",
      "통일부",
    ],
    assets: ["krwusd", "defense", "gold"],
    confirmedKo:
      "이재명 대통령은 2026년 7월 평화통일자문회의에서 남북이 서로의 체제와 주권을 존중하며 평화 공존하는 길을 찾겠다고 밝혔습니다. 38 North는 북한이 2025년 9월 미북 대화를 조건부로 언급했지만 비핵화 협상으로 돌아가지는 않았다고 정리했습니다.",
    confirmedEn:
      "President Lee Jae Myung pledged at the Peaceful Unification Advisory Council in July 2026 that the two Koreas would find a path of mutual respect for each other's systems and sovereignty and peaceful coexistence. 38 North notes that North Korea left open conditional US talks in September 2025 without returning to denuclearisation talks.",
    unconfirmedKo:
      "실제 회담 재개 시점과 의제는 양측 발표 전까지 미확인입니다. 남북 군사합의 복원과 미북 정상회담 가능성은 보도·정황 단계입니다.",
    unconfirmedEn:
      "Timing and agenda for renewed talks stay unconfirmed until both sides announce them. Restoring inter-Korean military accords and a possible US–DPRK summit remain at the reporting and inference stage.",
    primarySources: [
      { label: "38 North — 평화 우선, 서울의 두 국가 해법 (2026-09-18)", url: "https://www.38north.org/2026/09/peace-first-seouls-two-state-answer-to-a-changed-peninsula/" },
      { label: "38 North — 2026년 미북 외교의 창 (2026-02-12)", url: "https://www.38north.org/2026/02/the-2026-window-can-the-ember-of-us-north-korea-diplomacy-still-catch-fire/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "평화 우선 — 서울의 두 국가 해법 (2026-09-18)",
        labelEn: "Peace First: Seoul's Two-State Answer to a Changed Peninsula",
        url: "https://www.38north.org/2026/09/peace-first-seouls-two-state-answer-to-a-changed-peninsula/",
        source: "38 North",
      },
      {
        labelKo: "2026년 미북 외교의 창 (2026-02-12)",
        labelEn: "The 2026 Window: Can the Ember of US-North Korea Diplomacy Still Catch Fire?",
        url: "https://www.38north.org/2026/02/the-2026-window-can-the-ember-of-us-north-korea-diplomacy-still-catch-fire/",
        source: "38 North",
      },
      {
        labelKo: "이재명 END 전략 (2025-12-09)",
        labelEn: "Lee Jae Myung's END Strategy: Path to Progress or Dead End?",
        url: "https://www.38north.org/2025/12/lee-jae-myungs-end-strategy-path-to-progress-or-dead-end/",
        source: "38 North",
      },
    ],
    issueId: "dprk-nuclear",
  },
  {
    id: "kp-it-workers",
    country: "kp",
    kind: "cyber",
    titleKo: "라자루스·원격 IT 위장취업",
    titleEn: "Lazarus, remote IT workers and disguised employment",
    oneLinerKo:
      "북한 IT 인력이 해외 기업에 원격으로 고용돼 외화를 벌고 내부 접근 권한을 빼내는 수법입니다.",
    oneLinerEn:
      "North Korean IT staff hired remotely by foreign firms to earn foreign currency and obtain internal access.",
    lat: 39.0392,
    lng: 125.7625,
    placeKo: "평양",
    placeEn: "Pyongyang",
    photoId: "kp-ai-cyber",
    stamp: "KP-T5 · IT WORKERS",
    baseline: "2026-12",
    keywords: [
      "it workers",
      "원격",
      "위장취업",
      "lazarus",
      "라자루스",
      "원격 it",
      "remote it",
      "fbi flash",
      "cryptocurrency",
      "암호화폐",
      "dprk it",
    ],
    assets: ["defense", "krwusd", "cyber"],
    confirmedKo:
      "FBI IC3는 2026년 7월 31일 경보에서 북한 IT 인력이 미국 기업에 원격으로 위장 취업해 외화를 벌고 내부 시스템 접근 권한을 확보한다고 밝혔습니다. 같은 IC3가 2026년 11월 12일에는 북한 연계 행위자가 가짜 화상회의로 18개월간 4억 달러 넘는 암호화폐를 탈취했다고 적었습니다.",
    confirmedEn:
      "In a 31 July 2026 alert the FBI IC3 said North Korean IT workers obtain remote jobs at US companies to earn foreign currency and gain access to internal systems. On 12 November 2026 the IC3 said North Korea-linked actors used fake video calls to steal more than $400 million in cryptocurrency over 18 months.",
    unconfirmedKo:
      "개별 기업의 피해 규모와 인력 파견 경로는 수사·기업 발표로 확인해야 합니다. IC3 경보는 수사 평가이며 법원 판결이 아닙니다.",
    unconfirmedEn:
      "The scale of individual company losses and deployment routes must be checked against investigations or company disclosures. An IC3 alert is an investigative assessment, not a court finding.",
    primarySources: [
      { label: "FBI IC3 — 북한 IT 인력 경보 (2026-07-31)", url: "https://www.ic3.gov/CSA/2026/260731.pdf" },
      { label: "FBI IC3 FLASH — FaceStealer (2026-11-12)", url: "https://www.ic3.gov/CSA/2026/261112.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "FBI IC3 — 북한 IT 인력 경보 (2026-07-31)",
        labelEn: "FBI IC3 alert — North Korean IT workers",
        url: "https://www.ic3.gov/CSA/2026/260731.pdf",
        source: "FBI IC3",
      },
      {
        labelKo: "FBI IC3 FLASH — FaceStealer (2026-11-12)",
        labelEn: "FBI IC3 FLASH — FaceStealer deepfake video calls",
        url: "https://www.ic3.gov/CSA/2026/261112.pdf",
        source: "FBI IC3",
      },
      {
        labelKo: "BBC — FBI, 가짜 화상통화 4억 달러 탈취 (2026-11-13)",
        labelEn: "BBC — FBI says fake video calls stole $400m",
        url: "https://www.bbc.com/news/articles/cqdj1ellpd70o",
        source: "BBC",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "cn-export-controls",
    country: "cn",
    kind: "chip",
    titleKo: "반도체·희토류·AI칩 수출통제",
    titleEn: "Semiconductor, rare-earth and AI-chip export controls",
    oneLinerKo:
      "중국의 희토류·마그네틱 수출통제와 미국의 반도체 장비 규제가 맞물리는 축입니다. 트럼프·시진핑은 2026년 12월 마이애미에서 칩 협력을 논했고 관세 휴전 연장은 2027년 1월 10일 전이 고비입니다.",
    oneLinerEn:
      "China's rare-earth and magnet controls meet US semiconductor equipment rules. Trump and Xi discussed chip cooperation at Miami in December 2026, and extending the tariff truce is the test before 10 January 2027.",
    lat: 39.9042,
    lng: 116.4074,
    placeKo: "베이징",
    placeEn: "Beijing",
    photoId: "cn-parade",
    stamp: "CN-T1 · EXPORT",
    baseline: "2026-12",
    keywords: [
      "rare earth",
      "희토류",
      "export control",
      "수출통제",
      "semiconductor",
      "반도체",
      "nvidia",
      "ai chip",
      "tariff truce",
      "관세 휴전",
      "magnets",
      "gallium",
      "germanium",
    ],
    assets: ["tsmc", "asml", "defense", "rare-earth", "grid-infra", "china-tech", "critical-minerals"],
    confirmedKo:
      "중국은 2025년 4월 7가지 희토류와 마그네틱 수출에 허가제를 도입하고, 그해 10월에는 해외에서 생산된 제품에도 중국산 중희토류 0.1% 기준을 적용하는 확대 조치를 발표했습니다. CSIS는 이 조치가 처음으로 역외 직접제품 규칙 성격을 띤 것이라고 정리했습니다. 2026년 12월 15일 마이애미에서 트럼프 대통령은 시진핑 주석에게 미국산 칩 수출 확대 의사를 밝혔고, 중국 상무부는 12월 17일 관세 휴전 연장을 논의하겠다고 말했습니다.",
    confirmedEn:
      "In April 2025 China introduced licensing for seven rare earths and magnets, and in October 2025 expanded the rules to foreign-made products containing at least 0.1% Chinese-origin heavy rare earths. CSIS described the October step as the first foreign-direct-product-style rule by Beijing. On 15 December 2026 Trump told Xi at Miami that the US was willing to export more chips, and on 17 December China's Commerce Ministry said the trade truce extension would be discussed.",
    unconfirmedKo:
      "확대 규정의 시행 시점(보도상 2027년 1월까지 보류)과 실제 품목은 중국 상무부 공고로 확인해야 합니다. 칩 협력의 범위와 Nvidia 수출 재개 여부는 미확인입니다.",
    unconfirmedEn:
      "The start date of the expanded rules (reported suspended until January 2027) and covered items must be checked in Ministry of Commerce notices. The scope of chip cooperation and whether Nvidia resumes shipments are unconfirmed.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS — 중국 희토류·마그네틱 수출통제 확대 (2025-10-09)", url: "https://www.csis.org/analysis/chinas-new-rare-earth-and-magnet-restrictions-threaten-us-defense-supply-chains" },
      { label: "CSIS — 중국의 새 경제 보복 (2026-12-16)", url: "https://www.csis.org/analysis/chinas-new-approach-economic-retaliation" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "중국 희토류·마그네틱 수출통제 확대 (2025-10-09)",
        labelEn: "China's New Rare Earth and Magnet Restrictions",
        url: "https://www.csis.org/analysis/chinas-new-rare-earth-and-magnet-restrictions-threaten-us-defense-supply-chains",
        source: "CSIS",
      },
      {
        labelKo: "중국의 새 경제 보복 (2026-12-16)",
        labelEn: "China's New Approach to Economic Retaliation",
        url: "https://www.csis.org/analysis/chinas-new-approach-economic-retaliation",
        source: "CSIS",
      },
      {
        labelKo: "희토류 제한 여파 (2025-04-14)",
        labelEn: "The Consequences of China's New Rare Earths Export Restrictions",
        url: "https://www.csis.org/analysis/consequences-chinas-new-rare-earths-export-restrictions",
        source: "CSIS",
      },
      {
        labelKo: "희토류를 넘어 — 갈륨 공급망 (2025-07-17)",
        labelEn: "Beyond Rare Earths: China's Growing Threat to Gallium Supply Chains",
        url: "https://www.csis.org/analysis/beyond-rare-earths-chinas-growing-threat-gallium-supply-chains",
        source: "CSIS",
      },
      {
        labelKo: "트럼프, 시진핑에 칩 수출 확대 시사 (2026-12-16)",
        labelEn: "Trump tells Xi US is willing to export more chips to China",
        url: "https://www.cnbc.com/2026/12/16/us-export-more-chips-china.html",
        source: "CNBC",
      },
      {
        labelKo: "미중 관세 휴전 연장 논의 (2026-12-17)",
        labelEn: "Beijing confirms further extension of US-China trade truce",
        url: "https://www.scmp.com/economy/global-economy/article/3378449/beijing-confirms-further-extension-us-china-trade-truce",
        source: "SCMP",
      },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-taiwan-blockade",
    country: "cn",
    kind: "maritime",
    titleKo: "대만 봉쇄·Ro-Ro 상륙선단·해저케이블",
    titleEn: "Taiwan blockade, Ro-Ro landing fleet and subsea cables",
    oneLinerKo:
      "대만을 둘러싼 봉쇄 훈련, 상륙선단과 해저케이블 절단 의심 사례를 한 선에서 봅니다.",
    oneLinerEn:
      "Blockade exercises around Taiwan, the amphibious landing fleet and suspected subsea cable cuts, watched together.",
    lat: 24.5,
    lng: 119.5,
    placeKo: "대만해협",
    placeEn: "Taiwan Strait",
    photoId: "cn-taiwan-strait",
    stamp: "CN-T2 · BLOCKADE",
    baseline: "2026-12",
    keywords: [
      "taiwan blockade",
      "대만 봉쇄",
      "taiwan strait",
      "대만해협",
      "amphibious",
      "상륙",
      "ro-ro",
      "subsea cable",
      "해저케이블",
      "해저 케이블",
      "matsu",
      "마쭈",
      "cable cut",
      "quarantine",
      "봉쇄",
    ],
    assets: ["tsmc", "defense", "shipping", "critical-minerals", "china-tech", "shipbuilding"],
    confirmedKo:
      "미 국방부의 2025년 중국군사력 보고서는 PLA가 2027년까지 대만에 대한 전략적 결정적 승리를 목표로 상륙·화력 타격·해상 봉쇄 능력을 계속 시험한다고 평가했습니다. CSIS는 2024년·2025년 보고서에서 봉쇄 시나리오와 훈련, 수심 4,000m까지 케이블을 끊는 선박 개발을 정리했습니다. 2026년 12월 타이완 해저케이블 지도는 PLCN·SJC2·ASE 등 여러 국제 케이블 구간의 단선과 복구 지연을 기록하고 있습니다.",
    confirmedEn:
      "The US Department of Defence 2025 China military power report assessed that the PLA continues testing amphibious, firepower-strike and maritime-blockade options toward its 2027 goal of strategic decisive victory over Taiwan. CSIS documented blockade scenarios and a ship able to cut cables at 4,000 m depth. Taiwan's subsea cable map in December 2026 records outages and repair delays on international segments including PLCN, SJC2 and ASE.",
    unconfirmedKo:
      "케이블 단선이 고의 절단인지 어선·선박 사고인지는 사건마다 조사 결과가 다릅니다. Ro-Ro 상륙선단의 실제 동원 규모와 훈련 일정은 위성·해운 추적으로만 추정합니다.",
    unconfirmedEn:
      "Whether cable breaks come from deliberate cutting or accidental anchors differs by case. Actual mobilisation of the Ro-Ro landing fleet and exercise schedules are estimated only from satellite and shipping tracking.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS — 중국의 대만 봉쇄 방법", url: "https://features.csis.org/chinapower/china-blockade-taiwan/" },
      { label: "CSIS — 중국 수중 케이블 절단선", url: "https://www.csis.org/analysis/chinas-underwater-power-play-prcs-new-subsea-cable-cutting-ship-spooks-international" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "중국은 어떻게 대만을 봉쇄할 수 있나 (CSIS, 2024-08-22)",
        labelEn: "How China Could Blockade Taiwan",
        url: "https://features.csis.org/chinapower/china-blockade-taiwan/",
        source: "CSIS",
      },
      {
        labelKo: "불 꺼지나 — 대만 봉쇄 워게임 (CSIS, 2025-07-31)",
        labelEn: "Lights Out? Wargaming a Chinese Blockade of Taiwan",
        url: "https://www.csis.org/analysis/lights-out-wargaming-chinese-blockade-taiwan",
        source: "CSIS",
      },
      {
        labelKo: "중국 수중 패권 — 케이블 절단선 (CSIS, 2025-04-04)",
        labelEn: "China's Underwater Power Play",
        url: "https://www.csis.org/analysis/chinas-underwater-power-play-prcs-new-subsea-cable-cutting-ship-spooks-international",
        source: "CSIS",
      },
      {
        labelKo: "해저케이블 보호 (CSIS, 2024-08-16)",
        labelEn: "Safeguarding Subsea Cables",
        url: "https://www.csis.org/analysis/safeguarding-subsea-cables-protecting-cyber-infrastructure-amid-great-power-competition",
        source: "CSIS",
      },
      {
        labelKo: "중국과 해저전 지경학 (2026-12-16)",
        labelEn: "China and the Geopolitics of Undersea War",
        url: "https://thediplomat.com/2026/12/china-and-the-geopolitics-of-undersea-war/",
        source: "The Diplomat",
      },
      {
        labelKo: "대만 해저케이블 회색지대 (2026-12-06)",
        labelEn: "Below the Threshold: China's Gray-Zone Tactics and Taiwan's Undersea Cables",
        url: "https://asiaexpertsforum.org/threshold-jason-hsu-chinas-gray-zone-tactics-taiwans-undersea-cables/",
        source: "Asia Experts Forum",
      },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-south-china-sea",
    country: "cn",
    kind: "maritime",
    titleKo: "남중국해 암초 충돌",
    titleEn: "South China Sea shoal collisions",
    oneLinerKo:
      "2026년 9월 사비나 암초 인근에서 중국 해경과 필리핀 어업지원선이 충돌했습니다. 양측은 서로 상대가 램했다고 주장합니다.",
    oneLinerEn:
      "In September 2026 a China Coast Guard cutter and a Philippine fisheries vessel collided near Sabina Shoal; each side accuses the other of ramming.",
    lat: 9.76,
    lng: 116.9,
    placeKo: "사비나 암초(선빈자오) 부근",
    placeEn: "Near Sabina Shoal (Xianbin Reef)",
    photoId: "cn-fujian",
    stamp: "CN-T3 · SOUTH CHINA SEA",
    baseline: "2026-12",
    keywords: [
      "south china sea",
      "남중국해",
      "sabina shoal",
      "사비나",
      "xianbin",
      "선빈",
      "second thomas",
      "philippines",
      "필리핀",
      "coast guard",
      "해경",
      "ramming",
      "충돌",
      "scarborough",
      "황옌",
    ],
    assets: ["shipping", "defense", "tsmc", "china-tech", "shipbuilding"],
    confirmedKo:
      "2026년 9월 18일 팔라완섬 서쪽 약 100km, 사비나 암초(중국명 선빈자오) 부근에서 중국 해경 21585함과 필리핀 어업수산자원국 선박 BRP 다투 마갓 살라마트가 부딪혔습니다. 필리핀 해경은 중국 측이 고의로 램했다고 밝혔고, 중국 해경은 필리핀 선박이 항로를 이탈해 앞을 가로질렀다고 주장했습니다. 필리핀 측은 선체 난간·갑판이 파손돼 임무를 중단했다고 했습니다.",
    confirmedEn:
      "On 18 September 2026, about 100 km off Palawan near Sabina Shoal (Xianbin Reef), China Coast Guard cutter 21585 collided with the Philippine fisheries vessel BRP Datu Magat Salamat. The Philippine Coast Guard called it intentional ramming; the China Coast Guard said the Philippine vessel cut across its bow. The Philippines reported damage to railings and deck fittings and an aborted mission.",
    unconfirmedKo:
      "충돌 경위는 양측 해경 영상과 선박 기록이 서로 다르며 독립 조사 결과는 공개되지 않았습니다. 암초와 수역의 법적 지위는 2016년 중재 판정을 포함해 당사국 해석이 갈립니다.",
    unconfirmedEn:
      "The two coast guards' videos and ship records disagree on how the collision happened, and no independent investigation has been published. The legal status of the shoal and waters remains disputed, including over the 2016 arbitral ruling.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS AMTI — 아시아 해양 투명성 이니셔티브", url: "https://amti.csis.org/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "사비나 암초 인근 충돌 (필리핀 인콰이어러, 2026-09-18)",
        labelEn: "PCG: China's ramming of BFAR boat closest to PH coast ever",
        url: "https://www.inquirer.net/490080/pcg-chinas-ramming-of-bfar-boat-closest-to-ph-coast-ever/",
        source: "Philippine Daily Inquirer",
      },
      {
        labelKo: "중국 해경, 필리핀 어업지원선 충돌 (GMA, 2026-09-18)",
        labelEn: "Chinese vessel rams PH ship on fuel subsidy mission near Palawan",
        url: "https://www.gmanetwork.com/news/topstories/nation/1002818/chinese-vessel-rams-ph-ship-on-fuel-subsidy-mission-near-palawan/story/",
        source: "GMA News",
      },
      {
        labelKo: "사비나 암초 충돌 (SCMP, 2026-09-18)",
        labelEn: "Collision near Sabina Shoal sparks fresh escalation",
        url: "https://www.scmp.com/news/china/diplomacy/article/3368023/collision-near-sabina-shoal-sparks-fresh-escalation-between-china-and-philippines",
        source: "SCMP",
      },
    ],
    issueId: "south-china-sea",
  },
  {
    id: "cn-sanctions-bypass",
    country: "cn",
    kind: "trend",
    titleKo: "제재 우회 이중용도 공급망",
    titleEn: "Sanctions-evasion dual-use supply chains",
    oneLinerKo:
      "중국산 공작기계·마이크로일렉트로닉스·광학·드론 부품이 러시아·이란·북한의 전쟁 기계로 흘러가는 경로입니다.",
    oneLinerEn:
      "How Chinese machine tools, microelectronics, optics and drone parts reach Russia, Iran and North Korea's war machines.",
    lat: 22.3,
    lng: 114.17,
    placeKo: "홍콩·중국 남부",
    placeEn: "Hong Kong / southern China",
    photoId: "cn-parade",
    stamp: "CN-T4 · DUAL-USE",
    baseline: "2026-12",
    keywords: [
      "dual-use",
      "이중용도",
      "sanctions evasion",
      "제재 우회",
      "hong kong",
      "홍콩",
      "transshipment",
      "우회",
      "machine tools",
      "공작기계",
      "microelectronics",
      "drone components",
      "부품",
    ],
    assets: ["tsmc", "asml", "defense", "shipping", "drone", "china-tech", "critical-minerals"],
    confirmedKo:
      "미 의회 미중경제안보검토위원회(USCC)는 2025년 11월 보고서에서 중국이 러시아·이란·북한의 제재 회피를 돕는 핵심 통로라고 평가했습니다. CSIS는 2026년 10월 우크라이나 당국 자료를 인용해 러시아가 쓰는 우선순위 부품 수입의 약 75%를 중국이 차지하고 2025년 프리미엄이 약 300%에 달했다고 정리했습니다. 중국은 2026년 공급망안보법(국무원령 834호)으로 외국 기업 조사·정보 수집을 제한하고 있습니다.",
    confirmedEn:
      "In a November 2025 report the US-China Economic and Security Review Commission assessed that China is the decisive enabler of sanctions evasion for Russia, Iran and North Korea. CSIS in October 2026 cited Ukrainian data showing China accounted for about 75% of reported Russian imports of common high-priority goods, with a price premium reaching about 300% in 2025. China's 2026 Supply Chain Security Law (State Council Order 834) restricts foreign supply-chain investigations and information gathering.",
    unconfirmedKo:
      "개별 중국 기업의 위반 여부는 미 재무부·상무부 제재 명단과 법원 기록으로 확인해야 합니다. 중국 정부는 다수 제재를 부인하고 정상 무역이라고 주장합니다.",
    unconfirmedEn:
      "Whether individual Chinese firms violated controls must be checked in US Treasury or Commerce designations and court records. Beijing denies many of the allegations and calls the trade commercial.",
    primarySources: [
      { label: "USCC — 중국의 제재·수출통제 회피 조장 (2025-11)", url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf" },
      { label: "CSIS — 제재 속 러시아의 중국 의존 (2026-10-09)", url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "USCC — 중국의 제재·수출통제 회피 (2025-11)",
        labelEn: "China's Facilitation of Sanctions and Export Control Evasion",
        url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf",
        source: "USCC",
      },
      {
        labelKo: "제재 속 러시아의 중국 의존 (CSIS, 2026-10-09)",
        labelEn: "Russia's Turn to China Under Sanctions",
        url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions",
        source: "CSIS",
      },
      {
        labelKo: "미 의회, 러시아 제재 법제화하면 (CSIS, 2026-08-10)",
        labelEn: "What Happens if Congress Codifies Russia Sanctions?",
        url: "https://www.csis.org/analysis/what-happens-if-congress-codifies-russia-sanctions",
        source: "CSIS",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "cn-mss-sabotage",
    country: "cn",
    kind: "cyber",
    titleKo: "MSS·해저케이블 절단 의심·Salt/Volt Typhoon 인프라 침투",
    titleEn: "MSS, suspected subsea cable cuts and Salt/Volt Typhoon pre-positioning",
    oneLinerKo:
      "해저케이블 절단 의심 사례와 미 핵심 인프라 선제 침투, 반도체 기술 탈취를 한 카드에 묶었습니다.",
    oneLinerEn:
      "Suspected subsea cable cuts, pre-positioning inside US critical infrastructure and semiconductor technology theft in one card.",
    lat: 39.9042,
    lng: 116.4074,
    placeKo: "베이징·타이완해협",
    placeEn: "Beijing / Taiwan Strait",
    photoId: "cn-ai-cyber",
    stamp: "CN-T5 · MSS/CABLE",
    baseline: "2026-12",
    espionageCardIds: ["cn-mss-isf", "west-covert-networks"],
    keywords: [
      "mss",
      "salt typhoon",
      "volt typhoon",
      "flax typhoon",
      "해저케이블",
      "cable cut",
      "subsea cable",
      "critical infrastructure",
      "핵심 인프라",
      "cisa",
      "해안순찰서",
      "taiwan cable",
      "대만 해저케이블",
      "국가안전부",
      "state security",
    ],
    assets: ["tsmc", "defense", "shipping", "cyber", "china-tech"],
    confirmedKo:
      "CISA·NSA·FBI 등은 2026년 4월 23일 권고문 AA26-113A에서 중국 연계 Volt Typhoon이 핵심 인프라에 미리 공격 역량을 심으려 은닉망을 썼고 Flax Typhoon은 첩보에 썼다고 적었습니다. 2025년 8월 27일 권고문 AA25-239A는 Salt Typhoon 등이 통신 사업자 라우터를 조작해 장기 접근을 유지했다고 밝혔습니다. 타이완은 2023년 마쭈 케이블 절단 이후 중국 선박에 의한 단선을 반복 기록해 왔고, CSIS는 2025년 4월 수심 4,000m까지 케이블을 끊는 선박을 정리했습니다. 타이완 검찰은 2026년 7월 TSMC 전 부매니저가 중국 반도체 소재분석기업 설립을 위해 핵심 기술 문서 21건을 빼돌리려 한 혐의로 기소했습니다.",
    confirmedEn:
      "In advisory AA26-113A (23 April 2026) CISA, NSA, FBI and partners said China-nexus Volt Typhoon used covert networks to pre-position in critical infrastructure while Flax Typhoon used them for espionage. Advisory AA25-239A (27 August 2025) said actors known as Salt Typhoon modified telecom routers for persistent access. Taiwan has repeatedly recorded cable breaks linked to Chinese vessels since the Matsu cuts in 2023, and CSIS documented a ship able to cut cables at 4,000 m in April 2025. In July 2026 Taiwanese prosecutors indicted a former TSMC deputy manager for copying 21 confidential documents for a Chinese semiconductor materials analysis firm.",
    unconfirmedKo:
      "해저케이블 단선이 모두 고의라는 공식 결론은 아직 없습니다. Volt·Salt Typhoon과 MSS·특정 부대의 소속 관계는 공개 문서만으로 단정할 수 없고, 개별 사건은 기소·수사 단계입니다.",
    unconfirmedEn:
      "There is no official finding that every cable break was deliberate. Public documents do not establish which MSS unit a given actor belongs to, and individual cases are at the indictment or investigation stage.",
    primarySources: [
      { label: "CISA AA26-113A — 중국 연계 은닉망 (2026-04-23)", url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa26-113a" },
      { label: "CISA AA25-239A — 통신망 겨냥 중국 연계 첩보 (2025-08-27)", url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa25-239a" },
      { label: "CISA AA24-038A — Volt Typhoon 핵심 인프라", url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa24-038a" },
      { label: "CISA — 중국 정부 연계 사이버 위협", url: "https://www.cisa.gov/topics/cyber-threats-and-advisories/nation-state-cyber-actors/china" },
      { label: "CSIS — 중국 수중 케이블 절단선 (2025-04-04)", url: "https://www.csis.org/analysis/chinas-underwater-power-play-prcs-new-subsea-cable-cutting-ship-spooks-international" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "CISA — 중국 연계 은닉망 권고 (AA26-113A)",
        labelEn: "Defending against China-nexus covert networks (AA26-113A)",
        url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa26-113a",
        source: "CISA",
      },
      {
        labelKo: "CISA — 통신망 겨냥 중국 연계 첩보 (AA25-239A)",
        labelEn: "China state-sponsored actors compromising networks worldwide (AA25-239A)",
        url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa25-239a",
        source: "CISA",
      },
      {
        labelKo: "CISA — 중국 정부 연계 사이버 위협 개요",
        labelEn: "China Threat Overview and Advisories",
        url: "https://www.cisa.gov/topics/cyber-threats-and-advisories/nation-state-cyber-actors/china",
        source: "CISA",
      },
      {
        labelKo: "중국과 해저전 지경학 (2026-12-16)",
        labelEn: "China and the Geopolitics of Undersea War",
        url: "https://thediplomat.com/2026/12/china-and-the-geopolitics-of-undersea-war/",
        source: "The Diplomat",
      },
      {
        labelKo: "대만 해저케이블 회색지대 (2026-12-06)",
        labelEn: "Below the Threshold: China's Gray-Zone Tactics and Taiwan's Undersea Cables",
        url: "https://asiaexpertsforum.org/threshold-jason-hsu-chinas-gray-zone-tactics-taiwans-undersea-cables/",
        source: "Asia Experts Forum",
      },
      {
        labelKo: "해저케이블 보호 (CSIS, 2024-08-16)",
        labelEn: "Safeguarding Subsea Cables",
        url: "https://www.csis.org/analysis/safeguarding-subsea-cables-protecting-cyber-infrastructure-amid-great-power-competition",
        source: "CSIS",
      },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-tech-theft",
    country: "cn",
    kind: "chip",
    titleKo: "반도체 기술 탈취·산업 스파이",
    titleEn: "Semiconductor technology theft and industrial espionage",
    oneLinerKo:
      "대만 TSMC 핵심 공정 문서 유출 시도와 중국의 해외 인재·기술 확보 시도를 봅니다.",
    oneLinerEn:
      "Attempts to take TSMC core process documents and Chinese efforts to recruit overseas talent and technology.",
    lat: 25.033,
    lng: 121.565,
    placeKo: "타이베이",
    placeEn: "Taipei",
    photoId: "cn-taiwan-night",
    stamp: "CN-T6 · TECH THEFT",
    baseline: "2026-12",
    keywords: [
      "tsmc",
      "반도체 기술",
      "trade secret",
      "영업비밀",
      "technology theft",
      "기술 탈취",
      "espionage",
      "산업스파이",
      "national security act",
      "반도체 공정",
      "semiconductor theft",
    ],
    assets: ["tsmc", "asml", "defense", "china-tech"],
    confirmedKo:
      "타이완 검찰은 2026년 7월 20일 TSMC 전 부매니저 천(陳) 씨를 국가안보법·영업비밀법 위반으로 기소하고 징역 7년을 구형했습니다. 그는 2023년 5월~2024년 2월 홍콩 여권을 가진 딩샤오후(丁小琥)와 공모해 중국에 반도체 소재분석기업을 세우려 했고, 국가핵심기술로 분류된 문서 21건을 권한 없이 복사했습니다. TSMC 내부 점검에서 문서는 회수됐습니다. 중국 국가안전부도 2026년 4월 반도체 공정·희토류 정보 유출 사건을 공개했습니다.",
    confirmedEn:
      "On 20 July 2026 Taiwanese prosecutors indicted a former TSMC deputy manager surnamed Chen under the National Security Act and Trade Secrets Act, seeking seven years. Prosecutors said Chen conspired with Hong Kong passport holder Ding Xiaohu between May 2023 and February 2024 to establish a semiconductor materials analysis firm in China and copied 21 confidential national core technology documents; TSMC recovered them. China's Ministry of State Security also publicised semiconductor process and rare-earth leak cases in April 2026.",
    unconfirmedKo:
      "문서가 실제 중국으로 넘어갔는지와 배후 지시 여부는 재판에서 다퉈집니다. 기소 내용은 판결 전 혐의이며, 중국 측 사건 설명은 중국 당국 발표 기준입니다.",
    unconfirmedEn:
      "Whether documents actually reached China and who directed the effort remain contested at trial. Indictment allegations are not verdicts, and the Chinese cases rest on MSS statements.",
    primarySources: [
      { label: "CSIS — 중국의 새 경제 보복 (2026-12-16)", url: "https://www.csis.org/analysis/chinas-new-approach-economic-retaliation" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "TSMC 전 직원, 영업비밀 탈취 혐의 기소 (타이베이타임스, 2026-07-21)",
        labelEn: "Ex-TSMC worker indicted for alleged trade secret theft",
        url: "https://www.taipeitimes.com/News/taiwan/archives/2026/07/21/2003861105",
        source: "Taipei Times",
      },
      {
        labelKo: "타이완, TSMC 기술 유출 혐의 첫 국가안보 기소 (2026-07-20)",
        labelEn: "Taiwan indicts ex-TSMC manager for allegedly stealing chip secrets for China",
        url: "https://www.tomshardware.com/tech-industry/taiwan-inducts-ex-tsmc-manager-for-allegedly-stealing-chip-secrets-for-china",
        source: "Tom's Hardware",
      },
      {
        labelKo: "중국 국가안전부, 반도체·희토류 유출 사건 공개 (2026-04-23)",
        labelEn: "Chinese state security warns of industrial chain risks",
        url: "https://www.globaltimes.cn/page/202604/1359591.shtml",
        source: "Global Times",
      },
      {
        labelKo: "타이완 첫 TSMC 기술 유출 기소 (2026-07-22)",
        labelEn: "Taiwan Issues First National Security Indictment for TSMC Leak to China",
        url: "https://dominotheory.com/taiwan-issues-first-national-security-indictment-for-tsmc-leak-to-china/",
        source: "Domino Theory",
      },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "cn-overseas-bases",
    country: "cn",
    kind: "trend",
    titleKo: "해외 거점·우주추적망과 위안왕",
    titleEn: "Overseas base, space-tracking network and Yuan Wang ships",
    oneLinerKo:
      "지부티 기지 확장, 남반구 우주추적소, 위안왕 추적선 항로를 같이 봅니다.",
    oneLinerEn:
      "The Djibouti base expansion, southern-hemisphere space-tracking sites and Yuan Wang tracking-ship routes.",
    lat: 11.59,
    lng: 43.15,
    placeKo: "지부티 기지",
    placeEn: "PLA Support Base, Djibouti",
    photoId: "cn-jiuquan",
    stamp: "CN-T7 · OVERSEAS",
    baseline: "2026-12",
    keywords: [
      "djibouti",
      "지부티",
      "yuan wang",
      "위안왕",
      "overseas base",
      "해외기지",
      "tracking ship",
      "추적선",
      "sri lanka",
      "스리랑카",
      "space tracking",
      "우주추적",
    ],
    assets: ["shipping", "defense", "tsmc"],
    confirmedKo:
      "CSIS는 2026년 9월 위성사진 분석에서 중국이 지부티 기지에 위성통신 안테나·HF 안테나·레이더 덮개 같은 통신·정보시설을 늘렸다고 밝혔습니다. CSIS는 또 2026년 1월 나미비아 스바코프문트 등 남반구 우주추적소 확장을 정리했습니다. 인도 양해는 위안왕 7호가 2026년 4월 순다해협을 지나 미사일 시험 통고 시점과 겹쳤다고 기록했습니다.",
    confirmedEn:
      "In a September 2026 satellite-imagery analysis CSIS reported that China upgraded its Djibouti base with satellite-communication, HF antenna and radome facilities. CSIS in January 2026 also documented expansion of space-tracking stations in the southern hemisphere, including Swakopmund in Namibia. Indian reporting recorded Yuan Wang 7 entering the Indian Ocean through the Sunda Strait in April 2026 around the timing of an Indian missile-test notice.",
    unconfirmedKo:
      "해외 기지가 실제 작전·정보 수집에 쓰이는지 공개 자료만으로는 단정하기 어렵습니다. 위안왕 항로의 임무 내용은 선박 자체 발표가 없으면 미확인입니다.",
    unconfirmedEn:
      "Public sources alone cannot confirm operational or intelligence use of the overseas sites. The mission of Yuan Wang voyages stays unconfirmed without statements from the operators.",
    primarySources: [
      { label: "CSIS — 지부티 기지 확장 (2026-09-17)", url: "https://features.csis.org/hiddenreach/china-djibouti-base-upgrade/" },
      { label: "CSIS — 중국 우주 외교 (2026-01-15)", url: "https://features.csis.org/hiddenreach/china-space-diplomacy-global-south/" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "지부티 기지 확장 (CSIS, 2026-09-17)",
        labelEn: "Extended Range: China Upgrades Its Military Base in Djibouti",
        url: "https://features.csis.org/hiddenreach/china-djibouti-base-upgrade/",
        source: "CSIS",
      },
      {
        labelKo: "중국의 우주 외교 (CSIS, 2026-01-15)",
        labelEn: "In China's Orbit: Beijing's Space Diplomacy in the Global South",
        url: "https://features.csis.org/hiddenreach/china-space-diplomacy-global-south/",
        source: "CSIS",
      },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "ru-gru-sabotage",
    country: "ru",
    kind: "sabotage",
    titleKo: "GRU 29155 유럽 물류·방화·GPS·발트해 해저케이블 사보타주",
    titleEn: "GRU Unit 29155: European logistics, arson, GPS and Baltic cable sabotage",
    oneLinerKo:
      "독일 라이프치히 공항 폭약 드론 시도와 리투아니아·폴란드 소포 방화, 발트해 케이블 사고를 잇는 유럽 내 방해 공작 축입니다.",
    oneLinerEn:
      "The Leipzig airport explosives drone attempt, parcel arson in Lithuania and Poland, and Baltic cable incidents form one European sabotage axis.",
    lat: 57.6,
    lng: 20.0,
    placeKo: "발트해 중부·유럽",
    placeEn: "Central Baltic / Europe",
    photoId: "ru-nordstream",
    stamp: "RU-T1 · GRU/29155",
    baseline: "2026-12",
    espionageCardIds: ["ru-gru-leipzig"],
    keywords: [
      "gru",
      "29155",
      "sabotage",
      "사보타주",
      "발트",
      "baltic",
      "cable",
      "해저케이블",
      "gps jamming",
      "gps 교란",
      "arson",
      "방화",
      "leipzig",
      "라이프치히",
      "하이브리드",
      "hybrid",
      "dhl",
      "소포",
    ],
    assets: ["gas", "defense", "shipping", "eurusd", "cyber", "drone", "grid-infra"],
    confirmedKo:
      "독일 연방정부는 2026년 8월 4일 라이프치히/할레 공항에서 우크라이나 수송기 부근에 폭약 드론을 보낸 책임을 러시아 GRU에 돌렸고, 연방검찰은 라트비아·러시아 이중국적자와 벨라루스인을 수사 중입니다. 폴리티코가 2026년 10월 보도한 독일 연방경찰 수사 파일과 유로저스트는 리투아니아·폴란드·영국·독일에서 잇따른 자동 점화 소포와 리투아니아 창고 폭약이 러시아 군사정보기구, 특히 29155부대 연계로 의심된다고 적었습니다. 유로저스트는 2026년 3월 이 소포 작전과 관련해 리투아니아·폴란드에서 22명이 수사 대상에 올랐다고 밝혔습니다.",
    confirmedEn:
      "On 1 September 2026 Germany formally blamed Russia's GRU for sending an explosives-laden drone near Ukrainian cargo aircraft at Leipzig/Halle on 4 August, and federal prosecutors are investigating a Latvian-Russian dual national and a Belarusian. German federal police files reported by Politico and Eurojust describe self-igniting parcels in Lithuania, Poland, the UK and Germany and explosive caches in Lithuania suspected to be linked to Russian military intelligence, especially Unit 29155. Eurojust said in March 2026 that 22 suspects had been identified in Lithuania and Poland.",
    unconfirmedKo:
      "러시아는 연루를 부인했고 용의자들은 재판 전입니다. 발트해 개별 케이블 단선은 사고·기상·조선 미숙으로 결론 난 사례도 있어(스웨덴, 2025년 10월) 사건마다 조사 결과를 봐야 합니다.",
    unconfirmedEn:
      "Russia denies involvement and suspects have not been tried. Some Baltic cable breaks were found to be accidental or weather-related (Sweden, October 2025), so each case needs its own investigation.",
    primarySources: [
      { label: "유로저스트 — 유럽 방화 공격 조직 기소 (2026-03-06)", url: "https://www.eurojust.europa.eu/news/joint-investigation-team-disrupts-group-using-self-igniting-parcels-terrorist-attacks" },
      { label: "유로저스트 — 유럽 방화 기소 (2026-01-27)", url: "https://www.eurojust.europa.eu/news/terrorist-group-responsible-arson-attacks-across-europe-taken-court" },
      { label: "CSIS — 해저케이블 보호 (2024-08-16)", url: "https://www.csis.org/analysis/safeguarding-subsea-cables-protecting-cyber-infrastructure-amid-great-power-competition" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "라이프치히 실패한 공격이 드러낸 러시아 작전 (POLITICO, 2026-10-02)",
        labelEn: "How a failed attack in Leipzig revealed a wider Russian campaign",
        url: "https://www.politico.eu/article/failed-attack-leipzig-wider-russia-campaign-attacks/",
        source: "POLITICO",
      },
      {
        labelKo: "러시아의 유럽 사보타주 비밀 작전 (뉴요커, 2026-02-09)",
        labelEn: "Inside Russia's Secret Campaign of Sabotage in Europe",
        url: "https://www.newyorker.com/magazine/2026/02/09/to-build-a-fire",
        source: "The New Yorker",
      },
      {
        labelKo: "유로저스트 — 자동 점화 소포 작전 (2026-03-06)",
        labelEn: "Joint investigation team disrupts group using self-igniting parcels",
        url: "https://www.eurojust.europa.eu/news/joint-investigation-team-disrupts-group-using-self-igniting-parcels-terrorist-attacks",
        source: "Eurojust",
      },
      {
        labelKo: "유로저스트 — 유럽 방화 공격 기소 (2026-01-27)",
        labelEn: "Terrorist group responsible for arson attacks across Europe taken to court",
        url: "https://www.eurojust.europa.eu/news/terrorist-group-responsible-arson-attacks-across-europe-taken-court",
        source: "Eurojust",
      },
      {
        labelKo: "머니히에서 프레쇼우·라이프치히까지 (EUobserver, 2026-09-29)",
        labelEn: "From Munich to Prešov and Leipzig: a GRU-linked sabotage network",
        url: "https://euobserver.com/239960/from-munich-to-presov-and-leipzig-a-gru-linked-sabotage-network-operated-from-slovak-territory/",
        source: "EUobserver",
      },
      {
        labelKo: "벨링캣 — GRU 29155 체코·불가리아 작전 (2021-04-26)",
        labelEn: "How GRU Sabotage and Assassination Operations in Czechia and Bulgaria Sought to Undermine Ukraine",
        url: "https://www.bellingcat.com/news/europe/2021/04/26/how-gru-sabotage-and-assassination-operations-in-czechia-and-bulgaria-sought-to-undermine-ukraine/",
        source: "Bellingcat",
      },
      {
        labelKo: "대서양위원회 — 발트해 케이블 단선 대응 (2025-11-26)",
        labelEn: "How the Baltic Sea nations have tackled suspicious cable cuts",
        url: "https://www.atlanticcouncil.org/in-depth-research-reports/issue-brief/how-the-baltic-sea-nations-have-tackled-suspicious-cable-cuts/",
        source: "Atlantic Council",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ru-winter-grid",
    country: "ru",
    kind: "sabotage",
    titleKo: "우크라 겨울 전력망 타격",
    titleEn: "Winter strikes on Ukraine's power grid",
    oneLinerKo:
      "러시아가 겨울마다 우크라이나 전력·난방·철도·항만을 겨냥하는 장거리 타격을 늘리는 축입니다.",
    oneLinerEn:
      "Russia steps up long-range strikes on Ukraine's power, heating, rail and port systems each winter.",
    lat: 50.45,
    lng: 30.52,
    placeKo: "키이우·오데사",
    placeEn: "Kyiv / Odesa",
    photoId: "ru-plesetsk",
    stamp: "RU-T2 · GRID/WINTER",
    baseline: "2026-12",
    keywords: [
      "power grid",
      "전력망",
      "우크라이나",
      "ukraine",
      "energy infrastructure",
      "에너지 인프라",
      "winter",
      "겨울",
      "shahed",
      "샤헤드",
      "drone strike",
      "미사일 공격",
      "odesa",
      "오데사",
    ],
    assets: ["gas", "defense", "oil", "eurusd", "cyber", "drone", "grid-infra"],
    confirmedKo:
      "CSIS 퓨처스랩은 2026년 7월 보고서에서 2023년부터 2026년 초까지 우크라이나 주별 피해 보고가 크게 늘었고, 겨울에는 월별 피해 강도가 약 20% 높아지며 샤헤드 드론 발사가 약 24%, 순항미사일이 14% 늘었다고 분석했습니다. RUSI는 2026년 11월 러시아가 에너지·수송·난방 시설 타격을 더 체계적으로 조율하고 있다고 전했습니다.",
    confirmedEn:
      "In a July 2026 report CSIS Futures Lab found that reported damage across Ukrainian oblasts rose sharply from 2023 to early 2026, that winter damage intensity was about 20% higher per month, with Shahed launches up about 24% and cruise missiles 14%. RUSI reported in November 2026 that Russia is increasingly coordinating strikes on energy, transport and heating infrastructure.",
    unconfirmedKo:
      "겨울 타격의 정확한 발사 수와 피해 복구 능력은 우크라이나 공군·지방정부 발표에 따라 달라집니다. 에너지 휴전 협상의 성사 여부는 미확인입니다.",
    unconfirmedEn:
      "Exact launch counts and repair capacity vary with Ukrainian air-force and local-government reporting. Whether an energy truce is agreed remains unconfirmed.",
    primarySources: [
      { label: "CSIS — 러시아 미사일·드론 작전의 지리 (2026-07-07)", url: "https://www.csis.org/analysis/geography-coercion-russian-missile-and-drone-campaigns-ukraine" },
      { label: "CSIS — 우크라이나 에너지 휴전 (2026-09-29)", url: "https://www.csis.org/analysis/energy-truce-viable-ukraine-war" },
      { label: "RUSI — 우크라이나 전력망 공격 격화 (2026-11-21)", url: "https://www.rusi.org/news-and-comment/in-the-news/russian-attacks-ukraines-energy-grid-intensify-ahead-winter" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "러시아 미사일·드론 작전의 지리 (CSIS, 2026-07-07)",
        labelEn: "The Geography of Coercion: Russian Missile and Drone Campaigns in Ukraine",
        url: "https://www.csis.org/analysis/geography-coercion-russian-missile-and-drone-campaigns-ukraine",
        source: "CSIS",
      },
      {
        labelKo: "우크라이나 에너지 휴전은 가능한가 (CSIS, 2026-09-29)",
        labelEn: "Is an Energy Truce Viable in the Ukraine War?",
        url: "https://www.csis.org/analysis/energy-truce-viable-ukraine-war",
        source: "CSIS",
      },
      {
        labelKo: "우크라이나 전력망 공격 격화 (RUSI, 2026-11-21)",
        labelEn: "Russian attacks on Ukraine's energy grid intensify ahead of winter",
        url: "https://www.rusi.org/news-and-comment/in-the-news/russian-attacks-ukraines-energy-grid-intensify-ahead-winter",
        source: "RUSI",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ru-shadow-fleet",
    country: "ru",
    kind: "maritime",
    titleKo: "그림자 선단·전시 경제 균열",
    titleEn: "Shadow fleet and wartime economic strains",
    oneLinerKo:
      "AIS를 끄고 국적·선명을 바꾸는 유조선단과 전시 경제의 인플레이션·재정 압력을 함께 봅니다.",
    oneLinerEn:
      "Tankers that switch off AIS and flags, alongside wartime inflation and fiscal strain.",
    lat: 59.9,
    lng: 29.1,
    placeKo: "발트해·페르시아만",
    placeEn: "Baltic Sea / Persian Gulf",
    photoId: "ru-nordstream",
    stamp: "RU-T3 · SHADOW FLEET",
    baseline: "2026-12",
    keywords: [
      "shadow fleet",
      "그림자 선단",
      "그림자 유조선",
      "tanker",
      "유조선",
      "ais spoofing",
      "spoofing",
      "sanctions",
      "제재",
      "sovcomflot",
      "소브콤플로트",
      "inflation",
      "인플레이션",
      "war economy",
      "전시경제",
    ],
    assets: ["oil", "gas", "shipping", "gold", "shipbuilding"],
    confirmedKo:
      "OCCRP는 2026년 12월 스카이루스 데이터를 인용해 2025년 1월~2026년 3월 AIS 위치를 조작한 의심 선박 245척을 확인했고, 그중 149척이 이미 제재를 받았다고 보도했습니다. IKAR는 그림자 선단이 러시아 국가 기관·국영 에너지·해운 기업의 조율 아래 움직인다고 분석했습니다. ODNI 2026 평가는 러시아가 제재에 견디지만 재정 적자 확대와 민간 투자 부족으로 장기 침체와 중국 의존 위험이 커진다고 평가했습니다.",
    confirmedEn:
      "In December 2026 OCCRP cited SkyTruth data identifying 245 ships showing signs of spoofing between January 2025 and March 2026, of which 149 were already sanctioned. IKAR analysed the shadow fleet as coordinated with Russian state bodies and state energy and shipping firms. The ODNI 2026 assessment said Russia is likely to remain resilient to sanctions but at the cost of wider deficits and underinvestment, raising long-term stagnation and dependence on China.",
    unconfirmedKo:
      "개별 선박의 실제 소유주와 원유 원산지 세탁 여부는 선적·구매자 공시가 확인되지 않으면 미확인입니다. 그림자 선단의 규모 추정은 기관마다 다릅니다.",
    unconfirmedEn:
      "Actual ownership and oil-origin laundering for individual ships stay unconfirmed without cargo and buyer disclosures. Estimates of the fleet's size differ by institution.",
    primarySources: [
      { label: "CSIS — 제재 속 러시아의 중국 의존 (2026-10-09)", url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions" },
      { label: "USCC — 중국의 제재 회피 조장 (2025-11)", url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "그림자 선단, 위치를 속이고 제재 원유를 옮기다 (OCCRP, 2026-12-16)",
        labelEn: "How a 'Shadow Fleet' of Tankers Faked Their Location",
        url: "https://www.occrp.org/en/investigation/how-a-shadow-fleet-of-tankers-faked-their-location-and-moved-sanctioned-oil-for-iran-russia-and-venezuela",
        source: "OCCRP",
      },
      {
        labelKo: "그림자 선단 선원들 (OCCRP, 2026-06-09)",
        labelEn: "Eyes On The Crew: The Russian Watchmen Aboard Shadow Fleet Tankers",
        url: "https://www.occrp.org/en/investigation/eyes-on-the-crew-the-russian-watchmen-aboard-moscows-sanctioned-shadow-fleet-tankers",
        source: "OCCRP",
      },
      {
        labelKo: "IKAR — 제재 회피 시스템 (2026-04-27)",
        labelEn: "System of Sanctions Evasion: IKAR's Investigation",
        url: "https://ikar-thinktank.org/en/analytics/system-of-sanctions-evasion",
        source: "IKAR Think Tank",
      },
      {
        labelKo: "ICDS — 러시아 국적 선단 (2026-07)",
        labelEn: "Under the Russian Flag",
        url: "https://icds.ee/static/icds_analysis_under_the_russian_flag_tomio_july_2026.pdf",
        source: "ICDS",
      },
      {
        labelKo: "제재 속 러시아의 중국 의존 (CSIS, 2026-10-09)",
        labelEn: "Russia's Turn to China Under Sanctions",
        url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions",
        source: "CSIS",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ru-arctic-gps",
    country: "ru",
    kind: "sabotage",
    titleKo: "북극·GPS 스푸핑·대위성(ASAT)",
    titleEn: "Arctic, GPS spoofing and anti-satellite threats",
    oneLinerKo:
      "노르웨이 북부·북극 항로의 GPS 재밍, 우주 기반 전자전과 대위성 위협을 봅니다.",
    oneLinerEn:
      "GPS jamming in northern Norway and the Arctic route, space-based electronic warfare and anti-satellite threats.",
    lat: 69.65,
    lng: 18.96,
    placeKo: "노르웨이 북부·북극",
    placeEn: "Northern Norway / Arctic",
    photoId: "ru-novaya",
    stamp: "RU-T4 · ARCTIC/SPACE",
    baseline: "2026-12",
    keywords: [
      "arctic",
      "북극",
      "gps spoofing",
      "gps 스푸핑",
      "jamming",
      "재밍",
      "asat",
      "대위성",
      "anti-satellite",
      "kosmos 2546",
      "electronic warfare",
      "전자전",
      "counterspace",
      "스푸핑",
    ],
    assets: ["defense", "gas", "shipping", "gold"],
    confirmedKo:
      "SINTEF와 텍사스대 연구팀은 2026년 10월 유럽 GPS 간섭과 함께 관측된 수상한 신호를 러시아 위성 코스모스 2546에서 보낸 것으로 위치를 좁혔습니다. 대서양위원회는 2026년 1월 보고서에서 러시아가 GPS·위성통신 재밍·스푸핑과 우주 전자전, 대위성 능력을 키운다고 정리했습니다. GMF·하이브리드 CoE 보고서는 북극에서 케이블·센서 사보타주와 GPS 교란 위협이 커지고 있다고 적었습니다.",
    confirmedEn:
      "In October 2026 SINTEF and University of Texas researchers traced mysterious signals seen alongside GPS interference in Europe to the Russian satellite Kosmos 2546. An Atlantic Council report in January 2026 said Russia is expanding GPS and satcom jamming, spoofing, space electronic warfare and anti-satellite capabilities. A GMF/Hybrid CoE paper described growing Arctic risks from cable and sensor sabotage and GPS jamming.",
    unconfirmedKo:
      "코스모스 2546 신호의 목적은 아직 확인되지 않았습니다(기술 시험 또는 통신·경보계 가능성). ASAT 실제 사용 의도는 공개 자료로 단정하지 않습니다.",
    unconfirmedEn:
      "The purpose of the Kosmos 2546 signals is not confirmed (technology testing or a communications/alert system are possibilities). Intent to use ASAT capabilities is not established from public sources.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "NATO", url: "https://www.nato.int/" },
      { label: "Atlantic Council — 러시아의 우주 위협 대응 (2026-01)", url: "https://www.atlanticcouncil.org/wp-content/uploads/2026/01/countering-russian-escalation-in-space.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "러시아 위성에서 온 미스터리 신호 (SINTEF, 2026-10-21)",
        labelEn: "SINTEF measurements trace mysterious signals to Russian satellite",
        url: "https://www.sintef.no/en/latest-news/2026/precise-measurements-from-sintef-revealed-a-russian-satellite/",
        source: "SINTEF",
      },
      {
        labelKo: "러시아의 우주 위협 대응 (Atlantic Council, 2026-01)",
        labelEn: "Countering Russian escalation in space",
        url: "https://www.atlanticcouncil.org/wp-content/uploads/2026/01/countering-russian-escalation-in-space.pdf",
        source: "Atlantic Council",
      },
      {
        labelKo: "북극의 러시아·중국 하이브리드 위협 (GMF·Hybrid CoE, 2026-01)",
        labelEn: "Bracing for a cold front: Russian and Chinese hybrid threat capabilities in the Arctic",
        url: "https://www.gmfus.org/sites/default/files/2026-01/20260121-Hybrid-CoE-Paper-28-Bracing-for-a-cold-front-Assessing-Russian-and-Chinese-strategic-objectives-and-hybrid-threat-capabilities-in-the-Arctic-WEB.pdf",
        source: "GMF · Hybrid CoE",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ru-africa-corps",
    country: "ru",
    kind: "trend",
    titleKo: "아프리카 군단 확장",
    titleEn: "Africa Corps expansion",
    oneLinerKo:
      "와그너를 대체한 러시아 국영 아프리카 군단이 말리·니제르·수단·리비아로 넓어지며 자원·기지 접근을 노립니다.",
    oneLinerEn:
      "Russia's state-run Africa Corps, which replaced Wagner, spreads across Mali, Niger, Sudan and Libya for resources and base access.",
    lat: 12.65,
    lng: 8.0,
    placeKo: "말리·사헬",
    placeEn: "Mali / Sahel",
    photoId: "ru-severodvinsk",
    stamp: "RU-T5 · AFRICA CORPS",
    baseline: "2026-12",
    keywords: [
      "africa corps",
      "아프리카 군단",
      "wagner",
      "와그너",
      "mali",
      "말리",
      "niger",
      "니제르",
      "sahel",
      "사헬",
      "libya",
      "리비아",
      "sudan",
      "수단",
      "guinea",
      "기니",
    ],
    assets: ["gold", "defense", "oil"],
    confirmedKo:
      "CSIS는 2026년 5월 분석에서 말리 반군·지하디스트 연합 공세로 국방장관이 숨지고 러시아 아프리카 군단이 키달에서 밀려났다고 정리했습니다. IISS는 2026년 10월 보고서에서 러시아가 아프리카 군단 규모를 늘리며 사헬·아프리카의 뿔·북아프리카에서 군사 거점과 상시 기지 확보를 노린다고 평가했습니다. 센트리는 아프리카 군단이 기니 항만과 러시아·기니 기업을 통해 말리에 장비를 보냈다고 조사했습니다.",
    confirmedEn:
      "CSIS analysed in May 2026 that coordinated insurgent and jihadist attacks in Mali killed the defence minister and forced Russia's Africa Corps out of Kidal. IISS in October 2026 said Russia is enlarging the Africa Corps and seeking military access and permanent bases across the Sahel, Horn of Africa and North Africa. The Sentry investigated how Africa Corps used Guinea's port and Russian-Guinean firms to move equipment to Mali.",
    unconfirmedKo:
      "아프리카 군단의 실제 병력 수와 기지 건설 계획은 러시아 국방부 발표가 없으면 미확인입니다. 민간인 피해 보고는 인권단체·현지 조사 기준입니다.",
    unconfirmedEn:
      "Africa Corps troop numbers and base plans stay unconfirmed without Russian defence ministry statements. Civilian harm reports rest on rights groups and local investigations.",
    primarySources: [
      { label: "CSIS — 말리 공세와 아프리카 군단 (2026-05-05)", url: "https://www.csis.org/analysis/lessons-united-states-militant-attacks-killed-malis-defense-minister" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "말리 공세가 드러낸 아프리카 군단의 한계 (CSIS, 2026-05-05)",
        labelEn: "Lessons for the United States in the Militant Attacks that Killed Mali's Defense Minister",
        url: "https://www.csis.org/analysis/lessons-united-states-militant-attacks-killed-malis-defense-minister",
        source: "CSIS",
      },
      {
        labelKo: "러시아의 글로벌 사우스 접근 (Chatham House, 2026-12-10)",
        labelEn: "Russia's outreach to the Global South",
        url: "https://www.chathamhouse.org/sites/default/files/2026-12/2026-12-10-russia-outreach-global-south-sabanadze.pdf",
        source: "Chatham House",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "ru-dprk-tech",
    country: "ru",
    kind: "trend",
    titleKo: "대북 군사 기술 거래",
    titleEn: "Military technology transfers to North Korea",
    oneLinerKo:
      "러시아가 북한에 방공·전자전·위성·핵추진잠수함 관련 기술과 데이터를 넘긴다는 공개 평가입니다.",
    oneLinerEn:
      "Public assessments of Russian transfers to North Korea: air defence, electronic warfare, satellites and nuclear-submarine related technology.",
    lat: 55.7558,
    lng: 37.6173,
    placeKo: "모스크바",
    placeEn: "Moscow",
    photoId: "ru-plesetsk",
    stamp: "RU-T6 · DPRK TECH",
    baseline: "2026-12",
    keywords: [
      "dprk russia",
      "북러",
      "technology transfer",
      "기술 이전",
      "pantsir",
      "판치르",
      "s-400",
      "satellite",
      "위성",
      "nuclear submarine",
      "핵추진 잠수함",
      "air defense",
      "방공",
    ],
    assets: ["defense", "krwusd", "gold"],
    confirmedKo:
      "38 North는 2026년 5월 보고서에서 러시아가 북한의 핵추진 탄도미사일잠수함(SSBN) 추진체나 냉각·노심 부품을 넘겼을 가능성과 영변 농축 확대·신형 미사일 기술 협력을 정리했습니다. 2026년 8월에는 북한이 러시아의 차세대 핵심 군사 기술 이전과 방산 공동생산을 대가로 요구할 수 있다고 분석했습니다. 미 재무부·국무부와 EU·영국은 관련 거래를 제재 대상으로 지정해 왔습니다.",
    confirmedEn:
      "A 38 North report in May 2026 discussed possible Russian transfers of SSBN propulsion systems or reactor parts and expanded Yongbyon enrichment and missile cooperation. In August 2026 it assessed that Pyongyang may bargain for faster transfer of next-generation Russian military technologies and defence co-production. The US Treasury, State Department, EU and UK have designated related transactions.",
    unconfirmedKo:
      "구체적인 이전 품목·계약·시점은 양국 공식 발표가 없으면 미확인입니다. 기술 이전이 실제 핵추진잠수함 진수로 이어질지는 장기 변수입니다.",
    unconfirmedEn:
      "Specific items, contracts and dates stay unconfirmed without official statements from both governments. Whether transfers lead to an operational nuclear-powered submarine is a long-term variable.",
    primarySources: [
      { label: "38 North — 북한 확장 핵단지 속 러시아 연결고리 (2026-05-13)", url: "https://www.38north.org/2026/05/tracing-russian-linkages-in-north-koreas-expanding-nuclear-complex/" },
      { label: "38 North — 모스크바와 끝까지? (2026-08-25)", url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/" },
      { label: "UN 안보리 1718 제재위원회", url: "https://www.un.org/securitycouncil/sanctions/1718" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "북한 확장 핵단지 속 러시아 연결고리 (2026-05-13)",
        labelEn: "Tracing Russian Linkages in North Korea's Expanding Nuclear Complex",
        url: "https://www.38north.org/2026/05/tracing-russian-linkages-in-north-koreas-expanding-nuclear-complex/",
        source: "38 North",
      },
      {
        labelKo: "모스크바와 끝까지? (2026-08-25)",
        labelEn: "All the Way With Moscow? Pyongyang's Strategic Calculations",
        url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/",
        source: "38 North",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "ir-hormuz-mines",
    country: "ir",
    kind: "maritime",
    titleKo: "호르무즈 해상 차단·기뢰·드론",
    titleEn: "Hormuz closure threat: mines, drones and shipping disruption",
    oneLinerKo:
      "2026년 2월 미·이스라엘-이란 전쟁 뒤 호르무즈에 깔린 기뢰와 통항 차단, 드론·미사일 위협이 남긴 위험입니다.",
    oneLinerEn:
      "Mines laid after the February 2026 US–Israeli war with Iran, blocked transits, and remaining drone and missile threats.",
    lat: 26.57,
    lng: 56.25,
    placeKo: "이란-오만 호르무즈 해협",
    placeEn: "Strait of Hormuz",
    photoId: "ir-hormuz",
    stamp: "IR-T1 · HORMUZ",
    baseline: "2026-12",
    keywords: [
      "hormuz",
      "호르무즈",
      "mines",
      "기뢰",
      "해상 차단",
      "blockade",
      "tanker",
      "유조선",
      "drone",
      "드론",
      "shipping",
      "통항",
      "centcom",
      "explosive boat",
    ],
    assets: ["oil", "gas", "shipping", "gold", "drone", "shipbuilding"],
    confirmedKo:
      "스팀슨 센터는 2026년 3월 호르무즈에 수십 기 기뢰가 깔렸다는 추정과 이란의 기뢰전 준비를 정리했습니다. 채텀하우스는 2026년 6월 중심 항로 주변에 4개 의심 기뢰구역이 있고 통항이 하루 평균 약 25척으로 줄어 전쟁 전 약 125척보다 크게 낮다고 적었습니다. 미 중부사령부는 2026년 8월 말 국제 항로의 기뢰를 모두 제거했다고 발표했지만, 센터포마리타임스트래티지는 이란이 재기뢰를 시도하고 있다고 전했습니다.",
    confirmedEn:
      "In March 2026 the Stimson Center laid out estimates that roughly a dozen mines had been laid in the Strait of Hormuz and Iran's long-planned mine warfare. Chatham House said in June 2026 that four suspected minefield areas surrounded the main lanes and daily transits had fallen to about 25 vessels from about 125 before the war. US Central Command said in late August 2026 it had cleared all mines from international shipping lanes, while the Center for Maritime Strategy reported Iranian attempts to re-mine the route.",
    unconfirmedKo:
      "이란이 남긴 기뢰의 정확한 수와 위치는 이란 당국이 공개하지 않았습니다. 통항 재개 일정과 보험료는 선주·해운 기관 발표로 확인해야 합니다.",
    unconfirmedEn:
      "Iran has not publicly confirmed the number or location of remaining mines. The timetable for restored transit and insurance rates must be checked in shipowner and shipping-agency statements.",
    primarySources: [
      { label: "스팀슨 센터 — 이란 기뢰 부설 (2026-03-23)", url: "https://www.stimson.org/2026/five-things-to-know-about-iranian-minelaying/" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS — 이란 군사력 재건 막기 (2026-06-23)", url: "https://www.csis.org/analysis/preventing-irans-military-reconstitution" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "이란 기뢰 부설 다섯 가지 (Stimson, 2026-03-23)",
        labelEn: "Five Things to Know About Iranian Minelaying",
        url: "https://www.stimson.org/2026/five-things-to-know-about-iranian-minelaying/",
        source: "Stimson Center",
      },
      {
        labelKo: "워싱턴의 대기뢰 각성 (Center for Maritime Strategy, 2026-10-15)",
        labelEn: "Washington's Counter-Mine Wakeup Call",
        url: "https://centerformaritimestrategy.org/publications/washingtoncounterminewakeupcall/",
        source: "Center for Maritime Strategy",
      },
      {
        labelKo: "호르무즈 위협 평가 (JINSA, 2026-03-19)",
        labelEn: "Scared Strait: Ending Iran's Threats to Hormuz and the Gulf",
        url: "https://jinsa.org/jinsa_report/scared-strait-ending-irans-threats-to-hormuz-and-the-gulf/",
        source: "JINSA",
      },
      {
        labelKo: "이란, 호르무즈 재개방 제안 (AA, 2026-11-03)",
        labelEn: "Iran says talks with Saudi Arabia continue",
        url: "https://www.aa.com.tr/en/middle-east/iran-says-talks-with-saudi-arabia-continue-seeks-regional-security-free-of-foreign-military-presence-/4109580",
        source: "Anadolu Agency",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-iaea-tension",
    country: "ir",
    kind: "nuclear",
    titleKo: "핵시설·IAEA 사찰 긴장",
    titleEn: "Nuclear sites and IAEA inspection standoff",
    oneLinerKo:
      "2026년 2월 전쟁 뒤 IAEA 사찰이 거의 끊긴 가운데 이란 농축 우라늄 재고와 시설 상태가 확인되지 않고 있습니다.",
    oneLinerEn:
      "After the February 2026 war IAEA inspections have all but stopped, leaving Iran's enriched uranium stockpile and site status unverified.",
    lat: 33.725,
    lng: 51.725,
    placeKo: "이스파한주 나탄즈",
    placeEn: "Natanz, Isfahan Province",
    photoId: "ir-natanz",
    stamp: "IR-T2 · IAEA",
    baseline: "2026-12",
    keywords: [
      "iaea",
      "natanz",
      "나탄즈",
      "fordow",
      "포르도",
      "enrichment",
      "농축",
      "safeguards",
      "사찰",
      "inspections",
      "원자력",
      "nuclear",
      "grossi",
      "그로시",
    ],
    assets: ["oil", "defense", "gold", "uranium", "nuclear-power"],
    confirmedKo:
      "IAEA 2026년 6월 이사회 보고서(GOV/2026/33)는 2026년 2월 28일 미·이스라엘 공격 이후 부셰르를 제외한 이란 핵시설에서 사찰이 거의 이뤄지지 못했고, 농축 우라늄 재고 규모·위치·농축도와 원심분리기 보유량을 확인할 수 없다고 적었습니다. 2025년 6월 공격 전까지 60% 농축 우라늄이 440.9kg 있었다고 IAEA는 추정했습니다. 2026년 10월 이사회는 이란의 불이행을 안보리에 보고하기로 의결했습니다.",
    confirmedEn:
      "IAEA board report GOV/2026/33 (June 2026) said that since the US–Israeli attacks of 28 February 2026 the Agency had been unable to conduct safeguards activities at all Iranian nuclear sites except Bushehr and could not verify the size, location, enrichment level or whereabouts of the enriched uranium stockpile or centrifuge inventory. The IAEA estimated 440.9 kg of uranium enriched to 60% existed before the June 2025 attacks. In October 2026 the IAEA board decided to report Iran's non-compliance to the UN Security Council.",
    unconfirmedKo:
      "이란은 2025년 6월 이후 우라늄 재고 위치와 시설 피해를 제대로 신고하지 않았습니다. 핵무기 개발 단계와 '핵 문턱' 시점은 공개 자료만으로 판단할 수 없습니다.",
    unconfirmedEn:
      "Iran has not fully declared the stockpile's location or facility damage since June 2025. The stage of weapons development and any nuclear breakout timeline cannot be judged from public sources.",
    primarySources: [
      { label: "IAEA 이란 사찰·검증 보고서 (GOV/2026/33)", url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "IAEA 이란 사찰·검증 보고서 (GOV/2026/33)",
        labelEn: "Implementation of the NPT Safeguards Agreement — Iran (GOV/2026/33)",
        url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf",
        source: "IAEA",
      },
      {
        labelKo: "IAEA 이란 보고서 분석 (ISIS, 2026-06-09)",
        labelEn: "Analysis of IAEA Iran Verification and Monitoring Reports — June 2026",
        url: "https://isis-online.org/uploads/isis-reports/documents/Analysis-of-June-2026-IAEA-Iran-Reports_Final.pdf",
        source: "ISIS",
      },
      {
        labelKo: "IAEA, 이란을 안보리에 보고 (Arms Control Association, 2026-10)",
        labelEn: "IAEA Reports Iran to UN Security Council",
        url: "https://www.armscontrol.org/act/2026-10/news/iaea-reports-iran-un-security-council",
        source: "Arms Control Association",
      },
      {
        labelKo: "CRS — 이란 핵 프로그램과 국제 의무 (2026-09-29)",
        labelEn: "Iran's Nuclear Program: Tehran's Compliance with International Obligations",
        url: "https://www.everycrsreport.com/files/2026-09-29_R40094_8fdf3174c9e28fb32c921967dbb7f8f41e66f3da.pdf",
        source: "CRS",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-proxies",
    country: "ir",
    kind: "trend",
    titleKo: "대리세력 재정비(시리아 공백·후티·헤즈볼라)",
    titleEn: "Proxy network reshuffle: Syria vacuum, Houthis and Hezbollah",
    oneLinerKo:
      "아사드 정권 붕괴와 2026년 이란 전쟁 뒤 대리세력이 약해졌지만 후티·헤즈볼라·이라크 민병대가 다시 위치를 잡는 중입니다.",
    oneLinerEn:
      "Proxy forces weakened after Assad's fall and the 2026 war on Iran, but Houthis, Hezbollah and Iraqi militias are repositioning.",
    lat: 33.89,
    lng: 35.5,
    placeKo: "베이루트·레반트",
    placeEn: "Beirut / Levant",
    photoId: "ir-hormuz",
    stamp: "IR-T3 · PROXIES",
    baseline: "2026-12",
    keywords: [
      "proxies",
      "대리세력",
      "hezbollah",
      "헤즈볼라",
      "houthi",
      "후티",
      "axis of resistance",
      "저항의 축",
      "militia",
      "민병대",
      "syria",
      "시리아",
      "red sea",
      "홍해",
    ],
    assets: ["oil", "shipping", "defense", "gold", "drone"],
    confirmedKo:
      "국제위기그룹은 2026년 10월 글에서 2023년 10월 이후 하마스·헤즈볼라 약화와 아사드 정권 붕괴, 2026년 2월 미·이스라엘-이란 전쟁으로 이란의 대리세력망이 크게 바뀌어 이란이 직접 통제하는 미사일·드론·호르무즈 차단 능력에 더 무게를 둔다고 분석했습니다. 벨퍼센터는 2026년 4월 보고서에서 헤즈볼라 손실과 시리아 통로 붕괴, 이라크 민병대 분열을 구조적 약화로 평가했습니다. ODNI는 이란이 해운을 겨냥하는 후티를 통해 홍해 위협을 유지한다고 적었습니다.",
    confirmedEn:
      "The International Crisis Group wrote in October 2026 that Hamas and Hezbollah losses, the fall of Assad and the February 2026 US–Israeli war against Iran reshaped Tehran's network, with Iran putting more weight on its own missiles, drones and Hormuz leverage. Belfer Center in April 2026 called the proxy model structurally degraded after Hezbollah's losses, the collapse of the Syrian corridor and Iraqi militia fragmentation. ODNI notes Iran values the Houthis' threat to Red Sea shipping.",
    unconfirmedKo:
      "각 조직의 현재 전력 규모와 이란의 실제 지시 관계는 공개 정보로 단정하기 어렵습니다. 시리아에서 이란 영향력이 다시 커질지는 미확인입니다.",
    unconfirmedEn:
      "Present strength of each group and the degree of Iranian command are hard to establish from public sources. Whether Iranian influence recovers in Syria is unconfirmed.",
    primarySources: [
      { label: "CFR — 이란 지도부 전환 보고서 (2026-02-24)", url: "https://www.cfr.org/reports/leadership-transition-in-iran" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS — 이란 군사력 재건 막기 (2026-06-23)", url: "https://www.csis.org/analysis/preventing-irans-military-reconstitution" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "이란 대리세력 모델의 약화 (Belfer Center, 2026-04-01)",
        labelEn: "The Degradation of Iran's Proxy Model",
        url: "https://www.belfercenter.org/research-analysis/degradation-irans-proxy-model",
        source: "Belfer Center",
      },
      {
        labelKo: "이란의 불확실한 전환 (Stimson, 2026-02-12)",
        labelEn: "Iran's Uncertain Transition: From the Streets to a Strongman",
        url: "https://www.stimson.org/2026/irans-uncertain-transition-from-the-streets-to-a-strongman-2/",
        source: "Stimson Center",
      },
      {
        labelKo: "이란 군사력 재건 막기 (CSIS, 2026-06-23)",
        labelEn: "Preventing Iran's military reconstitution",
        url: "https://www.csis.org/analysis/preventing-irans-military-reconstitution",
        source: "CSIS",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-oil-laundering",
    country: "ir",
    kind: "maritime",
    titleKo: "말라카→산둥 원유 세탁",
    titleEn: "Malacca-to-Shandong oil laundering",
    oneLinerKo:
      "이란산 원유가 말라카 해협과 선박 간 환적, 선명·선적 서류 세탁을 거쳐 중국 산둥 지역 소형 정유소로 들어가는 경로입니다.",
    oneLinerEn:
      "Iranian crude moving through the Malacca Strait and ship-to-ship transfers, with falsified names and papers, to independent teapot refineries in Shandong.",
    lat: 37.4,
    lng: 118.9,
    placeKo: "중국 산둥성",
    placeEn: "Shandong Province, China",
    photoId: "ir-kharg",
    stamp: "IR-T4 · OIL LAUNDERING",
    baseline: "2026-12",
    keywords: [
      "shandong",
      "산둥",
      "teapot",
      "소형 정유",
      "정유소",
      "oil laundering",
      "원유 세탁",
      "shipping",
      "환적",
      "sts",
      "malacca",
      "말라카",
      "sanctions",
      "제재",
      "shadow fleet",
    ],
    assets: ["oil", "shipping", "gold", "critical-minerals"],
    confirmedKo:
      "미 재무부 해외자산통제국(OFAC)은 2026년 4월 28일 경보에서 중국이 이란 원유 수출의 약 90%를 사들이고 산둥성 독립 티팟 정유소들이 대부분을 처리한다고 밝혔습니다. OFAC는 역외 회사·중개인·그림자 선단을 통한 해상 환적, 허위 서류, 선박 신원 조작 수법을 적고 2025년 3월 이후 여러 중국 티팟 정유소를 제재 명단에 올렸다고 밝혔습니다. 미 국무부는 2026년 5월 의회 보고서에서 이란산 석유·석유화학 제재 집행 실적을 정리했습니다.",
    confirmedEn:
      "On 28 April 2026 OFAC alerted financial institutions that China buys about 90% of Iran's oil exports, mostly through independent teapot refineries in Shandong, and described evasion via front companies, brokers and a shadow fleet using ship-to-ship transfers, falsified documents and vessel identity manipulation; it said it has designated several Chinese teapot refineries since March 2025. The State Department's May 2026 report to Congress detailed enforcement against Iranian oil and petrochemical exports.",
    unconfirmedKo:
      "개별 정유소의 이란 원유 구매량과 실제 결제 경로는 상업 기록·제재 공시가 확인되지 않으면 미확인입니다. 이란·중국 당국은 제재를 인정하지 않습니다.",
    unconfirmedEn:
      "Individual refineries' purchase volumes and payment routes stay unconfirmed without commercial records or designations. Iranian and Chinese authorities do not accept the sanctions.",
    primarySources: [
      { label: "미 재무부 OFAC — 중국 티팟 정유소 경보 (2026-04-28)", url: "https://home.treasury.gov/news/press-releases/sb0476" },
      { label: "미 국무부 — 이란 원유 대중 수출 차단 노력 (2026-05)", url: "https://www.state.gov/wp-content/uploads/2026/05/Report-Efforts-to-Eliminate-Irans-Illicit-Oil-and-Petrochemical-Exports-to-the-PRC-007336-.pdf" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "미 재무부 — 중국 티팟 정유소 제재 위험 경보 (2026-04-28)",
        labelEn: "Treasury Warns of Sanctions Risks Linked to China-Based Independent Teapot Oil Refineries",
        url: "https://home.treasury.gov/news/press-releases/sb0476",
        source: "U.S. Department of the Treasury",
      },
      {
        labelKo: "중국 티팟 정유소와 이란 (CNN, 2026-05-12)",
        labelEn: "The network of Chinese teapot refineries funding Iran",
        url: "https://www.cnn.com/2026/05/12/china/china-oil-refineries-iran-xi-trump-intl-hnk-dst",
        source: "CNN",
      },
      {
        labelKo: "미 국무부 — 이란 불법 원유 수출 차단 (2026-05)",
        labelEn: "Efforts to Eliminate Iran's Illicit Oil and Petrochemical Exports to the PRC",
        url: "https://www.state.gov/wp-content/uploads/2026/05/Report-Efforts-to-Eliminate-Irans-Illicit-Oil-and-Petrochemical-Exports-to-the-PRC-007336-.pdf",
        source: "U.S. Department of State",
      },
      {
        labelKo: "USCC — 중국의 제재 회피 조장 (2025-11)",
        labelEn: "China's Facilitation of Sanctions and Export Control Evasion",
        url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf",
        source: "USCC",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "ir-internal",
    country: "ir",
    kind: "trend",
    titleKo: "내부 에너지난·시위",
    titleEn: "Internal strain: energy shortages and protests",
    oneLinerKo:
      "전쟁 피해와 인플레이션, 관리 실패가 겹치며 이란 안에서 다시 시위와 강경 통제가 이어지는 축입니다.",
    oneLinerEn:
      "War damage, inflation and mismanagement are bringing new protests and hardline control inside Iran.",
    lat: 35.6892,
    lng: 51.389,
    placeKo: "테헤란",
    placeEn: "Tehran",
    photoId: "ir-bushehr",
    stamp: "IR-T5 · INTERNAL",
    baseline: "2026-12",
    keywords: [
      "iran protests",
      "시위",
      "이란 시위",
      "inflation",
      "인플레이션",
      "energy crisis",
      "에너지난",
      "khamenei",
      "하메네이",
      "mojtaba",
      "모지타바",
      "succession",
      "후계",
      "pezeshkian",
      "페제시키안",
    ],
    assets: ["oil", "gold", "eurusd"],
    confirmedKo:
      "ODNI 2026 연례위협평가는 이란 경제가 저성장·환율 변동·높은 인플레이션에 시달리고 2022·2023·2025~2026년 대규모 시위 같은 내부 불안이 다시 터질 수 있다고 평가했습니다. 미들이스트인스티튜트는 2026년 9월 전쟁 뒤 권력 투쟁이 개혁파 대 강경파에서 체제 내부의 실용 안보파와 이념 강경파 사이로 옮겨갔다고 정리했습니다. 스팀슨센터는 2025년 말 시위에 대한 강경 진압 뒤 체제가 강제력으로 버티는 상태라고 분석했습니다.",
    confirmedEn:
      "The ODNI 2026 threat assessment said Iran's economy faces low growth, exchange-rate volatility and high inflation, and that discontent could trigger further unrest like the wide protests of 2022, 2023 and 2025–2026. The Middle East Institute wrote in September 2026 that after the war the power struggle shifted from reformists versus hardliners to pragmatic security insiders versus ideological hardliners. Stimson Center analysed that after the crackdown on late-2025 protests the system is holding on through coercion.",
    unconfirmedKo:
      "최고지도자 후계 구도와 각 파벌의 실제 권력 비중은 공개 연설·보도로만 추정합니다. 시위 규모와 사상자 수치는 독립 집계가 없으면 미확인입니다.",
    unconfirmedEn:
      "The succession balance and each faction's real weight are inferred only from public speeches and reports. Protest size and casualty figures stay unconfirmed without independent counts.",
    primarySources: [
      { label: "CFR — 이란 지도부 전환 보고서 (2026-02-24)", url: "https://www.cfr.org/reports/leadership-transition-in-iran" },
      { label: "스팀슨 센터 — 이란의 불확실한 전환 (2026-02-12)", url: "https://www.stimson.org/2026/irans-uncertain-transition-from-the-streets-to-a-strongman-2/" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "테헤란에서 지금 누가 권력을 쥐고 있나 (MEI, 2026-09-28)",
        labelEn: "Iranian Domestic Politics: Who Is Really in Charge in Tehran Now?",
        url: "https://mei.edu/publication/iranian-domestic-politics-who-is-really-in-charge-in-tehran-now/",
        source: "Middle East Institute",
      },
      {
        labelKo: "이란의 불확실한 전환 (Stimson, 2026-02-12)",
        labelEn: "Iran's Uncertain Transition: From the Streets to a Strongman",
        url: "https://www.stimson.org/2026/irans-uncertain-transition-from-the-streets-to-a-strongman-2/",
        source: "Stimson Center",
      },
      {
        labelKo: "하메네이 이후 — 이란 지도부 전환 (CFR, 2026-02-24)",
        labelEn: "After Khamenei: Planning for Iran's Leadership Transition",
        url: "https://www.cfr.org/reports/leadership-transition-in-iran",
        source: "CFR",
      },
      {
        labelKo: "모지타바 하메네이는 어떻게 최고지도자가 됐나 (2026-03-11)",
        labelEn: "How Mojtaba Khamenei Became the Supreme Leader",
        url: "https://www.irananalytica.org/p/how-mojtaba-khamenei-became-the-supreme",
        source: "Iran Analytica",
      },
    ],
    issueId: "crink-bloc",
  },
];

export function crinkCardById(id: string): CrinkWatchCard | undefined {
  return CRINK_WATCH_CARDS.find((c) => c.id === id);
}

/* ── 외교 · 이합집산 · 협상 채널 ──────────────────────────── */

export type CrinkDiplomacySide = "cooperate" | "fracture" | "west-channel" | "western-fissure" | "europe-turmoil";

export const CRINK_DIPLOMACY_SIDE_LABEL: Record<CrinkDiplomacySide, { ko: string; en: string }> = {
  cooperate: { ko: "공조", en: "Alignment" },
  fracture: { ko: "균열", en: "Friction" },
  "west-channel": { ko: "서방 접점", en: "West channel" },
  "western-fissure": { ko: "서방 내부 균열", en: "Intra-Western fissure" },
  "europe-turmoil": { ko: "유럽 정치 격동 · 각자도생", en: "European political turmoil · going it alone" },
};

/** 「외교 · 이합집산 · 협상 채널」 탭의 3축 — 화면과 테스트가 같은 순서를 공유한다 */
export const CRINK_DIPLOMACY_AXES: readonly {
  id: "crink" | "west-channel" | "western-fissure" | "europe-turmoil";
  ko: string;
  en: string;
  sides: readonly CrinkDiplomacySide[];
}[] = [
  { id: "crink", ko: "① CRINK 공조 · 균열", en: "① CRINK alignment & friction", sides: ["cooperate", "fracture"] },
  { id: "west-channel", ko: "② 서방 ↔ 반서방 협상 채널", en: "② West ↔ four-state talks", sides: ["west-channel"] },
  {
    id: "western-fissure",
    ko: "③ 서방 진영 내부 균열",
    en: "③ Intra-Western fissures",
    sides: ["western-fissure"],
  },
  {
    id: "europe-turmoil",
    ko: "④ 유럽 정치 격동 · 각자도생",
    en: "④ European political turmoil · going it alone",
    sides: ["europe-turmoil"],
  },
];

/**
 * 유럽 정치 격동 · 각자도생 카드의 3단 연결고리.
 * 정치 격동(확인된 사건) → 정책 전환 가능성(조건·시나리오, 단정 금지) → 연관 자산 구도.
 */
export type CrinkEuropeChain = {
  turmoilKo: string;
  turmoilEn: string;
  policyShiftKo: string;
  policyShiftEn: string;
  assetLinkKo: string;
  assetLinkEn: string;
};

export type CrinkDiplomacyCard = {
  id: string;
  side: CrinkDiplomacySide;
  /** 유럽 정치 격동 · 각자도생 카드의 3단 연결고리(격동 → 정책 전환 가능성 → 연관 자산) */
  europeChain?: CrinkEuropeChain;
  /** 관계 표시 — 예: 북↔러, 미↔중 */
  tieKo: string;
  tieEn: string;
  titleKo: string;
  titleEn: string;
  oneLinerKo: string;
  oneLinerEn: string;
  /** 어느 나라 탭들과도 연결해 보여 줄 기준 나라 */
  countries: readonly CrinkCountryId[];
  lat: number;
  lng: number;
  placeKo: string;
  placeEn: string;
  photoId: string;
  stamp: string;
  /** 카드 기준 시점 YYYY-MM(또는 YYYY). 2025-01 이후는 최신 동향, 그 전은 참고 도감 */
  baseline: string;
  /** 장문 심층 기사·리포트 (HTTP 200 확인 URL만) */
  deepReads?: readonly CrinkDeepRead[];
  /** 첩보전 탭(ESPIONAGE_CARDS)의 연결 사건 id */
  espionageCardIds?: readonly string[];
  keywords: readonly string[];
  assets: readonly CrinkAssetId[];
  confirmedKo: string;
  confirmedEn: string;
  unconfirmedKo: string;
  unconfirmedEn: string;
  primarySources: readonly CrinkPrimarySource[];
  issueId: string;
};

export const CRINK_DIPLOMACY_CARDS: readonly CrinkDiplomacyCard[] = [
  {
    id: "dip-kp-ru",
    side: "cooperate",
    tieKo: "북 ↔ 러",
    tieEn: "KP ↔ RU",
    titleKo: "북러 조약·나진-하산 통로",
    titleEn: "DPRK–Russia treaty and Rajin–Khasan link",
    oneLinerKo: "2024년 평양 정상회담 뒤 군사·물류 접촉 보도가 이어집니다. 나진-하산 철도·항만과 두만강 교량이 물류 지표입니다.",
    oneLinerEn: "Military and logistics contacts have been reported since the 2024 Pyongyang summit. Rajin–Khasan rail, port and the Tumen bridge are the logistics markers.",
    countries: ["kp", "ru"],
    lat: 42.4308,
    lng: 130.6434,
    placeKo: "나진-하산 국경 통로",
    placeEn: "Rajin–Khasan border corridor",
    photoId: "dip-kp-ru",
    stamp: "DIP-01 · KP↔RU",
    baseline: "2024",
    keywords: ["north korea russia", "dprk russia", "북러", "김정은 푸틴", "putin kim", "rajin", "나진", "khasan", "하산", "두만강"],
    assets: ["defense", "oil", "krwusd"],
    confirmedKo: "러시아와 북한은 2024년 6월 평양에서 포괄적 전략 동반자 관계 조약에 서명했습니다.",
    confirmedEn: "Russia and North Korea signed a comprehensive strategic partnership treaty in Pyongyang in June 2024.",
    unconfirmedKo: "탄약·병력 이동의 규모와 대가는 위성·각국 발표가 확인되기 전까지 미확인입니다.",
    unconfirmedEn: "The scale and price of munitions or troop transfers stay unconfirmed until imagery or official statements confirm them.",
    primarySources: [
      { label: "Kremlin — 평양 정상회담", url: "http://en.kremlin.ru/" },
      { label: "38 North", url: "https://www.38north.org/" },
    ],
    deepReads: [
      {
        labelKo: "모스크바와 끝까지? 북한의 대러 지원 계산 (2026-08-25)",
        labelEn: "All the Way With Moscow? Pyongyang's Strategic Calculations",
        url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/",
        source: "38 North",
      },
      {
        labelKo: "북한 확장 핵단지 속 러시아 연결고리 추적 (2026-05-13)",
        labelEn: "Tracing Russian Linkages in North Korea's Expanding Nuclear Complex",
        url: "https://www.38north.org/2026/05/tracing-russian-linkages-in-north-koreas-expanding-nuclear-complex/",
        source: "38 North",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-kp-cn",
    side: "cooperate",
    tieKo: "북 ↔ 중",
    tieEn: "KP ↔ CN",
    titleKo: "북중 정상·경제 의존",
    titleEn: "DPRK–China summitry and economic dependence",
    oneLinerKo: "북한의 대중 교역·식량·에너지 의존이 이어지는 가운데 2026년 12월 김정은 방중 수행단 보도가 있었습니다.",
    oneLinerEn: "North Korea's trade, food and energy dependence on China continues, with December 2026 reporting on Kim Jong Un's delegation to Beijing.",
    countries: ["kp", "cn"],
    lat: 39.9042,
    lng: 116.4074,
    placeKo: "베이징 인민대회당",
    placeEn: "Great Hall of the People, Beijing",
    photoId: "dip-kp-cn",
    stamp: "DIP-02 · KP↔CN",
    baseline: "2026-12",
    keywords: ["kim jong un china", "김정은 방중", "북중", "north korea china", "dprk china", "시진핑 김정은", "xi jinping kim"],
    assets: ["defense", "krwusd", "gold"],
    confirmedKo: "2026년 12월 북한 수행단의 방중 보도가 있었고, 통일부·연구기관이 수행 인물을 공개했습니다.",
    confirmedEn: "December 2026 reports described a DPRK delegation's visit to Beijing, with South Korean and research-group reporting naming the delegation.",
    unconfirmedKo: "회담의 구체적 합의 내용과 군사 지원 범위는 공식 발표가 없으면 미확인입니다.",
    unconfirmedEn: "Specific agreements and the scope of military support stay unconfirmed without official statements.",
    primarySources: [
      { label: "중국 외교부", url: "https://www.fmprc.gov.cn/eng/" },
      { label: "38 North", url: "https://www.38north.org/" },
    ],
    deepReads: [
      {
        labelKo: "김정은 방중 수행단 — 누가 함께 갔나 (2026-12-02)",
        labelEn: "Who is accompanying Kim Jong Un on his state visit to China?",
        url: "https://www.straitstimes.com/asia/who-is-accompanying-north-korean-leader-kim-jong-un-on-his-state-visit-to-china",
        source: "The Straits Times",
      },
      {
        labelKo: "김정은 베이징 수행단이 말하는 의제 (2026-12-02)",
        labelEn: "Kim Jong-un's Beijing entourage signals economy and geopolitics",
        url: "https://www.scmp.com/news/china/diplomacy/article/3376552/kim-jong-uns-beijing-entourage-signals-economy-and-geopolitics-top-pyongyangs-agenda",
        source: "SCMP",
      },
      {
        labelKo: "김정은 방중 수행단 분석 (2026-12-02)",
        labelEn: "Who's who in Kim Jong Un's entourage",
        url: "https://www.nknews.org/2026/12/whos-who-in-kim-jong-uns-entourage-for-his-first-state-visit-to-china/",
        source: "NK News",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-cn-ru",
    side: "cooperate",
    tieKo: "중 ↔ 러",
    tieEn: "CN ↔ RU",
    titleKo: "중러 무제한 파트너십과 균열",
    titleEn: "China–Russia partnership and its friction",
    oneLinerKo: "시베리아의 힘 가스관·이중용도 부품·합동 순찰은 공조 축이고, 중앙아·북극 주도권과 2차 제재 눈치는 균열 축입니다.",
    oneLinerEn: "Power of Siberia gas, dual-use components and joint patrols are the alignment axis; Central Asia, Arctic leadership and secondary-sanctions exposure are the friction.",
    countries: ["cn", "ru"],
    lat: 55.7558,
    lng: 37.6173,
    placeKo: "모스크바·베이징 축",
    placeEn: "Moscow–Beijing axis",
    photoId: "dip-xi-putin",
    stamp: "DIP-03 · CN↔RU",
    baseline: "2024",
    keywords: ["xi putin", "시진핑 푸틴", "중러", "china russia", "power of siberia", "시베리아의 힘", "no limits", "무제한"],
    assets: ["gas", "oil", "defense"],
    confirmedKo: "중국과 러시아는 정상회담에서 '무제한' 파트너십을 선언했고, 가스관·에너지 거래와 합동 군사 순찰을 이어 왔습니다.",
    confirmedEn: "China and Russia declared a no-limits partnership, continuing gas and energy trade and joint military patrols.",
    unconfirmedKo: "2차 제재를 피하려는 결제 우회의 규모와 군수 지원 범위는 공식 확인 전까지 미확인입니다.",
    unconfirmedEn: "The scale of payment workarounds and military support to evade secondary sanctions stays unconfirmed.",
    primarySources: [
      { label: "Kremlin — Russia–China talks", url: "http://en.kremlin.ru/" },
      { label: "CSIS — China–Russia", url: "https://www.csis.org/programs/russia-and-eurasia-program" },
    ],
    deepReads: [
      {
        labelKo: "제재 속 러시아의 중국 의존 (CSIS, 2026-10-09)",
        labelEn: "Russia's Turn to China Under Sanctions",
        url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions",
        source: "CSIS",
      },
      {
        labelKo: "미 의회, 러시아 제재 법제화하면? (CSIS, 2026-08-10)",
        labelEn: "What Happens if Congress Codifies Russia Sanctions?",
        url: "https://www.csis.org/analysis/what-happens-if-congress-codifies-russia-sanctions",
        source: "CSIS",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-cn-ru-friction",
    side: "fracture",
    tieKo: "중 ↔ 러",
    tieEn: "CN ↔ RU",
    titleKo: "중앙아·북극 주도권 경쟁",
    titleEn: "Competition in Central Asia and the Arctic",
    oneLinerKo: "러시아의 전장 소모를 틈타 중국이 중앙아 인프라·북극항로 상업화에 들어가면서 영향력 온도차가 생깁니다.",
    oneLinerEn: "As Russia's war effort absorbs resources, Chinese infrastructure in Central Asia and commercial Arctic shipping create a difference in influence.",
    countries: ["cn", "ru"],
    lat: 43.222,
    lng: 76.8512,
    placeKo: "중앙아시아·카자흐스탄",
    placeEn: "Central Asia, Kazakhstan",
    photoId: "dip-brics",
    stamp: "DIP-04 · FRICTION",
    baseline: "2024",
    keywords: ["central asia", "중앙아", "중앙아시아", "arctic", "북극항로", "nsr", "kazakhstan", "카자흐", "kyrgyz", "우즈베키스탄"],
    assets: ["gas", "shipping", "gold"],
    confirmedKo: "중국은 중앙아 가스관·철도·항만에 투자하고 있고, 러시아는 북극항로 통행 규정과 쇄빙선을 쥐고 있습니다.",
    confirmedEn: "China invests in Central Asian gas pipelines, rail and ports while Russia controls Northern Sea Route rules and icebreakers.",
    unconfirmedKo: "양국이 이 사안에서 실제로 얼마나 부딪히는지는 공개 발언만으로 단정하지 않습니다.",
    unconfirmedEn: "How far the two actually clash here is not judged from public statements alone.",
    primarySources: [
      { label: "Chatham House", url: "https://www.chathamhouse.org/" },
      { label: "Carnegie Endowment — Russia & Eurasia", url: "https://carnegieendowment.org/russia-eurasia/" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-ir-ru",
    side: "cooperate",
    tieKo: "이 ↔ 러",
    tieEn: "IR ↔ RU",
    titleKo: "이란-러시아 군사·카스피해 축",
    titleEn: "Iran–Russia military and Caspian axis",
    oneLinerKo: "드론·미사일 공동 생산 보도와 카스피해 아스트라한-안잘리 물류가 이어지는 축입니다.",
    oneLinerEn: "Reported joint drones and missiles, plus the Astrakhan–Anzali Caspian logistics line, form this axis.",
    countries: ["ir", "ru"],
    lat: 37.5,
    lng: 50.0,
    placeKo: "카스피해 남부(안잘리·아스트라한 항로)",
    placeEn: "Southern Caspian (Anzali–Astrakhan)",
    photoId: "dip-iran-talks",
    stamp: "DIP-05 · IR↔RU",
    baseline: "2024",
    keywords: ["iran russia", "이란 러시아", "이란-러시아", "caspian", "카스피해", "anzali", "안잘리", "astrakhan", "아스트라한", "shahed", "샤헤드"],
    assets: ["oil", "gas", "defense"],
    confirmedKo: "이란과 러시아는 카스피해 항로와 에너지·운송 협력을 확대해 왔고, 서방은 드론·부품 이전을 제재 대상으로 지목했습니다.",
    confirmedEn: "Iran and Russia have expanded Caspian transit and energy cooperation; Western sanctions have targeted drone and component transfers.",
    unconfirmedKo: "공장 가동과 공동 생산 수량은 위성·정부 발표가 확인되지 않으면 미확인입니다.",
    unconfirmedEn: "Plant operation and joint production volumes stay unconfirmed without satellite or government confirmation.",
    primarySources: [
      { label: "RUSI", url: "https://www.rusi.org/" },
      { label: "CSIS Missile Threat — Iran", url: "https://missilethreat.csis.org/country/iran/" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-cn-ir",
    side: "cooperate",
    tieKo: "중 ↔ 이",
    tieEn: "CN ↔ IR",
    titleKo: "중국-이란 원유 거래와 호르무즈 제동",
    titleEn: "China–Iran oil trade and Hormuz restraint",
    oneLinerKo: "공개 보도에서 중국은 이란 원유의 최대 매수국으로 지목됩니다. 호르무즈가 닫히면 중국이 먼저 타격을 받는 구조입니다.",
    oneLinerEn: "Public reporting identifies China as the largest buyer of Iranian crude. A closed Hormuz would hit China first.",
    countries: ["cn", "ir"],
    lat: 25.5,
    lng: 56.5,
    placeKo: "호르무즈~산둥 유조선 항로",
    placeEn: "Hormuz–Shandong tanker route",
    photoId: "dip-iran-saudi-china",
    stamp: "DIP-06 · CN↔IR",
    baseline: "2024",
    keywords: ["china iran", "중국 이란", "중이", "iran oil china", "이란 원유", "teapot", "티폿", "산둥", "shandong"],
    assets: ["oil", "shipping", "gold", "drone", "critical-minerals"],
    confirmedKo: "중국은 이란산 원유의 주요 매수국이며, 이란과 25년 협력 협정을 맺었습니다.",
    confirmedEn: "China is a major buyer of Iranian oil and signed a 25-year cooperation agreement with Iran.",
    unconfirmedKo: "할인율·결제 경로·티폿 정유소의 수입량은 공식 통계가 없으면 미확인입니다.",
    unconfirmedEn: "Discounts, payment channels and teapot refinery volumes stay unconfirmed without official statistics.",
    primarySources: [
      { label: "EIA — Iran", url: "https://www.eia.gov/international/analysis/country/IRN" },
      { label: "CSIS ChinaPower", url: "https://chinapower.csis.org/" },
    ],
    deepReads: [
      {
        labelKo: "미 재무부, 중국 티팟 정유소 제재 위험 경보 (2026-04-28)",
        labelEn: "Treasury warns of sanctions risks linked to China-based teapot refineries",
        url: "https://home.treasury.gov/news/press-releases/sb0476",
        source: "U.S. Department of the Treasury",
      },
      {
        labelKo: "중국 티팟 정유소와 이란 원유 (CNN, 2026-05-12)",
        labelEn: "The network of Chinese teapot refineries funding Iran",
        url: "https://www.cnn.com/2026/05/12/china/china-oil-refineries-iran-xi-trump-intl-hnk-dst",
        source: "CNN",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-iran-saudi",
    side: "west-channel",
    tieKo: "이 ↔ 사우디",
    tieEn: "IR ↔ SA",
    titleKo: "이란-사우디 정상화(베이징 중재)",
    titleEn: "Iran–Saudi normalization (Beijing-brokered)",
    oneLinerKo: "2023년 베이징 합의 뒤 삼자 공동위원회가 열렸습니다. 화해가 유지되는지가 원유·해운 리스크의 반전 변수입니다.",
    oneLinerEn: "A trilateral committee has met since the 2023 Beijing agreement. Whether reconciliation holds is a swing factor for oil and shipping risk.",
    countries: ["ir", "cn"],
    lat: 35.6892,
    lng: 51.389,
    placeKo: "테헤란·리야드·베이징 채널",
    placeEn: "Tehran–Riyadh–Beijing channel",
    photoId: "dip-iran-saudi-china",
    stamp: "DIP-07 · IR↔SA",
    baseline: "2025",
    keywords: ["iran saudi", "이란 사우디", "이란-사우디", "riyadh tehran", "베이징 합의", "normalization", "정상화", "trilateral committee"],
    assets: ["oil", "gas", "shipping"],
    confirmedKo: "2023년 3월 중국 중재로 이란과 사우디가 대사관 재개방과 안보 협력 재개에 합의했고, 2025년 삼자 위원회 회의가 보도됐습니다.",
    confirmedEn: "In March 2023 Iran and Saudi Arabia agreed under Chinese mediation to reopen embassies and resume security cooperation; a 2025 trilateral committee meeting was reported.",
    unconfirmedKo: "후티·레바논 등 대리 세력 문제의 합의 여부는 공개 발표만으로 확인되지 않습니다.",
    unconfirmedEn: "Whether proxy issues from Yemen to Lebanon were settled is not confirmed by public statements alone.",
    primarySources: [
      { label: "중국 외교부 — 2023 베이징 합의", url: "https://www.fmprc.gov.cn/eng/" },
      { label: "Wikimedia Commons — 2025 삼자 위원회", url: "https://commons.wikimedia.org/wiki/File:Meeting_of_the_joint_trilateral_committee_of_Iran,_Saudi_Arabia_and_China_12_(2025)_Tasnim.jpg" },
    ],
    deepReads: [
      {
        labelKo: "사우디, 이란에 파트너십 요구 — 말이 아닌 행동 (2026-12-06)",
        labelEn: "Saudi Arabia seeks partnership with Iran but demands action",
        url: "https://www.middleeasteye.net/news/saudi-arabia-seeks-partnership-iran-demands-action-and-not-just-words",
        source: "Middle East Eye",
      },
      {
        labelKo: "이란, 사우디와 대화 계속 — 역외 군사 주둔 없는 지역 안보 (2026-11-03)",
        labelEn: "Iran says talks with Saudi Arabia continue",
        url: "https://www.aa.com.tr/en/middle-east/iran-says-talks-with-saudi-arabia-continue-seeks-regional-security-free-of-foreign-military-presence-/4109580",
        source: "Anadolu Agency",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-us-cn",
    side: "west-channel",
    tieKo: "미 ↔ 중",
    tieEn: "US ↔ CN",
    titleKo: "미중 핫라인·정상 소통",
    titleEn: "US–China hotline and leader channel",
    oneLinerKo: "정상회담과 군사 핫라인 복구가 대만해협·수출통제 긴장을 누르는 반전 변수입니다.",
    oneLinerEn: "Summits and restored military hotlines are the reversal factor that can cool Taiwan Strait and export-control tension.",
    countries: ["cn"],
    lat: 37.7749,
    lng: -122.4194,
    placeKo: "우드사이드·APEC 정상 채널",
    placeEn: "Woodside / APEC summit channel",
    photoId: "dip-uscn",
    stamp: "DIP-08 · US↔CN",
    baseline: "2024",
    keywords: ["us china", "미중", "미·중", "biden xi", "trump xi", "핫라인", "hotline", "apg", "정상회담", "trade talks", "무역 협상"],
    assets: ["tsmc", "krwusd", "oil", "bonds", "china-tech"],
    confirmedKo: "미국과 중국은 2023년 우드사이드와 2024년 APEC에서 정상회담을 열고 군사 소통 복구에 합의했습니다.",
    confirmedEn: "The US and China held summits at Woodside in 2023 and APEC in 2024 and agreed to restore military communication.",
    unconfirmedKo: "핫라인이 실제로 어느 수준까지 복구됐는지는 양국 발표로 확인되는 범위까지만 적습니다.",
    unconfirmedEn: "How far the hotline has actually been restored is recorded only as far as both governments confirm.",
    primarySources: [
      { label: "The White House", url: "https://www.whitehouse.gov/" },
      { label: "중국 외교부", url: "https://www.fmprc.gov.cn/eng/" },
    ],
    deepReads: [
      {
        labelKo: "트럼프, 시진핑에게 미국산 칩 수출 확대 의사 (2026-12-16)",
        labelEn: "Trump tells Xi US is willing to export more chips to China",
        url: "https://www.cnbc.com/2026/12/16/us-export-more-chips-china.html",
        source: "CNBC",
      },
      {
        labelKo: "미중, 관세 휴전 연장 논의 (2026-12-17)",
        labelEn: "U.S. and China working to extend trade truce",
        url: "https://www.nbcnews.com/world/china/us-china-working-extend-trade-truce-beijing-says-rcna615116",
        source: "NBC News · Reuters",
      },
      {
        labelKo: "트럼프-시진핑 G20 회동 (2026-12-17)",
        labelEn: "Trump-Xi G20 Meeting Projects Harmony, Skirts Tough Issues",
        url: "https://www.rferl.org/a/trump-xi-china-us-relations-dinner/33922600.html",
        source: "RFE/RL",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-us-ru",
    side: "west-channel",
    tieKo: "미 ↔ 러",
    tieEn: "US ↔ RU",
    titleKo: "미러 종전 협상 채널",
    titleEn: "US–Russia ceasefire talks",
    oneLinerKo: "2025년 앵커리지 정상회담 뒤 종전·휴전 조건 협상 보도가 이어집니다. 조건이 바뀌면 원유·가스·원/달러가 같이 움직입니다.",
    oneLinerEn: "Ceasefire and settlement talks have been reported since the 2025 Anchorage summit. When terms shift, oil, gas and KRW/USD move together.",
    countries: ["ru"],
    lat: 61.1743,
    lng: -149.9968,
    placeKo: "미국 알래스카 앵커리지",
    placeEn: "Anchorage, Alaska, United States",
    photoId: "dip-usru-alaska",
    stamp: "DIP-09 · US↔RU",
    baseline: "2025",
    keywords: ["trump putin", "미러", "미·러", "alaska", "앵커리지", "우크라이나 종전", "ceasefire", "peace plan", "종전 협상", "휴전"],
    assets: ["oil", "gas", "krwusd", "gold"],
    confirmedKo: "2025년 8월 트럼프와 푸틴이 앵커리지에서 정상회담을 열었고, 이후 종전·휴전 조건을 둔 접촉이 보도됐습니다.",
    confirmedEn: "Trump and Putin met in Anchorage in August 2025, with subsequent contacts reported on ceasefire and settlement terms.",
    unconfirmedKo: "합의가 성립했는지와 조건의 세부는 양국 공식 문서가 없으면 미확인입니다.",
    unconfirmedEn: "Whether a deal holds and its detailed terms stay unconfirmed without official documents from both sides.",
    primarySources: [
      { label: "The White House", url: "https://www.whitehouse.gov/" },
      { label: "Kremlin", url: "http://en.kremlin.ru/" },
    ],
    deepReads: [
      {
        labelKo: "우크라이나 평화 협상·제재 완화 틀 (2026-12-06)",
        labelEn: "Ukraine peace talks plan includes path to ease sanctions",
        url: "https://www.politico.eu/article/europe-ukraine-peace-talks-russia-sanctions-framework/",
        source: "POLITICO",
      },
      {
        labelKo: "미 국무부, 유럽 안보 틀과 평화 협상 추진 (2026-12-18)",
        labelEn: "US pushing ahead on European security framework, Russia-Ukraine peace talks",
        url: "https://www.voanews.com/a/state-dept-to-voa-us-pushing-ahead-on-european-security-framework-russia-ukraine-peace-talks-after-g20-differences-on-ending-war/8237508.html",
        source: "VOA",
      },
      {
        labelKo: "모스크바에서 본 우크라이나 평화 과정 (2026-12)",
        labelEn: "The Ukraine peace process, seen from Moscow",
        url: "https://mondediplo.com/2026/12/04ukraine",
        source: "Le Monde diplomatique",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-us-kp",
    side: "west-channel",
    tieKo: "미 ↔ 북",
    tieEn: "US ↔ KP",
    titleKo: "미북 대화 채널(2018 전례)",
    titleEn: "US–DPRK channel (2018 precedent)",
    oneLinerKo: "싱가포르·하노이 회담 전례가 있습니다. 대화 재개 보도가 나오면 한반도 리스크 프리미엄이 먼저 반응합니다.",
    oneLinerEn: "The Singapore and Hanoi summits are the precedent. When talks resume, the Korean Peninsula risk premium reacts first.",
    countries: ["kp"],
    lat: 1.3521,
    lng: 103.8198,
    placeKo: "싱가포르(2018 정상회담)",
    placeEn: "Singapore (2018 summit)",
    photoId: "dip-usnk-summit",
    stamp: "DIP-10 · US↔KP",
    baseline: "2024",
    keywords: ["trump kim", "미북", "미·북", "denuclearization", "비핵화", "singapore summit", "북미 대화", "북미 정상"],
    assets: ["krwusd", "defense", "gold"],
    confirmedKo: "2018년 6월 싱가포르에서 미북 정상회담이 열렸고, 양국은 비핵화·관계 정상화 원칙을 담은 공동성명에 서명했습니다.",
    confirmedEn: "A US–DPRK summit was held in Singapore in June 2018, and both sides signed a joint statement on denuclearization and normalizing relations.",
    unconfirmedKo: "현재 대화 재개 여부와 접촉 창구는 공개 발표가 없으면 미확인입니다.",
    unconfirmedEn: "Whether talks have resumed now, and through which channel, stays unconfirmed without public statements.",
    primarySources: [
      { label: "The White House", url: "https://www.whitehouse.gov/" },
      { label: "38 North", url: "https://www.38north.org/" },
    ],
    deepReads: [
      {
        labelKo: "2026년의 창 — 미북 외교 불씨 (2026-02-12)",
        labelEn: "The 2026 Window: Can the Ember of US-North Korea Diplomacy Still Catch Fire?",
        url: "https://www.38north.org/2026/02/the-2026-window-can-the-ember-of-us-north-korea-diplomacy-still-catch-fire/",
        source: "38 North",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-kr-kp",
    side: "west-channel",
    tieKo: "남 ↔ 북",
    tieEn: "KR ↔ KP",
    titleKo: "남북 대화 채널과 이재명-김정은 변수",
    titleEn: "Inter-Korean channel and the Lee–Kim variable",
    oneLinerKo: "남북 대화 재개 구상이 보도에 오르면 북러·미북 접촉과 같이 봅니다. 2018년 판문점·평양 선언이 참고선입니다.",
    oneLinerEn: "When proposals to reopen inter-Korean talks surface, read them with DPRK–Russia and US–DPRK contacts. The 2018 Panmunjom and Pyongyang declarations are the reference line.",
    countries: ["kp"],
    lat: 37.956,
    lng: 126.677,
    placeKo: "판문점·평양",
    placeEn: "Panmunjom / Pyongyang",
    photoId: "dip-usnk-summit",
    stamp: "DIP-11 · KR↔KP",
    baseline: "2024",
    keywords: ["남북", "남북대화", "이재명", "김정은", "inter-korean", "판문점", "평양 공동선언", "남북 정상"],
    assets: ["krwusd", "defense"],
    confirmedKo: "2018년 판문점 선언과 평양 공동선언에서 남북은 군사 긴장 완화와 교류 재개에 합의했습니다.",
    confirmedEn: "In the 2018 Panmunjom Declaration and Pyongyang Joint Declaration the two Koreas agreed on military tension reduction and exchanges.",
    unconfirmedKo: "새 정부의 대북 접촉 구상과 김정은의 응답 여부는 공식 발표나 실무 접촉이 확인되기 전까지 미확인입니다.",
    unconfirmedEn: "The new government's approach and Kim Jong Un's response stay unconfirmed until official statements or working contacts are verified.",
    primarySources: [
      { label: "통일부", url: "https://www.unikorea.go.kr/" },
      { label: "38 North", url: "https://www.38north.org/" },
    ],
    deepReads: [
      {
        labelKo: "평화 우선 — 서울의 두 국가 해법 (2026-09-18)",
        labelEn: "Peace First: Seoul's Two-State Answer to a Changed Peninsula",
        url: "https://www.38north.org/2026/09/peace-first-seouls-two-state-answer-to-a-changed-peninsula/",
        source: "38 North",
      },
      {
        labelKo: "이재명 END 전략 (2025-12-09)",
        labelEn: "Lee Jae Myung's END Strategy: Path to Progress or Dead End?",
        url: "https://www.38north.org/2025/12/lee-jae-myungs-end-strategy-path-to-progress-or-dead-end/",
        source: "38 North",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-eu-ru",
    side: "west-channel",
    tieKo: "유럽 ↔ 러",
    tieEn: "EU ↔ RU",
    titleKo: "유럽-러시아 대화 복원 변수(르펜·AfD 등)",
    titleEn: "Europe–Russia dialogue variable (Le Pen, AfD and others)",
    oneLinerKo: "프랑스 르펜·독일 AfD 등 유럽 정치 변동이 대러 제재·대화 노선을 바꿀 변수로 거론됩니다. 제재 완화 보도가 나오면 TTF 가스 가격부터 봅니다.",
    oneLinerEn: "European political shifts such as Le Pen in France and AfD in Germany are cited as a variable for Russia sanctions and dialogue. When sanctions-relief reports appear, watch TTF gas first.",
    countries: ["ru"],
    lat: 48.8566,
    lng: 2.3522,
    placeKo: "파리·브뤼셀",
    placeEn: "Paris / Brussels",
    photoId: "dip-lepen",
    stamp: "DIP-12 · EU↔RU",
    baseline: "2025",
    keywords: ["le pen", "르펜", "france russia", "프랑스 러시아", "europe russia", "유럽 러시아", "sanctions relief", "제재 완화", "eu sanctions"],
    assets: ["ttf", "gas", "oil", "eurusd"],
    confirmedKo: "마린 르펜은 프랑스 극우 국민연합의 지도자이고, 대러 제재와 우크라이나 지원에 비판적 입장을 밝혀 왔습니다.",
    confirmedEn: "Marine Le Pen leads France's National Rally and has voiced criticism of Russia sanctions and aid to Ukraine.",
    unconfirmedKo: "집권 여부와 실제 대러 대화 복원 가능성은 선거·의회 결과 전까지 추정입니다.",
    unconfirmedEn: "Whether she governs and whether Europe actually reopens a Russia channel is conjectural until votes or parliament decide.",
    primarySources: [
      { label: "European Council — Russia sanctions", url: "https://www.consilium.europa.eu/en/policies/sanctions/" },
      { label: "Chatham House", url: "https://www.chathamhouse.org/" },
    ],
    deepReads: [
      {
        labelKo: "우크라이나 평화 협상·제재 완화 틀 (2026-12-06)",
        labelEn: "Ukraine peace talks plan includes path to ease sanctions",
        url: "https://www.politico.eu/article/europe-ukraine-peace-talks-russia-sanctions-framework/",
        source: "POLITICO",
      },
      {
        labelKo: "미 국무부, 유럽 안보 틀 추진 (2026-12-18)",
        labelEn: "US pushing ahead on European security framework",
        url: "https://www.voanews.com/a/state-dept-to-voa-us-pushing-ahead-on-european-security-framework-russia-ukraine-peace-talks-after-g20-differences-on-ending-war/8237508.html",
        source: "VOA",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-israel-iran",
    side: "west-channel",
    tieKo: "이스라엘 ↔ 이란",
    tieEn: "IL ↔ IR",
    titleKo: "이스라엘-이란 막후·핵 협상",
    titleEn: "Israel–Iran back-channel and nuclear talks",
    oneLinerKo: "타격과 확전 사이에서 핵·미사일 협상 창구 보도가 나옵니다. 협상이 열리면 원유·방산이 먼저 반응합니다.",
    oneLinerEn: "Between strikes and escalation, back-channel reporting on nuclear and missile talks appears. When talks open, oil and defense react first.",
    countries: ["ir"],
    lat: 46.2044,
    lng: 6.1432,
    placeKo: "제네바·오만 등 중재 채널",
    placeEn: "Geneva / Oman mediation venues",
    photoId: "dip-iran-talks",
    stamp: "DIP-13 · IL↔IR",
    baseline: "2025",
    keywords: ["israel iran", "이스라엘 이란", "이스라엘-이란", "iran nuclear talks", "이란 핵 협상", "oman talks", "오만", "geneva", "제네바", "mediator"],
    assets: ["oil", "defense", "gold"],
    confirmedKo: "이란 핵 문제는 2013년 제네바 협상 등 여러 차례 다자 협상 틀에서 다뤄졌습니다.",
    confirmedEn: "Iran's nuclear program has been addressed in multilateral formats including the 2013 Geneva talks.",
    unconfirmedKo: "현재 막후 접촉의 당사자와 조건은 공식 확인이 없으면 미확인입니다.",
    unconfirmedEn: "The current back-channel participants and terms are unconfirmed without official confirmation.",
    primarySources: [
      { label: "IAEA — Iran", url: "https://www.iaea.org/newscenter/focus/iran" },
      { label: "Crisis Group", url: "https://www.crisisgroup.org/" },
    ],
    deepReads: [
      {
        labelKo: "이란 군사력 재건 막기 (CSIS, 2026-06-23)",
        labelEn: "Preventing Iran's military reconstitution",
        url: "https://www.csis.org/analysis/preventing-irans-military-reconstitution",
        source: "CSIS",
      },
      {
        labelKo: "IAEA 이란 사찰·검증 보고서 (GOV/2026/33)",
        labelEn: "IAEA safeguards report on Iran (GOV/2026/33)",
        url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf",
        source: "IAEA",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-brics",
    side: "cooperate",
    tieKo: "BRICS+",
    tieEn: "BRICS+",
    titleKo: "BRICS 확장·탈달러 결제",
    titleEn: "BRICS expansion and de-dollarization",
    oneLinerKo: "중·러·이·북이 모이는 다자 무대입니다. 확장과 결제 다변화 보도가 나오면 원/달러·금과 같이 봅니다.",
    oneLinerEn: "The multilateral stage where China, Russia and Iran meet. When expansion or payment-diversification reports appear, read with KRW/USD and gold.",
    countries: ["cn", "ru", "ir"],
    lat: 55.7963,
    lng: 49.1088,
    placeKo: "카잔(2024 BRICS 정상회의)",
    placeEn: "Kazan (2024 BRICS Summit)",
    photoId: "dip-brics",
    stamp: "DIP-14 · BRICS+",
    baseline: "2024",
    keywords: ["brics", "브릭스", "카잔", "kazan", "dedollar", "탈달러", "결제 다변화", "지급결제"],
    assets: ["krwusd", "gold", "oil"],
    confirmedKo: "2024년 카잔에서 제16차 BRICS 정상회의가 열렸고, 회원 확대와 결제 협력 논의가 공개됐습니다.",
    confirmedEn: "The 16th BRICS summit was held in Kazan in 2024, with public discussion of expansion and payment cooperation.",
    unconfirmedKo: "공동 통화나 실제 결제 비중의 변화는 공식 통계가 확인되기 전까지 미확인입니다.",
    unconfirmedEn: "A common currency or actual shifts in payment shares stay unconfirmed until official statistics exist.",
    primarySources: [
      { label: "BRICS 2024 Russia", url: "https://brics-russia2024.ru/en/" },
      { label: "IMF", url: "https://www.imf.org/" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-afd-de",
    side: "west-channel",
    tieKo: "독일 ↔ 러시아·유럽",
    tieEn: "DE ↔ RU/EU",
    titleKo: "독일 AfD 정권 교체 변수 — 대러 제재·가스·우크라이나 지원",
    titleEn: "Germany's AfD government-change variable — Russia sanctions, gas, Ukraine aid",
    oneLinerKo:
      "AfD가 연방 정부·연정에 들어가면 대러 제재, 러시아 가스(TTF), 우크라이나 지원, 유럽 방산이 한꺼번에 흔들릴 수 있다는 시나리오입니다. 선거·연정 결과에 달린 변수입니다.",
    oneLinerEn:
      "A scenario in which AfD entering Germany's federal government would shake Russia sanctions, Russian gas (TTF), Ukraine aid and European defense at once. It is a variable tied to election and coalition outcomes.",
    countries: ["ru"],
    lat: 52.5186,
    lng: 13.3763,
    placeKo: "베를린(분데스탁)",
    placeEn: "Berlin (Bundestag)",
    photoId: "dip-afd",
    stamp: "DIP-15 · DE↔RU/EU",
    baseline: "2025",
    keywords: [
      "afd",
      "alternative für deutschland",
      "alternative for germany",
      "독일 afd",
      "알리스 바이델",
      "alice weidel",
      "weidel",
      "chrupalla",
      "독일 총선",
      "german election",
      "bundestag",
      "독일 연정",
      "german coalition",
      "russian gas",
      "러시아 가스",
      "ttf",
    ],
    assets: ["ttf", "eu-defense", "oil", "eurusd"],
    confirmedKo:
      "AfD는 독일 연방의회에 진입한 정당으로, 대러 제재 해제와 우크라이나 무기 지원 중단, 러시아 가스 재개를 공개적으로 주장해 왔습니다. 연방선거와 연정 협상 결과가 정책 방향을 가릅니다.",
    confirmedEn:
      "AfD sits in the German Bundestag and has publicly called for lifting Russia sanctions, halting weapons aid to Ukraine and reopening Russian gas. Federal elections and coalition talks decide the policy direction.",
    unconfirmedKo:
      "AfD가 연정에 들어갈지, 들어간다면 어느 조항이 실제로 실행될지는 선거·연정 결과 전까지 미확인입니다. TTF·유럽 방산의 반응도 실제 법안·발표로 확인합니다.",
    unconfirmedEn:
      "Whether AfD enters a coalition, and which pledges would actually be implemented, stay unconfirmed until election and coalition results. TTF and European defense reactions must be confirmed by actual laws or announcements.",
    primarySources: [
      { label: "AfD 공식", url: "https://www.afd.de/" },
      { label: "독일 연방의회(Bundestag)", url: "https://www.bundestag.de/" },
      { label: "독일 연방선거관리관", url: "https://www.bundeswahlleiterin.de/" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "west-us-eu-tariffs",
    side: "western-fissure",
    tieKo: "미 ↔ EU",
    tieEn: "US ↔ EU",
    titleKo: "미-EU 관세·무역 갈등 — 서방 내부 균열",
    titleEn: "US–EU tariffs and trade friction — intra-Western fissure",
    oneLinerKo:
      "미국과 유럽연합이 관세·보조금·산업정책으로 부딪히면 대러·대중 공조보다 각자 경제 이익이 먼저 보입니다. 양측 통상 발표와 관세 목록이 확인 지표입니다.",
    oneLinerEn:
      "When the US and the EU clash over tariffs, subsidies and industrial policy, each side's economic interest shows before joint Russia or China policy. Trade announcements and tariff lists are the markers.",
    countries: [],
    lat: 50.8434,
    lng: 4.3823,
    placeKo: "브뤼셀 베를레몽·워싱턴",
    placeEn: "Berlaymont, Brussels / Washington",
    photoId: "west-us-eu-tariffs",
    stamp: "WEST-01 · US↔EU",
    baseline: "2025",
    keywords: [
      "us eu tariff",
      "us-eu tariff",
      "미 eu 관세",
      "미-eu 관세",
      "미국 관세",
      "european union tariffs",
      "tariffs on europe",
      "trade war",
      "무역전쟁",
      "section 232",
      "ustr",
      "berlaymont",
      "유럽연합 관세",
      "transatlantic trade",
    ],
    assets: ["eurusd", "eu-defense", "us-defense", "shipping", "bonds"],
    confirmedKo:
      "미국과 EU는 철강·알루미늄·자동차 등 품목을 두고 관세와 통상 분쟁을 이어 왔고, 양측은 통상 협상 채널을 병행해 왔습니다.",
    confirmedEn:
      "The US and the EU have run tariff and trade disputes over steel, aluminium, autos and other goods while keeping trade negotiation channels open.",
    unconfirmedKo:
      "새 관세의 범위와 발효 시점, EU의 보복 목록은 공식 관보·성명으로 확인해야 합니다.",
    unconfirmedEn:
      "The scope and start date of new tariffs and the EU's retaliation list must be checked in official gazettes or statements.",
    primarySources: [
      {
        label: "European Commission — EU–US trade",
        url: "https://policy.trade.ec.europa.eu/eu-trade-relationships-country-and-region/countries-and-regions/united-states_en",
      },
      { label: "USTR", url: "https://ustr.gov/" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "west-nato-burden",
    side: "western-fissure",
    tieKo: "NATO 방위비",
    tieEn: "NATO burden",
    titleKo: "NATO 방위비 분담률 — 2%→5% 압박",
    titleEn: "NATO defense spending — the 2% to 5% pressure",
    oneLinerKo:
      "미국이 동맹국 방위비 인상을 요구하면서 유럽이 재주장과 재정 부담 사이에서 줄다리기합니다. 국방비·조달 발표가 유럽 방산과 미 방산의 방향을 가릅니다.",
    oneLinerEn:
      "As the US presses allies to raise defense spending, Europe weighs rearmament against fiscal burden. Budget and procurement announcements split European and US defense stocks.",
    countries: [],
    lat: 50.8779,
    lng: 4.4256,
    placeKo: "브뤼셀 NATO 본부",
    placeEn: "NATO headquarters, Brussels",
    photoId: "west-nato-burden",
    stamp: "WEST-02 · NATO",
    baseline: "2025",
    keywords: [
      "nato",
      "나토",
      "방위비",
      "defense spending",
      "defence spending",
      "burden sharing",
      "분담금",
      "유럽 재무장",
      "rearmament",
      "nato summit",
      "nato 정상회의",
    ],
    assets: ["eu-defense", "us-defense", "eurusd"],
    confirmedKo:
      "NATO 회원국은 2014년 웨일즈 정상회의에서 GDP 대비 국방비 2% 목표에 합의했고, 2023년 빌뉴스 회의에서는 최소 2%를 상시 기준으로 삼았습니다.",
    confirmedEn:
      "NATO members agreed on a 2% of GDP defense spending target in Wales in 2014 and made at least 2% a standing benchmark at Vilnius in 2023.",
    unconfirmedKo:
      "5% 수준 요구의 구속력과 국가별 이행 시점은 다음 정상회의 합의문과 각국 예산안으로 확인해야 합니다.",
    unconfirmedEn:
      "The binding force of a 5%-level demand and each country's timeline must be verified from the next summit communiqué and national budgets.",
    primarySources: [
      { label: "NATO — Defence expenditures", url: "https://www.nato.int/cps/en/natohq/topics_67655.htm" },
      { label: "European Parliament", url: "https://www.europarl.europa.eu/portal/en" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "west-ukraine-gap",
    side: "western-fissure",
    tieKo: "미 ↔ EU",
    tieEn: "US ↔ EU",
    titleKo: "우크라이나 지원 온도차 — 미국·유럽 속도 차",
    titleEn: "Ukraine aid temperature gap — US and Europe on different clocks",
    oneLinerKo:
      "미국과 유럽이 우크라이나 지원의 규모·속도·협상 조건에서 서로 다른 온도를 보일 때, 유럽 방산과 유로·달러에 온도차가 먼저 반영됩니다.",
    oneLinerEn:
      "When the US and Europe show different temperatures on the size, speed and terms of Ukraine aid, European defense and EUR/USD show the gap first.",
    countries: [],
    lat: 50.4501,
    lng: 30.5234,
    placeKo: "키이우·브뤼셀·워싱턴",
    placeEn: "Kyiv / Brussels / Washington",
    photoId: "west-ukraine-gap",
    stamp: "WEST-03 · US↔EU",
    baseline: "2025",
    keywords: [
      "ukraine aid",
      "우크라이나 지원",
      "우크라이나 원조",
      "ukraine funding",
      "ceasefire",
      "종전 협상",
      "peace plan",
      "미국 우크라이나",
      "유럽 우크라이나",
      "eu ukraine facility",
    ],
    assets: ["eu-defense", "us-defense", "eurusd", "gas"],
    confirmedKo:
      "EU는 2024년 우크라이나 대출(Ukraine Facility)을 출범시켰고, 미국은 의회 승인에 따라 추가 지원의 규모와 조건을 조정해 왔습니다.",
    confirmedEn:
      "The EU launched the Ukraine Facility in 2024, while US aid size and terms have shifted with congressional approval.",
    unconfirmedKo:
      "종전 조건과 지원 중단 여부, 미·EU 간 공개 이견의 실제 범위는 공식 발표 전까지 미확인입니다.",
    unconfirmedEn:
      "Ceasefire terms, any halt in aid and the actual scope of public US–EU disagreement stay unconfirmed until official announcements.",
    primarySources: [
      { label: "European Commission — EU solidarity with Ukraine", url: "https://commission.europa.eu/topics/eu-solidarity-ukraine_en" },
      { label: "European Parliament", url: "https://www.europarl.europa.eu/portal/en" },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "west-chips-asml",
    side: "western-fissure",
    tieKo: "미 ↔ EU·네덜란드",
    tieEn: "US ↔ EU/NL",
    titleKo: "ASML·대중 반도체 수출통제 — 동맹 간 균열",
    titleEn: "ASML and China chip export controls — friction among allies",
    oneLinerKo:
      "미국은 대중 노광장비 수출 규제를 넓히려 하고, 네덜란드와 ASML은 중국 매출·보복 리스크를 두고 속도 차를 보입니다. ASML·TSMC가 장비·공급망 축의 변수입니다.",
    oneLinerEn:
      "The US pushes to widen export controls on lithography to China, while the Netherlands and ASML move at a different pace given China revenue and retaliation risk. ASML and TSMC are the equipment and supply-chain variable.",
    countries: ["cn"],
    lat: 51.4112,
    lng: 5.4027,
    placeKo: "벨트호벤(ASML)·헤이그",
    placeEn: "Veldhoven (ASML) / The Hague",
    photoId: "west-asml",
    stamp: "WEST-04 · CHIPS",
    baseline: "2025",
    keywords: [
      "asml",
      "노광장비",
      "lithography",
      "euv",
      "duv",
      "반도체 수출통제",
      "chip export",
      "semiconductor export",
      "네덜란드 수출",
      "netherlands export controls",
      "entity list",
    ],
    assets: ["asml", "tsmc", "us-defense", "eu-defense"],
    confirmedKo:
      "네덜란드 정부는 2023년부터 일부 첨단 반도체 장비에 수출허가를 요구했고, ASML은 EUV 장비를 중국 고객에게 판매하지 않습니다.",
    confirmedEn:
      "The Dutch government has required export licences for some advanced semiconductor equipment since 2023, and ASML does not sell EUV systems to Chinese customers.",
    unconfirmedKo:
      "추가 규제 대상·허가 기준·중국 보복 범위는 각국 관보와 ASML 공시 전까지 미확인입니다.",
    unconfirmedEn:
      "Additional targets, licensing criteria and the scope of Chinese retaliation stay unconfirmed until official gazettes and ASML disclosures.",
    primarySources: [
      { label: "Netherlands — Export controls of strategic goods", url: "https://www.government.nl/topics/export-controls-of-strategic-goods" },
      { label: "ASML", url: "https://www.asml.com/en" },
    ],
    deepReads: [
      {
        labelKo: "중국 희토류·마그네틱 수출통제 확대 (CSIS, 2025-10-09)",
        labelEn: "China's New Rare Earth and Magnet Restrictions",
        url: "https://www.csis.org/analysis/chinas-new-rare-earth-and-magnet-restrictions-threaten-us-defense-supply-chains",
        source: "CSIS",
      },
      {
        labelKo: "희토류를 넘어 — 갈륨 공급망 위협 (CSIS, 2025-07-17)",
        labelEn: "Beyond Rare Earths: China's Growing Threat to Gallium Supply Chains",
        url: "https://www.csis.org/analysis/beyond-rare-earths-chinas-growing-threat-gallium-supply-chains",
        source: "CSIS",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "west-eu-fracture",
    side: "western-fissure",
    tieKo: "EU 내 균열",
    tieEn: "EU internal",
    titleKo: "EU 내 헝가리·AfD·르펜 균열 — 이사회 만장일치의 한계",
    titleEn: "Hungary, AfD and Le Pen fissures inside the EU — limits of unanimity",
    oneLinerKo:
      "헝가리·슬로바키아의 러시아 접촉 기조와 독일 AfD·프랑스 르펜의 약진은 EU·NATO 내부 대러·대우크라이나 합의를 흔드는 변수입니다.",
    oneLinerEn:
      "Hungary and Slovakia's Russia contacts plus gains by AfD in Germany and Le Pen in France are variables that shake EU and NATO consensus on Russia and Ukraine.",
    countries: [],
    lat: 50.8434,
    lng: 4.3823,
    placeKo: "브뤼셀·부다페스트",
    placeEn: "Brussels / Budapest",
    photoId: "west-eu-fracture",
    stamp: "WEST-05 · EU",
    baseline: "2025",
    keywords: [
      "hungary",
      "헝가리",
      "orban",
      "오르반",
      "rule of law",
      "법치",
      "article 7",
      "유럽 의회",
      "european parliament",
      "eu cohesion",
      "eu 내 균열",
      "visegrad",
      "슬로바키아",
    ],
    assets: ["eu-defense", "eurusd", "us-defense", "gas", "bonds", "liquidity"],
    confirmedKo:
      "헝가리는 EU 예산·우크라이나 지원 논의에서 이견을 보여 왔고, EU는 법치 조건부 예산 절차를 두고 있습니다.",
    confirmedEn:
      "Hungary has dissented in EU budget and Ukraine aid debates, and the EU has a rule-of-law conditionality process for budget funds.",
    unconfirmedKo:
      "각국 선거 결과와 연정 구성은 투표 전까지 추정이며, EU 이사회의 실제 표결은 공개 회의록으로 확인해야 합니다.",
    unconfirmedEn:
      "Election results and coalition formation are conjecture before votes, and actual European Council votes must be checked in public records.",
    primarySources: [
      {
        label: "European Commission — Rule of law",
        url: "https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/upholding-rule-law/rule-law_en",
      },
      { label: "European Parliament", url: "https://www.europarl.europa.eu/portal/en" },
    ],
    issueId: "crink-bloc",
  },
  /* ── 유럽 정치 격동 · 각자도생 (2026-12 최신 동향) ─────────── */
  {
    id: "eu-fr-rn-budget",
    side: "europe-turmoil",
    tieKo: "프랑스 ↔ 시장·EU",
    tieEn: "France ↔ markets/EU",
    titleKo: "프랑스 르펜·RN — 2027 예산을 쥔 극우, 대선 출마 자격은 법원 손에",
    titleEn: "France's Le Pen and RN: the far right holding the 2027 budget while the courts hold her candidacy",
    oneLinerKo:
      "RN이 불신임을 부결시켜 레코르누 정부와 2027 예산을 살렸습니다. 르펜의 대선 출마 자격과 프랑스 재정 신뢰가 2027년 4월 대선과 항소심 판결에 걸려 있습니다.",
    oneLinerEn:
      "RN spared Lecornu's government and the 2027 budget by voting down censure motions. Le Pen's eligibility and France's fiscal credibility hang on an April 2027 ruling and election.",
    countries: [],
    lat: 48.862,
    lng: 2.3189,
    placeKo: "파리(국민의회)·프랑스",
    placeEn: "Paris (Assemblée nationale)",
    photoId: "dip-lepen",
    stamp: "DIP-EU1 · FR",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "레코르누 소수 정부가 헌법 49.3조로 2027 예산을 밀어붙였고, 국민의회 최대 단일정당인 RN이 불신임을 부결시켜 정부를 살렸습니다. 르펜은 2027년 대선 1차 여론조사 선두지만, 파기원 항소심 판결이 4월 대선 직전에 나옵니다.",
      turmoilEn:
        "Lecornu's minority government forced the 2027 budget through with Article 49.3, and RN, the largest single party in parliament, voted down censure motions to keep it alive. Le Pen leads first-round polls for 2027, but the Court of Cassation ruling lands days before the election in April.",
      policyShiftKo:
        "RN이 대선에서 이기거나 의석을 늘리면 우크라이나 재정 지원 중단, EU 예산 분담금 축소 같은 공약이 정책으로 이어질 수 있으나, 대선 결과와 의회 구성, 법원 판단에 달린 시나리오이며 단정하지 않습니다.",
      policyShiftEn:
        "If RN wins the presidency or gains seats, pledges to end financial aid to Ukraine and cut France's EU contribution could become policy, but this is a scenario tied to the election, parliament and the courts, not a forecast.",
      assetLinkKo:
        "OAT–Bund 금리차는 프랑스 재정·정치 리스크 프리미엄, 유로/달러는 프랑스 재정과 EU 분담 구도, 유럽 방산은 프랑스의 우크라이나 지원과 유럽산 조달 주도권과 함께 봅니다.",
      assetLinkEn:
        "Read the OAT–Bund spread as France's fiscal and political risk premium, EUR/USD with French fiscal and EU burden-sharing politics, and European defense with France's Ukraine aid and push for European sourcing.",
    },
    keywords: [
      "marine le pen",
      "le pen",
      "르펜",
      "rassemblement national",
      "national rally",
      "lecornu",
      "49.3",
      "french election",
      "프랑스 대선",
      "lisnard",
      "mélenchon",
      "melenchon",
      "oat-bund",
      "oat",
    ],
    assets: ["oat-bund", "eurusd", "eu-defense", "bonds", "liquidity"],
    confirmedKo:
      "2026년 12월 8일 레코르누 총리는 사회보장예산 1부에 헌법 49.3조를 적용했습니다. 12월 11일 좌익 진영이 낸 불신임안 2건은 RN이 찬성하지 않아 각각 125표·172표로 부결됐습니다(필요 288표). RN은 12월 18일 2027년 예산안 통과까지 묵인해 줬습니다. 예산에는 약 470억 유로 절감이 들어가 내년 적자 목표를 GDP의 5%로 낮추지만, OECD는 성장 부진을 이유로 그 목표가 비현실적이라고 봤습니다. 프랑스 10년물 OAT 금리는 10월 5.08%까지 올랐다가 12월 중순 4.4% 안팎으로 내렸고, OAT–Bund 스프레드는 12월 9일 125bp로 9월 말 이후 가장 좁아졌습니다. 르펜은 1차 투표 여론조사에서 앞서지만 12월 16일 파기원이 헌법 문제 제기를 받아들이지 않아 항소심 심리는 2027년 3월 4일로 잡혔고 판결은 대선 직전인 4월 초로 예정됐습니다.",
    confirmedEn:
      "On 8 December 2026 Prime Minister Lecornu used Article 49.3 for the first part of the social security budget. Two censure motions on 11 December failed 125–172 because RN would not back them (288 were needed). RN also let the 2027 budget pass on 18 December. The plan holds about €47 billion in savings and aims to cut next year's deficit to 5% of GDP, though the OECD called that target unrealistic given weak growth. The 10-year OAT yield reached 5.08% in October and fell to around 4.4% in mid-December; the OAT–Bund spread narrowed to 125bp on 9 December, the tightest since late September. Le Pen leads first-round polls, but on 16 December the Court of Cassation declined to refer her constitutional challenge, setting the appeal hearing for 4 March 2027 with a ruling expected in early April, just before the election.",
    unconfirmedKo:
      "르펜의 대선 출마 자격이 유지될지, 항소심 결과가 어느 쪽으로 나올지는 미확인입니다. RN이 실제로 정부를 무너뜨릴지, 대선 뒤 정권을 잡으면 공약을 어디까지 실행할지도 시나리오일 뿐입니다. OAT–Bund 스프레드와 유로의 다음 움직임은 실제 발표와 시장 데이터로 확인해야 합니다.",
    unconfirmedEn:
      "Whether Le Pen stays eligible and how the appeal turns out are unconfirmed. Whether RN would actually topple the government, and how far it would carry out its pledges if it wins, are scenarios only. The next moves in the OAT–Bund spread and the euro must be checked against actual announcements and market data.",
    primarySources: [
      { label: "프랑스 국민의회 (Assemblée nationale)", url: "https://www.assemblee-nationale.fr/" },
      { label: "프랑스 파기원 (Cour de cassation)", url: "https://www.courdecassation.fr/" },
      { label: "프랑스 헌법위원회 (Conseil constitutionnel)", url: "https://www.conseil-constitutionnel.fr/" },
      { label: "유럽중앙은행 (ECB)", url: "https://www.ecb.europa.eu/" },
    ],
    deepReads: [
      {
        labelKo: "프랑스, 2027 예산 통과했지만 금융위기 그림자 (POLITICO, 2026-12-18)",
        labelEn: "France passes 2027 budget, but specter of financial crisis remains",
        url: "https://www.politico.eu/article/france-passes-2027-budget-but-specter-of-financial-crisis-remains/",
        source: "POLITICO",
      },
      {
        labelKo: "르펜의 법적 딜레마 — 죄명을 벗을까, 대선 길을 열까 (POLITICO, 2026-12-16)",
        labelEn: "Le Pen's legal dilemma: Clear her name or smooth her path to the Élysée",
        url: "https://www.politico.eu/article/le-pen-legal-dilemma-clear-her-name-or-smooth-her-path-to-the-elysee/",
        source: "POLITICO",
      },
      {
        labelKo: "프랑스 국채 시장, 정치 불확실성과 예산 대결에 다시 출렁 (CNBC, 2026-12-09)",
        labelEn: "Turbulence returns to French bond markets amid political uncertainty and crunch budget debate",
        url: "https://www.cnbc.com/2026/12/09/france-bonds-lisnard-election-budget.html",
        source: "CNBC",
      },
      {
        labelKo: "모든 눈이 르펜에게 — 예산 최후통첩에 흔들리는 프랑스 정부 (POLITICO, 2026-12-08)",
        labelEn: "All eyes on Le Pen as French government triggers budget ultimatum in parliament",
        url: "https://www.politico.eu/article/france-eyes-marine-le-pen-government-budget-ultimatum-parliament/",
        source: "POLITICO",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "eu-de-afd-govt",
    side: "europe-turmoil",
    tieKo: "독일 ↔ EU·러시아·우크라이나",
    tieEn: "Germany ↔ EU/Russia/Ukraine",
    titleKo: "독일 AfD 첫 주총리 — 연방 여론 1위, 연정은 연금개혁서 멈춰",
    titleEn: "Germany's first AfD state premier — the party leads national polls while the coalition stalls on pensions",
    oneLinerKo:
      "AfD가 작센안할트 주정부를 처음 맡고 연방 여론에서 1위로 올라섰습니다. 메르츠 연정은 연금개혁을 미뤘고, 연방 차원의 AfD 금지 검토까지 시작됐습니다.",
    oneLinerEn:
      "AfD has taken its first state government and leads national polls. Merz's coalition delayed pension reform, and a federal-state review of a possible AfD ban has begun.",
    countries: ["ru"],
    lat: 52.1205,
    lng: 11.6276,
    placeKo: "마그데부르크·베를린",
    placeEn: "Magdeburg / Berlin",
    photoId: "eu-de-magdeburg",
    stamp: "DIP-EU2 · DE",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "AfD가 작센안할트에서 첫 주총리를 냈고 연방 여론에서 1위로 치고 올라왔습니다. 연정은 연금개혁 지연과 예산 갈등으로 흔들리고, 연방상원은 AfD 금지 가능성 검토에 착수했습니다.",
      turmoilEn:
        "AfD produced its first state premier in Saxony-Anhalt and moved into first place in national polls. The coalition is unsettled by the pension reform delay and budget disputes, and the Bundesrat has launched a review of a possible AfD ban.",
      policyShiftKo:
        "AfD 주정부는 BSW와 함께 우크라이나 무기 지원과 대러 제재 중단을 촉구하는 결의를 주의회에서 통과시켰습니다. 연방 차원에서도 대러 제재 완화, 러시아 가스 재개, 우크라이나 지원 축소 논쟁이 커질 수 있으나, 주정부 권한과 연정·법원의 제약 때문에 단정하지 않습니다.",
      policyShiftEn:
        "With BSW, the AfD state government passed motions in the state parliament calling for an end to arms aid to Ukraine and Russia sanctions. At federal level, too, debate over easing sanctions, reopening Russian gas and cutting Ukraine aid could grow, but state powers and coalition and court constraints rule out any prediction.",
      assetLinkKo:
        "TTF 가스는 러시아 가스 재개 논쟁과 유럽 저장고 수준, 유럽 방산은 독일의 국방비 증액(2027년 271억 유로, 2029년 3.5% 목표)과 우크라이나 지원, 유로/달러는 독일 재정 확장과 연정 리스크와 함께 봅니다.",
      assetLinkEn:
        "Read TTF gas with the Russian gas reopening debate and European storage, European defense with Germany's €27.1 billion defense increase for 2027 and its 3.5% target for 2029, and EUR/USD with German fiscal expansion and coalition risk.",
    },
    keywords: [
      "afd",
      "alternative für deutschland",
      "alternative for germany",
      "독일 afd",
      "siegmund",
      "작센안할트",
      "saxony-anhalt",
      "sachsen-anhalt",
      "merz",
      "메르츠",
      "bundestag",
      "독일 연정",
      "german coalition",
      "afd verbot",
      "afd ban",
      "rente mit 63",
      "연금개혁",
      "russian gas",
      "러시아 가스",
    ],
    assets: ["ttf", "eu-defense", "eurusd", "bonds"],
    confirmedKo:
      "2026년 9월 6일 작센안할트 주의회 선거에서 AfD가 43.8%로 83석 중 39석을 얻었고, 12월 8일 주의회가 2차 투표에서 울리히 지크문트(AfD)를 44표로 주총리로 선출했습니다. 과반은 42표였고 AfD 의석은 39석이어서 다른 당 의원 5명 이상이 비밀투표로 찬성했다는 뜻입니다. 모든 정당이 AfD와의 연정을 배제해 AfD는 소수 정부를 이끕니다. 2026년 12월 연방 여론조사에서 AfD는 28~29%, 기민·기사당 연합(CDU/CSU)은 19~20%, 사민당(SPD)은 13~15%로 연정 합계는 34~35%였습니다. 12월 18일 연방상원은 16개 주 중 12개 주 찬성으로 AfD 해산·정당자금 배제 가능성을 따져볼 연방-주 실무그룹 구성을 의결했습니다(바이에른·작센안할트 반대, 헤센·작센 기권). 연정은 '45년 납부 무감액 조기연금' 개편을 두고 다투다 연금개혁안을 내년으로 미뤘습니다. 11월 27일 통과한 2027년 연방예산은 5,559억 유로, 신규 차입 2,103억 유로이고 국방비를 271억 유로 늘렸습니다.",
    confirmedEn:
      "In the 6 September 2026 Saxony-Anhalt state election AfD won 43.8% and 39 of 83 seats; on 8 December the Landtag elected Ulrich Siegmund (AfD) as minister-president with 44 votes in the second round. A majority required 42 votes and AfD holds 39 seats, so at least five deputies from other parties backed him in the secret ballot. Every other party ruled out a coalition with AfD, leaving it a minority government. December 2026 national polls put AfD at 28–29%, CDU/CSU at 19–20% and the SPD at 13–15%, leaving the coalition on 34–35%. On 18 December the Bundesrat voted 12–16 to set up a federal-state working group to examine a possible AfD ban and exclusion from party funding (Bavaria and Saxony-Anhalt against, Hesse and Saxony abstained). The coalition delayed pension reform into next year amid a fight over early retirement after 45 years. The 2027 federal budget passed on 27 November totals €555.9 billion with €210.3 billion in new borrowing and a €27.1 billion defence increase.",
    unconfirmedKo:
      "AfD 소수 정부가 예산·법안을 실제로 통과시킬 수 있을지, 연방 차원 정당 해산 절차로 이어질지는 미확인입니다. 다음 연방의회 선거는 2029년이며, AfD가 연방 정부에 들어갈 수 있는지도 그 결과에 달려 있습니다. 대러 제재·러시아 가스 재개 논쟁이 독일 연방 정책으로 바뀌는지는 실제 법안과 발표로 확인해야 합니다.",
    unconfirmedEn:
      "Whether the AfD minority government can actually pass budgets and bills, and whether the federal ban review leads to a procedure, are unconfirmed. The next federal election is in 2029, and whether AfD enters a federal government depends on that result. Whether the sanctions and Russian gas debate becomes federal policy must be checked in actual legislation and announcements.",
    primarySources: [
      { label: "독일 연방의회 (Bundestag)", url: "https://www.bundestag.de/" },
      { label: "작센안할트 주의회 (Landtag Sachsen-Anhalt)", url: "https://www.landtag.sachsen-anhalt.de/" },
      { label: "AfD 공식", url: "https://www.afd.de/" },
      { label: "독일 연방정부 (Bundesregierung)", url: "https://www.bundesregierung.de/breg-en" },
    ],
    deepReads: [
      {
        labelKo: "독일: 첫 AfD 주총리 (OSW, 2026-12-09)",
        labelEn: "Germany: first AfD state premier",
        url: "https://www.osw.waw.pl/en/publikacje/analyses/2026-12-09/germany-first-afd-state-premier",
        source: "OSW Centre for Eastern Studies",
      },
      {
        labelKo: "독일 2027년 연방예산, 차입 의존 확대 (OSW, 2026-12-01)",
        labelEn: "Germany: next year's federal budget to rely more heavily on borrowing",
        url: "https://www.osw.waw.pl/en/publikacje/analyses/2026-12-01/germany-next-years-federal-budget-to-rely-more-heavily-borrowing",
        source: "OSW Centre for Eastern Studies",
      },
      {
        labelKo: "연방상원, AfD 금지 가능성 검토하는 연방-주 실무그룹 의결 (tagesschau, 2026-12-18)",
        labelEn: "Bund-Länder-Arbeitsgruppe prüft: Hätte ein AfD-Verbotsantrag eine Chance?",
        url: "https://www.tagesschau.de/inland/innenpolitik/faq-afd-verbot-bundesrat-100.html",
        source: "tagesschau",
      },
      {
        labelKo: "지크문트 AfD 정부의 내각과 100일 계획 (Kölner Stadt-Anzeiger, 2026-12-15)",
        labelEn: "AfD-Regierung Siegmund: Kabinett, Pläne und Reaktionen",
        url: "https://www.ksta.de/spezial/trends/afd-regierung-siegmund-in-sachsen-anhalt",
        source: "Kölner Stadt-Anzeiger",
      },
      {
        labelKo: "AfD, 연합에 10%포인트 앞서…흑적 연정 34% (WELT, 2026-12-16)",
        labelEn: "Sonntagstrend: AfD mit zweistelligem Vorsprung vor Union – Schwarz-Rot fällt auf 34 Prozent",
        url: "https://www.welt.de/politik/deutschland/article6b1e5270f3313e1952cca166/sonntagstrend-afd-mit-zweistelligem-vorsprung-vor-union-schwarz-rot-nur-noch-bei-34-prozent.html",
        source: "WELT",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "eu-hu-sk-ukraine",
    side: "europe-turmoil",
    tieKo: "헝가리·슬로바키아 ↔ 우크라이나·EU",
    tieEn: "Hungary & Slovakia ↔ Ukraine/EU",
    titleKo: "헝가리·슬로바키아 — 우크라이나 가입문은 열고, 450억 유로 차관·러시아 가스는 버틴다",
    titleEn: "Hungary and Slovakia: open Ukraine's EU accession door, but balk at the €45 billion loan and Russian gas",
    oneLinerKo:
      "12월 16일 EU 정상회의에서 두 나라는 우크라이나 가입 협상 마지막 클러스터 개방 반대를 풀었습니다. 대신 450억 유로 차관과 2028~2034년 EU 예산 협상에서는 발목을 잡고 있습니다.",
    oneLinerEn:
      "At the 16 December EU summit Hungary and Slovakia dropped their objections to Ukraine's last accession clusters. They are still holding up a €45 billion loan and the 2028–34 EU budget talks.",
    countries: [],
    lat: 47.5071,
    lng: 19.0452,
    placeKo: "부다페스트·브라티슬라바",
    placeEn: "Budapest / Bratislava",
    photoId: "eu-hu-budapest",
    stamp: "DIP-EU3 · HU/SK",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "헝가리는 오르반 정권이 2026년 4월 선거로 물러나고 메자르 정부가 들어섰지만, 슬로바키아 피초 정부와 함께 우크라이나 지원과 러시아 가스 문제에서 EU 주류와 다른 길을 갑니다. 두 나라는 가입 협상 클러스터는 열어 주고도 450억 유로 차관과 다음 EU 예산에는 반대하거나 빠져 있습니다.",
      turmoilEn:
        "In Hungary the Orbán government left after the April 2026 election and a Magyar government took over, yet with Slovakia's Fico government it keeps taking a different road from the EU mainstream on Ukraine aid and Russian gas. Both opened the accession clusters while opposing or opting out of the €45 billion loan and the next EU budget.",
      policyShiftKo:
        "두 나라가 1월 정상회의에서 우크라이나 2027년 재정 지원을 막거나 조건을 붙일 수 있고, 러시아 가스 수입 비중을 더 늘릴 여지도 있습니다. 다만 메자르 정부의 조건부 승인, EU 금지 일정, 슬로바키아의 대체 공급 계약에 달려 있어 단정하지 않습니다.",
      policyShiftEn:
        "In January the two could block or attach conditions to Ukraine's 2027 financing and may lean further on Russian gas. But this depends on Magyar's conditional stance, the EU phase-out timetable and Slovakia's alternative supply contracts, so no prediction is warranted.",
      assetLinkKo:
        "TTF 가스는 두 나라의 러시아 가스 의존과 EU 저장고·금지 일정, 유럽 방산은 우크라이나 지원 규모, 유로/달러는 EU 예산·차관 협상의 분열과 함께 봅니다.",
      assetLinkEn:
        "Read TTF gas with the two countries' Russian gas dependence and EU storage and phase-out rules, European defense with the scale of Ukraine aid, and EUR/USD with the split over the EU budget and loan.",
    },
    keywords: [
      "hungary",
      "헝가리",
      "péter magyar",
      "peter magyar",
      "메자르",
      "magyar",
      "orban",
      "오르반",
      "slovakia",
      "슬로바키아",
      "fico",
      "피초",
      "visegrad",
      "비셰그라드",
      "ukraine accession",
      "우크라이나 가입",
      "45 billion",
      "450억",
      "russian gas",
      "러시아 가스",
    ],
    assets: ["ttf", "gas", "eu-defense", "eurusd"],
    confirmedKo:
      "2026년 12월 16일 EU 정상회의에서 헝가리와 슬로바키아는 우크라이나·몰도바 가입 협상의 마지막 두 클러스터(4·5) 개방 반대를 철회했습니다. 헝가리 총리 페테르 메자르는 2026년 5월 취임했습니다. 우크라이나 2027년 재정 지원을 위한 450억 유로 추가 차관 논의는 2027년 1월 21일 정상회의로 넘어갔습니다. 슬로바키아 피초 총리는 12월 18일 앞서 900억 유로 차관에 이어 450억 유로 차관에도 참여하지 않겠다고 밝혔습니다. 연구기관 CREA에 따르면 헝가리와 슬로바키아는 2026년 1~10월 러시아산 파이프라인 가스 69.3TWh를 수입해 두 나라 합산 수입 비중이 64%로 올랐고, EU의 러시아 파이프라인 가스 수입의 약 71%를 차지합니다. EU는 2027년 가을까지 러시아 파이프라인 가스 수입을 전면 금지합니다.",
    confirmedEn:
      "At the 16 December 2026 European Council Hungary and Slovakia withdrew their objections to opening the last two clusters (4 and 5) in Ukraine's and Moldova's EU accession talks. Hungarian Prime Minister Péter Magyar took office in May 2026. Talks on a €45 billion additional loan for Ukraine's 2027 financing were pushed to the next summit on 21 January 2027. Slovak Prime Minister Fico said on 18 December that Slovakia would also opt out of the €45 billion loan, as it did with the €90 billion one. Research group CREA reported that Hungary and Slovakia imported 69.3 TWh of Russian pipeline gas in January–October 2026, lifting its share of their combined imports to 64%, and account for about 71% of EU imports of Russian pipeline gas. The EU bans all Russian pipeline gas imports by autumn 2027.",
    unconfirmedKo:
      "메자르 총리가 1월 정상회의에서 어떤 조건을 걸고 승인을 거둘지는 미확인입니다. 슬로바키아가 계속 450억 유로 차관에서 빠질지, 두 나라가 러시아 가스 대체 계약을 언제 끝낼지도 공식 발표로 확인해야 합니다.",
    unconfirmedEn:
      "What conditions Magyar will demand or withdraw in January are unconfirmed. Whether Slovakia stays out of the €45 billion loan and when the two countries end their Russian gas contracts must be checked in official announcements.",
    primarySources: [
      { label: "헝가리 정부 (Kormány.hu)", url: "https://www.kormany.hu/en" },
      { label: "슬로바키아 정부 (Úrad vlády SR)", url: "https://www.vlada.gov.sk/" },
      { label: "유럽의회 (European Parliament)", url: "https://www.europarl.europa.eu/" },
      { label: "유럽연합 집행위원회 (European Commission)", url: "https://commission.europa.eu/" },
    ],
    deepReads: [
      {
        labelKo: "EU 정상회의, 어려운 문제는 내년으로 (POLITICO, 2026-12-17)",
        labelEn: "EU's summit-lite leaves all the tough stuff for next year",
        url: "https://www.politico.eu/article/eu-summit-tough-stuff-next-year/",
        source: "POLITICO",
      },
      {
        labelKo: "우크라이나 가입 돌파구 — EU가 키이우에 양보한 것 (European Pravda, 2026-12-18)",
        labelEn: "Ukraine's accession breakthrough: how the EU met Kyiv halfway and what role Hungary played",
        url: "https://www.eurointegration.com.ua/eng/articles/2026/12/18/7252414/",
        source: "European Pravda",
      },
      {
        labelKo: "헝가리·슬로바키아, EU 금지 앞두고 러시아 가스에 기대 (Kyiv Independent, 2026-12-16)",
        labelEn: "Hungary and Slovakia cling to Russian gas despite coming EU ban, report says",
        url: "https://kyivindependent.com/hungary-and-slovakia-cling-to-russian-gas-despite-coming-eu-ban-report-says/",
        source: "Kyiv Independent",
      },
      {
        labelKo: "슬로바키아, 우크라이나 450억 유로 차관 불참 (STVR, 2026-12-18)",
        labelEn: "Slovakia opts out of planned 45-billion-euro loan to Ukraine",
        url: "https://enrsi.stvr.sk/articles/news/473014/slovakia-opts-out-of-planned-45-billion-euro-loan-to-ukraine",
        source: "STVR",
      },
      {
        labelKo: "슬로바키아의 국익이 우크라이나에 가깝게 갈 수 있다 (Atlantic Council, 2026-12-18)",
        labelEn: "Slovakia's national interests could bring it closer to Ukraine",
        url: "https://www.atlanticcouncil.org/dispatches/slovakias-national-interests-could-bring-it-closer-to-ukraine/",
        source: "Atlantic Council",
      },
      {
        labelKo: "유럽 가스 브리핑: TTF 69.30유로, EU 저장고 56.5% (GasRadar, 2026-12-18)",
        labelEn: "European gas briefing, 18 Dec 2026: TTF 69.30 EUR/MWh, EU storage 56.5%",
        url: "https://gasradar.io/briefing/daily/2026-12-18/",
        source: "GasRadar",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "eu-it-ukraine-aid",
    side: "europe-turmoil",
    tieKo: "이탈리아 ↔ 우크라이나·EU",
    tieEn: "Italy ↔ Ukraine/EU",
    titleKo: "이탈리아 — 멜로니 연정 안에서 우크라이나 무기 지원이 총선 전 쟁점으로",
    titleEn: "Italy: Ukraine arms aid becomes a coalition fault line before the 2027 election",
    oneLinerKo:
      "멜로니 총리는 우크라이나 지원을 이어 간다지만 리그(살비니)가 새 무기 패키지에 제동을 겁니다. 연정은 '법적 틀만 연장, 추가 무기 발송은 총선 뒤' 카드로 버티고 있습니다.",
    oneLinerEn:
      "Meloni says Italy stays with Ukraine, but Salvini's League is braking new arms packages. The coalition is leaning toward extending the legal framework while holding new shipments until after the 2027 election.",
    countries: [],
    lat: 41.9009,
    lng: 12.4833,
    placeKo: "로마(몬테치토리오·팔라초 키지)",
    placeEn: "Rome (Montecitorio / Palazzo Chigi)",
    photoId: "eu-it-rome",
    stamp: "DIP-EU4 · IT",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "2027년 총선을 앞두고 멜로니의 이탈리아형제당과 포르차 이탈리아는 우크라이나 지원을 이어 가지만, 연정 파트너 리그와 일부 여당 지지층이 무기 지원 축소를 요구합니다. 12월 17일 국방장관은 연내 틀 법령은 통과하되 총선 전 새 무기 발송은 없다는 절충안을 내놨습니다.",
      turmoilEn:
        "Before the 2027 election Meloni's Brothers of Italy and Forza Italia back continued Ukraine aid, but coalition partner the League and parts of the right's base want military support scaled back. On 17 December the defence minister offered a compromise: pass the framework decree this year, but send no new packages before the election.",
      policyShiftKo:
        "총선 뒤 리그의 영향력이 커지면 우크라이나 무기 지원이 줄거나 끊길 가능성이 있으나, 멜로니의 입장과 연정 구성, 선거 결과에 달린 시나리오입니다. 에너지 가격 대응으로 내놓은 약 25억 유로 지출도 재정 부담으로 이어질 수 있습니다.",
      policyShiftEn:
        "If the League's influence grows after the election, arms aid to Ukraine could shrink or stop, but that is a scenario tied to Meloni's stance, the coalition makeup and the vote. The roughly €2.5 billion energy-bill package could also add to fiscal pressure.",
      assetLinkKo:
        "유럽 방산은 이탈리아의 우크라이나 지원과 재무장·조달 계획, TTF 가스는 멜로니 정부의 에너지비 지원 약속과 가계·재정 부담, 유로/달러는 이탈리아 재정과 선거 리스크와 함께 봅니다.",
      assetLinkEn:
        "Read European defense with Italy's Ukraine aid and rearmament and procurement plans, TTF gas with Meloni's energy-bill package and household and fiscal costs, and EUR/USD with Italian fiscal and election risk.",
    },
    keywords: [
      "italy",
      "이탈리아",
      "meloni",
      "멜로니",
      "salvini",
      "살비니",
      "lega",
      "league",
      "crosetto",
      "크로세토",
      "ukraine arms",
      "우크라이나 무기",
      "milleproroghe",
      "atreju",
      "2027 election",
      "이탈리아 총선",
    ],
    assets: ["eu-defense", "ttf", "eurusd"],
    confirmedKo:
      "2026년 12월 17일 이탈리아 국방장관 귀도 크로세토는 의회 외교·국방위원회에서 2027년까지 우크라이나에 무기를 보낼 수 있는 틀 법령이 연내 통과될 것이라면서도, 새 무기 패키지 발송은 총선 전에 이뤄지지 않을 것이라고 말했습니다. 리그(살비니)는 우크라이나 무기 지원 축소를 요구해 왔고, 13차 무기 패키지는 약 한 달 전에야 통과했습니다. 멜로니 총리는 12월 14일 G20 마이애미 회의에서도 우크라이나 지원을 이어 가겠다고 밝혔습니다. 멜로니는 아트레주 행사에서 가계 에너지비 부담 완화를 위한 약 25억 유로 패키지도 발표했습니다. 이탈리아 총선은 2027년에 치러지며, 10월 통과한 선거법은 연정이 양원에서 42%를 넘어야 다수 보너스를 줍니다.",
    confirmedEn:
      "On 17 December 2026 Defence Minister Guido Crosetto told parliamentary foreign and defence committees that a framework decree allowing arms supplies to Ukraine through 2027 would pass by year-end, but that no new weapons package would be sent before the election. The League (Salvini) has pushed to scale back military support, and the 13th package passed only about a month ago. Meloni reaffirmed continued aid to Kyiv at the G20 in Miami on 14 December. At the Atreju festival she announced a package of about €2.5 billion to curb household energy bills. Italy's general election is due in 2027, and the electoral law approved in October gives a majority bonus only if a coalition clears 42% in both chambers.",
    unconfirmedKo:
      "틀 법령이 연내 통과될지, 살비니가 실제로 연정을 깨뜨릴지, 총선이 정확히 언제 치러질지는 미확인입니다. 우크라이나 지원 규모가 이탈리아 정책으로 어떻게 바뀔지는 총선 결과와 연정 협상으로 확인해야 합니다.",
    unconfirmedEn:
      "Whether the framework decree passes this year, whether Salvini would actually break the coalition and the exact election date are unconfirmed. How Italy's Ukraine aid changes must be checked against the election result and coalition talks.",
    primarySources: [
      { label: "이탈리아 정부 (Palazzo Chigi)", url: "https://www.governo.it/" },
      { label: "이탈리아 하원 (Camera dei deputati)", url: "https://www.camera.it/" },
      { label: "이탈리아 국방부", url: "https://www.difesa.it/" },
      { label: "NATO", url: "https://www.nato.int/" },
    ],
    deepReads: [
      {
        labelKo: "우크라이나가 멜로니 우파 연정을 가른다 (The Parliament, 2026-12-16)",
        labelEn: "Atreju 2026: Ukraine is dividing Meloni's right ahead of 2027",
        url: "https://www.theparliamentmagazine.eu/news/article/ukraine-split-italys-left-now-it-is-dividing-melonis-right",
        source: "The Parliament Magazine",
      },
      {
        labelKo: "크로세토: 법령은 통과하되 총선 전 무기 발송은 없다 (Rai News, 2026-12-17)",
        labelEn: "Aiuti a Kiev, Crosetto: \"Il decreto passerà, le armi non partiranno fino al voto\"",
        url: "https://www.rainews.it/articoli/2026/12/aiuti-a-kiev-crosetto-il-decreto-passera-le-armi-non-partiranno-fino-al-voto-79cb4be7-da60-4f1e-9aa1-49bcf1851263.html",
        source: "Rai News",
      },
      {
        labelKo: "무기 지원 법령, 멜로니가 살비니와 맞선다 (La Stampa, 2026-12-17)",
        labelEn: "Armi a Kiev, Meloni sfida Salvini sul nuovo decreto",
        url: "https://www.lastampa.it/politica/2026/12/17/news/armi_a_kiev_salvini_sfida_meloni_ma_la_premier_tiene_il_punto_nuovo_decreto_entro_fine_anno-15830030/",
        source: "La Stampa",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "eu-es-pp-vox",
    side: "europe-turmoil",
    tieKo: "스페인 ↔ EU·NATO",
    tieEn: "Spain ↔ EU/NATO",
    titleKo: "스페인 우파 부상 — PP 1위·복스 캐스팅보트, 1월 연정 협상이 EU 예산을 붙잡았다",
    titleEn: "Spain's right turns: PP first, Vox kingmaker, and the January coalition talks that stalled the EU budget",
    oneLinerKo:
      "11월 29일 총선에서 국민당(PP)이 132석, 복스(Vox)가 52석을 얻어 과반 176석을 넘겼습니다. 산체스 총리는 직무대행으로 남았고, 1월 투자표결과 연정 구성이 EU 예산·우크라이나 지원 일정에 걸려 있습니다.",
    oneLinerEn:
      "In the 29 November election the PP won 132 seats and far-right Vox 52, together past the 176 majority. Sánchez stays on as caretaker, and January's investiture and coalition talks are holding up the EU budget and Ukraine aid timetable.",
    countries: [],
    lat: 40.4161,
    lng: -3.7003,
    placeKo: "마드리드(의회)",
    placeEn: "Madrid (Congreso de los Diputados)",
    photoId: "eu-es-congreso",
    stamp: "DIP-EU5 · ES",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "스페인 총선에서 PP와 복스가 우파 다수를 만들며 8년 산체스 정부가 막을 내립니다. 복스의 조건부 협상, 1월 투자표결, 직무대행 정부의 권한 제약이 겹치면서 EU 예산 협상 일정까지 밀렸습니다.",
      turmoilEn:
        "Spain's election gave the PP and Vox a right-wing majority and ends eight years of Sánchez's government. Vox's conditional bargaining, the January investiture vote and the caretaker government's limited powers have pushed the EU budget timetable as well.",
      policyShiftKo:
        "복스가 연정에 들어가면 이민·국경 정책이 강경해지고, 대외정책·방위비·EU 예산에서 스페인의 입장이 달라질 수 있으나, 연정 형태와 조건은 아직 협상 중이라 단정하지 않습니다.",
      policyShiftEn:
        "If Vox enters the cabinet, immigration and border policy would harden and Spain's stance on foreign policy, defence spending and the EU budget could shift, but the coalition shape and terms are still under negotiation, so this is not a prediction.",
      assetLinkKo:
        "유로/달러는 스페인 연정·재정 리스크와 유럽 정치 불확실성, 유럽 방산은 NATO 방위비와 우크라이나 지원의 연속성, EU 예산 협상은 에너지 지원·TTF와도 이어집니다.",
      assetLinkEn:
        "Read EUR/USD with Spanish coalition and fiscal risk and European political uncertainty, European defense with NATO spending and continuity of Ukraine aid, and the EU budget talks with energy support and TTF.",
    },
    keywords: [
      "spain",
      "스페인",
      "feijoo",
      "feijóo",
      "페이호",
      "partido popular",
      "people's party",
      "vox",
      "복스",
      "abascal",
      "아바스칼",
      "sanchez",
      "sánchez",
      "산체스",
      "spanish election",
      "스페인 총선",
      "investiture",
    ],
    assets: ["eurusd", "eu-defense"],
    confirmedKo:
      "2026년 11월 29일 스페인 조기 총선에서 보수 국민당(PP)이 132석으로 1위, 극우 복스(Vox)가 52석을 얻었습니다. 두 당 합계 186석으로 과반(176석)을 넘습니다. 페이호 PP 대표는 복스와 연정 구성에 우호적이라고 밝혔고, 복스는 이민자 레미그레이션과 공공서비스에서 스페인 국민 우선 같은 조건을 내걸고 협상 중이라고 보도됐습니다. 복스가 내각에 들어가면 1978년 민주화 이후 처음으로 극우가 각료를 맡게 됩니다. 새 의회는 12월 23일 소집되고 투자표결은 1월 중순으로 예상됩니다. 사회노동당 산체스 총리는 직무대행으로 남았는데, 스페인 법상 직무대행 정부가 후임 정부를 구속하는 EU 예산안을 확정할 수 없다는 이유로 EU 정상회의가 2028~2034년 예산 논의를 2027년 1월 21일로 미루게 한 배경이 됐습니다.",
    confirmedEn:
      "In Spain's snap election on 29 November 2026 the conservative People's Party (PP) won the most seats with 132 and far-right Vox took 52, together 186 seats above the 176 majority. PP leader Feijóo said he favoured a coalition with Vox, and Vox is reported to be bargaining on conditions such as remigration and priority for Spaniards in public services. If Vox enters the cabinet, it would be the first far-right presence in cabinet since Spain's return to democracy in 1978. The new Cortes convene on 23 December and the investiture vote is expected in mid-January. Socialist Prime Minister Sánchez remains caretaker; because a caretaker government under Spanish law cannot commit to an EU budget that binds its successor, the EU summit pushed the 2028–34 budget talks to 21 January 2027.",
    unconfirmedKo:
      "복스가 연정에 실제로 입각할지, 외부 지지에 머물지, 어떤 조건이 관철될지 미확인입니다. 새 정부의 우크라이나 지원·NATO 방위비·EU 예산 입장과 투자표결 결과도 공식 발표로 확인해야 합니다.",
    unconfirmedEn:
      "Whether Vox takes cabinet posts, backs the government from outside, or which conditions it wins are unconfirmed. The new government's stance on Ukraine aid, NATO spending and the EU budget, and the investiture outcome, must be checked in official announcements.",
    primarySources: [
      { label: "스페인 정부 (La Moncloa)", url: "https://www.lamoncloa.gob.es/lang/en/Paginas/index.aspx" },
      { label: "스페인 왕실 (Casa Real)", url: "https://www.casareal.es/ES/Paginas/home.aspx" },
      { label: "유럽의회 (European Parliament)", url: "https://www.europarl.europa.eu/" },
    ],
    deepReads: [
      {
        labelKo: "스페인 총선 이후 어떤 일이 벌어지나 (Reuters, 2026-11-29)",
        labelEn: "What happens now after Spain's general election?",
        url: "https://www.reuters.com/3fec1b0a85a0/world/europe/what-happens-now-after-spains-general-election-2026-11-29/",
        source: "Reuters",
      },
      {
        labelKo: "스페인은 언제 새 정부를 갖게 되나 (The Local Spain, 2026-12-10)",
        labelEn: "When will Spain have a new government?",
        url: "https://www.thelocal.es/20261210/when-will-spain-have-a-new-government",
        source: "The Local Spain",
      },
      {
        labelKo: "EU 정상회의, 어려운 문제는 내년으로 (POLITICO, 2026-12-17)",
        labelEn: "EU's summit-lite leaves all the tough stuff for next year",
        url: "https://www.politico.eu/article/eu-summit-tough-stuff-next-year/",
        source: "POLITICO",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "eu-mff-defence-split",
    side: "europe-turmoil",
    tieKo: "EU 27 ↔ 예산·방위",
    tieEn: "EU 27 ↔ budget/defence",
    titleKo: "EU 2028~2034 예산·방위 분열 — 정상회의는 1월로, 우크라이나 450억 유로 차관은 묶였다",
    titleEn: "EU 2028–34 budget and defence split — summit pushed to January, Ukraine's €45 billion loan held in the balance",
    oneLinerKo:
      "EU 정상들이 7년 예산과 우크라이나 지원을 놓고 11월 26일, 12월 16일 연이어 합의를 미뤘습니다. '작은 예산' 7개국과 농업·지역 우선 국가들의 간극, 분담금 할인·방위비·우크라이나 차관이 한데 얽혀 있습니다.",
    oneLinerEn:
      "EU leaders deferred a deal on the seven-year budget and Ukraine financing again on 16 December after the 26 November collapse. Seven small-budget countries, agriculture-first states, rebates, defence and the Ukraine loan are all tangled together.",
    countries: [],
    lat: 50.8436,
    lng: 4.3825,
    placeKo: "브뤼셀(유럽이사회)",
    placeEn: "Brussels (European Council)",
    photoId: "eu-brussels-europa",
    stamp: "DIP-EU6 · EU27",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "EU는 11월 26일 특별정상회의에 이어 12월 16일에도 7년 예산과 우크라이나 2027년 지원금 합의를 미루고 1월 21일로 넘겼습니다. 스페인의 직무대행 정부, 작은 예산과 분담금 할인을 요구하는 독일 주도 7개국, 농업·지역 예산을 지키려는 국가들, 우크라이나 차관을 연계한 독일이 서로 다른 계산을 하고 있습니다.",
      turmoilEn:
        "After the 26 November special summit failed, EU leaders again deferred a deal on the seven-year budget and Ukraine's 2027 financing on 16 December, pushing it to 21 January. Spain's caretaker government, seven small-budget countries led by Germany demanding rebates, states defending farm and regional funds, and Germany linking the budget to the Ukraine loan all have different calculations.",
      policyShiftKo:
        "1월 정상회의에서 예산 규모와 우크라이나 450억 유로 차관이 결정되면 EU의 방위·우크라이나 지원 흐름이 달라질 수 있으나, 아직 합의 전이고 어느 쪽으로 결론 날지는 단정하지 않습니다.",
      policyShiftEn:
        "If the January summit settles the budget size and the €45 billion loan, the flow of EU defence and Ukraine support could change, but no deal exists yet and the outcome cannot be predicted.",
      assetLinkKo:
        "유럽 방산은 EU 방위기금·재무장 규모, 유로/달러는 EU 재정 통합과 정치 불확실성, OAT–Bund 금리차는 큰 순기여국이자 대선을 앞둔 프랑스의 리스크, TTF 가스는 우크라이나 지원·제재와 에너지 가격 흐름과 함께 봅니다.",
      assetLinkEn:
        "Read European defense with the size of EU defence funds and rearmament, EUR/USD with EU fiscal integration and political uncertainty, the OAT–Bund spread with France as a large net contributor heading to an election, and TTF gas with Ukraine support, sanctions and energy prices.",
    },
    keywords: [
      "eu budget",
      "eu 예산",
      "mff",
      "multiannual financial framework",
      "다년도 재정",
      "european council",
      "유럽이사회",
      "costa",
      "코스타",
      "ukraine loan",
      "우크라이나 차관",
      "45 billion",
      "450억",
      "rebates",
      "분담금",
      "1.78 trillion",
    ],
    assets: ["eu-defense", "eurusd", "oat-bund", "ttf", "bonds", "liquidity"],
    confirmedKo:
      "유럽이사회는 12월 16일 정상회의에서 우크라이나·몰도바 가입 협상의 마지막 클러스터 개방을 승인하고 러시아 22차 제재 패키지 합의를 환영했지만, 2028~2034년 다년도 재정(7년 예산)과 우크라이나 2027년 지원금은 2027년 1월 21일로 넘겼습니다. 회의는 1시간이 채 안 됐고, 스페인 직무대행 정부가 협상 권한이 없다며 일정이 밀렸습니다. 코스타 이사회 상임의장의 절충안은 7년간 1조 7,800억 유로 규모입니다. 독일이 이끄는 7개국은 더 작은 예산과 자국 분담금 할인(리베이트)을 요구했고, 다른 국가들은 농업·후진 지역 예산을 지키려 합니다. 우크라이나의 2027년 재정 공백은 약 700억 유로로 추산되며, EU는 900억 유로 지원 차관에 이어 450억 유로 추가 차관을 논의 중입니다. TTF 가스는 12월 18일 MWh당 69.30유로로 11월 26일 87.55유로에서 21%가량 내렸지만, EU 가스 저장고는 56.5%로 5년 평균(76.5%)보다 20%포인트 낮습니다.",
    confirmedEn:
      "At the 16 December summit the European Council approved opening the last accession clusters for Ukraine and Moldova and welcomed agreement on the EU's 22nd sanctions package, but deferred the 2028–34 multiannual budget and Ukraine's 2027 financing to 21 January 2027. The meeting lasted less than an hour; it slipped because Spain's caretaker government said it lacked a mandate to negotiate. European Council President Costa's compromise is €1.78 trillion over seven years. Seven countries led by Germany want a smaller budget and rebates on their contributions, while others defend farm and poorer-region funding. Ukraine's 2027 financing gap is estimated at about €70 billion; the EU is discussing a €45 billion loan on top of the €90 billion programme. TTF gas closed at €69.30/MWh on 18 December, down about 21% from €87.55 on 26 November, while EU storage stood at 56.5%, 20 points below the five-year average of 76.5%.",
    unconfirmedKo:
      "1월 정상회의에서 예산과 450억 유로 차관이 실제로 합의될지, 우크라이나 지원이 2027년에도 끊기지 않을지는 미확인입니다. 프랑스·독일 사이의 방위 조달 기준과 분담금 할인 규모의 최종 문안도 공식 문서로 확인해야 합니다.",
    unconfirmedEn:
      "Whether the January summit actually agrees on the budget and the €45 billion loan, and whether Ukraine financing holds through 2027, are unconfirmed. The final texts on France–Germany defence procurement rules and the size of rebates must be checked in official documents.",
    primarySources: [
      { label: "유럽의회 (European Parliament)", url: "https://www.europarl.europa.eu/" },
      { label: "유럽연합 집행위원회 (European Commission)", url: "https://commission.europa.eu/" },
      { label: "유럽중앙은행 (ECB)", url: "https://www.ecb.europa.eu/" },
    ],
    deepReads: [
      {
        labelKo: "EU 정상회의, 어려운 문제는 내년으로 (POLITICO, 2026-12-17)",
        labelEn: "EU's summit-lite leaves all the tough stuff for next year",
        url: "https://www.politico.eu/article/eu-summit-tough-stuff-next-year/",
        source: "POLITICO",
      },
      {
        labelKo: "EU 예산 연기, 유럽과 우크라이나에 무슨 뜻인가 (DW, 2026-12-11)",
        labelEn: "EU delays budget: What does it mean for Europe and Ukraine?",
        url: "https://www.dw.com/en/eus-delayed-budget-showdown-puts-ukraine-support-in-limbo/a-80202489",
        source: "Deutsche Welle",
      },
      {
        labelKo: "EU 예산 정상회의, 합의 없이 끝나 (eurotopics, 2026-11-30)",
        labelEn: "EU budget summit ends without a deal",
        url: "https://www.eurotopics.net/en/368018/eu-budget-summit-ends-without-a-deal",
        source: "eurotopics",
      },
      {
        labelKo: "독일 2027년 연방예산, 차입 의존 확대 (OSW, 2026-12-01)",
        labelEn: "Germany: next year's federal budget to rely more heavily on borrowing",
        url: "https://www.osw.waw.pl/en/publikacje/analyses/2026-12-01/germany-next-years-federal-budget-to-rely-more-heavily-borrowing",
        source: "OSW Centre for Eastern Studies",
      },
      {
        labelKo: "유럽 가스 브리핑: TTF 69.30유로, EU 저장고 56.5% (GasRadar, 2026-12-18)",
        labelEn: "European gas briefing, 18 Dec 2026: TTF 69.30 EUR/MWh, EU storage 56.5%",
        url: "https://gasradar.io/briefing/daily/2026-12-18/",
        source: "GasRadar",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "eu-nato-defence-2026",
    side: "europe-turmoil",
    tieKo: "유럽 ↔ NATO·미국",
    tieEn: "Europe ↔ NATO/US",
    titleKo: "NATO 방위비 2026 — 유럽이 더 내되, 미국 없이는 못 가는 각자도생",
    titleEn: "NATO burden 2026: Europe pays more, but still cannot go it alone without the US",
    oneLinerKo:
      "12월 2일 NATO 외교장관회의와 NATO-우크라이나 이사회가 열렸고, NATO는 유럽 동맹국과 캐나다가 국방 투자를 늘리고 있다고 강조했습니다. 독일은 2029년까지 GDP의 3.5%, 2027년 국방비를 271억 유로 늘렸습니다.",
    oneLinerEn:
      "NATO foreign ministers and the NATO-Ukraine Council met on 2 December, with NATO stressing that European allies and Canada are stepping up. Germany is targeting 3.5% of GDP by 2029 and raised its 2027 defence budget by €27.1 billion.",
    countries: ["ru"],
    lat: 50.8779,
    lng: 4.4256,
    placeKo: "브뤼셀(NATO 본부)",
    placeEn: "Brussels (NATO HQ)",
    photoId: "west-nato-burden",
    stamp: "DIP-EU7 · NATO",
    baseline: "2026-12",
    europeChain: {
      turmoilKo:
        "유럽 국가들이 국방비를 크게 늘리면서도 미국의 안전보장 없이는 우크라이나와 자체 방어를 유지하기 어렵다는 간극이 드러납니다. NATO는 12월 2일 외교장관회의와 NATO-우크라이나 이사회를 열고 유럽 동맹국과 캐나다의 증액을 강조했습니다.",
      turmoilEn:
        "Europe is raising defence spending sharply yet still cannot sustain Ukraine and its own defence without US security guarantees. NATO held a foreign ministers meeting and a NATO-Ukraine Council on 2 December and stressed that European allies and Canada are stepping up.",
      policyShiftKo:
        "유럽이 미국 의존을 줄이려 독자 방위·조달을 키울 수 있지만, NATO 안보보장과 우크라이나 지원의 지속 여부는 미국 내 정치와 각국 예산·선거에 달려 있어 단정하지 않습니다.",
      policyShiftEn:
        "Europe could build up autonomous defence and procurement to reduce reliance on the US, but whether NATO's security guarantee and Ukraine aid hold depends on US politics and each country's budget and elections, so this is not a prediction.",
      assetLinkKo:
        "유럽 방산은 각국 국방비 증액과 조달 계획, 미 방산은 유럽이 미국산 무기를 계속 사는지와 NATO의 미국 관여, 유로/달러는 유럽 재정 확장과 NATO 분담 논쟁과 함께 봅니다.",
      assetLinkEn:
        "Read European defense with national spending increases and procurement plans, US defense with whether Europe keeps buying American weapons and US engagement in NATO, and EUR/USD with European fiscal expansion and the burden-sharing debate.",
    },
    keywords: [
      "nato",
      "나토",
      "defence spending",
      "defense spending",
      "방위비",
      "국방비",
      "nato-ukraine council",
      "nato secretary general",
      "rutte",
      "뤼터",
      "burden sharing",
      "3.5%",
    ],
    assets: ["eu-defense", "us-defense", "eurusd", "bonds"],
    confirmedKo:
      "NATO는 2026년 12월 2일 외교장관회의와 NATO-우크라이나 이사회를 열었고, 공식 영상에서 유럽 동맹국과 캐나다가 국방 투자를 늘리고 있으며 미국도 함께하고 있다고 밝혔습니다. 11월 17일에는 우크라이나 방위접촉그룹 회의 뒤 공동 기자회견이 있었습니다. 독일 연방의회는 11월 27일 2027년 예산에서 국방비를 전년보다 271억 유로 늘려 2029년까지 GDP의 3.5%를 달성하겠다는 목표를 반영했습니다. 같은 예산의 신규 차입은 2,103억 유로입니다.",
    confirmedEn:
      "NATO held a foreign ministers meeting and a NATO-Ukraine Council on 2 December 2026, and in an official video said European allies and Canada are stepping up defence investment with the United States right there with them. A joint press conference followed the Ukraine Defence Contact Group meeting on 17 November. On 27 November the Bundestag passed Germany's 2027 budget, raising defence spending by €27.1 billion over the previous year and reflecting a target of at least 3.5% of GDP by 2029. New borrowing in that budget reaches €210.3 billion.",
    unconfirmedKo:
      "NATO 방위비 목표(기존 2% 기준 위의 5% 수준 요구)의 구속력과 국가별 이행 시점은 공식 합의문과 각국 예산안으로 확인해야 합니다. 유럽이 미국 없이 어디까지 독자 방위를 할 수 있는지, 회의 공동성명의 구체 문안도 미확인입니다.",
    unconfirmedEn:
      "The binding force of the 5%-level demand above the existing 2% benchmark and each country's timeline must be checked in official communiqués and national budgets. How far Europe could defend itself without the US, and the exact text of the meeting's joint statement, are unconfirmed.",
    primarySources: [
      { label: "NATO", url: "https://www.nato.int/" },
      { label: "독일 연방정부 (Bundesregierung)", url: "https://www.bundesregierung.de/breg-en" },
      { label: "독일 연방의회 (Bundestag)", url: "https://www.bundestag.de/" },
    ],
    deepReads: [
      {
        labelKo: "독일 2027년 연방예산, 차입 의존 확대 (OSW, 2026-12-01)",
        labelEn: "Germany: next year's federal budget to rely more heavily on borrowing",
        url: "https://www.osw.waw.pl/en/publikacje/analyses/2026-12-01/germany-next-years-federal-budget-to-rely-more-heavily-borrowing",
        source: "OSW Centre for Eastern Studies",
      },
      {
        labelKo: "NATO 국방비 지출 (NATO)",
        labelEn: "NATO — Defence expenditures",
        url: "https://www.nato.int/cps/en/natohq/topics_67655.htm",
        source: "NATO",
      },
      {
        labelKo: "독일: 첫 AfD 주총리 (OSW, 2026-12-09)",
        labelEn: "Germany: first AfD state premier",
        url: "https://www.osw.waw.pl/en/publikacje/analyses/2026-12-09/germany-first-afd-state-premier",
        source: "OSW Centre for Eastern Studies",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-cn-us-2026",
    side: "west-channel",
    tieKo: "미 ↔ 중",
    tieEn: "US ↔ CN",
    titleKo: "미중 정상·무역·수출통제 협상 채널",
    titleEn: "US–China summit, trade and export-control channel",
    oneLinerKo:
      "2026년 12월 마이애미 회동에서 트럼프와 시진핑은 칩 협력을 논했지만 희토류와 관세 휴전 연장은 합의되지 않았습니다.",
    oneLinerEn:
      "At their December 2026 dinner in Miami Trump and Xi discussed chip cooperation, but rare earths and extending the tariff truce were left unsettled.",
    countries: ["cn"],
    lat: 25.7617,
    lng: -80.1918,
    placeKo: "마이애미(2026-12 회동)",
    placeEn: "Miami (December 2026 meeting)",
    photoId: "dip-uscn",
    stamp: "DIP-T1 · US↔CN",
    baseline: "2026-12",
    keywords: [
      "us china",
      "미중",
      "trade truce",
      "관세 휴전",
      "trump xi",
      "트럼프 시진핑",
      "export controls",
      "희토류",
      "rare earths",
      "tariff",
    ],
    assets: ["tsmc", "asml", "eurusd", "shipping", "rare-earth", "china-tech", "critical-minerals"],
    confirmedKo:
      "중국 상무부는 2026년 12월 17일 미중이 쿠알라룸푸르 경제·무역 협의의 공동 합의 연장을 계속 추진하겠다고 밝혔습니다. 관세 휴전은 2027년 1월 10일 만료 예정이며 일부 희토류 수출 허가 면제가 포함돼 있습니다. 시진핑 주석의 회동 설명에 따르면 트럼프 대통령은 미국산 칩 수출 확대 의사를 밝혔고 양측은 칩 부문 협력에 합의했지만, 미 측은 칩 수출 정책 변경은 없다고 말했습니다.",
    confirmedEn:
      "China's Commerce Ministry said on 17 December 2026 that the US and China would keep working to extend the joint arrangement from the Kuala Lumpur consultations. The tariff truce expires on 10 January 2027 and includes export-control waivers on certain rare earths. According to Xinhua's readout Trump said the US was willing to export more chips and the two sides agreed to cooperate on chips, while US officials said there was no change to chip export policy.",
    unconfirmedKo:
      "휴전 연장 기간과 희토류 면제 범위, 칩 협력의 구체 품목은 공식 문서로 확인되지 않았습니다. 양측 발표는 서로 다른 부분을 강조합니다.",
    unconfirmedEn:
      "The length of any extension, the scope of rare-earth waivers and the specific chips involved are not confirmed in official texts. Each side's readout stresses different points.",
    primarySources: [
      { label: "CSIS — 중국의 새 경제 보복 (2026-12-16)", url: "https://www.csis.org/analysis/chinas-new-approach-economic-retaliation" },
      { label: "USCC — 중국의 제재·수출통제 회피 (2025-11)", url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "트럼프, 시진핑에 칩 수출 확대 시사 (CNBC, 2026-12-16)",
        labelEn: "Trump tells Xi US is willing to export more chips to China",
        url: "https://www.cnbc.com/2026/12/16/us-export-more-chips-china.html",
        source: "CNBC",
      },
      {
        labelKo: "미중, 관세 휴전 연장 논의 (NBC·로이터, 2026-12-17)",
        labelEn: "U.S. and China working to extend trade truce",
        url: "https://www.nbcnews.com/world/china/us-china-working-extend-trade-truce-beijing-says-rcna615116",
        source: "NBC News · Reuters",
      },
      {
        labelKo: "베이징, 미중 관세 휴전 연장 확인 (SCMP, 2026-12-17)",
        labelEn: "Beijing says US, China to extend trade truce",
        url: "https://www.scmp.com/economy/global-economy/article/3378449/beijing-confirms-further-extension-us-china-trade-truce",
        source: "SCMP",
      },
      {
        labelKo: "트럼프-시진핑 G20 회동 (RFE/RL, 2026-12-17)",
        labelEn: "Trump-Xi G20 Meeting Projects Harmony, Skirts Tough Issues",
        url: "https://www.rferl.org/a/trump-xi-china-us-relations-dinner/33922600.html",
        source: "RFE/RL",
      },
    ],
    issueId: "taiwan-strait",
  },
  {
    id: "dip-ru-us-2026",
    side: "west-channel",
    tieKo: "미 ↔ 러",
    tieEn: "US ↔ RU",
    titleKo: "미러 종전·휴전·유럽 안보 협상 채널",
    titleEn: "US–Russia ceasefire and European security talks",
    oneLinerKo:
      "유럽 동맹국들이 2026년 12월 종전 협상 틀에 합의했지만 러시아는 협상 날짜를 잡지 않고 있습니다. 우크라이나는 새해 뒤 아부다비 재개를 제안했습니다.",
    oneLinerEn:
      "European allies agreed a peace framework in December 2026 but Russia has not agreed a date; Ukraine proposed resuming talks in Abu Dhabi after the New Year.",
    countries: ["ru"],
    lat: 38.9072,
    lng: -77.0369,
    placeKo: "워싱턴·아부다비",
    placeEn: "Washington / Abu Dhabi",
    photoId: "dip-usru-alaska",
    stamp: "DIP-T2 · US↔RU",
    baseline: "2026-12",
    keywords: [
      "ukraine peace",
      "종전",
      "휴전",
      "앵커리지",
      "abu dhabi",
      "아부다비",
      "위트코프",
      "쿠슈너",
      "witkoff",
      "kushner",
      "ceasefire",
    ],
    assets: ["oil", "gas", "eurusd", "gold"],
    confirmedKo:
      "폴리티코는 2026년 12월 6일 우크라이나의 유럽 동맹국들이 위트코프·쿠슈너 미 특사와 만나 종전 협상 틀에 합의했고, 합의 이행에 따라 대러 제재를 단계적으로 푸는 방안이 포함됐다고 보도했습니다. 2026년 11월 10~11일 아부다비 회담에서는 1,002명 규모 포로 교환이 합의돼 12월 중 이뤄졌고, 양국은 크리스마스·정교회 성탄 기간 휴전에 합의했습니다. 젤렌스키 대통령은 12월 18일 새해 뒤 아부다비에서 새 회담이 열릴 수 있다고 말했습니다.",
    confirmedEn:
      "Politico reported on 6 December 2026 that Ukraine's European allies agreed with US envoys Witkoff and Kushner on a framework for peace talks, including a potential route to easing sanctions if Russia complies. At Abu Dhabi talks on 10–11 November a swap of 1,002 prisoners per side was agreed and carried out in December, and both sides backed Christmas and Orthodox Christmas ceasefires. On 18 December Zelensky said a new round could be held in Abu Dhabi after the New Year.",
    unconfirmedKo:
      "러시아가 협상 날짜에 동의하지 않았고, 영토·안보보장·제재 완화 순서는 합의되지 않았습니다. 휴전이 지켜질지는 미확인입니다.",
    unconfirmedEn:
      "Russia has not agreed a date, and territory, security guarantees and the sequencing of sanctions relief are unsettled. Whether the ceasefires hold is unconfirmed.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "미 국무부", url: "https://www.state.gov/" },
      { label: "CSIS — 러시아 제재 법제화 (2026-08-10)", url: "https://www.csis.org/analysis/what-happens-if-congress-codifies-russia-sanctions" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "우크라이나 평화 협상·제재 완화 틀 (POLITICO, 2026-12-06)",
        labelEn: "Ukraine peace talks plan includes path to ease sanctions on Russia",
        url: "https://www.politico.eu/article/europe-ukraine-peace-talks-russia-sanctions-framework/",
        source: "POLITICO",
      },
      {
        labelKo: "미 국무부, 유럽 안보 틀과 평화 협상 추진 (VOA, 2026-12-18)",
        labelEn: "US pushing ahead on European security framework, Russia-Ukraine peace talks",
        url: "https://www.voanews.com/a/state-dept-to-voa-us-pushing-ahead-on-european-security-framework-russia-ukraine-peace-talks-after-g20-differences-on-ending-war/8237508.html",
        source: "VOA",
      },
      {
        labelKo: "모스크바에서 본 우크라이나 평화 과정 (2026-12)",
        labelEn: "The Ukraine peace process, seen from Moscow",
        url: "https://mondediplo.com/2026/12/04ukraine",
        source: "Le Monde diplomatique",
      },
      {
        labelKo: "젤렌스키, 새해 뒤 아부다비 회담 가능성 (AA, 2026-12-18)",
        labelEn: "Zelenskyy says new round of Ukraine peace talks in Abu Dhabi possible after New Year",
        url: "https://www.aa.com.tr/en/russia-ukraine-war/zelenskyy-says-new-round-of-ukraine-peace-talks-in-abu-dhabi-possible-after-new-year/4164141",
        source: "Anadolu Agency",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "dip-ir-iaea-2026",
    side: "west-channel",
    tieKo: "이란 ↔ IAEA·미",
    tieEn: "IR ↔ IAEA/US",
    titleKo: "이란 핵·IAEA 사찰 재개 협상 채널",
    titleEn: "Iran nuclear and IAEA inspections channel",
    oneLinerKo:
      "IAEA는 이란 핵시설 사찰이 거의 끊긴 상태를 이사회에 보고했고, 이란과 미국은 카타르 중재로 간접 메시지를 주고받고 있습니다.",
    oneLinerEn:
      "The IAEA reported to its board that inspections in Iran have nearly stopped, while Tehran and Washington exchange messages through Qatari mediation.",
    countries: ["ir"],
    lat: 48.2082,
    lng: 16.3738,
    placeKo: "비엔나·테헤란",
    placeEn: "Vienna / Tehran",
    photoId: "dip-iran-talks",
    stamp: "DIP-T3 · IR↔IAEA",
    baseline: "2026-12",
    keywords: [
      "iaea",
      "사찰",
      "inspections",
      "nuclear talks",
      "핵 협상",
      "grossi",
      "그로시",
      "pezeshkian",
      "araghchi",
      "아라그치",
      "qatar",
      "카타르",
    ],
    assets: ["oil", "gold", "defense", "uranium", "nuclear-power"],
    confirmedKo:
      "IAEA 2026년 6월 보고서는 이란이 2025년 6월 이후 우라늄 재고와 시설 상태를 제대로 신고하지 않았고 부셰르 외 시설 사찰이 이뤄지지 못했다고 적었습니다. 2026년 10월 IAEA 이사회는 이란의 불이행을 안보리에 보고하기로 의결했습니다. 이란 외무장관 아라그치는 2026년 11월 3일 카타르 중재로 호르무즈 재개방 제안과 핵 문제를 논의 중이며 미국과 뉴욕에서 간접 회담을 했다고 밝혔습니다.",
    confirmedEn:
      "The IAEA's June 2026 report said Iran had not properly declared its uranium stockpile or facility status since June 2025 and inspections had not occurred outside Bushehr. In October 2026 the IAEA board decided to report Iran's non-compliance to the Security Council. Foreign Minister Araghchi said on 3 November 2026 that Qatar was mediating a Hormuz reopening proposal and nuclear issues, and that Iran had held indirect talks with US envoys in New York.",
    unconfirmedKo:
      "직접 회담 성사 여부와 사찰 재개 조건은 확인되지 않았습니다. 이란은 협상을 호르무즈 문제와 핵 문제로 분리해 다룬다고 밝혔습니다.",
    unconfirmedEn:
      "Whether direct talks will happen and the terms for resuming inspections are unconfirmed. Iran says it treats Hormuz negotiations separately from the nuclear file.",
    primarySources: [
      { label: "IAEA 이란 사찰 보고서 (GOV/2026/33)", url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "IAEA 이란 사찰·검증 보고서 (GOV/2026/33)",
        labelEn: "IAEA safeguards report on Iran (GOV/2026/33)",
        url: "https://www.iaea.org/sites/default/files/gov2026-33.pdf",
        source: "IAEA",
      },
      {
        labelKo: "IAEA 이란 보고서 분석 (ISIS, 2026-06-09)",
        labelEn: "Analysis of IAEA Iran Verification and Monitoring Reports — June 2026",
        url: "https://isis-online.org/uploads/isis-reports/documents/Analysis-of-June-2026-IAEA-Iran-Reports_Final.pdf",
        source: "ISIS",
      },
      {
        labelKo: "IAEA, 이란을 안보리에 보고 (Arms Control Association, 2026-10)",
        labelEn: "IAEA Reports Iran to UN Security Council",
        url: "https://www.armscontrol.org/act/2026-10/news/iaea-reports-iran-un-security-council",
        source: "Arms Control Association",
      },
      {
        labelKo: "이란 외무장관, 호르무즈·핵 협상 언급 (AA, 2026-11-03)",
        labelEn: "Iran says talks with Saudi Arabia continue",
        url: "https://www.aa.com.tr/en/middle-east/iran-says-talks-with-saudi-arabia-continue-seeks-regional-security-free-of-foreign-military-presence-/4109580",
        source: "Anadolu Agency",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "dip-ir-saudi-2026",
    side: "west-channel",
    tieKo: "이 ↔ 사우디",
    tieEn: "IR ↔ SA",
    titleKo: "이란-사우디 대화·지역 안보 구상",
    titleEn: "Iran–Saudi dialogue and regional security plans",
    oneLinerKo:
      "2026년 12월 도하 포럼에서 양국 외무장관이 만났고, 이란은 역외 군사 주둔 없는 지역 안보 구상을 내놨습니다. 사우디는 행동을 요구합니다.",
    oneLinerEn:
      "The two foreign ministers met at the Doha Forum in December 2026; Iran proposed regional security without foreign bases, and Saudi Arabia asks for action not words.",
    countries: ["ir"],
    lat: 24.7136,
    lng: 46.6753,
    placeKo: "리야드·도하",
    placeEn: "Riyadh / Doha",
    photoId: "dip-iran-saudi-china",
    stamp: "DIP-T4 · IR↔SA",
    baseline: "2026-12",
    keywords: [
      "iran saudi",
      "이란 사우디",
      "doha forum",
      "도하 포럼",
      "regional security",
      "지역 안보",
      "arabia",
      "사우디",
    ],
    assets: ["oil", "shipping", "gold"],
    confirmedKo:
      "사우디와 이란 외무장관은 2026년 12월 5일 도하 포럼 계기에 양자 관계와 지역 안보, 긴장 완화를 논의했습니다. 사우디 외무장관 보좌관 만알 라드완은 이란이 행동으로 위협이 아니라는 점을 보여야 파트너가 될 수 있다고 말했고, 이란 외무차관 사이드 하티브자데는 후티가 누구의 꼭두각시도 아니라고 맞섰습니다. 이란 외무장관 아라그치는 11월 3일 사우디와의 대화가 계속되고 있으며 역외 군사 주둔 없는 새 지역 안보 구상을 원한다고 밝혔습니다.",
    confirmedEn:
      "The Saudi and Iranian foreign ministers discussed bilateral ties, regional security and de-escalation on the sidelines of the Doha Forum on 5 December 2026. Saudi foreign minister's adviser Manal Radwan said Iran must show through action that it is not a source of threat to become a partner; Iranian deputy foreign minister Saeed Khatibzadeh said the Houthis are nobody's puppet. On 3 November Araghchi said dialogue with Saudi Arabia continues and Tehran seeks new regional security arrangements free of foreign military presence.",
    unconfirmedKo:
      "새 지역 안보 구상의 구체적 문서나 합의는 공개되지 않았습니다. 후티 공격과 양국 간 신뢰 회복 여부는 미확인입니다.",
    unconfirmedEn:
      "No concrete document or agreement on a new regional security framework has been published. Houthi attacks and whether trust is restored between the two capitals remain unconfirmed.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CFR — 이란 지도부 전환 보고서 (2026-02-24)", url: "https://www.cfr.org/reports/leadership-transition-in-iran" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "사우디, 이란에 파트너십 요구 (Middle East Eye, 2026-12-06)",
        labelEn: "Saudi Arabia seeks partnership with Iran but demands action",
        url: "https://www.middleeasteye.net/news/saudi-arabia-seeks-partnership-iran-demands-action-and-not-just-words",
        source: "Middle East Eye",
      },
      {
        labelKo: "이란, 사우디와 대화 계속 (AA, 2026-11-03)",
        labelEn: "Iran says talks with Saudi Arabia continue",
        url: "https://www.aa.com.tr/en/middle-east/iran-says-talks-with-saudi-arabia-continue-seeks-regional-security-free-of-foreign-military-presence-/4109580",
        source: "Anadolu Agency",
      },
      {
        labelKo: "이란-사우디 대화와 예멘 전투 격화 (Dawn, 2026-11-03)",
        labelEn: "Iran's foreign minister says talks with Saudi Arabia are ongoing",
        url: "https://www.dawn.com/news/2041817",
        source: "Dawn",
      },
    ],
    issueId: "iran-hormuz",
  },
  {
    id: "dip-kr-kp-2026",
    side: "west-channel",
    tieKo: "남 ↔ 북",
    tieEn: "KR ↔ KP",
    titleKo: "남북 대화·군사 긴장 완화 변수",
    titleEn: "Inter-Korean dialogue and military tension variable",
    oneLinerKo:
      "이재명 정부가 평화 공존과 군사 회담을 계속 제안하는 가운데 북한은 대화 요구를 거부하고 국경 긴장을 유지합니다.",
    oneLinerEn:
      "The Lee government keeps proposing peaceful coexistence and military talks while Pyongyang rejects dialogue and keeps border tensions up.",
    countries: ["kp"],
    lat: 37.956,
    lng: 126.677,
    placeKo: "판문점·서울",
    placeEn: "Panmunjom / Seoul",
    photoId: "dip-usnk-summit",
    stamp: "DIP-T5 · KR↔KP",
    baseline: "2026-12",
    keywords: [
      "inter-korean",
      "남북",
      "판문점",
      "military talks",
      "군사 회담",
      "이재명",
      "lee jae-myung",
      "mdl",
      "남북 대화",
      "통일부",
    ],
    assets: ["krwusd", "defense"],
    confirmedKo:
      "이재명 대통령은 2026년 7월 평화통일자 advisory회의에서 남북이 서로의 체제와 주권을 존중하는 평화 공존을 추진하겠다고 밝혔습니다. 38 North는 통일부가 2025년 5월 백서에서 남북 관계를 '평화적 두 국가 관계'로 규정하고 8월 대통령 보고에서 북한의 불신 완화와 평화 우선을 목표로 세웠다고 정리했습니다. 북한은 남한을 '주적'으로 부르며 대화 제안을 거부해 왔습니다.",
    confirmedEn:
      "President Lee Jae Myung said at the Peaceful Unification Advisory Council in July 2026 that his government would pursue peaceful coexistence with mutual respect for each other's systems and sovereignty. 38 North notes the Unification Ministry's May white paper defined the relationship as a peaceful two-state relationship, and its August report to the President set easing North Korean distrust and peace first as aims. North Korea calls the South its main enemy and has rejected dialogue offers.",
    unconfirmedKo:
      "실제 회담 재개 시점과 의제는 양측 발표 전까지 미확인입니다. 남북 군사합의 복원 여부는 보도·정황 단계입니다.",
    unconfirmedEn:
      "Timing and agenda for renewed talks stay unconfirmed until both sides announce them. Restoring inter-Korean military accords remains at the reporting stage.",
    primarySources: [
      { label: "38 North — 평화 우선 (2026-09-18)", url: "https://www.38north.org/2026/09/peace-first-seouls-two-state-answer-to-a-changed-peninsula/" },
      { label: "38 North — 2026년 미북 외교의 창 (2026-02-12)", url: "https://www.38north.org/2026/02/the-2026-window-can-the-ember-of-us-north-korea-diplomacy-still-catch-fire/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "평화 우선 — 서울의 두 국가 해법 (38 North, 2026-09-18)",
        labelEn: "Peace First: Seoul's Two-State Answer to a Changed Peninsula",
        url: "https://www.38north.org/2026/09/peace-first-seouls-two-state-answer-to-a-changed-peninsula/",
        source: "38 North",
      },
      {
        labelKo: "이재명 END 전략 (38 North, 2025-12-09)",
        labelEn: "Lee Jae Myung's END Strategy: Path to Progress or Dead End?",
        url: "https://www.38north.org/2025/12/lee-jae-myungs-end-strategy-path-to-progress-or-dead-end/",
        source: "38 North",
      },
    ],
    issueId: "dprk-nuclear",
  },
  {
    id: "dip-eu-ru-2026",
    side: "west-channel",
    tieKo: "유럽 ↔ 러시아",
    tieEn: "EU ↔ RU",
    titleKo: "유럽-러시아 대화 복원·제재 완화 논의",
    titleEn: "Europe–Russia dialogue and sanctions relief debate",
    oneLinerKo:
      "유럽은 종전 협상에서 제재를 단계적으로 푸는 '스냅백' 장치를 준비하면서도 러시아의 협상 지연에 불만을 키우고 있습니다.",
    oneLinerEn:
      "Europe is drafting a sanctions snapback while growing frustrated with Russia's delay in agreeing to talks.",
    countries: ["ru"],
    lat: 50.8434,
    lng: 4.3823,
    placeKo: "브뤼셀·베를린",
    placeEn: "Brussels / Berlin",
    photoId: "dip-lepen",
    stamp: "DIP-T6 · EU↔RU",
    baseline: "2026-12",
    keywords: [
      "eu russia",
      "유럽 러시아",
      "제재 완화",
      "sanctions relief",
      "snapback",
      "스냅백",
      "merz",
      "메르츠",
      "coalition of the willing",
    ],
    assets: ["gas", "eurusd", "ttf", "eu-defense"],
    confirmedKo:
      "폴리티코는 2026년 12월 6일 브뤼셀이 합의 위반 시 제재를 즉시 되돌리는 장치를 포함해 러시아와의 종전 협상에서 제재를 단계적으로 푸는 체계를 준비 중이라고 보도했습니다. EU는 전쟁이 끝날 때까지 제재를 유지하자는 입장인 반면 미국은 이미 러시아 에너지 관련 제재를 일부 완화했습니다. 독일 메르츠 총리는 11월 19일 베를린 회의에서 제재의 점진적 해제 가능성을 언급했습니다.",
    confirmedEn:
      "Politico reported on 6 December 2026 that Brussels is drafting a regime to lift sanctions gradually in exchange for compliance with a peace deal, including a snapback to reimpose them immediately after violations. The EU wants sanctions kept until the war ends while the US has already eased some sanctions on Russian energy. German Chancellor Merz hinted at a gradual lifting of sanctions at a Berlin meeting on 19 November.",
    unconfirmedKo:
      "제재 완화의 조건과 시점은 유럽·미국 간에도 합의되지 않았습니다. 러시아가 협상에 응할지는 미확인입니다.",
    unconfirmedEn:
      "The terms and timing of sanctions relief are not agreed even among Europe and the US. Whether Russia agrees to talks is unconfirmed.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS — 러시아 제재 법제화 (2026-08-10)", url: "https://www.csis.org/analysis/what-happens-if-congress-codifies-russia-sanctions" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "우크라이나 평화 협상·제재 완화 틀 (POLITICO, 2026-12-06)",
        labelEn: "Ukraine peace talks plan includes path to ease sanctions on Russia",
        url: "https://www.politico.eu/article/europe-ukraine-peace-talks-russia-sanctions-framework/",
        source: "POLITICO",
      },
      {
        labelKo: "미 국무부, 유럽 안보 틀 추진 (VOA, 2026-12-18)",
        labelEn: "US pushing ahead on European security framework",
        url: "https://www.voanews.com/a/state-dept-to-voa-us-pushing-ahead-on-european-security-framework-russia-ukraine-peace-talks-after-g20-differences-on-ending-war/8237508.html",
        source: "VOA",
      },
      {
        labelKo: "모스크바에서 본 우크라이나 평화 과정 (2026-12)",
        labelEn: "The Ukraine peace process, seen from Moscow",
        url: "https://mondediplo.com/2026/12/04ukraine",
        source: "Le Monde diplomatique",
      },
    ],
    issueId: "russia-ukraine",
  },
  {
    id: "dip-arms-kp-ru",
    side: "cooperate",
    tieKo: "북 ↔ 러",
    tieEn: "KP ↔ RU",
    titleKo: "북러 병력·탄약·미사일 ↔ 방공·기술 거래",
    titleEn: "DPRK–Russia: troops, munitions and missiles for air defence and technology",
    oneLinerKo:
      "북한의 포탄·KN-23/24 미사일·파병 병력과 러시아의 방공·전자전·미사일 데이터·외화 반대급부가 맞바꿔지는 거래입니다.",
    oneLinerEn:
      "North Korean shells, KN-23/24 missiles and troops are traded for Russian air defence, electronic warfare, missile data and foreign currency.",
    countries: ["kp", "ru"],
    lat: 42.4308,
    lng: 130.6434,
    placeKo: "라진↔하산·쿠르스크",
    placeEn: "Rajin↔Khasan / Kursk",
    photoId: "dip-kp-ru",
    stamp: "ARMS-01 · KP↔RU",
    baseline: "2026-12",
    keywords: [
      "north korea russia",
      "북러",
      "kn-23",
      "kn-24",
      "포탄",
      "troops",
      "파병",
      "pantsir",
      "판치르",
      "munitions",
      "무기 거래",
      "기술 이전",
    ],
    assets: ["defense", "krwusd", "gold"],
    confirmedKo:
      "ODNI 2026 연례위협평가는 북한이 우크라이나전에서 러시아에 탄약·군사장비·탄도미사일을 제공하고 2024년 1만 1,000명 넘는 병력을 보냈다고 평가했습니다. 우리 국방정보본부는 2026년 2월까지 컨테이너 약 3만 3,000개, 152mm 포탄 환산 1,500만 발 이상으로 추산했습니다. 다자 제재감시팀 보고서와 38 North는 러시아가 대가로 판치르 계열 방공체계·전자전 장비·탄도미사일 데이터를 넘겼다고 정리했습니다.",
    confirmedEn:
      "The ODNI 2026 threat assessment said North Korea provided Russia with artillery munitions, military equipment and ballistic missiles and deployed more than 11,000 troops in 2024. South Korea's DIA estimated about 33,000 containers, over 15 million 152 mm shells equivalent, by February 2026. The MSMT report and 38 North record Russian transfers of Pantsir-class air defence, electronic-warfare equipment and ballistic-missile data in return.",
    unconfirmedKo:
      "기술 이전의 실제 범위와 핵추진잠수함·정찰위성 부품 제공 여부는 양국 공식 발표가 없으면 미확인입니다. 병력 추가 파병 규모도 추정입니다.",
    unconfirmedEn:
      "The real scope of technology transfers and whether SSBN or reconnaissance-satellite parts were provided stay unconfirmed without official statements. Further troop deployment numbers are estimates.",
    primarySources: [
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "38 North — 모스크바와 끝까지? (2026-08-25)", url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/" },
      { label: "UN 안보리 1718 제재위원회", url: "https://www.un.org/securitycouncil/sanctions/1718" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "모스크바와 끝까지? (38 North, 2026-08-25)",
        labelEn: "All the Way With Moscow? Pyongyang's Strategic Calculations",
        url: "https://www.38north.org/2026/08/all-the-way-with-moscow-pyongyangs-strategic-calculations-in-support-of-russias-war/",
        source: "38 North",
      },
      {
        labelKo: "북한 확장 핵단지 속 러시아 연결고리 (38 North, 2026-05-13)",
        labelEn: "Tracing Russian Linkages in North Korea's Expanding Nuclear Complex",
        url: "https://www.38north.org/2026/05/tracing-russian-linkages-in-north-koreas-expanding-nuclear-complex/",
        source: "38 North",
      },
      {
        labelKo: "북한, 6개월간 포탄 5천 컨테이너 추가 (NK News, 2026-03-02)",
        labelEn: "North Korea has sent 5K containers of munitions to Russia",
        url: "https://www.nknews.org/2026/03/north-korea-has-sent-5k-containers-of-munitions-to-russia-since-august-seoul/",
        source: "NK News",
      },
      {
        labelKo: "러시아 군사 거래로 최대 144억 달러 (NK News, 2026-03-17)",
        labelEn: "North Korea has earned up to $14.4B from military deals with Russia",
        url: "https://www.nknews.org/2026/03/north-korea-likely-earned-14-4b-from-military-deals-with-russia-report/",
        source: "NK News",
      },
      {
        labelKo: "우크라이나가 김정은 미사일 시험장 (RUSI, 2024-06-19)",
        labelEn: "How Ukraine is being used as a test bed for Kim Jong-un's pet project",
        url: "https://www.rusi.org/news-and-comment/in-the-news/how-ukraine-being-used-test-bed-kim-jong-uns-pet-project",
        source: "RUSI",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-arms-ir-ru",
    side: "cooperate",
    tieKo: "이 ↔ 러",
    tieEn: "IR ↔ RU",
    titleKo: "이란 샤헤드·미사일 ↔ 러시아 방공·전투기·우주 협력",
    titleEn: "Iran's Shahed drones and missiles for Russian air defence, jets and space ties",
    oneLinerKo:
      "이란 샤헤드(Geran-2) 드론과 생산라인이 러시아 옐라부가로 건너가고, 대가로 Su-35·S-400 방공·우주 발사 협력이 거론됩니다.",
    oneLinerEn:
      "Iranian Shahed (Geran-2) drones and production lines went to Yelabuga in Russia, with Su-35 jets, S-400 air defence and space-launch cooperation discussed in return.",
    countries: ["ir", "ru"],
    lat: 55.7558,
    lng: 37.6173,
    placeKo: "옐라부가·모스크바",
    placeEn: "Yelabuga / Moscow",
    photoId: "dip-iran-talks",
    stamp: "ARMS-02 · IR↔RU",
    baseline: "2026-12",
    keywords: [
      "shahed",
      "샤헤드",
      "geran",
      "게란",
      "yelabuga",
      "옐라부가",
      "su-35",
      "s-400",
      "drone production",
      "드론 생산",
      "shahed-136",
      "iran russia",
      "이러",
    ],
    assets: ["oil", "defense", "shipping", "drone"],
    confirmedKo:
      "CSIS 비욘드패럴렐은 2026년 3월 보고서에서 옐라부가 공장이 이란 설계 게란-1·게란-2 드론을 월 5,500기 넘게 생산한다고 추정했습니다. 2023년 이란은 샤헤드-136 600기와 부품·생산 기술을 넘기는 17억 5,000만 달러 계약을 맺었고, 러시아는 2025년 8월까지 조립의 약 90%를 국산화했다는 분석이 나왔습니다. 대가로 러시아는 이란에 S-400 방공체계와 Su-35 전투기, 원자력·우주 협력을 제공하기로 한 것으로 보도됐습니다.",
    confirmedEn:
      "CSIS Beyond Parallel estimated in March 2026 that the Yelabuga plant produces more than 5,500 Iranian-designed Geran-1 and Geran-2 drones per month. Under a 2023 $1.75bn contract Iran provided 600 Shahed-136 drones plus components and production technology, and analysts said Russia had indigenised about 90% of assembly by August 2025. In return Russia was reported to provide S-400 air defence, Su-35 fighters and nuclear and space cooperation.",
    unconfirmedKo:
      "Su-35와 S-400의 실제 인도 수량과 시점은 이란·러시아 공식 발표가 제한적이어서 미확인입니다. 샤헤드 생산라인의 이란 직접 관여 정도도 추정입니다.",
    unconfirmedEn:
      "Actual Su-35 and S-400 delivery numbers and dates stay unconfirmed because official statements from Iran and Russia are limited. The degree of direct Iranian involvement in the Shahed production line is also estimated.",
    primarySources: [
      { label: "CSIS — 옐라부가 드론 공장과 노동력 (2026-10-14)", url: "https://www.csis.org/analysis/human-rights-abuses-drone-production-yelabuga" },
      { label: "CSIS 비욘드패럴렐 — 옐라부가 UAV 공장 (2026-03-09)", url: "https://beyondparallel.csis.org/wp-content/uploads/2026/03/Yelabuga-SEZ_Published_v1.pdf" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "옐라부가 UAV 공장 자세히 보기 (CSIS Beyond Parallel, 2026-03-09)",
        labelEn: "A Closer Look at the Yelabuga UAV Factory",
        url: "https://beyondparallel.csis.org/wp-content/uploads/2026/03/Yelabuga-SEZ_Published_v1.pdf",
        source: "CSIS Beyond Parallel",
      },
      {
        labelKo: "옐라부가 드론 생산과 인권 침해 (CSIS, 2026-10-14)",
        labelEn: "Human Rights Abuses in Drone Production at Yelabuga",
        url: "https://www.csis.org/analysis/human-rights-abuses-drone-production-yelabuga",
        source: "CSIS",
      },
      {
        labelKo: "이란 군사력 재건 막기 (CSIS, 2026-06-23)",
        labelEn: "Preventing Iran's military reconstitution",
        url: "https://www.csis.org/analysis/preventing-irans-military-reconstitution",
        source: "CSIS",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-arms-cn-dual",
    side: "cooperate",
    tieKo: "중 ↔ 러·이·북",
    tieEn: "CN ↔ RU/IR/KP",
    titleKo: "중국 이중용도 공급망·공작기계·드론 부품",
    titleEn: "Chinese dual-use supply chain: machine tools, microelectronics and drone parts",
    oneLinerKo:
      "중국이 직접 살상무기 공급 선을 그으면서도 공작기계·마이크로일렉트로닉스·광학·질화면·드론 부품 같은 이중용도 품목과 원유 결제·세탁 통로를 제공합니다.",
    oneLinerEn:
      "While drawing a line at lethal weapons, China supplies dual-use machine tools, microelectronics, optics, gallium nitride and drone parts, plus oil payment and laundering channels.",
    countries: ["cn", "ru"],
    lat: 39.9042,
    lng: 116.4074,
    placeKo: "중국·홍콩",
    placeEn: "China / Hong Kong",
    photoId: "dip-xi-putin",
    stamp: "ARMS-03 · CN DUAL-USE",
    baseline: "2026-12",
    keywords: [
      "dual use",
      "이중용도",
      "machine tools",
      "공작기계",
      "microelectronics",
      "마이크로일렉트로닉스",
      "drone parts",
      "부품",
      "fiber optic",
      "광섬유",
      "fpv",
      "질화면",
      "gallium nitride",
      "중러",
    ],
    assets: ["tsmc", "asml", "shipping", "defense", "drone", "rare-earth", "china-tech", "critical-minerals"],
    confirmedKo:
      "ODNI 2026 평가는 중국의 러시아 이중용도 제품·기술 수출이 러시아 방산 생산을 유지시키고 있다고 적었습니다. USCC는 2025년 11월 보고서에서 중국이 직·간접 이중용도 판매와 환적을 허용하며 제재·수출통제 회피의 핵심 통로라고 평가했습니다. CSIS 비욘드패럴렐은 중국이 옐라부가 드론 공장에 이중용도 부품, 공작기계, 산업 공급망을 지원했다고 보고, 우크라이나 정보기관은 러시아 드론 핵심 전자부품의 약 80%가 중국산이라고 밝혔습니다.",
    confirmedEn:
      "The ODNI 2026 assessment said China's exports of dual-use goods and technology to Russia sustain Moscow's defence production. In a November 2025 report USCC assessed that China allows direct dual-use sales and transshipment, making it a decisive enabler of sanctions and export-control evasion. CSIS Beyond Parallel reported Chinese dual-use components, machine tools and industrial supply chains at the Yelabuga drone plant, and Ukrainian intelligence said about 80% of critical electronic components in Russian drones are Chinese.",
    unconfirmedKo:
      "중국 정부는 살상무기 직접 공급을 부인하고 민간 무역이라고 주장합니다. 개별 기업·품목의 위반 여부는 제재 명단과 법원 기록으로 확인해야 합니다.",
    unconfirmedEn:
      "Beijing denies supplying lethal weapons directly and calls the trade commercial. Whether specific firms or items violated controls must be checked in designations and court records.",
    primarySources: [
      { label: "USCC — 중국의 제재·수출통제 회피 조장 (2025-11)", url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf" },
      { label: "CSIS — 제재 속 러시아의 중국 의존 (2026-10-09)", url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "USCC — 중국의 제재·수출통제 회피 (2025-11)",
        labelEn: "China's Facilitation of Sanctions and Export Control Evasion",
        url: "https://www.uscc.gov/sites/default/files/2025-11/Chinas_Facilitation_of_Sanctions_and_Export_Control_Evasion.pdf",
        source: "USCC",
      },
      {
        labelKo: "제재 속 러시아의 중국 의존 (CSIS, 2026-10-09)",
        labelEn: "Russia's Turn to China Under Sanctions",
        url: "https://www.csis.org/analysis/russias-turn-china-under-sanctions",
        source: "CSIS",
      },
      {
        labelKo: "옐라부가 UAV 공장 (CSIS Beyond Parallel, 2026-03-09)",
        labelEn: "A Closer Look at the Yelabuga UAV Factory",
        url: "https://beyondparallel.csis.org/wp-content/uploads/2026/03/Yelabuga-SEZ_Published_v1.pdf",
        source: "CSIS Beyond Parallel",
      },
    ],
    issueId: "crink-bloc",
  },
  {
    id: "dip-arms-prolif",
    side: "cooperate",
    tieKo: "CRINK 확산 고리",
    tieEn: "CRINK proliferation loop",
    titleKo: "무기·군사기술 확산과 러-우 전장 역전파",
    titleEn: "Weapons and military technology proliferation, and the Ukraine battlefield feedback loop",
    oneLinerKo:
      "러-우전이 CRINK 통합 방산·실전 시험장으로 작동합니다. KN-23·샤헤드·중국 부품·광섬유 FPV·전자전 교리가 전선에서 검증돼 대만해협·한반도·홍해로 되돌아갑니다.",
    oneLinerEn:
      "The war in Ukraine is an integrated CRINK arms production and combat testbed: KN-23, Shahed, Chinese parts and fibre-optic FPV and electronic-warfare doctrine are proven there and flow back to Taiwan, Korea and the Red Sea.",
    countries: ["kp", "ru", "ir", "cn"],
    lat: 48.0,
    lng: 37.8,
    placeKo: "우크라이나 전선→대만·한반도·홍해",
    placeEn: "Ukraine front → Taiwan / Korea / Red Sea",
    photoId: "dip-xi-putin",
    stamp: "ARMS-04 · PROLIFERATION",
    baseline: "2026-12",
    keywords: [
      "proliferation",
      "확산",
      "testbed",
      "시험장",
      "reverse",
      "역전파",
      "drone doctrine",
      "드론 교리",
      "electronic warfare",
      "전자전",
      "usv",
      "무인수상정",
      "fpv",
      "광섬유",
    ],
    assets: ["defense", "oil", "shipping", "gold", "drone", "uranium", "nuclear-power", "shipbuilding"],
    confirmedKo:
      "CSIS 비욘드패럴렐은 이란·북한이 우크라이나전에서 자국 드론·미사일의 실전 데이터를 얻고 있고, 중국 부품·공작기계, 북한 인력이 옐라부가 생산 확대를 뒷받침한다고 정리했습니다. RUSI는 우크라이나가 북한 KN-23의 실전 시험장 역할을 했다고 보도했고, CSIS는 우크라이나 겨울 전력망 타격과 드론·전자전 교리가 다른 전장에 적용될 수 있다고 분석했습니다. 국제위기그룹은 이란이 후티의 홍해 해운 위협과 호르무즈 지렛대를 함께 활용한다고 적었습니다.",
    confirmedEn:
      "CSIS Beyond Parallel assessed that Iran and North Korea gain real-world combat data on their drones and missiles from the war in Ukraine, with Chinese parts and machine tools and North Korean labour supporting Yelabuga output. RUSI reported Ukraine served as a test bed for North Korea's KN-23, and CSIS analysed how Ukraine's winter grid strikes and drone and electronic-warfare doctrine could transfer to other theatres. The International Crisis Group wrote that Iran pairs the Houthi threat to Red Sea shipping with its Hormuz leverage.",
    unconfirmedKo:
      "교리가 실제로 대만·한반도·홍해에서 그대로 쓰였는지는 전장별 증거가 각각 필요합니다. 각국이 실전 데이터를 어떤 속도로 반영했는지는 공개 자료로 추정하지 않습니다.",
    unconfirmedEn:
      "Whether the doctrine has been used as-is in Taiwan, Korea or the Red Sea requires evidence from each theatre. How fast each country has fed combat data into its programmes is not inferred from public sources.",
    primarySources: [
      { label: "CSIS — 옐라부가 드론 공장 (2026-10-14)", url: "https://www.csis.org/analysis/human-rights-abuses-drone-production-yelabuga" },
      { label: "CSIS — 러시아 미사일·드론 작전의 지리 (2026-07-07)", url: "https://www.csis.org/analysis/geography-coercion-russian-missile-and-drone-campaigns-ukraine" },
      { label: "RUSI — 우크라이나, 북한 미사일 시험장 (2024-06-19)", url: "https://www.rusi.org/news-and-comment/in-the-news/how-ukraine-being-used-test-bed-kim-jong-uns-pet-project" },
      { label: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "옐라부가 드론 공장 (CSIS, 2026-10-14)",
        labelEn: "Human Rights Abuses in Drone Production at Yelabuga",
        url: "https://www.csis.org/analysis/human-rights-abuses-drone-production-yelabuga",
        source: "CSIS",
      },
      {
        labelKo: "우크라이나가 김정은 미사일 시험장 (RUSI, 2024-06-19)",
        labelEn: "How Ukraine is being used as a test bed for Kim Jong-un's pet project",
        url: "https://www.rusi.org/news-and-comment/in-the-news/how-ukraine-being-used-test-bed-kim-jong-uns-pet-project",
        source: "RUSI",
      },
      {
        labelKo: "러시아 미사일·드론 작전의 지리 (CSIS, 2026-07-07)",
        labelEn: "The Geography of Coercion",
        url: "https://www.csis.org/analysis/geography-coercion-russian-missile-and-drone-campaigns-ukraine",
        source: "CSIS",
      },
      {
        labelKo: "이란 대리세력 모델의 약화 (Belfer, 2026-04-01)",
        labelEn: "The Degradation of Iran's Proxy Model",
        url: "https://www.belfercenter.org/research-analysis/degradation-irans-proxy-model",
        source: "Belfer Center",
      },
      {
        labelKo: "이란 기뢰 부설 (Stimson, 2026-03-23)",
        labelEn: "Five Things to Know About Iranian Minelaying",
        url: "https://www.stimson.org/2026/five-things-to-know-about-iranian-minelaying/",
        source: "Stimson Center",
      },
    ],
    issueId: "crink-bloc",
  },
];

export function crinkDiplomacyById(id: string): CrinkDiplomacyCard | undefined {
  return CRINK_DIPLOMACY_CARDS.find((c) => c.id === id);
}

/* ── 고위급 이상 동정 1줄 스트립 ─────────────────────────── */

export type CrinkLeaderWatchKind = "inspect" | "emergency" | "travel" | "absence" | "purge";

export const CRINK_LEADER_WATCH_LABEL: Record<CrinkLeaderWatchKind, { ko: string; en: string }> = {
  inspect: { ko: "시찰", en: "Inspection" },
  emergency: { ko: "비상회의", en: "Emergency meeting" },
  travel: { ko: "순방", en: "Travel" },
  absence: { ko: "부재", en: "Absence" },
  purge: { ko: "문책·경질", en: "Dismissal" },
};

export type CrinkLeaderWatch = {
  id: string;
  country: CrinkCountryId;
  /** `LEADERS`의 id — 누르면 조직도 해당 인물 상세로 간다 */
  leaderId: string;
  kind: CrinkLeaderWatchKind;
  /** 이 항목이 잡으려는 동정 — 사실 단정이 아니라 감시 기준 */
  focusKo: string;
  focusEn: string;
};

/**
 * 조직도에 이미 있는 인물만 고른다(복붙 금지). 최근 뉴스에서 이름이 잡히면 그 뉴스가 붙고,
 * 안 잡히면 감시 기준으로만 남는다.
 */
export const CRINK_LEADER_WATCH: readonly CrinkLeaderWatch[] = [
  { id: "lw-kp-kim", country: "kp", leaderId: "kim-jong-un", kind: "travel", focusKo: "방중·순방·현지지도", focusEn: "Beijing visit and field guidance" },
  { id: "lw-kp-jang", country: "kp", leaderId: "jang-chang-ha", kind: "inspect", focusKo: "미사일총국 시험·시찰", focusEn: "Missile General Bureau test and inspection" },
  { id: "lw-kp-kim-song-gi", country: "kp", leaderId: "kim-song-gi", kind: "inspect", focusKo: "국방상 군수 시찰", focusEn: "Defence minister munitions inspection" },
  { id: "lw-kp-choe", country: "kp", leaderId: "choe-son-hui", kind: "travel", focusKo: "외무상 대화·성명", focusEn: "Foreign minister talks and statements" },
  { id: "lw-kp-kim-yo-jong", country: "kp", leaderId: "kim-yo-jong", kind: "emergency", focusKo: "대남·대외 담화", focusEn: "Statements toward Seoul and abroad" },

  { id: "lw-cn-xi", country: "cn", leaderId: "xi", kind: "travel", focusKo: "정상회담·시찰", focusEn: "Summits and inspections" },
  { id: "lw-cn-wangyi", country: "cn", leaderId: "wangyi", kind: "travel", focusKo: "외교부장 회담·중재", focusEn: "Foreign minister talks and mediation" },
  { id: "lw-cn-dongjun", country: "cn", leaderId: "dongjun", kind: "inspect", focusKo: "국방부장 군사 시찰·출국", focusEn: "Defence minister inspections and travel" },
  { id: "lw-cn-leikai", country: "cn", leaderId: "leikai", kind: "absence", focusKo: "로켓군 사령관 대행 체제", focusEn: "Rocket Force acting commander arrangement" },
  { id: "lw-cn-zhangminghua", country: "cn", leaderId: "zhangminghua", kind: "inspect", focusKo: "사이버우주군 시찰·발표", focusEn: "Cyber and space force inspections" },

  { id: "lw-ru-putin", country: "ru", leaderId: "putin", kind: "travel", focusKo: "정상회담·대외 접촉", focusEn: "Summits and foreign contacts" },
  { id: "lw-ru-belousov", country: "ru", leaderId: "belousov", kind: "emergency", focusKo: "국방부 비상회의·전선 지시", focusEn: "Defence ministry meetings and front orders" },
  { id: "lw-ru-gerasimov", country: "ru", leaderId: "gerasimov", kind: "inspect", focusKo: "총참모장 전선 시찰", focusEn: "Chief of general staff front inspections" },
  { id: "lw-ru-kostyukov", country: "ru", leaderId: "kostyukov", kind: "inspect", focusKo: "GRU 사이버·해외 작전", focusEn: "GRU cyber and foreign operations" },
  { id: "lw-ru-karakayev", country: "ru", leaderId: "karakayev", kind: "inspect", focusKo: "전략미사일군 발사·시찰", focusEn: "Strategic Rocket Forces launches and inspections" },
  { id: "lw-ru-nabiullina", country: "ru", leaderId: "nabiullina", kind: "emergency", focusKo: "중앙은행 금리·자본통제", focusEn: "Central bank rate and capital controls" },

  { id: "lw-ir-mojtaba", country: "ir", leaderId: "mojtaba", kind: "emergency", focusKo: "최고지도자 안보 회의·성명", focusEn: "Supreme leader security meetings and statements" },
  { id: "lw-ir-pezeshkian", country: "ir", leaderId: "pezeshkian", kind: "travel", focusKo: "대통령 외교·협상 발언", focusEn: "President diplomacy and negotiation remarks" },
  { id: "lw-ir-vahidi", country: "ir", leaderId: "vahidi", kind: "inspect", focusKo: "IRGC 사령관 시찰·훈련", focusEn: "IRGC commander inspections and drills" },
  { id: "lw-ir-mousavi", country: "ir", leaderId: "majid-mousavi", kind: "inspect", focusKo: "IRGC 항공우주 미사일 시험", focusEn: "IRGC aerospace missile tests" },
  { id: "lw-ir-aragchi", country: "ir", leaderId: "aragchi", kind: "travel", focusKo: "외교장관 핵·지역 협상", focusEn: "Foreign minister nuclear and regional talks" },
  { id: "lw-ir-eslami", country: "ir", leaderId: "eslami", kind: "emergency", focusKo: "원자력청 사찰·농축 발표", focusEn: "Atomic energy agency inspections and enrichment" },
];

/* ── 발사 거점 · 미사일 사거리 ───────────────────────────── */

export type CrinkMissileSite = {
  id: string;
  country: CrinkCountryId;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** `MISSILE_RANGES`의 spec id — 이 거점에서 띄워 볼 탄종 */
  specIds: readonly string[];
  photoId?: string;
  noteKo: string;
  noteEn: string;
};

/**
 * 발사 거점 기준 사거리 원. 여기 적은 탄종은 모두 `missileRanges.ts`에 출처가 있는 것만 쓴다.
 * "이 거점에서 이 탄종을 실제로 쏜다"는 단정이 아니라, 공개 자료가 지목한 거점에서
 * 공개 추정 사거리를 견줘 보는 용도다.
 */
export const CRINK_MISSILE_SITES: readonly CrinkMissileSite[] = [
  {
    id: "kp-sohae",
    country: "kp",
    nameKo: "동창리(서해위성발사장)",
    nameEn: "Tongchang-ri / Sohae",
    lat: 39.6601,
    lng: 124.7053,
    specIds: ["hwasong-17", "hwasong-18", "hwasong-15", "hwasong-12"],
    photoId: "kp-sohae",
    noteKo: "위성 발사장으로 쓰였고, 대륙간탄도미사일 시험 발사 보도는 별도 근거로 확인합니다.",
    noteEn: "Used for satellite launches; ICBM test reports need separate sourcing.",
  },
  {
    id: "kp-sunan",
    country: "kp",
    nameKo: "순안 일대",
    nameEn: "Sunan area",
    lat: 39.2239,
    lng: 125.67,
    specIds: ["hwasong-17", "hwasong-18", "hwasong-15", "kn-23", "kn-25"],
    photoId: "kp-hwasong17",
    noteKo: "평양 서북부 발사장·군수 시설이 있는 권역입니다. 실제 발사 지점은 발표·위성으로 확인합니다.",
    noteEn: "Area with launch and munitions sites northwest of Pyongyang; actual launch point is confirmed by statements or imagery.",
  },
  {
    id: "cn-yumen-silo",
    country: "cn",
    nameKo: "위먼 사일로군",
    nameEn: "Yumen silo field",
    lat: 40.13,
    lng: 96.44,
    specIds: ["df-41", "df-31", "df-26", "df-21"],
    photoId: "cn-parade",
    noteKo: "위성 판독으로 지목된 사일로군입니다. 탑재 탄종은 공식 확인이 아닌 추정입니다.",
    noteEn: "Silo field identified by imagery analysis; missile types are estimates, not official confirmation.",
  },
  {
    id: "cn-jilantai",
    country: "cn",
    nameKo: "지란타이 사일로군",
    nameEn: "Jilantai silo field",
    lat: 40.12,
    lng: 108.12,
    specIds: ["df-41", "df-31", "df-26"],
    noteKo: "내몽골 사일로군으로 위성 판독에서 지목됐습니다.",
    noteEn: "Inner Mongolia silo field identified in imagery analysis.",
  },
  {
    id: "cn-jiuquan",
    country: "cn",
    nameKo: "주취안 위성발사센터",
    nameEn: "Jiuquan Satellite Launch Center",
    lat: 40.958,
    lng: 100.291,
    specIds: ["df-21"],
    photoId: "cn-jiuquan",
    noteKo: "우주 발사장이며 미사일 시험도 거론됩니다. 사거리 견줌용 참고입니다.",
    noteEn: "Space launch center also mentioned in missile test reports; shown as a reference comparison.",
  },
  {
    id: "ru-plesetsk",
    country: "ru",
    nameKo: "플레세츠크 우주기지",
    nameEn: "Plesetsk Cosmodrome",
    lat: 62.9256,
    lng: 40.5778,
    specIds: ["yars", "sarmat", "oreshnik"],
    photoId: "ru-plesetsk",
    noteKo: "야르스·사르마트 시험 발사가 알려진 곳입니다. 오레시니크 사거리는 러시아가 공식 확인하지 않아 출처 서술 기준입니다.",
    noteEn: "Site of reported Yars and Sarmat tests. Oreshnik range comes from cited reporting because Russia has not officially stated it.",
  },
  {
    id: "ru-kapustin-yar",
    country: "ru",
    nameKo: "카푸스틴야르 시험장",
    nameEn: "Kapustin Yar",
    lat: 48.59,
    lng: 45.72,
    specIds: ["iskander", "oreshnik"],
    noteKo: "대륙간탄도미사일·신형 미사일 시험이 보고돼 온 시험장입니다.",
    noteEn: "Test range with reported ICBM and new missile tests.",
  },
  {
    id: "ir-shahroud",
    country: "ir",
    nameKo: "샤흐루드 우주·미사일 발사장",
    nameEn: "Shahroud space and missile site",
    lat: 36.418,
    lng: 54.976,
    specIds: ["sejjil", "emad", "ghadr", "khorramshahr"],
    noteKo: "이란의 미사일·우주 발사 시험이 보고된 곳입니다.",
    noteEn: "Site of reported Iranian missile and space launch tests.",
  },
  {
    id: "ir-kermanshah",
    country: "ir",
    nameKo: "케르만샤 미사일 기지",
    nameEn: "Kermanshah missile base",
    lat: 34.314,
    lng: 47.065,
    specIds: ["emad", "ghadr", "fateh-110", "zolfaghar", "qiam"],
    noteKo: "IRGC 서부 미사일 기지가 있는 권역입니다.",
    noteEn: "Area with western IRGC missile bases.",
  },
  {
    id: "ir-semnan",
    country: "ir",
    nameKo: "셈난 이맘 호메이니 우주센터",
    nameEn: "Semnan space center",
    lat: 35.235,
    lng: 53.921,
    specIds: ["sejjil", "qiam", "fateh-313"],
    noteKo: "위성·로켓 발사장이고, 미사일 시험 보도도 겹칩니다.",
    noteEn: "Satellite and rocket launch site also mentioned in missile test reports.",
  },
];

/** 사거리 견줌에 쓰는 기준 도시 — 카드/지구본에서 어디까지 닿는지 보여 준다 */
export type CrinkReachTarget = { id: string; labelKo: string; labelEn: string; lat: number; lng: number };

export const CRINK_REACH_TARGETS: readonly CrinkReachTarget[] = [
  { id: "seoul", labelKo: "서울", labelEn: "Seoul", lat: 37.5665, lng: 126.978 },
  { id: "tokyo", labelKo: "도쿄", labelEn: "Tokyo", lat: 35.6762, lng: 139.6503 },
  { id: "guam", labelKo: "괌", labelEn: "Guam", lat: 13.4443, lng: 144.7937 },
  { id: "telaviv", labelKo: "텔아비브", labelEn: "Tel Aviv", lat: 32.0853, lng: 34.7818 },
  { id: "washington", labelKo: "워싱턴", labelEn: "Washington", lat: 38.9072, lng: -77.0369 },
  { id: "moscow", labelKo: "모스크바", labelEn: "Moscow", lat: 55.7558, lng: 37.6173 },
  { id: "beijing", labelKo: "베이징", labelEn: "Beijing", lat: 39.9042, lng: 116.4074 },
];

/* ── 속보수신함 필터 칩 ────────────────────────────────────── */

export type CrinkInboxTag = "crink" | "cyber" | "diplomacy" | "nuclear-sabotage";

export const CRINK_INBOX_TAGS: readonly { id: CrinkInboxTag; ko: string; en: string; hintKo: string; hintEn: string }[] = [
  {
    id: "crink",
    ko: "중·러·이·북",
    en: "CN·RU·IR·KP",
    hintKo: "중국·러시아·이란·북한 4국 관련 소식만 보기",
    hintEn: "Only news about China, Russia, Iran and North Korea",
  },
  {
    id: "cyber",
    ko: "사이버",
    en: "Cyber",
    hintKo: "CISA·FBI·NCSC 권고, 해킹·랜섬웨어·AI 악용 사이버 공격",
    hintEn: "CISA, FBI and NCSC advisories, hacks, ransomware and AI-enabled cyber attacks",
  },
  {
    id: "diplomacy",
    ko: "외교",
    en: "Diplomacy",
    hintKo: "정상회담·협상·종전·정상화 채널",
    hintEn: "Summits, talks, ceasefires and normalization channels",
  },
  {
    id: "nuclear-sabotage",
    ko: "핵/사보타주",
    en: "Nuclear / sabotage",
    hintKo: "핵·미사일·지진·해저케이블·에너지 사보타주",
    hintEn: "Nuclear, missiles, quakes, subsea cables and energy sabotage",
  },
];


/* ── CRINK 병력·무기·기술 거래·확산 고리 ───────────────────── */

export type CrinkArmsLane = {
  id: string;
  /** 연결된 외교 카드 id (CRINK_DIPLOMACY_CARDS) */
  cardId: string;
  laneKo: string;
  laneEn: string;
  flags: readonly string[];
  giveKo: string;
  giveEn: string;
  getKo: string;
  getEn: string;
  /** 러-우 전선 실전 검증 → 다른 전장으로 되돌아가는 고리 */
  loopKo: string;
  loopEn: string;
};

export const CRINK_ARMS_LANES: readonly CrinkArmsLane[] = [
  {
    id: "arms-kp-ru",
    cardId: "dip-arms-kp-ru",
    laneKo: "북한 ↔ 러시아",
    laneEn: "North Korea ↔ Russia",
    flags: ["🇰🇵", "🇷🇺"],
    giveKo: "탄약·포탄, KN-23/24 미사일, 북한군 파병",
    giveEn: "Ammunition, KN-23/24 missiles, North Korean troops",
    getKo: "방공망(판치르 계열)·전자전, 위성·미사일 데이터, 연료·외화",
    getEn: "Air defence (Pantsir class), electronic warfare, satellite and missile data, fuel and cash",
    loopKo: "KN-23/24가 우크라이나에서 정확도·교란 회피 데이터를 쌓고 한반도·대만해협 억제력 계산으로 돌아옵니다.",
    loopEn: "KN-23/24 accumulate accuracy and counter-jamming data in Ukraine and feed back into Korean Peninsula and Taiwan deterrence calculations.",
  },
  {
    id: "arms-ir-ru",
    cardId: "dip-arms-ir-ru",
    laneKo: "이란 ↔ 러시아",
    laneEn: "Iran ↔ Russia",
    flags: ["🇮🇷", "🇷🇺"],
    giveKo: "샤헤드(Geran-2) 드론·탄도미사일·옐라부가 현지 생산라인",
    giveEn: "Shahed (Geran-2) drones, ballistic missiles, Yelabuga production line",
    getKo: "Su-35·S-400 방공, 우주 발사·원자력 협력, 전자부품",
    getEn: "Su-35 and S-400 air defence, space-launch and nuclear cooperation, electronics",
    loopKo: "게란-2 개량과 대공 회피 비행이 우크라이나에서 검증돼 호르무즈·홍해 드론 위협으로 이어집니다.",
    loopEn: "Geran-2 upgrades and air-defence evasion are proven in Ukraine and carried into Hormuz and Red Sea drone threats.",
  },
  {
    id: "arms-cn-dual",
    cardId: "dip-arms-cn-dual",
    laneKo: "중국 ↔ 러시아·이란·북한",
    laneEn: "China ↔ Russia / Iran / North Korea",
    flags: ["🇨🇳", "🇷🇺", "🇮🇷", "🇰🇵"],
    giveKo: "공작기계·마이크로일렉트로닉스·광학·질화면·드론 부품, 원유 결제·세탁 통로",
    giveEn: "Machine tools, microelectronics, optics, gallium nitride, drone parts, oil payment and laundering channels",
    getKo: "할인 원유, 대중 기술 의존, 중국식 안보 프레임 확장",
    getEn: "Discounted oil, technology dependence on Beijing, wider Chinese security framing",
    loopKo: "중국 부품과 광섬유 FPV 드론 부품이 우크라이나 전장에서 쓰이며 전자전·생산 교리를 다시 대만·한반도로 흘립니다.",
    loopEn: "Chinese components and fibre-optic FPV parts are used on the Ukraine battlefield, sending EW and production lessons back to Taiwan and Korea.",
  },
  {
    id: "arms-prolif",
    cardId: "dip-arms-prolif",
    laneKo: "확산 고리 · 러-우 전장 → 역전파",
    laneEn: "Proliferation loop · Ukraine testbed → reverse flow",
    flags: ["🇰🇵", "🇷🇺", "🇮🇷", "🇨🇳"],
    giveKo: "생산라인·설계·핵심 부품·운용 교리 이전 (샤헤드, USV·대함탄도미사일, 판치르/S-400, 잠수함·위성 기술)",
    giveEn: "Production lines, designs, key parts and doctrine transferred (Shahed, USV and anti-ship ballistic missiles, Pantsir/S-400, submarine and satellite technology)",
    getKo: "실전 데이터, 개량 피드백, 대리세력 비대칭 무기 확산(홍해 USV·대함탄도미사일)",
    getEn: "Combat data, upgrade feedback, asymmetric weapons spreading to proxies (Red Sea USVs, anti-ship ballistic missiles)",
    loopKo: "우크라이나 전선에서 검증된 드론·대공회피·전자전·인프라 타격 교리가 대만해협·한반도·홍해·중동으로 역수출됩니다.",
    loopEn: "Drone, air-defence evasion, electronic-warfare and infrastructure-strike doctrine proven in Ukraine is re-exported to Taiwan, Korea, the Red Sea and the Middle East.",
  },
];

/* ── 미 정보공동체가 주시하는 위협 축 (2026) ──────────────── */

export type CrinkThreatAxis = {
  id: CrinkCountryId | "cross";
  labelKo: string;
  labelEn: string;
  axesKo: readonly string[];
  axesEn: readonly string[];
  sourceLabel: string;
  sourceUrl: string;
};

export const CRINK_IC_THREAT_FRAME = {
  ko: "우선순위는 미 정보공동체 공개 위협평가(ODNI 2026)·국방부·CISA·FBI/DOJ 공개 문서의 위협 축을 따릅니다.",
  en: "Priority follows the threat axes of US public assessments: ODNI 2026 Annual Threat Assessment, the Department of Defense, CISA and FBI/DOJ releases.",
  sourceLabel: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
  sourceUrl: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
} as const;

export const CRINK_IC_THREAT_AXES: readonly CrinkThreatAxis[] = [
  {
    id: "cn",
    labelKo: "중국",
    labelEn: "China",
    axesKo: ["대만·남중국해 회색지대", "Volt/Salt Typhoon 핵심 인프라 선제 침투", "AI·반도체 기술 탈취", "이중용도 공급망"],
    axesEn: ["Taiwan and South China Sea gray zone", "Volt/Salt Typhoon pre-positioning in critical infrastructure", "AI and semiconductor technology theft", "Dual-use supply chain"],
    sourceLabel: "ODNI 2026 · CISA · DoD China Military Power Report 2025",
    sourceUrl: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
  },
  {
    id: "ru",
    labelKo: "러시아",
    labelEn: "Russia",
    axesKo: ["러-우전 시험장·CRINK 결속", "유럽 사보타주(GRU)", "해저케이블·우주(ASAT) 위협", "GPS 스푸핑·북극"],
    axesEn: ["Ukraine battlefield as testbed and CRINK alignment", "GRU sabotage in Europe", "Subsea cables and space (ASAT) threats", "GPS spoofing and the Arctic"],
    sourceLabel: "ODNI 2026 · Eurojust · CSIS",
    sourceUrl: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
  },
  {
    id: "ir",
    labelKo: "이란",
    labelEn: "Iran",
    axesKo: ["핵 문턱·농축·IAEA 긴장", "호르무즈·대리세력 교란", "사이버·해외 암살·공작", "내부 에너지난·시위"],
    axesEn: ["Nuclear threshold, enrichment and IAEA standoff", "Hormuz and proxy disruption", "Cyber, overseas assassination and plots", "Domestic energy shortages and protests"],
    sourceLabel: "ODNI 2026 · IAEA GOV/2026/33",
    sourceUrl: "https://www.iaea.org/sites/default/files/gov2026-33.pdf",
  },
  {
    id: "kp",
    labelKo: "북한",
    labelEn: "North Korea",
    axesKo: ["미 본토 겨냥 ICBM·핵 고도화", "북-러 병력·무기·기술 거래", "라자루스·AI 사이버 탈취", "서해 GPS 재밍·무인기"],
    axesEn: ["ICBMs and nuclear advances aimed at the US homeland", "Troops, weapons and technology trade with Russia", "Lazarus and AI-enabled cyber theft", "West Sea GPS jamming and drones"],
    sourceLabel: "ODNI 2026 · FBI IC3 · 38 North",
    sourceUrl: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
  },
  {
    id: "cross",
    labelKo: "횡단 축",
    labelEn: "Cross-cutting",
    axesKo: ["CRINK 무기·기술 확산", "AI 기반 사이버·여론 공작", "핵심 인프라·해저·우주 위협"],
    axesEn: ["CRINK weapons and technology proliferation", "AI-enabled cyber and influence operations", "Critical infrastructure, subsea and space threats"],
    sourceLabel: "ODNI 2026 · CISA AA26-113A · DOJ",
    sourceUrl: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa26-113a",
  },
];

/* ── 전쟁 징후·군사 움직임 감시 항목 ──────────────────────── */

export type CrinkLayerKey =
  | "showMilitaryExercises"
  | "showMilitaryWarningZones"
  | "showNavareaWarnings"
  | "showUsCarriers"
  | "showMilitaryActivity"
  | "showAis"
  | "showGpsInterference"
  | "showReconSatellites"
  | "showConflictTheaterUkraine"
  | "showConflictTheaterBaltic"
  | "showConflictTheaterSouthChinaSea"
  | "showConflictTheaterTaiwan"
  | "showConflictTheaterKorea"
  | "showConflictTheaterIran"
  | "showNorthKoreaMissileTests";

export type CrinkOpsWatchItem = {
  id: string;
  scope: CrinkCountryId | "cross";
  labelKo: string;
  labelEn: string;
  signalKo: string;
  signalEn: string;
  layers: readonly CrinkLayerKey[];
  layerLabelKo: string;
  layerLabelEn: string;
};

export const CRINK_OPS_WATCH: readonly CrinkOpsWatchItem[] = [
  {
    id: "ops-taiwan",
    scope: "cn",
    labelKo: "대만해협 병력·상륙선단",
    labelEn: "Taiwan Strait forces and landing fleet",
    signalKo: "예비군·동원, Ro-Ro 상륙선단 집결, 공역 폐쇄(NOTAM), 해상 훈련 통제구역",
    signalEn: "Reserves and mobilisation, Ro-Ro landing fleet concentration, NOTAM airspace closures, maritime exercise zones",
    layers: ["showConflictTheaterTaiwan", "showMilitaryExercises", "showMilitaryWarningZones", "showNavareaWarnings", "showAis"],
    layerLabelKo: "대만 전장·훈련구역·경고구역·NAVAREA·AIS",
    layerLabelEn: "Taiwan theatre · drills · warning zones · NAVAREA · AIS",
  },
  {
    id: "ops-korea",
    scope: "kp",
    labelKo: "한반도 미사일·서해 도발",
    labelEn: "Korean Peninsula missiles and West Sea probes",
    signalKo: "발사대 전개·미사일 시험, GPS 재밍, 무인기 침투, 서해 NLL 교전 통제",
    signalEn: "Launcher movements and missile tests, GPS jamming, drone incursions, West Sea NLL engagement zones",
    layers: ["showConflictTheaterKorea", "showNorthKoreaMissileTests", "showGpsInterference", "showMilitaryActivity", "showNavareaWarnings"],
    layerLabelKo: "한반도 전장·북한 미사일·GPS 교란·군용기·NAVAREA",
    layerLabelEn: "Korea theatre · NK missile tests · GPS interference · military aircraft · NAVAREA",
  },
  {
    id: "ops-ukraine",
    scope: "ru",
    labelKo: "우크라이나 전선·겨울 타격",
    labelEn: "Ukraine front and winter strikes",
    signalKo: "동원·병력 전진 배치, 군수·유류 비축, 샤헤드 발사대, 겨울 전력망 타격",
    signalEn: "Mobilisation and forward deployment, munitions and fuel stockpiles, Shahed launch sites, winter grid strikes",
    layers: ["showConflictTheaterUkraine", "showMilitaryExercises", "showReconSatellites", "showMilitaryActivity"],
    layerLabelKo: "우크라이나 전장·훈련구역·정찰위성·군용기",
    layerLabelEn: "Ukraine theatre · drills · recon satellites · military aircraft",
  },
  {
    id: "ops-hormuz",
    scope: "ir",
    labelKo: "호르무즈 기뢰·드론·해상 통제",
    labelEn: "Hormuz mines, drones and sea control",
    signalKo: "기뢰 부설·재기뢰, 급조 폭탄정, 드론·미사일 발사, 항로 통제·나포",
    signalEn: "Minelaying and re-mining, explosive boats, drone and missile launches, lane control and seizures",
    layers: ["showConflictTheaterIran", "showNavareaWarnings", "showMilitaryWarningZones", "showAis", "showUsCarriers"],
    layerLabelKo: "이란 전장·NAVAREA·경고구역·AIS·미 항모",
    layerLabelEn: "Iran theatre · NAVAREA · warning zones · AIS · US carriers",
  },
  {
    id: "ops-baltic",
    scope: "ru",
    labelKo: "발트해·북극 해저·GPS",
    labelEn: "Baltic and Arctic subsea and GPS",
    signalKo: "케이블·가스관 주변 선박 정박, GPS 스푸핑, 정찰기·해상초계기 급증",
    signalEn: "Vessels loitering near cables and pipelines, GPS spoofing, surge in recon and maritime patrol aircraft",
    layers: ["showConflictTheaterBaltic", "showGpsInterference", "showMilitaryActivity", "showNavareaWarnings", "showReconSatellites"],
    layerLabelKo: "발트 전장·GPS 교란·군용기·NAVAREA·정찰위성",
    layerLabelEn: "Baltic theatre · GPS interference · military aircraft · NAVAREA · recon satellites",
  },
];

/* ── 잠재 화약고 (미발화 분쟁지 · Latent Flashpoints) ─────── */

export type CrinkFlashpoint = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  placeKo: string;
  placeEn: string;
  /** 현재 동향 — 확인된 사실·보고 기준 */
  statusKo: string;
  statusEn: string;
  /** CRINK(반서방 4국)와의 연계 고리 — 확인과 평가를 구분해 적는다 */
  crinkLinkKo: string;
  crinkLinkEn: string;
  assets: readonly CrinkAssetId[];
  primarySources: readonly CrinkPrimarySource[];
  deepReads: readonly CrinkDeepRead[];
};

export const CRINK_FLASHPOINTS: readonly CrinkFlashpoint[] = [
  {
    id: "fp-moldova",
    nameKo: "몰도바·트란스니스트리아",
    nameEn: "Moldova / Transnistria",
    lat: 46.85,
    lng: 29.63,
    placeKo: "티라스폴·키시너우",
    placeEn: "Tiraspol / Chișinău",
    statusKo: "2025년 1월 우크라이나 경유 러시아 가스 중단으로 트란스니스트리아 경제가 흔들렸고, 2026년 12월 13일 지도부 선거는 민주적 절차와 거리가 먼 교체였습니다. 약 2,000명 규모 러시아 군과 코바스나 탄약고가 남아 있으며, 몰도바는 EU 경로로 에너지를 다변화해 30년 만에 가장 큰 협상력을 쥐었습니다.",
    statusEn: "The January 2025 halt of Russian gas transit through Ukraine shook Transnistria's economy, and the 13 December 2026 leadership election was a non-democratic replacement. About 2,000 Russian troops and the Cobasna ammunition depot remain, while Moldova has diversified energy through the EU and holds its strongest leverage in 30 years.",
    crinkLinkKo: "러시아가 가스 보조금·평화유지군 명목 병력·코바스나 탄약고·정보 공작으로 영향력을 유지합니다. 전후 유럽 안보 협상에서 트란스니스트리아 카드를 협상 칩으로 쓰려는 평가가 나옵니다. 중국은 통신·인프라 접촉이 보도 단계이며 확인된 군사 연계는 없습니다.",
    crinkLinkEn: "Russia keeps leverage through gas subsidies, nominal peacekeeping troops, the Cobasna depot and information operations, and Carnegie assesses Moscow may use Transnistria as a bargaining chip in post-war European security talks. Chinese telecom and infrastructure contacts are at the reporting stage with no confirmed military link.",
    assets: ["gas", "eurusd", "ttf", "defense", "bonds"],
    primarySources: [
      { label: "CSIS — 트란스니스트리아, 풀린 갈등 (2026-02-18)", url: "https://www.csis.org/analysis/transnistria-conflict-unfrozen-not-thawed" },
      { label: "카네기 — 트란스니스트리아 선거와 몰도바 (2026-12-18)", url: "https://carnegieendowment.org/russia-eurasia/politika/2026/12/moldova-transnistria-elections-russia" },
      { label: "카네기 — 몰도바의 새 트란스니스트리아 구상 (2026-03-31)", url: "https://carnegieendowment.org/russia-eurasia/politika/2026/03/moldova-transnistria-new-plan" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "트란스니스트리아 — 풀린 갈등 (CSIS, 2026-02-18)",
        labelEn: "Transnistria: A Conflict Unfrozen but Not Thawed",
        url: "https://www.csis.org/analysis/transnistria-conflict-unfrozen-not-thawed",
        source: "CSIS",
      },
      {
        labelKo: "트란스니스트리아 선거와 크렘린의 계산 (Carnegie, 2026-12-18)",
        labelEn: "Continuing Oligarchic Rule in Breakaway Transnistria Works to Moldova's Advantage",
        url: "https://carnegieendowment.org/russia-eurasia/politika/2026/12/moldova-transnistria-elections-russia",
        source: "Carnegie Endowment",
      },
      {
        labelKo: "몰도바의 새 접근 (Carnegie, 2026-03-31)",
        labelEn: "Moldova Floats a New Approach to Its Transnistria Conundrum",
        url: "https://carnegieendowment.org/russia-eurasia/politika/2026/03/moldova-transnistria-new-plan",
        source: "Carnegie Endowment",
      },
    ],
  },
  {
    id: "fp-balkans",
    nameKo: "서발칸(코소보·보스니아·세르비아)",
    nameEn: "Western Balkans (Kosovo, Bosnia, Serbia)",
    lat: 42.66,
    lng: 21.17,
    placeKo: "미트로비차·사라예보·베오그라드",
    placeEn: "Mitrovica / Sarajevo / Belgrade",
    statusKo: "2026년 8월 세르비아·보스니아·코소보에서 선거가 겹쳤고, KFOR는 미트로비차 다리 병력 감축을 예고했습니다. 가지보데 호수 일대 철거와 대량 무덤 발굴이 긴장을 키웠고, EU 2026 보고서는 코소보 북부가 조용하지만 취약하다고 적었습니다. 세르비아는 포베드니크 2026 훈련과 방공·무기 도입으로 회색지대 행동 여지를 넓히려는 평가가 나옵니다.",
    statusEn: "Elections in Serbia, Bosnia and Kosovo overlapped in August 2026, and KFOR announced a gradual drawdown from the Mitrovica bridge. Demolitions at Lake Gazivode and mass-grave exhumations raised tension, and the EU 2026 report called northern Kosovo calm but fragile. Serbia's Pobednik 2026 exercises and air-defence purchases are assessed to widen room for gray-zone action.",
    crinkLinkKo: "러시아는 에너지 의존·매체·정치 네트워크와 자금으로 반서방 서사를 키우고, 세르비아와의 무기·정보 접촉이 유지됩니다. 2023년 반이스카 무장 공격은 세르비아계 무장조직이 일으킨 사건으로 공개 조사 대상입니다. 중국은 인프라·자본 투자와 감시·통신 장비 공급으로 영향력을 넓힌다는 평가가 있으며, 러시아와 중첩되는 지점은 서방 공급망·표준 배제입니다.",
    crinkLinkEn: "Russia amplifies anti-Western narratives through energy dependence, media and political networks and financing, and keeps arms and intelligence contacts with Serbia; the 2023 Banjska armed attack is publicly investigated as the work of Kosovo Serb armed men. China is assessed to widen influence through infrastructure and capital investment and surveillance and telecom equipment, overlapping with Russia in pushing out Western standards and supply chains.",
    assets: ["eurusd", "eu-defense", "gas", "gold", "bonds"],
    primarySources: [
      { label: "유럽연합 — 코소보 2026 보고서 (2026-11-04)", url: "https://enlargement.ec.europa.eu/document/download/fbf2d883-1d14-4e09-8aba-c904ba0d5d9b_en?filename=kosovo-report-2026.pdf" },
      { label: "Argumentum — 서발칸, 열린 전쟁은 아니지만 커지는 위험 (2026-09-11)", url: "https://www.argumentum.al/en/no-open-war-but-growing-risk-the-western-balkans-ahead-of-the-elections/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "코소보 2026 EU 보고서",
        labelEn: "Kosovo Report 2026",
        url: "https://enlargement.ec.europa.eu/document/download/fbf2d883-1d14-4e09-8aba-c904ba0d5d9b_en?filename=kosovo-report-2026.pdf",
        source: "European Commission",
      },
      {
        labelKo: "열린 전쟁은 아니지만 커지는 위험 (Argumentum, 2026-09-11)",
        labelEn: "No Open War, but Growing Risk: The Western Balkans Ahead of the Elections",
        url: "https://www.argumentum.al/en/no-open-war-but-growing-risk-the-western-balkans-ahead-of-the-elections/",
        source: "Argumentum",
      },
      {
        labelKo: "서발칸 상황실 2026년 8월",
        labelEn: "Situation Room: The Western Balkans – August 2026",
        url: "https://en.euroatlantic.org/situation-room-the-western-balkans-august-2026/",
        source: "Euro-Atlantic Council of Slovenia",
      },
    ],
  },
  {
    id: "fp-lac",
    nameKo: "인도-중국 LAC(히말라야)",
    nameEn: "India–China LAC (Himalaya)",
    lat: 34.5,
    lng: 78.5,
    placeKo: "라다크·아루나찰",
    placeEn: "Ladakh / Arunachal Pradesh",
    statusKo: "2026년 8월 25일 인도 NSA 도발과 중국 외교부장 왕이의 제25차 특별대표 회담에서 국경 핫라인 2개 추가, 국경 획정 '조기 성과' 논의 등 8개 합의가 나왔습니다. 다만 2020년 이후 대규모 병력 전개를 줄이기로 한 약속은 없었고, 델리정책그룹 연구소는 LAC가 여전히 고도로 군사화돼 있다고 평가했습니다.",
    statusEn: "At the 25th Special Representatives meeting on 25 August 2026 India's NSA Doval and China's Foreign Minister Wang Yi agreed eight points including two more border hotlines and discussion of an early harvest on delimitation. But there was no commitment to cut the large post-2020 troop deployments, and the Delhi Policy Group assesses the LAC remains highly militarised.",
    crinkLinkKo: "중국이 직접 당사자입니다. 러시아는 인도와 중국 양쪽에 S-400·Su-30 같은 무기와 에너지를 공급하며 이중 연계를 유지하고, 북한은 러시아와의 조약·미사일 거래를 통해 간접적으로 얽힌다는 평가가 있습니다. 중국과 러시아·북한의 3각 정보·무기 연동은 공개 확인된 공동 작전이 아니라 평가 단계입니다.",
    crinkLinkEn: "China is the direct party. Russia keeps dual ties by supplying both India and China with arms such as the S-400 and Su-30 and with energy, while North Korea is assessed to be linked indirectly through its treaty and missile dealings with Russia. A three-way China–Russia–North Korea intelligence and arms loop is an assessment, not a confirmed joint operation.",
    assets: ["defense", "gold", "oil", "tsmc"],
    primarySources: [
      { label: "델리정책그룹 — 인도 전략 리뷰 2026년 8월", url: "https://www.delhipolicygroup.org/storage/uploads/publications_file/publication_ISR%20AUGUST%202026%20FINAL%20PDF.pdf" },
      { label: "UI — 중국-인도 관계의 미래 (2026)", url: "https://www.ui.se/globalassets/ui.se-eng/publications/other-publications/the-future-of-china-india-relations_key-drivers-and-scenarios_nkk_2026.pdf" },
      { label: "ORF — 인도-중국 국경 회담 (2026-09-07)", url: "https://www.orfonline.org/expert-speak/managing-competition-or-narrowing-it-india-china-s-border-talks" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "인도 전략 리뷰 2026년 8월 (Delhi Policy Group)",
        labelEn: "India Strategic Review, August 2026",
        url: "https://www.delhipolicygroup.org/storage/uploads/publications_file/publication_ISR%20AUGUST%202026%20FINAL%20PDF.pdf",
        source: "Delhi Policy Group",
      },
      {
        labelKo: "중국-인도 관계의 미래 (UI, 2026)",
        labelEn: "The future of China-India relations: Key drivers and scenarios",
        url: "https://www.ui.se/globalassets/ui.se-eng/publications/other-publications/the-future-of-china-india-relations_key-drivers-and-scenarios_nkk_2026.pdf",
        source: "Utrikespolitiska institutet",
      },
      {
        labelKo: "경쟁 관리인가, 좁히기인가 (ORF, 2026-09-07)",
        labelEn: "Managing Competition or Narrowing It? India-China's Border Talks",
        url: "https://www.orfonline.org/expert-speak/managing-competition-or-narrowing-it-india-china-s-border-talks",
        source: "ORF",
      },
    ],
  },
  {
    id: "fp-south-china-sea",
    nameKo: "남중국해(세컨드 토마스·스카버러·사비나)",
    nameEn: "South China Sea (Second Thomas, Scarborough, Sabina)",
    lat: 9.76,
    lng: 116.9,
    placeKo: "스프래틀리 제도·팔라완 서쪽",
    placeEn: "Spratly Islands / west of Palawan",
    statusKo: "2026년 9월 사비나 암초에서 중국 해경과 필리핀 어업지원선이 충돌했고, 7월에는 스카버러 암초에서 물대포·근접 기동이 있었습니다. 세컨드 토마스 암초 보급과 필리핀 어민 연료 지원이 반복 충돌의 접점이 되고 있습니다.",
    statusEn: "A China Coast Guard cutter and a Philippine fisheries vessel collided at Sabina Shoal in September 2026, after water-cannon and close-manoeuvre incidents at Scarborough in July. Resupply at Second Thomas Shoal and fuel support for Filipino fishermen are recurring friction points.",
    crinkLinkKo: "중국 해경·해상민병이 직접 당사자입니다. 러시아는 베트남·인도네시아 등에 무기를 팔고 UN에서 중국 편에 서며, 북한은 러시아와의 군사 조약·미사일 거래로 간접 연동된다는 평가가 있습니다. 남중국해에서 러시아·북한의 직접 해군 활동은 확인되지 않았습니다.",
    crinkLinkEn: "China's coast guard and maritime militia are the direct party. Russia sells arms to Vietnam, Indonesia and others and sides with China at the UN, while North Korea is assessed to be tied indirectly through its military treaty and missile deals with Russia. No direct Russian or North Korean naval activity has been confirmed in the South China Sea.",
    assets: ["shipping", "tsmc", "defense", "oil"],
    primarySources: [
      { label: "ODNI 2026 연례위협평가", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
      { label: "CSIS AMTI — 아시아 해양 투명성 이니셔티브", url: "https://amti.csis.org/" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "사비나 암초 충돌 (Philippine Daily Inquirer, 2026-09-18)",
        labelEn: "PCG: China's ramming of BFAR boat closest to PH coast ever",
        url: "https://www.inquirer.net/490080/pcg-chinas-ramming-of-bfar-boat-closest-to-ph-coast-ever/",
        source: "Philippine Daily Inquirer",
      },
      {
        labelKo: "사비나 암초 충돌 (SCMP, 2026-09-18)",
        labelEn: "Collision near Sabina Shoal sparks fresh escalation",
        url: "https://www.scmp.com/news/china/diplomacy/article/3368023/collision-near-sabina-shoal-sparks-fresh-escalation-between-china-and-philippines",
        source: "SCMP",
      },
    ],
  },
  {
    id: "fp-arctic",
    nameKo: "북극 군사화",
    nameEn: "Arctic militarisation",
    lat: 78.22,
    lng: 15.65,
    placeKo: "스발바르·노르웨이 북부",
    placeEn: "Svalbard / northern Norway",
    statusKo: "노르웨이 핀마르크의 GPS 교란은 너무 잦아 당국이 집계를 포기할 정도이고, 북극에서 통신·센서 케이블 사보타주 위험과 스발바르 주변 군사 활동이 늘고 있습니다. 러시아는 우주 전자전·대위성 능력을 키우고, 중국은 쇄빙선·연구선·우주 추적망으로 북극 접근을 넓히고 있습니다.",
    statusEn: "GPS jamming in Finnmark, Norway, is so frequent that authorities stopped registering instances, and Arctic risks from cable and sensor sabotage and military activity around Svalbard are rising. Russia is expanding space electronic warfare and ASAT capabilities while China widens Arctic access with icebreakers, research ships and space-tracking sites.",
    crinkLinkKo: "러시아와 중국은 GLONASS·베이두 보완, 북극 합동 순찰·연구, 제재 우회 LNG(아크틱 LNG 2) 운송으로 연결됩니다. 중국은 러시아의 북극 에너지·항로에 자금과 시장을 제공하고, 러시아는 중국에 통과 항로와 희토류·에너지를 공유하는 구조입니다.",
    crinkLinkEn: "Russia and China are linked through GLONASS–BeiDou complementarity, joint Arctic patrols and research, and sanctions-evading LNG shipments such as Arctic LNG 2. China provides capital and markets for Russian Arctic energy and routes, while Russia shares passage and resources with China.",
    assets: ["gas", "shipping", "defense", "gold"],
    primarySources: [
      { label: "GMF·Hybrid CoE — 북극 하이브리드 위협 (2026-01)", url: "https://www.gmfus.org/sites/default/files/2026-01/20260121-Hybrid-CoE-Paper-28-Bracing-for-a-cold-front-Assessing-Russian-and-Chinese-strategic-objectives-and-hybrid-threat-capabilities-in-the-Arctic-WEB.pdf" },
      { label: "Atlantic Council — 러시아 우주 위협 (2026-01)", url: "https://www.atlanticcouncil.org/wp-content/uploads/2026/01/countering-russian-escalation-in-space.pdf" },
      { label: "ODNI 2026 연례위협평가", url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "북극의 러·중 하이브리드 위협 (GMF·Hybrid CoE, 2026-01)",
        labelEn: "Bracing for a cold front: Russian and Chinese hybrid threat capabilities in the Arctic",
        url: "https://www.gmfus.org/sites/default/files/2026-01/20260121-Hybrid-CoE-Paper-28-Bracing-for-a-cold-front-Assessing-Russian-and-Chinese-strategic-objectives-and-hybrid-threat-capabilities-in-the-Arctic-WEB.pdf",
        source: "GMF · Hybrid CoE",
      },
      {
        labelKo: "러시아 우주 위협 대응 (Atlantic Council, 2026-01)",
        labelEn: "Countering Russian escalation in space",
        url: "https://www.atlanticcouncil.org/wp-content/uploads/2026/01/countering-russian-escalation-in-space.pdf",
        source: "Atlantic Council",
      },
      {
        labelKo: "코스모스 2546 신호 (SINTEF, 2026-10-21)",
        labelEn: "SINTEF measurements trace mysterious signals to Russian satellite",
        url: "https://www.sintef.no/en/latest-news/2026/precise-measurements-from-sintef-revealed-a-russian-satellite/",
        source: "SINTEF",
      },
    ],
  },
  {
    id: "fp-venezuela",
    nameKo: "베네수엘라-가이아나(에세키보)",
    nameEn: "Venezuela–Guyana (Essequibo)",
    lat: 6.5,
    lng: -60.0,
    placeKo: "에세키보·아나코코섬",
    placeEn: "Essequibo / Anacoco Island",
    statusKo: "베네수엘라군이 에세키보 국경 아나코코섬과 구이리아에 병력·장비를 쌓고 2025년 3월 가이아나 배타적경제수역에 군함을 보내 석유시설에 접근했습니다. 2026년 1월 카라카스 작전으로 마두로 대통령이 체포됐다는 보도가 나온 뒤 군부와 무장조직의 태도가 변수입니다.",
    statusEn: "Venezuela has massed troops and equipment at Anacoco Island and Güiria near the Essequibo border, and in March 2025 sent a warship into Guyana's EEZ to approach an oil facility. After reports that Maduro was seized in a US operation in Caracas in January 2026, the stance of the military and armed groups is the open variable.",
    crinkLinkKo: "이란은 모하헤르(Mohajer) 계열 드론을 현지 조립(ANSU 시리즈)하고 정유·희석제 협력으로 원유 생산을 돕습니다. 러시아는 방공(S-300VM·Buk-M2E)과 정치·안보 지원을, 중국은 원유 최대 매수국이자 차관·레이더·이중용도 기술 공급자 역할을 합니다.",
    crinkLinkEn: "Iran supplied Mohajer-series drones assembled locally (ANSU series) and oil-sector support including diluents; Russia provided air defence such as S-300VM and Buk-M2E plus political and security backing; China is a major buyer of Venezuelan crude and a source of loans, radars and dual-use technology.",
    assets: ["oil", "gold", "shipping", "defense"],
    primarySources: [
      { label: "CSIS — 에세키보 압력솥 (2024-05-14)", url: "https://www.csis.org/analysis/essequibo-pressure-cooker-runaway-nationalism-and-maduros-compellence-strategy" },
      { label: "CSIS — 베네수엘라 해군의 가이아나 침범 (2025-03-05)", url: "https://www.csis.org/analysis/what-significance-venezuelas-naval-incursion-guyana" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "에세키보 압력솥 (CSIS, 2024-05-14)",
        labelEn: "The Essequibo Pressure Cooker",
        url: "https://www.csis.org/analysis/essequibo-pressure-cooker-runaway-nationalism-and-maduros-compellence-strategy",
        source: "CSIS",
      },
      {
        labelKo: "베네수엘라 해군의 가이아나 침범 (CSIS, 2025-03-05)",
        labelEn: "What Is the Significance of Venezuela's Naval Incursion into Guyana?",
        url: "https://www.csis.org/analysis/what-significance-venezuelas-naval-incursion-guyana",
        source: "CSIS",
      },
      {
        labelKo: "에세키보 오판과 확전 위험 (CSIS, 2024-02-09)",
        labelEn: "Miscalculation and Escalation over the Essequibo",
        url: "https://www.csis.org/analysis/miscalculation-and-escalation-over-essequibo-new-insights-risks-venezuelas-compellence",
        source: "CSIS",
      },
      {
        labelKo: "미국 작전이 드러낸 베네수엘라 군사장비 실상 (JPost, 2026-01-09)",
        labelEn: "How US gave Iran, China, Russia reality check in Venezuela",
        url: "https://www.jpost.com/defense-and-tech/article-882802",
        source: "The Jerusalem Post",
      },
    ],
  },
  {
    id: "fp-sahel",
    nameKo: "사헬·아프리카의 뿔(말리·수단·에티오피아-에리트레아)",
    nameEn: "Sahel & Horn of Africa (Mali, Sudan, Ethiopia–Eritrea)",
    lat: 15.6,
    lng: 32.5,
    placeKo: "바마코·하르툼·아스마라",
    placeEn: "Bamako / Khartoum / Asmara",
    statusKo: "2026년 4월 말리 반군·지하디스트 공세로 국방장관이 숨지고 러시아 아프리카 군단이 키달에서 밀려났습니다. 수단 내전에서는 러시아가 홍해 포트수단 해군기지 확보를 노리고, 이란 드론이 정부군(SAF)에 공급됩니다. 2026년 말 에티오피아-에리트레아 국경 전운이 다시 높아졌습니다.",
    statusEn: "A coordinated insurgent and jihadist offensive in Mali in April 2026 killed the defence minister and pushed Russia's Africa Corps out of Kidal. In Sudan's civil war Russia seeks a naval base at Port Sudan and Iranian drones reach the army, while Ethiopian–Eritrean border tensions rose again in late 2026.",
    crinkLinkKo: "러시아 아프리카 군단이 말리·니제르·부르키나파소·리비아에서 병력·경호·금광 접근을 늘리고, 이란은 수단 정부군에 드론을 보내며 홍해 서안 거점을 노립니다. 중국은 지부티 기지·항만·광물·차관과 UN 안보리에서의 무기 금수 확대 반대로 영향력을 유지합니다.",
    crinkLinkEn: "Russia's Africa Corps expands troops, guard duties and gold access in Mali, Niger, Burkina Faso and Libya; Iran sends drones to Sudan's army and seeks a foothold on the Red Sea's western shore; China keeps influence through the Djibouti base, ports, minerals, loans and blocking a broader UN arms embargo.",
    assets: ["gold", "oil", "shipping", "defense"],
    primarySources: [
      { label: "CSIS — 말리 공세와 아프리카 군단 (2026-05-05)", url: "https://www.csis.org/analysis/lessons-united-states-militant-attacks-killed-malis-defense-minister" },
      { label: "JISS — 아프리카의 뿔 외국 개입 지도 (2026-01-26)", url: "https://jiss.org.il/en/avrahamov-a-guide-to-foreign-involvement-in-the-horn-of-africa/" },
      { label: "EFD — 수단, 외국 개입의 전장 (2026-10)", url: "https://www.europeandemocracy.eu/wp-content/uploads/2026/10/2026-10-23-EFD-Sudan-Policy-Paper-Final2.pdf" },
    ],
    deepReads: [
      {
        labelKo: "ODNI 2026 연례위협평가 (미 상원 정보위 공개본)",
        labelEn: "2026 Annual Threat Assessment of the U.S. Intelligence Community (Senate Intelligence Committee release)",
        url: "https://www.intelligence.senate.gov/wp-content/uploads/2026/03/ATA-2026-unclassified-16-Mar-FINAL.pdf",
        source: "Senate Intelligence Committee · ODNI",
      },
      {
        labelKo: "말리 공세가 드러낸 아프리카 군단의 한계 (CSIS, 2026-05-05)",
        labelEn: "Lessons for the United States in the Militant Attacks that Killed Mali's Defense Minister",
        url: "https://www.csis.org/analysis/lessons-united-states-militant-attacks-killed-malis-defense-minister",
        source: "CSIS",
      },
      {
        labelKo: "아프리카의 뿔 외국 개입 지도 (JISS, 2026-01-26)",
        labelEn: "A Guide to Foreign Involvement in the Horn of Africa",
        url: "https://jiss.org.il/en/avrahamov-a-guide-to-foreign-involvement-in-the-horn-of-africa/",
        source: "JISS",
      },
      {
        labelKo: "수단, 외국 개입의 전장 (EFD, 2026-10)",
        labelEn: "Sudan as a Battleground for Foreign Interference",
        url: "https://www.europeandemocracy.eu/wp-content/uploads/2026/10/2026-10-23-EFD-Sudan-Policy-Paper-Final2.pdf",
        source: "European Foundation for Democracy",
      },
      {
        labelKo: "러시아의 글로벌 사우스 접근 (Chatham House, 2026-12-10)",
        labelEn: "Russia's outreach to the Global South",
        url: "https://www.chathamhouse.org/sites/default/files/2026-12/2026-12-10-russia-outreach-global-south-sabanadze.pdf",
        source: "Chatham House",
      },
    ],
  },
  {
    id: "fp-cuba-caribbean",
    nameKo: "쿠바·카리브해(관타나모·플로리다 해협)",
    nameEn: "Cuba & Caribbean (Guantánamo · Straits of Florida)",
    lat: 22.0,
    lng: -78.5,
    placeKo: "관타나모·아바나·플로리다 해협",
    placeEn: "Guantánamo / Havana / Straits of Florida",
    statusKo: "2026년 12월 미 국방부는 리키 부리아 장관 비서실장 주재로 남부사령부·합동특수작전사령부(JSOC) 사령관이 참석한 회의를 열어 대쿠바 작전 계획을 검토했습니다. 같은 달 미군이 수주 안에 관타나모만 기지로 수백 명 규모 병력을 보내 훈련한다는 보도가 나왔고, 최근 몇 주간 관타나모행 C-130·C-17 수송기 운항은 직전 2개월 대비 거의 3배로 늘었습니다. 쿠바는 미군 MQ-4C·RC-135 정찰 강화를 공개 비난하며 방위 계획을 고치고 예비군·민병대를 대기시키고 무기를 재배치했으며, 디아스카넬 대통령은 19일 침략 시 \"생지옥\"이 될 것이라고 말하면서도 대화 의지는 남겼습니다. 미 당국자들은 임박한 공격 신호가 아니라고 선을 그었고, 대규모 상륙 침공보다 에너지 봉쇄(쿠바 올해 GDP 약 12% 감소)와 특수작전·훈련 압박을 협상 지렛대로 쓰는 구도라는 분석이 우세합니다.",
    statusEn: "In December 2026 the Pentagon held a meeting chaired by Defense Secretary Pete Hegseth's chief of staff, Rick Buria, with the heads of US Southern Command and Joint Special Operations Command to review plans for a potential operation targeting Cuba. Reports the same month said the US military plans to send potentially hundreds of troops to Guantánamo Bay for training within weeks, and C-130 and C-17 flights to the base nearly tripled over the previous two months. Cuba publicly condemned increased US MQ-4C and RC-135 reconnaissance, updated its defense plans, put reservists and militia on standby and redeployed weapons, while President Díaz-Canel said on 19 December that an invasion would meet a \"ground hell\" but left room for dialogue. US officials cautioned that this is not a sign of imminent action, and analysts assess that energy pressure (Cuba's GDP down about 12% this year) plus special-operations and training leverage is more likely than a large amphibious invasion.",
    crinkLinkKo: "미국 당국자는 정권 교체 목표 가운데 하나로 러시아·중국이 쿠바를 대미 첩보 거점으로 쓰지 못하게 하는 것을 들었다고 NBC가 보도했습니다(2026-12-18). 쿠바는 오랫동안 러시아·중국과 군사·정보 접촉을 유지해 왔고, CSIS는 쿠바의 우방인 러시아·이란·중국이 이번 위기에서 군사적으로 개입할 처지가 아니라고 평가했습니다. 이란·베네수엘라 경로로 쿠바가 어떤 무기를 확보했는지는 공개 확인된 범위가 좁아, 실제 무기 지원 여부는 확인되지 않았습니다.",
    crinkLinkEn: "NBC reported (18 Dec 2026) that one US goal in pressing for regime change is to stop Russia and China using the island as a platform for intelligence against the United States. Cuba has long maintained military and intelligence contacts with Russia and China, and CSIS assesses that Cuba's few friends — Russia, Iran and China — are not in a position to intervene militarily. Public confirmation of what weapons Cuba has received through Iran or Venezuela is limited; actual weapons support is not confirmed.",
    assets: ["shipping", "oil", "defense", "gold"],
    primarySources: [
      { label: "CSIS — 다음 카리브해 위기? 미국의 대쿠바 군사 옵션 (2026-06-03)", url: "https://www.csis.org/analysis/next-caribbean-crisis-assessing-us-military-options-toward-cuba" },
      { label: "ABC News — 미 국방부, 대쿠바 작전 계획 검토 (2026-12-18)", url: "https://abcnews.com/International/pentagon-ramps-military-planning-potential-operation-targeting-cuba/story?id=139050930" },
      { label: "NBC News — 관타나모만에 병력 파견 계획 (2026-12-15)", url: "https://www.nbcnews.com/politics/national-security/us-military-plans-send-troops-guantanamo-bay-pressure-increases-cuba-rcna614743" },
      { label: "연합뉴스 — 미 국방부 특수부대 등 쿠바 군사작전 극비 검토 (2026-12-19)", url: "https://www.yna.co.kr/view/AKR20261219002300087" },
    ],
    deepReads: [
      {
        labelKo: "다음 카리브해 위기? 미국의 대쿠바 군사 옵션 (CSIS, 2026-06-03)",
        labelEn: "The Next Caribbean Crisis? Assessing U.S. Military Options Toward Cuba",
        url: "https://www.csis.org/analysis/next-caribbean-crisis-assessing-us-military-options-toward-cuba",
        source: "CSIS",
      },
      {
        labelKo: "트럼프는 쿠바에 군사 행동을 할 것인가 (Foreign Policy, 2026-12-17)",
        labelEn: "Will Trump Take Military Action in Cuba?",
        url: "https://foreignpolicy.com/2026/12/17/trump-cuba-rubio-military-action-lutnick-nvidia/",
        source: "Foreign Policy",
      },
      {
        labelKo: "미국 수사가 커지는데 쿠바 침공이 올 수 있나 (PolitiFact, 2026-12-18)",
        labelEn: "As US rhetoric against Cuba rises, could an invasion be coming?",
        url: "https://politifact.com/article/2026/dec/18/cuba-trump-us-invasion-military-intervention/",
        source: "PolitiFact",
      },
      {
        labelKo: "트럼프 행정부의 쿠바 압박과 군사 개입 가능성 (Lansing Institute, 2026-12-18)",
        labelEn: "Cuba Under Washington's Pressure: Military Buildup, Prospects for Regime Change and the Risks of International Escalation",
        url: "https://lansinginstitute.org/2026/12/18/cuba-under-washingtons-pressure-military-buildup-prospects-for-regime-change-and-the-risks-of-international-escalation/",
        source: "Robert Lansing Institute",
      },
      {
        labelKo: "트럼프 행정부, 대쿠바 정보 주도 작전 검토 (NBC News, 2026-12-18)",
        labelEn: "Trump administration considering intelligence-led mission against Cuba",
        url: "https://www.nbcnews.com/world/cuba/trump-administration-considering-intelligence-led-mission-cuba-rcna615433",
        source: "NBC News",
      },
    ],
  },
  {
    id: "fp-red-sea-bab-el-mandeb",
    nameKo: "홍해·바브엘만데브 해협",
    nameEn: "Red Sea · Bab el-Mandeb",
    lat: 14.0,
    lng: 42.5,
    placeKo: "바브엘만데브·호데이다·지부티",
    placeEn: "Bab el-Mandeb / Hodeidah / Djibouti",
    statusKo: "예멘 후티는 2026년 7월 20일 사우디·이스라엘·예멘 정부 연계 선박을 겨냥한 선택적 해상 봉쇄를 선언했고, 12월 11일에는 제다항 선박에 떠나라고 요구한 뒤 19일 사우디 홍해 항만 전부를 표적이라고 위협했습니다. 12월 16일 지부티 북동쪽 바브엘만데브 인근에서 탱커 릴락이 피격돼 19명이 구조되고 4명이 실종됐으며(지부티 당국은 7명 실종), 어느 세력도 아직 자처하지 않았습니다. 12월 18일에는 사우디 자잔의 전력 시설 피격이 보도됐습니다. 바브엘만데브 통항은 12월 13~16일 하루 약 24척으로 2023년 평균(약 61척)의 절반에도 못 미치는 수준이며, 사우디 연계 선박을 뺀 상업 선박은 대체로 통과하고 있습니다.",
    statusEn: "Yemen's Houthis declared a selective maritime embargo on 20 July 2026 targeting ships linked to Saudi Arabia, Israel or Yemen's government; on 11 December they told ships to leave Jeddah and on 19 December threatened every Saudi Red Sea port as a target. On 16 December the tanker Lilac was hit about 33 nautical miles northeast of Djibouti near Bab el-Mandeb: 19 people were rescued and 4 are missing (Djibouti says 7), and no group has claimed it. On 18 December an attack on a power facility in Saudi Arabia's Jazan region was reported. Bab el-Mandeb transits were about 24 cargo ships a day on 13–16 December, far below the 2023 average of about 61, and commercial ships other than Saudi-linked ones are generally passing.",
    crinkLinkKo: "미사일·드론의 이란 공급·기술 지원 가능성은 서방·유엔 보고서에서 반복 제기돼 왔으나 이란은 공개적으로 확인하지 않고 있습니다(평가). 후티가 2026년 가을 예멘 홍해 연안 대부분을 장악하고 바브엘만데브 해협 연안까지 압박하는 흐름은 이란의 해상 초크포인트 압박과 맞물려 읽힙니다. 러시아·중국과 후티의 직접 군사 연계는 공개 자료에서 확인되지 않았고, 두 나라는 사우디·이스라엘과 다른 통로를 유지하고 있습니다.",
    crinkLinkEn: "Possible Iranian supply and technical support for Houthi missiles and drones has been raised repeatedly in Western and UN reporting, while Iran neither confirms nor denies it (assessment). The Houthi seizure of most of Yemen's Red Sea coast and pressure on the Bab el-Mandeb approaches fit into Iran's pressure on maritime chokepoints. Direct military ties between Russia or China and the Houthis are not confirmed in public sources, and both keep channels to Saudi Arabia and Israel separate.",
    assets: ["shipping", "oil", "gas", "defense"],
    primarySources: [
      { label: "Forwarder News — 후티, 사우디 홍해 항만 전부 위협 (2026-12-19)", url: "https://www.forwardernews.com/news/2026-12-19-houthis-threaten-saudi-red-sea-ports" },
      { label: "Al Jazeera — 후티 위협 속 바브엘만데브 통항 (2026-12-05)", url: "https://www.aljazeera.com/news/2026/12/5/how-are-ships-getting-through-bab-al-mandeb-despite-houthi-threat" },
      { label: "Red Sea Futures — Red Sea Basin Brief #25 (2026-12-17)", url: "https://redseafutures.substack.com/p/red-sea-brief-25-traffic-returns" },
    ],
    deepReads: [
      {
        labelKo: "후티 위협 속 바브엘만데브는 어떻게 통과되나 (Al Jazeera, 2026-12-05)",
        labelEn: "How are ships getting through Bab al-Mandeb despite Houthi threat?",
        url: "https://www.aljazeera.com/news/2026/12/5/how-are-ships-getting-through-bab-al-mandeb-despite-houthi-threat",
        source: "Al Jazeera",
      },
      {
        labelKo: "홍해 분지 브리프 #25 — 통항 재개와 제다 겨냥 (Red Sea Futures, 2026-12-17)",
        labelEn: "Red Sea Basin Brief #25: Traffic Returns Through the Strait as the Houthis Take Aim at Jeddah",
        url: "https://redseafutures.substack.com/p/red-sea-brief-25-traffic-returns",
        source: "Red Sea Futures",
      },
      {
        labelKo: "후티, 사우디 홍해 항만 전부 위협 (Forwarder News, 2026-12-19)",
        labelEn: "Houthis threaten every Saudi Red Sea port",
        url: "https://www.forwardernews.com/news/2026-12-19-houthis-threaten-saudi-red-sea-ports",
        source: "Forwarder News",
      },
      {
        labelKo: "2026년 후티 선박 공격 전체 기록 (Red Sea Tracker, 2026-12-19 갱신)",
        labelEn: "Houthi Attacks on Ships in 2026: Full Incident Log",
        url: "https://redseatracker.com/houthi-attacks-on-ships-2026/",
        source: "Red Sea Tracker",
      },
    ],
  },
  {
    id: "fp-suwalki-kaliningrad",
    nameKo: "수왈키 회랑·칼리닌그라드",
    nameEn: "Suwałki Gap · Kaliningrad",
    lat: 54.5,
    lng: 21.8,
    placeKo: "수왈키 회랑·칼리닌그라드",
    placeEn: "Suwałki Gap / Kaliningrad",
    statusKo: "수왈키 회랑은 폴란드-리투아니아 국경의 폭 약 60~65km 띠로, 러시아 칼리닌그라드와 벨라루스 사이에 끼어 발트 3국의 유일한 NATO 육상 연결로입니다. 2026년 12월 14일 영국 싱크탱크 Council on Geostrategy는 칼리닌그라드가 장기전을 버틸 발판은 아니지만 이스칸데르·칼리브르·오닉스 등 이중용도 미사일과 해군·전자전으로 NATO의 접근을 늦추는 전진기지라고 평가했습니다. 보고서는 러시아가 고립을 우려할 때 수왈키 회랑을 선제적으로 압박하는 위기를 가장 위험한 경로로 꼽았습니다. 덴마크 군정보국은 2027년 초까지 러시아가 칼리닌그라드와 발트해 주변에 항공기·감시 드론을 더 배치할 가능성이 있다고 봤습니다(Newsweek, 12-17). 개전을 뜻하는 대규모 병력 집결은 공개 자료에서 확인되지 않았습니다.",
    statusEn: "The Suwałki Gap is a 60–65 km strip on the Poland–Lithuania border between Russia's Kaliningrad exclave and Belarus, and the Baltic states' only overland link to the rest of NATO. On 14 December 2026 the UK think tank Council on Geostrategy assessed that Kaliningrad is no platform for a long war but a forward position that can delay NATO with dual-capable Iskander, Kalibr and Oniks missiles, naval forces and electronic warfare. It called a crisis over access to the exclave, with a pre-emptive move against the Suwałki Gap, the most dangerous variant. Danish military intelligence assessed that by early 2027 Russia will probably station more aircraft and surveillance drones around the Baltic Sea and Kaliningrad (Newsweek, 17 December). Public sources show no large troop concentration indicating an imminent offensive.",
    crinkLinkKo: "칼리닌그라드는 러시아 발트함대의 유일한 연중 무빙 항구이자 벨라루스와 함께 NATO 동부 측면을 압박하는 전진 거점입니다. 보고서에는 벨라루스 영토의 러시아군 지원을 받은 11군단의 수왈키 회랑 작전 가능성이 평가로 적혀 있습니다. 중국은 이 권역에서 직접 군사 역할이 확인되지 않습니다.",
    crinkLinkEn: "Kaliningrad is the Russian Baltic Fleet's only year-round ice-free port and, together with Belarus, a forward position pressuring NATO's eastern flank. The report assesses the possibility of a Suwałki Gap action by the 11th Army Corps supported from Belarus. No direct Chinese military role is confirmed in this zone.",
    assets: ["eu-defense", "defense", "gas", "gold", "eurusd"],
    primarySources: [
      { label: "Council on Geostrategy — 칼리닌그라드, 광역 발트에 대한 도전 (2026-12-14)", url: "https://www.geostrategy.org.uk/all-research/kaliningrad-russias-challenge-to-the-wider-baltic/" },
      { label: "Defence24 — 수왈키 회랑, NATO의 핵심 시험대 (2026-12-06)", url: "https://defence24.com/geopolitics/the-suwalki-gap-remains-a-critical-test-for-nato-poland-is-at-the-centre" },
      { label: "Newsweek — 러시아 발트해 군사 증강 (2026-12-17)", url: "https://www.newsweek.com/what-russias-military-buildup-in-the-baltic-sea-means-for-nato-12834486" },
    ],
    deepReads: [
      {
        labelKo: "칼리닌그라드, 광역 발트에 대한 러시아의 도전 (Council on Geostrategy, 2026-12-14)",
        labelEn: "Kaliningrad: Russia's challenge to the Wider Baltic",
        url: "https://www.geostrategy.org.uk/all-research/kaliningrad-russias-challenge-to-the-wider-baltic/",
        source: "Council on Geostrategy",
      },
      {
        labelKo: "NATO 보급선이 수왈키 회랑에 노출됐다는 경고 (UK Defence Journal, 2026-12-07)",
        labelEn: "NATO supply lines exposed at Suwałki Gap, think tank warns",
        url: "https://ukdefencejournal.org.uk/nato-supply-lines-exposed-at-suwalki-gap-think-tank-warns/",
        source: "UK Defence Journal",
      },
      {
        labelKo: "푸틴의 칼리닌그라드 증강과 수왈키 회랑 (GS Centre, 2026-12-10)",
        labelEn: "Putin's Kaliningrad Build-Up and the Suwałki Corridor",
        url: "https://www.gscentre.eu/post/putin-kaliningrad-military-build-up-suwalki-corridor",
        source: "Geopolitical Strategy Centre",
      },
      {
        labelKo: "푸틴은 칼리닌그라드를 증원할 병력이 있나 (Newsweek, 2026-12-17)",
        labelEn: "Does Putin Have the Troops To Reinforce Kaliningrad?",
        url: "https://www.newsweek.com/does-putin-have-the-troops-to-reinforce-kaliningrad-12835057",
        source: "Newsweek",
      },
    ],
  },
  {
    id: "fp-greenland-giuk",
    nameKo: "그린란드·북대서양 GIUK 갭",
    nameEn: "Greenland · North Atlantic GIUK Gap",
    lat: 64.5,
    lng: -40.0,
    placeKo: "그린란드·아이슬란드·영국 간 해로",
    placeEn: "Greenland / Iceland / UK gap",
    statusKo: "미국·덴마크·그린란드는 2026년 9월 22일 기존 1951년 방어협정을 개정·보충하는 새 협정에 서명했고, 그린란드 의회(11월 3일)와 덴마크 의회(11월 19일)가 승인했습니다. 새 협정은 나사르수아크·메스터스비그에 새 미군 방어구역을 두고 피투피크 우주기지 업그레이드를 추진하며, 미국이 그린란드에 골든돔 미사일방어를 구축할 수 있게 했습니다. 12월 7일 상설위원회는 워싱턴에서 이행을 논의했고 새 기지의 규모와 시점은 아직 나오지 않았습니다. 그린란드 총리는 NATO 상설 임무 유치를 추진한다고 밝혔습니다(로이터, 12-9). 덴마크 군정보국은 지난 5년간 그린란드 근해에서 러시아·중국 군함이 확인되지 않았지만, 러시아 북방함대의 핵잠수함 전력이 북극에서 가장 강하다고 평가했습니다(12-18).",
    statusEn: "The United States, Denmark and Greenland signed a new agreement amending the 1951 defense agreement on 22 September 2026; Greenland's parliament approved it on 3 November and Denmark's on 19 November. It provides for new US defense areas at Narsarsuaq and Mestersvig, upgrades to Pituffik Space Base and the option to build the Golden Dome missile-defense system in Greenland. The Permanent Committee discussed implementation in Washington on 7 December, and no size or timeline for the new bases has been given. Greenland's prime minister said he is working to bring a permanent NATO mission to the island (Reuters, 9 December). Danish military intelligence assessed that no Russian or Chinese warships have operated near Greenland for at least five years, while Russia's Northern Fleet has the strongest nuclear-submarine force in the Arctic (18 December).",
    crinkLinkKo: "러시아 북방함대의 핵잠수함은 바렌츠해에 집중돼 있고, GIUK 갭은 그 잠수함이 대서양으로 나가는 통로라는 평가가 유지됩니다. 중국은 국영 선박이 그린란드에서 수백km 떨어져 있다고 덴마크 정보기관이 평가했고, 새 방어협정은 중국의 그린란드 투자와 군사 거점을 막는 조항을 담았습니다. 러시아·중국이 그린란드에서 실제 군사 활동을 한 증거는 공개 자료에서 확인되지 않았습니다.",
    crinkLinkEn: "Russia's Northern Fleet nuclear submarines are concentrated in the Barents Sea, and the GIUK Gap remains the route assessed for them to reach the Atlantic. Danish intelligence assessed that Chinese state vessels have stayed hundreds of kilometres from Greenland, and the new defense agreement includes provisions to block Chinese investment and military footholds in Greenland. Public sources show no evidence of actual Russian or Chinese military activity on Greenland.",
    assets: ["rare-earth", "shipping", "gas", "defense", "gold"],
    primarySources: [
      { label: "Belfer Center — 2026 미·그린란드·덴마크 방어협정 해설 (2026-12-07)", url: "https://www.belfercenter.org/2026-us-greenland-defense-agreement-explained" },
      { label: "주덴마크 미국대사관 — 미·덴마크·그린란드 상설위원회 회의 (2026-12-10)", url: "https://dk.usembassy.gov/us-dk-gl-p-c-2026-meeting/" },
      { label: "Clash Report — 덴마크 정보기관, 그린란드·GIUK 갭 경고 (2026-12-18)", url: "https://clashreport.com/world/articles/danish-intelligence-warns-u-s-interest-in-greenland-will-outlast-trump-qx5qxoll93d" },
    ],
    deepReads: [
      {
        labelKo: "새것으로 만든 옛 틀 — 2026 미·그린란드·덴마크 방어협정 해설 (Belfer Center, 2026-12-07)",
        labelEn: "New from Old: Making Sense of the 2026 U.S.-Greenland-Denmark Defense Agreement",
        url: "https://www.belfercenter.org/2026-us-greenland-defense-agreement-explained",
        source: "Belfer Center",
      },
      {
        labelKo: "그린란드의 역설: 보호의 대가 (Atlas Institute, 2026-12-17)",
        labelEn: "The Greenland Paradox: The Price of Protection",
        url: "https://atlasinstitute.org/the-greenland-paradox-the-price-of-protection/",
        source: "Atlas Institute for International Affairs",
      },
      {
        labelKo: "그린란드, 영구 NATO 임무 추진 (Defence Matters, 2026-12-13)",
        labelEn: "Greenland Seeks Permanent NATO Mission as Washington Leaves Arctic Base Plans Unresolved",
        url: "https://defencematters.eu/greenland-permanent-nato-mission-us-arctic-base-plans/",
        source: "Defence Matters",
      },
      {
        labelKo: "덴마크 정보기관, 그린란드·GIUK 갭 경고 (Clash Report, 2026-12-18)",
        labelEn: "Denmark Intelligence Warns U.S. Greenland Interest Outlasts Trump",
        url: "https://clashreport.com/world/articles/danish-intelligence-warns-u-s-interest-in-greenland-will-outlast-trump-qx5qxoll93d",
        source: "Clash Report",
      },
      {
        labelKo: "미 국방부 초안 북극 전략과 GIUK 갭 분담 압박 (BBC 보도 인용, PiQ Markets, 2026-12-02)",
        labelEn: "Pentagon draft Arctic strategy presses allies to spend more on security",
        url: "https://piqmarkets.com/story/pentagon-draft-arctic-strategy-presses-allies-to-spend-more-on-security",
        source: "PiQ Markets",
      },
    ],
  },
  {
    id: "fp-panama-canal",
    nameKo: "파나마 운하·중미 전략 수로",
    nameEn: "Panama Canal · Central American chokepoint",
    lat: 9.08,
    lng: -79.68,
    placeKo: "파나마 운하·발보아·콜론",
    placeEn: "Panama Canal / Balboa / Colón",
    statusKo: "2026년 12월 5일 피트 헤그세스 미국 국방장관은 레이건 국방포럼에서 미국이 파나마 운하의 통제권을 되찾았고 중국이 더는 항만을 운영하지 않는다고 말했습니다. 파나마 외교부는 12월 7일 운하의 주권·관리·운영은 파나마 국가에만 있다고 반박했습니다. 배경에는 2026년 1월 파나마 대법원의 CK허치슨 계열 파나마항만공사(PCC) 특허 위헌 판결이 있습니다. 국가가 발보아·크리스토발 터미널을 임시 인수했고, CK허치슨은 8월 15억 달러 넘는 중재를 제기했으며, 12월 14일 운하청은 코로살·텔퍼스 신항 터미널 입찰에 유럽 3개사(TiL·APM·CMA CGM)만 후보로 남기고 중국 COSCO·OOCL을 배제했습니다. 파나마는 중국과의 해운협정이 7월 만료돼 갱신 협상 중입니다. 운하 통항은 9월까지 1년간 4.1% 늘어 13,951척을 기록했습니다.",
    statusEn: "On 5 December 2026 US Secretary of War Pete Hegseth said at the Reagan National Defense Forum that the United States had regained control of the Panama Canal and that China no longer runs the ports. Panama's Foreign Ministry countered on 7 December that the canal's sovereignty, administration and operation belong exclusively to Panama. The backdrop is the January 2026 Panamanian Supreme Court ruling voiding the concession of CK Hutchison's Panama Ports Company: the state took over the Balboa and Cristóbal terminals, CK Hutchison filed arbitration claims exceeding $1.5 billion in August, and on 14 December the Canal Authority shortlisted only three European firms (TiL, APM, CMA CGM) for two new terminals, excluding China's COSCO and OOCL. Panama's maritime agreement with China expired in July and renewal talks continue. Canal transits rose 4.1% to 13,951 in the year to September.",
    crinkLinkKo: "중국은 파나마가 타이완에서 외교 전환한 뒤 일대일로와 항만·인프라 투자로 접근했으나, 2026년 1월 특허 무효화 이후 국영기업 투자 중단과 파나마 국적 선박 검사·나포 강화 등 보복 조치를 취했습니다. 미국은 중국의 운하 통제를 막는다는 명분으로 군사 주둔과 접근 협정을 확대했다고 밝혔습니다. 중국은 어떤 국가도 운하를 통제하지 않는다며 파나마 주권을 지지한다는 입장입니다.",
    crinkLinkEn: "After Panama switched recognition from Taiwan, China moved in through Belt and Road and port and infrastructure investment. After the January 2026 court ruling voided the port concession, Beijing halted state-company investment and tightened inspections and detentions of Panamanian-flagged ships. Washington says it expanded its military posture and access agreements to keep China from controlling the canal, while China says no country controls the waterway and supports Panama's sovereignty.",
    assets: ["shipping", "oil", "defense", "gold"],
    primarySources: [
      { label: "Rio Times — 파나마, 헤그세스 운하 통제 주장 반박 (2026-12-08)", url: "https://www.riotimesonline.com/panama-rejects-hegseth-canal-control-claim/" },
      { label: "La Estrella — 중국 대사, 파나마 해운협정 만료·갱신 (2026-12-15)", url: "https://www.laestrella.com.pa/economia/china-fija-postura-sobre-acuerdo-maritimo-con-panama-la-cooperacion-debe-ser-beneficiosa-para-ambos-paises-OI28024831" },
      { label: "FreightWaves — 파나마 신항 터미널 입찰 갈등 (2026-12-17)", url: "https://www.freightwaves.com/news/exclusive-conflict-of-interest-in-panama-terminal-bidding-says-former-fmc-chief" },
    ],
    deepReads: [
      {
        labelKo: "파나마 운하와 먼로주의의 한계 (Georgetown Journal of International Affairs, 2026-08-03)",
        labelEn: "The Panama Canal and the Limits of the Monroe Doctrine",
        url: "https://gjia.georgetown.edu/business-economics/the-panama-canal-and-the-limits-of-the-monroe-doctrine/",
        source: "Georgetown Journal of International Affairs",
      },
      {
        labelKo: "파나마, 헤그세스 운하 통제 주장 반박 (Rio Times, 2026-12-08)",
        labelEn: "Panama Rejects US Claim of Canal Control",
        url: "https://www.riotimesonline.com/panama-rejects-hegseth-canal-control-claim/",
        source: "Rio Times",
      },
      {
        labelKo: "중국 대사, 파나마 해운협정 만료·갱신 입장 (La Estrella, 2026-12-15)",
        labelEn: "China sets out position on maritime agreement with Panama",
        url: "https://www.laestrella.com.pa/economia/china-fija-postura-sobre-acuerdo-maritimo-con-panama-la-cooperacion-debe-ser-beneficiosa-para-ambos-paises-OI28024831",
        source: "La Estrella de Panamá",
      },
      {
        labelKo: "파나마 신항 터미널 입찰 갈등 (FreightWaves, 2026-12-17)",
        labelEn: "'Conflict of interest' for Panama terminal bidders, says former FMC chief",
        url: "https://www.freightwaves.com/news/exclusive-conflict-of-interest-in-panama-terminal-bidding-says-former-fmc-chief",
        source: "FreightWaves",
      },
    ],
  },
  {
    id: "fp-east-china-sea",
    nameKo: "동중국해·센카쿠/오키나와 제1열도선",
    nameEn: "East China Sea · Senkaku / Okinawa (First Island Chain)",
    lat: 27.0,
    lng: 125.0,
    placeKo: "센카쿠 열도·오키나와·이시가키",
    placeEn: "Senkaku Islands / Okinawa / Ishigaki",
    statusKo: "2026년 12월 20일 일본 해상보안청은 센카쿠(중국명 댜오위) 열도 주변 접속수역에서 중국 해경선 4척이 기관포를 단 채 항행하는 것을 확인했습니다. 산케이는 중국 당국 선박 확인이 57일 연속이라고 전했습니다. 12월 6일에는 중국 해경선이 센카쿠 주변 일본 영해에서 일본 어선에 접근하려 하자 해보가 퇴거 요구와 진로 규제로 대응했고, 교도통신은 그해 22번째 영해 침입이라고 보도했습니다. 12월 8일에도 다이쇼도 부근 영해에 중국 해경선 2척이 들어와 나흘째 이어졌습니다. 발포나 충돌은 확인되지 않았습니다.",
    statusEn: "On 20 December 2026 Japan's Coast Guard confirmed four China Coast Guard vessels equipped with autocannons sailing in the contiguous zone around the Senkaku (Chinese: Diaoyu) Islands; Sankei reported this marked 57 consecutive days of Chinese government vessel sightings. On 6 December China Coast Guard ships tried to approach a Japanese fishing boat inside Japan's territorial sea near the Senkakus, and the Japan Coast Guard ordered them to leave and regulated their course; Kyodo reported this was the 22nd territorial-sea intrusion of the year. Two China Coast Guard ships entered the territorial sea near Taisho Island on 8 December, the fourth straight day. No shots or collisions have been confirmed.",
    crinkLinkKo: "중국 해경의 센카쿠 접근은 중국의 해양 주권 주장을 현장에서 실행하는 것입니다. 러시아는 일본과의 영토·제재 마찰 속에 중국 편에 서는 발언을 반복해 왔고, 북한은 2024년 러시아와의 군사 조약을 통해 간접적으로 연동된다는 평가가 있습니다. 동중국해에서 러시아·북한 해군의 직접 활동은 확인되지 않았습니다.",
    crinkLinkEn: "China Coast Guard moves around the Senkakus are the on-water execution of Beijing's maritime sovereignty claim. Russia has repeatedly sided with China in its territorial and sanctions disputes with Japan, and North Korea is assessed to be tied indirectly through its 2024 military treaty with Russia. No direct Russian or North Korean naval activity is confirmed in the East China Sea.",
    assets: ["tsmc", "defense", "shipping", "us-defense", "gold"],
    primarySources: [
      { label: "일본 해상보안청 — 센카쿠 영해 내 중국 해경선 대응 (2026-12-06)", url: "https://www.kaiho.mlit.go.jp/info/topics/post-1370.html" },
      { label: "산케이 — 센카쿠 주변 중국 해경선 57일 연속 (2026-12-20)", url: "https://www.sankei.com/article/20261220-EFSLQMN2HFLNBL4RCJLACHNPW4/" },
      { label: "Jiji Press — 센카쿠 영해에 중국 해경선 2척 (2026-12-08)", url: "https://jen.jiji.com/japan/society/2026120800640/" },
    ],
    deepReads: [
      {
        labelKo: "일본 해상보안청 — 센카쿠 영해 내 중국 해경선 대응 (2026-12-06)",
        labelEn: "Japan Coast Guard — response to China Coast Guard vessels approaching a Japanese fishing boat in the Senkaku territorial sea",
        url: "https://www.kaiho.mlit.go.jp/info/topics/post-1370.html",
        source: "Japan Coast Guard",
      },
      {
        labelKo: "일본 해상보안청 — 센카쿠 열도 접근 상황 월별 집계 (2026-12)",
        labelEn: "Japan Coast Guard — monthly Senkaku Islands approach data (December 2026)",
        url: "https://www.kaiho.mlit.go.jp/mission/senkaku/data_R8_12.pdf",
        source: "Japan Coast Guard",
      },
      {
        labelKo: "중국 해경, 분쟁 수역에서 일본 어선 내쫓아 (Japan Times, 2026-12-06)",
        labelEn: "China Coast Guard expels Japanese fishing boat from disputed waters",
        url: "https://www.japantimes.co.jp/news/2026/12/06/japan/china-expels-japanese-fishing-boat-senkakus/",
        source: "The Japan Times",
      },
      {
        labelKo: "센카쿠 주변 중국 해경선 57일 연속 (산케이, 2026-12-20)",
        labelEn: "Chinese vessels near Senkaku for 57th consecutive day",
        url: "https://www.sankei.com/article/20261220-EFSLQMN2HFLNBL4RCJLACHNPW4/",
        source: "Sankei Shimbun",
      },
      {
        labelKo: "센카쿠 주변 중국 해경선 56일 연속 (산케이, 2026-12-19)",
        labelEn: "Chinese vessels near Senkaku for 56th consecutive day",
        url: "https://www.sankei.com/article/20261219-ZTHCWBYBGVJU5G2OS7RDJE724I/",
        source: "Sankei Shimbun",
      },
    ],
  },
  {
    id: "fp-kashmir-loc",
    nameKo: "카슈미르 LoC·인도-파키스탄",
    nameEn: "Kashmir LoC · India–Pakistan",
    lat: 34.1,
    lng: 74.8,
    placeKo: "통제선(LoC)·스리나가르·무자파라바드",
    placeEn: "Line of Control / Srinagar / Muzaffarabad",
    statusKo: "2026년 12월 20일 파키스탄과 인도는 국경 사건을 두고 서로 외교관을 소환했습니다. 파키스탄은 12월 17일 카수르 부근에서 인도 국경보안대(BSF)가 무장하지 않은 농민을 사살했다고 주장했고, 인도는 국제 국경에서 밀입국 시도가 반복됐다고 맞섰습니다. 12월 12일에는 잠무·카슈미르 삼바 구역에서 BSF가 3~4명 규모 무장조의 침투 시도를 저지하고 국경 부근에서 두 차례 폭발음이 보고됐습니다. 12월 13일 인도군은 카슈미르 통제선(LoC)에서 눈과 짙은 안개로 시야가 좁아진 가운데 고지 순찰과 대침투 그물을 강화했고, 드론 밀수도 감시 대상으로 꼽았습니다. 두 핵보유국은 2025년 5월 충돌과 정전 이후 정식 대화 없이 긴장을 유지하고 있습니다.",
    statusEn: "On 20 December 2026 Pakistan and India summoned each other's diplomats over a border incident. Pakistan said India's Border Security Force shot dead an unarmed farmer near Kasur on 17 December; India said cross-border infiltration attempts from Pakistan have continued. On 12 December the BSF foiled a three-to-four-man infiltration attempt in the Samba sector of Jammu and Kashmir and two blasts were reported near the border. On 13 December the Indian Army tightened high-altitude patrols and the counter-infiltration grid along the Line of Control as snow and dense fog reduced visibility, with drone smuggling also under watch. The two nuclear-armed states remain without formal talks and tense since the May 2025 conflict and ceasefire.",
    crinkLinkKo: "중국은 파키스탄에 무기·투자를 공급하며 인도와의 LAC 대치와 병행해 양면 압박을 유지한다는 평가가 있습니다. 러시아는 인도에 S-400 등 무기를 공급하면서 중국·파키스탄과도 접촉하는 이중 연계를 유지합니다. 북한은 파키스탄과의 전통적 군사·미사일 거래가 보고돼 왔고, 2024년 러시아 조약 뒤에는 간접 연동이라는 평가가 있습니다. 확인된 공동 작전은 없습니다.",
    crinkLinkEn: "China supplies Pakistan with arms and investment while facing India along the LAC, which analysts assess as a two-front pressure. Russia keeps dual ties, supplying India with arms such as the S-400 while keeping contacts with China and Pakistan. North Korea has a history of reported arms and missile dealings with Pakistan and is assessed to be linked indirectly since its 2024 treaty with Russia. No joint operation is confirmed.",
    assets: ["defense", "gold", "oil", "nuclear-power"],
    primarySources: [
      { label: "Al Jazeera — 인도·파키스탄, 국경 사건으로 외교관 소환 (2026-12-20)", url: "https://www.aljazeera.com/news/2026/12/20/pakistan-and-india-summon-diplomats-over-border-incident" },
      { label: "Greater Kashmir — 눈·안개 속 LoC 대침투 그물 강화 (2026-12-13)", url: "https://www.greaterkashmir.com/kashmir/loc-counter-infiltration-grid-tightened-as-snowfall-dense-fog-pose-fresh-challenges-12905434" },
      { label: "Daily Excelsior — 삼바 구역 침투 시도 저지 (2026-12-12)", url: "https://www.dailyexcelsior.com/major-infiltration-attempt-foiled-by-bsf-on-ib-in-samba-sector/" },
    ],
    deepReads: [
      {
        labelKo: "전면전 너머 (SouthAsia, 2026-12-08)",
        labelEn: "Beyond Full-Scale War",
        url: "https://southasia.com.pk/2026/12/08/beyond-full-scale-war/",
        source: "SouthAsia",
      },
      {
        labelKo: "인도-파키스탄, 부딪히면 터지는 관계 (Raksha Anirveda, 2026-12-12)",
        labelEn: "Tripwire Relations Between India and Pakistan",
        url: "https://raksha-anirveda.com/tripwire-relations-between-india-and-pakistan/",
        source: "Raksha Anirveda",
      },
      {
        labelKo: "위기 이후 — 인도와 파키스탄의 세 가지 미래 (CSDR, 2026-07)",
        labelEn: "After the Crisis: Three Futures for India and Pakistan",
        url: "https://csdronline.com/wp-content/uploads/2026/07/After-The-Crisis_CSDR_July-2026.pdf",
        source: "Council for Strategic and Defense Research",
      },
      {
        labelKo: "인도·파키스탄, 국경 사건으로 외교관 소환 (Al Jazeera, 2026-12-20)",
        labelEn: "Pakistan and India summon diplomats over border incident",
        url: "https://www.aljazeera.com/news/2026/12/20/pakistan-and-india-summon-diplomats-over-border-incident",
        source: "Al Jazeera",
      },
      {
        labelKo: "눈·안개 속 LoC 대침투 그물 강화 (Greater Kashmir, 2026-12-13)",
        labelEn: "LoC counter-infiltration grid tightened as snowfall, dense fog pose fresh challenges",
        url: "https://www.greaterkashmir.com/kashmir/loc-counter-infiltration-grid-tightened-as-snowfall-dense-fog-pose-fresh-challenges-12905434",
        source: "Greater Kashmir",
      },
    ],
  },
  {
    id: "fp-south-caucasus",
    nameKo: "남코카서스(아르메니아-아제르바이잔·잔게주르 회랑)",
    nameEn: "South Caucasus (Armenia–Azerbaijan · Zangezur Corridor)",
    lat: 39.7,
    lng: 45.8,
    placeKo: "잔게주르 회랑·스테파나케르트·나히체반",
    placeEn: "Zangezur Corridor / Stepanakert / Nakhchivan",
    statusKo: "2026년 12월 15일 미국·튀르키예·아제르바이잔·아르메니아·카자흐스탄·우즈베키스탄 정상은 마이애미 G20 계기에 TRIPP(트럼프 국제 평화·번영 경로) 선언에 서명했습니다. TRIPP는 아르메니아 남부 시우니크를 지나 아제르바이잔 본토와 나히체반을 잇는 철도·도로로, 오랫동안 잔게주르 회랑으로 불린 구상입니다. 미국이 지분 74%를 갖는 개발회사가 49년간 운영하며 아르메니아 의회는 10월 28일 협정을 비준했고, 11월 23일 시우니크에서 준비 공사가 시작됐습니다. 다만 아르메니아-아제르바이잔 평화조약은 아직 정식 서명되지 않았고, 선언문에는 투자액·운송 목표·개통 시점이 없습니다. 이란은 반대 입장을 반복해 왔습니다. 통제선에서의 교전은 확인되지 않았습니다.",
    statusEn: "On 15 December 2026 the leaders of the United States, Türkiye, Azerbaijan, Armenia, Kazakhstan and Uzbekistan signed a declaration supporting TRIPP (the Trump Route for International Peace and Prosperity) on the sidelines of the G20 in Miami. TRIPP is the rail and road link through Armenia's southern Syunik province connecting mainland Azerbaijan to Nakhchivan, long known as the Zangezur corridor. A development company 74% owned by the US will operate it for 49 years; Armenia's parliament ratified the framework on 28 October and preparatory work began in Syunik on 23 November. The Armenia–Azerbaijan peace treaty is still unsigned, and the declaration sets no investment amount, freight target or opening date. Iran has repeatedly voiced opposition. No fighting on the line of contact has been confirmed.",
    crinkLinkKo: "러시아는 이 지역의 전통적 중재자이자 평화유지군 주둔국이었지만 2023년 이후 나가르노카라바흐에서 밀려났고, TRIPP는 미국이 주도권을 가져가는 구도입니다. 이란은 미국이 자국 북쪽 국경에 거점을 갖는 것과 운송 수익 상실을 우려해 반대 입장을 내놓았습니다. 중국은 중앙아시아 중간 회랑과 연결되는 운송로로서 관심을 보이지만, 남코카서스에서 확인된 중·러 합동 군사 활동은 없습니다.",
    crinkLinkEn: "Russia was the region's traditional mediator and peacekeeping presence but was pushed out of Nagorno-Karabakh after 2023, and TRIPP puts the United States in the lead. Iran opposes the project over a possible US foothold on its northern border and lost transit revenue. China is interested as a link to the Central Asian Middle Corridor, but no joint Chinese–Russian military activity is confirmed in the South Caucasus.",
    assets: ["shipping", "oil", "gas", "gold", "eurusd"],
    primarySources: [
      { label: "Anadolu — 미·튀르키예·아제르바이잔·아르메니아 등 TRIPP 선언 서명 (2026-12-15)", url: "https://www.aa.com.tr/en/turkiye/us-turkiye-azerbaijan-armenia-kazakhstan-uzbekistan-sign-declaration-advancing-tripp-transit-corridor/4160249" },
      { label: "Caspian Post — 미·아제르바이잔 정상회담 이후 TRIPP는 어디로 (2026-12-14)", url: "https://caspianpost.com/analytics/after-the-us-azerbaijan-summit-what-s-next-for-tripp" },
      { label: "아르메니아 총리실 — TRIPP 선언과 메그리 구간 공사 (2026-12-17)", url: "https://www.primeminister.am/en/press-release/item/2026/12/17/Cabinet-meeting/" },
    ],
    deepReads: [
      {
        labelKo: "중간 회랑이 마침내 움직인다 — 의회는 지켜야 한다 (Carnegie, 2026-12-15)",
        labelEn: "The Middle Corridor Is Finally Moving. Congress Should Ensure It Stays That Way.",
        url: "https://carnegieendowment.org/emissary/2026/12/tripp-middle-corridor-armenia-azerbaijan-us-congress",
        source: "Carnegie Endowment for International Peace",
      },
      {
        labelKo: "미·아제르바이잔 정상회담 이후 TRIPP는 어디로 (Caspian Post, 2026-12-14)",
        labelEn: "After the US-Azerbaijan Summit: What's Next for TRIPP?",
        url: "https://caspianpost.com/analytics/after-the-us-azerbaijan-summit-what-s-next-for-tripp",
        source: "Caspian Post",
      },
      {
        labelKo: "아르메니아와 아제르바이잔, TRIPP에 새 파트너 확보 (MREast, 2026-12-17)",
        labelEn: "Armenia and Azerbaijan Gain New Partners for TRIPP",
        url: "https://www.mreast.eu/2026/12/armenia-and-azerbaijan-gain-new-partners-for-tripp/",
        source: "Middle East & Eurasia",
      },
      {
        labelKo: "TRIPP, 광범위한 잔게주르 회랑 사업의 일부가 될 것 (News.am, 2026-12-10)",
        labelEn: "TRIPP will become part of broader 'Zangezur Corridor' project, Azerbaijan presidential representative says",
        url: "https://news.am/en/news/1080471",
        source: "News.am",
      },
    ],
  },
  {
    id: "fp-belarus-north",
    nameKo: "벨라루스·우크라이나 북부 국경",
    nameEn: "Belarus · Northern Ukraine Border",
    lat: 52.0,
    lng: 29.5,
    placeKo: "고멜·체르니히우·키이우 북부",
    placeEn: "Gomel / Chernihiv / northern Kyiv",
    statusKo: "2026년 12월 2일 우크라이나 국경수비대는 벨라루스 영토에서 러시아 공격 드론 중계기가 최근 일주일간 탐지되지 않았고, 벨라루스 쪽 타격군 편성이나 우크라이나 국경 근처 병력·장비 집결, 러시아 추가 배치 징후도 없다고 밝혔습니다. 같은 날 벨라루스 안보회의 서기는 주변 군사정치 상황이 긴장과 확전 경향에 있다고 말했습니다. 12월 1일 벨라루스 수사센터(BIC)는 마힐료우주 크리차우의 옛 비행장에 오레시니크 미사일 훈련·전투 센터와 러시아군이 있다고 보도했고, 12월 18일 우크라이나 전문가들은 내년 합동 훈련 연합 방패가 재배치 은폐에 쓰일 수 있다고 주장했습니다(평가). 공개 자료에서 대규모 북부 전선 집결은 확인되지 않았습니다.",
    statusEn: "On 2 December 2026 Ukraine's State Border Guard Service said no Russian drone relay stations had been detected on Belarusian territory for a week, and there were no signs of a Belarusian strike group being formed, of troops or equipment massing near the Ukrainian border, or of additional Russian deployments to Belarus. The same day Belarus's Security Council state secretary said the military-political situation around the country was marked by tension and a tendency towards escalation. On 1 December the Belarusian Investigative Center reported Russian troops at a former airfield in Krychau, Mahiliou region, linked to an Oreshnik missile training centre, and on 18 December Ukrainian experts said next year's joint Union Shield drills could cover redeployments (assessment). No large northern-front concentration is confirmed in public sources.",
    crinkLinkKo: "벨라루스는 러시아와 연합국가를 이루며 2023년 이후 러시아 전술핵 배치와 오레시니크 미사일 거점이 보도된 곳입니다. 중국은 벨라루스와 철도 동맹을 선언하고 2024년 합동 육상 훈련을 실시한 바 있어 군사·경제 접촉이 이어집니다. 다만 러시아·중국·북한이 벨라루스에서 북부 전선을 위해 합동 작전을 준비한다는 증거는 공개 자료에서 확인되지 않았습니다.",
    crinkLinkEn: "Belarus forms a union state with Russia, and Russian tactical nuclear weapons and an Oreshnik missile site have been reported in the country since 2023. China has declared a railway alliance with Belarus and held joint army drills in 2024, so military and economic contacts continue. Public sources show no evidence that Russia, China and North Korea are preparing a joint northern-front operation from Belarus.",
    assets: ["gas", "eurusd", "defense", "drone"],
    primarySources: [
      { label: "iSANS — 벨라루스 리뷰, 2026-12-07", url: "https://isans.org/analysis/belarus-review/belarus-review-by-isans-december-7-2026.html" },
      { label: "Charter'97 — 우크라이나 국경수비대, 벨라루스 방향 타격군 징후 없음 (2026-12-03)", url: "https://charter97.org/en/news/2026/12/3/707677/" },
      { label: "Apostrophe — 러시아·벨라루스 연합 훈련이 재배치 은폐 가능 (2026-12-18)", url: "https://apostrophe.ua/politics/rosija-mozhe-perekinuti-vijska-blizhche-do-kordoniv-nato-pid-vihljadom-navchan-ekspert.html" },
    ],
    deepReads: [
      {
        labelKo: "벨라루스 리뷰, 2026-12-07 (iSANS)",
        labelEn: "Belarus Review by iSANS — December 7, 2026",
        url: "https://isans.org/analysis/belarus-review/belarus-review-by-isans-december-7-2026.html",
        source: "iSANS",
      },
      {
        labelKo: "루카셴코는 물러섰나 — 벨라루스 방향 타격군 징후 없음 (Charter'97, 2026-12-03)",
        labelEn: "Has Lukashenko Backed Down?",
        url: "https://charter97.org/en/news/2026/12/3/707677/",
        source: "Charter'97",
      },
      {
        labelKo: "모스크바, 벨라루스 부대를 대규모 돌격용으로 준비 중이라는 주장 (Charter'97, 2026-12-05)",
        labelEn: "Moscow Is Preparing Belarusian Units For Large-scale Assaults",
        url: "https://charter97.org/en/news/2026/12/5/707984/",
        source: "Charter'97",
      },
      {
        labelKo: "러시아·벨라루스 연합 훈련이 재배치 은폐에 쓰일 수 있다는 전문가 분석 (Apostrophe, 2026-12-18)",
        labelEn: "Russia–Belarus joint drills could cover a redeployment, expert says",
        url: "https://apostrophe.ua/politics/rosija-mozhe-perekinuti-vijska-blizhche-do-kordoniv-nato-pid-vihljadom-navchan-ekspert.html",
        source: "Apostrophe",
      },
    ],
  },
  {
    id: "fp-drc-great-lakes",
    nameKo: "콩고(DRC) 동부·대호수 광물 지대",
    nameEn: "Eastern DRC · Great Lakes minerals",
    lat: -2.0,
    lng: 28.8,
    placeKo: "고마·북키부·루바야",
    placeEn: "Goma / North Kivu / Rubaya",
    statusKo: "2026년 10월 전 대통령 조제프 카빌라가 구 반군 M23과 콩고강 연합(AFC)을 묶은 FRN을 출범시킨 뒤 콩고민주공화국(DRC) 동부 교전이 여러 전선에서 커졌습니다. 11월 말 FRN은 남키부 루지지 평원을 따라 우비라 방향으로 기습 공세를 펼쳐 여러 마을과 DRC-부룬디 공동전진기지를 장악했고, 우비라 북쪽 35km에 새 전선을 열었습니다. 암네스티 인터내셔널은 M23/FRN이 북·남키부의 수십 개 수공 광산을 장악하고 루바야 콜탄 광산(세계 콜탄의 약 15%) 등에서 채굴·수출을 통제한다고 보고했습니다(12-1). 유엔 전문가단은 남키부에 8,000~10,000명, 북키부에 6,000~8,000명 규모의 르완다군이 활동한다고 추정했고, EU는 12월 11일 르완다 광물청장을 제재했습니다. 코발트·구리 생산은 계속 늘어 DRC 구리 수출은 상반기 172만 톤으로 사상 최대를 기록했습니다.",
    statusEn: "Fighting in eastern Democratic Republic of the Congo (DRC) has escalated on several fronts since former President Joseph Kabila launched the FRN in October 2026, a coalition combining the former M23 rebels and the Alliance Fleuve Congo (AFC). In late November the FRN launched a lightning offensive down the Ruzizi Plain towards Uvira, seizing several towns and a DRC–Burundi forward base and opening a new front 35 km north of Uvira. Amnesty International reported on 1 December that M23/FRN controls dozens of artisanal mines in North and South Kivu, including the Rubaya coltan mine (about 15% of world coltan). UN experts estimate 8,000–10,000 Rwandan troops in South Kivu and 6,000–8,000 in North Kivu, and the EU sanctioned Rwanda's mining board chief on 11 December. DRC copper exports hit a record 1.72 million tonnes in the first half.",
    crinkLinkKo: "중국 기업은 DRC 코발트·구리 광산과 가공의 최대 구매국이자 투자자로, 이 지역 광물 공급망의 핵심입니다. 미국은 2026년 10월 M23 지원을 이유로 르완다 국방부를 제재하며 워싱턴 협정 이행을 압박했고, 핵심광물 비축을 위해 DRC 구리를 반입했습니다. 러시아 아프리카 군단은 말리·중앙아프리카공화국 등에 주둔하지만 DRC 동부에서의 직접 활동은 확인되지 않았습니다.",
    crinkLinkEn: "Chinese firms are the largest buyers and investors in DRC cobalt and copper mines and processing, sitting at the centre of the region's mineral supply chain. The US sanctioned Rwanda's defence ministry in October 2026 for backing M23 and pressed for implementation of the Washington Accords, and it has taken DRC copper into a critical-minerals stockpile. Russia's Africa Corps operates in Mali and the Central African Republic, but no direct presence is confirmed in eastern DRC.",
    assets: ["critical-minerals", "rare-earth", "us-defense", "gold"],
    primarySources: [
      { label: "Africa Center — 말하면서 싸운다: 확대되는 반군 연합 (2026-12-18)", url: "https://africacenter.org/spotlight/expanding-rebel-coalition-congo/" },
      { label: "Critical Threats — 콩고 전쟁 안보 리뷰, 2026-12-18", url: "https://www.criticalthreats.org/briefs/congo-war-security-review/december-18-2026" },
      { label: "Amnesty International — M23/FRN 통제 광산의 인권 침해 (2026-12-01)", url: "https://www.amnesty.eu/news/drc-rights-violations-in-m23-frn-controlled-mines-demand-urgent-eu-action/" },
    ],
    deepReads: [
      {
        labelKo: "말하면서 싸운다 — 확대되는 반군 연합과 DRC 평화·안보 전망 (Africa Center, 2026-12-18)",
        labelEn: "Talking While Fighting: An Expanding Rebel Coalition and the Implications for Peace and Security in the DRC",
        url: "https://africacenter.org/spotlight/expanding-rebel-coalition-congo/",
        source: "Africa Center for Strategic Studies",
      },
      {
        labelKo: "콩고 전쟁 안보 리뷰, 2026-12-18 (Critical Threats)",
        labelEn: "Congo War Security Review, December 18, 2026",
        url: "https://www.criticalthreats.org/briefs/congo-war-security-review/december-18-2026",
        source: "Critical Threats",
      },
      {
        labelKo: "우리는 놀러 온 게 아니다 — M23의 수공 광산 학대와 콜탄·금 밀반출 (Amnesty, 2026-12-01)",
        labelEn: "DRC: Rights violations in M23/FRN-controlled mines demand urgent EU action",
        url: "https://www.amnesty.eu/news/drc-rights-violations-in-m23-frn-controlled-mines-demand-urgent-eu-action/",
        source: "Amnesty International",
      },
      {
        labelKo: "EU, 콩고 광물 문제로 르완다 광물청장 제재 (Kivu Post, 2026-12-14)",
        labelEn: "EU Targets Rwanda's Mining Chief Over Congo Minerals",
        url: "https://kivupost.com/article/eu-targets-rwanda-s-mining-chief-over-congo-minerals",
        source: "Kivu Post",
      },
      {
        labelKo: "DRC, 워싱턴 협정 이행 주장하며 르완다의 새 공세 비난 (IntelliNews, 2026-12-04)",
        labelEn: "DR Congo says it has kept Washington Accords pledges and drawn US investment, accuses Rwanda of new offensive",
        url: "https://www.intellinews.com/dr-congo-says-it-has-kept-washington-accords-pledges-and-drawn-us-investment-accuses-rwanda-of-new-offensive-491179/",
        source: "IntelliNews",
      },
    ],
  },
  {
    id: "fp-central-asia-caspian",
    nameKo: "중앙아시아·카스피해 회랑",
    nameEn: "Central Asia · Caspian Corridor",
    lat: 41.5,
    lng: 55.0,
    placeKo: "카스피해·악타우·투르크멘바시",
    placeEn: "Caspian Sea / Aktau / Türkmenbaşy",
    statusKo: "유럽연합은 2026년 12월 17일 제22차 대러 제재 패키지 법을 채택해 러시아 경유 운송 금지 품목 9개를 추가했습니다. 카자흐스탄 등 중앙아시아 화물이 러시아 우회로로 쓰는 중간 회랑(트랜스카스피아)의 부담이 커지지만, 카자흐 원유의 카스피 파이프라인 컨소시엄(CPC) 운송에는 예외가 남았습니다. 카자흐 수출 원유의 80% 이상은 여전히 러시아를 거쳐 흑해 노보로시스크로 나가며, 11월 CPC 선적량은 흑해 악천후로 전월 대비 약 26% 줄었습니다. 같은 달 카자흐·우즈베키스탄은 미국 주도의 TRIPP(중간 회랑) 선언에 서명하며 연 1,100만 톤 이상 화물 이동과 3억 5,000만 달러 이상 투자를 약속했습니다. 카스피해는 수위 하강과 페리 부족으로 병목이 남아 있습니다.",
    statusEn: "On 17 December 2026 the EU adopted its 22nd sanctions package against Russia, adding nine product codes to the list banned from transit through Russia. That increases pressure on the Trans-Caspian route (the Middle Corridor) used by Central Asian cargo to bypass Russia, while Kazakh crude shipped through the Caspian Pipeline Consortium (CPC) keeps an exemption. More than 80% of Kazakhstan's oil exports still go through Russia to Novorossiysk on the Black Sea, and November CPC loadings fell about 26% from October on bad Black Sea weather. The same month Kazakhstan and Uzbekistan signed the US-led TRIPP declaration, pledging at least 11 million tonnes of annual freight and over $350 million in investment. The Caspian still has bottlenecks from falling water levels and limited ferry capacity.",
    crinkLinkKo: "중국은 중간 회랑의 최대 발신국이자 중앙아시아 에너지·광물의 주요 투자자입니다. 러시아는 중앙아시아를 자국 경유로 묶어 두려 하며, 카스피해 경유 러시아 곡물 수출처럼 제재 우회로로도 쓰이고 있습니다. 이란은 카스피해 해저 파이프라인 협정 비준을 아직 마치지 않았고, 러시아-중국-이란의 중앙아시아 영향력 경쟁이 이어집니다. 확인된 군사 충돌은 없습니다.",
    crinkLinkEn: "China is the largest origin of Middle Corridor freight and a major investor in Central Asian energy and minerals. Russia wants to keep Central Asia tied to its transit network and is also using the Caspian as a sanctions workaround, including for grain exports. Iran has not yet ratified the Caspian seabed pipeline agreement, and Russian, Chinese and Iranian competition for influence in Central Asia continues. No military clash is confirmed.",
    assets: ["oil", "gas", "shipping", "critical-minerals", "gold"],
    primarySources: [
      { label: "Eurasianet — TRIPP가 카스피해를 건너며 중앙아시아에 미국의 원전 진출 (2026-12-16)", url: "https://eurasianet.org/as-tripp-goes-trans-caspian-us-makes-nuclear-inroads-in-central-asia" },
      { label: "Forwarder News — EU 22차 대러 제재, 중앙아시아 화물 경유 금지 확대 (2026-12-18)", url: "https://www.forwardernews.com/news/2026-12-17-eu-russia-package-widens-transit-ban" },
      { label: "Central Asia Wire — EU 에너지 제재에도 카자흐 원유·CPC 예외 유지 (2026-12-18)", url: "https://centralasiawire.com/articles/eus-new-russia-energy-bans-leave-a-carve-out-for-kazakh-crude-and-the-cpc-pipeline" },
    ],
    deepReads: [
      {
        labelKo: "카스피해 교차로 (IDD 정책보고서, 2026-12-09)",
        labelEn: "The Caspian Junction",
        url: "https://idd.az/media/2026/12/09/idd_policy_paper_jahangir_earasli.pdf?v=1.1",
        source: "Institute for Development and Diplomacy",
      },
      {
        labelKo: "TRIPP가 카스피해를 건너며 중앙아시아에 미국의 원전 진출 (Eurasianet, 2026-12-16)",
        labelEn: "As TRIPP goes trans-Caspian, US makes nuclear inroads in Central Asia",
        url: "https://eurasianet.org/as-tripp-goes-trans-caspian-us-makes-nuclear-inroads-in-central-asia",
        source: "Eurasianet",
      },
      {
        labelKo: "EU 22차 대러 제재, 중앙아시아 화물 경유 금지 확대 (Forwarder News, 2026-12-18)",
        labelEn: "EU 22nd Russia package is law: ports named, and a transit ban that reaches Central Asia cargo",
        url: "https://www.forwardernews.com/news/2026-12-17-eu-russia-package-widens-transit-ban",
        source: "Forwarder News",
      },
      {
        labelKo: "EU 에너지 제재에도 카자흐 원유·CPC 예외 유지 (Central Asia Wire, 2026-12-18)",
        labelEn: "EU's new Russia energy bans leave a carve-out for Kazakh crude and the CPC pipeline",
        url: "https://centralasiawire.com/articles/eus-new-russia-energy-bans-leave-a-carve-out-for-kazakh-crude-and-the-cpc-pipeline",
        source: "Central Asia Wire",
      },
    ],
  },
];
