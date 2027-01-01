import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { OSINT_INFRA_KEYS, applyOsintViewPatch, applyTerrainViewPatch } from "@/lib/osintVisualHierarchy";

describe("지형 보기 전환과 구름", () => {
  const observeOff = applyOsintViewPatch({ ...DEFAULT_LAYER_PREFS }, "observe-intel");

  it("관측창 프리셋은 구름을 끈 채로 둔다", () => {
    expect(observeOff.showClouds).toBe(false);
  });

  it("사양이 되는 기기에서 지형으로 바꾸면 구름이 켜진다", () => {
    expect(applyTerrainViewPatch(observeOff, true).showClouds).toBe(true);
  });

  it("약한 기기·초경량에서는 구름을 새로 켜지 않는다", () => {
    expect(applyTerrainViewPatch(observeOff, false).showClouds).toBe(false);
  });

  it("사용자가 켜 둔 구름을 약한 기기에서도 끄지 않는다", () => {
    expect(applyTerrainViewPatch({ ...observeOff, showClouds: true }, false).showClouds).toBe(true);
  });

  it("지형 패치의 나머지(인프라 끔)는 그대로다", () => {
    const out = applyTerrainViewPatch(observeOff, true);
    for (const key of OSINT_INFRA_KEYS) expect(out[key], String(key)).toBe(false);
    expect(out.showNightSide).toBe(false);
  });

  it("야경은 기본 OFF이지만, 켜 둔 야경은 지형으로 바꿔도 끄지 않는다", () => {
    expect(applyTerrainViewPatch(observeOff, true).showNightSide).toBe(false);
    expect(applyTerrainViewPatch({ ...observeOff, showNightSide: true }, true).showNightSide).toBe(true);
    expect(applyTerrainViewPatch({ ...observeOff, showNightSide: true }, false).showNightSide).toBe(true);
  });
});
