/**
 * 미 해군 외 주요국 항모·경항모와 러시아 키로프급 기함 시드.
 *
 * ── 원칙 ────────────────────────────────────────────────────────
 * - 실시간 좌표는 공개되지 않는다. 이 좌표는 **모항 기준**이며 실행 중에
 *   AIS·추적으로 덮어쓰지 않는다(`aisCarrierMatch.ts`는 미 항모만 매칭).
 * - 모든 항목에 기준 시각(`asOf`)과 근거 출처(`evidenceUrl`)를 둔다.
 * - 러시아 쿠즈네초프는 장기 수리·계류 상태라 기함 마커에서 뺀다
 *   (`FOREIGN_CARRIER_EXCLUDED_FLAGSHIPS`에만 사실을 남긴다).
 * - 미국(US Navy)은 기존 `US_CARRIERS_SEED`·`/api/us-carriers`·기존 마커 그대로다.
 */
import type { UsCarrier, UsCarrierStatus } from "@/data/usCarriers";
import type {
  ForeignCarrierInfo,
  ForeignCarrierSilhouetteKind,
} from "@/data/foreignCarrierMeta";

export type ForeignCarrier = UsCarrier & { foreign: ForeignCarrierInfo };

type ForeignSeedInput = {
  id: string;
  name: string;
  hull: string;
  lat: number;
  lng: number;
  status: UsCarrierStatus;
  location: string;
  airwing: string;
  notes: string;
  country: ForeignCarrierInfo["country"];
  className: string;
  classNameEn: string;
  classKind: ForeignCarrierInfo["classKind"];
  silhouette: ForeignCarrierSilhouetteKind;
  nameKo: string;
  statusLabelKo: string;
  statusLabelEn: string;
  asOf: string;
  evidenceUrl: string;
  locationEn: string;
  displacementTons: number;
  displacementKo: string;
  displacementEn: string;
};

function seed(input: ForeignSeedInput): ForeignCarrier {
  const foreign: ForeignCarrierInfo = {
    country: input.country,
    className: input.className,
    classNameEn: input.classNameEn,
    classKind: input.classKind,
    silhouette: input.silhouette,
    nameKo: input.nameKo,
    nameEn: input.name,
    statusLabelKo: input.statusLabelKo,
    statusLabelEn: input.statusLabelEn,
    asOf: input.asOf,
    evidenceUrl: input.evidenceUrl,
    locationEn: input.locationEn,
    displacementTons: input.displacementTons,
    displacementKo: input.displacementKo,
    displacementEn: input.displacementEn,
  };
  return {
    id: input.id,
    name: input.name,
    hull: input.hull,
    lat: input.lat,
    lng: input.lng,
    status: input.status,
    location: input.location,
    airwing: input.airwing,
    notes: input.notes,
    asOf: input.asOf,
    evidenceUrl: input.evidenceUrl,
    foreign,
  };
}

export const FOREIGN_CARRIERS_SEED: ForeignCarrier[] = [
  /* ── 중국 인민해군(PLAN) — 칠흑 블랙 #09090b ───────────────────── */
  seed({
    id: "cn-cv-16",
    name: "PLANS Liaoning",
    hull: "CV-16",
    lat: 35.7236,
    lng: 119.9967,
    status: "home",
    location: "칭다오 위츠 해군기지(모항 기준)",
    airwing: "J-15 계열",
    notes:
      "2026-10-14 미야코 해협 통과 뒤 서태평양·남중국해 훈련. 2026-12-21 위츠(칭다오) 귀항(중국 국방부 발표, 최장 기간 배치).",
    country: "CN",
    className: "Type 001 정규 항모 (STOBAR·스키점프)",
    classNameEn: "Type 001 fleet carrier (STOBAR ski-jump)",
    classKind: "carrier",
    silhouette: "cn-angled-ski",
    nameKo: "랴오닝함",
    statusLabelKo: "현역 · 모항 귀항(2026-12-21)",
    statusLabelEn: "In service · returned to home port 2026-12-21",
    asOf: "2026-12-22",
    evidenceUrl:
      "https://www.stripes.com/theaters/asia_pacific/2026-12-22/liaoning-china-carrier-miyako-taiwan-23830300.html",
    locationEn: "Yuchi Naval Base, Qingdao (home-port reference)",
    displacementTons: 60900,
    displacementKo: "약 6.1만 t (만재)",
    displacementEn: "~60,900 t full load",
  }),
  seed({
    id: "cn-cv-17",
    name: "PLANS Shandong",
    hull: "CV-17",
    lat: 18.222,
    lng: 109.522,
    status: "maintenance",
    location: "싼야 위린 해군기지 건조독(모항 기준)",
    airwing: "J-15 계열",
    notes:
      "2026-01-20~21 위린 대형 건조독 입거. 2026-11-01 첫 시험 항해(갑판 표식 미복원). 2026-12-12 센티널-2 위성에서 다시 건조독 안·갑판 표식 미복원 확인.",
    country: "CN",
    className: "Type 002 정규 항모 (STOBAR·스키점프)",
    classNameEn: "Type 002 fleet carrier (STOBAR ski-jump)",
    classKind: "carrier",
    silhouette: "cn-angled-ski",
    nameKo: "산둥함",
    statusLabelKo: "정비 · 건조독(2026-12-12 위성 기준)",
    statusLabelEn: "Maintenance · dry dock (satellite imagery 2026-12-12)",
    asOf: "2026-12-12",
    evidenceUrl:
      "https://deer.social/profile/did:plc:w6smyrrawj273o6erurcp5jk/post/3n4il2poi422r",
    locationEn: "Yulin Naval Base dry dock, Sanya (home-port reference)",
    displacementTons: 65000,
    displacementKo: "약 6.0~7.0만 t (만재)",
    displacementEn: "~60,000–70,000 t full load",
  }),
  seed({
    id: "cn-cv-18",
    name: "PLANS Fujian",
    hull: "CV-18",
    lat: 18.228,
    lng: 109.545,
    status: "home",
    location: "싼야 위린 해군기지 부두(모항 기준)",
    airwing: "J-35·J-15T·KJ-600 (시험·훈련)",
    notes:
      "2025-11-05 싼야 취역, 중국 국방부가 싼야를 영구 모항으로 공식 확인(2025-11-14). 2026-06-23 대만해협 남하(대만 국방부 확인). 2026-12-12 위성에서 위린 부두 정박 확인. 2026-12-19 보도: 3번 캐터펄트 발함 영상·YJ-15 공개.",
    country: "CN",
    className: "Type 003 정규 항모 (CATOBAR·EMALS)",
    classNameEn: "Type 003 fleet carrier (CATOBAR · EMALS)",
    classKind: "carrier",
    silhouette: "cn-angled-cat",
    nameKo: "푸젠함",
    statusLabelKo: "현역 · 위린 부두(2026-12-12 위성 기준)",
    statusLabelEn: "In service · Yulin pier (satellite imagery 2026-12-12)",
    asOf: "2026-12-12",
    evidenceUrl:
      "https://deer.social/profile/did:plc:w6smyrrawj273o6erurcp5jk/post/3n4il2poi422r",
    locationEn: "Yulin Naval Base pier, Sanya (official home port)",
    displacementTons: 80000,
    displacementKo: "약 8.0~8.5만 t (만재)",
    displacementEn: "~80,000–85,000 t full load",
  }),

  /* ── 러시아 해군 — 다크 버건디 #6b111c · 키로프급 옆모습 5.0:1 ───── */
  seed({
    id: "ru-080",
    name: "Admiral Nakhimov",
    hull: "080",
    lat: 69.066,
    lng: 33.407,
    status: "maintenance",
    location: "세베로모르스크(북방함대 모항 기준)",
    airwing: "Ka-27 계열 헬기",
    notes:
      "Project 1144.2M 개수 뒤 최종 시험 단계. 2026-05-31 세브마시 출항 → 2026-06-25 위성으로 세베로모르스크 외해 확인 → 2026-07-21 인수 시험 위해 세베로드빈스크 복귀(이후 보도). 해군 총사령관은 연내 북방함대 복귀를 밝혔다(2026-07-26).",
    country: "RU",
    className: "Project 1144.2M 핵추진 미사일순양함",
    classNameEn: "Project 1144.2M nuclear-powered missile cruiser",
    classKind: "cruiser-flagship",
    silhouette: "ru-kirov-side",
    nameKo: "아드미랄 나히모프",
    statusLabelKo: "개수 후 시운전·최종 시험·인수 시험",
    statusLabelEn: "Post-overhaul final trials / acceptance trials",
    asOf: "2026-07-26",
    evidenceUrl: "https://tass.com/defense/2165487",
    locationEn: "Severomorsk, Northern Fleet home port (home-port reference)",
    displacementTons: 28000,
    displacementKo: "약 2.8만 t (만재)",
    displacementEn: "~28,000 t full load",
  }),
  seed({
    id: "ru-099",
    name: "Pyotr Velikiy",
    hull: "099",
    lat: 69.076,
    lng: 33.43,
    status: "maintenance",
    location: "세베로모르스크(북방함대 모항 기준) · 계류",
    airwing: "Ka-27 계열 헬기",
    notes:
      "2022년 가을부터 세베로모르스크 계류. 2026-10-30 러시아 특별위원회가 개수·현대화를 비실용적이라고 예비 결론. 최종 퇴역 결정은 발표되지 않았다.",
    country: "RU",
    className: "Project 1144.2 핵추진 미사일순양함",
    classNameEn: "Project 1144.2 nuclear-powered missile cruiser",
    classKind: "cruiser-flagship",
    silhouette: "ru-kirov-side",
    nameKo: "표트르 벨리키",
    statusLabelKo: "계류 · 개수 취소 권고(최종 결정 대기)",
    statusLabelEn: "Laid up · modernization rejected (final decision pending)",
    asOf: "2026-10-30",
    evidenceUrl:
      "https://meduza.io/en/news/2026/10/30/russia-s-most-powerful-warship-the-nuclear-powered-battlecruiser-pyotr-veliky-deemed-too-worn-out-to-repair",
    locationEn: "Severomorsk, Northern Fleet home port (home-port reference)",
    displacementTons: 28000,
    displacementKo: "약 2.8만 t (만재)",
    displacementEn: "~28,000 t full load",
  }),

  /* ── 영국 왕립해군 — 다크 스틸 블루 #1d3f5e · 쌍아일랜드 ─────────── */
  seed({
    id: "gb-r08",
    name: "HMS Queen Elizabeth",
    hull: "R08",
    lat: 50.8,
    lng: -1.103,
    status: "home",
    location: "포츠머스 해군기지(모항 기준)",
    airwing: "F-35B (합동)",
    notes:
      "2026-12-11 가을 훈련을 마치고 포츠머스 귀항. 2027-04 NATO 연합대응군(ARF) 해상 사령함으로 배치 예정.",
    country: "GB",
    className: "퀸 엘리자베스급 정규 항모 (STOVL·쌍아일랜드)",
    classNameEn: "Queen Elizabeth-class fleet carrier (STOVL · twin island)",
    classKind: "carrier",
    silhouette: "gb-twin-island",
    nameKo: "퀸 엘리자베스함",
    statusLabelKo: "현역 · 모항(2026-12-11 귀항)",
    statusLabelEn: "In service · in port (returned 2026-12-11)",
    asOf: "2026-12-11",
    evidenceUrl: "https://www.royalnavy.mod.uk/news/2026/december/10/20261210-qe-home",
    locationEn: "Portsmouth Naval Base (home-port reference)",
    displacementTons: 65000,
    displacementKo: "약 6.5만 t 공표 · 8.1만 t 추정",
    displacementEn: "65,000 t (RN) · ~80,600 t est.",
  }),
  seed({
    id: "gb-r09",
    name: "HMS Prince of Wales",
    hull: "R09",
    lat: 50.786,
    lng: -1.08,
    status: "home",
    location: "포츠머스 해군기지(모항 기준)",
    airwing: "F-35B (합동)",
    notes:
      "2026-11-16 6개월 NATO Op Firecrest(북극·북대서양) 배치를 마치고 포츠머스 귀항.",
    country: "GB",
    className: "퀸 엘리자베스급 정규 항모 (STOVL·쌍아일랜드)",
    classNameEn: "Queen Elizabeth-class fleet carrier (STOVL · twin island)",
    classKind: "carrier",
    silhouette: "gb-twin-island",
    nameKo: "프린스 오브 웨일스함",
    statusLabelKo: "현역 · 모항(2026-11-16 귀항)",
    statusLabelEn: "In service · in port (returned 2026-11-16)",
    asOf: "2026-11-16",
    evidenceUrl: "https://www.forcesnews.com/services/navy/one-one-out",
    locationEn: "Portsmouth Naval Base (home-port reference)",
    displacementTons: 65000,
    displacementKo: "약 6.5만 t 공표 · 8.1만 t 추정",
    displacementEn: "65,000 t (RN) · ~80,600 t est.",
  }),

  /* ── 프랑스 해군 — 다크 플럼 #4a2559 ──────────────────────────── */
  seed({
    id: "fr-r91",
    name: "Charles de Gaulle",
    hull: "R91",
    lat: 43.108,
    lng: 5.93,
    status: "home",
    location: "톨롱 해군기지(모항 기준)",
    airwing: "Rafale M",
    notes:
      "2026-07-11 La Fayette 26(166일)를 마치고 톨롱 귀항. 2026-08-31~11월 연간 정비(AT26). 2026-11-23 시험 항해 출항, 2026-12-09 정비 완료·새 운용 주기 시작(2027년 1분기 마지막 배치 예정).",
    country: "FR",
    className: "샤를 드 골급 정규 항모 (CATOBAR·핵추진)",
    classNameEn: "Charles de Gaulle-class fleet carrier (CATOBAR · nuclear)",
    classKind: "carrier",
    silhouette: "fr-angled",
    nameKo: "샤를 드 골",
    statusLabelKo: "현역 · 연간 정비(AT26) 완료 · 톨롱",
    statusLabelEn: "In service · annual refit (AT26) completed · Toulon",
    asOf: "2026-12-09",
    evidenceUrl:
      "https://fr.linkedin.com/posts/naval-group_le-porte-avions-charles-de-gaulle-vient-dachever-activity-7536475330686074880-dVHS",
    locationEn: "Toulon naval base (home-port reference)",
    displacementTons: 42500,
    displacementKo: "약 4.25만 t (만재)",
    displacementEn: "~42,500 t full load",
  }),

  /* ── 인도 해군 — 다크 엄버 #5c3b1e · 스키점프 ─────────────────── */
  seed({
    id: "in-r11",
    name: "INS Vikrant",
    hull: "R11",
    lat: 14.77,
    lng: 74.122,
    status: "home",
    location: "카르와르 INS 카담바(모항 기준)",
    airwing: "MiG-29K",
    notes:
      "2026-09 카르와르 인근 아라비아해에서 시험 항해(위성 영상 보도). 2026-10-29 프랑스 Rafale M이 비크란트에서 첫 착함·발함(인도 해군). 2026-12-03 해군 동부사령부: 비샤카파트남 전용 기지는 승인 대기, 2032년 목표.",
    country: "IN",
    className: "비크란트급 정규 항모 (STOBAR·스키점프)",
    classNameEn: "Vikrant-class fleet carrier (STOBAR ski-jump)",
    classKind: "carrier",
    silhouette: "in-ski-jump",
    nameKo: "비크란트함",
    statusLabelKo: "현역 · 모항 기준(카르와르)",
    statusLabelEn: "In service · home-port reference (Karwar)",
    asOf: "2026-12-03",
    evidenceUrl:
      "https://www.thehindu.com/news/national/ins-dega-in-visakhapatnam-to-be-home-for-rafale-marine-fighter-jets/article71773081.ece",
    locationEn: "INS Kadamba, Karwar (home-port reference)",
    displacementTons: 45000,
    displacementKo: "약 4.5만 t (만재)",
    displacementEn: "~45,000 t full load",
  }),
  seed({
    id: "in-r33",
    name: "INS Vikramaditya",
    hull: "R33",
    lat: 14.752,
    lng: 74.135,
    status: "home",
    location: "카르와르 INS 카담바(모항 기준)",
    airwing: "MiG-29K",
    notes:
      "2026-12-03 비샤카파트남 입항(12-04 해군의 날 행사, 기상 악화로 행사 함상 개최 변경). 카르와르 INS 카담바가 모항.",
    country: "IN",
    className: "키예프급 개조 항모 (STOBAR·스키점프)",
    classNameEn: "Kiev-class converted carrier (STOBAR ski-jump)",
    classKind: "carrier",
    silhouette: "in-ski-jump",
    nameKo: "비크라마디티야함",
    statusLabelKo: "현역 · 2026-12-03 비샤카파트남 입항",
    statusLabelEn: "In service · Visakhapatnam visit 2026-12-03",
    asOf: "2026-12-03",
    evidenceUrl:
      "https://www.thehindu.com/news/cities/Visakhapatnam/enc-chief-pitches-for-third-aircraft-carrier-to-ensure-round-the-clock-readiness-on-both-coasts/article71773100.ece",
    locationEn: "INS Kadamba, Karwar (home-port reference)",
    displacementTons: 45000,
    displacementKo: "약 4.5만 t (만재)",
    displacementEn: "~45,000 t full load",
  }),

  /* ── 일본 해상자위대 — 다크 모스 #284038 · 직선 경항모 덱 ────────── */
  seed({
    id: "jp-ddh-183",
    name: "JS Izumo",
    hull: "DDH-183",
    lat: 35.295,
    lng: 139.665,
    status: "maintenance",
    location: "요코스카 기지(모항 기준) · 요코하마 JMU 이소고",
    airwing: "F-35B 경항모 개수(헬기 위주)",
    notes:
      "2024-11-01 요코하마 JMU 이소고 입거, F-35B 대응 2단계 개수 중. 2026-12-11 촬영에서 사각형 선수 갑판 확인. 완료 목표 2027 회계연도(2028-03).",
    country: "JP",
    className: "이즈모급 경항모 (DDH/CVM · F-35B)",
    classNameEn: "Izumo-class light carrier (DDH/CVM · F-35B)",
    classKind: "light-carrier",
    silhouette: "jp-flat-top",
    nameKo: "이즈모함",
    statusLabelKo: "2단계 개수 중(이소고) · 2028-03 완료 목표",
    statusLabelEn: "Second-stage conversion (Isogo) · completion targeted Mar 2028",
    asOf: "2026-12-14",
    evidenceUrl:
      "https://www.navalnews.com/naval-news/2026/12/japan-js-izumo-redesigned-bow-f35b-operations/",
    locationEn: "Yokosuka base (home-port reference)",
    displacementTons: 27000,
    displacementKo: "약 2.7만 t (만재)",
    displacementEn: "~27,000 t full load",
  }),
  seed({
    id: "jp-ddh-184",
    name: "JS Kaga",
    hull: "DDH-184",
    lat: 34.238,
    lng: 132.555,
    status: "maintenance",
    location: "구레 기지(모항 기준) · JMU 구레 4번 독",
    airwing: "F-35B 경항모 개수(헬기 위주)",
    notes:
      "2024-03 1단계(사각형 선수) 완료. 2026-10-05 JMU 구레 계류 → 2026-11-02 4번 독 입거, 2단계(내부 구획 등) 개수. 완료 목표 2028 회계연도(2029-03).",
    country: "JP",
    className: "이즈모급 경항모 (DDH/CVM · F-35B)",
    classNameEn: "Izumo-class light carrier (DDH/CVM · F-35B)",
    classKind: "light-carrier",
    silhouette: "jp-flat-top",
    nameKo: "가가함",
    statusLabelKo: "2단계 개수 · 구레 4번 독(2026-11-02 입거) · 2029-03 완료 목표",
    statusLabelEn: "Second-stage conversion · Kure Dock 4 (entered 2026-11-02) · targeted Mar 2029",
    asOf: "2026-11-21",
    evidenceUrl: "https://www.akinokuni.jp/gun/jsdf/kaga-ddh184-202611",
    locationEn: "Kure base (home-port reference)",
    displacementTons: 27000,
    displacementKo: "약 2.7만 t (만재)",
    displacementEn: "~27,000 t full load",
  }),
];

/**
 * 기함 마커에서 뺀 러시아 함정 — 사실만 남긴다.
 * 쿠즈네초프는 2017년부터 수리 중이고 2025-07 개수 중단이 공식 확인됐다.
 * 그래서 지도에는 찍지 않고, 키로프급 `080`·`099`만 러시아 기함 마커로 둔다.
 */
export const FOREIGN_CARRIER_EXCLUDED_FLAGSHIPS = [
  {
    id: "ru-kuznetsov",
    name: "Admiral Kuznetsov",
    hull: "063",
    location: "무르만스크 35호 선박수리조선소(계류)",
    statusLabelKo: "장기 수리·도크 대기(개수 중단, 매각·해체 검토)",
    statusLabelEn: "Long-term repair suspended · laid up at Murmansk",
    asOf: "2026-07-21",
    evidenceUrl:
      "https://www.zona-militar.com/en/2026/07/21/with-no-news-on-its-modernization-the-russian-navy-has-yet-to-decide-the-fate-of-its-only-aircraft-carrier/",
  },
] as const;

/** 미 해군 외 함정인지 — `foreign` 메타가 있으면 참. */
export function isForeignCarrier(carrier: UsCarrier): carrier is ForeignCarrier {
  return Boolean((carrier as ForeignCarrier).foreign);
}

/** US 함정 토글과 같은 규칙 — `showAll`이 아니면 작전중(`deployed`)만. */
export function filterVisibleForeignCarriers(
  carriers: readonly ForeignCarrier[],
  showAll: boolean,
): ForeignCarrier[] {
  return showAll ? [...carriers] : carriers.filter((carrier) => carrier.status === "deployed");
}

/** 국가별 시드 묶음 — 테스트·패널용. */
export const FOREIGN_CARRIER_SEED_IDS = FOREIGN_CARRIERS_SEED.map((carrier) => carrier.id);
