import { describe, expect, it } from "vitest";
import { applyGlobeMode, globeModePatch } from "@/lib/globeModes";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import {
  TACTICAL_LEGEND_ITEMS,
  tacticalItemOn,
  tacticalItemToggleUpdates,
} from "@/lib/tacticalLegend";

/**
 * 2027-01-02 필성 지시 「빗금은 기본 꺼지도록」.
 *
 * 지구본에 실제로 그려지는 전선·전쟁구역 빗금은 `showWarZones` 해치(빨간 사선 상자)다.
 * 기본 prefs에서는 이미 꺼져 있었지만 3 전황 프리셋이 true로 켜고 있었다.
 * 기본값만 내리고, 수동 토글(전술 범례·레이어 패널)은 그대로 살아 있어야 한다.
 */
describe("전쟁·교전 구역 빗금 기본 OFF", () => {
  it("기본 prefs와 전황 프리셋에서 showWarZones가 꺼져 있다", () => {
    expect(DEFAULT_LAYER_PREFS.showWarZones).toBe(false);
    expect(globeModePatch("tactical").showWarZones).toBe(false);
    expect(applyGlobeMode(DEFAULT_LAYER_PREFS, "tactical").showWarZones).toBe(false);
    for (const id of ["trader", "prediction", "observe"] as const) {
      expect(globeModePatch(id).showWarZones ?? false, id).toBe(false);
    }
  });

  it("수동 토글로 빗금을 다시 켜고 끌 수 있다", () => {
    const tactical = applyGlobeMode(DEFAULT_LAYER_PREFS, "tactical");
    const warZones = TACTICAL_LEGEND_ITEMS.find((item) => item.id === "war-zones")!;
    expect(tacticalItemOn(tactical, warZones)).toBe(false);
    expect(tacticalItemToggleUpdates(tactical, warZones)).toEqual([["showWarZones", true]]);

    const on = { ...tactical, showWarZones: true };
    expect(tacticalItemOn(on, warZones)).toBe(true);
    expect(tacticalItemToggleUpdates(on, warZones)).toEqual([["showWarZones", false]]);
  });
});
