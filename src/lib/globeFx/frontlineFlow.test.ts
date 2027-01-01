import { describe, expect, it } from "vitest";
import {
  FRONTLINE_FLOW_MIN_ZOOM,
  buildFrontlineFlowFeatures,
  extractFrontlineFlowPaths,
  getGlobeFxFrontlines,
  resetGlobeFxFrontlinesForTest,
  setGlobeFxFrontlines,
} from "./frontlineFlow";

const fc = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { role: "defense-line" },
      geometry: { type: "LineString", coordinates: [[36.0, 48.0], [36.4, 48.2], [36.8, 48.4]] },
    },
    {
      type: "Feature",
      properties: { role: "ru-occupied" },
      geometry: { type: "LineString", coordinates: [[37.0, 48.0], [37.5, 48.0]] },
    },
    {
      type: "Feature",
      properties: { role: "defense-line" },
      geometry: { type: "LineString", coordinates: [[0, 0], [0, 0]] },
    },
  ],
};

describe("전선 점선 흐름", () => {
  it("전선 GeoJSON에서 활전선(defense-line)만 꺼낸다", () => {
    const paths = extractFrontlineFlowPaths(fc);
    expect(paths).toHaveLength(1);
    expect(paths[0]!.pts).toHaveLength(3);
    expect(paths[0]!.total).toBeGreaterThan(0);
    expect(extractFrontlineFlowPaths(null)).toEqual([]);
  });

  it("확대했을 때만 활전선 위를 점이 흐르고, 약한 기기·모션 줄이기·저줌에서는 비운다", () => {
    const paths = extractFrontlineFlowPaths(fc);
    expect(buildFrontlineFlowFeatures(paths, 1_000, FRONTLINE_FLOW_MIN_ZOOM - 0.1)).toHaveLength(0);
    expect(buildFrontlineFlowFeatures(paths, 1_000, 9, { lite: true })).toHaveLength(0);
    expect(buildFrontlineFlowFeatures(paths, 1_000, 9, { reduced: true })).toHaveLength(0);
    const a = buildFrontlineFlowFeatures(paths, 1_000, 9);
    const b = buildFrontlineFlowFeatures(paths, 2_000, 9);
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((f) => f.properties.c === "#7dd3fc")).toBe(true);
    expect(b[0]!.geometry.coordinates).not.toEqual(a[0]!.geometry.coordinates);
  });

  it("저장소는 같은 GeoJSON 참조를 다시 계산하지 않는다", () => {
    resetGlobeFxFrontlinesForTest();
    setGlobeFxFrontlines(fc);
    expect(getGlobeFxFrontlines()).toHaveLength(1);
    setGlobeFxFrontlines(fc);
    expect(getGlobeFxFrontlines()).toHaveLength(1);
  });
});
