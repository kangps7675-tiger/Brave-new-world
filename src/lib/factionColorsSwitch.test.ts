import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS } from "./layerPrefs";
import { LAYER_ITEM_PREF_KEYS } from "./layerItemPrefKeys";
import { isLayerCapCountedKey } from "./layerExclusiveCap";
import { PINNED_LAYER_ITEM_IDS } from "./layerTogglePopularity";

const read = (p: string) => readFileSync(p, "utf8");

describe("진영색 마스터 스위치", () => {
  it("기본은 켜짐이고 항목 id가 설정 키에 이어진다", () => {
    expect(DEFAULT_LAYER_PREFS.showFactionColors).toBe(true);
    expect(LAYER_ITEM_PREF_KEYS["faction-colors"]).toBe("showFactionColors");
  });

  it("레이어 칸을 쓰지 않고 위쪽에 고정된다", () => {
    expect(isLayerCapCountedKey("showFactionColors")).toBe(false);
    expect(PINNED_LAYER_ITEM_IDS).toContain("faction-colors");
  });

  it("대시보드는 개별 설정을 건드리지 않고 마스터가 꺼지면 동맹·전선 통제면의 실효값을 끈다", () => {
    const src = read("src/components/GlobeDashboard.tsx");
    expect(src).toMatch(/showAlliedBlocs = showAlliedBlocsPref && showFactionColors/);
    expect(src).toMatch(/showUkraineControl = showUkraineControlPref && showFactionColors/);
  });

  it("허브·위성국 면도 마스터를 따른다", () => {
    const src = read("src/components/globe/hooks/useBlocPolygonLayers.ts");
    expect(src).toMatch(/showFactionColors/);
  });

  it("진영색 체크박스는 지정학 모드에서만 보인다", () => {
    const src = read("src/components/globe/hooks/useLayerPanelCategories.tsx");
    const start = src.indexOf('id: "faction-colors"');
    const end = src.indexOf('id: "allied-blocs"', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const block = src.slice(start, end);
    expect(block).toMatch(/modes: \["conflict"\]/);
  });
});
