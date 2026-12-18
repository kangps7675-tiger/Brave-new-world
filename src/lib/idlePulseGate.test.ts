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

  it("100ms 도련선·미사일 사거리 점선도 idlePulseOk·ultraLite·레이어 가시성으로 막는다", () => {
    expect(src).toContain("[mapLoaded, showIslandChains, idlePulseOk, ultraLite]");
    expect(src).toContain("[mapLoaded, missileRangeFc, idlePulseOk, ultraLite]");
    expect(src).toContain("isLayerVisible(cur, \"island-chains-china\")");
    expect(src).toContain("isLayerVisible(cur, \"island-chains-taiwan-pulse\")");
    expect(src).toContain("isLayerVisible(cur, \"missile-range-line\")");
  });

  it("도시 불빛·야경 불투명도는 이전 값과 같으면 setPaintProperty를 건너뛴다", () => {
    expect(src).toContain("setPaintPropertyIfChanged(");
    expect(src).toContain("clearPaintCacheForLayer(paintCache, layerId)");
    expect(src).toContain("paintCache.clear()");
  });
});
