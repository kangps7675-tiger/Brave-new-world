import { describe, expect, it } from "vitest";
import {
  STRAIT_FLOW_MIN_ZOOM,
  buildStraitFlowFeatures,
  computeStraitFlows,
  resetGlobeFxStraitFlowsForTest,
  setGlobeFxStraitFlows,
  getGlobeFxStraitFlows,
} from "./straitFlow";

const vessel = (lat: number, lng: number, cog: number | null, sog: number | null) => ({
  lat,
  lng,
  courseOverGround: cog,
  trueHeading: null,
  speedOverGround: sog,
});

describe("해협 통항 흐름", () => {
  it("상자 안 실제 AIS 배들의 침로가 한쪽으로 모이면 그 방향으로만 흐름을 만든다", () => {
    const flows = computeStraitFlows([
      vessel(26.5, 56.2, 270, 12),
      vessel(26.6, 56.25, 275, 14),
      vessel(26.55, 56.3, 265, 10),
    ]);
    expect(flows).toHaveLength(1);
    expect(flows[0]!.gateId).toBe("hormuz");
    expect(flows[0]!.dirDeg).toBeGreaterThan(262);
    expect(flows[0]!.dirDeg).toBeLessThan(278);
    expect(flows[0]!.count).toBe(3);
  });

  it("배가 없거나 침로가 반반이면 방향을 지어내지 않는다", () => {
    expect(computeStraitFlows([])).toEqual([]);
    const mixed = computeStraitFlows([
      vessel(26.5, 56.2, 90, 12),
      vessel(26.5, 56.3, 270, 12),
      vessel(26.6, 56.2, 85, 11),
      vessel(26.6, 56.3, 275, 12),
    ]);
    expect(mixed).toHaveLength(0);
    // 상자 밖 배는 세지 않는다
    expect(computeStraitFlows([vessel(10, 10, 90, 12), vessel(10.1, 10.1, 90, 12)])).toEqual([]);
  });

  it("저줌·약한 기기·모션 줄이기에서는 입자를 그리지 않는다", () => {
    const flows = computeStraitFlows([vessel(26.5, 56.2, 270, 12), vessel(26.6, 56.25, 270, 12)]);
    expect(buildStraitFlowFeatures(flows, 1_000, STRAIT_FLOW_MIN_ZOOM - 0.1)).toHaveLength(0);
    expect(buildStraitFlowFeatures(flows, 1_000, 6, { lite: true })).toHaveLength(0);
    expect(buildStraitFlowFeatures(flows, 1_000, 6, { reduced: true })).toHaveLength(0);
    const particles = buildStraitFlowFeatures(flows, 1_000, 6);
    expect(particles.length).toBeGreaterThan(0);
    expect(particles.every((p) => p.properties.c === "#67e8f9")).toBe(true);
    // 시간이 흐르면 입자가 움직인다
    const later = buildStraitFlowFeatures(flows, 3_000, 6);
    expect(later[0]!.geometry.coordinates).not.toEqual(particles[0]!.geometry.coordinates);
  });

  it("저장소는 같은 흐름을 다시 넣어도 구독자를 울리지 않는다", () => {
    resetGlobeFxStraitFlowsForTest();
    const flows = computeStraitFlows([vessel(26.5, 56.2, 270, 12), vessel(26.6, 56.25, 270, 12)]);
    setGlobeFxStraitFlows(flows);
    expect(getGlobeFxStraitFlows()).toHaveLength(1);
  });
});
