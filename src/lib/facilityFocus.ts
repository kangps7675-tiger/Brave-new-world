/**
 * Flash·선행신호·거시 배너가 지구본을 옮겨 갈 «핵심 인프라 시설» 좌표.
 *
 * 도시 도심(런던·베를린)이나 국가 중심(centroid)으로 날아가던 자리를
 * 실제 발전소·가스 저장고·통신 허브·해저케이블 육양지·거래소·중앙은행으로 바꾼다.
 * (2026-12-20 강필성 님 지시: 「저 두 나라 뿐만 아니라 핵심적인 것들까지」)
 *
 * 원칙
 *  - 실제 시설의 공개 좌표만 쓴다. 지어낸 시설·좌표는 넣지 않는다.
 *  - 저장소에 이미 검증된 좌표(groundFacilities.ts·cable-landings.json·centralBankFeed.ts)를
 *    먼저 쓰고, 없으면 OpenStreetMap·위키백과 공개 좌표를 2026-12-20에 확인해 출처를 적는다.
 *  - 좌표는 시설 부지 중심의 근사값이다(정밀 측량값 아님).
 *  - 순수 상수만 둔다(React·네트워크 없음).
 */

import type { BgpCountryCode } from "@/lib/bgpRouting";

export type FacilityFocus = {
  lat: number;
  lng: number;
  nameKo: string;
  nameEn: string;
  /** 좌표 출처 한 줄 — 화면에는 쓰지 않고 근거·테스트용으로만 남긴다 */
  source: string;
};

/**
 * 전력 도매가(영국 Elexon BMRS · 독일 SMARD) Flash가 날아갈 발전소.
 * 예전: uk = 런던 도심(51.51, -0.13), de = 독일 중앙(51.16, 10.45)
 */
export const POWER_FOCUS: Record<"uk" | "de", FacilityFocus> = {
  uk: {
    lat: 52.2145,
    lng: 1.6189,
    nameKo: "사이즈웰 B 원전",
    nameEn: "Sizewell B NPP",
    source: "src/data/groundFacilities.ts CURATED_NUCLEAR_SITES (OSM Nominatim 2026-12-20)",
  },
  de: {
    lat: 51.0375,
    lng: 6.6161,
    nameKo: "노이라트 발전소",
    nameEn: "Neurath Power Station",
    source: "Wikipedia coordinates (2026-12-20) — RWE 갈탄발전소, 그레벤브로이히",
  },
};

/**
 * BGP 라우팅 감시 국가(UA·IR·TW·IL·RU·PS)의 지구본 초점 — 각국의 핵심 통신 거점.
 * 예전: 각국 수도 도심 좌표. 이제: IXP·통신 사업자 데이터센터·해저케이블 육양지.
 */
export const BGP_FOCUS: Record<BgpCountryCode, FacilityFocus> = {
  UA: {
    lat: 50.45355,
    lng: 30.49008,
    nameKo: "우크라텔레콤 데이터센터 (키이우)",
    nameEn: "Ukrtelecom Data Center (Kyiv)",
    source: "OpenStreetMap node (2026-12-20) — вул. Олександра Кониського 59",
  },
  IR: {
    lat: 35.68515,
    lng: 51.42162,
    nameKo: "이란 통신인프라공사(TIC) (테헤란)",
    nameEn: "Telecommunication Infrastructure Company (Tehran)",
    source: "OpenStreetMap node (2026-12-20) — شرکت ارتباطات زیرساخت, میدان امام خمینی",
  },
  TW: {
    lat: 24.86,
    lng: 121.8,
    nameKo: "터우청 해저케이블 육양지 (대만)",
    nameEn: "Toucheng subsea cable landing (Taiwan)",
    source: "public/data/lite/cable-landings.json.gz (submarine_cable_information)",
  },
  IL: {
    lat: 32.05,
    lng: 34.77,
    nameKo: "텔아비브 해저케이블 육양지 (이스라엘)",
    nameEn: "Tel Aviv subsea cable landing (Israel)",
    source: "public/data/lite/cable-landings.json.gz (submarine_cable_information)",
  },
  RU: {
    lat: 55.8008079,
    lng: 37.5546177,
    nameKo: "MSK-IX (모스크바)",
    nameEn: "MSK-IX Moscow",
    source: "OpenStreetMap node (2026-12-20) — telecommunication data_center",
  },
  PS: {
    lat: 31.90461,
    lng: 35.20088,
    nameKo: "팔텔 그룹 본사 (알비레)",
    nameEn: "Paltel Group HQ (Al-Bireh)",
    source: "OpenStreetMap node (2026-12-20) — مجموعة الاتصالات الفلسطينية",
  },
};

/**
 * EU 가스 저장고(GIE AGSI+) 급변·경보 선행신호가 날아갈 저장소.
 * 유럽 충전율 데이터가 실제로 보고되는 지하 가스 저장고 가운데 독일 레덴(최대 규모)을 고른다.
 */
export const EU_GAS_FOCUS: FacilityFocus = {
  lat: 52.6156531,
  lng: 8.492527,
  nameKo: "레덴 가스 저장고",
  nameEn: "Rehden gas storage",
  source: "OpenStreetMap node 'Erdgasspeicher Rehden' (SEFE Storage GmbH, 2026-12-20)",
};

/**
 * 거시 브리핑 경제 장르 기본 카메라 — 도시 중심 대신 핵심 시설.
 * (shipping=말라카·energy=호르무즈는 이미 해협 정중앙 좌표라 그대로 둔다.)
 */
export const ECON_GENRE_FOCUS: Record<"chips" | "tech" | "markets" | "macro" | "auto" | "infra", FacilityFocus> = {
  chips: {
    lat: 24.788,
    lng: 120.997,
    nameKo: "TSMC (신주)",
    nameEn: "TSMC (Hsinchu)",
    source: "src/data/criticalNodes.ts (Critical Node Atlas, MIT)",
  },
  tech: {
    lat: 37.3349,
    lng: -122.009,
    nameKo: "애플 파크 (쿠퍼티노)",
    nameEn: "Apple Park (Cupertino)",
    source: "Wikipedia coordinates (2026-12-20)",
  },
  markets: {
    lat: 40.7069,
    lng: -74.0111,
    nameKo: "뉴욕증권거래소 (NYSE)",
    nameEn: "New York Stock Exchange",
    source: "Wikipedia coordinates (2026-12-20) — 11 Wall Street",
  },
  macro: {
    lat: 38.8921,
    lng: -77.044,
    nameKo: "미 연방준비제도 (Eccles 빌딩)",
    nameEn: "Federal Reserve (Eccles Building)",
    source: "src/lib/centralBankFeed.ts CENTRAL_BANKS.FED",
  },
  auto: {
    lat: 35.54489,
    lng: 129.372108,
    nameKo: "현대자동차 울산공장",
    nameEn: "Hyundai Motor Ulsan plant",
    source: "Wikipedia coordinates (2026-12-20)",
  },
  infra: {
    lat: 1.39,
    lng: 103.99,
    nameKo: "창이 사우스 해저케이블 육양지 (싱가포르)",
    nameEn: "Changi South subsea cable landing (Singapore)",
    source: "public/data/lite/cable-landings.json.gz (submarine_cable_information)",
  },
};

/** 선행신호 id → 시설 초점. 해협(chokepoint) 신호는 주체 좌표(해협)를 그대로 쓴다. */
export function facilityFocusForSignalId(signalId: string | null | undefined): FacilityFocus | null {
  if (signalId === "power:uk") return POWER_FOCUS.uk;
  if (signalId === "power:de") return POWER_FOCUS.de;
  if (signalId === "energy:eu-gas") return EU_GAS_FOCUS;
  return null;
}

/** 전력 시장 id("uk"·"de") → 발전소 초점. 모르는 시장은 null */
export function powerFocusForMarket(marketId: string | null | undefined): FacilityFocus | null {
  return marketId === "uk" || marketId === "de" ? POWER_FOCUS[marketId] : null;
}

/** BGP 국가 코드 → 핵심 통신 거점 초점. 감시 목록 밖 코드는 null */
export function bgpFocusForCountry(code: string | null | undefined): FacilityFocus | null {
  if (!code) return null;
  const key = code.toUpperCase();
  return key === "UA" || key === "IR" || key === "TW" || key === "IL" || key === "RU" || key === "PS"
    ? BGP_FOCUS[key]
    : null;
}
