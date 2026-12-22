/**
 * 미 해군 외 주요국 항모·경항모와 러시아 키로프급 기함 마커의 팔레트·타입.
 *
 * - 색은 사용자가 확정한 다크/저채도 국가 구별 팔레트다(네온·밝은 색 0%).
 *   멀리서도 국가가 갈리게 하려고 국가마다 채움·테두리를 따로 둔다.
 * - 미국(US Navy)은 기존 `usCarriers.ts`·`usCarrierDeckSilhouette.ts` 그대로 두고 여기 넣지 않는다.
 * - 좌표는 공개 발표·모항 기준 스냅샷이다. 실시간 추적이 아니다.
 */

export type ForeignCarrierCountry = "CN" | "RU" | "GB" | "FR" | "IN" | "JP";

export type ForeignCarrierClassKind = "carrier" | "light-carrier" | "cruiser-flagship";

export type ForeignCarrierSilhouetteKind =
  /** 중국 Type 001/002 — 스키점프 + 앵글드 덱 */
  | "cn-angled-ski"
  /** 중국 Type 003 푸젠 — 전자식 캐터펄트 + 앵글드 덱 */
  | "cn-angled-cat"
  /** 러시아 키로프급 — 옆모습(100×20, 5.0:1) */
  | "ru-kirov-side"
  /** 영국 퀸 엘리자베스급 — 쌍아일랜드 */
  | "gb-twin-island"
  /** 프랑스 샤를 드 골 — 앵글드 덱 */
  | "fr-angled"
  /** 인도 비크란트·비크라마디티야 — 스키점프 */
  | "in-ski-jump"
  /** 일본 이즈모·카가 — 직선 경항모 덱 */
  | "jp-flat-top";

export type ForeignCarrierPalette = {
  /** 갑판·선체 채움 */
  fill: string;
  /** 외곽 테두리·디테일 선 */
  stroke: string;
  labelKo: string;
  labelEn: string;
  operatorKo: string;
  operatorEn: string;
};

/** 사용자 확정 팔레트 — 값은 그대로 고정한다(테스트로 검증). */
export const FOREIGN_CARRIER_PALETTES: Record<ForeignCarrierCountry, ForeignCarrierPalette> = {
  CN: {
    fill: "#09090b",
    stroke: "#64748b",
    labelKo: "중국",
    labelEn: "China",
    operatorKo: "중국 인민해군(PLAN)",
    operatorEn: "PLA Navy (PLAN)",
  },
  RU: {
    fill: "#6b111c",
    stroke: "#b53342",
    labelKo: "러시아",
    labelEn: "Russia",
    operatorKo: "러시아 해군(북방함대)",
    operatorEn: "Russian Navy (Northern Fleet)",
  },
  GB: {
    fill: "#1d3f5e",
    stroke: "#4e83b3",
    labelKo: "영국",
    labelEn: "United Kingdom",
    operatorKo: "영국 왕립해군(RN)",
    operatorEn: "Royal Navy (RN)",
  },
  FR: {
    fill: "#4a2559",
    stroke: "#8c57a3",
    labelKo: "프랑스",
    labelEn: "France",
    operatorKo: "프랑스 해군(MN)",
    operatorEn: "French Navy (MN)",
  },
  IN: {
    fill: "#5c3b1e",
    stroke: "#9e6e42",
    labelKo: "인도",
    labelEn: "India",
    operatorKo: "인도 해군(IN)",
    operatorEn: "Indian Navy (IN)",
  },
  JP: {
    fill: "#284038",
    stroke: "#588274",
    labelKo: "일본",
    labelEn: "Japan",
    operatorKo: "일본 해상자위대(JMSDF)",
    operatorEn: "Japan Maritime Self-Defense Force (JMSDF)",
  },
};

export const FOREIGN_CARRIER_CLASS_KIND_LABELS: Record<
  ForeignCarrierClassKind,
  { ko: string; en: string }
> = {
  carrier: { ko: "정규 항모", en: "Fleet carrier" },
  "light-carrier": { ko: "경항모급", en: "Light carrier" },
  "cruiser-flagship": { ko: "핵추진 미사일순양함 기함", en: "Nuclear missile cruiser flagship" },
};

/** 좌표 성격을 숨기지 않는 공통 배지 — 모든 외국 마커에 붙는다. */
export const FOREIGN_CARRIER_LOCATION_BADGE = {
  ko: "모항 기준 · 실시간 위치 아님",
  en: "Home-port reference · not live position",
} as const;

export type ForeignCarrierInfo = {
  country: ForeignCarrierCountry;
  className: string;
  classNameEn: string;
  classKind: ForeignCarrierClassKind;
  silhouette: ForeignCarrierSilhouetteKind;
  nameKo: string;
  nameEn: string;
  statusLabelKo: string;
  statusLabelEn: string;
  /** 이 좌표·상태를 적은 근거 시각(ISO 날짜). */
  asOf: string;
  /** 근거 출처 URL. */
  evidenceUrl: string;
  /** 확인 해역(또는 모항) 설명 — 카드에는 `carrier.location`(ko)을 쓴다. */
  locationEn: string;
  /**
   * 만재배수량(톤) — 탑다운 마커 렌더 크기 등급의 근거다(10만 톤급 미 항모 52×24 제외).
   *  8만 톤급 49×22 · 6.5만 톤급 46×21 · 4~4.5만 톤급 42×19 · 2.7~2.8만 톤급 38×17
   * 키로프급은 면적이 커서 이 등급과 무관하게 72×14.4(5.0:1) 그대로 둔다.
   */
  displacementTons: number;
  /** 호버 카드·메타에 짧게 쓰는 만재배수량 표기 */
  displacementKo: string;
  displacementEn: string;
};
