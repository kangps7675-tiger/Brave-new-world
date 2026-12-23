/**
 * 미·중·러 3대 핵잠 — 공식 공개 확인 72시간 노출 레이어의 정적 데이터.
 *
 * 지키는 선(2026-12-22 강필성 님 확정, 극단적 팩트주의):
 *  - 핵잠은 AIS·공개 위치가 없다. 추정 순찰 위치·가짜 이동 좌표는 0건.
 *  - 공식 기항 발표, 해협 부상 통과 발표, 국방부·해군·통합막료감부 공식 확인,
 *    공개 위성 사진 확인 보도처럼 **좌표 + 확인 시각 + 원문 URL**이 있는 기록만
 *    72시간 동안 지구본에 뜬다. 72시간이 지나면 지도에서 자동으로 숨고 기록에만 남는다.
 *  - 3대 핵잠 국가(미·중·러)만 다룬다. 팔레트는 강필성 님 확정(스틸 블루·칠흑 블랙·다크 버건디).
 */

import type { SubmarineNation, SubmarinePalette } from "@/data/submarineSilhouette";
import { SUBMARINE_NATION_PALETTES } from "@/data/submarineSilhouette";

export type NuclearSubCountry = SubmarineNation;

/** 0~48시간: 일반 표시, 48~72시간: 점선 링·감쇠 페이드아웃, 72시간 초과: 자동 숨김(기록 보관) */
export const NUCLEAR_SUB_WINDOW_HOURS = 72;
export const NUCLEAR_SUB_FADE_START_HOURS = 48;

export const NUCLEAR_SUB_COUNTRY_LABEL: Record<NuclearSubCountry, { ko: string; en: string }> = {
  US: { ko: "미국", en: "United States" },
  CN: { ko: "중국", en: "China" },
  RU: { ko: "러시아", en: "Russia" },
};

/** 3대국 다크 팔레트 — `submarineSilhouette.ts`의 확정 색을 그대로 쓴다 */
export const NUCLEAR_SUB_PALETTES: Record<NuclearSubCountry, SubmarinePalette> = SUBMARINE_NATION_PALETTES;

export type NuclearSubEventKind = "port-visit" | "strait-transit" | "official-statement" | "satellite-report";

export const NUCLEAR_SUB_EVENT_LABEL: Record<NuclearSubEventKind, { ko: string; en: string }> = {
  "port-visit": { ko: "공식 기항", en: "Official port visit" },
  "strait-transit": { ko: "해협 부상 통과", en: "Surfaced strait transit" },
  "official-statement": { ko: "국방부·해군 공식 발표", en: "Defense ministry / navy statement" },
  "satellite-report": { ko: "위성 공개 확인 보도", en: "Public satellite imagery report" },
};

/**
 * 공식 확인 장소 사전 — 발표문 본문에 이 이름이 있어야 좌표를 붙인다.
 * 좌표는 항구·해협의 공개 좌표이고, 잠수함의 실시간 위치가 아니다.
 */
export type NuclearSubPlace = {
  id: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** 발표문·보도에서 찾을 이름(영·한·한자) */
  keywords: readonly string[];
};

export const NUCLEAR_SUB_PLACES: readonly NuclearSubPlace[] = [
  {
    id: "busan",
    nameKo: "부산 해군기지",
    nameEn: "Busan Naval Base",
    lat: 35.104,
    lng: 129.041,
    keywords: ["busan", "pusan", "부산"],
  },
  {
    id: "jinhae",
    nameKo: "진해 해군기지",
    nameEn: "Jinhae Naval Base",
    lat: 35.13,
    lng: 128.66,
    keywords: ["jinhae", "chinjae", "진해"],
  },
  {
    id: "guam",
    nameKo: "괌 아프라 항",
    nameEn: "Apra Harbor, Guam",
    lat: 13.44,
    lng: 144.65,
    keywords: ["guam", "apra harbor", "apra", "괌"],
  },
  {
    id: "yokosuka",
    nameKo: "요코스카 항",
    nameEn: "Yokosuka",
    lat: 35.29,
    lng: 139.67,
    keywords: ["yokosuka", "요코스카", "横須賀", "횡수하"],
  },
  {
    id: "sasebo",
    nameKo: "사세보 항",
    nameEn: "Sasebo",
    lat: 33.16,
    lng: 129.72,
    keywords: ["sasebo", "사세보", "佐世保"],
  },
  {
    id: "diego-garcia",
    nameKo: "디에고가르시아",
    nameEn: "Diego Garcia",
    lat: 7.32,
    lng: 72.41,
    keywords: ["diego garcia", "디에고가르시아", "디에고 가르시아"],
  },
  {
    id: "gibraltar",
    nameKo: "지브롤터 해협",
    nameEn: "Strait of Gibraltar",
    lat: 36.05,
    lng: -5.35,
    keywords: ["gibraltar", "지브롤터"],
  },
  {
    id: "taiwan-strait",
    nameKo: "대만해협",
    nameEn: "Taiwan Strait",
    lat: 24.0,
    lng: 118.37,
    keywords: ["taiwan strait", "taiwan-strait", "대만해협", "대만 해협", "台灣海峽", "台湾海峡", "kinmen", "金門", "金门", "dongding", "東碇", "东碇"],
  },
  {
    id: "miyako-strait",
    nameKo: "미야코 해협",
    nameEn: "Miyako Strait",
    lat: 24.8,
    lng: 125.3,
    keywords: ["miyako strait", "miyako", "미야코 해협", "미야코해협", "宮古海峡", "宮古海峽"],
  },
  {
    id: "tsushima-strait",
    nameKo: "쓰시마 해협(대한해협)",
    nameEn: "Tsushima Strait / Korea Strait",
    lat: 34.1,
    lng: 129.2,
    keywords: ["tsushima strait", "tsushima", "korea strait", "쓰시마 해협", "쓰시마해협", "대한해협", "対馬海峡", "對馬海峽"],
  },
  {
    id: "la-perouse-strait",
    nameKo: "라페루즈 해협(소야 해협)",
    nameEn: "La Perouse Strait (Soya Strait)",
    lat: 45.72,
    lng: 142.15,
    keywords: ["la perouse", "la pérouse", "soya strait", "soya", "라페루즈", "소야 해협", "소야해협", "宗谷海峡", "宗谷海峽"],
  },
  {
    id: "osumi-strait",
    nameKo: "오스미 해협",
    nameEn: "Osumi Strait",
    lat: 30.8,
    lng: 131.1,
    keywords: ["osumi strait", "osumi", "오스미 해협", "오스미해협", "大隅海峡", "大隅海峽"],
  },
  {
    id: "hainan-yulin",
    nameKo: "하이난 위린(싼야)",
    nameEn: "Yulin, Hainan (Sanya)",
    lat: 18.21,
    lng: 109.62,
    keywords: ["yulin", "sanya", "hainan", "위린", "싼야", "하이난", "榆林", "三亚", "三亞"],
  },
  {
    id: "vilyuchinsk",
    nameKo: "빌류친스크(캄차카)",
    nameEn: "Vilyuchinsk / Rybachiy, Kamchatka",
    lat: 52.9,
    lng: 158.42,
    keywords: ["vilyuchinsk", "rybachiy", "빌류친스크", "리바치", "캄차카"],
  },
  {
    id: "gadzhiyevo",
    nameKo: "가지예보(스칼리스티)",
    nameEn: "Gadzhiyevo / Skalisty",
    lat: 69.25,
    lng: 33.33,
    keywords: ["gadzhiyevo", "skalisty", "가지예보", "스칼리스티"],
  },
  {
    id: "severomorsk",
    nameKo: "세베로모르스크",
    nameEn: "Severomorsk",
    lat: 69.07,
    lng: 33.42,
    keywords: ["severomorsk", "세베로모르스크"],
  },
  {
    id: "kings-bay",
    nameKo: "킹스베이(조지아)",
    nameEn: "Naval Submarine Base Kings Bay",
    lat: 30.79,
    lng: -81.51,
    keywords: ["kings bay", "킹스베이", "킹스 베이"],
  },
  {
    id: "bangor",
    nameKo: "뱅고어(키차프)",
    nameEn: "Naval Base Kitsap–Bangor",
    lat: 47.74,
    lng: -122.71,
    keywords: ["bangor", "kitsap", "뱅고어", "키차프"],
  },
];

/** 수동 검증 시드 — 공식 원문으로 확인한 실제 사례만 넣는다(자동 추정·루머 금지) */
export type NuclearSubSeedRecord = {
  id: string;
  country: NuclearSubCountry;
  /** 확인된 함급만 적는다. 모르면 "핵추진 잠수함(함급 미확인)" */
  classKo: string;
  classEn: string;
  /** 함명·현번이 공식 발표에 있으면만 적는다 */
  hullName?: string;
  eventKind: NuclearSubEventKind;
  placeId: string;
  /** 공식 발표·보도 시각(ISO 8601 UTC) — 72시간 창은 이 시각부터 센다 */
  confirmedAt: string;
  sourceUrl: string;
  sourceNameKo: string;
  sourceNameEn: string;
  evidenceKo: string;
  evidenceEn: string;
};

/**
 * 검증 시드(2026-12-22 확인).
 * 셋 다 72시간이 한참 지난 기록이라 지금 지구본에는 뜨지 않는다("기록에는 남음").
 * 최근 72시간 안의 실제 공식 확인이 없으면 화면은 빈 상태를 그대로 보여 준다.
 */
export const NUCLEAR_SUB_VERIFIED_SEEDS: readonly NuclearSubSeedRecord[] = [
  {
    id: "seed-us-kentucky-busan-2023-07-18",
    country: "US",
    classKo: "오하이오급 SSBN",
    classEn: "Ohio-class SSBN",
    hullName: "USS Kentucky (SSBN-737)",
    eventKind: "port-visit",
    placeId: "busan",
    confirmedAt: "2023-07-18T06:09:00.000Z",
    sourceUrl:
      "https://www.usfk.mil/Media/Press-Products/Press-Releases/Article/3461511/uss-kentucky-arrives-in-the-republic-of-korea/",
    sourceNameKo: "미국 한국군사령부(USFK) 보도자료",
    sourceNameEn: "U.S. Forces Korea press release",
    evidenceKo:
      "미 해군 오하이오급 탄도미사일 핵추진 잠수함 USS Kentucky(SSBN 737)가 부산에 입항했다고 미 한국군사령부가 밝혔다.",
    evidenceEn:
      "The U.S. Navy Ohio-class ballistic-missile submarine USS Kentucky (SSBN 737) arrived in Busan, U.S. Forces Korea said.",
  },
  {
    id: "seed-cn-type094-taiwan-strait-2024-06-18",
    country: "CN",
    classKo: "094형(진급) SSBN",
    classEn: "Type 094 (Jin-class) SSBN",
    eventKind: "strait-transit",
    placeId: "taiwan-strait",
    confirmedAt: "2024-06-18T08:54:00.000Z",
    sourceUrl: "https://www.cna.com.tw/news/aipl/202406190082.aspx",
    sourceNameKo: "대만 중앙통신사(CNA) · 국방부 확인 발언",
    sourceNameEn: "Taiwan CNA · defense minister confirmation",
    evidenceKo:
      "대만 국방부는 094형 탄도미사일 핵추진 잠수함이 대만해협 중선 서쪽을 부상 통과한 것을 파악했다고 확인했다.",
    evidenceEn:
      "Taiwan's defense ministry confirmed it tracked a Type 094 ballistic-missile nuclear submarine transiting the Taiwan Strait on the surface.",
  },
  {
    id: "seed-ru-borei-la-perouse-2025-09-24",
    country: "RU",
    classKo: "보레이급 SSBN",
    classEn: "Borei-class SSBN",
    eventKind: "strait-transit",
    placeId: "la-perouse-strait",
    confirmedAt: "2025-09-26T00:00:00.000Z",
    sourceUrl: "https://www.mod.go.jp/js/pdf/2025/p20250926_05e.pdf",
    sourceNameKo: "일본 방위성 통합막료감부 발표",
    sourceNameEn: "Japan Joint Staff Office release",
    evidenceKo:
      "일본 해상자위대가 2025년 9월 24일 소야 해협(라페루즈) 부근에서 러시아 보레이급 SSBN 1척의 서향 통과를 처음 확인했다.",
    evidenceEn:
      "Japan's Joint Staff Office said the JMSDF confirmed for the first time a Russian Borei-class SSBN sailing west through the Soya (La Perouse) Strait on Sept. 24, 2025.",
  },
];

export const NUCLEAR_SUB_DISCLAIMER_KO = "공식 공개 확인 기준 · 실시간 잠항 위치 아님";
export const NUCLEAR_SUB_DISCLAIMER_EN = "Official public confirmation only · not a live submerged position";

export const NUCLEAR_SUB_EMPTY_TEXT_KO = "최근 72시간 공개 확인된 핵잠 기항/통과 없음";
export const NUCLEAR_SUB_EMPTY_TEXT_EN = "No publicly confirmed nuclear submarine port visit or transit in the last 72 hours";

export function nuclearSubPlaceById(id: string): NuclearSubPlace | undefined {
  return NUCLEAR_SUB_PLACES.find((p) => p.id === id);
}
