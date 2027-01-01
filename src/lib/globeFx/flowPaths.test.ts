import { describe, expect, it } from "vitest";
import {
  buildFlowPathFeatures,
  extractFlowPaths,
  getGlobeFxFlowPaths,
  resetGlobeFxFlowPathsForTest,
  setGlobeFxFlowPaths,
} from "./flowPaths";

const lane = {
  id: "lane-1",
  kind: "shipping-lane",
  points: [
    { lat: 12.5, lng: 43.2 },
    { lat: 13.0, lng: 43.6 },
    { lat: 13.8, lng: 44.5 },
  ],
};
const cable = {
  id: "cable-1",
  kind: "submarine-cable",
  points: [
    { lat: 51.0, lng: 1.4 },
    { lat: 51.2, lng: 1.8 },
  ],
};

describe("케이블·항로 빛 알갱이 흐름", () => {
  it("실제로 받은 선 지오메트리만 꺼내고 점이 모자라거나 깨진 선은 버린다", () => {
    expect(extractFlowPaths([lane, cable, { id: "bad", points: [{ lat: 0, lng: 0 }] }], "lane")).toHaveLength(1);
    expect(extractFlowPaths([lane, cable], "cable")).toHaveLength(1);
    expect(extractFlowPaths(null, "lane")).toEqual([]);
  });

  it("알갱이는 느린 주기(4~10초)로 선 위를 움직이고 약한 기기·모션 줄이기에서는 비운다", () => {
    const paths = [...extractFlowPaths([lane], "lane"), ...extractFlowPaths([cable], "cable")];
    const a = buildFlowPathFeatures(paths, 1_000);
    const b = buildFlowPathFeatures(paths, 2_000);
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((f) => f.properties.r <= 1.3)).toBe(true);
    expect(b[0]!.geometry.coordinates).not.toEqual(a[0]!.geometry.coordinates);
    expect(buildFlowPathFeatures(paths, 1_000, { lite: true })).toHaveLength(0);
    expect(buildFlowPathFeatures(paths, 1_000, { reduced: true })).toHaveLength(0);
    expect(buildFlowPathFeatures([], 1_000)).toHaveLength(0);
  });

  it("저장소는 항로·케이블 참조가 바뀔 때만 다시 계산한다", () => {
    resetGlobeFxFlowPathsForTest();
    setGlobeFxFlowPaths([lane], [cable]);
    expect(getGlobeFxFlowPaths()).toHaveLength(2);
    setGlobeFxFlowPaths([lane], [cable]);
    expect(getGlobeFxFlowPaths()).toHaveLength(2);
    setGlobeFxFlowPaths([], []);
    expect(getGlobeFxFlowPaths()).toHaveLength(0);
  });
});
