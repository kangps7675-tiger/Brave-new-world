import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");

describe("가만히 있는 지도의 맥동은 약한 기기에서 멈춘다", () => {
  it("속보 네온·FIRMS 불꽃·공습 불꽃 효과가 idlePulseOk를 본다", () => {
    expect(src).toContain("const idlePulseOk = !props.ultraLite && extrasFit;");
    for (const dep of [
      "[flashNeonData.length, mapLoaded, idlePulseOk]",
      "[firmsFiresData.length, mapLoaded, idlePulseOk]",
      "[liveuaStrikesData.length, mapLoaded, idlePulseOk]",
    ]) {
      expect(src).toContain(dep);
    }
  });
});
