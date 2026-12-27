/**
 * 비군사 전략 인프라 — 해협·항로에 닿은 에너지 터미널과 항만 (2026-12-25).
 *
 * 군사 자료가 아니다. 사건이 터졌을 때 "그 자리에 이런 시설이 있었다"를 근거 줄로 붙이고,
 * 시설이 닿는 자산(원유·LNG·곡물)과 잇기 위한 짧은 목록이다. 발전소·송전망·철도·케이블 경로 같은
 * 지도 백과 층은 넣지 않는다(CLAUDE.md 「새 기능·레이어 추가 기준」).
 *
 * 값마다 출처 URL과 확인일을 둔다. 출처는 위키백과 문서 하나이고, 좌표가 문서에 없는 곳은
 * 기존 감시 목록(`energyFacilities.ts`)의 근사값을 쓰고 `coordStatus: "unverified"`로 적는다.
 * 확인일은 문서 보관본을 읽은 날이다. 시설의 가동 상태는 그 뒤에 바뀌었을 수 있다.
 */

export type StrategicInfraKind = "oil-terminal" | "lng" | "port" | "refinery-hub";

export type StrategicInfraSeaRegion = "hormuz" | "red-sea" | "black-sea" | "baltic" | "med";

/** `likely`: 출처 문서가 좌표를 적었다. `unverified`: 출처에 좌표가 없어 기존 목록의 근사값을 썼다. */
export type StrategicInfraCoordStatus = "likely" | "unverified";

export type StrategicInfraSite = {
  id: string;
  nameKo: string;
  nameEn: string;
  /** ISO 3166-1 alpha-2 */
  country: string;
  kind: StrategicInfraKind;
  seaRegion: StrategicInfraSeaRegion;
  lat: number;
  lng: number;
  coordStatus: StrategicInfraCoordStatus;
  /** 좌표가 어디서 왔는지 한 줄 */
  coordSource: string;
  roleKo: string;
  roleEn: string;
  sourceUrl: string;
  /** 출처 문서를 읽은 날 (YYYY-MM-DD) */
  asOf: string;
};

export const STRATEGIC_INFRA_KIND_KO: Record<StrategicInfraKind, string> = {
  "oil-terminal": "원유 수출터미널",
  lng: "LNG 단지",
  port: "항만",
  "refinery-hub": "정유·수출 거점",
};

export const STRATEGIC_INFRA_KIND_EN: Record<StrategicInfraKind, string> = {
  "oil-terminal": "Oil export terminal",
  lng: "LNG complex",
  port: "Port",
  "refinery-hub": "Refining and export hub",
};

export const STRATEGIC_INFRA_SEA_KO: Record<StrategicInfraSeaRegion, string> = {
  hormuz: "호르무즈·걸프",
  "red-sea": "홍해",
  "black-sea": "흑해",
  baltic: "발트해",
  med: "동지중해",
};

const WIKI = "https://en.wikipedia.org/wiki/";
const AS_OF = "2026-12-25";
const PAGE_COORD = "위키백과 문서에 적힌 좌표";
const LIST_COORD = "기존 감시 목록(energyFacilities)의 근사 좌표, 출처 문서에는 좌표 없음";

export const STRATEGIC_INFRA_SITES: readonly StrategicInfraSite[] = [
  {
    id: "infra-ras-tanura",
    nameKo: "라스 타누라",
    nameEn: "Ras Tanura",
    country: "SA",
    kind: "oil-terminal",
    seaRegion: "hormuz",
    lat: 26.633,
    lng: 50.15,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "사우디 동부의 정유소와 원유 수출 항구가 있는 산업 단지. 위키백과는 세계 원유 수출의 약 20%가 이 항구를 거친다고 적는다.",
    roleEn: "Industrial complex with a refinery and an oil export port in eastern Saudi Arabia. Wikipedia says about 20 percent of global oil exports pass through the port.",
    sourceUrl: `${WIKI}Ras_Tanura`,
    asOf: AS_OF,
  },
  {
    id: "infra-ras-laffan",
    nameKo: "라스 라판",
    nameEn: "Ras Laffan",
    country: "QA",
    kind: "lng",
    seaRegion: "hormuz",
    lat: 25.86,
    lng: 51.54,
    coordStatus: "unverified",
    coordSource: LIST_COORD,
    roleKo: "카타르의 LNG·GTL 단지. 위키백과는 세계 최대 LNG 수출 시설이 있는 곳이라고 적는다.",
    roleEn: "Qatar's LNG and gas-to-liquids hub. Wikipedia describes it as home to the world's largest LNG export facility.",
    sourceUrl: `${WIKI}Ras_Laffan`,
    asOf: AS_OF,
  },
  {
    id: "infra-kharg",
    nameKo: "하르그 섬",
    nameEn: "Kharg Island",
    country: "IR",
    kind: "oil-terminal",
    seaRegion: "hormuz",
    lat: 29.245,
    lng: 50.31,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "이란 원유 수출의 중심 섬 터미널. 위키백과는 이란 석유제품 수출의 최대 90%를 처리하고 3천만 배럴까지 저장한다고 적는다.",
    roleEn: "Iran's main island oil terminal. Wikipedia says it handles up to 90 percent of Iran's oil product exports and stores up to 30 million barrels.",
    sourceUrl: `${WIKI}Kharg_Island`,
    asOf: AS_OF,
  },
  {
    id: "infra-fujairah",
    nameKo: "푸자이라 항",
    nameEn: "Port of Fujairah",
    country: "AE",
    kind: "oil-terminal",
    seaRegion: "hormuz",
    lat: 25.188,
    lng: 56.36,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "호르무즈 해협 밖(오만만)에 있는 UAE 항구. 하브샨–푸자이라 송유관이 호르무즈를 거치지 않는 수출 길이 된다고 위키백과가 적는다.",
    roleEn: "UAE port outside the Strait of Hormuz, on the Gulf of Oman. Wikipedia says the Habshan–Fujairah pipeline lets the UAE export oil without passing Hormuz.",
    sourceUrl: `${WIKI}Port_of_Fujairah`,
    asOf: AS_OF,
  },
  {
    id: "infra-shahid-rajaee",
    nameKo: "샤히드 라자이 항",
    nameEn: "Shahid Rajaee Port",
    country: "IR",
    kind: "port",
    seaRegion: "hormuz",
    lat: 27.15,
    lng: 56.18,
    coordStatus: "unverified",
    coordSource: LIST_COORD,
    roleKo: "호르무즈 해협 북안, 반다르아바스 서남서쪽 약 14.5km의 컨테이너 항. 이란 항만 하역의 약 85%를 처리한다고 위키백과가 적는다.",
    roleEn: "Container port on the north shore of the Strait of Hormuz, about 14.5 km west-southwest of Bandar Abbas. Wikipedia says it handles about 85 percent of Iranian port cargo.",
    sourceUrl: `${WIKI}Shahid_Rajaee_Port`,
    asOf: AS_OF,
  },
  {
    id: "infra-yanbu",
    nameKo: "얀부",
    nameEn: "Yanbu",
    country: "SA",
    kind: "refinery-hub",
    seaRegion: "red-sea",
    lat: 24.089,
    lng: 38.062,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "홍해 연안의 사우디 정유·수출 거점. 동부 유전에서 오는 송유관 세 줄이 이곳에서 끝난다.",
    roleEn: "Saudi refining and export hub on the Red Sea coast. Three pipelines from the eastern oilfields end here.",
    sourceUrl: `${WIKI}Yanbu`,
    asOf: AS_OF,
  },
  {
    id: "infra-eilat",
    nameKo: "에일라트 항",
    nameEn: "Port of Eilat",
    country: "IL",
    kind: "port",
    seaRegion: "red-sea",
    lat: 29.532,
    lng: 34.94,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "이스라엘의 유일한 홍해 항구. 위키백과는 2025년 7월 후티 봉쇄 뒤 가동이 멈췄다고 적는다. 지금 가동 상태는 확인하지 않았다.",
    roleEn: "Israel's only Red Sea port. Wikipedia says it shut down in July 2025 after a Houthi blockade. Current operating status was not checked.",
    sourceUrl: `${WIKI}Port_of_Eilat`,
    asOf: AS_OF,
  },
  {
    id: "infra-novorossiysk",
    nameKo: "노보로시스크 항",
    nameEn: "Port of Novorossiysk",
    country: "RU",
    kind: "port",
    seaRegion: "black-sea",
    lat: 44.733,
    lng: 37.783,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "흑해의 러시아 대형 항. 위키백과는 셰스하리스 석유터미널이 2012년까지 러시아 원유 수출의 30% 넘게를 처리했고, 곡물 터미널도 있다고 적는다.",
    roleEn: "Major Russian Black Sea port. Wikipedia says the Sheskharis oil terminal handled more than 30 percent of Russian oil exports by 2012, and grain terminals operate here too.",
    sourceUrl: `${WIKI}Port_of_Novorossiysk`,
    asOf: AS_OF,
  },
  {
    id: "infra-cpc",
    nameKo: "CPC 해상터미널",
    nameEn: "CPC Marine Terminal",
    country: "RU",
    kind: "oil-terminal",
    seaRegion: "black-sea",
    lat: 44.67,
    lng: 37.63,
    coordStatus: "unverified",
    coordSource: LIST_COORD,
    roleKo: "노보로시스크 항 안의 CPC 터미널(노보로시스크-2). 위키백과는 카자흐스탄 원유 수출 대부분이 텡기스 유전에서 이 송유관을 거쳐 나간다고 적는다.",
    roleEn: "CPC terminal (Novorossiysk-2) at the Port of Novorossiysk. Wikipedia says almost all of Kazakhstan's oil exports leave through it, mainly via the pipeline from the Tengiz field.",
    sourceUrl: `${WIKI}Caspian_Pipeline_Consortium`,
    asOf: AS_OF,
  },
  {
    id: "infra-primorsk",
    nameKo: "프리모르스크",
    nameEn: "Primorsk",
    country: "RU",
    kind: "oil-terminal",
    seaRegion: "baltic",
    lat: 60.367,
    lng: 28.617,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "발트해 최대 석유 터미널로 알려진 곳. 발트 송유관 시스템의 종점이고 2001년 12월에 가동을 시작했다.",
    roleEn: "Reportedly the largest oil terminal on the Baltic Sea, the end of the Baltic Pipeline System, in operation since December 2001.",
    sourceUrl: `${WIKI}Primorsk,_Leningrad_Oblast`,
    asOf: AS_OF,
  },
  {
    id: "infra-ust-luga",
    nameKo: "우스트루가 항",
    nameEn: "Ust-Luga",
    country: "RU",
    kind: "port",
    seaRegion: "baltic",
    lat: 59.66,
    lng: 28.277,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "석탄·비료 같은 건화물 중심 항. 발트 3국을 거치지 않고 건화물을 내보내려고 일부러 지었다고 위키백과가 적는다.",
    roleEn: "Coal and fertiliser port, built in part so Russia could ship dry cargo without passing through the Baltic states, according to Wikipedia.",
    sourceUrl: `${WIKI}Ust-Luga`,
    asOf: AS_OF,
  },
  {
    id: "infra-odesa",
    nameKo: "오데사 항",
    nameEn: "Port of Odesa",
    country: "UA",
    kind: "port",
    seaRegion: "black-sea",
    lat: 46.504,
    lng: 30.744,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "우크라이나의 흑해 항. 곡물 터미널과 주요 석유 터미널이 항구 북쪽에 있다고 위키백과가 적는다.",
    roleEn: "Ukrainian Black Sea port. Wikipedia places the grain and main oil terminals in the northern part of the port.",
    sourceUrl: `${WIKI}Port_of_Odesa`,
    asOf: AS_OF,
  },
  {
    id: "infra-haifa",
    nameKo: "하이파 항",
    nameEn: "Port of Haifa",
    country: "IL",
    kind: "port",
    seaRegion: "med",
    lat: 32.82,
    lng: 35.004,
    coordStatus: "likely",
    coordSource: PAGE_COORD,
    roleKo: "이스라엘 3대 국제 항구 가운데 가장 큰 항. 연간 약 3천만 톤을 처리한다고 위키백과가 적는다.",
    roleEn: "Largest of Israel's three major international seaports, handling about 30 million tons of cargo a year according to Wikipedia.",
    sourceUrl: `${WIKI}Port_of_Haifa`,
    asOf: AS_OF,
  },
];
