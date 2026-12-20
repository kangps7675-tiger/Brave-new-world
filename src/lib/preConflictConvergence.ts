/**
 * 미발화 잠재 화약고별 동시 선행 징후 레이더 (Pre-Conflict Convergence).
 *
 * 「전쟁 확률 85%」 같은 예측 점수를 만들지 않는다. 이미 앱에 들어와 있는 실제 관측 자료를
 * 화약고 10곳의 범위(bbox)에 맞춰 걸러, 6개 선행 징후 축 가운데 몇 개가 동시에 켜졌는지만 센다.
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
 * 미발화 잠재 화약고 10곳.
 * 상황실 「잠재 화약고」 7곳(몰도바·서발칸·LAC·남중국해·북극·베네수엘라·사헬)에
 * 대만해협·한반도/서해 NLL·발트해를 더했다.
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

export function exerciseMatches(fp: PreConflictFlashpoint, ex: MilitaryExercise): boolean {
  if (ex.lat !== null && ex.lng !== null && pointInFlashpoint(ex.lat, ex.lng, fp)) return true;
  const blob = [ex.title, ex.summary ?? "", ex.locationLabel ?? "", ex.coalition ?? ""].join(" ");
  return textHasKeyword(blob, fp.keywords) !== null;
}

export function navareaMatches(fp: PreConflictFlashpoint, n: NavareaFeaturePoint): boolean {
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
  const matched = poly.markets.filter((m) => textHasKeyword(marketText(m), fp.keywords) !== null);
  const kalshiMatched = snapshot.kalshi
    ? snapshot.kalshi.markets.filter((m) => textHasKeyword(marketText(m), fp.keywords) !== null)
    : null;

  if (matched.length === 0) {
    return axis(
      "market-move",
      "unknown",
      `이 권역 마켓이 목록에 없음 (상위 ${poly.markets.length}건 기준)`,
      `No market for this zone in the list (top ${poly.markets.length} shown)`,
    );
  }

  const withMove = matched
    .filter((m) => typeof m.change24h === "number" && Number.isFinite(m.change24h))
    .map((m) => ({ m, pp: Math.round((m.change24h as number) * 1000) / 10 }));
  if (withMove.length === 0) {
    return axis(
      "market-move",
      "unknown",
      `마켓 ${matched.length}개 · 24시간 변동 값 없음`,
      `${matched.length} markets · no 24h change value`,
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
      `마켓 ${matched.length}개 · 24시간 최대 ±${maxAbs}%p${kalshiNoteKo}`,
      `${matched.length} markets · max 24h move ±${maxAbs}pp${kalshiNoteEn}`,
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
    `24시간 변동 마켓 ${moved.length}개 · 최대 ${topAbs}%p${kalshiNoteKo}`,
    `${moved.length} markets moved ≥${MARKET_MOVE_MIN_PP}pp in 24h · max ${topAbs}pp${kalshiNoteEn}`,
    evidence,
  );
}

/* ── 축 6 · 대피령·영공 폐쇄·공식 경보 ─────────────────────── */

/** Tier 1 보도에서 「대피령·영공 폐쇄·공식 군사 경보」를 가리키는 문구 */
const OFFICIAL_ALERT_PATTERNS: readonly RegExp[] = [
  /\bevacuat/i,
  /대피/,
  /철수/,
  /귀국\s*(?:권고|명령|지시)/,
  /\bleave (?:the country|immediately|now)\b/i,
  /\bcitizens? (?:to|should|urged? to) leave\b/i,
  /\btravel advis(?:ory|ories)\b/i,
  /\bdo not travel\b/i,
  /여행\s*경보/,
  /\bairspace (?:closed|closure|shut|restricted)\b/i,
  /공역\s*(?:폐쇄|봉쇄|제한)/,
  /\bno[- ]fly zone\b/i,
  /\bflight ban\b/i,
  /\bflights? (?:suspended|halted|cancell?ed)\b/i,
  /항공편\s*(?:중단|결항|운항 중단)/,
  /\bnotam\b/i,
  /\btemporary flight restriction\b/i,
  /\bmilitary alert\b/i,
  /군사\s*경보/,
  /\bembassy (?:warns?|urges?|tells?|issues?|advises?)\b/i,
  /대사관(?:은|이|,|\s)*(?:경고|권고|공지|철수|대피|발표)/,
  /\bconsular (?:warning|alert)\b/i,
  /\bdefen[cs]e ministry (?:warns?|says|announces?)\b/i,
  /\barmed forces (?:alert|warning)\b/i,
  /\bshelling warning\b/i,
  /\bpreemptive strike warning\b/i,
];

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
  return OFFICIAL_ALERT_PATTERNS.some((re) => re.test(text));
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

  // NOTAM은 미국 FAA 공역(TFR·공항 상태)만 온다. 이 화약고 10곳은 모두 미국 밖이라 보통 0건이다.
  if (notam) {
    for (const alert of notam) {
      if (alert.status !== "active" && alert.status !== "upcoming") continue;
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
