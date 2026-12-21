import { describe, expect, it } from "vitest";
import {
  MAPLIBRE_GLOBE_MIN_ZOOM,
  MAPLIBRE_LITE_MAX_ZOOM,
  MAPLIBRE_MAX_ZOOM,
  altitudeToMapLibreZoom,
  mapLibreZoomToAltitude,
} from "@/lib/mapLibreBasemap";
import { MIN_GLOBE_ALTITUDE } from "@/lib/globeCamera";

/** 예전 고도↔줌 곡선 (고도 0.08 이상에서 그대로 유지해야 한다) */
const legacyZoom = (alt: number) => 9.25 - Math.log2(alt + 0.06) * 2.35;
const LEGACY_MIN_ALTITUDE = 0.08;

describe("집·마당 수준 줌 상한 — 줌 22까지, 저사양도 줌 20까지 당길 수 있다", () => {
  it("상한은 일반 22, 저사양 20이다", () => {
    expect(MAPLIBRE_MAX_ZOOM).toBeGreaterThanOrEqual(20);
    expect(MAPLIBRE_MAX_ZOOM).toBe(22);
    // 약한 기기·초경량 모드도 상공 수백 m(줌 14)에서 멈추지 않는다
    expect(MAPLIBRE_LITE_MAX_ZOOM).toBeGreaterThanOrEqual(19.5);
    expect(MAPLIBRE_LITE_MAX_ZOOM).toBe(20);
    expect(MAPLIBRE_LITE_MAX_ZOOM).toBeLessThan(MAPLIBRE_MAX_ZOOM);
  });

  it("최저 고도가 줌 상한에 닿는다", () => {
    expect(altitudeToMapLibreZoom(MIN_GLOBE_ALTITUDE)).toBeCloseTo(MAPLIBRE_MAX_ZOOM, 6);
    expect(mapLibreZoomToAltitude(MAPLIBRE_MAX_ZOOM)).toBeCloseTo(MIN_GLOBE_ALTITUDE, 8);
  });

  it("예전 곡선은 고도 0.08 이상에서 그대로다(기존 카메라·딥링크 불변)", () => {
    for (const alt of [LEGACY_MIN_ALTITUDE, 0.1, 0.2, 0.5, 1, 2, 6.05, 7.2]) {
      expect(altitudeToMapLibreZoom(alt)).toBeCloseTo(legacyZoom(alt), 6);
    }
    expect(altitudeToMapLibreZoom(LEGACY_MIN_ALTITUDE)).toBeCloseTo(15.9158, 3);
    expect(mapLibreZoomToAltitude(15.9158)).toBeCloseTo(LEGACY_MIN_ALTITUDE, 3);
  });

  it("고도 0.08 아래는 끊김 없이 줌 22까지 이어진다", () => {
    const atLegacy = altitudeToMapLibreZoom(LEGACY_MIN_ALTITUDE);
    const justBelow = altitudeToMapLibreZoom(LEGACY_MIN_ALTITUDE - 1e-6);
    expect(justBelow - atLegacy).toBeGreaterThan(0);
    expect(justBelow - atLegacy).toBeLessThan(1e-4);

    // 단조 증가 — 고도가 낮을수록 줌이 커진다
    let prev = -Infinity;
    for (let alt = LEGACY_MIN_ALTITUDE; alt >= MIN_GLOBE_ALTITUDE; alt -= 0.004) {
      const z = altitudeToMapLibreZoom(alt);
      expect(z).toBeGreaterThan(prev);
      prev = z;
    }
    // 줌 19(집·건물이 보이는 수준)의 고도는 0보다 크고 예전 하한(0.08)보다 작다
    const alt19 = mapLibreZoomToAltitude(19);
    expect(alt19).toBeGreaterThan(0);
    expect(alt19).toBeLessThan(LEGACY_MIN_ALTITUDE);
  });

  it("왕복 변환이 줌 2.2~22 전체에서 맞는다", () => {
    for (const z of [2.2, 3.2, 5, 8, 11.25, 14, 15.5, 15.9158, 16, 17.25, 18.5, 19, 19.75, 20, 20.5, 21, 21.5, 22]) {
      expect(altitudeToMapLibreZoom(mapLibreZoomToAltitude(z))).toBeCloseTo(z, 6);
      expect(mapLibreZoomToAltitude(altitudeToMapLibreZoom(mapLibreZoomToAltitude(z)))).toBeCloseTo(
        mapLibreZoomToAltitude(z),
        8,
      );
    }
  });

  it("범위 밖은 각각의 한계로 잘린다", () => {
    expect(altitudeToMapLibreZoom(0)).toBe(MAPLIBRE_MAX_ZOOM);
    expect(altitudeToMapLibreZoom(-5)).toBe(MAPLIBRE_MAX_ZOOM);
    expect(altitudeToMapLibreZoom(1000)).toBe(MAPLIBRE_GLOBE_MIN_ZOOM);
    expect(mapLibreZoomToAltitude(30)).toBeCloseTo(MIN_GLOBE_ALTITUDE, 8);
    expect(mapLibreZoomToAltitude(-10)).toBeCloseTo(mapLibreZoomToAltitude(MAPLIBRE_GLOBE_MIN_ZOOM), 8);
  });
});
