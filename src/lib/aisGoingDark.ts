/**
 * 「AIS 끄기(Going Dark)」 감지 — 직전 스냅숏에는 잡히던 배가 다음 스냅숏에서 동시에 사라진
 * 비율을 MMSI 단위로 계산하는 순수 모듈.
 *
 * 반드시 구분할 것
 *  - "원래 배가 없다": 직전 척수가 `minVessels` 미만(또는 0) → `coverage_gap`.
 *    (예: 지상 AIS 수신국이 없는 대만해협·바브엘만데브에서 "0척"은 차단이 아니다.)
 *  - "수신국이 죽었다": `receiverHealthy === false`, 또는 현재 척수가 직전의
 *    `receiverCollapseRatio` 미만으로 무너진 경우 → `coverage_gap`.
 *  - "방금까지 잘 잡히던 배들이 동시에 사라졌다": 그때만 `watch` / `anomaly`.
 *
 * 판정은 관측 사실만 말한다. 원인(전파 방해·AIS 고의 차단·수신 공백)은 판정하지 않는다.
 * 국가·해역 하드코딩 없음 — 입력은 호출측이 넘기는 두 시점의 선박 목록이다.
 * React·네트워크·저장소 없음.
 */

/** 이력 버킷 폭(분) — `ais_position_history`가 30분 버킷당 선박 1행을 남긴다 */
export const AIS_GOING_DARK_BUCKET_MINUTES = 30;

/** API 기본 격자 크기(도). 크론 수집이 10° 셀 단위로 솎아내므로 같은 크기를 쓴다 */
export const AIS_GOING_DARK_GRID_DEG_DEFAULT = 10;

export const AIS_GOING_DARK_DEFAULTS = {
  /** 두 스냅숏 간격(분) 기본값 — 30분 버킷 하나 */
  dtMinutes: 30,
  /** 직전 스냅숏 척수 하한 — 이보다 적으면 판정하지 않는다(coverage_gap) */
  minVessels: 8,
  /** 사라진 비율이 이 이상이고 minDarkCount 이상이면 watch */
  watchDarkRatio: 0.25,
  /** 사라진 비율이 이 이상이고 minDarkCount 이상이면 anomaly */
  anomalyDarkRatio: 0.5,
  /** 비율이 높아도 이만큼(척)은 사라져야 신호로 올린다 */
  minDarkCount: 5,
  /** 현재 척수가 직전의 이 비율 미만이면 수신 장애로 본다(receiverHealthy가 true일 때는 적용 안 함) */
  receiverCollapseRatio: 0.25,
  /** 간격이 너무 짧거나 길면 판정하지 않는다(분) */
  minGapMinutes: 5,
  maxGapMinutes: 180,
  /** 응답에 싣는 사라진 선박 목록 상한 */
  maxDarkList: 100,
  /** 전역 버킷 척수가 이보다 적으면 수신 상태를 '건강'으로 보지 않는다(판단 보류) */
  receiverMinTotal: 30,
} as const;

export type AisVesselDarkClass = "military" | "tanker" | "cargo" | "passenger" | "fishing" | "other";

/** 두 시점 스냅숏에 들어가는 선박 한 척 */
export type AisSnapshotVessel = {
  mmsi: string;
  lat: number;
  lng: number;
  /** ITU-R M.1371 선종 번호 (70~79 화물, 80~89 유조선, 35/55 군용·법집행 등) */
  shipType?: number | null;
  shipName?: string | null;
  /** D1 분류: military | commercial | other */
  category?: string | null;
  timestamp?: string | null;
};

export type AisGoingDarkSnapshot = {
  /** 스냅숏 기준 시각 ISO. dtMinutes를 안 주면 이 값의 차이로 간격을 계산한다 */
  capturedAt?: string | null;
  /** 그 해역이 지금 정상 수신 중인지. false면 계산하지 않고 coverage_gap */
  receiverHealthy?: boolean;
  vessels: ReadonlyArray<AisSnapshotVessel>;
};

export type AisGoingDarkStatus = "insufficient_history" | "coverage_gap" | "normal" | "watch" | "anomaly";

export type AisGoingDarkOptions = {
  dtMinutes?: number;
  minVessels?: number;
  watchDarkRatio?: number;
  anomalyDarkRatio?: number;
  minDarkCount?: number;
  receiverCollapseRatio?: number;
  minGapMinutes?: number;
  maxGapMinutes?: number;
  maxDarkList?: number;
  /** 수신 상태 플래그 — 스냅숏의 같은 값을 덮어쓴다 */
  receiverHealthy?: boolean;
  /**
   * 이 해역 밖(전역 현재 스냅숏)에서도 보이는 MMSI.
   * 주면 "현재 목록에 없지만 다른 해역에서 보이는" 배는 이동으로 보고 `movedOutCount`로만 센다(사라짐 제외).
   */
  globallyVisibleMmsi?: ReadonlySet<string>;
};

export type AisGoingDarkThresholds = {
  minVessels: number;
  watchDarkRatio: number;
  anomalyDarkRatio: number;
  minDarkCount: number;
  receiverCollapseRatio: number;
};

export type AisGoingDarkVessel = {
  mmsi: string;
  lat: number;
  lng: number;
  shipType: number | null;
  vesselClass: AisVesselDarkClass;
  category: string | null;
  shipName: string | null;
  lastSeenAt: string | null;
};

export type AisGoingDarkBreakdown = Record<AisVesselDarkClass, number>;

export type AisGoingDarkCluster = {
  lat: number;
  lng: number;
  /** 중심에서 가장 먼 사라진 선박까지의 거리(km) */
  radiusKm: number;
  count: number;
};

export type AisGoingDarkResult = {
  status: AisGoingDarkStatus;
  /** 판정 코드 — coverage_gap/insufficient_history의 이유. 정상 판정이면 null */
  reason: string | null;
  dtMinutes: number | null;
  previousCount: number;
  currentCount: number;
  /** 직전엔 있었고 지금은 (전역에서도) 안 보이는 선박 수 */
  darkCount: number;
  /** 직전엔 이 해역에 있었지만 지금 다른 해역에서 보이는 선박 수(globallyVisibleMmsi를 준 경우만) */
  movedOutCount: number;
  /** 지금 있는데 직전엔 없던 선박 수 */
  newCount: number;
  /** darkCount / previousCount (0~1). 판정 전이면 null */
  darkRatio: number | null;
  breakdown: AisGoingDarkBreakdown;
  darkMmsiList: AisGoingDarkVessel[];
  darkMmsiListTruncated: boolean;
  cluster: AisGoingDarkCluster | null;
  thresholds: AisGoingDarkThresholds;
  /** 입력에서 좌표·MMSI가 잘못돼 버린 행 수 */
  invalidRows: number;
  /**
   * 사라짐이 문턱을 넘었지만 신호로 올리지 않은 까닭(28차 점검: 코펜하겐 연휴 저녁 관광선 오경보).
   * `sample_turnover` — 사라진 만큼 새 배가 잡혀 크론 표본(셀당 24척) 교체로 보인다.
   * `leisure_only` — 요트·레저·도선·구조선·여객선을 빼면 문턱에 못 미친다.
   */
  suppressed?: "sample_turnover" | "leisure_only" | null;
};

export function resolveAisGoingDarkOptions(options: AisGoingDarkOptions = {}): {
  dtMinutes: number;
  minVessels: number;
  watchDarkRatio: number;
  anomalyDarkRatio: number;
  minDarkCount: number;
  receiverCollapseRatio: number;
  minGapMinutes: number;
  maxGapMinutes: number;
  maxDarkList: number;
} {
  const num = (value: number | undefined, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return {
    dtMinutes: num(options.dtMinutes, AIS_GOING_DARK_DEFAULTS.dtMinutes),
    minVessels: num(options.minVessels, AIS_GOING_DARK_DEFAULTS.minVessels),
    watchDarkRatio: num(options.watchDarkRatio, AIS_GOING_DARK_DEFAULTS.watchDarkRatio),
    anomalyDarkRatio: num(options.anomalyDarkRatio, AIS_GOING_DARK_DEFAULTS.anomalyDarkRatio),
    minDarkCount: num(options.minDarkCount, AIS_GOING_DARK_DEFAULTS.minDarkCount),
    receiverCollapseRatio: num(options.receiverCollapseRatio, AIS_GOING_DARK_DEFAULTS.receiverCollapseRatio),
    minGapMinutes: num(options.minGapMinutes, AIS_GOING_DARK_DEFAULTS.minGapMinutes),
    maxGapMinutes: num(options.maxGapMinutes, AIS_GOING_DARK_DEFAULTS.maxGapMinutes),
    maxDarkList: Math.max(0, Math.floor(num(options.maxDarkList, AIS_GOING_DARK_DEFAULTS.maxDarkList))),
  };
}

/**
 * 「AIS 끄기」 판정에서 낮춰 보는 선종 — 요트·레저(36·37), 항만 작업선(50 도선·51 수색구조·53 항만 지원·54 방제·58 의료),
 * 여객선(60~69: 운하 관광선·연안 여객). 이들은 저녁·연휴에 신호가 끊기거나 표본에서 빠지는 일이 잦아
 * 차단 신호로 보지 않는다(28차 점검). 55(해경·법 집행)는 군함 쪽으로, 52(예인선)는 화물 흐름과 함께 움직여 남긴다.
 */
export function isLowSignalAisType(shipType: number | null | undefined): boolean {
  if (typeof shipType !== "number" || !Number.isFinite(shipType)) return false;
  const t = Math.floor(shipType);
  if (t === 36 || t === 37) return true;
  if (t === 50 || t === 51 || t === 53 || t === 54 || t === 58) return true;
  if (t >= 60 && t <= 69) return true;
  return false;
}

/** 사라진 배 수 대비 새로 잡힌 배가 이 비율 이상이고(29차 점검: 코펜하겐 13/10, 오사카만 11/7 주시가 남아 0.8→0.6) 전체 척수도 크게 줄지 않았으면 표본 교체로 본다 */
const SAMPLE_TURNOVER_NEW_RATIO = 0.6;
const SAMPLE_TURNOVER_KEEP_RATIO = 0.8;

/** AIS 선종 번호·D1 분류 → 유조선·화물선·군함 등 분류 */
export function classifyAisVesselForDark(input: {
  shipType?: number | null;
  category?: string | null;
}): AisVesselDarkClass {
  const category = (input.category ?? "").toString().trim().toLowerCase();
  const rawType = input.shipType;
  const shipType =
    typeof rawType === "number" && Number.isFinite(rawType) ? Math.floor(rawType) : null;
  if (shipType != null) {
    // 35 Military ops · 55 Law enforcement — 저장소의 aisVesselClass와 같은 기준
    if (shipType === 35 || shipType === 55) return "military";
    const generic = Math.floor(shipType / 10);
    if (generic === 8) return "tanker";
    if (generic === 7) return "cargo";
    if (generic === 6) return "passenger";
    if (shipType === 30) return "fishing";
  }
  if (category === "military") return "military";
  return "other";
}

const KM_EARTH_RADIUS = 6371.0088;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * KM_EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(s)));
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/**
 * 좌표 무리 → 중심(경도는 원형 평균으로 날짜변경선을 넘어도 이어지게)·반경.
 * 한 척이면 반경 0. 비어 있으면 null.
 */
export function clusterPositions(
  points: ReadonlyArray<{ lat: number; lng: number }>,
): AisGoingDarkCluster | null {
  if (points.length === 0) return null;
  let x = 0;
  let y = 0;
  let latSum = 0;
  for (const p of points) {
    const rad = (p.lng * Math.PI) / 180;
    x += Math.cos(rad);
    y += Math.sin(rad);
    latSum += p.lat;
  }
  const meanLat = latSum / points.length;
  const meanLng = (Math.atan2(y, x) * 180) / Math.PI;
  let maxKm = 0;
  for (const p of points) {
    const km = haversineKm({ lat: meanLat, lng: meanLng }, p);
    if (km > maxKm) maxKm = km;
  }
  return {
    lat: round4(meanLat),
    lng: round4(meanLng),
    radiusKm: Math.round(maxKm * 10) / 10,
    count: points.length,
  };
}

type NormalizedVessel = {
  mmsi: string;
  lat: number;
  lng: number;
  shipType: number | null;
  shipName: string | null;
  category: string | null;
  timestamp: string | null;
};

function normalizeSnapshot(vessels: ReadonlyArray<AisSnapshotVessel> | null | undefined): {
  map: Map<string, NormalizedVessel>;
  invalid: number;
} {
  const map = new Map<string, NormalizedVessel>();
  let invalid = 0;
  if (!Array.isArray(vessels)) return { map, invalid };
  for (const raw of vessels) {
    if (!raw || typeof raw !== "object") {
      invalid += 1;
      continue;
    }
    const mmsiRaw = (raw as { mmsi?: unknown }).mmsi;
    const mmsi =
      typeof mmsiRaw === "string"
        ? mmsiRaw.trim()
        : typeof mmsiRaw === "number" && Number.isFinite(mmsiRaw)
          ? String(mmsiRaw)
          : "";
    const lat = typeof raw.lat === "number" ? raw.lat : Number(raw.lat);
    const lng = typeof raw.lng === "number" ? raw.lng : Number(raw.lng);
    if (
      !mmsi ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      invalid += 1;
      continue;
    }
    if (map.has(mmsi)) continue; // 같은 MMSI가 두 번 오면 첫 행만
    const shipTypeRaw = raw.shipType;
    const shipType =
      typeof shipTypeRaw === "number" && Number.isFinite(shipTypeRaw) ? Math.floor(shipTypeRaw) : null;
    map.set(mmsi, {
      mmsi,
      lat,
      lng,
      shipType,
      shipName: typeof raw.shipName === "string" && raw.shipName.trim() !== "" ? raw.shipName.trim() : null,
      category: typeof raw.category === "string" && raw.category.trim() !== "" ? raw.category.trim() : null,
      timestamp: typeof raw.timestamp === "string" && raw.timestamp.trim() !== "" ? raw.timestamp.trim() : null,
    });
  }
  return { map, invalid };
}

function deriveDtMinutes(
  previous: AisGoingDarkSnapshot,
  current: AisGoingDarkSnapshot,
): number | null {
  const prevMs = previous.capturedAt ? Date.parse(previous.capturedAt) : NaN;
  const curMs = current.capturedAt ? Date.parse(current.capturedAt) : NaN;
  if (!Number.isFinite(prevMs) || !Number.isFinite(curMs)) return null;
  const minutes = (curMs - prevMs) / 60_000;
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}

const CLASS_ORDER: Record<AisVesselDarkClass, number> = {
  military: 0,
  tanker: 1,
  cargo: 2,
  passenger: 3,
  fishing: 4,
  other: 5,
};

function emptyBreakdown(): AisGoingDarkBreakdown {
  return { military: 0, tanker: 0, cargo: 0, passenger: 0, fishing: 0, other: 0 };
}

/**
 * 해역 하나의 직전·현재 스냅숏을 맞대어 "AIS 끄기" 여부를 판정한다.
 *
 * 판정 순서
 *  1. 간격이 없거나 범위 밖 → `insufficient_history`
 *  2. 수신 상태 false → `coverage_gap` (receiver_down)
 *  3. 직전 척수 0 또는 minVessels 미만 → `coverage_gap` (원래 배가 없는 해역)
 *  4. 현재 0척인데 수신 상태가 명시적 true가 아님 → `coverage_gap`
 *  5. 수신 상태가 명시적 true가 아닌데 현재 척수가 직전의 collapseRatio 미만 → `coverage_gap`
 *  6. MMSI 차집합으로 사라진 배 비율·분류·클러스터 계산 → normal / watch / anomaly
 */
export function detectAisGoingDark(
  previousSnapshot: AisGoingDarkSnapshot,
  currentSnapshot: AisGoingDarkSnapshot,
  options: AisGoingDarkOptions = {},
): AisGoingDarkResult {
  const opts = resolveAisGoingDarkOptions(options);
  const previous = previousSnapshot ?? { vessels: [] };
  const current = currentSnapshot ?? { vessels: [] };
  const prevNorm = normalizeSnapshot(previous.vessels);
  const currNorm = normalizeSnapshot(current.vessels);
  const invalidRows = prevNorm.invalid + currNorm.invalid;

  const thresholds: AisGoingDarkThresholds = {
    minVessels: opts.minVessels,
    watchDarkRatio: opts.watchDarkRatio,
    anomalyDarkRatio: opts.anomalyDarkRatio,
    minDarkCount: opts.minDarkCount,
    receiverCollapseRatio: opts.receiverCollapseRatio,
  };

  const healthy: boolean | null =
    options.receiverHealthy ??
    (typeof current.receiverHealthy === "boolean" ? current.receiverHealthy : undefined) ??
    (typeof previous.receiverHealthy === "boolean" ? previous.receiverHealthy : undefined) ??
    null;

  const base = {
    dtMinutes: null as number | null,
    previousCount: prevNorm.map.size,
    currentCount: currNorm.map.size,
    darkCount: 0,
    movedOutCount: 0,
    newCount: 0,
    darkRatio: null as number | null,
    breakdown: emptyBreakdown(),
    darkMmsiList: [] as AisGoingDarkVessel[],
    darkMmsiListTruncated: false,
    cluster: null as AisGoingDarkCluster | null,
    thresholds,
    invalidRows,
  };

  const gap = (status: "insufficient_history" | "coverage_gap", reason: string, dtMinutes: number | null): AisGoingDarkResult => ({
    status,
    reason,
    ...base,
    dtMinutes,
  });

  const dtMinutes = options.dtMinutes != null && Number.isFinite(options.dtMinutes)
    ? options.dtMinutes
    : deriveDtMinutes(previous, current);
  if (dtMinutes == null || dtMinutes <= 0) {
    return gap("insufficient_history", "missing_interval", null);
  }
  if (dtMinutes < opts.minGapMinutes || dtMinutes > opts.maxGapMinutes) {
    return gap("insufficient_history", "interval_out_of_range", dtMinutes);
  }
  if (healthy === false) {
    return gap("coverage_gap", "receiver_down", dtMinutes);
  }

  const previousCount = prevNorm.map.size;
  const currentCount = currNorm.map.size;

  if (previousCount === 0) {
    return gap("coverage_gap", "no_previous_vessels", dtMinutes);
  }
  if (previousCount < opts.minVessels) {
    return gap("coverage_gap", "below_min_vessels", dtMinutes);
  }
  if (currentCount === 0 && healthy !== true) {
    return gap("coverage_gap", "current_empty_receiver_unconfirmed", dtMinutes);
  }
  if (healthy !== true && currentCount < previousCount * opts.receiverCollapseRatio) {
    return gap("coverage_gap", "receiver_collapse", dtMinutes);
  }

  const currentMmsi = new Set(currNorm.map.keys());
  const globallyVisible = options.globallyVisibleMmsi;

  const dark: NormalizedVessel[] = [];
  let movedOut = 0;
  for (const [mmsi, vessel] of prevNorm.map) {
    if (currentMmsi.has(mmsi)) continue;
    if (globallyVisible?.has(mmsi)) {
      movedOut += 1;
      continue;
    }
    dark.push(vessel);
  }
  let newCount = 0;
  for (const mmsi of currentMmsi) {
    if (!prevNorm.map.has(mmsi)) newCount += 1;
  }

  const breakdown = emptyBreakdown();
  const darkList: AisGoingDarkVessel[] = dark.map((v) => {
    const vesselClass = classifyAisVesselForDark({ shipType: v.shipType, category: v.category });
    breakdown[vesselClass] += 1;
    return {
      mmsi: v.mmsi,
      lat: round4(v.lat),
      lng: round4(v.lng),
      shipType: v.shipType,
      vesselClass,
      category: v.category,
      shipName: v.shipName,
      lastSeenAt: v.timestamp,
    };
  });
  darkList.sort((a, b) => {
    const byClass = CLASS_ORDER[a.vesselClass] - CLASS_ORDER[b.vesselClass];
    return byClass !== 0 ? byClass : a.mmsi.localeCompare(b.mmsi);
  });

  const darkCount = darkList.length;
  const darkRatio = darkCount / previousCount;
  const cluster = clusterPositions(dark.map((v) => ({ lat: v.lat, lng: v.lng })));

  let status: AisGoingDarkStatus = "normal";
  if (darkRatio >= opts.anomalyDarkRatio && darkCount >= opts.minDarkCount) status = "anomaly";
  else if (darkRatio >= opts.watchDarkRatio && darkCount >= opts.minDarkCount) status = "watch";

  // 오탐 차단 2 (28차 점검): 표본 교체·레저선만 사라진 경우는 신호로 올리지 않는다
  let suppressed: AisGoingDarkResult["suppressed"] = null;
  if (status !== "normal") {
    // 30차 점검: 직전 배가 하나도 안 남고 새 배로 통째 바뀐 칸(다카르 30→0+17, 쿠치만 16→0+8)은 정박지 표본 교체다.
    // 진짜 차단이면 남은 배도 새 배도 없이 빈다(그 경우는 위의 coverage_gap·receiver 판정이 맡는다).
    const continuing = previousCount - darkCount - movedOut;
    // 33차 점검: 코펜하겐·외레순 66척 중 1척만 남고 40척이 새로 잡힌 칸 — 남은 배가 5% 이하이고 새 배가 사라진 배의 절반 이상이면 같은 표본 교체다
    const wholesaleSwap =
      newCount > 0 &&
      (continuing <= 0 || (continuing <= Math.max(1, Math.floor(previousCount * 0.05)) && newCount >= darkCount * 0.5));
    const turnover =
      wholesaleSwap ||
      (newCount >= darkCount * SAMPLE_TURNOVER_NEW_RATIO && currentCount >= previousCount * SAMPLE_TURNOVER_KEEP_RATIO);
    const relevantPrev = [...prevNorm.map.values()].filter((v) => !isLowSignalAisType(v.shipType)).length;
    const relevantDark = dark.filter((v) => !isLowSignalAisType(v.shipType)).length;
    const relevantRatio = relevantPrev > 0 ? relevantDark / relevantPrev : 0;
    let relevantStatus: AisGoingDarkStatus = "normal";
    if (relevantPrev >= opts.minVessels) {
      if (relevantRatio >= opts.anomalyDarkRatio && relevantDark >= opts.minDarkCount) relevantStatus = "anomaly";
      else if (relevantRatio >= opts.watchDarkRatio && relevantDark >= opts.minDarkCount) relevantStatus = "watch";
    }
    if (turnover) {
      suppressed = "sample_turnover";
      status = "normal";
    } else if (relevantStatus !== status) {
      if (relevantStatus === "normal") suppressed = "leisure_only";
      status = relevantStatus;
    }
  }

  const limit = opts.maxDarkList;
  return {
    status,
    reason: null,
    dtMinutes,
    previousCount,
    currentCount,
    darkCount,
    movedOutCount: movedOut,
    newCount,
    darkRatio: Math.round(darkRatio * 10_000) / 10_000,
    breakdown,
    darkMmsiList: darkList.slice(0, limit),
    darkMmsiListTruncated: darkList.length > limit,
    cluster,
    thresholds,
    invalidRows,
    suppressed,
  };
}


export type AisReceiverHealth = {
  healthy: boolean | null;
  reason: string | null;
  previousTotal: number;
  currentTotal: number;
};

/**
 * 전역 버킷 척수로 그 시각 AIS 수신이 살아 있었는지 가늠한다.
 * - 둘 중 하나라도 `minTotal` 미만 → healthy null (판단 보류 — 적은 표본으로 '건강'을 지어내지 않는다)
 * - 현재가 직전의 `collapseRatio` 미만 → healthy false (수신 장애 의심)
 * - 그 밖에는 healthy true
 */
export function assessAisReceiverHealth(
  previousTotal: number,
  currentTotal: number,
  options: { minTotal?: number; collapseRatio?: number } = {},
): AisReceiverHealth {
  const minTotal = options.minTotal ?? AIS_GOING_DARK_DEFAULTS.receiverMinTotal;
  const collapseRatio = options.collapseRatio ?? AIS_GOING_DARK_DEFAULTS.receiverCollapseRatio;
  const prev = Number.isFinite(previousTotal) ? Math.max(0, previousTotal) : 0;
  const cur = Number.isFinite(currentTotal) ? Math.max(0, currentTotal) : 0;
  if (prev < minTotal || cur < minTotal) {
    return { healthy: null, reason: "low_volume", previousTotal: prev, currentTotal: cur };
  }
  if (cur < prev * collapseRatio) {
    return { healthy: false, reason: "receiver_collapse", previousTotal: prev, currentTotal: cur };
  }
  return { healthy: true, reason: null, previousTotal: prev, currentTotal: cur };
}
