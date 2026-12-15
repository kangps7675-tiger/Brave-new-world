import { describe, expect, it } from "vitest";
import { sunPoint } from "@/lib/celestial";
import {
  NIGHT_FADE_DEEP_SIN,
  NIGHT_FADE_DAY_SIN,
  latitudeForTileRow,
  longitudeForTileCol,
  nightShadeWeight,
  nightWeightForTile,
  solarElevationDeg,
  solarSinElevation,
  subsolarPoint,
  terminatorLatitude,
} from "@/lib/solarTerminator";

const at = (iso: string) => Date.parse(iso);

describe("subsolarPoint — 태양 직하점", () => {
  it("celestial.ts의 태양 위치와 같은 값을 쓴다 — 해와 달과 밤 경계가 같은 해를 본다", () => {
    for (const iso of ["2026-01-05T03:00:00Z", "2026-06-21T12:00:00Z", "2026-12-16T00:40:00Z"]) {
      const when = at(iso);
      const mine = subsolarPoint(when);
      const theirs = sunPoint(new Date(when));
      expect(mine.lat).toBeCloseTo(theirs.lat, 9);
      expect(mine.lon).toBeCloseTo(theirs.lng, 9);
    }
  });

  it("6월 하지에는 적위가 +23.4° 근처다", () => {
    const sun = subsolarPoint(at("2026-06-21T12:00:00Z"));
    expect(sun.lat).toBeGreaterThan(23.3);
    expect(sun.lat).toBeLessThan(23.6);
    // 그리니치 정오 — 경도 0 근처
    expect(Math.abs(sun.lon)).toBeLessThan(1);
  });

  it("12월 하지에는 적위가 −23.4° 근처다", () => {
    const sun = subsolarPoint(at("2026-12-21T12:00:00Z"));
    expect(sun.lat).toBeLessThan(-23.3);
    expect(sun.lat).toBeGreaterThan(-23.6);
    expect(Math.abs(sun.lon)).toBeLessThan(1);
  });

  it("적도분점에는 적위가 0 근처다", () => {
    const sun = subsolarPoint(at("2026-03-20T12:00:00Z"));
    expect(Math.abs(sun.lat)).toBeLessThan(0.3);
  });

  it("한 시간에 15°씩 서쪽으로 간다", () => {
    const a = subsolarPoint(at("2026-12-15T12:00:00Z"));
    const b = subsolarPoint(at("2026-12-15T13:00:00Z"));
    let delta = a.lon - b.lon;
    if (delta < -180) delta += 360;
    if (delta > 180) delta -= 360;
    expect(delta).toBeGreaterThan(14.6);
    expect(delta).toBeLessThan(15.4);
  });

  it("경도는 −180~180 안에 머문다", () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const sun = subsolarPoint(at(`2026-12-15T${String(hour).padStart(2, "0")}:00:00Z`));
      expect(sun.lon).toBeGreaterThanOrEqual(-180);
      expect(sun.lon).toBeLessThanOrEqual(180);
    }
  });
});

describe("solarSinElevation · terminatorLatitude — 경계 기하", () => {
  const sun = subsolarPoint(at("2026-12-15T15:40:00Z"));

  it("직하점에서는 태양 고도가 90°다", () => {
    expect(solarElevationDeg(sun.lat, sun.lon, sun)).toBeCloseTo(90, 1);
  });

  it("직하점의 반대편에서는 −90°다", () => {
    const lat = -sun.lat;
    const lon = sun.lon > 0 ? sun.lon - 180 : sun.lon + 180;
    expect(solarElevationDeg(lat, lon, sun)).toBeCloseTo(-90, 1);
  });

  it("경계 곡선 위의 점은 모두 태양 고도 0이다", () => {
    for (const testSun of [
      subsolarPoint(at("2026-06-21T12:00:00Z")),
      subsolarPoint(at("2026-12-21T00:00:00Z")),
      subsolarPoint(at("2026-03-20T12:00:00Z")),
      sun,
    ]) {
      for (let lon = -180; lon <= 180; lon += 1) {
        const lat = terminatorLatitude(lon, testSun);
        expect(Number.isFinite(lat)).toBe(true);
        expect(Math.abs(solarElevationDeg(lat, lon, testSun))).toBeLessThan(0.001);
      }
    }
  });

  it("겨울(남반구 여름)에 북극은 밤, 남극은 낮이다", () => {
    expect(nightShadeWeight(solarSinElevation(90, 0, sun))).toBe(1);
    expect(nightShadeWeight(solarSinElevation(-90, 0, sun))).toBe(0);
  });

  it("여름(북반구 여름)에는 그 반대다", () => {
    const june = subsolarPoint(at("2026-06-21T12:00:00Z"));
    expect(nightShadeWeight(solarSinElevation(90, 0, june))).toBe(0);
    expect(nightShadeWeight(solarSinElevation(-90, 0, june))).toBe(1);
  });
});

describe("nightShadeWeight — 박명 폭", () => {
  it("깊은 밤·완전한 낮은 양 끝에 붙는다", () => {
    expect(nightShadeWeight(NIGHT_FADE_DEEP_SIN)).toBe(1);
    expect(nightShadeWeight(NIGHT_FADE_DEEP_SIN - 0.3)).toBe(1);
    expect(nightShadeWeight(NIGHT_FADE_DAY_SIN)).toBe(0);
    expect(nightShadeWeight(NIGHT_FADE_DAY_SIN + 0.3)).toBe(0);
  });

  it("경계에서는 중간값으로 부드럽게 넘어간다", () => {
    const middle = nightShadeWeight((NIGHT_FADE_DEEP_SIN + NIGHT_FADE_DAY_SIN) / 2);
    expect(middle).toBeGreaterThan(0.4);
    expect(middle).toBeLessThan(0.6);
  });

  it("태양 고도가 낮아질수록 단조 증가한다", () => {
    let previous = -1;
    for (let sin = 0.2; sin >= -0.3; sin -= 0.01) {
      const weight = nightShadeWeight(sin);
      expect(weight).toBeGreaterThanOrEqual(previous);
      previous = weight;
    }
  });

  it("경계 띠 중심을 기준으로 양쪽이 1로 맞물린다", () => {
    const center = (NIGHT_FADE_DEEP_SIN + NIGHT_FADE_DAY_SIN) / 2;
    for (const offset of [0.05, 0.1, 0.3, 0.6]) {
      expect(nightShadeWeight(center + offset) + nightShadeWeight(center - offset)).toBeCloseTo(
        1,
        6,
      );
    }
  });
});

describe("타일 좌표 → 위경도", () => {
  it("타일 행·열이 지구 범위 안에 있다", () => {
    for (let row = 0; row < 256; row += 51) {
      const lat = latitudeForTileRow(2, 1, row, 256);
      expect(lat).toBeGreaterThan(-86);
      expect(lat).toBeLessThan(86);
    }
    const west = longitudeForTileCol(2, 0, 0, 256);
    const east = longitudeForTileCol(2, 3, 255, 256);
    expect(west).toBeGreaterThan(-180);
    expect(east).toBeLessThan(180);
  });

  it("야경이 대낮 화면에 뜨지 않는다 — 낮 타일은 밤 정도가 0이다", () => {
    const sun = subsolarPoint(at("2026-12-15T15:40:00Z")); // 태양은 대서양 상공
    // 태양 바로 아래 타일(z2)은 전부 낮
    const tiles = Math.pow(2, 2);
    const x = Math.floor(((sun.lon + 180) / 360) * tiles);
    const latRad = (sun.lat * Math.PI) / 180;
    const y = Math.floor(
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * tiles,
    );
    const weights = nightWeightForTile(2, x, y, 64, 64, sun);
    let max = 0;
    for (let i = 0; i < weights.length; i += 1) max = Math.max(max, weights[i]);
    expect(max).toBe(0);
  });

  it("그린란드(북위 72°, 서경 40°)는 12월 현지 자정에 완전히 밤이다", () => {
    // 태양이 서경 139°에 온 02:40 UTC — 그린란드 현지 자정
    const midnight = subsolarPoint(at("2026-12-16T02:40:00Z"));
    expect(nightShadeWeight(solarSinElevation(72, -40, midnight))).toBe(1);
  });

  it("그린란드 정오라도 태양이 지평선 아래라 지형이 눌린다", () => {
    // 12월 북위 72°는 정오에도 태양 고도가 −5° 남짓 — 대낮 색으로 남으면 안 된다
    const noon = subsolarPoint(at("2026-12-15T15:40:00Z"));
    const weight = nightShadeWeight(solarSinElevation(72, -40, noon));
    expect(weight).toBeGreaterThan(0.5);
    expect(weight).toBeLessThan(1);
  });

  it("밤 타일은 그 타일 전체가 밤이다", () => {
    const sun = subsolarPoint(at("2026-12-15T15:40:00Z"));
    // 같은 시각 00:40 KST 동아시아 — 태양 반대편(z2, x=3, y=1)
    const weights = nightWeightForTile(2, 3, 1, 64, 64, sun);
    for (let i = 0; i < weights.length; i += 1) expect(weights[i]).toBe(1);
  });

  it("지구 전체로 보면 밤이 절반쯤이다", () => {
    const sun = subsolarPoint(at("2026-12-15T15:40:00Z"));
    let total = 0;
    let count = 0;
    for (let x = 0; x < 4; x += 1) {
      for (let y = 0; y < 4; y += 1) {
        const weights = nightWeightForTile(2, x, y, 32, 32, sun);
        for (let i = 0; i < weights.length; i += 1) {
          total += weights[i];
          count += 1;
        }
      }
    }
    const mean = total / count;
    expect(mean).toBeGreaterThan(0.42);
    expect(mean).toBeLessThan(0.54);
  });
});
