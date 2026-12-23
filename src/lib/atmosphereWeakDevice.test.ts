import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const mapGlobe = readFileSync("src/components/MapGlobeView.tsx", "utf8");
const glow = readFileSync("src/components/globe/AtmosphereGlow.tsx", "utf8");

describe("대기 띠는 약한 기기에서도 올라온다", () => {
  it("extrasFit 게이트 없이 지형 모드만 뺀다", () => {
    expect(mapGlobe).not.toContain("extrasFit ? (\n        <AtmosphereGlow");
    expect(mapGlobe).toMatch(/<AtmosphereGlow[^>]*lite=\{!extrasFit\}/);
    expect(mapGlobe).toMatch(/<AtmosphereGlow[^>]*active=\{!ultraLite\}/);
  });

  it("약한 기기는 해상도 1배와 간격 제한을 건다", () => {
    expect(glow).toContain("lite ? 1 :");
    expect(glow).toContain("LITE_MOVE_INTERVAL_MS");
  });
});
