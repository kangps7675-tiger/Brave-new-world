/**
 * 5대양 군사 해양활동 — 국가별 분리 레이어의 분류·집계 로직.
 *
 * ── 무엇을 담고, 무엇을 담지 않는가 ───────────────────────────────
 * 다섯 갈래를 합친다.
 *   1) NGA/JHOD 전 세계 항행경보(NAVAREA) 중 **군사성 경보만**
 *      — 실사격, 미사일·로켓 시험, 해군·군사 훈련, 잠수함 작전, 군사성이
 *        분명한 위험작전. 빙산·부표·등대·케이블·준설·우주발사체 같은
 *        일반 항해 경보는 **버린다**. 버린 수와 이유는 집계에 남긴다.
 *   2) 미 해군 항모 전단(USNI Fleet Tracker 스냅샷) → 미국(US).
 *   3) 해군 동향 보도(USNI 주간 함선 이동기·JSO 등 승인된 관측) → 함대별.
 *   4) 해상군사 보도(RSS) — 항모·구축함·잠수함·함대 기동, 해군 훈련, 해경 충돌.
 *   5) 군사훈련 기록·정부·군 공식 발표 중 해상 활동.
 *
 * 실시간 군함 AIS는 공개되지 않는다. 그래서 이 레이어의 좌표는
 * **경보 구역의 중심점, 보도에 적힌 해역의 대략 중심, 보도에 적힌 대략 지점**이고
 * 배의 실제 항적이 아니다. `precision` 필드가 그 차이를 들고 다니고 화면이 그대로 적는다.
 *
 * ── 국가 귀속: 지어내지 않는다 ────────────────────────────────────
 * 항행경보 본문에는 "이 경보를 낸 나라"가 보통 없다. 그래서 두 단계로 나눈다.
 *   · 해군·함정·해안경비대 같은 **주체가 적혀 있으면** 그 나라 (`named-actor`).
 *   · 주체 없이 국가·지명만 적혀 있으면 (`stated-country`) 그 나라를 쓰되,
 *     화면에 "훈련 주체는 명시 없음"이라고 밝힌다.
 * 해역 이름만 있고 나라가 없는 경보는 계속 `UNKNOWN`(국가 미상)으로 두고
 * 관할 구역(NAVAREA 리전·해역명)만 적는다.
 * 보도·훈련·공식 발표는 어느 나라 군인지 문장에 없으면 싣지 않는다.
 */

import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import type { NavalSourceTier } from "@/data/navalSourceTiers";
import { validateNavalEvidence } from "./navalEvidenceValidator";
import {
  classifyNavalReport,
  detectReportCountry,
  detectStatedCountry,
  locateNavalArea,
} from "./navalReports";

/**
 * 해상군사활동 주체로 확인되는 나라들 — ISO 3166-1 alpha-2 + 기구 코드.
 *
 * 2026-12-12 확장: OTHER 한 칸에 몰아넣던 나라들을 개별 코드로 나눴다.
 * 항행경보의 국가 표기·보도의 함정 주체·훈련 수행자에서 실제로 잡히는 나라만 넣는다.
 * 목록 밖의 나라는 여전히 OTHER, 주체를 모르면 UNKNOWN.
 */
export const NAVAL_COUNTRY_CODES = [
  // — 한반도·주변
  "US", "CN", "RU", "KR", "KP", "JP", "TW",
  // — 유럽·NATO
  "NATO", "GB", "FR", "DE", "IT", "ES", "PT", "NL", "BE", "NO", "SE", "DK", "FI", "PL",
  "LT", "LV", "EE", "RO", "BG", "GR", "TR", "UA",
  // — 중동·북아프리카
  "IL", "IR", "SA", "AE", "QA", "OM", "KW", "YE", "EG",
  // — 인도·아시아·오세아니아
  "IN", "PK", "BD", "MY", "SG", "TH", "ID", "VN", "PH", "AU", "NZ",
  // — 아메리카·아프리카
  "CA", "MX", "BR", "AR", "CL", "PE", "VE", "ZA", "NG",
  "OTHER", "UNKNOWN",
] as const;

export type NavalCountryCode = (typeof NAVAL_COUNTRY_CODES)[number];

export type NavalOceanId = "pacific" | "atlantic" | "indian" | "arctic" | "southern" | "unknown";

export type NavalSourceType =
  | "nga-warning"
  | "usni-carrier"
  /** 미 해군 외 주요국 항모·키로프급 기함 — 공개 발표·모항 기준(실시간 아님) */
  | "foreign-carrier"
  | "navy-report"
  /** 언론 보도(RSS) — 함정·함대 기동, 해군 훈련, 해경 충돌 */
  | "naval-news"
  /** 군사훈련 기록 — 수행자가 확인된 해상 훈련 */
  | "military-exercise"
  /** 정부·군 공식 발표 */
  | "official-doc";

export type NavalActivityKind =
  | "live-firing"
  | "missile-test"
  | "naval-exercise"
  | "military-exercise"
  | "submarine-ops"
  | "hazardous-operations"
  | "carrier-deployment"
  | "fleet-movement"
  /** 해상 대치·충돌·나포 — 해경 물대포, 봉쇄, 함정 피격 */
  | "maritime-standoff";

/** 버린 경보의 이유 — 화면에 "몇 건을 왜 뺐는지"만 적고 본문은 싣지 않는다 */
export type NavalWarningExclusion =
  | "not-military"
  | "space-launch"
  | "civil-works"
  | "ice-or-navigation-aid";

/** 좌표의 성격 — 배의 실제 위치가 아님을 값 자체가 들고 다닌다 */
export type NavalPrecision = "warning-area" | "approx" | "reported-area" | "unlocated";

/**
 * 국가를 붙인 근거.
 *  · named-actor     : 원문에 해군·함정·해안경비대 같은 주체가 적혀 있다
 *  · stated-country  : 원문에 국가·지명만 적혀 있다 (훈련 주체는 명시 없음)
 * 보도·훈련·공식 발표는 출처 자체가 주체를 말하므로 비워 둔다.
 */
export type NavalAttribution = "named-actor" | "stated-country";

export type NavalActivityItem = {
  id: string;
  sourceType: NavalSourceType;
  country: NavalCountryCode;
  ocean: NavalOceanId;
  kind: NavalActivityKind;
  /** 경보 구역 중심·보도상 대략 위치. 없으면 null (지도에 올리지 않는다) */
  lat: number | null;
  lng: number | null;
  precision: NavalPrecision;
  titleKo: string;
  titleEn: string;
  /** 원문에서 확인된 근거 문장 (없으면 null) */
  evidenceQuote: string | null;
  /** 근거 문장의 한국어 번역 — 원문(evidenceQuote)은 그대로 두고 화면이 번역을 따로 보여 준다 */
  quoteKo?: string | null;
  /** 근거 문장의 영어 번역 */
  quoteEn?: string | null;
  /** 항행경보 원문(영어 그대로). 보도 항목은 요약을 쓴다 */
  originalText: string | null;
  /** 국가를 못 붙였을 때만 채운다 — "NAVAREA IV · WESTERN NORTH ATLANTIC" */
  jurisdictionKo: string | null;
  jurisdictionEn: string | null;
  /** 국가를 붙인 근거 — 없으면 화면에 근거 줄을 띄우지 않는다 */
  attribution?: NavalAttribution | null;
  observedAt: string | null;
  sourceNameKo: string;
  sourceNameEn: string;
  sourceUrl: string | null;
  /** 항모 항목 전용 — 출처 등급(1차 공식/검증 매체/위성 OSINT/미검증) */
  sourceTier?: NavalSourceTier;
  /** 항모 항목 전용 — URL·asOf·좌표 3요소를 모두 갖췄는지 */
  evidenceValid?: boolean;
  /** 항모 항목 전용 — asOf 기준 경과 일수(파싱 불가·미래면 null) */
  ageDays?: number | null;
  /** 항모 항목 전용 — ageDays > 30 */
  isStale?: boolean;
};

export type NavalWarningInput = {
  id: string;
  region: string;
  source: string;
  date: string;
  areaHint: string | null;
  description: string;
  lat: number | null;
  lng: number | null;
};

export type NavalCarrierInput = {
  id: string;
  name: string;
  hull: string;
  lat: number;
  lng: number;
  status: string;
  location: string;
  asOf?: string | null;
  evidenceUrl?: string | null;
  /** 미 해군 외 함정이면 ISO 코드(CN·RU·GB·FR·IN·JP). 없으면 기존 USNI 미 항모 */
  country?: NavalCountryCode;
  statusLabelKo?: string | null;
  statusLabelEn?: string | null;
  sourceNameKo?: string | null;
  sourceNameEn?: string | null;
};

/**
 * 보도·훈련·공식 발표에서 온 후보 한 건.
 * 본문(제목+요약)으로 활동 여부·국가를 판정하므로, 판정에 실패하면 싣지 않는다.
 */
export type NavalDigestInput = {
  id: string;
  sourceType: Extract<NavalSourceType, "naval-news" | "military-exercise" | "official-doc">;
  title: string;
  summary?: string | null;
  publisher?: string | null;
  url?: string | null;
  publishedAt: string | null;
  /** 자료가 이미 준 좌표 (훈련 구역 등) — 없으면 본문의 해역 이름으로 대략 중심을 잡는다 */
  lat?: number | null;
  lng?: number | null;
  /** 본문에서 국가를 못 찾았을 때만 쓰는 힌트 (훈련 수행자) */
  countryHint?: NavalCountryCode | null;
  /** "대만 주변 해역"처럼 함정 이름 없이 해역만 적은 공식 발표를 받아들일지 */
  allowSeaOnly?: boolean;
};

export type NavalReportInput = {
  id: string;
  navyCode: string | null;
  navyLabel: string | null;
  vesselName: string | null;
  hullNumber: string | null;
  title: string;
  summary: string | null;
  lat: number | null;
  lng: number | null;
  observedAt: string | null;
  source: string;
  sourceUrl: string;
};

export type NavalActivityCounts = {
  byOcean: Record<NavalOceanId, number>;
  byCountry: Record<NavalCountryCode, number>;
  total: number;
};

export type NavalWarningScan = {
  scanned: number;
  military: number;
  excluded: Record<NavalWarningExclusion, number>;
  /** 국가를 본문에서 확인한 경보 수 — 나머지는 국가 미상 */
  attributed: number;
  /** 그중 해군·부대 이름까지 적힌 수 (나머지는 원문 표기 국가 기준) */
  namedActor: number;
  /** 원문에 국가·지명만 적혀 국가를 붙인 수 */
  statedCountry: number;
};

export type NavalActivityResult = {
  items: NavalActivityItem[];
  counts: NavalActivityCounts;
  warningScan: NavalWarningScan;
  /** 각 출처가 실제로 응답했는지 — "없음"과 "못 받음"을 가른다 */
  sources: {
    warnings: boolean;
    carriers: boolean;
    reports: boolean;
    news: boolean;
    exercises: boolean;
    officialDocs: boolean;
    /** GDELT — 보도 좌표 보강에만 쓴다 */
    gdelt: boolean;
  };
  /** 자료가 실제로 언제 것인지 (수집 시각과 다르다) */
  dataAsOf: string | null;
};

/**
 * 칩·목록의 기본 순서. 화면은 활동량 순으로 다시 정렬하므로 이 순서는
 * "건수가 같을 때"의 순서다 — 미국·중국·러시아처럼 먼저 볼 나라를 앞에 둔다.
 */
export const NAVAL_COUNTRY_ORDER: readonly NavalCountryCode[] = NAVAL_COUNTRY_CODES;

export const NAVAL_OCEAN_ORDER: readonly NavalOceanId[] = [
  "pacific",
  "atlantic",
  "indian",
  "arctic",
  "southern",
  "unknown",
] as const;

type LabelPair = { ko: string; en: string };

const COUNTRY_LABEL_OVERRIDES: Partial<Record<NavalCountryCode, LabelPair>> = {
  NATO: { ko: "NATO", en: "NATO" },
  OTHER: { ko: "기타 국가", en: "Other" },
  UNKNOWN: { ko: "국가 미상", en: "Unknown" },
};

/** 국가 이름 — ISO 코드는 Intl 지역 이름을 그대로 쓴다(브라우저·서버 모두 지원) */
export const NAVAL_COUNTRY_LABELS: Record<NavalCountryCode, LabelPair> = Object.fromEntries(
  NAVAL_COUNTRY_CODES.map((code) => [
    code,
    COUNTRY_LABEL_OVERRIDES[code] ?? {
      ko: issuerNameKo(code.toLowerCase()),
      en: issuerNameEn(code.toLowerCase()),
    },
  ]),
) as Record<NavalCountryCode, LabelPair>;

/**
 * 국가 색 — 양피지(#F5EFE4) 위에서 읽히는 잉크 계열.
 * 기존 함선 이동기 색(금·빨강·주황)과 같은 뜻을 유지하되, 종이 위 대비를 위해
 * 채도를 낮춘 값을 쓴다.
 */
/** 양피지(#F5EFE4) 위에서 읽히는 잉크 계열 — 국가마다 고정 색 */
const NAVAL_COUNTRY_COLOR_OVERRIDES: Partial<Record<NavalCountryCode, string>> = {
  US: "#22346b",
  CN: "#a4161a",
  RU: "#8a4b08",
  KR: "#1f6f43",
  KP: "#6b2131",
  JP: "#5b3fa8",
  NATO: "#14606b",
  IN: "#7a5c00",
  TW: "#7a2f5e",
  GB: "#284b7a",
  FR: "#3b4a8c",
  IR: "#7f3b12",
  IL: "#2f5a72",
  OTHER: "#4b4b4b",
  UNKNOWN: "#8a8378",
};

/** 나머지 나라는 코드 해시로 팔레트에서 고른다 — 같은 나라는 항상 같은 색 */
const NAVAL_COLOR_PALETTE = [
  "#5b3f2e", "#2f5f4a", "#6b4a12", "#3f3a75", "#7a4b3a", "#2c6660", "#6b2f2f", "#4a5b1f",
  "#553a6b", "#1f5a78", "#7a5230", "#3f5c2a", "#6b3a52", "#2f4f6b", "#805a2a", "#4a3f2f",
] as const;

function colorForCountry(code: NavalCountryCode): string {
  const fixed = NAVAL_COUNTRY_COLOR_OVERRIDES[code];
  if (fixed) return fixed;
  let hash = 0x811c9dc5;
  for (let i = 0; i < code.length; i += 1) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return NAVAL_COLOR_PALETTE[(hash >>> 0) % NAVAL_COLOR_PALETTE.length]!;
}

export const NAVAL_COUNTRY_COLORS: Record<NavalCountryCode, string> = Object.fromEntries(
  NAVAL_COUNTRY_CODES.map((code) => [code, colorForCountry(code)]),
) as Record<NavalCountryCode, string>;

export const NAVAL_OCEAN_LABELS: Record<NavalOceanId, LabelPair> = {
  pacific: { ko: "태평양", en: "Pacific" },
  atlantic: { ko: "대서양", en: "Atlantic" },
  indian: { ko: "인도양", en: "Indian Ocean" },
  arctic: { ko: "북극해", en: "Arctic" },
  southern: { ko: "남극해", en: "Southern Ocean" },
  unknown: { ko: "미분류", en: "Unclassified" },
};

export const NAVAL_KIND_LABELS: Record<NavalActivityKind, LabelPair> = {
  "live-firing": { ko: "실사격·포술", en: "Live firing / gunnery" },
  "missile-test": { ko: "미사일·로켓 시험", en: "Missile / rocket" },
  "naval-exercise": { ko: "해군 훈련", en: "Naval exercise" },
  "military-exercise": { ko: "군사 훈련", en: "Military exercise" },
  "submarine-ops": { ko: "잠수함 작전", en: "Submarine operations" },
  "hazardous-operations": { ko: "위험작전 경보(훈련·시험 구역)", en: "Hazardous operations (range)" },
  "carrier-deployment": { ko: "항모 전개", en: "Carrier deployment" },
  "fleet-movement": { ko: "함대 기동", en: "Fleet movement" },
  "maritime-standoff": { ko: "해상 대치·충돌", en: "Maritime standoff" },
};

export const NAVAL_SOURCE_LABELS: Record<
  NavalSourceType,
  LabelPair & { short: LabelPair }
> = {
  "nga-warning": {
    ko: "NGA 실사격·훈련 항행경보",
    en: "NGA firing / exercise warning",
    short: { ko: "항행경보", en: "Warning" },
  },
  "usni-carrier": {
    ko: "USNI 항모 추적",
    en: "USNI carrier tracking",
    short: { ko: "항모 추적", en: "Carrier" },
  },
  "foreign-carrier": {
    ko: "주요국 항모·기함 (모항 기준)",
    en: "Foreign carrier / flagship (home-port ref.)",
    short: { ko: "항모·기함", en: "Carrier" },
  },
  "navy-report": {
    ko: "해군 동향 보도",
    en: "Navy movement report",
    short: { ko: "동향 보도", en: "Report" },
  },
  "naval-news": {
    ko: "해상군사 보도",
    en: "Naval news report",
    short: { ko: "보도", en: "News" },
  },
  "military-exercise": {
    ko: "군사훈련 기록",
    en: "Military exercise record",
    short: { ko: "훈련", en: "Exercise" },
  },
  "official-doc": {
    ko: "공식 발표",
    en: "Official release",
    short: { ko: "공식", en: "Official" },
  },
};

/** 화면 맨 아래 한 줄 — 무엇을 근거로 했고 무엇이 아닌지 */
export function navalActivityNote(lang: "ko" | "en"): string {
  return lang === "en"
    ? "Live warship AIS is not public. Only what official navigational warnings (NGA/JHOD), USNI carrier tracking, navy reports, military exercises and official releases state — positions are warning areas, named sea areas or approximate, not ship tracks."
    : "실시간 군함 AIS 위치는 비공개입니다. 공식 항행경보(NGA·JHOD)·USNI 항모 추적·해상군사 보도·군사훈련·공식 발표에 적힌 것만 담았고, 위치는 경보 구역이나 보도에 적힌 해역, 대략 지점입니다.";
}

export function navalCountryLabel(code: NavalCountryCode, lang: "ko" | "en"): string {
  return lang === "en" ? NAVAL_COUNTRY_LABELS[code].en : NAVAL_COUNTRY_LABELS[code].ko;
}

export function navalOceanLabel(ocean: NavalOceanId, lang: "ko" | "en"): string {
  return lang === "en" ? NAVAL_OCEAN_LABELS[ocean].en : NAVAL_OCEAN_LABELS[ocean].ko;
}

export function navalKindLabel(kind: NavalActivityKind, lang: "ko" | "en"): string {
  return lang === "en" ? NAVAL_KIND_LABELS[kind].en : NAVAL_KIND_LABELS[kind].ko;
}

export function navalSourceLabel(source: NavalSourceType, lang: "ko" | "en"): string {
  return lang === "en" ? NAVAL_SOURCE_LABELS[source].en : NAVAL_SOURCE_LABELS[source].ko;
}

/* ────────────────────────────────────────────────────────────────
 * 1. 5대양 분류 — 좌표만 보고 나눈다.
 *
 * 경계는 IHO 해양 경계를 단순화한 **직선 규칙**이다. 해양 경계는 원래
 * 해저 지형·섬을 따라 굽어 있지만, 경보 좌표는 구역 중심점이라 소수점
 * 정밀도가 의미 없다. 대신 규칙을 문서화해 두고 테스트로 고정한다.
 *
 *   남극해  : 위도 -60 이남
 *   북극해  : 위도 66.5 이상
 *   인도양  : 경도 20~100, 위도 30.5 미만 (아라비아해·벵골만·홍해·페르시아만·아굴라스)
 *             또는 경도 100~147, 위도 -10 이남 (오스트레일리아 서·남쪽)
 *   태평양  : 경도 147 이상 / 경도 100 이상이면서 적도 이북 (남중국해·동중국해·필리핀해)
 *             / 경도 -70 이하 (아메리카 서쪽)
 *   대서양  : 나머지 (지중해·흑해·발트해·북해·카리브해 포함)
 *   좌표 없음: unknown
 * ──────────────────────────────────────────────────────────────── */
export function classifyOcean(lat: number | null, lng: number | null): NavalOceanId {
  if (
    lat == null ||
    lng == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90
  ) {
    return "unknown";
  }
  // 경도는 -180~180으로 정규화 (0~360 표기를 받아도)
  let lon = lng;
  while (lon > 180) lon -= 360;
  while (lon < -180) lon += 360;

  if (lat < -60) return "southern";
  if (lat >= 66.5) return "arctic";

  if (lon >= 20 && lon < 100 && lat < 30.5) return "indian";
  if (lon >= 100 && lon < 147 && lat <= -10) return "indian";

  if (lon >= 147) return "pacific";
  if (lon >= 100 && lat > 0) return "pacific";
  if (lon <= -70) return "pacific";

  return "atlantic";
}

/* ────────────────────────────────────────────────────────────────
 * 2. 항행경보 → 군사 활동 여부
 * ──────────────────────────────────────────────────────────────── */

const MISSILE_RE =
  /\bMISSILE\b|\bBALLISTIC\b|\bCRUISE\s+MISSILE\b|\bROCKET\s+LAUNCH|\bROCKET\s+FIRING/;
const FIRING_RE =
  /\bFIRING\b|\bGUNNERY\b|\bLIVE\s+FIRE\b|\bSHELLING\b|\bNAVAL\s+GUNFIRE\b|\bARTILLERY\s+FIRE/;
const NAVAL_EXERCISE_RE =
  /\bNAVAL\s+EXERCISES?\b|\bFLEET\s+EXERCISES?\b|\bNAVAL\s+DRILLS?\b|\bNAVAL\s+MANOEUVRES?\b|\bNAVAL\s+MANEUVERS?\b/;
const MILITARY_EXERCISE_RE =
  /\bMILITARY\s+EXERCISES?\b|\bJOINT\s+(?:MILITARY\s+)?EXERCISES?\b|\bWAR\s+GAMES?\b/;
const BARE_EXERCISE_RE = /\bEXERCISES?\b/;
const SUBMARINE_RE = /\bSUBMARINE\b/;
const SUBMARINE_NON_MILITARY_RE =
  /\bSUBMARINE\s+(?:VOLCANIC|VOLCANO|CABLE|PIPELINE|COMMUNICATIONS?|TUNNEL|SPRINGS?)\b|\bSUBMARINE\s+ACTIVITY\s+(?:OF\s+)?VOLCAN/i;
const MINE_RE =
  /\bMINE\s*(?:CLEARING|SWEEPING|FIELD|FIELDS|HUNTING|LAYING)|\bMINESWEEP|\bMOORED\s+MINE|\bNAVAL\s+MINES?\b|\bDRIF\w*\s+MINES?|\bMINES?\s+REPORTED\b/;
const HAZARDOUS_RE = /\bHAZARDOUS\s+OPERATIONS?\b/;
const TORPEDO_RE = /\bTORPEDO(?:ES)?\b|\bUNDERWATER\s+DEMOLITION\b/;
const CARRIER_RE = /\bAIRCRAFT\s+CARRIER\b|\bCARRIER\s+STRIKE\s+GROUP\b/;

/** 군사 경보가 아닌 것으로 확정하는 표지 — 이게 있어도 군사 키워드가 더 세면 살린다 */
const SPACE_RE =
  /\bSPACE\s+DEBRIS\b|\bSATELLITE\b|\bSPACE\s+LAUNCH|\bLAUNCH\s+VEHICLE\b|\bROCKET\s+LAB\b|\bORBITAL\b|\bRE-?ENTRY\b/;
const CIVIL_WORKS_RE =
  /\bPIPELINE\b|\bCABLE\b|\bDREDG|\bSURVEY\b|\bBUOY\b|\bLIGHTHOUSE\b|\bLIGHT\s+VESSEL\b|\bSOUNDING|\bSALVAGE\b|\bTOWING\b|\bCONSTRUCTION\b|\bPLATFORM\b|\bSCIENTIFIC\b/i;
const ICE_OR_AID_RE =
  /\bICEBERG\b|\bICE\s+(?:EDGE|BERG|FIELD)|\bNAVIGATIONAL\s+AID|\bNAVTEX\b|\bRACON\b|\bRADAR\s+BEACON\b|\bOFF\s+AIR\b|\bUNRELIABLE\b/i;
/** 민간 훈련·행사 — "EXERCISE"라는 단어만으로 군사라 하지 않는다 */
const CIVIL_EXERCISE_RE =
  /\b(?:SEARCH\s+AND\s+RESCUE|SAR|SAREX|FIRE|SAFETY|POLLUTION|OIL\s+SPILL|SPILL|EMERGENCY|SALVAGE|TOWING|SECURITY|CUSTOMS|FISHERY|FISHERIES)\s+EXERCISES?\b/i;

export type NavalWarningClassification =
  | {
      military: true;
      kind: NavalActivityKind;
      kinds: NavalActivityKind[];
      /** 국가를 본문에서 확인한 경우만 값이 있다 */
      country: NavalCountryCode;
      evidenceQuote: string | null;
    }
  | { military: false; reason: NavalWarningExclusion };

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 근거 문장 — 키워드가 들어 있는 문장을 그대로 잘라 온다 (지어내지 않는다) */
function sentenceWith(text: string, re: RegExp): string | null {
  const parts = text.split(/(?<=\.)\s+/);
  for (const part of parts) {
    if (re.test(part)) {
      const clean = part.trim();
      return clean.length > 180 ? `${clean.slice(0, 177)}…` : clean;
    }
  }
  const whole = text.trim();
  if (whole.length === 0) return null;
  return whole.length > 180 ? `${whole.slice(0, 177)}…` : whole;
}

type ActorRule = { country: NavalCountryCode; re: RegExp };

/**
 * 함정·해군 이름이 **명시된** 경우만 국가를 붙인다.
 * "USS …" "PLA NAVY" "RUSSIAN PACIFIC FLEET"처럼 주체를 가리키는 말만 본다.
 * "PERU.", "AUSTRALIA." 같은 연안국 표기는 훈련 주체가 아니므로 여기 없다.
 */
const ACTOR_RULES: readonly ActorRule[] = [
  {
    country: "KP",
    re: /\bNORTH\s+KOREAN\s+NAVY\b|\bKPA\s+NAVY\b|\bKOREAN\s+PEOPLE'?S\s+ARMY\s+NAVY\b/,
  },
  {
    country: "KR",
    re: /\bROK\s+NAVY\b|\bREPUBLIC\s+OF\s+KOREA\s+NAVY\b|\bSOUTH\s+KOREAN\s+NAVY\b/,
  },
  {
    country: "US",
    re: /\bUSS\s+[A-Z]|\bU\.S\.\s+NAVY\b|\bUS\s+NAVY\b|\bUNITED\s+STATES\s+NAVY\b|\bCARRIER\s+STRIKE\s+GROUP\b|\bUSNI\b|\bPACIFIC\s+MISSILE\s+RANGE\s+FACILITY\b|\bPMRF\b/,
  },
  {
    country: "CN",
    re: /\bPLA\s*\(?N\)?\b|\bPLAN\b|\bPLA\s+NAVY\b|\bCHINESE\s+NAVY\b|\bPEOPLE'?S\s+LIBERATION\s+ARMY\s+NAVY\b|\bCHINA\s+COAST\s+GUARD\b/,
  },
  {
    country: "RU",
    re: /\bRUSSIAN\s+NAVY\b|\bRUSSIAN\s+FEDERATION\s+NAVY\b|\bRUSSIAN\s+(?:PACIFIC|NORTHERN|BALTIC|BLACK\s+SEA)\s+FLEET\b|\bPACIFIC\s+FLEET\b|\bNORTHERN\s+FLEET\b|\bBALTIC\s+FLEET\b|\bBLACK\s+SEA\s+FLEET\b|\bRFS\s+[A-Z]/,
  },
  {
    country: "JP",
    re: /\bJMSDF\b|\bJAPAN\s+MARITIME\s+SELF-?DEFENSE\s+FORCE\b|\bJAPAN\s+SELF-?DEFENSE\s+FORCE\b|\bJS\s+[A-Z][A-Za-z]+/,
  },
  {
    country: "TW",
    re: /\bROC\s+NAVY\b|\bROCN\b|\bROCS\s+[A-Z]|\bTAIWAN(?:ESE)?\s+NAVY\b|\bREPUBLIC\s+OF\s+CHINA\s+NAVY\b|\bTAIWAN\s+COAST\s+GUARD\b|\bCOAST\s+GUARD\s+ADMINISTRATION\b/,
  },
  { country: "NATO", re: /\bNATO\b|\bSNMG\s*\d?\b|\bSTANDING\s+NATO\s+MARITIME\b/ },
  { country: "IN", re: /\bINDIAN\s+NAVY\b|\bINS\s+[A-Z][A-Za-z]+/ },
];

export function detectActorCountry(text: string): {
  country: NavalCountryCode;
  evidenceQuote: string | null;
} {
  const normalized = normalizeText(text.toUpperCase());
  for (const rule of ACTOR_RULES) {
    if (rule.re.test(normalized)) {
      return { country: rule.country, evidenceQuote: sentenceWith(normalized, rule.re) };
    }
  }
  return { country: "UNKNOWN", evidenceQuote: null };
}

/**
 * 항행경보 한 건을 군사 활동으로 볼지 정한다.
 * 판단 순서: 군사 표지 → 비군사 확정 표지와의 충돌 → 종류 결정.
 */
export function classifyNavalWarning(rawText: string): NavalWarningClassification {
  const text = normalizeText(rawText);
  // "VESSELS ARE ADVISED TO EXERCISE EXTREME CAUTION"는 경보 상투 문구다.
  // 이걸 "훈련"으로 읽으면 해상 사건 경보가 전부 군사 훈련이 된다.
  const upper = text.toUpperCase().replace(/EXERCISE\s+(?:EXTREME\s+)?CAUTION/g, " ");

  const kinds: NavalActivityKind[] = [];
  if (MISSILE_RE.test(upper)) kinds.push("missile-test");
  if (FIRING_RE.test(upper)) kinds.push("live-firing");
  if (NAVAL_EXERCISE_RE.test(upper)) kinds.push("naval-exercise");
  if (MILITARY_EXERCISE_RE.test(upper)) kinds.push("military-exercise");
  if (SUBMARINE_RE.test(upper) && !SUBMARINE_NON_MILITARY_RE.test(upper)) kinds.push("submarine-ops");
  if (MINE_RE.test(upper) || TORPEDO_RE.test(upper)) kinds.push("hazardous-operations");
  if (CARRIER_RE.test(upper)) kinds.push("naval-exercise");

  const actor = detectActorCountry(text);

  // "EXERCISE"만 있는 경보 — 민간 훈련 표지가 없고, 군사 주체가 있거나
  // 위험작전·훈련 구역을 알리는 문형일 때만 군사로 본다.
  if (kinds.length === 0 && BARE_EXERCISE_RE.test(upper) && !CIVIL_EXERCISE_RE.test(upper)) {
    if (actor.country !== "UNKNOWN" || /\bWIDE\s+BERTH\b|\bAREA\s+BOUND\b|\bIN\s+AREA\b/.test(upper)) {
      kinds.push("military-exercise");
    }
  }

  // 위험작전(HAZARDOUS OPERATIONS) — NGA가 훈련·시험 구역을 알릴 때 쓰는 표준 문형.
  // 훈련 주체와 성격을 적지 않는 경우가 많아, 화면에서도 "성격 미기재"로 적는다.
  // 우주발사체 해제·케이블·관로 같은 민간 공사는 아래에서 따로 걸러 낸다.
  if (HAZARDOUS_RE.test(upper) && kinds.length === 0) {
    kinds.push("hazardous-operations");
  }

  if (kinds.length === 0) {
    if (ICE_OR_AID_RE.test(upper)) return { military: false, reason: "ice-or-navigation-aid" };
    return { military: false, reason: "not-military" };
  }

  // 우주발사체·위성 해제는 미사일이 아니다. 다만 본문에 MISSILE/BALLISTIC이
  // 직접 적혀 있으면 시험 발사로 남긴다.
  if (SPACE_RE.test(upper) && !/\bMISSILE\b|\bBALLISTIC\b/.test(upper)) {
    return { military: false, reason: "space-launch" };
  }
  // 케이블·관로·준설만 있는 경보는 군사 표지가 붙었더라도 공사다.
  if (CIVIL_WORKS_RE.test(upper) && kinds.every((k) => k === "hazardous-operations")) {
    return { military: false, reason: "civil-works" };
  }

  // 종류 우선순위 — 여러 표지가 섞이면 더 구체적인 것을 대표로 삼는다.
  const order: NavalActivityKind[] = [
    "missile-test",
    "live-firing",
    "submarine-ops",
    "naval-exercise",
    "military-exercise",
    "hazardous-operations",
  ];
  const kind = order.find((k) => kinds.includes(k))!;

  return {
    military: true,
    kind,
    kinds,
    country: actor.country,
    evidenceQuote: actor.evidenceQuote ?? sentenceWith(upper, kindEvidenceRe(kind)),
  };
}

function kindEvidenceRe(kind: NavalActivityKind): RegExp {
  switch (kind) {
    case "missile-test":
      return MISSILE_RE;
    case "live-firing":
      return FIRING_RE;
    case "naval-exercise":
      return NAVAL_EXERCISE_RE;
    case "submarine-ops":
      return SUBMARINE_RE;
    case "carrier-deployment":
    case "fleet-movement":
      return /\bFLEET\b|\bCARRIER\b/;
    default:
      return HAZARDOUS_RE;
  }
}

/** 경보 문구에서 지역명만 뽑아 "관할 구역" 표기에 쓴다 */
function jurisdictionOf(
  region: string,
  areaHint: string | null,
  statedCountryName?: string | null,
): { ko: string; en: string } {
  const area = (areaHint ?? "").replace(/\.$/, "").trim();
  const regionLabel = region ? `NAVAREA ${region}` : "NAVAREA";
  const parts = [regionLabel];
  if (area) parts.push(area);
  if (statedCountryName) {
    parts.push(
      // 원문에 적힌 이름 그대로 — 번역하지 않는다
      statedCountryName,
    );
  }
  return { ko: parts.join(" · "), en: parts.join(" · ") };
}

/* ────────────────────────────────────────────────────────────────
 * 3. 해군 동향 보도 — 기존 함선 이동기 데이터의 함대 코드를 국가로 옮긴다.
 *    (모르는 코드는 OTHER/UNKNOWN으로 두고 이름은 원문 라벨을 그대로 쓴다)
 * ──────────────────────────────────────────────────────────────── */
export function countryFromNavyCode(code: string | null | undefined): NavalCountryCode {
  const c = (code ?? "").trim().toUpperCase();
  if (!c) return "UNKNOWN";
  if (c === "USN" || c === "US" || c === "USCG") return "US";
  if (c === "PLAN" || c === "CN" || c === "CN-CG" || c === "PRC" || c === "CCG") return "CN";
  if (c === "RU" || c === "RFS" || c === "RFN") return "RU";
  if (c === "ROKN" || c === "ROK" || c === "KR") return "KR";
  if (c === "KPN" || c === "KP") return "KP";
  if (c === "JMSDF" || c === "JPN" || c === "JP") return "JP";
  if (c === "NATO" || c === "SNMG") return "NATO";
  if (c === "IN" || c === "INN") return "IN";
  if (c === "ROCN" || c === "ROC" || c === "TW" || c === "CGA") return "TW";
  return "OTHER";
}

/* ────────────────────────────────────────────────────────────────
 * 4. 조립
 * ──────────────────────────────────────────────────────────────── */

function emptyExclusions(): Record<NavalWarningExclusion, number> {
  return { "not-military": 0, "space-launch": 0, "civil-works": 0, "ice-or-navigation-aid": 0 };
}

function emptyCounts(): NavalActivityCounts {
  return {
    byOcean: { pacific: 0, atlantic: 0, indian: 0, arctic: 0, southern: 0, unknown: 0 },
    byCountry: Object.fromEntries(
      NAVAL_COUNTRY_ORDER.map((code) => [code, 0]),
    ) as Record<NavalCountryCode, number>,
    total: 0,
  };
}

function compareItems(a: NavalActivityItem, b: NavalActivityItem): number {
  const ta = a.observedAt ? Date.parse(a.observedAt) : Number.NaN;
  const tb = b.observedAt ? Date.parse(b.observedAt) : Number.NaN;
  const fa = Number.isFinite(ta) ? ta : -Infinity;
  const fb = Number.isFinite(tb) ? tb : -Infinity;
  if (fb !== fa) return fb - fa;
  const ca = NAVAL_COUNTRY_ORDER.indexOf(a.country);
  const cb = NAVAL_COUNTRY_ORDER.indexOf(b.country);
  if (ca !== cb) return ca - cb;
  return a.id.localeCompare(b.id);
}

export function buildNavalActivity(input: {
  warnings: NavalWarningInput[];
  carriers: NavalCarrierInput[];
  reports: NavalReportInput[];
  /** 해상군사 보도·군사훈련·공식 발표 후보 — 본문으로 걸러 낸다 */
  digests?: NavalDigestInput[];
  sources?: Partial<NavalActivityResult["sources"]>;
  /** 노후 판정 기준 시각 — 기본은 현재. 테스트에서 고정한다 */
  now?: Date | number;
}): NavalActivityResult {
  const nowMs = input.now instanceof Date ? input.now.getTime() : (input.now ?? Date.now());
  const items: NavalActivityItem[] = [];
  const exclusions = emptyExclusions();
  let attributed = 0;
  let namedActor = 0;
  let statedCountry = 0;
  let military = 0;

  for (const warning of input.warnings) {
    const verdict = classifyNavalWarning(warning.description);
    if (!verdict.military) {
      exclusions[verdict.reason] += 1;
      continue;
    }
    military += 1;
    // 1단계 — 해군·부대 이름이 적혀 있으면 그 나라.
    // 2단계 — 주체 없이 국가·지명만 적혀 있으면 그 나라(근거를 함께 남긴다).
    // 3단계 — 해역 이름만 있으면 국가 미상.
    const stated = verdict.country === "UNKNOWN" ? detectStatedCountry(warning.description) : null;
    const fromText: NavalCountryCode =
      verdict.country !== "UNKNOWN"
        ? verdict.country
        : (stated?.country ?? "UNKNOWN");
    const attribution: NavalAttribution | null =
      verdict.country !== "UNKNOWN"
        ? "named-actor"
        : stated?.country
          ? "stated-country"
          : null;
    if (fromText !== "UNKNOWN") {
      attributed += 1;
      if (attribution === "named-actor") namedActor += 1;
      else statedCountry += 1;
    }
    // 국가를 못 붙였을 때만 관할 구역을 적는다. 원문에 적힌 나라 이름은 남긴다.
    const jurisdiction = jurisdictionOf(
      warning.region,
      warning.areaHint,
      fromText === "UNKNOWN" ? stated?.name ?? null : null,
    );
    const lat = Number.isFinite(warning.lat) ? warning.lat : null;
    const lng = Number.isFinite(warning.lng) ? warning.lng : null;
    const observedAt = warning.date || null;
    items.push({
      id: `nga-${warning.id}`,
      sourceType: "nga-warning",
      country: fromText,
      ocean: classifyOcean(lat, lng),
      kind: verdict.kind,
      lat,
      lng,
      precision: "warning-area",
      titleKo: `${NAVAL_KIND_LABELS[verdict.kind].ko} 경보 · ${
        warning.areaHint?.replace(/\.$/, "") || `NAVAREA ${warning.region}`
      }`,
      titleEn: `${NAVAL_KIND_LABELS[verdict.kind].en} warning · ${
        warning.areaHint?.replace(/\.$/, "") || `NAVAREA ${warning.region}`
      }`,
      evidenceQuote: verdict.evidenceQuote,
      originalText: warning.description,
      jurisdictionKo: fromText === "UNKNOWN" ? jurisdiction.ko : null,
      jurisdictionEn: fromText === "UNKNOWN" ? jurisdiction.en : null,
      attribution,
      observedAt,
      sourceNameKo: `NGA/JHOD NAVAREA ${warning.region}`,
      sourceNameEn: `NGA/JHOD NAVAREA ${warning.region}`,
      sourceUrl: null,
    });
  }

  for (const carrier of input.carriers) {
    const lat = Number.isFinite(carrier.lat) ? carrier.lat : null;
    const lng = Number.isFinite(carrier.lng) ? carrier.lng : null;
    const foreign = Boolean(carrier.country && carrier.country !== "US");
    const country: NavalCountryCode = carrier.country ?? "US";
    const statusKo =
      carrier.statusLabelKo ??
      (carrier.status === "deployed" ? "배치·작전" : carrier.status === "home" ? "항구·주둔" : "정비·대기");
    const statusEn =
      carrier.statusLabelEn ??
      (carrier.status === "deployed" ? "deployed" : carrier.status === "home" ? "in port" : "maintenance");
    // 항모 항목의 출처 등급·3요소 검증·노후 경고 — 기존 필드는 그대로 두고 메타만 덧붙인다
    const sourceUrl =
      carrier.evidenceUrl ??
      (foreign ? null : "https://news.usni.org/category/fleet-tracker");
    const evidence = validateNavalEvidence(
      {
        evidenceUrl: sourceUrl,
        asOf: carrier.asOf ?? null,
        lat,
        lng,
        country,
      },
      nowMs,
    );
    items.push({
      id: `carrier-${carrier.id}`,
      sourceType: foreign ? "foreign-carrier" : "usni-carrier",
      country,
      ocean: classifyOcean(lat, lng),
      kind: "carrier-deployment",
      lat,
      lng,
      precision: "approx",
      titleKo: `${carrier.name} (${carrier.hull}) · ${statusKo}`,
      titleEn: `${carrier.name} (${carrier.hull}) · ${statusEn}`,
      evidenceQuote: carrier.location ? carrier.location : null,
      originalText: carrier.location || null,
      jurisdictionKo: null,
      jurisdictionEn: null,
      observedAt: carrier.asOf ?? null,
      sourceNameKo:
        carrier.sourceNameKo ??
        (foreign ? "주요국 해군 공개자료 · 모항 기준" : "미 해군 항모 전단 (USNI 추적)"),
      sourceNameEn:
        carrier.sourceNameEn ??
        (foreign
          ? "Foreign navy public sources · home-port reference"
          : "US carrier strike group (USNI tracking)"),
      sourceUrl,
      sourceTier: evidence.sourceTier,
      evidenceValid: evidence.evidenceValid,
      ageDays: evidence.ageDays,
      isStale: evidence.isStale,
    });
  }

  for (const report of input.reports) {
    const lat = Number.isFinite(report.lat) ? report.lat : null;
    const lng = Number.isFinite(report.lng) ? report.lng : null;
    const country = countryFromNavyCode(report.navyCode);
    const vessel =
      [report.vesselName, report.hullNumber].filter(Boolean).join(" ") || report.title;
    items.push({
      id: `report-${report.id}`,
      sourceType: "navy-report",
      country,
      ocean: classifyOcean(lat, lng),
      kind: "fleet-movement",
      lat,
      lng,
      precision: "reported-area",
      titleKo: vessel,
      titleEn: vessel,
      evidenceQuote: report.summary ?? null,
      originalText: report.summary ?? report.title,
      jurisdictionKo: country === "UNKNOWN" ? (report.navyLabel ?? null) : null,
      jurisdictionEn: country === "UNKNOWN" ? (report.navyLabel ?? null) : null,
      observedAt: report.observedAt ?? null,
      sourceNameKo: "해군 동향 보도",
      sourceNameEn: "Navy movement report",
      sourceUrl: report.sourceUrl || null,
    });
  }

  for (const digest of input.digests ?? []) {
    const text = [digest.title, digest.summary].filter(Boolean).join(" ");
    // 제목 판정을 먼저 쓴다 — 요약문에는 배경 설명이 섞여 종류가 엉뚱해지기 쉽다.
    const titleVerdict = classifyNavalReport(digest.title, { allowSeaOnly: digest.allowSeaOnly });
    const verdict = titleVerdict.naval
      ? titleVerdict
      : classifyNavalReport(text, { allowSeaOnly: digest.allowSeaOnly });
    if (!verdict.naval) continue;
    // 보도·공식 문서는 제목 자체가 활동을 말해야 싣는다. 요약문에만 활동이 있는 글은
    // 배경 설명·해설일 가능성이 커서 뺀다 (훈련 발표만 요약을 봐도 된다).
    if (
      (digest.sourceType === "naval-news" || digest.sourceType === "official-doc") &&
      !titleVerdict.naval
    ) {
      continue;
    }
    // 제목이 먼저다. 요약문은 배경 설명에 다른 나라가 섞이기 쉬워서,
    // 제목에 주체가 없을 때만 본다.
    const country =
      detectReportCountry(digest.title) ??
      detectReportCountry(text) ??
      digest.countryHint ??
      null;
    // 어느 나라 군인지 문장에 없으면 싣지 않는다 — 지어내지 않는다.
    if (!country) continue;

    const hasCoord = Number.isFinite(digest.lat) && Number.isFinite(digest.lng);
    const area = hasCoord ? null : locateNavalArea([digest.title, digest.summary]);
    const lat = hasCoord ? (digest.lat as number) : (area?.lat ?? null);
    const lng = hasCoord ? (digest.lng as number) : (area?.lng ?? null);
    // 훈련 기록은 훈련이다 — 요약문의 시나리오("탄도미사일 발사 징후 포착")를
    // 실제 미사일 시험으로 읽지 않는다.
    const kind: NavalActivityKind =
      digest.sourceType === "military-exercise" &&
      /훈련|연습|exercise|drill|maneuver|manoeuvre|war\s*games?/i.test(digest.title)
        ? "naval-exercise"
        : verdict.kind;
    const sourceType: NavalSourceType = digest.sourceType;
    const sourceName =
      digest.publisher?.trim() || NAVAL_SOURCE_LABELS[sourceType].ko;
    const title = digest.title.replace(/\s+/g, " ").trim();
    if (!title) continue;

    items.push({
      id: `${sourceType}-${digest.id}`,
      sourceType,
      country,
      ocean: classifyOcean(lat, lng),
      kind,
      lat,
      lng,
      precision: hasCoord ? "approx" : area ? "reported-area" : "unlocated",
      titleKo: title,
      titleEn: title,
      evidenceQuote: digest.summary?.trim() || null,
      originalText: digest.summary?.trim() || null,
      jurisdictionKo: null,
      jurisdictionEn: null,
      observedAt: digest.publishedAt ?? null,
      sourceNameKo: sourceName,
      sourceNameEn: sourceName,
      sourceUrl: digest.url ?? null,
    });
  }

  items.sort(compareItems);

  const counts = emptyCounts();
  for (const item of items) {
    counts.total += 1;
    counts.byOcean[item.ocean] += 1;
    counts.byCountry[item.country] += 1;
  }

  const dataAsOf =
    items
      .map((item) => item.observedAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null;

  return {
    items,
    counts,
    warningScan: {
      scanned: input.warnings.length,
      military,
      excluded: exclusions,
      attributed,
      namedActor,
      statedCountry,
    },
    sources: {
      warnings: input.sources?.warnings ?? input.warnings.length > 0,
      carriers: input.sources?.carriers ?? input.carriers.length > 0,
      reports: input.sources?.reports ?? input.reports.length > 0,
      news: input.sources?.news ?? false,
      exercises: input.sources?.exercises ?? false,
      officialDocs: input.sources?.officialDocs ?? false,
      gdelt: input.sources?.gdelt ?? false,
    },
    dataAsOf,
  };
}

export function filterNavalItems(
  items: NavalActivityItem[],
  filter: { ocean?: NavalOceanId | "all"; country?: NavalCountryCode | "all" },
): NavalActivityItem[] {
  const ocean = filter.ocean && filter.ocean !== "all" ? filter.ocean : null;
  const country = filter.country && filter.country !== "all" ? filter.country : null;
  return items.filter(
    (item) => (!ocean || item.ocean === ocean) && (!country || item.country === country),
  );
}

export function countNavalItems(items: NavalActivityItem[]): NavalActivityCounts {
  const counts = emptyCounts();
  for (const item of items) {
    counts.total += 1;
    counts.byOcean[item.ocean] += 1;
    counts.byCountry[item.country] += 1;
  }
  return counts;
}

/**
 * 활동량 순 국가 목록 — 화면 칩·섹션이 이 순서를 쓴다.
 * 건수가 같으면 기본 순서(미·중·러…)를 따르고, UNKNOWN은 항상 맨 뒤로 보낸다.
 */
export function rankNavalCountries(
  counts: NavalActivityCounts,
  limit = 20,
): NavalCountryCode[] {
  const ranked = NAVAL_COUNTRY_ORDER.filter(
    (code) => code !== "UNKNOWN" && (counts.byCountry[code] ?? 0) > 0,
  ).sort(
    (a, b) =>
      (counts.byCountry[b] ?? 0) - (counts.byCountry[a] ?? 0) ||
      NAVAL_COUNTRY_ORDER.indexOf(a) - NAVAL_COUNTRY_ORDER.indexOf(b),
  );
  // UNKNOWN은 나라가 아니다 — 순위에서 빼고 화면이 따로 붙인다.
  return limit > 0 ? ranked.slice(0, limit) : ranked;
}

/** 국가별 묶음 — 화면은 이 순서로 그린다 (많은 나라부터, 미상은 맨 뒤) */
export function groupNavalItemsByCountry(
  items: NavalActivityItem[],
): Array<{ country: NavalCountryCode; items: NavalActivityItem[] }> {
  const buckets = new Map<NavalCountryCode, NavalActivityItem[]>();
  for (const item of items) {
    const bucket = buckets.get(item.country);
    if (bucket) bucket.push(item);
    else buckets.set(item.country, [item]);
  }
  return [...buckets.entries()]
    .map(([country, list]) => ({ country, items: list }))
    .sort((a, b) => {
      if (a.country === "UNKNOWN") return 1;
      if (b.country === "UNKNOWN") return -1;
      if (b.items.length !== a.items.length) return b.items.length - a.items.length;
      return NAVAL_COUNTRY_ORDER.indexOf(a.country) - NAVAL_COUNTRY_ORDER.indexOf(b.country);
    });
}
