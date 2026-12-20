/**
 * 지상 전략 시설 3D 레이어의 단일 진실 원천(SSOT).
 *
 * 이 목록은 이미 지구본 데이터로 쓰고 있는 공개 자료(OSINT 거점 사전·에너지 시설 목록·
 * 핵심 노드 아틀라스)에, 2026-12-20 OpenStreetMap Nominatim 공개 지명 검색으로 좌표를
 * 확인한 반도체 팹·원전·대형 수력 허브를 더해 만든다.
 *
 * 원칙
 *  - 좌표·이름·분류만 둔다. 여기서 "무엇이 일어났다"고 말하지 않는다(이상·타격은
 *    `src/lib/groundFacilitySignals.ts`가 실제 감지 자료와 대조해 따로 붙인다).
 *  - 미군기지는 넣지 않는다. 미군기지는 기존 성조기 심볼(`usMilitaryBaseIcons`)만 쓴다.
 *    `military-bases.json`에서 동적으로 읽는 비(非)미국 기지도 `militaryBaseForceId`로
 *    `us`를 걸러 낸다(`src/lib/groundMilitaryBases.ts`).
 *  - 좌표가 확인되지 않은 시설은 넣지 않는다. 대략 중심(시·단지)만 확인된 곳은
 *    `typeLabel`에 그 사실을 적는다.
 */

import { CRITICAL_NODES } from "@/data/criticalNodes";
import { DPRK_STRATEGIC_SITES } from "@/data/dprkStrategicSites";
import { CHINA_OSINT_PLACES } from "@/data/chinaOsintPlaces";
import { RUSSIA_OSINT_PLACES } from "@/data/russiaOsintPlaces";
import { IRAN_OSINT_PLACES } from "@/data/iranOsintPlaces";
import {
  ENERGY_FACILITIES as STRIKE_ENERGY_FACILITIES,
  type EnergyFacilityKind,
} from "@/data/energyFacilities";
import { ENERGY_FACILITIES as ANOMALY_ENERGY_FACILITIES } from "@/lib/energyAnomaly";

export type GroundFacilityKind = "nuclear" | "energy" | "chip" | "military" | "power";

/** 군사기지 3D 형태 변형 — 공군·해군·미사일·사령부/방공 */
export type GroundMilitarySubtype = "airbase" | "naval" | "missile" | "command";

export type GroundFacility = {
  id: string;
  kind: GroundFacilityKind;
  subtype?: GroundMilitarySubtype;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** ISO 3166-1 alpha-2 (가능한 경우) */
  country?: string | null;
  /** 화면에 붙이는 한 줄 분류 (예: "공군기지", "반도체 팹") */
  typeLabelKo?: string;
  typeLabelEn?: string;
  /** `lib/energyAnomaly` 감시 시설 id — 지진·열점 이상 매칭용 */
  energyAnomalyIds?: readonly string[];
  /** `data/energyFacilities` 공습 불꽃 시설 태그 id — 타격 속보 매칭용 */
  strikeFacilityIds?: readonly string[];
  /** 자료 출처 한 줄 */
  source: string;
  /**
   * 군사 목적 전략 핵시설(`data/strategicNuclearSites`) 메타데이터.
   * 일반 원전·에너지 시설에는 없다.
   */
  strategicNuclear?: {
    siteId: string;
    roles: readonly import("@/data/strategicNuclearSites").StrategicNuclearRole[];
    roleKo: string;
    roleEn: string;
    countryKo: string;
    countryEn: string;
    sourceUrl: string;
    precisionKm?: number;
    coordSource: string;
    /** 기존 USGS 천발 지진파(`nuclear-site-seismic`) 감시 목록과 같은 id이면 그 id */
    seismicWatchId: string | null;
  };
};

export const GROUND_FACILITY_KIND_LABEL: Record<GroundFacilityKind, { ko: string; en: string }> = {
  nuclear: { ko: "원전·핵시설", en: "Nuclear site" },
  energy: { ko: "정유·LNG·터미널", en: "Refinery · LNG · terminal" },
  chip: { ko: "반도체·핵심 제조", en: "Semiconductor / critical manufacturing" },
  military: { ko: "군사기지·미사일 거점", en: "Military base / missile site" },
  power: { ko: "전력 허브·변전", en: "Power hub / grid node" },
};

export const GROUND_FACILITY_ATTRIBUTION =
  "공개 OSINT 사전 · GEM/에너지 시설 목록 · OpenStreetMap contributors (ODbL) · Critical Node Atlas (MIT)";

function isFiniteLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180;
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371.0088;
  const p = Math.PI / 180;
  const a =
    0.5 -
    Math.cos((bLat - aLat) * p) / 2 +
    (Math.cos(aLat * p) * Math.cos(bLat * p) * (1 - Math.cos((bLng - aLng) * p))) / 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * 2026-12-20 OSM Nominatim 공개 검색으로 좌표를 확인한 반도체 팹·핵심 제조 거점.
 * 검색 결과의 OSM 객체(공장·산업단지 폴리곤) 중심을 쓴다.
 */
const CURATED_CHIP_SITES: ReadonlyArray<{
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  country: string;
  typeLabelKo?: string;
  typeLabelEn?: string;
}> = [
  { id: "tsmc-fab18", nameKo: "TSMC 난커 18공장", nameEn: "TSMC Fab 18 (Tainan)", lat: 23.1161, lng: 120.2615, country: "TW" },
  { id: "tsmc-fab22", nameKo: "TSMC 가오슝 22공장", nameEn: "TSMC Fab 22 (Kaohsiung)", lat: 22.7099, lng: 120.3133, country: "TW" },
  { id: "tsmc-fab7-hsinchu", nameKo: "TSMC 신주 7공장", nameEn: "TSMC Fab 7 (Hsinchu)", lat: 24.7773, lng: 120.993, country: "TW" },
  { id: "tsmc-hq-hsinchu", nameKo: "TSMC 신주 본사·공장", nameEn: "TSMC Hsinchu HQ & fab", lat: 24.7731, lng: 121.0124, country: "TW" },
  { id: "tsmc-taichung", nameKo: "TSMC 타이중 팹", nameEn: "TSMC Taichung (AP5)", lat: 24.2153, lng: 120.6161, country: "TW" },
  { id: "tsmc-arizona", nameKo: "TSMC 애리조나 Fab 21", nameEn: "TSMC Arizona Fab 21", lat: 33.7779, lng: -112.1622, country: "US" },
  { id: "jasm-kumamoto", nameKo: "JASM 구마모토(TSMC)", nameEn: "JASM Kumamoto (TSMC)", lat: 32.8865, lng: 130.8433, country: "JP" },
  { id: "samsung-pyeongtaek", nameKo: "삼성전자 평택캠퍼스", nameEn: "Samsung Pyeongtaek campus", lat: 37.0356, lng: 127.0602, country: "KR" },
  { id: "samsung-hwaseong", nameKo: "삼성전자 화성캠퍼스", nameEn: "Samsung Hwaseong campus", lat: 37.2185, lng: 127.066, country: "KR" },
  { id: "samsung-giheung", nameKo: "삼성전자 기흥캠퍼스", nameEn: "Samsung Giheung campus", lat: 37.2288, lng: 127.0842, country: "KR" },
  { id: "skhynix-icheon", nameKo: "SK하이닉스 이천캠퍼스", nameEn: "SK hynix Icheon campus", lat: 37.2501, lng: 127.4821, country: "KR" },
  { id: "intel-ocotillo", nameKo: "인텔 오코틸로(챈들러)", nameEn: "Intel Ocotillo campus (Chandler)", lat: 33.2414, lng: -111.8849, country: "US" },
  { id: "intel-hillsboro", nameKo: "인텔 론러에이커스(힐즈버러)", nameEn: "Intel Ronler Acres (Hillsboro)", lat: 45.5464, lng: -122.9118, country: "US" },
  { id: "intel-leixlip", nameKo: "인텔 레익슬립(아일랜드)", nameEn: "Intel Ireland (Leixlip)", lat: 53.3737, lng: -6.5215, country: "IE" },
  { id: "intel-kiryat-gat", nameKo: "인텔 키르얏가트", nameEn: "Intel Kiryat Gat", lat: 31.5946, lng: 34.79, country: "IL" },
  { id: "micron-boise", nameKo: "마이크론 보이시", nameEn: "Micron Boise", lat: 43.5275, lng: -116.1444, country: "US" },
  { id: "micron-manassas", nameKo: "마이크론 매너서스", nameEn: "Micron Manassas", lat: 38.7483, lng: -77.505, country: "US" },
  { id: "micron-hiroshima", nameKo: "마이크론 히로시마", nameEn: "Micron Hiroshima", lat: 34.3851, lng: 132.684, country: "JP" },
  { id: "gf-malta", nameKo: "글로벌파운드리스 Fab 8(몰타)", nameEn: "GlobalFoundries Fab 8 (Malta)", lat: 42.9708, lng: -73.7565, country: "US" },
  { id: "umc-hsinchu", nameKo: "UMC 신주", nameEn: "UMC Hsinchu", lat: 24.7703, lng: 121.0205, country: "TW" },
  { id: "ti-sherman", nameKo: "텍사스인스트루먼트 셔먼", nameEn: "Texas Instruments Sherman", lat: 33.5655, lng: -96.6083, country: "US" },
  { id: "infineon-dresden", nameKo: "인피니언 드레스덴", nameEn: "Infineon Dresden", lat: 51.104, lng: 13.7756, country: "DE" },
  { id: "st-crolles", nameKo: "ST마이크로 크롤", nameEn: "STMicroelectronics Crolles", lat: 45.2689, lng: 5.8811, country: "FR" },
  { id: "skhynix-wuxi", nameKo: "SK하이닉스 우시", nameEn: "SK hynix Wuxi", lat: 31.544, lng: 120.3902, country: "CN" },
  { id: "skhynix-dalian", nameKo: "SK하이닉스 다롄", nameEn: "SK hynix Dalian", lat: 39.0787, lng: 121.8741, country: "CN" },
  { id: "samsung-xian", nameKo: "삼성전자 시안", nameEn: "Samsung Xi'an", lat: 34.1075, lng: 108.7958, country: "CN" },
  { id: "samsung-austin", nameKo: "삼성 오스틴 반도체", nameEn: "Samsung Austin Semiconductor", lat: 30.375, lng: -97.6378, country: "US" },
  { id: "kioxia-yokkaichi", nameKo: "키오시아 요카이치", nameEn: "Kioxia Yokkaichi", lat: 35.0196, lng: 136.6122, country: "JP" },
];

/** 2026-12-20 OSM Nominatim 공개 검색으로 좌표를 확인한 원전·핵시설. */
const CURATED_NUCLEAR_SITES: ReadonlyArray<{
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  country: string;
}> = [
  { id: "hinkley-point", nameKo: "힝클리포인트 원전", nameEn: "Hinkley Point NPP", lat: 51.2092, lng: -3.1274, country: "GB" },
  { id: "sizewell-b", nameKo: "사이즈웰 B 원전", nameEn: "Sizewell B NPP", lat: 52.2145, lng: 1.6189, country: "GB" },
  { id: "sellafield", nameKo: "셀라필드 핵시설", nameEn: "Sellafield", lat: 54.4166, lng: -3.5102, country: "GB" },
  { id: "torness", nameKo: "토네스 원전", nameEn: "Torness NPP", lat: 55.9683, lng: -2.4088, country: "GB" },
  { id: "flamanville", nameKo: "플라망빌 원전", nameEn: "Flamanville NPP", lat: 49.538, lng: -1.8809, country: "FR" },
  { id: "penly", nameKo: "펜리 원전", nameEn: "Penly NPP", lat: 49.9756, lng: 1.2152, country: "FR" },
  { id: "taishan", nameKo: "타이산 원전", nameEn: "Taishan NPP", lat: 21.9122, lng: 112.9796, country: "CN" },
  { id: "yangjiang", nameKo: "양장 원전", nameEn: "Yangjiang NPP", lat: 21.7095, lng: 112.2621, country: "CN" },
  { id: "daya-bay", nameKo: "다야완 원전", nameEn: "Daya Bay NPP", lat: 22.5971, lng: 114.5443, country: "CN" },
  { id: "fuqing", nameKo: "푸칭 원전", nameEn: "Fuqing NPP", lat: 25.4428, lng: 119.4454, country: "CN" },
  { id: "hongyanhe", nameKo: "훙옌허 원전", nameEn: "Hongyanhe NPP", lat: 39.7916, lng: 121.4811, country: "CN" },
  { id: "haiyang", nameKo: "하이양 원전", nameEn: "Haiyang NPP", lat: 36.7111, lng: 121.3855, country: "CN" },
  { id: "sanmen", nameKo: "산먼 원전", nameEn: "Sanmen NPP", lat: 29.0991, lng: 121.6405, country: "CN" },
  { id: "qinshan", nameKo: "친산 원전", nameEn: "Qinshan NPP", lat: 30.4487, lng: 120.9362, country: "CN" },
  { id: "ohi", nameKo: "오이 원전", nameEn: "Ōi NPP", lat: 35.5411, lng: 135.6509, country: "JP" },
  { id: "kudankulam", nameKo: "쿠단쿨람 원전", nameEn: "Kudankulam NPP", lat: 8.1724, lng: 77.7042, country: "IN" },
  { id: "tarapur", nameKo: "타라푸르 원전", nameEn: "Tarapur NPP", lat: 19.8325, lng: 72.6686, country: "IN" },
  { id: "kalpakkam", nameKo: "칼팍캄 원전(인근)", nameEn: "Kalpakkam (town, NPP nearby)", lat: 12.5093, lng: 80.1572, country: "IN" },
  { id: "karachi-npp", nameKo: "카라치 원전", nameEn: "Karachi NPP", lat: 24.8454, lng: 66.7889, country: "PK" },
  { id: "kozloduy", nameKo: "코즐로두이 원전", nameEn: "Kozloduy NPP", lat: 43.7427, lng: 23.7769, country: "BG" },
  { id: "cernavoda", nameKo: "체르나보다 원전", nameEn: "Cernavodă NPP", lat: 44.321, lng: 28.0596, country: "RO" },
  { id: "temelin", nameKo: "테멜린 원전", nameEn: "Temelín NPP", lat: 49.1797, lng: 14.3777, country: "CZ" },
  { id: "dukovany", nameKo: "두코바니 원전", nameEn: "Dukovany NPP", lat: 49.084, lng: 16.1504, country: "CZ" },
  { id: "paks", nameKo: "팍스 원전", nameEn: "Paks NPP", lat: 46.5776, lng: 18.8487, country: "HU" },
  { id: "krsko", nameKo: "크르슈코 원전", nameEn: "Krško NPP", lat: 45.9382, lng: 15.5159, country: "SI" },
  { id: "almaraz", nameKo: "알마라스 원전", nameEn: "Almaraz NPP", lat: 39.8074, lng: -5.6956, country: "ES" },
  { id: "cofrentes", nameKo: "코프렌테스 원전", nameEn: "Cofrentes NPP", lat: 39.2146, lng: -1.0529, country: "ES" },
  { id: "asco", nameKo: "아스코 원전", nameEn: "Ascó NPP", lat: 41.2018, lng: 0.5663, country: "ES" },
  { id: "olkiluoto", nameKo: "올킬루오토 원전", nameEn: "Olkiluoto NPP", lat: 61.2372, lng: 21.4386, country: "FI" },
  { id: "loviisa", nameKo: "로비사 원전", nameEn: "Loviisa NPP", lat: 60.3707, lng: 26.3454, country: "FI" },
  { id: "forsmark", nameKo: "포르스마르크 원전", nameEn: "Forsmark NPP", lat: 60.4038, lng: 18.1686, country: "SE" },
  { id: "ringhals", nameKo: "링할스 원전", nameEn: "Ringhals NPP", lat: 57.2614, lng: 12.1106, country: "SE" },
  { id: "bruce", nameKo: "브루스 원전", nameEn: "Bruce NPP", lat: 44.323, lng: -81.5818, country: "CA" },
  { id: "darlington", nameKo: "달링턴 원전", nameEn: "Darlington NPP", lat: 43.8704, lng: -78.7197, country: "CA" },
  { id: "vogtle", nameKo: "보글 원전", nameEn: "Vogtle NPP", lat: 33.1394, lng: -81.7646, country: "US" },
  { id: "comanche-peak", nameKo: "코만치피크 원전", nameEn: "Comanche Peak NPP", lat: 32.2982, lng: -97.7922, country: "US" },
  { id: "angra", nameKo: "앙그라 원전", nameEn: "Angra NPP", lat: -23.0102, lng: -44.4564, country: "BR" },
  { id: "hanbit", nameKo: "한빛 원전", nameEn: "Hanbit NPP", lat: 35.4107, lng: 126.4171, country: "KR" },
  { id: "kori", nameKo: "고리 원전", nameEn: "Kori NPP", lat: 35.3205, lng: 129.2946, country: "KR" },
  { id: "dimona", nameKo: "디모나 핵연구센터", nameEn: "Dimona nuclear research center", lat: 31.0009, lng: 35.146, country: "IL" },
];

/** 대형 수력 발전 허브 — 초고압 전력망이 모이는 지점(공개 OSM 좌표). */
const CURATED_POWER_HUBS: ReadonlyArray<{
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  country: string;
}> = [
  { id: "three-gorges-dam", nameKo: "싼샤 댐 수력", nameEn: "Three Gorges Dam", lat: 30.8262, lng: 111.0076, country: "CN" },
  { id: "baihetan-dam", nameKo: "바이허탄 댐 수력", nameEn: "Baihetan Dam", lat: 27.2238, lng: 102.905, country: "CN" },
  { id: "xiluodu-dam", nameKo: "시뤄두 댐 수력", nameEn: "Xiluodu Dam", lat: 28.2585, lng: 103.6491, country: "CN" },
  { id: "xiangjiaba-dam", nameKo: "샹자바 댐 수력", nameEn: "Xiangjiaba Dam", lat: 28.6454, lng: 104.3936, country: "CN" },
  { id: "jinping-i-dam", nameKo: "진핑 1급 댐 수력", nameEn: "Jinping-I Dam", lat: 28.1833, lng: 101.6297, country: "CN" },
  { id: "longtan-dam", nameKo: "룽탄 댐 수력", nameEn: "Longtan Dam", lat: 25.0275, lng: 107.043, country: "CN" },
  { id: "itaipu-dam", nameKo: "이타이푸 댐 수력", nameEn: "Itaipu Dam", lat: -25.4246, lng: -54.567, country: "BR" },
  { id: "grand-coulee-dam", nameKo: "그랜드쿨리 댐 수력", nameEn: "Grand Coulee Dam", lat: 47.9574, lng: -118.9764, country: "US" },
  { id: "sayano-shushenskaya-dam", nameKo: "사야노슈셴스카야 댐 수력", nameEn: "Sayano-Shushenskaya Dam", lat: 52.8268, lng: 91.369, country: "RU" },
  { id: "gerd-nile", nameKo: "그랜드 에티오피아 르네상스 댐", nameEn: "Grand Ethiopian Renaissance Dam", lat: 11.2144, lng: 35.0925, country: "ET" },
];

/**
 * 2026-12-20 위키백과·OpenStreetMap 공개 좌표로 확인한 전력·가스 핵심 거점.
 * `@/lib/facilityFocus`의 POWER_FOCUS(독일)·EU_GAS_FOCUS가 이 좌표를 가리킨다.
 */
const CURATED_GRID_ENERGY_SITES: ReadonlyArray<{
  id: string;
  kind: "power" | "energy";
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  country: string;
  typeLabelKo: string;
  typeLabelEn: string;
  source: string;
}> = [
  { id: "neurath-power", kind: "power", nameKo: "노이라트 발전소", nameEn: "Neurath Power Station", lat: 51.0375, lng: 6.6161, country: "DE", typeLabelKo: "갈탄화력발전소 (RWE)", typeLabelEn: "Lignite power station (RWE)", source: "Wikipedia coordinates (2026-12-20)" },
  { id: "rehden-gas-storage", kind: "energy", nameKo: "레덴 가스 저장고", nameEn: "Rehden gas storage", lat: 52.6156531, lng: 8.492527, country: "DE", typeLabelKo: "지하 가스 저장고 (SEFE Storage)", typeLabelEn: "Underground gas storage (SEFE Storage)", source: "OpenStreetMap node (2026-12-20)" },
];

const ENERGY_STRIKE_KINDS = new Set<EnergyFacilityKind>([
  "refinery",
  "lng-terminal",
  "export-terminal",
  "oil-processing",
  "gas",
  "oil-depot",
  "pipeline-pump",
]);

const MILITARY_SUBTYPE_BY_KIND: Record<string, GroundMilitarySubtype> = {
  airbase: "airbase",
  airfield: "airbase",
  runway: "airbase",
  naval: "naval",
  "naval-base": "naval",
  shipyard: "naval",
  submarine: "naval",
  port: "naval",
  launch: "missile",
  missile: "missile",
  "missile-base": "missile",
  "plarf-silo": "missile",
  "space-launch": "missile",
  munitions: "missile",
  "defense-industry": "command",
  command: "command",
  "theater-hq": "command",
  "air-defense": "command",
  airdef: "command",
  // OSINT 사전의 묶음 이름 — 시설 성격에 맞는 3D 형태를 고른다
  "nuclear-strategic": "missile",
  "pacific-far-east": "naval",
  "arctic-nsr": "airbase",
  "africa-syria": "command",
  "overseas-base": "naval",
  "military-base": "command",
};

function subtypeOf(raw: string | undefined): GroundMilitarySubtype | undefined {
  if (!raw) return undefined;
  return MILITARY_SUBTYPE_BY_KIND[raw.toLowerCase()];
}

export function buildGroundFacilities(): GroundFacility[] {
  const out: GroundFacility[] = [];
  const seen = new Set<string>();
  /**
   * 같은 종류의 시설이 3km 안에 이미 있으면 새 항목을 만들지 않는다.
   * 에너지 감시 목록·공습 태그 목록·OSINT 사전이 같은 시설을 조금 다른 좌표로
   * 갖고 있어서, 그대로 두면 3D 블록이 두 겹으로 겹쳐 선다.
   * 이미 있는 쪽에 매칭용 id를 합친다.
   */
  const push = (f: GroundFacility) => {
    if (!isFiniteLatLng(f.lat, f.lng)) return;
    if (seen.has(f.id)) return;
    const dup = out.find(
      (x) =>
        x.kind === f.kind &&
        (x.subtype ?? "") === (f.subtype ?? "") &&
        haversineKm(x.lat, x.lng, f.lat, f.lng) <= 3,
    );
    if (dup) {
      if (f.strikeFacilityIds?.length) {
        dup.strikeFacilityIds = [
          ...new Set([...(dup.strikeFacilityIds ?? []), ...f.strikeFacilityIds]),
        ];
      }
      if (f.energyAnomalyIds?.length) {
        dup.energyAnomalyIds = [
          ...new Set([...(dup.energyAnomalyIds ?? []), ...f.energyAnomalyIds]),
        ];
      }
      return;
    }
    seen.add(f.id);
    out.push(f);
  };

  /* ── 1) 에너지 이상 감시 시설 (lib/energyAnomaly) — 이상·지진·열점 매칭의 기준 목록 ── */
  const mergedAnomalyIds = new Map<string, string>();
  for (const f of ANOMALY_ENERGY_FACILITIES) {
    const kind: GroundFacilityKind =
      f.type === "nuclear" ? "nuclear" : f.type === "subsea-cable" ? "power" : "energy";
    const id = f.type === "subsea-cable" ? `cable:${f.id}` : `anom:${f.id}`;
    mergedAnomalyIds.set(f.id, id);
    push({
      id,
      kind,
      nameKo: f.nameKo,
      nameEn: f.nameEn,
      lat: f.lat,
      lng: f.lng,
      country: f.countryCode,
      typeLabelKo: f.type === "subsea-cable" ? "해저케이블 거점" : undefined,
      typeLabelEn: f.type === "subsea-cable" ? "Subsea cable landing hub" : undefined,
      energyAnomalyIds: [f.id],
      source: "energyAnomaly.ENERGY_FACILITIES",
    });
  }

  /* ── 2) 공습 불꽃 시설 태그 목록 (data/energyFacilities) — 가까운 감시 시설에 합치고, 남으면 새로 넣는다 ── */
  const anomalyFacilities = ANOMALY_ENERGY_FACILITIES;
  for (const f of STRIKE_ENERGY_FACILITIES) {
    if (!ENERGY_STRIKE_KINDS.has(f.kind)) continue;
    let hostId: string | null = null;
    let best = 25;
    for (const a of anomalyFacilities) {
      const km = haversineKm(f.lat, f.lng, a.lat, a.lng);
      if (km <= best) {
        best = km;
        hostId = mergedAnomalyIds.get(a.id) ?? null;
      }
    }
    if (hostId) {
      const host = out.find((x) => x.id === hostId);
      if (host) {
        host.strikeFacilityIds = [...(host.strikeFacilityIds ?? []), f.id];
        continue;
      }
    }
    push({
      id: `strike:${f.id}`,
      kind: "energy",
      nameKo: f.nameKo,
      nameEn: f.nameEn,
      lat: f.lat,
      lng: f.lng,
      country: f.country,
      typeLabelKo: "에너지 시설",
      typeLabelEn: "Energy facility",
      strikeFacilityIds: [f.id],
      source: "energyFacilities.ENERGY_FACILITIES",
    });
  }

  /* ── 3) 중국 OSINT 거점 ── */
  const CN_MILITARY = new Set([
    "plarf-silo",
    "space-launch",
    "missile-base",
    "theater-hq",
    "naval-base",
    "shipyard",
    "airbase",
    "overseas-base",
  ]);
  const CN_ENERGY = new Set(["gas-field", "energy-infra", "energy-chokepoint", "spr"]);
  for (const p of CHINA_OSINT_PLACES) {
    let kind: GroundFacilityKind | null = null;
    if (p.category === "semiconductor") kind = "chip";
    else if (CN_MILITARY.has(p.category)) kind = "military";
    else if (CN_ENERGY.has(p.category)) kind = "energy";
    if (!kind) continue;
    push({
      id: `cn:${p.id}`,
      kind,
      subtype: kind === "military" ? subtypeOf(p.category) : undefined,
      nameKo: p.nameKo,
      nameEn: p.nameEn,
      lat: p.lat,
      lng: p.lng,
      country: "CN",
      typeLabelKo: p.category === "semiconductor" ? "반도체 팹(도시 단위 중심)" : undefined,
      typeLabelEn: p.category === "semiconductor" ? "Semiconductor (city-level center)" : undefined,
      source: "chinaOsintPlaces",
    });
  }

  /* ── 4) 러시아 OSINT 거점 ── */
  const RU_ENERGY_IDS = new Set([
    "ru-ust-luga",
    "ru-primorsk",
    "ru-sabetta",
    "ru-ura-guba-lng",
    "ru-belokamenka",
    "ru-novorossiysk",
  ]);
  const RU_SKIP_IDS = new Set(["ru-kremlin", "ru-mod-frunzenskaya", "ru-astrakhan", "ru-gazprom-lakhta"]);
  for (const p of RUSSIA_OSINT_PLACES) {
    if (RU_SKIP_IDS.has(p.id)) continue;
    let kind: GroundFacilityKind;
    if (RU_ENERGY_IDS.has(p.id)) kind = "energy";
    else if (p.id === "ru-sarov") kind = "nuclear";
    else kind = "military";
    // 공습 태그 목록에 같은 시설이 있으면 새로 만들지 않고 그쪽에 id를 붙인다
    const linkedStrikeId = (p as { energyFacilityId?: string }).energyFacilityId;
    if (linkedStrikeId) {
      const host = out.find((x) => x.strikeFacilityIds?.includes(linkedStrikeId));
      if (host) continue;
    }
    push({
      id: `ru:${p.id}`,
      kind,
      subtype:
        kind !== "military"
          ? undefined
          : p.id === "ru-kaspiysk"
            ? "naval"
            : subtypeOf(p.group),
      nameKo: p.nameKo,
      nameEn: p.nameEn,
      lat: p.lat,
      lng: p.lng,
      country: "RU",
      typeLabelKo: kind === "military" ? p.kindKo : undefined,
      typeLabelEn: kind === "military" ? p.kindEn : undefined,
      strikeFacilityIds: linkedStrikeId && kind === "energy" ? [linkedStrikeId] : undefined,
      source: "russiaOsintPlaces",
    });
  }

  /* ── 5) 이란 OSINT 거점 ── */
  for (const p of IRAN_OSINT_PLACES) {
    let kind: GroundFacilityKind | null = null;
    if (p.group === "nuclear") kind = "nuclear";
    else if (p.category === "oil-terminal" || p.category === "refinery" || p.category === "teapot-refinery") {
      kind = "energy";
    } else if (
      (p.group === "missile-space" && (p.category === "missile-base" || p.category === "space-launch")) ||
      p.group === "air-defense" ||
      p.category === "naval-base"
    ) {
      kind = "military";
    }
    if (!kind) continue;
    push({
      id: `ir:${p.id}`,
      kind,
      subtype: kind === "military" ? subtypeOf(p.category) ?? subtypeOf(p.group) : undefined,
      nameKo: p.nameKo,
      nameEn: p.nameEn,
      lat: p.lat,
      lng: p.lng,
      country: p.category === "teapot-refinery" ? "CN" : "IR",
      typeLabelKo: kind === "military" ? "군사 거점" : undefined,
      typeLabelEn: kind === "military" ? "Military site" : undefined,
      source: "iranOsintPlaces",
    });
  }

  /* ── 6) 북한 전략 거점 ── */
  for (const p of DPRK_STRATEGIC_SITES) {
    let kind: GroundFacilityKind | null = null;
    if (p.kind === "nuclear" || p.kind === "enrichment") kind = "nuclear";
    else if (["launch", "missile", "submarine", "airbase", "munitions"].includes(p.kind)) kind = "military";
    if (!kind) continue;
    push({
      id: `kp:${p.id}`,
      kind,
      subtype: kind === "military" ? subtypeOf(p.kind) : undefined,
      nameKo: p.labelKo,
      nameEn: p.labelEn,
      lat: p.lat,
      lng: p.lng,
      country: "KP",
      source: "dprkStrategicSites",
    });
  }

  /* ── 7) Critical Node Atlas (MIT) 중 시설 성격이 분명한 것 ── */
  const CRITICAL_KIND: Record<string, GroundFacilityKind | undefined> = {
    tsmc: "chip",
    rlaff: "energy",
    gerd_nile: "power",
    asml: "chip",
    carl_zeiss: "chip",
    shin_etsu_sumco: "chip",
    spruce_pine: "chip",
  };
  for (const n of CRITICAL_NODES) {
    const kind = CRITICAL_KIND[n.id];
    if (!kind) continue;
    push({
      id: `cn-node:${n.id}`,
      kind,
      nameKo: n.name,
      nameEn: n.name,
      lat: n.lat,
      lng: n.lng,
      country: n.country ?? null,
      source: "criticalNodes (Critical Node Atlas, MIT)",
    });
  }

  /* ── 8) Geocoded curated sites ── */
  for (const c of CURATED_CHIP_SITES) {
    push({
      id: `fab:${c.id}`,
      kind: "chip",
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      lat: c.lat,
      lng: c.lng,
      country: c.country,
      typeLabelKo: c.typeLabelKo,
      typeLabelEn: c.typeLabelEn,
      source: "OSM Nominatim (2026-12-20)",
    });
  }
  for (const c of CURATED_NUCLEAR_SITES) {
    push({
      id: `npp:${c.id}`,
      kind: "nuclear",
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      lat: c.lat,
      lng: c.lng,
      country: c.country,
      source: "OSM Nominatim (2026-12-20)",
    });
  }
  for (const c of CURATED_POWER_HUBS) {
    push({
      id: `hub:${c.id}`,
      kind: "power",
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      lat: c.lat,
      lng: c.lng,
      country: c.country,
      typeLabelKo: "수력 발전 허브",
      typeLabelEn: "Hydro power hub",
      source: "OSM Nominatim (2026-12-20)",
    });
  }
  for (const c of CURATED_GRID_ENERGY_SITES) {
    push({
      id: `grid:${c.id}`,
      kind: c.kind,
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      lat: c.lat,
      lng: c.lng,
      country: c.country,
      typeLabelKo: c.typeLabelKo,
      typeLabelEn: c.typeLabelEn,
      source: c.source,
    });
  }

  return out;
}

/** 모듈 로드 때 한 번 계산 — 지도 리렌더마다 다시 만들지 않는다. */
export const GROUND_FACILITIES: readonly GroundFacility[] = buildGroundFacilities();
