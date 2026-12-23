/**
 * 군사행동·침공 사전 준비(Pre-positioning) 조건 대조 엔진.
 *
 * 「침공 확률 78%」, 「전쟁 임박」 같은 추측 점수·예언 문구를 만들지 않는다.
 * 미발화 화약고 21곳마다 아래 5대 조건이 지금 받은 공개 자료에서
 * 실제로 관측되는지(observed) / 받은 자료에서 걸리지 않았는지(clear) /
 * 자료가 없어 판정할 수 없는지(unknown)만 대조한다.
 *
 * 5대 조건
 *  1. 항공·군수 물류 집결 — ADS-B 군용기 가운데 공중급유기·수송기 집결, 비상 스쿽
 *  2. 해상·상륙·초크포인트 통제 — 해상 군사훈련, NAVAREA, UKMTO, AIS 군함
 *  3. 공역 폐쇄·전자전 억제 — FAA NOTAM(TFR), GPS 재밍, BGP 경보, 에너지 시설 이상
 *  4. 행정·외교·동원 공시 — Tier 1 대피·여행금지·동원 보도, 미 연방관보/공식문서, DSCA FMS 통보
 *  5. 시장 선행 반응 — Polymarket/Kalshi 관련 계약 급등락, ^VIX·^OVX 변동성 급등
 *
 * 지키는 선
 *  - 새 유료 API를 부르지 않는다. 지구본·상황실이 이미 쓰는 무료 라우트만 쓴다.
 *  - 받지 못한 자료가 필요한 조건은 0이 아니라 unknown(미관측)으로 적는다.
 *  - 「평소 대비 급증」처럼 과거 기준선이 필요한 판정은 세션에 기준선을 보관하지 않으므로
 *    절대 임계값으로 대신하고, 임계값을 결과 문구에 그대로 적는다.
 *  - AIS 통항량 급감·우회는 기준선 없이 판정하지 않는다 — AIS는 구역 안 군함 척수만 센다.
 *  - 이 모듈은 순수 함수만 둔다(React·네트워크 없음). 클라이언트 훅은
 *    `src/components/globe/hooks/usePreConflictConvergence.ts`, 화면은
 *    `src/components/globe/PreConflictRadar.tsx`다.
 */

import { cellToLatLng } from "h3-js";
import type { AisVessel } from "@/data/geoTypes";
import { militaryOpRole } from "@/lib/milAircraftRole";
import { exerciseDomain } from "@/lib/militaryExercises";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { routineNoticeOf } from "@/lib/officialDocs/federalRegister";
import { assessPredictionLiquidity, isThinPredictionMarket } from "@/lib/predictionMarketLiquidity";
import type { WarHistorySignalTag } from "@/lib/warHistoryAnalogs";
import { classifyTraderTrigger } from "@/lib/traderGeopoliticalTriggers";

import {
  GPS_CELL_PAD_DEG,
  MARKET_MOVE_MIN_PP,
  PRECONFLICT_FLASHPOINTS,
  PRECONFLICT_WINDOW_HOURS,
  emptyPreConflictSnapshot,
  exerciseMatches,
  geometryCenter,
  isOfficialAlertText,
  isRumorText,
  marketText,
  navareaMatches,
  pointInFlashpoint,
  shortText,
  textHasKeyword,
  type GpsJamSnapshot,
  type PreConflictFlashpoint,
  type PreConflictSnapshot,
} from "@/lib/preConflictConvergence";

/** warHistoryAnalogs의 신호 태그 순서와 같은 값 — 자료 묶음(런타임 값)을 이 모듈로 끌어오지 않으려고 여기 적어 둔다. */
const WAR_HISTORY_TAG_ORDER: readonly WarHistorySignalTag[] = [
  "chokepoint_blockade",
  "troop_buildup",
  "energy_shock",
  "sanction_export_control",
  "air_missile_strike",
  "nuclear_brinkmanship",
  "alliance_tripwire",
  "gray_zone",
  "surprise_offensive",
  "expeditionary_supply",
];

/** 5대 조건 개수 — 화면의 「관측 n/5」와 같은 값이다. */
export const PREPOSITIONING_CONDITION_COUNT = 5;

/** 공중급유기+수송기가 구역 안에 이만큼 떠 있으면 「집결」로 센다(기준선 미보관 대체 임계값). */
export const AIRLIFT_MIN_HEAVY_COUNT = 3;
/** 구역 안 AIS 군함이 이만큼이면 「해상 집결」로 센다. */
export const AIS_MILITARY_MIN_COUNT = 3;
/** UKMTO 사건을 최근으로 보는 창(시간). */
export const UKMTO_WINDOW_HOURS = 72;
/** DSCA FMS 통보를 최근으로 보는 창(일). */
export const DSCA_WINDOW_DAYS = 30;
/** 미 연방관보·공식문서를 최근으로 보는 창(일). */
export const US_DOCS_WINDOW_DAYS = 7;
/** 변동성 지표 급등 임계(전일 대비 +%) — `assetFlashAlert.ts`의 일간 경보 문턱과 같다. */
export const VOLATILITY_SPIKE_MIN_PCT = { "^VIX": 8, "^OVX": 5 } as const;

/**
 * 바다에 닿은 화약고 — AIS(군함)를 볼 수 있는 곳.
 * 몰도바·서발칸·인도-중국 LAC·카슈미르·남코카서스·벨라루스 북부·DRC 동부·중앙아시아/카스피해는
 * 상자 안에 바다가 없어(카스피해는 내륙 수역으로 본다) AIS를 아예 요구하지 않는다.
 */
export const MARITIME_FLASHPOINT_IDS: readonly string[] = [
  "fp-taiwan-strait",
  "fp-korea-nll",
  "fp-south-china-sea",
  "fp-arctic",
  "fp-venezuela",
  "fp-sahel",
  "fp-baltic",
  "fp-cuba-caribbean",
  "fp-red-sea-bab-el-mandeb",
  "fp-suwalki-kaliningrad",
  "fp-greenland-giuk",
  "fp-panama-canal",
  "fp-east-china-sea",
];

export function flashpointHasCoast(id: string): boolean {
  return MARITIME_FLASHPOINT_IDS.includes(id);
}

export type PrepositioningConditionId =
  | "airlift-logistics"
  | "maritime-chokepoint"
  | "airspace-ew"
  | "official-admin"
  | "market-lead";

export type PrepositioningStatus = "observed" | "clear" | "unknown";

export type PrepositioningConditionDef = {
  id: PrepositioningConditionId;
  labelKo: string;
  labelEn: string;
  shortKo: string;
  shortEn: string;
};

export const PREPOSITIONING_CONDITIONS: readonly PrepositioningConditionDef[] = [
  {
    id: "airlift-logistics",
    labelKo: "항공·군수 물류 집결",
    labelEn: "Airlift & logistics buildup",
    shortKo: "항공·물류",
    shortEn: "Airlift",
  },
  {
    id: "maritime-chokepoint",
    labelKo: "해상·상륙·초크포인트 통제",
    labelEn: "Maritime, amphibious & chokepoint control",
    shortKo: "해상·초크",
    shortEn: "Maritime",
  },
  {
    id: "airspace-ew",
    labelKo: "공역 폐쇄·전자전 억제",
    labelEn: "Airspace closure & electronic warfare",
    shortKo: "공역·전자전",
    shortEn: "Airspace",
  },
  {
    id: "official-admin",
    labelKo: "행정·외교·동원 공시",
    labelEn: "Administrative, diplomatic & mobilization notices",
    shortKo: "행정·외교",
    shortEn: "Official",
  },
  {
    id: "market-lead",
    labelKo: "시장 선행 반응",
    labelEn: "Leading market reaction",
    shortKo: "시장 선행",
    shortEn: "Markets",
  },
];

export function prepositioningConditionDef(id: PrepositioningConditionId): PrepositioningConditionDef {
  return PREPOSITIONING_CONDITIONS.find((c) => c.id === id) ?? PREPOSITIONING_CONDITIONS[0]!;
}

export function prepositioningStatusLabel(status: PrepositioningStatus, lang: "ko" | "en"): string {
  if (lang === "en") {
    if (status === "observed") return "Observed";
    if (status === "clear") return "None seen";
    return "No data";
  }
  if (status === "observed") return "관측";
  if (status === "clear") return "관측 없음";
  return "미관측";
}

/* ── 입력 스냅숏 ───────────────────────────────────────────── */

export type PrepositioningSnapshot = PreConflictSnapshot & {
  /** /api/dsca-fms — 미 연방관보 게재 DSCA FMS 통보 */
  dscaFms: readonly DscaFmsItem[] | null;
  /** /api/stock-tickers — ^VIX·^OVX 전일 대비 등락률 */
  stocks: readonly StockTickerItem[] | null;
  /** /api/ukmto — 해상 사건 경보 */
  ukmto: readonly UkmtoIncidentPoint[] | null;
  /** /api/official-docs?issuer=us — 미 연방관보·공식문서 */
  usDocs: readonly PolledDoc[] | null;
  /** /api/ais?class=all — 화약고 id별 구역 주변 선박 표본. 없거나 실패하면 null */
  ais: Readonly<Record<string, readonly AisVessel[] | null>> | null;
  /** 화약고 id별 AIS 응답의 스테일 여부 — 스테일이면 지상 AIS 음영으로 본다 */
  aisStale?: Readonly<Record<string, boolean>> | null;
};

/** 아직 아무 자료도 받지 못한 상태 — 모든 조건이 unknown(미관측)이다. */
export function emptyPrepositioningSnapshot(now: number): PrepositioningSnapshot {
  return {
    ...emptyPreConflictSnapshot(now),
    dscaFms: null,
    stocks: null,
    ukmto: null,
    usDocs: null,
    ais: null,
    aisStale: null,
  };
}

/* ── 결과 모양 ─────────────────────────────────────────────── */

export type PrepositioningConditionResult = {
  id: PrepositioningConditionId;
  /** 실제로 관측된 조건인가 — 자료가 없어 판정 못 한 것도 false다 */
  observed: boolean;
  status: PrepositioningStatus;
  /** 근거 1줄 — 실측값 또는 「미관측 — …」 */
  detailKo: string;
  detailEn: string;
  /** 출처 이름 */
  source: string;
  /** 대표 원문 링크(있으면) */
  url: string | null;
  /** 지상 AIS 음영(0~1척 또는 스테일) — 교차 관측(UKMTO·NAVAREA·선사 우회)으로 보완했다 */
  aisShadow?: boolean;
};

export type MilitaryPrepositioningRow = {
  id: string;
  nameKo: string;
  nameEn: string;
  placeKo: string;
  placeEn: string;
  lat: number;
  lng: number;
  observedCount: number;
  clearCount: number;
  unknownCount: number;
  conditions: readonly PrepositioningConditionResult[];
};

export type MilitaryPrepositioningBoard = {
  generatedAt: number;
  windowHours: number;
  rows: readonly MilitaryPrepositioningRow[];
};

type ConditionDraft = {
  id: PrepositioningConditionId;
  observed: boolean;
  dataComplete: boolean;
  detailKo: string;
  detailEn: string;
  source: string;
  url?: string | null;
  aisShadow?: boolean;
};

function toCondition(draft: ConditionDraft): PrepositioningConditionResult {
  const status: PrepositioningStatus = draft.observed ? "observed" : draft.dataComplete ? "clear" : "unknown";
  return {
    id: draft.id,
    observed: draft.observed,
    status,
    detailKo: draft.detailKo,
    detailEn: draft.detailEn,
    source: draft.source,
    url: draft.url ?? null,
    ...(draft.aisShadow ? { aisShadow: true } : {}),
  };
}

function sampleList(labels: readonly string[] | null, max = 2): string {
  if (!labels || labels.length === 0) return "";
  return labels.slice(0, max).filter(Boolean).join(", ");
}

function pctText(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  return `${rounded >= 0 ? "+" : "−"}${Math.abs(rounded)}%`;
}

/* ── 조건 1 · 항공·군수 물류 집결 ──────────────────────────── */

function evalAirlift(snapshot: PrepositioningSnapshot, fp: PreConflictFlashpoint): PrepositioningConditionResult {
  const mil = snapshot.adsbMil;
  const emg = snapshot.adsbEmergency;

  const milIn = mil ? mil.aircraft.filter((a) => pointInFlashpoint(a.lat, a.lng, fp)) : null;
  const emgIn = emg ? emg.aircraft.filter((a) => pointInFlashpoint(a.lat, a.lng, fp)) : null;

  const tankers = milIn ? milIn.filter((a) => militaryOpRole(a) === "tanker") : null;
  const transports = milIn ? milIn.filter((a) => militaryOpRole(a) === "transport") : null;
  const heavy = (tankers?.length ?? 0) + (transports?.length ?? 0);
  const emgCount = emgIn?.length ?? null;

  const heavyTrigger = mil !== null && heavy >= AIRLIFT_MIN_HEAVY_COUNT;
  const emgTrigger = (emgCount ?? 0) > 0;
  const observed = heavyTrigger || emgTrigger;

  const heavySample = sampleList(
    [
      ...(tankers?.length ? [tankers[0]!] : []),
      ...(transports?.length ? [transports[0]!] : []),
      ...(tankers ?? []).slice(1),
      ...(transports ?? []).slice(1),
    ].map((a) => {
      const id = a.callsign?.trim() || a.hex;
      return a.type ? `${id} ${a.type}` : id;
    }),
  );
  const emgSample = sampleList(
    (emgIn ?? []).map((a) => {
      const id = a.callsign?.trim() || a.hex;
      return a.squawk ? `${id} ${a.squawk}` : id;
    }),
  );

  const milKo = mil
    ? `급유기 ${tankers!.length}대·수송기 ${transports!.length}대${observed && heavySample ? ` (${heavySample})` : ""}`
    : "ADS-B mil 미수신";
  const milEn = mil
    ? `tankers ${tankers!.length} · transports ${transports!.length}${observed && heavySample ? ` (${heavySample})` : ""}`
    : "ADS-B mil not received";
  const emgKo = emg
    ? `비상 스쿽 ${emgCount}대${observed && emgSample ? ` (${emgSample})` : ""}`
    : "비상 스쿽 미수신";
  const emgEn = emg
    ? `emergency squawk ${emgCount}${observed && emgSample ? ` (${emgSample})` : ""}`
    : "emergency squawk not received";

  let detailKo: string;
  let detailEn: string;
  if (observed) {
    const trigKo = heavyTrigger ? `임계 ${AIRLIFT_MIN_HEAVY_COUNT}대 이상` : "비상 스쿽";
    const trigEn = heavyTrigger ? `threshold ≥${AIRLIFT_MIN_HEAVY_COUNT}` : "emergency squawk";
    detailKo = `${milKo} · ${emgKo} (${trigKo})`;
    detailEn = `${milEn} · ${emgEn} (${trigEn})`;
  } else if (mil && emg) {
    detailKo = `${milKo} · ${emgKo} (ADS-B 수신)`;
    detailEn = `${milEn} · ${emgEn} (received)`;
  } else {
    detailKo = `미관측 — ${milKo} · ${emgKo}`;
    detailEn = `Not observed — ${milEn} · ${emgEn}`;
  }

  return toCondition({
    id: "airlift-logistics",
    observed,
    dataComplete: mil !== null && emg !== null,
    detailKo,
    detailEn,
    source: "ADS-B mil (adsb.lol·ADSBexchange) · adsb-emergency",
  });
}

/* ── 조건 2 · 해상·상륙·초크포인트 통제 ────────────────────── */

function evalMaritime(snapshot: PrepositioningSnapshot, fp: PreConflictFlashpoint): PrepositioningConditionResult {
  const exercises = snapshot.exercises;
  const navarea = snapshot.navarea;
  const ukmto = snapshot.ukmto;
  const hasCoast = flashpointHasCoast(fp.id);
  const aisForFp = hasCoast && snapshot.ais ? snapshot.ais[fp.id] ?? null : null;

  const exHits = exercises
    ? exercises.filter((ex) => ex.active && exerciseDomain(ex) !== "land" && exerciseMatches(fp, ex))
    : null;
  const navHits = navarea ? navarea.filter((n) => navareaMatches(fp, n)) : null;
  const since = snapshot.now - UKMTO_WINDOW_HOURS * 3_600_000;
  const ukmtoHits = ukmto
    ? ukmto.filter((incident) => {
        if (!pointInFlashpoint(incident.lat, incident.lng, fp)) return false;
        const at = Date.parse(incident.utcDateOfIncident || incident.utcDateCreated || "");
        return Number.isFinite(at) && at >= since && at <= snapshot.now + 15 * 60_000;
      })
    : null;
  // 이 구역 안 AIS 표본(민간 포함). 0~1척이거나 스테일이면 「지상 AIS 음영」이다
  const aisAll =
    hasCoast && aisForFp ? aisForFp.filter((v) => pointInFlashpoint(v.lat, v.lng, fp)) : null;
  const aisMil =
    hasCoast && aisForFp
      ? aisForFp.filter((v) => v.category === "military" && pointInFlashpoint(v.lat, v.lng, fp))
      : null;
  const aisStale = hasCoast && snapshot.aisStale?.[fp.id] === true;
  const aisShadow =
    hasCoast && aisForFp !== null && aisAll !== null && (aisStale || aisAll.length <= 1);

  // 선사 우회·중단 트리거(#1042) — 이미 받은 속보 풀에서 이 화약고에 걸린 사실만 센다.
  // AIS가 비는 해역에서 UKMTO·NAVAREA와 함께 「교차 관측」으로 보완하는 근거다.
  const rerouteHits = snapshot.news
    ? snapshot.news.filter((item) => {
        const hit = classifyTraderTrigger(item);
        if (!hit || hit.kind !== "shipping_reroute_halt") return false;
        const blob = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
        return textHasKeyword(blob, fp.keywords) !== null;
      })
    : null;

  const exTrigger = (exHits?.length ?? 0) > 0;
  const navTrigger = (navHits?.length ?? 0) > 0;
  const ukmtoTrigger = (ukmtoHits?.length ?? 0) > 0;
  const aisTrigger = (aisMil?.length ?? 0) >= AIS_MILITARY_MIN_COUNT;
  const rerouteTrigger = (rerouteHits?.length ?? 0) > 0;
  const observed = exTrigger || navTrigger || ukmtoTrigger || aisTrigger || rerouteTrigger;

  const partsKo: string[] = [];
  const partsEn: string[] = [];

  if (exercises === null) {
    partsKo.push("해상 훈련 미수신");
    partsEn.push("maritime drills not received");
  } else {
    const n = exHits!.length;
    const sample = n > 0 ? shortText(exHits![0]!.title, 36) : "";
    partsKo.push(`해상 훈련 ${n}건${sample ? ` (${sample})` : ""}`);
    partsEn.push(`maritime drills ${n}${sample ? ` (${sample})` : ""}`);
  }
  if (navarea === null) {
    partsKo.push("NAVAREA 미수신");
    partsEn.push("NAVAREA not received");
  } else {
    const n = navHits!.length;
    partsKo.push(`NAVAREA ${n}건`);
    partsEn.push(`NAVAREA ${n}`);
  }
  if (ukmto === null) {
    partsKo.push("UKMTO 미수신");
    partsEn.push("UKMTO not received");
  } else {
    const n = ukmtoHits!.length;
    partsKo.push(`UKMTO ${n}건`);
    partsEn.push(`UKMTO ${n}`);
  }
  if (hasCoast) {
    if (aisForFp === null) {
      partsKo.push("AIS 미수신");
      partsEn.push("AIS not received");
    } else {
      const n = aisMil!.length;
      const total = aisAll!.length;
      if (aisShadow) {
        const shadowKo =
          aisStale && total > 1 ? `지상 AIS 갱신 지연(${total}척)` : `지상 AIS 음영(${total}척)`;
        const shadowEn =
          aisStale && total > 1 ? `terrestrial AIS stale (${total})` : `terrestrial AIS shadow (${total})`;
        partsKo.push(`군함 ${n}척 · ${shadowKo} — 교차 관측`);
        partsEn.push(`naval vessels ${n} · ${shadowEn} — cross-observation`);
      } else {
        partsKo.push(`군함 ${n}척`);
        partsEn.push(`naval vessels ${n}`);
      }
    }
  }
  if (rerouteHits !== null) {
    const n = rerouteHits.length;
    partsKo.push(`선사 우회·중단 ${n}건`);
    partsEn.push(`carrier reroute/suspension ${n}`);
  }

  const dataComplete =
    exercises !== null && navarea !== null && ukmto !== null && (!hasCoast || aisForFp !== null);

  let detailKo: string;
  let detailEn: string;
  if (observed) {
    const triggersKo = [
      exTrigger ? "해상 훈련" : null,
      navTrigger ? "NAVAREA" : null,
      ukmtoTrigger ? "UKMTO" : null,
      aisTrigger ? `군함 ${AIS_MILITARY_MIN_COUNT}척 이상` : null,
      rerouteTrigger ? "선사 우회·중단" : null,
    ]
      .filter(Boolean)
      .join("·");
    const triggersEn = [
      exTrigger ? "maritime drill" : null,
      navTrigger ? "NAVAREA" : null,
      ukmtoTrigger ? "UKMTO" : null,
      aisTrigger ? `≥${AIS_MILITARY_MIN_COUNT} naval vessels` : null,
      rerouteTrigger ? "carrier reroute/suspension" : null,
    ]
      .filter(Boolean)
      .join(" · ");
    detailKo = `${partsKo.join(" · ")} (${triggersKo})`;
    detailEn = `${partsEn.join(" · ")} (${triggersEn})`;
  } else if (dataComplete) {
    detailKo = `${partsKo.join(" · ")} (수신 기준)`;
    detailEn = `${partsEn.join(" · ")} (received)`;
  } else {
    detailKo = `미관측 — ${partsKo.join(" · ")}`;
    detailEn = `Not observed — ${partsEn.join(" · ")}`;
  }

  return toCondition({
    id: "maritime-chokepoint",
    observed,
    dataComplete,
    detailKo,
    detailEn,
    aisShadow,
    source: "Exercise notices · NAVAREA · UKMTO · carrier reroute · AIS(D1)",
  });
}

/* ── 조건 3 · 공역 폐쇄·전자전 억제 ─────────────────────────── */

function gpsCellsInZone(cells: GpsJamSnapshot["cells"], fp: PreConflictFlashpoint) {
  const hits: Array<{ hex: string; ratio: number; total: number }> = [];
  for (const cell of cells) {
    let lat: number;
    let lng: number;
    try {
      [lat, lng] = cellToLatLng(cell.hex);
    } catch {
      continue;
    }
    if (pointInFlashpoint(lat, lng, fp, GPS_CELL_PAD_DEG)) hits.push(cell);
  }
  hits.sort((a, b) => b.ratio - a.ratio);
  return hits;
}

function evalAirspaceEw(snapshot: PrepositioningSnapshot, fp: PreConflictFlashpoint): PrepositioningConditionResult {
  const notam = snapshot.notam;
  const gps = snapshot.gpsJam;
  const energy = snapshot.energyAnomalies;
  const bgp = snapshot.bgpRouting;

  const notamHits = notam
    ? notam.filter((alert) => {
        if (alert.status !== "active" && alert.status !== "upcoming") return false;
        const center =
          alert.area.lat !== null && alert.area.lng !== null
            ? { lat: alert.area.lat, lng: alert.area.lng }
            : geometryCenter(alert.geometry);
        return center ? pointInFlashpoint(center.lat, center.lng, fp) : false;
      })
    : null;

  const gpsHits = gps ? gpsCellsInZone(gps.cells, fp) : null;

  const bgpCodes = fp.bgpCountries ?? [];
  let bgpHitsCount: number | null = null;
  let bgpMissing = false;
  if (bgpCodes.length > 0 && bgp) {
    const snaps = bgpCodes.map((code) => bgp.countries.find((c) => c.code === code) ?? null);
    bgpMissing = snaps.some((s) => s === null);
    bgpHitsCount = snaps.filter((s) => s !== null && s.alerts.length > 0).length;
  }

  const energyHits = energy ? energy.filter((a) => pointInFlashpoint(a.lat, a.lng, fp)) : null;

  const notamTrigger = (notamHits?.length ?? 0) > 0;
  const gpsTrigger = (gpsHits?.length ?? 0) > 0;
  const bgpTrigger = (bgpHitsCount ?? 0) > 0;
  const energyTrigger = (energyHits?.length ?? 0) > 0;
  const observed = notamTrigger || gpsTrigger || bgpTrigger || energyTrigger;

  const partsKo: string[] = [];
  const partsEn: string[] = [];

  if (notam === null) {
    partsKo.push("NOTAM 미수신");
    partsEn.push("NOTAM not received");
  } else {
    const n = notamHits!.length;
    const radius = n > 0 ? Math.max(...notamHits!.map((a) => a.area.radiusNm ?? 0)) : 0;
    const suffixKo = radius > 0 ? ` · 최대 반경 ${Math.round(radius)}해리` : n > 0 ? " · 반경 미상" : " (FAA 공역만)";
    const suffixEn = radius > 0 ? ` · max radius ${Math.round(radius)}NM` : n > 0 ? " · radius unknown" : " (FAA airspace only)";
    partsKo.push(`NOTAM ${n}건${suffixKo}`);
    partsEn.push(`NOTAM ${n}${suffixEn}`);
  }
  if (gps === null) {
    partsKo.push("GPS 재밍 미수신");
    partsEn.push("GPS jamming not received");
  } else {
    const n = gpsHits!.length;
    const peak = n > 0 ? ` · 최고 ${Math.round(gpsHits![0]!.ratio * 100)}%` : "";
    partsKo.push(`GPS 재밍 셀 ${n}개${peak}`);
    partsEn.push(`GPS jamming cells ${n}${peak}`);
  }
  if (bgpCodes.length === 0) {
    partsKo.push("BGP 감시 범위 밖");
    partsEn.push("BGP out of coverage");
  } else if (bgp === null) {
    partsKo.push("BGP 미수신");
    partsEn.push("BGP not received");
  } else {
    partsKo.push(`BGP 경보 ${bgpHitsCount}국${bgpMissing ? "·일부 미수신" : ""}`);
    partsEn.push(`BGP alerts ${bgpHitsCount}${bgpMissing ? " · partly missing" : ""}`);
  }
  if (energy === null) {
    partsKo.push("에너지 시설 이상 미수신");
    partsEn.push("energy anomalies not received");
  } else {
    const n = energyHits!.length;
    partsKo.push(`에너지 시설 이상 ${n}건`);
    partsEn.push(`energy anomalies ${n}`);
  }

  const dataComplete =
    notam !== null &&
    gps !== null &&
    energy !== null &&
    bgpCodes.length > 0 &&
    bgp !== null &&
    !bgpMissing;

  let detailKo: string;
  let detailEn: string;
  if (observed) {
    detailKo = partsKo.join(" · ");
    detailEn = partsEn.join(" · ");
  } else if (dataComplete) {
    detailKo = `${partsKo.join(" · ")} (수신 기준)`;
    detailEn = `${partsEn.join(" · ")} (received)`;
  } else {
    detailKo = `미관측 — ${partsKo.join(" · ")}`;
    detailEn = `Not observed — ${partsEn.join(" · ")}`;
  }

  return toCondition({
    id: "airspace-ew",
    observed,
    dataComplete,
    detailKo,
    detailEn,
    source: "FAA TFR·NAS · GPSJam.org · RIPE NCC RIPEstat · USGS·NASA FIRMS",
  });
}

/* ── 조건 4 · 행정·외교·동원 공시 ──────────────────────────── */

/** 대사관 철수·여행금지·동원·민방위·국가비상사태 1차 공시 문구 */
const ADMIN_NOTICE_PATTERNS: readonly RegExp[] = [
  /\bevacuat(?:e|ed|es|ing|ion)\b/i,
  /대피/,
  /철수/,
  /귀국\s*(?:권고|명령|지시)/,
  /\bleave (?:the country|immediately|now)\b/i,
  /\bcitizens? (?:to|should|urged? to) leave\b/i,
  /\btravel advis(?:ory|ories)\b/i,
  /\bdo not travel\b/i,
  /\btravel ban\b/i,
  /여행\s*(?:경보|금지)/,
  /\bembassy (?:warns?|urges?|tells?|issues?|advises?|suspends?|evacuat\w*|clos\w*)\b/i,
  /대사관(?:은|이|,|\s)*(?:경고|권고|공지|철수|대피|발표|폐쇄)/,
  /\bconsular (?:warning|alert|suspension)\b/i,
  /\bmobiliz(?:ation|e|ed|ing)\b/i,
  /\breservists?\b/i,
  /\bconscription\b/i,
  /징집/,
  /예비군\s*소집/,
  /동원\s*(?:령|명령|공시)/,
  /민방위/,
  /\bcivil defen[cs]e\b/i,
  /\bnational emergency\b/i,
  /\bexecutive order\b/i,
  /\bmilitary deployment\b/i,
  /\btroop (?:deployment|movement)\b/i,
  /\bforce posture\b/i,
  /국가비상사태/,
  /대통령\s*행정명령/,
  /병력\s*(?:전개|이동)/,
];

export function isOfficialAdminText(text: string): boolean {
  return isOfficialAlertText(text) || ADMIN_NOTICE_PATTERNS.some((re) => re.test(text));
}

function normalizedText(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function evalOfficialAdmin(snapshot: PrepositioningSnapshot, fp: PreConflictFlashpoint): PrepositioningConditionResult {
  const news = snapshot.news;
  const usDocs = snapshot.usDocs;
  const dscaFms = snapshot.dscaFms;
  const now = snapshot.now;
  const newsSince = now - PRECONFLICT_WINDOW_HOURS * 3_600_000;

  const newsHits = news
    ? news.filter((item) => {
        if (item.trustTier !== 1) return false;
        const at = Date.parse(item.pubDate);
        if (!Number.isFinite(at) || at < newsSince || at > now + 15 * 60_000) return false;
        const text = [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
        if (isRumorText(text)) return false;
        if (textHasKeyword(text, fp.keywords) === null) return false;
        return isOfficialAdminText(text);
      })
    : null;

  const docSince = now - US_DOCS_WINDOW_DAYS * 86_400_000;
  const docHits = usDocs
    ? usDocs.filter((doc) => {
        const at = Date.parse(doc.publishedAt ?? "");
        if (!Number.isFinite(at) || at < docSince || at > now + 15 * 60_000) return false;
        const routine = routineNoticeOf(doc.title);
        if (routine !== null) return false;
        const text = [doc.title, doc.titleEn ?? "", doc.titleKo ?? "", doc.summary ?? ""].join(" ");
        if (textHasKeyword(text, fp.keywords) === null) return false;
        return isOfficialAdminText(text);
      })
    : null;

  const dscaSince = now - DSCA_WINDOW_DAYS * 86_400_000;
  const dscaHits = dscaFms
    ? dscaFms.filter((item) => {
        const at = Date.parse(item.publishedDate);
        if (!Number.isFinite(at) || at < dscaSince || at > now + 15 * 60_000) return false;
        const blob = [item.purchaser, item.country, item.title, item.system].join(" ");
        return textHasKeyword(blob, fp.keywords) !== null;
      })
    : null;

  const observed =
    (newsHits?.length ?? 0) > 0 || (docHits?.length ?? 0) > 0 || (dscaHits?.length ?? 0) > 0;

  const partsKo: string[] = [];
  const partsEn: string[] = [];

  if (news === null) {
    partsKo.push("Tier 1 보도 미수신");
    partsEn.push("Tier 1 reports not received");
  } else {
    const n = newsHits!.length;
    const sample = n > 0 ? shortText(normalizedText(newsHits![0]!.titleKo) || newsHits![0]!.title, 40) : "";
    partsKo.push(`행정·동원 보도 ${n}건${sample ? ` (${sample})` : ""}`);
    partsEn.push(`admin · mobilization reports ${n}${sample ? ` (${sample})` : ""}`);
  }
  if (usDocs === null) {
    partsKo.push("미 연방관보·공식문서 미수신");
    partsEn.push("US Federal Register / official docs not received");
  } else {
    const n = docHits!.length;
    partsKo.push(`미 연방관보·공식문서 ${n}건`);
    partsEn.push(`US Federal Register / official docs ${n}`);
  }
  if (dscaFms === null) {
    partsKo.push("DSCA FMS 미수신");
    partsEn.push("DSCA FMS not received");
  } else {
    const n = dscaHits!.length;
    const sample = n > 0 ? shortText(`${dscaHits![0]!.country} ${dscaHits![0]!.system || dscaHits![0]!.title}`, 36) : "";
    partsKo.push(`DSCA FMS 통보 ${n}건${sample ? ` (${sample})` : ""}`);
    partsEn.push(`DSCA FMS notices ${n}${sample ? ` (${sample})` : ""}`);
  }

  const dataComplete = news !== null && usDocs !== null && dscaFms !== null;

  let detailKo: string;
  let detailEn: string;
  if (observed) {
    detailKo = partsKo.join(" · ");
    detailEn = partsEn.join(" · ");
  } else if (dataComplete) {
    detailKo = `${partsKo.join(" · ")} (수신 기준)`;
    detailEn = `${partsEn.join(" · ")} (received)`;
  } else {
    detailKo = `미관측 — ${partsKo.join(" · ")}`;
    detailEn = `Not observed — ${partsEn.join(" · ")}`;
  }

  return toCondition({
    id: "official-admin",
    observed,
    dataComplete,
    detailKo,
    detailEn,
    source: "Tier 1 reports · Federal Register·official-docs(us) · DSCA FMS",
  });
}

/* ── 조건 5 · 시장 선행 반응 ───────────────────────────────── */

function evalMarketLead(snapshot: PrepositioningSnapshot, fp: PreConflictFlashpoint): PrepositioningConditionResult {
  const poly = snapshot.polymarket;
  const stocks = snapshot.stocks;
  const kalshi = snapshot.kalshi;

  const matchedAll = poly
    ? poly.markets.filter((m) => textHasKeyword(marketText(m), fp.keywords) !== null)
    : null;
  const kalshiMatched = kalshi
    ? kalshi.markets.filter((m) => textHasKeyword(marketText(m), fp.keywords) !== null)
    : null;

  // 유동성이 얇거나 확인 불가한 마켓은 시장 선행 반응 트리거에서 뺀다 — 몇 건 체결로 튀는 ±15%p는 허수다
  const thinExcluded = matchedAll ? matchedAll.filter((m) => isThinPredictionMarket(m)).length : 0;
  const matched = matchedAll ? matchedAll.filter((m) => assessPredictionLiquidity(m).alertEligible) : null;
  const excludedNoteKo = thinExcluded > 0 ? ` · 유동성 얇아 제외 ${thinExcluded}개` : "";
  const excludedNoteEn = thinExcluded > 0 ? ` · ${thinExcluded} thin-liquidity excluded` : "";

  const withMove = matched
    ? matched
        .filter((m) => typeof m.change24h === "number" && Number.isFinite(m.change24h))
        .map((m) => ({ m, pp: Math.round((m.change24h as number) * 1000) / 10 }))
    : null;
  const moved = withMove
    ? withMove
        .filter((x) => Math.abs(x.pp) >= MARKET_MOVE_MIN_PP)
        .sort((a, b) => Math.abs(b.pp) - Math.abs(a.pp))
    : null;

  const vix = stocks ? stocks.find((t) => t.symbol === "^VIX") ?? null : null;
  const ovx = stocks ? stocks.find((t) => t.symbol === "^OVX") ?? null : null;
  const spikes: Array<{ symbol: "^VIX" | "^OVX"; pct: number; threshold: number }> = [];
  if (
    vix &&
    typeof vix.changePercent === "number" &&
    Number.isFinite(vix.changePercent) &&
    vix.changePercent >= VOLATILITY_SPIKE_MIN_PCT["^VIX"]
  ) {
    spikes.push({ symbol: "^VIX", pct: vix.changePercent, threshold: VOLATILITY_SPIKE_MIN_PCT["^VIX"] });
  }
  if (
    ovx &&
    typeof ovx.changePercent === "number" &&
    Number.isFinite(ovx.changePercent) &&
    ovx.changePercent >= VOLATILITY_SPIKE_MIN_PCT["^OVX"]
  ) {
    spikes.push({ symbol: "^OVX", pct: ovx.changePercent, threshold: VOLATILITY_SPIKE_MIN_PCT["^OVX"] });
  }

  const marketTrigger = (moved?.length ?? 0) > 0;
  const volTrigger = spikes.length > 0;
  const observed = marketTrigger || volTrigger;

  const polyKo = (() => {
    if (poly === null) return "예측시장 미수신";
    if (matchedAll!.length === 0) return "이 권역 마켓 목록에 없음";
    if (matched!.length === 0) return `유동성 확인 가능한 마켓 없음 · 유동성 얇아 제외 ${thinExcluded}개`;
    if (withMove!.length === 0) return `마켓 ${matched!.length}개 · 24h 변동 값 없음${excludedNoteKo}`;
    if (moved!.length > 0) {
      const top = moved![0]!;
      const prob = `${Math.round(top.m.probability * 100)}%`;
      return `24h 변동 마켓 ${moved!.length}개 · 최대 ${Math.abs(top.pp)}%p (${shortText(top.m.question, 44)} · Yes ${prob})${excludedNoteKo}`;
    }
    const maxAbs = Math.max(...withMove!.map((x) => Math.abs(x.pp)));
    return `마켓 ${matched!.length}개 · 24h 최대 ±${maxAbs}%p${excludedNoteKo}`;
  })();
  const polyEn = (() => {
    if (poly === null) return "prediction markets not received";
    if (matchedAll!.length === 0) return "no market for this zone in the list";
    if (matched!.length === 0) return `no market with confirmed liquidity · ${thinExcluded} thin-liquidity excluded`;
    if (withMove!.length === 0) return `${matched!.length} markets · no 24h change value${excludedNoteEn}`;
    if (moved!.length > 0) {
      const top = moved![0]!;
      const prob = `${Math.round(top.m.probability * 100)}%`;
      return `${moved!.length} markets moved in 24h · max ${Math.abs(top.pp)}pp (${shortText(top.m.question, 44)} · Yes ${prob})${excludedNoteEn}`;
    }
    const maxAbs = Math.max(...withMove!.map((x) => Math.abs(x.pp)));
    return `${matched!.length} markets · max 24h move ±${maxAbs}pp${excludedNoteEn}`;
  })();

  const kalshiKo = kalshiMatched && kalshiMatched.length > 0 ? `Kalshi ${kalshiMatched.length}개(24h 변동 필드 없음)` : "";
  const kalshiEn = kalshiMatched && kalshiMatched.length > 0 ? `${kalshiMatched.length} Kalshi markets (no 24h change field)` : "";

  const volKo =
    stocks === null
      ? "^VIX·^OVX 미수신"
      : `^VIX ${pctText(vix?.changePercent ?? null)} · ^OVX ${pctText(ovx?.changePercent ?? null)}`;
  const volEn =
    stocks === null
      ? "^VIX·^OVX not received"
      : `^VIX ${pctText(vix?.changePercent ?? null)} · ^OVX ${pctText(ovx?.changePercent ?? null)}`;

  const thresholdKo = `임계 ^VIX +${VOLATILITY_SPIKE_MIN_PCT["^VIX"]}% · ^OVX +${VOLATILITY_SPIKE_MIN_PCT["^OVX"]}%`;
  const thresholdEn = `threshold ^VIX +${VOLATILITY_SPIKE_MIN_PCT["^VIX"]}% · ^OVX +${VOLATILITY_SPIKE_MIN_PCT["^OVX"]}%`;

  const partsKo = [polyKo, kalshiKo, volKo].filter(Boolean);
  const partsEn = [polyEn, kalshiEn, volEn].filter(Boolean);

  const dataComplete =
    poly !== null &&
    matched !== null &&
    matched.length > 0 &&
    withMove !== null &&
    withMove.length > 0 &&
    stocks !== null;

  let detailKo: string;
  let detailEn: string;
  if (observed) {
    const trigKo = volTrigger && !marketTrigger ? ` (${thresholdKo})` : "";
    const trigEn = volTrigger && !marketTrigger ? ` (${thresholdEn})` : "";
    detailKo = `${partsKo.join(" · ")}${trigKo}`;
    detailEn = `${partsEn.join(" · ")}${trigEn}`;
  } else if (dataComplete) {
    detailKo = `${partsKo.join(" · ")} (수신 기준)`;
    detailEn = `${partsEn.join(" · ")} (received)`;
  } else {
    detailKo = `미관측 — ${partsKo.join(" · ")}`;
    detailEn = `Not observed — ${partsEn.join(" · ")}`;
  }

  const url = marketTrigger ? moved![0]!.m.url : null;

  return toCondition({
    id: "market-lead",
    observed,
    dataComplete,
    detailKo,
    detailEn,
    source: "Polymarket · Kalshi · Yahoo Finance(^VIX·^OVX)",
    url,
  });
}

/* ── 집계 ──────────────────────────────────────────────────── */

function evaluateFlashpoint(snapshot: PrepositioningSnapshot, fp: PreConflictFlashpoint): MilitaryPrepositioningRow {
  const conditions: PrepositioningConditionResult[] = [
    evalAirlift(snapshot, fp),
    evalMaritime(snapshot, fp),
    evalAirspaceEw(snapshot, fp),
    evalOfficialAdmin(snapshot, fp),
    evalMarketLead(snapshot, fp),
  ];
  const observedCount = conditions.filter((c) => c.observed).length;
  const unknownCount = conditions.filter((c) => c.status === "unknown").length;
  const clearCount = conditions.filter((c) => c.status === "clear").length;
  return {
    id: fp.id,
    nameKo: fp.nameKo,
    nameEn: fp.nameEn,
    placeKo: fp.placeKo,
    placeEn: fp.placeEn,
    lat: fp.lat,
    lng: fp.lng,
    observedCount,
    clearCount,
    unknownCount,
    conditions,
  };
}

/** 관측 조건이 많은 순서. 같으면 미관측이 적은 쪽, 그다음 관측 없음이 많은 쪽, 원래 화약고 순서. */
export function sortPrepositioningRows(
  rows: readonly MilitaryPrepositioningRow[],
): MilitaryPrepositioningRow[] {
  const order = new Map(PRECONFLICT_FLASHPOINTS.map((f, i) => [f.id, i]));
  return [...rows].sort(
    (a, b) =>
      b.observedCount - a.observedCount ||
      a.unknownCount - b.unknownCount ||
      b.clearCount - a.clearCount ||
      (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );
}

export function buildMilitaryPrepositioning(snapshot: PrepositioningSnapshot): MilitaryPrepositioningBoard {
  const rows = PRECONFLICT_FLASHPOINTS.map((fp) => evaluateFlashpoint(snapshot, fp));
  return {
    generatedAt: snapshot.now,
    windowHours: PRECONFLICT_WINDOW_HOURS,
    rows: sortPrepositioningRows(rows),
  };
}

/* ── 전쟁사 반례 대조 프리셋 ───────────────────────────────── */

export type PrepositioningWarHistoryPreset = {
  query: string;
  tags: WarHistorySignalTag[];
  noteKo: string;
  noteEn: string;
};

/** 사전 준비 신호와 늘 함께 놓는 기본 태그 — 봉쇄·집결·공중 타격. 불발 반례 3건(대만 1996·아브카이크 2019·솔레이마니 2020)이 모두 여기 걸린다. */
const BASE_WAR_HISTORY_TAGS: readonly WarHistorySignalTag[] = [
  "chokepoint_blockade",
  "troop_buildup",
  "air_missile_strike",
];

const CONDITION_WAR_HISTORY_TAGS: Record<PrepositioningConditionId, readonly WarHistorySignalTag[]> = {
  "airlift-logistics": ["troop_buildup", "expeditionary_supply"],
  "maritime-chokepoint": ["chokepoint_blockade", "troop_buildup"],
  "airspace-ew": ["air_missile_strike", "gray_zone"],
  "official-admin": ["troop_buildup", "sanction_export_control"],
  "market-lead": ["energy_shock"],
};

/**
 * 화약고별 전쟁사 대조에 늘 곁들이는 신호 태그.
 * 관측 조건에서 파생하는 태그와 별개로, 그 지역의 전형적 충돌 양식을 먼저 붙인다.
 */
const FLASHPOINT_WAR_HISTORY_TAGS: Readonly<Record<string, readonly WarHistorySignalTag[]>> = {
  "fp-cuba-caribbean": ["chokepoint_blockade", "troop_buildup", "air_missile_strike"],
  "fp-red-sea-bab-el-mandeb": ["chokepoint_blockade", "energy_shock", "gray_zone"],
  "fp-suwalki-kaliningrad": ["alliance_tripwire", "gray_zone"],
  "fp-greenland-giuk": ["chokepoint_blockade", "gray_zone"],
  "fp-panama-canal": ["chokepoint_blockade", "sanction_export_control"],
  "fp-east-china-sea": ["alliance_tripwire", "gray_zone"],
  "fp-kashmir-loc": ["nuclear_brinkmanship", "gray_zone"],
  "fp-south-caucasus": ["chokepoint_blockade", "gray_zone"],
  "fp-belarus-north": ["troop_buildup", "nuclear_brinkmanship"],
  "fp-drc-great-lakes": ["sanction_export_control", "expeditionary_supply"],
  "fp-central-asia-caspian": ["energy_shock", "sanction_export_control"],
};

/**
 * 화약고 상세의 「전쟁사 반례 대조」 버튼이 WarHistoryAnalogModal에 넘기는 프리셋.
 * 관측된 조건에서 파생한 신호 태그를 더하되, 확전 사례와 불발·되돌림 반례가 함께 걸리도록
 * 기본 태그(봉쇄·집결·공중 타격)를 항상 포함한다.
 */
export function warHistoryPresetForFlashpoint(
  row: MilitaryPrepositioningRow,
  lang: "ko" | "en",
): PrepositioningWarHistoryPreset {
  const set = new Set<WarHistorySignalTag>(BASE_WAR_HISTORY_TAGS);
  for (const tag of FLASHPOINT_WAR_HISTORY_TAGS[row.id] ?? []) set.add(tag);
  for (const c of row.conditions) {
    if (!c.observed) continue;
    for (const tag of CONDITION_WAR_HISTORY_TAGS[c.id]) set.add(tag);
  }
  const tags = WAR_HISTORY_TAG_ORDER.filter((tag) => set.has(tag));
  const query =
    lang === "en"
      ? `${row.nameEn} · pre-positioning checklist ${row.observedCount}/5 observed`
      : `${row.nameKo} · 사전 준비 체크리스트 ${row.observedCount}/5 관측`;
  return {
    query,
    tags,
    noteKo: `${row.nameKo} 사전 준비 ${row.observedCount}/5 관측 기준 · 확전 사례와 불발·되돌림 반례를 나란히 비교`,
    noteEn: `${row.nameEn} pre-positioning checklist ${row.observedCount}/5 observed · escalated cases vs de-escalated counter-cases`,
  };
}
