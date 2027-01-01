import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CCG_COLORS, CCG_MODE_ACCENTS, INFRA_GLOW_LINE } from "@/lib/ccgTokens";
import { GLOBE_MODE_IDS } from "@/lib/globeModes";
import { BASEMAP_INTEL_LAND, INTEL_OCEAN_FILL } from "@/lib/basemapMode";
import { MATTE_NIGHT_LIGHTS_SCALE, nightLightsMatteScale } from "@/lib/matteNight";
import { nightLightsGlobalOpacity, NIGHT_LIGHTS_GLOBAL_SPECS } from "@/lib/nightLightsGlobal";
import { CITY_GLOW_SPECS, cityGlowOpacity } from "@/lib/nightSideLayer";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

describe("CCG 통일 다크 글라스·매트 옵시디언 토큰", () => {
  it("globals.css :root에 --ccg-* 변수 한 벌이 있고 TS 상수와 같은 값이다", () => {
    expect(css).toContain(`--ccg-ocean: ${CCG_COLORS.ocean};`);
    expect(css).toContain(`--ccg-land: ${CCG_COLORS.land};`);
    expect(css).toContain(`--ccg-border: ${CCG_COLORS.border};`);
    expect(css).toContain(`--ccg-glass-bg: ${CCG_COLORS.glassBg};`);
    expect(CCG_COLORS.ocean).toBe("#05070a");
    expect(CCG_COLORS.land).toBe("#0e131a");
    expect(CCG_COLORS.glassBg).toBe("rgba(9, 12, 17, 0.78)");
    expect(CCG_COLORS.border).toBe("rgba(255, 255, 255, 0.08)");
  });

  it("매트 옵시디언 지도 색이 토큰과 같다 — 바다 #05070A · 육지 #0E131A", () => {
    expect(BASEMAP_INTEL_LAND.toLowerCase()).toBe(CCG_COLORS.land);
    expect(INTEL_OCEAN_FILL.replace(/\s/g, "")).toBe("rgb(5,7,10)");
  });

  it("모드별 포인트 색은 4모드 모두 정확히 2색 이하다", () => {
    for (const mode of GLOBE_MODE_IDS) {
      const accents = CCG_MODE_ACCENTS[mode];
      expect(accents.colors.length, mode).toBeLessThanOrEqual(2);
      expect(new Set(accents.colors).size, mode).toBeLessThanOrEqual(2);
      expect(accents.colors).toContain(accents.primary);
      expect(accents.colors).toContain(accents.secondary);
    }
    expect(CCG_MODE_ACCENTS.prediction.colors).toEqual([CCG_COLORS.crimson, CCG_COLORS.warmWhite]);
  });

  it("4 인프라 이중 발광선 — 아래층은 굵고 반투명·블러, 위층은 1px 밝은 실선", () => {
    expect(INFRA_GLOW_LINE.glow.widthPx).toBeGreaterThan(INFRA_GLOW_LINE.core.widthPx);
    expect(INFRA_GLOW_LINE.glow.opacity).toBeLessThan(INFRA_GLOW_LINE.core.opacity);
    expect(INFRA_GLOW_LINE.glow.blurPx).toBeGreaterThan(0);
    expect(INFRA_GLOW_LINE.core.widthPx).toBe(1);
  });

  it("backdrop-blur는 큰 유리 패널 클래스 한 곳에만 있고 작은 카드에는 없다", () => {
    const glassBlock = css.slice(css.indexOf(".ccg-glass {"));
    const flatBlock = glassBlock.slice(glassBlock.indexOf(".ccg-glass-flat {"));
    const flatRule = flatBlock.slice(0, flatBlock.indexOf("}"));
    expect(glassBlock.slice(0, glassBlock.indexOf(".ccg-glass-flat"))).toContain("backdrop-filter: blur(");
    expect(flatRule).not.toContain("backdrop-filter");
    // 줄 수십 개인 유리 클래스 정의는 한 벌뿐이다
    expect(css.match(/\.ccg-glass-flat\s*\{/g)?.length).toBe(1);
  });
});

describe("매트 옵시디언 위 은은한 ISS 야경 (기본 ON·35%)", () => {
  it("배율은 0.35이고 인텔 바탕에만 적용, ISS 실사 지형은 1배다", () => {
    expect(MATTE_NIGHT_LIGHTS_SCALE).toBe(0.35);
    expect(nightLightsMatteScale("intel")).toBe(0.35);
    expect(nightLightsMatteScale("terrain")).toBe(1);
  });

  it("곱하면 도시 불빛 불투명도가 35%로 눌리고, 기본값(1)은 종전 식 그대로다", () => {
    const sun = { lat: 0, lon: 0 } as never;
    const spec = NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.kind !== "heatmap")!;
    const full = JSON.stringify(nightLightsGlobalOpacity(spec, sun));
    const scaled = JSON.stringify(nightLightsGlobalOpacity(spec, sun, MATTE_NIGHT_LIGHTS_SCALE));
    expect(scaled).not.toBe(full);
    expect(JSON.stringify(nightLightsGlobalOpacity(spec, sun, 1))).toBe(full);
    // 밤이 아닐 때(태양 없음)는 둘 다 0이다
    expect(JSON.stringify(nightLightsGlobalOpacity(spec, null, 0.35))).toBe(
      JSON.stringify(nightLightsGlobalOpacity(spec, null)),
    );

    const city = CITY_GLOW_SPECS[0]!;
    const peakAt = (expr: unknown) => (expr as unknown[])[6];
    expect(peakAt(cityGlowOpacity(city, 1, 0.35))).toBeCloseTo(
      (peakAt(cityGlowOpacity(city, 1)) as number) * 0.35,
      2,
    );
  });
});
