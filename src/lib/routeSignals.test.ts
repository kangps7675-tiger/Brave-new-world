import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import {
  attachSeaState,
  disguisedBySegment,
  gpsJamBySegment,
  seaStateSamples,
  segmentMidpoint,
} from "@/lib/routeSignals";
import type { GpsJamCell } from "@/lib/gpsJam";

const seg = (id: string, a: [number, number], b: [number, number]) => ({ id, points: [a, b] as const });

const HORMUZ = seg("s-hormuz", [26.2, 56.8], [26.55, 56.15]);
const CAPE = seg("s-cape", [-35, 19], [-36.5, 20]);

function cell(lat: number, lng: number, ratio: number, level: GpsJamCell["level"], total = 12): GpsJamCell {
  return { hex: latLngToCell(lat, lng, 4), ratio, level, total };
}

describe("구간 중간점", () => {
  it("경로 중간 좌표를 돌려준다", () => {
    expect(segmentMidpoint(HORMUZ)).toEqual({ lat: 26.55, lng: 56.15 });
  });
});

describe("파고 조회 지점", () => {
  it("가까운 지점은 한 번만 묻는다", () => {
    const near = seg("s-near", [26.6, 56.2], [26.7, 56.1]);
    const samples = seaStateSamples([HORMUZ, near, CAPE], 10, 80);
    expect(samples).toHaveLength(2);
  });

  it("상한을 지킨다", () => {
    const segments = Array.from({ length: 20 }, (_, i) => seg(`s${i}`, [i * 5, 0], [i * 5 + 1, 0]));
    expect(seaStateSamples(segments, 6).length).toBeLessThanOrEqual(6);
  });
});

describe("파고 붙이기", () => {
  it("가장 가까운 지점 값을 쓴다", () => {
    const attached = attachSeaState([HORMUZ, CAPE], [
      { lat: 26.5, lng: 56.2, hsM: 1.8, periodS: 6, swellM: 0.8, windMs: 9, gustMs: 12, windDirDeg: 180, at: null },
      { lat: -36.5, lng: 20, hsM: 4.4, periodS: 12, swellM: 3.1, windMs: 15, gustMs: 21, windDirDeg: 200, at: null },
    ]);
    expect(attached["s-hormuz"]?.hsM).toBe(1.8);
    expect(attached["s-cape"]?.hsM).toBe(4.4);
  });

  it("값이 비면 null로 둔다", () => {
    const attached = attachSeaState([HORMUZ], [
      { lat: 26.5, lng: 56.2, hsM: null, periodS: null, swellM: null, windMs: null, gustMs: null, windDirDeg: null, at: null },
    ]);
    expect(attached["s-hormuz"]).toBeNull();
  });
});

describe("GPS 교란", () => {
  it("구간 근처 셀만 센다", () => {
    const cells = [
      cell(26.5, 56.2, 0.18, "high"),
      cell(26.4, 56.4, 0.04, "medium"),
      cell(45, 30, 0.5, "high"), // 흑해 · 이 구간과 무관
    ];
    const out = gpsJamBySegment([HORMUZ, CAPE], cells);
    expect(out["s-hormuz"]).toMatchObject({ high: 1, medium: 1 });
    expect(out["s-hormuz"]?.worstRatio).toBeCloseTo(0.18);
    expect(out["s-cape"]).toMatchObject({ high: 0, medium: 0 });
  });

  it("잘못된 hex는 건너뛴다", () => {
    const out = gpsJamBySegment([HORMUZ], [{ hex: "not-a-cell", ratio: 1, level: "high", total: 9 }]);
    expect(out["s-hormuz"]).toMatchObject({ high: 0, medium: 0 });
  });
});

describe("위장 선박", () => {
  it("구간 근처 배만 이름을 남긴다", () => {
    const vessels = [
      { id: "a", shipName: "ZHONG DA 79", lat: 26.5, lng: 56.3, sanctionsMatch: { name: "x" } },
      { id: "b", shipName: "FAR AWAY", lat: -10, lng: -40 },
    ];
    const out = disguisedBySegment([HORMUZ, CAPE], vessels);
    expect(out["s-hormuz"]).toMatchObject({ count: 1, sanctionsMatched: 1 });
    expect(out["s-hormuz"]?.names).toEqual(["ZHONG DA 79"]);
    expect(out["s-cape"]?.count).toBe(0);
  });
});
