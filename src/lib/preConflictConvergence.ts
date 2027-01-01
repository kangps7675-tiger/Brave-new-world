/**
 * 미발화 잠재 화약고별 동시 선행 징후 레이더 (Pre-Conflict Convergence).
 *
 * 「전쟁 확률 85%」 같은 예측 점수를 만들지 않는다. 이미 앱에 들어와 있는 실제 관측 자료를
 * 화약고 21곳의 범위(bbox)에 맞춰 걸러, 6개 선행 징후 축 가운데 몇 개가 동시에 켜졌는지만 센다.
 *
 * 6축
 *  1. 군용기·비상 스쿽   — /api/adsb-mil · /api/adsb-emergency
 *  2. GPS 재밍            — /api/gps-jam (H3 셀 중심 좌표)
 *  3. 군사훈련·항행경보   — /api/military-exercises · /api/navarea
 *  4. 사이버·BGP·전력망   — /api/bgp-routing · /api/layers/energy-anomalies
 *  5. 예측시장 급변       — /api/polymarket (24시간 변동) · /api/kalshi (교차 확인용)
 *  6. 대피령·영공 폐쇄·공식 경보 — Tier 1 보도 + /api/notam (미국 FAA 공역만)
 *
 * 상태는 셋뿐이다.
 *  - active: 근거가 하나 이상 잡혔다.
 *  - clear : 자료를 받았고 이 구역에 잡힌 것이 없다.
 *  - unknown: 자료가 없거나(미수신) 이 권역을 감시 범위로 덮지 않는다. 0으로 뭉개지 않는다.
 *
 * 순수 함수만 둔다(React·네트워크 없음). 클라이언트 훅은
 * `src/components/globe/hooks/usePreConflictConvergence.ts`, 화면은
 * `src/components/globe/PreConflictRadar.tsx`다.
 */

import { cellToLatLng } from "h3-js";
import type { MilitaryAircraft } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { PolymarketListPayload } from "@/lib/polymarket/types";
import type { KalshiPayload } from "@/lib/kalshi/types";
import type { AirspaceAlert } from "@/lib/notam";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  assessPredictionLiquidity,
  isThinPredictionMarket,
} from "@/lib/predictionMarketLiquidity";
import { classifyNavareaSecurity } from "@/lib/navareaSecurity";
import { classifyNavalWarning } from "@/lib/maritime/navalActivity";
import { isCountryRepresentativePoint } from "@/lib/exerciseGeoIndex";

/** 보도·시장 변동의 기본 창(시간) — 24~48시간 중 48시간을 쓴다. */
export const PRECONFLICT_WINDOW_HOURS = 48;
/** 예측시장 「급변」 기준 — 24시간 변동 ±5%p. 사람이 정한 시작값이다. */
export const MARKET_MOVE_MIN_PP = 5;
/** H3 res-4 셀 가장자리가 약 22km라, 셀 중심이 bbox 밖이어도 걸리도록 넓혀 본다(도). */
export const GPS_CELL_PAD_DEG = 0.25;
/** 축 개수 — 화면의 「n/6」와 같은 값이다. */
export const PRECONFLICT_AXIS_COUNT = 6;

export type PreConflictAxisId =
  | "military-air"
  | "gps-jam"
  | "exercise-navarea"
  | "cyber-grid"
  | "market-move"
  | "official-alert";

export type PreConflictAxisState = "active" | "clear" | "unknown";

export type PreConflictAxisDef = {
  id: PreConflictAxisId;
  labelKo: string;
  labelEn: string;
  shortKo: string;
  shortEn: string;
};

export const PRECONFLICT_AXES: readonly PreConflictAxisDef[] = [
  {
    id: "military-air",
    labelKo: "군용기·비상 스쿽",
    labelEn: "Military aircraft · emergency squawk",
    shortKo: "군용기",
    shortEn: "Air",
  },
  {
    id: "gps-jam",
    labelKo: "GPS 재밍",
    labelEn: "GPS jamming",
    shortKo: "GPS",
    shortEn: "GPS",
  },
  {
    id: "exercise-navarea",
    labelKo: "군사훈련·항행경보(NAVAREA)",
    labelEn: "Military drills · NAVAREA warnings",
    shortKo: "훈련·NAVAREA",
    shortEn: "Drills",
  },
  {
    id: "cyber-grid",
    labelKo: "사이버·BGP·전력망 이상",
    labelEn: "Cyber · BGP · power-grid anomaly",
    shortKo: "BGP·전력",
    shortEn: "BGP·grid",
  },
  {
    id: "market-move",
    labelKo: "예측시장 급변",
    labelEn: "Prediction-market move",
    shortKo: "예측시장",
    shortEn: "Markets",
  },
  {
    id: "official-alert",
    labelKo: "대피령·영공 폐쇄·공식 경보",
    labelEn: "Evacuation · airspace closure · official alert",
    shortKo: "공식 경보",
    shortEn: "Official",
  },
];

export type PreConflictBBox = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type PreConflictFlashpoint = {
  id: string;
  nameKo: string;
  nameEn: string;
  placeKo: string;
  placeEn: string;
  /** 지구본 flyTo 목적지 */
  lat: number;
  lng: number;
  /** 사헬처럼 떨어진 두 권역을 함께 보는 곳은 상자를 여러 개 둔다 */
  boxes: readonly PreConflictBBox[];
  /** 보도·시장·훈련 문구 매칭용 소문자 키워드 */
  keywords: readonly string[];
  /** 이 권역을 덮는 BGP 감시 국가 코드. 없으면 BGP 축은 「감시 범위 밖」이다 */
  bgpCountries?: readonly string[];
};

/**
 * 미발화 잠재 화약고 21곳.
 * 상황실 「잠재 화약고」 7곳(몰도바·서발칸·LAC·남중국해·북극·베네수엘라·사헬)에
 * 대만해협·한반도/서해 NLL·발트해를 더했고, 2026-12 쿠바·카리브해 위기와 함께
 * 빠져 있던 글로벌 화약고 11곳(홍해·수왈키/칼리닌그라드·그린란드/GIUK·파나마 운하·
 * 동중국해·카슈미르·남코카서스·벨라루스 북부·DRC 동부·중앙아시아/카스피해)을 더했다.
 */
export const PRECONFLICT_FLASHPOINTS: readonly PreConflictFlashpoint[] = [
  {
    id: "fp-taiwan-strait",
    nameKo: "대만해협",
    nameEn: "Taiwan Strait",
    placeKo: "대만 본섬·펑후·진먼·마쭈",
    placeEn: "Taiwan · Penghu · Kinmen · Matsu",
    lat: 24.5,
    lng: 119.5,
    boxes: [{ minLat: 21.5, maxLat: 26.5, minLng: 117.0, maxLng: 123.0 }],
    keywords: [
      "taiwan strait",
      "taiwan",
      "taiwanese",
      "대만해협",
      "대만 해협",
      "대만",
      "taipei",
      "타이베이",
      "kinmen",
      "진먼",
      "matsu",
      "마쭈",
      "penghu",
      "펑후",
      "adiz",
      "방공식별구역",
      "pla aircraft",
    ],
    bgpCountries: ["TW"],
  },
  {
    id: "fp-korea-nll",
    nameKo: "한반도·서해 NLL",
    nameEn: "Korean Peninsula · West Sea NLL",
    placeKo: "서해 북방한계선·휴전선",
    placeEn: "West Sea NLL / DMZ",
    lat: 37.79,
    lng: 124.82,
    boxes: [{ minLat: 34.5, maxLat: 40.8, minLng: 123.0, maxLng: 130.0 }],
    keywords: [
      "north korea",
      "north korean",
      "dprk",
      "korean peninsula",
      "한반도",
      "북한",
      "서해",
      "west sea",
      "nll",
      "northern limit line",
      "북방한계선",
      "yellow sea",
      "황해",
      "dmz",
      "비무장지대",
      "yeonpyeong",
      "연평도",
      "baengnyeong",
      "백령도",
    ],
  },
  {
    id: "fp-moldova",
    nameKo: "몰도바·트란스니스트리아",
    nameEn: "Moldova / Transnistria",
    placeKo: "티라스폴·키시너우",
    placeEn: "Tiraspol / Chișinău",
    lat: 46.85,
    lng: 29.63,
    boxes: [{ minLat: 45.3, maxLat: 48.7, minLng: 26.4, maxLng: 30.3 }],
    keywords: [
      "moldova",
      "moldovan",
      "몰도바",
      "transnistria",
      "transnistrian",
      "트란스니스트리아",
      "tiraspol",
      "티라스폴",
      "chisinau",
      "chișinău",
      "키시너우",
      "cobasna",
      "코바스나",
      "gagauzia",
      "가가우지아",
    ],
  },
  {
    id: "fp-balkans",
    nameKo: "서발칸(코소보·보스니아·세르비아)",
    nameEn: "Western Balkans (Kosovo, Bosnia, Serbia)",
    placeKo: "미트로비차·사라예보·베오그라드",
    placeEn: "Mitrovica / Sarajevo / Belgrade",
    lat: 42.66,
    lng: 21.17,
    boxes: [{ minLat: 41.3, maxLat: 45.6, minLng: 17.0, maxLng: 23.2 }],
    keywords: [
      "kosovo",
      "kosovar",
      "코소보",
      "serbia",
      "serbian",
      "세르비아",
      "bosnia",
      "bosnian",
      "보스니아",
      "balkans",
      "western balkans",
      "발칸",
      "mitrovica",
      "미트로비차",
      "belgrade",
      "베오그라드",
      "sarajevo",
      "사라예보",
      "kfor",
      "republika srpska",
      "스릅스카",
    ],
  },
  {
    id: "fp-lac",
    nameKo: "인도-중국 LAC(히말라야)",
    nameEn: "India–China LAC (Himalaya)",
    placeKo: "라다크·아루나찰",
    placeEn: "Ladakh / Arunachal Pradesh",
    lat: 34.5,
    lng: 78.5,
    boxes: [{ minLat: 27.0, maxLat: 38.0, minLng: 72.0, maxLng: 97.5 }],
    keywords: [
      "line of actual control",
      "lac",
      "ladakh",
      "라다크",
      "arunachal",
      "아루나찰",
      "himalaya",
      "히말라야",
      "galwan",
      "갈완",
      "doklam",
      "독람",
      "india-china",
      "india china",
      "인도-중국",
      "인도 중국",
      "aksai chin",
      "악사이친",
      "tawang",
      "타왕",
    ],
  },
  {
    id: "fp-south-china-sea",
    nameKo: "남중국해(세컨드 토마스·스카버러·사비나)",
    nameEn: "South China Sea (Second Thomas, Scarborough, Sabina)",
    placeKo: "스프래틀리 제도·팔라완 서쪽",
    placeEn: "Spratly Islands / west of Palawan",
    lat: 9.76,
    lng: 116.9,
    boxes: [{ minLat: 4.0, maxLat: 22.5, minLng: 108.5, maxLng: 121.5 }],
    keywords: [
      "south china sea",
      "남중국해",
      "scarborough",
      "스카버러",
      "황옌",
      "sabina",
      "사비나",
      "xianbin",
      "선빈",
      "second thomas",
      "세컨드 토마스",
      "ayungin",
      "아융긴",
      "spratly",
      "스프래틀리",
      "paracel",
      "서사군도",
      "파라셀",
      "palawan",
      "팔라완",
      "philippine coast guard",
      "필리핀 해경",
    ],
  },
  {
    id: "fp-arctic",
    nameKo: "북극 군사화",
    nameEn: "Arctic militarisation",
    placeKo: "스발바르·노르웨이 북부",
    placeEn: "Svalbard / northern Norway",
    lat: 78.22,
    lng: 15.65,
    boxes: [{ minLat: 67.5, maxLat: 85.0, minLng: -30.0, maxLng: 60.0 }],
    keywords: [
      "arctic",
      "북극",
      "svalbard",
      "스발바르",
      "finnmark",
      "핀마르크",
      "barents",
      "바렌츠",
      "northern sea route",
      "북극항로",
      "north pole",
      "북극점",
    ],
  },
  {
    id: "fp-venezuela",
    nameKo: "베네수엘라-가이아나(에세키보)",
    nameEn: "Venezuela–Guyana (Essequibo)",
    placeKo: "에세키보·아나코코섬",
    placeEn: "Essequibo / Anacoco Island",
    lat: 6.5,
    lng: -60.0,
    boxes: [{ minLat: 1.0, maxLat: 12.5, minLng: -66.0, maxLng: -54.0 }],
    keywords: [
      "venezuela",
      "venezuelan",
      "베네수엘라",
      "guyana",
      "가이아나",
      "essequibo",
      "에세키보",
      "anacoco",
      "아나코코",
      "guiria",
      "구이리아",
      "caracas",
      "카라카스",
      "maduro",
      "마두로",
    ],
  },
  {
    id: "fp-sahel",
    nameKo: "사헬·아프리카의 뿔(말리·수단·에티오피아-에리트레아)",
    nameEn: "Sahel & Horn of Africa (Mali, Sudan, Ethiopia–Eritrea)",
    placeKo: "바마코·하르툼·아스마라",
    placeEn: "Bamako / Khartoum / Asmara",
    lat: 15.6,
    lng: 32.5,
    boxes: [
      { minLat: 10.0, maxLat: 25.0, minLng: -12.0, maxLng: 4.0 },
      { minLat: 3.0, maxLat: 23.0, minLng: 22.0, maxLng: 44.0 },
    ],
    keywords: [
      "sahel",
      "사헬",
      "mali",
      "말리",
      "sudan",
      "수단",
      "khartoum",
      "하르툼",
      "ethiopia",
      "에티오피아",
      "eritrea",
      "에리트레아",
      "asmara",
      "아스마라",
      "niger",
      "니제르",
      "burkina faso",
      "부르키나파소",
      "port sudan",
      "포트수단",
      "tigray",
      "티그레이",
      "horn of africa",
      "아프리카의 뿔",
    ],
  },
  {
    id: "fp-baltic",
    nameKo: "발트해",
    nameEn: "Baltic Sea",
    placeKo: "고틀란드 동쪽·핀란드만",
    placeEn: "East of Gotland / Gulf of Finland",
    lat: 57.6,
    lng: 20.0,
    boxes: [{ minLat: 53.0, maxLat: 61.5, minLng: 11.5, maxLng: 31.0 }],
    keywords: [
      "baltic",
      "baltic sea",
      "발트",
      "발트해",
      "nord stream",
      "노르트스트림",
      "estlink",
      "에스트링크",
      "balticconnector",
      "gotland",
      "고틀란드",
      "kaliningrad",
      "칼리닌그라드",
      "estonia",
      "에스토니아",
      "latvia",
      "라트비아",
      "lithuania",
      "리투아니아",
      "finland",
      "핀란드",
      "gulf of finland",
      "핀란드만",
      "bornholm",
      "보른홀름",
    ],
  },
  {
    id: "fp-cuba-caribbean",
    nameKo: "쿠바·카리브해(관타나모·플로리다 해협)",
    nameEn: "Cuba & Caribbean (Guantánamo · Straits of Florida)",
    placeKo: "관타나모·아바나·플로리다 해협",
    placeEn: "Guantánamo / Havana / Straits of Florida",
    lat: 22.0,
    lng: -78.5,
    // 북쪽 경계는 쿠바 본토·플로리다 해협 남부까지만 — 미국 마이애미(25.76, -80.19)와
    // 플로리다키스(키웨스트 24.55)의 통상 TFR(경기장·VIP·기상)을 쿠바 화약고 경보로 읽지 않는다.
    boxes: [{ minLat: 18.5, maxLat: 24.4, minLng: -86.0, maxLng: -73.0 }],
    keywords: [
      "cuba",
      "cuban",
      "쿠바",
      "havana",
      "아바나",
      "guantanamo",
      "guantánamo",
      "guantanamo bay",
      "관타나모",
      "관타나모만",
      "caribbean",
      "카리브해",
      "카리브",
      "straits of florida",
      "플로리다 해협",
      "diaz-canel",
      "디아스카넬",
      "raul castro",
      "라울 카스트로",
    ],
  },
  {
    id: "fp-red-sea-bab-el-mandeb",
    nameKo: "홍해·바브엘만데브 해협",
    nameEn: "Red Sea · Bab el-Mandeb",
    placeKo: "바브엘만데브·호데이다·지부티",
    placeEn: "Bab el-Mandeb / Hodeidah / Djibouti",
    lat: 14.0,
    lng: 42.5,
    boxes: [{ minLat: 10.5, maxLat: 20.5, minLng: 36.0, maxLng: 46.5 }],
    keywords: [
      "red sea",
      "홍해",
      "bab el-mandeb",
      "bab el mandeb",
      "bab al-mandab",
      "바브엘만데브",
      "바브 알만데브",
      "houthi",
      "houthis",
      "후티",
      "hodeidah",
      "호데이다",
      "djibouti",
      "지부티",
      "eritrea",
      "에리트레아",
      "somaliland",
      "소말릴란드",
      "assab",
      "아사브",
      "gulf of aden",
      "아덴만",
      "suez canal",
      "수에즈 운하",
      "jeddah",
      "jazan",
      "ras isa",
    ],
  },
  {
    id: "fp-suwalki-kaliningrad",
    nameKo: "수왈키 회랑·칼리닌그라드",
    nameEn: "Suwałki Gap · Kaliningrad",
    placeKo: "수왈키 회랑·칼리닌그라드",
    placeEn: "Suwałki Gap / Kaliningrad",
    lat: 54.5,
    lng: 21.8,
    boxes: [{ minLat: 52.8, maxLat: 56.0, minLng: 18.5, maxLng: 25.5 }],
    keywords: [
      "suwalki",
      "suwałki",
      "suwalki gap",
      "수왈키",
      "수왈키 회랑",
      "kaliningrad",
      "칼리닌그라드",
      "vilnius",
      "빌뉴스",
      "lithuania",
      "리투아니아",
      "poland",
      "폴란드",
    ],
    bgpCountries: ["RU"],
  },
  {
    id: "fp-greenland-giuk",
    nameKo: "그린란드·북대서양 GIUK 갭",
    nameEn: "Greenland · North Atlantic GIUK Gap",
    placeKo: "그린란드·아이슬란드·영국 간 해로",
    placeEn: "Greenland / Iceland / UK gap",
    lat: 64.5,
    lng: -40.0,
    boxes: [
      { minLat: 59.0, maxLat: 83.5, minLng: -74.0, maxLng: -10.0 },
      { minLat: 57.0, maxLat: 68.0, minLng: -32.0, maxLng: -4.0 },
    ],
    keywords: [
      "greenland",
      "그린란드",
      "kalaallit",
      "nuuk",
      "누크",
      "pituffik",
      "피투피크",
      "thule",
      "툴레",
      "giuk",
      "giuk gap",
      "지우크",
      "iceland",
      "아이슬란드",
      "denmark",
      "덴마크",
      "faroe",
      "페로 제도",
      "northern fleet",
      "북방함대",
      "reykjavik",
      "레이캬비크",
    ],
  },
  {
    id: "fp-panama-canal",
    nameKo: "파나마 운하·중미 전략 수로",
    nameEn: "Panama Canal · Central American chokepoint",
    placeKo: "파나마 운하·발보아·콜론",
    placeEn: "Panama Canal / Balboa / Colón",
    lat: 9.08,
    lng: -79.68,
    boxes: [{ minLat: 7.0, maxLat: 11.0, minLng: -83.0, maxLng: -76.5 }],
    keywords: [
      "panama canal",
      "파나마 운하",
      "panama",
      "파나마",
      "balboa",
      "발보아",
      "panama canal authority",
      "파나마운하청",
      "ck hutchison",
      "panama ports company",
    ],
  },
  {
    id: "fp-east-china-sea",
    nameKo: "동중국해·센카쿠/오키나와 제1열도선",
    nameEn: "East China Sea · Senkaku / Okinawa (First Island Chain)",
    placeKo: "센카쿠 열도·오키나와·이시가키",
    placeEn: "Senkaku Islands / Okinawa / Ishigaki",
    lat: 27.0,
    lng: 125.0,
    boxes: [{ minLat: 23.5, maxLat: 32.5, minLng: 119.5, maxLng: 131.0 }],
    keywords: [
      "east china sea",
      "동중국해",
      "senkaku",
      "센카쿠",
      "센카쿠 열도",
      "diaoyu",
      "다오위",
      "댜오위",
      "okinawa",
      "오키나와",
      "ishigaki",
      "이시가키",
      "yaeyama",
      "야에야마",
      "miyako",
      "미야코",
      "ryukyu",
      "류큐",
      "first island chain",
      "제1열도선",
      "제1도련선",
      "japan coast guard",
      "일본 해상보안청",
      "해상보안청",
    ],
    bgpCountries: ["TW"],
  },
  {
    id: "fp-kashmir-loc",
    nameKo: "카슈미르 LoC·인도-파키스탄",
    nameEn: "Kashmir LoC · India–Pakistan",
    placeKo: "통제선(LoC)·스리나가르·무자파라바드",
    placeEn: "Line of Control / Srinagar / Muzaffarabad",
    lat: 34.1,
    lng: 74.8,
    boxes: [{ minLat: 31.5, maxLat: 37.0, minLng: 72.5, maxLng: 78.5 }],
    keywords: [
      "kashmir",
      "카슈미르",
      "line of control",
      "카슈미르 통제선",
      "srinagar",
      "스리나가르",
      "jammu",
      "잠무",
      "muzaffarabad",
      "무자파라바드",
      "kargil",
      "카르길",
      "pulwama",
      "풀와마",
      "india-pakistan",
      "india pakistan",
      "인도-파키스탄",
      "인도 파키스탄",
      "pakistan",
      "파키스탄",
      "pak army",
      "파키스탄군",
      "azad kashmir",
      "아자드 카슈미르",
    ],
  },
  {
    id: "fp-south-caucasus",
    nameKo: "남코카서스(아르메니아-아제르바이잔·잔게주르 회랑)",
    nameEn: "South Caucasus (Armenia–Azerbaijan · Zangezur Corridor)",
    placeKo: "잔게주르 회랑·스테파나케르트·나히체반",
    placeEn: "Zangezur Corridor / Stepanakert / Nakhchivan",
    lat: 39.7,
    lng: 45.8,
    boxes: [{ minLat: 38.0, maxLat: 42.0, minLng: 44.0, maxLng: 49.5 }],
    keywords: [
      "zangezur",
      "잔게주르",
      "south caucasus",
      "남코카서스",
      "남캅카스",
      "armenia",
      "아르메니아",
      "armenian",
      "azerbaijan",
      "아제르바이잔",
      "azerbaijani",
      "nagorno-karabakh",
      "나고르노카라바흐",
      "karabakh",
      "카라바흐",
      "stepanakert",
      "스테파나케르트",
      "nakhchivan",
      "나히체반",
      "syunik",
      "시우니크",
      "yerevan",
      "예레반",
      "baku",
      "바쿠",
      "meghri",
      "메그리",
      "tripp corridor",
      "tripp route",
    ],
  },
  {
    id: "fp-belarus-north",
    nameKo: "벨라루스·우크라이나 북부 국경",
    nameEn: "Belarus · Northern Ukraine Border",
    placeKo: "고멜·체르니히우·키이우 북부",
    placeEn: "Gomel / Chernihiv / northern Kyiv",
    lat: 52.0,
    lng: 29.5,
    boxes: [{ minLat: 50.0, maxLat: 54.5, minLng: 23.5, maxLng: 33.0 }],
    keywords: [
      "belarus",
      "벨라루스",
      "belarusian",
      "gomel",
      "고멜",
      "minsk",
      "민스크",
      "lukashenko",
      "루카셴코",
      "chernihiv",
      "체르니히우",
      "chernobyl",
      "체르노빌",
      "northern ukraine",
      "우크라이나 북부",
      "sumy",
      "zhytomyr",
      "지토미르",
      "vitebsk",
      "비테프스크",
      "mahiliou",
      "마힐료우",
      "krychau",
      "크리차우",
      "oreshnik",
      "오레시니크",
    ],
    bgpCountries: ["UA", "RU"],
  },
  {
    id: "fp-drc-great-lakes",
    nameKo: "콩고(DRC) 동부·대호수 광물 지대",
    nameEn: "Eastern DRC · Great Lakes minerals",
    placeKo: "고마·북키부·루바야",
    placeEn: "Goma / North Kivu / Rubaya",
    lat: -2.0,
    lng: 28.8,
    boxes: [{ minLat: -6.5, maxLat: 1.5, minLng: 26.0, maxLng: 32.5 }],
    keywords: [
      "drc",
      "dr congo",
      "democratic republic of the congo",
      "congo",
      "콩고",
      "콩고민주공화국",
      "goma",
      "kivu",
      "키부",
      "north kivu",
      "북키부",
      "m23",
      "front pour la refondation de la nation",
      "rwanda",
      "르완다",
      "rwandan",
      "burundi",
      "부룬디",
      "coltan",
      "콜탄",
      "cobalt",
      "코발트",
      "tantalum",
      "탄탈럼",
      "rubaya",
      "루바야",
      "masisi",
      "마시시",
      "uvira",
      "우비라",
      "kagame",
      "카가메",
      "kigali",
      "키갈리",
    ],
  },
  {
    id: "fp-central-asia-caspian",
    nameKo: "중앙아시아·카스피해 회랑",
    nameEn: "Central Asia · Caspian Corridor",
    placeKo: "카스피해·악타우·투르크멘바시",
    placeEn: "Caspian Sea / Aktau / Türkmenbaşy",
    lat: 41.5,
    lng: 55.0,
    boxes: [{ minLat: 36.0, maxLat: 47.5, minLng: 46.0, maxLng: 71.0 }],
    keywords: [
      "central asia",
      "중앙아시아",
      "caspian",
      "카스피해",
      "카스피",
      "aktau",
      "악타우",
      "turkmenbashi",
      "türkmenbaşy",
      "투르크멘바시",
      "turkmenistan",
      "투르크메니스탄",
      "uzbekistan",
      "우즈베키스탄",
      "kazakhstan",
      "카자흐스탄",
      "kyrgyzstan",
      "키르기스스탄",
      "tajikistan",
      "타지키스탄",
      "astana",
      "아스타나",
      "tashkent",
      "타슈켄트",
      "middle corridor",
      "중간 회랑",
      "중간회랑",
      "trans-caspian",
      "트랜스카스피아",
      "caspian pipeline consortium",
      "카스피 파이프라인",
    ],
  },
];

export function preConflictFlashpointById(id: string): PreConflictFlashpoint | undefined {
  return PRECONFLICT_FLASHPOINTS.find((f) => f.id === id);
}

/* ── 입력 스냅숏 ───────────────────────────────────────────── */

export type AdsbSnapshot = {
  aircraft: readonly MilitaryAircraft[];
  observedAt: string | null;
};

export type GpsJamSnapshot = {
  date: string | null;
  cells: readonly GpsJamCell[];
};

export type PreConflictSnapshot = {
  now: number;
  adsbMil: AdsbSnapshot | null;
  adsbEmergency: AdsbSnapshot | null;
  gpsJam: GpsJamSnapshot | null;
  exercises: readonly MilitaryExercise[] | null;
  navarea: readonly NavareaFeaturePoint[] | null;
  bgpRouting: BgpRoutingPayload | null;
  energyAnomalies: readonly EnergyAnomaly[] | null;
  polymarket: PolymarketListPayload | null;
  kalshi: KalshiPayload | null;
  notam: readonly AirspaceAlert[] | null;
  news: readonly NewsStreamItem[] | null;
};

/** 아직 아무 자료도 받지 못한 상태 — 모든 축이 unknown이다(0으로 적지 않는다). */
export function emptyPreConflictSnapshot(now: number): PreConflictSnapshot {
  return {
    now,
    adsbMil: null,
    adsbEmergency: null,
    gpsJam: null,
    exercises: null,
    navarea: null,
    bgpRouting: null,
    energyAnomalies: null,
    polymarket: null,
    kalshi: null,
    notam: null,
    news: null,
  };
}

/* ── 결과 모양 ─────────────────────────────────────────────── */

export type PreConflictEvidence = {
  labelKo: string;
  labelEn: string;
  source: string;
  at: string | null;
  url: string | null;
};

export type PreConflictAxisResult = {
  id: PreConflictAxisId;
  state: PreConflictAxisState;
  detailKo: string;
  detailEn: string;
  evidence: readonly PreConflictEvidence[];
};

export type PreConflictRadarRow = {
  id: string;
  nameKo: string;
  nameEn: string;
  placeKo: string;
  placeEn: string;
  lat: number;
  lng: number;
  activeCount: number;
  clearCount: number;
  unknownCount: number;
  axes: readonly PreConflictAxisResult[];
};

export type PreConflictRadar = {
  generatedAt: number;
  windowHours: number;
  rows: readonly PreConflictRadarRow[];
};

/* ── 공통 판정 헬퍼 ────────────────────────────────────────── */

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function pointInBox(lat: number, lng: number, box: PreConflictBBox, pad = 0): boolean {
  return (
    lat >= box.minLat - pad &&
    lat <= box.maxLat + pad &&
    lng >= box.minLng - pad &&
    lng <= box.maxLng + pad
  );
}

export function pointInFlashpoint(lat: number, lng: number, fp: PreConflictFlashpoint, pad = 0): boolean {
  if (!isFiniteNum(lat) || !isFiniteNum(lng)) return false;
  return fp.boxes.some((b) => pointInBox(lat, lng, b, pad));
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ASCII_KEYWORD = /^[a-z0-9][a-z0-9 .'-]*$/;

/** 키워드가 본문에 걸리는지 본다. 영문 낱말은 낱말 경계로 잘라 「niger」가 「nigeria」에 걸리지 않게 한다. */
export function textHasKeyword(text: string, keywords: readonly string[]): string | null {
  const lower = text.toLowerCase();
  for (const kw of keywords) {
    if (!kw) continue;
    if (ASCII_KEYWORD.test(kw)) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(kw)}(?:$|[^a-z0-9])`);
      if (re.test(lower)) return kw;
    } else if (lower.includes(kw)) {
      return kw;
    }
  }
  return null;
}

export function shortText(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export function geometryCenter(geometry: unknown): { lat: number; lng: number } | null {
  const pts: Array<[number, number]> = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && isFiniteNum(node[0]) && isFiniteNum(node[1]) && typeof node[0] !== "object") {
      // GeoJSON 좌표는 [lng, lat]
      pts.push([node[0], node[1]]);
      return;
    }
    for (const child of node) walk(child);
  };
  const geom = geometry as { coordinates?: unknown } | null;
  if (!geom || !("coordinates" in geom)) return null;
  walk(geom.coordinates);
  if (pts.length === 0) return null;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of pts) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };
}

function axis(
  id: PreConflictAxisId,
  state: PreConflictAxisState,
  detailKo: string,
  detailEn: string,
  evidence: PreConflictEvidence[] = [],
): PreConflictAxisResult {
  return { id, state, detailKo, detailEn, evidence };
}

const MISSING_KO = "미수신";
const MISSING_EN = "not received";

/* ── 축 1 · 군용기·비상 스쿽 ──────────────────────────────── */

function evalMilitaryAir(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictAxisResult {
  const mil = snapshot.adsbMil;
  const emg = snapshot.adsbEmergency;
  const milHits = mil ? mil.aircraft.filter((a) => pointInFlashpoint(a.lat, a.lng, fp)) : null;
  const emgHits = emg ? emg.aircraft.filter((a) => pointInFlashpoint(a.lat, a.lng, fp)) : null;

  const milCount = milHits?.length ?? null;
  const emgCount = emgHits?.length ?? null;
  const evidence: PreConflictEvidence[] = [];

  if (milHits && milHits.length > 0) {
    const sample = milHits
      .slice(0, 3)
      .map((a) => a.callsign?.trim() || a.hex)
      .filter(Boolean)
      .join(", ");
    evidence.push({
      labelKo: `군용기 ${milHits.length}대 구역 안 포착${sample ? ` (${sample})` : ""}`,
      labelEn: `${milHits.length} military aircraft in zone${sample ? ` (${sample})` : ""}`,
      source: "ADS-B mil",
      at: mil?.observedAt ?? null,
      url: null,
    });
  }
  if (emgHits && emgHits.length > 0) {
    const sample = emgHits
      .slice(0, 3)
      .map((a) => `${a.callsign?.trim() || a.hex} ${a.squawk ?? ""}`.trim())
      .join(", ");
    evidence.push({
      labelKo: `비상 스쿽 항공기 ${emgHits.length}대${sample ? ` (${sample})` : ""}`,
      labelEn: `${emgHits.length} emergency-squawk aircraft${sample ? ` (${sample})` : ""}`,
      source: "ADS-B emergency squawk",
      at: emg?.observedAt ?? null,
      url: null,
    });
  }

  const ko = (v: number | null) => (v === null ? MISSING_KO : `${v}대`);
  const en = (v: number | null) => (v === null ? MISSING_EN : `${v}`);
  const active = evidence.length > 0;
  if (active) {
    return axis(
      "military-air",
      "active",
      `군용기 ${ko(milCount)} · 비상 스쿽 ${ko(emgCount)}`,
      `Military aircraft ${en(milCount)} · emergency squawk ${en(emgCount)}`,
      evidence,
    );
  }
  if (mil && emg) {
    return axis(
      "military-air",
      "clear",
      "군용기 0대 · 비상 스쿽 0대 (수신 기준)",
      "Military aircraft 0 · emergency squawk 0 (received)",
    );
  }
  return axis(
    "military-air",
    "unknown",
    `군용기 ${ko(milCount)} · 비상 스쿽 ${ko(emgCount)}`,
    `Military aircraft ${en(milCount)} · emergency squawk ${en(emgCount)}`,
  );
}

/* ── 축 2 · GPS 재밍 ──────────────────────────────────────── */

function evalGpsJam(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictAxisResult {
  const gps = snapshot.gpsJam;
  if (!gps) {
    return axis("gps-jam", "unknown", "GPS 재밍 자료 미수신", "GPS jamming feed not received");
  }
  const hits: Array<{ cell: GpsJamCell; lat: number; lng: number }> = [];
  for (const cell of gps.cells) {
    let lat: number;
    let lng: number;
    try {
      [lat, lng] = cellToLatLng(cell.hex);
    } catch {
      continue;
    }
    if (pointInFlashpoint(lat, lng, fp, GPS_CELL_PAD_DEG)) hits.push({ cell, lat, lng });
  }
  const dateLabel = gps.date ? `${gps.date}` : null;
  if (hits.length === 0) {
    const suffixKo = dateLabel ? ` (${dateLabel} 기준)` : "";
    const suffixEn = dateLabel ? ` (as of ${dateLabel})` : "";
    return axis(
      "gps-jam",
      "clear",
      `해당 구역 재밍 셀 0개${suffixKo}`,
      `0 jamming cells in zone${suffixEn}`,
    );
  }
  hits.sort((a, b) => b.cell.ratio - a.cell.ratio);
  const top = hits[0]!;
  const maxPct = Math.round(top.cell.ratio * 100);
  const evidence: PreConflictEvidence[] = hits.slice(0, 3).map(({ cell }) => {
    const pct = Math.round(cell.ratio * 100);
    return {
      labelKo: `GPS 재밍 셀 ${cell.hex.slice(0, 6)}… · 이상 ${pct}% · 표본 ${cell.total}대`,
      labelEn: `GPS jamming cell ${cell.hex.slice(0, 6)}… · ${pct}% anomaly · ${cell.total} aircraft`,
      source: "GPSJam · ADS-B Exchange",
      at: gps.date,
      url: null,
    };
  });
  return axis(
    "gps-jam",
    "active",
    `재밍 셀 ${hits.length}개 · 최고 ${maxPct}%`,
    `${hits.length} jamming cells · peak ${maxPct}%`,
    evidence,
  );
}

/* ── 축 3 · 군사훈련·항행경보 ──────────────────────────────── */

/**
 * 화약고 「훈련·NAVAREA」 축은 아무 in-force 항행경보나 뉴스 파생 훈련으로 켜지 않는다.
 *  - 훈련: 뉴스 파생(news-ex-*)과 국가 대표점 좌표(예: 중국 32.0, 110.0)는 뺀다.
 *    공식 NAVAREA(navarea-ex-*)·검증 시드(curated-ex-*)·구체 지명 훈련만 인정한다.
 *  - NAVAREA: 상투 문구를 뺀 classifyNavareaSecurity 통과분(훈련·미사일 경보) 또는
 *    민간 공사·우주발사체를 걸러 낸 군사 통제구역 판정만 인정한다.
 */
export function exerciseMatches(fp: PreConflictFlashpoint, ex: MilitaryExercise): boolean {
  // 뉴스 파생 훈련은 수렴 축 근거로 쓰지 않는다.
  if (ex.id.startsWith("news-ex-")) return false;
  const verified = ex.id.startsWith("curated-ex-") || ex.id.startsWith("navarea-ex-");
  if (!verified && isCountryRepresentativePoint(ex.lat, ex.lng)) return false;
  if (ex.lat !== null && ex.lng !== null && pointInFlashpoint(ex.lat, ex.lng, fp)) return true;
  const blob = [ex.title, ex.summary ?? "", ex.locationLabel ?? "", ex.coalition ?? ""].join(" ");
  return textHasKeyword(blob, fp.keywords) !== null;
}

/** 안보·군사 성격의 NAVAREA 경보인가 — 평범한 항행경보(케이블·공사·기뢰 정리·표류)는 아니다 */
export function isSecurityNavarea(
  n: Pick<NavareaFeaturePoint, "description" | "areaHint">,
): boolean {
  if (classifyNavareaSecurity(n) !== null) return true;
  return classifyNavalWarning(`${n.areaHint ?? ""}\n${n.description ?? ""}`).military;
}

export function navareaMatches(fp: PreConflictFlashpoint, n: NavareaFeaturePoint): boolean {
  if (!isSecurityNavarea(n)) return false;
  if (n.lat !== null && n.lng !== null && pointInFlashpoint(n.lat, n.lng, fp)) return true;
  const center = geometryCenter(n.geometry);
  if (center && pointInFlashpoint(center.lat, center.lng, fp)) return true;
  const blob = [n.areaHint, n.description].join(" ");
  return textHasKeyword(blob, fp.keywords) !== null;
}

function evalExerciseNavarea(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictAxisResult {
  const exercises = snapshot.exercises;
  const navarea = snapshot.navarea;
  const exHits = exercises ? exercises.filter((ex) => ex.active && exerciseMatches(fp, ex)) : null;
  const navHits = navarea ? navarea.filter((n) => navareaMatches(fp, n)) : null;

  const evidence: PreConflictEvidence[] = [];
  for (const ex of exHits ?? []) {
    evidence.push({
      labelKo: `훈련 · ${shortText(ex.title, 80)}`,
      labelEn: `Drill · ${shortText(ex.title, 80)}`,
      source: ex.sources[0]?.name ?? "훈련 공시",
      at: ex.startsAt ?? ex.announcedAt ?? null,
      url: ex.sources[0]?.url ?? null,
    });
  }
  for (const n of navHits ?? []) {
    evidence.push({
      labelKo: `NAVAREA ${n.region || "경고"} · ${shortText(n.areaHint || n.description, 80)}`,
      labelEn: `NAVAREA ${n.region || "warning"} · ${shortText(n.areaHint || n.description, 80)}`,
      source: n.source ? `NAVAREA ${n.source.toUpperCase()}` : "NAVAREA",
      at: n.date || null,
      url: null,
    });
  }

  const ko = (v: number | null) => (v === null ? MISSING_KO : `${v}건`);
  const en = (v: number | null) => (v === null ? MISSING_EN : `${v}`);
  const exCount = exHits?.length ?? null;
  const navCount = navHits?.length ?? null;

  if (evidence.length > 0) {
    return axis(
      "exercise-navarea",
      "active",
      `유효 훈련 ${ko(exCount)} · NAVAREA 경고 ${ko(navCount)}`,
      `Active drills ${en(exCount)} · NAVAREA warnings ${en(navCount)}`,
      evidence.slice(0, 6),
    );
  }
  if (exHits && navHits) {
    return axis(
      "exercise-navarea",
      "clear",
      "유효 훈련 0건 · NAVAREA 경고 0건",
      "Active drills 0 · NAVAREA warnings 0",
    );
  }
  return axis(
    "exercise-navarea",
    "unknown",
    `유효 훈련 ${ko(exCount)} · NAVAREA 경고 ${ko(navCount)}`,
    `Active drills ${en(exCount)} · NAVAREA warnings ${en(navCount)}`,
  );
}

/* ── 축 4 · 사이버·BGP·전력망 이상 ────────────────────────── */

function evalCyberGrid(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictAxisResult {
  const energy = snapshot.energyAnomalies;
  const bgp = snapshot.bgpRouting;
  const energyHits = energy ? energy.filter((a) => pointInFlashpoint(a.lat, a.lng, fp)) : null;

  const bgpCodes = fp.bgpCountries ?? [];
  const bgpSnapshots = bgp ? bgpCodes.map((code) => bgp.countries.find((c) => c.code === code) ?? null) : null;
  const bgpAlerted = bgpSnapshots ? bgpSnapshots.filter((c) => c !== null && c.alerts.length > 0) : null;

  const evidence: PreConflictEvidence[] = [];
  for (const a of energyHits ?? []) {
    const value =
      a.kind === "seismic" ? `M${a.magnitudeOrFrp.toFixed(1)} · ${a.distanceKm.toFixed(1)}km` : `열점 ${Math.round(a.magnitudeOrFrp)}MW · ${a.distanceKm.toFixed(1)}km`;
    evidence.push({
      labelKo: `에너지 시설 이상 · ${a.facilityNameKo} (${value})`,
      labelEn: `Energy facility anomaly · ${a.facilityName} (${value})`,
      source: "USGS · NASA FIRMS",
      at: a.occurredAt,
      url: a.sourceUrl ?? null,
    });
  }
  for (const c of bgpAlerted ?? []) {
    if (!c) continue;
    evidence.push({
      labelKo: `BGP 라우팅 경보 · ${c.nameKo} (${c.alerts.join(", ")})`,
      labelEn: `BGP routing alert · ${c.nameEn} (${c.alerts.join(", ")})`,
      source: "RIPE NCC RIPEstat",
      at: c.observedAt,
      url: c.sourceUrl,
    });
  }

  const energyCount = energyHits?.length ?? null;
  const bgpCount = bgpAlerted?.length ?? null;

  if (evidence.length > 0) {
    const partsKo = [`에너지 시설 이상 ${energyCount === null ? MISSING_KO : `${energyCount}건`}`];
    const partsEn = [`Energy anomalies ${energyCount === null ? MISSING_EN : String(energyCount)}`];
    if (bgpCodes.length > 0) {
      partsKo.push(`BGP 경보 ${bgpCount === null ? MISSING_KO : `${bgpCount}국`}`);
      partsEn.push(`BGP alerts ${bgpCount === null ? MISSING_EN : `${bgpCount} countries`}`);
    }
    return axis("cyber-grid", "active", partsKo.join(" · "), partsEn.join(" · "), evidence.slice(0, 6));
  }

  // 잡힌 것은 없다. 이제 「없음」이라고 말할 수 있는지 본다.
  const missingKo: string[] = [];
  const missingEn: string[] = [];
  if (energy === null) {
    missingKo.push("에너지 시설 이상 미수신");
    missingEn.push("energy anomalies not received");
  }
  if (bgpCodes.length === 0) {
    missingKo.push("BGP는 이 권역 감시 국가 밖");
    missingEn.push("BGP does not cover this zone");
  } else if (bgp === null) {
    missingKo.push("BGP 미수신");
    missingEn.push("BGP not received");
  } else {
    const missingCodes = bgpCodes.filter((code) => !bgp.countries.some((c) => c.code === code));
    if (missingCodes.length > 0) {
      missingKo.push(`BGP ${missingCodes.join(", ")} 집계 실패`);
      missingEn.push(`BGP ${missingCodes.join(", ")} failed`);
    }
  }

  if (missingKo.length > 0) {
    const energyPartKo = `에너지 시설 이상 ${energyCount === null ? MISSING_KO : `${energyCount}건`}`;
    const energyPartEn = `Energy anomalies ${energyCount === null ? MISSING_EN : String(energyCount)}`;
    return axis(
      "cyber-grid",
      "unknown",
      `${energyPartKo} · ${missingKo.join(" · ")}`,
      `${energyPartEn} · ${missingEn.join(" · ")}`,
    );
  }

  return axis(
    "cyber-grid",
    "clear",
    "BGP 경보 0 · 에너지 시설 이상 0",
    "BGP alerts 0 · energy facility anomalies 0",
  );
}

/* ── 축 5 · 예측시장 급변 ─────────────────────────────────── */

export function marketText(m: { question: string; eventTitle: string; tags?: string | null }): string {
  return [m.question, m.eventTitle, m.tags ?? ""].join(" ");
}

function evalMarketMove(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictAxisResult {
  const poly = snapshot.polymarket;
  if (!poly) {
    return axis("market-move", "unknown", "예측시장 목록 미수신", "Prediction-market list not received");
  }
  const matchedAll = poly.markets.filter((m) => textHasKeyword(marketText(m), fp.keywords) !== null);
  const kalshiMatched = snapshot.kalshi
    ? snapshot.kalshi.markets.filter((m) => textHasKeyword(marketText(m), fp.keywords) !== null)
    : null;

  if (matchedAll.length === 0) {
    return axis(
      "market-move",
      "unknown",
      `이 권역 마켓이 목록에 없음 (상위 ${poly.markets.length}건 기준)`,
      `No market for this zone in the list (top ${poly.markets.length} shown)`,
    );
  }

  // 유동성이 얇거나 확인 불가한 마켓은 급변 트리거에서 뺀다 — 몇 건 체결로 튀는 ±15%p는 허수다
  const thinExcluded = matchedAll.filter((m) => isThinPredictionMarket(m)).length;
  const matched = matchedAll.filter((m) => assessPredictionLiquidity(m).alertEligible);
  const excludedNoteKo = thinExcluded > 0 ? ` · 유동성 얇아 제외 ${thinExcluded}개` : "";
  const excludedNoteEn = thinExcluded > 0 ? ` · ${thinExcluded} thin-liquidity market${thinExcluded === 1 ? "" : "s"} excluded` : "";

  if (matched.length === 0) {
    return axis(
      "market-move",
      "unknown",
      `유동성 확인 가능한 마켓 없음 · 유동성 얇아 제외 ${thinExcluded}개`,
      `No market with confirmed liquidity · ${thinExcluded} thin-liquidity market${thinExcluded === 1 ? "" : "s"} excluded`,
    );
  }

  const withMove = matched
    .filter((m) => typeof m.change24h === "number" && Number.isFinite(m.change24h))
    .map((m) => ({ m, pp: Math.round((m.change24h as number) * 1000) / 10 }));
  if (withMove.length === 0) {
    return axis(
      "market-move",
      "unknown",
      `마켓 ${matched.length}개 · 24시간 변동 값 없음${excludedNoteKo}`,
      `${matched.length} markets · no 24h change value${excludedNoteEn}`,
    );
  }

  const moved = withMove.filter((x) => Math.abs(x.pp) >= MARKET_MOVE_MIN_PP).sort((a, b) => Math.abs(b.pp) - Math.abs(a.pp));
  const kalshiNoteKo = kalshiMatched ? ` · Kalshi 마켓 ${kalshiMatched.length}개(변동 필드 없음)` : "";
  const kalshiNoteEn = kalshiMatched ? ` · ${kalshiMatched.length} Kalshi markets (no change field)` : "";

  if (moved.length === 0) {
    const maxAbs = Math.max(...withMove.map((x) => Math.abs(x.pp)));
    return axis(
      "market-move",
      "clear",
      `마켓 ${matched.length}개 · 24시간 최대 ±${maxAbs}%p${kalshiNoteKo}${excludedNoteKo}`,
      `${matched.length} markets · max 24h move ±${maxAbs}pp${kalshiNoteEn}${excludedNoteEn}`,
    );
  }

  const evidence: PreConflictEvidence[] = moved.slice(0, 3).map(({ m, pp }) => {
    const dir = pp >= 0 ? "+" : "−";
    const prob = `${Math.round(m.probability * 100)}%`;
    return {
      labelKo: `${shortText(m.question, 70)} · Yes ${prob} · 24h ${dir}${Math.abs(pp)}%p`,
      labelEn: `${shortText(m.question, 70)} · Yes ${prob} · 24h ${dir}${Math.abs(pp)}pp`,
      source: "Polymarket",
      at: poly.fetchedAt,
      url: m.url,
    };
  });

  const topAbs = Math.abs(moved[0]!.pp);
  return axis(
    "market-move",
    "active",
    `24시간 변동 마켓 ${moved.length}개 · 최대 ${topAbs}%p${kalshiNoteKo}${excludedNoteKo}`,
    `${moved.length} markets moved ≥${MARKET_MOVE_MIN_PP}pp in 24h · max ${topAbs}pp${kalshiNoteEn}${excludedNoteEn}`,
    evidence,
  );
}

/* ── 축 6 · 대피령·영공 폐쇄·공식 경보 ─────────────────────── */

/** Tier 1 보도에서 그 자체로 「영공 폐쇄·군사 경보」를 가리키는 문구 */
const HARD_OFFICIAL_ALERT_PATTERNS: readonly RegExp[] = [
  /\bairspace\b.{0,30}\b(?:closed|closure|shut|suspended|restricted|no[- ]?fly)\b/i,
  /\b(?:close[sd]?|closing|closure|shut(?:s|ting)?|suspend(?:s|ed|ing)?|ban(?:s|ned)?|restrict(?:s|ed)?)\s+(?:its\s+|the\s+|all\s+|their\s+)?airspace\b/i,
  /공역\s*(?:폐쇄|봉쇄|제한)/,
  /\bno[- ]fly zone\b/i,
  /\bflight ban\b/i,
  /\bflights? (?:suspended|halted|cancell?ed)\b/i,
  /항공편\s*(?:중단|결항|운항 중단)/,
  /\btemporary flight restriction\b/i,
  /\bmilitary alert\b/i,
  /군사\s*경보/,
  /\bshelling warning\b/i,
  /\bpreemptive strike warning\b/i,
];

/** 공식 경보 주체 — 대사관·영사관·국방부·군. 이 주체가 있어야 「대피·철수」가 공식 경보가 된다 */
const ALERT_AUTHORITY_RE =
  /\bembassy\b|\bconsulate\b|\bconsular\b|\bdefen[cs]e ministry\b|\barmed forces\b|대사관|국방부|합동참모본부|합참/i;

/** 영공 폐쇄 없이도 공식 경보가 되는 「대피·철수·귀국」 — 주체(대사관 등) 동반 필요 */
const EVACUATION_ORDER_RE =
  /\bevacuat\w*\b|대피|철수|귀국\s*(?:권고|명령|지시)|\bleave (?:the country|immediately|now)\b|\bcitizens? (?:to|should|urged? to) leave\b/i;

/** 주체가 내는 경보 동사·명사 */
const AUTHORITY_WARNING_RE =
  /\b(?:warns?|urges?|tells?|issues?|advises?|orders?|suspends?|closes?)\b|경고|권고|공지|명령|지시|발표|폐쇄/i;

/** 일반 여행경보 — 영공 폐쇄·대피 명령이 없으면 「공식 경보」 축에서 뺀다 */
const TRAVEL_ADVISORY_RE = /\btravel advis(?:ory|ories)\b|\bdo not travel\b|여행\s*경보/i;

/** 루머·미확인 표시 — Tier 1이어도 이런 문구가 제목에 있으면 켜지 않는다. */
const RUMOR_PATTERNS: readonly RegExp[] = [
  /\brumou?rs?\b/i,
  /\bunconfirmed\b/i,
  /\bunverified\b/i,
  /\bsocial media (?:users|posts|claims?|reports?)\b/i,
  /루머/,
  /찌라시/,
  /미확인/,
  /카더라/,
  /출처\s*불명/,
];

export function isRumorText(text: string): boolean {
  return RUMOR_PATTERNS.some((re) => re.test(text));
}

export function isOfficialAlertText(text: string): boolean {
  if (HARD_OFFICIAL_ALERT_PATTERNS.some((re) => re.test(text))) return true;
  const authority = ALERT_AUTHORITY_RE.test(text);
  // 「대피」·「evacuate」는 공식 경보 주체(대사관·국방부·군)가 함께 있을 때만 공식 경보다.
  // 「대만 관광객 대피」처럼 기사 문장에 대피 낱말이 있다는 이유만으로는 켜지 않는다.
  if (authority && EVACUATION_ORDER_RE.test(text)) return true;
  // 일반 여행경보(travel advisory)는 영공 폐쇄·대피 명령 없이는 뺀다.
  if (TRAVEL_ADVISORY_RE.test(text)) return false;
  return authority && AUTHORITY_WARNING_RE.test(text);
}

/**
 * FAA TFR 가운데 화약고 「공식 경보」 축에 쓸 만한 것 — 안보(SECURITY) 성격이거나
 * 본문에 군사·영공 폐쇄가 적힌 TFR 만. 경기장·VIP·재난·에어쇼 TFR 과 공항 상태(NAS)는 뺀다.
 */
const MILITARY_TFR_CATEGORIES: ReadonlySet<string> = new Set(["SECURITY", "MILITARY", "DEFENSE"]);
const MILITARY_TFR_TEXT_RE =
  /\b(?:military|defen[cs]e|national\s+security|national\s+defense|missile|air\s+defense|naval|navy|air\s+force|army|marines?|combat|exercise|live\s+fire|firing|border\s+security|homeland\s+security|airspace\s+(?:closure|closed|restricted)|security\s+operations|afb|aaf|air\s+force\s+base|naval\s+(?:air\s+station|base)|joint\s+base|proving\s+ground|missile\s+range|bombing\s+range)\b/i;
const CIVIL_TFR_TEXT_RE =
  /\b(?:stadium|sporting\s+event|disney|airshow|air\s+show|vip|presidential|wildfire|hazard|parade|funeral|marathon|golf|race|fireworks)\b/i;

export function isMilitaryOrAirspaceTfr(alert: AirspaceAlert): boolean {
  if (alert.kind !== "tfr") return false;
  const blob = `${alert.title ?? ""} ${alert.summary ?? ""}`;
  if (CIVIL_TFR_TEXT_RE.test(blob)) return false;
  if (MILITARY_TFR_CATEGORIES.has((alert.category ?? "").toUpperCase())) return true;
  return MILITARY_TFR_TEXT_RE.test(blob);
}

function evalOfficialAlert(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictAxisResult {
  const news = snapshot.news;
  const notam = snapshot.notam;
  const now = snapshot.now;
  const since = now - PRECONFLICT_WINDOW_HOURS * 3_600_000;
  const evidence: PreConflictEvidence[] = [];

  if (news && news.length > 0) {
    for (const item of news) {
      if (item.trustTier !== 1) continue; // Tier 2·3 · 루머 매체 제외
      const at = Date.parse(item.pubDate);
      if (!Number.isFinite(at) || at < since || at > now + 15 * 60_000) continue;
      const text = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
      if (isRumorText(text)) continue;
      if (textHasKeyword(text, fp.keywords) === null) continue;
      if (!isOfficialAlertText(text)) continue;
      evidence.push({
        labelKo: shortText(item.titleKo || item.title, 96),
        labelEn: shortText(item.title, 96),
        source: item.publisher || item.source,
        at: item.pubDate,
        url: item.link,
      });
      if (evidence.length >= 5) break;
    }
  }

  // NOTAM은 미국 FAA 공역(TFR·공항 상태)만 온다. 21곳 가운데 쿠바·플로리다 해협처럼 미국 공역과 닿은 곳을 빼면 대개 0건이다.
  // 그 가운데서도 경기장·VIP·재난 TFR 과 공항 상태는 영공 폐쇄·군사 경보가 아니므로 뺀다.
  if (notam) {
    for (const alert of notam) {
      if (alert.status !== "active" && alert.status !== "upcoming") continue;
      if (!isMilitaryOrAirspaceTfr(alert)) continue;
      const lat = alert.area.lat;
      const lng = alert.area.lng;
      const center = lat !== null && lng !== null ? { lat, lng } : geometryCenter(alert.geometry);
      if (!center || !pointInFlashpoint(center.lat, center.lng, fp)) continue;
      evidence.push({
        labelKo: `NOTAM · ${shortText(alert.title, 90)}`,
        labelEn: `NOTAM · ${shortText(alert.title, 90)}`,
        source: "FAA TFR · NAS Status",
        at: alert.effectiveAt ?? alert.updatedAt,
        url: alert.sourceUrl,
      });
    }
  }

  if (evidence.length > 0) {
    return axis(
      "official-alert",
      "active",
      `공식 경보 매칭 ${evidence.length}건 (최근 ${PRECONFLICT_WINDOW_HOURS}시간·Tier 1)`,
      `${evidence.length} official-alert matches (last ${PRECONFLICT_WINDOW_HOURS}h, Tier 1)`,
      evidence,
    );
  }
  if (!news || news.length === 0) {
    return axis(
      "official-alert",
      "unknown",
      "보도 피드가 비었거나 미수신",
      "News feed empty or not received",
    );
  }
  return axis(
    "official-alert",
    "clear",
    `Tier 1 공식 경보 매칭 0건 (최근 ${PRECONFLICT_WINDOW_HOURS}시간)`,
    `0 Tier 1 official-alert matches (last ${PRECONFLICT_WINDOW_HOURS}h)`,
  );
}

/* ── 집계 ──────────────────────────────────────────────────── */

function evaluateFlashpoint(snapshot: PreConflictSnapshot, fp: PreConflictFlashpoint): PreConflictRadarRow {
  const axes: PreConflictAxisResult[] = [
    evalMilitaryAir(snapshot, fp),
    evalGpsJam(snapshot, fp),
    evalExerciseNavarea(snapshot, fp),
    evalCyberGrid(snapshot, fp),
    evalMarketMove(snapshot, fp),
    evalOfficialAlert(snapshot, fp),
  ];
  const activeCount = axes.filter((a) => a.state === "active").length;
  const unknownCount = axes.filter((a) => a.state === "unknown").length;
  const clearCount = axes.filter((a) => a.state === "clear").length;
  return {
    id: fp.id,
    nameKo: fp.nameKo,
    nameEn: fp.nameEn,
    placeKo: fp.placeKo,
    placeEn: fp.placeEn,
    lat: fp.lat,
    lng: fp.lng,
    activeCount,
    clearCount,
    unknownCount,
    axes,
  };
}

/** 활성 축이 많은 순서. 같으면 확인 불가가 적은 쪽, 그다음 원래 화약고 순서. */
export function sortPreConflictRows(rows: readonly PreConflictRadarRow[]): PreConflictRadarRow[] {
  const order = new Map(PRECONFLICT_FLASHPOINTS.map((f, i) => [f.id, i]));
  return [...rows].sort(
    (a, b) =>
      b.activeCount - a.activeCount ||
      a.unknownCount - b.unknownCount ||
      b.clearCount - a.clearCount ||
      (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );
}

export function buildPreConflictConvergence(snapshot: PreConflictSnapshot): PreConflictRadar {
  const rows = PRECONFLICT_FLASHPOINTS.map((fp) => evaluateFlashpoint(snapshot, fp));
  return {
    generatedAt: snapshot.now,
    windowHours: PRECONFLICT_WINDOW_HOURS,
    rows: sortPreConflictRows(rows),
  };
}

export function preConflictStateLabel(state: PreConflictAxisState, lang: "ko" | "en"): string {
  if (lang === "en") {
    if (state === "active") return "On";
    if (state === "clear") return "None";
    return "Unavailable";
  }
  if (state === "active") return "활성";
  if (state === "clear") return "없음";
  return "확인 불가";
}

export function preConflictAxisDef(id: PreConflictAxisId): PreConflictAxisDef {
  return PRECONFLICT_AXES.find((a) => a.id === id) ?? PRECONFLICT_AXES[0]!;
}
