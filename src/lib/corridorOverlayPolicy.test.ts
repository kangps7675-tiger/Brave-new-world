import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CORRIDOR_OVERLAY_PATH_KINDS,
  isCorridorOverlayPath,
  stripCorridorOverlayPaths,
} from "@/lib/corridorOverlayPolicy";
import { allStrategicCorridorPaths } from "@/lib/strategicCorridorPaths";

function fakePath(kind: string) {
  return { kind } as unknown as { kind: "strategic-corridor" };
}

describe("지구본 점선 회랑 제거 정책", () => {
  it("전략 회랑·축 관계망·BRI·DFC 호를 지도 경로에서 제외한다", () => {
    for (const kind of ["strategic-corridor", "axis-link", "bri-trade", "us-dfc-supply"]) {
      expect(CORRIDOR_OVERLAY_PATH_KINDS.has(kind as never)).toBe(true);
      expect(isCorridorOverlayPath(fakePath(kind))).toBe(true);
    }
  });

  it("교전 전선·전술 궤적·상업 항로·CRINK 배선은 건드리지 않는다", () => {
    for (const kind of [
      "ukraine-ru-front",
      "ukraine-ua-front",
      "dispute-zone",
      "shipping-lane",
      "maritime-route",
      "crink-infra",
      "oil-pipeline",
      "rail",
    ]) {
      expect(isCorridorOverlayPath(fakePath(kind))).toBe(false);
    }
  });

  it("전략 회랑 데이터에서 만든 경로가 전부 걸러진다", () => {
    const corridors = allStrategicCorridorPaths();
    expect(corridors.length).toBeGreaterThan(0);
    expect(corridors.every(isCorridorOverlayPath)).toBe(true);
    expect(stripCorridorOverlayPaths(corridors)).toHaveLength(0);
  });

  it("지구본 지도 레이어와 경로 훅에 점선 회랑 렌더링이 남아 있지 않다", () => {
    const map = readFileSync("src/components/MapGlobeView.tsx", "utf8");
    expect(map).not.toContain('id="map-paths-corridor-sea"');
    expect(map).not.toContain("map-paths-glint-");
    expect(map).not.toContain("map-paths-hover-recolor-");

    const hook = readFileSync(
      "src/components/globe/hooks/useStrategicPathLayers.ts",
      "utf8",
    );
    for (const key of [
      "axisNetworkPaths",
      "briTradePaths",
      "strategicCorridorPaths",
      "alliedLogisticsCorridorPaths",
      "sanctionsEvasionCorridorPaths",
      "usDfcSupplyPaths",
    ]) {
      expect(hook).toContain(`${key}: NO_CORRIDOR_PATHS`);
    }
    expect(hook).not.toContain("strategicCorridorPathsForLod");
    expect(hook).not.toContain("sanctionsEvasionCorridorPathsForLod");
    expect(hook).not.toContain("axisNetworkToPaths");
    expect(hook).not.toContain("briTradePathsToTransport");
    expect(hook).not.toContain("usDfcSupplyPathsToTransport");

    const model = readFileSync(
      "src/components/globe/hooks/useGlobeOverlayModel.ts",
      "utf8",
    );
    expect(model).toContain("stripCorridorOverlayPaths");
  });

  it("남기는 경로는 순서 그대로 보존한다", () => {
    const kept = stripCorridorOverlayPaths([
      fakePath("shipping-lane"),
      fakePath("strategic-corridor"),
      fakePath("crink-infra"),
      fakePath("axis-link"),
      fakePath("ukraine-ru-front"),
    ]);
    expect(kept.map((p) => p.kind)).toEqual([
      "shipping-lane",
      "crink-infra",
      "ukraine-ru-front",
    ]);
  });
});
