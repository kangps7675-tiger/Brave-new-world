/**
 * 지구본 카메라의 「2단 아크」비행 계획 — 순수 코드. 그리는 일은 useGlobeCamera가 맡는다.
 *
 * 왜 두 다리인가:
 *  직선 줌인은 멀리서 출발할 때 화면이 납작하게 늘어나며 목표로 빨려 들어간다. 어디서
 *  어디로 갔는지 읽히지 않고, 도착해도 "내려다보는" 느낌이 없다. 멀리 갈수록 고도를 한 번
 *  올려 지구를 스윕하고(1단), 목표 위에서 기울어진 시선으로 꽂히며(2단) 착지하게 나눈다.
 *  2단은 첫 다리 중간지점에서 고도를 확 올리고, 둘째 다리에서 목표로 내려앉는다.
 *
 * 지키는 것:
 *  - 가까운 이동은 나누지 않는다. 두 다리로 쪼개면 짧은 홉이 오히려 굼떠진다.
 *  - 전체 시간은 호출부가 준 durationMs 그대로다. busy 가드·타이머가 이 값을 믿는다.
 *  - 고도는 globeCamera의 상하한을 넘지 않는다(구가 사라지거나 지면이 깨지는 구간 금지).
 */

import {
  GLOBAL_ORBIT_MAX_ALTITUDE,
  clampGlobeAltitude,
} from "@/lib/globeCamera";

export type FlightPose = {
  lat: number;
  lng: number;
  altitude: number;
  /** MapLibre pitch (0=직하). 없으면 0으로 본다 */
  pitch?: number;
  /** MapLibre bearing */
  bearing?: number;
};

export type FlightLeg = {
  lat: number;
  lng: number;
  altitude: number;
  pitch: number;
  bearing: number;
  durationMs: number;
};

export type FlightPlan = {
  legs: FlightLeg[];
  totalMs: number;
  distanceKm: number;
  /** 2단 아크를 썼는가 — 테스트·로그용 */
  arc: boolean;
};

/** 이보다 가까우면 두 다리로 쪼개지 않는다 (한반도 폭 정도) */
export const ARC_MIN_KM = 1_400;
/** 이보다 짧은 비행은 쪼개 봐야 단계가 안 보인다 */
export const ARC_MIN_DURATION_MS = 480;
/** 아크 꼭대기 위치 — 목표까지의 경로 비율. 절반보다 이르게 꺾어야 목표가 일찍 시야에 든다 */
export const ARC_MIDPOINT_T = 0.45;
/** 이미 이 거리 안이면 다른 곳으로 보지 않는다 */
export const ALREADY_THERE_KM = 90;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function toCart(lat: number, lng: number) {
  const phi = lat * DEG2RAD;
  const lambda = lng * DEG2RAD;
  const cosPhi = Math.cos(phi);
  return {
    x: cosPhi * Math.cos(lambda),
    y: cosPhi * Math.sin(lambda),
    z: Math.sin(phi),
  };
}

function fromCart(x: number, y: number, z: number) {
  const hyp = Math.hypot(x, y);
  return {
    lat: Math.atan2(z, hyp) * RAD2DEG,
    lng: Math.atan2(y, x) * RAD2DEG,
  };
}

/** 두 좌표 사이 대권 거리(km) */
export function flightDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  if (
    !Number.isFinite(from.lat) ||
    !Number.isFinite(from.lng) ||
    !Number.isFinite(to.lat) ||
    !Number.isFinite(to.lng)
  ) {
    return Number.NaN;
  }
  const a = toCart(from.lat, from.lng);
  const b = toCart(to.lat, to.lng);
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  return Math.acos(dot) * 6371;
}

/** 대권 위의 한 점 — t=0이면 from, t=1이면 to. 아크 꼭대기를 잡는 데 쓴다 */
export function arcPointAt(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  t: number,
): { lat: number; lng: number } {
  const a = toCart(from.lat, from.lng);
  const b = toCart(to.lat, to.lng);
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return { lat: to.lat, lng: to.lng };
  const sinOmega = Math.sin(omega);
  const s0 = Math.sin((1 - t) * omega) / sinOmega;
  const s1 = Math.sin(t * omega) / sinOmega;
  return fromCart(s0 * a.x + s1 * b.x, s0 * a.y + s1 * b.y, s0 * a.z + s1 * b.z);
}

/** from → to 초기 방위(도, 0=북). 착지할 때 이 방향을 바라보고 꽂힌다 */
export function headingDeg(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const phi1 = from.lat * DEG2RAD;
  const phi2 = to.lat * DEG2RAD;
  const dLambda = (to.lng - from.lng) * DEG2RAD;
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const deg = Math.atan2(y, x) * RAD2DEG;
  return ((deg % 360) + 360) % 360;
}

/** 각도 보간 — 350°→10°가 0°를 지나 20°만 돌게 (장단 경로) */
export function lerpDegrees(from: number, to: number, t: number): number {
  let delta = ((to - from + 540) % 360) - 180;
  if (!Number.isFinite(delta)) delta = 0;
  return (from + delta * t + 360) % 360;
}

/** 아크 꼭대기 고도 — 출발·도착보다 높고, 궤도 상한을 넘지 않는다 */
export function arcApexAltitude(
  fromAltitude: number,
  toAltitude: number,
  distanceKm: number,
  maxAltitude = GLOBAL_ORBIT_MAX_ALTITUDE,
): number {
  const base = Math.max(clampGlobeAltitude(fromAltitude), clampGlobeAltitude(toAltitude));
  const boost = Math.min(2.4, 0.35 + Math.max(0, distanceKm) / 5_200);
  const ceiling = Math.min(maxAltitude, GLOBAL_ORBIT_MAX_ALTITUDE);
  return clampGlobeAltitude(Math.min(ceiling, base + boost));
}

export type ArcFlightInput = {
  from: FlightPose;
  to: FlightPose;
  /** 전체 비행 시간. 두 다리의 합이 이 값이 된다 */
  durationMs: number;
  /** 착지 시선. 없으면 to.pitch */
  landingPitch?: number;
  /** 착지 방위. 없으면 to.bearing, 그것도 없으면 이동 방향 */
  landingBearing?: number;
  minArcKm?: number;
  /**
   * 아크 꼭대기 고도 상한 — 근접 시야에 들어와 있으면(창의 줌아웃 상한) 그 위로 올라가지 않는다.
   * 상한을 넘는 아크는 카메라 클램프와 싸우며 화면이 튄다.
   */
  maxAltitude?: number;
};

/**
 * 비행 계획을 만든다. 가까운 이동은 다리 하나, 먼 이동은 아크 두 다리.
 * legs의 durationMs 합은 항상 durationMs와 같다(반올림 오차는 마지막 다리가 먹는다).
 */
export function planArcFlight(input: ArcFlightInput): FlightPlan {
  const durationMs = Number.isFinite(input.durationMs) ? Math.max(0, input.durationMs) : 0;
  const distanceKm = flightDistanceKm(input.from, input.to);
  const landingPitch = Number.isFinite(input.landingPitch)
    ? (input.landingPitch as number)
    : (input.to.pitch ?? 0);
  const travelBearing = headingDeg(input.from, input.to);
  const landingBearing = Number.isFinite(input.landingBearing)
    ? (input.landingBearing as number)
    : (input.to.bearing ?? travelBearing);
  const targetAltitude = clampGlobeAltitude(input.to.altitude);

  const single: FlightLeg = {
    lat: input.to.lat,
    lng: input.to.lng,
    altitude: targetAltitude,
    pitch: landingPitch,
    bearing: landingBearing,
    durationMs,
  };

  const minArcKm = input.minArcKm ?? ARC_MIN_KM;
  const canArc =
    durationMs >= ARC_MIN_DURATION_MS &&
    Number.isFinite(distanceKm) &&
    distanceKm >= minArcKm &&
    Math.abs(input.to.lat - input.from.lat) + Math.abs(input.to.lng - input.from.lng) > 1e-4;

  if (!canArc) {
    return { legs: [single], totalMs: durationMs, distanceKm, arc: false };
  }

  const apex = arcApexAltitude(input.from.altitude, targetAltitude, distanceKm, input.maxAltitude);
  // 꼭대기가 출발·도착보다 확실히 높지 않으면(이미 궤도에 있으면) 아크를 쓸 이유가 없다
  if (apex <= Math.max(input.from.altitude, targetAltitude) + 0.05) {
    return { legs: [single], totalMs: durationMs, distanceKm, arc: false };
  }

  const mid = arcPointAt(input.from, input.to, ARC_MIDPOINT_T);
  const legOneMs = Math.max(200, Math.round(durationMs * ARC_MIDPOINT_T));

  const legs: FlightLeg[] = [
    {
      lat: mid.lat,
      lng: mid.lng,
      altitude: apex,
      // 1단은 살짝만 숙여 지구를 훑는다 — 궤도에서 크게 기울면 시선이 우주로 나간다
      pitch: Math.round(landingPitch * 0.45),
      bearing: lerpDegrees(input.from.bearing ?? travelBearing, landingBearing, 0.5),
      durationMs: legOneMs,
    },
    {
      ...single,
      durationMs: durationMs - legOneMs,
    },
  ];

  return { legs, totalMs: durationMs, distanceKm, arc: true };
}
