import { describe, expect, it } from "vitest";
import { moonLitFraction, moonPoint, moonSunSeparation, sunPoint } from "./celestial";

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
