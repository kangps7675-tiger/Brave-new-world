/**
 * 물리 신호 속보 — 센서가 «평소와 다른 것»을 잡았을 때 상단 Flash로 알린다.
 *
 * 대상(모두 무료 공개 자료, 추가 유료 API 0원):
 *  - GPS 재밍 급증 — `/api/gps-jam`의 실시간 급증 권역(어제 기준선 대비 +20%p 이상)
 *  - 위성 열점(FIRMS) — `/api/layers/energy-anomalies`의 시설 반경 열점 (FRP 100MW 이상만)
 *  - 0~5km 천층 지진 — USGS 최근 24시간(2.5 피드) 가운데 깊이 0~5km·규모 4.0 이상, 지진 유형만
 *  - 항공기 비상 스쿽 — `/api/adsb-emergency`의 7700/7600/7500
 *  - 에너지 시설 이상 — 지진·열점이 에너지 시설 반경 안에 잡힌 것
 *  - 전력망·BGP 장애 — `gridBgpFlash`가 전환을 잡고 이 모듈이 물리 신호 정보를 붙인다
 *
 * 지키는 것 — 단정하지 않는다.
 *  - 문구는 «원인 미확인 · 물리 신호 급증»을 앞세우고, 센서가 실제로 본 값만 적는다.
 *  - 평시 가동(플레어·반도체 공장 풀가동 같은 산업 열원)은 오탐으로 거른다(FRP 100MW 문턱,
 *    훈련/폭발 유형 제외, 저정밀 표본 없는 소규모 재밍 제외).
 *  - 참고 노출 자산은 `assetSignalLink`의 프로필로 «구조적·지리적으로 직접 닿는» 것만 붙인다.
 *    뚜렷한 연결이 없으면 자산 칩을 아예 만들지 않는다. 인과는 단정하지 않는다.
 *  - 같은 지역·사건·센서 이상은 `physicalFlashMemory`의 영속 키로 한 번만 울린다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { assetsLinkedToSubjects, type AssetClassId } from "@/lib/assetSignalLink";
import { emergencySquawkMeaning, isEmergencySquawk, normalizeSquawk } from "@/lib/adsbEmergency";
import { qualifyingEnergyEvidence, type EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import type { EnergyAnomaly, UsgsQuake } from "@/lib/energyAnomaly";
import type { FlashAlertInput, PhysicalAnomalyFlashInfo } from "@/lib/flashAlert";
import type { SurgeZone } from "@/lib/gpsJamRealtime";
import { COUNTRY_SUBJECT_IDS } from "@/lib/marketLeadLag";
import { isSubjectId, matchKeywordIds } from "@/lib/polymarket/keywords";
import type { PowerGridAlertKind, PowerGridMarket, PowerGridThresholds } from "@/lib/powerGrid";
import type { BgpAnomalyKind, BgpCountrySnapshot } from "@/lib/bgpRouting";
import { normalizeSignalBaseline } from "@/lib/signalBaseline";
import { bgpFocusForCountry, powerFocusForMarket } from "@/lib/facilityFocus";
import {
  NUCLEAR_SEISMIC_SIGNAL_TEXT,
  nuclearTestSiteSeismicSignal,
} from "@/lib/globalMissileWatch";

/** 배너·수신함이 그대로 쓰는 사실 경계 문구 */
export const PHYSICAL_SIGNAL_CAVEAT = {
  ko: "원인 미확인 · 물리 신호 급증",
  en: "Cause unconfirmed · physical signal surge",
} as const;

/** 참고 노출 자산에 붙는 경계 문구 — 인과를 단정하지 않는다 */
export const PHYSICAL_ASSET_CAVEAT = {
  ko: "참고 노출 자산 · 직접 인과 미확인",
  en: "Reference exposure only · direct causation unconfirmed",
} as const;

/** GPS 재밍 급증으로 보는 최소 표본 수(너무 적은 표본의 우연한 저정밀을 거른다) */
export const GPS_SURGE_MIN_TOTAL = 5;
/** GPS 재밍 급증으로 보는 최소 어제 기준선 대비 상승(%p) */
export const GPS_SURGE_MIN_DELTA_PP = 20;
const HOUR_MS = 3_600_000;

/** 위성 열점 속보 최소 FRP(MW) — 평시 정유소 플레어(최대 ~16MW)와 산업 열원을 거른다 */
export const FIRMS_FLASH_MIN_FRP = 100;
/** 위성 열점 속보로 올리는 최대 관측 나이 — 하루 넘게 묵은 화소를 "방금 발생"으로 울리지 않는다 */
export const FIRMS_FLASH_MAX_AGE_MS = 24 * HOUR_MS;
/** 천층 지진으로 보는 깊이 상한(km) */
export const SHALLOW_QUAKE_MAX_DEPTH_KM = 5;
/** 천층 지진 속보 최소 규모 — 작은 채석장 발파·미소 지진을 거른다 */
export const SHALLOW_QUAKE_MIN_MAG = 4.0;
/** 항공기 비상 스쿽 가운데 물리 속보로 올리는 코드 */
export const SQUAWK_FLASH_CODES = ["7700", "7600", "7500"] as const;

type RegionBox = {
  id: string;
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
  subjects: readonly string[];
};

/**
 * 전략적으로 자산 프로필에 직접 걸리는 권역 상자.
 * 상자 밖이면 이름 글(place·zone name)에서 잡히는 주체 키워드만 쓴다 — 억지로 지역을 만들지 않는다.
 */
const REGION_BOXES: readonly RegionBox[] = [
  {
    id: "hormuz",
    latMin: 22,
    latMax: 31,
    lngMin: 47,
    lngMax: 61,
    subjects: ["hormuz", "iran", "qatar", "saudi", "uae", "oman", "kuwait", "bahrain", "iraq"],
  },
  {
    id: "red-sea",
    latMin: 10,
    latMax: 30,
    lngMin: 31,
    lngMax: 45,
    subjects: ["bab-el-mandeb", "red-sea", "yemen", "houthi", "suez", "egypt", "saudi"],
  },
  {
    id: "taiwan",
    latMin: 19,
    latMax: 27,
    lngMin: 116,
    lngMax: 124,
    subjects: ["taiwan-strait", "taiwan", "china"],
  },
  {
    id: "korea",
    latMin: 33,
    latMax: 43,
    lngMin: 123,
    lngMax: 132,
    subjects: ["north-korea", "south-korea"],
  },
  {
    id: "black-sea",
    latMin: 40,
    latMax: 48,
    lngMin: 26,
    lngMax: 42,
    subjects: ["black-sea", "ukraine", "russia", "turkey"],
  },
  {
    id: "japan",
    latMin: 30,
    latMax: 46,
    lngMin: 129,
    lngMax: 146,
    subjects: ["japan"],
  },
];

/** 좌표·이름 글에서 주체 id를 모은다 — 상자 + 핵심어만, 없으면 빈 배열 */
export function subjectsForPoint(
  lat: number | null | undefined,
  lng: number | null | undefined,
  hint?: string | null,
): string[] {
  const out = new Set<string>();
  if (typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)) {
    for (const box of REGION_BOXES) {
      if (lat >= box.latMin && lat <= box.latMax && lng >= box.lngMin && lng <= box.lngMax) {
        for (const id of box.subjects) out.add(id);
      }
    }
  }
  if (hint && hint.trim()) {
    for (const id of matchKeywordIds(hint)) {
      if (isSubjectId(id)) out.add(id);
    }
  }
  return [...out];
}

function subjectsForCountry(countryCode: string | null | undefined, hint?: string | null): string[] {
  const out = new Set<string>();
  const code = typeof countryCode === "string" ? countryCode.trim().toUpperCase() : "";
  const mapped = code ? COUNTRY_SUBJECT_IDS[code] : null;
  if (mapped) out.add(mapped);
  if (hint && hint.trim()) {
    for (const id of matchKeywordIds(hint)) {
      if (isSubjectId(id)) out.add(id);
    }
  }
  return [...out];
}

const NO_DIRECT_ASSET_CLASSES: readonly AssetClassId[] = [];
const OIL_CLASSES: readonly AssetClassId[] = ["oil", "vol-oil"];
const GAS_CLASSES: readonly AssetClassId[] = ["gas"];
/** 전력·BGP 장애의 원자재·환율·변동성 자산 묶음 — 방산·반도체 주식은 붙이지 않는다 */
const MACRO_CLASSES: readonly AssetClassId[] = [
  "oil",
  "gas",
  "metals",
  "copper",
  "grains",
  "fx-usd",
  "fx-eur",
  "fx-gbp",
  "fx-krw",
  "fx-china",
  "fx-ils",
  "vol-oil",
  "vol-gold",
  "vol-broad",
];
/** 사이버보안 산업군 참고 티커 — 전력망·BGP 장애에 먼저 붙여 최대 2개까지 보여 준다 */
const CYBER_CLASSES: readonly AssetClassId[] = ["cyber"];

function linkedAssets(
  subjects: readonly string[],
  options: { kinds?: readonly string[]; classes?: readonly AssetClassId[]; max?: number } = {},
): string[] {
  if (subjects.length === 0) return [];
  if (options.classes && options.classes.length === 0) return [];
  return assetsLinkedToSubjects(subjects, { max: 4, ...options }).map((link) => link.symbol);
}

function signedPct(value: number): string {
  const abs = Math.abs(value).toFixed(1);
  return value > 0 ? `+${abs}%` : value < 0 ? `−${abs}%` : "0.0%";
}

function signedPp(value: number): string {
  const abs = Math.abs(value).toFixed(0);
  return value > 0 ? `+${abs}%p` : value < 0 ? `−${abs}%p` : "0%p";
}

function coordText(lat: number, lng: number): string {
  return `${lat.toFixed(1)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lng).toFixed(1)}°${lng >= 0 ? "E" : "W"}`;
}

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/* ───────────────────────── GPS 재밍 급증 ───────────────────────── */

export type GpsJamFlashPayload = {
  surgeZones?: SurgeZone[] | null;
  mode?: string | null;
};

/**
 * 실시간 급증 권역 → 물리 신호 Flash 입력.
 * 소규모 표본(5대 미만)·기준선 대비 20%p 미만은 오탐으로 거른다.
 */
export function buildGpsJamFlashInputs(payload: GpsJamFlashPayload | null | undefined, nowMs: number): FlashAlertInput[] {
  const zones = Array.isArray(payload?.surgeZones) ? payload!.surgeZones : [];
  const picked = zones
    .filter(
      (zone) =>
        zone &&
        finite(zone.lat) &&
        finite(zone.lng) &&
        finite(zone.deltaPp) &&
        finite(zone.total) &&
        finite(zone.bad) &&
        zone.total >= GPS_SURGE_MIN_TOTAL &&
        zone.deltaPp >= GPS_SURGE_MIN_DELTA_PP,
    )
    .sort((a, b) => b.deltaPp - a.deltaPp)
    .slice(0, 2);

  return picked.map((zone) => {
    const nameKo = zone.name?.trim() || coordText(zone.lat, zone.lng);
    const nameEn = zone.nameEn?.trim() || nameKo;
    const dedupKey = `gpsjam:${zone.hex}`;
    const subjects = subjectsForPoint(zone.lat, zone.lng, `${zone.name ?? ""} ${zone.nameEn ?? ""}`);
    const relatedAssets = linkedAssets(subjects, { max: 4 });
    const ratioPct = Math.round((zone.ratio ?? 0) * 100);
    const factKo = `${nameKo}에서 실시간 항공기 ${zone.total}대 중 ${zone.bad}대가 저정밀(NIC/NACp ${ratioPct}%) — 어제 기준선 대비 ${signedPp(zone.deltaPp)}. 재밍인지 다른 원인인지는 미확인.`;
    const factEn = `${nameEn}: ${zone.bad} of ${zone.total} live aircraft showed low navigation accuracy (NIC/NACp ${ratioPct}%), ${signedPp(zone.deltaPp)} vs yesterday's baseline. Jamming or another cause is unconfirmed.`;
    const info: PhysicalAnomalyFlashInfo = {
      kind: "gps-jam",
      sensor: "adsb.lol NIC/NACp · GPSJam",
      sensorKo: "ADS-B NIC/NACp · GPSJam",
      sensorEn: "ADS-B NIC/NACp · GPSJam",
      dedupKey,
      factKo,
      factEn,
      relatedAssets,
      sourceUrl: "https://gpsjam.org/",
      baseline: normalizeSignalBaseline((zone as { baseline?: unknown }).baseline),
    };
    return {
      kind: "breaking" as const,
      category: "flash" as const,
      title: `${PHYSICAL_SIGNAL_CAVEAT.ko} — ${nameKo} GPS 재밍 급증 (${signedPp(zone.deltaPp)})`,
      text: factKo,
      source: "GPSJam · adsb.lol",
      lat: zone.lat,
      lng: zone.lng,
      at: nowMs,
      physicalAnomaly: info,
    };
  });
}

/* ───────────────────────── 위성 열점·에너지 시설·천층 지진 ───────────────────────── */

export type EnergyAnomalyFlashPayload = {
  ok?: boolean;
  anomalies?: EnergyAnomaly[] | null;
  shallowQuakes?: UsgsQuake[] | null;
  /** USGS M2.5 천층 피드를 받았는가 — false면 빈 shallowQuakes는 「0건」이 아니라 「미확인」 */
  shallowAvailable?: boolean;
};

/**
 * 평시 가동·산업 열원 오탐 거르기.
 *  - 위성 열점: FRP 100MW 미만(정유소 평시 플레어는 최대 ~16MW) 또는 해저케이블 거점은 버린다.
 *  - 반도체 공장 풀가동 같은 산업 열원은 ENERGY_FACILITIES(에너지 시설) 목록에 없어 애초에 오지 않는다.
 */
export function passesThermalGuard(anomaly: EnergyAnomaly): boolean {
  if (anomaly.kind !== "thermal") return false;
  if (anomaly.facilityType === "subsea-cable") return false;
  if (!finite(anomaly.magnitudeOrFrp)) return false;
  return anomaly.magnitudeOrFrp >= FIRMS_FLASH_MIN_FRP;
}

/** 0~5km 천층 지진인가 — 지진 유형만, 폭발·채석장 발파는 거른다 */
export function isShallowQuakeFlashCandidate(quake: UsgsQuake): boolean {
  if (!quake || !finite(quake.lat) || !finite(quake.lng) || !finite(quake.mag)) return false;
  if (quake.type && quake.type.trim().toLowerCase() !== "earthquake") return false;
  if (!finite(quake.depthKm)) return false;
  if (quake.depthKm < 0 || quake.depthKm > SHALLOW_QUAKE_MAX_DEPTH_KM) return false;
  return quake.mag >= SHALLOW_QUAKE_MIN_MAG;
}

const OIL_FACILITY_TYPES = new Set(["refinery", "oil-terminal", "export-port"]);

function facilityAssetClasses(anomaly: EnergyAnomaly): readonly AssetClassId[] {
  if (anomaly.facilityType === "nuclear") return NO_DIRECT_ASSET_CLASSES;
  if (anomaly.facilityType === "subsea-cable") return NO_DIRECT_ASSET_CLASSES;
  if (anomaly.facilityType === "lng-terminal") return GAS_CLASSES;
  if (OIL_FACILITY_TYPES.has(anomaly.facilityType)) return OIL_CLASSES;
  return NO_DIRECT_ASSET_CLASSES;
}

function buildFacilityFlashInput(
  anomaly: EnergyAnomaly,
  nowMs: number,
  kind: "firms-thermal" | "energy-facility",
  evidence: readonly EnergyFlashNewsItem[] = [],
): FlashAlertInput | null {
  if (!anomaly || !finite(anomaly.lat) || !finite(anomaly.lng)) return null;
  const isThermal = anomaly.kind === "thermal";
  if (isThermal && !passesThermalGuard(anomaly)) return null;
  if (!isThermal && anomaly.kind !== "seismic") return null;

  const names = `${anomaly.facilityName} ${anomaly.facilityNameKo}`;
  const subjects = subjectsForCountry(anomaly.countryCode, names);
  const classes = facilityAssetClasses(anomaly);
  const relatedAssets = linkedAssets(subjects, { classes, max: 4 });

  const facKo = anomaly.facilityNameKo || anomaly.facilityName;
  const facEn = anomaly.facilityName || anomaly.facilityNameKo;
  const lat = isThermal ? anomaly.eventLat : anomaly.eventLat;
  const lng = isThermal ? anomaly.eventLng : anomaly.eventLng;

  let factKo: string;
  let factEn: string;
  let titleKo: string;
  if (isThermal) {
    // FIRMS 24h CSV에는 수십 시간 묵은 화소가 섞인다 — 실제 관측 시각을 적고, 오래된 화소는 속보로 울리지 않는다
    const observedMs = Date.parse(anomaly.occurredAt);
    if (!Number.isFinite(observedMs)) return null;
    const ageMs = nowMs - observedMs;
    if (ageMs > FIRMS_FLASH_MAX_AGE_MS || ageMs < -HOUR_MS) return null;
    const observedText = `${anomaly.occurredAt.slice(0, 16).replace("T", " ")} UTC`;
    factKo = `${facKo} 반경 ${anomaly.distanceKm}km 안 위성 열점 FRP ${anomaly.magnitudeOrFrp}MW (관측 ${observedText}, 기준 ${FIRMS_FLASH_MIN_FRP}MW). 화재·플레어·가동 중 어느 것인지는 미확인.`;
    factEn = `Satellite thermal hotspot FRP ${anomaly.magnitudeOrFrp}MW within ${anomaly.distanceKm} km of ${facEn} (observed ${observedText}, threshold ${FIRMS_FLASH_MIN_FRP}MW). Whether it is fire, flare, or operations is unconfirmed.`;
    titleKo = `${PHYSICAL_SIGNAL_CAVEAT.ko} — ${facKo} 인근 위성 열점 ${anomaly.magnitudeOrFrp}MW`;
  } else {
    factKo = `${facKo} 반경 ${anomaly.distanceKm}km 안 USGS 지진 규모 ${anomaly.magnitudeOrFrp}(${anomaly.occurredAt.slice(0, 16).replace("T", " ")} UTC). 자연 지진인지 다른 원인인지는 미확인.`;
    factEn = `USGS magnitude ${anomaly.magnitudeOrFrp} within ${anomaly.distanceKm} km of ${facEn} (${anomaly.occurredAt.slice(0, 16).replace("T", " ")} UTC). Natural quake or another cause is unconfirmed.`;
    titleKo = `${PHYSICAL_SIGNAL_CAVEAT.ko} — ${facKo} 인근 지진 M${anomaly.magnitudeOrFrp}`;
  }

  const dedupKey = isThermal ? `firms:${anomaly.facilityId}` : `usgs-quake:${anomaly.id.split(":")[1] ?? anomaly.id}`;
  const info: PhysicalAnomalyFlashInfo = {
    kind: isThermal ? "firms-thermal" : kind,
    sensor: isThermal ? "NASA FIRMS VIIRS" : "USGS",
    sensorKo: isThermal ? "NASA FIRMS 위성 열점" : "USGS 지진",
    sensorEn: isThermal ? "NASA FIRMS thermal" : "USGS earthquake",
    dedupKey,
    factKo,
    factEn,
    relatedAssets,
    sourceUrl: anomaly.sourceUrl,
    baseline: normalizeSignalBaseline(anomaly.baseline),
  };
  return {
    kind: "breaking",
    category: "flash",
    title: titleKo,
    text: factKo,
    source: isThermal ? "NASA FIRMS" : "USGS",
    lat,
    lng,
    at: nowMs,
    physicalAnomaly: info,
    // 에너지 시설 이상은 «확인된 트리거 속보»(공격·사보타주·Tier-1 운영 이상 등)를 동반할 때만
    // Flash로 선다 — 동반 속보가 없으면 pushFlashAlert의 에너지 게이트가 막는다.
    ...(evidence.length > 0 ? { evidence } : {}),
  };
}

/**
 * 에너지 시설 이상(열점·시설 반경 지진) + 전 지구 천층 지진 → 물리 신호 Flash 입력.
 * 시설 반경 지진과 전 지구 천층 지진은 같은 사건이면 같은 영속 키(`usgs-quake:…`)로 한 번만 울린다.
 *
 * `opts.evidenceNews`는 같은 시각창의 최근 속보 목록이다. 그 가운데 트리거 키워드 + 신뢰 출처를
 * 갖춘 것만 에너지 시설 입력에 «동반 속보»로 붙는다(에너지 Flash 게이트가 이걸 보고 통과시킨다).
 * 천층 지진(전 지구)은 에너지 시설 이상이 아니므로 이 게이트와 무관하다.
 */
export function buildEnergyAnomalyFlashInputs(
  payload: EnergyAnomalyFlashPayload | null | undefined,
  nowMs: number,
  opts?: { evidenceNews?: readonly EnergyFlashNewsItem[] | null },
): FlashAlertInput[] {
  if (!payload || payload.ok !== true) return [];
  const inputs: FlashAlertInput[] = [];
  const evidence = qualifyingEnergyEvidence(opts?.evidenceNews, nowMs);

  const anomalies = Array.isArray(payload.anomalies) ? payload.anomalies : [];
  for (const anomaly of anomalies) {
    if (!anomaly || typeof anomaly !== "object") continue;
    if (anomaly.kind === "thermal") {
      const input = buildFacilityFlashInput(anomaly, nowMs, "firms-thermal", evidence);
      if (input) inputs.push(input);
    } else if (anomaly.kind === "seismic") {
      // 깊이 0~5km 천층 지진만 — 깊은 지진은 지표 물리 신호가 아니다
      // (EnergyAnomaly에는 깊이가 없으므로 전 지구 천층 피드와 중복 키로 한 번만 울리도록 둔다)
      const input = buildFacilityFlashInput(anomaly, nowMs, "energy-facility", evidence);
      if (input && anomaly.magnitudeOrFrp >= 5.0) inputs.push(input);
    }
  }

  const shallow = Array.isArray(payload.shallowQuakes) ? payload.shallowQuakes : [];
  for (const quake of shallow) {
    // 핵실험장 · 핵시설 반경의 천발 지진(깊이 0~2km · 규모 4.0+) — 일반 천층 지진과 달리 별도 관측 신호로 표시한다.
    // 「지진파 포착 · 핵실험 여부 공식 확인 대기」까지만 말하고 핵실험 여부는 단정하지 않는다.
    const nuclear = nuclearTestSiteSeismicSignal({
      id: quake.id,
      mag: quake.mag,
      depthKm: quake.depthKm,
      timeMs: quake.timeMs,
      lat: quake.lat,
      lng: quake.lng,
      place: quake.place,
      url: quake.url,
      type: quake.type,
    });
    if (nuclear) {
      const subjects = subjectsForPoint(quake.lat, quake.lng, quake.place);
      const relatedAssets = linkedAssets(subjects, { max: 4 });
      const depth = quake.depthKm != null ? `${quake.depthKm.toFixed(1)}km` : "깊이 미상";
      const info: PhysicalAnomalyFlashInfo = {
        kind: "nuclear-site-seismic",
        sensor: "USGS",
        sensorKo: "USGS 핵실험장 천발 지진",
        sensorEn: "USGS nuclear-site shallow seismic",
        dedupKey: nuclear.dedupeKey,
        factKo: nuclear.factKo,
        factEn: nuclear.factEn,
        relatedAssets,
        sourceUrl: quake.url ?? `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(quake.id)}`,
      };
      inputs.push({
        kind: "breaking",
        category: "flash",
        title: `${NUCLEAR_SEISMIC_SIGNAL_TEXT.ko} — ${nuclear.site.nameKo} 인근 M${quake.mag.toFixed(1)} (${depth})`,
        text: nuclear.factKo,
        source: "USGS",
        lat: quake.lat,
        lng: quake.lng,
        at: nowMs,
        physicalAnomaly: info,
      });
      continue;
    }
    if (!isShallowQuakeFlashCandidate(quake)) continue;
    const nameKo = quake.place?.trim() || coordText(quake.lat, quake.lng);
    const nameEn = quake.place?.trim() || coordText(quake.lat, quake.lng);
    const subjects = subjectsForPoint(quake.lat, quake.lng, quake.place);
    const relatedAssets = linkedAssets(subjects, { max: 4 });
    const depth = quake.depthKm != null ? `${quake.depthKm.toFixed(1)}km` : "깊이 미상";
    const observedText = `${new Date(quake.timeMs).toISOString().slice(0, 16).replace("T", " ")} UTC`;
    const factKo = `${nameKo} 규모 ${quake.mag.toFixed(1)} · 깊이 ${depth} 천층 지진(USGS, 관측 ${observedText}). 자연 지진인지 폭발 등 다른 원인인지는 미확인.`;
    const factEn = `M${quake.mag.toFixed(1)} shallow quake at ${nameEn}, depth ${depth} (USGS, observed ${observedText}). Natural quake or another cause such as an explosion is unconfirmed.`;
    const info: PhysicalAnomalyFlashInfo = {
      kind: "shallow-quake",
      sensor: "USGS",
      sensorKo: "USGS 천층 지진",
      sensorEn: "USGS shallow quake",
      dedupKey: `usgs-quake:${quake.id}`,
      factKo,
      factEn,
      relatedAssets,
      sourceUrl: quake.url ?? `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(quake.id)}`,
    };
    inputs.push({
      kind: "breaking",
      category: "flash",
      title: `${PHYSICAL_SIGNAL_CAVEAT.ko} — ${nameKo} 천층 지진 M${quake.mag.toFixed(1)} (${depth})`,
      text: factKo,
      source: "USGS",
      lat: quake.lat,
      lng: quake.lng,
      at: nowMs,
      physicalAnomaly: info,
    });
  }
  return inputs;
}

/* ───────────────────────── 항공기 비상 신호 ───────────────────────── */

export type AdsbEmergencyFlashPayload = {
  aircraft?: Array<{
    hex?: string | null;
    callsign?: string | null;
    squawk?: string | null;
    lat?: number | null;
    lng?: number | null;
    altitude?: number | null;
    type?: string | null;
  }> | null;
};

export function buildAdsbEmergencyFlashInputs(
  payload: AdsbEmergencyFlashPayload | null | undefined,
  nowMs: number,
): FlashAlertInput[] {
  const list = Array.isArray(payload?.aircraft) ? payload!.aircraft : [];
  const inputs: FlashAlertInput[] = [];
  const seen = new Set<string>();
  for (const ac of list) {
    if (!ac) continue;
    const squawk = normalizeSquawk(ac.squawk);
    if (!squawk || !isEmergencySquawk(squawk)) continue;
    if (!(SQUAWK_FLASH_CODES as readonly string[]).includes(squawk)) continue;
    if (!finite(ac.lat) || !finite(ac.lng)) continue;
    const hex = (ac.hex ?? "").trim() || `pos-${ac.lat.toFixed(2)}-${ac.lng.toFixed(2)}`;
    const dedupKey = `squawk:${hex}:${squawk}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    const label = ac.callsign?.trim() || hex;
    const meaningKo = emergencySquawkMeaning(squawk, true);
    const meaningEn = emergencySquawkMeaning(squawk, false);
    const subjects = subjectsForPoint(ac.lat, ac.lng, null);
    const relatedAssets = linkedAssets(subjects, { max: 4 });
    const alt = finite(ac.altitude) ? ` · 고도 ${Math.round(ac.altitude).toLocaleString("en-US")}ft` : "";
    const factKo = `${label} 항공기 스쿽 ${squawk} (${meaningKo}) · ${coordText(ac.lat, ac.lng)}${alt}. 사유는 코드에 담기지 않아 미확인.`;
    const factEn = `Aircraft ${label} squawking ${squawk} (${meaningEn}) at ${coordText(ac.lat, ac.lng)}${alt}. The reason is not carried in the code.`;
    const info: PhysicalAnomalyFlashInfo = {
      kind: "adsb-emergency",
      sensor: "adsb.lol",
      sensorKo: "ADS-B 비상 스쿽",
      sensorEn: "ADS-B emergency squawk",
      dedupKey,
      factKo,
      factEn,
      relatedAssets,
      sourceUrl: "https://adsb.lol/",
    };
    inputs.push({
      kind: "breaking",
      category: "flash",
      title: `${PHYSICAL_SIGNAL_CAVEAT.ko} — 항공기 비상 스쿽 ${squawk} (${label})`,
      text: factKo,
      source: "adsb.lol",
      lat: ac.lat,
      lng: ac.lng,
      at: nowMs,
      physicalAnomaly: info,
    });
  }
  return inputs;
}

/* ───────────────────────── 전력망·BGP (gridBgpFlash가 부른다) ───────────────────────── */

const POWER_SUBJECTS: Record<string, readonly string[]> = {
  uk: ["united-kingdom", "europe"],
  de: ["germany", "europe"],
};

/** 전력 도매가 경보 → 물리 신호 정보. 자산은 전력 프로필(power)과 직접 닿는 것만. */
export function buildPowerPhysicalInfo(
  market: PowerGridMarket,
  kind: PowerGridAlertKind,
  thresholds: PowerGridThresholds,
): PhysicalAnomalyFlashInfo {
  const nameKo = market.id === "uk" ? "영국" : market.id === "de" ? "독일" : market.nameKo;
  const nameEn = market.id === "uk" ? "United Kingdom" : market.id === "de" ? "Germany" : market.nameEn;
  const price = `${market.currency === "GBP" ? "£" : "€"}${market.price.toFixed(2)}/MWh`;
  const change = finite(market.change24hPct) ? `24시간 ${signedPct(market.change24hPct)}` : "";
  const limit = market.id === "uk" ? thresholds.ukSpikeGbp : thresholds.deSpikeEur;
  const whatKo =
    kind === "negative"
      ? `전력 도매가 마이너스 ${price}`
      : kind === "spike"
        ? `전력 도매가 ${price} · ${market.currency === "GBP" ? "£" : "€"}${limit} 초과`
        : `전력 도매가 24시간 ${change || "변동"} · ${price}`;
  const whatEn =
    kind === "negative"
      ? `negative wholesale power price ${price}`
      : kind === "spike"
        ? `wholesale power price ${price}, above ${limit}`
        : `wholesale power price ${price}, ${change || "moved"} over 24h`;
  const subjects = POWER_SUBJECTS[market.id] ?? ["europe"];
  const cyberAssets = linkedAssets(subjects, { kinds: ["power"], classes: CYBER_CLASSES, max: 1 });
  const macroAssets = linkedAssets(subjects, { kinds: ["power"], classes: MACRO_CLASSES, max: 3 });
  const relatedAssets = [...new Set([...cyberAssets, ...macroAssets])].slice(0, 4);
  // 배너를 누르면 지구본이 날아갈 곳 — 도시가 아니라 발전소(시설명을 문구에도 적는다)
  const focus = powerFocusForMarket(market.id);
  const focusKo = focus ? ` 지도 초점: ${focus.nameKo}.` : "";
  const focusEn = focus ? ` Map focus: ${focus.nameEn}.` : "";
  return {
    kind: "power-grid",
    sensor: market.sourceName || "power exchange",
    sensorKo: `${nameKo} 전력 도매가(${market.sourceName || "전력거래소"})`,
    sensorEn: `${nameEn} wholesale power (${market.sourceName || "power exchange"})`,
    dedupKey: `power:${market.id}:${kind}`,
    factKo: `${nameKo} ${whatKo}. 원인이 수요·공급·설비 어느 쪽인지는 미확인.${focusKo}`,
    factEn: `${nameEn} ${whatEn}. Whether demand, supply, or equipment caused it is unconfirmed.${focusEn}`,
    relatedAssets,
    sourceUrl: market.sourceUrl ?? null,
  };
}

/** BGP 이상 → 물리 신호 정보. 자산은 국가 주체에 직접 닿는 원자재·환율만(방산·주식은 붙이지 않는다). */
export function buildBgpPhysicalInfo(
  snapshot: BgpCountrySnapshot,
  kind: BgpAnomalyKind,
): PhysicalAnomalyFlashInfo {
  const label =
    kind === "prefix-drop" ? "BGP 프리픽스 감소" : kind === "prefix-surge" ? "BGP 프리픽스 급증" : "BGP ASN 수 변화";
  const labelEn =
    kind === "prefix-drop" ? "BGP prefix drop" : kind === "prefix-surge" ? "BGP prefix surge" : "BGP ASN count change";
  const subjects = subjectsForCountry(snapshot.code, `${snapshot.nameEn} ${snapshot.nameKo}`);
  const cyberAssets = linkedAssets(subjects, { classes: CYBER_CLASSES, max: 2 });
  const macroAssets = linkedAssets(subjects, { classes: MACRO_CLASSES, max: 4 });
  const relatedAssets = [...new Set([...cyberAssets, ...macroAssets])].slice(0, 4);
  // 배너를 누르면 지구본이 날아갈 곳 — 수도 도심이 아니라 그 나라의 핵심 통신 거점
  const focus = bgpFocusForCountry(snapshot.code);
  const focusKo = focus ? ` 지도 초점: ${focus.nameKo}.` : "";
  const focusEn = focus ? ` Map focus: ${focus.nameEn}.` : "";
  return {
    kind: "bgp",
    sensor: "RIPEstat RIS",
    sensorKo: "RIPEstat BGP 집계",
    sensorEn: "RIPEstat BGP stats",
    dedupKey: `bgp:${snapshot.code}:${kind}`,
    factKo: `${snapshot.nameKo} ${label} · IPv4 ${Math.round(snapshot.v4).toLocaleString("en-US")} · ASN ${Math.round(snapshot.asns).toLocaleString("en-US")}. 원인이 단절·재라우팅·집계 변동인지는 미확인.${focusKo}`,
    factEn: `${snapshot.nameEn}: ${labelEn} · IPv4 ${Math.round(snapshot.v4).toLocaleString("en-US")} · ASN ${Math.round(snapshot.asns).toLocaleString("en-US")}. Outage, rerouting, or counting change is unconfirmed.${focusEn}`,
    relatedAssets,
    sourceUrl: snapshot.sourceUrl ?? "https://stat.ripe.net/",
  };
}

/** 테스트·다른 모듈이 쓰는 시간 창 상수 */
export const SHALLOW_QUAKE_LOOKBACK_MS = 24 * HOUR_MS;
