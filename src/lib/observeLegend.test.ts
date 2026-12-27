import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import {
  OBSERVE_LEGEND_GROUPS,
  OBSERVE_LEGEND_ITEMS,
  observeGroupCount,
  observeItemCount,
  observeItemOn,
  observeItemToggleUpdates,
  observeLegendKeys,
  observeOverallCount,
} from "@/lib/observeLegend";
import { applyOsintViewPatch } from "@/lib/osintVisualHierarchy";

describe("관측창 토글 범례 — 11개 핵심 범례", () => {
  it("SIGNALS 3 · NETWORK 4 · ENERGY 4 = 11개", () => {
    expect(OBSERVE_LEGEND_GROUPS.map((g) => g.id)).toEqual(["signals", "network", "energy"]);
    expect(OBSERVE_LEGEND_GROUPS.map((g) => g.items.length)).toEqual([3, 4, 4]);
    expect(OBSERVE_LEGEND_ITEMS).toHaveLength(11);
    expect(OBSERVE_LEGEND_ITEMS.map((i) => i.en)).toEqual([
      "NASA FIRMS Fires",
      "Military Air Activity",
      "GPS Jamming Clusters",
      "Submarine Cables",
      "Shipping Corridors",
      "Data Centers",
      "Internet Exchanges",
      "Pipelines",
      "Power Grid",
      "Oil & Gas Facilities",
      "LNG Terminals",
    ]);
  });

  it("모든 키가 DEFAULT_LAYER_PREFS 에 실제 불리언으로 존재한다", () => {
    for (const key of observeLegendKeys()) {
      expect(typeof DEFAULT_LAYER_PREFS[key]).toBe("boolean");
    }
  });

  it("관측창 프리셋(observe-intel)을 적용하면 11개 항목이 전부 켜진다", () => {
    const prefs = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");
    expect(observeOverallCount(prefs)).toEqual({ on: 11, total: 11 });
    for (const group of OBSERVE_LEGEND_GROUPS) {
      expect(observeGroupCount(prefs, group)).toEqual({
        on: group.items.length,
        total: group.items.length,
      });
    }
  });

  it("Pipelines는 유·가스·해저관 세 키 묶음 — 하나라도 꺼지면 항목은 꺼짐", () => {
    const pipelines = OBSERVE_LEGEND_ITEMS.find((i) => i.id === "pipelines")!;
    const on = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");
    expect(observeItemOn(on, pipelines)).toBe(true);
    expect(observeItemOn({ ...on, showSubseaPipelines: false }, pipelines)).toBe(false);
    const updates = observeItemToggleUpdates({ ...on, showSubseaPipelines: false }, pipelines);
    expect(updates).toEqual([
      ["showOilPipelines", true],
      ["showGasPipelines", true],
      ["showSubseaPipelines", true],
    ]);
  });

  it("Power Grid는 GEM 발전소 8종 키에 연결된다", () => {
    const power = OBSERVE_LEGEND_ITEMS.find((i) => i.id === "power-grid")!;
    expect(power.keys).toEqual([
      "showGemCoalPlants",
      "showGemOilGasPlants",
      "showGemNuclear",
      "showGemSolar",
      "showGemWind",
      "showGemHydro",
      "showGemGeothermal",
      "showGemBioenergy",
    ]);
    const prefs = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");
    expect(observeItemOn(prefs, power)).toBe(true);
  });

  it("건수는 실시간 키와 정적 kind 를 합산한다", () => {
    const power = OBSERVE_LEGEND_ITEMS.find((i) => i.id === "power-grid")!;
    const counts = {
      "kind:gem-coal-plant": 10,
      "kind:gem-solar": 20,
      "kind:gem-wind": 5,
    };
    expect(observeItemCount(power, counts)).toBe(35);
    const cables = OBSERVE_LEGEND_ITEMS.find((i) => i.id === "cables")!;
    expect(observeItemCount(cables, { cables: 80 })).toBe(80);
    expect(observeItemCount(cables, {})).toBeNull();
  });
});
