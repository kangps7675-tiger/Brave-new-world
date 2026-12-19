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
export const CRINK_TAB_GLYPH = { diplomacy: "🤝", nuclear: "☢️" } as const;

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
  | "eurusd";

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
];

export function crinkAssetById(id: CrinkAssetId): CrinkAssetDef | undefined {
  return CRINK_ASSETS.find((a) => a.id === id);
}

/* ── 카드 공통 ─────────────────────────────────────────────── */

export type CrinkPrimarySource = { label: string; url: string };

export type CrinkCardKind =
  | "nuclear"
  | "missile"
  | "cyber"
  | "maritime"
  | "sabotage"
  | "chip"
  | "leadership";

export const CRINK_CARD_KIND_LABEL: Record<CrinkCardKind, { ko: string; en: string }> = {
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
    quakeKm: 25,
    keywords: ["yongbyon", "nyongbyon", "영변", "녕변"],
    assets: ["defense", "krwusd"],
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
    keywords: ["fujian", "푸젠함", "푸젠", "type 003", "aircraft carrier", "항공모함", "carrier"],
    assets: ["tsmc", "defense"],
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
    keywords: ["taiwan strait", "대만해협", "대만 해협", "adiz", "방공식별구역", "pla aircraft", "인민해방군", "중국군"],
    assets: ["tsmc", "defense", "shipping"],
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
    keywords: ["matsu", "마쭈", "kinmen", "진먼", "subsea cable", "해저케이블", "해저 케이블", "taiwan cable", "통신선"],
    assets: ["tsmc", "shipping"],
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
    keywords: ["severodvinsk", "세베로드빈스크", "sevmash", "세브마시", "yasen", "야센", "submarine", "잠수함", "북방함대"],
    assets: ["defense"],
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
    quakeKm: 150,
    keywords: ["novaya zemlya", "노바야젬랴", "노바야 젬랴", "mityushikha", "미추시하", "nuclear test", "핵시험", "로가체보", "rogachevo"],
    assets: ["defense", "gold"],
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
    keywords: ["baltic", "발트", "nord stream", "노르트스트림", "estlink", "에스트링크", "balticconnector", "케이블", "cable", "gps jamming", "gps 교란", "gps 스푸핑", "칼리닌그라드", "에스토니아", "핀란드"],
    assets: ["gas", "defense", "shipping"],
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
    quakeKm: 25,
    keywords: ["natanz", "나탄즈", "enrichment", "농축", "centrifuge", "원심분리기"],
    assets: ["oil", "defense", "gold"],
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
    quakeKm: 30,
    keywords: ["pickaxe", "kolang", "콜랑", "픽액스", "karkas", "카르카스"],
    assets: ["oil", "defense"],
    confirmedKo: "2026년 11월 센티널-2 위성사진에 콜랑가즈라 산의 터널 입구와 도로가 담겼습니다.",
    confirmedEn: "A November 2026 Sentinel-2 image shows tunnel entrances and roads at Kuh-e Kolang Gaz La.",
    unconfirmedKo: "시설 용도와 핵 관련 여부는 IAEA·이란 당국의 확인이 없으면 미확인입니다. 좌표는 공개 위치 기준 근사치입니다.",
    unconfirmedEn: "The facility's purpose and nuclear link remain unconfirmed without IAEA or Iranian confirmation; coordinates are approximate.",
    primarySources: [
      { label: "Copernicus Sentinel-2 이미지 (Wikimedia Commons)", url: "https://commons.wikimedia.org/wiki/File:Pickaxe_Mountain_(Kuh-e_Kolang_Gaz_La),_Sentinel-2,_2026-11-27.png" },
      { label: "IAEA — Iran", url: "https://www.iaea.org/newscenter/focus/iran" },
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
    keywords: ["kharg", "하르그", "khark", "oil terminal", "원유 수출", "tanker", "유조선"],
    assets: ["oil", "shipping"],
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
    quakeKm: 25,
    keywords: ["bushehr", "부셰르", "nuclear power plant", "원자력발전소"],
    assets: ["oil", "defense"],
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
    assets: ["tsmc", "defense"],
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
    assets: ["defense", "oil"],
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
    assets: ["oil", "gas"],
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
    assets: ["defense", "krwusd"],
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
    issueId: "crink-bloc",
  },
];

export function crinkCardById(id: string): CrinkWatchCard | undefined {
  return CRINK_WATCH_CARDS.find((c) => c.id === id);
}

/* ── 외교 · 이합집산 · 협상 채널 ──────────────────────────── */

export type CrinkDiplomacySide = "cooperate" | "fracture" | "west-channel" | "western-fissure";

export const CRINK_DIPLOMACY_SIDE_LABEL: Record<CrinkDiplomacySide, { ko: string; en: string }> = {
  cooperate: { ko: "공조", en: "Alignment" },
  fracture: { ko: "균열", en: "Friction" },
  "west-channel": { ko: "서방 접점", en: "West channel" },
  "western-fissure": { ko: "서방 내부 균열", en: "Intra-Western fissure" },
};

/** 「외교 · 이합집산 · 협상 채널」 탭의 3축 — 화면과 테스트가 같은 순서를 공유한다 */
export const CRINK_DIPLOMACY_AXES: readonly {
  id: "crink" | "west-channel" | "western-fissure";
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
];

export type CrinkDiplomacyCard = {
  id: string;
  side: CrinkDiplomacySide;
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
    keywords: ["china iran", "중국 이란", "중이", "iran oil china", "이란 원유", "teapot", "티폿", "산둥", "shandong"],
    assets: ["oil", "shipping", "gold"],
    confirmedKo: "중국은 이란산 원유의 주요 매수국이며, 이란과 25년 협력 협정을 맺었습니다.",
    confirmedEn: "China is a major buyer of Iranian oil and signed a 25-year cooperation agreement with Iran.",
    unconfirmedKo: "할인율·결제 경로·티폿 정유소의 수입량은 공식 통계가 없으면 미확인입니다.",
    unconfirmedEn: "Discounts, payment channels and teapot refinery volumes stay unconfirmed without official statistics.",
    primarySources: [
      { label: "EIA — Iran", url: "https://www.eia.gov/international/analysis/country/IRN" },
      { label: "CSIS ChinaPower", url: "https://chinapower.csis.org/" },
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
    keywords: ["us china", "미중", "미·중", "biden xi", "trump xi", "핫라인", "hotline", "apg", "정상회담", "trade talks", "무역 협상"],
    assets: ["tsmc", "krwusd", "oil"],
    confirmedKo: "미국과 중국은 2023년 우드사이드와 2024년 APEC에서 정상회담을 열고 군사 소통 복구에 합의했습니다.",
    confirmedEn: "The US and China held summits at Woodside in 2023 and APEC in 2024 and agreed to restore military communication.",
    unconfirmedKo: "핫라인이 실제로 어느 수준까지 복구됐는지는 양국 발표로 확인되는 범위까지만 적습니다.",
    unconfirmedEn: "How far the hotline has actually been restored is recorded only as far as both governments confirm.",
    primarySources: [
      { label: "The White House", url: "https://www.whitehouse.gov/" },
      { label: "중국 외교부", url: "https://www.fmprc.gov.cn/eng/" },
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
    assets: ["eurusd", "eu-defense", "us-defense", "shipping"],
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
    assets: ["eu-defense", "eurusd", "us-defense", "gas"],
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
