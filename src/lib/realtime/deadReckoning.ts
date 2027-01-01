/**
 * 선박(AIS)·항공기(ADS-B) Dead-Reckoning 위치 보간 — 순수 계산부.
 *
 * ── 무엇을 하나 ──────────────────────────────────────────────────────
 * 마지막으로 **실제 수신한** 좌표·속도·침로·시각만으로, 그 뒤 지금까지 흐른
 * 시간만큼 대권(great-circle)을 따라 이동한 **추정 위치**를 계산한다.
 * 서버·WebSocket·유료 API 없이 클라이언트에서 비용 $0으로 1초 감을 만든다.
 *
 * ── 정직하게 지키는 선 ──────────────────────────────────────────────
 *  · 새로운 좌표를 지어내지 않는다 — 입력은 수신 필드(lat/lng/SOG·COG·timestamp)뿐이다.
 *  · 과도 외삽 차단:
 *      - 최대 10분(`maxExtrapolationMs`)까지만 외삽하고, 더 오래된 좌표는 10분으로 자른다.
 *      - 비현실 속도는 선박 60kn · 항공기 1500kn로 클램프한다(`speed-clamped`).
 *      - 정지 표적(속도 없음/최소 미만)은 움직이지 않는다(`not-moving`).
 *      - 침로를 모르면 방향을 만들지 않는다(`no-course`).
 *      - 수신 시각이 없거나 미래면 외삽하지 않는다(`no-fix-time` · `future-fix`).
 *  · 결과에는 언제나 `isExtrapolated`와 이유(`reason`)가 붙는다.
 *    보간 좌표는 「추정 위치」이지 관측 위치가 아니다.
 *
 * 이 파일은 React·지도·DOM을 모른다. 단위 테스트가 그대로 부른다.
 */

/** 지구 평균 반지름(km) — WGS84 평균 */
export const EARTH_RADIUS_KM = 6371.0088;
/** 1해리(nautical mile) = 1852 m */
export const NM_TO_KM = 1.852;

/** 최대 외삽 시간 — 이보다 오래된 수신 좌표는 이만큼만 움직여 보여 준다 */
export const MAX_EXTRAPOLATION_MS = 10 * 60_000;

export type DeadReckoningKind = "vessel" | "aircraft";

export type DeadReckonPreset = {
  kind: DeadReckoningKind;
  /** 외삽 상한(ms) */
  maxExtrapolationMs: number;
  /** 이보다 느리면 정지 표적으로 보고 움직이지 않는다(kn) */
  minSpeedKnots: number;
  /** 비현실 속도 클램프 상한(kn) */
  maxSpeedKnots: number;
};

/** 선박(AIS) 프리셋 — 초고속 여객선·군함을 덮되 비현실 속도는 자른다 */
export const VESSEL_DR_PRESET: DeadReckonPreset = Object.freeze({
  kind: "vessel",
  maxExtrapolationMs: MAX_EXTRAPOLATION_MS,
  minSpeedKnots: 1,
  maxSpeedKnots: 60,
});

/** 항공기(ADS-B) 프리셋 — 여객기 순항(약 470kn)·초음속 전투기까지 덮고 1500kn에서 자른다 */
export const AIRCRAFT_DR_PRESET: DeadReckonPreset = Object.freeze({
  kind: "aircraft",
  maxExtrapolationMs: MAX_EXTRAPOLATION_MS,
  minSpeedKnots: 2,
  maxSpeedKnots: 1500,
});

export function deadReckonPresetFor(kind: DeadReckoningKind): DeadReckonPreset {
  return kind === "aircraft" ? AIRCRAFT_DR_PRESET : VESSEL_DR_PRESET;
}

/** 수신 필드만 담은 입력 — 어댑터가 AIS/ADS-B 레코드에서 이 모양으로 옮긴다 */
export type DeadReckonInput = {
  lat: number;
  lng: number;
  speedKnots?: number | null;
  courseDeg?: number | null;
  /** 수신 좌표의 기준 시각(epoch ms) — 없으면 외삽하지 않는다 */
  fixTimeMs?: number | null;
};

export type DeadReckonReason =
  | "none"
  | "invalid-position"
  | "no-fix-time"
  | "future-fix"
  | "not-moving"
  | "no-course"
  | "max-extrapolation"
  | "speed-clamped";

export type DeadReckonedPosition = {
  /** 보정된(외삽된) 추정 좌표 — 보간하지 않으면 수신 좌표 그대로 */
  lat: number;
  lng: number;
  /** 마지막 실제 수신 좌표 */
  reportedLat: number;
  reportedLng: number;
  /** 이 좌표가 외삽 추정인가 */
  isExtrapolated: boolean;
  /** 수신 시각부터 지금까지 흐른 시간(ms, >= 0) */
  elapsedMs: number;
  /** 실제로 움직임 계산에 쓴 시간(ms) — 최대 10분으로 잘림 */
  appliedMs: number;
  /** 계산에 쓴 속도(kn) — 클램프 후 */
  speedKnots: number | null;
  /** 원래 속도가 상한을 넘어 잘렸는가 */
  speedClamped: boolean;
  /** 계산에 쓴 침로(도, 0=북 · 시계방향) */
  courseDeg: number | null;
  /** 수신 좌표에서 추정 좌표까지 대권 거리(km) */
  distanceKm: number;
  reason: DeadReckonReason;
};

/** 침로를 [0, 360)으로 정규화 — 0(북)은 유효값으로 남긴다. 비유한값은 null */
export function normalizeCourseDeg(course: number | null | undefined): number | null {
  if (typeof course !== "number" || !Number.isFinite(course)) return null;
  const wrapped = ((course % 360) + 360) % 360;
  return wrapped >= 360 ? 0 : wrapped;
}

/** 타임스탬프 문자열(ISO) 또는 epoch ms → epoch ms. 해석 불가면 null */
export function parseFixTimeMs(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 1e11 ? value : null;
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * 대권(great-circle)을 따라 출발점에서 `bearingDeg` 방향으로 `distanceKm` 이동한 점.
 * 구면 공식 — 적도·고위도·날짜변경선 모두 같은 식으로 처리한다.
 */
export function greatCircleDestination(
  latDeg: number,
  lngDeg: number,
  bearingDeg: number,
  distanceKm: number,
): { lat: number; lng: number } {
  if (
    !Number.isFinite(latDeg) ||
    !Number.isFinite(lngDeg) ||
    !Number.isFinite(bearingDeg) ||
    !Number.isFinite(distanceKm) ||
    distanceKm === 0
  ) {
    return { lat: latDeg, lng: lngDeg };
  }
  const delta = distanceKm / EARTH_RADIUS_KM;
  const theta = (bearingDeg * Math.PI) / 180;
  const phi1 = (latDeg * Math.PI) / 180;
  const lambda1 = (lngDeg * Math.PI) / 180;
  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );
  const lat = Math.max(-90, Math.min(90, (phi2 * 180) / Math.PI));
  const lngRaw = (lambda2 * 180) / Math.PI;
  const lng = ((((lngRaw + 180) % 360) + 360) % 360) - 180;
  return { lat, lng };
}

function stationary(
  input: DeadReckonInput,
  reason: DeadReckonReason,
  extra: Partial<DeadReckonedPosition> = {},
): DeadReckonedPosition {
  return {
    lat: Number(input.lat),
    lng: Number(input.lng),
    reportedLat: Number(input.lat),
    reportedLng: Number(input.lng),
    isExtrapolated: false,
    elapsedMs: 0,
    appliedMs: 0,
    speedKnots: null,
    speedClamped: false,
    courseDeg: null,
    distanceKm: 0,
    reason,
    ...extra,
  };
}

/**
 * 마지막 수신 좌표 하나를 지금 시각 기준으로 외삽한다.
 *
 * @returns 언제나 값 — 움직이지 않거나 데이터가 모자라면 수신 좌표를 그대로 돌려주고 `isExtrapolated: false`.
 */
export function deadReckonPosition(
  input: DeadReckonInput,
  options: { nowMs: number; preset?: DeadReckonPreset },
): DeadReckonedPosition {
  const preset = options.preset ?? VESSEL_DR_PRESET;
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return stationary(input, "invalid-position", { lat, lng, reportedLat: lat, reportedLng: lng });
  }

  const nowMs = options.nowMs;
  const fixTimeMs = input.fixTimeMs;
  if (typeof fixTimeMs !== "number" || !Number.isFinite(fixTimeMs)) {
    return stationary(input, "no-fix-time");
  }
  const rawElapsed = nowMs - fixTimeMs;
  if (!Number.isFinite(rawElapsed) || rawElapsed <= 0) {
    return stationary(input, "future-fix", { elapsedMs: Math.max(0, Number.isFinite(rawElapsed) ? rawElapsed : 0) });
  }
  const elapsedMs = Math.min(rawElapsed, preset.maxExtrapolationMs);

  const rawSpeed = input.speedKnots;
  if (typeof rawSpeed !== "number" || !Number.isFinite(rawSpeed) || rawSpeed <= 0 || rawSpeed < preset.minSpeedKnots) {
    return stationary(input, "not-moving", { elapsedMs });
  }
  const speedClamped = rawSpeed > preset.maxSpeedKnots;
  const speedKnots = Math.min(rawSpeed, preset.maxSpeedKnots);

  const courseDeg = normalizeCourseDeg(input.courseDeg);
  if (courseDeg === null) {
    return stationary(input, "no-course", { elapsedMs, speedKnots, speedClamped });
  }

  const distanceKm = speedKnots * NM_TO_KM * (elapsedMs / 3_600_000);
  if (distanceKm <= 0) {
    return stationary(input, "not-moving", { elapsedMs, speedKnots, speedClamped, courseDeg });
  }
  const dest = greatCircleDestination(lat, lng, courseDeg, distanceKm);
  const reason: DeadReckonReason = speedClamped
    ? "speed-clamped"
    : rawElapsed > preset.maxExtrapolationMs
      ? "max-extrapolation"
      : "none";

  return {
    lat: dest.lat,
    lng: dest.lng,
    reportedLat: lat,
    reportedLng: lng,
    isExtrapolated: true,
    elapsedMs,
    appliedMs: elapsedMs,
    speedKnots,
    speedClamped,
    courseDeg,
    distanceKm,
    reason,
  };
}

/* ── 실제 수신 레코드 → DeadReckonInput 어댑터 ───────────────────── */

/** AIS 선박 레코드 중 위치 보간이 쓰는 필드만 */
export type AisFixLike = {
  lat: number;
  lng: number;
  speedOverGround?: number | null;
  courseOverGround?: number | null;
  trueHeading?: number | null;
  timestamp?: string | null;
};

/** ADS-B 항공기 레코드 중 위치 보간이 쓰는 필드만 */
export type AdsbFixLike = {
  lat: number;
  lng: number;
  groundSpeed?: number | null;
  track?: number | null;
  trueHeading?: number | null;
  magHeading?: number | null;
  timestamp?: string | null;
  /** 마지막 위치 메시지로부터 흐른 초(ADS-B seen_pos) */
  seen?: number | null;
};

/** AIS: SOG(kn) · COG(없으면 trueHeading) · timestamp만 쓴다 */
export function vesselFixFromAis(v: AisFixLike): DeadReckonInput {
  const course =
    typeof v.courseOverGround === "number" && Number.isFinite(v.courseOverGround)
      ? v.courseOverGround
      : typeof v.trueHeading === "number" && Number.isFinite(v.trueHeading)
        ? v.trueHeading
        : null;
  return {
    lat: v.lat,
    lng: v.lng,
    speedKnots: v.speedOverGround ?? null,
    courseDeg: course,
    fixTimeMs: parseFixTimeMs(v.timestamp),
  };
}

/**
 * ADS-B: groundSpeed(kn) · track(없으면 trueHeading → magHeading) · timestamp.
 * timestamp가 없으면 `seen`(초)으로 수신 시각을 복원한다 — 둘 다 없으면 외삽하지 않는다.
 */
export function aircraftFixFromAdsb(a: AdsbFixLike, nowMs: number): DeadReckonInput {
  let fixTimeMs = parseFixTimeMs(a.timestamp);
  if (fixTimeMs === null && typeof a.seen === "number" && Number.isFinite(a.seen) && a.seen >= 0) {
    fixTimeMs = nowMs - a.seen * 1000;
  }
  const course =
    typeof a.track === "number" && Number.isFinite(a.track)
      ? a.track
      : typeof a.trueHeading === "number" && Number.isFinite(a.trueHeading)
        ? a.trueHeading
        : typeof a.magHeading === "number" && Number.isFinite(a.magHeading)
          ? a.magHeading
          : null;
  return {
    lat: a.lat,
    lng: a.lng,
    speedKnots: a.groundSpeed ?? null,
    courseDeg: course,
    fixTimeMs,
  };
}

/** 항공기 항로(방위)가 화면에서 도는 방향 — symbol rotate에 쓰는 값과 같은 규칙 */
export function aircraftHeadingDeg(a: Pick<AdsbFixLike, "track" | "trueHeading">): number | null {
  if (typeof a.track === "number" && Number.isFinite(a.track)) return normalizeCourseDeg(a.track);
  if (typeof a.trueHeading === "number" && Number.isFinite(a.trueHeading)) return normalizeCourseDeg(a.trueHeading);
  return null;
}

/* ── 항적 트레일 · 속도 벡터 (GPU 배치 선 레이어용 GeoJSON) ───────── */

export const VESSEL_DR_COLOR = "#5eead4";
export const AIRCRAFT_DR_COLOR = "#fbbf24";

/** 꼬리선 길이 기준 시간 — 현재 속도로 이 시간 동안 간 거리만큼 뒤로 그린다 */
export const DR_TRAIL_WINDOW_MS = 60_000;
/** 속도 벡터 길이 기준 시간 — 현재 속도로 이 시간 동안 갈 거리만큼 앞으로 그린다 */
export const DR_VECTOR_WINDOW_MS = 180_000;
/** 꼬리선·벡터 최대 길이(km) — 저줌에서 지구를 가로지르지 않게 */
export const DR_MAX_TRAIL_KM: Record<DeadReckoningKind, number> = { vessel: 4, aircraft: 30 };
export const DR_MAX_VECTOR_KM: Record<DeadReckoningKind, number> = { vessel: 6, aircraft: 45 };
/** 이보다 짧은 선은 그리지 않는다(km) */
export const DR_MIN_LINE_KM = 0.05;
/** 한 번에 그리는 선 쌍(트레일+벡터)의 최대 개체 수 — 나머지 마커는 위치만 보간한다 */
export const DR_MAX_MOTION_TRACKS = 1400;

export type DrMovedTrack = {
  id: string;
  kind: DeadReckoningKind;
  position: DeadReckonedPosition;
};

export type DrMotionFeatureKind = "trail" | "vector";

/**
 * 보간된 개체마다 꼬리선(뒤)과 속도 벡터(앞)를 만든다.
 * 모두 현재 침로·속도에서 계산한 **추정**이며 `isExtrapolated: true`로 표시한다.
 * 침로/속도가 없으면 선을 만들지 않는다.
 */
export function buildDrMotionFeatures(
  tracks: readonly DrMovedTrack[],
  options: { maxTracks?: number } = {},
): GeoJSON.FeatureCollection {
  const maxTracks = Math.max(0, options.maxTracks ?? DR_MAX_MOTION_TRACKS);
  const features: GeoJSON.Feature[] = [];

  for (const track of tracks) {
    if (features.length >= maxTracks * 2) break;
    const p = track.position;
    if (!p.isExtrapolated || p.courseDeg === null || p.speedKnots === null) continue;
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    const kind = track.kind;
    const color = kind === "aircraft" ? AIRCRAFT_DR_COLOR : VESSEL_DR_COLOR;
    const kmPerMs = (p.speedKnots * NM_TO_KM) / 3_600_000;

    const trailKm = Math.min(kmPerMs * DR_TRAIL_WINDOW_MS, DR_MAX_TRAIL_KM[kind]);
    if (trailKm >= DR_MIN_LINE_KM) {
      const tail = greatCircleDestination(p.lat, p.lng, (p.courseDeg + 180) % 360, trailKm);
      features.push({
        type: "Feature",
        properties: {
          kind: "trail",
          trackKind: kind,
          id: track.id,
          color,
          opacity: 0.3,
          isExtrapolated: true,
        },
        geometry: {
          type: "LineString",
          coordinates: [
            [tail.lng, tail.lat],
            [p.lng, p.lat],
          ],
        },
      });
    }

    const vectorKm = Math.min(kmPerMs * DR_VECTOR_WINDOW_MS, DR_MAX_VECTOR_KM[kind]);
    if (vectorKm >= DR_MIN_LINE_KM) {
      const head = greatCircleDestination(p.lat, p.lng, p.courseDeg, vectorKm);
      features.push({
        type: "Feature",
        properties: {
          kind: "vector",
          trackKind: kind,
          id: track.id,
          color,
          opacity: 0.55,
          isExtrapolated: true,
        },
        geometry: {
          type: "LineString",
          coordinates: [
            [p.lng, p.lat],
            [head.lng, head.lat],
          ],
        },
      });
    }
  }

  return { type: "FeatureCollection", features };
}
