import { describe, expect, it } from "vitest";
import {
  ARC_MIN_DURATION_MS,
  ARC_MIN_KM,
  ALREADY_THERE_KM,
  arcApexAltitude,
  arcPointAt,
  flightDistanceKm,
  headingDeg,
  lerpDegrees,
  planArcFlight,
} from "./flyArc";

const SEOUL = { lat: 37.55, lng: 126.98 };
const HORMUZ = { lat: 26.57, lng: 56.25 };
const NEARBY = { lat: 37.56, lng: 126.99 };

describe("flightDistanceKm", () => {
  it("서울—호르무즈는 6,000km대다", () => {
    const km = flightDistanceKm(SEOUL, HORMUZ);
    expect(km).toBeGreaterThan(5_500);
    expect(km).toBeLessThan(7_500);
  });

  it("같은 좌표는 0", () => {
    expect(flightDistanceKm(SEOUL, SEOUL)).toBeCloseTo(0, 6);
  });

  it("숫자가 아니면 NaN", () => {
    expect(Number.isNaN(flightDistanceKm(SEOUL, { lat: Number.NaN, lng: 0 }))).toBe(true);
  });
});

describe("headingDeg · lerpDegrees", () => {
  it("동쪽으로 가면 90°, 남쪽이면 180°", () => {
    expect(headingDeg({ lat: 0, lng: 0 }, { lat: 0, lng: 10 })).toBeCloseTo(90, 0);
    expect(headingDeg({ lat: 10, lng: 0 }, { lat: 0, lng: 0 })).toBeCloseTo(180, 0);
  });

  it("350°→10° 보간은 0°를 지난다 (먼 길로 돌지 않는다)", () => {
    expect(lerpDegrees(350, 10, 0.5)).toBeCloseTo(0, 5);
    expect(lerpDegrees(10, 350, 0.5)).toBeCloseTo(0, 5);
  });
});

describe("arcPointAt", () => {
  it("t=0·t=1은 양 끝점", () => {
    const start = arcPointAt(SEOUL, HORMUZ, 0);
    const end = arcPointAt(SEOUL, HORMUZ, 1);
    expect(start.lat).toBeCloseTo(SEOUL.lat, 6);
    expect(start.lng).toBeCloseTo(SEOUL.lng, 6);
    expect(end.lat).toBeCloseTo(HORMUZ.lat, 6);
    expect(end.lng).toBeCloseTo(HORMUZ.lng, 6);
  });

  it("중간점은 두 끝 사이 경도에 있고, 양 끝에서 같은 거리다", () => {
    const mid = arcPointAt(SEOUL, HORMUZ, 0.45);
    expect(mid.lng).toBeGreaterThan(HORMUZ.lng);
    expect(mid.lng).toBeLessThan(SEOUL.lng);
    // 대권은 직선으로 내려가지 않는다 — 서울—호르무즈는 중간에서 북쪽으로 불룩하다
    const toStart = flightDistanceKm(mid, SEOUL);
    const toEnd = flightDistanceKm(mid, HORMUZ);
    expect(toStart / toEnd).toBeCloseTo(0.45 / 0.55, 1);
  });
});

describe("arcApexAltitude", () => {
  it("출발·도착보다 높고, 궤도 상한을 넘지 않는다", () => {
    const apex = arcApexAltitude(1.18, 0.5, 6_500);
    expect(apex).toBeGreaterThan(1.18);
    expect(apex).toBeLessThanOrEqual(7.2);
  });

  it("상한을 주면 그 위로 올라가지 않는다", () => {
    expect(arcApexAltitude(1.18, 0.5, 9_000, 1.4)).toBeLessThanOrEqual(1.4);
  });
});

describe("planArcFlight", () => {
  it("가까운 이동은 한 다리 그대로 — 시간·착지 시선 보존", () => {
    const plan = planArcFlight({
      from: { ...SEOUL, altitude: 1.18 },
      to: { ...NEARBY, altitude: 0.5, pitch: 38, bearing: 90 },
      durationMs: 700,
    });
    expect(plan.arc).toBe(false);
    expect(plan.legs).toHaveLength(1);
    expect(plan.legs[0].durationMs).toBe(700);
    expect(plan.legs[0].pitch).toBe(38);
    expect(plan.legs[0].bearing).toBe(90);
    expect(plan.distanceKm).toBeLessThan(ALREADY_THERE_KM);
  });

  it("먼 이동은 두 다리 — 합이 전체 시간이고, 1단은 살짝, 2단은 목표", () => {
    const plan = planArcFlight({
      from: { ...SEOUL, altitude: 1.18, pitch: 8, bearing: 0 },
      to: { ...HORMUZ, altitude: 0.5, pitch: 38, bearing: 240 },
      durationMs: 2_800,
    });
    expect(plan.arc).toBe(true);
    expect(plan.legs).toHaveLength(2);
    expect(plan.legs[0].durationMs + plan.legs[1].durationMs).toBe(2_800);
    expect(plan.distanceKm).toBeGreaterThan(ARC_MIN_KM);
    // 1단은 지구를 훑는 낮은 틸트, 2단은 목표 좌표에 꽂히는 착지 틸트
    expect(plan.legs[0].pitch).toBeLessThan(plan.legs[1].pitch);
    expect(plan.legs[1].pitch).toBe(38);
    expect(plan.legs[1].lat).toBeCloseTo(HORMUZ.lat, 6);
    expect(plan.legs[1].altitude).toBeCloseTo(0.5, 6);
    // 꼭대기는 출발·도착보다 높다
    expect(plan.legs[0].altitude).toBeGreaterThan(1.18);
  });

  it("짧은 시간(480ms 미만)은 쪼개 봐야 단계가 안 보인다 — 한 다리", () => {
    const plan = planArcFlight({
      from: { ...SEOUL, altitude: 1.18 },
      to: { ...HORMUZ, altitude: 0.5 },
      durationMs: ARC_MIN_DURATION_MS - 1,
    });
    expect(plan.arc).toBe(false);
    expect(plan.legs).toHaveLength(1);
  });

  it("duration 0(스냅)은 한 다리 0ms — 개입 스냅이 아크 예약을 남기지 않는다", () => {
    const plan = planArcFlight({
      from: { ...SEOUL, altitude: 1.18 },
      to: { ...HORMUZ, altitude: 0.5 },
      durationMs: 0,
    });
    expect(plan.legs).toHaveLength(1);
    expect(plan.legs[0].durationMs).toBe(0);
  });

  it("고도 상한이 이미 꼭대기면 아크를 쓰지 않는다 (창의 줌아웃 잠금과 싸우지 않게)", () => {
    const plan = planArcFlight({
      from: { ...SEOUL, altitude: 1.18 },
      to: { ...HORMUZ, altitude: 0.5 },
      durationMs: 2_800,
      maxAltitude: 1.2,
    });
    expect(plan.arc).toBe(false);
  });
});
