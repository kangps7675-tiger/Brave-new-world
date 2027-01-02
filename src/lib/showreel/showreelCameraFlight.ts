/**
 * 라이브 쇼릴 · 조준 비행 카메라 계획 — 영화식 3단 비행.
 *
 *   1) fly-out      — 지금 보던 곳에서 살짝 물러난다(고도를 1.9 이상으로 올린다)
 *   2) bearing-spin — 목표를 향해 날아가며 선회한다(방위를 반대편까지 돌려 궤도처럼 돈다)
 *   3) dive         — 위성·지형 타일이 있으면 z 14.5~15.5 까지, 없으면 도시 수준까지 내려꽂는다
 *
 * - 순수 함수다. MapLibre·DOM 을 모른다. 각 단계는 `pointOfView(pov, durationMs)` 한 번으로
 *   실행되므로 프레임마다 JS 를 돌리지 않는다(GPU 이징).
 * - 사용자 입력이 들어오면 호출부가 남은 단계를 즉시 버린다(여기서는 계획만 만든다).
 * - `prefers-reduced-motion` 이면 이동 없이 목표로 바로 뛴다(durationMs 0).
 */

import { mapLibreZoomToAltitude } from "@/lib/mapLibreBasemap";

/** fly-out 고도 — 지구본이 한눈에 들어오는 거리 */
export const SHOWREEL_FLY_OUT_ALTITUDE = 1.9;
export const SHOWREEL_FLY_OUT_MS = 800;
/** 선회하며 접근하는 중간 고도 */
export const SHOWREEL_SPIN_ALTITUDE = 0.55;
export const SHOWREEL_SPIN_MS = 900;
/** 내려꽂기 단계 시간 */
export const SHOWREEL_DIVE_MS = 2300;

/** 위성·지형 타일이 있을 때 내려꽂는 줌 (14.5~15.5 안) */
export const SHOWREEL_LOCKON_ZOOM_SATELLITE = 15.0;
export const SHOWREEL_LOCKON_ZOOM_MIN = 14.5;
export const SHOWREEL_LOCKON_ZOOM_MAX = 15.5;
/** 벡터 바탕만 있을 때의 내려꽂기 줌 — 시가지 수준 */
export const SHOWREEL_LOCKON_ZOOM_VECTOR = 12.4;

export const SHOWREEL_LOCKON_TOTAL_MS = SHOWREEL_FLY_OUT_MS + SHOWREEL_SPIN_MS + SHOWREEL_DIVE_MS;

export type FlightCamera = {
  lat: number;
  lng: number;
  altitude: number;
  bearing?: number;
  pitch?: number;
};

export type FlightPhaseName = "instant" | "fly-out" | "bearing-spin" | "dive";

export type FlightPov = {
  lat: number;
  lng: number;
  altitude: number;
  bearing: number;
  pitch: number;
};

export type FlightPhase = {
  name: FlightPhaseName;
  /** 이 단계를 시작할 때까지 기다리는 시간(ms) */
  delayMs: number;
  durationMs: number;
  pov: FlightPov;
};

export type ShowreelFlightPlan = {
  phases: FlightPhase[];
  totalMs: number;
  finalZoom: number;
  /** 위성·지형 타일 덕에 z 14.5 이상으로 내려꽂았는가 */
  deepZoom: boolean;
};

export type ShowreelFlightInput = {
  from: FlightCamera;
  target: { lat: number; lng: number };
  /** 지형(위성) 바탕이 켜져 있는가 — GlobeDashboard 의 basemapMode === "terrain" */
  satelliteTiles: boolean;
  reducedMotion?: boolean;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** 방위를 0~360 으로 정규화 */
export function normalizeBearing(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const n = ((deg % 360) + 360) % 360;
  return n === 360 ? 0 : n;
}

/** A → B 의 초기 방위(도) — 정북 0, 시계 방향 */
export function initialBearing(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const toRad = Math.PI / 180;
  const φ1 = from.lat * toRad;
  const φ2 = to.lat * toRad;
  const Δλ = (to.lng - from.lng) * toRad;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return normalizeBearing((Math.atan2(y, x) * 180) / Math.PI);
}

/** 내려꽂기 최종 줌 — 위성·지형 타일이 있으면 14.5~15.5, 없으면 벡터 줌 */
export function lockOnZoom(satelliteTiles: boolean): number {
  return satelliteTiles
    ? clamp(SHOWREEL_LOCKON_ZOOM_SATELLITE, SHOWREEL_LOCKON_ZOOM_MIN, SHOWREEL_LOCKON_ZOOM_MAX)
    : SHOWREEL_LOCKON_ZOOM_VECTOR;
}

/** 줌 → 지구본 고도 (기존 카메라 곡선 그대로) */
export function altitudeForZoom(zoom: number): number {
  return mapLibreZoomToAltitude(clamp(zoom, 2.2, 22));
}

/**
 * 3단 비행 계획을 만든다. 좌표가 잘못되면 빈 계획(phases 0개, totalMs 0)을 돌려준다.
 */
export function planShowreelFlight(input: ShowreelFlightInput): ShowreelFlightPlan {
  const { from, target } = input;
  if (
    !finite(from?.lat) ||
    !finite(from?.lng) ||
    !finite(target?.lat) ||
    !finite(target?.lng) ||
    Math.abs(target.lat) > 90 ||
    Math.abs(target.lng) > 180
  ) {
    return { phases: [], totalMs: 0, finalZoom: 0, deepZoom: false };
  }

  const finalZoom = lockOnZoom(Boolean(input.satelliteTiles));
  const deepZoom = Boolean(input.satelliteTiles);
  const finalAltitude = altitudeForZoom(finalZoom);
  const fromBearing = normalizeBearing(finite(from.bearing) ? from.bearing : 0);
  const heading = initialBearing(from, target);

  if (input.reducedMotion) {
    return {
      phases: [
        {
          name: "instant",
          delayMs: 0,
          durationMs: 0,
          pov: { lat: target.lat, lng: target.lng, altitude: finalAltitude, bearing: fromBearing, pitch: 0 },
        },
      ],
      totalMs: 0,
      finalZoom,
      deepZoom,
    };
  }

  const flyOutAltitude = Math.max(finite(from.altitude) ? from.altitude : 0, SHOWREEL_FLY_OUT_ALTITUDE);
  // 선회 단계는 목표 방위의 반대편까지 돌아 두고, 내려꽂기에서 정방위로 돌아온다
  const spinBearing = normalizeBearing(heading + 180);

  const phases: FlightPhase[] = [
    {
      name: "fly-out",
      delayMs: 0,
      durationMs: SHOWREEL_FLY_OUT_MS,
      pov: { lat: from.lat, lng: from.lng, altitude: flyOutAltitude, bearing: fromBearing, pitch: 0 },
    },
    {
      name: "bearing-spin",
      delayMs: SHOWREEL_FLY_OUT_MS,
      durationMs: SHOWREEL_SPIN_MS,
      pov: { lat: target.lat, lng: target.lng, altitude: SHOWREEL_SPIN_ALTITUDE, bearing: spinBearing, pitch: 0 },
    },
    {
      name: "dive",
      delayMs: SHOWREEL_FLY_OUT_MS + SHOWREEL_SPIN_MS,
      durationMs: SHOWREEL_DIVE_MS,
      pov: { lat: target.lat, lng: target.lng, altitude: finalAltitude, bearing: heading, pitch: 0 },
    },
  ];

  return { phases, totalMs: SHOWREEL_LOCKON_TOTAL_MS, finalZoom, deepZoom };
}

/** 화면 아래 캡션용 — `SAT z 15.0` / `MAP z 12.4` */
export function flightZoomLabel(plan: ShowreelFlightPlan, en: boolean): string {
  if (!plan.finalZoom) return "";
  const zone = plan.deepZoom ? (en ? "SAT" : "위성") : en ? "MAP" : "지도";
  return `${zone} z ${plan.finalZoom.toFixed(1)}`;
}

export type FlightPhaseStatus = FlightPhaseName | "done";

export type ShowreelFlightController = {
  pointOfView: (pov: FlightPov, durationMs: number) => unknown;
  onPhase?: (status: FlightPhaseStatus) => void;
};

export type ShowreelFlightHandle = {
  /** 남은 단계를 즉시 버린다(사용자 입력·정류장 변경·언마운트) */
  cancel: () => void;
  /** 단계가 모두 끝나거나 취소됐는지 */
  readonly finished: boolean;
};

/**
 * 계획을 타이머로 실행한다. 단계마다 `pointOfView(pov, durationMs)` 한 번만 부르고
 * 프레임 루프는 돌리지 않는다. `cancel()` 하면 남은 타이머를 전부 지운다.
 *
 * MapLibre `easeTo` 는 사용자가 끌거나 휠을 굴리면 스스로 멈추지만, **예약된 다음 단계**는
 * 여기서 취소하지 않으면 그대로 날아간다 — 그래서 호출부가 입력 즉시 `cancel()` 을 부른다.
 */
export function runShowreelFlight(
  plan: ShowreelFlightPlan,
  controller: ShowreelFlightController,
  timers: { setTimeout: (fn: () => void, ms: number) => number; clearTimeout: (id: number) => void } = {
    setTimeout: (fn, ms) => Number(globalThis.setTimeout(fn, ms)),
    clearTimeout: (id) => globalThis.clearTimeout(id),
  },
): ShowreelFlightHandle {
  let canceled = false;
  let finished = plan.phases.length === 0;
  const ids: number[] = [];
  if (finished) {
    controller.onPhase?.("done");
    return { cancel: () => undefined, get finished() { return finished; } };
  }

  const runPhase = (index: number) => {
    if (canceled) return;
    const phase = plan.phases[index]!;
    try {
      controller.pointOfView(phase.pov, phase.durationMs);
    } catch {
      /* 지도가 아직 없으면 이 단계는 건너뛴다 */
    }
    controller.onPhase?.(phase.name);
    const isLast = index === plan.phases.length - 1;
    if (isLast) {
      const settle = timers.setTimeout(() => {
        if (canceled) return;
        finished = true;
        controller.onPhase?.("done");
      }, Math.max(0, phase.durationMs));
      ids.push(settle);
    }
  };

  plan.phases.forEach((phase, index) => {
    if (phase.delayMs <= 0) {
      runPhase(index);
      return;
    }
    ids.push(
      timers.setTimeout(() => {
        runPhase(index);
      }, phase.delayMs),
    );
  });

  return {
    cancel() {
      canceled = true;
      for (const id of ids) timers.clearTimeout(id);
      ids.length = 0;
    },
    get finished() {
      return finished;
    },
  };
}
