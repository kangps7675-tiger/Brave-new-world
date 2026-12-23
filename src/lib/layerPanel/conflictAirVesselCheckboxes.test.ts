import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";
import { getViewerChrome, mergeChromeLayers } from "@/lib/viewerChrome";
import {
  CATEGORY_SEED_RECOMMENDED,
  PINNED_LAYER_ITEM_IDS,
  pickCollapsedVisibleItems,
  topLayerItemIds,
} from "@/lib/layerTogglePopularity";
import { LAYER_ITEM_PREF_KEYS } from "@/lib/layerItemPrefKeys";
import { layerItemLabel } from "@/lib/layerPanel/layerPanelLabels";
import { isLayerItemVisibleInMode } from "@/lib/layerPanel/modeVisibility";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const AIR_VESSEL_IDS = ["air-traffic", "military-air", "ais"] as const;

describe("지정학 모드 민항기 · 군용기 · 선박 체크박스", () => {
  it("지정학 모드 기본값은 셋 다 OFF다", () => {
    const defaults = mergeChromeLayers(DEFAULT_LAYER_PREFS, "conflict");
    expect(defaults.showAirTraffic).toBe(false);
    expect(defaults.showMilitaryActivity).toBe(false);
    expect(defaults.showAis).toBe(false);
  });

  it("저장본에 켜져 있어도 지정학 모드 진입 시 OFF로 시작한다", () => {
    const saved = {
      ...DEFAULT_LAYER_PREFS,
      showAirTraffic: true,
      showMilitaryActivity: true,
      showAis: true,
    };
    const next = mergeChromeLayers(saved, "conflict");
    expect(next.showAirTraffic).toBe(false);
    expect(next.showMilitaryActivity).toBe(false);
    expect(next.showAis).toBe(false);
  });

  it("세 항목 모두 지정학(conflict) 모드에서 걸러지지 않는다", () => {
    for (const id of AIR_VESSEL_IDS) {
      expect(isLayerItemVisibleInMode(id, "conflict"), id).toBe(true);
    }
    // 다른 모드 노출도 유지된다
    expect(isLayerItemVisibleInMode("air-traffic", "economy")).toBe(true);
    expect(isLayerItemVisibleInMode("air-traffic", "live")).toBe(true);
    expect(isLayerItemVisibleInMode("military-air", "live")).toBe(true);
    expect(isLayerItemVisibleInMode("ais", "economy")).toBe(true);
    expect(isLayerItemVisibleInMode("ais", "live")).toBe(true);
    // 지경학에서는 군용기를 계속 숨긴다
    expect(isLayerItemVisibleInMode("military-air", "economy")).toBe(false);
  });

  it("지정학 모드 레이어 패널 카테고리에 운송·군사가 포함된다", () => {
    const conflict = getViewerChrome("conflict").layerCategoryIds;
    expect(conflict).toContain("transport");
    expect(conflict).toContain("military");
    expect(getViewerChrome("economy").layerCategoryIds).toContain("transport");
    expect(getViewerChrome("live").layerCategoryIds).toContain("transport");
    expect(getViewerChrome("live").layerCategoryIds).toContain("military");
  });

  it("민항기·선박은 운송 카테고리, 군용기는 군사 카테고리에 있다", () => {
    const src = read("src/components/globe/hooks/useLayerPanelCategories.tsx");
    const transportStart = src.indexOf('id: "transport",\n        title: "운송');
    const militaryStart = src.indexOf('id: "military",\n        title: "군사');
    const liveStart = src.indexOf('id: "live",\n        title: "실시간');
    const economyStart = src.indexOf('id: "economy",\n        title: "경제');
    expect(transportStart).toBeGreaterThan(-1);
    expect(militaryStart).toBeGreaterThan(transportStart);
    expect(liveStart).toBeGreaterThan(militaryStart);
    expect(economyStart).toBeGreaterThan(liveStart);

    const transportBlock = src.slice(transportStart, militaryStart);
    const militaryBlock = src.slice(militaryStart, liveStart);
    const economyBlock = src.slice(economyStart);
    expect(transportBlock).toContain('id: "air-traffic"');
    expect(transportBlock).toContain('id: "ais"');
    expect(militaryBlock).toContain('id: "military-air"');
    expect(economyBlock).not.toContain('id: "air-traffic"');
  });

  it("추천 시드가 세 항목을 앞에 둔다", () => {
    const transportSeeds = CATEGORY_SEED_RECOMMENDED.transport ?? [];
    expect(transportSeeds.indexOf("air-traffic")).toBeGreaterThanOrEqual(0);
    expect(transportSeeds.indexOf("air-traffic")).toBeLessThan(3);
    expect(transportSeeds.indexOf("ais")).toBeGreaterThanOrEqual(0);
    expect(transportSeeds.indexOf("ais")).toBeLessThan(3);
    const militarySeeds = CATEGORY_SEED_RECOMMENDED.military ?? [];
    expect(militarySeeds.indexOf("military-air")).toBeGreaterThanOrEqual(0);
    expect(militarySeeds.indexOf("military-air")).toBeLessThan(3);

    const militaryIds = [
      "military-bases",
      "nuclear-stockpiles",
      "military-air",
      "military-air-core",
      "allied-blocs",
    ];
    const recommended = topLayerItemIds(militaryIds, 3, militarySeeds);
    expect(recommended).toContain("military-air");
  });

  it("접힌 카테고리에서도 고정 항목은 '더 보기' 뒤로 숨지 않는다", () => {
    expect([...PINNED_LAYER_ITEM_IDS].sort()).toEqual([...AIR_VESSEL_IDS, "faction-colors"].sort());

    const militaryItems = [
      { id: "military-bases", checked: false },
      { id: "nuclear-stockpiles", checked: false },
      { id: "military-air", checked: false },
      { id: "military-air-core", checked: false },
      { id: "allied-blocs", checked: false },
    ];
    // 추천이 다른 항목으로만 채워져도 군용기는 남는다
    const visible = pickCollapsedVisibleItems(
      militaryItems,
      new Set(["military-bases", "nuclear-stockpiles"]),
    );
    expect(visible.map((i) => i.id)).toContain("military-air");
    // 접힘 규칙 자체는 유지 — 추천·켜짐·고정이 아닌 항목은 숨는다
    expect(visible.map((i) => i.id)).not.toContain("allied-blocs");
    expect(visible.map((i) => i.id)).not.toContain("military-air-core");

    const transportItems = [
      { id: "disguised-vessels", checked: false },
      { id: "air-traffic", checked: false },
      { id: "ais", checked: false },
      { id: "shipping", checked: false },
    ];
    const shown = pickCollapsedVisibleItems(transportItems, new Set(["shipping"]));
    expect(shown.map((i) => i.id)).toEqual(
      expect.arrayContaining(["air-traffic", "ais", "shipping"]),
    );
    expect(shown.map((i) => i.id)).not.toContain("disguised-vessels");
  });

  it("패널과 훅이 새 규칙을 실제로 쓴다", () => {
    const panel = read("src/components/LayerCategoryPanel.tsx");
    expect(panel).toContain("pickCollapsedVisibleItems(leafItems, recommended)");
    const hook = read("src/components/globe/hooks/useLayerPanelCategories.tsx");
    expect(hook).toContain("LAYER_PANEL_MODE_ONLY[item.id]");
    expect(hook).not.toContain("const MODE_ONLY");
  });

  it("체크박스 이름은 민항기 · 군용기 · 선박(AIS)이고 선박과 위장선박이 겹치지 않는다", () => {
    expect(layerItemLabel("air-traffic", "ko", "")).toBe("민항기");
    expect(layerItemLabel("military-air", "ko", "")).toBe("군용기");
    expect(layerItemLabel("ais", "ko", "")).toBe("선박 (AIS)");
    expect(layerItemLabel("ais", "ko", "")).not.toBe(
      layerItemLabel("disguised-vessels", "ko", ""),
    );
    expect(LAYER_ITEM_PREF_KEYS["air-traffic"]).toBe("showAirTraffic");
    expect(LAYER_ITEM_PREF_KEYS["military-air"]).toBe("showMilitaryActivity");
    expect(LAYER_ITEM_PREF_KEYS["ais"]).toBe("showAis");
  });
});
