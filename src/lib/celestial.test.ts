import { describe, expect, it } from "vitest";
import {
  AU_KM,
  moonLitFraction,
  moonPoint,
  moonSunSeparation,
  planetPoints,
  sunAzimuthDeg,
  sunPoint,
} from "./celestial";

describe("sunPoint", () => {
  it("12월 지점 무렵 적위는 약 -23.4도다", () => {
    const p = sunPoint(new Date("2026-12-21T12:00:00Z"));
    expect(p.dec).toBeGreaterThan(-23.6);
    expect(p.dec).toBeLessThan(-23.2);
  });

  it("춘분 무렵 적위는 0에 가깝다", () => {
    const p = sunPoint(new Date("2026-03-20T14:46:00Z"));
    expect(Math.abs(p.dec)).toBeLessThan(0.3);
  });

  it("UTC 정오의 해하점 경도는 그리니치 근처다(균시차 범위 안)", () => {
    for (const d of ["2026-02-11", "2026-06-15", "2026-11-03"]) {
      const p = sunPoint(new Date(`${d}T12:00:00Z`));
      expect(Math.abs(p.lng)).toBeLessThan(5);
    }
  });

  it("6시간이 지나면 해하점이 서쪽으로 약 90도 간다", () => {
    const a = sunPoint(new Date("2026-06-15T06:00:00Z"));
    const b = sunPoint(new Date("2026-06-15T12:00:00Z"));
    const d = (((b.lng - a.lng) % 360) + 360) % 360;
    expect(d).toBeGreaterThan(-95 + 360 - 5);
    expect(d).toBeLessThan(360 - 85);
  });
});

describe("sunAzimuthDeg — 산맥 음영 빛 방향", () => {
  it("적도에서 해가 동쪽·서쪽·북쪽에 있으면 방위각은 90·270·0이다", () => {
    expect(sunAzimuthDeg(0, 0, { lat: 0, lon: 90 })).toBeCloseTo(90, 5);
    expect(sunAzimuthDeg(0, 0, { lat: 0, lon: -90 })).toBeCloseTo(270, 5);
    expect(sunAzimuthDeg(0, 0, { lat: 20, lon: 0 })).toBeCloseTo(0, 5);
  });

  it("남반구에서는 해가 남쪽(더 남은 직하점)에 있으면 방위각이 180이다", () => {
    expect(sunAzimuthDeg(-30, 0, { lat: -40, lon: 0 })).toBeCloseTo(180, 5);
    expect(sunAzimuthDeg(-30, 0, { lat: -20, lon: 0 })).toBeCloseTo(0, 5);
  });

  it("직하점이 지점과 겹치면 방향을 정할 수 없으니 0을 돌려준다", () => {
    expect(sunAzimuthDeg(37.5, 127, { lat: 37.5, lon: 127 })).toBe(0);
  });

  it("결과는 항상 0 이상 360 미만이다", () => {
    for (let lat = -80; lat <= 80; lat += 20) {
      for (let lng = -180; lng < 180; lng += 45) {
        const az = sunAzimuthDeg(lat, lng, { lat: -23.4, lon: 45 });
        expect(az).toBeGreaterThanOrEqual(0);
        expect(az).toBeLessThan(360);
      }
    }
  });

  it("서울 정오 무렵(12월)에는 해가 거의 정남쪽에 있다", () => {
    // 2026-12-16 03:00 UTC = 서울 12:00 KST. 직하점은 남위 23.3도, 동경 135도 무렵
    const sun = sunPoint(new Date("2026-12-16T03:00:00Z"));
    const az = sunAzimuthDeg(37.5665, 126.978, { lat: sun.lat, lon: sun.lng });
    // 서울이 직하점보다 서쪽이라 해는 정남에서 살짝 동쪽(180도 아래)에 있다
    expect(az).toBeGreaterThan(170);
    expect(az).toBeLessThan(185);
  });

  it("해가 움직이면 방위각도 시계 방향으로 따라 돈다", () => {
    const morning = sunAzimuthDeg(36, 30, { lat: 20, lon: 60 });
    const afternoon = sunAzimuthDeg(36, 30, { lat: 20, lon: 0 });
    expect(afternoon).toBeGreaterThan(morning);
  });
});

describe("moon", () => {
  it("2000-01-06 18:14 UTC 신월에는 해와 달이 거의 같은 방향이다", () => {
    expect(moonSunSeparation(new Date("2000-01-06T18:14:00Z"))).toBeLessThan(5);
    expect(moonLitFraction(new Date("2000-01-06T18:14:00Z"))).toBeLessThan(0.01);
  });

  it("2000-01-21 04:40 UTC 보름달에는 거의 반대 방향이다", () => {
    expect(moonSunSeparation(new Date("2000-01-21T04:40:00Z"))).toBeGreaterThan(175);
    expect(moonLitFraction(new Date("2000-01-21T04:40:00Z"))).toBeGreaterThan(0.99);
  });

  it("적위는 황도 기울기와 달 궤도 기울기 안(약 ±29도)에 있다", () => {
    for (let i = 0; i < 40; i++) {
      const p = moonPoint(new Date(Date.UTC(2026, 0, 1 + i * 3)));
      expect(Math.abs(p.dec)).toBeLessThan(29.5);
    }
  });
});

/**
 * astropy 8.0.3 `get_body`(내장 역표)의 결과. 그 시각의 평균 분점 기준 적경·적위(도).
 * 달은 km, 나머지는 AU.
 */
const REFERENCE: Record<string, Record<string, [number, number, number]>> = {
  "2026-12-16T00:00:00Z": {
    sun: [263.4924, -23.3008, 0.98424], moon: [340.7983, -6.4391, 396285.8],
    mercury: [253.4451, -22.7996, 1.40016], venus: [217.2326, -11.6608, 0.53306],
    mars: [159.5291, 11.5816, 1.04686], jupiter: [149.5161, 13.3218, 4.81096], saturn: [8.3036, 0.8342, 9.12615],
  },
  "2026-03-20T12:00:00Z": {
    sun: [359.8933, -0.0462, 0.99589], moon: [16.1029, 10.5022, 369017.8],
    mercury: [339.7224, -7.3976, 0.68607], venus: [16.4155, 6.0375, 1.60718],
    mars: [345.7675, -7.2498, 2.3127], jupiter: [106.5637, 22.9275, 4.88809], saturn: [4.6163, -0.3172, 10.48629],
  },
  "2026-07-04T06:00:00Z": {
    sun: [103.3662, 22.8671, 1.01663], moon: [331.8687, -11.6425, 394868.2],
    mercury: [116.814, 17.7603, 0.5886], venus: [146.7528, 15.1418, 1.01844],
    mars: [61.9117, 20.6622, 2.09662], jupiter: [123.1702, 20.3961, 6.23107], saturn: [14.1101, 3.4319, 9.44257],
  },
  "2027-01-10T18:00:00Z": {
    sun: [291.9123, -21.9081, 0.98345], moon: [324.0399, -14.1828, 402914.06],
    mercury: [298.2262, -23.0497, 1.39158], venus: [242.1913, -17.6073, 0.72743],
    mars: [163.3223, 11.0017, 0.84016], jupiter: [148.2951, 13.8611, 4.50687], saturn: [9.021, 1.2585, 9.54963],
  },
};

const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("천문 역표와 맞춰 본 값", () => {
  for (const [iso, ref] of Object.entries(REFERENCE)) {
    it(`${iso}: 해와 달은 0.05도, 행성은 0.1도 안쪽이다`, () => {
      const date = new Date(iso);
      const sun = sunPoint(date);
      expect(angleDiff(sun.ra, ref.sun[0])).toBeLessThan(0.05);
      expect(Math.abs(sun.dec - ref.sun[1])).toBeLessThan(0.05);
      expect(Math.abs(sun.distanceKm / AU_KM - ref.sun[2])).toBeLessThan(0.0005);

      const moon = moonPoint(date);
      expect(angleDiff(moon.ra, ref.moon[0])).toBeLessThan(0.05);
      expect(Math.abs(moon.dec - ref.moon[1])).toBeLessThan(0.05);
      expect(Math.abs(moon.distanceKm - ref.moon[2])).toBeLessThan(150);

      for (const p of planetPoints(date)) {
        const want = ref[p.name];
        expect(angleDiff(p.ra, want[0])).toBeLessThan(0.1);
        expect(Math.abs(p.dec - want[1])).toBeLessThan(0.1);
      }
    });
  }

  it("달 거리는 근지점 쪽 35만 7천km대에서 원지점 쪽 40만 6천km대까지 움직인다", () => {
    let min = Infinity;
    let max = 0;
    for (let i = 0; i < 60 * 24; i++) {
      const km = moonPoint(new Date(Date.UTC(2026, 0, 1) + i * 3_600_000)).distanceKm;
      min = Math.min(min, km);
      max = Math.max(max, km);
    }
    expect(min).toBeGreaterThan(356_000);
    expect(min).toBeLessThan(366_000);
    expect(max).toBeGreaterThan(404_000);
    expect(max).toBeLessThan(407_000);
  });

  it("해 거리는 1월 초 근일점 0.983AU, 7월 초 원일점 1.017AU 쪽이다", () => {
    expect(sunPoint(new Date("2026-01-03T00:00:00Z")).distanceKm / AU_KM).toBeCloseTo(0.9833, 3);
    expect(sunPoint(new Date("2026-07-06T00:00:00Z")).distanceKm / AU_KM).toBeCloseTo(1.0167, 3);
  });

  it("금성은 가장 밝을 때 -4등급대, 목성은 -2등급대다", () => {
    const venus = planetPoints(new Date("2026-12-16T00:00:00Z")).find((p) => p.name === "venus");
    const jupiter = planetPoints(new Date("2026-12-16T00:00:00Z")).find((p) => p.name === "jupiter");
    expect(venus?.mag).toBeLessThan(-4);
    expect(jupiter?.mag).toBeLessThan(-1.5);
  });
});
