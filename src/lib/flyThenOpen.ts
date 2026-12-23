/**
 * 「먼저 날아간 뒤 → 창이 촥」 판단 — 순수 코드. 실제 실행은 hooks/useFlyThenOpen.
 *
 * 카드로 창을 열 때 지도가 뒤에서 따라 움직이면, 창이 먼저 화면을 덮고 나서 지도가
 * 뒤늦게 도착한다. 사용자가 본 순서는 "창 → 지도"인데 머릿속 순서는 "좌표 → 그 사건"이다.
 * 그래서 지도를 먼저 짧게 보내 착지시키고, 착지에 맞춰 창을 연다.
 *
 * 여기서 정하는 것:
 *  - 갈지 말지 (좌표가 없거나, 이미 그 자리를 보고 있거나, 지구본이 없거나, 모션 줄이기)
 *  - 얼마나 걸릴지 (멀수록 조금 길게, 그래도 900ms를 넘기지 않는다)
 *  - 어떤 시선으로 착지할지 (35~45° 틸트, 이동 방향을 바라본다)
 *
 * 900ms 상한이 중요한 이유: 이건 연출이지 대기 시간이 아니다. 사용자가 카드를 눌렀는데
 * 창이 1초 넘게 안 뜨면 그냥 느린 앱이 된다.
 */

import { flightDistanceKm, headingDeg, planArcFlight, type FlightPlan, type FlightPose } from "@/lib/flyArc";
import { clampMapLibrePitch } from "@/lib/mapLibreBasemap";

/** 착지 틸트 — 사건 위로 꽂히는 각. globe 투영 상한(55°) 안에서 35~45°만 쓴다 */
export const LANDING_PITCH_MIN = 35;
export const LANDING_PITCH_MAX = 45;

export const FLY_OPEN = {
  /** 이 비행 길이 안에서 끝낸다 */
  minMs: 480,
  maxMs: 820,
  /** 착지 뒤 창이 뜨기까지의 여유 — ease 잔여를 덮는다 */
  settleMs: 90,
  /** 착지 신호(moveend)를 못 받아도 이 시간이면 연다 */
  capMs: 900,
  /** 이보다 가까우면 이미 그 자리로 본다 */
  alreadyThereKm: 120,
  /** 같은 자리라도 지금 이 배수보다 멀리서 보고 있으면 날아간다 */
  alreadyThereAltitudeFactor: 1.7,
  /** 이 거리부터는 이동 방향을 바라보고 꽂힌다. 가까운 홉은 지구를 돌리지 않는다 */
  headingFromKm: 600,
  /** 착지 지점 타겟 펄스가 퍼지는 시간 */
  pulseMs: 2_400,
  /**
   * 착지 펄스를 보여 주는 시간 — 창은 이만큼 뒤에 열린다.
   * 펄스가 퍼지는 걸 볼 새도 없이 창이 화면을 덮으면, 착지했다는 표시를 만든 의미가 없다(2026-12-14).
   * 0.7초는 "보이는 시간"의 상한이다 — 지도 클릭·ESC로 언제든 건너뛴다.
   */
  pulseHoldMs: 700,
} as const;

/** 멀수록 조금 길게 — 그래도 상한을 넘지 않는다 */
export function resolveOpenFlightMs(distanceKm: number, fromAltitude: number, toAltitude: number): number {
  const span = Number.isFinite(distanceKm) ? Math.max(0, Math.min(1, distanceKm / 12_000)) : 0;
  // 줌 단계(octave) 차이 — 멀리서 오면 가까이 오는 것보다 오래 걸려야 속이 안 상한다
  const zoomSteps = Math.abs(
    Math.log2((Number.isFinite(fromAltitude) ? fromAltitude : toAltitude) + 0.06) -
      Math.log2(toAltitude + 0.06),
  );
  const ms = FLY_OPEN.minMs + span * 140 + Math.min(3.6, zoomSteps) * 66;
  return Math.round(Math.max(FLY_OPEN.minMs, Math.min(FLY_OPEN.maxMs, ms)));
}

/**
 * 지도 화면(캔버스)을 직접 누른 것인가 — 비행 중 한 번 더 누르면 연기는 여기서 끝낸다.
 * 카드·닫기 단추처럼 다른 것을 누른 클릭은 여기서 가로채지 않는다(그 클릭은 자기 일을 한다).
 */
export function isMapSurfaceTarget(target: unknown): boolean {
  if (target == null || typeof target !== "object") return false;
  const el = target as { tagName?: unknown };
  return typeof el.tagName === "string" && el.tagName.toUpperCase() === "CANVAS";
}

/** 카메라가 목표 좌표·고도에 닿았는가 — 착지 신호로 쓴다 */
export function isAtTargetPose(
  pose: { lat: number; lng: number; altitude: number } | null | undefined,
  target: { lat: number; lng: number; altitude: number },
): boolean {
  if (!pose) return false;
  if (!Number.isFinite(pose.lat) || !Number.isFinite(pose.lng) || !Number.isFinite(pose.altitude)) {
    return false;
  }
  const degTolerance = 0.15;
  const altTolerance = Math.max(0.06, target.altitude * 0.12);
  return (
    Math.abs(pose.lat - target.lat) <= degTolerance &&
    Math.abs(pose.lng - target.lng) <= degTolerance * 1.6 &&
    Math.abs(pose.altitude - target.altitude) <= altTolerance
  );
}

/** 착지 틸트 — 멀리서 오면 더 숙여 꽂는다 */
export function resolveLandingPitch(distanceKm: number): number {
  const span = Number.isFinite(distanceKm) ? Math.max(0, Math.min(1, distanceKm / 12_000)) : 0;
  return clampMapLibrePitch(
    Math.round(LANDING_PITCH_MIN + span * (LANDING_PITCH_MAX - LANDING_PITCH_MIN)),
  );
}

export type FlyOpenCoordinates = { lat?: number | null; lng?: number | null };

export type FlyOpenRequest = {
  coords?: FlyOpenCoordinates | null;
  /** 지금 카메라. 지구본이 없으면 null */
  camera?: FlightPose | null;
  /** 착지 고도 */
  targetAltitude?: number;
  /** 강제로 정할 착지 틸트·방위. 없으면 거리로 정한다 */
  pitch?: number;
  bearing?: number;
  /**
   * true면 지금 보고 있는 고도를 유지하지 않고 targetAltitude 로 줌인한다.
   * 기본(false)은 2026-12-19 규칙 — 지금 높이를 유지해 콜아웃을 잘못 눌러도
   * 위성 바닥으로 꽂히지 않는다. UKMTO 피격 알림처럼 「그 해역으로 꽂히는」
   * 줌인이 목적인 곳에서만 켠다. 이미 그보다 가까이 보고 있으면 더 당기지 않는다.
   */
  zoomIn?: boolean;
  globeReady: boolean;
  reducedMotion: boolean;
};

export type FlyOpenDecision =
  | {
      kind: "open-now";
      reason: "coords-missing" | "already-there" | "globe-not-ready" | "reduced-motion";
    }
  | {
      kind: "fly-then-open";
      lat: number;
      lng: number;
      altitude: number;
      pitch: number;
      bearing: number;
      durationMs: number;
      /** 이 시간이 지나면 착지 신호가 없어도 창을 연다 */
      openAfterMs: number;
      distanceKm: number;
      plan: FlightPlan;
    };

/** 카드로 창을 열 때 — 갈지 말지, 어떻게 갈지 */
export function decideFlyThenOpen(req: FlyOpenRequest): FlyOpenDecision {
  const lat = req.coords?.lat;
  const lng = req.coords?.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { kind: "open-now", reason: "coords-missing" };
  }
  if (!req.globeReady || !req.camera) {
    return { kind: "open-now", reason: "globe-not-ready" };
  }
  if (req.reducedMotion) {
    return { kind: "open-now", reason: "reduced-motion" };
  }

  const requested = Math.max(0.14, req.targetAltitude ?? 0.5);
  const camera = req.camera;
  /**
   * 착지 고도는 "지금 보고 있는 높이"를 유지한다(2026-12-19 사용자 보고
   * "콜아웃창 잘못 누르면 위성뷰로 빠진다").
   *
   * 예전에는 언제나 0.5(지도 줌 ~11 = Esri 위성 사진이 화면을 채우는 높이)로 꽂혔다.
   * 그래서 콜아웃을 잘못 눌러 사건 파일이 열리기만 해도 지구본이 사라지고
   * 위성 사진이 떴다. 이제는 카메라를 그 자리로 옮기기만 하고 고도는 사용자가
   * 휠·확대 단추로 정한 높이 그대로 둔다 — 명시적으로 확대하지 않는 한
   * 인텔(일반) 뷰가 유지된다. requested는 더 멀리서 보게 만드는 데만 쓰고,
   * 그보다 가까이 들어가지 않는다.
   */
  const cameraAltitude = Number.isFinite(camera.altitude) ? camera.altitude : requested;
  const targetAltitude = Math.max(
    0.14,
    req.zoomIn === true ? Math.min(requested, cameraAltitude) : cameraAltitude,
  );
  const distanceKm = flightDistanceKm(camera, { lat: lat as number, lng: lng as number });
  const sameSpot =
    Number.isFinite(distanceKm) &&
    distanceKm <= FLY_OPEN.alreadyThereKm &&
    camera.altitude <=
      targetAltitude * (req.zoomIn === true ? 1.12 : FLY_OPEN.alreadyThereAltitudeFactor);
  if (sameSpot) {
    return { kind: "open-now", reason: "already-there" };
  }

  const durationMs = resolveOpenFlightMs(distanceKm, camera.altitude, targetAltitude);
  const pitch = clampMapLibrePitch(req.pitch ?? resolveLandingPitch(distanceKm));
  const bearing =
    req.bearing ??
    (Number.isFinite(distanceKm) && distanceKm >= FLY_OPEN.headingFromKm
      ? Math.round(headingDeg(camera, { lat: lat as number, lng: lng as number }))
      : (camera.bearing ?? 0));

  const to: FlightPose = {
    lat: lat as number,
    lng: lng as number,
    altitude: targetAltitude,
    pitch,
    bearing,
  };
  const plan = planArcFlight({
    from: camera,
    to,
    durationMs,
    landingPitch: pitch,
    landingBearing: bearing,
    // 카드 한 장 여는 데 궤도까지 올라가면 굼뜨다 — 지금 고도에서 살짝만 올라 스윕한다
    maxAltitude: Math.max(camera.altitude, targetAltitude) + 0.35,
  });

  return {
    kind: "fly-then-open",
    lat: to.lat,
    lng: to.lng,
    altitude: targetAltitude,
    pitch,
    bearing,
    durationMs,
    openAfterMs: Math.min(FLY_OPEN.capMs, durationMs + FLY_OPEN.settleMs),
    distanceKm,
    plan,
  };
}
