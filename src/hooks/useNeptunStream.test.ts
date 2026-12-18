import { describe, expect, it } from "vitest";
import { EMPTY_LIVE_THREATS, liveThreatsTransition } from "@/hooks/useNeptunStream";
import type { NeptunThreat } from "@/lib/neptun";

function threat(over: Partial<NeptunThreat> = {}): NeptunThreat {
  return {
    id: "t1",
    type: "uav",
    title: "UAV",
    region: "Kyiv",
    district: "",
    locality: "",
    lat: 50.4,
    lon: 30.5,
    heading: 90,
    confidenceLevel: "high",
    sourceCount: 1,
    updatedAt: "2026-12-18T01:00:00Z",
    status: "active",
    velocity: { bearingDeg: 90, speedKmh: 120 },
    confirmedAt: "2026-12-18T01:00:00Z",
    ...over,
  };
}

describe("liveThreatsTransition — 220ms publish에서 헛 setState를 막는다", () => {
  it("위협이 없고 이전 state도 비어 있으면 changed=false이고 모듈 상수 EMPTY를 그대로 쓴다", () => {
    const first = liveThreatsTransition(new Map(), 1000, true);
    expect(first.changed).toBe(false);
    expect(first.empty).toBe(true);
    expect(first.next).toBe(EMPTY_LIVE_THREATS);
    const second = liveThreatsTransition(new Map(), 1220, first.empty);
    expect(second.changed).toBe(false);
    expect(second.next).toBe(first.next);
  });

  it("비어 있지 않았던 state가 비면 한 번만 changed=true로 비운다", () => {
    const step = liveThreatsTransition(new Map(), 1000, false);
    expect(step.changed).toBe(true);
    expect(step.empty).toBe(true);
    expect(step.next).toBe(EMPTY_LIVE_THREATS);
  });

  it("보이지 않는 위협만 있으면 빈 배열 상수로 접는다", () => {
    const map = new Map<string, NeptunThreat>([
      ["t1", threat({ status: "resolved" })],
    ]);
    const step = liveThreatsTransition(map, 1000, true);
    expect(step.changed).toBe(false);
    expect(step.next).toBe(EMPTY_LIVE_THREATS);
  });

  it("보이는 위협이 있으면 예측 좌표를 붙인 새 배열을 돌려준다", () => {
    const map = new Map<string, NeptunThreat>([["t1", threat()]]);
    const step = liveThreatsTransition(map, Date.parse("2026-12-18T01:01:00Z"), true);
    expect(step.changed).toBe(true);
    expect(step.empty).toBe(false);
    expect(step.next).toHaveLength(1);
    expect(Number.isFinite(step.next[0]!.predictedLat)).toBe(true);
    expect(Number.isFinite(step.next[0]!.predictedLon)).toBe(true);
  });
});
