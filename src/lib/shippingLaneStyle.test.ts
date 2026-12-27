import { describe, expect, it } from "vitest";
import type { TransportPath } from "@/data/geoTypes";
import {
  shippingLaneColor,
  shippingLaneNearChokepoint,
  shippingLaneStroke,
  shippingLaneTypeToScalerank,
  SHIPPING_LANE_BLUE,
  SHIPPING_LANE_BLUE_LIGHT,
  SHIPPING_LANE_CHOKE,
  SHIPPING_LANE_CHOKE_LIGHT,
} from "@/lib/shippingLaneStyle";

function lane(
  id: string,
  points: Array<{ lat: number; lng: number }>,
): TransportPath {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  return {
    id,
    kind: "shipping-lane",
    name: null,
    scalerank: 2,
    lengthKm: null,
    bbox: { minLat, minLng, maxLat, maxLng },
    points,
  };
}

describe("shippingLaneStyle", () => {
  it("tints Taiwan Strait corridor brighter blue (same translucent stroke)", () => {
    const path = lane("tw", [
      { lat: 23.8, lng: 118.8 },
      { lat: 24.5, lng: 119.5 },
      { lat: 25.2, lng: 120.2 },
    ]);
    expect(shippingLaneNearChokepoint(path)).toBe(true);
    expect(shippingLaneColor(path, "dark")).toBe(SHIPPING_LANE_CHOKE);
  });

  it("keeps open-ocean corridor ocean blue", () => {
    const path = lane("pac", [
      { lat: 20, lng: 150 },
      { lat: 22, lng: 155 },
      { lat: 24, lng: 160 },
    ]);
    expect(shippingLaneNearChokepoint(path)).toBe(false);
    expect(shippingLaneColor(path, "dark")).toBe(SHIPPING_LANE_BLUE);
  });

  it("draws lanes in the blue family only", () => {
    const choke = [
      { lat: 23.8, lng: 118.8 },
      { lat: 24.5, lng: 119.5 },
      { lat: 25.2, lng: 120.2 },
    ];
    const open = [
      { lat: 20, lng: 150 },
      { lat: 22, lng: 155 },
      { lat: 24, lng: 160 },
    ];
    for (const points of [choke, open]) {
      for (const tone of ["dark", "light"] as const) {
        const rgba = shippingLaneColor(lane("x", points), tone).match(
          /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/,
        );
        expect(rgba).not.toBeNull();
        const [r, g, b, a] = rgba!.slice(1).map(Number);
        // 파랑이 가장 강하고 채도를 유지한다 (빨강 우세 금지 = 경보 빨강과 분리)
        expect(b).toBeGreaterThan(g);
        expect(g).toBeGreaterThan(r);
        expect(a).toBeGreaterThan(0);
        expect(a).toBeLessThan(0.6);
      }
    }
  });

  it("keeps lane strokes thin enough to stack across the globe", () => {
    expect(shippingLaneStroke({ ...lane("m", [{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }]), scalerank: 1 })).toBeLessThanOrEqual(0.75);
    expect(shippingLaneStroke({ ...lane("m", [{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }]), scalerank: 3 })).toBeLessThanOrEqual(0.4);
  });

  it("maps Shipping-Lanes Type to scalerank", () => {
    expect(shippingLaneTypeToScalerank("Major")).toBe(1);
    expect(shippingLaneTypeToScalerank("Middle")).toBe(2);
    expect(shippingLaneTypeToScalerank("Minor")).toBe(3);
  });

  it("끊기지 않게 실효 불투명도 확보 — 색 alpha ≥0.45(<0.6) × 코어 레이어 opacity 0.9 ≥0.4", () => {
    for (const color of [
      SHIPPING_LANE_BLUE,
      SHIPPING_LANE_BLUE_LIGHT,
      SHIPPING_LANE_CHOKE,
      SHIPPING_LANE_CHOKE_LIGHT,
    ]) {
      const m = color.match(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/);
      expect(m).not.toBeNull();
      const a = Number(m![4]);
      expect(a).toBeGreaterThanOrEqual(0.45);
      expect(a).toBeLessThan(0.6);
      expect(a * 0.9).toBeGreaterThanOrEqual(0.4);
    }
  });
});
