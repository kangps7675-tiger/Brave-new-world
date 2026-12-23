import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(__dirname, "../components/MapGlobeView.tsx"), "utf8");

describe("가만히 있는 지도의 맥동 루프는 두지 않는다", () => {
  it("속보 네온·FIRMS 불꽃·공습 불꽃은 정적 paint 값만 쓰고 주기적으로 다시 칠하지 않는다", () => {
    expect(src).not.toContain("idlePulseOk");
    expect(src).not.toContain("idlePulseScheduler");
    expect(src).not.toContain("createIdlePulseScheduler");
    expect(src).not.toContain('setPaintProperty("flash-neon-glow"');
    expect(src).not.toContain('setPaintProperty("firms-flame"');
    expect(src).not.toContain('setPaintProperty("liveua-strikes"');
    // 정적 paint 값은 그대로 남는다
    expect(src).toContain('"circle-opacity": ["case", ["==", ["get", "fresh"], 1], 0.55, 0.16]');
    expect(src).toContain('"icon-opacity": ["get", "iconOpacity"]');
    expect(src).toContain('"icon-opacity": ["get", "flameOpacity"]');
  });

  it("도련선·미사일 사거리 점선도 흐름 애니메이션을 돌리지 않는다", () => {
    expect(src).not.toContain("CHINA_DASH_SEQUENCE");
    expect(src).not.toContain("idlePulseTickAllowed");
    expect(src).not.toContain("isLayerVisible");
    expect(src).not.toContain('setPaintProperty("island-chains-china"');
    expect(src).not.toContain('setPaintProperty("island-chains-taiwan-pulse"');
    expect(src).not.toContain('setPaintProperty("missile-range-line"');
    // 정지한 점선 모양은 레이어 정의에 남는다
    expect(src).toContain('"line-dasharray": [0, 4, 3]');
  });

  it("도시 불빛·야경 불투명도는 이전 값과 같으면 setPaintProperty를 건너뛴다", () => {
    expect(src).toContain("setPaintPropertyIfChanged(");
    expect(src).toContain("clearPaintCacheForLayer(paintCache, layerId)");
    expect(src).toContain("paintCache.clear()");
  });
});
