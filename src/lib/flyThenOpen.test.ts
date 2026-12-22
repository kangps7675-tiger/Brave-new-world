import { describe, expect, it } from "vitest";
import {
  FLY_OPEN,
  LANDING_PITCH_MAX,
  LANDING_PITCH_MIN,
  decideFlyThenOpen,
  isAtTargetPose,
  isMapSurfaceTarget,
  resolveLandingPitch,
  resolveOpenFlightMs,
} from "./flyThenOpen";

const SEOUL = { lat: 37.55, lng: 126.98, altitude: 3.2 };
const HORMUZ = { lat: 26.57, lng: 56.25, altitude: 0.5 };

describe("decideFlyThenOpen — 언제 연기하고 언제 바로 여는가", () => {
  it("좌표가 없으면 바로 연다 (RSS 거시 속보 등)", () => {
    const d = decideFlyThenOpen({
      coords: { lat: Number.NaN, lng: 10 },
      camera: SEOUL,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d).toEqual({ kind: "open-now", reason: "coords-missing" });
  });

  it("지구본이 없으면(폰 목록 등) 바로 연다", () => {
    const d = decideFlyThenOpen({
      coords: SEOUL,
      camera: null,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d).toEqual({ kind: "open-now", reason: "globe-not-ready" });
  });

  it("모션 줄이기 설정이면 바로 연다", () => {
    const d = decideFlyThenOpen({
      coords: HORMUZ,
      camera: SEOUL,
      globeReady: true,
      reducedMotion: true,
    });
    expect(d).toEqual({ kind: "open-now", reason: "reduced-motion" });
  });

  it("이미 그 자리를 가까이 보고 있으면 지도를 흔들지 않고 연다", () => {
    const d = decideFlyThenOpen({
      coords: { lat: HORMUZ.lat, lng: HORMUZ.lng },
      camera: { ...HORMUZ, altitude: 0.6 },
      globeReady: true,
      reducedMotion: false,
    });
    expect(d).toEqual({ kind: "open-now", reason: "already-there" });
  });

  it("멀리서 보고 있으면 날아간다 — 다만 지금 높이를 유지한다(위성 바닥으로 꽂지 않는다)", () => {
    const d = decideFlyThenOpen({
      coords: HORMUZ,
      camera: SEOUL,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("fly-then-open");
    if (d.kind !== "fly-then-open") return;
    expect(d.altitude).toBe(SEOUL.altitude);
    expect(d.altitude).toBeGreaterThanOrEqual(2.9);
  });

  it("같은 자리에서 제자리면 지도를 흔들지 않고 연다", () => {
    const d = decideFlyThenOpen({
      coords: HORMUZ,
      camera: { ...HORMUZ, altitude: 4 },
      globeReady: true,
      reducedMotion: false,
    });
    expect(d).toEqual({ kind: "open-now", reason: "already-there" });
  });

  it("먼 카드는 900ms 안에 착지하고, 35~45° 틸트로 꽂힌다", () => {
    const d = decideFlyThenOpen({
      coords: HORMUZ,
      camera: SEOUL,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("fly-then-open");
    if (d.kind !== "fly-then-open") return;
    expect(d.openAfterMs).toBeLessThanOrEqual(FLY_OPEN.capMs);
    expect(d.durationMs).toBeGreaterThanOrEqual(FLY_OPEN.minMs);
    expect(d.durationMs).toBeLessThanOrEqual(FLY_OPEN.maxMs);
    expect(d.pitch).toBeGreaterThanOrEqual(LANDING_PITCH_MIN);
    expect(d.pitch).toBeLessThanOrEqual(LANDING_PITCH_MAX);
    expect(d.altitude).toBe(SEOUL.altitude);
    // 먼 이동은 이동 방향을 바라보고 착지한다(지구를 돌려 세운다)
    expect(d.bearing).toBeGreaterThan(180);
    expect(d.bearing).toBeLessThan(300);
    expect(d.plan.arc).toBe(true);
  });

  it("가까운 카드는 지구를 돌리지 않는다 — 지금 방위를 유지", () => {
    const d = decideFlyThenOpen({
      coords: { lat: 30.1, lng: 57.4 },
      camera: { lat: 26.6, lng: 56.3, altitude: 1.6, bearing: 12 },
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("fly-then-open");
    if (d.kind !== "fly-then-open") return;
    expect(d.bearing).toBe(12);
  });
});

describe("decideFlyThenOpen zoomIn — UKMTO 알림처럼 줌인이 목적일 때", () => {
  it("멀리서 오면 지금 고도를 유지하지 않고 요청한 줌 고도로 꽂힌다", () => {
    const d = decideFlyThenOpen({
      coords: { lat: HORMUZ.lat, lng: HORMUZ.lng },
      camera: SEOUL,
      targetAltitude: 1.882,
      zoomIn: true,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("fly-then-open");
    if (d.kind !== "fly-then-open") return;
    expect(d.altitude).toBe(1.882);
    expect(d.durationMs).toBeGreaterThanOrEqual(FLY_OPEN.minMs);
    expect(d.durationMs).toBeLessThanOrEqual(FLY_OPEN.maxMs);
  });

  it("같은 자리라도 멀리서 보고 있으면 줌인한다", () => {
    const d = decideFlyThenOpen({
      coords: { lat: HORMUZ.lat, lng: HORMUZ.lng },
      camera: { lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: 3.0 },
      targetAltitude: 1.882,
      zoomIn: true,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("fly-then-open");
    if (d.kind === "fly-then-open") expect(d.altitude).toBe(1.882);
  });

  it("이미 그보다 가까이 보고 있으면 더 당기지 않는다", () => {
    const d = decideFlyThenOpen({
      coords: { lat: HORMUZ.lat, lng: HORMUZ.lng },
      camera: { lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: 0.4 },
      targetAltitude: 1.882,
      zoomIn: true,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("open-now");
  });

  it("zoomIn을 켜지 않으면 예전처럼 지금 고도를 유지한다", () => {
    const d = decideFlyThenOpen({
      coords: { lat: HORMUZ.lat, lng: HORMUZ.lng },
      camera: SEOUL,
      targetAltitude: 1.882,
      globeReady: true,
      reducedMotion: false,
    });
    expect(d.kind).toBe("fly-then-open");
    if (d.kind === "fly-then-open") expect(d.altitude).toBe(SEOUL.altitude);
  });
});

describe("resolveOpenFlightMs · resolveLandingPitch", () => {
  it("멀수록 조금 길어지지만 상한을 넘지 않는다", () => {
    const near = resolveOpenFlightMs(200, 1.2, 0.5);
    const far = resolveOpenFlightMs(12_000, 6.05, 0.5);
    expect(near).toBeGreaterThanOrEqual(FLY_OPEN.minMs);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThanOrEqual(FLY_OPEN.maxMs);
  });

  it("틸트는 35~45° 안", () => {
    for (const km of [0, 500, 4_000, 12_000]) {
      const pitch = resolveLandingPitch(km);
      expect(pitch).toBeGreaterThanOrEqual(LANDING_PITCH_MIN);
      expect(pitch).toBeLessThanOrEqual(LANDING_PITCH_MAX);
    }
    expect(resolveLandingPitch(12_000)).toBeGreaterThan(resolveLandingPitch(0));
  });
});

describe("isAtTargetPose", () => {
  it("목표 근처면 착지로 본다", () => {
    expect(isAtTargetPose({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: 0.51 }, HORMUZ)).toBe(true);
  });

  it("멀거나 고도가 다르면 아직 아니다", () => {
    expect(isAtTargetPose({ lat: HORMUZ.lat + 1, lng: HORMUZ.lng, altitude: 0.5 }, HORMUZ)).toBe(false);
    expect(isAtTargetPose({ lat: HORMUZ.lat, lng: HORMUZ.lng, altitude: 2.4 }, HORMUZ)).toBe(false);
    expect(isAtTargetPose(null, HORMUZ)).toBe(false);
  });
});

describe("isMapSurfaceTarget", () => {
  it("지도 캔버스 클릭만 비행 스킵으로 본다", () => {
    expect(isMapSurfaceTarget({ tagName: "canvas" })).toBe(true);
    expect(isMapSurfaceTarget({ tagName: "DIV" })).toBe(false);
    expect(isMapSurfaceTarget(null)).toBe(false);
    expect(isMapSurfaceTarget("canvas")).toBe(false);
  });
});

describe("FLY_OPEN.pulseHoldMs — 착지 펄스를 보고 나서 창이 열린다", () => {
  it("0.7초쯤 기다린다 — 같은 틱에 창이 덮지 않는다", () => {
    expect(FLY_OPEN.pulseHoldMs).toBeGreaterThanOrEqual(600);
    expect(FLY_OPEN.pulseHoldMs).toBeLessThanOrEqual(900);
  });

  it("펄스가 살아 있는 동안 안에서 끝난다 — 고리가 다 퍼지기 전에 창이 와도, 다 사라진 뒤에 오지도 않는다", () => {
    expect(FLY_OPEN.pulseHoldMs).toBeLessThan(FLY_OPEN.pulseMs);
  });

  it("상한 타이머(900ms)는 비행 몫이라 펄스 대기와 따로 움직인다", () => {
    expect(FLY_OPEN.capMs).toBeLessThan(FLY_OPEN.pulseHoldMs + FLY_OPEN.capMs);
    expect(FLY_OPEN.pulseHoldMs + FLY_OPEN.capMs).toBeLessThanOrEqual(1_600);
  });
});
