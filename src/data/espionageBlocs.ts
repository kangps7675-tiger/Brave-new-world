/**
 * 「첩보전」 탭 데이터 — 3대 진영(서방 · 중립지대 · 반서방) 정보기관과 공개 방첩·사이버·막후 중재 사례.
 *
 * 규칙 (2026-12-20, 강필성 승인):
 *  - 현직 수장은 2026-12-20 기준 공개 자료로 확인된 사람만 적는다. 확인하지 못하면 null 로 두고 화면이 「미확인」으로 그린다.
 *  - 사례마다 1차 원문(정부 보도자료·검찰·법원·국방부·재무부·CISA·공식 방송) 링크를 단다.
 *  - 기소·수사 단계의 내용은 「확인된 사실」과 「미확인 · 경계」를 나눠 적는다. 유죄 판결이 아닌 것을 판결처럼 쓰지 않는다.
 *  - 사진은 Wikimedia Commons 에서 라이선스와 주소를 확인한 파일만 쓴다(2026-12-20 HTTP 200 확인).
 */
import {
  AI_CYBER_ATTRIBUTION_NOTE,
  classifyAiCyber,
  type AiCyberHit,
} from "@/lib/aiCyber";

export type EspionageLocalized = { ko: string; en: string };
export type EspionageBlocId = "west" | "neutral" | "antiwest";
export type EspionageCategoryId = "counterintel" | "cyber" | "mediation" | "verify";

export type EspionageBloc = {
  id: EspionageBlocId;
  label: EspionageLocalized;
  short: EspionageLocalized;
  accent: string;
  summary: EspionageLocalized;
};

export type EspionageCategory = {
  id: EspionageCategoryId;
  label: EspionageLocalized;
  hint: EspionageLocalized;
};

export type EspionagePhoto = {
  src: string;
  alt: EspionageLocalized;
  credit: string;
  license: string;
  pageUrl: string;
};

export type EspionageSource = {
  label: EspionageLocalized;
  org: string;
  date?: string;
  url: string;
};

export type EspionageAgency = {
  id: string;
  abbr: string;
  name: EspionageLocalized;
  country: EspionageLocalized;
  bloc: EspionageBlocId;
  /** 현직 수장. 확인하지 못하면 null → 화면에 「미확인」 */
  chief: string | null;
  chiefSince?: string;
  chiefSourceUrl?: string;
  chiefNote?: EspionageLocalized;
  role: EspionageLocalized;
  note?: EspionageLocalized;
};

export type EspionageHub = {
  id: string;
  name: EspionageLocalized;
  country: EspionageLocalized;
  lat: number;
  lng: number;
  note: EspionageLocalized;
};

export type EspionageGlobeTarget = {
  lat: number;
  lng: number;
  label: EspionageLocalized;
};

export type EspionageCard = {
  id: string;
  bloc: EspionageBlocId;
  category: EspionageCategoryId;
  /** 사건·발표 기준일 (YYYY-MM-DD) */
  date: string;
  title: EspionageLocalized;
  summary: EspionageLocalized;
  agencies: string[];
  photo: EspionagePhoto;
  verified: EspionageLocalized[];
  unverified: EspionageLocalized[];
  sources: EspionageSource[];
  hubId?: string;
  globe: EspionageGlobeTarget;
};

/** 자료 확인일 — 화면에 그대로 찍는다 */
export const ESPIONAGE_AS_OF = "2026-12-20";

export const ESPIONAGE_BLOCS: readonly EspionageBloc[] = [
  {
    id: "west",
    label: { ko: "서방 정보기관", en: "Western services" },
    short: { ko: "서방", en: "West" },
    accent: "#22d3ee",
    summary: {
      ko: "미국·영국·이스라엘·프랑스·독일·한국의 대외·대내 정보기관. 방첩 적발과 기관 수장의 공개 발언이 확인되는 쪽이다.",
      en: "Foreign and domestic services of the US, UK, Israel, France, Germany and South Korea, where counterintelligence cases and public statements by chiefs are on the record.",
    },
  },
  {
    id: "neutral",
    label: { ko: "중립지대 정보기관", en: "Swing & mediator services" },
    short: { ko: "중립지대", en: "Neutral" },
    accent: "#f59e0b",
    summary: {
      ko: "어느 진영에도 붙지 않고 양쪽에 창구를 둔 정보기관. 포로 교환·휴전 중재와 기술 협상이 이들 거점에서 열린다.",
      en: "Services that keep channels open to both sides. Prisoner swaps, ceasefire mediation and technical talks run through these hubs.",
    },
  },
  {
    id: "antiwest",
    label: { ko: "반서방 정보기관", en: "Adversary services" },
    short: { ko: "반서방", en: "Adversary" },
    accent: "#f87171",
    summary: {
      ko: "러시아·중국·북한·이란의 군사·민간 정보기관. 사이버 작전과 유럽 내 방해 공작, 해외 파견 인력이 공개 문서로 드러난 쪽이다.",
      en: "Military and civilian services of Russia, China, North Korea and Iran, where cyber operations, sabotage in Europe and overseas networks appear in public records.",
    },
  },
] as const;

export const ESPIONAGE_CATEGORIES: readonly EspionageCategory[] = [
  {
    id: "counterintel",
    label: { ko: "방첩/적발", en: "Counterintelligence" },
    hint: { ko: "체포·기소·유죄 판결·적발", en: "Arrests, charges, convictions, disruption" },
  },
  {
    id: "cyber",
    label: { ko: "사이버", en: "Cyber" },
    hint: {
      ko: "국가 연계 해킹·경유망·IT 인력 파견·AI 악용",
      en: "State-linked hacking, relay networks, IT worker schemes and AI abuse",
    },
  },
  {
    id: "mediation",
    label: { ko: "막후 중재", en: "Back-channel mediation" },
    hint: { ko: "포로 교환·휴전·핵 협상 창구", en: "Prisoner swaps, ceasefires, nuclear talks" },
  },
  {
    id: "verify",
    label: { ko: "근거 확인", en: "Source check" },
    hint: { ko: "수장·조직·공개 문서로 확인되는 것", en: "Leadership, structure and what public records confirm" },
  },
] as const;

const photo = (
  src: string,
  alt: EspionageLocalized,
  credit: string,
  license: string,
  pageUrl: string,
): EspionagePhoto => ({ src, alt, credit, license, pageUrl });

const PHOTOS = {
  cia: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Aerial_view_of_CIA_headquarters%2C_Langley%2C_Virginia_14760v.jpg/960px-Aerial_view_of_CIA_headquarters%2C_Langley%2C_Virginia_14760v.jpg",
    { ko: "미국 버지니아주 랭글리 CIA 본부 항공 사진", en: "Aerial view of CIA headquarters, Langley, Virginia" },
    "Carol M. Highsmith",
    "Public domain",
    "https://commons.wikimedia.org/wiki/File:Aerial_view_of_CIA_headquarters,_Langley,_Virginia_14760v.jpg",
  ),
  fbi: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/FBI_Headquarters_-_J._Edgar_Hoover_Building_%2853840035941%29_b.jpg/960px-FBI_Headquarters_-_J._Edgar_Hoover_Building_%2853840035941%29_b.jpg",
    { ko: "워싱턴 J. 에드거 후버 FBI 본부 청사", en: "J. Edgar Hoover FBI Building, Washington, D.C." },
    "Wikimedia Commons contributor",
    "CC BY 2.0",
    "https://commons.wikimedia.org/wiki/File:FBI_Headquarters_-_J._Edgar_Hoover_Building_(53840035941)_b.jpg",
  ),
  mi6: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/SIS_Building%2C_Vauxhall_Cross_-_geograph.org.uk_-_4541871.jpg/960px-SIS_Building%2C_Vauxhall_Cross_-_geograph.org.uk_-_4541871.jpg",
    { ko: "런던 복스홀 교차로 영국 비밀정보국(SIS) 청사", en: "SIS Building at Vauxhall Cross, London" },
    "Richard Cooke",
    "CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:SIS_Building,_Vauxhall_Cross_-_geograph.org.uk_-_4541871.jpg",
  ),
  mi5: photo(
    "https://upload.wikimedia.org/wikipedia/commons/9/96/View_of_Thames_House_from_Millbank.jpg",
    { ko: "밀뱅크에서 본 템스 하우스(MI5 본부)", en: "Thames House (MI5 headquarters) from Millbank" },
    "Security Service",
    "OGL v1.0",
    "https://commons.wikimedia.org/wiki/File:View_of_Thames_House_from_Millbank.jpg",
  ),
  bnd: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Zentrale_des_Bundesnachrichtendienst%2C_Berlin.jpg/960px-Zentrale_des_Bundesnachrichtendienst%2C_Berlin.jpg",
    { ko: "베를린 독일 연방정보국(BND) 본부", en: "BND headquarters in Berlin" },
    "Kleihues",
    "CC BY-SA 4.0",
    "https://commons.wikimedia.org/wiki/File:Zentrale_des_Bundesnachrichtendienst,_Berlin.jpg",
  ),
  dgse: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/Boulevard_Mortier%2C_141.jpg/960px-Boulevard_Mortier%2C_141.jpg",
    { ko: "파리 모르티에 대로 141번지 프랑스 대외안보총국(DGSE) 청사", en: "141 Boulevard Mortier, Paris, DGSE headquarters" },
    "Tangopaso",
    "Public domain",
    "https://commons.wikimedia.org/wiki/File:Boulevard_Mortier,_141.jpg",
  ),
  nsa: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/National_Security_Agency_headquarters%2C_Fort_Meade%2C_Maryland.jpg/960px-National_Security_Agency_headquarters%2C_Fort_Meade%2C_Maryland.jpg",
    { ko: "메릴랜드주 포트 미드 미국 국가안보국(NSA) 본부", en: "National Security Agency headquarters, Fort Meade, Maryland" },
    "National Security Agency",
    "Public domain",
    "https://commons.wikimedia.org/wiki/File:National_Security_Agency_headquarters,_Fort_Meade,_Maryland.jpg",
  ),
  lubyanka: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Lubyanka_Building.jpg/960px-Lubyanka_Building.jpg",
    { ko: "모스크바 루뱐카 청사(FSB 본부)", en: "Lubyanka Building, Moscow (FSB headquarters)" },
    "A.Savin",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:Lubyanka_Building.jpg",
  ),
  dubai: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/90/Burj_Khalifa_%28worlds_tallest_building%29_and_the_Dubai_skyline_%2825781049892%29.jpg/960px-Burj_Khalifa_%28worlds_tallest_building%29_and_the_Dubai_skyline_%2825781049892%29.jpg",
    { ko: "부르즈 할리파와 두바이 스카이라인", en: "Burj Khalifa and the Dubai skyline" },
    "imran sha",
    "CC BY 2.0",
    "https://commons.wikimedia.org/wiki/File:Burj_Khalifa_(worlds_tallest_building)_and_the_Dubai_skyline_(25781049892).jpg",
  ),
  doha: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/The_Pearl_Marina_in_Nov_2013.jpg/960px-The_Pearl_Marina_in_Nov_2013.jpg",
    { ko: "도하 펄 마리나", en: "The Pearl Marina, Doha" },
    "Alex Sergeev",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:The_Pearl_Marina_in_Nov_2013.jpg",
  ),
  istanbul: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Historical_peninsula_and_modern_skyline_of_Istanbul.jpg/960px-Historical_peninsula_and_modern_skyline_of_Istanbul.jpg",
    { ko: "이스탄불 역사 반도와 현대 스카이라인", en: "Historical peninsula and modern skyline of Istanbul" },
    "Hunanuk",
    "CC0",
    "https://commons.wikimedia.org/wiki/File:Historical_peninsula_and_modern_skyline_of_Istanbul.jpg",
  ),
  ankara: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Ankara_from_bus_station.jpg/960px-Ankara_from_bus_station.jpg",
    { ko: "앙카라 시내 전경", en: "Ankara city view" },
    "Cisse.abba",
    "CC BY-SA 4.0",
    "https://commons.wikimedia.org/wiki/File:Ankara_from_bus_station.jpg",
  ),
  vienna: photo(
    "https://upload.wikimedia.org/wikipedia/commons/2/24/Vereinte_Nationen_in_Wien.jpg",
    { ko: "빈 유엔 도시(IAEA 본부가 있는 건물)", en: "Vienna International Centre, home of the IAEA" },
    "Wikimedia Commons contributor",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:Vereinte_Nationen_in_Wien.jpg",
  ),
  newdelhi: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Forecourt%2C_Rashtrapati_Bhavan_-_1.jpg/960px-Forecourt%2C_Rashtrapati_Bhavan_-_1.jpg",
    { ko: "뉴델리 라슈트라파티 바반 앞마당", en: "Forecourt of Rashtrapati Bhavan, New Delhi" },
    "Ronakshah1990",
    "CC BY-SA 4.0",
    "https://commons.wikimedia.org/wiki/File:Forecourt,_Rashtrapati_Bhavan_-_1.jpg",
  ),
  singapore: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Marina_Bay_Sands_%28I%29.jpg/960px-Marina_Bay_Sands_%28I%29.jpg",
    { ko: "싱가포르 마리나 베이 샌즈", en: "Marina Bay Sands, Singapore" },
    "Wikimedia Commons contributor",
    "CC BY 4.0",
    "https://commons.wikimedia.org/wiki/File:Marina_Bay_Sands_(I).jpg",
  ),
  leipzig: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/-CancelLEJ_-_Leipzig_Halle_%289_7_2021%29_%2851308141612%29.jpg/960px--CancelLEJ_-_Leipzig_Halle_%289_7_2021%29_%2851308141612%29.jpg",
    { ko: "라이프치히/할레 공항 활주로", en: "Leipzig/Halle Airport apron" },
    "Stay Group",
    "CC BY 2.0",
    "https://commons.wikimedia.org/wiki/File:-CancelLEJ_-_Leipzig_Halle_(9_7_2021)_(51308141612).jpg",
  ),
  mss: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/China_Ministry_of_State_Security_insignia.png/960px-China_Ministry_of_State_Security_insignia.png",
    { ko: "중국 국가안전부 휘장", en: "Insignia of China's Ministry of State Security" },
    "Ministry of State Security of the PRC",
    "Public domain",
    "https://commons.wikimedia.org/wiki/File:China_Ministry_of_State_Security_insignia.png",
  ),
  pyongyang: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/The_Mansudae_Housing_Complex_and_Ryugyong_Hotel_in_the_distance_%2811641467033%29.jpg/960px-The_Mansudae_Housing_Complex_and_Ryugyong_Hotel_in_the_distance_%2811641467033%29.jpg",
    { ko: "평양 만수대 주택 단지와 멀리 보이는 류경호텔", en: "Mansudae housing complex and Ryugyong Hotel, Pyongyang" },
    "Clay Gilliland",
    "CC BY-SA 2.0",
    "https://commons.wikimedia.org/wiki/File:The_Mansudae_Housing_Complex_and_Ryugyong_Hotel_in_the_distance_(11641467033).jpg",
  ),
  tehran: photo(
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/North_of_Tehran_Skyline_view.jpg/960px-North_of_Tehran_Skyline_view.jpg",
    { ko: "테헤란 북부 스카이라인", en: "North Tehran skyline" },
    "Ninara",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:North_of_Tehran_Skyline_view.jpg",
  ),
} as const;

export const ESPIONAGE_AGENCIES: readonly EspionageAgency[] = [
  // ── 서방 ──────────────────────────────────────────────────────────────
  {
    id: "cia",
    abbr: "CIA",
    name: { ko: "미국 중앙정보국", en: "Central Intelligence Agency" },
    country: { ko: "미국", en: "United States" },
    bloc: "west",
    chief: "John L. Ratcliffe",
    chiefSince: "2025-01-23",
    chiefSourceUrl: "https://www.cia.gov/about/director-of-cia",
    role: { ko: "해외 첩보(HUMINT) · 비밀공작 · 동맹 기관 연락", en: "Foreign HUMINT, covert action and liaison with partner services" },
  },
  {
    id: "nsa",
    abbr: "NSA",
    name: { ko: "미국 국가안보국", en: "National Security Agency" },
    country: { ko: "미국", en: "United States" },
    bloc: "west",
    chief: "Gen. Joshua M. Rudd",
    chiefSince: "2026-03-20",
    chiefSourceUrl: "https://www.nsa.gov/about/leadership/",
    chiefNote: { ko: "사이버사령부 사령관 겸임", en: "Also commands U.S. Cyber Command" },
    role: { ko: "신호정보(SIGINT) · 사이버 작전", en: "Signals intelligence and cyber operations" },
  },
  {
    id: "mi6",
    abbr: "MI6 · SIS",
    name: { ko: "영국 비밀정보국", en: "Secret Intelligence Service" },
    country: { ko: "영국", en: "United Kingdom" },
    bloc: "west",
    chief: "Blaise Metreweli",
    chiefSince: "2025-10-01",
    chiefSourceUrl: "https://www.sis.gov.uk/about-us/our-chief/",
    chiefNote: { ko: "18대 국장, 첫 여성 C. 취임은 2025-06 발표", en: "18th Chief, the first woman in the post; announced June 2025" },
    role: { ko: "해외 첩보 · 비밀공작", en: "Foreign intelligence and covert action" },
  },
  {
    id: "mi5",
    abbr: "MI5",
    name: { ko: "영국 보안국", en: "Security Service (MI5)" },
    country: { ko: "영국", en: "United Kingdom" },
    bloc: "west",
    chief: "Sir Ken McCallum",
    chiefSince: "2020-04",
    chiefSourceUrl: "https://www.mi5.gov.uk/about-us/director-general",
    role: { ko: "국내 방첩 · 대테러", en: "Domestic counterintelligence and counterterrorism" },
  },
  {
    id: "mossad",
    abbr: "Mossad",
    name: { ko: "이스라엘 대외정보국", en: "Institute for Intelligence and Special Operations" },
    country: { ko: "이스라엘", en: "Israel" },
    bloc: "west",
    chief: "Roman Gofman",
    chiefSince: "2026-06-02",
    chiefSourceUrl: "https://en.wikipedia.org/wiki/Roman_Gofman",
    chiefNote: { ko: "대법원 기각 뒤 취임, 언론 보도 기준", en: "Took office after the High Court cleared the appointment; press reports" },
    role: { ko: "해외 첩보 · 표적 작전", en: "Foreign intelligence and targeted operations" },
  },
  {
    id: "dgse",
    abbr: "DGSE",
    name: { ko: "프랑스 대외안보총국", en: "Directorate-General for External Security" },
    country: { ko: "프랑스", en: "France" },
    bloc: "west",
    chief: "Nicolas Lerner",
    chiefSince: "2024-01-09",
    chiefSourceUrl: "https://www.dgse.gouv.fr/en/get-to-know-us/who-are-we",
    role: { ko: "해외 첩보 · 경제 안보 · 반첩보", en: "Foreign intelligence, economic security and counterespionage" },
  },
  {
    id: "bnd",
    abbr: "BND",
    name: { ko: "독일 연방정보국", en: "Federal Intelligence Service" },
    country: { ko: "독일", en: "Germany" },
    bloc: "west",
    chief: "Martin Jäger",
    chiefSince: "2025-09-15",
    chiefSourceUrl: "https://www.bnd.bund.de/DE/Der_BND/Leitung/leitung_node.html",
    role: { ko: "해외 첩보 · 상황 평가", en: "Foreign intelligence and situation assessments" },
  },
  {
    id: "nis",
    abbr: "NIS",
    name: { ko: "대한민국 국가정보원", en: "National Intelligence Service" },
    country: { ko: "대한민국", en: "South Korea" },
    bloc: "west",
    chief: "강금실",
    chiefSince: "2026-12-19",
    chiefSourceUrl: "https://www.yna.co.kr/view/AKR20261219029400001",
    chiefNote: {
      ko: "청문보고서 없이 임명. 국정원 홈페이지 인사말은 직전 원장 기준으로 남아 있음",
      en: "Appointed without a hearing report; the NIS site greeting still names the previous chief",
    },
    role: { ko: "대북 · 해외 정보 · 방첩 · 산업보안", en: "North Korea, foreign intelligence, counterintelligence and industrial security" },
  },

  // ── 중립지대 ──────────────────────────────────────────────────────────
  {
    id: "raw",
    abbr: "RAW",
    name: { ko: "인도 대외정보국", en: "Research and Analysis Wing" },
    country: { ko: "인도", en: "India" },
    bloc: "neutral",
    chief: "Parag Jain",
    chiefSince: "2025-07-01",
    chiefSourceUrl: "https://www.newsonair.gov.in/parag-jain-appointed-new-raw-chief-for-two-year-term/",
    role: { ko: "해외 첩보 · 대테러 · 대중·대파 정보", en: "Foreign intelligence, counterterrorism and regional collection" },
  },
  {
    id: "mit",
    abbr: "MİT",
    name: { ko: "튀르키예 국가정보기구", en: "National Intelligence Organization" },
    country: { ko: "튀르키예", en: "Türkiye" },
    bloc: "neutral",
    chief: "İbrahim Kalın",
    chiefSince: "2023-06-05",
    chiefSourceUrl: "https://mit.gov.tr/baskan.html",
    role: { ko: "해외·국내 첩보, 막후 중재 창구", en: "Foreign and domestic intelligence; back-channel mediator" },
  },
  {
    id: "gip",
    abbr: "GIP",
    name: { ko: "사우디 정보총국", en: "General Intelligence Presidency" },
    country: { ko: "사우디아라비아", en: "Saudi Arabia" },
    bloc: "neutral",
    chief: "Khalid bin Ali Al-Humaidan",
    chiefSince: "2015-01",
    chiefSourceUrl: "https://en.wikipedia.org/wiki/General_Intelligence_Presidency",
    chiefNote: { ko: "공식 웹사이트 발표가 없어 공개 자료·보도 기준", en: "No official site; listed from public records and press" },
    role: { ko: "해외 첩보 · 지역 중재", en: "Foreign intelligence and regional mediation" },
  },
  {
    id: "uae",
    abbr: "UAE",
    name: { ko: "아랍에미리트 국가안보보좌관실", en: "UAE National Security Adviser's Office" },
    country: { ko: "아랍에미리트", en: "United Arab Emirates" },
    bloc: "neutral",
    chief: "셰이크 타눈 빈 자예드 알 나히얀",
    chiefSince: "2016",
    chiefSourceUrl: "https://uaecabinet.ae/en/details/news/president-names-tahnoun-bin-zayed-as-national-security-advisor",
    chiefNote: {
      ko: "국가안보보좌관. 국가안전보장회의 사무총장은 알리 알 샴시(2023-01~). 연방 정보기관장 이름은 공개되지 않음",
      en: "National Security Adviser; Ali Al Shamsi is Secretary-General of the Supreme Council for National Security since Jan 2023. Federal service chiefs are not named publicly",
    },
    role: { ko: "중재 · 대외 안보 채널", en: "Mediation and foreign security channel" },
  },
  {
    id: "qatar",
    abbr: "QSS",
    name: { ko: "카타르 국가안보국", en: "Qatar State Security" },
    country: { ko: "카타르", en: "Qatar" },
    bloc: "neutral",
    chief: "Khalfan bin Ali Al Kaabi",
    chiefSince: "2024-11-12",
    chiefSourceUrl: "https://www.qna.org.qa/en/News-Area/News/2024-11/12/0037-hh-the-amir-issues-amiri-decision-appointing%C2%A0head-of-state-security",
    role: { ko: "국가안보 · 하마스·탈레반 등 막후 협상 창구", en: "State security; mediation channel with Hamas, the Taliban and others" },
  },
  {
    id: "sid",
    abbr: "SID",
    name: { ko: "싱가포르 안보정보국", en: "Security and Intelligence Division" },
    country: { ko: "싱가포르", en: "Singapore" },
    bloc: "neutral",
    chief: null,
    chiefSourceUrl: "https://www.mindef.gov.sg/news-and-events/latest-releases/5sep26-fs/",
    chiefNote: {
      ko: "정부가 현직 국장 이름을 공개하지 않음. 2026년 60주년 자료도 전임자만 밝힘",
      en: "The government does not name the serving director; the 2026 anniversary release named only former directors",
    },
    role: { ko: "해외 첩보 · 전략 평가", en: "Foreign intelligence and strategic assessments" },
  },

  // ── 반서방 ────────────────────────────────────────────────────────────
  {
    id: "gru",
    abbr: "GRU",
    name: { ko: "러시아 총참모부 정보총국", en: "Main Directorate of the General Staff" },
    country: { ko: "러시아", en: "Russia" },
    bloc: "antiwest",
    chief: "Adm. Igor Kostyukov",
    chiefSince: "2018-11",
    chiefSourceUrl: "https://www.congress.gov/crs-product/IF12865",
    role: { ko: "군사 첩보 · 사보타주 · 특수전", en: "Military intelligence, sabotage and special operations" },
  },
  {
    id: "svr",
    abbr: "SVR",
    name: { ko: "러시아 대외정보국", en: "Foreign Intelligence Service" },
    country: { ko: "러시아", en: "Russia" },
    bloc: "antiwest",
    chief: "Sergei Naryshkin",
    chiefSince: "2016-10",
    chiefSourceUrl: "http://www.svr.gov.ru/history/dirs.htm",
    role: { ko: "민간 해외 첩보", en: "Civilian foreign intelligence" },
  },
  {
    id: "fsb",
    abbr: "FSB",
    name: { ko: "러시아 연방보안국", en: "Federal Security Service" },
    country: { ko: "러시아", en: "Russia" },
    bloc: "antiwest",
    chief: "Alexander Bortnikov",
    chiefSince: "2008-05-12",
    chiefSourceUrl: "https://www.congress.gov/crs-product/IF12865",
    chiefNote: {
      ko: "2026-09 재편설이 보도됐지만 공식 발령은 확인되지 않음",
      en: "Reorganization reports in September 2026 remain unconfirmed by decree",
    },
    role: { ko: "방첩 · 국내 보안 · 국경 · 구소련권 대외 작전", en: "Counterintelligence, domestic security, border guard and operations in the former USSR" },
  },
  {
    id: "mss",
    abbr: "MSS",
    name: { ko: "중국 국가안전부", en: "Ministry of State Security" },
    country: { ko: "중국", en: "China" },
    bloc: "antiwest",
    chief: "Chen Yixin",
    chiefSince: "2022-10-30",
    chiefSourceUrl: "http://chinapeace.gov.cn/chinapeace/c100007/2026-03/20/content_12830447.shtml",
    role: { ko: "대외 첩보 · 방첩 · 정치 보안", en: "Foreign intelligence, counterintelligence and political security" },
  },
  {
    id: "isf",
    abbr: "PLA 정보지원부대",
    name: { ko: "중국 인민해방군 정보지원부대", en: "PLA Information Support Force" },
    country: { ko: "중국", en: "China" },
    bloc: "antiwest",
    chief: "Lt. Gen. Bi Yi",
    chiefSince: "2024-04-19",
    chiefSourceUrl: "http://www.news.cn/20240419/3892ef6f2a0340538ad13c9b85afe98b/c.html",
    chiefNote: {
      ko: "2024년 전략지원부대를 대신해 창설된 독립 병종",
      en: "Independent arm created in 2024, replacing the Strategic Support Force",
    },
    role: { ko: "군 네트워크 · 정보체계 지원", en: "Military network and information-system support" },
  },
  {
    id: "rgb",
    abbr: "정찰정보총국",
    name: { ko: "북한 정찰정보총국(옛 정찰총국)", en: "Reconnaissance General Bureau" },
    country: { ko: "북한", en: "North Korea" },
    bloc: "antiwest",
    chief: "리창호",
    chiefSince: "2022-06",
    chiefSourceUrl: "https://nkinfo.unikorea.go.kr/nkp/prsn/view.do?prsnMngNo=2307",
    chiefNote: {
      ko: "국정원은 2026-09 국회 보고에서 정찰총국을 정찰정보총국으로 확대 개편하고 방첩 기능을 강화했다고 밝힘",
      en: "NIS told the National Assembly in Sept 2026 that it was expanded into the Reconnaissance General Bureau with stronger counterintelligence",
    },
    role: { ko: "대외 첩보 · 해외 작전 · 방첩", en: "Foreign intelligence, overseas operations and counterintelligence" },
  },
  {
    id: "mois",
    abbr: "MOIS",
    name: { ko: "이란 정보부", en: "Ministry of Intelligence" },
    country: { ko: "이란", en: "Iran" },
    bloc: "antiwest",
    chief: null,
    chiefSourceUrl: "https://agsi.org/analysis/waiting-for-the-intelligence-minister/",
    chiefNote: {
      ko: "2026-03-18 에스마일 하티브 사망 뒤 대행 장관이 맡지만 이름은 비공개",
      en: "An unnamed acting minister has run the ministry since Esmaeil Khatib was killed on 18 March 2026",
    },
    role: { ko: "국내·해외 첩보 · 방첩", en: "Domestic and foreign intelligence, counterintelligence" },
  },
  {
    id: "irgc",
    abbr: "IRGC 정보기구",
    name: { ko: "이란 혁명수비대 정보기구", en: "IRGC Intelligence Organization" },
    country: { ko: "이란", en: "Iran" },
    bloc: "antiwest",
    chief: null,
    chiefSourceUrl: "https://english.aawsat.com/world/5308515-mystery-shrouds-leadership-iran%E2%80%99s-intelligence-agencies",
    chiefNote: {
      ko: "2026-04 마지드 카데미 사망 뒤 영구 수장이 공개되지 않음",
      en: "No permanent chief has been named since Majid Khademi was killed in April 2026",
    },
    role: { ko: "혁명수비대 정보 · 해외 작전", en: "IRGC intelligence and overseas operations" },
  },
] as const;

export const ESPIONAGE_HUBS: readonly EspionageHub[] = [
  {
    id: "istanbul",
    name: { ko: "이스탄불", en: "Istanbul" },
    country: { ko: "튀르키예", en: "Türkiye" },
    lat: 41.0082,
    lng: 28.9784,
    note: {
      ko: "러시아·우크라이나 협상 트랙과 포로 교환 논의가 열린 도시",
      en: "Venue for the Russia–Ukraine talks track and prisoner-swap talks",
    },
  },
  {
    id: "dubai",
    name: { ko: "두바이 · 아부다비", en: "Dubai · Abu Dhabi" },
    country: { ko: "아랍에미리트", en: "UAE" },
    lat: 25.2048,
    lng: 55.2708,
    note: {
      ko: "UAE 중재 창구. 러우 포로 교환과 3자 회담은 아부다비에서 열림",
      en: "UAE mediation hub; the Russia–Ukraine swaps and trilateral talks were held in Abu Dhabi",
    },
  },
  {
    id: "vienna",
    name: { ko: "빈", en: "Vienna" },
    country: { ko: "오스트리아", en: "Austria" },
    lat: 48.2082,
    lng: 16.3738,
    note: {
      ko: "IAEA 본부. 이란 핵 프로그램 기술 협상이 열리는 장소",
      en: "Home of the IAEA; venue for technical talks on Iran's nuclear programme",
    },
  },
  {
    id: "doha",
    name: { ko: "도하", en: "Doha" },
    country: { ko: "카타르", en: "Qatar" },
    lat: 25.2854,
    lng: 51.531,
    note: {
      ko: "가자 휴전·인질 협상 중재 창구",
      en: "Mediation hub for the Gaza ceasefire and hostage talks",
    },
  },
  {
    id: "singapore",
    name: { ko: "싱가포르", en: "Singapore" },
    country: { ko: "싱가포르", en: "Singapore" },
    lat: 1.3521,
    lng: 103.8198,
    note: {
      ko: "SID가 자리한 도시. 아시아 안보 대화가 열리는 곳",
      en: "Seat of the SID and host of Asia's defence dialogue",
    },
  },
] as const;

export const ESPIONAGE_CARDS: readonly EspionageCard[] = [
  // ── 서방 ──────────────────────────────────────────────────────────────
  {
    id: "us-navy-mss",
    bloc: "west",
    category: "counterintel",
    date: "2026-01-12",
    title: { ko: "미 해군 수병, 중국 정보 장교에게 함정 매뉴얼을 넘기다", en: "A US Navy sailor sold ship manuals to a Chinese intelligence officer" },
    summary: {
      ko: "미 해군 수병이던 웨이진차오가 2022년 소셜미디어로 중국 정보 장교에게 포섭돼 함정 기술 매뉴얼을 넘겼고, 2026년 1월 징역 200개월을 선고받았다.",
      en: "Former US Navy sailor Jinchao Wei was recruited via social media in 2022, sold warship technical manuals to a Chinese intelligence officer and was sentenced to 200 months in January 2026.",
    },
    agencies: ["cia", "nsa"],
    photo: PHOTOS.fbi,
    verified: [
      {
        ko: "2026-01-12 샌디에이고 연방법원이 웨이진차오(당시 25세)에게 징역 200개월을 선고했다.",
        en: "A San Diego federal court sentenced Jinchao Wei, 25, to 200 months in prison on 12 January 2026.",
      },
      {
        ko: "2025년 8월 배심원단은 간첩 음모·간첩·수출 통제 위반 등 6개 혐의로 유죄를 평결했다.",
        en: "In August 2025 a jury convicted him on six counts, including conspiracy to commit espionage, espionage and export-control violations.",
      },
      {
        ko: "검찰에 따르면 2022-02-14 소셜미디어로 접근한 중국 정보 장교는 18개월 동안 1만 2천 달러 넘게 지불하고 약 60점의 기술·운용 매뉴얼을 받았다.",
        en: "Prosecutors said the officer who approached him on 14 February 2022 paid more than $12,000 over 18 months and received about 60 technical and operating manuals.",
      },
    ],
    unverified: [
      {
        ko: "판결은 확정됐지만, 피고에게 접근한 정보 장교의 소속 부서와 신원은 공개되지 않았다.",
        en: "The conviction is final, but the intelligence officer's service component and identity have not been made public.",
      },
    ],
    sources: [
      {
        label: { ko: "미 해군 수병 200개월 선고 보도자료", en: "US Navy sailor sentenced to 200 months" },
        org: "DOJ · 남부 캘리포니아 검찰",
        date: "2026-01-12",
        url: "https://www.justice.gov/usao-sdca/pr/us-navy-sailor-sentenced-more-16-years-spying-china",
      },
      {
        label: { ko: "MSS 비밀 정보망 적발·기소", en: "Two charged as PRC government agents" },
        org: "DOJ · 공공기획국",
        date: "2025-06-30",
        url: "https://www.justice.gov/opa/pr/justice-department-charges-two-individuals-acting-agents-prc-government",
      },
    ],
    globe: { lat: 32.7157, lng: -117.1611, label: { ko: "샌디에이고 해군기지", en: "Naval Base San Diego" } },
  },
  {
    id: "uk-iran-proxy",
    bloc: "west",
    category: "counterintel",
    date: "2026-12-17",
    title: { ko: "MI5와 반테러 경찰, 이란 IRGC의 대리 감시조를 걸러내다", en: "MI5 and counterterrorism police caught an IRGC proxy surveillance team" },
    summary: {
      ko: "런던에서 이란 언론인과 변호사를 미행·촬영한 두 남성이 혁명수비대(IRGC)를 도운 혐의로 2026년 12월 징역 9년과 4년을 선고받았다.",
      en: "Two men who tracked and filmed Iranian journalists and a lawyer in London were jailed for nine years and four years in December 2026 for assisting the IRGC.",
    },
    agencies: ["mi5", "mi6"],
    photo: PHOTOS.mi5,
    verified: [
      {
        ko: "2026-12-17 런던 올드베일리에서 모스타파 세파반드(41)에게 징역 9년, 파르하드 마네시(46)에게 징역 4년이 선고됐다.",
        en: "On 17 December 2026 the Old Bailey sentenced Mostafa Sepahvand, 41, to nine years and Farhad Manesh, 46, to four years.",
      },
      {
        ko: "영국 반테러 경찰은 이 수사가 경찰과 MI5의 공동 수사였다고 공개적으로 확인했다.",
        en: "Counter Terrorism Policing confirmed on the record that the investigation was joint with MI5.",
      },
      {
        ko: "검찰에 따르면 세파반드는 이란 측에 15만 파운드를 받고 표적을 처리하겠다는 메시지를 보냈다.",
        en: "Prosecutors said Sepahvand messaged his handler in Iran asking for £150,000 to finish off a target.",
      },
    ],
    unverified: [
      {
        ko: "BBC는 MI5가 IRGC 쿠드스군 840부대 소속 장교를 추적해 사건이 시작됐다고 보도했다. 법원에서 공식 확인된 내용은 아니다.",
        en: "The BBC reported that MI5 started the case while monitoring an IRGC Quds Force Unit 840 officer; that is not an official court finding.",
      },
      {
        ko: "이란 대사관은 영국 정부의 이란 연루 주장을 부인했다.",
        en: "Iran's embassy rejected the British government's assertion of Iranian state involvement.",
      },
    ],
    sources: [
      {
        label: { ko: "이란 첩보 혐의 13년형 선고", en: "Two men convicted of spying for Iran jailed" },
        org: "Metropolitan Police",
        date: "2026-12-17",
        url: "https://news.met.police.uk/news/two-men-convicted-of-spying-for-iran-jailed-for-total-of-13-years-516245",
      },
      {
        label: { ko: "기자·변호사 스파이 혐의 유죄", en: "Two men guilty of spying for Iran" },
        org: "영국 검찰청(CPS)",
        date: "2026-11-12",
        url: "https://www.cps.gov.uk/national-news/news/two-men-who-spied-journalists-and-lawyer-guilty-spying-behalf-iran",
      },
      {
        label: { ko: "MI5가 막은 런던 암살 기도", en: "How MI5 stopped an Iran plot in London" },
        org: "BBC",
        date: "2026-12-17",
        url: "https://www.bbc.co.uk/news/articles/cqz0kvd457r4o",
      },
    ],
    globe: { lat: 51.5074, lng: -0.1278, label: { ko: "런던", en: "London" } },
  },
  {
    id: "de-hanning",
    bloc: "west",
    category: "counterintel",
    date: "2026-10-06",
    title: { ko: "독일 BND 전 수장 하닝, 정보 유출 혐의로 체포", en: "Former BND chief Hanning arrested on suspicion of leaking secrets" },
    summary: {
      ko: "1998~2005년 BND를 이끈 아우구스트 하닝과 전 비서실장이 비밀 문서를 빼돌린 혐의로 2026년 10월 체포돼 구속됐다.",
      en: "August Hanning, who led the BND from 1998 to 2005, and his former chief of staff were arrested and detained in October 2026 over leaked classified documents.",
    },
    agencies: ["bnd"],
    photo: PHOTOS.bnd,
    verified: [
      {
        ko: "연방검찰은 2026-10-06 하닝과 전 비서실장 만프레트 D.를 체포했고, 법원은 10월 6~7일 구속영장을 집행했다.",
        en: "Federal prosecutors arrested Hanning and his former chief of staff Manfred D. on 6 October 2026; the judge enforced arrest warrants on 6–7 October.",
      },
      {
        ko: "연방검찰에 따르면 만프레트 D.는 BND 원장 비서실장으로 일하며 약 2,000건의 내부 문서를 하닝에게 넘긴 혐의를 받는다.",
        en: "Prosecutors allege Manfred D., while chief of staff to BND presidents, passed up to 2,000 internal documents to Hanning.",
      },
      {
        ko: "하닝은 1998년 12월부터 2005년 11월까지 BND 원장을 지냈다.",
        en: "Hanning served as BND president from December 1998 to November 2005.",
      },
    ],
    unverified: [
      {
        ko: "연방검찰이 밝힌 것은 혐의(국가기밀 정찰, 국가반역 미수, 정보기관 대리 활동)이고 유죄 판결이 아니다.",
        en: "The federal prosecutor has stated suspicions (reconnaissance of state secrets, attempted treason, intelligence agent activity), not a conviction.",
      },
      {
        ko: "연계 국가는 연방검찰이 공식 지정하지 않았다. 보도들은 '제3국·외국 정보기관'으로만 적었다.",
        en: "Prosecutors did not officially name a country; reports refer only to a third power and a foreign intelligence service.",
      },
    ],
    sources: [
      {
        label: { ko: "하닝·만프레트 D. 구속영장 집행", en: "Arrest warrants executed against Hanning and Manfred D." },
        org: "독일 연방검찰",
        date: "2026-10-07",
        url: "https://www.generalbundesanwalt.de/SharedDocs/Pressemitteilungen/DE/2026/Pressemitteilung-vom-07-10-2026-2.html",
      },
      {
        label: { ko: "중국 정보기관 협력 혐의 부부 체포", en: "Couple arrested on suspicion of working for a Chinese service" },
        org: "독일 연방검찰",
        date: "2026-05-20",
        url: "https://www.generalbundesanwalt.de/SharedDocs/Pressemitteilungen/DE/2026/Pressemitteilung-vom-20-05-2026.html",
      },
      {
        label: { ko: "BND 원장 하이브리드 위협 청문 발언", en: "BND president on hybrid threats at parliamentary hearing" },
        org: "BND 보도자료",
        date: "2026-10-05",
        url: "https://www.bnd.bund.de/DE/Service/Presse/presse_node.html",
      },
    ],
    globe: { lat: 52.52, lng: 13.405, label: { ko: "베를린", en: "Berlin" } },
  },
  {
    id: "fr-delair-spy",
    bloc: "west",
    category: "counterintel",
    date: "2026-06-19",
    title: { ko: "툴루즈 드론 공장을 찍던 남성, 러시아 쪽으로 영상 전송", en: "Man filming drones at a Toulouse plant sent video to a contact in Russia" },
    summary: {
      ko: "프랑스 당국이 드론 제조사 드레르(Delair) 공장에서 시제품을 촬영하던 벨라루스 출신 남성을 체포하고 러시아에 정보를 넘긴 혐의로 기소했다.",
      en: "French authorities arrested a Belarus-born man filming a prototype at the Toulouse plant of drone maker Delair and charged him with handing information to Russia.",
    },
    agencies: ["dgse"],
    photo: PHOTOS.dgse,
    verified: [
      {
        ko: "파리 검찰은 2026-06-03 체포된 48세 벨라루스 출신 남성이 러시아 측 인물에게 영상을 보냈다고 6월 19일 밝혔다.",
        en: "The Paris prosecutor said on 19 June that the 48-year-old Belarus-born man arrested on 3 June had sent a video to a contact in Russia.",
      },
      {
        ko: "남성은 외국에 정보를 넘긴 혐의(최고 15년) 등으로 기소돼 구속 상태다.",
        en: "He was charged with delivering information to a foreign power, a crime carrying up to 15 years, and detained.",
      },
      {
        ko: "드레르는 프랑스·우크라이나군에 드론을 공급하는 업체이고, 체포 이틀 전 공장은 화염병 투척 공격을 받았다.",
        en: "Delair supplies drones to the French and Ukrainian militaries; two days before the arrest the plant was hit with firebombs.",
      },
    ],
    unverified: [
      {
        ko: "검찰의 기소 내용이며 재판 결과는 아직 없다.",
        en: "These are charges; there is no verdict yet.",
      },
      {
        ko: "공장 방화와 촬영의 연관성은 공식 확인되지 않았다.",
        en: "No official link has been established between the firebombing and the filming.",
      },
    ],
    sources: [
      {
        label: { ko: "프랑스 드론 업체 겨냥 러시아 첩보 시도", en: "French drone maker targeted by Russia-linked espionage" },
        org: "France 24",
        date: "2026-06-19",
        url: "https://www.france24.com/fr/france/20260619-un-droniste-fran%C3%A7ais-vis%C3%A9-par-une-tentative-d-espionnage-au-profit-de-la-russie",
      },
      {
        label: { ko: "드론 공장 스파이 혐의 남성 구속", en: "Man detained over spying on a French drone plant" },
        org: "Ouest-France",
        date: "2026-06-19",
        url: "https://www.ouest-france.fr/europe/russie/un-homme-incarcere-soupconne-davoir-espionne-une-usine-francaise-de-drones-pour-la-russie-8ce89bba-6bc6-11f1-971c-5aa54f866c16",
      },
    ],
    globe: { lat: 43.6047, lng: 1.4442, label: { ko: "툴루즈", en: "Toulouse" } },
  },
  {
    id: "west-covert-networks",
    bloc: "west",
    category: "cyber",
    date: "2026-04-23",
    title: { ko: "CISA·NSA, 중국 연계 '은닉 경유망' 공동 권고", en: "CISA and NSA warn on China-nexus covert relay networks" },
    summary: {
      ko: "미국 CISA와 영국 NCSC 등이 중국 연계 사이버 행위자들이 장악한 소형 라우터·IoT 기기 대규모 망을 통해 침투하는 수법을 담은 공동 권고문을 냈다.",
      en: "US CISA, UK NCSC and partners issued a joint advisory on China-nexus actors routing intrusions through large networks of compromised small routers and IoT devices.",
    },
    agencies: ["nsa", "cia"],
    photo: PHOTOS.nsa,
    verified: [
      {
        ko: "CISA·NSA·FBI와 영국 NCSC 등은 2026-04-23 공동 권고문 AA26-113A에서 China-nexus 행위자의 은닉망(covert networks) 사용을 경고했다.",
        en: "On 23 April 2026 CISA, NSA, FBI, UK NCSC and partners published advisory AA26-113A on China-nexus actors' use of covert networks.",
      },
      {
        ko: "권고문은 Volt Typhoon이 핵심 기반시설에 공격 역량을 미리 심으려고 이런 망을 썼고, Flax Typhoon은 첩보 활동에 썼다고 적었다.",
        en: "The advisory says Volt Typhoon used such networks to pre-position capabilities in critical infrastructure, while Flax Typhoon used one for espionage.",
      },
      {
        ko: "2025-08-27 권고문 AA25-239A는 Salt Typhoon 등으로 불리는 행위자들이 통신 사업자 라우터를 조작해 장기 접근을 유지했다고 밝혔다.",
        en: "Advisory AA25-239A (27 August 2025) said actors known as Salt Typhoon modified telecommunications routers for persistent access.",
      },
    ],
    unverified: [
      {
        ko: "권고문은 정부·동맹의 평가 문서이고 개별 사건의 기소나 판결과는 다르다.",
        en: "An advisory is a government assessment, not an indictment or a court finding.",
      },
      {
        ko: "권고문도 정적 IP 차단 목록만으로는 막기 어렵다고 적었다.",
        en: "The advisory itself says static IP blocklists are less effective against these networks.",
      },
    ],
    sources: [
      {
        label: { ko: "중국 연계 은닉망 방어 권고 (AA26-113A)", en: "Defending against China-nexus covert networks (AA26-113A)" },
        org: "CISA",
        date: "2026-04-23",
        url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa26-113a",
      },
      {
        label: { ko: "전 세계 통신망 겨냥 중국 연계 첩보 (AA25-239A)", en: "China state-sponsored actors compromising networks worldwide (AA25-239A)" },
        org: "CISA",
        date: "2025-08-27",
        url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa25-239a",
      },
    ],
    globe: { lat: 39.1086, lng: -76.7716, label: { ko: "포트 미드 NSA 본부", en: "NSA Headquarters, Fort Meade" } },
  },
  {
    id: "west-chiefs-open",
    bloc: "west",
    category: "verify",
    date: "2026-12-05",
    title: { ko: "MI6 새 수장 공개 연설, MI5 연례 위협 평가", en: "MI6's new chief speaks publicly; MI5 gives its annual threat update" },
    summary: {
      ko: "2025년 10월 취임한 MI6 국장 블레이즈 메트레웰리와 MI5 국장 켄 매콜럼이 2026년 공개 발언으로 각 서비스의 우선순위를 밝혔다.",
      en: "Blaise Metreweli, MI6 chief since October 2025, and MI5 Director General Ken McCallum set out their services' priorities in public remarks in 2026.",
    },
    agencies: ["mi6", "mi5"],
    photo: PHOTOS.mi6,
    verified: [
      {
        ko: "MI6는 2026-12-05 더하 포럼 2026에서 국장 블레이즈 메트레웰리가 '신뢰의 재정의'를 주제로 연설했다고 밝혔다.",
        en: "SIS says Chief Blaise Metreweli addressed the Doha Forum 2026 on 5 December 2026 on 'Redefining Global Trust'.",
      },
      {
        ko: "MI5 국장 켄 매콜럼은 2026-10-13 템스하우스에서 연례 위협 평가를 했고, MI5는 '국가안보의 새 시대'라고 표현했다.",
        en: "MI5 Director General Ken McCallum gave his annual threat update at Thames House on 13 October 2026; MI5 described a new era of national security.",
      },
      {
        ko: "MI5는 창설 이래 국장 한 사람만 이름을 공개한다고 사이트에 적고 있다.",
        en: "MI5 says on its site that the Director General is the only member whose identity is made public.",
      },
    ],
    unverified: [
      {
        ko: "연설의 비공개 부분과 작전 세부는 공개되지 않았다.",
        en: "The classified parts of the speeches and operational details are not public.",
      },
      {
        ko: "모사드는 2026-06-02 로만 고프만 신임 국장이 취임했지만 공개 연설보다 언론 보도로 확인되는 부분이 많다.",
        en: "Mossad's new director Roman Gofman took office on 2 June 2026, but much about him comes from press reports rather than public speeches.",
      },
    ],
    sources: [
      {
        label: { ko: "MI6 국장 메트레웰리 2026 연설", en: "2026 speech by Blaise Metreweli, Chief of MI6" },
        org: "SIS",
        date: "2026-12-05",
        url: "https://www.sis.gov.uk/news/2026-speech-blaise-metreweli-chief-mi6/",
      },
      {
        label: { ko: "MI5 국장 연례 위협 평가", en: "MI5 Director General delivers annual threat update" },
        org: "MI5",
        date: "2026-10-13",
        url: "https://www.mi5.gov.uk/mi5-director-general-delivers-annual-threat-update",
      },
      {
        label: { ko: "MI6 국장 소개", en: "Our Chief" },
        org: "SIS",
        url: "https://www.sis.gov.uk/about-us/our-chief/",
      },
    ],
    globe: { lat: 51.5074, lng: -0.1278, label: { ko: "런던", en: "London" } },
  },

  // ── 중립지대 ──────────────────────────────────────────────────────────
  {
    id: "uae-swap",
    bloc: "neutral",
    category: "mediation",
    date: "2026-12-16",
    title: { ko: "UAE, 러시아·우크라이나 포로 교환을 29차례 중재", en: "UAE has mediated 29 Russia–Ukraine prisoner swaps" },
    summary: {
      ko: "아랍에미리트가 미국과 함께 러시아·우크라이나 포로 교환을 29차례 성사시켜 누적 1만 541명이 돌아갔다고 2026-12-16 밝혔다.",
      en: "The UAE said on 16 December 2026 that it had mediated 29 Russia–Ukraine prisoner exchanges with the United States, returning 10,541 people in total.",
    },
    agencies: ["uae"],
    photo: PHOTOS.dubai,
    verified: [
      {
        ko: "UAE 외교부는 2026-12-16 502명씩 모두 1,004명의 교환이 이틀 연속 성사됐다고 발표했다.",
        en: "The UAE Foreign Ministry said 1,004 captives, 502 from each side, were exchanged on 16 December 2026, the second such swap in two days.",
      },
      {
        ko: "발표에 따르면 중재로 교환된 누적 인원은 1만 541명이고 UAE가 중재한 교환은 29차례다.",
        en: "It said the cumulative total under this mediation is 10,541 people across 29 exchanges.",
      },
      {
        ko: "UAE는 아부다비에서 러시아·우크라이나·미국 3자 회담을 세 차례 주최했다고 밝혔다.",
        en: "The ministry said the UAE hosted three rounds of trilateral Russia–Ukraine–US talks in Abu Dhabi.",
      },
    ],
    unverified: [
      {
        ko: "러시아·우크라이나 양측이 이 발표를 별도로 확인했는지는 이 보도자료만으로 확인되지 않는다.",
        en: "The release alone does not show whether Moscow and Kyiv separately confirmed the figures.",
      },
      {
        ko: "교환 명단과 개별 인원의 신원은 공개되지 않았다.",
        en: "The names and identities of those exchanged were not released.",
      },
    ],
    sources: [
      {
        label: { ko: "UAE·미국 중재로 1,004명 포로 교환", en: "UAE–US mediation exchanges 1,004 captives" },
        org: "UAE 외교부",
        date: "2026-12-16",
        url: "https://www.mofa.gov.ae/en/mediahub/news/2026/12/16/uae-russia",
      },
      {
        label: { ko: "UAE 중재 28차 교환 보도", en: "UAE mediation exchanges 1,000 captives" },
        org: "WAM",
        date: "2026-12-15",
        url: "https://www.wam.ae/en/article/c3rizjb-latest-uae%E2%80%93us-mediation-efforts-succeed-exchange",
      },
    ],
    hubId: "dubai",
    globe: { lat: 24.4539, lng: 54.3773, label: { ko: "아부다비 (UAE 중재 창구)", en: "Abu Dhabi (UAE mediation hub)" } },
  },
  {
    id: "qatar-gaza",
    bloc: "neutral",
    category: "mediation",
    date: "2026-01-06",
    title: { ko: "카타르, 가자 휴전 2단계의 중재 창구", en: "Qatar works the mediation channel for phase two of the Gaza ceasefire" },
    summary: {
      ko: "카타르는 이집트·튀르키예·미국과 함께 가자 휴전 1단계를 만들었고, 2026년에는 라파 개방과 2단계 이행을 중재하고 있다.",
      en: "Qatar helped broker phase one of the Gaza ceasefire with Egypt, Türkiye and the US, and in 2026 is mediating phase two and the reopening of Rafah.",
    },
    agencies: ["qatar", "mit"],
    photo: PHOTOS.doha,
    verified: [
      {
        ko: "카타르 외교부 대변인은 2026-01-06 이집트·튀르키예·미국과 함께 휴전 2단계 이행과 라파 국경 재개방을 논의 중이라고 밝혔다.",
        en: "A Qatar Foreign Ministry spokesman said on 6 January 2026 that it was working with Egypt, Türkiye and the US on phase two and reopening Rafah.",
      },
      {
        ko: "2026-09 유엔 총회 계기 회의에서 카타르 장관은 유엔 안보리 결의 2803과 20개 항 계획을 언급하며 '보드 오브 피스'에 10억 달러를 공약했다.",
        en: "At a UN General Assembly meeting in September 2026, a Qatari minister cited Security Council resolution 2803 and the 20-point plan and pledged $1 billion to the Board of Peace.",
      },
      {
        ko: "2026-08 카타르 총리는 도하에서 하마스 정치국장을 만나 2단계 로드맵 이행을 논의했다고 보도됐다.",
        en: "In August 2026 Qatar's prime minister met Hamas's political bureau chief in Doha to discuss the phase-two roadmap, according to reports.",
      },
    ],
    unverified: [
      {
        ko: "하마스의 무장 해제와 이스라엘군 철수 순서는 2단계 협상의 남은 쟁점이다.",
        en: "The sequencing of Hamas disarmament and Israeli withdrawal remains open in phase two.",
      },
      {
        ko: "카타르 매개 창구의 세부 조직과 담당자 구성은 공개되지 않는다.",
        en: "The internal structure and staff of Qatar's mediation channel are not public.",
      },
    ],
    sources: [
      {
        label: { ko: "가자 휴전 2단계 중재 진행 상황", en: "Qatar engaged with mediators on phase two" },
        org: "카타르 외교부",
        date: "2026-01-06",
        url: "https://mofa.gov.qa/en/qatar/latest-articles/latest-news/details/2026/01/06/advisor-to-prime-minister-and-spokesperson-for-ministry-of-foreign-affairs--qatar-engaged-with-mediators-to-reach-second-phase-of-gaza-agreement",
      },
      {
        label: { ko: "유엔 총회 계기 가자 지원 회의", en: "Qatar urges support for Palestinians at UNGA meeting" },
        org: "QNA",
        date: "2026-09-25",
        url: "https://qna.org.qa/en/news/news-details?date=25%2F09%2F2026&id=qatar-urges-continued-international-support-for-palestinians-at-unga-meeting",
      },
      {
        label: { ko: "카타르 총리, 하마스 지도부와 2단계 로드맵 논의", en: "Qatar PM meets Hamas leaders on phase-two roadmap" },
        org: "Doha News",
        date: "2026-08-19",
        url: "https://dohanews.co/qatar-pm-fm-meets-hamas-leaders-as-gaza-ceasefire-roadmap-faces-hurdles/",
      },
    ],
    hubId: "doha",
    globe: { lat: 25.2854, lng: 51.531, label: { ko: "도하", en: "Doha" } },
  },
  {
    id: "turkey-istanbul",
    bloc: "neutral",
    category: "mediation",
    date: "2026-07-16",
    title: { ko: "튀르키예, 이스탄불 협상 트랙 재개를 밀어붙이다", en: "Türkiye pushes to restart the Istanbul talks track" },
    summary: {
      ko: "튀르키예가 러시아·우크라이나의 이스탄불 협상 형식을 재개하자고 제안하고, 흑해 안보와 에너지 안보를 묶은 중재안을 내놨다.",
      en: "Türkiye pressed to resume the Istanbul format between Russia and Ukraine and floated a moratorium covering Black Sea and energy security.",
    },
    agencies: ["mit"],
    photo: PHOTOS.istanbul,
    verified: [
      {
        ko: "튀르키예 외무장관 하칸 피단은 2026-07-16 키이우에서 이스탄불 협상 형식의 지속이 유익하다고 말했다.",
        en: "Foreign Minister Hakan Fidan said in Kyiv on 16 July 2026 that continuing the Istanbul format would be useful.",
      },
      {
        ko: "피단은 흑해 항행 안전과 에너지 안보를 묶은 휴전 모라토리엄 제안을 언급했고, 우크라이나 안보 보장의 해상 축을 튀르키예가 맡기로 했다고 밝혔다.",
        en: "Fidan raised a moratorium on Black Sea navigation and energy security and said Türkiye had agreed to lead the maritime component of security guarantees.",
      },
      {
        ko: "우크라이나 외무장관은 젤렌스키·푸틴 회담을 튀르키예에서 열 준비가 됐다고 말했다.",
        en: "Ukraine's foreign minister said Kyiv was ready for a Zelensky–Putin meeting in Türkiye.",
      },
    ],
    unverified: [
      {
        ko: "회담 날짜와 형식은 정해지지 않았고, 러시아는 즉각적인 휴전 가능성을 부인했다.",
        en: "No date or format has been set, and Russia played down prospects for an early ceasefire.",
      },
    ],
    sources: [
      {
        label: { ko: "피단, 이스탄불 협상 지속 촉구", en: "Turkish foreign minister calls for continuation of Istanbul talks" },
        org: "Anadolu Ajansı",
        date: "2026-07-16",
        url: "https://aa.com.tr/en/turkiye/turkish-foreign-minister-calls-for-continuation-of-istanbul-talks-on-russia-ukraine-war/4000013",
      },
      {
        label: { ko: "튀르키예, 이스탄불 회담 재개 추진", en: "Türkiye pushes for resumption of Ukraine talks in Istanbul" },
        org: "Hürriyet Daily News",
        date: "2026-07-16",
        url: "https://www.hurriyetdailynews.com/turkiye-pushes-for-resumption-of-ukraine-talks-in-istanbul-224449",
      },
      {
        label: { ko: "우크라이나, 튀르키예 정상회담 준비됐다", en: "Ukraine ready for a meeting in Türkiye" },
        org: "UNN",
        date: "2026-07-16",
        url: "https://unn.ua/en/news/ukraine-is-ready-for-a-meeting-between-zelenskyy-and-putin-in-turkey-mfa",
      },
    ],
    hubId: "istanbul",
    globe: { lat: 41.0082, lng: 28.9784, label: { ko: "이스탄불", en: "Istanbul" } },
  },
  {
    id: "turkey-mit-ring",
    bloc: "neutral",
    category: "counterintel",
    date: "2026-05-16",
    title: { ko: "MİT, 두 외국 정보기관에 정보를 넘긴 첩보망 적발", en: "MİT breaks up a spy ring feeding two foreign services" },
    summary: {
      ko: "튀르키예 국가정보기구(MİT)가 두 외국 정보기관을 위해 시민단체·공무원 관련 정보를 수집한 국제 첩보망을 적발해 7명을 구속했다고 보도됐다.",
      en: "MİT broke up an international spy network that collected information on civil groups and public officials for two foreign services, with seven people detained, reports said.",
    },
    agencies: ["mit"],
    photo: PHOTOS.ankara,
    verified: [
      {
        ko: "MİT이 앙카라 검찰·경찰과 함께 4개 주에서 동시 작전을 벌여 7명을 구속했다고 2026-05-16 보도됐다.",
        en: "On 16 May 2026 it was reported that MİT, with Ankara prosecutors and police, ran simultaneous raids in four provinces and detained seven people.",
      },
      {
        ko: "보도에 따르면 이들은 시민단체·협회·민족 집단·공무원에 대한 민감 정보를 두 외국 정보기관에 넘겼다.",
        en: "According to the reports they passed sensitive information on NGOs, associations, ethnic groups and public officials to two foreign intelligence services.",
      },
      {
        ko: "2026-02에는 MİT이 모사드와 연결된 혐의로 2명을 이스탄불에서 구속했다.",
        en: "In February 2026 MİT detained two people in Istanbul suspected of working for Mossad.",
      },
    ],
    unverified: [
      {
        ko: "두 외국 정보기관의 이름과 국적은 공개되지 않았다.",
        en: "The names and nationalities of the two foreign services were not disclosed.",
      },
      {
        ko: "구체적 혐의와 유죄 여부는 법원 판단으로 확인해야 한다.",
        en: "Specific charges and guilt will be determined by the courts.",
      },
    ],
    sources: [
      {
        label: { ko: "MİT, 두 외국 서비스 대상 첩보망 적발", en: "MİT dismantles spy ring working for two foreign services" },
        org: "Anadolu Ajansı",
        date: "2026-05-16",
        url: "https://www.aa.com.tr/tr/gundem/mit-operasyonuyla-2-farkli-yabanci-servise-calisan-casusluk-agi-cokertildi/3939505",
      },
      {
        label: { ko: "모사드 혐의 2명 구속", en: "Two suspects detained for working with Mossad" },
        org: "Anadolu Ajansı",
        date: "2026-02-09",
        url: "https://www.aa.com.tr/tr/gundem/mossad-icin-calistigi-tespit-edilen-2-supheli-tutuklandi/3825120",
      },
    ],
    globe: { lat: 39.9334, lng: 32.8597, label: { ko: "앙카라", en: "Ankara" } },
  },
  {
    id: "vienna-iaea",
    bloc: "neutral",
    category: "mediation",
    date: "2026-05-29",
    title: { ko: "빈, IAEA 무대에서 이란 핵 기술 협상", en: "Vienna and the IAEA host technical talks on Iran's nuclear programme" },
    summary: {
      ko: "미국과 이란 대표단이 IAEA 본부가 있는 빈에서 기술 협의를 이어갔고, 오스트리아는 빈을 계속 협상 장소로 제안하고 있다.",
      en: "US and Iranian delegations have held technical consultations in Vienna, home of the IAEA, and Austria keeps offering the city as a venue.",
    },
    agencies: ["mit"],
    photo: PHOTOS.vienna,
    verified: [
      {
        ko: "2026-02-27 이란 외무장관은 기술팀이 3월 2일부터 빈의 IAEA 본부에서 기술 협의를 시작한다고 밝혔다.",
        en: "On 27 February 2026 Iran's foreign minister said technical teams would start consultations at IAEA headquarters in Vienna on 2 March.",
      },
      {
        ko: "오스트리아 외무부는 2026-09-02 보도자료에서 빈을 이란 핵 프로그램 협상의 검증된 장소로 다시 제안했다.",
        en: "On 2 September 2026 Austria's foreign ministry again offered Vienna as an established venue for talks on Iran's nuclear programme.",
      },
      {
        ko: "같은 보도자료에서 오스트리아 외무부는 호르무즈 해협 봉쇄가 식량 공급과 오스트리아 경제에 직접 영향을 주고 있다고 적었다.",
        en: "The same statement said the blockade of the Strait of Hormuz is already affecting food supplies and Austria's economy directly.",
      },
    ],
    unverified: [
      {
        ko: "빈 회의의 결과물은 공개되지 않았고, 합의 초안의 내용은 확인되지 않았다.",
        en: "No outcome of the Vienna round has been published and the contents of any draft are unconfirmed.",
      },
      {
        ko: "IAEA 사무총장이 제한 없는 사찰 접근 없이는 지속 가능한 합의가 없다고 말했다는 보도가 있다.",
        en: "Reports say the IAEA Director General warned there is no sustainable deal without unrestricted inspector access.",
      },
    ],
    sources: [
      {
        label: { ko: "미·이란 기술 협의, 빈 IAEA 본부에서 시작", en: "US–Iran technical consultations start in Vienna" },
        org: "TASS",
        date: "2026-02-27",
        url: "https://tass.com/world/2092481",
      },
      {
        label: { ko: "오스트리아, 이란 핵 협상 장소로 빈 제안", en: "Vienna ready to host talks on Iran's nuclear programme" },
        org: "오스트리아 외무부(BMEIA)",
        date: "2026-09-02",
        url: "https://www.bmeia.gv.at/en/ministerium/presse/aktuelles/alle/musterjahr/09-1-1/state-secretary-schellhorn-calls-for-a-united-european-response-on-ukraine-and-the-middle-east-vienna-ready-to-host-talks-on-irans-nuclear-programme",
      },
    ],
    hubId: "vienna",
    globe: { lat: 48.2082, lng: 16.3738, label: { ko: "빈", en: "Vienna" } },
  },
  {
    id: "india-raw",
    bloc: "neutral",
    category: "verify",
    date: "2025-07-01",
    title: { ko: "인도 R&AW, 파라그 자인 체제로 — '신두르 작전' 설계자", en: "India's R&AW under Parag Jain, credited as an architect of Operation Sindoor" },
    summary: {
      ko: "인도 대외정보국(R&AW)은 2025년 7월 파라그 자인을 비서(연구), 곧 총수로 임명했고 2026년 말까지 그가 이끌고 있다.",
      en: "India appointed Parag Jain as Secretary (Research), the head of R&AW, in July 2025, and he was still in post at the end of 2026.",
    },
    agencies: ["raw"],
    photo: PHOTOS.newdelhi,
    verified: [
      {
        ko: "인도 공영방송은 2025-06 파라그 자인이 2년 임기로 새 R&AW 총수에 임명돼 7월 1일 취임했다고 보도했다.",
        en: "India's public broadcaster reported in June 2025 that Parag Jain was appointed R&AW chief for a two-year term and took charge on 1 July 2025.",
      },
      {
        ko: "공개 자료는 그를 2025년 5월 신두르 작전의 중심 설계자로 소개한다.",
        en: "Public profiles describe him as a central planner behind Operation Sindoor in May 2025.",
      },
    ],
    unverified: [
      {
        ko: "R&AW의 예산·조직·작전 세부는 공개되지 않는다.",
        en: "R&AW's budget, organisation and operations are not public.",
      },
      {
        ko: "'신두르 작전'에서의 역할 평가는 언론 보도 기준이지 공식 발표가 아니다.",
        en: "His role in Operation Sindoor comes from press accounts, not an official statement.",
      },
    ],
    sources: [
      {
        label: { ko: "파라그 자인, 2년 임기 R&AW 총수 임명", en: "Parag Jain appointed new RAW chief for two-year term" },
        org: "All India Radio (NewsOnAir)",
        date: "2025-06-28",
        url: "https://www.newsonair.gov.in/parag-jain-appointed-new-raw-chief-for-two-year-term/",
      },
      {
        label: { ko: "파라그 자인 — R&AW 25대 비서(연구)", en: "Parag Jain — 25th Secretary of R&AW" },
        org: "Wikipedia",
        url: "https://en.wikipedia.org/wiki/Parag_Jain",
      },
    ],
    globe: { lat: 28.6139, lng: 77.209, label: { ko: "뉴델리", en: "New Delhi" } },
  },
  {
    id: "singapore-sid",
    bloc: "neutral",
    category: "verify",
    date: "2026-09-05",
    title: { ko: "싱가포르 SID 60주년 — 수장 이름은 여전히 비공개", en: "Singapore's SID marks 60 years, with its chief still unnamed" },
    summary: {
      ko: "싱가포르 대외정보기관 SID가 2026년 9월 창설 60주년을 맞아 전임 국장들의 이야기를 공개했지만 현직 국장은 밝히지 않았다.",
      en: "Singapore's external intelligence agency SID marked its 60th anniversary in September 2026 and let former directors speak, but did not name its serving director.",
    },
    agencies: ["sid"],
    photo: PHOTOS.singapore,
    verified: [
      {
        ko: "싱가포르 국방부는 SID가 2026-09-04 비공개 행사로 60주년을 기념했다고 9월 5일 보도자료를 냈다.",
        en: "Singapore's Ministry of Defence said on 5 September 2026 that SID marked its 60th anniversary at a closed-door event on 4 September.",
      },
      {
        ko: "국방부는 창설 국장 타이 세우 후아, 전 대통령 S. R. 나단, 최장수 국장 에디 테오 같은 전임자만 밝혔다.",
        en: "The ministry named only former directors: founding director Tay Seow Huah, former President S. R. Nathan and longest-serving director Eddie Teo.",
      },
      {
        ko: "SID는 1966년 창설됐고 대외 첩보와 전략 평가를 맡는다.",
        en: "SID was established in 1966 and handles foreign intelligence and strategic assessments.",
      },
    ],
    unverified: [
      {
        ko: "현직 SID 국장의 이름은 공개되지 않았다. 2026년 9월 보도자료도 전임자만 이름을 댔다.",
        en: "The serving SID director is not named publicly; the September 2026 release named only former directors.",
      },
    ],
    sources: [
      {
        label: { ko: "SID 창설 60주년 보도자료", en: "Security and Intelligence Division marks 60 years" },
        org: "싱가포르 국방부",
        date: "2026-09-05",
        url: "https://www.mindef.gov.sg/news-and-events/latest-releases/5sep26-nr/",
      },
      {
        label: { ko: "SID 소개 팩트시트", en: "Fact sheet: About the Security and Intelligence Division" },
        org: "싱가포르 국방부",
        date: "2026-09-05",
        url: "https://www.mindef.gov.sg/news-and-events/latest-releases/5sep26-fs/",
      },
    ],
    hubId: "singapore",
    globe: { lat: 1.3521, lng: 103.8198, label: { ko: "싱가포르", en: "Singapore" } },
  },

  // ── 반서방 ────────────────────────────────────────────────────────────
  {
    id: "ru-gru-leipzig",
    bloc: "antiwest",
    category: "counterintel",
    date: "2026-09-02",
    title: { ko: "GRU, 라이프치히 공항 드론 폭탄 테러 시도", en: "GRU blamed for attempted drone bombing at Leipzig airport" },
    summary: {
      ko: "2026년 8월 4일 라이프치히/할레 공항에서 폭약을 단 드론이 발견돼 해체됐고, 독일 정부는 러시아 군사정보기구(GRU)의 소행으로 지목했다.",
      en: "A drone carrying explosives was found and defused at Leipzig/Halle Airport on 4 August 2026, and Germany attributed the attempt to Russia's GRU.",
    },
    agencies: ["gru"],
    photo: PHOTOS.leipzig,
    verified: [
      {
        ko: "독일 정부는 2026-09-01 러시아가 8월 4일 라이프치히/할레 공항의 우크라이나 수송기 부근에 폭약 드론을 보냈다고 공식 책임을 물었다.",
        en: "On 1 September 2026 Germany formally blamed Russia for sending an explosives-laden drone near Ukrainian cargo aircraft at Leipzig/Halle on 4 August.",
      },
      {
        ko: "연방검찰은 라트비아·러시아 이중국적자 올레그 L.과 벨라루스 출신 안드레이 K.를 공범으로 보고 수사 중이다.",
        en: "Federal prosecutors are investigating Oleg L., a Latvian-Russian dual national, and Belarusian Andrei K. as suspects.",
      },
      {
        ko: "BND 원장 마르틴 예거는 2026-10-05 의회 청문에서 라이프치히 사건을 예로 들며 러시아의 직접 위협을 경고했다.",
        en: "BND President Martin Jäger cited the Leipzig case at a parliamentary hearing on 5 October 2026, warning of the direct threat from Russia.",
      },
    ],
    unverified: [
      {
        ko: "러시아 국방부는 연루를 부인했고, 용의자들은 재판 전이다.",
        en: "Russia's defence ministry denied involvement and the suspects have not been tried.",
      },
      {
        ko: "유럽 전역의 다른 방해 공작과의 직접 연계는 수사 중이다.",
        en: "Direct links to other sabotage cases across Europe are still under investigation.",
      },
    ],
    sources: [
      {
        label: { ko: "라이프치히 드론 공격, GRU 배후 추적", en: "Leipzig drone attempt traced to Russian intelligence" },
        org: "tagesschau",
        date: "2026-09-12",
        url: "https://www.tagesschau.de/inland/innenpolitik/leipzig-drohnenvorfall-russischer-geheimdienst-100.html",
      },
      {
        label: { ko: "라이프치히 공항 드론 사건, 러시아 연계 용의자 확인", en: "Leipzig drone case: suspects with Russia ties identified" },
        org: "ZDF heute",
        date: "2026-09-02",
        url: "https://www.zdfheute.de/politik/ausland/drohne-leipzig-russland-bezug-verdaechtige-spur-100.html",
      },
      {
        label: { ko: "BND 원장, 하이브리드 위협 청문 발언", en: "BND president on hybrid threats" },
        org: "BND 보도자료",
        date: "2026-10-05",
        url: "https://www.bnd.bund.de/DE/Service/Presse/presse_node.html",
      },
    ],
    globe: { lat: 51.4239, lng: 12.2364, label: { ko: "라이프치히/할레 공항", en: "Leipzig/Halle Airport" } },
  },
  {
    id: "ru-trio",
    bloc: "antiwest",
    category: "verify",
    date: "2026-11-29",
    title: { ko: "러시아 3대 정보기관, 8~18년째 같은 수장", en: "Russia's three main services have had the same chiefs for 8 to 18 years" },
    summary: {
      ko: "FSB·SVR·GRU는 2026년 말 기준 2008년, 2016년, 2018년부터 같은 수장이 이끌고 있다.",
      en: "As of late 2026, the FSB, SVR and GRU have been led by the same men since 2008, 2016 and 2018 respectively.",
    },
    agencies: ["fsb", "svr", "gru"],
    photo: PHOTOS.lubyanka,
    verified: [
      {
        ko: "미국 의회조사국(CRS)은 2025-12-03 보고서에서 FSB를 알렉산드르 보르트니코프, SVR을 세르게이 나리시킨, GRU를 이고르 코스티우코프가 이끈다고 적었다.",
        en: "A US Congressional Research Service report dated 3 December 2025 listed Alexander Bortnikov for the FSB, Sergei Naryshkin for the SVR and Igor Kostyukov for the GRU.",
      },
      {
        ko: "SVR 공식 사이트도 나리시킨이 2016년 10월부터 수장이라고 적고 있다.",
        en: "The SVR's official site records Naryshkin as director since October 2016.",
      },
    ],
    unverified: [
      {
        ko: "2026년 9월 일부 러시아 매체가 FSB 재편설을 보도했지만 공식 발령은 확인되지 않았다.",
        en: "Some Russian outlets reported in September 2026 that the FSB could be reorganised, but no official decree has been confirmed.",
      },
      {
        ko: "보르트니코프의 교체설은 익명 소식통을 근거로 한 보도다.",
        en: "Talk of Bortnikov being replaced rests on unnamed sources.",
      },
    ],
    sources: [
      {
        label: { ko: "러시아 대외 정보기관 (CRS IF12865)", en: "Russia's Foreign Intelligence Services (CRS IF12865)" },
        org: "미국 의회조사국",
        date: "2025-12-03",
        url: "https://www.congress.gov/crs-product/IF12865",
      },
      {
        label: { ko: "SVR 역대 수장", en: "SVR directors" },
        org: "SVR 공식 사이트",
        url: "http://www.svr.gov.ru/history/dirs.htm",
      },
    ],
    globe: { lat: 55.7558, lng: 37.6173, label: { ko: "모스크바", en: "Moscow" } },
  },
  {
    id: "cn-mss-isf",
    bloc: "antiwest",
    category: "cyber",
    date: "2026-04-23",
    title: { ko: "중국 MSS·PLA 정보지원부대 — 국가 주도 첩보 체계", en: "China's MSS and PLA Information Support Force" },
    summary: {
      ko: "중국 국가안전부와 2024년 창설된 인민해방군 정보지원부대가 군사·기술 첩보와 사이버 작전의 뒤에 있다는 평가가 미국·영국의 공개 문서에서 반복된다.",
      en: "US and UK public documents repeatedly assess that China's Ministry of State Security and the PLA Information Support Force stand behind military-technical espionage and cyber operations.",
    },
    agencies: ["mss", "isf"],
    photo: PHOTOS.mss,
    verified: [
      {
        ko: "중국 공안 기관 매체는 2026-03-20 천이신이 국가안전부 당위원회 서기·부장으로 회의를 주재했다고 보도했다.",
        en: "A Chinese public-security outlet reported on 20 March 2026 that Chen Yixin chaired a ministry meeting as party secretary and minister of state security.",
      },
      {
        ko: "신화통신은 2024-04-19 정보지원부대 창설 대회에서 시진핑이 군기를 수여했고 사령관이 비이(毕毅)라고 보도했다.",
        en: "Xinhua reported that at the Information Support Force's founding ceremony on 19 April 2024, Xi Jinping presented its flag and Bi Yi was commander.",
      },
      {
        ko: "CISA·NSA·FBI 등은 2026-04-23 권고문에서 중국 연계 행위자들이 대규모 은닉망으로 사이버 침투를 한다고 평가했다.",
        en: "CISA, NSA, FBI and partners assessed in their 23 April 2026 advisory that China-nexus actors run cyber intrusions through large covert networks.",
      },
    ],
    unverified: [
      {
        ko: "권고문이 지목한 행위자와 특정 부대·부서의 소속 관계는 공개 문서만으로 단정하기 어렵다.",
        en: "Public documents alone cannot establish which specific unit or department a given threat actor belongs to.",
      },
      {
        ko: "정보지원부대의 실제 작전 범위는 공개되지 않았다.",
        en: "The actual operational scope of the Information Support Force is not public.",
      },
    ],
    sources: [
      {
        label: { ko: "중국 연계 은닉망 권고 (AA26-113A)", en: "Defending against China-nexus covert networks (AA26-113A)" },
        org: "CISA",
        date: "2026-04-23",
        url: "https://www.cisa.gov/news-events/cybersecurity-advisories/aa26-113a",
      },
      {
        label: { ko: "인민해방군 정보지원부대 창설 대회", en: "PLA Information Support Force founding ceremony" },
        org: "신화통신",
        date: "2024-04-19",
        url: "http://www.news.cn/20240419/3892ef6f2a0340538ad13c9b85afe98b/c.html",
      },
      {
        label: { ko: "국가안전부 당위원회 회의", en: "MSS party committee meeting" },
        org: "중국장안망",
        date: "2026-03-20",
        url: "http://chinapeace.gov.cn/chinapeace/c100007/2026-03/20/content_12830447.shtml",
      },
    ],
    globe: { lat: 39.9042, lng: 116.4074, label: { ko: "베이징", en: "Beijing" } },
  },
  {
    id: "kp-rgb-it",
    bloc: "antiwest",
    category: "cyber",
    date: "2026-07-31",
    title: { ko: "북한 정찰정보총국, 해외 IT 인력으로 외화와 접근 권한을 번다", en: "North Korea's intelligence bureau uses overseas IT workers for cash and access" },
    summary: {
      ko: "미국 재무부와 FBI는 북한 IT 인력이 가짜 신분으로 해외 기업에 취업해 수입을 올리고 기업 내부 자료 탈취에도 관여한다고 경고했다.",
      en: "The US Treasury and FBI warn that North Korean IT workers use false identities to hold jobs abroad, earn revenue and help steal company data.",
    },
    agencies: ["rgb"],
    photo: PHOTOS.pyongyang,
    verified: [
      {
        ko: "미국 재무부는 2026-03-12 북한 IT 인력 파견망을 지원한 6명과 2개 기관에 제재를 가했고 2024년에만 약 8억 달러를 벌었다고 밝혔다.",
        en: "On 12 March 2026 the US Treasury sanctioned six people and two entities aiding DPRK IT worker networks and said they generated nearly $800 million in 2024 alone.",
      },
      {
        ko: "FBI 등은 2026-07-31 경보에서 북한 IT 인력이 AI로 신분 위장을 정교하게 하고 데이터 유출·가상자산 탈취에 관여한다고 경고했다.",
        en: "In an alert dated 31 July 2026, the FBI and partners warned that North Korean IT workers refine identity fraud with AI and take part in data theft and crypto theft.",
      },
      {
        ko: "국정원은 2026-09-01 국회 보고에서 북한이 정찰총국을 정찰정보총국으로 확대 개편했고 총국장이 리창호라고 밝혔다.",
        en: "NIS told the National Assembly on 1 September 2026 that the Reconnaissance General Bureau had been expanded and was led by Ri Chang-ho.",
      },
    ],
    unverified: [
      {
        ko: "개별 IT 인력의 현지 거주지와 소속은 사례마다 다르고 공개되지 않는다.",
        en: "The location and unit of individual IT workers vary and are not disclosed.",
      },
    ],
    sources: [
      {
        label: { ko: "북한 IT 인력 사기 지원자 제재", en: "Treasury sanctions facilitators of DPRK IT worker fraud" },
        org: "미국 재무부",
        date: "2026-03-12",
        url: "https://home.treasury.gov/news/press-releases/sb0416",
      },
      {
        label: { ko: "북한 IT 인력 경보 (2026-07-31)", en: "Alert on North Korean IT workers (31 July 2026)" },
        org: "FBI IC3",
        date: "2026-07-31",
        url: "https://www.ic3.gov/CSA/2026/260731.pdf",
      },
      {
        label: { ko: "국정원 국회 보고 — 정찰정보총국 개편", en: "NIS briefing to the National Assembly" },
        org: "뉴시스",
        date: "2026-09-01",
        url: "https://www.newsis.com/view/NISX20260901_0003771371",
      },
    ],
    globe: { lat: 39.0392, lng: 125.7625, label: { ko: "평양", en: "Pyongyang" } },
  },
  {
    id: "ir-mois-vacant",
    bloc: "antiwest",
    category: "counterintel",
    date: "2026-11-20",
    title: { ko: "이란 정보부·IRGC 정보기구, 수장 자리가 비었다", en: "Iran's Intelligence Ministry and IRGC intelligence have no named chief" },
    summary: {
      ko: "2026년 전쟁으로 이란 정보부 장관과 혁명수비대 정보기구 수장이 잇달아 사망해, 두 기관 모두 공개된 수장 이름이 없는 상태가 이어지고 있다.",
      en: "After Iran's intelligence minister and the IRGC intelligence chief were killed in the 2026 war, neither agency has a publicly named chief.",
    },
    agencies: ["mois", "irgc"],
    photo: PHOTOS.tehran,
    verified: [
      {
        ko: "미국 싱크탱크 AGSI는 2026-11-20 정보부가 2026-03-18 에스마일 하티브 사망 뒤 대행 장관 체제이고 이름은 공개되지 않았다고 정리했다.",
        en: "AGSI wrote on 20 November 2026 that the Intelligence Ministry has been run by an unnamed acting minister since Esmaeil Khatib was killed on 18 March.",
      },
      {
        ko: "2026년 4월 마지드 카데미가 사망한 뒤 IRGC 정보기구의 영구 수장은 공개되지 않았다.",
        en: "Since Majid Khademi was killed in April 2026, no permanent chief of IRGC intelligence has been named publicly.",
      },
      {
        ko: "이란 사법부 매체 미잔은 2026-01-28 모사드 첩보 혐의로 유죄를 선고받은 남성이 처형됐다고 보도했다.",
        en: "Iran's judiciary news agency Mizan reported on 28 January 2026 that a man convicted of spying for Mossad had been executed.",
      },
    ],
    unverified: [
      {
        ko: "이란 정부가 밝힌 첩보·사보타주 혐의는 독립적으로 검증되지 않았다. 인권단체는 자백 강요와 재판 공정성 우려를 제기한다.",
        en: "The espionage and sabotage charges announced by Iran have not been independently verified; rights groups raise concerns over coerced confessions and fair trial.",
      },
    ],
    sources: [
      {
        label: { ko: "다음 정보부 장관을 기다리며", en: "Waiting for the Intelligence Minister" },
        org: "AGSI (Arab Gulf States Institute)",
        date: "2026-11-20",
        url: "https://agsi.org/analysis/waiting-for-the-intelligence-minister/",
      },
      {
        label: { ko: "이란 정보기관 수장 공백", en: "Mystery shrouds leadership of Iran's intelligence agencies" },
        org: "Asharq Al-Awsat",
        date: "2026-08-18",
        url: "https://english.aawsat.com/world/5308515-mystery-shrouds-leadership-iran%E2%80%99s-intelligence-agencies",
      },
      {
        label: { ko: "모사드 첩보 혐의 사형 집행", en: "Iran executes man accused of spying for Israel" },
        org: "France 24",
        date: "2026-01-28",
        url: "https://www.france24.com/en/middle-east/20260128-iran-executes-man-accused-spying-israel-judiciary-says",
      },
    ],
    globe: { lat: 35.6892, lng: 51.389, label: { ko: "테헤란", en: "Tehran" } },
  },
  {
    id: "ai-cyber-ops",
    bloc: "antiwest",
    category: "cyber",
    date: "2026-11-25",
    title: {
      ko: "국가배후 APT의 AI 악용 — 딥페이크·AI 피싱·자동 침투",
      en: "State-backed APTs weaponise AI — deepfakes, AI phishing and automated intrusion",
    },
    summary: {
      ko: "공개 위협인텔 보고서는 중국·러시아·이란·북한 연계 행위자가 LLM 기반 피싱·딥페이크 화상회의·에이전트형 자동 침투 도구로 공격을 가속한다고 적습니다. 귀속은 각 보고서의 평가이며 정부 확정 판결이 아닙니다.",
      en: "Public threat-intelligence reports describe China-, Russia-, Iran- and North Korea-linked actors accelerating attacks with LLM-assisted phishing, deepfake video calls and agentic automated intrusion tools. Attribution is each report's assessment, not a government or court finding.",
    },
    agencies: ["mss", "svr", "irgc", "rgb"],
    photo: PHOTOS.mss,
    verified: [
      {
        ko: "마이크로소프트 위협인텔은 2026-10-21·11-25 보고서에서 중국 연계 Storm-0940과 Onyx Sleet·Pearl Sleet·Crystal Typhoon·Salt Typhoon 등이 에이전트형 AI 침투 도구 ARTEX를 도구 체계에 넣었다고 밝혔습니다.",
        en: "In reports dated 21 October and 25 November 2026, Microsoft Threat Intelligence said China-state-aligned Storm-0940 and actors including Onyx Sleet, Pearl Sleet, Crystal Typhoon and Salt Typhoon had integrated the agentic AI tool ARTEX into their operations.",
      },
      {
        ko: "프루프포인트는 2026-10-01 보고서에서 중국 연계 TA419가 AI 정책 전문가를 겨낭해 백악관 OSTP 전 직원과 앤스로픽 인사를 사칭한 자격증명 피싱 캠페인을 벌였다고 밝혔습니다.",
        en: "On 1 October 2026 Proofpoint reported that China-aligned TA419 ran credential phishing against U.S. AI policy experts while impersonating a former White House OSTP official and an Anthropic employee.",
      },
      {
        ko: "더 레코드는 2026-09-11 앤스로픽 보고서를 인용해 미드나이트 블리자드(APT29·SVR 연계 공개 귀속)와 일치하는 행위자가 클로드 기반 AI 에이전트로 정찰·피싱·침투·데이터 탈취를 자동화했다고 보도했습니다.",
        en: "On 11 September 2026 The Record cited an Anthropic report saying activity consistent with Midnight Blizzard (publicly attributed to APT29/SVR) automated reconnaissance, phishing, intrusion and data theft using Claude-based AI agents.",
      },
      {
        ko: "FBI IC3는 2026-11-12 FLASH에서 북한 연계 행위자(Sapphire Sleet·UNC1069·APT38·BlueNoroff 등)가 탈취한 웹캠 영상과 SI(초지능) 딥페이크로 가짜 화상회의를 열어 약 18개월간 4억 달러 이상의 암호화폐를 탈취했다고 밝혔습니다.",
        en: "In a 12 November 2026 FLASH, the FBI IC3 said North Korea-linked actors (Sapphire Sleet, UNC1069, APT38, BlueNoroff and others) staged fake video meetings with stolen webcam footage and SI-generated deepfakes to steal more than $400 million in cryptocurrency over about 18 months.",
      },
    ],
    unverified: [
      {
        ko: "위협인텔·보안기업 평가(마이크로소프트·프루프포인트·앤스로픽·위드시큐어·드라고스)이며 정부 확정 귀속이나 법원 판결이 아닙니다.",
        en: "These are threat-intelligence and security-vendor assessments (Microsoft, Proofpoint, Anthropic, WithSecure, Dragos), not government attribution or a court finding.",
      },
      {
        ko: "드라고스는 이란 수도시설 공격에 쓰인 TURNTAG가 LLM로 작성됐을 가능성을 제시했지만 국가·CyberAv3ngers 연계를 입증하지 않았고, LLM 작성 비중을 측정한 공개 근거도 없습니다.",
        en: "Dragos suggested the Iran-linked water-utility malware TURNTAG was likely written with an LLM but did not establish a state or CyberAv3ngers link, and no public measure of how much code an LLM wrote exists.",
      },
      {
        ko: "Storm-0940·TA419는 기업 추적 명칭이고, 해당 행위자의 특정 부대 소속은 공개 문서만으로 단정하기 어렵습니다.",
        en: "Storm-0940 and TA419 are vendor tracking names; public documents alone cannot establish which specific military or intelligence unit a given actor belongs to.",
      },
    ],
    sources: [
      {
        label: { ko: "Storm-0940의 ARTEX 활용과 커넥트와이즈 공급망 침해", en: "Storm-0940 uses ARTEX in ConnectWise supply chain compromise" },
        org: "Microsoft Security Blog",
        date: "2026-10-21",
        url: "https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/",
      },
      {
        label: { ko: "방어자가 알아야 할 ARTEX — 위협 행위자가 악용하는 에이전트형 AI 프레임워크", en: "What defenders need to know about ARTEX, the agentic AI framework threat actors abuse" },
        org: "Microsoft Security Blog",
        date: "2026-11-25",
        url: "https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/",
      },
      {
        label: { ko: "중국 연계 TA419, 미국 AI 정책권 사칭 피싱", en: "China-aligned TA419 impersonates its way into US AI policy circles" },
        org: "Proofpoint",
        date: "2026-10-01",
        url: "https://www.proofpoint.com/us/blog/threat-insight/hallucinating-credibility-china-aligned-ta419-impersonates-its-way-us-ai-policy",
      },
      {
        label: { ko: "앤스로픽, 러시아 연계 해커의 Claude 악용 관측", en: "Anthropic caught Russia-linked spies using Claude in hacking operations" },
        org: "The Record",
        date: "2026-09-11",
        url: "https://therecord.media/anthropic-russia-hackers-claude",
      },
      {
        label: { ko: "FBI IC3 FLASH — 북한 연계 FaceStealer 딥페이크 화상회의", en: "FBI IC3 FLASH — North Korea-linked FaceStealer deepfake video calls" },
        org: "FBI IC3",
        date: "2026-11-12",
        url: "https://www.ic3.gov/CSA/2026/261112.pdf",
      },
      {
        label: { ko: "이란 수도시설 공격 악성코드, 단순하고 AI 작성 가능성", en: "The malware Iran used to hack US water utilities was likely AI-coded" },
        org: "WIRED",
        date: "2026-12-09",
        url: "https://www.wired.com/story/the-malware-iran-used-to-hack-us-water-utilities-was-disruptive-simple-and-likely-ai-coded/",
      },
    ],
    globe: { lat: 39.9042, lng: 116.4074, label: { ko: "베이징", en: "Beijing" } },
  },
] as const;

const CARD_BY_ID = new Map(ESPIONAGE_CARDS.map((card) => [card.id, card]));
const AGENCY_BY_ID = new Map(ESPIONAGE_AGENCIES.map((agency) => [agency.id, agency]));
const HUB_BY_ID = new Map(ESPIONAGE_HUBS.map((hub) => [hub.id, hub]));

export function findEspionageCard(id: string | null | undefined): EspionageCard | null {
  return id ? CARD_BY_ID.get(id) ?? null : null;
}

export function findEspionageAgency(id: string | null | undefined): EspionageAgency | null {
  return id ? AGENCY_BY_ID.get(id) ?? null : null;
}

export function findEspionageHub(id: string | null | undefined): EspionageHub | null {
  return id ? HUB_BY_ID.get(id) ?? null : null;
}

export function agenciesOfBloc(bloc: EspionageBlocId): EspionageAgency[] {
  return ESPIONAGE_AGENCIES.filter((agency) => agency.bloc === bloc);
}

export function cardsOfBloc(bloc: EspionageBlocId): EspionageCard[] {
  return ESPIONAGE_CARDS.filter((card) => card.bloc === bloc);
}

export function cardsForScope(
  bloc: EspionageBlocId | "all",
  category: EspionageCategoryId | "all",
): EspionageCard[] {
  return ESPIONAGE_CARDS.filter(
    (card) => (bloc === "all" || card.bloc === bloc) && (category === "all" || card.category === category),
  );
}

/** 카드에 붙은 기관 약칭을 ", " 로 이어 붙인다 */
export function agencyAbbrLine(card: EspionageCard): string {
  return card.agencies
    .map((id) => AGENCY_BY_ID.get(id)?.abbr)
    .filter((value): value is string => Boolean(value))
    .join(" · ");
}

export function cardsOfAgency(agencyId: string): EspionageCard[] {
  return ESPIONAGE_CARDS.filter((card) => card.agencies.includes(agencyId));
}

/** 수장 표시 — 없으면 화면이 「미확인」으로 적는다 */
export function chiefLabel(agency: EspionageAgency, en: boolean): string {
  if (agency.chief) return agency.chief;
  return en ? "Unconfirmed" : "미확인";
}

export function blocById(id: EspionageBlocId): EspionageBloc {
  return ESPIONAGE_BLOCS.find((bloc) => bloc.id === id) ?? ESPIONAGE_BLOCS[0];
}

export function categoryById(id: EspionageCategoryId): EspionageCategory {
  return ESPIONAGE_CATEGORIES.find((cat) => cat.id === id) ?? ESPIONAGE_CATEGORIES[0];
}

/** AI 악용 사이버 해킹 키워드 — 공개 보안기관·위협인텔 보고서 표현 기준 */
export const ESPIONAGE_CYBER_KEYWORDS: readonly string[] = [
  "ai-enabled cyber",
  "ai-fueled cyberattack",
  "ai cyberattack",
  "llm-assisted",
  "llm-powered malware",
  "ai phishing",
  "ai spearphishing",
  "deepfake",
  "voice cloning",
  "prompt injection",
  "model poisoning",
  "ai supply chain",
  "agentic ai",
  "artex",
  "promptsteal",
  "turntag",
  "facestealer",
  "ai 해킹",
  "ai 사이버",
  "딥페이크",
] as const;

/**
 * 「첩보전」 사이버 분류 매칭 — 제목·요약에서 AI 악용 사이버 해킹 신호를 읽어 사이버 분류에 잇는다.
 * 귀속·기법은 공개 보안기관·위협인텔 보고서 기준이며 단정하지 않는다(AI_CYBER_ATTRIBUTION_NOTE).
 */
export function classifyEspionageCyber(text: string | null | undefined): {
  category: "cyber";
  hit: AiCyberHit;
  note: typeof AI_CYBER_ATTRIBUTION_NOTE;
} | null {
  const hit = classifyAiCyber(text);
  if (!hit) return null;
  return { category: "cyber", hit, note: AI_CYBER_ATTRIBUTION_NOTE };
}
