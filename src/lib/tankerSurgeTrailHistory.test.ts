import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TankerVipSurge } from "@/lib/tankerVipSurge";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("@/db", () => ({
  getDb: () => mocks.getDb(),
}));

import {
  TANKER_TRAIL_HISTORY_HOURS,
  TANKER_TRAIL_HISTORY_ROW_LIMIT,
  attachAdsbTrackHistory,
} from "@/lib/tankerSurgeTrailHistory";

function surgeWith(hexes: string[]): TankerVipSurge {
  return {
    regionId: "global:us-southeast",
    regionName: { ko: "미국 남동부·플로리다", en: "US Southeast / Florida" },
    center: { lat: 31, lng: -84.5 },
    tankerCount: hexes.length,
    vipCount: 0,
    totalCount: hexes.length,
    triggers: ["tankers"],
    aircraft: hexes.map((hex) => ({
      id: hex,
      hex,
      callsign: null,
      registration: null,
      type: "KC135",
      kind: "tanker" as const,
      lat: 30.5,
      lng: -84.5,
      altitude: 30000,
      headingDeg: 90,
    })),
    detectionMode: "global_cluster",
    observedRadiusKm: 300,
    dominantHeadingDeg: 90,
    headingConvergedCount: hexes.length,
    headingObservedCount: hexes.length,
    headingConvergenceRatio: 1,
  };
}

function fakeDb(rows: unknown[] | Error) {
  const limit = vi.fn(async () => {
    if (rows instanceof Error) throw rows;
    return rows;
  });
  const orderBy = vi.fn(() => ({ limit }));
  const where = vi.fn(() => ({ orderBy }));
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  return { select, from, where, orderBy, limit };
}

beforeEach(() => {
  mocks.getDb.mockReset();
});

describe("attachAdsbTrackHistory — D1 adsb_track_history에서 궤적 붙이기", () => {
  it("집결 기체의 이력 행을 trail로 붙이고 최근 12시간·행 상한으로 묻는다", async () => {
    const db = fakeDb([
      { hex: "ae0001", lat: 29.0, lng: -86.0, sampledAt: "2026-12-25T10:00:00.000Z" },
      { hex: "ae0001", lat: 30.5, lng: -84.5, sampledAt: "2026-12-25T10:30:00.000Z" },
    ]);
    mocks.getDb.mockResolvedValue(db);
    const now = Date.parse("2026-12-26T00:00:00.000Z");
    const [out] = await attachAdsbTrackHistory([surgeWith(["ae0001"])], now);
    expect(mocks.getDb).toHaveBeenCalledTimes(1);
    expect(db.select).toHaveBeenCalledTimes(1);
    expect(db.limit).toHaveBeenCalledWith(TANKER_TRAIL_HISTORY_ROW_LIMIT);
    expect(out!.aircraft[0]!.trail).toHaveLength(2);
    expect(out!.aircraft[0]!.trail![0]).toMatchObject({ lat: 29.0, lng: -86.0 });
    expect(out!.aircraft[0]!.trail![1]).toMatchObject({ lat: 30.5, lng: -84.5 });
    expect(TANKER_TRAIL_HISTORY_HOURS).toBe(12);
  });

  it("D1 조회가 실패해도 집결 목록은 그대로 돌려준다", async () => {
    mocks.getDb.mockRejectedValue(new Error("D1_UNAVAILABLE"));
    const input = [surgeWith(["ae0001"])];
    const out = await attachAdsbTrackHistory(input, Date.now());
    expect(out).toEqual(input);

    mocks.getDb.mockResolvedValue(fakeDb(new Error("query failed")));
    const out2 = await attachAdsbTrackHistory(input, Date.now());
    expect(out2).toEqual(input);
  });

  it("집결이 없으면 D1을 부르지 않는다", async () => {
    const out = await attachAdsbTrackHistory([], Date.now());
    expect(out).toEqual([]);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});
