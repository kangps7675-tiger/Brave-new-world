import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCorridorLod } from "@/lib/corridorLod";
import { strategicCorridorPathsForLod } from "@/lib/strategicCorridorPaths";

describe("전략 회랑 상시 배경 레이어 제거", () => {
  it("중앙아시아 회랑 경로에 슬레이트 반투명 배경색이 섞이지 않는다", () => {
    const paths = strategicCorridorPathsForLod(getCorridorLod(0.9), { lat: 43, lng: 70 });
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) {
      expect(path.accentColor).not.toBe("rgba(148, 163, 184, 0.42)");
      expect(path.id.startsWith("bg-")).toBe(false);
    }
  });

  it("토글과 무관하게 켜지는 배경 회랑 경로를 다시 붙이지 않는다", () => {
    const hook = readFileSync("src/components/globe/hooks/useStrategicPathLayers.ts", "utf8");
    expect(hook).not.toContain("strategicCorridorBackgroundPaths");
    const model = readFileSync("src/components/globe/hooks/useGlobeOverlayModel.ts", "utf8");
    expect(model).not.toContain("strategicCorridorBackgroundPaths");
    const dashboard = readFileSync("src/components/GlobeDashboard.tsx", "utf8");
    expect(dashboard).not.toContain("strategicCorridorBackgroundPaths");
    const lib = readFileSync("src/lib/strategicCorridorPaths.ts", "utf8");
    expect(lib).not.toContain("STRATEGIC_CORRIDOR_BACKGROUND_COLOR");
  });
});
