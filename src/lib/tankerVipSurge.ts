/**
 * 공중급유기·VIP 정부기 이상 집결 신호.
 *
 * 군용기 피드(`/api/adsb-mil`)에 실려 오는 기체 가운데 급유기와 정부 전용기만 골라
 * 두 갈래로 센다.
 *  1) 전략 권역(`TANKER_VIP_SURGE_REGIONS`) — 중동·홍해·동지중해·흑해·한반도·오키나와·괌.
 *     예전부터 쓰던 7개 상자. 급유기 3대 이상, VIP 2대 이상, 합산 4대 이상.
 *  2) 전역 클러스터 — 권역 밖은 좌표 거리(기본 700 km)로 묶는다. 하드코딩된 나라·상자가 없는 대신
 *     문턱을 더 높게 잡는다. 급유기 6대 이상, 또는 급유기 4대 이상이 같은 방향(±45°)으로 수렴,
 *     VIP 3대 이상, 합산 8대 이상. 미국 본토처럼 평시에도 급유기가 늘 떠 있는 곳에서
 *     방향이 흩어진 4~5대가 하루 종일 헛경보를 내지 않게 하려는 것이다.
 *
 * 지역 이름은 좌표에서 결정적으로 고른다(전략 권역 안이면 기존 이름, 밖이면 가장 가까운
 * 지명표 이름 또는 위경도). 외부 지오코딩 호출은 없다.
 * 관측하지 않은 값(확률·추정 이동 경로)은 만들지 않는다 — 센 기체 수, 실제로 잰 반경,
 * 관측된 방향만 싣는다.
 */

import {
  formatCoordinateLabel,
  greatCircleKm,
  nearestTankerClusterPlace,
} from "@/lib/tankerGlobalPlaces";

export type TankerVipKind = "tanker" | "vip";

export type TankerVipSurgeTrigger = "tankers" | "vip" | "combined" | "tankers_converging";

/** 어떻게 잡았는지 — 고정 전략 권역인지, 좌표 클러스터인지 */
export type TankerVipDetectionMode = "strategic_region" | "global_cluster";

/** 실제로 관측된 위치 한 점. 좌표를 지어내지 않는다 — D1 이력과 화면 폴링에서 받은 것만 쓴다. */
export type TankerVipTrailPoint = {
  lat: number;
  lng: number;
  /** 관측 시각(ISO). 없을 수 있다 */
  at?: string | null;
};

/**
 * 판정에 쓰는 필드만 받는다. `/api/adsb-mil`의 MilitaryAircraft와 그대로 맞물리고,
 * 테스트에서는 필요한 값만 채워 넣을 수 있다.
 */
export type TankerVipSurgeInput = {
  id?: string;
  hex?: string;
  callsign?: string | null;
  registration?: string | null;
  type?: string | null;
  category?: string | null;
  lat?: number | null;
  lng?: number | null;
  altitude?: number | null;
  onGround?: boolean | null;
  dbFlags?: number | null;
  bellingcatMilitary?: boolean;
  /** true track deg */
  track?: number | null;
  trueHeading?: number | null;
  magHeading?: number | null;
};

export type TankerVipContact = {
  id: string;
  hex: string;
  callsign: string | null;
  registration: string | null;
  type: string | null;
  kind: TankerVipKind;
  lat: number;
  lng: number;
  altitude: number | null;
  /** 관측된 침로(0~359°). 없으면 null */
  headingDeg?: number | null;
  /** 실제로 관측된 위치 이력(오래된 점 → 최신 점). D1·화면 세션에서 온 것만 */
  trail?: TankerVipTrailPoint[];
};

export type TankerVipSurgeRegionDef = {
  id: string;
  name: { ko: string; en: string };
  center: { lat: number; lng: number };
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type TankerVipSurge = {
  regionId: string;
  regionName: { ko: string; en: string };
  center: { lat: number; lng: number };
  tankerCount: number;
  vipCount: number;
  totalCount: number;
  triggers: TankerVipSurgeTrigger[];
  aircraft: TankerVipContact[];
  /** 고정 전략 권역인지, 전역 좌표 클러스터인지 */
  detectionMode: TankerVipDetectionMode;
  /** 관측된 기체들이 중심에서 떨어진 최대 거리(km) */
  observedRadiusKm: number;
  /** 관측된 급유기 침로 중 가장 많이 모인 방향(0~359°). 방향 자료가 모자라면 null */
  dominantHeadingDeg: number | null;
  /** 주방향 ±45° 안에 든 급유기 수 */
  headingConvergedCount: number;
  /** 침로를 아는 급유기 수 */
  headingObservedCount: number;
  /** headingConvergedCount / headingObservedCount. 잴 수 없으면 null */
  headingConvergenceRatio: number | null;
};

export const TANKER_VIP_SURGE_THRESHOLDS = {
  tankers: 3,
  vip: 2,
  combined: 4,
} as const;

/** 고정 권역 밖 전역 클러스터 문턱 — 평시 오탐을 줄이려고 전략 권역보다 높다 */
export const TANKER_VIP_GLOBAL_CLUSTER = {
  radiusKm: 700,
  tankers: 6,
  tankersConverging: 4,
  vip: 3,
  combined: 8,
  headingToleranceDeg: 45,
  headingMinRatio: 0.6,
  headingMinObserved: 3,
  /** 침로를 아는 기체가 클러스터의 절반 이상이어야 방향 수렴을 말한다 */
  headingMinCoverageRatio: 0.5,
} as const;

/**
 * 전략 권역 — 지도에서 거리 이름으로 부르는 넓은 상자다.
 *
 * 미국 본토처럼 급유기가 늘 떠 있는 곳은 넣지 않았다. 여기 있는 권역에서만 집결을 본다.
 * 위도 상한은 열린 구간([min, max))이라 서로 맞닿은 권역의 경계가 겹치지 않는다.
 * 순서가 곧 우선순위다.
 */
export const TANKER_VIP_SURGE_REGIONS: readonly TankerVipSurgeRegionDef[] = [
  {
    id: "gulf",
    name: { ko: "중동·걸프", en: "Persian Gulf" },
    center: { lat: 26.5, lng: 54 },
    minLat: 22,
    maxLat: 32,
    minLng: 46,
    maxLng: 62,
  },
  {
    id: "red-sea",
    name: { ko: "홍해·아덴만", en: "Red Sea / Gulf of Aden" },
    center: { lat: 16.5, lng: 41.5 },
    minLat: 11,
    maxLat: 30,
    minLng: 32,
    maxLng: 44,
  },
  {
    id: "east-med",
    name: { ko: "동지중해", en: "Eastern Mediterranean" },
    center: { lat: 34, lng: 30.5 },
    minLat: 30,
    maxLat: 38,
    minLng: 20,
    maxLng: 38,
  },
  {
    id: "black-sea",
    name: { ko: "동유럽·흑해", en: "Eastern Europe / Black Sea" },
    center: { lat: 47, lng: 33 },
    minLat: 40,
    maxLat: 54,
    minLng: 14,
    maxLng: 46,
  },
  {
    id: "korea",
    name: { ko: "한반도", en: "Korean Peninsula" },
    center: { lat: 37.5, lng: 127.5 },
    minLat: 32,
    maxLat: 44,
    minLng: 121,
    maxLng: 134,
  },
  {
    id: "okinawa",
    name: { ko: "오키나와·대만해협", en: "Okinawa / Taiwan Strait" },
    center: { lat: 25.5, lng: 124.5 },
    minLat: 18,
    maxLat: 32,
    minLng: 116,
    maxLng: 136,
  },
  {
    id: "guam",
    name: { ko: "괌·마리아나", en: "Guam / Marianas" },
    center: { lat: 13.5, lng: 144.8 },
    minLat: 10,
    maxLat: 18,
    minLng: 140,
    maxLng: 150,
  },
];

function normType(value: string | null | undefined): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normCallsign(value: string | null | undefined): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** 급유기 기종 — KC-135/KC-46/KC-10/KC-767/KC-130/KC-30/KC-330, K35R, IL-78, MRTT */
const TANKER_TYPE =
  /^(KC\d|K35|KE3|IL78|MIL78|A330MRT|MRTT)/;

/**
 * A330 MRTT는 ADS-B에서 A332·A333로 찍히는 일이 잦다. 기존 분류기(milAircraftKind)도
 * A330 계열을 급유기로 본다. 다만 정부 전용 A330(VIP 콜사인)은 아래 VIP 규칙을 먼저 본다.
 */
const A330_FAMILY_TYPE = /^A33[0-9]/;

/**
 * 급유기 전용 콜사인으로 널리 쓰이는 이름과 동맹 MRTT 콜사인.
 * RRR(영국 공군)·ASY(호주 공군)·NATO 같은 운용사 콜사인은 수송기도 함께 쓰므로
 * 여기 넣지 않는다. 그 둘은 A330 계열 기종일 때만 급유기로 본다.
 */
const TANKER_CALLSIGN = /^(LAGR|NCHO|GOLD|BLUE|SHELL|TEXAN|QID|HOBO|TARTAN|MMF)\d{0,4}$/;

/** 콜사인만으로 급유기를 골라낼 때 전투기·헬기·폭격기·조기경보기를 잘못 덮지 않게 막는다. */
const COMBAT_OR_ROTOR_TYPE =
  /^(F1[0-9]|F2[0-9]|F3[0-9]|F4|F5|F14|F15|F16|F18|F22|F35|FA18|A10|A4|A6|A7|SU[0-9]|MIG|J[0-9]|AH|UH|CH|MH|HH|SH|H60|H64|H47|B1|B2|B52|E3|E2|E7|RQ|MQ|U2)/;

/** 지도자·정부 전용기 콜사인 — 미 공군 VIP(SAM·EXEC·AF1/2)와 일부 정부 항공대 */
const VIP_CALLSIGN =
  /^(SAM\d{0,4}|EXEC\d{0,4}|AF[12]|ZABEEL\d{0,3}|QAF\d{0,4}|JATAYU\d{0,3})$/;

/** 정부 전용기 기종 — VC-25(에어포스원), C-32, C-40, C-37, E-4B */
const VIP_TYPE = /^(VC25|C32|C40|C37|E4[AB]?)/;

/** 민간 비즈니스기로도 많이 쓰는 기체 — 군·정부 등록(dbFlags)일 때만 VIP로 센다. */
const GOV_BIZJET_TYPE = /^(GLF5|G550)/;

function normReg(value: string | null | undefined): string {
  return (value || "").trim().toUpperCase();
}

function hasMilitaryFlag(ac: TankerVipSurgeInput): boolean {
  if (ac.bellingcatMilitary === true) return true;
  if (ac.dbFlags == null) return false;
  const flags = Number(ac.dbFlags);
  return Number.isFinite(flags) && (flags & 1) === 1;
}

function isMilitaryRegistered(ac: TankerVipSurgeInput): boolean {
  if (hasMilitaryFlag(ac)) return true;
  // 미군 꼬리 번호 형식(예: 09-0540)
  return /^\d{2}-\d{4}$/.test(normReg(ac.registration));
}

/**
 * 기체 한 대가 급유기인지 VIP·정부기인지 가린다.
 * 어느 쪽도 아니면 null.
 */
export function classifyTankerVip(
  aircraft: Pick<
    TankerVipSurgeInput,
    "type" | "callsign" | "registration" | "dbFlags" | "bellingcatMilitary"
  >,
): TankerVipKind | null {
  const type = normType(aircraft.type);
  const call = normCallsign(aircraft.callsign);

  // 1) 확실한 급유기 기종
  if (TANKER_TYPE.test(type)) return "tanker";

  // 2) 정부·VIP 콜사인과 전용기 기종
  if (VIP_CALLSIGN.test(call)) return "vip";
  if (VIP_TYPE.test(type)) return "vip";
  if (GOV_BIZJET_TYPE.test(type) && isMilitaryRegistered(aircraft)) return "vip";

  // 3) A330 계열 — 정부 전용기 콜사인을 먼저 걸렀으므로 남은 것은 MRTT로 본다
  if (A330_FAMILY_TYPE.test(type)) return "tanker";

  // 4) 기종이 비었거나 급유기·수송기인데 콜사인이 급유기 이름이면 급유기로 센다
  if (TANKER_CALLSIGN.test(call) && !COMBAT_OR_ROTOR_TYPE.test(type)) return "tanker";

  return null;
}

export function regionForPoint(lat: number, lng: number): TankerVipSurgeRegionDef | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  for (const region of TANKER_VIP_SURGE_REGIONS) {
    if (
      lat >= region.minLat &&
      lat < region.maxLat &&
      lng >= region.minLng &&
      lng < region.maxLng
    ) {
      return region;
    }
  }
  return null;
}

function isValidCoordinate(ac: TankerVipSurgeInput): boolean {
  const lat = ac.lat;
  const lng = ac.lng;
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // 좌표 없이 0,0으로 채워진 행은 위치를 모르는 것으로 본다
  if (lat === 0 && lng === 0) return false;
  return true;
}

function isAirborne(ac: TankerVipSurgeInput): boolean {
  if (ac.onGround === true) return false;
  if (typeof ac.altitude === "number" && Number.isFinite(ac.altitude) && ac.altitude <= 0) {
    return false;
  }
  return true;
}

/** 관측된 침로(0~359°). track → trueHeading → magHeading 순으로 본다 */
export function headingOf(ac: {
  track?: number | null;
  trueHeading?: number | null;
  magHeading?: number | null;
}): number | null {
  const raw = ac.track ?? ac.trueHeading ?? ac.magHeading;
  if (raw == null || !Number.isFinite(raw)) return null;
  return ((raw % 360) + 360) % 360;
}

/** 두 침로의 최소 각도 차이(0~180°) */
export function angularDiffDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function contactLabel(a: TankerVipContact, b: TankerVipContact): number {
  const an = a.callsign || a.registration || a.hex;
  const bn = b.callsign || b.registration || b.hex;
  return an.localeCompare(bn);
}

/** 지도 라벨·목록에 쓰는 기체 이름 — 콜사인, 없으면 `reg: 등록번호`, 그것도 없으면 hex */
export function tankerVipContactLabel(
  contact: Pick<TankerVipContact, "callsign" | "registration" | "hex">,
): string {
  const callsign = contact.callsign?.trim();
  if (callsign) return callsign;
  const registration = contact.registration?.trim();
  if (registration) return `reg: ${registration}`;
  return (contact.hex || "").toUpperCase();
}

/** ADS-B 기종 코드를 사람이 읽는 꼴로 — KC135→KC-135, A332→A330 MRTT */
export function tankerVipTypeLabel(type: string | null | undefined): string | null {
  const t = normType(type);
  if (!t) return null;
  if (/^(KC135|K35R|KE3)/.test(t)) return "KC-135";
  if (/^KC46/.test(t)) return "KC-46";
  if (/^(A33[0-9]|A330MRT|MRTT)/.test(t)) return "A330 MRTT";
  if (/^KC10/.test(t)) return "KC-10";
  if (/^KC767/.test(t)) return "KC-767";
  if (/^KC130/.test(t)) return "KC-130";
  if (/^KC30$/.test(t)) return "KC-30";
  if (/^KC330/.test(t)) return "KC-330";
  if (/^(IL78|MIL78)/.test(t)) return "Il-78";
  if (/^VC25/.test(t)) return "VC-25";
  if (/^C32/.test(t)) return "C-32";
  if (/^C40/.test(t)) return "C-40";
  if (/^C37/.test(t)) return "C-37";
  if (/^E4/.test(t)) return "E-4B";
  const raw = type?.trim();
  return raw || null;
}

function toContact(ac: TankerVipSurgeInput, kind: TankerVipKind): TankerVipContact {
  const hex = (ac.hex || ac.id || "").toLowerCase();
  return {
    id: ac.id || hex,
    hex,
    callsign: ac.callsign?.trim() || null,
    registration: ac.registration?.trim() || null,
    type: ac.type?.trim() || null,
    kind,
    lat: ac.lat as number,
    lng: ac.lng as number,
    altitude: typeof ac.altitude === "number" && Number.isFinite(ac.altitude) ? ac.altitude : null,
    headingDeg: headingOf(ac),
  };
}

type HeadingSummary = {
  dominantHeadingDeg: number | null;
  convergedCount: number;
  observedCount: number;
  ratio: number | null;
  converged: boolean;
};

/**
 * 관측된 침로가 한 방향으로 모이는지 잰다. 방향을 아는 기체가 너무 적으면
 * 수렴이라고 말하지 않는다(null).
 */
function summarizeHeading(contacts: readonly TankerVipContact[]): HeadingSummary {
  const headings = contacts
    .map((c) => c.headingDeg)
    .filter((h): h is number => typeof h === "number" && Number.isFinite(h));
  const observedCount = headings.length;
  const total = contacts.length;
  const minNeeded = Math.max(
    TANKER_VIP_GLOBAL_CLUSTER.headingMinObserved,
    Math.ceil(total * TANKER_VIP_GLOBAL_CLUSTER.headingMinCoverageRatio),
  );
  if (observedCount === 0 || observedCount < minNeeded) {
    return { dominantHeadingDeg: null, convergedCount: 0, observedCount, ratio: null, converged: false };
  }

  const tolerance = TANKER_VIP_GLOBAL_CLUSTER.headingToleranceDeg;
  let bestHeading: number | null = null;
  let bestCount = -1;
  for (const candidate of [...headings].sort((a, b) => a - b)) {
    const count = headings.filter((h) => angularDiffDeg(h, candidate) <= tolerance).length;
    if (count > bestCount) {
      bestCount = count;
      bestHeading = candidate;
    }
  }
  if (bestHeading == null) {
    return { dominantHeadingDeg: null, convergedCount: 0, observedCount, ratio: null, converged: false };
  }

  const group = headings.filter((h) => angularDiffDeg(h, bestHeading as number) <= tolerance);
  const ratio = group.length / observedCount;
  // 무리 안 침로의 평균(원형 평균)
  const rad = Math.PI / 180;
  const sin = group.reduce((sum, h) => sum + Math.sin(h * rad), 0);
  const cos = group.reduce((sum, h) => sum + Math.cos(h * rad), 0);
  let meanDeg = Math.atan2(sin, cos) / rad;
  if (meanDeg < 0) meanDeg += 360;
  const dominantHeadingDeg = Math.round(meanDeg) % 360;

  return {
    dominantHeadingDeg,
    convergedCount: group.length,
    observedCount,
    ratio,
    converged:
      ratio >= TANKER_VIP_GLOBAL_CLUSTER.headingMinRatio &&
      group.length >= TANKER_VIP_GLOBAL_CLUSTER.headingMinObserved,
  };
}

/** 한 점에서 본 기체들의 평균 위치. 날짜변경선을 넘는 무리는 경도를 이어 붙여 평균 낸다. */
function centroidOf(contacts: readonly TankerVipContact[]): { lat: number; lng: number } {
  const anchor = contacts[0]!;
  let sumLat = 0;
  let sumLng = 0;
  for (const c of contacts) {
    sumLat += c.lat;
    let lng = c.lng;
    if (lng - anchor.lng > 180) lng -= 360;
    else if (anchor.lng - lng > 180) lng += 360;
    sumLng += lng;
  }
  let lng = sumLng / contacts.length;
  if (lng > 180) lng -= 360;
  if (lng < -180) lng += 360;
  return { lat: sumLat / contacts.length, lng };
}

/** 중심에서 가장 먼 기체까지의 대권 거리(km) */
function observedRadiusKm(center: { lat: number; lng: number }, contacts: readonly TankerVipContact[]): number {
  let max = 0;
  for (const c of contacts) {
    const km = greatCircleKm(center, c);
    if (km > max) max = km;
  }
  return Math.round(max);
}

type StrategicBucket = {
  region: TankerVipSurgeRegionDef;
  tankers: TankerVipContact[];
  vips: TankerVipContact[];
};

function strategicSurgesFromBuckets(buckets: Iterable<StrategicBucket>): TankerVipSurge[] {
  const out: TankerVipSurge[] = [];
  for (const bucket of buckets) {
    const tankerCount = bucket.tankers.length;
    const vipCount = bucket.vips.length;
    const totalCount = tankerCount + vipCount;
    const triggers: TankerVipSurgeTrigger[] = [];
    if (tankerCount >= TANKER_VIP_SURGE_THRESHOLDS.tankers) triggers.push("tankers");
    if (vipCount >= TANKER_VIP_SURGE_THRESHOLDS.vip) triggers.push("vip");
    if (totalCount >= TANKER_VIP_SURGE_THRESHOLDS.combined) triggers.push("combined");
    if (triggers.length === 0) continue;

    const members = [...bucket.tankers, ...bucket.vips];
    const heading = summarizeHeading(bucket.tankers);
    out.push({
      regionId: bucket.region.id,
      regionName: bucket.region.name,
      center: bucket.region.center,
      tankerCount,
      vipCount,
      totalCount,
      triggers,
      aircraft: [...bucket.tankers.sort(contactLabel), ...bucket.vips.sort(contactLabel)],
      detectionMode: "strategic_region",
      observedRadiusKm: observedRadiusKm(bucket.region.center, members),
      dominantHeadingDeg: heading.dominantHeadingDeg,
      headingConvergedCount: heading.convergedCount,
      headingObservedCount: heading.observedCount,
      headingConvergenceRatio: heading.ratio,
    });
  }
  return out;
}

/**
 * 전략 권역 밖 기체만 모아 좌표 거리로 묶는다.
 *
 * 가장 촘촘한 기체(반경 안 급유기 수 → 전체 수 → hex 순)를 중심으로 삼아 반경 안 기체를
 * 한 무리로 뽑고, 문턱을 넘으면 경보로 남기고 그 무리를 뺀다. 문턱을 못 넘으면 중심만 빼고
 * 다음 중심을 본다. 좌표만 쓰므로 어느 해역·대륙이든 같은 규칙으로 잡힌다.
 */
function detectGlobalClusters(contacts: readonly TankerVipContact[]): TankerVipSurge[] {
  if (contacts.length === 0) return [];
  const cfg = TANKER_VIP_GLOBAL_CLUSTER;
  const anchors = contacts
    .map((anchor) => {
      const within = contacts.filter((c) => greatCircleKm(anchor, c) <= cfg.radiusKm);
      return {
        anchor,
        tankerCount: within.filter((c) => c.kind === "tanker").length,
        totalCount: within.length,
      };
    })
    .sort(
      (a, b) =>
        b.tankerCount - a.tankerCount ||
        b.totalCount - a.totalCount ||
        (a.anchor.hex < b.anchor.hex ? -1 : a.anchor.hex > b.anchor.hex ? 1 : 0),
    );

  const used = new Set<string>();
  const idCounts = new Map<string, number>();
  const out: TankerVipSurge[] = [];

  for (const { anchor } of anchors) {
    if (used.has(anchor.hex)) continue;
    const members = contacts.filter(
      (c) => !used.has(c.hex) && greatCircleKm(anchor, c) <= cfg.radiusKm,
    );
    const tankers = members.filter((c) => c.kind === "tanker");
    const vips = members.filter((c) => c.kind === "vip");
    const tankerCount = tankers.length;
    const vipCount = vips.length;
    const totalCount = members.length;
    const heading = summarizeHeading(tankers);

    const triggers: TankerVipSurgeTrigger[] = [];
    if (tankerCount >= cfg.tankers) triggers.push("tankers");
    else if (tankerCount >= cfg.tankersConverging && heading.converged) {
      triggers.push("tankers_converging");
    }
    if (vipCount >= cfg.vip) triggers.push("vip");
    if (totalCount >= cfg.combined) triggers.push("combined");
    if (triggers.length === 0) continue;

    for (const m of members) used.add(m.hex);

    const center = centroidOf(members);
    const place = nearestTankerClusterPlace(center.lat, center.lng);
    const baseId = `global:${place?.id ?? "coord"}`;
    const seen = idCounts.get(baseId) ?? 0;
    idCounts.set(baseId, seen + 1);
    const regionId = seen === 0 ? baseId : `${baseId}-${seen + 1}`;
    const regionName = place
      ? place.name
      : {
          ko: formatCoordinateLabel(center.lat, center.lng, false),
          en: formatCoordinateLabel(center.lat, center.lng, true),
        };

    out.push({
      regionId,
      regionName,
      center,
      tankerCount,
      vipCount,
      totalCount,
      triggers,
      aircraft: [...tankers.sort(contactLabel), ...vips.sort(contactLabel)],
      detectionMode: "global_cluster",
      observedRadiusKm: observedRadiusKm(center, members),
      dominantHeadingDeg: heading.dominantHeadingDeg,
      headingConvergedCount: heading.convergedCount,
      headingObservedCount: heading.observedCount,
      headingConvergenceRatio: heading.ratio,
    });
  }
  return out;
}

/**
 * 현재 목록에서 집결만 뽑는다 — 고정 전략 권역(예전 규칙 그대로)과 전역 좌표 클러스터.
 * 위치가 없거나 지상에 있거나 급유기·VIP가 아닌 기체는 세지 않는다.
 * 임계값에 못 미치는 곳과 자료가 빈 경우는 빈 배열이다.
 */
export function detectTankerVipSurges(
  aircraft: readonly TankerVipSurgeInput[] | null | undefined,
): TankerVipSurge[] {
  if (!Array.isArray(aircraft) || aircraft.length === 0) return [];

  const buckets = new Map<string, StrategicBucket>();
  const seen = new Set<string>();
  /** 전략 권역 밖 기체 — 전역 클러스터 후보 */
  const outside: TankerVipContact[] = [];

  for (const ac of aircraft) {
    if (!ac) continue;
    if (!isValidCoordinate(ac) || !isAirborne(ac)) continue;
    const kind = classifyTankerVip(ac);
    if (!kind) continue;

    const key = (ac.hex || ac.id || "").toLowerCase();
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }

    const contact = toContact(ac, kind);
    const region = regionForPoint(ac.lat as number, ac.lng as number);
    if (!region) {
      outside.push(contact);
      continue;
    }

    let bucket = buckets.get(region.id);
    if (!bucket) {
      bucket = { region, tankers: [], vips: [] };
      buckets.set(region.id, bucket);
    }
    if (kind === "tanker") bucket.tankers.push(contact);
    else bucket.vips.push(contact);
  }

  const regionOrder = new Map(TANKER_VIP_SURGE_REGIONS.map((r, i) => [r.id, i]));
  const strategic = strategicSurgesFromBuckets(buckets.values());
  const global = detectGlobalClusters(outside);

  const orderOf = (s: TankerVipSurge): number => {
    if (s.detectionMode === "strategic_region") return regionOrder.get(s.regionId) ?? 99;
    const idx = global.indexOf(s);
    return 100 + (idx < 0 ? 0 : idx);
  };

  const out = [...strategic, ...global];
  out.sort(
    (a, b) =>
      b.totalCount - a.totalCount ||
      b.tankerCount - a.tankerCount ||
      b.vipCount - a.vipCount ||
      orderOf(a) - orderOf(b),
  );
  return out;
}

/** 목록이 내용상 같은지 — 폴링마다 같은 신호로 다시 그리지 않게 비교한다. */
export function sameTankerVipSurgeList(
  a: readonly TankerVipSurge[],
  b: readonly TankerVipSurge[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.regionId !== y.regionId ||
      x.tankerCount !== y.tankerCount ||
      x.vipCount !== y.vipCount ||
      x.triggers.length !== y.triggers.length ||
      x.aircraft.length !== y.aircraft.length ||
      (x.detectionMode ?? "strategic_region") !== (y.detectionMode ?? "strategic_region") ||
      x.observedRadiusKm !== y.observedRadiusKm ||
      (x.dominantHeadingDeg ?? null) !== (y.dominantHeadingDeg ?? null) ||
      (x.headingConvergedCount ?? 0) !== (y.headingConvergedCount ?? 0) ||
      (x.headingObservedCount ?? 0) !== (y.headingObservedCount ?? 0)
    ) {
      return false;
    }
    for (let t = 0; t < x.triggers.length; t += 1) {
      if (x.triggers[t] !== y.triggers[t]) return false;
    }
    for (let j = 0; j < x.aircraft.length; j += 1) {
      const p = x.aircraft[j]!;
      const q = y.aircraft[j]!;
      if (
        p.hex !== q.hex ||
        p.kind !== q.kind ||
        p.callsign !== q.callsign ||
        p.type !== q.type ||
        p.registration !== q.registration ||
        (p.headingDeg ?? null) !== (q.headingDeg ?? null)
      ) {
        return false;
      }
      const px = p.trail ?? [];
      const qy = q.trail ?? [];
      if (px.length !== qy.length) return false;
      if (px.length > 0) {
        const pl = px[px.length - 1]!;
        const ql = qy[qy.length - 1]!;
        if (pl.lat !== ql.lat || pl.lng !== ql.lng || (pl.at ?? null) !== (ql.at ?? null)) {
          return false;
        }
      }
    }
  }
  return true;
}
