import { beforeEach, describe, expect, it } from "vitest";
import {
  FX_ARC_MS,
  buildFxArcFeatures,
  emitFxArc,
  getFxArcs,
  greatCirclePoint,
  hasActiveFxArcs,
  resetFxArcsForTest,
  type FxArcEvent,
} from "./arcs";

const NOW = 1_800_000_000_000;
const arc = (extra: Partial<FxArcEvent> = {}): FxArcEvent => ({
  id: "a1",
  fromLat: 39.66,
  fromLng: 124.71,
  toLat: 41.5,
  toLng: 132.0,
  at: NOW,
  sev: 2,
  ...extra,
});

describe("발사지→착탄지 호", () => {
  beforeEach(() => resetFxArcsForTest());

  it("양끝 좌표가 없거나 깨진 호는 받지 않는다(가짜 출발지 금지)", () => {
    expect(emitFxArc(arc({ fromLat: 0, fromLng: 0 }), NOW)).toBe(false);
    expect(emitFxArc(arc({ toLat: Number.NaN }), NOW)).toBe(false);
    expect(emitFxArc(arc({ fromLng: 181 }), NOW)).toBe(false);
    expect(getFxArcs(NOW)).toHaveLength(0);
  });

  it("양끝이 유효한 호만 받고 같은 id는 한 번만 받는다", () => {
    expect(emitFxArc(arc(), NOW)).toBe(true);
    expect(emitFxArc(arc(), NOW)).toBe(false);
    expect(getFxArcs(NOW)).toHaveLength(1);
    expect(hasActiveFxArcs(NOW + 100)).toBe(true);
    expect(hasActiveFxArcs(NOW + FX_ARC_MS + 1)).toBe(false);
  });

  it("대권 보간은 출발지에서 시작해 착탄지에서 끝난다", () => {
    const start = greatCirclePoint(39.66, 124.71, 41.5, 132.0, 0);
    const end = greatCirclePoint(39.66, 124.71, 41.5, 132.0, 1);
    expect(start[0]).toBeCloseTo(39.66, 6);
    expect(start[1]).toBeCloseTo(124.71, 6);
    expect(end[0]).toBeCloseTo(41.5, 3);
    expect(end[1]).toBeCloseTo(132.0, 3);
    const mid = greatCirclePoint(39.66, 124.71, 41.5, 132.0, 0.5);
    expect(mid[0]).toBeGreaterThan(39.66);
    expect(mid[0]).toBeLessThan(41.5);
  });

  it("호는 진행에 따라 점이 늘어나고 약한 기기·모션 줄이기에서는 안 그린다", () => {
    const arcs = [arc()];
    const early = buildFxArcFeatures(arcs, NOW + 100);
    const late = buildFxArcFeatures(arcs, NOW + 1_500);
    expect(late.length).toBeGreaterThan(early.length);
    expect(buildFxArcFeatures(arcs, NOW + 100, { lite: true })).toHaveLength(0);
    expect(buildFxArcFeatures(arcs, NOW + 100, { reduced: true })).toHaveLength(0);
    expect(buildFxArcFeatures(arcs, NOW + FX_ARC_MS + 1)).toHaveLength(0);
  });
});
